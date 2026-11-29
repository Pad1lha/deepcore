import { D } from '../core/bignum';
import { LEVELED } from '../data/upgrades';
import { REGIONS, RegionDef, regionIndexForDepth } from '../data/regions';
import { ITEM } from '../data/items';
import { ACHIEVEMENT_BONUS } from '../data/achievements';
import type { GameState } from '../state/state';

/** Derived values: everything systems need, computed from all modifier sources. */
export interface Stats {
  regionIndex: number;
  region: RegionDef;
  mixTotal: number;
  avgWeight: number; // kg per mix unit after compaction
  avgValue: number; // base value per mix unit

  swingTime: number;
  amountPerSwing: D;
  bagCapacity: D;
  weightMult: number;
  luck: number;
  travelTime: number; // one way
  unloadTime: number;
  minerCount: number;

  depotCapacity: D;

  elevatorCapacity: D; // kg per trip
  elevatorSpeed: number; // multiplier on shaft travel
  elevatorTravel: number; // seconds, one way, at the current depth
  elevatorLoad: number; // seconds to load (and to unload at the surface)

  sellMult: D; // all items
  rareMult: number;
  depthValueMult: number;

  globalMult: D; // fragments + achievements
  achievementMult: number;
  fragmentMult: D;
}

/** Global price scale: tunes how fast the early game pays out. */
export const BASE_PRICE = 2;

export const lvl = (s: GameState, id: string): number => {
  const def = LEVELED[id];
  if (!def) return 0;
  switch (def.store) {
    case 'upgrades': return s.upgrades[id] ?? 0;
    case 'employees': return s.employees[id] ?? 0;
    case 'chrono': return s.chrono.shop[id] ?? 0;
    case 'prestige': return s.prestige.shop[id] ?? 0;
  }
};

export const eff = (s: GameState, id: string): number => LEVELED[id].effect(lvl(s, id));

export function computeStats(s: GameState): Stats {
  const t = s.tech;
  const regionIndex = regionIndexForDepth(s.depth);
  const region = REGIONS[regionIndex];
  let mixTotal = 0, wSum = 0, vSum = 0;
  for (const [id, w] of Object.entries(region.mix)) {
    mixTotal += w;
    wSum += w * ITEM[id].weight;
    vSum += w * ITEM[id].value;
  }
  const weightMult = eff(s, 'compact');
  const avgWeight = (wSum / mixTotal) * weightMult;
  const avgValue = vSum / mixTotal;

  const achCount = Object.keys(s.achievements).length;
  const achievementMult = 1 + achCount * ACHIEVEMENT_BONUS;
  const fragmentMult = s.prestige.totalFragments.pow(0.8).mul(eff(s, 'pressao')).add(1);
  const globalMult = fragmentMult.mul(achievementMult);

  const swingTime = Math.max(0.12, 1.1 / eff(s, 'pick_speed'));
  // staff bonuses add to the matching upgrade line instead of multiplying it
  const amountPerSwing = D.fromNumber((eff(s, 'impact') + eff(s, 'supervisor') - 1) * region.yieldMult)
    .mul(eff(s, 'memoria'));

  const bagCapacity = D.fromNumber(10 * eff(s, 'bag') * (t.drones ? 1.5 : 1)).mul(eff(s, 'mochila_anc'));
  const logi = eff(s, 'logistics');
  let travelTime = 2 / (eff(s, 'boots') * logi);
  if (t.conveyor) travelTime *= 0.6;
  if (t.teleport) travelTime = 0;
  let unloadTime = 1 / (eff(s, 'unloader') * logi);
  if (t.drones) unloadTime /= 4;

  const qm = eff(s, 'quartermaster');
  const depotCapacity = D.fromNumber(eff(s, 'depot') * qm * (t.adv_storage ? 3 : 1)).mul(eff(s, 'mochila_anc'));

  // Elevator: the deeper the shaft, the longer each trip — speed upgrades keep up with depth.
  const anc = eff(s, 'elevador_anc');
  const elevatorCapacity = D.fromNumber(eff(s, 'elevator_cap') * qm * (t.twin ? 2 : 1) * anc);
  const elevatorSpeed = (eff(s, 'elevator_speed') + eff(s, 'operator') - 1) * (t.cable ? 1.5 : 1) * (t.magrail ? 2 : 1) * anc;
  const elevatorTravel = 1.5 + (0.5 * Math.sqrt(Math.max(0, s.depth))) / elevatorSpeed;
  const elevatorLoad = 1 / eff(s, 'elevator_load');

  const sellMult = D.fromNumber(BASE_PRICE * (eff(s, 'negotiation') + eff(s, 'manager') - 1) * eff(s, 'ressonancia')).mul(globalMult);
  const depthValueMult = 1 + s.depth / 1000;

  return {
    regionIndex, region, mixTotal, avgWeight, avgValue,
    swingTime, amountPerSwing, bagCapacity, weightMult,
    luck: eff(s, 'sensor') * (t.sonar ? 1.5 : 1),
    travelTime, unloadTime,
    minerCount: eff(s, 'miner_hire'),
    depotCapacity,
    elevatorCapacity, elevatorSpeed, elevatorTravel, elevatorLoad,
    sellMult,
    rareMult: eff(s, 'collectors'),
    depthValueMult,
    globalMult, achievementMult, fragmentMult,
  };
}

/** Sale price of one unit of an item right now (before market demand fluctuation). */
export function unitPrice(st: Stats, itemId: string): D {
  const it = ITEM[itemId];
  let p = st.sellMult.mul(it.value * st.depthValueMult);
  if (it.rarity !== 'common' && it.rarity !== 'uncommon') p = p.mul(st.rareMult);
  return p;
}
