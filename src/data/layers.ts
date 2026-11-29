import type { GameState } from '../state/state';

/**
 * Progression layers registry. Each layer declares how it is revealed and whether it is
 * implemented in this build. New layers plug in here plus a system module + UI tab.
 */
export interface LayerDef {
  id: string;
  name: string;
  currency: string;
  color: string;
  implemented: boolean;
  summary: string;
  mechanics: string[];
  reveal: (s: GameState) => boolean;
  requirement: string;
}

export const LAYERS: LayerDef[] = [
  {
    id: 'rupture', name: 'Ruptura do Núcleo', currency: 'Fragmentos de Origem', color: '#ff8a3d', implemented: true,
    summary: 'A produção atinge o limite de compressão. Rompa o núcleo para reiniciar a operação com poder permanente.',
    mechanics: ['Reinicia dinheiro, upgrades, profundidade e equipe', 'Fragmentos compram melhorias permanentes', 'Cada fragmento obtido concede bônus global'],
    reveal: () => true,
    requirement: 'Acumule receita na operação atual',
  },
  {
    id: 'expeditions', name: 'Expedições', currency: 'Relíquias', color: '#ff8a3d', implemented: false,
    summary: 'Envie equipes para jazidas distantes em missões temporizadas que retornam com materiais e relíquias.',
    mechanics: ['Missões com duração real que avançam offline', 'Risco x recompensa por destino', 'Relíquias com bônus permanentes'],
    reveal: (s) => s.prestige.ruptures >= 1,
    requirement: 'Realize 2 Rupturas do Núcleo',
  },
  {
    id: 'primordial', name: 'Era Primordial', currency: 'Essência Viva', color: '#4fd18b', implemented: false,
    summary: 'Organismos Anômalos colonizam as galerias e oferecem bônus especializados combináveis.',
    mechanics: ['Coleção de organismos com raridade e nível', 'Combinações e simbioses', 'Bônus em mineração, capacidade, forjas, vendas e offline'],
    reveal: (s) => s.prestige.ruptures >= 1,
    requirement: 'Realize 3 Rupturas do Núcleo',
  },
  {
    id: 'institute', name: 'Instituto de Matéria', currency: 'Resíduos Astrais', color: '#3ab8ff', implemented: false,
    summary: 'Um laboratório de pesquisa com árvore tecnológica, experimentos e descobertas raras.',
    mechanics: ['Pesquisas que reescrevem sistemas anteriores', 'Experimentos com resultado variável', 'Cientistas como nova classe de funcionário'],
    reveal: (s) => s.prestige.ruptures >= 2,
    requirement: 'Desbloqueie a Era Primordial',
  },
  {
    id: 'suns', name: 'Sóis Artificiais', currency: 'Plasma Estelar', color: '#ffb02e', implemented: false,
    summary: 'Forme e evolua estrelas artificiais. Cada estrela tem especialização própria.',
    mechanics: ['Ciclo de vida estelar', 'Especializações e combinações', 'Energia para indústria pesada'],
    reveal: (s) => s.prestige.ruptures >= 3,
    requirement: 'Conclua o Instituto de Matéria',
  },
  {
    id: 'temporal', name: 'Expansão Temporal', currency: 'Dilatação', color: '#b46bff', implemented: false,
    summary: 'Altere a velocidade e a escala da própria produção. Multiplicadores extraordinários.',
    mechanics: ['Dilatação do tempo por setor', 'Escalas de produção', 'Integração com o Núcleo Cronológico'],
    reveal: (s) => s.prestige.ruptures >= 5,
    requirement: 'Acenda o primeiro Sol Artificial',
  },
];
