import { D } from '../core/bignum';
import { ITEM } from '../data/items';
import { RECIPE, RECIPES, RecipeDef } from '../data/recipes';
import { FORGE_SLOT_COSTS } from '../data/upgrades';
import { ForgeSlot, GameState, newForgeSlot } from '../state/state';
import type { Game } from '../engine/game';
import * as Inv from './inventory';

export const FUEL = 'carvao';
const RESERVE_BATCHES = 3;

export function recipeUnlocked(s: GameState, r: RecipeDef, depth = 0): boolean {
  if (depth > 4) return false;
  if (r.fuel > 0 && !s.discovered[FUEL]) return false;
  for (const id of Object.keys(r.inputs)) {
    const it = ITEM[id];
    if (it.kind === 'ore') { if (!s.discovered[id]) return false; }
    else {
      const sub = RECIPES.find((x) => x.output === id);
      if (!sub || !recipeUnlocked(s, sub, depth + 1)) return false;
    }
  }
  return true;
}

export function unlockedRecipes(s: GameState) {
  return RECIPES.filter((r) => recipeUnlocked(s, r));
}

export function recipeTime(g: Game, r: RecipeDef) {
  return r.time / g.stats.forgeSpeed;
}

/** Units of recipe output craftable right now, limited by inputs, fuel and warehouse space. */
export function craftableUnits(g: Game, r: RecipeDef, spaceOverride?: D): { units: D; reason: string | null } {
  let units = spaceOverride ?? Inv.warehouseFree(g);
  let reason: string | null = units.lt(1) ? 'Armazém cheio' : null;
  for (const [id, q] of Object.entries(r.inputs)) {
    const can = Inv.get(g, id).div(q);
    if (can.lt(units)) { units = can; if (can.lt(1)) reason = `Sem ${ITEM[id].name}`; }
  }
  if (r.fuel > 0) {
    const per = r.fuel * g.stats.fuelMult;
    const can = Inv.get(g, FUEL).div(per);
    if (can.lt(units)) { units = can; if (can.lt(1)) reason = 'Sem combustível (Carvão)'; }
  }
  units = units.floor();
  return { units, reason: units.lt(1) ? reason ?? 'Insumos insuficientes' : null };
}

function profitRate(g: Game, r: RecipeDef) {
  let inVal = 0;
  for (const [id, q] of Object.entries(r.inputs)) inVal += ITEM[id].value * q;
  inVal += ITEM[FUEL].value * r.fuel * g.stats.fuelMult;
  return (ITEM[r.output].value * r.outQty - inVal) / r.time;
}

/** AUTO mode: most profitable recipe that can start now. */
function pickAuto(g: Game): RecipeDef | null {
  let best: RecipeDef | null = null, bestRate = -Infinity;
  for (const r of unlockedRecipes(g.state)) {
    if (craftableUnits(g, r).units.lt(1)) continue;
    const pr = profitRate(g, r);
    if (pr > bestRate) { bestRate = pr; best = r; }
  }
  return best;
}

function consume(g: Game, r: RecipeDef, units: D) {
  for (const [id, q] of Object.entries(r.inputs)) Inv.take(g, id, units.mul(q));
  if (r.fuel > 0) Inv.take(g, FUEL, units.mul(r.fuel * g.stats.fuelMult));
}

function produce(g: Game, slotIndex: number, r: RecipeDef, units: D) {
  const out = units.mul(r.outQty);
  Inv.add(g, r.output, out);
  const ps = g.state.stats.produced;
  ps[r.output] = (ps[r.output] ?? D.ZERO).add(out);
  g.state.stats.batchesDone++;
  g.report?.addProduct(r.output, out);
  if (g.stats.recycle > 0) {
    for (const [id, q] of Object.entries(r.inputs)) {
      if (ITEM[id].kind === 'ore') Inv.add(g, id, units.mul(q * g.stats.recycle));
    }
  }
  g.bus.emit('forge:done', { slot: slotIndex, recipeId: r.id, amount: out });
}

