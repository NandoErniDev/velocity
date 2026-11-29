export type Quality = "low" | "medium" | "high";
export type Difficulty = "rookie" | "pro" | "elite";
export type Mode = "practice" | "timetrial" | "championship";

export type Screen =
  | "menu"
  | "garage"
  | "tracks"
  | "championship"
  | "race"
  | "results"
  | "settings"
  | "records"
  | "achievements";

export type Medal = "bronze" | "silver" | "gold";

export interface HudState {
  speed: number;
  topSpeed: number;
  boost: number;
  boostMax: number;
  boosting: boolean;
  lap: number;
  laps: number;
  position: number;
  field: number;
  raceTime: number;
  lapTime: number;
  bestLap: number;
  checkpoint: number;
  checkpoints: number;
  countdown: number;
  airborne: boolean;
  drift: number;
  wrongWay: boolean;
  message: string;
  messageAge: number;
  /** world-space positions for the minimap */
  blips?: Array<{ x: number; z: number; you: boolean }>;
}

export interface RaceResult {
  mode: Mode;
  trackId: string;
  vehicleId: string;
  difficulty: Difficulty;
  totalTime: number;
  bestLap: number;
  lapTimes: number[];
  position: number;
  field: number;
  finished: boolean;
  medal: Medal | null;
  isRecord: boolean;
  points: number;
  topSpeed: number;
  collisions: number;
  airtime: number;
  boostTime: number;
  driftTime: number;
  opponents?: Array<{ name: string; progress: number }>;
}

export interface RaceConfig {
  trackId: string;
  vehicleId: string;
  difficulty: Difficulty;
  mode: Mode;
  laps: number;
  ghostOn: boolean;
  opponents: number;
  round: number;
}
