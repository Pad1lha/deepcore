import type { GameState } from '../state/state';
import { fmtMult, fmtPct, fmt } from '../core/format';

export type Currency = 'money' | 'rubies' | 'fragments';
export type Store = 'upgrades' | 'employees' | 'chrono' | 'prestige';

/** A leveled purchase. `effect(level)` is the single source of truth used by the stats pipeline and the UI. */
export interface LeveledDef {
  id: string;
  store: Store;
  group: string;
  name: string;
  desc: string;
  icon: string;
  currency: Currency;
  baseCost: number;
  growth: number;
  maxLevel?: number;
  visible?: (s: GameState) => boolean;
  effect: (lvl: number) => number;
  show: (v: number) => string;
  /** periodic level milestone with an extra multiplier (shown as a goal on the card) */
  milestone?: { every: number; label: string };
}

const mile = (lvl: number, every = 10, f = 2) => Math.pow(f, Math.floor(lvl / every));

export const UPGRADES: LeveledDef[] = [
  // ---------------- miner ----------------
  {
    id: 'pick_speed', store: 'upgrades', group: 'miner', name: 'Picareta de Plasma', icon: 'pick',
    desc: 'Golpes mais rápidos: +8% de velocidade por nível.', currency: 'money', baseCost: 12, growth: 1.36, maxLevel: 60,
    effect: (l) => 1 + 0.08 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'impact', store: 'upgrades', group: 'miner', name: 'Broca de Impacto', icon: 'drill',
    desc: 'Mais minério por golpe: +35% por nível, ×2 a cada 25 níveis.', currency: 'money', baseCost: 30, growth: 1.48,
    effect: (l) => (1 + 0.35 * l) * mile(l, 25), show: (v) => fmtMult(v), milestone: { every: 25, label: '×2' },
  },
  {
    id: 'bag', store: 'upgrades', group: 'miner', name: 'Mochila Gravitacional', icon: 'bag',
    desc: 'Mochila maior, menos viagens: +35% por nível, ×2 a cada 25.', currency: 'money', baseCost: 10, growth: 1.45,
    effect: (l) => (1 + 0.35 * l) * mile(l, 25), show: (v) => fmtMult(v), milestone: { every: 25, label: '×2' },
  },
  {
    id: 'compact', store: 'upgrades', group: 'miner', name: 'Compactador de Carga', icon: 'compress',
    desc: 'Minério mais leve, cabe mais na mochila: −6% de peso por nível.', currency: 'money', baseCost: 250, growth: 1.57, maxLevel: 30,
    effect: (l) => Math.pow(0.94, l), show: (v) => `peso ${fmtPct(v)}`,
  },
  {
    id: 'sensor', store: 'upgrades', group: 'miner', name: 'Sensor Geológico', icon: 'radar',
    desc: 'Mais achados raros: +10% de chance por nível.', currency: 'money', baseCost: 350, growth: 1.57, maxLevel: 40,
    effect: (l) => 1 + 0.1 * l, show: (v) => `sorte ${fmtMult(v)}`,
  },
  {
    id: 'boots', store: 'upgrades', group: 'miner', name: 'Propulsores de Retorno', icon: 'boots',
    desc: 'Mineradores andam mais rápido: +20% por nível.', currency: 'money', baseCost: 40, growth: 1.36, maxLevel: 40,
    effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'unloader', store: 'upgrades', group: 'miner', name: 'Descarga Hidráulica', icon: 'unload',
    desc: 'Esvaziam a mochila mais rápido no depósito: +25% por nível.', currency: 'money', baseCost: 55, growth: 1.36, maxLevel: 30,
    effect: (l) => 1 + 0.25 * l, show: (v) => fmtMult(v),
  },
  // ---------------- storage ----------------
  {
    id: 'depot', store: 'upgrades', group: 'elevator', name: 'Expansão do Depósito', icon: 'depot',
    desc: 'Guarda mais minério antes de lotar: +50% por nível, ×2 a cada 25.', currency: 'money', baseCost: 25, growth: 1.45,
    effect: (l) => 120 * (1 + 0.5 * l) * mile(l, 25), show: (v) => `${fmt(v)} kg`, milestone: { every: 25, label: '×2' },
  },
  // ---------------- elevator ----------------
  {
    id: 'elevator_cap', store: 'upgrades', group: 'elevator', name: 'Cabine Reforçada', icon: 'crate',
    desc: 'Leva mais minério por viagem: +50% por nível, ×2 a cada 25.', currency: 'money', baseCost: 20, growth: 1.45,
    effect: (l) => 40 * (1 + 0.5 * l) * mile(l, 25), show: (v) => `${fmt(v)} kg`, milestone: { every: 25, label: '×2' },
  },
  {
    id: 'elevator_speed', store: 'upgrades', group: 'elevator', name: 'Motor do Elevador', icon: 'up',
    desc: 'Sobe e desce mais rápido: +15% por nível. Essencial em poço fundo.', currency: 'money', baseCost: 35, growth: 1.45,
    effect: (l) => (1 + 0.15 * l) * mile(l, 25, 1.5), show: (v) => fmtMult(v), milestone: { every: 25, label: '×1.5' },
  },
  {
    id: 'elevator_load', store: 'upgrades', group: 'elevator', name: 'Esteira de Carga', icon: 'conveyor',
    desc: 'Carrega e vende mais rápido nas pontas do poço: +25% por nível.', currency: 'money', baseCost: 50, growth: 1.36, maxLevel: 30,
    effect: (l) => 1 + 0.25 * l, show: (v) => fmtMult(v),
  },
  // ---------------- sales ----------------
  {
    id: 'negotiation', store: 'upgrades', group: 'sales', name: 'Negociação', icon: 'handshake',
    desc: 'Todo minério vende mais caro: +6% por nível, ×1.5 a cada 25.', currency: 'money', baseCost: 80, growth: 1.675,
    effect: (l) => (1 + 0.06 * l) * mile(l, 25, 1.5), show: (v) => fmtMult(v), milestone: { every: 25, label: '×1.5' },
  },
  {
    id: 'collectors', store: 'upgrades', group: 'sales', name: 'Rede de Colecionadores', icon: 'gem',
    desc: 'Minerais raros vendem mais caro: +20% por nível.', currency: 'money', baseCost: 5000, growth: 1.75,
    visible: (s) => s.stats.raresFound > 0, effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
];

export const EMPLOYEES: LeveledDef[] = [
  {
    id: 'miner_hire', store: 'employees', group: 'staff', name: 'Minerador', icon: 'worker',
    desc: 'Mais um minerador trabalhando ao mesmo tempo.', currency: 'money', baseCost: 300, growth: 3.4,
    effect: (l) => 1 + l, show: (v) => `${v} mineradores`,
  },
  {
    id: 'operator', store: 'employees', group: 'staff', name: 'Operador de Elevador', icon: 'up',
    desc: 'Elevador mais rápido: +12% por operador.', currency: 'money', baseCost: 900, growth: 1.9,
    effect: (l) => 1 + 0.12 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'supervisor', store: 'employees', group: 'staff', name: 'Supervisor de Turno', icon: 'chart',
    desc: 'Mais minério por golpe: +10% por supervisor.', currency: 'money', baseCost: 1200, growth: 1.9,
    effect: (l) => 1 + 0.1 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'logistics', store: 'employees', group: 'staff', name: 'Especialista em Logística', icon: 'route',
    desc: 'Caminhada e descarga mais rápidas: +15% por especialista.', currency: 'money', baseCost: 1500, growth: 1.9,
    effect: (l) => 1 + 0.15 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'quartermaster', store: 'employees', group: 'staff', name: 'Almoxarife', icon: 'depot',
    desc: 'Mais espaço no depósito e no elevador: +20% por almoxarife.', currency: 'money', baseCost: 2000, growth: 1.9,
    effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'manager', store: 'employees', group: 'staff', name: 'Gerente Comercial', icon: 'handshake',
    desc: 'Minério vende mais caro: +8% por gerente.', currency: 'money', baseCost: 2500, growth: 1.975,
    effect: (l) => 1 + 0.08 * l, show: (v) => fmtMult(v),
  },
];

export const CHRONO_SHOP: LeveledDef[] = [
  {
    id: 'flow', store: 'chrono', group: 'chrono', name: 'Fluxo Cronal', icon: 'flow',
    desc: 'Aumenta a geração total do Núcleo Cronológico (+25% por nível).', currency: 'rubies', baseCost: 100, growth: 2.2, maxLevel: 20,
    effect: (l) => 1 + 0.25 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'reservoir', store: 'chrono', group: 'chrono', name: 'Reservatório Temporal', icon: 'tank',
    desc: 'Aumenta o armazenamento máximo de Carga Cronal (+50%) e Eco Temporal (+1h).', currency: 'rubies', baseCost: 110, growth: 2.2, maxLevel: 20,
    effect: (l) => l, show: (v) => `+${v * 50}% · +${v}h`,
  },
  {
    id: 'simeff', store: 'chrono', group: 'chrono', name: 'Eficiência de Simulação', icon: 'cpu',
    desc: 'Percentual do tempo offline convertido em produção real.', currency: 'rubies', baseCost: 125, growth: 2.3, maxLevel: 10,
    effect: (l) => 0.5 + 0.05 * l, show: (v) => fmtPct(v),
  },
  {
    id: 'sync', store: 'chrono', group: 'chrono', name: 'Sincronização', icon: 'sync',
    desc: 'Desbloqueia multiplicadores de velocidade superiores (10x, 30x, 60x).', currency: 'rubies', baseCost: 300, growth: 3, maxLevel: 3,
    effect: (l) => [5, 10, 30, 60][l], show: (v) => `até ${v}x`,
  },
  {
    id: 'persist', store: 'chrono', group: 'chrono', name: 'Persistência', icon: 'anchor',
    desc: 'O núcleo continua gerando Carga Cronal enquanto você está offline.', currency: 'rubies', baseCost: 200, growth: 2.6, maxLevel: 4,
    effect: (l) => 0.25 * l, show: (v) => fmtPct(v),
  },
  {
    id: 'dualcore', store: 'chrono', group: 'chrono', name: 'Núcleo Duplo', icon: 'dual',
    desc: 'Um segundo núcleo gera Carga e Eco simultaneamente, independente da distribuição.', currency: 'rubies', baseCost: 375, growth: 2.8, maxLevel: 5,
    effect: (l) => 0.2 * l, show: (v) => `+${fmtPct(v)} em ambos`,
  },
];

export const PRESTIGE_SHOP: LeveledDef[] = [
  {
    id: 'memoria', store: 'prestige', group: 'prestige', name: 'Memória Mineral', icon: 'drill',
    desc: 'Multiplica permanentemente a quantidade extraída.', currency: 'fragments', baseCost: 1, growth: 5,
    effect: (l) => Math.pow(2, l), show: (v) => fmtMult(v),
  },
  {
    id: 'ressonancia', store: 'prestige', group: 'prestige', name: 'Ressonância de Mercado', icon: 'handshake',
    desc: 'Multiplica permanentemente o valor de todas as vendas.', currency: 'fragments', baseCost: 1, growth: 5,
    effect: (l) => Math.pow(1.6, l), show: (v) => fmtMult(v),
  },
  {
    id: 'elevador_anc', store: 'prestige', group: 'prestige', name: 'Elevador Ancestral', icon: 'up',
    desc: 'Multiplica permanentemente a velocidade e a capacidade do elevador.', currency: 'fragments', baseCost: 2, growth: 5,
    effect: (l) => Math.pow(1.5, l), show: (v) => fmtMult(v),
  },
  {
    id: 'mochila_anc', store: 'prestige', group: 'prestige', name: 'Bolsa Dimensional', icon: 'bag',
    desc: 'Multiplica permanentemente a capacidade da mochila e do depósito.', currency: 'fragments', baseCost: 2, growth: 5,
    effect: (l) => Math.pow(2, l), show: (v) => fmtMult(v),
  },
  {
    id: 'heranca', store: 'prestige', group: 'prestige', name: 'Herança Industrial', icon: 'crate',
    desc: 'Começa cada operação com níveis de Poço e capital inicial.', currency: 'fragments', baseCost: 2, growth: 2.5, maxLevel: 10,
    effect: (l) => l, show: (v) => `Poço +${v * 4} · $${fmt(v === 0 ? 0 : 500 * Math.pow(8, v))}`,
  },
  {
    id: 'pressao', store: 'prestige', group: 'prestige', name: 'Pressão Comprimida', icon: 'compress',
    desc: 'Aumenta o bônus global concedido por cada Fragmento de Origem já obtido.', currency: 'fragments', baseCost: 3, growth: 4, maxLevel: 10,
    effect: (l) => 0.05 * (1 + 0.5 * l), show: (v) => `força ${fmtMult(v / 0.05)}`,
  },
  {
    id: 'automacao', store: 'prestige', group: 'prestige', name: 'Automação Primordial', icon: 'cpu',
    desc: 'Mantém as tecnologias pesquisadas após cada ruptura.', currency: 'fragments', baseCost: 4, growth: 5, maxLevel: 1,
    effect: (l) => l, show: (v) => (v === 0 ? 'nada mantido' : 'mantém tecnologia'),
  },
];

export const ALL_LEVELED: LeveledDef[] = [...UPGRADES, ...EMPLOYEES, ...CHRONO_SHOP, ...PRESTIGE_SHOP];
export const LEVELED: Record<string, LeveledDef> = Object.fromEntries(ALL_LEVELED.map((u) => [u.id, u]));

/** Well (depth) purchases: each level digs deeper. */
export const WELL = {
  baseCost: 25,
  growth: 1.7,
  metersAt(level: number) {
    // quadratic depth curve: regions get progressively further apart
    return Math.round(3 * level * level);
  },
};


