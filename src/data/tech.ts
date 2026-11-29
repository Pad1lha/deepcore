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
    desc: 'Uma esteira leva o minério parte do caminho até o depósito. Deslocamento −40%.',
  },
  {
    id: 'cable', name: 'Cabo de Nanotubos', icon: 'up', cost: 25000, requires: [],
    desc: 'Cabo ultraleve para o elevador. Velocidade do elevador ×1.5.',
    condition: { test: (s) => regions(s) >= 2, text: 'Alcance as Minas de Ferro' },
  },
  {
    id: 'sonar', name: 'Sonar Profundo', icon: 'radar', cost: 60000, requires: ['conveyor'],
    desc: 'Mapeamento acústico da rocha. Sorte ×1.5 em todas as regiões.',
    condition: { test: (s) => regions(s) >= 2, text: 'Alcance as Minas de Ferro' },
  },
  {
    id: 'drones', name: 'Drones de Carga', icon: 'drone', cost: 2e6, requires: ['conveyor'],
    desc: 'Drones auxiliam os mineradores. Descarga 4x mais rápida e mochila +50%.',
    condition: { test: (s) => regions(s) >= 3, text: 'Alcance as Cavernas de Cobre' },
  },
  {
    id: 'twin', name: 'Cabine Dupla', icon: 'layers', cost: 8e6, requires: ['cable'],
    desc: 'Uma segunda cabine sobe junto. Capacidade do elevador ×2.',
    condition: { test: (s) => regions(s) >= 3, text: 'Alcance as Cavernas de Cobre' },
  },
  {
    id: 'adv_storage', name: 'Armazenamento Avançado', icon: 'depot', cost: 2.5e7, requires: ['drones'],
    desc: 'Compressão estrutural do depósito. Capacidade do depósito ×3.',
  },
  {
    id: 'teleport', name: 'Teletransporte Industrial', icon: 'portal', cost: 5e9, requires: ['adv_storage'],
    desc: 'Portais entre a frente de lavra e o depósito. Deslocamento instantâneo.',
    condition: { test: (s) => regions(s) >= 5, text: 'Alcance a Região Vulcânica' },
  },
  {
    id: 'magrail', name: 'Trilho Magnético', icon: 'bolt', cost: 2e10, requires: ['twin'],
    desc: 'O elevador levita no poço. Velocidade do elevador ×2.',
    condition: { test: (s) => regions(s) >= 5, text: 'Alcance a Região Vulcânica' },
  },
  {
    id: 'quantum_drill', name: 'Perfuratriz Quântica', icon: 'drill', cost: 2e13, requires: ['teleport'],
    desc: 'Escavação por tunelamento. Custo do Poço −50%.',
    condition: { test: (s) => regions(s) >= 6, text: 'Alcance o Núcleo Magnético' },
  },
];

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECH.map((t) => [t.id, t]));
