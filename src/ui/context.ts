import type { Game } from '../engine/game';

export interface TabView {
  el: HTMLElement;
  update(): void;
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
}

export type TabFactory = (ctx: UICtx) => TabView;
