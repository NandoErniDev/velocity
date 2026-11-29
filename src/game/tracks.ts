export type Theme = "cloudline" | "neongrid" | "abyss" | "redhorizon" | "gravityloop";

export interface TrackPoint {
  /** world position */
  p: [number, number, number];
  /** width multiplier at this control point */
  w?: number;
  /** bank angle in radians at this control point */
  b?: number;
  /** the frame is carried by parallel transport here (vertical loops) */
  loop?: boolean;
}

export interface BoostPad {
  /** fraction of the lap [0..1] */
  at: number;
  /** lateral offset in metres */
  u: number;
  /** lateral size in metres */
  size: number;
  /** +1 charge, -0.5 for a hazard vent */
  strength?: number;
}

export interface Obstacle {
  at: number;
  amp: number;
  speed: number;
  phase: number;
  kind?: "slider" | "gate" | "piston";
  width?: number;
}

export interface Ramp {
  at: number;
  /** metres of kicker */
  length: number;
  /** launch strength scale */
  power: number;
}

export interface Palette {
  surface: number;
  surfaceDark: number;
  line: number;
  glow: number;
  rail: number;
  fog: number;
  zenith: number;
  horizon: number;
  sun: number;
  ambient: number;
  key: number;
  floor: number;
}

export interface TrackSpec {
  id: string;
  name: string;
  number: string;
  subtitle: string;
  theme: Theme;
  description: string;
  laps: number;
  points: TrackPoint[];
  width: number;
  sway: number;
  palette: Palette;
  pads: BoostPad[];
  obstacles: Obstacle[];
  ramps: Ramp[];
  /** medal targets in seconds for a full race */
  medals: { gold: number; silver: number; bronze: number };
  aiPace: [number, number, number];
  unlockRound: number;
}

const tonal = (
  surface: number,
  surfaceDark: number,
  line: number,
  glow: number,
  rail: number,
  fog: number,
  zenith: number,
  horizon: number,
  sun: number,
  ambient: number,
  key: number,
  floor: number,
): Palette => ({
  surface,
  surfaceDark,
  line,
  glow,
  rail,
  fog,
  zenith,
  horizon,
  sun,
  ambient,
  key,
  floor,
});

