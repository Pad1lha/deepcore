import { D } from '../core/bignum';
import type { Game } from '../engine/game';
import { unitPrice } from './stats';

/** Surface market: everything the elevator brings up is sold on arrival. */

export function price(g: Game, itemId: string): D {
  return unitPrice(g.stats, itemId);
}

export function earn(g: Game, value: D) {
  const s = g.state;
  s.money = s.money.add(value);
  s.stats.runEarnings = s.stats.runEarnings.add(value);
  s.stats.totalEarnings = s.stats.totalEarnings.add(value);
  g.trackIncome(value);
  g.report?.addMoney(value);
}

/** Sell a cargo of ores. Returns the total value. */
export function sellCargo(g: Game, cargo: Record<string, D>): D {
  let total = D.ZERO;
  const sold = g.state.stats.sold;
  for (const [id, amount] of Object.entries(cargo)) {
    if (amount.m <= 0) continue;
    total = total.add(amount.mul(price(g, id)));
    sold[id] = (sold[id] ?? D.ZERO).add(amount);
  }
  if (total.m > 0) earn(g, total);
  return total;
}
