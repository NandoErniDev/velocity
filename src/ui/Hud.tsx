import type { HudState } from "../game/types";
import type { SaveData } from "../game/progress";
import { formatLap } from "../game/progress";
import { TRACKS } from "../game/tracks";
import { TrackMap } from "./parts";

export function Hud({ hud, trackId }: { hud: HudState; trackId: string }) {
  const spec = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const boostPct = Math.max(0, Math.min(1, hud.boost));
  const speedPct = Math.max(0, Math.min(1, hud.speed / Math.max(1, hud.topSpeed)));
  const drifting = hud.drift > 0.05;

  return (
    <div className="hud">
      <div className="hud-corner hud-tl">
        <div className="lap-block">
          <span className="hud-label">LAP</span>
          <span className="lap-value">
            {hud.lap}
            <em>/{hud.laps}</em>
          </span>
        </div>
        <div className="cp-row">
          {Array.from({ length: hud.checkpoints }).map((_, i) => (
            <i key={i} className={i < hud.checkpoint ? "cp on" : "cp"} />
          ))}
        </div>
        {hud.field > 1 && (
          <div className="pos-block">
            <span className="hud-label">POS</span>
            <span className="pos-value">
              {hud.position}
              <em>/{hud.field}</em>
            </span>
          </div>
        )}
      </div>

      <div className="hud-corner hud-tr">
        <div className="timer-value">{formatLap(hud.raceTime)}</div>
        <div className="hud-label">RACE TIME</div>
        <div className="split-row">
          <span>LAP</span>
          <b>{formatLap(hud.lapTime)}</b>
        </div>
        <div className="split-row">
          <span>BEST</span>
          <b>{hud.bestLap > 0 ? formatLap(hud.bestLap) : "--.---"}</b>
        </div>
      </div>

      <div className="hud-map">
        <TrackMap spec={spec} blips={hud.blips} compact />
      </div>

      <div className="hud-speed">
        <div className="speed-read">
          <span className="speed-value">{hud.speed}</span>
          <span className="speed-unit">KM/H</span>
        </div>
        <div className="speed-track">
          <i style={{ width: `${speedPct * 100}%` }} />
        </div>
        {hud.airborne && <div className="air-tag">AIRBORNE</div>}
      </div>

      <div className={`hud-boost ${hud.boosting ? "active" : ""}`}>
        <div className="hud-label">
          BOOST <em>{Math.round(boostPct * 100)}%</em>
        </div>
        <div className="boost-segs">
          {Array.from({ length: 12 }).map((_, i) => (
            <i key={i} className={i / 12 < boostPct ? "on" : ""} />
          ))}
        </div>
        {drifting && <div className="drift-charge">DRIFT {Math.round(hud.drift * 100)}</div>}
      </div>

      <div className="hud-message-zone">
        {hud.countdown > 0 && (
          <div className="countdown">
            <span key={Math.ceil(hud.countdown)}>{Math.ceil(hud.countdown)}</span>
          </div>
        )}
        {hud.countdown <= 0 && hud.messageAge < 2.2 && hud.message && (
          <div className={`hud-message ${hud.messageAge < 0.2 ? "fresh" : ""}`}>{hud.message}</div>
        )}
      </div>

      <div className="hud-keys">
        <span><b>WASD</b> steer</span>
        <span><b>SHIFT</b> boost</span>
        <span><b>SPACE</b> drift</span>
        <span><b>R</b> reset</span>
        <span><b>ESC</b> pause</span>
      </div>
    </div>
  );
}

export function PauseOverlay({
  onResume,
  onRestart,
  onQuit,
}: {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  return (
    <div className="overlay pause-overlay">
      <div className="pause-card">
        <div className="label">SYSTEM PAUSED</div>
        <h2>HOLD POSITION</h2>
        <div className="pause-actions">
          <button className="btn btn-primary" onClick={onResume}>Resume</button>
          <button className="btn btn-ghost" onClick={onRestart}>Restart run</button>
          <button className="btn btn-ghost" onClick={onQuit}>Abandon</button>
        </div>
      </div>
    </div>
  );
}

export function Toasts({ items }: { items: Array<{ id: number; title: string; sub: string }> }) {
  return (
    <div className="toasts">
      {items.map((t) => (
        <div className="toast" key={t.id}>
          <span className="toast-dot" />
          <div>
            <b>{t.title}</b>
            <span>{t.sub}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SaveBadge({ save }: { save: SaveData }) {
  return <span className="save-badge">{save.callsign}</span>;
}
