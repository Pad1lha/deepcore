import { D } from '../core/bignum';
import { WELL } from '../data/upgrades';
import { newMiner } from '../state/state';
import type { Game } from '../engine/game';
import { eff } from './stats';

/** Layer 1 — Ruptura do Núcleo. */
export const RUPTURE_REQ = D.fromNumber(1e11);

export function fragmentGain(g: Game): D {
  const e = g.state.stats.runEarnings;
  if (e.lt(RUPTURE_REQ)) return D.ZERO;
  return e.div(RUPTURE_REQ).pow(0.45).mul(3).floor();
}

/** Earnings needed for the next fragment, for "how much is missing" displays. */
export function nextFragmentAt(g: Game): D {
  const cur = fragmentGain(g).toNumber();
  const target = cur + 1;
  return RUPTURE_REQ.mul(D.fromNumber(target / 3).pow(1 / 0.45));
}

export function canRupture(g: Game) {
  return fragmentGain(g).gte(1);
}

export function doRupture(g: Game): boolean {
  const gain = fragmentGain(g);
  if (gain.lt(1)) return false;
  const s = g.state;
  const p = s.prestige;
  p.ruptures++;
  p.fragments = p.fragments.add(gain);
  p.totalFragments = p.totalFragments.add(gain);
  if (s.stats.runEarnings.gt(p.bestRunEarnings)) p.bestRunEarnings = s.stats.runEarnings;

  const auto = eff(s, 'automacao');
  const her = eff(s, 'heranca');

  s.money = her > 0 ? D.fromNumber(500 * Math.pow(8, her)) : D.ZERO;
  s.depthLevel = her * 4;
  s.depth = WELL.metersAt(s.depthLevel);
  s.upgrades = {};
  s.employees = {};
  if (auto < 1) s.tech = {};
  if (auto < 2) s.forges = [];
  else s.forges.forEach((f) => { f.active = false; f.activeRecipe = null; f.progress = 0; f.batch = D.ZERO; });
  s.miners = [newMiner()];
  s.inventory = {};
  s.contracts = [];
  s.nextContractAt = s.time + 60;
  s.stats.runEarnings = D.ZERO;
  s.stats.runStart = Date.now();
  s.chrono.speed = 1;

  g.invalidate();
  g.bus.emit('rupture', { fragments: gain, count: p.ruptures });
  return true;
}