export const TRACKS: TrackSpec[] = [
  {
    id: "cloudline",
    name: "CLOUDLINE",
    number: "01",
    subtitle: "Above the weather",
    theme: "cloudline",
    description:
      "A long, generous ribbon strung between cloud towers. Wide sweepers, one committed drop and enough boost to keep the horizon tilted. The academy's favourite.",
    laps: 3,
    width: 26,
    sway: 1,
    palette: tonal(
      0x1b2637,
      0x0a1119,
      0x8fe9ff,
      0x49c6ff,
      0x9be9ff,
      0x7fa8c4,
      0x123a63,
      0x86b6d8,
      0xfff2d6,
      0x9dc0dc,
      0xfff6e6,
      0x14293d,
    ),
    points: [
      { p: [0, 96, 0] },
      { p: [190, 100, 52], b: 0.08 },
      { p: [390, 106, 168], b: 0.16 },
      { p: [520, 114, 342], b: 0.2 },
      { p: [512, 120, 540], b: 0.14 },
      { p: [400, 124, 690], b: 0.04 },
      { p: [222, 126, 782] },
      { p: [48, 122, 792], b: -0.1 },
      { p: [-102, 114, 704], b: -0.22 },
      { p: [-176, 106, 552], b: -0.2 },
      { p: [-132, 100, 388], b: -0.1 },
      { p: [-160, 96, 222], b: 0.02 },
      { p: [-104, 94, 80] },
    ],
    pads: [
      { at: 0.03, u: 0, size: 8 },
      { at: 0.29, u: -5, size: 6 },
      { at: 0.46, u: 4, size: 6 },
      { at: 0.63, u: 0, size: 7 },
      { at: 0.86, u: 5, size: 6 },
    ],
    obstacles: [
      { at: 0.19, amp: 8.5, speed: 0.38, phase: 0 },
      { at: 0.53, amp: 10, speed: 0.3, phase: 1.6 },
      { at: 0.74, amp: 8, speed: 0.45, phase: 3.1 },
    ],
    ramps: [
      { at: 0.36, length: 34, power: 1 },
      { at: 0.66, length: 28, power: 0.85 },
    ],
    medals: { gold: 70, silver: 78, bronze: 90 },
    aiPace: [0.62, 0.72, 0.82],
    unlockRound: 0,
  },
  {
    id: "neongrid",
    name: "NEON GRID",
    number: "02",
    subtitle: "Sector 9, after dark",
    theme: "neongrid",
    description:
      "A tight city circuit threaded between reactor blocks. Chicanes, a pair of narrow service lanes and walls that light up when you get it wrong.",
    laps: 3,
    width: 19,
    sway: 0.6,
    palette: tonal(
      0x1a1230,
      0x0a0718,
      0x54f4ff,
      0xff3ea5,
      0xff7ad1,
      0x3d1758,
      0x0a0420,
      0x51216b,
      0xffb0ec,
      0x9a7ad0,
      0xc9a6ff,
      0x151024,
    ),
    points: [
      { p: [0, 62, 0] },
      { p: [150, 62, -34] },
      { p: [286, 64, 26], b: 0.1 },
      { p: [332, 66, 148], b: 0.2 },
      { p: [268, 68, 250], b: 0.22, w: 0.78 },
      { p: [300, 68, 372], b: 0.06, w: 0.78 },
      { p: [198, 66, 452], b: -0.12 },
      { p: [52, 64, 430], b: -0.16 },
      { p: [-44, 62, 322], b: -0.14, w: 0.74 },
      { p: [-24, 60, 190], b: -0.05, w: 0.74 },
      { p: [-128, 58, 108], b: 0.12 },
      { p: [-122, 58, -22], b: 0.06 },
    ],
    pads: [
      { at: 0.055, u: -2, size: 6 },
      { at: 0.24, u: 0, size: 5 },
      { at: 0.4, u: 0, size: 6 },
      { at: 0.58, u: 3, size: 5 },
      { at: 0.78, u: -3, size: 5 },
      { at: 0.92, u: 0, size: 5 },
    ],
    obstacles: [
      { at: 0.12, amp: 6.2, speed: 0.5, phase: 0.4 },
      { at: 0.31, amp: 5.6, speed: 0.62, phase: 2.3, kind: "slider" },
      { at: 0.47, amp: 0, speed: 0.7, phase: 0, kind: "gate", width: 9 },
      { at: 0.68, amp: 6.4, speed: 0.55, phase: 1.1 },
      { at: 0.855, amp: 6, speed: 0.58, phase: 2.6 },
    ],
    ramps: [{ at: 0.62, length: 20, power: 0.7 }],
    medals: { gold: 69, silver: 77, bronze: 88 },
    aiPace: [0.6, 0.7, 0.8],
    unlockRound: 1,
  },
  {
    id: "abyss",
    name: "ABYSS",
    number: "03",
    subtitle: "The dark water",
    theme: "abyss",
    description:
      "Two kilometres of track hung over a lightless ocean. Enormous sweepers, a low bridge that skims the swell, and storms that flash under the deck.",
    laps: 3,
    width: 28,
    sway: 0.8,
    palette: tonal(
      0x18232f,
      0x080d14,
      0x63c8ff,
      0x35ffd2,
      0x6dfff0,
      0x0a1622,
      0x03070e,
      0x0d2a3f,
      0xa8e8ff,
      0x5c8fb8,
      0x9fe6ff,
      0x0b1a26,
    ),
    points: [
      { p: [0, 138, 0] },
      { p: [260, 136, 44] },
      { p: [520, 132, 176], b: 0.12 },
      { p: [700, 128, 386], b: 0.22 },
      { p: [742, 124, 620], b: 0.18 },
      { p: [612, 118, 806], b: 0.02 },
      { p: [412, 112, 884], b: -0.08 },
      { p: [214, 104, 856], b: -0.16, w: 0.6 },
      { p: [122, 98, 700], b: -0.2, w: 0.52 },
      { p: [156, 100, 534], b: -0.12, w: 0.52 },
      { p: [26, 108, 428], b: 0.04 },
      { p: [-126, 118, 300], b: 0.14 },
      { p: [-158, 126, 132] },
    ],
    pads: [
      { at: 0.04, u: 0, size: 9 },
      { at: 0.21, u: -6, size: 7 },
      { at: 0.34, u: 6, size: 7 },
      { at: 0.44, u: 0, size: 8 },
      { at: 0.6, u: -4, size: 7 },
      { at: 0.79, u: 0, size: 7 },
      { at: 0.9, u: 4, size: 7 },
    ],
    obstacles: [
      { at: 0.16, amp: 9, speed: 0.42, phase: 0.8 },
      { at: 0.49, amp: 11, speed: 0.34, phase: 2.2 },
      { at: 0.7, amp: 8, speed: 0.5, phase: 4.1 },
    ],
    ramps: [
      { at: 0.28, length: 30, power: 0.9 },
      { at: 0.55, length: 36, power: 1.05 },
    ],
    medals: { gold: 80, silver: 89, bronze: 102 },
    aiPace: [0.65, 0.75, 0.85],
    unlockRound: 2,
  },
  {
    id: "redhorizon",
    name: "RED HORIZON",
    number: "04",
    subtitle: "Dust, glass and twin suns",
    theme: "redhorizon",
    description:
      "An alien badland circuit cut across the mesas. Two kicker jumps, a long downhill boost lane and corners that hide behind the dust.",
    laps: 3,
    width: 22,
    sway: 1.1,
    palette: tonal(
      0x2c1a18,
      0x150a09,
      0xffd36b,
      0xff6a2b,
      0xffb35c,
      0x4a2018,
      0x2a0f18,
      0xff8a3d,
      0xfff1c2,
      0xffb98a,
      0xffd9a8,
      0x3a1c14,
    ),
    points: [
      { p: [0, 88, 0] },
      { p: [190, 92, -30] },
      { p: [380, 98, 44], b: 0.14 },
      { p: [516, 104, 186], b: 0.22 },
      { p: [508, 112, 356], b: 0.1 },
      { p: [400, 120, 470], b: -0.1 },
      { p: [252, 124, 520], b: -0.2 },
      { p: [96, 118, 486], b: -0.16 },
      { p: [4, 108, 380], b: 0.04, w: 0.8 },
      { p: [-44, 96, 258], b: 0.14 },
      { p: [-166, 90, 164], b: 0.08 },
      { p: [-150, 86, 46] },
    ],
    pads: [
      { at: 0.05, u: 0, size: 8 },
      { at: 0.2, u: 5, size: 6 },
      { at: 0.36, u: -5, size: 6 },
      { at: 0.5, u: 0, size: 7 },
      { at: 0.66, u: 0, size: 7 },
      { at: 0.84, u: -4, size: 6 },
    ],
    obstacles: [
      { at: 0.14, amp: 7.5, speed: 0.46, phase: 1.2 },
      { at: 0.42, amp: 8.5, speed: 0.4, phase: 3.4 },
      { at: 0.73, amp: 7, speed: 0.6, phase: 0.2 },
      { at: 0.9, amp: 0, speed: 0.5, phase: 0, kind: "gate", width: 8 },
    ],
    ramps: [
      { at: 0.3, length: 32, power: 1.1 },
      { at: 0.57, length: 30, power: 1.0 },
    ],
    medals: { gold: 64, silver: 71, bronze: 82 },
    aiPace: [0.63, 0.73, 0.83],
    unlockRound: 3,
  },
  {
    id: "gravityloop",
    name: "GRAVITY LOOP",
    number: "05",
    subtitle: "The trials",
    theme: "gravityloop",
    description:
      "The oldest trial in the sport: a full vertical loop, a wall ride, a blind crest and a final plunge through the ring. Nothing here is comfortable.",
    laps: 3,
    width: 20,
    sway: 1.3,
    palette: tonal(
      0x1d1a2e,
      0x0a0912,
      0x9d7bff,
      0x6dffdc,
      0xa98cff,
      0x140f26,
      0x05030f,
      0x241544,
      0xd9c6ff,
      0x8f7ac9,
      0xc4a6ff,
      0x120c22,
    ),
    points: [
      { p: [-40, 118, -10] },
      { p: [80, 118, 10] },
      { p: [200, 118, 60], b: 0.04 },
      { p: [272, 118, 150], b: 0.1 },
      { p: [292, 118, 242], b: 0.06 },
      // vertical loop: entry heading +Z, radius 42, centre y=160. The loop
      // drifts 30 m along x so the exit does not intersect the entry deck.
      { p: [300, 118, 300], loop: true },
      { p: [303.8, 130.3, 329.7], loop: true },
      { p: [307.5, 160, 342], loop: true },
      { p: [311.3, 189.7, 329.7], loop: true },
      { p: [315, 202, 300], loop: true },
      { p: [318.8, 189.7, 270.3], loop: true },
      { p: [322.5, 160, 258], loop: true },
      { p: [326.3, 130.3, 270.3], loop: true },
      { p: [330, 118, 300], loop: true },
      { p: [370, 112, 380] },
      { p: [430, 104, 470], b: 0.12 },
      { p: [520, 98, 560], b: 0.18 },
      { p: [560, 92, 680], b: 0.14 },
      { p: [480, 88, 790], b: -0.04 },
      { p: [330, 86, 830], b: -0.14 },
      { p: [190, 90, 790], b: -0.16, w: 0.82 },
      { p: [110, 98, 690], b: -0.2, w: 0.82 },
      { p: [60, 106, 570], b: -0.1 },
      { p: [20, 112, 440], b: 0.04 },
      { p: [-30, 116, 300], b: 0.08 },
      { p: [-80, 120, 170], b: 0.06 },
      { p: [-90, 118, 60] },
    ],
    pads: [
      { at: 0.03, u: 0, size: 7 },
      { at: 0.14, u: 0, size: 7 },
      { at: 0.4, u: -4, size: 6 },
      { at: 0.54, u: 4, size: 6 },
      { at: 0.72, u: 0, size: 7 },
      { at: 0.9, u: 0, size: 6 },
    ],
    obstacles: [
      { at: 0.38, amp: 6, speed: 0.48, phase: 1.6 },
      { at: 0.52, amp: 6.5, speed: 0.42, phase: 0.6 },
      { at: 0.68, amp: 7, speed: 0.55, phase: 3.2 },
      { at: 0.86, amp: 0, speed: 0.6, phase: 0, kind: "gate", width: 7 },
    ],
    ramps: [
      { at: 0.44, length: 26, power: 0.95 },
      { at: 0.74, length: 30, power: 1.0 },
    ],
    medals: { gold: 87, silver: 97, bronze: 112 },
    aiPace: [0.66, 0.76, 0.86],
    unlockRound: 4,
  },
];

export const trackById = (id: string): TrackSpec =>
  TRACKS.find((t) => t.id === id) ?? TRACKS[0];
