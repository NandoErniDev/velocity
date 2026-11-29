import * as THREE from "three";
import type { Palette, Theme } from "./tracks";

/** One clock drives every animated shader in the scene. */
export const shared = { uTime: { value: 0 } };

const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
`;

const FOG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
vec3 applyFog(vec3 col, vec3 world) {
  float d = length(world - cameraPosition);
  float f = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  return mix(col, uFogColor, clamp(f, 0.0, 1.0));
}
`;

export function makeSurfaceMaterial(p: Palette, fogDensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uBase: { value: new THREE.Color(p.surface) },
      uDark: { value: new THREE.Color(p.surfaceDark) },
      uLine: { value: new THREE.Color(p.line) },
      uGlow: { value: new THREE.Color(p.glow) },
      uFogColor: { value: new THREE.Color(p.fog) },
      uFogDensity: { value: fogDensity },
      uLight: { value: new THREE.Vector3(0.4, 0.9, 0.2) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uBase;
      uniform vec3 uDark;
      uniform vec3 uLine;
      uniform vec3 uGlow;
      uniform vec3 uLight;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      ${FOG}
      void main() {
        vec2 uv = vUv;
        float across = abs(uv.x - 0.5) * 2.0;

        vec3 col = mix(uDark, uBase, 0.9 + 0.1 * sin(uv.y * 6.2831));
        // longitudinal seams
        float seam = smoothstep(0.96, 1.0, abs(sin(uv.x * 3.14159 * 8.0)));
        col += uBase * seam * 0.35;
        // transverse panel joints
        float joint = smoothstep(0.965, 1.0, fract(uv.y * 0.5));
        col += uBase * joint * 0.9;

        // lane dashes hugging the racing line
        float lanes = smoothstep(0.988, 1.0, abs(sin(uv.x * 3.14159 * 6.0)));
        float dash = step(0.45, fract(uv.y * 0.75 - uTime * 0.35));
        col += uLine * lanes * dash * 0.5;

        // glowing deck edges
        float edge = smoothstep(0.84, 1.0, across);
        col += uGlow * edge * (0.85 + 0.25 * sin(uTime * 3.0 + uv.y * 3.0));

        // energy pulse running with the traffic
        float pulse = smoothstep(0.9, 1.0, fract(uv.y * 0.1 - uTime * 0.07));
        col += uGlow * pulse * 0.16;

        // faint scan shimmer
        col += uGlow * 0.03 * sin(uv.y * 120.0 + uTime * 6.0);

        float diff = 0.62 + 0.38 * max(dot(normalize(vNormal), normalize(uLight)), 0.0);
        col *= diff;
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
}

export function makeRailMaterial(color: number, fogDensity: number, fogColor: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uGlow: { value: new THREE.Color(color) },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogDensity: { value: fogDensity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uGlow;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${FOG}
      void main() {
        float h = vUv.x;
        float dash = smoothstep(0.35, 0.5, fract(vUv.y * 0.6 - uTime * 0.85));
        float fade = 1.0 - h * h;
        float alpha = (0.14 + 0.86 * dash) * fade;
        vec3 col = mix(uGlow * 0.45, uGlow * 1.6, dash) * fade;
        float d = length(vWorld - cameraPosition);
        alpha *= exp(-uFogDensity * uFogDensity * d * d * 1.4);
        gl_FragColor = vec4(col, alpha * 0.62);
      }
    `,
  });
}

export function makePadMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uGlow: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uGlow;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        float chevron = abs(fract(uv.y * 4.0 - uTime * 2.4 + abs(uv.x - 0.5) * 1.6) - 0.5);
        float line = smoothstep(0.42, 0.5, chevron);
        float border = smoothstep(0.42, 0.5, abs(uv.x - 0.5) * 2.0);
        float a = line * 0.9 + border * 0.5;
        vec3 col = uGlow * (1.4 + line);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

export function makeSkyMaterial(theme: Theme, p: Palette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uZenith: { value: new THREE.Color(p.zenith) },
      uHorizon: { value: new THREE.Color(p.horizon) },
      uSunColor: { value: new THREE.Color(p.sun) },
      uSunDir: { value: new THREE.Vector3(0.35, 0.42, -0.84).normalize() },
      uStars: { value: theme === "gravityloop" ? 1 : theme === "neongrid" ? 0.55 : theme === "abyss" ? 0.22 : 0 },
      uNebula: { value: theme === "gravityloop" ? 0.8 : theme === "neongrid" ? 0 : 0.06 },
      uClouds: { value: theme === "cloudline" ? 1 : theme === "redhorizon" ? 0.35 : theme === "abyss" ? 0.5 : 0 },
      uSunSize: { value: theme === "redhorizon" ? 0.045 : 0.022 },
      uPlanet: { value: theme === "gravityloop" ? 1 : 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uStars;
      uniform float uNebula;
      uniform float uClouds;
      uniform float uSunSize;
      uniform float uPlanet;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.42, 1.0, h), 0.75));
        // horizon bloom
        col += uHorizon * 0.16 * pow(1.0 - abs(d.y), 14.0);

        // sun
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.55, sd);
        col += uSunColor * disc * 1.25;
        col += uSunColor * pow(sd, 24.0) * 0.2;

        // stars
        if (uStars > 0.01) {
          vec3 sp = floor(d * 260.0);
          float star = pow(hash21(sp.xy + sp.z * 7.13), 42.0);
          col += vec3(0.9, 0.95, 1.0) * star * uStars * smoothstep(-0.05, 0.25, d.y) * 2.0;
        }

        // nebula / aurora band
        if (uNebula > 0.01) {
          float band = exp(-pow((d.y - 0.15) * 3.2, 2.0));
          float n = fbm(vec2(atan(d.z, d.x) * 2.4, d.y * 3.0) + uTime * 0.004);
          vec3 neb = mix(vec3(0.22, 0.08, 0.45), vec3(0.05, 0.35, 0.4), n);
          col += neb * band * uNebula * 0.7 * smoothstep(0.2, 0.8, n + 0.25);
        }

        // cloud deck near the horizon
        if (uClouds > 0.01) {
          float band = 1.0 - smoothstep(0.02, 0.62, abs(d.y - 0.03));
          float n = fbm(vec2(atan(d.z, d.x) * 2.0, d.y * 9.0 - uTime * 0.01));
          float c = smoothstep(0.45, 0.85, n) * band;
          col = mix(col, mix(uHorizon, uSunColor, 0.35 + 0.4 * n), c * uClouds * 0.85);
        }

        // gas giant on the loop trials
        if (uPlanet > 0.01) {
          vec3 pc = normalize(vec3(-0.55, 0.28, 0.78));
          float ang = acos(clamp(dot(d, pc), -1.0, 1.0));
          float body = smoothstep(0.24, 0.235, ang);
          vec3 surf = mix(vec3(0.42, 0.24, 0.62), vec3(0.16, 0.28, 0.52), 0.5 + 0.5 * sin(ang * 48.0 + d.x * 6.0));
          col = mix(col, surf * 1.1, body * 0.92);
          col += vec3(0.6, 0.5, 1.0) * smoothstep(0.26, 0.24, ang) * 0.35;
        }

        col = pow(clamp(col, 0.0, 4.0), vec3(0.95));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function makeFloorMaterial(theme: Theme, p: Palette, fogDensity: number): THREE.ShaderMaterial {
  const mode = { cloudline: 0, neongrid: 1, abyss: 2, redhorizon: 3, gravityloop: 4 }[theme];
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uMode: { value: mode },
      uBase: { value: new THREE.Color(p.floor) },
      uGlow: { value: new THREE.Color(p.glow) },
      uHorizon: { value: new THREE.Color(p.horizon) },
      uFogColor: { value: new THREE.Color(p.fog) },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform int uMode;
      uniform vec3 uBase;
      uniform vec3 uGlow;
      uniform vec3 uHorizon;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${NOISE}
      ${FOG}
      void main() {
        vec2 p = vWorld.xz;
        vec3 col = uBase;
        float d = length(vWorld - cameraPosition);

        if (uMode == 0) {
          vec2 q = p * 0.0035 + vec2(uTime * 0.004, uTime * 0.002);
          float n = fbm(q * 3.0);
          float n2 = fbm(q * 9.0 + 4.0);
          float n3 = fbm(q * 26.0 - 2.0);
          float puff = smoothstep(0.34, 0.72, n * 0.55 + n2 * 0.3 + n3 * 0.15);
          vec3 top = mix(uBase, vec3(0.58, 0.68, 0.78), 0.8);
          col = mix(uBase * 0.35, top, puff);
          col += uGlow * 0.07 * smoothstep(0.6, 1.0, n2) * (1.0 - puff);
        } else if (uMode == 1) {
          vec2 grid = abs(fract(p * 0.012) - 0.5);
          float street = smoothstep(0.45, 0.5, max(grid.x, grid.y));
          vec2 fine = abs(fract(p * 0.08) - 0.5);
          float lane = smoothstep(0.47, 0.5, max(fine.x, fine.y));
          col = uBase * 0.7;
          col += uGlow * street * 1.6;
          col += uGlow * lane * 0.16;
          float win = step(0.86, hash21(floor(p * 0.08)));
          col += mix(vec3(0.9, 0.5, 0.9), vec3(0.4, 0.9, 1.0), hash21(floor(p * 0.08) + 3.0)) * win * 0.35;
          col += uHorizon * 0.25;
        } else if (uMode == 2) {
          float w = sin(p.x * 0.02 + uTime * 0.6) * sin(p.y * 0.017 - uTime * 0.45);
          float w2 = sin(p.x * 0.0055 - uTime * 0.3) * cos(p.y * 0.0048 + uTime * 0.22);
          float wave = w * 0.5 + w2 * 0.5;
          col = uBase + vec3(0.02, 0.07, 0.1) * wave;
          float glint = pow(max(wave, 0.0), 12.0);
          col += uGlow * glint * 0.5;
        } else if (uMode == 3) {
          float n = fbm(p * 0.006 + vec2(0.0, uTime * 0.002));
          float dune = smoothstep(0.35, 0.8, n);
          col = mix(uBase * 0.7, uBase * 1.5, dune);
          col += uHorizon * 0.08 * n;
          float crack = 1.0 - smoothstep(0.0, 0.02, abs(fract(n * 5.0) - 0.5));
          col *= 1.0 - crack * 0.2;
        } else {
          float star = pow(hash21(floor(normalize(vWorld).xz * 800.0)), 30.0);
          col = uBase * 0.4 + vec3(star);
        }
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }
    `,
  });
}

/** Additive full-screen pass: radial speed blur, grade, vignette, grain. */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uBoost: { value: 0 },
    uVignette: { value: 0.9 },
    uAberration: { value: 0.0012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeed;
    uniform float uBoost;
    uniform float uVignette;
    uniform float uAberration;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float r = length(dir);

      float blur = uSpeed * 0.03 + uBoost * 0.02;
      vec3 col = vec3(0.0);
      float weight = 0.0;
      for (int i = 0; i < 7; i++) {
        float t = float(i) / 6.0;
        float scale = 1.0 - t * blur * r;
        vec2 suv = 0.5 + dir * scale;
        float w = 1.0 - t * 0.55;
        col += texture2D(tDiffuse, suv).rgb * w;
        weight += w;
      }
      col /= weight;

      // slight chromatic split at speed
      float ab = uAberration * (1.0 + uSpeed * 2.0);
      col.r = mix(col.r, texture2D(tDiffuse, uv + dir * ab).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, uv - dir * ab).b, 0.6);

      // boost warms the frame
      col = mix(col, col * vec3(1.08, 1.0, 0.94), uBoost * 0.9);

      // vignette
      float vig = smoothstep(0.98, 0.28, r);
      col *= mix(1.0, vig, uVignette * 0.75);

      // film grain
      col += (rand(uv * 1024.0 + uTime) - 0.5) * 0.018;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
