import { D } from '../core/bignum';
import { ITEMS } from '../data/items';
import type { Game } from '../engine/game';
import * as Inv from './inventory';
import { sellCargo } from './market';

/**
 * Shaft elevator: loading (at the depot) → up → selling (at the surface) → down → loading…
 * It takes whatever the depot holds, up to its capacity, so a slow or small elevator
 * becomes the bottleneck and the depot fills up (miners then wait — nothing is lost).
 */

/** Move up to `capacity` kg from the depot into a cargo, keeping the depot's ore proportions. */
function loadFromDepot(g: Game, capacity: D): { cargo: Record<string, D>; weight: D } {
  const depot = Inv.depotWeight(g);
  const cargo: Record<string, D> = {};
  if (depot.m <= 0) return { cargo, weight: D.ZERO };
  const take = D.min(depot, capacity);
  const f = take.div(depot).toNumber();
  for (const it of ITEMS) {
    const have = g.state.inventory[it.id];
    if (!have || have.m <= 0) continue;
    // f is 1 when the whole depot fits: take everything (avoids float leftovers)
    cargo[it.id] = Inv.take(g, it.id, f >= 1 ? have : have.mul(f));
  }
  return { cargo, weight: take };
}

/** Full cycle time when the elevator travels loaded both ways. */
export function elevatorCycle(g: Game) {
  const st = g.stats;
  return st.elevatorLoad * 2 + st.elevatorTravel * 2;
}

/** Theoretical throughput in kg/s. */
export function elevatorRate(g: Game): D {
  return g.stats.elevatorCapacity.div(elevatorCycle(g));
}

export function tickElevator(g: Game, dt: number) {
  const e = g.state.elevator;
  const st = g.stats;
  let t = dt;
  let guard = 0;
  while (t > 1e-9 && guard++ < 64) {
    switch (e.phase) {
      case 'loading': {
        // Bulk path (offline / high speed): many complete trips fit in the remaining time.
        const cycle = elevatorCycle(g);
        if (e.timer === 0 && t >= cycle * 2) {
          const k = Math.floor(t / cycle);
          const depot = Inv.depotWeight(g);
          const trips = Math.min(k, Math.ceil(depot.div(st.elevatorCapacity).toNumber()));
          if (trips >= 1) {
            const { cargo } = loadFromDepot(g, st.elevatorCapacity.mul(trips));
            const value = sellCargo(g, cargo);
            g.state.stats.elevatorTrips += trips;
            g.report?.addTrips(trips);
            g.bus.emit('elevator:sell', { value, trips });
            t -= trips * cycle;
            continue;
          }
          // empty depot: idle until ore arrives
          t = 0;
          break;
        }
        if (Inv.depotWeight(g).m <= 0) { e.timer = 0; t = 0; break; }
        const need = st.elevatorLoad - e.timer;
        if (t < need) { e.timer += t; t = 0; break; }
        t -= need;
        const { cargo, weight } = loadFromDepot(g, st.elevatorCapacity);
        e.cargo = cargo; e.cargoWeight = weight;
        e.phase = 'up'; e.timer = 0;
        break;
      }
      case 'up':
      case 'down': {
        const need = st.elevatorTravel - e.timer;
        if (t < need) { e.timer += t; t = 0; break; }
        t -= need;
        e.timer = 0;
        e.phase = e.phase === 'up' ? 'selling' : 'loading';
        break;
      }
      case 'selling': {
        const need = st.elevatorLoad - e.timer;
        if (t < need) { e.timer += t; t = 0; break; }
        t -= need;
        const value = sellCargo(g, e.cargo);
        g.state.stats.elevatorTrips++;
        g.report?.addTrips(1);
        g.bus.emit('elevator:sell', { value, trips: 1 });
        e.cargo = {}; e.cargoWeight = D.ZERO;
        e.phase = 'down'; e.timer = 0;
        break;
      }
    }
  }
}
