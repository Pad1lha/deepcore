import { D } from '../core/bignum';
import { ITEM, ITEMS } from '../data/items';
import type { Game } from '../engine/game';

/** Rubies granted the first time an item is discovered, by rarity. */
const DISCOVERY_RUBIES: Record<string, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 5, mythic: 10 };

/** Depot (raw ore, kg) and warehouse (products, units). Nothing is ever silently discarded. */

export function get(g: Game, id: string): D {
  return g.state.inventory[id] ?? D.ZERO;
}

export function add(g: Game, id: string, amount: D) {
  if (amount.m <= 0) return;
  const s = g.state;
  s.inventory[id] = get(g, id).add(amount);
  g.trackFlow(id, amount);
  if (!s.discovered[id]) {
    s.discovered[id] = true;
    g.bus.emit('ore:discovered', { oreId: id });
    const r = DISCOVERY_RUBIES[ITEM[id].rarity];
    if (r > 0) g.addRubies(r, `Descoberta: ${ITEM[id].name}`);
    g.invalidate();
  }
}

export function take(g: Game, id: string, amount: D): D {
  const have = get(g, id);
  const taken = D.min(have, amount);
  const rest = have.sub(taken);
  g.state.inventory[id] = rest.m <= 0 || rest.lt(1e-9) ? D.ZERO : rest;
  return taken;
}

export function depotWeight(g: Game): D {
  const wm = g.stats.weightMult;
  let w = D.ZERO;
  for (const it of ITEMS) {
    if (it.kind !== 'ore') continue;
    const n = g.state.inventory[it.id];
    if (n && n.m > 0) w = w.add(n.mul(it.weight * wm));
  }
  return w;
}

export function depotFree(g: Game): D {
  return D.max(0, g.stats.depotCapacity.sub(depotWeight(g)));
}

export function warehouseUnits(g: Game): D {
  let u = D.ZERO;
  for (const it of ITEMS) {
    if (it.kind !== 'product') continue;
    const n = g.state.inventory[it.id];
    if (n && n.m > 0) u = u.add(n);
  }
  return u;
}

/** Free warehouse space, also accounting for output reserved by running forge batches. */
export function warehouseFree(g: Game): D {
  let pending = D.ZERO;
  for (const f of g.state.forges) {
    if (f.active && f.activeRecipe) pending = pending.add(f.batch);
  }
  return D.max(0, g.stats.warehouseCapacity.sub(warehouseUnits(g)).sub(pending));
}

export function itemWeight(g: Game, id: string): number {
  return ITEM[id].weight * g.stats.weightMult;
}
