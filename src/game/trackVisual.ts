import * as THREE from "three";
import type { SurfaceFrame, Track } from "./track";
import type { TrackSpec } from "./tracks";
import { makePadMaterial, makeRailMaterial, makeSurfaceMaterial } from "./materials";
import type { Quality } from "./types";

export interface TrackVisual {
  group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Place an object on the deck, local +Y along the surface normal, -Z forward. */
function placeOnSurface(obj: THREE.Object3D, f: SurfaceFrame, u: number, lift: number): void {
  obj.position.copy(f.p).addScaledVector(f.l, u).addScaledVector(f.n, lift);
  const m = new THREE.Matrix4().makeBasis(f.l, f.n, f.t.clone().negate());
  obj.quaternion.setFromRotationMatrix(m);
}

export function buildTrackVisual(track: Track, spec: TrackSpec, quality: Quality, fogDensity: number): TrackVisual {
  const group = new THREE.Group();
  group.name = "track";
  const frames = track.frames;
  const n = frames.length;
  const COLS = quality === "low" ? 5 : 7;
  const cols = COLS;
  const disposables: Array<{ dispose(): void }> = [];

  const keep = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  // ---- deck ---------------------------------------------------------------
  const deckPos = new Float32Array(n * cols * 3);
  const deckNormal = new Float32Array(n * cols * 3);
  const deckUv = new Float32Array(n * cols * 2);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    for (let j = 0; j < cols; j++) {
      const t = j / (cols - 1);
      const u = (t - 0.5) * f.width;
      const k = (i * cols + j) * 3;
      deckPos[k] = f.p.x + f.l.x * u;
      deckPos[k + 1] = f.p.y + f.l.y * u;
      deckPos[k + 2] = f.p.z + f.l.z * u;
      deckNormal[k] = f.n.x;
      deckNormal[k + 1] = f.n.y;
      deckNormal[k + 2] = f.n.z;
      const ki = (i * cols + j) * 2;
      deckUv[ki] = t;
      deckUv[ki + 1] = f.s / 9;
    }
  }
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = i2 * cols + j + 1;
      const d = i2 * cols + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  const deckGeo = keep(new THREE.BufferGeometry());
  deckGeo.setAttribute("position", new THREE.BufferAttribute(deckPos, 3));
  deckGeo.setAttribute("normal", new THREE.BufferAttribute(deckNormal, 3));
  deckGeo.setAttribute("uv", new THREE.BufferAttribute(deckUv, 2));
  deckGeo.setIndex(idx);
  const deckMat = keep(makeSurfaceMaterial(spec.palette, fogDensity));
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.frustumCulled = false;
  group.add(deck);

