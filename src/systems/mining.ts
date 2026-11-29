import { D } from '../core/bignum';
import { ITEM } from '../data/items';
import { MinerState, newMiner } from '../state/state';
import type { Game } from '../engine/game';
import * as Inv from './inventory';

/** Max simulated miner agents. Extra hires are folded into each agent as a crew multiplier. */
export const MAX_AGENTS = 6;

export function agentLayout(minerCount: number) {
  const agents = Math.max(1, Math.min(MAX_AGENTS, minerCount));
  return { agents, crew: minerCount / agents };
}

/** Trip figures for one agent (used by mining, UI rates and the offline report). */
export function tripInfo(g: Game) {
  const st = g.stats;
  const { crew } = agentLayout(st.minerCount);
  const cap = st.bagCapacity.mul(crew);
  const amount = st.amountPerSwing.mul(crew);
  const swingWeight = amount.mul(st.avgWeight);
  const swingsPerTrip = Math.max(1, Math.ceil(cap.div(swingWeight).toNumber()));
  const unitsPerTrip = D.min(cap.div(st.avgWeight), amount.mul(swingsPerTrip));
  const tripTime = swingsPerTrip * st.swingTime + 2 * st.travelTime + st.unloadTime;
  return { cap, amount, swingWeight, swingsPerTrip, unitsPerTrip, tripTime, crew };
}

/** Theoretical extraction (units/s) across the whole crew. */
export function extractionRate(g: Game): D {
  const { agents } = agentLayout(g.stats.minerCount);
  const t = tripInfo(g);
  return t.unitsPerTrip.mul(agents).div(t.tripTime);
}

function pickOre(g: Game): string {
  const mix = g.stats.region.mix;
  let r = g.rng() * g.stats.mixTotal;
  for (const [id, w] of Object.entries(mix)) {
    r -= w;
    if (r <= 0) return id;
  }
  return Object.keys(mix)[0];
}

/** Roll rare finds for `swings` swings. Returns map id → amount. */
function rollRares(g: Game, swings: number, crew: number, minerIndex: number): Record<string, D> {
  const st = g.stats;
  const out: Record<string, D> = {};
  const rares = st.region.rares;
  for (const r of rares) {
    const p = Math.min(0.5, r.chance * st.luck);
    const expected = swings * p;
    let hits: number;
    if (expected > 50) hits = Math.round(expected);
    else {
      // cheap binomial approximation: floor + Bernoulli remainder
      hits = Math.floor(expected) + (g.rng() < expected - Math.floor(expected) ? 1 : 0);
    }
    if (hits <= 0) continue;
    // a rare find is one specimen per miner in the team — it never scales with drill output
    const amt = D.fromNumber(crew * hits);
    out[r.id] = (out[r.id] ?? D.ZERO).add(amt);
    g.state.stats.raresFound += hits;
    if (hits <= 3) g.bus.emit('ore:rare', { oreId: r.id, amount: amt, minerIndex });
  }
  return out;
}

function depositMix(g: Game, units: D, rares: Record<string, D>) {
  const st = g.stats;
  for (const [id, w] of Object.entries(st.region.mix)) {
    Inv.add(g, id, units.mul(w / st.mixTotal));
  }
  for (const [id, a] of Object.entries(rares)) Inv.add(g, id, a);
  g.state.stats.oreMined = g.state.stats.oreMined.add(units);
  g.report?.addOre(units);
}

function raresWeight(g: Game, rares: Record<string, D>): D {
  let w = D.ZERO;
  for (const [id, a] of Object.entries(rares)) w = w.add(a.mul(ITEM[id].weight * g.stats.weightMult));
  return w;
}

/** Try to unload the bag into the depot. Returns true if the bag is now empty. */
function tryUnload(g: Game, m: MinerState, index: number): boolean {
  if (m.bagWeight.m <= 0) return true;
  const free = Inv.depotFree(g);
  if (free.m <= 0) return false;
  if (free.gte(m.bagWeight)) {
    depositMix(g, m.bagUnits, m.bagRares);
    g.bus.emit('miner:unload', { minerIndex: index, weight: m.bagWeight });
    m.bagUnits = D.ZERO; m.bagRares = {}; m.bagWeight = D.ZERO;
    return true;
  }
  // partial unload: nothing is lost, the rest stays in the bag
  const f = free.div(m.bagWeight).toNumber();
  const part: Record<string, D> = {};
  for (const [id, a] of Object.entries(m.bagRares)) { part[id] = a.mul(f); m.bagRares[id] = a.mul(1 - f); }
  depositMix(g, m.bagUnits.mul(f), part);
  m.bagUnits = m.bagUnits.mul(1 - f);
  m.bagWeight = m.bagWeight.mul(1 - f);
  return false;
}

