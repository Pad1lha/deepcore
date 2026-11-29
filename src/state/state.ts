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

export interface ForgeSlot {
  recipeId: string | null; // 'auto' allowed when smart queues are owned
  progress: number;
  active: boolean;
  activeRecipe: string | null;
  lastRecipe?: string | null; // last recipe run (AUTO keeps its inputs reserved)
  batch: D; // size of the batch currently running
  blocked: string | null; // reason when idle
}

export interface Contract {
  id: string;
  itemId: string;
  amount: D;
  delivered: D;
  reward: D;
  rubies: number;
  status: 'offer' | 'active';
  expiresAt: number; // game time (s)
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
  forges: ForgeSlot[];
  sellEnabled: Record<string, boolean>;
  contracts: Contract[];
  nextContractAt: number;
  contractSeq: number;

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
    produced: Record<string, D>;
    sold: Record<string, D>;
    raresFound: number;
    contractsDone: number;
    batchesDone: number;
    maxOffline: number;
    runStart: number;
  };

  settings: Settings;
}

export const SAVE_VERSION = 1;

export function newMiner(): MinerState {
  return { phase: 'mining', timer: 0, bagUnits: D.ZERO, bagRares: {}, bagWeight: D.ZERO, lastOre: 'cascalho' };
}

export function newForgeSlot(): ForgeSlot {
  return { recipeId: null, progress: 0, active: false, activeRecipe: null, batch: D.ZERO, blocked: null };
}

export function createInitialState(now = Date.now()): GameState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSave: now,
    time: 0,
    playTime: 0,
    money: D.ZERO,
    rubies: 0,
    depthLevel: 0,
    depth: 0,
    upgrades: {},
    employees: {},
    tech: {},
    miners: [newMiner()],
    inventory: {},
    forges: [],
    sellEnabled: {},
    contracts: [],
    nextContractAt: 60,
    contractSeq: 0,
    discovered: {},
    regionsReached: { superficie: true },
    unlocked: { mining: true, market: true },
    achievements: {},
    daily: { lastClaim: '', streak: 0 },
    chrono: { charge: 0, echo: 2 * 3600, split: 0.5, speed: 1, shop: {} },
    prestige: { ruptures: 0, fragments: D.ZERO, totalFragments: D.ZERO, shop: {}, bestRunEarnings: D.ZERO },
    stats: {
      runEarnings: D.ZERO,
      totalEarnings: D.ZERO,
      oreMined: D.ZERO,
      produced: {},
      sold: {},
      raresFound: 0,
      contractsDone: 0,
      batchesDone: 0,
      maxOffline: 0,
      runStart: now,
    },
    settings: { notation: 'standard', quality: 'high', buyAmount: 1, showFloaters: true, sound: true },
  };
}

export function inv(state: GameState, id: string): D {
  return state.inventory[id] ?? D.ZERO;
}
