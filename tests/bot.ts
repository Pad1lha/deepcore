import { Game } from '../src/engine/game';
import { UPGRADES, EMPLOYEES } from '../src/data/upgrades';
import { TECH } from '../src/data/tech';
import * as P from '../src/systems/purchase';
import { buyWell, wellCost } from '../src/systems/depth';
import { D } from '../src/core/bignum';

/** Greedy player: always buys the cheapest available improvement. */
export function botStep(g: Game) {
  const s = g.state;
  for (let guard = 0; guard < 50; guard++) {
    const opts: { cost: D; act: () => boolean }[] = [];
    for (const u of [...UPGRADES, ...(s.unlocked.staff ? EMPLOYEES : [])]) {
      if (u.visible && !u.visible(s)) continue;
      if (P.remainingLevels(g, u) <= 0) continue;
      opts.push({ cost: P.costOf(g, u, 1), act: () => P.buy(g, u.id, 1) });
    }
    opts.push({ cost: wellCost(g, 1).mul(0.7), act: () => buyWell(g, 1) });
    if (s.unlocked.tech) for (const t of TECH) if (P.techAvailable(g, t.id)) opts.push({ cost: D.fromNumber(t.cost).mul(0.6), act: () => P.buyTech(g, t.id) });
    opts.sort((a, b) => a.cost.cmp(b.cost));
    const best = opts[0];
    if (!best || !best.act()) break;
  }
}
