import { useMemo, useState } from "react";
import type { SaveData } from "../game/progress";
import { formatTime, leaderboard, medalCount, medalRank, totalMedals } from "../game/progress";
import { ACHIEVEMENTS } from "../game/achievements";
import { TRACKS, trackById } from "../game/tracks";
import { VEHICLES, vehicleById } from "../game/vehicles";
import type { Difficulty, Medal, Mode, Quality, RaceResult, Screen } from "../game/types";
import { Btn, Label, MedalDot, Panel, StatBar, TrackMap } from "./parts";

export interface Selection {
  trackId: string;
  vehicleId: string;
  difficulty: Difficulty;
  mode: Mode;
  ghostOn: boolean;
}

export interface UiContext {
  save: SaveData;
  sel: Selection;
  setSel: (patch: Partial<Selection>) => void;
  nav: (s: Screen) => void;
  start: (mode: Mode, trackId?: string) => void;
  startChampionship: () => void;
  updateSettings: (patch: Partial<SaveData["settings"]>) => void;
  resetProgress: () => void;
  newSeason: () => void;
  setCallsign: (name: string) => void;
}

const DIFFS: Array<{ id: Difficulty; label: string; note: string }> = [
  { id: "rookie", label: "ROOKIE", note: "Forgiving field, wider racing lines" },
  { id: "pro", label: "PRO", note: "A field that punishes mistakes" },
  { id: "elite", label: "ELITE", note: "Championship pace, no mercy" },
];

const MODES: Array<{ id: Mode; label: string; note: string }> = [
  { id: "timetrial", label: "TIME TRIAL", note: "Solo, 3 laps, ghost of your best lap" },
  { id: "practice", label: "PRACTICE", note: "Learn the circuit, no records" },
  { id: "championship", label: "CHAMPIONSHIP", note: "Five craft, five rounds, points" },
];

function bestMedal(save: SaveData, id: string): Medal | undefined {
  const tiers = save.medals[id];
  if (!tiers) return undefined;
  let best: Medal | undefined;
  for (const m of Object.values(tiers)) {
    if (m && medalRank(m) > medalRank(best)) best = m;
  }
  return best;
}

