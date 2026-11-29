export interface VehicleSpec {
  id: string;
  name: string;
  klass: string;
  tag: string;
  blurb: string;
  /** metres per second squared at low speed */
  accel: number;
  /** metres per second */
  topSpeed: number;
  /** steering authority, 0.6 – 1.15 */
  handling: number;
  /** how fast lateral slide is damped (higher = more planted) */
  grip: number;
  /** seconds of boost in the tank */
  boost: number;
  /** top-speed multiplier while boosting */
  boostPower: number;
  /** drift charge multiplier */
  driftCharge: number;
  mass: number;
  stats: { speed: number; accel: number; handling: number; boost: number };
  colors: { hull: number; accent: number; glow: number; trim: number };
  shape: {
    length: number;
    width: number;
    height: number;
    nose: number;
    fins: number;
    engines: number;
    wings: boolean;
  };
  unlock: Unlock;
}

export type Unlock =
  | { kind: "default" }
  | { kind: "medals"; count: number; label: string }
  | { kind: "round"; round: number; label: string }
  | { kind: "wins"; count: number; label: string };

export const VEHICLES: VehicleSpec[] = [
  {
    id: "vector",
    name: "VECTOR",
    klass: "BALANCED / MK I",
    tag: "The benchmark chassis. Forgiving, fast everywhere, honest.",
    blurb:
      "The Vector is the machine every academy pilot learns on. Its vectoring thrusters trade a little top end for the best all-round manners in the fleet.",
    accel: 30,
    topSpeed: 158,
    handling: 1.0,
    grip: 3.0,
    boost: 3.0,
    boostPower: 1.32,
    driftCharge: 1.0,
    mass: 1.0,
    stats: { speed: 3, accel: 3, handling: 4, boost: 3 },
    colors: { hull: 0xdfe9f5, accent: 0x2ee6ff, glow: 0x67f6ff, trim: 0x1a2733 },
    shape: { length: 6.4, width: 2.9, height: 1.2, nose: 1.0, fins: 2, engines: 1, wings: true },
    unlock: { kind: "default" },
  },
  {
    id: "kestrel",
    name: "KESTREL",
    klass: "LIGHT / INTERCEPTOR",
    tag: "Featherweight. Bites into corners. Runs out of legs.",
    blurb:
      "A twin-outrigger interceptor built for tight technical circuits. The Kestrel changes direction faster than anything else in the class and pays for it on the long straights.",
    accel: 36,
    topSpeed: 146,
    handling: 1.12,
    grip: 3.6,
    boost: 3.4,
    boostPower: 1.36,
    driftCharge: 1.25,
    mass: 0.82,
    stats: { speed: 2, accel: 5, handling: 5, boost: 3 },
    colors: { hull: 0xf6f1e4, accent: 0xff9d3c, glow: 0xffc46b, trim: 0x2a2118 },
    shape: { length: 5.8, width: 3.4, height: 1.0, nose: 0.8, fins: 3, engines: 2, wings: true },
    unlock: { kind: "default" },
  },
  {
    id: "razor",
    name: "RAZOR",
    klass: "STRIKE / MK III",
    tag: "Nervous at the limit, brutal when you get it right.",
    blurb:
      "A narrow strike frame with almost no lateral inertia. The Razor rewards precision: hold a clean line and its boost tank will carry you past anything on the grid.",
    accel: 33,
    topSpeed: 166,
    handling: 1.05,
    grip: 2.7,
    boost: 3.8,
    boostPower: 1.4,
    driftCharge: 1.1,
    mass: 0.95,
    stats: { speed: 4, accel: 4, handling: 3, boost: 4 },
    colors: { hull: 0x1b1f2b, accent: 0xff2f7a, glow: 0xff5c9c, trim: 0x0d0f16 },
    shape: { length: 7.0, width: 2.3, height: 0.9, nose: 1.3, fins: 2, engines: 1, wings: false },
    unlock: { kind: "medals", count: 3, label: "Earn 3 medals" },
  },
  {
    id: "titan",
    name: "TITAN",
    klass: "HEAVY / SIEGE",
    tag: "An armoured brick with a reactor for a heart.",
    blurb:
      "Titan-class hulls are built around their powerplant. Enormous thrust, enormous mass, and a boost reserve that feels like it will never end. Corners are a negotiation.",
    accel: 26,
    topSpeed: 176,
    handling: 0.82,
    grip: 2.5,
    boost: 4.6,
    boostPower: 1.34,
    driftCharge: 0.8,
    mass: 1.45,
    stats: { speed: 5, accel: 2, handling: 2, boost: 5 },
    colors: { hull: 0x39453f, accent: 0xa8ff5c, glow: 0xd6ff8a, trim: 0x141a16 },
    shape: { length: 7.8, width: 4.2, height: 1.6, nose: 1.0, fins: 2, engines: 3, wings: true },
    unlock: { kind: "round", round: 3, label: "Reach Championship round 3" },
  },
  {
    id: "specter",
    name: "SPECTER",
    klass: "PROTOTYPE / NULL",
    tag: "No recorded mass. No recorded manners.",
    blurb:
      "An experimental null-field frame recovered from the Gravity Loop trials. Highest top speed in the fleet, razor-sharp response, and a hull that glows where it should not.",
    accel: 34,
    topSpeed: 184,
    handling: 1.1,
    grip: 3.2,
    boost: 5.0,
    boostPower: 1.42,
    driftCharge: 1.4,
    mass: 0.9,
    stats: { speed: 5, accel: 4, handling: 4, boost: 5 },
    colors: { hull: 0x141826, accent: 0xb06bff, glow: 0xd9a6ff, trim: 0x080a12 },
    shape: { length: 7.2, width: 3.1, height: 1.1, nose: 1.5, fins: 4, engines: 2, wings: false },
    unlock: { kind: "wins", count: 3, label: "Win 3 races" },
  },
];

export const vehicleById = (id: string): VehicleSpec =>
  VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];

export const RIVAL_NAMES = [
  "K. ADEYEMI",
  "S. VOSS",
  "M. OKONKWO",
  "R. TANAKA",
  "L. FERRO",
  "A. NOVAK",
  "J. HALVORSEN",
  "N. DIALLO",
  "V. KOVAC",
  "T. MARSH",
];
