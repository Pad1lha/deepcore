import { D } from '../core/bignum';
import type { Game } from '../engine/game';
import { planOffline } from './chrono';

/** Collects what happened during a muted (offline) simulation. */
export class SimReport {
  money = D.ZERO;
  ore = D.ZERO;
  products: Record<string, D> = {};
  contracts = 0;
  achievements: string[] = [];
  rubies = 0;
  rares = 0;
  regions: number[] = [];

  addMoney(v: D) { this.money = this.money.add(v); }
  addOre(v: D) { this.ore = this.ore.add(v); }
  addProduct(id: string, v: D) { this.products[id] = (this.products[id] ?? D.ZERO).add(v); }
  addContract() { this.contracts++; }
  addAchievement(id: string) { this.achievements.push(id); }
  addRubies(n: number) { this.rubies += n; }
}

export interface OfflineResult {
  away: number;
  covered: number;
  simulated: number;
  simEff: number;
  chargeGain: number;
  report: SimReport;
  depthBefore: number;
  depthAfter: number;
  moneyBefore: D;
  moneyAfter: D;
  rubiesDaily: boolean;
}

/** Max simulation steps; each system handles large dt through batching. */
const MAX_STEPS = 3000;

/**
 * Simulate `away` real seconds of absence by running the real systems in steps.
 * Capacities, queues, reserves and sales all behave exactly as online.
 */
export function runOffline(g: Game, away: number): OfflineResult | null {
  if (away < 10) return null;
  const plan = planOffline(g, away);
  const s = g.state;
  const depthBefore = s.depth;
  const moneyBefore = s.money;
  const raresBefore = s.stats.raresFound;
  const report = new SimReport();

  s.chrono.echo = plan.echoAfter;
  s.chrono.charge = Math.min(s.chrono.charge + plan.chargeGain, g.chronoCaps().chargeCap);
  s.chrono.speed = 1;

  if (plan.simulated > 0) {
    g.report = report;
    g.bus.muted = true;
    try {
      const step = Math.max(0.25, plan.simulated / MAX_STEPS);
      let left = plan.simulated;
      while (left > 1e-6) {
        const dt = Math.min(step, left);
        g.simulate(dt);
        left -= dt;
      }
      g.runPeriodic();
    } finally {
      g.bus.muted = false;
      g.report = null;
    }
  }
  report.rares = s.stats.raresFound - raresBefore;
  s.stats.maxOffline = Math.max(s.stats.maxOffline, away);
  return {
    away, covered: plan.covered, simulated: plan.simulated, simEff: plan.simEff, chargeGain: plan.chargeGain,
    report, depthBefore, depthAfter: s.depth, moneyBefore, moneyAfter: s.money, rubiesDaily: false,
  };
}
