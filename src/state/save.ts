import { D } from '../core/bignum';
import { createInitialState, GameState, SAVE_VERSION } from './state';

/**
 * Versioned persistence. Big numbers are tagged so they round-trip exactly.
 * Loading deep-merges onto a fresh default state so new fields added in future
 * versions get sensible defaults, then migrations run in order.
 */
// v2 storage key: the interface overhaul ships with a fresh start (older saves are left untouched in storage)
const KEY = 'deepcore.save.v2';
const BACKUP_KEY = 'deepcore.save.v2.backup';
const TAG = '§D:';

export function serialize(state: GameState): string {
  return JSON.stringify(state, (_k, v) => (v instanceof D ? TAG + v.toString() : v));
}

function revive(_k: string, v: unknown) {
  if (typeof v === 'string' && v.startsWith(TAG)) return D.parse(v.slice(TAG.length));
  return v;
}

/** Fields whose values are D in the default state are revived as D even if saved as numbers. */
function mergeDefaults(def: any, saved: any): any {
  if (saved === undefined || saved === null) return def;
  if (def instanceof D) return saved instanceof D ? saved : D.from(typeof saved === 'number' || typeof saved === 'string' ? saved : 0);
  if (Array.isArray(def)) return Array.isArray(saved) ? saved : def;
  if (typeof def === 'object' && def !== null) {
    if (typeof saved !== 'object') return def;
    const out: any = { ...saved };
    for (const k of Object.keys(def)) out[k] = mergeDefaults(def[k], saved[k]);
    return out;
  }
  return typeof saved === typeof def ? saved : def;
}

/** Migrations: index n upgrades data from version n to n+1. */
const MIGRATIONS: ((s: any) => any)[] = [
  // v0 → v1: initial format (placeholder for future migrations)
  (s) => s,
];

export function deserialize(json: string): GameState {
  let raw = JSON.parse(json, revive);
  let v = typeof raw.version === 'number' ? raw.version : 0;
  while (v < SAVE_VERSION) {
    raw = MIGRATIONS[v]?.(raw) ?? raw;
    v++;
  }
  raw.version = SAVE_VERSION;
  const state = mergeDefaults(createInitialState(), raw) as GameState;
  reviveNested(state);
  return state;
}

/** Records of D (inventory, stats maps) and nested arrays need explicit revival. */
function reviveNested(s: GameState) {
  const toD = (rec: Record<string, any>) => { for (const k of Object.keys(rec)) rec[k] = D.from(rec[k] ?? 0); };
  toD(s.inventory);
  toD(s.stats.produced);
  toD(s.stats.sold);
  for (const m of s.miners) {
    m.bagUnits = D.from(m.bagUnits ?? 0);
    m.bagWeight = D.from(m.bagWeight ?? 0);
    m.bagRares = m.bagRares ?? {};
    toD(m.bagRares);
  }
  for (const f of s.forges) f.batch = D.from(f.batch ?? 0);
  for (const c of s.contracts) {
    c.amount = D.from(c.amount); c.delivered = D.from(c.delivered); c.reward = D.from(c.reward);
  }
}

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function saveGame(state: GameState, now = Date.now()): boolean {
  state.lastSave = now;
  const ls = storage();
  if (!ls) return false;
  try {
    const data = serialize(state);
    const prev = ls.getItem(KEY);
    if (prev) ls.setItem(BACKUP_KEY, prev);
    ls.setItem(KEY, data);
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  const ls = storage();
  if (!ls) return null;
  for (const key of [KEY, BACKUP_KEY]) {
    try {
      const data = ls.getItem(key);
      if (data) return deserialize(data);
    } catch {
      /* corrupted — try backup */
    }
  }
  return null;
}

export function wipeSave() {
  const ls = storage();
  try { ls?.removeItem(KEY); ls?.removeItem(BACKUP_KEY); } catch { /* ignore */ }
}

export function exportSave(state: GameState): string {
  return btoa(unescape(encodeURIComponent(serialize(state))));
}

export function importSave(text: string): GameState {
  const json = decodeURIComponent(escape(atob(text.trim())));
  return deserialize(json);
}
