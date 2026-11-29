import * as THREE from "three";
import type { TrackPoint, TrackSpec } from "./tracks";

const UP = new THREE.Vector3(0, 1, 0);
const SUB = 34;
const FEATHER = 5;

export interface SurfaceFrame {
  s: number;
  p: THREE.Vector3;
  t: THREE.Vector3;
  n: THREE.Vector3;
  l: THREE.Vector3;
  width: number;
  bank: number;
  kappa: number;
}

export interface Projection {
  s: number;
  u: number;
  v: number;
}

function catmullScalar(vals: number[], x: number): number {
  const n = vals.length;
  const i = Math.floor(x);
  const f = x - i;
  const p0 = vals[(i - 1 + n) % n];
  const p1 = vals[i % n];
  const p2 = vals[(i + 1) % n];
  const p3 = vals[(i + 2) % n];
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * f +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
      (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f)
  );
}

/**
 * A closed circuit built from hand-placed control points.
 *
 * The frame is the world-up projection nearly everywhere (so the surface never
 * twists over a lap). Through marked vertical-loop sections the frame is
 * carried by parallel transport, so the "floor" follows the inside of the loop
 * and the craft can drive upside down.
 */
export class Track {
  readonly spec: TrackSpec;
  readonly frames: SurfaceFrame[] = [];
  readonly length: number;
  readonly controls: TrackPoint[];

  constructor(spec: TrackSpec) {
    this.spec = spec;
    this.controls = spec.points;
    const n = spec.points.length;
    const count = n * SUB;

    const curve = new THREE.CatmullRomCurve3(
      spec.points.map((pt) => new THREE.Vector3(...pt.p)),
      true,
      "catmullrom",
      0.5,
    );

    const widthFactor = spec.points.map((pt) => pt.w ?? 1);
    const bankAngles = spec.points.map((pt) => pt.b ?? 0);
    const loopFlags = spec.points.map((pt) => pt.loop === true);

    const pos: THREE.Vector3[] = [];
    const tan: THREE.Vector3[] = [];
    const width: number[] = [];
    const bank: number[] = [];

    for (let i = 0; i < count; i++) {
      const t = i / count;
      pos.push(curve.getPoint(t));
      tan.push(curve.getTangent(t).normalize());
      const cx = (i / count) * n;
      width.push(spec.width * Math.max(0.35, catmullScalar(widthFactor, cx)));
      bank.push(catmullScalar(bankAngles, cx));
    }

    // World-up reference normals.
    const nUp: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const v = UP.clone().addScaledVector(tan[i], -UP.dot(tan[i]));
      if (v.lengthSq() < 1e-5) v.set(0, 0, 1).addScaledVector(tan[i], -tan[i].z);
      nUp.push(v.normalize());
    }

    const normals = nUp.map((v) => v.clone());

    // Mark sample ranges that belong to loop control points.
    const marked = new Array<boolean>(count).fill(false);
    for (let i = 0; i < count; i++) {
      const seg = Math.floor(i / SUB);
      if (loopFlags[seg] || loopFlags[(seg + 1) % n]) marked[i] = true;
    }
    const ranges: Array<[number, number]> = [];
    let start = -1;
    for (let i = 0; i < count; i++) {
      if (marked[i] && start < 0) start = i;
      if (!marked[i] && start >= 0) {
        ranges.push([start, i - 1]);
        start = -1;
      }
    }
    if (start >= 0) ranges.push([start, count - 1]);

    for (const [a, b] of ranges) {
      if (b - a < 2) continue;
      const from = (a - FEATHER + count) % count;
      const to = (b + FEATHER) % count;
      const transport: THREE.Vector3[] = [nUp[from].clone()];
      let idx = from;
      for (let guard = 0; guard < count; guard++) {
        const prev = idx;
        idx = (idx + 1) % count;
        const q = new THREE.Quaternion().setFromUnitVectors(tan[prev], tan[idx]);
        const next = transport[transport.length - 1].clone().applyQuaternion(q);
        next.addScaledVector(tan[idx], -next.dot(tan[idx])).normalize();
        transport.push(next);
        if (idx === to) break;
      }
      let k = 0;
      idx = from;
      for (let guard = 0; guard < count; guard++) {
        const coreStart = (a - from + count) % count;
        const coreEnd = coreStart + (b - a + count) % count;
        const rel = (idx - from + count) % count;
        const w =
          rel >= coreStart && rel <= coreEnd
            ? 1
            : Math.max(0, 1 - Math.min(Math.abs(rel - coreStart), Math.abs(rel - coreEnd)) / FEATHER);
        if (w > 0) {
          normals[idx].copy(nUp[idx]).lerp(transport[Math.min(k, transport.length - 1)], w).normalize();
        }
        k++;
        if (idx === to) break;
        idx = (idx + 1) % count;
      }
    }

