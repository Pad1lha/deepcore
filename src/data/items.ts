/** Items: raw ores (stored in the depot, weighted in kg) and products (stored in the warehouse, by unit). */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type ItemKind = 'ore' | 'product';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  category: string;
  rarity: Rarity;
  /** kg per unit (ores only matter for bag/depot) */
  weight: number;
  /** base sale value per unit */
  value: number;
  color: string;
  glow: string;
  desc: string;
}

export const RARITY_INFO: Record<Rarity, { label: string; color: string; order: number }> = {
  common: { label: 'Comum', color: '#9aa4b2', order: 0 },
  uncommon: { label: 'Incomum', color: '#4fd18b', order: 1 },
  rare: { label: 'Raro', color: '#3ab8ff', order: 2 },
  epic: { label: 'Épico', color: '#b46bff', order: 3 },
  legendary: { label: 'Lendário', color: '#ffb02e', order: 4 },
  mythic: { label: 'Mítico', color: '#ff4f8b', order: 5 },
};

const ore = (id: string, name: string, category: string, rarity: Rarity, weight: number, value: number, color: string, glow: string, desc: string): ItemDef =>
  ({ id, name, kind: 'ore', category, rarity, weight, value, color, glow, desc });
const prod = (id: string, name: string, category: string, rarity: Rarity, value: number, color: string, glow: string, desc: string): ItemDef =>
  ({ id, name, kind: 'product', category, rarity, weight: 0, value, color, glow, desc });

export const ITEMS: ItemDef[] = [
  // ---- ores ----
  ore('cascalho', 'Cascalho', 'Mineral', 'common', 1, 1, '#8a8f99', '#b9bec8', 'Rocha fragmentada da superfície. Barata, mas abundante.'),
  ore('carvao', 'Carvão', 'Combustível', 'common', 1, 2, '#33363e', '#6e7380', 'Combustível essencial para as forjas.'),
  ore('ferro', 'Ferro Bruto', 'Metal', 'common', 2, 4, '#b5653f', '#ff9a6a', 'Minério ferroso. Base de toda a indústria.'),
  ore('cobre', 'Cobre Bruto', 'Metal', 'uncommon', 2, 11, '#d98a3a', '#ffc27a', 'Excelente condutor. Muito procurado pela indústria elétrica.'),
  ore('quartzo', 'Quartzo', 'Cristal', 'uncommon', 1.5, 30, '#dcd8ff', '#ffffff', 'Cristal translúcido usado em lentes e osciladores.'),
  ore('cianita', 'Cianita', 'Cristal', 'rare', 1, 90, '#2fd0ff', '#9af0ff', 'Cristal energético de brilho azul. Pulsa no escuro.'),
  ore('obsidiana', 'Obsidiana', 'Mineral', 'uncommon', 3, 180, '#4a3560', '#9a7ad0', 'Vidro vulcânico de dureza extrema.'),
  ore('magmatita', 'Magmatita', 'Energia', 'rare', 2.5, 500, '#ff5a1f', '#ffb36b', 'Rocha que retém o calor do magma por séculos.'),
  ore('magnetita', 'Magnetita', 'Metal', 'uncommon', 3, 1500, '#4a6fa5', '#8fb6ff', 'Minério naturalmente magnetizado.'),
  ore('neodimio', 'Neodímio', 'Metal', 'rare', 2, 4500, '#a5b8ff', '#e0e8ff', 'Terra rara essencial para supercondutores.'),
  ore('primordio', 'Primórdio', 'Exótico', 'epic', 1, 2.2e4, '#c86bff', '#f0c8ff', 'Matéria anterior à formação do planeta.'),
  ore('eterio', 'Etério', 'Exótico', 'legendary', 0.5, 9e4, '#fff1a0', '#ffffff', 'Substância que parece não obedecer à gravidade.'),
  // ---- rare finds ----
  ore('geodo', 'Geodo Ciano', 'Cristal', 'rare', 1, 140, '#38e1ff', '#c8faff', 'Achado raro: uma cápsula de cristais intactos.'),
  ore('ambar', 'Âmbar Fóssil', 'Orgânico', 'epic', 0.5, 1500, '#ffb02e', '#ffe08a', 'Resina milenar com vestígios de vida antiga.'),
  ore('estelar', 'Fragmento Estelar', 'Exótico', 'legendary', 0.2, 9000, '#ff8bf0', '#ffffff', 'Resto de um meteorito ancestral. Extremamente raro.'),
  ore('coracao', 'Coração de Magma', 'Energia', 'epic', 1, 1.2e4, '#ff3b1f', '#ffd27a', 'Núcleo incandescente que nunca esfria.'),
  ore('singular', 'Cristal Singular', 'Exótico', 'mythic', 0.1, 8e5, '#ff4f8b', '#ffffff', 'Um cristal que distorce a luz ao seu redor.'),

  // ---- products ----
  prod('concreto', 'Bloco de Concreto', 'Construção', 'common', 22, '#a7adb8', '#dfe4ec', 'Cascalho compactado para infraestrutura.'),
  prod('barra_ferro', 'Barra de Ferro', 'Metalurgia', 'common', 40, '#c9cfd8', '#ffffff', 'Ferro refinado em barras padronizadas.'),
  prod('barra_cobre', 'Barra de Cobre', 'Metalurgia', 'uncommon', 105, '#ff9f5a', '#ffd2a8', 'Cobre puro pronto para a eletrônica.'),
  prod('lente', 'Lente de Quartzo', 'Óptica', 'uncommon', 250, '#e8f0ff', '#ffffff', 'Óptica de precisão para instrumentos.'),
  prod('liga', 'Liga Industrial', 'Metalurgia', 'rare', 520, '#7fb2ff', '#cfe2ff', 'Liga ferro-cobre de altíssima resistência.'),
  prod('componentes', 'Componentes Elétricos', 'Eletrônica', 'rare', 1300, '#36e0a0', '#a8ffd8', 'Circuitos para máquinas industriais.'),
  prod('nucleo', 'Núcleo Energético', 'Energia', 'rare', 1050, '#2fd0ff', '#d0f8ff', 'Cristal de cianita estabilizado.'),
  prod('comp_avancado', 'Componente Avançado', 'Tecnologia', 'epic', 7500, '#b46bff', '#ecd6ff', 'Unidade de controle de nova geração.'),
  prod('placa_obs', 'Placa de Obsidiana', 'Construção', 'rare', 1600, '#6d4f90', '#c8b0ff', 'Blindagem térmica para ambientes extremos.'),
  prod('celula', 'Célula Térmica', 'Energia', 'epic', 6000, '#ff6a2a', '#ffd0a0', 'Bateria que armazena calor vulcânico.'),
  prod('ima', 'Ímã Supercondutor', 'Tecnologia', 'epic', 2.9e4, '#8fb6ff', '#ffffff', 'Campo magnético de intensidade absurda.'),
  prod('matriz', 'Matriz Primordial', 'Exótico', 'legendary', 1.6e5, '#d68bff', '#ffffff', 'Estrutura que armazena energia do início dos tempos.'),
];

export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const ORE_IDS = ITEMS.filter((i) => i.kind === 'ore').map((i) => i.id);
export const PRODUCT_IDS = ITEMS.filter((i) => i.kind === 'product').map((i) => i.id);
