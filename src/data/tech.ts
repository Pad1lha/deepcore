import type { GameState } from '../state/state';

/** One-time technologies bought with money. They change how systems behave. */
export interface TechDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: number;
  requires: string[]; // other tech ids
  condition?: { test: (s: GameState) => boolean; text: string };
}

const regions = (s: GameState) => Object.keys(s.regionsReached).length;

export const TECH: TechDef[] = [
  {
    id: 'conveyor', name: 'Esteira Automática', icon: 'conveyor', cost: 1500, requires: [],
    desc: 'Uma esteira leva o minério parte do caminho. Tempo de deslocamento −40%.',
  },
  {
    id: 'contracts', name: 'Contratos Industriais', icon: 'contract', cost: 6000, requires: [],
    desc: 'Compradores oferecem contratos de fornecimento com bônus de até 3x o valor de mercado.',
    condition: { test: (s) => s.forges.length > 0, text: 'Construa uma forja' },
  },
  {
    id: 'smart', name: 'Filas Inteligentes', icon: 'cpu', cost: 30000, requires: ['contracts'],
    desc: 'Habilita o modo AUTO nas forjas: cada forja escolhe a receita mais lucrativa disponível.',
    condition: { test: (s) => s.forges.length >= 2, text: 'Possua 2 forjas' },
  },
  {
    id: 'sonar', name: 'Sonar Profundo', icon: 'radar', cost: 60000, requires: ['conveyor'],
    desc: 'Mapeamento acústico da rocha. Sorte ×1.5 em todas as regiões.',
    condition: { test: (s) => regions(s) >= 2, text: 'Alcance as Minas de Ferro' },
  },
  {
    id: 'recycle', name: 'Reciclagem de Resíduos', icon: 'recycle', cost: 4e5, requires: ['smart'],
    desc: 'As forjas recuperam 15% dos minérios brutos consumidos em cada lote.',
    condition: { test: (s) => s.forges.length >= 3, text: 'Possua 3 forjas' },
  },
  {
    id: 'drones', name: 'Drones de Carga', icon: 'drone', cost: 2e6, requires: ['conveyor'],
    desc: 'Drones auxiliam no transporte. Descarga 4x mais rápida e bolsa +50%.',
    condition: { test: (s) => regions(s) >= 3, text: 'Alcance as Cavernas de Cobre' },
  },
  {
    id: 'adv_storage', name: 'Armazenamento Avançado', icon: 'depot', cost: 2.5e7, requires: ['drones'],
    desc: 'Compressão estrutural de estoques. Depósito e armazém 3x maiores.',
  },
  {
    id: 'buyers', name: 'Compradores Especiais', icon: 'badge', cost: 1e7, requires: ['contracts'],
    desc: '+1 vaga de contrato e recompensas de contratos ×1.5.',
    condition: { test: (s) => s.stats.contractsDone >= 3, text: 'Conclua 3 contratos' },
  },
  {
    id: 'batch_adv', name: 'Produção em Lote Avançada', icon: 'layers', cost: 2e8, requires: ['recycle'],
    desc: 'Moldes de alta densidade. Tamanho dos lotes ×2.',
    condition: { test: (s) => regions(s) >= 4, text: 'Alcance o Abismo Cristalino' },
  },
  {
    id: 'teleport', name: 'Teletransporte Industrial', icon: 'portal', cost: 5e9, requires: ['adv_storage'],
    desc: 'Portais entre a frente de lavra e o depósito. Deslocamento instantâneo.',
    condition: { test: (s) => regions(s) >= 5, text: 'Alcance a Região Vulcânica' },
  },
  {
    id: 'plasma', name: 'Gerador de Plasma', icon: 'bolt', cost: 5e10, requires: ['batch_adv'],
    desc: 'As forjas passam a usar plasma. Consumo de Carvão −75%.',
    condition: { test: (s) => regions(s) >= 5, text: 'Alcance a Região Vulcânica' },
  },
  {
    id: 'quantum_drill', name: 'Perfuratriz Quântica', icon: 'drill', cost: 2e13, requires: ['teleport'],
    desc: 'Escavação por tunelamento. Custo do Poço −50%.',
    condition: { test: (s) => regions(s) >= 6, text: 'Alcance o Núcleo Magnético' },
  },
];

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECH.map((t) => [t.id, t]));
