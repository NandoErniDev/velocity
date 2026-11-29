import * as THREE from "three";
import type { Track } from "./track";
import type { TrackSpec } from "./tracks";
import type { Ghost } from "./progress";
import type { Difficulty, HudState, Mode, RaceConfig, RaceResult } from "./types";
import { RIVAL_NAMES, vehicleById, VEHICLES } from "./vehicles";
import type { VehicleSpec } from "./vehicles";

export const HOVER_HEIGHT = 1.35;
const GRAVITY = 26;
const SLOPE_G = 15;
const CKPT_COUNT = 3;
const GHOST_RATE = 20;

export interface SimInput {
  throttle: number;
  steer: number;
  boost: boolean;
  drift: boolean;
}

export const NEUTRAL_INPUT: SimInput = { throttle: 0, steer: 0, boost: false, drift: false };

export type RaceEventType =
  | "countdown"
  | "go"
  | "pad"
  | "boost"
  | "wall"
  | "hit"
  | "land"
  | "launch"
  | "lap"
  | "checkpoint"
  | "finish"
  | "drift";

export interface RaceEvent {
  type: RaceEventType;
  value?: number;
  at?: THREE.Vector3;
}

export interface CraftPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  forward: THREE.Vector3;
  up: THREE.Vector3;
  speed: number;
  boosting: boolean;
  airborne: boolean;
  drift: number;
  roll: number;
}

export interface GhostPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

interface RecFrame {
  t: number;
  s: number;
  u: number;
  v: number;
  yaw: number;
  air: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrapS = (s: number, L: number) => ((s % L) + L) % L;

export class AIRacer {
  s = 0;
  u = 0;
  vs = 0;
  lap = 1;
  finished = false;
  finishTime = 0;
  name: string;
  vehicle: VehicleSpec;
  skill: number;
  pace: number;
  phase: number;
  prevS = 0;

  constructor(index: number, spec: TrackSpec, difficulty: Difficulty, seed: number) {
    this.name = RIVAL_NAMES[index % RIVAL_NAMES.length];
    this.vehicle = VEHICLES[(index + 1) % VEHICLES.length];
    this.phase = seed * 2.3;
    const base = spec.aiPace[difficulty === "rookie" ? 0 : difficulty === "pro" ? 1 : 2];
    this.skill = base;
    this.pace = base;
  }
}

export class RaceSim {
  readonly track: Track;
  readonly spec: TrackSpec;
  readonly vehicle: VehicleSpec;
  readonly cfg: RaceConfig;
  readonly mode: Mode;
  readonly laps: number;

  phase: "countdown" | "racing" | "finished" = "countdown";
  time = 0;
  countdown = 3.999;
  events: RaceEvent[] = [];

  // craft state in track space
  s = 0;
  u = 0;
  v = HOVER_HEIGHT;
  vs = 0;
  vu = 0;
  vy = 0;
  yaw = 0;
  roll = 0;
  pitch = 0;
  bob = 0;
  airPitch = 0;
  boost = 0;
  boosting = false;
  drift = false;
  driftCharge = 0;
  driftTime = 0;

  airborne = false;
  airPos = new THREE.Vector3();
  airVel = new THREE.Vector3();
  airTime = 0;
  lastNormal = new THREE.Vector3(0, 1, 0);

  // race bookkeeping
  lap = 1;
  lapStart = 0;
  lapTimes: number[] = [];
  bestLap = 0;
  totalTime = 0;
  cpHit = 0;
  collisions = 0;
  wallHits = 0;
  topSpeedSeen = 0;
  boostTime = 0;
  airTimeTotal = 0;
  driftTotal = 0;
  position = 1;
  field = 1;
  message = "";
  messageAge = 99;

  ai: AIRacer[] = [];
  ghost?: Ghost;
  recording: RecFrame[] = [];
  private recAccum = 0;
  private wallCooldown = 0;
  private hitCooldown = 0;
  private padCooldown = 0;
  private prevS = 0;
  private padS: Array<{ s: number; u: number; size: number; strength: number }> = [];
  private obstS: Array<{ s: number; amp: number; speed: number; phase: number; kind: string; width: number }> = [];
  private rampS: Array<{ s: number; power: number; length: number }> = [];
  private checkpoints: number[] = [];

