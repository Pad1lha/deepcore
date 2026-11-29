import { Game } from '../src/engine/game';
import { botStep } from './bot';
import { fmt, fmtTime } from '../src/core/format';
import { REGIONS } from '../src/data/regions';
import { canRupture, fragmentGain } from '../src/systems/prestige';
import { extractionRate } from '../src/systems/mining';
import { D } from '../src/core/bignum';
import * as Inv from '../src/systems/inventory';

const hours = Number(process.argv[2] ?? 24);
const g = new Game();
g.setSeed(42);
const seen = new Set<string>();
const log = (k: string, msg: string) => {
  if (!seen.has(k)) { seen.add(k); console.log(`[${fmtTime(g.state.time).padStart(8)}] ${msg}`); }
};
const t0 = Date.now();
let nextReport = 600;
let lastEarn = D.ZERO;
const DT = 2;
for (let t = 0; t < hours * 3600; t += DT) {
  g.simulate(DT);
  if (t % 4 === 0) botStep(g);
  const s = g.state;
  for (const k of Object.keys(s.unlocked)) log('tab' + k, `tab ${k}`);
  for (const r of REGIONS) if (s.regionsReached[r.id]) log('r' + r.id, `REGION ${r.name} (poço ${s.depthLevel})`);
  for (const k of Object.keys(s.tech)) log('tech' + k, `tech ${k}`);
  for (const e of [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13]) if (s.stats.totalEarnings.gte(e)) log('e' + e, `earned ${fmt(e)}`);
  if (canRupture(g)) log('rupt', `RUPTURE available (+${fmt(fragmentGain(g))} frags)`);
  if (s.time >= nextReport) {
    const span = hours > 6 ? 1800 : 600;
    nextReport += span;
    const inc = s.stats.runEarnings.sub(lastEarn).div(span);
    lastEarn = s.stats.runEarnings;
    const m = s.miners.map((x) => x.phase[0]).join('');
    const blocked = `${s.elevator.phase} cap=${fmt(g.stats.elevatorCapacity)} travel=${g.stats.elevatorTravel.toFixed(1)}s depot=${fmt(Inv.depotWeight(g))}/${fmt(g.stats.depotCapacity)}`;
    console.log(`  .. t=${fmtTime(s.time)} $${fmt(s.money)} inc/s=${fmt(inc)} depth=${Math.floor(s.depth)}m crew=${g.stats.minerCount} [${m}] ext=${fmt(extractionRate(g))}/s elev[${blocked}] ach=${Object.keys(s.achievements).length} rub=${s.rubies}`);
    console.log(`     lv=${JSON.stringify(s.upgrades)} emp=${JSON.stringify(s.employees)}`);
  }
}
console.log(`sim wall time ${(Date.now() - t0) / 1000}s`);
