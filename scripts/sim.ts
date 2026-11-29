/**
 * Headless circuit verification.
 *
 * Drives every track end to end with an autopilot, checks the spline is sane,
 * and reports lap times so the medal targets can be calibrated.
 *
 *   npm run sim
 */
import * as THREE from "three";
import { TRACKS } from "../src/game/tracks";
import { getTrack } from "../src/game/track";
import { RaceSim, NEUTRAL_INPUT } from "../src/game/race";
import type { SimInput } from "../src/game/race";
import { VEHICLES } from "../src/game/vehicles";
import type { RaceConfig } from "../src/game/types";

const DT = 1 / 120;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function autopilot(sim: RaceSim): SimInput {
  const f = sim.track.at(sim.s);
  const k = f.kappa;
  const targetU = -Math.sign(k) * f.width * 0.14;
  const desiredVu = clamp((targetU - sim.u) * 1.1, -20, 20);
  const steer = clamp((desiredVu - sim.vu) * 0.16, -1, 1);
  const cornerSpeed = Math.sqrt((84 * sim.vehicle.handling) / Math.max(Math.abs(k), 1e-4)) * 0.92;
  const throttle = sim.vs > cornerSpeed ? -1 : 1;
  const boost = sim.boost > 1 && Math.abs(k) < 0.0022 && sim.vs < sim.vehicle.topSpeed * 0.98;
  return { throttle, steer, boost, drift: false };
}

interface Report {
  ok: boolean;
  notes: string[];
}

function checkTrack(spec: (typeof TRACKS)[number]): Report {
  const notes: string[] = [];
  const track = getTrack(spec);
  let bad = 0;
  let jump = 0;
  for (let i = 0; i < track.frames.length; i++) {
    const f = track.frames[i];
    const vals = [f.p.x, f.p.y, f.p.z, f.t.x, f.t.y, f.t.z, f.n.x, f.n.y, f.n.z, f.kappa];
    if (vals.some((v) => !Number.isFinite(v))) bad++;
    const next = track.frames[(i + 1) % track.frames.length];
    const d = f.p.distanceTo(next.p);
    if (d > track.length / track.frames.length * 2.5) jump++;
  }
  if (bad) notes.push(`${bad} non-finite frames`);
  if (jump) notes.push(`${jump} irregular frame gaps`);
  const clearance = track.selfClearance();
  if (clearance < spec.width * 1.02) notes.push(`self-clearance ${clearance.toFixed(1)}m < width ${spec.width}m`);
  void clearance;
  let maxKappa = 0;
  for (const f of track.frames) maxKappa = Math.max(maxKappa, Math.abs(f.kappa));

  const cfg: RaceConfig = {
    trackId: spec.id,
    vehicleId: "vector",
    difficulty: "pro",
    mode: "practice",
    laps: spec.laps,
    ghostOn: false,
    opponents: 0,
    round: 0,
  };
  const sim = new RaceSim(track, cfg);
  sim.setGhost(undefined);
  let steps = 0;
  const maxSteps = 120 * 400;
  while (sim.phase !== "finished" && steps < maxSteps) {
    sim.update(DT, sim.phase === "countdown" ? NEUTRAL_INPUT : autopilot(sim));
    steps++;
    if (!Number.isFinite(sim.s) || !Number.isFinite(sim.vs) || !Number.isFinite(sim.u)) {
      notes.push("simulation diverged");
      break;
    }
  }
  if (sim.phase !== "finished") notes.push(`did not finish in ${maxSteps * DT}s (lap ${sim.lap}/${sim.laps})`);

  const expectedLaps = sim.lapTimes.length === spec.laps;
  if (!expectedLaps) notes.push(`lap detection ${sim.lapTimes.length}/${spec.laps}`);

  const laps = sim.lapTimes.map((t) => t.toFixed(2)).join(" / ") || "none";
  const avg = sim.totalTime > 0 ? track.length * spec.laps / sim.totalTime : 0;
  notes.push(
    `len ${track.length.toFixed(0)}m  clr ${clearance.toFixed(0)}m  kappa ${maxKappa.toFixed(3)}  laps ${laps}  total ${sim.totalTime.toFixed(2)}s  avg ${(avg * 3.6).toFixed(0)}km/h  vmax ${(sim.topSpeedSeen * 3.6).toFixed(0)}km/h  air ${sim.airTimeTotal.toFixed(1)}s  hits ${sim.collisions}`,
  );

  return { ok: sim.phase === "finished" && expectedLaps && notes.length === 1, notes };
}

let failures = 0;
for (const spec of TRACKS) {
  const r = checkTrack(spec);
  if (!r.ok) failures++;
  console.log(`\n${r.ok ? "PASS" : "FAIL"}  ${spec.name}  (${spec.id})`);
  for (const n of r.notes) console.log("   " + n);
}

// championship smoke test: six craft, AI lap counting, positions, traffic
console.log("\nCHAMPIONSHIP SMOKE TEST");
{
  const spec = TRACKS[0];
  const sim = new RaceSim(getTrack(spec), {
    trackId: spec.id,
    vehicleId: "kestrel",
    difficulty: "pro",
    mode: "championship",
    laps: 3,
    ghostOn: false,
    opponents: 5,
    round: 0,
  });
  let steps = 0;
  while (sim.phase !== "finished" && steps < 120 * 400) {
    sim.update(DT, sim.phase === "countdown" ? NEUTRAL_INPUT : autopilot(sim));
    steps++;
  }
  const aiDone = sim.ai.filter((a) => a.finished).length;
  const aiLaps = sim.ai.map((a) => a.lap - 1).join("/");
  const aiPace = sim.ai.map((a) => (a.lap - 1) * sim.track.length).reduce((x, y) => x + y, 0) / sim.ai.length / sim.time;
  console.log(
    `   finished ${sim.phase === "finished"}  pos ${sim.position}/${sim.field}  laps ${sim.lapTimes.length}  AI laps ${aiLaps}  pace ${(aiPace * 3.6).toFixed(0)}km/h  AI done ${aiDone}`,
  );
  if (sim.phase !== "finished" || sim.lapTimes.length !== 3) failures++;
  if (sim.ai.some((a) => a.lap < 3)) failures++;
}

// vehicle parity: every craft must complete Cloudline
console.log("\nVEHICLE PARITY");
for (const v of VEHICLES) {
  const spec = TRACKS[0];
  const sim = new RaceSim(getTrack(spec), {
    trackId: spec.id,
    vehicleId: v.id,
    difficulty: "pro",
    mode: "practice",
    laps: 1,
    ghostOn: false,
    opponents: 0,
    round: 0,
  });
  let steps = 0;
  while (sim.phase !== "finished" && steps < 120 * 200) {
    sim.update(DT, sim.phase === "countdown" ? NEUTRAL_INPUT : autopilot(sim));
    steps++;
  }
  const ok = sim.phase === "finished";
  if (!ok) failures++;
  console.log(`   ${ok ? "PASS" : "FAIL"}  ${v.name.padEnd(8)} lap ${sim.lapTimes[0]?.toFixed(2) ?? "--"}s  vmax ${(sim.topSpeedSeen * 3.6).toFixed(0)}km/h`);
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
if (failures > 0) process.exit(1);
void THREE;
