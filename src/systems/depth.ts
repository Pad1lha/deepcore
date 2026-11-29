import { D } from '../core/bignum';
import { REGIONS } from '../data/regions';
import { WELL } from '../data/upgrades';
import type { Game } from '../engine/game';

export function wellCostMult(g: Game) {
  return g.state.tech.quantum_drill ? 0.5 : 1;
}

export function wellCost(g: Game, levels = 1): D {
  return D.geoCost(D.fromNumber(WELL.baseCost * wellCostMult(g)), WELL.growth, g.state.depthLevel, levels);
}

export function wellMax(g: Game): number {
  return D.geoMaxAffordable(D.fromNumber(WELL.baseCost * wellCostMult(g)), WELL.growth, g.state.depthLevel, g.state.money);
}

export function targetDepth(g: Game) {
  return WELL.metersAt(g.state.depthLevel);
}

export function buyWell(g: Game, n: number) {
  if (n <= 0) return false;
  const cost = wellCost(g, n);
  if (g.state.money.lt(cost)) return false;
  g.state.money = g.state.money.sub(cost);
  g.state.depthLevel += n;
  g.bus.emit('purchase', { kind: 'well', id: 'well', levels: n });
  return true;
}

/** Level needed to reach a given depth. */
export function levelForDepth(meters: number) {
  let l = 0;
  while (WELL.metersAt(l) < meters && l < 10000) l++;
  return l;
}

export function nextRegion(g: Game) {
  return REGIONS.find((r) => r.depth > g.state.depth) ?? null;
}

/** The shaft descends smoothly toward the target depth. */
export function tickDepth(g: Game, dt: number) {
  const s = g.state;
  const target = targetDepth(g);
  if (s.depth >= target) { s.depth = target; return; }
  const before = s.depth;
  const speed = Math.max(4, (target - s.depth) * 0.6);
  s.depth = Math.min(target, s.depth + speed * dt);
  g.invalidate();
  for (const r of REGIONS) {
    if (before < r.depth && s.depth >= r.depth && !s.regionsReached[r.id]) {
      s.regionsReached[r.id] = true;
      if (r.rubies > 0) g.addRubies(r.rubies, `Nova região: ${r.name}`);
      g.bus.emit('region:reached', { regionIndex: REGIONS.indexOf(r) });
    }
  }
}
