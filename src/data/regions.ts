/** Depth regions. Each has its own ore mix, rare finds, yield multiplier and visual palette. */
export interface RegionDef {
  id: string;
  name: string;
  depth: number; // meters where it begins
  /** relative weights of the ore mix */
  mix: Record<string, number>;
  /** rare finds: chance per swing (before luck) */
  rares: { id: string; chance: number }[];
  yieldMult: number;
  rubies: number; // first time reaching
  palette: { bg: string; rock: string; rock2: string; accent: string; glow: string; fog: string };
  desc: string;
}

export const REGIONS: RegionDef[] = [
  {
    id: 'superficie', name: 'Camada Superficial', depth: 0,
    mix: { cascalho: 70, carvao: 22, ferro: 8 },
    rares: [{ id: 'geodo', chance: 0.004 }],
    yieldMult: 1, rubies: 0,
    palette: { bg: '#0d0b0a', rock: '#2e2620', rock2: '#3d3229', accent: '#c49a6c', glow: '#ffcf8a', fog: 'rgba(196,154,108,0.05)' },
    desc: 'Solo compacto e rochas soltas. O começo de tudo.',
  },
  {
    id: 'ferro', name: 'Minas de Ferro', depth: 100,
    mix: { cascalho: 38, carvao: 24, ferro: 32, cobre: 6 },
    rares: [{ id: 'geodo', chance: 0.005 }, { id: 'ambar', chance: 0.0008 }],
    yieldMult: 1.3, rubies: 5,
    palette: { bg: '#0f0807', rock: '#3a1f17', rock2: '#4f2a1d', accent: '#e0703f', glow: '#ff9a6a', fog: 'rgba(224,112,63,0.06)' },
    desc: 'Veios ferrosos avermelhados. A indústria começa aqui.',
  },
  {
    id: 'cobre', name: 'Cavernas de Cobre', depth: 550,
    mix: { cascalho: 20, carvao: 20, ferro: 26, cobre: 28, quartzo: 6 },
    rares: [{ id: 'geodo', chance: 0.006 }, { id: 'ambar', chance: 0.0018 }, { id: 'estelar', chance: 0.00016 }],
    yieldMult: 1.7, rubies: 8,
    palette: { bg: '#06100e', rock: '#1d302b', rock2: '#284039', accent: '#e0943f', glow: '#5fe0b0', fog: 'rgba(95,224,176,0.05)' },
    desc: 'Galerias úmidas com pátina esverdeada e cobre nativo.',
  },
  {
    id: 'cristal', name: 'Abismo Cristalino', depth: 2000,
    mix: { carvao: 14, ferro: 18, cobre: 24, quartzo: 26, cianita: 18 },
    rares: [{ id: 'geodo', chance: 0.009 }, { id: 'ambar', chance: 0.002 }, { id: 'estelar', chance: 0.0002 }],
    yieldMult: 2.3, rubies: 12,
    palette: { bg: '#040a18', rock: '#101c36', rock2: '#17284a', accent: '#3ad4ff', glow: '#9af0ff', fog: 'rgba(58,212,255,0.07)' },
    desc: 'Um abismo silencioso iluminado por cristais pulsantes.',
  },
  {
    id: 'vulcanica', name: 'Região Vulcânica', depth: 5200,
    mix: { carvao: 16, cianita: 12, quartzo: 10, obsidiana: 36, magmatita: 26 },
    rares: [{ id: 'coracao', chance: 0.0015 }, { id: 'ambar', chance: 0.002 }, { id: 'estelar', chance: 0.00025 }],
    yieldMult: 3, rubies: 16,
    palette: { bg: '#120404', rock: '#2c0d08', rock2: '#3e140b', accent: '#ff5a1f', glow: '#ffb36b', fog: 'rgba(255,90,31,0.08)' },
    desc: 'Calor insuportável. Rios de magma correm entre as rochas.',
  },
  {
    id: 'magnetico', name: 'Núcleo Magnético', depth: 11500,
    mix: { carvao: 12, obsidiana: 16, magmatita: 18, magnetita: 36, neodimio: 18 },
    rares: [{ id: 'coracao', chance: 0.002 }, { id: 'estelar', chance: 0.0003 }, { id: 'singular', chance: 0.00003 }],
    yieldMult: 4, rubies: 20,
    palette: { bg: '#04061a', rock: '#0f1430', rock2: '#182046', accent: '#6b8cff', glow: '#b8c8ff', fog: 'rgba(107,140,255,0.07)' },
    desc: 'Campos magnéticos colossais curvam as ferramentas.',
  },
  {
    id: 'fenda', name: 'Fenda Primordial', depth: 22000,
    mix: { carvao: 10, magnetita: 22, neodimio: 26, primordio: 32, eterio: 10 },
    rares: [{ id: 'estelar', chance: 0.0004 }, { id: 'singular', chance: 0.00008 }],
    yieldMult: 5.5, rubies: 30,
    palette: { bg: '#0a0414', rock: '#1c0c2e', rock2: '#2a1242', accent: '#c86bff', glow: '#f0c8ff', fog: 'rgba(200,107,255,0.08)' },
    desc: 'Uma ferida na realidade. Algo antigo observa daqui.',
  },
];

export function regionIndexForDepth(depth: number): number {
  let idx = 0;
  for (let i = 0; i < REGIONS.length; i++) if (depth >= REGIONS[i].depth) idx = i;
  return idx;
}
