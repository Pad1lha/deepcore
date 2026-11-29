/* Engine test-suite: run with `npm test` */
import { D } from '../src/core/bignum';
import { fmt, setNotation } from '../src/core/format';
import { Game } from '../src/engine/game';
import { serialize, deserialize } from '../src/state/save';
import { botStep } from './bot';
import * as Inv from '../src/systems/inventory';
import { tickMining, tripInfo } from '../src/systems/mining';
import { runOffline } from '../src/systems/offline';
import { planOffline } from '../src/systems/chrono';
import { doRupture, RUPTURE_REQ, fragmentGain } from '../src/systems/prestige';
import { buy } from '../src/systems/purchase';
import { claimDaily, dailyAvailable } from '../src/systems/progress';

let pass = 0, fail = 0;
function check(name: string, cond: boolean, info = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${info}`); }
}
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

console.log('BigNum');
check('add', D.from(1.5e20).add(2.5e20).eq(4e20));
check('sub to zero', D.from(5).sub(5).isZero());
check('mul exponents', D.parse('1e500').mul(D.parse('1e600')).eq(D.parse('1e1100')));
check('div', near(D.parse('6e1000').div(D.parse('2e998')).toNumber(), 300, 1e-12));
check('pow', D.from(10).pow(1000).eq(D.parse('1e1000')));
check('cmp negatives', D.from(-5).lt(-2) && D.from(-2).gt(-5));
check('beyond float range', D.parse('1e400').gt(D.parse('9e399')) && D.parse('1e400').toNumber() === Infinity);
check('parse/toString roundtrip', D.parse(D.parse('1.2345e9999').toString()).eq(D.parse('1.2345e9999')));
const cost10 = D.geoCost(D.from(10), 1.15, 5, 10);
let manual = D.ZERO; for (let i = 5; i < 15; i++) manual = manual.add(D.from(10).mul(D.powOf(1.15, i)));
check('geoCost = sum of levels', near(cost10.toNumber(), manual.toNumber(), 1e-9));
const n = D.geoMaxAffordable(D.from(10), 1.15, 5, cost10);
check('geoMaxAffordable', n === 10, `got ${n}`);
check('geoMaxAffordable huge', D.geoMaxAffordable(D.from(10), 1.5, 0, D.parse('1e300')) > 1600);

console.log('Format');
setNotation('standard');
check('K', fmt(1250) === '1.25K', fmt(1250));
check('M', fmt(5.7e6) === '5.70M');
check('Qa', fmt(1.5e15) === '1.50Qa');
check('e30 scientific', fmt(1e30) === '1.00e30', fmt(1e30));
check('e1000', fmt(D.parse('1e1000')) === '1.00e1000', fmt(D.parse('1e1000')));
setNotation('engineering');
check('engineering', fmt(1.5e7) === '15.00e6', fmt(1.5e7));
setNotation('standard');

console.log('Save / load');
{
  const g = new Game(); g.setSeed(1);
  for (let t = 0; t < 1200; t += 2) { g.simulate(2); botStep(g); }
  const json = serialize(g.state);
  const s2 = deserialize(json);
  check('money preserved', s2.money.eq(g.state.money));
  check('D revived in inventory', Object.values(s2.inventory).every((v) => v instanceof D));
  check('miners revived', s2.miners.every((m) => m.bagWeight instanceof D));
  check('upgrades preserved', JSON.stringify(s2.upgrades) === JSON.stringify(g.state.upgrades));
  const partial = JSON.parse(json); delete partial.chrono; delete partial.settings;
  const s3 = deserialize(JSON.stringify(partial));
  check('missing fields get defaults (forward compatible)', s3.chrono.split === 0.5 && s3.settings.quality === 'high');
}

console.log('Capacity & conservation');
{
  const g = new Game(); g.setSeed(3);
  let maxDepotRatio = 0, maxBagRatio = 0;
  for (let t = 0; t < 3600; t += 1) {
    g.simulate(1);
    if (t % 3 === 0) botStep(g);
    const r = Inv.depotWeight(g).div(g.stats.depotCapacity).toNumber();
    maxDepotRatio = Math.max(maxDepotRatio, r);
    const cap = tripInfo(g).cap;
    for (const m of g.state.miners) { maxBagRatio = Math.max(maxBagRatio, m.bagWeight.div(cap).toNumber()); }
  }
  check('depot never exceeds capacity', maxDepotRatio <= 1.0001, `max ${maxDepotRatio}`);
  check('bag never exceeds capacity (rares tolerance 1%)', maxBagRatio <= 1.01, `max ${maxBagRatio}`);
  // force a bottleneck: only the miners run (elevator stopped) → depot fills, miners wait, ore stays
  const g2 = new Game(); g2.setSeed(4);
  for (let t = 0; t < 1800; t++) tickMining(g2, 1);
  const depot = Inv.depotWeight(g2);
  const mined = g2.state.stats.oreMined;
  const inDepotUnits = ['cascalho', 'carvao', 'ferro'].reduce((a, id) => a.add(Inv.get(g2, id)), D.ZERO);
  check('full depot makes miners wait', g2.state.miners[0].phase === 'waiting');
  check('no ore lost when depot is full', near(inDepotUnits.toNumber(), mined.toNumber(), 1e-6), `${inDepotUnits} vs ${mined}`);
  check('depot is exactly full', near(depot.toNumber(), g2.stats.depotCapacity.toNumber(), 1e-6));
  // elevator: never exceeds capacity and everything it lifts is sold
  const g3 = new Game(); g3.setSeed(6);
  let maxCargo = 0;
  for (let t = 0; t < 1800; t++) {
    g3.simulate(1); if (t % 3 === 0) botStep(g3);
    maxCargo = Math.max(maxCargo, g3.state.elevator.cargoWeight.div(g3.stats.elevatorCapacity).toNumber());
  }
  check('elevator respects capacity', maxCargo <= 1.0001, `max ${maxCargo}`);
  const soldUnits = Object.values(g3.state.stats.sold).reduce((a, v) => a.add(v), D.ZERO);
  check('elevator sells what it lifts', soldUnits.gt(0) && g3.state.stats.elevatorTrips > 10, `${fmt(soldUnits)} / ${g3.state.stats.elevatorTrips}`);
}

console.log('Offline simulation');
{
  // build a mid-game state
  const base = new Game(); base.setSeed(5);
  for (let t = 0; t < 2400; t += 2) { base.simulate(2); botStep(base); }
  const snap = serialize(base.state);
  const H = 2 * 3600;
  // online reference
  const on = new Game(deserialize(snap)); on.setSeed(9);
  const e0 = on.state.stats.runEarnings;
  for (let t = 0; t < H; t += 0.5) on.simulate(0.5);
  const onlineGain = on.state.stats.runEarnings.sub(e0);
  // offline with 100% efficiency and plenty of echo
  const off = new Game(deserialize(snap)); off.setSeed(9);
  off.state.chrono.shop.simeff = 10;
  off.state.chrono.echo = 10 * 3600;
  off.state.chrono.shop.reservoir = 5;
  const t0 = Date.now();
  const res = runOffline(off, H)!;
  const ms = Date.now() - t0;
  const offlineGain = off.state.stats.runEarnings.sub(e0);
  const ratio = offlineGain.div(onlineGain).toNumber();
  check('offline covers full absence', near(res.simulated, H, 1e-9));
  check(`offline ≈ online production (ratio ${ratio.toFixed(3)})`, ratio > 0.85 && ratio < 1.15);
  check(`offline 2h simulation fast (${ms} ms)`, ms < 2000);
  check('report money matches', near(res.report.money.toNumber(), offlineGain.toNumber(), 1e-6));
  // echo limits the simulated time
  const lim = new Game(deserialize(snap));
  lim.state.chrono.echo = 3600; lim.state.chrono.split = 1; // no echo generation while away
  const plan = planOffline(lim, 10 * 3600);
  check('echo limits coverage', near(plan.covered, 3600, 1e-9), `${plan.covered}`);
  check('base efficiency 50%', near(plan.simulated, 1800, 1e-9));
  const r2 = runOffline(lim, 10 * 3600)!;
  check('echo consumed', lim.state.chrono.echo === 0 && near(r2.covered, 3600, 1e-9));
}

console.log('Purchases, prestige, daily');
{
  const g = new Game();
  g.state.money = D.from(1000);
  const ok = buy(g, 'bag', 3);
  check('buy multiple levels', ok && g.state.upgrades.bag === 3);
  check('cannot overspend', !buy(g, 'impact', 200));
  g.state.stats.runEarnings = RUPTURE_REQ.mul(10);
  const gain = fragmentGain(g);
  check('fragment gain > 0', gain.gte(1), fmt(gain));
  g.state.upgrades.impact = 50; g.state.depthLevel = 30; g.state.depth = 2700;
  const done = doRupture(g);
  check('rupture resets run', done && g.state.money.isZero() && !g.state.upgrades.impact && g.state.depthLevel === 0);
  check('rupture grants fragments', g.state.prestige.fragments.eq(gain) && g.state.prestige.ruptures === 1);
  check('fragments boost global multiplier', g.stats.fragmentMult.gt(1));
  const now = new Date('2026-11-29T10:00:00').getTime();
  check('daily available', dailyAvailable(g.state, now));
  const r1 = claimDaily(g, now);
  check('daily claim grants rubies', !!r1 && g.state.rubies >= r1.rubies);
  check('daily only once per day', claimDaily(g, now + 3600e3) === null);
  const r2 = claimDaily(g, now + 86400e3);
  check('streak advances next day', !!r2 && g.state.daily.streak === 2);
  claimDaily(g, now + 3 * 86400e3);
  check('streak resets after missing a day', g.state.daily.streak === 1);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
