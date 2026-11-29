import { useMemo } from "react";
import type { ReactNode } from "react";
import { TRACKS, type TrackSpec } from "../game/tracks";
import { getTrack } from "../game/track";
import type { Medal } from "../game/types";

export function Panel({
  children,
  className = "",
  glow = false,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return <div className={`panel ${glow ? "panel-glow" : ""} ${className}`}>{children}</div>;
}

export function Btn({
  children,
  onClick,
  variant = "ghost",
  disabled = false,
  hint,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <button className={`btn btn-${variant}`} onClick={onClick} disabled={disabled}>
      <span>{children}</span>
      {hint && <em>{hint}</em>}
    </button>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="label">{children}</div>;
}

export function StatBar({ label, value, max = 6 }: { label: string; value: number; max?: number }) {
  return (
    <div className="statbar">
      <span className="statbar-label">{label}</span>
      <span className="statbar-track">
        {Array.from({ length: max }).map((_, i) => (
          <i key={i} className={i < value ? "on" : ""} />
        ))}
      </span>
    </div>
  );
}

export function MedalDot({ medal }: { medal?: Medal }) {
  if (!medal) return <span className="medal medal-none">—</span>;
  return <span className={`medal medal-${medal}`}>{medal === "gold" ? "G" : medal === "silver" ? "S" : "B"}</span>;
}

const projections = new Map<string, TrackProjection>();

export interface TrackProjection {
  viewBox: string;
  path: string;
  project: (x: number, z: number) => [number, number];
  start: [number, number];
}

export function trackProjection(spec: TrackSpec): TrackProjection {
  const hit = projections.get(spec.id);
  if (hit) return hit;
  const frames = getTrack(spec).frames;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const f of frames) {
    minX = Math.min(minX, f.p.x);
    maxX = Math.max(maxX, f.p.x);
    minZ = Math.min(minZ, f.p.z);
    maxZ = Math.max(maxZ, f.p.z);
  }
  const w = 200;
  const h = 130;
  const pad = 12;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) / 2;
  const oz = (h - spanZ * scale) / 2;
  const project = (x: number, z: number): [number, number] => [ox + (x - minX) * scale, oz + (z - minZ) * scale];
  const step = Math.max(1, Math.floor(frames.length / 130));
  const pts: string[] = [];
  for (let i = 0; i < frames.length; i += step) {
    const [x, y] = project(frames[i].p.x, frames[i].p.z);
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  pts.push("Z");
  const start = project(frames[0].p.x, frames[0].p.z);
  const result = { viewBox: `0 0 ${w} ${h}`, path: pts.join(" "), project, start };
  projections.set(spec.id, result);
  return result;
}

export function TrackMap({
  spec,
  blips,
  compact = false,
}: {
  spec: TrackSpec;
  blips?: Array<{ x: number; z: number; you: boolean }>;
  compact?: boolean;
}) {
  const proj = useMemo(() => trackProjection(spec), [spec]);
  return (
    <svg className={`trackmap ${compact ? "compact" : ""}`} viewBox={proj.viewBox} role="img" aria-label={`${spec.name} layout`}>
      <path d={proj.path} className="trackmap-shadow" />
      <path d={proj.path} className="trackmap-line" />
      <circle cx={proj.start[0]} cy={proj.start[1]} r={3.2} className="trackmap-start" />
      {blips?.map((b, i) => {
        const [x, y] = proj.project(b.x, b.z);
        return <circle key={i} cx={x} cy={y} r={b.you ? 4.2 : 3} className={b.you ? "blip you" : "blip"} />;
      })}
    </svg>
  );
}

export function TrackGlyph({ spec }: { spec: TrackSpec }) {
  return <TrackMap spec={spec} compact />;
}

export function TrackName({ id }: { id: string }) {
  const t = TRACKS.find((x) => x.id === id);
  return <>{t ? t.name : id.toUpperCase()}</>;
}
