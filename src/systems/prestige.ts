import { D } from '../core/bignum';
import { WELL } from '../data/upgrades';
import { newElevator, newMiner } from '../state/state';
import type { Game } from '../engine/game';
import { eff } from './stats';

/** Layer 1 — Ruptura do Núcleo. */
export const RUPTURE_REQ = D.fromNumber(1e10);
/** Fragments grow slowly with earnings so the loop stays rewarding instead of running away. */
const GAIN_EXP = 0.22;

export function fragmentGain(g: Game): D {
  const e = g.state.stats.runEarnings;
  if (e.lt(RUPTURE_REQ)) return D.ZERO;
  return e.div(RUPTURE_REQ).pow(GAIN_EXP).mul(3).floor();
}

/** Earnings needed for the next fragment, for "how much is missing" displays. */
export function nextFragmentAt(g: Game): D {
  const cur = fragmentGain(g).toNumber();
  const target = cur + 1;
  return RUPTURE_REQ.mul(D.fromNumber(target / 3).pow(1 / GAIN_EXP));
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
  s.miners = [newMiner()];
  s.elevator = newElevator();
  s.inventory = {};
  s.stats.runEarnings = D.ZERO;
  s.stats.runStart = Date.now();
  s.chrono.speed = 1;

  g.invalidate();
  g.bus.emit('rupture', { fragments: gain, count: p.ruptures });
  return true;
}
