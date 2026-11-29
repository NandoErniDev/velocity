import { TRACKS } from "./tracks";
import { VEHICLES } from "./vehicles";
import type { Difficulty, Medal, Quality } from "./types";

export const SAVE_KEY = "velocity.save.v1";
export const SAVE_VERSION = 1;

export interface Ghost {
  /** seconds of the recorded lap */
  time: number;
  trackId: string;
  /** frames per second of the recording */
  rate: number;
  /** flat [s*100, u*100, v*100, yaw*1000, air] per frame */
  frames: number[];
}

export interface SaveData {
  version: number;
  callsign: string;
  unlocked: string[];
  medals: Record<string, Partial<Record<Difficulty, Medal>>>;
  bestRace: Record<string, number>;
  bestLap: Record<string, number>;
  ghosts: Record<string, Ghost>;
  championship: {
    round: number;
    points: number;
    difficulty: Difficulty;
    results: Array<{ trackId: string; position: number; points: number; time: number }>;
    complete: boolean;
    standings: Array<{ name: string; points: number }>;
  };
  achievements: string[];
  settings: {
    quality: Quality;
    ghost: boolean;
    audio: boolean;
    shake: boolean;
    sensitivity: number;
  };
  stats: {
    races: number;
    wins: number;
    distance: number;
    topSpeed: number;
    airtime: number;
    boosts: number;
    drifts: number;
    collisions: number;
    laps: number;
  };
  rivals: Record<string, Array<{ name: string; time: number }>>;
}

const RIVAL_BASE: Record<string, number> = {
  cloudline: 130,
  neongrid: 127,
  abyss: 136,
  redhorizon: 132,
  gravityloop: 146,
};

function seedRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeRivals(trackId: string): Array<{ name: string; time: number }> {
  const rand = seedRandom(trackId.split("").reduce((a, c) => a + c.charCodeAt(0), 7));
  const names = [
    "K. ADEYEMI",
    "S. VOSS",
    "M. OKONKWO",
    "R. TANAKA",
    "L. FERRO",
    "A. NOVAK",
    "J. HALVORSEN",
    "N. DIALLO",
  ];
  return names.map((name, i) => ({
    name,
    time: RIVAL_BASE[trackId] * (0.97 + rand() * 0.13) + i * 0.4,
  }));
}

export function defaultSave(): SaveData {
  const rivals: SaveData["rivals"] = {};
  for (const t of TRACKS) rivals[t.id] = makeRivals(t.id);
  return {
    version: SAVE_VERSION,
    callsign: "PILOT-01",
    unlocked: VEHICLES.filter((v) => v.unlock.kind === "default").map((v) => v.id),
    medals: {},
    bestRace: {},
    bestLap: {},
    ghosts: {},
    championship: {
      round: 0,
      points: 0,
      difficulty: "rookie",
      results: [],
      complete: false,
      standings: [],
    },
    achievements: [],
    settings: { quality: "high", ghost: true, audio: true, shake: true, sensitivity: 1 },
    stats: {
      races: 0,
      wins: 0,
      distance: 0,
      topSpeed: 0,
      airtime: 0,
      boosts: 0,
      drifts: 0,
      collisions: 0,
      laps: 0,
    },
    rivals,
  };
}

export function loadSave(): SaveData {
  if (typeof localStorage === "undefined") return defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaultSave();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      championship: { ...base.championship, ...(parsed.championship ?? {}) },
      medals: { ...parsed.medals },
      rivals: { ...base.rivals, ...(parsed.rivals ?? {}) },
      unlocked: Array.from(new Set([...base.unlocked, ...(parsed.unlocked ?? [])])),
    };
  } catch {
    return defaultSave();
  }
}

export function persist(data: SaveData): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked — progress simply does not persist */
  }
}

export function medalCount(data: SaveData): { gold: number; silver: number; bronze: number } {
  const out = { gold: 0, silver: 0, bronze: 0 };
  for (const tier of Object.values(data.medals)) {
    for (const m of Object.values(tier)) {
      if (m === "gold") out.gold++;
      else if (m === "silver") out.silver++;
      else if (m === "bronze") out.bronze++;
    }
  }
  return out;
}

export const totalMedals = (data: SaveData): number => {
  const c = medalCount(data);
  return c.gold + c.silver + c.bronze;
};

export function medalForTime(trackId: string, seconds: number): Medal {
  const track = TRACKS.find((t) => t.id === trackId);
  if (!track) return "bronze";
  if (seconds <= track.medals.gold) return "gold";
  if (seconds <= track.medals.silver) return "silver";
  return "bronze";
}

export function medalRank(m: Medal | undefined): number {
  return m === "gold" ? 3 : m === "silver" ? 2 : m === "bronze" ? 1 : 0;
}

export function isVehicleUnlocked(data: SaveData, id: string): boolean {
  const spec = VEHICLES.find((v) => v.id === id);
  if (!spec) return false;
  if (spec.unlock.kind === "default") return true;
  if (data.unlocked.includes(id)) return true;
  switch (spec.unlock.kind) {
    case "medals":
      return totalMedals(data) >= spec.unlock.count;
    case "round":
      return data.championship.round + 1 >= spec.unlock.round;
    case "wins":
      return data.stats.wins >= spec.unlock.count;
    default:
      return false;
  }
}

/** Award anything newly earned and return the ids that changed. */
export function refreshUnlocks(data: SaveData): string[] {
  const gained: string[] = [];
  for (const v of VEHICLES) {
    if (!data.unlocked.includes(v.id) && isVehicleUnlocked(data, v.id)) {
      data.unlocked.push(v.id);
      gained.push(v.id);
    }
  }
  return gained;
}

export function formatTime(seconds: number | undefined | null, ms = true): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "--:--.---";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const frac = Math.floor((seconds % 1) * 1000);
  return ms
    ? `${m}:${s.toString().padStart(2, "0")}.${frac.toString().padStart(3, "0")}`
    : `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatLap(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--.---";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${s.toFixed(3).padStart(6, "0")}` : s.toFixed(3);
}

/** Leaderboard rows for a track: fixed rivals plus the player's record. */
export function leaderboard(
  data: SaveData,
  trackId: string,
  playerBest: number | undefined,
): Array<{ name: string; time: number; you: boolean }> {
  const rows = (data.rivals[trackId] ?? []).map((r) => ({ ...r, you: false }));
  if (playerBest && Number.isFinite(playerBest)) {
    rows.push({ name: "YOU", time: playerBest, you: true });
  }
  return rows.sort((a, b) => a.time - b.time).slice(0, 9);
}

export type { Difficulty, Medal, Quality };
