import type { Game } from '../engine/game';
import { eff } from './stats';

/**
 * Núcleo Cronológico. The core produces "time" (seconds) that is split between:
 *  - Carga Cronal: spent to run the operation faster while online (speed X costs X-1 charge/s)
 *  - Eco Temporal: covers offline time (how many seconds of absence get simulated)
 */
// Deliberately slow: the core is a long-term system that becomes strong over days/weeks.
// Base: 0.1 s of stored time per real second, i.e. ~2.4 h per day split between charge and echo.
export const BASE_RATE = 0.1;
export const BASE_CHARGE_CAP = 20 * 60;
export const BASE_ECHO_CAP = 2 * 3600;
export const SPEED_STEPS = [1, 2, 3, 5, 10, 30, 60];

export function chronoStats(g: Game) {
  const s = g.state;
  const flow = eff(s, 'flow');
  const dual = eff(s, 'dualcore');
  const rate = BASE_RATE * flow;
  const res = eff(s, 'reservoir');
  return {
    rate,
    chargeRate: rate * (s.chrono.split + dual),
    echoRate: rate * (1 - s.chrono.split + dual),
    chargeCap: BASE_CHARGE_CAP * (1 + 0.5 * res),
    echoCap: BASE_ECHO_CAP + res * 3600,
    simEff: eff(s, 'simeff'),
    maxSpeed: eff(s, 'sync'),
    persist: eff(s, 'persist'),
  };
}

export function availableSpeeds(g: Game) {
  const max = chronoStats(g).maxSpeed;
  return SPEED_STEPS.filter((x) => x <= max);
}

export function setSpeed(g: Game, x: number) {
  if (!availableSpeeds(g).includes(x)) return;
  if (x > 1 && g.state.chrono.charge < 1) {
    g.bus.emit('notice', { text: 'Carga Cronal insuficiente.', tone: 'warn' });
    return;
  }
  g.state.chrono.speed = x;
}

export function setSplit(g: Game, v: number) {
  g.state.chrono.split = Math.max(0, Math.min(1, v));
}

/** Advance the core by real time. Returns the effective game-speed multiplier for this frame. */
export function tickChrono(g: Game, realDt: number): number {
  const c = g.state.chrono;
  const cs = chronoStats(g);
  c.charge = Math.min(cs.chargeCap, c.charge + cs.chargeRate * realDt);
  c.echo = Math.min(cs.echoCap, c.echo + cs.echoRate * realDt);
  if (c.speed > 1) {
    const cost = (c.speed - 1) * realDt;
    if (c.charge >= cost) {
      c.charge -= cost;
      return c.speed;
    }
    // partial frame then stop
    const frac = c.charge / cost;
    const was = c.speed;
    c.charge = 0;
    c.speed = 1;
    g.bus.emit('notice', { text: 'Carga Cronal esgotada — velocidade normal.', tone: 'warn' });
    return 1 + (was - 1) * frac;
  }
  return 1;
}

/** Offline accounting: how many seconds will be simulated and resource changes. */
export function planOffline(g: Game, away: number) {
  const c = g.state.chrono;
  const cs = chronoStats(g);
  const echoAvailable = Math.min(cs.echoCap, c.echo + away * cs.echoRate);
  const covered = Math.min(away, echoAvailable);
  const echoAfter = echoAvailable - covered;
  const chargeGain = away * cs.chargeRate * cs.persist;
  return { covered, simulated: covered * cs.simEff, echoAfter, chargeGain, simEff: cs.simEff, echoAvailable };
}