export function MenuScreen({ ctx }: { ctx: UiContext }) {
  const { save, sel } = ctx;
  const craft = vehicleById(sel.vehicleId);
  const medals = medalCount(save);
  const round = Math.min(4, save.championship.round);
  const nextTrack = TRACKS[round];
  const best = save.bestRace[sel.trackId];

  return (
    <div className="screen menu-screen">
      <div className="menu-left">
        <div className="wordmark">
          <h1>
            VELO<span>CITY</span>
          </h1>
          <div className="tagline">ANTI-GRAVITY RACING // SEASON 01</div>
        </div>

        <nav className="menu-nav">
          <button className="menu-item primary" onClick={ctx.startChampionship}>
            <span className="idx">{save.championship.complete ? "★" : String(round + 1).padStart(2, "0")}</span>
            <span className="txt">
              {save.championship.complete ? "NEW SEASON" : "CHAMPIONSHIP"}
              <em>
                {save.championship.complete
                  ? "Season complete — start again"
                  : `Round ${round + 1} · ${nextTrack.name}`}
              </em>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              ctx.setSel({ mode: "timetrial" });
              ctx.nav("tracks");
            }}
          >
            <span className="idx">02</span>
            <span className="txt">
              TIME TRIAL<em>Chase the clock and your ghost</em>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              ctx.setSel({ mode: "practice" });
              ctx.nav("tracks");
            }}
          >
            <span className="idx">03</span>
            <span className="txt">
              PRACTICE<em>Learn every corner of the circuit</em>
            </span>
          </button>
          <button className="menu-item" onClick={() => ctx.nav("garage")}>
            <span className="idx">04</span>
            <span className="txt">
              GARAGE<em>{save.unlocked.length} of {VEHICLES.length} craft unlocked</em>
            </span>
          </button>
          <button className="menu-item" onClick={() => ctx.nav("records")}>
            <span className="idx">05</span>
            <span className="txt">
              RECORDS<em>Circuit records and ghosts</em>
            </span>
          </button>
          <button className="menu-item" onClick={() => ctx.nav("achievements")}>
            <span className="idx">06</span>
            <span className="txt">
              ACHIEVEMENTS<em>{save.achievements.length} of {ACHIEVEMENTS.length} earned</em>
            </span>
          </button>
          <button className="menu-item" onClick={() => ctx.nav("settings")}>
            <span className="idx">07</span>
            <span className="txt">
              SETTINGS<em>Graphics, audio, controls</em>
            </span>
          </button>
        </nav>
      </div>

      <div className="menu-right">
        <Panel className="craft-card" glow>
          <div className="craft-card-head">
            <div>
              <Label>ACTIVE CRAFT</Label>
              <h3>{craft.name}</h3>
              <div className="klass">{craft.klass}</div>
            </div>
            <div className="craft-swatch" style={{ background: `#${craft.colors.accent.toString(16).padStart(6, "0")}` }} />
          </div>
          <p className="craft-blurb">{craft.blurb}</p>
          <div className="stat-grid">
            <StatBar label="SPD" value={craft.stats.speed} max={5} />
            <StatBar label="ACC" value={craft.stats.accel} max={5} />
            <StatBar label="HND" value={craft.stats.handling} max={5} />
            <StatBar label="BST" value={craft.stats.boost} max={5} />
          </div>
          <div className="craft-foot">
            <span><MedalDot medal="gold" /> {medals.gold}</span>
            <span><MedalDot medal="silver" /> {medals.silver}</span>
            <span><MedalDot medal="bronze" /> {medals.bronze}</span>
            <span className="spacer" />
            <span className="dim">BEST {formatTime(best)}</span>
          </div>
        </Panel>

        <Panel className="season-card">
          <Label>SEASON STANDINGS</Label>
          {save.championship.standings.length === 0 ? (
            <p className="dim small">
              The grid has not formed yet. Start a championship to enter the points table.
            </p>
          ) : (
            <ol className="standings">
              {[...save.championship.standings]
                .sort((a, b) => b.points - a.points)
                .slice(0, 6)
                .map((s) => (
                  <li key={s.name} className={s.name === save.callsign ? "you" : ""}>
                    <span>{s.name}</span>
                    <b>{s.points}</b>
                  </li>
                ))}
            </ol>
          )}
        </Panel>
      </div>

      <footer className="menu-footer">
        <span>VELOCITY // BUILT WITH THREE.JS</span>
        <span className="dim">5 CIRCUITS · 5 CRAFT · {totalMedals(save)} MEDALS</span>
      </footer>
    </div>
  );
}

