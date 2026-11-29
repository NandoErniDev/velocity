import * as THREE from "three";
import type { Track } from "./track";
import type { TrackSpec } from "./tracks";
import { makeFloorMaterial, makeSkyMaterial } from "./materials";
import type { Quality } from "./types";

export interface Environment {
  group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const FLOOR_Y: Record<string, number> = {
  cloudline: 34,
  neongrid: 0,
  abyss: 0,
  redhorizon: 0,
  gravityloop: -220,
};

const FOG_DENSITY: Record<string, number> = {
  cloudline: 0.00034,
  neongrid: 0.00095,
  abyss: 0.00046,
  redhorizon: 0.00058,
  gravityloop: 0.00026,
};

export function fogDensityFor(spec: TrackSpec): number {
  return FOG_DENSITY[spec.theme] ?? 0.0004;
}

export function buildEnvironment(spec: TrackSpec, track: Track, quality: Quality): Environment {
  const group = new THREE.Group();
  group.name = "environment";
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const rand = rng(spec.name.length * 977 + spec.points.length * 31);
  const density = fogDensityFor(spec);
  const floorY = FLOOR_Y[spec.theme] ?? 0;

  // ---- sky ---------------------------------------------------------------
  const skyGeo = keep(new THREE.SphereGeometry(6000, 40, 24));
  const skyMat = keep(makeSkyMaterial(spec.theme, spec.palette));
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  group.add(sky);

  // ---- deck / ground -----------------------------------------------------
  const floorGeo = keep(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2));
  const floorMat = keep(makeFloorMaterial(spec.theme, spec.palette, density));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = floorY;
  floor.frustumCulled = false;
  group.add(floor);

  // ---- lights ------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(spec.palette.horizon, spec.palette.surfaceDark, 1.15);
  group.add(hemi);
  const key = new THREE.DirectionalLight(spec.palette.key, 2.2);
  key.position.set(260, 420, -320);
  group.add(key);
  const fill = new THREE.DirectionalLight(spec.palette.glow, 0.9);
  fill.position.set(-320, 180, 260);
  group.add(fill);

  // ---- scenery -----------------------------------------------------------
  const scatterCount = quality === "low" ? 70 : quality === "medium" ? 130 : 190;
  const meshes: Array<{ mesh: THREE.InstancedMesh; spin: number }> = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();

  const place = (count: number, minOff: number, maxOff: number, ySpread: number, yBase: number) => {
    const spots: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    for (let i = 0; i < count; i++) {
      const f = track.frames[Math.floor(rand() * track.frames.length)];
      const side = rand() < 0.5 ? -1 : 1;
      const off = minOff + rand() * (maxOff - minOff);
      const p = f.p.clone().addScaledVector(f.l, side * off);
      spots.push({
        x: p.x,
        y: yBase + rand() * ySpread,
        z: p.z,
        yaw: rand() * Math.PI * 2,
      });
    }
    return spots;
  };

