import { D } from '../core/bignum';
import { LEVELED, LeveledDef } from '../data/upgrades';
import { TECH_BY_ID } from '../data/tech';
import type { Game } from '../engine/game';
import { lvl } from './stats';

/** Generic purchase logic for every leveled upgrade (money, rubies, fragments). */

export function balance(g: Game, def: LeveledDef): D {
  switch (def.currency) {
    case 'money': return g.state.money;
    case 'rubies': return D.fromNumber(g.state.rubies);
    case 'fragments': return g.state.prestige.fragments;
  }
}

function pay(g: Game, def: LeveledDef, cost: D) {
  switch (def.currency) {
    case 'money': g.state.money = g.state.money.sub(cost); break;
    case 'rubies': g.state.rubies -= Math.round(cost.toNumber()); break;
    case 'fragments': g.state.prestige.fragments = g.state.prestige.fragments.sub(cost); break;
  }
}

function setLevel(g: Game, def: LeveledDef, v: number) {
  const s = g.state;
  switch (def.store) {
    case 'upgrades': s.upgrades[def.id] = v; break;
    case 'employees': s.employees[def.id] = v; break;
    case 'chrono': s.chrono.shop[def.id] = v; break;
    case 'prestige': s.prestige.shop[def.id] = v; break;
  }
}

/** Cost for buying `n` levels (rubies/fragments are rounded up to integers). */
export function costOf(g: Game, def: LeveledDef, n: number): D {
  const c = D.geoCost(D.fromNumber(def.baseCost), def.growth, lvl(g.state, def.id), n);
  return def.currency === 'money' ? c : c.ceil();
}

export function remainingLevels(g: Game, def: LeveledDef) {
  return def.maxLevel === undefined ? Infinity : def.maxLevel - lvl(g.state, def.id);
}

/** Levels to buy for the chosen buy amount (0 = max affordable). Always ≥ 1 for display. */
export function amountToBuy(g: Game, def: LeveledDef, mode: number): number {
  const rem = remainingLevels(g, def);
  if (rem <= 0) return 0;
  if (def.currency !== 'money') return 1;
  if (mode === 0) {
    const n = D.geoMaxAffordable(D.fromNumber(def.baseCost), def.growth, lvl(g.state, def.id), balance(g, def));
    return Math.max(1, Math.min(rem, n));
  }
  return Math.min(rem, mode);
}

export function canBuy(g: Game, def: LeveledDef, n: number) {
  if (n <= 0 || remainingLevels(g, def) < n) return false;
  return balance(g, def).gte(costOf(g, def, n));
}

export function buy(g: Game, id: string, n: number): boolean {
  const def = LEVELED[id];
  if (!def || !canBuy(g, def, n)) return false;
  pay(g, def, costOf(g, def, n));
  setLevel(g, def, lvl(g.state, id) + n);
  g.invalidate();
  g.bus.emit('purchase', { kind: def.store, id, levels: n });
  return true;
}

// ---------------- technology ----------------

export function techAvailable(g: Game, id: string) {
  const t = TECH_BY_ID[id];
  if (!t || g.state.tech[id]) return false;
  if (!t.requires.every((r) => g.state.tech[r])) return false;
  return !t.condition || t.condition.test(g.state);
}

export function buyTech(g: Game, id: string) {
  const t = TECH_BY_ID[id];
  if (!techAvailable(g, id) || g.state.money.lt(t.cost)) return false;
  g.state.money = g.state.money.sub(t.cost);
  g.state.tech[id] = true;
  g.invalidate();
  g.bus.emit('purchase', { kind: 'tech', id, levels: 1 });
  return true;
}
