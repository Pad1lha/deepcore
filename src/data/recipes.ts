/** Forge recipes. Inputs come from depot (ores) or warehouse (products). Fuel is always Carvão. */
export interface RecipeDef {
  id: string;
  name: string;
  inputs: Record<string, number>;
  fuel: number;
  output: string;
  outQty: number;
  time: number; // seconds per batch at speed 1
  tier: number; // visual tier
}

export const RECIPES: RecipeDef[] = [
  { id: 'concreto', name: 'Compactar Concreto', inputs: { cascalho: 10 }, fuel: 0, output: 'concreto', outQty: 1, time: 3, tier: 0 },
  { id: 'barra_ferro', name: 'Fundir Ferro', inputs: { ferro: 4 }, fuel: 1, output: 'barra_ferro', outQty: 1, time: 4, tier: 0 },
  { id: 'barra_cobre', name: 'Fundir Cobre', inputs: { cobre: 4 }, fuel: 1, output: 'barra_cobre', outQty: 1, time: 5, tier: 1 },
  { id: 'lente', name: 'Polir Lentes', inputs: { quartzo: 3 }, fuel: 1, output: 'lente', outQty: 1, time: 6, tier: 1 },
  { id: 'liga', name: 'Ligar Metais', inputs: { barra_ferro: 2, barra_cobre: 1 }, fuel: 2, output: 'liga', outQty: 1, time: 10, tier: 2 },
  { id: 'componentes', name: 'Montar Componentes', inputs: { barra_cobre: 2, lente: 1 }, fuel: 1, output: 'componentes', outQty: 1, time: 12, tier: 2 },
  { id: 'nucleo', name: 'Estabilizar Núcleo', inputs: { cianita: 4 }, fuel: 2, output: 'nucleo', outQty: 1, time: 14, tier: 2 },
  { id: 'comp_avancado', name: 'Integrar Avançados', inputs: { nucleo: 1, componentes: 1, liga: 1 }, fuel: 2, output: 'comp_avancado', outQty: 1, time: 28, tier: 3 },
  { id: 'placa_obs', name: 'Laminar Obsidiana', inputs: { obsidiana: 3 }, fuel: 2, output: 'placa_obs', outQty: 1, time: 10, tier: 3 },
  { id: 'celula', name: 'Carregar Célula Térmica', inputs: { magmatita: 2, placa_obs: 1 }, fuel: 1, output: 'celula', outQty: 1, time: 16, tier: 3 },
  { id: 'ima', name: 'Magnetizar Supercondutor', inputs: { magnetita: 3, neodimio: 1 }, fuel: 2, output: 'ima', outQty: 1, time: 18, tier: 4 },
  { id: 'matriz', name: 'Tecer Matriz Primordial', inputs: { primordio: 2, comp_avancado: 1 }, fuel: 3, output: 'matriz', outQty: 1, time: 30, tier: 4 },
];

export const RECIPE: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