    // ---- assemble frames ---------------------------------------------------
    const raw: SurfaceFrame[] = [];
    let s = 0;
    for (let i = 0; i < count; i++) {
      const nrm = normals[i].clone();
      nrm.addScaledVector(tan[i], -nrm.dot(tan[i]));
      if (nrm.lengthSq() < 1e-6) nrm.copy(nUp[i]);
      nrm.normalize();
      if (Math.abs(bank[i]) > 1e-5) {
        nrm.applyAxisAngle(tan[i], bank[i]);
        nrm.addScaledVector(tan[i], -nrm.dot(tan[i])).normalize();
      }
      const lat = new THREE.Vector3().crossVectors(tan[i], nrm).normalize();
      raw.push({
        s,
        p: pos[i].clone(),
        t: tan[i].clone(),
        n: nrm,
        l: lat,
        width: width[i],
        bank: bank[i],
        kappa: 0,
      });
      if (i > 0) s += pos[i].distanceTo(pos[i - 1]);
    }
    const total = s + pos[0].distanceTo(pos[count - 1]);

    for (let i = 0; i < count; i++) {
      const prev = raw[(i - 1 + count) % count];
      const next = raw[(i + 1) % count];
      let ds = next.s - prev.s;
      if (ds <= 0) ds += total;
      const angle = signedAngle(prev.t, next.t, raw[i].l);
      raw[i].kappa = angle / Math.max(1e-3, ds);
    }

    this.frames = raw;
    this.length = total;
  }

  /** Interpolated surface frame at arc length s. */
  at(s: number): SurfaceFrame {
    const L = this.length;
    const n = this.frames.length;
    let v = s % L;
    if (v < 0) v += L;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.frames[mid].s <= v) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const j = (i + 1) % n;
    const s0 = this.frames[i].s;
    const s1 = j === 0 ? L : this.frames[j].s;
    const f = Math.max(0, Math.min(1, (v - s0) / Math.max(1e-4, s1 - s0)));
    const a = this.frames[i];
    const b = this.frames[j];
    return {
      s: v,
      p: a.p.clone().lerp(b.p, f),
      t: a.t.clone().lerp(b.t, f).normalize(),
      n: a.n.clone().lerp(b.n, f).normalize(),
      l: a.l.clone().lerp(b.l, f).normalize(),
      width: a.width + (b.width - a.width) * f,
      bank: a.bank + (b.bank - a.bank) * f,
      kappa: a.kappa + (b.kappa - a.kappa) * f,
    };
  }

  worldAt(s: number, u: number, v: number): THREE.Vector3 {
    const f = this.at(s);
    return f.p.clone().addScaledVector(f.l, u).addScaledVector(f.n, v);
  }

  /** Project a world point onto the track around a hint arc length. */
  nearest(pos: THREE.Vector3, hintS: number, window = 90): Projection {
    const L = this.length;
    const n = this.frames.length;
    const step = L / n;
    const half = Math.max(1, Math.ceil(window / step));
    const center = Math.round((((hintS % L) + L) % L) / step);
    let best = hintS;
    let bestCost = Infinity;
    for (let k = -half; k <= half; k++) {
      const i = ((center + k) % n + n) % n;
      const fr = this.frames[i];
      const dx = pos.x - fr.p.x;
      const dy = pos.y - fr.p.y;
      const dz = pos.z - fr.p.z;
      const du = dx * fr.l.x + dy * fr.l.y + dz * fr.l.z;
      const dn = dx * fr.n.x + dy * fr.n.y + dz * fr.n.z;
      const along = dx * fr.t.x + dy * fr.t.y + dz * fr.t.z;
      const cost = du * du + 0.35 * dn * dn + along * along * 0.02 + Math.abs(k) * 0.4;
      if (cost < bestCost) {
        bestCost = cost;
        best = fr.s;
      }
    }
    let f = this.at(best);
    let s = best + pos.clone().sub(f.p).dot(f.t);
    f = this.at(s);
    s += pos.clone().sub(f.p).dot(f.t);
    f = this.at(s);
    const off = pos.clone().sub(f.p);
    return { s: ((s % L) + L) % L, u: off.dot(f.l), v: off.dot(f.n) };
  }

  halfWidthAt(s: number, margin = 1.7): number {
    return Math.max(2.6, this.at(s).width * 0.5 - margin);
  }

  get bounds(): { min: THREE.Vector3; max: THREE.Vector3 } {
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const f of this.frames) {
      min.min(f.p);
      max.max(f.p);
    }
    return { min, max };
  }

  /** Smallest distance between sections that are far apart along the lap. */
  selfClearance(): number {
    const n = this.frames.length;
    let min = Infinity;
    for (let i = 0; i < n; i += 2) {
      for (let j = i + 2; j < n; j += 2) {
        const wrapDist = Math.min(Math.abs(i - j), n - Math.abs(i - j));
        if (wrapDist < 40) continue;
        const d = this.frames[i].p.distanceTo(this.frames[j].p);
        if (d < min) min = d;
      }
    }
    return min;
  }
}

function signedAngle(a: THREE.Vector3, b: THREE.Vector3, lat: THREE.Vector3): number {
  const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  const cross = new THREE.Vector3().crossVectors(a, b).dot(lat);
  return cross < 0 ? -angle : angle;
}

const cache = new Map<string, Track>();

export function getTrack(spec: TrackSpec): Track {
  const hit = cache.get(spec.id);
  if (hit) return hit;
  const track = new Track(spec);
  cache.set(spec.id, track);
  return track;
}
