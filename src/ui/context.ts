import type { Game } from '../engine/game';

export interface TabView {
  el: HTMLElement;
  /** Throttled DOM refresh (~8 Hz): text, lists, buttons. */
  update(): void;
  /** Every animation frame: canvas and fast-moving bars only. Keep it cheap. */
  frame?(dt: number): void;
  /** When this string changes the tab is rebuilt (new unlocks, structure changes). */
  signature?(): string;
  destroy?(): void;
}

export interface UICtx {
  g: Game;
  toast(text: string, opts?: { tone?: string; icon?: string; title?: string; ms?: number }): void;
  openModal(content: HTMLElement, opts?: { onClose?: () => void; dismissable?: boolean }): () => void;
  setTab(id: string): void;
  save(): void;
  fx(): 'high' | 'medium' | 'low';
  /** Fly coin sprites from a page point to the credits counter. */
  coinFly(x: number, y: number, n?: number): void;
  /** Burst of sparks at a page point (purchase feedback). */
  sparks(x: number, y: number, color?: string): void;
}

export type TabFactory = (ctx: UICtx) => TabView;
