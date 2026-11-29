import type { GameState } from '../state/state';
import { D } from '../core/bignum';
import { REGIONS } from './regions';
import { ITEMS } from './items';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  group: 'Produção' | 'Profundidade' | 'Descobertas' | 'Indústria' | 'Prestígio' | 'Tempo';
  rubies: number;
  /** returns progress in [0,1]; >= 1 means completed */
  progress: (s: GameState) => number;
}

const logProg = (v: D, target: number) => {
  if (v.gte(target)) return 1;
  if (v.lte(1)) return 0;
  return Math.max(0, Math.min(0.999, v.log10() / Math.log10(target)));
};
const lin = (v: number, target: number) => Math.min(1, v / target);
const discoveredOres = (s: GameState) => ITEMS.filter((i) => i.kind === 'ore' && s.discovered[i.id]).length;
const TOTAL_ORES = ITEMS.filter((i) => i.kind === 'ore').length;
const producedTotal = (s: GameState) => Object.values(s.stats.produced).reduce((a, b) => a.add(b), D.ZERO);

const earn = (id: string, name: string, target: number, rubies: number): AchievementDef => ({
  id, name, desc: `Acumule $${fmtShort(target)} em vendas (total).`, group: 'Produção', rubies,
  progress: (s) => logProg(s.stats.totalEarnings, target),
});