export function GarageScreen({ ctx }: { ctx: UiContext }) {
  const { save, sel } = ctx;
  const craft = vehicleById(sel.vehicleId);
  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>HANGAR 09</Label>
          <h2>CRAFT SELECT</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>

      <div className="garage-grid">
        <div className="garage-list">
          {VEHICLES.map((v) => {
            const unlocked = save.unlocked.includes(v.id);
            const active = v.id === sel.vehicleId;
            return (
              <button
                key={v.id}
                className={`garage-item ${active ? "active" : ""} ${unlocked ? "" : "locked"}`}
                onClick={() => unlocked && ctx.setSel({ vehicleId: v.id })}
                disabled={!unlocked}
              >
                <span className="g-index">{String(VEHICLES.indexOf(v) + 1).padStart(2, "0")}</span>
                <span className="g-main">
                  <b>{v.name}</b>
                  <em>{v.klass}</em>
                </span>
                <span className="g-stats">
                  <i style={{ width: `${(v.topSpeed / 184) * 100}%` }} />
                </span>
                {!unlocked && (
                  <span className="g-lock">
                    {v.unlock.kind === "default" ? "" : v.unlock.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <Panel className="garage-detail" glow>
          <div className="detail-head">
            <div>
              <Label>{craft.klass}</Label>
              <h3>{craft.name}</h3>
            </div>
            <div className="spec-tag">0{VEHICLES.indexOf(craft) + 1}</div>
          </div>
          <p className="craft-blurb">{craft.blurb}</p>
          <div className="stat-grid wide">
            <StatBar label="TOP SPEED" value={craft.stats.speed} max={5} />
            <StatBar label="ACCELERATION" value={craft.stats.accel} max={5} />
            <StatBar label="HANDLING" value={craft.stats.handling} max={5} />
            <StatBar label="BOOST" value={craft.stats.boost} max={5} />
          </div>
          <div className="spec-table">
            <div><span>TOP SPEED</span><b>{Math.round(craft.topSpeed * 3.6)} km/h</b></div>
            <div><span>0–300 km/h</span><b>{(300 / 3.6 / craft.accel).toFixed(1)} s</b></div>
            <div><span>BOOST TANK</span><b>{craft.boost.toFixed(1)} s</b></div>
            <div><span>BOOST MULT</span><b>×{craft.boostPower.toFixed(2)}</b></div>
            <div><span>MASS</span><b>{craft.mass.toFixed(2)} t</b></div>
            <div><span>LATERAL GRIP</span><b>{craft.grip.toFixed(1)}</b></div>
          </div>
          <div className="detail-foot">
            <Btn variant="primary" onClick={() => ctx.nav("tracks")}>
              Take it racing
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function TracksScreen({ ctx }: { ctx: UiContext }) {
  const { save, sel } = ctx;
  const spec = trackById(sel.trackId);
  const best = save.bestRace[sel.trackId];
  const bestLap = save.bestLap[sel.trackId];
  const medal = bestMedal(save, sel.trackId);

  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>CIRCUIT SELECT</Label>
          <h2>THE CALENDAR</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>

      <div className="tracks-grid">
        <div className="track-list">
          {TRACKS.map((t) => (
            <button
              key={t.id}
              className={`track-item ${t.id === sel.trackId ? "active" : ""}`}
              onClick={() => ctx.setSel({ trackId: t.id })}
            >
              <span className="t-num">{t.number}</span>
              <span className="t-map"><TrackMap spec={t} compact /></span>
              <span className="t-txt">
                <b>{t.name}</b>
                <em>{t.subtitle}</em>
              </span>
              <span className="t-meta">
                <MedalDot medal={bestMedal(save, t.id)} />
                <span className="dim small">{formatTime(save.bestRace[t.id])}</span>
              </span>
            </button>
          ))}
        </div>

        <Panel className="track-detail" glow>
          <div className="detail-head">
            <div>
              <Label>
                CIRCUIT {spec.number} · {spec.laps} LAPS
              </Label>
              <h3>{spec.name}</h3>
              <div className="klass">{spec.subtitle}</div>
            </div>
            <MedalDot medal={medal} />
          </div>

          <div className="detail-map">
            <TrackMap spec={spec} />
          </div>

          <p className="craft-blurb">{spec.description}</p>

          <div className="record-row">
            <div>
              <span>YOUR BEST</span>
              <b>{formatTime(best)}</b>
            </div>
            <div>
              <span>BEST LAP</span>
              <b>{bestLap ? formatTime(bestLap) : "--:--.---"}</b>
            </div>
            <div>
              <span>GHOST</span>
              <b>{save.ghosts[spec.id] ? "SAVED" : "—"}</b>
            </div>
          </div>

          <div className="medal-targets">
            <div><MedalDot medal="gold" /><span>{formatTime(spec.medals.gold)}</span></div>
            <div><MedalDot medal="silver" /><span>{formatTime(spec.medals.silver)}</span></div>
            <div><MedalDot medal="bronze" /><span>{formatTime(spec.medals.bronze)}</span></div>
          </div>

          <div className="mode-picker">
            {MODES.map((m) => (
              <button
                key={m.id}
                className={`chip ${sel.mode === m.id ? "on" : ""}`}
                onClick={() => ctx.setSel({ mode: m.id })}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="dim small">{MODES.find((m) => m.id === sel.mode)?.note}</p>

          <div className="mode-picker">
            {DIFFS.map((d) => (
              <button
                key={d.id}
                className={`chip ${sel.difficulty === d.id ? "on" : ""}`}
                onClick={() => ctx.setSel({ difficulty: d.id })}
              >
                {d.label}
              </button>
            ))}
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={sel.ghostOn}
              onChange={(e) => ctx.setSel({ ghostOn: e.target.checked })}
            />
            <span>Race your best-lap ghost</span>
          </label>

          <div className="detail-foot split">
            <span className="dim small">
              {sel.mode === "championship" ? "5 rivals on the grid" : "Solo run"}
            </span>
            <Btn variant="primary" onClick={() => ctx.start(sel.mode, sel.trackId)}>
              Launch
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function ChampionshipScreen({ ctx }: { ctx: UiContext }) {
  const { save } = ctx;
  const champ = save.championship;
  const standings = [...champ.standings].sort((a, b) => b.points - a.points);
  const complete = champ.complete;
  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>SEASON 01</Label>
          <h2>VELOCITY CHAMPIONSHIP</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>

      <div className="champ-grid">
        <Panel className="champ-rounds">
          <Label>CALENDAR</Label>
          <ol className="round-list">
            {TRACKS.map((t, i) => {
              const done = i < champ.round || complete;
              const active = i === champ.round && !complete;
              const result = champ.results.find((r) => r.trackId === t.id);
              return (
                <li key={t.id} className={`${done ? "done" : ""} ${active ? "active" : ""}`}>
                  <span className="r-num">{String(i + 1).padStart(2, "0")}</span>
                  <span className="r-name">
                    {t.name}
                    <em>{done ? "COMPLETE" : active ? "UP NEXT" : "LOCKED"}</em>
                  </span>
                  <span className="r-pts">{result ? `${result.points} PTS` : "—"}</span>
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel className="champ-side" glow>
          <Label>{complete ? "SEASON COMPLETE" : `ROUND ${Math.min(5, champ.round + 1)} OF 5`}</Label>
          <h3>{complete ? "FINAL CLASSIFICATION" : TRACKS[Math.min(4, champ.round)].name}</h3>
          <div className="points-big">
            <b>{champ.points}</b>
            <span>POINTS</span>
          </div>

          <div className="mode-picker">
            {DIFFS.map((d) => (
              <button
                key={d.id}
                className={`chip ${ctx.sel.difficulty === d.id ? "on" : ""}`}
                onClick={() => ctx.setSel({ difficulty: d.id })}
              >
                {d.label}
              </button>
            ))}
          </div>

          <ol className="standings">
            {standings.length === 0 && <li className="dim small">No points scored yet.</li>}
            {standings.map((s) => (
              <li key={s.name} className={s.name === save.callsign ? "you" : ""}>
                <span>{s.name}</span>
                <b>{s.points}</b>
              </li>
            ))}
          </ol>

          <div className="detail-foot split">
            <Btn onClick={ctx.newSeason}>{complete ? "New season" : "Reset"}</Btn>
            <Btn variant="primary" onClick={ctx.startChampionship}>
              {complete ? "Race again" : "Start round"}
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function RecordsScreen({ ctx }: { ctx: UiContext }) {
  const [tab, setTab] = useState(ctx.sel.trackId);
  const spec = trackById(tab);
  const rows = leaderboard(ctx.save, tab, ctx.save.bestRace[tab]);
  const ghost = ctx.save.ghosts[tab];
  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>TIMING LOOP</Label>
          <h2>RECORDS</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>

      <div className="records-grid">
        <div className="tab-col">
          {TRACKS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
              {t.name}
            </button>
          ))}
        </div>

        <Panel className="records-panel" glow>
          <div className="detail-head">
            <div>
              <Label>{spec.subtitle}</Label>
              <h3>{spec.name}</h3>
            </div>
            <MedalDot medal={bestMedal(ctx.save, tab)} />
          </div>
          <table className="lb">
            <thead>
              <tr>
                <th>POS</th>
                <th>PILOT</th>
                <th>TIME</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.name + i} className={r.you ? "you" : ""}>
                  <td>{String(i + 1).padStart(2, "0")}</td>
                  <td>{r.name}</td>
                  <td>{formatTime(r.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="record-row">
            <div>
              <span>BEST LAP</span>
              <b>{ctx.save.bestLap[tab] ? formatTime(ctx.save.bestLap[tab]) : "--:--.---"}</b>
            </div>
            <div>
              <span>GHOST LAP</span>
              <b>{ghost ? formatTime(ghost.time) : "—"}</b>
            </div>
            <div>
              <span>MEDALS</span>
              <b>{TRACKS.reduce((n, t) => n + Object.keys(ctx.save.medals[t.id] ?? {}).length, 0)}</b>
            </div>
          </div>
          <div className="detail-foot split">
            <span className="dim small">Records set in time trial and championship rounds.</span>
            <Btn variant="primary" onClick={() => ctx.start("timetrial", tab)}>Time trial</Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function AchievementsScreen({ ctx }: { ctx: UiContext }) {
  const { save } = ctx;
  const gained = useMemo(() => new Set(save.achievements), [save.achievements]);
  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>PILOT LOG</Label>
          <h2>ACHIEVEMENTS</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const on = gained.has(a.id);
          return (
            <div key={a.id} className={`ach ${on ? "on" : ""} tier-${a.tier}`}>
              <span className="ach-mark">{on ? "◆" : "◇"}</span>
              <div>
                <b>{a.name}</b>
                <p>{a.desc}</p>
              </div>
              <span className="ach-tier">{a.tier.toUpperCase()}</span>
            </div>
          );
        })}
      </div>
      <div className="ach-progress">
        <span>
          {gained.size} / {ACHIEVEMENTS.length} COMPLETE
        </span>
        <div className="bar"><i style={{ width: `${(gained.size / ACHIEVEMENTS.length) * 100}%` }} /></div>
      </div>
    </div>
  );
}

export function SettingsScreen({ ctx }: { ctx: UiContext }) {
  const s = ctx.save.settings;
  return (
    <div className="screen page">
      <header className="page-head">
        <div>
          <Label>DRIVE CORE</Label>
          <h2>SETTINGS</h2>
        </div>
        <Btn onClick={() => ctx.nav("menu")}>Back</Btn>
      </header>

      <div className="settings-grid">
        <Panel>
          <Label>GRAPHICS</Label>
          <div className="mode-picker">
            {(["low", "medium", "high"] as Quality[]).map((q) => (
              <button key={q} className={`chip ${s.quality === q ? "on" : ""}`} onClick={() => ctx.updateSettings({ quality: q })}>
                {q.toUpperCase()}
              </button>
            ))}
          </div>
          <p className="dim small">
            Low disables bloom and reduces scenery density. High adds bloom, denser sets and higher resolution.
          </p>

          <Label>AUDIO</Label>
          <label className="toggle-row">
            <input type="checkbox" checked={s.audio} onChange={(e) => ctx.updateSettings({ audio: e.target.checked })} />
            <span>Reactor hum, boost and impacts</span>
          </label>

          <Label>CAMERA</Label>
          <label className="toggle-row">
            <input type="checkbox" checked={s.shake} onChange={(e) => ctx.updateSettings({ shake: e.target.checked })} />
            <span>Camera shake on impacts and boost</span>
          </label>
        </Panel>

        <Panel>
          <Label>CONTROLS</Label>
          <div className="slider-row">
            <span>STEERING RESPONSE</span>
            <input
              type="range"
              min={0.6}
              max={1.4}
              step={0.05}
              value={s.sensitivity}
              onChange={(e) => ctx.updateSettings({ sensitivity: Number(e.target.value) })}
            />
            <b>×{s.sensitivity.toFixed(2)}</b>
          </div>
          <div className="key-table">
            <div><span>ACCELERATE</span><b>W / ↑</b></div>
            <div><span>BRAKE</span><b>S / ↓</b></div>
            <div><span>STEER</span><b>A D / ← →</b></div>
            <div><span>BOOST</span><b>SHIFT</b></div>
            <div><span>DRIFT</span><b>SPACE</b></div>
            <div><span>RESET TO TRACK</span><b>R</b></div>
            <div><span>CAMERA DISTANCE</span><b>C</b></div>
            <div><span>PAUSE</span><b>ESC</b></div>
          </div>

          <Label>PILOT DATA</Label>
          <div className="slider-row">
            <span>CALLSIGN</span>
            <input
              className="text-input"
              value={ctx.save.callsign}
              maxLength={14}
              onChange={(e) => ctx.setCallsign(e.target.value.toUpperCase())}
            />
          </div>
          <div className="detail-foot split">
            <span className="dim small">
              {ctx.save.stats.races} races · {ctx.save.stats.laps} laps · {(ctx.save.stats.distance / 1000).toFixed(0)} km
            </span>
            <Btn
              variant="danger"
              onClick={() => {
                if (confirm("Erase all progress, records, medals and ghosts?")) ctx.resetProgress();
              }}
            >
              Reset progress
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function ResultsScreen({
  ctx,
  result,
  gained,
  unlocked,
  onRetry,
  onNext,
}: {
  ctx: UiContext;
  result: RaceResult;
  gained: string[];
  unlocked: string[];
  onRetry: () => void;
  onNext: () => void;
}) {
  const spec = trackById(result.trackId);
  const isChamp = result.mode === "championship";
  const skill = result.difficulty;
  return (
    <div className="screen results-screen">
      <Panel className="results-card" glow>
        <div className="results-head">
          <div>
            <Label>{spec.name} · {spec.laps} LAPS · {skill.toUpperCase()}</Label>
            <h2>{isChamp ? `P${result.position}` : "RUN COMPLETE"}</h2>
            <div className="klass">
              {isChamp ? `${result.position} of ${result.field} · ${result.points} points` : result.finished ? "Clean finish" : "Run abandoned"}
            </div>
          </div>
          {result.medal ? (
            <div className={`medal-big ${result.medal}`}>
              <span>{result.medal === "gold" ? "GOLD" : result.medal === "silver" ? "SILVER" : "BRONZE"}</span>
              <em>MEDAL</em>
            </div>
          ) : (
            <div className="medal-big none">
              <span>NO MEDAL</span>
              <em>{result.mode === "practice" ? "PRACTICE" : "OUT OF TIME"}</em>
            </div>
          )}
        </div>

        <div className="result-times">
          <div className="big-time">
            <span>TOTAL</span>
            <b>{formatTime(result.totalTime)}</b>
          </div>
          <div>
            <span>BEST LAP</span>
            <b>{formatTime(result.bestLap)}</b>
          </div>
          <div>
            <span>TOP SPEED</span>
            <b>{Math.round(result.topSpeed * 3.6)} km/h</b>
          </div>
          <div>
            <span>CONTACTS</span>
            <b>{result.collisions}</b>
          </div>
        </div>

        <div className="lap-table">
          {result.lapTimes.map((t, i) => (
            <div key={i} className={t === result.bestLap ? "best" : ""}>
              <span>LAP {i + 1}</span>
              <b>{formatTime(t)}</b>
              {t === result.bestLap && <em>FASTEST</em>}
            </div>
          ))}
        </div>

        {(result.isRecord || gained.length > 0 || unlocked.length > 0) && (
          <div className="result-banners">
            {result.isRecord && <span className="banner">NEW CIRCUIT RECORD</span>}
            {unlocked.map((id) => (
              <span className="banner accent" key={id}>CRAFT UNLOCKED · {vehicleById(id).name}</span>
            ))}
            {gained.slice(0, 3).map((id) => (
              <span className="banner" key={id}>
                {ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id}
              </span>
            ))}
          </div>
        )}

        <div className="results-actions">
          <Btn onClick={onRetry}>Retry</Btn>
          {isChamp && <Btn variant="primary" onClick={onNext}>Next round</Btn>}
          {!isChamp && <Btn variant="primary" onClick={() => ctx.nav("tracks")}>Circuit select</Btn>}
          <Btn onClick={() => ctx.nav("menu")}>Main menu</Btn>
        </div>
      </Panel>
    </div>
  );
}
