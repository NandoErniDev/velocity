import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { getTrack, type Track } from "./track";
import { trackById, type TrackSpec } from "./tracks";
import { vehicleById, type VehicleSpec } from "./vehicles";
import type { Ghost } from "./progress";
import type { HudState, Quality, RaceConfig, RaceResult } from "./types";
import { HOVER_HEIGHT, NEUTRAL_INPUT, RaceSim, type SimInput } from "./race";
import { buildTrackVisual, type TrackVisual } from "./trackVisual";
import { buildEnvironment, fogDensityFor, type Environment } from "./environment";
import { buildCraft, type CraftVisual } from "./craft";
import { GradeShader, shared } from "./materials";
import { ParticleField } from "./effects";
import { AudioEngine } from "./audio";

export interface GameCallbacks {
  onHud: (h: HudState) => void;
  onFinish: (r: RaceResult) => void;
  onPauseRequest: () => void;
}

export interface GameSettings {
  quality: Quality;
  audio: boolean;
  shake: boolean;
  sensitivity: number;
}

const FIXED_DT = 1 / 120;

export class Game {
  private canvas: HTMLCanvasElement;
  private cb: GameCallbacks;
  private settings: GameSettings;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;

  private track: Track | null = null;
  private trackVisual: TrackVisual | null = null;
  private env: Environment | null = null;
  private craft: CraftVisual | null = null;
  private ghostCraft: CraftVisual | null = null;
  private aiVisuals: Array<{ visual: CraftVisual; racer: RaceSim["ai"][number] }> = [];
  private particles: ParticleField | null = null;

  private sim: RaceSim | null = null;
  private mode: "idle" | "showroom" | "race" = "idle";
  private paused = false;
  private elapsed = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private reported = false;
  private finishElapsed = 0;
  private cameraUp = new THREE.Vector3(0, 1, 0);
  private shakeAmount = 0;
  private keys = new Set<string>();
  private trailAccum = 0;
  private baseFov = 76;
  private cameraSnapped = false;