  const addInstances = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    spots: Array<{ x: number; y: number; z: number; yaw: number }>,
    size: (i: number) => THREE.Vector3,
  ) => {
    const mesh = new THREE.InstancedMesh(keep(geo), mat, spots.length);
    spots.forEach((sp, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw);
      pos.set(sp.x, sp.y, sp.z);
      m4.compose(pos, q, size(i));
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    meshes.push({ mesh, spin: 0 });
    return mesh;
  };

  if (spec.theme === "cloudline") {
    const rockMat = keep(new THREE.MeshStandardMaterial({ color: 0x33465a, roughness: 0.95, flatShading: true }));
    const spots = place(scatterCount, 170, 1100, 150, -30);
    addInstances(new THREE.IcosahedronGeometry(1, 0), rockMat, spots, (i) => {
      const s = 16 + (i % 7) * 13;
      return new THREE.Vector3(s * 0.85, s * (0.45 + ((i % 5) * 0.14)), s * 0.85);
    });
    const towerMat = keep(
      new THREE.MeshStandardMaterial({
        color: 0x1a2431,
        metalness: 0.6,
        roughness: 0.45,
        emissive: new THREE.Color(spec.palette.glow),
        emissiveIntensity: 0.1,
      }),
    );
    const towers = place(quality === "low" ? 8 : 18, 900, 2600, 200, -40);
    addInstances(new THREE.BoxGeometry(1, 1, 1), towerMat, towers, (i) => {
      const h = 70 + (i % 6) * 42;
      return new THREE.Vector3(18 + (i % 4) * 9, h, 18 + (i % 3) * 8);
    });
  } else if (spec.theme === "neongrid") {
    const blockMat = keep(
      new THREE.MeshStandardMaterial({
        color: 0x14101f,
        metalness: 0.85,
        roughness: 0.35,
        emissive: new THREE.Color(0x3a1250),
        emissiveIntensity: 0.95,
      }),
    );
    const spots = place(scatterCount + 40, 110, 560, 0, 0);
    const blockSize = (i: number): THREE.Vector3 => {
      const h = 42 + (i % 9) * 20;
      return new THREE.Vector3(18 + (i % 5) * 8, h, 18 + (i % 4) * 10);
    };
    addInstances(new THREE.BoxGeometry(1, 1, 1), blockMat, spots, blockSize);
    // three lit neon bands per tower so the skyline reads at speed
    const bandMat = keep(
      new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.palette.glow), transparent: true, opacity: 0.7 }),
    );
    const bandSpots: typeof spots = [];
    spots.forEach((sp, i) => {
      const size = blockSize(i);
      for (const f of [0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.94]) {
        bandSpots.push({ x: sp.x, y: sp.y + size.y * f, z: sp.z, yaw: sp.yaw });
      }
    });
    addInstances(new THREE.BoxGeometry(1, 0.4, 1), bandMat, bandSpots, (i) => {
      const size = blockSize(Math.floor(i / 7));
      return new THREE.Vector3(size.x * 1.05, 1.2, size.z * 1.05);
    });
    // ground haze planes
    const hazeMat = keep(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(spec.palette.horizon),
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    for (let i = 0; i < 3; i++) {
      const haze = new THREE.Mesh(keep(new THREE.PlaneGeometry(6000, 6000)), hazeMat);
      haze.rotation.x = Math.PI / 2;
      haze.position.y = 8 + i * 14;
      group.add(haze);
    }
  } else if (spec.theme === "abyss") {
    const rockMat = keep(new THREE.MeshStandardMaterial({ color: 0x0d1b26, roughness: 0.95, flatShading: true }));
    const spots = place(scatterCount, 90, 760, 60, 0);
    addInstances(new THREE.CylinderGeometry(0.6, 1, 1, 6, 1), rockMat, spots, (i) => {
      const s = 16 + (i % 8) * 12;
      return new THREE.Vector3(s, 70 + (i % 6) * 40, s);
    });
    const lightMat = keep(
      new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.palette.line), transparent: true, opacity: 0.9 }),
    );
    const dots = place(quality === "low" ? 30 : 80, 60, 900, 6, 2);
    addInstances(new THREE.SphereGeometry(1, 6, 6), lightMat, dots, () => new THREE.Vector3(1.6, 1.6, 1.6));
  } else if (spec.theme === "redhorizon") {
    const mesaMat = keep(
      new THREE.MeshStandardMaterial({ color: 0x53251a, roughness: 1, flatShading: true }),
    );
    const spots = place(scatterCount, 90, 900, 30, 0);
    addInstances(new THREE.CylinderGeometry(0.7, 1, 1, 7, 1), mesaMat, spots, (i) => {
      const s = 40 + (i % 7) * 26;
      return new THREE.Vector3(s, 50 + (i % 6) * 32, s);
    });
    const archMat = keep(
      new THREE.MeshStandardMaterial({ color: 0x3a1a12, roughness: 0.9, flatShading: true }),
    );
    const arches = place(quality === "low" ? 10 : 22, 150, 700, 40, 0);
    addInstances(new THREE.TorusGeometry(1, 0.22, 5, 12, Math.PI), archMat, arches, (i) => {
      const s = 26 + (i % 5) * 14;
      return new THREE.Vector3(s, s, s);
    });
  } else {
    const ringMat = keep(
      new THREE.MeshStandardMaterial({
        color: 0x2a2440,
        metalness: 0.8,
        roughness: 0.4,
        emissive: new THREE.Color(spec.palette.glow),
        emissiveIntensity: 0.35,
      }),
    );
    const spots = place(quality === "low" ? 26 : 60, 130, 800, 220, 40);
    addInstances(new THREE.TorusGeometry(1, 0.06, 4, 20), ringMat, spots, (i) => {
      const s = 40 + (i % 6) * 26;
      return new THREE.Vector3(s, s, s);
    });
    const rockMat = keep(new THREE.MeshStandardMaterial({ color: 0x1a1526, roughness: 0.9, flatShading: true }));
    const rocks = place(scatterCount, 100, 900, 300, 0);
    addInstances(new THREE.IcosahedronGeometry(1, 0), rockMat, rocks, (i) => {
      const s = 12 + (i % 6) * 10;
      return new THREE.Vector3(s, s, s);
    });
  }

  const update = (time: number) => {
    // subtle drifting for the floating set
    if (spec.theme === "gravityloop") {
      for (const m of meshes) m.mesh.rotation.y = time * 0.02;
    }
    if (spec.theme === "abyss") {
      const pulse = 0.6 + 0.4 * Math.sin(time * 0.7);
      (sky.material as THREE.ShaderMaterial).uniforms.uSunColor.value.setRGB(0.5 * pulse, 0.8 * pulse, 1.0 * pulse);
    }
  };

  return {
    group,
    update,
    dispose() {
      for (const d of disposables) d.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry?.dispose();
      });
    },
  };
}