  constructor(track: Track, cfg: RaceConfig) {
    this.track = track;
    this.spec = track.spec;
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.laps = cfg.laps;
    this.vehicle = vehicleById(cfg.vehicleId);
    this.boost = this.vehicle.boost * 0.75;
    this.field = cfg.mode === "championship" ? cfg.opponents + 1 : 1;

    const L = track.length;
    this.padS = this.spec.pads.map((p) => ({
      s: p.at * L,
      u: p.u,
      size: p.size,
      strength: p.strength ?? 1,
    }));
    this.obstS = this.spec.obstacles.map((o) => ({
      s: o.at * L,
      amp: o.amp,
      speed: o.speed,
      phase: o.phase,
      kind: o.kind ?? "slider",
      width: o.width ?? 7,
    }));
    this.rampS = this.spec.ramps.map((r) => ({ s: r.at * L, power: r.power, length: r.length }));

    this.checkpoints = [0.25, 0.5, 0.75].map((f) => f * L);

    // grid: everyone starts just past the line, player at the back of the grid
    const grid = cfg.mode === "championship" ? cfg.opponents + 1 : 1;
    const slot = grid - 1;
    this.s = 6 + slot * 7;
    this.prevS = this.s;
    this.prevFrameS = this.s;
    this.u = 0;
    for (let i = 0; i < cfg.opponents; i++) {
      const ai = new AIRacer(i, this.spec, cfg.difficulty, i + 1);
      ai.s = 6 + i * 7;
      ai.lap = 1;
      ai.vs = 0;
      this.ai.push(ai);
    }
    this.message = "HOLD";
    this.messageAge = 0;
    this.lapStart = 0;
  }

  setGhost(ghost: Ghost | undefined): void {
    this.ghost = ghost && ghost.trackId === this.spec.id ? ghost : undefined;
  }

  // ---------------------------------------------------------------------------
  private frame() {
    return this.track.at(this.s);
  }

  posOf(s: number, u: number, v: number): THREE.Vector3 {
    const f = this.track.at(s);
    return f.p.clone().addScaledVector(f.l, u).addScaledVector(f.n, v);
  }

  worldPos(): THREE.Vector3 {
    if (this.airborne) return this.airPos.clone();
    const f = this.frame();
    return f.p.clone().addScaledVector(f.l, this.u).addScaledVector(f.n, this.v + this.bob);
  }

