import { D } from '../core/bignum';
import { ITEMS } from '../data/items';
import type { Contract } from '../state/state';
import type { Game } from '../engine/game';
import * as Inv from './inventory';
import { forgeReserve } from './forge';
import { unitPrice } from './stats';

/** Demand index oscillates per item over game time (0.85 – 1.2). */
export function demand(g: Game, itemId: string): number {
  if (g.report) return 1; // offline simulation uses average demand
  const seed = hash(itemId);
  const t = g.state.time;
  return 1 + 0.12 * Math.sin(t / 97 + seed) + 0.05 * Math.sin(t / 23 + seed * 2.3);
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000;
  return h / 159;
}

export function price(g: Game, itemId: string): D {
  return unitPrice(g.stats, itemId).mul(demand(g, itemId));
}

export function isSelling(g: Game, itemId: string) {
  return g.state.sellEnabled[itemId] !== false;
}

/** Reserved amounts: forge input buffers plus active contract needs. */
export function reserves(g: Game): Record<string, D> {
  const res = forgeReserve(g);
  for (const c of g.state.contracts) {
    if (c.status !== 'active') continue;
    res[c.itemId] = (res[c.itemId] ?? D.ZERO).add(c.amount.sub(c.delivered));
  }
  return res;
}

export function earn(g: Game, value: D) {
  const s = g.state;
  s.money = s.money.add(value);
  s.stats.runEarnings = s.stats.runEarnings.add(value);
  s.stats.totalEarnings = s.stats.totalEarnings.add(value);
  g.trackIncome(value);
  g.report?.addMoney(value);
}

function sell(g: Game, itemId: string, amount: D) {
  if (amount.m <= 0) return D.ZERO;
  const taken = Inv.take(g, itemId, amount);
  const value = taken.mul(price(g, itemId));
  earn(g, value);
  const sold = g.state.stats.sold;
  sold[itemId] = (sold[itemId] ?? D.ZERO).add(taken);
  g.pendingSales.amount = g.pendingSales.amount.add(taken);
  g.pendingSales.value = g.pendingSales.value.add(value);
  g.pendingSales.item = itemId;
  return value;
}

/** Manual sell of everything above reserves for one item (administrative action). */
export function sellNow(g: Game, itemId: string) {
  const res = reserves(g)[itemId] ?? D.ZERO;
  return sell(g, itemId, D.max(0, Inv.get(g, itemId).sub(res)));
}

export function tickMarket(g: Game, _dt: number) {
  deliverContracts(g);
  const res = reserves(g);
  for (const it of ITEMS) {
    if (!isSelling(g, it.id)) continue;
    const have = g.state.inventory[it.id];
    if (!have || have.m <= 0) continue;
    const excess = have.sub(res[it.id] ?? D.ZERO);
    if (excess.m > 0 && excess.gte(0.01)) sell(g, it.id, excess);
  }
}

// ---------------- contracts ----------------

function deliverContracts(g: Game) {
  const s = g.state;
  for (const c of s.contracts) {
    if (c.status !== 'active') continue;
    const need = c.amount.sub(c.delivered);
    if (need.m <= 0) continue;
    const got = Inv.take(g, c.itemId, need);
    c.delivered = c.delivered.add(got);
  }
  for (const c of [...s.contracts]) {
    if (c.status === 'active' && c.delivered.gte(c.amount.mul(0.99999))) completeContract(g, c);
  }
}

function completeContract(g: Game, c: Contract) {
  const s = g.state;
  s.contracts = s.contracts.filter((x) => x !== c);
  earn(g, c.reward);
  if (c.rubies > 0) g.addRubies(c.rubies, 'Contrato concluído');
  s.stats.contractsDone++;
  g.report?.addContract();
  g.bus.emit('contract:done', { id: c.id, reward: c.reward, rubies: c.rubies });
}

export function acceptContract(g: Game, id: string) {
  const c = g.state.contracts.find((x) => x.id === id);
  if (!c || c.status !== 'offer') return;
  c.status = 'active';
  const rate = Math.max(0.01, g.flow[c.itemId] ?? 0);
  c.expiresAt = g.state.time + Math.max(600, (c.amount.toNumber() / rate) * 2.5);
}

export function declineContract(g: Game, id: string) {
  g.state.contracts = g.state.contracts.filter((x) => x.id !== id);
}

function generateContract(g: Game): Contract | null {
  const s = g.state;
  // candidates: items with real inflow
  const cands = ITEMS.filter((it) => (g.flow[it.id] ?? 0) > 0.005);
  if (cands.length === 0) return null;
  // favour products
  const weighted = cands.flatMap((it) => (it.kind === 'product' ? [it, it, it] : [it]));
  const it = weighted[Math.floor(g.rng() * weighted.length)];
  const rate = g.flow[it.id];
  const secs = 150 + g.rng() * 210;
  const amount = D.fromNumber(Math.max(5, rate * secs)).ceil();
  const bonus = 2 + g.rng();
  const reward = amount.mul(unitPrice(g.stats, it.id)).mul(bonus * g.stats.contractRewardMult);
  const rubies = g.rng() < 0.2 ? 1 + Math.floor(g.rng() * 2) : 0;
  return {
    id: `c${++s.contractSeq}`, itemId: it.id, amount, delivered: D.ZERO, reward, rubies,
    status: 'offer', expiresAt: s.time + 480,
  };
}

export function tickContracts(g: Game, _dt: number) {
  const s = g.state;
  if (!s.tech.contracts) return;
  for (const c of [...s.contracts]) {
    if (s.time >= c.expiresAt) {
      s.contracts = s.contracts.filter((x) => x !== c);
      if (c.status === 'active') {
        // undelivered goods return to stock — nothing lost
        Inv.add(g, c.itemId, c.delivered);
        g.bus.emit('contract:expired', { id: c.id });
      }
    }
  }
  if (s.time >= s.nextContractAt && s.contracts.length < g.stats.contractSlots) {
    const c = generateContract(g);
    s.nextContractAt = s.time + 90 + g.rng() * 60;
    if (c) {
      s.contracts.push(c);
      g.bus.emit('contract:new', { id: c.id });
    }
  }
}