  readonly audio = new AudioEngine();

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks, settings: GameSettings) {
    this.canvas = canvas;
    this.cb = cb;
    this.settings = settings;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: settings.quality !== "low",
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(this.baseFov, 1, 0.4, 16000);
    this.camera.position.set(0, 40, 40);

    const size = this.size();
    const target = new THREE.WebGLRenderTarget(size.w, size.h, {
      type: THREE.HalfFloatType,
      samples: settings.quality === "high" ? 4 : 0,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.5, 0.7, 0.74);
    this.bloom.enabled = settings.quality !== "low";
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this.audio.setEnabled(settings.audio);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("blur", this.onBlur);
    this.resize();

    this.loop();
  }

  private size() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return { w, h };
  }

  private pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    return this.settings.quality === "low" ? 1 : this.settings.quality === "medium" ? Math.min(1.35, dpr) : Math.min(1.8, dpr);
  }

  resize(): void {
    const { w, h } = this.size();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private onResize = () => this.resize();
  private onBlur = () => {
    this.keys.clear();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (e.code === "Escape") this.cb.onPauseRequest();
    if (e.code === "KeyR" && this.mode === "race" && !this.paused) this.sim?.respawn();
    if (e.code === "KeyC") this.baseFov = this.baseFov === 76 ? 86 : 76;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readInput(): SimInput {
    const k = this.keys;
    const forward = k.has("KeyW") || k.has("ArrowUp");
    const back = k.has("KeyS") || k.has("ArrowDown");
    const left = k.has("KeyA") || k.has("ArrowLeft");
    const right = k.has("KeyD") || k.has("ArrowRight");
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    return {
      throttle: forward ? 1 : back ? -1 : 0,
      steer: THREE.MathUtils.clamp(steer * this.settings.sensitivity, -1, 1),
      boost: k.has("ShiftLeft") || k.has("ShiftRight"),
      drift: k.has("Space"),
    };
  }

  // ---------------------------------------------------------------------------
  private clearWorld(): void {
    this.sim = null;
    this.aiVisuals = [];
    this.craft = null;
    this.ghostCraft = null;
    this.trackVisual?.dispose();
    this.env?.dispose();
    this.particles?.dispose();
    this.trackVisual = null;
    this.env = null;
    this.particles = null;
    for (const child of [...this.scene.children]) {
      this.scene.remove(child);
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      }
    }
    this.scene.fog = null;
  }

  private buildWorld(spec: TrackSpec, vehicle: VehicleSpec): void {
    this.clearWorld();
    const density = fogDensityFor(spec);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(new THREE.Color(spec.palette.fog), density);
    this.track = getTrack(spec);

    this.env = buildEnvironment(spec, this.track, this.settings.quality);
    this.scene.add(this.env.group);

    this.trackVisual = buildTrackVisual(this.track, spec, this.settings.quality, density);
    this.scene.add(this.trackVisual.group);

    this.particles = new ParticleField(
      this.settings.quality === "low" ? 420 : this.settings.quality === "medium" ? 760 : 1200,
    );
    this.scene.add(this.particles.points);

    this.craft = buildCraft(vehicle);
    this.scene.add(this.craft.group);

    const renderPass = this.composer.passes[0] as RenderPass;
    renderPass.scene = this.scene;
    renderPass.camera = this.camera;

    const px = this.pixelRatio();
    this.renderer.setPixelRatio(px);
    this.bloom.strength = this.settings.quality === "low" ? 0 : this.settings.quality === "medium" ? 0.4 : 0.52;
    this.bloom.enabled = this.settings.quality !== "low";
    this.cameraUp.copy(this.vehicleUp());
  }

  private vehicleUp(): THREE.Vector3 {
    return this.track ? this.track.at(0).n.clone() : new THREE.Vector3(0, 1, 0);
  }

  showroom(trackId: string, vehicleId: string): void {
    const spec = trackById(trackId);
    const vehicle = vehicleById(vehicleId);
    this.buildWorld(spec, vehicle);
    this.mode = "showroom";
    this.paused = false;
    this.audio.silenceEngine();
    if (!this.craft || !this.track) return;
    const f = this.track.at(14);
    this.craft.group.position.copy(f.p).addScaledVector(f.n, HOVER_HEIGHT);
    const m = new THREE.Matrix4().makeBasis(f.l, f.n, f.t.clone().negate());
    this.craft.group.quaternion.setFromRotationMatrix(m);
    this.cameraUp.copy(f.n);
  }

  startRace(cfg: RaceConfig, ghost?: Ghost): void {
    const spec = trackById(cfg.trackId);
    const vehicle = vehicleById(cfg.vehicleId);
    this.buildWorld(spec, vehicle);
    this.mode = "race";
    this.reported = false;
    this.finishElapsed = 0;
    this.paused = false;
    this.accumulator = 0;
    this.shakeAmount = 0;

    if (!this.track) return;
    this.sim = new RaceSim(this.track, cfg);
    this.sim.setGhost(ghost);
    this.cameraSnapped = false;

    if (ghost && cfg.ghostOn && cfg.mode === "timetrial") {
      this.ghostCraft = buildCraft(vehicle, true);
      this.ghostCraft.group.visible = true;
      this.scene.add(this.ghostCraft.group);
    }

    for (const racer of this.sim.ai) {
      const visual = buildCraft(racer.vehicle, false);
      this.scene.add(visual.group);
      this.aiVisuals.push({ visual, racer });
    }

    this.hudTimer = 0;
    this.pushHud();
    this.audio.unlock();
    this.audio.resume();
    this.audio.setEnabled(this.settings.audio);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.audio.silenceEngine();
    else {
      this.audio.resume();
      this.clock.getDelta();
    }
  }

  setSettings(settings: GameSettings): void {
    const qualityChanged = settings.quality !== this.settings.quality;
    this.settings = settings;
    this.audio.setEnabled(settings.audio);
    if (qualityChanged) {
      this.resize();
      this.bloom.enabled = settings.quality !== "low";
      this.bloom.strength =
        settings.quality === "low" ? 0 : settings.quality === "medium" ? 0.4 : 0.52;
    }
  }

  isRace(): boolean {
    return this.mode === "race";
  }

  getGhost(): Ghost | null {
    return this.sim?.bestGhost() ?? null;
  }

  getTrack(): Track | null {
    return this.track;
  }

  // ---------------------------------------------------------------------------
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    shared.uTime.value = this.elapsed;

    if (this.mode === "race" && this.sim) {
      if (!this.paused) this.step(dt);
      else this.audio.silenceEngine();
    }

    this.updateFrame(dt);
    this.composer.render();
  };

  private step(dt: number): void {
    if (!this.sim) return;
    const input = this.readInput();
    this.accumulator += dt;
    let guard = 0;
    while (this.accumulator >= FIXED_DT && guard++ < 8) {
      this.sim.update(FIXED_DT, this.sim.phase === "countdown" ? NEUTRAL_INPUT : input);
      this.accumulator -= FIXED_DT;
    }

    for (const e of this.sim.drainEvents()) this.handleEvent(e.type, e.value);

    const pose = this.sim.pose();
    const speedRatio = THREE.MathUtils.clamp(this.sim.vs / this.sim.vehicle.topSpeed, 0, 1.4);
    this.audio.setEngine(speedRatio, this.sim.boosting ? 1 : 0);
    this.grade.uniforms.uSpeed.value = THREE.MathUtils.clamp((speedRatio - 0.35) / 0.75, 0, 1);
    this.grade.uniforms.uBoost.value = this.sim.boosting ? 1 : 0;

    if (this.craft) {
      this.craft.group.position.copy(pose.position);
      this.craft.group.quaternion.copy(pose.quaternion);
      this.craft.setBoost(this.sim.boosting ? 1 : THREE.MathUtils.clamp(this.sim.driftCharge * 0.5, 0, 0.5));
      this.craft.setAirborne(this.sim.airborne);
      this.emitExhaust(pose.forward, speedRatio);
    }

    if (this.ghostCraft && this.sim.ghost) {
      const gp = this.sim.ghostPose(this.sim.time);
      if (gp) {
        this.ghostCraft.group.visible = true;
        this.ghostCraft.group.position.copy(gp.position);
        this.ghostCraft.group.quaternion.copy(gp.quaternion);
      } else {
        this.ghostCraft.group.visible = false;
      }
    }

    for (const { visual, racer } of this.aiVisuals) {
      if (!this.track) continue;
      const f = this.track.at(racer.s);
      const m = new THREE.Matrix4().makeBasis(f.l, f.n, f.t.clone().negate());
      visual.group.quaternion.setFromRotationMatrix(m);
      visual.group.position.copy(f.p).addScaledVector(f.l, racer.u).addScaledVector(f.n, HOVER_HEIGHT);
      visual.setBoost(0.25);
    }

    this.hudTimer += dt;
    if (this.hudTimer > 0.07) {
      this.hudTimer = 0;
      this.pushHud();
    }

    if (this.sim.phase === "finished" && !this.reported) {
      this.reported = true;
      this.finishElapsed = 0;
      this.audio.silenceEngine();
      this.audio.blip(660, 0.35, 0.18, "triangle");
      this.cb.onFinish(this.sim.result());
    }
    if (this.sim.phase === "finished") this.finishElapsed += dt;
  }

  private emitExhaust(forward: THREE.Vector3, speedRatio: number): void {
    if (!this.craft || !this.particles || !this.sim) return;
    this.trailAccum += 1;
    const rate = this.settings.quality === "low" ? 2 : 1;
    if (this.trailAccum < rate) return;
    this.trailAccum = 0;
    const boosting = this.sim.boosting;
    const color = new THREE.Color(this.sim.vehicle.colors.glow);
    const v = forward.clone().multiplyScalar(-(10 + speedRatio * 26));
    for (const engine of this.craft.engines) {
      const world = engine.clone();
      this.craft.group.localToWorld(world);
      this.particles.spawn(
        world,
        v.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)),
        color,
        (boosting ? 1.9 : 1.2) * (0.7 + Math.random() * 0.5),
        boosting ? 0.55 : 0.38,
      );
    }
  }

  private handleEvent(type: string, value?: number): void {
    const pos = this.sim ? this.sim.pose().position : new THREE.Vector3();
    switch (type) {
      case "countdown":
        this.audio.blip(420, 0.12, 0.14, "square");
        break;
      case "go":
        this.audio.blip(880, 0.3, 0.2, "triangle");
        break;
      case "pad":
        this.audio.noise(0.3, 0.22, 1600, 0.8);
        this.audio.blip(720, 0.16, 0.12, "sawtooth");
        if (this.particles) this.particles.burst(pos, new THREE.Color(0x9fe8ff), 10, 14, 1.6);
        this.shakeAmount = Math.min(1, this.shakeAmount + 0.25);
        break;
      case "boost":
        this.audio.noise(0.35, 0.16, 700, 0.7);
        break;
      case "wall":
        this.audio.noise(0.18, 0.3, 420, 1.4);
        this.shakeAmount = Math.min(1.2, this.shakeAmount + 0.6);
        if (this.particles) this.particles.burst(pos, new THREE.Color(0xffd27a), 16, 22, 1.1);
        break;
      case "hit":
        this.audio.noise(0.4, 0.36, 300, 1.1);
        this.shakeAmount = Math.min(1.4, this.shakeAmount + 0.9);
        if (this.particles) this.particles.burst(pos, new THREE.Color(0xff9a4a), 24, 26, 1.4);
        break;
      case "land":
        this.audio.noise(0.25, 0.2, 240, 1.0);
        this.shakeAmount = Math.min(1, this.shakeAmount + 0.35);
        if (this.particles) this.particles.burst(pos, new THREE.Color(0xcfd8ff), 10, 12, 1.2);
        break;
      case "launch":
        this.audio.noise(0.4, 0.18, 1200, 0.9);
        break;
      case "drift":
        this.audio.blip(520 + (value ?? 0) * 90, 0.2, 0.12, "sawtooth");
        break;
      case "checkpoint":
        this.audio.blip(560, 0.1, 0.1, "sine");
        break;
      case "lap":
        this.audio.blip(740, 0.16, 0.16, "triangle");
        this.audio.blip(980, 0.22, 0.12, "sine");
        break;
      case "finish":
        this.audio.blip(660, 0.5, 0.2, "triangle");
        break;
      default:
        break;
    }
  }

  private pushHud(): void {
    if (!this.sim || !this.track) return;
    const h = this.sim.hud();
    const me = this.sim.worldPos();
    const blips = [
      { x: me.x, z: me.z, you: true },
      ...this.sim.ai.map((a) => {
        const p = this.track!.worldAt(a.s, a.u, HOVER_HEIGHT);
        return { x: p.x, z: p.z, you: false };
      }),
    ];
    h.blips = blips;
    this.cb.onHud(h);
  }

  private updateFrame(dt: number): void {
    if (this.trackVisual) this.trackVisual.update(this.elapsed);
    if (this.env) this.env.update(this.elapsed);
    if (this.particles) this.particles.update(dt);
    if (this.trackVisual && this.track) {
      this.grade.uniforms.uTime.value = this.elapsed;
    }

    if (this.mode === "showroom" && this.track && this.craft) {
      const f = this.track.at(14);
      const center = f.p.clone().addScaledVector(f.n, 1.6);
      const a = this.elapsed * 0.24;
      const radius = 15;
      const up = f.n.clone();
      const right = f.l.clone();
      const fwd = f.t.clone();
      const desired = center
        .clone()
        .addScaledVector(right, Math.cos(a) * radius)
        .addScaledVector(fwd, Math.sin(a) * radius)
        .addScaledVector(up, 3.4 + Math.sin(this.elapsed * 0.4) * 1.2);
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 2.2));
      this.camera.up.copy(up);
      this.camera.lookAt(center);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 52, 1 - Math.exp(-dt * 2));
      this.camera.updateProjectionMatrix();
      if (this.craft) this.craft.setBoost(0.15 + 0.1 * Math.sin(this.elapsed * 2));
      return;
    }

    if (this.mode === "race" && this.sim) {
      const pose = this.sim.pose();
      const speedRatio = THREE.MathUtils.clamp(this.sim.vs / this.sim.vehicle.topSpeed, 0, 1.4);
      const finished = this.sim.phase === "finished";

      // snap the chase camera onto the grid instead of sliding in from the menu view
      if (!this.cameraSnapped) {
        this.cameraSnapped = true;
        this.cameraUp.copy(pose.up);
        this.camera.up.copy(this.cameraUp);
        this.camera.position
          .copy(pose.position)
          .addScaledVector(pose.forward, -11)
          .addScaledVector(this.cameraUp, 4.2);
      }

      const targetUp = finished ? new THREE.Vector3(0, 1, 0) : pose.up;
      this.cameraUp.lerp(targetUp, 1 - Math.exp(-dt * (finished ? 1.2 : 6))).normalize();
      this.camera.up.copy(this.cameraUp);

      if (finished) {
        const a = this.finishElapsed * 0.35;
        const desired = pose.position
          .clone()
          .add(new THREE.Vector3(Math.cos(a) * 20, 8 + this.finishElapsed * 0.4, Math.sin(a) * 20));
        this.camera.position.lerp(desired, 1 - Math.exp(-dt * 1.6));
        this.camera.lookAt(pose.position);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 58, 1 - Math.exp(-dt * 2));
      } else {
        const back = pose.forward.clone().multiplyScalar(-1);
        const desired = pose.position
          .clone()
          .addScaledVector(back, 11 + speedRatio * 2.4)
          .addScaledVector(this.cameraUp, 4.2);
        this.camera.position.lerp(desired, 1 - Math.exp(-dt * 7.5));
        const look = pose.position
          .clone()
          .addScaledVector(pose.forward, 20)
          .addScaledVector(this.cameraUp, 1.4);
        this.camera.lookAt(look);
        this.camera.rotateZ(-pose.roll * 0.28 - this.sim.vu * 0.0015);
        const targetFov = this.baseFov + speedRatio * 9 + (this.sim.boosting ? 6 : 0);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 4));
      }

      if (this.settings.shake) {
        this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.2);
        const s = this.shakeAmount * 0.22 + (this.sim.boosting ? 0.04 : 0);
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
        this.camera.position.z += (Math.random() - 0.5) * s;
      }
      this.camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("blur", this.onBlur);
    this.clearWorld();
    this.audio.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