function fmtShort(n: number) {
  const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return `${n}${units[i]}`;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  earn('earn1', 'Primeiro Lucro', 100, 1),
  earn('earn2', 'Pequena Empresa', 1e4, 2),
  earn('earn3', 'Milionário Subterrâneo', 1e6, 3),
  earn('earn4', 'Magnata Mineral', 1e9, 5),
  earn('earn5', 'Império Industrial', 1e12, 8),
  earn('earn6', 'Economia Planetária', 1e15, 12),
  {
    id: 'ore1', name: 'Mão na Massa', desc: 'Extraia 1.000 unidades de minério.', group: 'Produção', rubies: 1,
    progress: (s) => logProg(s.stats.oreMined, 1000),
  },
  {
    id: 'ore2', name: 'Escavadeira Viva', desc: 'Extraia 1M unidades de minério.', group: 'Produção', rubies: 3,
    progress: (s) => logProg(s.stats.oreMined, 1e6),
  },
  {
    id: 'ore3', name: 'Devorador de Montanhas', desc: 'Extraia 1B unidades de minério.', group: 'Produção', rubies: 6,
    progress: (s) => logProg(s.stats.oreMined, 1e9),
  },
  ...REGIONS.slice(1).map((r, i): AchievementDef => ({
    id: `depth_${r.id}`, name: ['Ferro e Suor', 'Veio de Cobre', 'Luz no Abismo', 'Coração de Fogo', 'Polo Oculto', 'Além da Fenda'][i],
    desc: `Alcance ${r.name} (${r.depth} m).`, group: 'Profundidade', rubies: 2 + i * 2,
    progress: (s) => (s.regionsReached[r.id] ? 1 : Math.min(0.999, s.depth / r.depth)),
  })),
  {
    id: 'disc5', name: 'Geólogo Amador', desc: 'Descubra 5 tipos de minério.', group: 'Descobertas', rubies: 2,
    progress: (s) => lin(discoveredOres(s), 5),
  },
  {
    id: 'disc10', name: 'Catálogo Mineral', desc: 'Descubra 10 tipos de minério.', group: 'Descobertas', rubies: 4,
    progress: (s) => lin(discoveredOres(s), 10),
  },
  {
    id: 'discAll', name: 'Enciclopédia da Terra', desc: `Descubra todos os ${TOTAL_ORES} minérios.`, group: 'Descobertas', rubies: 15,
    progress: (s) => lin(discoveredOres(s), TOTAL_ORES),
  },
  {
    id: 'rare1', name: 'Brilho no Escuro', desc: 'Encontre seu primeiro mineral raro.', group: 'Descobertas', rubies: 2,
    progress: (s) => lin(s.stats.raresFound, 1),
  },
  {
    id: 'rare50', name: 'Caçador de Tesouros', desc: 'Encontre 50 minerais raros.', group: 'Descobertas', rubies: 4,
    progress: (s) => lin(s.stats.raresFound, 50),
  },
  {
    id: 'rare500', name: 'Olho de Cristal', desc: 'Encontre 500 minerais raros.', group: 'Descobertas', rubies: 8,
    progress: (s) => lin(s.stats.raresFound, 500),
  },
  {
    id: 'forge1', name: 'Fogo Aceso', desc: 'Conclua o primeiro lote em uma forja.', group: 'Indústria', rubies: 1,
    progress: (s) => lin(s.stats.batchesDone, 1),
  },
  {
    id: 'forge2', name: 'Linha de Produção', desc: 'Produza 1.000 itens processados.', group: 'Indústria', rubies: 3,
    progress: (s) => logProg(producedTotal(s), 1000),
  },
  {
    id: 'forge3', name: 'Complexo Metalúrgico', desc: 'Produza 1M itens processados.', group: 'Indústria', rubies: 6,
    progress: (s) => logProg(producedTotal(s), 1e6),
  },
  {
    id: 'forges4', name: 'Distrito Fabril', desc: 'Possua 4 forjas.', group: 'Indústria', rubies: 4,
    progress: (s) => lin(s.forges.length, 4),
  },
  {
    id: 'crew5', name: 'Equipe Formada', desc: 'Tenha 5 mineradores.', group: 'Indústria', rubies: 3,
    progress: (s) => lin(1 + (s.employees.miner_hire ?? 0), 5),
  },
  {
    id: 'crew10', name: 'Exército de Capacetes', desc: 'Tenha 10 mineradores.', group: 'Indústria', rubies: 6,
    progress: (s) => lin(1 + (s.employees.miner_hire ?? 0), 10),
  },
  {
    id: 'contract1', name: 'Fornecedor Confiável', desc: 'Conclua 1 contrato industrial.', group: 'Indústria', rubies: 2,
    progress: (s) => lin(s.stats.contractsDone, 1),
  },
  {
    id: 'contract25', name: 'Parceiro Estratégico', desc: 'Conclua 25 contratos.', group: 'Indústria', rubies: 6,
    progress: (s) => lin(s.stats.contractsDone, 25),
  },
  {
    id: 'rupture1', name: 'Ruptura', desc: 'Realize a primeira Ruptura do Núcleo.', group: 'Prestígio', rubies: 10,
    progress: (s) => lin(s.prestige.ruptures, 1),
  },
  {
    id: 'rupture5', name: 'Ciclo Eterno', desc: 'Realize 5 Rupturas do Núcleo.', group: 'Prestígio', rubies: 20,
    progress: (s) => lin(s.prestige.ruptures, 5),
  },
  {
    id: 'time1', name: 'Turno Completo', desc: 'Jogue por 1 hora.', group: 'Tempo', rubies: 2,
    progress: (s) => lin(s.playTime, 3600),
  },
  {
    id: 'time6', name: 'Dedicação', desc: 'Jogue por 6 horas.', group: 'Tempo', rubies: 4,
    progress: (s) => lin(s.playTime, 6 * 3600),
  },
  {
    id: 'time24', name: 'Veterano das Profundezas', desc: 'Jogue por 24 horas.', group: 'Tempo', rubies: 10,
    progress: (s) => lin(s.playTime, 24 * 3600),
  },
  {
    id: 'offline1', name: 'A Mina Nunca Dorme', desc: 'Retorne após 1 hora com produção offline.', group: 'Tempo', rubies: 2,
    progress: (s) => lin(s.stats.maxOffline, 3600),
  },
];

/** Each achievement grants a permanent +2% sale bonus. */
export const ACHIEVEMENT_BONUS = 0.02;
