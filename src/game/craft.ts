import * as THREE from "three";
import type { VehicleSpec } from "./vehicles";

export interface CraftVisual {
  group: THREE.Group;
  /** local positions of the engine nozzles */
  engines: THREE.Vector3[];
  setBoost(amount: number): void;
  setAirborne(airborne: boolean): void;
  dispose(): void;
}

const underglowShader = {
  uniforms: { uColor: { value: new THREE.Color(0x66f0ff) }, uPower: { value: 0.8 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uPower;
    varying vec2 vUv;
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      float a = 1.0 - smoothstep(0.05, 1.0, d);
      gl_FragColor = vec4(uColor, a * a * 0.55 * uPower);
    }
  `,
};

function hullShape(v: VehicleSpec): THREE.Shape {
  const L = v.shape.length;
  const W = v.shape.width;
  const nose = v.shape.nose;
  const s = new THREE.Shape();
  s.moveTo(0, L * 0.5 * nose);
  s.quadraticCurveTo(W * 0.16, L * 0.3, W * 0.4, L * 0.04);
  s.quadraticCurveTo(W * 0.52, -L * 0.16, W * 0.4, -L * 0.38);
  s.lineTo(W * 0.14, -L * 0.5);
  s.lineTo(-W * 0.14, -L * 0.5);
  s.lineTo(-W * 0.4, -L * 0.38);
  s.quadraticCurveTo(-W * 0.52, -L * 0.12, -W * 0.4, L * 0.04);
  s.quadraticCurveTo(-W * 0.16, L * 0.3, 0, L * 0.5 * nose);
  return s;
}

export function buildCraft(v: VehicleSpec, ghost = false): CraftVisual {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const L = v.shape.length;
  const W = v.shape.width;
  const H = v.shape.height;

  const hullMat = keep(
    ghost
      ? new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x8ff4ff),
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      : new THREE.MeshStandardMaterial({
          color: v.colors.hull,
          metalness: 0.62,
          roughness: 0.34,
          envMapIntensity: 1.1,
        }),
  );
  const accentMat = keep(
    ghost
      ? new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x8ff4ff),
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      : new THREE.MeshStandardMaterial({
          color: v.colors.accent,
          metalness: 0.6,
          roughness: 0.3,
          emissive: new THREE.Color(v.colors.accent),
          emissiveIntensity: 1.5,
        }),
  );
  const trimMat = keep(
    ghost
      ? hullMat
      : new THREE.MeshStandardMaterial({ color: v.colors.trim, metalness: 0.9, roughness: 0.4 }),
  );
  const glowMat = keep(
    new THREE.MeshBasicMaterial({ color: new THREE.Color(v.colors.glow) }),
  );
  const glassMat = keep(
    ghost
      ? hullMat
      : new THREE.MeshStandardMaterial({
          color: 0x0a1420,
          metalness: 0.95,
          roughness: 0.08,
          emissive: new THREE.Color(v.colors.accent),
          emissiveIntensity: 0.25,
        }),
  );

  // ---- hull ---------------------------------------------------------------
  const hullGeo = keep(
    new THREE.ExtrudeGeometry(hullShape(v), {
      depth: H * 0.55,
      bevelEnabled: true,
      bevelThickness: H * 0.12,
      bevelSize: W * 0.05,
      bevelSegments: 2,
      curveSegments: 14,
      steps: 1,
    }),
  );
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, H * 0.42, 0);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  group.add(hull);

  // hull deck sits at depth + bevel above the origin
  const deck = H * 1.09;

  // ---- canopy -------------------------------------------------------------
  const canopyGeo = keep(new THREE.SphereGeometry(1, 20, 14));
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.scale.set(W * 0.3, H * 0.4, L * 0.19);
  canopy.position.set(0, deck - H * 0.12, -L * 0.04);
  group.add(canopy);

  // spine
  const spine = new THREE.Mesh(keep(new THREE.BoxGeometry(W * 0.1, H * 0.08, L * 0.36)), accentMat);
  spine.position.set(0, deck + H * 0.01, L * 0.24);
  group.add(spine);

  // ---- fins ---------------------------------------------------------------
  const finCount = Math.max(1, Math.round(v.shape.fins / 2));
  const finGeo = keep(new THREE.BoxGeometry(W * 0.05, H * 0.62, L * 0.3));
  for (let i = 0; i < finCount; i++) {
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, accentMat);
      fin.position.set(side * W * 0.3, deck + H * 0.22, L * 0.3);
      fin.rotation.z = side * 0.24;
      fin.rotation.x = -0.12;
      group.add(fin);
    }
  }

  // ---- wings --------------------------------------------------------------
  if (v.shape.wings) {
    const wingGeo = keep(new THREE.BoxGeometry(W * 0.55, H * 0.1, L * 0.24));
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(side * W * 0.36, H * 0.62, L * 0.22);
      wing.rotation.y = side * 0.16;
      wing.rotation.z = side * 0.05;
      group.add(wing);
      const tip = new THREE.Mesh(keep(new THREE.BoxGeometry(W * 0.05, H * 0.14, L * 0.2)), accentMat);
      tip.position.set(side * W * 0.62, H * 0.64, L * 0.26);
      group.add(tip);
    }
  }

  // ---- rear wing ----------------------------------------------------------
  const spoiler = new THREE.Mesh(keep(new THREE.BoxGeometry(W * 0.66, H * 0.06, L * 0.14)), trimMat);
  spoiler.position.set(0, deck + H * 0.3, L * 0.42);
  group.add(spoiler);
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(keep(new THREE.BoxGeometry(W * 0.04, H * 0.22, L * 0.12)), accentMat);
    plate.position.set(side * W * 0.33, deck + H * 0.3, L * 0.42);
    group.add(plate);
  }

  // ---- engines ------------------------------------------------------------
  const engineCount = v.shape.engines;
  const engines: THREE.Vector3[] = [];
  const flames: THREE.Mesh[] = [];
  const engineGeo = keep(new THREE.CylinderGeometry(W * 0.11, W * 0.13, L * 0.2, 12).rotateX(Math.PI / 2));
  const discGeo = keep(new THREE.CircleGeometry(W * 0.1, 14));
  const flameGeo = keep(new THREE.ConeGeometry(W * 0.09, 1, 10, 1, true).rotateX(Math.PI / 2));
  for (let i = 0; i < engineCount; i++) {
    const x = engineCount === 1 ? 0 : (i / (engineCount - 1) - 0.5) * W * 0.72;
    const z = L * 0.4;
    const eng = new THREE.Mesh(engineGeo, trimMat);
    eng.position.set(x, H * 0.5, z);
    group.add(eng);
    const ring = new THREE.Mesh(discGeo, accentMat);
    ring.position.set(x, H * 0.5, z + L * 0.101);
    group.add(ring);
    const core = new THREE.Mesh(discGeo, glowMat);
    core.scale.setScalar(0.68);
    core.position.set(x, H * 0.5, z + L * 0.104);
    group.add(core);
    const flame = new THREE.Mesh(
      flameGeo,
      keep(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(v.colors.glow),
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    flame.position.set(x, H * 0.5, z + L * 0.12);
    flame.scale.set(1, 1, 0.8);
    group.add(flame);
    flames.push(flame);
    engines.push(new THREE.Vector3(x, H * 0.5, z + L * 0.1));
  }

  // side strakes
  const strakeGeo = keep(new THREE.BoxGeometry(W * 0.03, H * 0.12, L * 0.5));
  for (const side of [-1, 1]) {
    const strake = new THREE.Mesh(strakeGeo, accentMat);
    strake.position.set(side * W * 0.45, H * 0.66, -L * 0.02);
    group.add(strake);
  }

  // ---- underglow + contact shadow ----------------------------------------
  const underGlowMat = keep(
    new THREE.ShaderMaterial({
      ...underglowShader,
      uniforms: { uColor: { value: new THREE.Color(v.colors.glow) }, uPower: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const underGlow = new THREE.Mesh(keep(new THREE.PlaneGeometry(W * 2.6, L * 1.5).rotateX(-Math.PI / 2)), underGlowMat);
  underGlow.position.y = -1.1;
  underGlow.renderOrder = 5;
  group.add(underGlow);

  const shadow = new THREE.Mesh(
    keep(new THREE.CircleGeometry(W * 0.75, 20).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })),
  );
  shadow.position.y = -1.32;
  group.add(shadow);

  let boostAmount = 0;
  const setBoost = (amount: number) => {
    boostAmount = amount;
    for (const f of flames) {
      const s = 0.55 + amount * 2.6;
      f.scale.set(0.7 + amount * 0.5, 0.7 + amount * 0.5, s);
      f.position.z = L * 0.5 - 0.1 + s * 0.5;
      (f.material as THREE.MeshBasicMaterial).opacity = 0.35 + amount * 0.6;
    }
    underGlowMat.uniforms.uPower.value = 0.75 + boostAmount * 0.8;
    const standard = accentMat as THREE.MeshStandardMaterial;
    if (standard.emissiveIntensity !== undefined) standard.emissiveIntensity = 1.3 + amount * 1.6;
  };
  setBoost(0);

  return {
    group,
    engines,
    setBoost,
    setAirborne(airborne: boolean) {
      shadow.visible = !airborne;
      underGlow.visible = !airborne || ghost;
    },
    dispose() {
      for (const d of disposables) d.dispose();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry?.dispose();
      });
    },
  };
}
