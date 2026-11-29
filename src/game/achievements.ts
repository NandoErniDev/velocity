import type { SaveData } from "./progress";
import { totalMedals } from "./progress";
import { TRACKS } from "./tracks";

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  tier: "bronze" | "silver" | "gold";
  check: (d: SaveData) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "ignition",
    name: "IGNITION",
    desc: "Complete your first race.",
    tier: "bronze",
    check: (d) => d.stats.races >= 1,
  },
  {
    id: "cloudline",
    name: "ABOVE THE WEATHER",
    desc: "Finish a race on Cloudline.",
    tier: "bronze",
    check: (d) => (d.bestRace.cloudline ?? 0) > 0,
  },
  {
    id: "neongrid",
    name: "GRID RUNNER",
    desc: "Finish a race on Neon Grid.",
    tier: "bronze",
    check: (d) => (d.bestRace.neongrid ?? 0) > 0,
  },
  {
    id: "abyss",
    name: "INTO THE DEEP",
    desc: "Finish a race on Abyss.",
    tier: "silver",
    check: (d) => (d.bestRace.abyss ?? 0) > 0,
  },
  {
    id: "redhorizon",
    name: "REDLINE",
    desc: "Finish a race on Red Horizon.",
    tier: "silver",
    check: (d) => (d.bestRace.redhorizon ?? 0) > 0,
  },
  {
    id: "gravityloop",
    name: "LOOP MASTER",
    desc: "Finish a race on Gravity Loop.",
    tier: "gold",
    check: (d) => (d.bestRace.gravityloop ?? 0) > 0,
  },
  {
    id: "afterburn",
    name: "AFTERBURN",
    desc: "Spend 45 seconds on boost.",
    tier: "bronze",
    check: (d) => d.stats.boosts >= 45,
  },
  {
    id: "sideways",
    name: "SIDEWAYS",
    desc: "Hold a drift for 25 seconds in total.",
    tier: "silver",
    check: (d) => d.stats.drifts >= 25,
  },
  {
    id: "speed",
    name: "TERMINAL",
    desc: "Reach 620 km/h.",
    tier: "silver",
    check: (d) => d.stats.topSpeed >= 172,
  },
  {
    id: "airtime",
    name: "AIRBORNE",
    desc: "Spend 12 seconds in the air.",
    tier: "bronze",
    check: (d) => d.stats.airtime >= 12,
  },
  {
    id: "season",
    name: "PERFECT SEASON",
    desc: "Take gold on every circuit.",
    tier: "gold",
    check: (d) => TRACKS.every((t) => Object.values(d.medals[t.id] ?? {}).includes("gold")),
  },
  {
    id: "champion",
    name: "CHAMPION",
    desc: "Win the VELOCITY championship.",
    tier: "gold",
    check: (d) => d.championship.complete,
  },
  {
    id: "collector",
    name: "COLLECTOR",
    desc: "Unlock all five craft.",
    tier: "silver",
    check: (d) => d.unlocked.length >= 5,
  },
  {
    id: "veteran",
    name: "VETERAN",
    desc: "Complete 30 timed laps.",
    tier: "bronze",
    check: (d) => d.stats.laps >= 30,
  },
  {
    id: "decorated",
    name: "DECORATED",
    desc: "Collect 8 medals.",
    tier: "gold",
    check: (d) => totalMedals(d) >= 8,
  },
];

export function evaluateAchievements(data: SaveData): AchievementDef[] {
  const gained: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!data.achievements.includes(a.id) && a.check(data)) {
      data.achievements.push(a.id);
      gained.push(a);
    }
  }
  return gained;
}
