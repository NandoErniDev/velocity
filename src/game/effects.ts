import * as THREE from "three";

const vertex = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  attribute vec3 aColor;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vLife = aLife;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (260.0 / max(1.0, -mv.z)) * (0.35 + 0.65 * aLife);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float a = smoothstep(1.0, 0.0, r) * vLife;
    gl_FragColor = vec4(vColor, a * 0.9);
  }
`;

/** One pooled additive point cloud for exhaust, sparks and dust. */
export class ParticleField {
  readonly points: THREE.Points;
  private max: number;
  private positions: Float32Array;
  private velocities: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private sizes: Float32Array;
  private colors: Float32Array;
  private cursor = 0;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(max: number) {
    this.max = max;
    this.positions = new Float32Array(max * 3);
    this.velocities = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max).fill(1);
    this.sizes = new Float32Array(max);
    this.colors = new Float32Array(max * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("aLife", new THREE.BufferAttribute(this.life, 1));
    this.geometry.setAttribute("aSize", new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute("aColor", new THREE.BufferAttribute(this.colors, 3));
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  spawn(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    color: THREE.Color,
    size: number,
    life: number,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const k = i * 3;
    this.positions[k] = position.x;
    this.positions[k + 1] = position.y;
    this.positions[k + 2] = position.z;
    this.velocities[k] = velocity.x;
    this.velocities[k + 1] = velocity.y;
    this.velocities[k + 2] = velocity.z;
    this.colors[k] = color.r;
    this.colors[k + 1] = color.g;
    this.colors[k + 2] = color.b;
    this.life[i] = 1;
    this.maxLife[i] = Math.max(0.02, life);
    this.sizes[i] = size;
  }

  burst(position: THREE.Vector3, color: THREE.Color, count: number, speed: number, size = 1.4): void {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * speed,
        (Math.random() - 0.2) * speed,
        (Math.random() - 0.5) * speed,
      );
      this.spawn(position, v, color, size * (0.5 + Math.random()), 0.4 + Math.random() * 0.5);
    }
  }

  update(dt: number): void {
    const n = this.max;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      const k = i * 3;
      this.life[i] -= dt / this.maxLife[i];
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.positions[k + 1] = -9999;
        continue;
      }
      this.positions[k] += this.velocities[k] * dt;
      this.positions[k + 1] += this.velocities[k + 1] * dt;
      this.positions[k + 2] += this.velocities[k + 2] * dt;
      this.velocities[k] *= 1 - dt * 1.6;
      this.velocities[k + 1] *= 1 - dt * 1.2;
      this.velocities[k + 2] *= 1 - dt * 1.6;
    }
    (this.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute("aLife") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute("aSize") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute("aColor") as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
