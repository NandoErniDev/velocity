import { useCallback, useEffect, useRef, useState } from "react";
import { Game, type GameSettings } from "./game/game";
import { TRACKS, trackById } from "./game/tracks";
import { RIVAL_NAMES, vehicleById } from "./game/vehicles";
import type { HudState, Mode, RaceConfig, RaceResult, Screen } from "./game/types";
import {
  defaultSave,
  isVehicleUnlocked,
  loadSave,
  medalForTime,
  medalRank,
  persist,
  refreshUnlocks,
  type SaveData,
} from "./game/progress";
import { evaluateAchievements } from "./game/achievements";
import { Hud, PauseOverlay, Toasts } from "./ui/Hud";
import {
  AchievementsScreen,
  ChampionshipScreen,
  GarageScreen,
  MenuScreen,
  RecordsScreen,
  ResultsScreen,
  SettingsScreen,
  TracksScreen,
  type Selection,
  type UiContext,
} from "./ui/Screens";

const POINTS = [10, 8, 6, 5, 4, 3];

const settingsOf = (save: SaveData): GameSettings => ({
  quality: save.settings.quality,
  audio: save.settings.audio,
  shake: save.settings.shake,
  sensitivity: save.settings.sensitivity,
});

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [screen, setScreen] = useState<Screen>("menu");
  const [sel, setSelState] = useState<Selection>({
    trackId: "cloudline",
    vehicleId: "vector",
    difficulty: "pro",
    mode: "timetrial",
    ghostOn: true,
  });
  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<RaceResult | null>(null);
  const [gained, setGained] = useState<string[]>([]);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [raceTrack, setRaceTrack] = useState("cloudline");
  const [toasts, setToasts] = useState<Array<{ id: number; title: string; sub: string }>>([]);

  const saveRef = useRef(save);
  saveRef.current = save;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const selRef = useRef(sel);
  selRef.current = sel;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const builtRef = useRef("");
  const lastCfgRef = useRef<RaceConfig | null>(null);
  const toastId = useRef(0);

  const notify = useCallback((title: string, sub: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, title, sub }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4800);
  }, []);

  const finishRace = useCallback(
    (r: RaceResult) => {
      const data: SaveData = JSON.parse(JSON.stringify(saveRef.current));
      const spec = trackById(r.trackId);
      data.stats.races += 1;
      data.stats.laps += r.lapTimes.length;
      const trackLength = gameRef.current?.getTrack()?.length ?? 0;
      data.stats.distance += trackLength * r.lapTimes.length;
      data.stats.airtime += r.airtime;
      data.stats.boosts += r.boostTime;
      data.stats.drifts += r.driftTime;
      data.stats.collisions += r.collisions;
      data.stats.topSpeed = Math.max(data.stats.topSpeed, r.topSpeed);
      if (r.mode === "championship" && r.position === 1) data.stats.wins += 1;

      if (r.mode !== "practice" && r.finished) {
        const prev = data.bestRace[r.trackId];
        if (!prev || r.totalTime < prev) {
          data.bestRace[r.trackId] = r.totalTime;
          r.isRecord = true;
        }
        if (!data.bestLap[r.trackId] || r.bestLap < data.bestLap[r.trackId]) {
          data.bestLap[r.trackId] = r.bestLap;
          const ghost = gameRef.current?.getGhost();
          if (ghost) data.ghosts[r.trackId] = ghost;
        }
        const medal = medalForTime(r.trackId, r.totalTime);
        r.medal = medal;
        const tier = { ...(data.medals[r.trackId] ?? {}) };
        if (medalRank(medal) > medalRank(tier[r.difficulty])) tier[r.difficulty] = medal;
        data.medals[r.trackId] = tier;
      }

      if (r.mode === "championship") {
        const round = data.championship.round;
        const pts = POINTS[Math.max(0, Math.min(5, r.position - 1))];
        r.points = pts;
        data.championship.points += pts;
        data.championship.difficulty = r.difficulty;
        data.championship.results.push({
          trackId: r.trackId,
          position: r.position,
          points: pts,
          time: r.totalTime,
        });
        if (data.championship.standings.length === 0) {
          data.championship.standings = [
            { name: data.callsign, points: 0 },
            ...RIVAL_NAMES.slice(0, 5).map((name) => ({ name, points: 0 })),
          ];
        }
        const table = new Map(data.championship.standings.map((s) => [s.name, s.points]));
        const opponents = [...(r.opponents ?? [])].sort((a, b) => b.progress - a.progress);
        let slot = 0;
        for (const o of opponents) {
          slot++;
          if (slot === r.position) slot++;
          const p = POINTS[Math.max(0, Math.min(5, slot - 1))];
          table.set(o.name, (table.get(o.name) ?? 0) + p);
        }
        table.set(data.callsign, (table.get(data.callsign) ?? 0) + pts);
        data.championship.standings = [...table].map(([name, points]) => ({ name, points }));
        data.championship.round = Math.min(5, round + 1);
        if (data.championship.round >= 5) data.championship.complete = true;
      }

      const earned = evaluateAchievements(data);
      const newCraft = refreshUnlocks(data);

      setSave(data);
      persist(data);
      setResult(r);
      setGained(earned.map((a) => a.id));
      setUnlocked(newCraft);
      setScreen("results");
      setPaused(false);
      pausedRef.current = false;

      for (const a of earned) notify("ACHIEVEMENT", a.name);
      for (const id of newCraft) notify("CRAFT UNLOCKED", vehicleById(id).name);
      if (r.isRecord) notify("CIRCUIT RECORD", spec.name);
    },
    [notify],
  );

  const finishRef = useRef(finishRace);
  finishRef.current = finishRace;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Game(
      canvas,
      {
        onHud: (h) => setHud(h),
        onFinish: (r) => finishRef.current(r),
        onPauseRequest: () => {
          if (screenRef.current !== "race") return;
          const next = !pausedRef.current;
          pausedRef.current = next;
          setPaused(next);
          game.setPaused(next);
        },
      },
      settingsOf(saveRef.current),
    );
    gameRef.current = game;
    document.getElementById("boot")?.remove();
    game.showroom(selRef.current.trackId, selRef.current.vehicleId);
    builtRef.current = `${selRef.current.trackId}:${selRef.current.vehicleId}:${saveRef.current.settings.quality}`;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  // keep the showroom in sync with the menu selection
  useEffect(() => {
    if (screen === "race" || screen === "results") return;
    const key = `${sel.trackId}:${sel.vehicleId}:${save.settings.quality}`;
    if (builtRef.current === key) return;
    builtRef.current = key;
    gameRef.current?.showroom(sel.trackId, sel.vehicleId);
  }, [screen, sel.trackId, sel.vehicleId, save.settings.quality]);

  useEffect(() => {
    gameRef.current?.setSettings(settingsOf(save));
  }, [save.settings]);

  const start = useCallback((mode: Mode, trackId?: string, difficultyOverride?: RaceConfig["difficulty"]) => {
    const current = saveRef.current;
    const selNow = selRef.current;
    const chosenTrack = trackId ?? selNow.trackId;
    const difficulty = difficultyOverride ?? selNow.difficulty;
    const vehicleId = isVehicleUnlocked(current, selNow.vehicleId) ? selNow.vehicleId : current.unlocked[0];
    const cfg: RaceConfig = {
      trackId: chosenTrack,
      vehicleId,
      difficulty,
      mode,
      laps: 3,
      ghostOn: selNow.ghostOn,
      opponents: mode === "championship" ? 5 : 0,
      round: current.championship.round,
    };
    lastCfgRef.current = cfg;
    builtRef.current = "__race__";
    setRaceTrack(chosenTrack);
    setResult(null);
    setGained([]);
    setUnlocked([]);
    setHud(null);
    setPaused(false);
    pausedRef.current = false;
    setScreen("race");
    setSelState((s) => ({ ...s, trackId: chosenTrack, difficulty }));
    const ghost = mode === "timetrial" && selNow.ghostOn ? current.ghosts[chosenTrack] : undefined;
    gameRef.current?.startRace(cfg, ghost);
  }, []);

  const startChampionship = useCallback(() => {
    const current: SaveData = JSON.parse(JSON.stringify(saveRef.current));
    if (current.championship.complete) {
      current.championship = {
        round: 0,
        points: 0,
        difficulty: selRef.current.difficulty,
        results: [],
        complete: false,
        standings: [],
      };
      setSave(current);
      persist(current);
    }
    if (current.championship.standings.length === 0) {
      current.championship.standings = [
        { name: current.callsign, points: 0 },
        ...RIVAL_NAMES.slice(0, 5).map((name) => ({ name, points: 0 })),
      ];
      setSave(current);
      persist(current);
    }
    const round = Math.min(4, current.championship.round);
    start("championship", TRACKS[round].id, selRef.current.difficulty);
  }, [start]);

  const retry = useCallback(() => {
    const cfg = lastCfgRef.current;
    if (!cfg) return;
    start(cfg.mode, cfg.trackId, cfg.difficulty);
  }, [start]);

  const nav = useCallback((s: Screen) => {
    if (s === "menu" && screenRef.current === "race") gameRef.current?.setPaused(false);
    setPaused(false);
    pausedRef.current = false;
    setScreen(s);
  }, []);

  const setSel = useCallback((patch: Partial<Selection>) => {
    setSelState((s) => ({ ...s, ...patch }));
  }, []);

  const updateSettings = useCallback((patch: Partial<SaveData["settings"]>) => {
    setSave((prev) => {
      const next = { ...prev, settings: { ...prev.settings, ...patch } };
      persist(next);
      return next;
    });
  }, []);

  const resetProgress = useCallback(() => {
    const fresh = defaultSave();
    setSave(fresh);
    persist(fresh);
    builtRef.current = "";
    setScreen("menu");
    gameRef.current?.showroom("cloudline", "vector");
  }, []);

  const newSeason = useCallback(() => {
    setSave((prev) => {
      const next: SaveData = JSON.parse(JSON.stringify(prev));
      next.championship = {
        round: 0,
        points: 0,
        difficulty: prev.championship.difficulty,
        results: [],
        complete: false,
        standings: [],
      };
      persist(next);
      return next;
    });
  }, []);

  const setCallsign = useCallback((name: string) => {
    setSave((prev) => {
      const next = { ...prev, callsign: name || "PILOT" };
      const standings = next.championship.standings.map((s) =>
        s.name === prev.callsign ? { ...s, name: next.callsign } : s,
      );
      next.championship = { ...next.championship, standings };
      persist(next);
      return next;
    });
  }, []);

  const ctx: UiContext = {
    save,
    sel,
    setSel,
    nav,
    start,
    startChampionship,
    updateSettings,
    resetProgress,
    newSeason,
    setCallsign,
  };

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" />
      <div className="scanlines" />
      <div className="vignette" />

      {screen === "menu" && <MenuScreen ctx={ctx} />}
      {screen === "garage" && <GarageScreen ctx={ctx} />}
      {screen === "tracks" && <TracksScreen ctx={ctx} />}
      {screen === "championship" && <ChampionshipScreen ctx={ctx} />}
      {screen === "records" && <RecordsScreen ctx={ctx} />}
      {screen === "achievements" && <AchievementsScreen ctx={ctx} />}
      {screen === "settings" && <SettingsScreen ctx={ctx} />}

      {screen === "race" && hud && <Hud hud={hud} trackId={raceTrack} />}
      {screen === "race" && paused && (
        <PauseOverlay
          onResume={() => {
            setPaused(false);
            pausedRef.current = false;
            gameRef.current?.setPaused(false);
          }}
          onRestart={retry}
          onQuit={() => nav("menu")}
        />
      )}

      {screen === "results" && result && (
        <ResultsScreen
          ctx={ctx}
          result={result}
          gained={gained}
          unlocked={unlocked}
          onRetry={retry}
          onNext={startChampionship}
        />
      )}

      <Toasts items={toasts} />
    </div>
  );
}
