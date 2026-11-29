import { Game } from '../src/engine/game';
import { UPGRADES, EMPLOYEES } from '../src/data/upgrades';
import { TECH } from '../src/data/tech';
import * as P from '../src/systems/purchase';
import { buyWell, wellCost } from '../src/systems/depth';
import { buildForge, nextForgeCost, unlockedRecipes, setRecipe } from '../src/systems/forge';
import { acceptContract } from '../src/systems/market';
import { ITEM } from '../src/data/items';
import { D } from '../src/core/bignum';

/** Greedy player: buys the cheapest available improvement, configures forges, accepts contracts. */
export function botStep(g: Game) {
  const s = g.state;
  for (let guard = 0; guard < 50; guard++) {
    const opts: { cost: D; act: () => boolean }[] = [];
    for (const u of [...UPGRADES, ...(s.unlocked.staff ? EMPLOYEES : [])]) {
      if (u.visible && !u.visible(s)) continue;
      if (P.remainingLevels(g, u) <= 0) continue;
      const w = u.id === 'depot' || u.id === 'warehouse' ? 1.3 : 1;
      opts.push({ cost: P.costOf(g, u, 1).mul(w), act: () => P.buy(g, u.id, 1) });
    }
    opts.push({ cost: wellCost(g, 1).mul(0.7), act: () => buyWell(g, 1) });
    if (s.unlocked.forge) {
      const fc = nextForgeCost(s);
      if (fc) opts.push({ cost: fc.mul(0.8), act: () => buildForge(g) });
    }
    if (s.unlocked.tech) for (const t of TECH) if (P.techAvailable(g, t.id)) opts.push({ cost: D.fromNumber(t.cost).mul(0.6), act: () => P.buyTech(g, t.id) });
    opts.sort((a, b) => a.cost.cmp(b.cost));
    const best = opts[0];
    if (!best) break;
    // actual cost check happens inside act(); weighted cost only orders preferences
    if (!best.act()) break;
  }
  const rec = unlockedRecipes(s).sort((a, b) => ITEM[b.output].value / b.time - ITEM[a.output].value / a.time);
  s.forges.forEach((f, i) => {
    if (s.tech.smart) { if (f.recipeId !== 'auto') setRecipe(g, i, 'auto'); return; }
    const want = rec[i % Math.max(1, rec.length)]?.id ?? null;
    if (f.recipeId !== want) setRecipe(g, i, want);
  });
  for (const c of s.contracts) if (c.status === 'offer') acceptContract(g, c.id);
}
