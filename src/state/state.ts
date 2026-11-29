import { D } from '../core/bignum';

export type MinerPhase = 'mining' | 'toDepot' | 'unloading' | 'waiting' | 'toMine';

export interface MinerState {
  phase: MinerPhase;
  timer: number; // seconds elapsed within the current phase/swing
  bagUnits: D; // units of the regional mix in the bag
  bagRares: Record<string, D>;
  bagWeight: D;
  lastOre: string;
}

export type ElevatorPhase = 'loading' | 'up' | 'selling' | 'down';

/** The shaft elevator: loads from the depot, rises to the surface and sells the cargo there. */
export interface ElevatorState {
  phase: ElevatorPhase;
  timer: number;
  cargo: Record<string, D>; // units per ore
  cargoWeight: D;
}

export interface Settings {
  notation: 'standard' | 'scientific' | 'engineering';
  quality: 'high' | 'medium' | 'low';
  buyAmount: 1 | 10 | 25 | 0; // 0 = max
  showFloaters: boolean;
  sound: boolean;
}

export interface GameState {
  version: number;
  createdAt: number;
  lastSave: number;
  /** game-time seconds elapsed in the current run */
  time: number;
  /** total real seconds played (online) */
  playTime: number;

  money: D;
  rubies: number;

  // run-level progress
  depthLevel: number; // "Poço" level
  depth: number; // meters reached (animates toward the target)
  upgrades: Record<string, number>;
  employees: Record<string, number>;
  tech: Record<string, boolean>;
  miners: MinerState[];
  inventory: Record<string, D>;
  elevator: ElevatorState;

  // discovery / codex (permanent)
  discovered: Record<string, boolean>;
  regionsReached: Record<string, boolean>;
  unlocked: Record<string, boolean>;

  // permanent meta
  achievements: Record<string, boolean>;
  daily: { lastClaim: string; streak: number };
  chrono: {
    charge: number; // seconds of bonus time
    echo: number; // seconds of offline coverage
    split: number; // 0..1 → share to Carga Cronal
    speed: number; // active multiplier (1 = off)
    shop: Record<string, number>;
  };
  prestige: {
    ruptures: number;
    fragments: D;
    totalFragments: D;
    shop: Record<string, number>;
    bestRunEarnings: D;
  };

  stats: {
    runEarnings: D;
    totalEarnings: D;
    oreMined: D;
    sold: Record<string, D>;
    raresFound: number;
    elevatorTrips: number;
    maxOffline: number;
    runStart: number;
  };

  settings: Settings;
}

export const SAVE_VERSION = 2;

export function newMiner(): MinerState {
  return { phase: 'mining', timer: 0, bagUnits: D.ZERO, bagRares: {}, bagWeight: D.ZERO, lastOre: 'cascalho' };
}

export function newElevator(): ElevatorState {
  return { phase: 'loading', timer: 0, cargo: {}, cargoWeight: D.ZERO };
}

export function createInitialState(now = Date.now()): GameState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSave: now,
    time: 0,
    playTime: 0,
    money: D.fromNumber(15),
    rubies: 0,
    depthLevel: 0,
    depth: 0,
    upgrades: {},
    employees: {},
    tech: {},
    miners: [newMiner()],
    inventory: {},
    elevator: newElevator(),
    discovered: {},
    regionsReached: { superficie: true },
    unlocked: { mining: true },
    achievements: {},
    daily: { lastClaim: '', streak: 0 },
    chrono: { charge: 0, echo: 3600, split: 0.5, speed: 1, shop: {} },
    prestige: { ruptures: 0, fragments: D.ZERO, totalFragments: D.ZERO, shop: {}, bestRunEarnings: D.ZERO },
    stats: {
      runEarnings: D.ZERO,
      totalEarnings: D.ZERO,
      oreMined: D.ZERO,
      sold: {},
      raresFound: 0,
      elevatorTrips: 0,
      maxOffline: 0,
      runStart: now,
    },
    settings: { notation: 'standard', quality: 'high', buyAmount: 1, showFloaters: true, sound: true },
  };
}

export function inv(state: GameState, id: string): D {
  return state.inventory[id] ?? D.ZERO;
}