  // ---- underside slab + skirts -------------------------------------------
  const depth = 2.6;
  const bottomPos = new Float32Array(n * cols * 3);
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    for (let j = 0; j < cols; j++) {
      const t = j / (cols - 1);
      const u = (t - 0.5) * f.width;
      const k = (i * cols + j) * 3;
      bottomPos[k] = f.p.x + f.l.x * u - f.n.x * depth;
      bottomPos[k + 1] = f.p.y + f.l.y * u - f.n.y * depth;
      bottomPos[k + 2] = f.p.z + f.l.z * u - f.n.z * depth;
    }
  }
  const bottomGeo = keep(new THREE.BufferGeometry());
  bottomGeo.setAttribute("position", new THREE.BufferAttribute(bottomPos, 3));
  bottomGeo.setAttribute("normal", new THREE.BufferAttribute(deckNormal, 3));
  bottomGeo.setAttribute("uv", new THREE.BufferAttribute(deckUv, 2));
  const bottomIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = i2 * cols + j + 1;
      const d = i2 * cols + j;
      bottomIdx.push(a, c, b, a, d, c);
    }
  }
  bottomGeo.setIndex(bottomIdx);
  const slabMat = keep(
    new THREE.MeshStandardMaterial({
      color: spec.palette.surfaceDark,
      metalness: 0.85,
      roughness: 0.45,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(spec.palette.glow),
      emissiveIntensity: 0.06,
    }),
  );
  group.add(new THREE.Mesh(bottomGeo, slabMat));

  // skirts: outer walls of the slab
  for (const side of [-1, 1]) {
    const verts: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      const f = frames[i];
      const u = side * f.width * 0.5;
      verts.push(f.p.x + f.l.x * u, f.p.y + f.l.y * u, f.p.z + f.l.z * u);
      verts.push(
        f.p.x + f.l.x * u - f.n.x * depth,
        f.p.y + f.l.y * u - f.n.y * depth,
        f.p.z + f.l.z * u - f.n.z * depth,
      );
      uvs.push(0, f.s / 9, 1, f.s / 9);
      const i2 = (i + 1) % n;
      const a = i * 2;
      index.push(a, a + 1, (i2 * 2) + 1, a, (i2 * 2) + 1, i2 * 2);
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mat = keep(
      new THREE.MeshStandardMaterial({
        color: spec.palette.surfaceDark,
        metalness: 0.9,
        roughness: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ---- energy rails -------------------------------------------------------
  const railMat = keep(makeRailMaterial(spec.palette.glow, fogDensity, spec.palette.fog));
  const railHeight = 1.5;
  for (const side of [-1, 1]) {
    const verts: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      const f = frames[i];
      const u = side * (f.width * 0.5 + 0.15);
      const bx = f.p.x + f.l.x * u;
      const by = f.p.y + f.l.y * u;
      const bz = f.p.z + f.l.z * u;
      verts.push(bx, by, bz);
      verts.push(bx + f.n.x * railHeight, by + f.n.y * railHeight, bz + f.n.z * railHeight);
      uvs.push(0, f.s / 8, 1, f.s / 8);
      const i2 = (i + 1) % n;
      index.push(i * 2, i * 2 + 1, i2 * 2 + 1, i * 2, i2 * 2 + 1, i2 * 2);
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, railMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  // ---- boost pads ---------------------------------------------------------
  const padMat = keep(makePadMaterial(spec.palette.glow));
  const padGeo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  for (const pad of spec.pads) {
    const f = track.at(pad.at * track.length);
    const mesh = new THREE.Mesh(padGeo, padMat);
    placeOnSurface(mesh, f, pad.u, 0.07);
    mesh.scale.set(pad.size, 1, pad.size * 2.8);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ---- gate arches: start / finish and checkpoints -----------------------
  const archMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x101823,
      metalness: 0.9,
      roughness: 0.3,
      emissive: new THREE.Color(spec.palette.glow),
      emissiveIntensity: 1.3,
    }),
  );
  const frameMat = keep(
    new THREE.MeshStandardMaterial({
      color: spec.palette.surfaceDark,
      metalness: 0.8,
      roughness: 0.4,
    }),
  );
  const postGeo = keep(new THREE.BoxGeometry(1.1, 1, 1.1));
  const beamGeo = keep(new THREE.BoxGeometry(1, 1.1, 1.1));

  const buildGate = (sFrac: number, scale: number, bright: boolean) => {
    const f = track.at(sFrac * track.length);
    const g = new THREE.Group();
    g.position.copy(f.p);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), f.t);
    g.quaternion.copy(q);
    const w = f.width;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.scale.set(1, 9 * scale, 1);
      post.position.set(side * (w * 0.5 + 2.2), 4.5 * scale, 0);
      g.add(post);
      const strip = new THREE.Mesh(postGeo, archMat);
      strip.scale.set(0.35, 8.4 * scale, 0.35);
      strip.position.set(side * (w * 0.5 + 2.2), 4.6 * scale, 0.55);
      g.add(strip);
    }
    const beam = new THREE.Mesh(beamGeo, frameMat);
    beam.scale.set(w + 5.5, 1, 1);
    beam.position.set(0, 9 * scale, 0);
    g.add(beam);
    const glowBeam = new THREE.Mesh(beamGeo, archMat);
    glowBeam.scale.set(w + 4.2, 0.3, 0.3);
    glowBeam.position.set(0, 8.6 * scale, 0.4);
    g.add(glowBeam);
    if (bright) {
      const banner = new THREE.Mesh(
        keep(new THREE.PlaneGeometry(w * 0.9, 3.2)),
        keep(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(spec.palette.line),
            transparent: true,
            opacity: 0.4,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      banner.position.set(0, 7 * scale, 0);
      g.add(banner);
    }
    g.frustumCulled = false;
    group.add(g);
    return g;
  };

  buildGate(0, 1.15, true);
  buildGate(0.25, 0.8, false);
  buildGate(0.5, 0.8, false);
  buildGate(0.75, 0.8, false);

  // ---- start line strip ---------------------------------------------------
  const startF = track.at(0);
  const lineMat = keep(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.palette.line),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const line = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), lineMat);
  placeOnSurface(line, startF, 0, 0.05);
  line.scale.set(startF.width, 1, 3.2);
  group.add(line);

  // ---- launch ramps -------------------------------------------------------
  const rampMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x0d1420,
      metalness: 0.8,
      roughness: 0.35,
      emissive: new THREE.Color(spec.palette.glow),
      emissiveIntensity: 0.35,
    }),
  );
  for (const ramp of spec.ramps) {
    const s = ramp.at * track.length;
    const f = track.at(s);
    const geo = keep(new THREE.BoxGeometry(f.width * 0.86, 0.4, ramp.length));
    const m = new THREE.Mesh(geo, rampMat);
    placeOnSurface(m, f, 0, 0.12);
    m.rotateX(0.2);
    m.frustumCulled = false;
    group.add(m);
    const strip = new THREE.Mesh(keep(new THREE.PlaneGeometry(f.width * 0.66, ramp.length * 0.6)), padMat);
    strip.position.copy(m.position).addScaledVector(f.n, 0.3);
    strip.quaternion.copy(m.quaternion);
    group.add(strip);
  }

  // ---- moving obstacles ---------------------------------------------------
  const obstacleMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x1b2433,
      metalness: 0.95,
      roughness: 0.25,
      emissive: new THREE.Color(spec.palette.glow),
      emissiveIntensity: 1.1,
    }),
  );
  const obstacles: Array<{ mesh: THREE.Mesh; base: THREE.Vector3; normal: THREE.Vector3; lateral: THREE.Vector3; obs: TrackSpec["obstacles"][number] }> = [];
  for (const o of spec.obstacles) {
    const s = o.at * track.length;
    const f = track.at(s);
    const width = o.kind === "gate" ? (o.width ?? 7) : 6;
    const geo =
      o.kind === "gate"
        ? keep(new THREE.BoxGeometry(width, 3.4, 0.6))
        : o.kind === "piston"
          ? keep(new THREE.BoxGeometry(3.2, 9, 3.2))
          : keep(new THREE.BoxGeometry(3.4, 3, 2.2));
    const mesh = new THREE.Mesh(geo, obstacleMat);
    const base = f.p.clone();
    const normal = f.n.clone();
    const lateral = f.l.clone();
    placeOnSurface(mesh, f, 0, 1.7);
    mesh.position.copy(base).addScaledVector(normal, 1.7);
    mesh.frustumCulled = false;
    group.add(mesh);
    obstacles.push({ mesh, base, normal, lateral, obs: o });
  }

  // ---- support pylons -----------------------------------------------------
  const pylonCount = quality === "low" ? 26 : quality === "medium" ? 40 : 58;
  const pylonGeo = keep(new THREE.BoxGeometry(2.4, 1, 2.4));
  const pylonMat = keep(
    new THREE.MeshStandardMaterial({
      color: spec.palette.surfaceDark,
      metalness: 0.7,
      roughness: 0.6,
      emissive: new THREE.Color(spec.palette.glow),
      emissiveIntensity: 0.25,
    }),
  );
  const pylons = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  let placed = 0;
  const floorY = spec.theme === "gravityloop" ? -140 : 4;
  for (let k = 0; k < pylonCount; k++) {
    const i = Math.floor((k / pylonCount) * n);
    const f = frames[i];
    if (f.n.y < 0.75) continue;
    const height = Math.max(8, f.p.y - floorY);
    const pos = f.p.clone().addScaledVector(f.n, -depth);
    q.setFromUnitVectors(UP, UP);
    sc.set(1, height, 1);
    m4.compose(new THREE.Vector3(pos.x, pos.y - height * 0.5, pos.z), q, sc);
    pylons.setMatrixAt(placed++, m4);
  }
  pylons.count = placed;
  pylons.instanceMatrix.needsUpdate = true;
  pylons.frustumCulled = false;
  group.add(pylons);

  // ---- animation ----------------------------------------------------------
  const tmp = new THREE.Vector3();
  const update = (time: number) => {
    for (const o of obstacles) {
      const phase = Math.sin(time * o.obs.speed * 2 + o.obs.phase) * o.obs.amp;
      if (o.obs.kind === "piston") {
        const lift = (Math.sin(time * o.obs.speed * 3 + o.obs.phase) * 0.5 + 0.5) * 7;
        o.mesh.position.copy(o.base).addScaledVector(o.normal, 1.6 + lift);
      } else {
        tmp.copy(o.base).addScaledVector(o.lateral, phase).addScaledVector(o.normal, 2.0);
        o.mesh.position.copy(tmp);
      }
      o.mesh.rotateY(0);
    }
  };

  return {
    group,
    update,
    dispose() {
      for (const d of disposables) d.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
        }
      });
    },
  };
}
