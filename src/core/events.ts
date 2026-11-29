import type { D } from './bignum';

/** All game events. Systems emit; UI, renderer and achievement tracking listen. */
export interface GameEvents {
  'ore:discovered': { oreId: string };
  'ore:rare': { oreId: string; amount: D; minerIndex: number };
  'miner:swing': { minerIndex: number; oreId: string };
  'miner:unload': { minerIndex: number; weight: D };
  'region:reached': { regionIndex: number };
  'forge:done': { slot: number; recipeId: string; amount: D };
  'sale': { itemId: string; amount: D; value: D };
  'contract:new': { id: string };
  'contract:done': { id: string; reward: D; rubies: number };
  'contract:expired': { id: string };
  'purchase': { kind: string; id: string; levels: number };
  'achievement': { id: string };
  'unlock': { key: string; label: string };
  'rupture': { fragments: D; count: number };
  'rubies': { amount: number; reason: string };
  'notice': { text: string; tone?: 'info' | 'warn' | 'good' | 'rare' };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<any>>>();
  /** When muted (offline simulation), events are counted but not dispatched to visual listeners. */
  muted = false;
  private mutedListeners = new Map<keyof GameEvents, Set<Handler<any>>>();

  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>, opts?: { evenWhenMuted?: boolean }) {
    const map = opts?.evenWhenMuted ? this.mutedListeners : this.handlers;
    if (!map.has(type)) map.set(type, new Set());
    map.get(type)!.add(fn);
    return () => map.get(type)!.delete(fn);
  }

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]) {
    this.mutedListeners.get(type)?.forEach((fn) => fn(payload));
    if (this.muted) return;
    this.handlers.get(type)?.forEach((fn) => fn(payload));
  }
}
