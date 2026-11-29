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
const hasForge = (s: GameState) => s.forges.length > 0;

export const UPGRADES: LeveledDef[] = [
  // ---------------- miner ----------------
  {
    id: 'pick_speed', store: 'upgrades', group: 'miner', name: 'Picareta de Plasma', icon: 'pick',
    desc: 'Aumenta a velocidade de cada golpe de extração.', currency: 'money', baseCost: 12, growth: 1.3, maxLevel: 60,
    effect: (l) => 1 + 0.08 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'impact', store: 'upgrades', group: 'miner', name: 'Broca de Impacto', icon: 'drill',
    desc: 'Quantidade extraída por ciclo. Dobra a cada 25 níveis.', currency: 'money', baseCost: 30, growth: 1.36,
    effect: (l) => (1 + 0.35 * l) * mile(l, 25), show: (v) => fmtMult(v), milestone: { every: 25, label: '×2' },
  },
  {
    id: 'bag', store: 'upgrades', group: 'miner', name: 'Mochila Gravitacional', icon: 'bag',
    desc: 'Capacidade da bolsa do minerador. Dobra a cada 25 níveis.', currency: 'money', baseCost: 10, growth: 1.33,
    effect: (l) => (1 + 0.35 * l) * mile(l, 25), show: (v) => fmtMult(v), milestone: { every: 25, label: '×2' },
  },
  {
    id: 'compact', store: 'upgrades', group: 'miner', name: 'Compactador de Carga', icon: 'compress',
    desc: 'Eficiência: reduz o peso de cada unidade de minério na bolsa.', currency: 'money', baseCost: 250, growth: 1.45, maxLevel: 30,
    effect: (l) => Math.pow(0.94, l), show: (v) => `peso ${fmtPct(v)}`,
  },
  {
    id: 'sensor', store: 'upgrades', group: 'miner', name: 'Sensor Geológico', icon: 'radar',
    desc: 'Sorte: aumenta a chance de encontrar minerais raros.', currency: 'money', baseCost: 350, growth: 1.45, maxLevel: 40,
    effect: (l) => 1 + 0.1 * l, show: (v) => `sorte ${fmtMult(v)}`,
  },
  {
    id: 'boots', store: 'upgrades', group: 'miner', name: 'Propulsores de Retorno', icon: 'boots',
    desc: 'Velocidade de deslocamento entre a frente de lavra e o depósito.', currency: 'money', baseCost: 40, growth: 1.3, maxLevel: 40,
    effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'unloader', store: 'upgrades', group: 'miner', name: 'Descarga Hidráulica', icon: 'unload',
    desc: 'Velocidade de descarga no depósito.', currency: 'money', baseCost: 55, growth: 1.3, maxLevel: 30,
    effect: (l) => 1 + 0.25 * l, show: (v) => fmtMult(v),
  },
  // ---------------- storage ----------------
  {
    id: 'depot', store: 'upgrades', group: 'storage', name: 'Expansão do Depósito', icon: 'depot',
    desc: 'Capacidade do depósito de minério bruto (kg). Dobra a cada 25 níveis.', currency: 'money', baseCost: 25, growth: 1.33,
    effect: (l) => 120 * (1 + 0.5 * l) * mile(l, 25), show: (v) => `${fmt(v)} kg`, milestone: { every: 25, label: '×2' },
  },
  {
    id: 'warehouse', store: 'upgrades', group: 'storage', name: 'Armazém de Produtos', icon: 'crate',
    desc: 'Capacidade do armazém de produtos processados. Dobra a cada 25 níveis.', currency: 'money', baseCost: 120, growth: 1.3,
    visible: hasForge, effect: (l) => 40 * (1 + 0.5 * l) * mile(l, 25), show: (v) => `${fmt(v)} un`, milestone: { every: 25, label: '×2' },
  },
  // ---------------- forge ----------------
  {
    id: 'heat', store: 'upgrades', group: 'forge', name: 'Câmara de Fusão', icon: 'fire',
    desc: 'Velocidade de processamento de todas as forjas.', currency: 'money', baseCost: 150, growth: 1.48,
    visible: hasForge, effect: (l) => (1 + 0.12 * l) * mile(l, 20, 1.5), show: (v) => fmtMult(v), milestone: { every: 20, label: '×1.5' },
  },
  {
    id: 'batch', store: 'upgrades', group: 'forge', name: 'Moldes em Lote', icon: 'layers',
    desc: 'Quantidade de unidades por lote em cada forja. Dobra a cada 25 níveis.', currency: 'money', baseCost: 400, growth: 1.65,
    visible: hasForge, effect: (l) => (1 + l) * mile(l, 25), show: (v) => `${fmt(v)} / lote`, milestone: { every: 25, label: '×2' },
  },
  {
    id: 'energy', store: 'upgrades', group: 'forge', name: 'Eficiência Energética', icon: 'bolt',
    desc: 'Reduz o consumo de Carvão (combustível) por lote.', currency: 'money', baseCost: 500, growth: 1.5, maxLevel: 20,
    visible: hasForge, effect: (l) => Math.pow(0.92, l), show: (v) => `consumo ${fmtPct(v)}`,
  },
  // ---------------- market ----------------
  {
    id: 'negotiation', store: 'upgrades', group: 'market', name: 'Negociação', icon: 'handshake',
    desc: 'Aumenta o valor de venda de todos os materiais.', currency: 'money', baseCost: 80, growth: 1.5,
    effect: (l) => (1 + 0.06 * l) * mile(l, 25, 1.5), show: (v) => fmtMult(v), milestone: { every: 25, label: '×1.5' },
  },
  {
    id: 'brand', store: 'upgrades', group: 'market', name: 'Marca Industrial', icon: 'badge',
    desc: 'Aumenta o valor de venda de produtos processados.', currency: 'money', baseCost: 1500, growth: 1.55,
    visible: hasForge, effect: (l) => 1 + 0.12 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'collectors', store: 'upgrades', group: 'market', name: 'Rede de Colecionadores', icon: 'gem',
    desc: 'Aumenta o valor de itens Raros ou superiores.', currency: 'money', baseCost: 5000, growth: 1.6,
    visible: (s) => s.stats.raresFound > 0, effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
];

export const EMPLOYEES: LeveledDef[] = [
  {
    id: 'miner_hire', store: 'employees', group: 'staff', name: 'Minerador', icon: 'worker',
    desc: 'Contrata mais um minerador. Cada um trabalha de forma independente.', currency: 'money', baseCost: 300, growth: 3.4,
    effect: (l) => 1 + l, show: (v) => `${v} mineradores`,
  },
  {
    id: 'engineer', store: 'employees', group: 'staff', name: 'Engenheiro', icon: 'gear',
    desc: '+12% de velocidade em todas as forjas por engenheiro.', currency: 'money', baseCost: 900, growth: 1.8,
    visible: hasForge, effect: (l) => 1 + 0.12 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'supervisor', store: 'employees', group: 'staff', name: 'Supervisor de Turno', icon: 'chart',
    desc: '+10% de quantidade extraída por supervisor.', currency: 'money', baseCost: 1200, growth: 1.8,
    effect: (l) => 1 + 0.1 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'logistics', store: 'employees', group: 'staff', name: 'Especialista em Logística', icon: 'route',
    desc: '+15% de velocidade de deslocamento e descarga por especialista.', currency: 'money', baseCost: 1500, growth: 1.8,
    effect: (l) => 1 + 0.15 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'quartermaster', store: 'employees', group: 'staff', name: 'Almoxarife', icon: 'depot',
    desc: '+20% de capacidade no depósito e no armazém por almoxarife.', currency: 'money', baseCost: 2000, growth: 1.8,
    effect: (l) => 1 + 0.2 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'manager', store: 'employees', group: 'staff', name: 'Gerente Comercial', icon: 'handshake',
    desc: '+8% no valor de todas as vendas por gerente.', currency: 'money', baseCost: 2500, growth: 1.85,
    effect: (l) => 1 + 0.08 * l, show: (v) => fmtMult(v),
  },
];

export const CHRONO_SHOP: LeveledDef[] = [
  {
    id: 'flow', store: 'chrono', group: 'chrono', name: 'Fluxo Cronal', icon: 'flow',
    desc: 'Aumenta a geração total do Núcleo Cronológico.', currency: 'rubies', baseCost: 5, growth: 1.6, maxLevel: 20,
    effect: (l) => 1 + 0.25 * l, show: (v) => fmtMult(v),
  },
  {
    id: 'reservoir', store: 'chrono', group: 'chrono', name: 'Reservatório Temporal', icon: 'tank',
    desc: 'Aumenta o armazenamento máximo de Carga Cronal (+50%) e Eco Temporal (+2h).', currency: 'rubies', baseCost: 6, growth: 1.6, maxLevel: 20,
    effect: (l) => l, show: (v) => `+${v * 50}% carga · +${v * 2}h eco`,
  },
  {
    id: 'simeff', store: 'chrono', group: 'chrono', name: 'Eficiência de Simulação', icon: 'cpu',
    desc: 'Percentual do tempo offline convertido em produção real.', currency: 'rubies', baseCost: 8, growth: 1.7, maxLevel: 10,
    effect: (l) => 0.5 + 0.05 * l, show: (v) => fmtPct(v),
  },
  {
    id: 'sync', store: 'chrono', group: 'chrono', name: 'Sincronização', icon: 'sync',
    desc: 'Desbloqueia multiplicadores de velocidade superiores (10x, 30x, 60x).', currency: 'rubies', baseCost: 15, growth: 2.5, maxLevel: 3,
    effect: (l) => [5, 10, 30, 60][l], show: (v) => `até ${v}x`,
  },
  {
    id: 'persist', store: 'chrono', group: 'chrono', name: 'Persistência', icon: 'anchor',
    desc: 'O núcleo continua gerando Carga Cronal enquanto você está offline.', currency: 'rubies', baseCost: 10, growth: 1.9, maxLevel: 4,
    effect: (l) => 0.25 * l, show: (v) => fmtPct(v),
  },
  {
    id: 'dualcore', store: 'chrono', group: 'chrono', name: 'Núcleo Duplo', icon: 'dual',
    desc: 'Um segundo núcleo gera Carga e Eco simultaneamente, independente da distribuição.', currency: 'rubies', baseCost: 25, growth: 2, maxLevel: 5,
    effect: (l) => 0.2 * l, show: (v) => `+${fmtPct(v)} em ambos`,
  },
];

export const PRESTIGE_SHOP: LeveledDef[] = [
  {
    id: 'memoria', store: 'prestige', group: 'prestige', name: 'Memória Mineral', icon: 'drill',
    desc: 'Multiplica permanentemente a quantidade extraída.', currency: 'fragments', baseCost: 1, growth: 3,
    effect: (l) => Math.pow(2, l), show: (v) => fmtMult(v),
  },
  {
    id: 'ressonancia', store: 'prestige', group: 'prestige', name: 'Ressonância de Mercado', icon: 'handshake',
    desc: 'Multiplica permanentemente o valor de todas as vendas.', currency: 'fragments', baseCost: 1, growth: 3,
    effect: (l) => Math.pow(1.6, l), show: (v) => fmtMult(v),
  },
  {
    id: 'forja_anc', store: 'prestige', group: 'prestige', name: 'Forja Ancestral', icon: 'fire',
    desc: 'Multiplica permanentemente a velocidade das forjas.', currency: 'fragments', baseCost: 2, growth: 3,
    effect: (l) => Math.pow(1.5, l), show: (v) => fmtMult(v),
  },
  {
    id: 'mochila_anc', store: 'prestige', group: 'prestige', name: 'Bolsa Dimensional', icon: 'bag',
    desc: 'Multiplica permanentemente a capacidade da bolsa e do depósito.', currency: 'fragments', baseCost: 2, growth: 3,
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
    effect: (l) => 0.02 * (1 + 0.5 * l), show: (v) => `+${fmtPct(v)} / fragmento`,
  },
  {
    id: 'automacao', store: 'prestige', group: 'prestige', name: 'Automação Primordial', icon: 'cpu',
    desc: 'Nv1: mantém as tecnologias após a ruptura. Nv2: mantém também as forjas construídas.', currency: 'fragments', baseCost: 4, growth: 5, maxLevel: 2,
    effect: (l) => l, show: (v) => (v === 0 ? 'nada mantido' : v === 1 ? 'mantém tecnologia' : 'tecnologia + forjas'),
  },
];

export const ALL_LEVELED: LeveledDef[] = [...UPGRADES, ...EMPLOYEES, ...CHRONO_SHOP, ...PRESTIGE_SHOP];
export const LEVELED: Record<string, LeveledDef> = Object.fromEntries(ALL_LEVELED.map((u) => [u.id, u]));

/** Well (depth) purchases: each level digs deeper. */
export const WELL = {
  baseCost: 60,
  growth: 1.7,
  metersAt(level: number) {
    // quadratic depth curve: regions get progressively further apart
    return Math.round(3 * level * level);
  },
};

/** Cost of the n-th forge (index = number of forges already owned). */
export const FORGE_SLOT_COSTS = [120, 3000, 8e4, 3e6, 1.5e8, 1e10, 8e11, 1e14];