  pose(): CraftPose {
    if (this.airborne) {
      const forward = this.airVel.clone().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const quaternion = basisQuat(forward, up, clamp(this.airPitch, -0.4, 0.4));
      return {
        position: this.airPos.clone(),
        quaternion,
        forward,
        up,
        speed: this.airVel.length(),
        boosting: this.boosting,
        airborne: true,
        drift: this.driftCharge,
        roll: 0,
      };
    }
    const f = this.frame();
    const forward = f.t.clone().applyAxisAngle(f.n, this.yaw).normalize();
    const quaternion = basisQuat(forward, f.n, this.pitch).multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.roll),
    );
    return {
      position: f.p.clone().addScaledVector(f.l, this.u).addScaledVector(f.n, this.v + this.bob),
      quaternion,
      forward,
      up: f.n.clone(),
      speed: this.vs,
      boosting: this.boosting,
      airborne: false,
      drift: this.driftCharge,
      roll: this.roll,
    };
  }

  /** Ghost pose for the elapsed race time, if a ghost is loaded. */
  ghostPose(time: number): GhostPose | null {
    const g = this.ghost;
    if (!g || g.frames.length < 5) return null;
    const count = Math.floor(g.frames.length / 5);
    const t = clamp(time, 0, g.time);
    const idx = clamp(Math.floor(t * g.rate), 0, count - 1);
    const next = Math.min(count - 1, idx + 1);
    const f0 = g.frames.slice(idx * 5, idx * 5 + 5);
    const f1 = g.frames.slice(next * 5, next * 5 + 5);
    const lerp = (a: number, b: number) => a + (b - a) * 0.5;
    const s = wrapS(lerp(f0[0], f1[0]) / 100, this.track.length);
    const u = lerp(f0[1], f1[1]) / 100;
    const v = lerp(f0[2], f1[2]) / 100;
    const yaw = lerp(f0[3], f1[3]) / 1000;
    const fr = this.track.at(s);
    const forward = fr.t.clone().applyAxisAngle(fr.n, yaw).normalize();
    return {
      position: fr.p.clone().addScaledVector(fr.l, u).addScaledVector(fr.n, v + HOVER_HEIGHT),
      quaternion: basisQuat(forward, fr.n, 0),
    };
  }

  /** A complete ghost recording of the best lap so far, ready to persist. */
  ghostFromLap(lapIndex: number): Ghost | null {
    if (lapIndex < 0 || lapIndex >= this.lapTimes.length) return null;
    const end = this.lapStart;
    const lapLen = this.lapTimes[lapIndex];
    const frames: number[] = [];
    for (const r of this.recording) {
      if (r.t < end - lapLen - 0.05 || r.t > end + 0.05) continue;
      frames.push(
        Math.round(r.s * 100),
        Math.round(r.u * 100),
        Math.round(r.v * 100),
        Math.round(r.yaw * 1000),
        r.air,
      );
    }
    if (frames.length < 10) return null;
    return { time: lapLen, trackId: this.spec.id, rate: GHOST_RATE, frames };
  }

  // ---------------------------------------------------------------------------
  update(dt: number, input: SimInput): void {
    this.time += dt;
    this.messageAge += dt;
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.padCooldown = Math.max(0, this.padCooldown - dt);

    if (this.phase === "countdown") {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.phase = "racing";
        this.countdown = 0;
        this.lapStart = this.time;
        this.pushEvent({ type: "go" });
        this.say("GO");
      } else {
        const n = Math.ceil(this.countdown);
        if (Math.abs(this.countdown - Math.round(this.countdown)) < dt * 0.6) {
          this.pushEvent({ type: "countdown", value: n });
        }
      }
      this.updateVertical(dt);
      this.updateAi(dt);
      return;
    }

    if (this.phase === "finished") {
      this.decelerate(dt);
      this.updateAi(dt);
      this.updateVertical(dt);
      return;
    }

    this.drive(dt, input);
    this.updateVertical(dt);
    this.updateAi(dt);
    this.resolveTraffic(dt);
    this.updateProgress();
    this.recordFrame(dt);
    this.updatePads();
  }

  private decelerate(dt: number): void {
    this.vs = Math.max(0, this.vs - 30 * dt);
    this.s = wrapS(this.s + this.vs * dt, this.track.length);
    this.vu *= 0.9;
    this.u += this.vu * dt;
    this.boosting = false;
  }

  private drive(dt: number, input: SimInput): void {
    const v = this.vehicle;
    const L = this.track.length;

    if (this.airborne) {
      this.airTime += dt;
      this.airTimeTotal += dt;
      this.airPos.addScaledVector(this.airVel, dt);
      this.airVel.y -= GRAVITY * dt * (v.mass > 1.2 ? 1.12 : 1);
      if (input.steer !== 0) {
        const axis = new THREE.Vector3(0, 1, 0);
        this.airVel.applyAxisAngle(axis, input.steer * 0.55 * dt);
        this.airPitch = clamp(this.airPitch + input.steer * 0.2 * dt, -0.35, 0.35);
      }
      this.airPitch = clamp(this.airPitch + this.airVel.y * 0.0008, -0.4, 0.4);
      // keep the projection local: circuits may pass close to themselves in
      // world space (loops, bridges) but never within the flight window
      const proj = this.track.nearest(this.airPos, this.s, 55);
      this.s = proj.s;
      const fr = this.track.at(proj.s);
      this.lastNormal.copy(fr.n);
      const downSpeed = this.airVel.dot(fr.n);
      if (this.airTime > 0.22 && proj.v <= HOVER_HEIGHT + 0.25 && downSpeed < 4) {
        this.land(fr, downSpeed);
      } else if (proj.v < -30 || this.airTime > 6) {
        this.respawn();
      }
      this.boosting = false;
      return;
    }

    const f = this.track.at(this.s);
    this.lastNormal.copy(f.n);
    this.bob = Math.sin(this.time * 2.1 + this.s * 0.01) * 0.06;

    const ratio = clamp(this.vs / v.topSpeed, 0, 1.5);
    const speedFactor = 1.28 - 0.4 * Math.min(1, ratio);
    const authority = 82 * v.handling * speedFactor;

    // drift
    const wantDrift = input.drift && this.vs > 35 && Math.abs(input.steer) > 0.15;
    if (wantDrift) {
      if (!this.drift) this.driftCharge = 0;
      this.drift = true;
      this.driftCharge = Math.min(1.6, this.driftCharge + dt * Math.abs(input.steer) * v.driftCharge);
      this.driftTime += dt;
      this.driftTotal += dt;
    } else if (this.drift) {
      this.drift = false;
      if (this.driftCharge > 0.6) {
        this.boost = Math.min(this.vehicle.boost * 1.5, this.boost + this.driftCharge * 1.1);
        this.vs += this.driftCharge * 6;
        this.pushEvent({ type: "drift", value: this.driftCharge });
        this.say("DRIFT CHARGE +" + Math.round(this.driftCharge * 60) + "K");
      }
      this.driftCharge = 0;
    }

    // steering: lateral thrust, then the corner pushes you wide
    this.vu += input.steer * authority * (this.drift ? 1.5 : 1) * dt;
    this.vu -= f.kappa * this.vs * this.vs * 0.46 * dt;
    const damping = this.drift ? 1.7 : 2.0 + v.grip;
    this.vu -= this.vu * damping * dt;

    // boost
    const wantsBoost = input.boost && this.boost > 0.03 && this.vs > 12;
    this.boosting = wantsBoost;
    if (wantsBoost) {
      this.boost = Math.max(0, this.boost - dt);
      this.boostTime += dt;
      if (!this.boostEventAt || this.time - this.boostEventAt > 0.5) {
        this.pushEvent({ type: "boost" });
        this.boostEventAt = this.time;
      }
    } else {
      this.boost = Math.min(this.vehicle.boost, this.boost + dt * 0.06);
    }
    const boostMul = this.boosting ? v.boostPower : 1;
    const top = v.topSpeed * boostMul;

    if (input.throttle > 0) {
      this.vs += v.accel * input.throttle * (1 - Math.min(1, this.vs / top)) * dt;
    } else if (input.throttle < 0) {
      this.vs -= 52 * -input.throttle * dt;
    } else {
      this.vs -= 7 * dt;
    }
    if (this.boosting) this.vs += 30 * dt;
    // the hover field cancels gravity on near-vertical sections (loops, wall rides)
    if (Math.abs(f.t.y) < 0.55) this.vs -= SLOPE_G * f.t.y * dt;
    this.vs = clamp(this.vs, -12, top * 1.04);

    // advance along the circuit
    this.s = wrapS(this.s + this.vs * dt, L);
    this.u += this.vu * dt;

    // walls
    const limit = Math.max(2.6, f.width * 0.5 - 1.7);
    if (Math.abs(this.u) > limit) {
      const side = Math.sign(this.u);
      this.u = side * limit;
      if (this.wallCooldown <= 0) {
        this.vu *= -0.28;
        this.vs *= 0.9;
        this.wallHits++;
        this.collisions++;
        this.wallCooldown = 0.25;
        this.pushEvent({ type: "wall", at: this.worldPos() });
      } else {
        this.vu *= -0.2;
      }
    }

    // visual attitude
    const targetYaw = clamp(
      input.steer * 0.2 + Math.atan2(this.vu, Math.max(14, this.vs)) * 0.9,
      -0.62,
      0.62,
    );
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 9);
    const latAccel = this.vu * damping * 0.05 + input.steer * 0.22;
    const targetRoll = clamp(-latAccel * 0.55 - f.bank * 0.25, -0.65, 0.65);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 6);
    const targetPitch = clamp(-this.vs * 0.0007 + f.t.y * 0.25, -0.16, 0.16);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 4);

    this.topSpeedSeen = Math.max(this.topSpeedSeen, this.vs + (this.boosting ? 20 : 0));

    // ramps launch the craft
    for (const r of this.rampS) {
      const prev = this.prevS;
      const crossed =
        (prev < r.s && this.s >= r.s && this.s - prev < L * 0.5) ||
        (prev > this.s && (prev < r.s || r.s < L * 0.2) && prev - this.s > L * 0.5);
      if (crossed && this.vs > 55 && !this.airborne) {
        this.launch(f, r.power);
        break;
      }
    }
    this.prevS = this.s;

  }

  private boostEventAt = 0;

  private updateVertical(dt: number): void {
    if (this.airborne) return;
    const target = HOVER_HEIGHT + this.bob;
    const k = 110;
    const c = 13;
    this.vy += (target - this.v) * k * dt - this.vy * c * dt;
    this.v += this.vy * dt;
    if (this.v < 0.35) {
      this.v = 0.35;
      this.vy = Math.abs(this.vy) * 0.2;
    }
    if (this.v > HOVER_HEIGHT + 2.4) {
      this.v = HOVER_HEIGHT + 2.4;
      this.vy = 0;
    }
  }

  private launch(f: ReturnType<Track["at"]>, power: number): void {
    this.airborne = true;
    this.airTime = 0;
    this.airPitch = 0;
    this.airPos.copy(f.p).addScaledVector(f.l, this.u).addScaledVector(f.n, this.v);
    this.airVel
      .copy(f.t)
      .multiplyScalar(this.vs)
      .addScaledVector(f.l, this.vu)
      .addScaledVector(f.n, HOVER_HEIGHT);
    this.airVel.y += 6 + 9 * power;
    this.v = HOVER_HEIGHT;
    this.vy = 0;
    this.pushEvent({ type: "launch", at: this.airPos.clone() });
    this.say("JUMP");
  }

  private land(f: ReturnType<Track["at"]>, downSpeed: number): void {
    this.airborne = false;
    const proj = this.track.nearest(this.airPos, this.s, 55);
    this.s = proj.s;
    this.u = clamp(proj.u, -f.width * 0.5 + 1.7, f.width * 0.5 - 1.7);
    this.v = HOVER_HEIGHT;
    this.vy = 0;
    const speed = this.airVel.length();
    this.vs = Math.max(0, speed * (0.94 - Math.min(0.12, Math.abs(downSpeed) * 0.004)));
    this.vu = this.airVel.dot(f.l) * 0.4;
    this.pushEvent({ type: "land", value: Math.abs(downSpeed), at: this.airPos.clone() });
    this.say("TOUCHDOWN");
    this.prevS = this.s;
  }

  respawn(): void {
    const s = this.cpHit > 0 ? this.checkpoints[this.cpHit - 1] + 12 : Math.max(6, this.s - 40);
    const f = this.track.at(s);
    this.airborne = false;
    this.u = 0;
    this.v = HOVER_HEIGHT;
    this.vu = 0;
    this.vy = 0;
    this.vs = 45;
    this.s = wrapS(s, this.track.length);
    this.prevS = this.s;
    this.prevFrameS = this.s;
    this.lastNormal.copy(f.n);
    this.pushEvent({ type: "land", value: 0, at: this.worldPos() });
  }

  private updatePads(): void {
    const L = this.track.length;
    for (const pad of this.padS) {
      let d = this.s - pad.s;
      if (d > L * 0.5) d -= L;
      if (d < -L * 0.5) d += L;
      if (Math.abs(d) < 6 && Math.abs(this.u - pad.u) < pad.size * 0.5 + 1.6 && this.padCooldown <= 0) {
        this.boost = Math.min(this.vehicle.boost * 1.5, this.boost + 1.15 * pad.strength);
        this.vs += 9 * pad.strength;
        this.padCooldown = 0.5;
        this.pushEvent({ type: "pad", at: this.worldPos() });
      }
    }

    // moving obstacles
    for (const o of this.obstS) {
      let d = this.s - o.s;
      if (d > L * 0.5) d -= L;
      if (d < -L * 0.5) d += L;
      if (Math.abs(d) > 4.5) continue;
      const ou = Math.sin(this.time * o.speed * 2 + o.phase) * o.amp;
      const gap = o.kind === "gate" ? o.width * 0.5 : 3.2;
      const hit = Math.abs(this.u - ou) < gap;
      if (hit && this.hitCooldown <= 0 && !this.airborne) {
        this.hitCooldown = 0.7;
        this.collisions++;
        this.vs *= 0.66;
        this.vu += Math.sign(this.u - ou || 1) * 12;
        this.pushEvent({ type: "hit", at: this.worldPos() });
        this.say("IMPACT");
      }
    }
  }

  private updateAi(dt: number): void {
    const L = this.track.length;
    const racing = this.phase === "racing";
    for (const ai of this.ai) {
      if (racing) {
        const f = this.track.at(ai.s);
        const k = Math.abs(f.kappa);
        const corner = Math.sqrt((78 * ai.vehicle.handling) / Math.max(k, 0.0004) / 0.46) * 0.86;
        const base = ai.vehicle.topSpeed * ai.pace;
        let target = Math.min(base, corner);
        // rubber banding keeps the field honest without being obvious
        const playerProgress = this.progressOf(this.lap, this.s);
        const aiProgress = this.progressOf(ai.lap, ai.s);
        const gap = playerProgress - aiProgress;
        if (gap > 120) target *= 1.06;
        else if (gap < -160) target *= 0.965;
        const accel = ai.vehicle.accel * 1.1;
        if (ai.vs < target) ai.vs = Math.min(target, ai.vs + accel * dt);
        else ai.vs = Math.max(target, ai.vs - 55 * dt);

        const line = -Math.sign(f.kappa) * f.width * 0.2 * (0.65 + 0.35 * Math.sin(this.time * 0.4 + ai.phase));
        ai.prevS = ai.s;
        let avoid = line;
        for (const o of this.obstS) {
          let d = ai.s - o.s;
          if (d > L * 0.5) d -= L;
          if (d < -L * 0.5) d += L;
          if (Math.abs(d) < 60) {
            const ou = Math.sin(this.time * o.speed * 2 + o.phase) * o.amp;
            avoid = ou > 0 ? -f.width * 0.3 : f.width * 0.3;
          }
        }
        const want = avoid + Math.sin(this.time * 0.8 + ai.phase * 3) * 1.6;
        ai.u += clamp(want - ai.u, -1, 1) * 26 * dt;
        ai.u = clamp(ai.u, -f.width * 0.5 + 2.2, f.width * 0.5 - 2.2);
        ai.s = wrapS(ai.s + ai.vs * dt, L);

        // lap tracking
        const prev = ai.prevS;
        if (prev > L * 0.7 && ai.s < L * 0.3) {
          ai.lap++;
          if (ai.lap > this.laps && !ai.finished) {
            ai.finished = true;
            ai.finishTime = this.time;
          }
        }
      } else {
        ai.vs = Math.max(0, ai.vs - 20 * dt);
      }
    }
  }

  private resolveTraffic(dt: number): void {
    if (this.airborne) return;
    const L = this.track.length;
    for (const ai of this.ai) {
      let d = ai.s - this.s;
      if (d > L * 0.5) d -= L;
      if (d < -L * 0.5) d += L;
      const du = this.u - ai.u;
      if (Math.abs(d) < 5 && Math.abs(du) < 3.4) {
        const push = Math.sign(du || 1);
        this.u += push * 16 * dt;
        this.vu += push * 9 * dt;
        ai.u -= push * 10 * dt;
        if (this.hitCooldown <= 0) {
          this.hitCooldown = 0.5;
          this.collisions++;
          this.vs *= 0.94;
          this.pushEvent({ type: "hit", at: this.worldPos() });
        }
      }
    }
  }

  private progressOf(lap: number, s: number): number {
    return (lap - 1) * this.track.length + s;
  }

  private updateProgress(): void {
    const L = this.track.length;
    const prev = this.prevFrameS ?? this.s;
    this.prevFrameS = this.s;
    if (prev === this.s) return;
    const wrapped = prev > L * 0.7 && this.s < L * 0.3;

    if (!wrapped) {
      const nextCp = (this.cpHit + 1) / (CKPT_COUNT + 1);
      if (this.cpHit < CKPT_COUNT && this.s / L >= nextCp) {
        this.cpHit++;
        this.pushEvent({ type: "checkpoint", value: this.cpHit });
        this.say("CHECKPOINT " + this.cpHit + "/" + CKPT_COUNT);
      }
      return;
    }

    // crossed the line
    if (this.cpHit >= CKPT_COUNT) {
      const lapTime = this.time - this.lapStart;
      this.lapTimes.push(lapTime);
      if (this.bestLap === 0 || lapTime < this.bestLap) this.bestLap = lapTime;
      this.lapStart = this.time;
      this.cpHit = 0;
      this.pushEvent({ type: "lap", value: lapTime });
      this.lap++;
      if (this.lap > this.laps) {
        this.phase = "finished";
        this.totalTime = this.time;
        this.boosting = false;
        this.pushEvent({ type: "finish" });
        this.say("FINISH");
        this.computePosition();
      } else {
        this.say(this.lap === this.laps ? "FINAL LAP" : "LAP " + this.lap + " / " + this.laps);
      }
    } else {
      this.cpHit = 0;
      this.say("CHECKPOINT MISSED");
    }
    this.computePosition();
  }

  private prevFrameS: number | undefined;

  private computePosition(): void {
    if (this.mode !== "championship") {
      this.position = 1;
      this.field = 1;
      return;
    }
    const mine = this.progressOf(this.lap, this.s);
    let ahead = 0;
    for (const ai of this.ai) {
      const theirs = ai.finished ? Infinity : this.progressOf(ai.lap, ai.s);
      if (ai.finished) {
        ahead++;
        continue;
      }
      if (theirs > mine) ahead++;
    }
    this.position = ahead + 1;
    this.field = this.ai.length + 1;
  }

  private recordFrame(dt: number): void {
    this.recAccum += dt;
    if (this.recAccum < 1 / GHOST_RATE) return;
    this.recAccum = 0;
    this.recording.push({
      t: this.time,
      s: this.s,
      u: this.u,
      v: this.v,
      yaw: this.yaw,
      air: this.airborne ? 1 : 0,
    });
    if (this.recording.length > 20 * 60 * 8) this.recording.shift();
  }

  private say(text: string): void {
    this.message = text;
    this.messageAge = 0;
  }

  private pushEvent(e: RaceEvent): void {
    if (this.events.length < 24) this.events.push(e);
  }

  drainEvents(): RaceEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  hud(): HudState {
    return {
      speed: Math.round((this.airborne ? this.airVel.length() : this.vs) * 3.6),
      topSpeed: Math.round(this.vehicle.topSpeed * this.vehicle.boostPower * 3.6),
      boost: this.boost / this.vehicle.boost,
      boostMax: this.vehicle.boost,
      boosting: this.boosting,
      lap: Math.min(this.lap, this.laps),
      laps: this.laps,
      position: this.position,
      field: this.field,
      raceTime: this.phase === "finished" ? this.totalTime : this.time,
      lapTime: this.phase === "finished" ? this.lapTimes[this.lapTimes.length - 1] ?? 0 : this.time - this.lapStart,
      bestLap: this.bestLap,
      checkpoint: this.cpHit,
      checkpoints: CKPT_COUNT,
      countdown: Math.max(0, this.countdown),
      airborne: this.airborne,
      drift: this.driftCharge,
      wrongWay: false,
      message: this.message,
      messageAge: this.messageAge,
    };
  }

  result(): RaceResult {
    const laps = this.lapTimes;
    return {
      mode: this.mode,
      trackId: this.spec.id,
      vehicleId: this.vehicle.id,
      difficulty: this.cfg.difficulty,
      totalTime: this.totalTime || this.time,
      bestLap: this.bestLap,
      lapTimes: laps,
      position: this.position,
      field: this.mode === "championship" ? this.ai.length + 1 : 1,
      finished: this.phase === "finished",
      medal: null,
      isRecord: false,
      points: 0,
      topSpeed: this.topSpeedSeen,
      collisions: this.collisions,
      airtime: this.airTimeTotal,
      boostTime: this.boostTime,
      driftTime: this.driftTotal,
      opponents: this.ai.map((a) => ({ name: a.name, progress: this.progressOf(a.lap, a.s) })),
    };
  }

  /** Recording of the fastest lap of the run, ready to save as a ghost. */
  bestGhost(): Ghost | null {
    if (this.lapTimes.length === 0 || this.bestLap <= 0) return null;
    const idx = this.lapTimes.indexOf(this.bestLap);
    return idx >= 0 ? this.ghostFromLap(idx) : null;
  }
}

function basisQuat(forward: THREE.Vector3, up: THREE.Vector3, pitch: number): THREE.Quaternion {
  const f = forward.clone().normalize();
  const u0 = up.clone().addScaledVector(f, -up.dot(f));
  if (u0.lengthSq() < 1e-5) u0.set(0, 1, 0).addScaledVector(f, -f.y);
  u0.normalize();
  const right = new THREE.Vector3().crossVectors(u0, f.clone().negate());
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const u = new THREE.Vector3().crossVectors(f.clone().negate(), right).normalize();
  const m = new THREE.Matrix4().makeBasis(right, u, f.clone().negate());
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (pitch !== 0) {
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch));
  }
  return q;
}