function advanceMiner(g: Game, m: MinerState, index: number, dt: number) {
  const st = g.stats;
  const trip = tripInfo(g);
  let t = dt;
  let guard = 0;
  while (t > 1e-9 && guard++ < 64) {
    switch (m.phase) {
      case 'mining': {
        if (m.bagWeight.m > 0 && m.bagWeight.gte(trip.cap.mul(0.9999))) { m.phase = 'toDepot'; m.timer = 0; continue; }
        // Bulk path: several complete trips fit in the remaining time (offline / high speed).
        if (m.bagWeight.m <= 0 && m.timer === 0 && t >= trip.tripTime * 2) {
          const free = Inv.depotFree(g);
          const tripWeight = trip.unitsPerTrip.mul(st.avgWeight);
          const byDepot = Math.floor(free.div(tripWeight).toNumber());
          const k = Math.min(Math.floor(t / trip.tripTime), byDepot);
          if (k >= 1) {
            const rares = rollRares(g, k * trip.swingsPerTrip, trip.crew, index);
            depositMix(g, trip.unitsPerTrip.mul(k), rares);
            m.lastOre = pickOre(g);
            t -= k * trip.tripTime;
            continue;
          }
        }
        const need = st.swingTime - m.timer;
        if (t < need) { m.timer += t; t = 0; break; }
        const room = trip.cap.sub(m.bagWeight);
        const swingsLeft = Math.max(1, Math.ceil(room.div(trip.swingWeight).toNumber()));
        let n = 1 + Math.floor((t - need) / st.swingTime);
        n = Math.min(n, swingsLeft);
        t -= need + (n - 1) * st.swingTime;
        m.timer = 0;
        // extract: rare finds first (they take bag space), then the regular mix fills what is left
        const rares = rollRares(g, n, trip.crew, index);
        const rw = raresWeight(g, rares);
        for (const [id, a] of Object.entries(rares)) m.bagRares[id] = (m.bagRares[id] ?? D.ZERO).add(a);
        m.bagWeight = m.bagWeight.add(rw);
        const mixRoom = D.max(0, room.sub(rw));
        let units = trip.amount.mul(n);
        let w = units.mul(st.avgWeight);
        if (w.gt(mixRoom)) { units = mixRoom.div(st.avgWeight); w = mixRoom; }
        m.bagUnits = m.bagUnits.add(units);
        m.bagWeight = m.bagWeight.add(w);
        m.lastOre = pickOre(g);
        if (n <= 2) g.bus.emit('miner:swing', { minerIndex: index, oreId: m.lastOre });
        if (m.bagWeight.gte(trip.cap.mul(0.9999))) { m.phase = 'toDepot'; m.timer = 0; }
        break;
      }
      case 'toDepot':
      case 'toMine': {
        const need = st.travelTime - m.timer;
        if (t < need) { m.timer += t; t = 0; break; }
        t -= Math.max(0, need);
        m.timer = 0;
        m.phase = m.phase === 'toDepot' ? 'unloading' : 'mining';
        break;
      }
      case 'unloading': {
        const need = st.unloadTime - m.timer;
        if (t < need) { m.timer += t; t = 0; break; }
        t -= Math.max(0, need);
        m.timer = 0;
        m.phase = tryUnload(g, m, index) ? 'toMine' : 'waiting';
        break;
      }
      case 'waiting': {
        if (tryUnload(g, m, index)) { m.phase = 'toMine'; m.timer = 0; }
        else { m.timer += t; t = 0; }
        break;
      }
    }
  }
}

export function tickMining(g: Game, dt: number) {
  const s = g.state;
  const { agents } = agentLayout(g.stats.minerCount);
  while (s.miners.length < agents) {
    const m = newMiner();
    // stagger new miners so they do not move in lockstep
    m.phase = 'toMine';
    m.timer = g.rng() * g.stats.travelTime;
    s.miners.push(m);
  }
  if (s.miners.length > agents) s.miners.length = agents;
  for (let i = 0; i < s.miners.length; i++) advanceMiner(g, s.miners[i], i, dt);
}

/** Bottleneck: how many miners are stuck waiting for depot space. */
export function waitingMiners(g: Game): number {
  return g.state.miners.filter((m) => m.phase === 'waiting').length;
}
