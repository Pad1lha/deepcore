import { D } from '../core/bignum';
import { EventBus } from '../core/events';
import { createInitialState, GameState } from '../state/state';
import { computeStats, Stats } from '../systems/stats';
import { tickMining } from '../systems/mining';
import { tickForges } from '../systems/forge';
import { tickMarket, tickContracts } from '../systems/market';
import { tickDepth } from '../systems/depth';
import { chronoStats, tickChrono } from '../systems/chrono';
import { tickAchievements, tickUnlocks } from '../systems/progress';
import type { SimReport } from '../systems/offline';

/**
 * Game orchestrator. Owns the state, the event bus and the cached derived stats.
 * Systems are plain functions run in a fixed order each simulation step.
 */
export class Game {
  state: GameState;
  bus = new EventBus();
  /** Active while running an offline simulation */
  report: SimReport | null = null;
  /** Measured inflow per item (units/s), smoothed. Not persisted. */
  flow: Record<string, number> = {};
  pendingSales = { amount: D.ZERO, value: D.ZERO, item: '' };
  /** Income per real second (last 30 s) */
  incomeLog10: D[] = [];

  private _stats: Stats | null = null;
  private flowAcc: Record<string, number> = {};
  private flowTimer = 0;
  private periodicTimer = 0;
  private incomeAcc = D.ZERO;
  private incomeTimer = 0;
  private seed: number;

  constructor(state?: GameState) {
    this.state = state ?? createInitialState();
    this.seed = (Date.now() % 2147483647) || 1;
  }

  /** Deterministic-enough PRNG (mulberry32) so simulations do not depend on Math.random. */
  rng = (): number => {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  setSeed(n: number) { this.seed = n || 1; }

  get stats(): Stats {
    if (!this._stats) this._stats = computeStats(this.state);
    return this._stats;
  }

  invalidate() { this._stats = null; }

  chronoCaps() { return chronoStats(this); }

  addRubies(n: number, reason: string) {
    this.state.rubies += n;
    this.report?.addRubies(n);
    this.bus.emit('rubies', { amount: n, reason });
  }

  applyChronoBonus(chargeFrac: number, echoSeconds: number) {
    const cs = chronoStats(this);
    const c = this.state.chrono;
    c.charge = Math.min(cs.chargeCap, c.charge + cs.chargeCap * chargeFrac);
    c.echo = Math.min(cs.echoCap, c.echo + echoSeconds);
  }

  trackFlow(id: string, amount: D) {
    this.flowAcc[id] = (this.flowAcc[id] ?? 0) + amount.toNumber();
  }

  trackIncome(v: D) {
    if (!this.report) this.incomeAcc = this.incomeAcc.add(v);
  }

  /** Average income per second over the recent window. */
  incomePerSec(): D {
    const h = this.incomeLog10;
    if (h.length === 0) return D.ZERO;
    let sum = D.ZERO;
    for (const v of h) sum = sum.add(v);
    return sum.div(h.length);
  }

  /** Online frame: real time → chrono → game time. */
  tick(realDt: number) {
    const s = this.state;
    s.playTime += realDt;
    const speed = tickChrono(this, realDt);
    let gameDt = realDt * speed;
    // sub-step to keep systems responsive; they also batch internally
    while (gameDt > 0) {
      const step = Math.min(gameDt, 1);
      this.simulate(step);
      gameDt -= step;
    }
    this.incomeTimer += realDt;
    if (this.incomeTimer >= 1) {
      this.incomeLog10.push(this.incomeAcc.div(this.incomeTimer));
      if (this.incomeLog10.length > 30) this.incomeLog10.shift();
      this.incomeAcc = D.ZERO;
      this.incomeTimer = 0;
    }
  }

  /** One simulation step of game time. Shared by online play and offline simulation. */
  simulate(dt: number) {
    const s = this.state;
    s.time += dt;
    tickDepth(this, dt);
    tickMining(this, dt);
    tickForges(this, dt);
    tickMarket(this, dt);
    tickContracts(this, dt);
    this.flowTimer += dt;
    if (this.flowTimer >= 2) {
      for (const k of new Set([...Object.keys(this.flowAcc), ...Object.keys(this.flow)])) {
        const rate = (this.flowAcc[k] ?? 0) / this.flowTimer;
        this.flow[k] = (this.flow[k] ?? rate) * 0.7 + rate * 0.3;
      }
      this.flowAcc = {};
      this.flowTimer = 0;
    }
    this.periodicTimer += dt;
    if (this.periodicTimer >= 1) {
      this.periodicTimer = 0;
      this.runPeriodic();
    }
  }

  runPeriodic() {
    tickAchievements(this);
    tickUnlocks(this);
  }
}
