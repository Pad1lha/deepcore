import { D } from '../core/bignum';
import { fmtMoney, fmtMeters } from '../core/format';
import { ACHIEVEMENTS } from '../data/achievements';
import { TECH } from '../data/tech';
import type { GameState } from '../state/state';
import type { Game } from '../engine/game';
import { levelForDepth, nextRegion } from './depth';
import { techAvailable } from './purchase';
import { RUPTURE_REQ } from './prestige';

// ---------------- tabs ----------------

export interface TabDef {
  id: string;
  label: string;
  icon: string;
  unlock: (s: GameState) => boolean;
  hint: string;
  target?: (s: GameState) => { cur: D; max: D };
}

const earned = (n: number) => (s: GameState) => s.stats.totalEarnings.gte(n) || s.prestige.ruptures > 0;
const earnedTarget = (n: number) => (s: GameState) => ({ cur: s.stats.totalEarnings, max: D.fromNumber(n) });

export const TABS: TabDef[] = [
  { id: 'mining', label: 'Mineração', icon: 'pick', unlock: () => true, hint: '' },
  { id: 'staff', label: 'Funcionários', icon: 'worker', unlock: earned(100), hint: 'Fature $100 no total', target: earnedTarget(100) },
  { id: 'tech', label: 'Tecnologia', icon: 'cpu', unlock: earned(400), hint: 'Fature $400 no total', target: earnedTarget(400) },
  { id: 'chrono', label: 'Núcleo Cronológico', icon: 'chrono', unlock: earned(1500), hint: 'Fature $1.5K no total', target: earnedTarget(1500) },
  { id: 'progress', label: 'Progressão', icon: 'rupture', unlock: earned(10000), hint: 'Fature $10K no total', target: earnedTarget(10000) },
  { id: 'achievements', label: 'Conquistas', icon: 'trophy', unlock: (s) => Object.keys(s.achievements).length > 0 || earned(100)(s), hint: 'Fature $100 no total', target: earnedTarget(100) },
];

export function tickUnlocks(g: Game) {
  const s = g.state;
  for (const t of TABS) {
    if (!s.unlocked[t.id] && t.unlock(s)) {
      s.unlocked[t.id] = true;
      g.bus.emit('unlock', { key: t.id, label: t.label });
    }
  }
}

// ---------------- achievements ----------------

export function tickAchievements(g: Game) {
  const s = g.state;
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id]) continue;
    if (a.progress(s) >= 1) {
      s.achievements[a.id] = true;
      if (a.rubies) g.addRubies(a.rubies, `Conquista: ${a.name}`);
      g.invalidate();
      g.bus.emit('achievement', { id: a.id });
      g.report?.addAchievement(a.id);
    }
  }
}

// ---------------- daily reward ----------------

export function todayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayDiff(a: string, b: string) {
  const pa = new Date(a + 'T00:00:00').getTime();
  const pb = new Date(b + 'T00:00:00').getTime();
  return Math.round((pb - pa) / 86400000);
}

export function dailyAvailable(s: GameState, now = Date.now()) {
  return s.daily.lastClaim !== todayKey(now);
}

export function dailyReward(streak: number) {
  const day = ((streak - 1) % 7) + 1; // 1..7
  return { day, rubies: 2 + day + (day === 7 ? 8 : 0), chargeFill: day >= 3 ? 0.5 : 0, echoHours: day === 7 ? 2 : 0 };
}

export function nextStreak(s: GameState, now = Date.now()) {
  const today = todayKey(now);
  if (!s.daily.lastClaim) return 1;
  return dayDiff(s.daily.lastClaim, today) === 1 ? s.daily.streak + 1 : 1;
}

export function claimDaily(g: Game, now = Date.now()) {
  const s = g.state;
  if (!dailyAvailable(s, now)) return null;
  const streak = nextStreak(s, now);
  const r = dailyReward(streak);
  s.daily = { lastClaim: todayKey(now), streak };
  g.addRubies(r.rubies, `Recompensa diária (dia ${r.day})`);
  g.applyChronoBonus(r.chargeFill, r.echoHours * 3600);
  return r;
}

// ---------------- objectives ----------------

export interface Objective {
  label: string;
  detail: string;
  progress: number; // 0..1
  tab?: string;
  /** rubies granted the first time this goal is reached (0 = none) */
  rubies?: number;
}

function ratio(cur: D, max: D) {
  if (max.m <= 0) return 1;
  if (cur.gte(max)) return 1;
  return Math.max(0, cur.div(max).toNumber());
}

/** Next reachable goals, always at least one. */
export function objectives(g: Game): Objective[] {
  const s = g.state;
  const out: Objective[] = [];
  const nr = nextRegion(g);
  if (nr) {
    const needLevel = levelForDepth(nr.depth);
    const levels = Math.max(1, needLevel - s.depthLevel);
    // a new region pays out once: the region bonus plus its depth achievement
    const ach = ACHIEVEMENTS.find((a) => a.id === `depth_${nr.id}`);
    const rubies = (s.regionsReached[nr.id] ? 0 : nr.rubies) + (ach && !s.achievements[ach.id] ? ach.rubies : 0);
    out.push({
      label: `Alcançar ${nr.name}`,
      detail: `${fmtMeters(nr.depth)} · faltam ${levels} ${levels === 1 ? 'nível' : 'níveis'} de Poço`,
      progress: Math.min(0.99, s.depth / nr.depth), tab: 'mining', rubies,
    });
  }
  const tab = TABS.find((t) => !s.unlocked[t.id] && t.target);
  if (tab && tab.target) {
    const { cur, max } = tab.target(s);
    out.push({ label: `Desbloquear ${tab.label}`, detail: tab.hint, progress: ratio(cur, max) });
  }
  if (s.unlocked.tech) {
    const t = TECH.find((x) => techAvailable(g, x.id));
    if (t) out.push({ label: `Pesquisar ${t.name}`, detail: `custa ${fmtMoney(t.cost)}`, progress: ratio(s.money, D.fromNumber(t.cost)), tab: 'tech' });
  }
  if (s.unlocked.progress) {
    out.push({ label: 'Ruptura do Núcleo', detail: `Receita da operação: ${fmtMoney(s.stats.runEarnings)} / ${fmtMoney(RUPTURE_REQ)}`, progress: logRatio(s.stats.runEarnings, RUPTURE_REQ), tab: 'progress' });
  }
  return out.slice(0, 4);
}

function logRatio(cur: D, max: D) {
  if (cur.gte(max)) return 1;
  if (cur.lte(1)) return 0;
  return Math.min(0.999, cur.log10() / max.log10());
}

