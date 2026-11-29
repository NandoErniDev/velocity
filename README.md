# VELOCITY

A browser anti-gravity racing game. Five hovercraft, five floating circuits above clouds, cities, oceans and alien rock, ghost racing, a championship and persistent records.

Built with TypeScript, Three.js, React and Vite. No external art assets: track geometry, hulls, sky, scenery and effects are all procedural, with instancing and custom GLSL for the deck, rails, sky, clouds and post-processing.

**Play:** <https://velocity.naerdev.ch>

---

## The circuits

| # | Circuit | Length | Where it is |
| --- | --- | --- | --- |
| 01 | **Cloudline** | 2.4 km | Wide, fast arcs on a deck above a cloud sea. The speed track. |
| 02 | **Neon Grid** | 1.65 km | A narrow city canyon between reactor blocks, chasing a magenta horizon. |
| 03 | **Abyss** | 2.85 km | A long spine over a black ocean, lit by bioluminescent markers. |
| 04 | **Red Horizon** | 1.97 km | Mesa country at dusk: banked sweepers and a fast dive. |
| 05 | **Gravity Loop** | 2.57 km | Vertical: two full loops and a vertical drop where the deck becomes the floor. |

Each circuit has boost pads (and hazard vents that drain the tank), jump ramps, moving obstacles, banked corners, narrow technical sections, checkpoints and a lit start/finish gate.

## The craft

| Craft | Class | Character |
| --- | --- | --- |
| **Vector** | Balanced / Mk I | The benchmark. Best all-round manners, single engine. |
| **Kestrel** | Light / Interceptor | Twin outriggers, quickest direction change, short on top end. |
| **Razor** | Strike / Mk III | Narrow, nervous, huge boost reserve. Unlocks with 3 medals. |
| **Titan** | Heavy / Siege | Enormous thrust and mass, boost for days, corners are a negotiation. Unlocks at championship round 3. |
| **Specter** | Prototype / Null | Highest top speed in the fleet and a hull that glows where it should not. Unlocks with 3 wins. |

Every craft has its own acceleration, top speed, handling, grip, boost capacity, boost power, mass and hull geometry (length, width, nose, fins, engine count, wings).

## Modes

- **Time Trial** — three laps alone on the circuit against the clock, with your best lap's ghost on track.
- **Championship** — five rounds, six pilots, points for the top six places, three difficulty levels.
- **Practice** — free laps, no clock pressure, no ghost.
- **Ghost racing** — every best lap is recorded as a 20 Hz ghost and replayed in time trial.
- **Difficulty** — Rookie / Pro / Elite change AI pace, cornering commitment and boost use.

## Controls

| Action | Key |
| --- | --- |
| Throttle / brake | `W` / `S` (or `↑` / `↓`) |
| Steer | `A` `D` (or `←` / `→`) |
| Boost | `Shift` |
| Drift | `Space` |
| Look back | `B` |
| Reset to track | `R` |
| Pause | `Esc` |

## Progression

Medals per circuit (bronze / silver / gold) from your best race time, best laps, race and lap records per circuit, best ghost per circuit, championship standings across five rounds, fifteen achievements, career stats (distance, boosts, airtime, drifts, wins, podiums) and vehicle unlocks. Everything persists in `localStorage` under `velocity.save.v1`.

## How it works

- **Track space, not world space.** The simulation runs in track coordinates: `s` (arc length), `u` (lateral offset) and `v` (normal offset). Curvature becomes a centrifugal term (`vu -= kappa * vs² * 0.46 * dt`) and the deck is a one-dimensional ribbon, so lap logic, checkpoints, ghosts and AI are exact and deterministic — no raycasts, no tunnelling, no drift between the visual track and the physics.
- **Frames.** Catmull-Rom control points are resampled into a dense frame table. Vertical loops use a rotation-minimising (parallel transport) frame, feathered over five samples, so the deck inverts without flipping its normals; everywhere else the frame is world-up projected, which keeps banking readable.
- **Hover model.** Lateral slip is damped by grip, the hull banks into the turn, steering authority falls off with speed, and the deck's slope adds gravity except when the surface is more than ~55° from horizontal — that is what lets a loop be driven at speed. Ramps launch the craft into a ballistic phase that re-projects onto the track when it lands.
- **Determinism.** Fixed 120 Hz steps with an accumulator; the same input sequence always produces the same race, which is what makes ghosts and headless verification possible.
- **Visuals.** Deck and rails are custom GLSL (lane dashes, edge glow, panel joints, speed pulse), the sky dome is a shader (gradient, sun disc, cloud deck, stars, nebula, gas giant), the floor is a themed shader (cloud sea, city grid, ocean, dunes, void), and a grade pass adds radial speed blur, chromatic split, vignette and grain behind Unreal bloom.
- **Craft.** Hulls are extruded from a hand-written plan shape with bevels, then dressed with canopy, spine, fins, wings, spoiler, engine rings and flames, undeglow and a contact shadow. Ghosts reuse the same builder with an additive silhouette material.
- **Verification.** `npm run sim` drives all five circuits head-to-head with an autopilot at 120 Hz and asserts that every circuit completes three laps, that lap detection fires exactly three times, that checkpoints are ordered, that the deck does not intersect itself, that all five craft finish Cloudline, and that a championship round resolves.

## Run locally

Requires Node 20+.

```bash
npm install
npm run dev      # http://127.0.0.1:3005
npm run build    # type-check + production bundle in dist/
npm run sim      # headless end-to-end race verification
```

## Deploy

Static Vite build, deployed to Vercel, with `velocity.naerdev.ch` as a Cloudflare-managed CNAME to `cname.vercel-dns.com` (DNS only).

## Notes

- Desktop-first: a keyboard is assumed. Quality can be set to low / medium / high in Settings (low drops bloom and MSAA).
- Audio is synthesised (engine oscillator, boost and impact noise, UI blips) and can be muted in Settings.