function tryStart(g: Game, f: ForgeSlot): boolean {
  if (!f.recipeId) { f.blocked = 'Selecione uma receita'; return false; }
  let r: RecipeDef | null;
  if (f.recipeId === 'auto') {
    r = g.stats.smartQueues ? pickAuto(g) : null;
    if (!r) { f.blocked = 'AUTO: aguardando insumos'; return false; }
  } else r = RECIPE[f.recipeId];
  if (!r) { f.blocked = 'Receita inválida'; return false; }
  const { units, reason } = craftableUnits(g, r);
  const batch = D.min(units, g.stats.batchSize);
  if (batch.lt(1)) { f.blocked = reason; return false; }
  consume(g, r, batch);
  f.active = true;
  f.activeRecipe = r.id;
  f.lastRecipe = r.id;
  f.batch = batch;
  f.progress = 0;
  f.blocked = null;
  return true;
}

function advanceSlot(g: Game, f: ForgeSlot, index: number, dt: number) {
  let t = dt;
  let guard = 0;
  if (!f.active && !tryStart(g, f)) return;
  while (t > 0 && f.active && guard++ < 32) {
    const r = RECIPE[f.activeRecipe!];
    const time = recipeTime(g, r);
    const remaining = time - f.progress;
    if (t < remaining) { f.progress += t; return; }
    t -= remaining;
    produce(g, index, r, f.batch);
    f.active = false; f.activeRecipe = null; f.batch = D.ZERO; f.progress = 0;
    // Bulk: many full batches fit in the remaining time (offline / speed-up)
    const n = Math.floor(t / time);
    if (n >= 2 && f.recipeId !== 'auto') {
      const { units } = craftableUnits(g, r);
      const k = Math.min(n, Math.floor(units.div(g.stats.batchSize).toNumber()));
      if (k >= 1) {
        const total = g.stats.batchSize.mul(k);
        consume(g, r, total);
        produce(g, index, r, total);
        t -= k * time;
      }
    }
    if (!tryStart(g, f)) return;
  }
}

export function tickForges(g: Game, dt: number) {
  const forges = g.state.forges;
  for (let i = 0; i < forges.length; i++) advanceSlot(g, forges[i], i, dt);
}

export function nextForgeCost(s: GameState): D | null {
  const c = FORGE_SLOT_COSTS[s.forges.length];
  return c === undefined ? null : D.fromNumber(c);
}

export function buildForge(g: Game): boolean {
  const cost = nextForgeCost(g.state);
  if (!cost || g.state.money.lt(cost)) return false;
  g.state.money = g.state.money.sub(cost);
  const slot = newForgeSlot();
  // sensible default recipe
  const rec = unlockedRecipes(g.state);
  slot.recipeId = g.state.forges.length === 0 ? (rec.find((r) => r.id === 'concreto')?.id ?? null) : null;
  g.state.forges.push(slot);
  g.invalidate();
  g.bus.emit('purchase', { kind: 'forge', id: 'slot', levels: 1 });
  return true;
}

export function setRecipe(g: Game, index: number, recipeId: string | null) {
  const f = g.state.forges[index];
  if (!f) return;
  f.recipeId = recipeId;
  f.blocked = null;
}

export function moveSlot(g: Game, index: number, dir: -1 | 1) {
  const arr = g.state.forges;
  const j = index + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[index], arr[j]] = [arr[j], arr[index]];
}

/** Input demand reserved for forges so the market does not sell what forges need. */
export function forgeReserve(g: Game): Record<string, D> {
  const res: Record<string, D> = {};
  const batch = g.stats.batchSize;
  const unlocked = unlockedRecipes(g.state);
  for (const f of g.state.forges) {
    // AUTO keeps a buffer for every unlocked recipe so it can always pick one (including intermediate chains)
    const list = f.recipeId === 'auto' ? unlocked : f.recipeId && RECIPE[f.recipeId] ? [RECIPE[f.recipeId]] : [];
    for (const r of list) {
    // keep enough for the next RESERVE_BATCHES batches so forges never starve between deliveries
    for (const [id, q] of Object.entries(r.inputs)) res[id] = (res[id] ?? D.ZERO).add(batch.mul(q * RESERVE_BATCHES));
    if (r.fuel > 0) res[FUEL] = (res[FUEL] ?? D.ZERO).add(batch.mul(r.fuel * g.stats.fuelMult * RESERVE_BATCHES));
    }
  }
  return res;
}
