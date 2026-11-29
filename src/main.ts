import './styles/main.css';
import { setNotation } from './core/format';
import { Game } from './engine/game';
import { loadGame, saveGame, importSave, serialize, deserialize, wipeSave } from './state/save';
import { runOffline } from './systems/offline';
import { dailyAvailable } from './systems/progress';
import { mountApp } from './ui/app';
import { offlineReport } from './ui/modals';

/** Gap (seconds) after which an interruption is treated as an absence (sleep, closed tab). */
const OFFLINE_THRESHOLD = 120;

/** Optional host hook (claude.ai artifact viewer): keeps state across live page updates. */
type Hot = { snapshot?: (fn: () => unknown) => void; ready?: (fn: (data: any) => void) => void; data?: any };
const hot: Hot | undefined = (window as any).claude?.hot;

function boot(hotData: any = {}) {
  let fromHot = null;
  try { if (hotData?.save) fromHot = deserialize(hotData.save); } catch { fromHot = null; }
  const loaded = fromHot ?? loadGame();
  const g = new Game(loaded ?? undefined);
  setNotation(g.state.settings.notation);
  document.body.classList.toggle('fx-low', g.state.settings.quality === 'low');

  // offline simulation before the UI starts
  const away = loaded ? (Date.now() - g.state.lastSave) / 1000 : 0;
  const offline = away >= OFFLINE_THRESHOLD ? runOffline(g, away) : null;

  // Once a reset or import starts, nothing may write the old state back (the reload itself fires
  // visibilitychange/beforeunload, which used to re-save the progress that had just been wiped).
  let saving = true;
  const save = () => { if (saving) saveGame(g.state); };
  const root = document.getElementById('app')!;
  const ctx = mountApp(root, g, {
    save,
    reset: () => { saving = false; wipeSave(); location.reload(); },
    importSave: (text) => {
      const st = importSave(text);
      st.lastSave = Date.now();
      saving = false;
      saveGame(st);
      location.reload();
    },
  });
  if (offline) offlineReport(ctx, offline);
  if (loaded && dailyAvailable(g.state) && g.state.unlocked.achievements) {
    setTimeout(() => ctx.toast('Sua recompensa diária está disponível na aba Conquistas.', { tone: 'ruby', icon: 'calendar', title: 'Recompensa diária' }), 1200);
  }

  // One loop per display frame: simulation, canvas and HUD move together, so motion is smooth.
  // requestAnimationFrame pauses in background tabs; a 1 s interval keeps the operation running there.
  let last = performance.now();
  const step = (now: number) => {
    const dt = (now - last) / 1000;
    last = now;
    if (dt > OFFLINE_THRESHOLD) {
      // the machine slept or the tab was frozen: simulate as an absence (uses Eco Temporal)
      const r = runOffline(g, dt);
      if (r) offlineReport(ctx, r);
      return;
    }
    g.tick(Math.max(0, dt));
    ctx.frame(Math.min(dt, 0.1));
  };
  const raf = (now: number) => { step(now); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  setInterval(() => { if (document.hidden) step(performance.now()); }, 1000);

  setInterval(save, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('beforeunload', save);
  try { hot?.snapshot?.(() => { g.state.lastSave = Date.now(); return saving ? { save: serialize(g.state) } : {}; }); } catch { /* not in a viewer */ }
  (window as any).deepcore = g; // debug handle
}

if (hot?.ready) hot.ready((data) => boot(data ?? {}));
else boot(hot?.data ?? {});
