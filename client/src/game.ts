// Core model for BoxFactory — a top-down voxel factory builder.
// All art is procedural (canvas), all simulation is local and lightweight;
// the server only stores the autosaved world document.

// Big world, light footprint: terrain/ore are procedural (nothing stored per
// cell), rendering draws only the viewport and far machines simulate in
// batches (see sim.ts), so 160x160 costs no more per frame than 48x32 did.
export const GRID_W = 160;
export const GRID_H = 160;
/** Cavernas expansion: 112x112 cells = 12.544, about half the classic
 *  160x160 area (25.600) — "2/4 do mapa" by area, with a coherent side. */
export const CAVE_W = 112;
export const CAVE_H = 112;
export type WorldType = "classic" | "cave";
export const WORLD_TYPE_LABEL: Record<WorldType, string> = {
  classic: "Clássico",
  cave: "Cavernas",
};
export function worldWidthFor(type: WorldType): number {
  return type === "cave" ? CAVE_W : GRID_W;
}
export function worldHeightFor(type: WorldType): number {
  return type === "cave" ? CAVE_H : GRID_H;
}
export function maxLevelFor(type: WorldType): number {
  return type === "cave" ? 5 : 7;
}
/** Active world the terrain functions read (set via setWorldSeed). */
let activeSeed = 0;
let activeIce = false;
let activeWorldType: WorldType = "classic";
const heatCache = new Map<number, number>();

export type Dir = 0 | 1 | 2 | 3; // 0 leste, 1 sul, 2 oeste, 3 norte
export const DIR_VEC: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
export const DIR_NAMES = ["leste", "sul", "oeste", "norte"] as const;

export type ItemId =
  | "ironOre"
  | "copperOre"
  | "coal"
  | "ironIngot"
  | "copperIngot"
  | "ironPlate"
  | "copperWire"
  | "screw"
  | "reinforcedPlate"
  | "cable"
  | "modularFrame"
  | "quartz"
  | "goldOre"
  | "goldIngot"
  | "crystal"
  | "plastic"
  | "rubber"
  | "circuit"
  | "fuel"
  | "advancedCircuit"
  | "titaniumOre"
  | "titaniumIngot"
  | "titaniumAlloy"
  | "uraniumOre"
  | "uraniumCell"
  | "nuclearWaste"
  | "energyCrystal"
  | "ice"
  | "battery"
  | "quantumComputer"
  | "exoticMatter"
  | "antimatterCell"
  | "factoryCore"
  // cadeia de materiais (triturador → vidro/aço/química → estrutura final)
  | "orePowder"
  | "solidFuel"
  | "sand"
  | "glass"
  | "temperedGlass"
  | "polymer"
  | "industrialFabric"
  | "steel"
  | "sulfur"
  | "acid"
  | "quartzLens"
  | "magnet"
  | "titaniumScrew"
  | "carbonFiber"
  | "memoryChip"
  | "steelStructure"
  // balanceamento: novos recursos, cadeia elétrica e módulos
  | "silicon"
  | "bauxite"
  | "aluminumIngot"
  | "lithium"
  | "gear"
  | "electricMotor"
  | "microprocessor"
  | "compositeArmor"
  | "moduleOverclock"
  | "moduleEfficiency"
  | "reprocessedIsotope"
  // Cavernas (exclusivos do bioma)
  | "caveCrystal"
  | "obsidian"
  | "thermalCore";

export const ITEM_LABEL: Record<ItemId, string> = {
  ironOre: "Minério de ferro",
  copperOre: "Minério de cobre",
  coal: "Carvão",
  ironIngot: "Lingote de ferro",
  copperIngot: "Lingote de cobre",
  ironPlate: "Placa de ferro",
  copperWire: "Fio de cobre",
  screw: "Parafuso",
  reinforcedPlate: "Placa reforçada",
  cable: "Cabo",
  modularFrame: "Estrutura modular",
  quartz: "Quartzo",
  goldOre: "Minério de ouro",
  goldIngot: "Lingote de ouro",
  crystal: "Cristal de quartzo",
  plastic: "Plástico",
  rubber: "Borracha",
  circuit: "Circuito",
  fuel: "Combustível",
  advancedCircuit: "Circuito avançado",
  titaniumOre: "Minério de titânio",
  titaniumIngot: "Lingote de titânio",
  titaniumAlloy: "Liga de titânio",
  uraniumOre: "Minério de urânio",
  uraniumCell: "Célula de urânio",
  nuclearWaste: "Resíduo nuclear",
  energyCrystal: "Cristal de energia",
  ice: "Gelo",
  battery: "Bateria",
  quantumComputer: "Computador quântico",
  exoticMatter: "Matéria exótica",
  antimatterCell: "Célula de antimatéria",
  factoryCore: "Núcleo da Fábrica",
  orePowder: "Pó de minério",
  solidFuel: "Combustível sólido",
  sand: "Areia",
  glass: "Vidro",
  temperedGlass: "Vidro temperado",
  polymer: "Polímero",
  industrialFabric: "Tecido industrial",
  steel: "Aço",
  sulfur: "Enxofre",
  acid: "Ácido",
  quartzLens: "Lente de quartzo",
  magnet: "Ímã",
  titaniumScrew: "Parafuso de titânio",
  carbonFiber: "Fibra de carbono",
  memoryChip: "Chip de memória",
  steelStructure: "Estrutura de aço",
  silicon: "Silício",
  bauxite: "Bauxita",
  aluminumIngot: "Alumínio",
  lithium: "Lítio",
  gear: "Engrenagem",
  electricMotor: "Motor elétrico",
  microprocessor: "Microprocessador",
  compositeArmor: "Blindagem composta",
  moduleOverclock: "Módulo overclock",
  moduleEfficiency: "Módulo de eficiência",
  reprocessedIsotope: "Isótopo reprocessado",
  caveCrystal: "Cristal da caverna",
  obsidian: "Obsidiana",
  thermalCore: "Coração Geotérmico",
};

export const ITEM_SHORT: Record<ItemId, string> = {
  ironOre: "ferro",
  copperOre: "cobre",
  coal: "carvão",
  ironIngot: "ling. ferro",
  copperIngot: "ling. cobre",
  ironPlate: "placa",
  copperWire: "fio",
  screw: "parafuso",
  reinforcedPlate: "placa ref.",
  cable: "cabo",
  modularFrame: "estrutura",
  quartz: "quartzo",
  goldOre: "ouro bruto",
  goldIngot: "ling. ouro",
  crystal: "cristal",
  plastic: "plástico",
  rubber: "borracha",
  circuit: "circuito",
  fuel: "combustível",
  advancedCircuit: "circ. avançado",
  titaniumOre: "titânio bruto",
  titaniumIngot: "ling. titânio",
  titaniumAlloy: "liga titânio",
  uraniumOre: "urânio bruto",
  uraniumCell: "célula urânio",
  nuclearWaste: "resíduo",
  energyCrystal: "cristal energia",
  ice: "gelo",
  battery: "bateria",
  quantumComputer: "comput. quântico",
  exoticMatter: "matéria exótica",
  antimatterCell: "antimatéria",
  factoryCore: "NÚCLEO",
  orePowder: "pó minério",
  solidFuel: "comb. sólido",
  sand: "areia",
  glass: "vidro",
  temperedGlass: "vidro temp.",
  polymer: "polímero",
  industrialFabric: "tecido",
  steel: "aço",
  sulfur: "enxofre",
  acid: "ácido",
  quartzLens: "lente",
  magnet: "ímã",
  titaniumScrew: "paraf. titânio",
  carbonFiber: "fibra carbono",
  memoryChip: "chip memória",
  steelStructure: "estrut. aço",
  silicon: "silício",
  bauxite: "bauxita",
  aluminumIngot: "alumínio",
  lithium: "lítio",
  gear: "engrenagem",
  electricMotor: "motor",
  microprocessor: "microproc.",
  compositeArmor: "blindagem",
  moduleOverclock: "mód. overclock",
  moduleEfficiency: "mód. eficiência",
  reprocessedIsotope: "isótopo",
  caveCrystal: "cristal caverna",
  obsidian: "obsidiana",
  thermalCore: "CORAÇÃO",
};

export const ITEM_COLOR: Record<ItemId, string> = {
  ironOre: "#d8a077",
  copperOre: "#e08a4c",
  coal: "#2b2b30",
  ironIngot: "#cfd4da",
  copperIngot: "#e07b45",
  ironPlate: "#aeb8c2",
  copperWire: "#f0a35e",
  screw: "#c8ccd2",
  reinforcedPlate: "#8fa3b8",
  cable: "#d97c3f",
  modularFrame: "#7fb069",
  quartz: "#e8e4f5",
  goldOre: "#e8c33a",
  goldIngot: "#ffd94a",
  crystal: "#b8a8f0",
  plastic: "#e8e8ec",
  rubber: "#3a3a41",
  circuit: "#3fae6a",
  fuel: "#e5484d",
  advancedCircuit: "#7a4fd0",
  titaniumOre: "#b8c4cc",
  titaniumIngot: "#dfe8ee",
  titaniumAlloy: "#9fd8e8",
  uraniumOre: "#7ee06a",
  uraniumCell: "#4fd06a",
  nuclearWaste: "#c8d63a",
  energyCrystal: "#3ad6e8",
  ice: "#bfe8f5",
  battery: "#e8b13c",
  quantumComputer: "#b45ae8",
  exoticMatter: "#e85ad0",
  antimatterCell: "#5a2b8e",
  factoryCore: "#ffd94a",
  orePowder: "#c98f5f",
  solidFuel: "#4a3226",
  sand: "#e9d08a",
  glass: "#bfe8f5",
  temperedGlass: "#7fc4de",
  polymer: "#f0a35e",
  industrialFabric: "#d97c8e",
  steel: "#9fb4c4",
  sulfur: "#f2d13c",
  acid: "#a8e83c",
  quartzLens: "#d8ccf5",
  magnet: "#e5484d",
  titaniumScrew: "#cfe4f0",
  carbonFiber: "#2e3238",
  memoryChip: "#3ad6a8",
  steelStructure: "#7d94a8",
  silicon: "#4a5a8a",
  bauxite: "#b85c38",
  aluminumIngot: "#d7e3ea",
  lithium: "#f2e6a2",
  gear: "#c9a227",
  electricMotor: "#3a9ad9",
  microprocessor: "#2ec4a6",
  compositeArmor: "#5a6e46",
  moduleOverclock: "#e5484d",
  moduleEfficiency: "#3fae6a",
  reprocessedIsotope: "#a8e83c",
  caveCrystal: "#4ae8d8",
  obsidian: "#3a2b52",
  thermalCore: "#ff7a2e",
};

/** Item menu grouping: matéria-prima → intermediários → finais. The
 *  production panel and graph chips render in these groups, in this
 *  order, so the item list stays readable as the chain grows. */
export type ItemGroup = "raw" | "intermediate" | "final";
export const ITEM_GROUP_LABEL: Record<ItemGroup, string> = {
  raw: "Matéria-prima",
  intermediate: "Intermediários",
  final: "Finais",
};
export const ITEM_GROUP: Record<ItemId, ItemGroup> = {
  ironOre: "raw", copperOre: "raw", coal: "raw", quartz: "raw", goldOre: "raw",
  titaniumOre: "raw", uraniumOre: "raw", energyCrystal: "raw", ice: "raw",
  exoticMatter: "raw", sand: "raw", sulfur: "raw", bauxite: "raw", lithium: "raw",
  caveCrystal: "raw", obsidian: "raw",
  ironIngot: "intermediate", copperIngot: "intermediate", ironPlate: "intermediate",
  copperWire: "intermediate", screw: "intermediate", reinforcedPlate: "intermediate",
  cable: "intermediate", modularFrame: "intermediate", goldIngot: "intermediate",
  crystal: "intermediate", plastic: "intermediate", rubber: "intermediate",
  circuit: "intermediate", fuel: "intermediate", advancedCircuit: "intermediate",
  titaniumIngot: "intermediate", titaniumAlloy: "intermediate",
  uraniumCell: "intermediate", battery: "intermediate", orePowder: "intermediate",
  solidFuel: "intermediate", glass: "intermediate", temperedGlass: "intermediate",
  polymer: "intermediate", industrialFabric: "intermediate", steel: "intermediate",
  acid: "intermediate", quartzLens: "intermediate", magnet: "intermediate",
  titaniumScrew: "intermediate", carbonFiber: "intermediate", memoryChip: "intermediate",
  silicon: "intermediate", aluminumIngot: "intermediate", gear: "intermediate",
  electricMotor: "intermediate", microprocessor: "intermediate", compositeArmor: "intermediate",
  moduleOverclock: "intermediate", moduleEfficiency: "intermediate", reprocessedIsotope: "intermediate",
  nuclearWaste: "final", quantumComputer: "final", antimatterCell: "final",
  factoryCore: "final", steelStructure: "final", thermalCore: "final",
};
/** Progression level (1..7) where each item first enters the chain. */
export const ITEM_LEVEL: Record<ItemId, number> = {
  ironOre: 1, copperOre: 1, coal: 1, ironIngot: 1, copperIngot: 1,
  ironPlate: 1, copperWire: 1, screw: 1, gear: 1,
  reinforcedPlate: 2, orePowder: 2, solidFuel: 2,
  plastic: 3, rubber: 3, circuit: 3, fuel: 3, sand: 3, glass: 3,
  polymer: 3, industrialFabric: 3, cable: 3, modularFrame: 3, electricMotor: 3,
  sulfur: 3, acid: 3, quartz: 3, silicon: 3, bauxite: 3, aluminumIngot: 3,
  crystal: 4, goldOre: 4, goldIngot: 4, advancedCircuit: 4, steel: 4,
  quartzLens: 4, magnet: 4, lithium: 4, moduleOverclock: 4, moduleEfficiency: 4,
  titaniumOre: 5, titaniumIngot: 5, titaniumAlloy: 5, uraniumOre: 5,
  uraniumCell: 5, nuclearWaste: 5, ice: 5, titaniumScrew: 5,
  carbonFiber: 5, microprocessor: 5, battery: 5, reprocessedIsotope: 5,
  energyCrystal: 6, quantumComputer: 6, memoryChip: 6,
  temperedGlass: 6, steelStructure: 6, compositeArmor: 6,
  exoticMatter: 7, antimatterCell: 7, factoryCore: 7,
  caveCrystal: 2, obsidian: 5, thermalCore: 5,
};
/** All items in menu order: group, then level, then label. */
export const ITEMS_BY_GROUP: Array<{ group: ItemGroup; items: ItemId[] }> =
  (["raw", "intermediate", "final"] as ItemGroup[]).map((group) => ({
    group,
    items: (Object.keys(ITEM_LABEL) as ItemId[])
      .filter((i) => ITEM_GROUP[i] === group)
      .sort((a, b) => ITEM_LEVEL[a] - ITEM_LEVEL[b] || ITEM_LABEL[a].localeCompare(ITEM_LABEL[b], "pt-BR")),
  }));

export type Cost = Partial<Record<ItemId, number>>;

export type BuildingKind =
  | "miner"
  | "furnace"
  | "constructor"
  | "generator"
  | "chest"
  | "splitter"
  | "merger"
  | "extractor"
  | "tank"
  | "refinery"
  | "fuelGenerator"
  | "dronePad"
  | "delivery"
  | "lamp"
  | "fence"
  | "sign"
  | "waterPump"
  | "hydroGenerator"
  | "oilGenerator"
  | "assembler"
  | "advancedAssembler"
  | "nuclearReactor"
  | "fusionReactor"
  | "voidGenerator"
  | "accumulator"
  | "solarPanel"
  | "batteryBank"
  | "batteryBank2"
  | "storageTerminal"
  | "wasteStorage"
  | "powerPole"
  | "bigPowerPole"
  | "silo"
  | "bigTank"
  | "trainStation"
  | "crusher"
  | "arcFurnace"
  | "particleAccelerator"
  | "lavaGenerator";

export const BUILDING_LABEL: Record<BuildingKind, string> = {
  miner: "Mineradora",
  furnace: "Fornalha",
  constructor: "Construtora",
  generator: "Gerador a carvão",
  chest: "Baú de armazenamento",
  splitter: "Divisor de esteira",
  merger: "Misturador de esteira",
  extractor: "Extrator de petróleo",
  tank: "Tanque de petróleo",
  refinery: "Refinaria",
  fuelGenerator: "Gerador a combustível",
  dronePad: "Estação de drone",
  delivery: "Terminal de entregas",
  lamp: "Poste de luz",
  fence: "Cerca",
  sign: "Placa",
  waterPump: "Bomba d'água",
  hydroGenerator: "Gerador a água (N1)",
  oilGenerator: "Gerador a óleo (N3)",
  assembler: "Montadora",
  advancedAssembler: "Montadora avançada",
  nuclearReactor: "Reator nuclear (N5)",
  fusionReactor: "Reator de fusão (N6)",
  voidGenerator: "Gerador do vazio (N7)",
  accumulator: "Bateria N3 (acumulador)",
  solarPanel: "Painel solar",
  batteryBank: "Bateria N1",
  batteryBank2: "Bateria N2",
  storageTerminal: "Central de estoque",
  wasteStorage: "Depósito de resíduo",
  powerPole: "Poste de energia",
  bigPowerPole: "Poste grande de energia",
  silo: "Silo grande",
  bigTank: "Tanque grande",
  trainStation: "Estação de trem",
  crusher: "Triturador",
  arcFurnace: "Fornalha de arco",
  particleAccelerator: "Acelerador de partículas",
  lavaGenerator: "Gerador de lava (geotérmico)",
};

export const BUILDING_DESC: Record<BuildingKind, string> = {
  miner: "Coloque sobre um nó de minério e empurra pela saída (seta). N1: 1 item a cada 2s nos nós comuns (nós de nível alto demoram mais por item), 2 MW. Melhore no painel: N2 no nível 3 (2× rápido, 3 MW) e N3 no nível 5 (3,5× rápido, 4 MW) — no mesmo lugar, sem perder nada. Nós puros rendem ainda mais.",
  furnace: "Funde minério em lingote em 3s (ferro, cobre, ouro, titânio e bauxita→alumínio), 2 quartzos em silício em 4s, pó em lingote de ferro em 2s e areia em vidro. Entrada por qualquer lado, saída pela seta. Consome 3 MW.",
  constructor: "Fabrica a receita escolhida no painel: placa, fio, parafuso, engrenagem, motor elétrico, circuito, estrutura, cristal, tecido, lente, ímã, módulos e mais. Saída pela seta. Consome 4 MW.",
  generator: "Nível 2 de energia: queima carvão de verdade (1 a cada 8s; combustível sólido vale por 3) e gera 30 MW para a rede ligada a ele por cabos. A mineradora tira o carvão do nó e ele chega por esteira, pelo baú (o robô ajudante leva) ou pelo painel — sem carvão entregue, não gera. Ligue um cabo dele até um poste perto das máquinas. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  chest: "Baú local: armazena tudo que chega por esteira, aqui neste lugar. O estoque dele também paga construções. Para concentrar tudo, despeje os baús numa Central de estoque.",
  splitter: "Recebe por trás (lado oposto à seta) e reparte igualmente entre frente, esquerda e direita. Ligue esteiras nas 3 saídas.",
  merger: "Recebe por trás, esquerda e direita, e junta tudo numa saída só (a seta).",
  extractor: "Coloque sobre ou na margem de um lago de petróleo (mancha preta brilhante). Bombeia petróleo para canos ou tanques vizinhos. N1: 8 MW; N2 no nível 3 (2× rápido, 12 MW) e N3 no nível 5 (3,5× rápido, 16 MW), melhorando no painel. A bomba d'água acompanha os mesmos níveis e consumos.",
  tank: "Guarda até 200 de petróleo. Ligue canos nele para encher e esvaziar.",
  refinery: "Transforma petróleo em plástico, borracha, combustível ou polímero (escolha no painel). Petróleo entra por cano/tanque vizinho, produto sai pela seta. Consome 12 MW.",
  fuelGenerator: "Nível 4 de energia: queima combustível refinado entregue a ele (1 a cada 20s) e gera 90 MW para a rede de cabos ligada a ele. Recebe por esteira, pelo baú (robô ajudante) ou pelo painel — sem combustível, não gera. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  dronePad: "Drone de carga em pares: estações com o mesmo nome de par (A com A, B com B…) só voam entre si — nomeie o par no painel da estação. Itens que chegam por esteira voam até a estação parceira (até 10 por viagem; 20 na N2) e saem pela seta dela. Consome 8 MW.",
  delivery: "Entregue os pedidos do painel de Entregas por esteira ou pelo estoque. Sem prazo e sem falha: só recompensa.",
  lamp: "Poste de luz decorativo. Acende sozinho à noite e deixa a base linda.",
  fence: "Cerca decorativa para desenhar caminhos e cercar a fábrica.",
  sign: "Placa decorativa para marcar áreas da fábrica.",
  waterPump: "Coloque na margem ou dentro de um lago de água (azul). Bombeia água para canos ou tanques vizinhos. Consome 8 MW (12 MW na N2 e 16 MW na N3). Energia nível 1: a mais simples.",
  hydroGenerator: "Nível 1 de energia: na margem ou dentro do lago azul — ou sobre/na margem do poço de água — capta a água direto e gera 15 MW para a rede de cabos ligada a ele. Longe da água, recebe por cano/tanque vizinho (bomba d'água). Ligue um cabo dele até um poste. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  oilGenerator: "Nível 3 de energia: na margem ou dentro do lago de petróleo — ou sobre/na margem do poço — capta o petróleo direto e gera 50 MW para a rede de cabos ligada a ele. Longe do lago, queima petróleo cru vindo por cano/tanque (extrator). Acima dele, combustível refinado (90 MW), nuclear, fusão e o vazio. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  assembler: "Montadora (N5): microprocessador, célula de urânio, bateria de lítio, blindagem composta, computador quântico e reprocessamento de resíduo nuclear. Escolha a receita no painel. Consome 18 MW (120 MW reprocessando resíduo).",
  advancedAssembler: "Montadora avançada (N7): monta o Núcleo da Fábrica (2 computadores quânticos + 2 estruturas modulares + blindagem composta + antimatéria), o item final. Consome 250 MW.",
  nuclearReactor: "Nível 5 de energia: queima 1 célula de urânio por 60s e gera 250 MW para a rede de cabos ligada a ele. Precisa de água de resfriamento por cano/tanque vizinho e deixa 1 resíduo nuclear na saída — leve o resíduo ao Depósito de resíduo. Sem punição, só logística. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  fusionReactor: "Nível 6 de energia: queima 1 cristal de energia por 45s e gera 600 MW para a rede de cabos ligada a ele, sem resíduo. Cristais ficam em nós ciano longe da base (neve/pedra). Recebe cristal por esteira ou pelo painel. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  voidGenerator: "Nível 7 de energia, o último reator: queima 1 célula de antimatéria (feita no acelerador de partículas) por 60s e gera 1.500 MW para a rede de cabos ligada a ele — energia para a fábrica inteira e sobra. Recebe por esteira ou pelo painel. Rendimento decrescente: os 3 primeiros deste tipo no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… e consome combustível na mesma proporção, sem desperdício — para gerar muito mais, suba de nível e use o próximo tipo de energia.",
  accumulator: "Bateria N3, a maior (pesquisa Fusão, nível 6): guarda até 12.000 MJ e devolve 300 MW no uso normal ou 450 MW forçada. Eficiência de 97%; acima de 300 MW a eficiência cai aos poucos, até −5 pontos percentuais no máximo forçado. Ligue com cabo; várias somam.",
  solarPanel: "Pesquisa Energia solar (nível 3): gera até 25 MW no pico do meio-dia, cai no entardecer e zera à noite; chuva reduz um pouco. Sem combustível — ligue um cabo dele até um poste e combine com baterias para a noite. Rendimento decrescente: os 3 primeiros painéis no mundo todo (somando todas as redes) geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… — para gerar muito mais, combine com os outros tipos de energia.",
  batteryBank: "Bateria N1 (pesquisa Baterias, nível 4): guarda até 500 MJ e devolve 20 MW no uso normal ou 30 MW forçada. Eficiência de 85%; acima de 20 MW ela cai aos poucos, até −5 pontos percentuais no máximo forçado. Ligue com cabo; várias somam.",
  batteryBank2: "Bateria N2 (pesquisa Baterias nível 2, nível 5): guarda até 2.500 MJ e devolve 80 MW no uso normal ou 120 MW forçada. Eficiência de 92%; acima de 80 MW ela cai aos poucos, até −5 pontos percentuais no máximo forçado. Ligue com cabo; várias somam.",
  storageTerminal: "Central de estoque: todas as centrais se comunicam e compartilham o mesmo estoque — de qualquer central você acessa os itens da rede, mesmo longe. Guarda o que chega por esteira, o estoque paga construções e pesquisas, e no painel dá para despejar todos os baús aqui e ligar a saída pela seta (a central devolve itens da rede para a esteira).",
  wasteStorage: "Guarda até 500 resíduos nucleares com segurança. Só logística calma: resíduo não machuca ninguém, só precisa de lugar.",
  powerPole: "Poste de energia: máquinas dentro do raio dele (círculo ao posicionar/selecionar) funcionam se o poste estiver ligado por cabos a um gerador. Cabo: arraste de um poste/gerador a outro, alcance de 8 células, 1 fio por célula.",
  bigPowerPole: "Poste grande: raio de cobertura e alcance de cabo bem maiores (14 células). Ideal para ligar áreas distantes da fábrica com poucos postes.",
  silo: "Silo grande 2×2: guarda até 5.000 itens que chegam por esteira, o estoque dele paga construções e ele devolve itens pela seta de saída (gire no painel). Pesquisa Armazenamento grande (nível 3).",
  bigTank: "Tanque grande 2×2: guarda até 2.000 de água ou petróleo (10× o tanque comum). Canos enchem e esvaziam por qualquer lado. Pesquisa Armazenamento grande (nível 3).",
  trainStation: "Estação da ferrovia (pesquisa Ferrovia, nível 4): coloque encostada num trilho. No modo Carga, esteiras enchem o estoque dela e o trem leva até 50 itens; no modo Descarga, o trem entrega aqui e a seta empurra para a esteira. Compre o trem no painel da estação.",
  crusher: "Triturador (pesquisa Trituração, nível 2): 1 minério de ferro vira 2 pós em 2s — cada pó vira 1 lingote na fornalha em 2s. Também moe quartzo em areia. Escolha a receita no painel. Consome 6 MW.",
  arcFurnace: "Fornalha de arco (pesquisa Aço, nível 4): 3 lingotes de ferro + 1 carvão viram 2 aços em 6s; com a pesquisa Fusão (nível 6), 2 silícios viram 1 vidro temperado em 5s. Consome 22 MW.",
  particleAccelerator: "Acelerador de partículas (N7, pesquisa Matéria exótica): 2 matérias exóticas + 2 cristais de energia + 1 lente viram 1 antimatéria em 12s. Consome 350 MW e só trabalha com a rede a 100%: se faltar energia, pausa sem perder o progresso nem os ingredientes. Também sintetiza matéria exótica a partir de isótopo reprocessado.",
  lavaGenerator: "Energia das Cavernas: coloque na margem ou dentro de uma poça de lava e ele gera 40 MW do calor, sem combustível — ligue um cabo dele até um poste perto das máquinas. Perto da lava as máquinas também trabalham aquecidas (medidor de calor no painel). Rendimento decrescente: os 3 primeiros deste tipo no mundo todo geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… — combine com carvão, rio subterrâneo e baterias.",
};

export const POWER_USE: Record<BuildingKind, number> = {
  miner: 2,
  furnace: 3,
  constructor: 4,
  generator: 0,
  chest: 0,
  splitter: 1,
  merger: 1,
  extractor: 8,
  tank: 0,
  refinery: 12,
  fuelGenerator: 0,
  dronePad: 8,
  delivery: 0,
  lamp: 0,
  fence: 0,
  sign: 0,
  waterPump: 8,
  hydroGenerator: 0,
  oilGenerator: 0,
  assembler: 18,
  advancedAssembler: 250,
  nuclearReactor: 0,
  fusionReactor: 0,
  voidGenerator: 0,
  accumulator: 0,
  solarPanel: 0,
  batteryBank: 0,
  batteryBank2: 0,
  storageTerminal: 0,
  wasteStorage: 0,
  powerPole: 0,
  bigPowerPole: 0,
  silo: 0,
  bigTank: 0,
  trainStation: 0,
  crusher: 6,
  arcFurnace: 22,
  particleAccelerator: 350,
  lavaGenerator: 0,
};
export const HYDRO_MW = 15;
export const GENERATOR_MW = 30;
export const OIL_GENERATOR_MW = 50;
export const FUEL_GENERATOR_MW = 90;
export const NUCLEAR_MW = 250;
export const FUSION_MW = 600;
export const VOID_MW = 1500;
/** Cavernas: lava/geothermal generator output at a lava pool. */
export const LAVA_MW = 40;
/** Particle accelerator (N7): 350 MW and one antimatter cell per 12s.
 *  It is the brownout exception: below 100% network supply it pauses
 *  without consuming ingredients or losing progress. A 600 MW fusion
 *  reactor bootstraps the first one. */
export const ACCELERATOR_MW = 350;
export const ACCELERATOR_TIME = 12;
/** Reprocessing nuclear waste in the assembler is deliberately hungry. */
export const REPROCESSING_MW = 120;
export const VOID_BURN_SECONDS = 60;
export const ACCUMULATOR_CAPACITY = 12000;
export const ACCUMULATOR_DISCHARGE_MW = 450;
export const ACCUMULATOR_NORMAL_DISCHARGE_MW = 300;
export const ACCUMULATOR_CHARGE_MW = 300;
/** Solar panel peak output at noon (N3, pesquisa Energia solar). The
 *  day/night cycle shapes it: sunrise/sunset ramp, zero at night. */
export const SOLAR_PEAK_MW = 25;
/** Batteries in three tiers. Capacity is MJ; discharge has a normal
 *  rate and a higher forced rate. Round-trip efficiency is 85/92/97%.
 *  Up to the normal rate there is no extra loss; forcing beyond it
 *  lowers round-trip efficiency smoothly to exactly 5 percentage
 *  points less at the forced maximum. Charge rate equals the normal
 *  discharge rate, so a tier fills in roughly 25/31/40 seconds before
 *  efficiency losses. */
export const BATTERY_CAPACITY = 500;
export const BATTERY_DISCHARGE_MW = 30;
export const BATTERY_NORMAL_DISCHARGE_MW = 20;
export const BATTERY_CHARGE_MW = 20;
export const BATTERY2_CAPACITY = 2500;
export const BATTERY2_DISCHARGE_MW = 120;
export const BATTERY2_NORMAL_DISCHARGE_MW = 80;
export const BATTERY2_CHARGE_MW = 80;

/** Buildings that store network energy (batteries N1/N2/N3). */
export function isStorageKind(kind: BuildingKind): boolean {
  return kind === "batteryBank" || kind === "batteryBank2" || kind === "accumulator";
}
export function storageCapacity(kind: BuildingKind): number {
  return kind === "accumulator" ? ACCUMULATOR_CAPACITY : kind === "batteryBank2" ? BATTERY2_CAPACITY : BATTERY_CAPACITY;
}
/** Forced maximum discharge MW. */
export function storageDischargeMw(kind: BuildingKind): number {
  return kind === "accumulator" ? ACCUMULATOR_DISCHARGE_MW : kind === "batteryBank2" ? BATTERY2_DISCHARGE_MW : BATTERY_DISCHARGE_MW;
}
/** Normal discharge MW: at or below this rate, no forced-loss penalty. */
export function storageNormalDischargeMw(kind: BuildingKind): number {
  return kind === "accumulator" ? ACCUMULATOR_NORMAL_DISCHARGE_MW : kind === "batteryBank2" ? BATTERY2_NORMAL_DISCHARGE_MW : BATTERY_NORMAL_DISCHARGE_MW;
}
export function storageChargeMw(kind: BuildingKind): number {
  return kind === "accumulator" ? ACCUMULATOR_CHARGE_MW : kind === "batteryBank2" ? BATTERY2_CHARGE_MW : BATTERY_CHARGE_MW;
}
/** Round-trip efficiency of a battery tier: the share of the energy
 *  drawn from the network that eventually comes back out (the rest is
 *  lost as heat, like a real battery). Higher tier, less waste. */
export function storageEfficiency(kind: BuildingKind): number {
  return kind === "accumulator" ? 0.97 : kind === "batteryBank2" ? 0.92 : 0.85;
}
/** Efficiency of the charging half alone (sqrt splits the round-trip
 *  loss evenly between going in and coming out). */
export function storageChargeEfficiency(kind: BuildingKind): number {
  return Math.sqrt(storageEfficiency(kind));
}
/** Efficiency of the discharging half at a load measured against the
 *  forced maximum. The normal rate is 2/3 of forced on every tier;
 *  beyond it, round-trip efficiency falls quadratically to 5 points
 *  below nominal at forced maximum (85→80, 92→87, 97→92). */
export function storageDischargeEfficiency(kind: BuildingKind, load01: number): number {
  const load = Math.min(1, Math.max(0, load01));
  const normalLoad = storageNormalDischargeMw(kind) / storageDischargeMw(kind);
  const forced = load <= normalLoad ? 0 : (load - normalLoad) / (1 - normalLoad);
  const eff = storageEfficiency(kind);
  const roundTripMultiplier = (eff - 0.05 * forced * forced) / eff;
  return Math.sqrt(eff) * roundTripMultiplier;
}
/** "85%"-style label for panel/manual. */
export function storageEfficiencyText(kind: BuildingKind): string {
  return `${Math.round(storageEfficiency(kind) * 100)}%`;
}

export interface StorageUnit {
  kind: BuildingKind;
  charge: number;
}

/** Charge every unit from the network surplus, shared in proportion
 *  to each tier's charge rate (never one battery hogging it all).
 *  Energy drawn from the network loses the charging half of the
 *  tier's inefficiency before it is stored. Returns energy drawn. */
export function chargeStorageUnits(units: StorageUnit[], surplusMw: number, dt: number): number {
  if (surplusMw <= 0 || dt <= 0 || !units.length) return 0;
  const rateCap = units.reduce((sum, u) => sum + storageChargeMw(u.kind), 0);
  let remaining = Math.min(surplusMw, rateCap) * dt;
  const drawn = units.map(() => 0);
  for (let guard = 0; guard < units.length + 2 && remaining > 1e-9; guard++) {
    const active = units
      .map((u, i) => ({ u, i }))
      .filter(({ u, i }) =>
        storageCapacity(u.kind) - u.charge > 1e-9 &&
        (drawn[i] ?? 0) < storageChargeMw(u.kind) * dt - 1e-9);
    if (!active.length) break;
    const totalWeight = active.reduce((sum, { u }) => sum + storageChargeMw(u.kind), 0);
    let used = 0;
    for (const { u, i } of active) {
      const share = (remaining * storageChargeMw(u.kind)) / totalWeight;
      const roomDrawn = (storageCapacity(u.kind) - u.charge) / storageChargeEfficiency(u.kind);
      const rateRoom = storageChargeMw(u.kind) * dt - (drawn[i] ?? 0);
      const take = Math.min(share, roomDrawn, rateRoom);
      if (take > 0) {
        drawn[i] = (drawn[i] ?? 0) + take;
        u.charge = Math.min(storageCapacity(u.kind), u.charge + take * storageChargeEfficiency(u.kind));
        used += take;
      }
    }
    if (used <= 1e-9) break;
    remaining -= used;
  }
  return drawn.reduce((a, b) => a + b, 0);
}

/** Deliver `deliveredMw` to the network from the units, shared in
 *  proportion to each tier's maximum output (so every unit works at
 *  the same fraction of its limit — no single battery forced while
 *  another idles). Each unit's stored charge drains by more than it
 *  delivers: the discharge inefficiency, plus the smooth extra loss
 *  when the network forces it near its maximum. Returns the energy
 *  actually delivered. */
export function dischargeStorageUnits(units: StorageUnit[], deliveredMw: number, dt: number): number {
  if (deliveredMw <= 0 || dt <= 0 || !units.length) return 0;
  const rateCap = units.reduce((sum, u) => sum + storageDischargeMw(u.kind), 0);
  let remaining = Math.min(deliveredMw, rateCap) * dt;
  const delivered = units.map(() => 0);
  for (let guard = 0; guard < units.length + 2 && remaining > 1e-9; guard++) {
    const active = units
      .map((u, i) => ({ u, i }))
      .filter(({ u, i }) =>
        u.charge > 1e-9 &&
        (delivered[i] ?? 0) < storageDischargeMw(u.kind) * dt - 1e-9);
    if (!active.length) break;
    const totalWeight = active.reduce((sum, { u }) => sum + storageDischargeMw(u.kind), 0);
    let used = 0;
    for (const { u, i } of active) {
      const share = (remaining * storageDischargeMw(u.kind)) / totalWeight;
      // conservative cap: even forced at maximum, the charge covers it
      const chargeRoom = u.charge * storageDischargeEfficiency(u.kind, 1) - (delivered[i] ?? 0);
      const rateRoom = storageDischargeMw(u.kind) * dt - (delivered[i] ?? 0);
      const take = Math.min(share, Math.max(0, chargeRoom), rateRoom);
      if (take > 0) {
        delivered[i] = (delivered[i] ?? 0) + take;
        used += take;
      }
    }
    if (used <= 1e-9) break;
    remaining -= used;
  }
  let actual = 0;
  units.forEach((u, i) => {
    const out = delivered[i] ?? 0;
    if (out <= 0) return;
    const load = out / dt / storageDischargeMw(u.kind);
    const eff = storageDischargeEfficiency(u.kind, load);
    const drain = Math.min(u.charge, out / eff);
    u.charge -= drain;
    actual += drain * eff;
  });
  return actual;
}
export const WASTE_CAPACITY = 500;
export const TANK_CAPACITY = 200;
export const PIPE_CAPACITY = 10;
export const BELT_MW = 0.1;
/** Power poles: coverage radius (cells, centre to centre) and cable span. */
export const POLE_RADIUS = 4.5;
export const POLE_SPAN = 8;
export const BIG_POLE_RADIUS = 7.5;
export const BIG_POLE_SPAN = 14;
/** Generators/accumulators are cable nodes too, with the basic span. */
export const NODE_SPAN = 8;
export const SILO_CAPACITY = 5000;
export const BIG_TANK_CAPACITY = 2000;

/** Footprint edge length: silo and big tank occupy 2×2, everything else 1×1. */
export function buildingSize(kind: BuildingKind): number {
  return kind === "silo" || kind === "bigTank" ? 2 : 1;
}
export function buildingCells(b: Building): Array<{ x: number; y: number }> {
  const size = buildingSize(b.kind);
  const cells: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) cells.push({ x: b.x + dx, y: b.y + dy });
  return cells;
}
export function buildingCenter(b: Building): { x: number; y: number } {
  const size = buildingSize(b.kind);
  return { x: b.x + size / 2, y: b.y + size / 2 };
}
export const GENERATOR_KINDS: BuildingKind[] = [
  "hydroGenerator", "generator", "oilGenerator", "fuelGenerator",
  "nuclearReactor", "fusionReactor", "voidGenerator", "solarPanel", "lavaGenerator",
];
export function isGeneratorKind(kind: BuildingKind): boolean {
  return GENERATOR_KINDS.includes(kind);
}
/** Kinds with a panel power switch: every production machine and
 *  every generator (solar included). Logistics/storage/network
 *  pieces (belts, splitter/merger, chest/silo/central, batteries,
 *  poles, drone pad, train station) have no switch — they draw no
 *  production power and stopping them is removing the piece. */
export const SWITCHABLE_KINDS: BuildingKind[] = [
  "miner", "furnace", "constructor", "crusher", "refinery",
  "arcFurnace", "assembler", "advancedAssembler", "particleAccelerator",
  "extractor", "waterPump",
  ...GENERATOR_KINDS,
];
export function hasSwitch(kind: BuildingKind): boolean {
  return SWITCHABLE_KINDS.includes(kind);
}
/** Cable endpoints: poles, generators and energy storage. */
export function isPowerNode(kind: BuildingKind): boolean {
  return kind === "powerPole" || kind === "bigPowerPole" || isStorageKind(kind) || isGeneratorKind(kind);
}
export function poleRadius(kind: BuildingKind): number {
  return kind === "bigPowerPole" ? BIG_POLE_RADIUS : POLE_RADIUS;
}
export function nodeSpan(kind: BuildingKind): number {
  return kind === "bigPowerPole" ? BIG_POLE_SPAN : NODE_SPAN;
}
export function generatorMw(kind: BuildingKind): number {
  switch (kind) {
    case "hydroGenerator": return HYDRO_MW;
    case "generator": return GENERATOR_MW;
    case "oilGenerator": return OIL_GENERATOR_MW;
    case "fuelGenerator": return FUEL_GENERATOR_MW;
    case "nuclearReactor": return NUCLEAR_MW;
    case "fusionReactor": return FUSION_MW;
    case "voidGenerator": return VOID_MW;
    case "solarPanel": return SOLAR_PEAK_MW;
    case "lavaGenerator": return LAVA_MW;
    default: return 0;
  }
}
/** A generator counts as generating while burning, or with fuel ready to
 *  burn next tick (keeps HUD/report stable between burn cycles/paused).
 *  A hydro/oil generator standing at its lake or well is always fed. */
export function generatorGenerating(b: Building): boolean {
  if (b.off) return false; // switched off: generates nothing, burns nothing
  if (b.kind === "solarPanel") return true; // output shaped by the sun, below
  if (b.burnLeft > 0) return true;
  if (b.kind === "lavaGenerator") return fluidGeneratorAtSource(b);
  if (b.kind === "hydroGenerator" || b.kind === "oilGenerator")
    return b.oil >= 2 || fluidGeneratorAtSource(b);
  if (b.kind === "nuclearReactor") return b.fuel > 0 && (b.oil >= 5 || (b.input.ice ?? 0) > 0);
  return isGeneratorKind(b.kind) && b.fuel > 0;
}

/** 0..1 of peak solar output right now: sine over the day (0.25 sunrise,
 *  0.5 noon, 0.75 sunset), zero at night; rain dims it, wind barely. */
export function solarFactor(s: GameState): number {
  if (s.worldType === "cave") return 0; // no sun underground
  const sun = Math.sin((s.dayTime - 0.25) * Math.PI * 2);
  let f = Math.pow(Math.max(0, Math.min(1, sun)), 1.15);
  if (s.weatherOn && s.weather.kind === "rain") f *= 1 - 0.45 * Math.min(1, s.weather.intensity);
  else if (s.weatherOn && s.weather.kind === "wind") f *= 1 - 0.05 * Math.min(1, s.weather.intensity);
  return f;
}
/** MW this generator would feed its network right now at full yield,
 *  before the diminishing-returns rule below scales it. */
export function generatorOutputMw(s: GameState, b: Building): number {
  if (b.off) return 0;
  if (b.kind === "solarPanel") return SOLAR_PEAK_MW * solarFactor(s);
  return generatorGenerating(b) ? generatorMw(b.kind) : 0;
}

/** Diminishing returns per generator type (Richard's rule, anti-rush):
 *  the first 3 generators of the SAME type in the whole world (summing
 *  every network — splitting into separate grids does not bypass it)
 *  generate 100%; the 4th generates half (50%), the 5th a quarter
 *  (25%), the 6th 12.5%, and so on — each extra one half of the
 *  previous, so a type asymptotes below 4 full generators however many
 *  are built. Generating much more means doing the whole process and
 *  climbing to the next energy type; different types always sum at
 *  their own yields. Fuel/fluid consumption scales with the yield (the
 *  burn cycle stretches by the same factor), so a reduced generator
 *  wastes nothing — it just burns slower. Batteries are storage, not
 *  generation — energy they return was generated under this rule — so
 *  they are NOT reduced and several sum. */
export const GENERATOR_FULL_YIELD_COUNT = 3;

/** Yield multiplier for the n-th generator of a type (1-based rank). */
export function generatorYieldMultiplier(rank: number): number {
  return rank <= GENERATOR_FULL_YIELD_COUNT
    ? 1
    : Math.pow(0.5, rank - GENERATOR_FULL_YIELD_COUNT);
}

/** "50%", "25%", "12,5%", "6,25%"… for panel/report text. */
export function yieldPercentText(multiplier: number): string {
  const pct = multiplier * 100;
  const text = pct >= 1 ? String(Math.round(pct * 100) / 100) : String(Math.round(pct * 1000) / 1000);
  return `${text.replace(".", ",")}%`;
}

export interface GeneratorYield {
  /** 1 = full; 0.5 / 0.25 / 0.125… for the 4th / 5th / 6th of the type */
  multiplier: number;
  /** 1-based position among generators of this type in the world */
  rank: number;
  /** how many generators of this type exist in the world */
  total: number;
}

export interface GeneratorCapEntry {
  b: Building;
  /** MW it would generate now at full yield (0 unfuelled / solar night) */
  output: number;
  /** its network has a pole, so its energy can reach machines */
  hasPole: boolean;
}

/** Yield of every generator, ranked within its type. Ranking:
 *  generating first (an unfuelled unit never pushes a fuelled one into
 *  reduced yield), then wired to a pole (an unconnected generator never
 *  steals a full-yield slot from a connected one), then oldest first —
 *  stable and predictable. When a full-yield unit stops (out of fuel,
 *  demolished), the next one is promoted automatically. */
export function generatorYields(entries: GeneratorCapEntry[]): Map<number, GeneratorYield> {
  const byKind = new Map<BuildingKind, GeneratorCapEntry[]>();
  for (const e of entries) {
    const arr = byKind.get(e.b.kind);
    if (arr) arr.push(e);
    else byKind.set(e.b.kind, [e]);
  }
  const yields = new Map<number, GeneratorYield>();
  for (const arr of byKind.values()) {
    const ranked = [...arr].sort(
      (a, b2) =>
        b2.output - a.output ||
        Number(b2.hasPole) - Number(a.hasPole) ||
        a.b.id - b2.b.id,
    );
    ranked.forEach((e, i) => {
      const rank = i + 1;
      yields.set(e.b.id, { multiplier: generatorYieldMultiplier(rank), rank, total: arr.length });
    });
  }
  return yields;
}

/** Yield of every generator in the world, without the full network
 *  pass (the sim needs this before ticking generators so reduced units
 *  burn proportionally slower). Cable graph only: nodes + union-find. */
export function generatorYieldMap(s: GameState): Map<number, GeneratorYield> {
  setActiveWorld(s); // lake/well/lava checks read this world
  const nodes = s.buildings.filter((b) => isPowerNode(b.kind));
  const nodeIndex = new Map<number, number>();
  nodes.forEach((b, i) => nodeIndex.set(b.id, i));
  const parent = nodes.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while ((parent[root] ?? root) !== root) root = parent[root] ?? root;
    let cur = i;
    while ((parent[cur] ?? cur) !== root) {
      const next = parent[cur] ?? cur;
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  for (const cable of s.cables) {
    const ai = nodeIndex.get(cable.a);
    const bi = nodeIndex.get(cable.b);
    if (ai === undefined || bi === undefined) continue;
    const ra = find(ai);
    const rb = find(bi);
    if (ra !== rb) parent[ra] = rb;
  }
  const groupHasPole = new Map<number, boolean>();
  nodes.forEach((b, i) => {
    if (b.kind === "powerPole" || b.kind === "bigPowerPole") groupHasPole.set(find(i), true);
  });
  const entries: GeneratorCapEntry[] = [];
  nodes.forEach((b, i) => {
    if (!isGeneratorKind(b.kind)) return;
    entries.push({ b, output: generatorOutputMw(s, b), hasPole: groupHasPole.get(find(i)) ?? false });
  });
  return generatorYields(entries);
}

/** Per-type generation with diminishing returns, for the panel/report:
 *  how many of the type exist, how many are generating now, how many of
 *  those at reduced yield, and the real (scaled) MW. */
export interface GeneratorCapInfo {
  kind: BuildingKind;
  total: number;
  generating: number;
  reduced: number;
  mw: number;
  diminishing: boolean;
}

/** Extraction tiers (miner / oil extractor / water pump), upgraded in
 *  place from the building panel: N1 from the start, N2 at progression
 *  level 3, N3 at level 5. Speed grows faster than power, so upgrading
 *  always pays; the building, its buffers and its output direction stay. */
export const EXTRACTOR_KINDS: BuildingKind[] = ["miner", "extractor", "waterPump"];
export function isExtractorKind(kind: BuildingKind): boolean {
  return EXTRACTOR_KINDS.includes(kind);
}
/** Speed multiplier of an extraction tier (N1 1×, N2 2×, N3 3.5×). */
export function extractorSpeed(level: number): number {
  return level >= 3 ? 3.5 : level === 2 ? 2 : 1;
}
/** MW an extractor draws per tier: miner 2/3/4, oil/water 8/12/16. */
export function extractorMw(kind: BuildingKind, level: number): number {
  const table: Record<string, [number, number, number]> = {
    miner: [2, 3, 4],
    extractor: [8, 12, 16],
    waterPump: [8, 12, 16],
  };
  const row = table[kind];
  return row ? row[Math.min(3, Math.max(1, level)) - 1] ?? row[0] : POWER_USE[kind];
}
/** Progression level that unlocks the next extraction tier (2→lvl 3, 3→lvl 5). */
export function extractorTierUnlockLevel(nextTier: number): number {
  return nextTier >= 3 ? 5 : 3;
}
export const EXTRACTOR_UPGRADE_COST: Record<2 | 3, Cost> = {
  2: { reinforcedPlate: 2, copperWire: 6, circuit: 1, electricMotor: 1 },
  3: { titaniumAlloy: 2, advancedCircuit: 2, steel: 4 },
};

export type ModuleKind = "overclock" | "efficiency";
export const MODULE_ITEM: Record<ModuleKind, ItemId> = {
  overclock: "moduleOverclock",
  efficiency: "moduleEfficiency",
};
/** One module slot on production machines, unlocked by the Módulos
 *  research at progression level 4. Equipping/removing never touches
 *  crafting progress or buffers. */
export function canUseModule(kind: BuildingKind): boolean {
  return [
    "miner", "furnace", "constructor", "crusher", "refinery", "arcFurnace",
    "assembler", "advancedAssembler", "particleAccelerator", "extractor", "waterPump",
  ].includes(kind);
}
export function moduleSpeedFactor(b: Building): number {
  return b.module === "overclock" ? 1.5 : 1;
}
export function moduleDemandFactor(b: Building): number {
  return b.module === "overclock" ? 1.4 : b.module === "efficiency" ? 0.7 : 1;
}

/** MW a building draws from its network (level 2 machines draw 1.5×;
 *  extractors use their own tier table; modules and the hungry waste
 *  reprocessing recipe adjust the result). */
export function consumerDemand(b: Building): number {
  if (b.off) return 0; // switched off: draws nothing from the network
  const module = moduleDemandFactor(b);
  if (isExtractorKind(b.kind)) return extractorMw(b.kind, b.level) * module;
  if (b.kind === "assembler" && (b.recipe === "reprocessedIsotope" || b.crafting === "reprocessedIsotope")) {
    return REPROCESSING_MW * (b.level === 2 ? 1.5 : 1) * module;
  }
  return POWER_USE[b.kind] * (b.level === 2 ? 1.5 : 1) * module;
}

// Soft build costs: demolishing refunds 100%, missions and the starter kit
// keep the first expansions quick and relaxing.
export const BUILD_COST: Record<BuildingKind, Cost> = {
  miner: { ironPlate: 4, gear: 1 },
  furnace: { ironPlate: 6 },
  constructor: { ironPlate: 8, copperWire: 4, gear: 2 },
  generator: { ironPlate: 6, copperWire: 6, gear: 1 },
  chest: { ironPlate: 4 },
  splitter: { ironPlate: 3, gear: 1 },
  merger: { ironPlate: 3, gear: 1 },
  extractor: { ironPlate: 10, copperWire: 6, electricMotor: 1 },
  tank: { ironPlate: 8 },
  refinery: { ironPlate: 15, copperWire: 10, electricMotor: 2 },
  fuelGenerator: { ironPlate: 12, copperWire: 10, electricMotor: 1 },
  dronePad: { ironPlate: 12, copperWire: 12 },
  delivery: { ironPlate: 10 },
  lamp: { ironPlate: 2, copperWire: 1, glass: 1 },
  fence: { ironPlate: 1 },
  sign: { ironPlate: 1 },
  waterPump: { ironPlate: 6, copperWire: 3 },
  hydroGenerator: { ironPlate: 8, copperWire: 6 },
  oilGenerator: { ironPlate: 14, copperWire: 10 },
  assembler: { modularFrame: 2, circuit: 4, ironPlate: 15, magnet: 2, electricMotor: 2 },
  advancedAssembler: { titaniumAlloy: 4, steelStructure: 1, advancedCircuit: 4, microprocessor: 4, compositeArmor: 2 },
  nuclearReactor: { titaniumAlloy: 4, advancedCircuit: 4, ironPlate: 20, steel: 6, compositeArmor: 2 },
  fusionReactor: { titaniumAlloy: 6, advancedCircuit: 6, crystal: 6, temperedGlass: 2, silicon: 6 },
  voidGenerator: { titaniumAlloy: 8, quantumComputer: 1, advancedCircuit: 8, quartzLens: 2, memoryChip: 2 },
  accumulator: { battery: 4, aluminumIngot: 10, lithium: 4, acid: 2 },
  solarPanel: { ironPlate: 8, copperWire: 6, circuit: 1, glass: 2, silicon: 2 },
  batteryBank: { ironPlate: 12, copperWire: 10, polymer: 2, circuit: 2, silicon: 2 },
  batteryBank2: { aluminumIngot: 12, lithium: 6, polymer: 4, steel: 4, advancedCircuit: 1 },
  storageTerminal: { modularFrame: 1, ironPlate: 20 },
  wasteStorage: { ironPlate: 15, plastic: 5 },
  powerPole: { ironPlate: 2, copperWire: 3 },
  bigPowerPole: { ironPlate: 6, copperWire: 8, cable: 2, aluminumIngot: 2 },
  silo: { ironPlate: 30, copperWire: 10 },
  bigTank: { ironPlate: 30, copperWire: 10 },
  trainStation: { ironPlate: 25, copperWire: 10, electricMotor: 2 },
  crusher: { ironPlate: 12, copperWire: 6, gear: 2 },
  arcFurnace: { ironPlate: 20, copperWire: 10, modularFrame: 1, electricMotor: 1 },
  particleAccelerator: { titaniumAlloy: 6, steelStructure: 1, quartzLens: 4, advancedCircuit: 6, microprocessor: 4 },
  lavaGenerator: { ironPlate: 12, copperWire: 8, reinforcedPlate: 1 },
};
export const PIPE_COST: Cost = { ironPlate: 1 };
/** Elevador de carga (ponte elevada): one cell of raised belt/pipe that
 *  crosses OVER a ground belt/pipe/rail without mixing. Pricier than the
 *  flat piece (structure + deck), still cheap enough to span a crossing.
 *  Belt bridge unlocks at level 2 (logistics tier, with splitter/merger);
 *  pipe bridge rides the fluids research, like the pipe itself. */
export const BELT_BRIDGE_COST: Cost = { ironPlate: 2, screw: 1 };
export const PIPE_BRIDGE_COST: Cost = { ironPlate: 2, screw: 1 };
export const RAIL_COST: Cost = { ironPlate: 1 };
export const TRAIN_COST: Cost = { ironPlate: 30, copperWire: 10, modularFrame: 1 };
export const TRAIN_CAPACITY = 50;
export const STATION_CAPACITY = 500;
export const FLOOR_COST: Cost = { ironPlate: 1 };
export const UPGRADE_COST: Cost = { reinforcedPlate: 2, copperWire: 6, gear: 2 };
export const BELT_COST: Record<1 | 2 | 3 | 4, Cost> = {
  1: { ironPlate: 1 },
  2: { ironPlate: 2, copperWire: 1 },
  3: { ironPlate: 2, copperWire: 2, aluminumIngot: 1 },
  4: { ironPlate: 2, copperWire: 2, rubber: 1, industrialFabric: 1, aluminumIngot: 1 },
};
export const BELT_UPGRADE_COST: Cost = { ironPlate: 1, copperWire: 1 };
export const BELT3_UPGRADE_COST: Cost = { copperWire: 1, aluminumIngot: 1 };
export const BELT4_UPGRADE_COST: Cost = { rubber: 1, industrialFabric: 1, aluminumIngot: 1 };
export const DRONE_UPGRADE_COST: Cost = { rubber: 4, circuit: 2, carbonFiber: 2, aluminumIngot: 4 };

export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  dir: Dir;
  /** resource a miner sits on */
  resource: ItemId | null;
  input: Partial<Record<ItemId, number>>;
  output: Partial<Record<ItemId, number>>;
  /** chest storage */
  storage: Partial<Record<ItemId, number>>;
  /** generator fuel buffer (coal) */
  fuel: number;
  burnLeft: number;
  progress: number;
  /** item being crafted (recipe output), or legacy input id in old saves */
  crafting: ItemId | null;
  /** exact recipe variant being crafted (duplicate outputs, e.g. iron
      ingot from ore vs powder); absent in old saves = match by output */
  craftingRecipeId?: string | null;
  /** equipped module (one slot); absent/null in old saves = empty slot */
  module?: ModuleKind | null;
  /** constructor recipe output; null = automatic (plate/wire) */
  recipe: ItemId | null;
  /** splitter round-robin cursor */
  splitIndex: number;
  state: string;
  /** machine level: 2 = twice as fast (research + upgrade in place);
      extractors (miner/oil/water) also reach 3 = 3.5× (level 5) */
  level: 1 | 2 | 3;
  /** fluid stored (pump/extractor buffer, tank, refinery/generator intake) */
  oil: number;
  /** which fluid this building holds/moves */
  fluid: "oil" | "water" | null;
  /** stored energy (accumulator) */
  charge: number;
  /** train station mode: load cargo onto trains, or receive deliveries */
  trainMode?: "load" | "unload";
  /** drone pad pair/channel name: pads only fly to pads with the SAME
      channel (A with A, B with B…); the player names the pair in the
      pad panel. Undefined in old saves = "A" (every existing pad pairs
      with every other, exactly as before). */
  droneChannel?: string;
  /** central (storageTerminal) output: when on, the central feeds items
      from the shared central network out of its arrow side, like a
      silo. Undefined/false in old saves = off, so no existing central
      starts draining its stock onto a belt by surprise. */
  centralOutput?: boolean;
  /** power switch (panel): true = switched off — produces nothing,
      draws/generates 0 MW, pulls no items, buffers kept exactly as
      they were; switching back on resumes where it stopped.
      Undefined/false in old saves = on, as always. Only production
      machines and generators have the switch (hasSwitch). */
  off?: boolean;
}

export interface Belt {
  x: number;
  y: number;
  dir: Dir;
  tier: 1 | 2 | 3 | 4;
  /** Elevador de carga: this belt runs on the raised deck, over whatever
   *  ground belt/pipe/rail shares the cell. Items climb onto it where the
   *  ground line ends under its entry and descend where it ends; the two
   *  layers never mix. Absent in old saves = ground belt, as always. */
  elev?: boolean;
}

/** Oil pipe cell; oil amount inside is conserved as it flows. */
export interface Pipe {
  x: number;
  y: number;
  /** fluid amount inside (field name kept from the oil-only version) */
  oil: number;
  fluid: "oil" | "water" | null;
  /** Elevador de carga for pipes: raised pipe crossing over a ground
   *  belt/pipe/rail. It only connects along its axis (`dir` front/back) —
   *  never sideways — so the fluid below/above never mixes. It joins the
   *  ground network where its axis meets a ground pipe, tank or machine.
   *  Absent in old saves = ground pipe, as always. */
  elev?: boolean;
  /** axis of an elevated pipe (travel direction of the span) */
  dir?: Dir;
}

/** Railway track cell; trains path over connected rail cells. */
export interface Rail {
  x: number;
  y: number;
}

/** Cargo train shuttling between load and unload stations on the rails. */
export interface Train {
  id: number;
  x: number;
  y: number;
  /** heading for rendering/sound, radians */
  angle: number;
  cargoItem: ItemId | null;
  cargoCount: number;
  phase: "idle" | "travel" | "loading" | "unloading";
  /** station building it is serving / heading to */
  stationId: number | null;
  path: Array<{ x: number; y: number }>;
  /** seconds left loading/unloading, or until the next route scan */
  wait: number;
  /** current speed in cells/s (for the rolling sound) */
  speed: number;
}

export type DecorKind = "lamp" | "fence" | "sign";

export interface BeltItem {
  id: number;
  item: ItemId;
  x: number;
  y: number;
  /** 0 = entering the cell, 1 = at the exit edge */
  t: number;
  /** riding the raised deck (elevador de carga) instead of the ground
   *  belt sharing this cell; absent in old saves = ground */
  elev?: boolean;
  /** seconds spent stuck at the exit edge (overflow routing timer) */
  wait?: number;
  /** junction diversions since the last long main-path run (anti-loop) */
  hops?: number;
  /** consecutive main-path cell exits since the last diversion */
  mainRun?: number;
}

/** A power cable between two node buildings (pole/generator/accumulator). */
export interface Cable {
  id: number;
  a: number; // building id
  b: number; // building id
}

/** Helper robot: fetches fuel for hungry generators and empties full
 *  machines into storage. Calm logistics, never blocks the player. */
export interface Robot {
  id: number;
  x: number;
  y: number;
  /** individual on/off (the player can park one robot and keep the rest);
      undefined in old saves = on */
  enabled?: boolean;
  /** phase to resume after a parked robot is switched back on */
  resumePhase?: "idle" | "toSource" | "toTarget";
  phase: "idle" | "toSource" | "toTarget" | "returnHome";
  task: "fuel" | "collect" | null;
  carryItem: ItemId | null;
  carryCount: number;
  /** building to pick up from; null = the player's own stock */
  sourceId: number | null;
  /** building to deliver to; null = back to the player's stock */
  targetId: number | null;
  path: Array<{ x: number; y: number }>;
  /** seconds until the next task scan while idle */
  scan: number;
}
export const ROBOT_HOME = { x: 9.5, y: 11.5 };
export function makeRobot(id: number, slot = 0): Robot {
  return {
    id,
    x: ROBOT_HOME.x + (slot % 2) * 1.2,
    y: ROBOT_HOME.y + Math.floor(slot / 2) * 1.2,
    enabled: true,
    phase: "idle",
    task: null,
    carryItem: null,
    carryCount: 0,
    sourceId: null,
    targetId: null,
    path: [],
    scan: slot * 0.4,
  };
}
/** Progression level that unlocks each robot slot: the 1st comes with the
 *  factory, the 2nd at level 3, the 3rd at level 6. */
export const ROBOT_UNLOCK_LEVELS = [1, 3, 6];
/** 1 robot from the start, +1 at level 3, +1 at level 6 (3 total).
 *  Replaces the old research unlocks (Robôs ajudantes N2 / Frota N5): a
 *  save that already earned extra robots through research keeps them all —
 *  the limit never drops below the robots already in the world. */
export function robotLimit(s: GameState): number {
  // creative worlds never advance levels, so the full team comes with the
  // mode (like every construction/research there)
  if (s.creative) return Math.max(3, s.robots.length);
  // Cavernas cap at level 5, so the 3rd robot joins there instead of 6
  const thirdAt = s.worldType === "cave" ? 5 : 6;
  const byLevel = 1 + (s.level >= 3 ? 1 : 0) + (s.level >= thirdAt ? 1 : 0);
  return Math.max(byLevel, s.robots.length);
}

export interface BlueprintBuilding {
  kind: BuildingKind;
  dx: number;
  dy: number;
  dir: Dir;
  recipe: ItemId | null;
  /** equipped module copied with the building; absent in old blueprints */
  module?: ModuleKind | null;
  /** station/drone/central configuration; absent in old blueprints */
  trainMode?: "load" | "unload";
  droneChannel?: string;
  centralOutput?: boolean;
  /** power switch state copied with the building; absent = on */
  off?: boolean;
}
export interface BlueprintBelt {
  dx: number;
  dy: number;
  dir: Dir;
  tier: 1 | 2 | 3 | 4;
  /** raised deck cell (elevador de carga); absent = ground */
  elev?: boolean;
}
export interface Blueprint {
  id: number;
  name: string;
  w: number;
  h: number;
  buildings: BlueprintBuilding[];
  belts: BlueprintBelt[];
  pipes?: Array<{ dx: number; dy: number; elev?: boolean; dir?: Dir }>;
  /** railway cells; absent in blueprints saved before rails joined them */
  rails?: Array<{ dx: number; dy: number }>;
  floors?: Array<{ dx: number; dy: number }>;
  /** cables by endpoint anchor offsets inside the blueprint */
  cables?: Array<{ ax: number; ay: number; bx: number; by: number }>;
}

export interface Drone {
  id: number;
  x: number;
  y: number;
  fromId: number;
  toId: number;
  item: ItemId | null;
  count: number;
  phase: "go" | "return";
  /** pair/channel it is flying for (badge colour); absent in old saves */
  channel?: string;
}

export interface DeliveryOrder {
  item: ItemId;
  need: number;
  delivered: number;
  reward: Cost;
  index: number;
}

export interface StatPoint {
  t: number;
  rates: Partial<Record<ItemId, number>>;
  demand: number;
  capacity: number;
}

export interface GameState {
  version: 1;
  /** Procedural world seed. 0 = the original hand-placed map (every world
   *  created before seeds existed keeps it exactly, wells included);
   *  >0 = a generated world: biomes, ore nodes and water/oil lakes all
   *  derive deterministically from this one number, so the save stores
   *  nothing per cell and the same seed always rebuilds the same world. */
  worldSeed: number;
  /** Ice deposits + cold biome ring around them. Only worlds created
   *  after gelo existed carry it (fresh seeded worlds); every older
   *  save — classic or seeded — keeps its terrain byte-for-byte. */
  iceWorld: boolean;
  /** Biome/world type chosen at creation, definitive: "classic" (the
   *  original 160x160, levels 1-7) or "cave" (Cavernas expansion,
   *  112x112, levels 1-5). Absent in every older save = classic. */
  worldType: WorldType;
  buildings: Building[];
  belts: Belt[];
  items: BeltItem[];
  nextId: number;
  /** legacy mirror of inventory.coal, kept for old saves */
  inventoryCoal: number;
  inventory: Partial<Record<ItemId, number>>;
  missionIndex: number;
  produced: Partial<Record<ItemId, number>>;
  storedTotal: number;
  tutorialSeen: boolean;
  camera: { x: number; y: number; cell: number };
  playSeconds: number;
  blueprints: Blueprint[];
  /** 0..1, 0.25 sunrise, 0.5 noon, 0.75 sunset, 0 midnight */
  dayTime: number;
  fixDay: boolean;
  soundOn: boolean;
  volume: number;
  /** calm procedural soundtrack (own volume; starts after 1st touch) */
  musicOn: boolean;
  musicVolume: number;
  /** "auto" rotates the soundtrack; a track id pins a favorite */
  musicMode: string;
  /** discreet bottleneck badges + alert chip on the map */
  showBottlenecks: boolean;
  statsHistory: StatPoint[];
  starterGranted: boolean;
  pipes: Pipe[];
  /** factory floor tiles painted under everything, "x,y" keys */
  floors: string[];
  drones: Drone[];
  research: string[];
  achievements: string[];
  delivery: DeliveryOrder;
  deliveriesDone: number;
  droneDeliveries: number;
  /** farthest camera distance from base ever reached (exploration) */
  maxExplore: number;
  /** player choice: on-screen D-pad for positioning. Off by default to
   *  save screen space; only an explicit toggle (dpadChosen) turns it on. */
  showDpad: boolean;
  dpadChosen: boolean;
  /** player choice: construction grid while a build tool is selected */
  showGrid: boolean;
  /** player choice: build hotbar minimized to a small tab (more map) */
  hotbarMinimized: boolean;
  /** player choice: the 9 quick slots shown while the build menu is
   *  minimized (Minecraft-style hotbar) — tool ids the player pinned
   *  there, remembered per world in the save. Older saves without the
   *  field open with DEFAULT_QUICK_SLOTS; nothing else changes. */
  quickSlots: string[];
  /** player choice: mission box minimized to one thin line (step + title),
   *  hint hidden until maximised again (more map) */
  missionMinimized: boolean;
  /** player choice: map maximized — HUD and hotbar hidden, only a discreet
   *  restore button stays in the corner (phones get the whole screen) */
  mapMaximized: boolean;
  /** accumulated far-simulation time (batching) */
  farAccum: number;
  /** progression level unlocked, 1..7 (grade de evolução) */
  level: number;
  /** factory cores delivered (final objective, then free mode) */
  coresDelivered: number;
  /** free mode: every objective done (level 7 + core delivered) — all
      constructions/research unlocked, infinite orders keep coming.
      Only ever set by delivering the core; creative stays separate. */
  freeMode: boolean;
  /** the thank-you ending screen was already shown (revisitable) */
  endingSeen: boolean;
  /** power cables between node buildings (v5: real wired networks) */
  cables: Cable[];
  /** helper robots wandering the factory */
  robots: Robot[];
  robotEnabled: boolean;
  robotDeliveries: number;
  /** creative mode, chosen when the world is created and definitive for
      that world (never toggled afterwards): free building/research with
      everything unlocked, stock untouched, goals/orders/final paused */
  creative: boolean;
  /** creative-only infinite power (dispenses cables while on) */
  creativePower: boolean;
  /** one-time notice after the v5 cable migration of an old save */
  powerNotice: boolean;
  /** railway track cells and cargo trains (pesquisa Ferrovia, N4) */
  rails: Rail[];
  trains: Train[];
  /** battery capacity table version: 2 = N2 900 / N3 2.400 (charge of
   *  an older save is rescaled proportionally once, on load) */
  batteryCapV?: number;
  /** one-time balance migration marker (new resources/research grants) */
  balanceV?: number;
  /** gentle weather on/off (player choice) and the current sky */
  weatherOn: boolean;
  weather: { kind: "clear" | "rain" | "wind"; until: number; intensity: number };
}

export const key = (x: number, y: number) => `${x},${y}`;
export const inGrid = (x: number, y: number) =>
  x >= 0 && y >= 0 && x < worldWidthFor(activeWorldType) && y < worldHeightFor(activeWorldType);

// ---------- terrain & biomes (light: ground colour/texture only) ----------
// No tree/forest biome by design (performance): biomes are plain, desert
// sand, snow and rocky highland, with a small decorative pond.

export type Terrain =
  | "grass"
  | "dirt"
  | "stone"
  | "tree"
  | "sand"
  | "snow"
  | "rock"
  | "water"
  | "ironOre"
  | "copperOre"
  | "coal"
  | "quartz"
  | "goldOre"
  | "oil"
  | "oilLake"
  | "waterWell"
  | "titaniumOre"
  | "uraniumOre"
  | "energyCrystal"
  | "ice"
  | "exoticMatter"
  | "sandNode"
  | "sulfur"
  | "bauxite"
  | "lithium"
  // Cavernas
  | "caveFloor"
  | "caveRock"
  | "lava"
  | "caveCrystal"
  | "obsidian";

export type BiomeId = "plain" | "desert" | "snow" | "highland" | "cave";
export const BIOME_LABEL: Record<BiomeId, string> = {
  plain: "Planície",
  desert: "Deserto de areia",
  snow: "Neve",
  highland: "Planalto de pedra",
  cave: "Cavernas",
};

// ---------- procedural worlds (seed) ----------
// Seed 0 is the original hand-placed map: every world created before seeds
// keeps it byte-for-byte, blue/black wells included. A seed >0 generates a
// different world deterministically from that one number — the layout
// (guaranteed clusters + lakes + biome order) is built once when the world
// opens and cached; per-cell terrain is then a few hash/ellipse checks, so
// rendering and simulation cost the same as the classic map. Nothing about
// the terrain is stored in the save beyond the seed itself.
export const LEGACY_SEED = 0;
export function getWorldSeed(): number {
  return activeSeed;
}
export function getIceWorld(): boolean {
  return activeIce;
}
export function getWorldType(): WorldType {
  return activeWorldType;
}
export function isCaveWorld(s: GameState): boolean {
  return s.worldType === "cave";
}
/** Point the terrain functions at a world's seed (0 = classic map) and
 *  whether that world has ice deposits. Cheap to call every frame: it
 *  only rebuilds the layout when seed/ice actually change. */
export function setWorldSeed(seed: number, iceWorld = false, worldType: WorldType = "classic"): void {
  const type: WorldType = worldType === "cave" ? "cave" : "classic";
  let s = Number.isFinite(seed) ? Math.max(0, Math.floor(seed)) : LEGACY_SEED;
  if (type === "cave" && s === LEGACY_SEED) s = 1; // a cave always has its seed
  const ice = type === "classic" && iceWorld === true && s !== LEGACY_SEED;
  if (s !== activeSeed || ice !== activeIce || type !== activeWorldType) {
    activeSeed = s;
    activeIce = ice;
    activeWorldType = type;
    layoutCache = null;
    heatCache.clear();
  }
}
/** Point the terrain functions at a whole world state. */
export function setActiveWorld(s: GameState): void {
  setWorldSeed(s.worldSeed, s.iceWorld, s.worldType);
}
export function randomWorldSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999);
}

interface SeedCluster {
  kind: Terrain;
  x: number;
  y: number;
  w: number;
  h: number;
  grade: "normal" | "rich" | "pure";
}
interface SeedLake {
  kind: "water" | "oilLake" | "lava";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  phase: number;
  grade: "normal" | "rich" | "pure";
}
interface SeedLayout {
  clusters: SeedCluster[];
  lakes: SeedLake[];
  biomeTable: BiomeId[];
  wobbleA: number;
  wobbleB: number;
}
let layoutCache: SeedLayout | null = null;

const SPAWN = { x: 8.5, y: 8.5 };
/** Cavernas spawn/clearing: a calm open cavern floor to start building. */
export const CAVE_SPAWN = { x: 16.5, y: 16.5 };
const CAVE_CLEARING = { x0: 9, y0: 9, x1: 24, y1: 24 };
/** Open building ground around the start: no nodes, lakes or trees inside. */
const CLEARING = { x0: 2, y0: 3, x1: 15, y1: 14 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLayout(seed: number, iceWorld: boolean): SeedLayout {
  const rng = mulberry32(Math.imul(seed, 2654435761) ^ 0x9e3779b9);
  const clusters: SeedCluster[] = [];
  const lakes: SeedLake[] = [];
  // feature bounding boxes already claimed (with a breathing gap)
  const claimed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [
    { x0: CLEARING.x0 - 1, y0: CLEARING.y0 - 1, x1: CLEARING.x1 + 1, y1: CLEARING.y1 + 1 },
  ];
  const overlaps = (b: { x0: number; y0: number; x1: number; y1: number }, gap: number) =>
    claimed.some((c) => b.x0 - gap <= c.x1 && b.x1 + gap >= c.x0 && b.y0 - gap <= c.y1 && b.y1 + gap >= c.y0);
  const inBounds = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    b.x0 >= 1 && b.y0 >= 1 && b.x1 <= GRID_W - 2 && b.y1 <= GRID_H - 2;

  /** Place an ore cluster in a distance band from spawn (angle biased when
   *  given, so the starting resources spread around the base). Falls back
   *  to a fixed spot if rejection sampling somehow fails — a guaranteed
   *  resource is never missing from a generated world. */
  const placeCluster = (
    kind: Terrain,
    grade: SeedCluster["grade"],
    distMin: number,
    distMax: number,
    angleBias: number | null,
    fallback: [number, number],
  ) => {
    const w = 2 + (rng() < 0.45 ? 1 : 0);
    const h = 2 + (rng() < 0.45 ? 1 : 0);
    for (let attempt = 0; attempt < 220; attempt++) {
      const angle = angleBias !== null
        ? angleBias + (rng() - 0.5) * 1.5
        : rng() * Math.PI * 2;
      const dist = distMin + rng() * (distMax - distMin);
      const x = Math.round(SPAWN.x + Math.cos(angle) * dist - w / 2);
      const y = Math.round(SPAWN.y + Math.sin(angle) * dist - h / 2);
      const box = { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1 };
      if (!inBounds(box) || overlaps(box, 2)) continue;
      clusters.push({ kind, x, y, w, h, grade });
      claimed.push(box);
      return;
    }
    const box = { x0: fallback[0], y0: fallback[1], x1: fallback[0] + 1, y1: fallback[1] + 1 };
    clusters.push({ kind, x: fallback[0], y: fallback[1], w: 2, h: 2, grade });
    claimed.push(box);
  };

  const placeLake = (
    kind: SeedLake["kind"],
    grade: SeedLake["grade"],
    distMin: number,
    distMax: number,
    angleBias: number | null,
    radiusMin: number,
    radiusMax: number,
    fallback: [number, number],
  ) => {
    for (let attempt = 0; attempt < 220; attempt++) {
      const rx = radiusMin + rng() * (radiusMax - radiusMin);
      const ry = rx * (0.62 + rng() * 0.3);
      const angle = angleBias !== null
        ? angleBias + (rng() - 0.5) * 1.5
        : rng() * Math.PI * 2;
      const dist = distMin + rng() * (distMax - distMin);
      const cx = SPAWN.x + Math.cos(angle) * dist;
      const cy = SPAWN.y + Math.sin(angle) * dist;
      // bbox uses the wobble-extended radius so lakes never touch a node
      const box = { x0: cx - rx * 1.3, y0: cy - ry * 1.3, x1: cx + rx * 1.3, y1: cy + ry * 1.3 };
      if (!inBounds(box) || overlaps(box, 2)) continue;
      lakes.push({ kind, cx, cy, rx, ry, phase: rng() * Math.PI * 2, grade });
      claimed.push(box);
      return;
    }
    lakes.push({ kind, cx: fallback[0], cy: fallback[1], rx: 3.4, ry: 2.4, phase: rng() * Math.PI * 2, grade });
    claimed.push({ x0: fallback[0] - 5, y0: fallback[1] - 4, x1: fallback[0] + 5, y1: fallback[1] + 4 });
  };

  // starting resources: reachable in the first minutes, spread around base
  const a0 = rng() * Math.PI * 2;
  placeCluster("ironOre", "normal", 9, 15, a0, [18, 5]);
  placeCluster("copperOre", "normal", 10, 16, a0 + (Math.PI * 2) / 3, [4, 18]);
  placeCluster("coal", "normal", 10, 17, a0 + (Math.PI * 4) / 3, [19, 15]);
  placeLake("water", "normal", 13, 20, a0 + Math.PI / 3, 3.0, 4.4, [24, 24]);
  // a richer second helping of the basics, a short trip out
  placeCluster("ironOre", "rich", 24, 40, null, [34, 12]);
  placeCluster("copperOre", "rich", 24, 40, null, [12, 36]);
  placeCluster("coal", "rich", 26, 42, null, [36, 34]);
  placeLake("water", "rich", 30, 48, null, 3.2, 5.2, [52, 20]);
  // Distance rings from spawn, by progression level (Richard's rule:
  // the later a resource unlocks, the farther it lives, so expanding
  // the factory is also exploring): basics+water near (N1), oil next
  // (N3), quartz/gold farther (N4), titanium/uranium far (N5), energy
  // crystal farther still (N6), exotic matter in the farthest corners
  // (N7). Second copies sit one ring farther out and richer.
  placeLake("oilLake", "normal", 34, 50, null, 2.8, 4.2, [48, 40]);
  placeCluster("quartz", "rich", 48, 66, null, [58, 14]);
  placeCluster("goldOre", "rich", 52, 72, null, [16, 62]);
  placeLake("oilLake", "rich", 62, 88, null, 3.0, 4.6, [92, 30]);
  placeCluster("titaniumOre", "rich", 72, 98, null, [70, 84]);
  placeCluster("uraniumOre", "rich", 92, 120, null, [24, 118]);
  placeCluster("energyCrystal", "rich", 96, 122, null, [104, 74]);
  placeCluster("quartz", "pure", 88, 114, null, [96, 96]);
  placeCluster("goldOre", "pure", 92, 120, null, [118, 52]);
  placeCluster("titaniumOre", "pure", 108, 134, null, [122, 118]);
  placeCluster("uraniumOre", "pure", 116, 142, null, [130, 96]);
  placeCluster("energyCrystal", "pure", 118, 144, null, [64, 132]);
  placeCluster("exoticMatter", "pure", 130, 158, null, [148, 148]);
  placeCluster("exoticMatter", "pure", 130, 160, null, [148, 8]);
  // scattered extra lakes so water/oil turn up while exploring (optional:
  // skipped quietly if the map is crowded there)
  for (let i = 0; i < 11; i++) {
    placeLake("water", rng() < 0.4 ? "rich" : "normal", 34, 175, null, 2.6, 5.6, [140, 140]);
  }
  for (let i = 0; i < 6; i++) {
    placeLake("oilLake", rng() < 0.45 ? "pure" : "rich", 58, 175, null, 2.4, 4.4, [140, 24]);
  }

  // biome sectors in a seed-shuffled order (same calm mix as the classic)
  const biomeTable: BiomeId[] = [
    "plain", "desert", "highland", "snow", "plain", "highland", "desert", "plain",
    "snow", "highland", "plain", "desert", "snow", "plain", "highland", "desert",
  ];
  for (let i = biomeTable.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = biomeTable[i] ?? "plain";
    biomeTable[i] = biomeTable[j] ?? "plain";
    biomeTable[j] = tmp;
  }
  const wobbleA = rng() * Math.PI * 2;
  const wobbleB = rng() * Math.PI * 2;
  // Ice (opção 11): far cold deposits for reactor cooling, N5 ring and
  // beyond. Placed AFTER everything above consumed the rng, and only in
  // worlds created with iceWorld — older seeded worlds keep their exact
  // terrain (nothing moves under an existing factory).
  if (iceWorld) {
    placeCluster("ice", "rich", 72, 105, null, [120, 130]);
    placeCluster("ice", "rich", 88, 122, null, [130, 40]);
    placeCluster("ice", "pure", 112, 146, null, [146, 120]);
  }
  // Areia (N3, vidro p/ solar) e enxofre (N3, ácido): anéis
  // pela regra da distância, colocados DEPOIS de tudo que já existia —
  // o layout antigo não se move; só nascem os depósitos novos.
  placeCluster("sandNode", "rich", 26, 44, null, [30, 52]);
  placeCluster("sandNode", "rich", 62, 92, null, [88, 108]);
  placeCluster("sulfur", "rich", 34, 52, null, [44, 38]);
  placeCluster("sulfur", "pure", 66, 96, null, [96, 70]);
  // Balanceamento: quartzo perto o bastante p/ silício N2–3, bauxita
  // N3–4 e lítio N4–5. Também DEPOIS de todo o layout antigo: nenhum
  // cluster/lago existente se move; só nascem depósitos novos longe do
  // spawn, sem apagar construção alguma (o terreno sob uma construção
  // antiga pode virar nó, mas a construção continua lá e funcionando).
  placeCluster("quartz", "rich", 30, 46, null, [38, 34]);
  placeCluster("bauxite", "rich", 38, 58, null, [52, 58]);
  placeCluster("bauxite", "pure", 72, 100, null, [88, 88]);
  placeCluster("lithium", "rich", 58, 82, null, [72, 104]);
  placeCluster("lithium", "pure", 92, 124, null, [118, 72]);
  return { clusters, lakes, biomeTable, wobbleA, wobbleB };
}

/** Cavernas layout (112x112, about half the classic area): same seed =
 *  same cave. Guaranteed clusters/pools in distance rings from the cave
 *  spawn — basics, a lava pool, glowing crystals and the underground
 *  river near; quartz/sulfur/bauxite mid; gold/lithium farther;
 *  titanium + obsidian (by the far lava) at the level-5 ring. No oil,
 *  no uranium/ice/exotic: the cave chain ends at level 5. */
function buildCaveLayout(seed: number): SeedLayout {
  const rng = mulberry32(Math.imul(seed, 2246822519) ^ 0xca7e5eed);
  const clusters: SeedCluster[] = [];
  const lakes: SeedLake[] = [];
  const claimed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [
    { x0: CAVE_CLEARING.x0 - 1, y0: CAVE_CLEARING.y0 - 1, x1: CAVE_CLEARING.x1 + 1, y1: CAVE_CLEARING.y1 + 1 },
  ];
  const overlaps = (b: { x0: number; y0: number; x1: number; y1: number }, gap: number) =>
    claimed.some((c) => b.x0 - gap <= c.x1 && b.x1 + gap >= c.x0 && b.y0 - gap <= c.y1 && b.y1 + gap >= c.y0);
  const inBounds = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    b.x0 >= 3 && b.y0 >= 3 && b.x1 <= CAVE_W - 4 && b.y1 <= CAVE_H - 4;
  const placeCluster = (
    kind: Terrain,
    grade: SeedCluster["grade"],
    distMin: number,
    distMax: number,
    angleBias: number | null,
    fallback: [number, number],
  ) => {
    const w = 2 + (rng() < 0.45 ? 1 : 0);
    const h = 2 + (rng() < 0.45 ? 1 : 0);
    for (let attempt = 0; attempt < 220; attempt++) {
      const angle = angleBias !== null ? angleBias + (rng() - 0.5) * 1.5 : rng() * Math.PI * 2;
      const dist = distMin + rng() * (distMax - distMin);
      const x = Math.round(CAVE_SPAWN.x + Math.cos(angle) * dist - w / 2);
      const y = Math.round(CAVE_SPAWN.y + Math.sin(angle) * dist - h / 2);
      const box = { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1 };
      if (!inBounds(box) || overlaps(box, 2)) continue;
      clusters.push({ kind, x, y, w, h, grade });
      claimed.push(box);
      return;
    }
    clusters.push({ kind, x: fallback[0], y: fallback[1], w: 2, h: 2, grade });
    claimed.push({ x0: fallback[0], y0: fallback[1], x1: fallback[0] + 1, y1: fallback[1] + 1 });
  };
  const placePool = (
    kind: SeedLake["kind"],
    grade: SeedLake["grade"],
    distMin: number,
    distMax: number,
    angleBias: number | null,
    radiusMin: number,
    radiusMax: number,
    fallback: [number, number],
  ) => {
    for (let attempt = 0; attempt < 220; attempt++) {
      const rx = radiusMin + rng() * (radiusMax - radiusMin);
      const ry = rx * (0.62 + rng() * 0.3);
      const angle = angleBias !== null ? angleBias + (rng() - 0.5) * 1.5 : rng() * Math.PI * 2;
      const dist = distMin + rng() * (distMax - distMin);
      const cx = CAVE_SPAWN.x + Math.cos(angle) * dist;
      const cy = CAVE_SPAWN.y + Math.sin(angle) * dist;
      const box = { x0: cx - rx * 1.3, y0: cy - ry * 1.3, x1: cx + rx * 1.3, y1: cy + ry * 1.3 };
      if (!inBounds(box) || overlaps(box, 2)) continue;
      lakes.push({ kind, cx, cy, rx, ry, phase: rng() * Math.PI * 2, grade });
      claimed.push(box);
      return;
    }
    lakes.push({ kind, cx: fallback[0], cy: fallback[1], rx: 3.2, ry: 2.3, phase: rng() * Math.PI * 2, grade });
    claimed.push({ x0: fallback[0] - 5, y0: fallback[1] - 4, x1: fallback[0] + 5, y1: fallback[1] + 4 });
  };

  const a0 = rng() * Math.PI * 2;
  // level 1: basics + first lava pool + glowing crystals + river, all near
  placeCluster("ironOre", "normal", 11, 16, a0, [28, 12]);
  placeCluster("copperOre", "normal", 12, 17, a0 + (Math.PI * 2) / 3, [12, 29]);
  placeCluster("coal", "normal", 12, 18, a0 + (Math.PI * 4) / 3, [29, 28]);
  placeCluster("caveCrystal", "normal", 13, 20, a0 + Math.PI / 3, [32, 20]);
  placePool("lava", "normal", 16, 23, a0 + Math.PI, 2.8, 4.0, [40, 16]);
  placePool("water", "normal", 18, 26, a0 + (Math.PI * 5) / 3, 3.0, 4.4, [16, 40]);
  // level 2-3: richer basics, quartz (silicon), sand, sulfur, bauxite
  placeCluster("ironOre", "rich", 24, 38, null, [44, 14]);
  placeCluster("copperOre", "rich", 24, 38, null, [14, 46]);
  placeCluster("coal", "rich", 26, 40, null, [46, 44]);
  placeCluster("caveCrystal", "rich", 26, 42, null, [52, 24]);
  placeCluster("quartz", "rich", 26, 40, null, [38, 34]);
  placeCluster("sandNode", "rich", 28, 44, null, [30, 54]);
  placeCluster("sulfur", "rich", 32, 48, null, [54, 40]);
  placeCluster("bauxite", "rich", 38, 56, null, [60, 58]);
  placePool("lava", "rich", 34, 52, null, 3.0, 4.4, [66, 30]);
  placePool("water", "rich", 40, 60, null, 3.2, 5.0, [36, 70]);
  // level 4: gold + lithium, more crystals/lava to warm the mid factory
  placeCluster("goldOre", "rich", 44, 62, null, [70, 52]);
  placeCluster("lithium", "rich", 50, 68, null, [76, 76]);
  placeCluster("caveCrystal", "pure", 48, 70, null, [84, 36]);
  placePool("lava", "rich", 52, 72, null, 3.0, 4.6, [88, 62]);
  // level 5: titanium + obsidian by the far lava
  placeCluster("titaniumOre", "rich", 58, 80, null, [82, 88]);
  placeCluster("obsidian", "rich", 56, 78, null, [94, 84]);
  placeCluster("titaniumOre", "pure", 78, 98, null, [100, 100]);
  placeCluster("obsidian", "pure", 76, 96, null, [100, 20]);
  placePool("lava", "pure", 70, 92, null, 3.2, 4.8, [96, 96]);
  placePool("water", "pure", 66, 90, null, 3.2, 5.0, [20, 96]);
  // extra crystal clusters + lava pools scattered for light/heat pockets
  for (let i = 0; i < 4; i++) placeCluster("caveCrystal", rng() < 0.4 ? "pure" : "rich", 30, 95, null, [60 + i * 8, 92]);
  for (let i = 0; i < 3; i++) placePool("lava", rng() < 0.4 ? "pure" : "rich", 36, 100, null, 2.6, 4.2, [92, 44 + i * 14]);
  return {
    clusters,
    lakes,
    biomeTable: ["cave"],
    wobbleA: rng() * Math.PI * 2,
    wobbleB: rng() * Math.PI * 2,
  };
}

/** Scattered cave nodes (one 2x2 per 16x16 chunk), rings by distance. */
function caveChunkOre(x: number, y: number): Terrain | null {
  if (x >= CAVE_CLEARING.x0 - 2 && x <= CAVE_CLEARING.x1 + 2 && y >= CAVE_CLEARING.y0 - 2 && y <= CAVE_CLEARING.y1 + 2) return null;
  const cx = Math.floor(x / 16);
  const cy = Math.floor(y / 16);
  const h = hash(cx * 31 + 7 + activeSeed * 101, cy * 17 + 3 - activeSeed * 57);
  if (h < 0.3) return null;
  const ox = cx * 16 + 2 + Math.floor(hash(cx + activeSeed * 13, cy * 3) * 12);
  const oy = cy * 16 + 2 + Math.floor(hash(cx * 3, cy - activeSeed * 29) * 12);
  if (x >= ox && x <= ox + 1 && y >= oy && y <= oy + 1) {
    const dist = Math.hypot(cx * 16 + 8 - CAVE_SPAWN.x, cy * 16 + 8 - CAVE_SPAWN.y);
    const types: Terrain[] = dist < 34
      ? ["ironOre", "copperOre", "coal", "caveCrystal", "ironOre", "coal"]
      : dist < 62
        ? ["ironOre", "copperOre", "coal", "quartz", "caveCrystal", "goldOre"]
        : ["ironOre", "coal", "quartz", "caveCrystal", "titaniumOre", "obsidian"];
    return types[Math.floor(hash(cx * 7 + activeSeed, cy * 11) * types.length) % types.length] ?? "ironOre";
  }
  return null;
}

/** Decorative cave dressing on open floor (render-only, never blocks
 *  building): glowing mushrooms and stalactite shadows, sparse. */
export function caveDecorAt(x: number, y: number): "mushroom" | "stalactite" | null {
  if (activeWorldType !== "cave") return null;
  if (terrainAt(x, y) !== "caveFloor") return null;
  const h = hash(x * 7 + activeSeed * 31, y * 11 - activeSeed * 17);
  if (h > 0.986) return "mushroom";
  if (h < 0.012) return "stalactite";
  return null;
}

function caveTerrainAt(x: number, y: number): Terrain {
  // solid rock border: the cavern is enclosed
  if (x < 2 || y < 2 || x >= CAVE_W - 2 || y >= CAVE_H - 2) return "caveRock";
  const layout = seedLayout();
  for (const c of layout.clusters) {
    if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) return c.kind;
  }
  for (const lake of layout.lakes) {
    if (lakeContains(lake, x, y)) return lake.kind;
  }
  const chunk = caveChunkOre(x, y);
  if (chunk) return chunk;
  // rock pillars: a 2x2-ish block in some 12x12 chunks + rare singles.
  // Never in the clearing; features above already won their cells, and a
  // 2x2 pillar can never enclose a resource or cut the cavern in two.
  const inClearing = x >= CAVE_CLEARING.x0 - 2 && x <= CAVE_CLEARING.x1 + 2 && y >= CAVE_CLEARING.y0 - 2 && y <= CAVE_CLEARING.y1 + 2;
  if (!inClearing) {
    const cx = Math.floor(x / 12);
    const cy = Math.floor(y / 12);
    if (hash(cx * 13 + activeSeed * 7, cy * 19 - activeSeed * 3) > 0.42) {
      const ox = cx * 12 + 2 + Math.floor(hash(cx + activeSeed, cy * 5) * 8);
      const oy = cy * 12 + 2 + Math.floor(hash(cx * 5, cy - activeSeed) * 8);
      if (x >= ox && x <= ox + 1 && y >= oy && y <= oy + 1) return "caveRock";
    }
    if (hash(x * 3 + activeSeed * 41, y * 5 - activeSeed * 23) > 0.994) return "caveRock";
  }
  return "caveFloor";
}

function seedLayout(): SeedLayout {
  if (!layoutCache) {
    layoutCache = activeWorldType === "cave"
      ? buildCaveLayout(activeSeed)
      : buildLayout(activeSeed, activeIce);
  }
  return layoutCache;
}

function lakeContains(lake: SeedLake, x: number, y: number): boolean {
  const dx = (x + 0.5 - lake.cx) / lake.rx;
  const dy = (y + 0.5 - lake.cy) / lake.ry;
  const d2 = dx * dx + dy * dy;
  if (d2 > 1.7) return false;
  const ang = Math.atan2(dy, dx);
  const wobble = 1 + 0.16 * Math.sin(3 * ang + lake.phase) + 0.08 * Math.sin(5 * ang + lake.phase * 2);
  return d2 < wobble * wobble;
}

export function biomeAt(x: number, y: number): BiomeId {
  if (activeWorldType === "cave") return "cave";
  if (activeSeed !== LEGACY_SEED) {
    const layout = seedLayout();
    // the starting region is always calm plain, whatever the seed
    const dSpawn = Math.hypot(x - SPAWN.x, y - SPAWN.y) + Math.sin(x / 7 + layout.wobbleA) * 2;
    if (dSpawn < 25) return "plain";
    // cold country around the ice deposits: snow ground (and frozen
    // lakes) so the far deposits read as a frozen region
    for (const c of layout.clusters) {
      if (c.kind !== "ice") continue;
      if (Math.hypot(x - (c.x + c.w / 2), y - (c.y + c.h / 2)) < 12) return "snow";
    }
    const wx = x + Math.sin(y / 9 + layout.wobbleA) * 6 + Math.sin(y / 23 + layout.wobbleB) * 4;
    const wy = y + Math.cos(x / 11 + layout.wobbleB) * 6 + Math.cos(x / 27 + layout.wobbleA) * 4;
    const sector = Math.max(0, Math.floor(wx / 40)) + Math.max(0, Math.floor(wy / 40)) * 3;
    return layout.biomeTable[sector % layout.biomeTable.length] ?? "plain";
  }
  // original 48x32 region keeps its exact layout (existing factories intact)
  if (x < 48 && y < 32) {
    if (x >= 35) return "desert";
    if (y >= 23) return "snow";
    if (x >= 26 && y <= 11) return "highland";
    return "plain";
  }
  // beyond it, large calm biome sectors (ground colour only, no forest)
  // wobbled sector borders so biomes read as land, not a checkerboard
  const wx = x + Math.sin(y / 9) * 6 + Math.sin(y / 23) * 4;
  const wy = y + Math.cos(x / 11) * 6 + Math.cos(x / 27) * 4;
  const sector = Math.max(0, Math.floor(wx / 40)) + Math.max(0, Math.floor(wy / 40)) * 3;
  const table: BiomeId[] = ["plain", "desert", "highland", "snow", "plain", "highland", "desert", "plain", "snow", "highland", "plain", "desert", "snow", "plain", "highland", "desert"];
  return table[sector % table.length] ?? "plain";
}

const ORE_CELLS: Record<string, Terrain> = {};
const PURE_CELLS = new Set<string>();
const RICH_CELLS = new Set<string>();
function oreCluster(kind: Terrain, cells: Array<[number, number]>, grade: "normal" | "rich" | "pure" = "normal") {
  for (const [x, y] of cells) {
    ORE_CELLS[key(x, y)] = kind;
    if (grade === "pure") PURE_CELLS.add(key(x, y));
    if (grade === "rich") RICH_CELLS.add(key(x, y));
  }
}
// starting area (unchanged from v1 so existing factories keep working)
oreCluster("ironOre", [[3, 6], [4, 6], [3, 7], [4, 7], [5, 7], [20, 12], [21, 12], [20, 13]]);
oreCluster("copperOre", [[18, 4], [19, 4], [18, 5], [19, 5], [7, 14], [8, 14]]);
oreCluster("coal", [[3, 11], [4, 11], [3, 12], [4, 12], [21, 6], [22, 6], [21, 7]]);
// richer nodes further out
oreCluster("ironOre", [[24, 16], [25, 16], [24, 17]], "rich");
oreCluster("copperOre", [[12, 19], [13, 19], [12, 20]], "rich");
oreCluster("coal", [[16, 21], [17, 21]], "rich");
// highland (north-east): rich copper + coal
oreCluster("copperOre", [[29, 3], [30, 3], [29, 4], [30, 4]], "rich");
oreCluster("coal", [[32, 8], [33, 8], [32, 9]], "rich");
oreCluster("ironOre", [[27, 9], [28, 9]], "rich");
// desert (east): pure iron + copper
oreCluster("ironOre", [[39, 6], [40, 6], [39, 7], [40, 7]], "pure");
oreCluster("copperOre", [[43, 14], [44, 14], [43, 15], [44, 15]], "pure");
oreCluster("coal", [[38, 18], [39, 18], [38, 19]], "rich");
// snow (south): pure coal + rich iron/copper
oreCluster("coal", [[6, 27], [7, 27], [6, 28], [7, 28]], "pure");
oreCluster("ironOre", [[20, 27], [21, 27], [20, 28]], "rich");
oreCluster("copperOre", [[28, 29], [29, 29], [28, 30]], "pure");
// new resources just beyond the old map edge, then richer far away
oreCluster("quartz", [[52, 10], [53, 10], [52, 11], [53, 11]], "rich");
oreCluster("goldOre", [[58, 26], [59, 26], [58, 27]], "rich");
oreCluster("oil", [[50, 38], [51, 38], [50, 39], [51, 39]]);
oreCluster("oil", [[86, 18], [87, 18], [86, 19]], "pure");
oreCluster("quartz", [[96, 70], [97, 70], [96, 71], [97, 71]], "pure");
oreCluster("goldOre", [[120, 40], [121, 40], [120, 41]], "pure");
oreCluster("oil", [[130, 110], [131, 110], [130, 111], [131, 111]], "pure");
// water wells: one near the base (energy N1 from the start) and more far away
oreCluster("waterWell", [[13, 17], [14, 17], [13, 18], [14, 18]]);
oreCluster("waterWell", [[30, 20], [31, 20]], "rich");
oreCluster("waterWell", [[64, 44], [65, 44], [64, 45]], "rich");
oreCluster("waterWell", [[105, 95], [106, 95], [105, 96]], "pure");
// N5: titânio longe (sul/leste) e urânio raro bem longe
oreCluster("titaniumOre", [[66, 84], [67, 84], [66, 85], [67, 85]], "rich");
oreCluster("titaniumOre", [[110, 130], [111, 130], [110, 131]], "pure");
oreCluster("titaniumOre", [[36, 104], [37, 104], [36, 105]], "rich");
oreCluster("uraniumOre", [[18, 128], [19, 128], [18, 129]], "rich");
oreCluster("uraniumOre", [[132, 96], [133, 96], [132, 97]], "pure");
// N6: cristais de energia em regiões frias/pedregosas, longe da base
oreCluster("energyCrystal", [[90, 140], [91, 140], [90, 141]], "rich");
oreCluster("energyCrystal", [[140, 60], [141, 60], [140, 61]], "pure");
oreCluster("energyCrystal", [[60, 132], [61, 132]], "rich");
// N7: matéria exótica raríssima, só nos cantos do mundo
oreCluster("exoticMatter", [[4, 152], [5, 152], [4, 153]], "pure");
oreCluster("exoticMatter", [[152, 4], [153, 4], [152, 5]], "pure");
oreCluster("exoticMatter", [[152, 152], [153, 152], [152, 153]], "pure");
oreCluster("exoticMatter", [[154, 80], [155, 80]], "pure");
// areia (N3) no deserto e longe; enxofre (N3) a caminho do petróleo e longe
oreCluster("sandNode", [[45, 4], [46, 4], [45, 5]], "rich");
oreCluster("sandNode", [[72, 34], [73, 34], [72, 35]], "rich");
oreCluster("sandNode", [[124, 84], [125, 84], [124, 85]], "pure");
oreCluster("sulfur", [[44, 24], [45, 24], [44, 25]], "rich");
oreCluster("sulfur", [[55, 44], [56, 44], [55, 45]], "rich");
oreCluster("sulfur", [[104, 52], [105, 52], [104, 53]], "pure");
// balanceamento no mapa clássico: depósitos novos longe da base, sem
// tocar em nenhum cluster antigo
oreCluster("quartz", [[36, 36], [37, 36], [36, 37]], "rich");
oreCluster("bauxite", [[48, 58], [49, 58], [48, 59]], "rich");
oreCluster("bauxite", [[88, 88], [89, 88], [88, 89]], "pure");
oreCluster("lithium", [[72, 104], [73, 104], [72, 105]], "rich");
oreCluster("lithium", [[118, 72], [119, 72], [118, 73]], "pure");

const PROC_TYPES: Terrain[] = ["ironOre", "copperOre", "coal", "ironOre", "copperOre", "quartz", "goldOre", "oil", "waterWell", "coal", "titaniumOre", "energyCrystal"];
/** Procedural node clusters in the expanded world (one 2x2 per 20x20 chunk,
 *  deterministic from coordinates — zero storage, zero load cost). */
function proceduralOre(x: number, y: number): Terrain | null {
  if (x < 48 && y < 32) return null;
  const cx = Math.floor(x / 20);
  const cy = Math.floor(y / 20);
  const h = hash(cx * 31 + 7, cy * 17 + 3);
  if (h < 0.22) return null; // some chunks are open building land
  const ox = cx * 20 + 2 + Math.floor(hash(cx, cy * 3) * 15);
  const oy = cy * 20 + 2 + Math.floor(hash(cx * 3, cy) * 15);
  if (x >= ox && x <= ox + 1 && y >= oy && y <= oy + 1) {
    return PROC_TYPES[Math.floor(hash(cx * 7, cy * 11) * PROC_TYPES.length) % PROC_TYPES.length] ?? "ironOre";
  }
  return null;
}

/** Scattered-node types allowed per distance ring from spawn, so a
 *  high-level resource never turns up next to the starting clearing. */
function seededChunkTypes(dist: number): Terrain[] {
  if (dist < 32) return ["ironOre", "copperOre", "coal", "ironOre", "copperOre", "coal"];
  if (dist < 58) return ["ironOre", "copperOre", "coal", "quartz", "goldOre", "ironOre", "coal", "quartz"];
  if (dist < 88) return ["ironOre", "copperOre", "coal", "quartz", "goldOre", "titaniumOre", "coal", "quartz"];
  return ["ironOre", "copperOre", "coal", "quartz", "goldOre", "titaniumOre", "energyCrystal", "coal", "titaniumOre", "energyCrystal"];
}
/** Scattered ore nodes in a seeded world: same one-cluster-per-chunk idea
 *  as the classic expanded map, but the chunk hashes carry the seed, so
 *  every world scatters differently. Water/oil come from lakes, not wells. */
function seededChunkOre(x: number, y: number): Terrain | null {
  if (x >= CLEARING.x0 - 2 && x <= CLEARING.x1 + 2 && y >= CLEARING.y0 - 2 && y <= CLEARING.y1 + 2) return null;
  const cx = Math.floor(x / 20);
  const cy = Math.floor(y / 20);
  const h = hash(cx * 31 + 7 + activeSeed * 101, cy * 17 + 3 - activeSeed * 57);
  if (h < 0.22) return null;
  const ox = cx * 20 + 2 + Math.floor(hash(cx + activeSeed * 13, cy * 3) * 15);
  const oy = cy * 20 + 2 + Math.floor(hash(cx * 3, cy - activeSeed * 29) * 15);
  if (x >= ox && x <= ox + 1 && y >= oy && y <= oy + 1) {
    const types = seededChunkTypes(Math.hypot(cx * 20 + 10 - SPAWN.x, cy * 20 + 10 - SPAWN.y));
    return types[Math.floor(hash(cx * 7 + activeSeed, cy * 11) * types.length) % types.length] ?? "ironOre";
  }
  return null;
}

function seededTerrainAt(x: number, y: number): Terrain {
  const layout = seedLayout();
  for (const c of layout.clusters) {
    if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) return c.kind;
  }
  for (const lake of layout.lakes) {
    if (lakeContains(lake, x, y)) return lake.kind;
  }
  const chunk = seededChunkOre(x, y);
  if (chunk) return chunk;
  const biome = biomeAt(x, y);
  const h = hash(x + activeSeed * 131, y - activeSeed * 17);
  const h2 = hash(x * 3 + 11 + activeSeed * 71, y * 3 + 7 - activeSeed * 37);
  if (biome === "desert") return h2 > 0.94 ? "stone" : "sand";
  if (biome === "snow") return h2 > 0.95 ? "stone" : "snow";
  if (biome === "highland") return h2 < 0.25 ? "stone" : "rock";
  // plain: sparse decorative trees away from the starting clearing
  const inClearing = x >= CLEARING.x0 && x <= CLEARING.x1 && y >= CLEARING.y0 && y <= CLEARING.y1;
  if (!inClearing && h > 0.986) return "tree";
  if (h2 > 0.97) return "stone";
  if (h2 < 0.03) return "dirt";
  return "grass";
}

/** Mining speed multiplier of a node: pure nodes far away pay the trip. */
export function nodePurity(x: number, y: number): number {
  if (activeSeed !== LEGACY_SEED) {
    const layout = seedLayout();
    for (const c of layout.clusters) {
      if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) {
        return c.grade === "pure" ? 2 : c.grade === "rich" ? 1.5 : 1;
      }
    }
    for (const lake of layout.lakes) {
      if (lakeContains(lake, x, y)) return lake.grade === "pure" ? 2 : lake.grade === "rich" ? 1.5 : 1;
    }
  }
  if (PURE_CELLS.has(key(x, y))) return 2;
  if (RICH_CELLS.has(key(x, y))) return 1.5;
  const dist = Math.hypot(x - 8, y - 8);
  if (dist > 95) return 2;
  if (dist > 58) return 1.5;
  return 1;
}
export function nodeGradeLabel(x: number, y: number): string {
  const p = nodePurity(x, y);
  return p >= 2 ? "nó puro (2× rápido)" : p > 1 ? "nó rico (1,5× rápido)" : "nó comum";
}

function hash(x: number, y: number): number {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
export { hash };

function isPond(x: number, y: number): boolean {
  // small decorative pond on the snow/desert border — flat colour, no cost
  const dx = (x - 33) / 3.2;
  const dy = (y - 25) / 2.1;
  return dx * dx + dy * dy < 1;
}

export function terrainAt(x: number, y: number): Terrain {
  if (activeWorldType === "cave") return caveTerrainAt(x, y);
  if (activeSeed !== LEGACY_SEED) return seededTerrainAt(x, y);
  const ore = ORE_CELLS[key(x, y)] ?? proceduralOre(x, y);
  if (ore) return ore;
  if (isPond(x, y)) return "water";
  const biome = biomeAt(x, y);
  const h = hash(x, y);
  const h2 = hash(x * 3 + 11, y * 3 + 7);
  if (biome === "desert") return h2 > 0.94 ? "stone" : "sand";
  if (biome === "snow") return h2 > 0.95 ? "stone" : "snow";
  if (biome === "highland") return h2 < 0.25 ? "stone" : "rock";
  // plain: keep the starting clearing mostly open, trees only sparse decor
  // in the original region; the expanded world has no trees at all (light)
  if (x >= 48 || y >= 32) return h2 > 0.97 ? "stone" : h2 < 0.03 ? "dirt" : "grass";
  const inClearing = x >= 2 && x <= 15 && y >= 4 && y <= 13;
  const inStartLine = x >= 2 && x <= 15 && y >= 5 && y <= 10;
  if (!inStartLine && h > (inClearing ? 0.97 : 0.93)) return "tree";
  if (h2 > 0.965) return "stone";
  if (h2 < 0.035) return "dirt";
  return "grass";
}

export function oreAt(x: number, y: number): ItemId | null {
  const t = terrainAt(x, y);
  if (t === "sandNode") return "sand";
  if (
    t === "ironOre" || t === "copperOre" || t === "coal" || t === "quartz" || t === "goldOre" ||
    t === "titaniumOre" || t === "uraniumOre" || t === "energyCrystal" || t === "ice" || t === "exoticMatter" ||
    t === "sulfur" || t === "bauxite" || t === "lithium" ||
    t === "caveCrystal" || t === "obsidian"
  ) return t;
  return null;
}
/** Research needed to mine a node, or null for the starting ores. */
export function mineGate(item: ItemId): string | null {
  if (item === "quartz") return "silicon";
  if (item === "bauxite") return "aluminum";
  if (item === "lithium") return "lithium";
  if (item === "goldOre") return "minerals";
  if (item === "titaniumOre") return "titanium";
  if (item === "uraniumOre") return "nuclear";
  if (item === "ice") return "iceCooling";
  if (item === "energyCrystal") return "fusion";
  if (item === "exoticMatter") return "exotic";
  if (item === "sand") return "glass";
  if (item === "sulfur") return "chemistry";
  if (item === "obsidian") return "advancedMaterials";
  return null;
}
export function isOilAt(x: number, y: number): boolean {
  const t = terrainAt(x, y);
  return t === "oil" || t === "oilLake";
}
export function isWaterWellAt(x: number, y: number): boolean {
  return terrainAt(x, y) === "waterWell";
}
/** A cell that is itself a fluid source (lake/well), for tap info. */
export function isWaterSourceAt(x: number, y: number): boolean {
  const t = terrainAt(x, y);
  return t === "water" || t === "waterWell";
}
export function isLavaAt(x: number, y: number): boolean {
  return terrainAt(x, y) === "lava";
}
/** Where a lava generator may sit: inside a lava pool or on its shore. */
export function canGenerateLavaAt(x: number, y: number): boolean {
  return terrainAt(x, y) === "lava" || adjacentToTerrain(x, y, "lava");
}

function adjacentToTerrain(x: number, y: number, kind: Terrain): boolean {
  return (
    terrainAt(x + 1, y) === kind || terrainAt(x - 1, y) === kind ||
    terrainAt(x, y + 1) === kind || terrainAt(x, y - 1) === kind
  );
}
/** Where a water pump may sit: on a classic blue well, inside a lake, or
 *  on its shore (the pretty spot — intake pipe reaches into the water). */
export function canPumpWaterAt(x: number, y: number): boolean {
  const t = terrainAt(x, y);
  return t === "waterWell" || t === "water" || adjacentToTerrain(x, y, "water");
}
/** Where an oil extractor may sit: on a classic black well, inside an oil
 *  lake, or on its shore. */
export function canExtractOilAt(x: number, y: number): boolean {
  const t = terrainAt(x, y);
  return t === "oil" || t === "oilLake" || adjacentToTerrain(x, y, "oilLake");
}
/** A hydro/oil generator drinking straight from its source: inside or on
 *  the shore of its lake, or on/beside its classic well. Standing there
 *  it generates on its own — pipes are only for building far from the
 *  water/oil (pump/extractor + tank). */
/** An extractor/pump standing on its real source (lake, shore or
 *  classic well). Off the source it captures nothing. */
export function extractorAtSource(b: Building): boolean {
  if (b.kind === "waterPump") return canPumpWaterAt(b.x, b.y);
  if (b.kind === "extractor") return canExtractOilAt(b.x, b.y);
  return false;
}
export function fluidGeneratorAtSource(b: Building): boolean {
  if (b.kind === "hydroGenerator")
    return canPumpWaterAt(b.x, b.y) || adjacentToTerrain(b.x, b.y, "waterWell");
  if (b.kind === "oilGenerator")
    return canExtractOilAt(b.x, b.y) || adjacentToTerrain(b.x, b.y, "oil");
  if (b.kind === "lavaGenerator") return canGenerateLavaAt(b.x, b.y);
  return false;
}
/** Direction from a shore building toward its lake (for the intake pipe),
 *  or null when it has no lake neighbour. A lake cell already occupied by
 *  another building/pipe never counts: each pump/extractor/generator
 *  drinks from the lake itself, never through its neighbour — two pumps
 *  side by side in the water must not draw (or read as) a pipe joining
 *  one to the other, so the intake aims at a free lake cell instead. */
export function lakeDirAt(
  x: number,
  y: number,
  kind: "water" | "oilLake" | "lava",
  occupied?: (x: number, y: number) => boolean,
): Dir | null {
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIR_VEC[d] ?? [0, 0];
    if (terrainAt(x + dx, y + dy) !== kind) continue;
    if (occupied?.(x + dx, y + dy)) continue;
    return d as Dir;
  }
  return null;
}
/** Pumping speed grade of the source a pump/extractor is attached to:
 *  its own cell, or the lake cell it stands beside on the shore. */
export function fluidSourcePurity(x: number, y: number, fluid: "water" | "oil"): number {
  const isSource = (cx: number, cy: number) =>
    fluid === "water" ? isWaterSourceAt(cx, cy) : isOilAt(cx, cy);
  let best = isSource(x, y) ? nodePurity(x, y) : 0;
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIR_VEC[d] ?? [0, 0];
    if (isSource(x + dx, y + dy)) best = Math.max(best, nodePurity(x + dx, y + dy));
  }
  return best > 0 ? best : nodePurity(x, y);
}

// ---------- day / night ----------

/** 0 = full day, up to ~0.48 = deepest night (never too dark to build). */
export function darknessAt(dayTime: number): number {
  const sun = Math.sin((dayTime - 0.25) * Math.PI * 2);
  return Math.min(0.48, Math.max(0, -sun) * 0.62);
}
export function isNight(dayTime: number): boolean {
  return darknessAt(dayTime) > 0.12;
}

// ---------- Cavernas: medidor de calor ----------
// Every production machine in the cave reads the heat around it: lava
// pools are the strong source, glowing crystal clusters a gentler one.
// Heat 0-100 (20 = cold cave air far from any source). Speed factor:
// 20 -> 0.80x (fria), 35 -> 0.92x, 45 -> 1.00x (morna, neutral),
// 65 -> 1.15x, 85 -> 1.28x, 100 -> 1.35x (muito quente, hugging lava).
// No abrupt punishment: cold only slows a little, warmth rewards
// building near lava/crystals. Classic worlds are always neutral.
export interface HeatInfo {
  /** 0..100 */
  heat: number;
  /** production speed multiplier from heat */
  factor: number;
  label: string;
}
export function heatFactorFor(heat: number): number {
  const pts: Array<[number, number]> = [
    [20, 0.8], [35, 0.92], [45, 1], [65, 1.15], [85, 1.28], [100, 1.35],
  ];
  if (heat <= 20) return 0.8;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i] ?? [100, 1.35];
    if (heat <= x1) {
      const [x0, y0] = pts[i - 1] ?? [20, 0.8];
      return y0 + ((heat - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 1.35;
}
export function heatLabelFor(heat: number): string {
  return heat >= 85 ? "muito quente"
    : heat >= 65 ? "aquecida"
    : heat >= 45 ? "morna"
    : heat >= 35 ? "fresca"
    : "fria";
}
/** Heat at a cell (cached per world; terrain never changes). */
export function heatAt(x: number, y: number): HeatInfo {
  if (activeWorldType !== "cave") return { heat: 45, factor: 1, label: "morna" };
  const cacheKey = y * 256 + x;
  let heat = heatCache.get(cacheKey);
  if (heat === undefined) {
    heat = 20;
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const t = terrainAt(x + dx, y + dy);
        if (t !== "lava" && t !== "caveCrystal") continue;
        const d = Math.hypot(dx, dy);
        const h = t === "lava"
          ? (d <= 1.5 ? 100 : Math.max(20, 100 - (d - 1.5) * 11))
          : (d <= 1.5 ? 72 : Math.max(20, 72 - (d - 1.5) * 9));
        if (h > heat) heat = h;
      }
    }
    heatCache.set(cacheKey, heat);
  }
  return { heat, factor: heatFactorFor(heat), label: heatLabelFor(heat) };
}
/** Heat a building works at (its centre cell). */
export function buildingHeat(s: GameState, b: Building): HeatInfo {
  setActiveWorld(s);
  const c = buildingCenter(b);
  return heatAt(Math.floor(c.x), Math.floor(c.y));
}
/** Kinds whose production speed follows the heat meter in the cave. */
export function heatAffects(kind: BuildingKind): boolean {
  return [
    "miner", "furnace", "constructor", "crusher", "refinery", "arcFurnace",
    "assembler", "extractor", "waterPump",
  ].includes(kind);
}

// ---------- recipes ----------
// Pacing (Richard: progression was far too fast): every item has its own
// production time, and times grow with the item's progression level —
// level 1 staples stay snappy (4-5s), level 2 takes 5-14s, level 3
// 8-13s, level 4 9-20s, level 5 9-30s, level 6 15-50s and the level 7
// finale 45s (antimatter) / 90s (factory core). Batch recipes (screws
// ×4, wire ×2…) keep their batches, so per-unit time still reads fair,
// and parallel machines / N2 upgrades are how a factory scales — a
// relaxing climb, never a wall. Mining slows the same way by node
// level (minerIntervalFor below).

export interface Recipe {
  /** stable variant id when two recipes share an output; default = out */
  id?: string;
  out: ItemId;
  inputs: Cost;
  n: number;
  time: number;
  /** demand override while this recipe is selected/crafting */
  powerMw?: number;
  /** biome-exclusive recipe; absent = both worlds */
  world?: WorldType;
}
export function recipesForWorld<T extends { world?: WorldType }>(recipes: T[], type: WorldType): T[] {
  return recipes.filter((r) => !r.world || r.world === type);
}

export const FURNACE_RECIPES: Recipe[] = [
  { id: "ironIngotOre", out: "ironIngot", inputs: { ironOre: 1 }, n: 1, time: 3 },
  { out: "copperIngot", inputs: { copperOre: 1 }, n: 1, time: 3 },
  { out: "goldIngot", inputs: { goldOre: 1 }, n: 1, time: 3 },
  { out: "titaniumIngot", inputs: { titaniumOre: 1 }, n: 1, time: 3 },
  { out: "aluminumIngot", inputs: { bauxite: 1 }, n: 1, time: 3 },
  { out: "silicon", inputs: { quartz: 2 }, n: 1, time: 4 },
  { id: "ironIngotPowder", out: "ironIngot", inputs: { orePowder: 1 }, n: 1, time: 2 },
  { out: "glass", inputs: { sand: 2 }, n: 1, time: 6 },
  { id: "temperedGlassObsidian", out: "temperedGlass", inputs: { obsidian: 2 }, n: 1, time: 5, world: "cave" },
];

/** Triturador (N2): 1 minério de ferro → 2 pós. */
export const CRUSHER_RECIPES: Recipe[] = [
  { out: "orePowder", inputs: { ironOre: 1 }, n: 2, time: 2 },
  { out: "sand", inputs: { quartz: 1 }, n: 2, time: 4 },
];

/** Fornalha de arco (N4): aço de lingotes; vidro temperado de silício. */
export const ARC_FURNACE_RECIPES: Recipe[] = [
  { out: "steel", inputs: { ironIngot: 3, coal: 1 }, n: 2, time: 6 },
  { out: "temperedGlass", inputs: { silicon: 2 }, n: 1, time: 5, world: "classic" },
];

/** Refinery recipes. `oil` is the fluid amount (oil, or water for acid);
 *  plastic also drops sulfur as a byproduct on the output belt. */
export interface RefineryRecipe {
  out: ItemId;
  oil: number;
  fluid: "oil" | "water";
  inputs?: Cost;
  byproduct?: ItemId;
  byproductN?: number;
  n: number;
  time: number;
  world?: WorldType;
}
export const REFINERY_RECIPES: RefineryRecipe[] = [
  { out: "plastic", oil: 2, fluid: "oil", byproduct: "sulfur", byproductN: 1, n: 1, time: 6, world: "classic" },
  { out: "rubber", oil: 2, fluid: "oil", n: 1, time: 6, world: "classic" },
  { out: "fuel", oil: 3, fluid: "oil", n: 2, time: 8, world: "classic" },
  { out: "polymer", oil: 3, fluid: "oil", n: 1, time: 7, world: "classic" },
  { out: "acid", oil: 4, fluid: "water", inputs: { sulfur: 2 }, n: 2, time: 8 },
];
export function refineryRecipeText(r: RefineryRecipe): string {
  const fluid = `${r.oil} ${r.fluid === "water" ? "água" : "petróleo"}`;
  const items = r.inputs
    ? " + " + Object.entries(r.inputs).map(([k, v]) => `${v} ${ITEM_SHORT[k as ItemId]}`).join(" + ")
    : "";
  const by = r.byproduct ? ` + ${r.byproductN ?? 1} ${ITEM_SHORT[r.byproduct]}` : "";
  return `${fluid}${items} → ${r.n} ${ITEM_SHORT[r.out]}${by} · ${r.time}s`;
}

export const CONSTRUCTOR_RECIPES: Recipe[] = [
  { out: "ironPlate", inputs: { ironIngot: 1 }, n: 1, time: 2 },
  { out: "copperWire", inputs: { copperIngot: 1 }, n: 2, time: 2 },
  { out: "screw", inputs: { ironPlate: 1 }, n: 4, time: 2 },
  { out: "gear", inputs: { ironPlate: 2 }, n: 1, time: 2 },
  { out: "reinforcedPlate", inputs: { ironPlate: 2, screw: 6 }, n: 1, time: 4 },
  { out: "cable", inputs: { copperWire: 2, rubber: 1 }, n: 1, time: 3 },
  { out: "electricMotor", inputs: { copperWire: 2, gear: 2, cable: 1 }, n: 1, time: 5 },
  { out: "circuit", inputs: { ironPlate: 2, copperWire: 4, plastic: 1, silicon: 1 }, n: 1, time: 5 },
  { out: "modularFrame", inputs: { reinforcedPlate: 1, cable: 2 }, n: 1, time: 8 },
  { out: "crystal", inputs: { quartz: 2 }, n: 1, time: 6 },
  { out: "advancedCircuit", inputs: { circuit: 1, crystal: 1, goldIngot: 1 }, n: 1, time: 10 },
  { out: "solidFuel", inputs: { coal: 2 }, n: 1, time: 4 },
  { out: "industrialFabric", inputs: { polymer: 1, rubber: 1 }, n: 2, time: 6 },
  { out: "quartzLens", inputs: { quartz: 2, glass: 1 }, n: 1, time: 8 },
  { out: "magnet", inputs: { steel: 1, copperWire: 2 }, n: 1, time: 8 },
  { out: "titaniumScrew", inputs: { titaniumIngot: 1 }, n: 4, time: 5 },
  { out: "moduleEfficiency", inputs: { circuit: 2, silicon: 2, aluminumIngot: 1 }, n: 1, time: 10 },
  { out: "moduleOverclock", inputs: { electricMotor: 1, advancedCircuit: 1, magnet: 1 }, n: 1, time: 10 },
  // Cavernas: resina de cristal substitui o petróleo (sem óleo na caverna)
  { id: "plasticCave", out: "plastic", inputs: { caveCrystal: 1, coal: 1 }, n: 1, time: 6, world: "cave" },
  { id: "rubberCave", out: "rubber", inputs: { caveCrystal: 2 }, n: 1, time: 6, world: "cave" },
  { id: "polymerCave", out: "polymer", inputs: { caveCrystal: 1, plastic: 1 }, n: 1, time: 7, world: "cave" },
];

/** Montadora (N5+), incluindo reprocessamento de resíduo (120 MW). */
export const ASSEMBLER_RECIPES: Recipe[] = [
  { out: "microprocessor", inputs: { circuit: 1, silicon: 2, goldIngot: 1 }, n: 1, time: 6 },
  { out: "uraniumCell", inputs: { uraniumOre: 1, steel: 1, circuit: 1 }, n: 1, time: 10, world: "classic" },
  { out: "battery", inputs: { lithium: 1, aluminumIngot: 1, cable: 1 }, n: 1, time: 6 },
  { out: "compositeArmor", inputs: { titaniumIngot: 1, steel: 1, temperedGlass: 1, plastic: 1 }, n: 1, time: 8, world: "classic" },
  { out: "quantumComputer", inputs: { microprocessor: 2, titaniumAlloy: 1, battery: 2 }, n: 1, time: 15, world: "classic" },
  { out: "titaniumAlloy", inputs: { titaniumIngot: 2, aluminumIngot: 1, coal: 1 }, n: 1, time: 15 },
  { out: "carbonFiber", inputs: { plastic: 2, coal: 2 }, n: 1, time: 12 },
  { out: "memoryChip", inputs: { advancedCircuit: 1, polymer: 1, quartzLens: 1 }, n: 1, time: 18, world: "classic" },
  { out: "steelStructure", inputs: { steel: 2, titaniumScrew: 4, temperedGlass: 2 }, n: 1, time: 20, world: "classic" },
  { out: "reprocessedIsotope", inputs: { nuclearWaste: 2, acid: 2, steel: 1 }, n: 1, time: 20, powerMw: REPROCESSING_MW, world: "classic" },
  { out: "thermalCore", inputs: { titaniumAlloy: 2, caveCrystal: 6, obsidian: 4, battery: 2 }, n: 1, time: 20, world: "cave" },
];

/** Acelerador (N7): antimatéria e matéria exótica sintética do isótopo. */
export const ACCELERATOR_RECIPES: Recipe[] = [
  { out: "antimatterCell", inputs: { exoticMatter: 2, energyCrystal: 2, quartzLens: 1 }, n: 1, time: ACCELERATOR_TIME },
  { out: "exoticMatter", inputs: { reprocessedIsotope: 2, energyCrystal: 1, acid: 1 }, n: 1, time: 20 },
];

/** Montadora avançada (N7): o Núcleo da Fábrica. */
export const ADVANCED_RECIPES: Recipe[] = [
  { out: "factoryCore", inputs: { quantumComputer: 2, modularFrame: 2, compositeArmor: 1, antimatterCell: 1 }, n: 1, time: 30 },
];

/** Research that unlocks a recipe in the UI (already-set recipes keep working). */
export const RECIPE_GATE: Partial<Record<ItemId, string>> = {
  silicon: "silicon",
  aluminumIngot: "aluminum",
  electricMotor: "oil",
  cable: "oil",
  modularFrame: "oil",
  crystal: "electronics",
  circuit: "electronics",
  advancedCircuit: "advancedElectronics",
  titaniumAlloy: "titanium",
  microprocessor: "titanium",
  uraniumCell: "nuclear",
  battery: "lithium",
  compositeArmor: "fusion",
  quantumComputer: "fusion",
  antimatterCell: "exotic",
  exoticMatter: "exotic",
  factoryCore: "exotic",
  orePowder: "crushing",
  solidFuel: "crushing",
  sand: "silicon",
  glass: "glass",
  polymer: "polymer",
  industrialFabric: "polymer",
  steel: "steel",
  temperedGlass: "fusion",
  acid: "chemistry",
  quartzLens: "optics",
  magnet: "steel",
  titaniumScrew: "advancedMaterials",
  carbonFiber: "advancedMaterials",
  memoryChip: "fusion",
  steelStructure: "advancedMaterials",
  moduleOverclock: "modules",
  moduleEfficiency: "modules",
  reprocessedIsotope: "reprocessing",
  thermalCore: "caveCore",
};
/** Recipe gate in a given world (cave resin replaces oil gates). */
export function recipeGateFor(type: WorldType, item: ItemId): string | null {
  if (type === "cave") {
    if (item === "plastic" || item === "rubber" || item === "polymer" ||
        item === "cable" || item === "electricMotor" || item === "modularFrame") return "caveResin";
    if (item === "temperedGlass") return "advancedMaterials";
  }
  return RECIPE_GATE[item] ?? null;
}
/** Reinforced plate is a level-1 constructor recipe: mission 8 asks
 *  for it before any level-up, so it must never sit behind a level
 *  gate (it did once — the recipe vanished from the panel and the
 *  mission could not be completed). No constructor recipe is
 *  level-gated; later ones gate on research (RECIPE_GATE). */

export function recipeText(r: Recipe): string {
  const ins = Object.entries(r.inputs)
    .map(([k, v]) => `${v} ${ITEM_SHORT[k as ItemId]}`)
    .join(" + ");
  return `${ins} → ${r.n > 1 ? `${r.n} ` : ""}${ITEM_SHORT[r.out]} · ${r.time}s${r.powerMw ? ` · ${r.powerMw} MW` : ""}`;
}

/** Seconds per item a miner needs on a node, by the resource's level:
 *  common level-1 ores stay at 2s; rarer, higher-level nodes take
 *  longer per piece (areia/enxofre 3,2s, quartzo/ouro 4s, titânio/
 *  urânio/gelo 5s, cristal de energia 6,2s, matéria exótica 7,6s) —
 *  before node purity and the miner's own N1/N2/N3 speed. */
export const MINER_INTERVAL_BY_LEVEL = [2, 2.6, 3.2, 4, 5, 6.2, 7.6];
export function minerIntervalFor(resource: ItemId | null): number {
  if (!resource) return MINER_INTERVAL_BY_LEVEL[0] ?? 2;
  const level = Math.min(7, Math.max(1, ITEM_LEVEL[resource] ?? 1));
  return MINER_INTERVAL_BY_LEVEL[level - 1] ?? 2;
}

// ---------- research tree ----------
// Everything the player already uses stays unlocked; research only opens the
// new systems. Costs are paid from inventory + chests, like building.

export interface ResearchDef {
  id: string;
  name: string;
  desc: string;
  cost: Cost;
  requires: string | null;
  /** progression level (1..7) this research belongs to */
  level: number;
}
export const RESEARCH: ResearchDef[] = [
  { id: "water", level: 1, name: "Energia a água (N1)", desc: "Gerador a água de 15 MW na margem ou dentro do lago azul (ou no poço de água), gerando direto da água e ligado por cabo a um poste perto das máquinas; longe da água, bomba d'água + canos levam até ele. O primeiro degrau da escada: água 15 → carvão 30 (nível 2) → óleo 50 → combustível 90 → nuclear 250 → fusão 600 → vazio 1.500.", cost: { ironPlate: 10 }, requires: null },
  { id: "decor", level: 1, name: "Decoração", desc: "Piso de fábrica, cerca e placa para deixar a base bonita. O poste de luz vem com o vidro, no nível 3.", cost: { ironPlate: 10 }, requires: null },
  { id: "crushing", level: 2, name: "Trituração e pó de minério", desc: "Triturador: 1 minério de ferro vira 2 pós em 2s, e cada pó vira 1 lingote na fornalha em 2s. Também libera o combustível sólido (2 carvões prensados valem por 3 no gerador).", cost: { ironPlate: 20, copperWire: 10, gear: 4 }, requires: null },
  { id: "silicon", level: 2, name: "Quartzo e silício", desc: "Minerar quartzo nos nós claros a uma viagem curta da base e fundir 2 quartzos em 1 silício na fornalha (4s). Silício entra no circuito básico, no painel solar, nas baterias e nos módulos.", cost: { gear: 4, copperWire: 10 }, requires: null },
  { id: "drone", level: 2, name: "Drone de carga", desc: "Estações de drone em pares nomeáveis (A com A, B com B) levam até 10 itens voando entre as parceiras — longe sem esteira infinita.", cost: { ironPlate: 40, copperWire: 20 }, requires: null },
  { id: "oil", level: 3, name: "Petróleo e canos", desc: "Extrator na margem de um lago de petróleo, refinaria (2 petróleo → plástico + enxofre de subproduto, 2 → borracha, 3 → 2 combustíveis) e gerador a óleo de 50 MW (N3). Borracha libera cabo isolado, motor elétrico e estrutura modular.", cost: { ironPlate: 30, copperWire: 30, gear: 6 }, requires: null },
  { id: "bigStorage", level: 3, name: "Armazenamento grande", desc: "Silo grande 2×2 (5.000 itens, devolve pela seta de saída) e tanque grande 2×2 (2.000 de água ou petróleo). Para a fábrica crescer sem baú espalhado por todo lado.", cost: { ironPlate: 60, copperWire: 30 }, requires: null },
  { id: "electronics", level: 3, name: "Eletrônica", desc: "Circuito básico na construtora (2 placas + 4 fios + plástico + silício, 5s) e cristal de quartzo.", cost: { plastic: 6, copperWire: 10, silicon: 4 }, requires: "oil" },
  { id: "aluminum", level: 3, name: "Bauxita e alumínio", desc: "Minerar bauxita (depósitos avermelhados, nível 3–4) e fundir em alumínio na fornalha (3s). Alumínio leve entra na esteira N3/N4, no drone rápido, na liga de titânio, na bateria e nas baterias N2/N3.", cost: { circuit: 4, plastic: 6 }, requires: "electronics" },
  { id: "glass", level: 3, name: "Areia e vidro", desc: "Minerar areia nos depósitos claros e fundir vidro na fornalha (2 areias → 1 vidro). Vidro entra no painel solar e no poste de luz; vidro temperado sai do silício na fornalha de arco (nível 6).", cost: { ironPlate: 20, copperWire: 10 }, requires: "electronics" },
  { id: "polymer", level: 3, name: "Polímero e tecido industrial", desc: "Refinaria também faz polímero (3 petróleo → 1), e a construtora tece tecido industrial (polímero + borracha). Tecido reforça a esteira nível 4.", cost: { plastic: 10, copperWire: 10 }, requires: "oil" },
  { id: "solar", level: 3, name: "Energia solar", desc: "Painel solar (placa + fio + circuito + vidro): até 25 MW no pico do meio-dia, caindo no entardecer e zero à noite (chuva reduz um pouco). Sem combustível — ligue por cabo num poste. De dia ele sobra; a bateria do nível 4 guarda para a noite.", cost: { plastic: 10, copperWire: 20 }, requires: "glass" },
  { id: "minerals", level: 4, name: "Ouro", desc: "Minerar ouro nos nós dourados longe da base e fundir lingotes. Ouro entra no circuito avançado e no microprocessador. (Quartzo e silício liberam antes, no nível 2.)", cost: { ironPlate: 20, copperWire: 10 }, requires: null },
  { id: "steel", level: 4, name: "Aço e fornalha de arco", desc: "Fornalha de arco (22 MW): 3 lingotes de ferro + 1 carvão viram 2 aços em 6s. Aço entra no ímã, na célula de urânio, na blindagem composta e no reprocessamento. No nível 6 a mesma fornalha faz vidro temperado do silício.", cost: { modularFrame: 2, circuit: 4 }, requires: "crushing" },
  { id: "chemistry", level: 3, name: "Enxofre e ácido sulfúrico", desc: "Minerar enxofre nos depósitos amarelos (ou receber enxofre como subproduto do plástico) e fazer ácido na refinaria: 2 enxofres + 4 de água por cano viram 2 ácidos. Ácido entra na bateria N3, no reprocessamento e na matéria exótica sintética.", cost: { circuit: 6, plastic: 10 }, requires: "polymer" },
  { id: "optics", level: 4, name: "Lente de quartzo", desc: "Lente de quartzo na construtora (2 quartzos + 1 vidro). A lente foca o chip de memória, o gerador do vazio e a antimatéria do nível 7.", cost: { crystal: 4, circuit: 4 }, requires: "minerals" },
  { id: "bigPole", level: 4, name: "Poste grande de energia", desc: "Poste com raio de cobertura e alcance de cabo bem maiores (14 células): liga áreas distantes com poucos postes e cabos longos por cima da fábrica.", cost: { ironPlate: 40, copperWire: 30 }, requires: null },
  { id: "belt3", level: 4, name: "Esteira nível 3", desc: "Esteira de alumínio com trilhos ciano: 5 itens/s. Arraste sobre as antigas para melhorar (custa alumínio).", cost: { ironPlate: 30, copperWire: 20, aluminumIngot: 10 }, requires: "aluminum" },
  { id: "machines2", level: 4, name: "Máquinas nível 2", desc: "Melhorar fornalha, triturador, construtora, refinaria, fornalha de arco e montadora no lugar: o dobro de velocidade. Mineradora, extrator e bomba têm níveis próprios: N2 no nível 3 e N3 no nível 5.", cost: { ironPlate: 30, copperWire: 20, gear: 10 }, requires: null },
  { id: "railway", level: 4, name: "Ferrovia", desc: "Trilhos e estações de trem: arraste trilhos como esteira, coloque uma estação de Carga e outra de Descarga encostadas nos trilhos e compre um trem no painel da estação — ele leva até 50 itens entre elas, ida e volta, sem gastar energia.", cost: { ironPlate: 40, copperWire: 20, modularFrame: 2 }, requires: null },
  { id: "advancedElectronics", level: 4, name: "Eletrônica avançada", desc: "Circuito avançado na construtora (circuito + cristal + lingote de ouro) e o gerador a combustível refinado de 90 MW (N4).", cost: { circuit: 6, crystal: 4 }, requires: "electronics" },
  { id: "batteries", level: 4, name: "Baterias", desc: "Bateria N1: guarda 500 MJ e devolve 20 MW no uso normal (30 MW forçada), com eficiência de 85%. Forçar acima do normal reduz a eficiência até −5 pontos percentuais no máximo. Depois vêm a N2 (nível 5) e a N3 (nível 6).", cost: { circuit: 6, plastic: 10, silicon: 6 }, requires: "solar" },
  { id: "lithium", level: 4, name: "Lítio", desc: "Minerar lítio nos depósitos claros longe da base (nível 4–5). Lítio entra na bateria (item), na Bateria N2 e na Bateria N3.", cost: { steel: 4, circuit: 8 }, requires: "batteries" },
  { id: "modules", level: 4, name: "Módulos de máquina", desc: "Um slot de módulo nas máquinas de produção: overclock (+50% de velocidade, +40% de energia) ou eficiência (−30% de energia). Fabricados na construtora; colocar e tirar no painel da máquina, sem perder a produção em andamento.", cost: { electricMotor: 4, circuit: 8, gear: 8 }, requires: "advancedElectronics" },
  { id: "titanium", level: 5, name: "Titânio e montadora", desc: "Minerar titânio longe da base, fundir lingotes e usar a Montadora: microprocessador, liga de titânio (com alumínio), célula de urânio e bateria de lítio.", cost: { advancedCircuit: 4, modularFrame: 2 }, requires: "advancedElectronics" },
  { id: "advancedMaterials", level: 5, name: "Materiais avançados", desc: "Parafuso de titânio, fibra de carbono e estrutura de aço (o vidro temperado libera na fusão, nível 6). Fibra entra no drone rápido; a estrutura reforça as máquinas finais.", cost: { titaniumAlloy: 2, advancedCircuit: 4 }, requires: "titanium" },
  { id: "nuclear", level: 5, name: "Energia nuclear (N5)", desc: "Minerar urânio (raro, bem longe), montar células (1 urânio + aço + circuito) e ligar o Reator nuclear: 250 MW por 60s por célula, com água de resfriamento e 1 resíduo por célula.", cost: { titaniumAlloy: 4, advancedCircuit: 6 }, requires: "titanium" },
  { id: "reprocessing", level: 5, name: "Reprocessamento nuclear", desc: "Na Montadora, a 120 MW: 2 resíduos nucleares + 2 ácidos + 1 aço viram 1 isótopo reprocessado. No acelerador, 2 isótopos + cristal de energia + ácido sintetizam matéria exótica — o resíduo volta para a cadeia.", cost: { titaniumAlloy: 2, advancedCircuit: 4, acid: 4 }, requires: "nuclear" },
  { id: "batteries2", level: 5, name: "Baterias nível 2", desc: "Bateria N2 de alumínio e lítio: guarda 2.500 MJ e devolve 80 MW no uso normal (120 MW forçada), com eficiência de 92%. A N3 guarda 12.000 MJ, devolve 300/450 MW e tem 97% de eficiência (fusão, nível 6).", cost: { advancedCircuit: 2, aluminumIngot: 10, lithium: 6 }, requires: "batteries" },
  { id: "iceCooling", level: 5, name: "Gelo e resfriamento", desc: "Minerar gelo nos depósitos congelados longe da base (região de neve, em mundos novos). Leve por esteira ao reator: no nuclear, 1 gelo por ciclo substitui a água de resfriamento; na fusão, 1 gelo estica cada cristal de 45s para 60s (+33% de energia por cristal).", cost: { advancedCircuit: 4, plastic: 10 }, requires: "titanium" },
  { id: "fusion", level: 6, name: "Fusão e cristais (N6)", desc: "Minerar cristais de energia, Reator de fusão de 600 MW, vidro temperado do silício, blindagem composta, computador quântico (2 microprocessadores + liga de titânio + 2 baterias) e a Bateria N3 (12.000 MJ, 300/450 MW, 97%).", cost: { titaniumAlloy: 6, advancedCircuit: 8, crystal: 10 }, requires: "nuclear" },
  { id: "belt4", level: 6, name: "Esteira nível 4", desc: "Trilhos roxos e estrutura de alumínio: 10 itens/s, a mais rápida de todas. Arraste sobre as antigas para melhorar.", cost: { rubber: 20, copperWire: 30, aluminumIngot: 20 }, requires: "fusion" },
  { id: "fastDrone", level: 6, name: "Drone rápido", desc: "Melhorar estações de drone com estrutura leve de alumínio e fibra de carbono: levam 20 itens e voam bem mais rápido.", cost: { rubber: 10, advancedCircuit: 4, aluminumIngot: 10 }, requires: "fusion" },
  { id: "exotic", level: 7, name: "Matéria exótica (N7)", desc: "Minerar matéria exótica nos cantos do mundo e ligar o Acelerador de partículas (350 MW, só a 100% de carga; 2 matérias exóticas + 2 cristais de energia + lente viram 1 antimatéria em 12s). A antimatéria alimenta o Gerador do vazio (1.500 MW por 60s) e o Núcleo da Fábrica na montadora avançada (250 MW).", cost: { quantumComputer: 2, titaniumAlloy: 8 }, requires: "fusion" },
];
export function hasResearch(s: GameState, id: string): boolean {
  // free mode (all objectives done) and creative worlds (mode chosen at
  // creation, definitive) unlock every research/construction; a creative
  // world never advances levels, so gating on research/level would trap
  // it at level 1 forever. Goals, orders and the final stay paused there.
  return s.freeMode || s.creative || s.research.includes(id);
}
/** Cavernas research tree: same ids where the system is shared (so
 *  gates/saves stay simple), cave-only ids for lava/resin/core, and no
 *  oil/solar/nuclear/fusion/exotic — the cave tops out at level 5. */
const caveResearchPick = (id: string, over: Partial<ResearchDef> = {}): ResearchDef => {
  const base = RESEARCH.find((r) => r.id === id);
  if (!base) throw new Error(`unknown research ${id}`);
  return { ...base, ...over, id };
};
export const RESEARCH_CAVE: ResearchDef[] = [
  caveResearchPick("water", {
    name: "Rio subterrâneo (N1)",
    desc: "Gerador a água de 15 MW na margem ou dentro do rio subterrâneo (o lago azul da caverna), gerando direto da água e ligado por cabo a um poste. Longe do rio, bomba d'água + canos levam até ele. Na caverna a energia principal é o calor da lava (40 MW) — o rio é o apoio calmo.",
  }),
  { id: "caveHeat", level: 1, name: "Calor da lava (N1)", desc: "Gerador de lava (geotérmico) de 40 MW: coloque na margem ou dentro de uma poça de lava, sem combustível, e ligue um cabo até um poste. As máquinas têm medidor de calor: perto de lava (até ~8 células) ou de cristais brilhantes trabalham aquecidas e até 35% mais rápidas; longe das fontes ficam frias e ~20% mais lentas, sem punição brusca. Os 3 primeiros geradores de lava geram 100%; o 4º gera 50%, o 5º 25%… combine com carvão, rio e baterias.", cost: { ironPlate: 10 }, requires: null },
  caveResearchPick("decor", {
    desc: "Piso de fábrica, cerca e placa para deixar a base bonita na caverna. O poste de luz vem com o vidro, no nível 3 — e ilumina de verdade no escuro.",
  }),
  caveResearchPick("crushing"),
  caveResearchPick("silicon", {
    desc: "Minerar quartzo nos nós claros da caverna e fundir 2 quartzos em 1 silício na fornalha (4s). Silício entra no circuito básico, nas baterias e nos módulos. Os cristais da caverna (ciano/violeta) já podem ser minerados desde o início e aquecem/iluminam ao redor.",
  }),
  caveResearchPick("drone"),
  { id: "caveResin", level: 3, name: "Resina de cristal", desc: "Sem petróleo na caverna: a construtora faz resina dos cristais da caverna — 1 cristal + 1 carvão viram plástico, 2 cristais viram borracha e cristal + plástico viram polímero. Com isso liberam cabo isolado, motor elétrico e estrutura modular, e a eletrônica vem logo depois.", cost: { ironPlate: 30, copperWire: 20, gear: 6 }, requires: null },
  caveResearchPick("electronics", { requires: "caveResin" }),
  caveResearchPick("aluminum"),
  caveResearchPick("glass", {
    desc: "Minerar areia nos depósitos claros da caverna e fundir vidro na fornalha (2 areias → 1 vidro). Vidro entra no poste de luz e na lente; vidro temperado sai da obsidiana na fornalha (nível 5).",
  }),
  caveResearchPick("bigStorage"),
  caveResearchPick("chemistry", {
    requires: "caveResin",
    desc: "Minerar enxofre nos depósitos amarelos da caverna e fazer ácido na refinaria: 2 enxofres + 4 de água do rio por cano viram 2 ácidos. Ácido entra nas baterias e na cadeia final da caverna.",
  }),
  caveResearchPick("minerals"),
  caveResearchPick("steel", {
    desc: "Fornalha de arco (22 MW): 3 lingotes de ferro + 1 carvão viram 2 aços em 6s. Aço entra no ímã, na bateria N2 e nas máquinas finais da caverna.",
  }),
  caveResearchPick("optics", {
    desc: "Lente de quartzo na construtora (2 quartzos + 1 vidro). A lente foca a luz dos cristais e entra nas pesquisas finais da caverna.",
  }),
  caveResearchPick("bigPole"),
  caveResearchPick("belt3"),
  caveResearchPick("machines2", {
    desc: "Melhorar fornalha, triturador, construtora, refinaria, fornalha de arco e montadora no lugar: o dobro de velocidade. Mineradora e bomba têm níveis próprios: N2 no nível 3 e N3 no nível 5.",
  }),
  caveResearchPick("railway"),
  caveResearchPick("advancedElectronics", {
    desc: "Circuito avançado na construtora (circuito + cristal de quartzo + lingote de ouro). É o objetivo do nível 4 e abre a montadora do nível 5.",
  }),
  caveResearchPick("batteries", {
    requires: "caveHeat",
    desc: "Bateria N1: guarda 500 MJ e devolve 20 MW no uso normal (30 MW forçada), com eficiência de 85%. Guarda o excedente dos geradores de lava e do rio para os picos. Depois vem a N2 (nível 5).",
  }),
  caveResearchPick("lithium"),
  caveResearchPick("modules"),
  caveResearchPick("titanium", {
    desc: "Minerar titânio longe da base, fundir lingotes e usar a Montadora: microprocessador, liga de titânio (com alumínio), bateria de lítio e fibra de carbono.",
  }),
  caveResearchPick("advancedMaterials", {
    desc: "Minerar obsidiana perto das poças de lava distantes e fundir vidro temperado dela na fornalha (2 obsidianas → 1). Parafuso de titânio e fibra de carbono completam os materiais do nível 5.",
  }),
  caveResearchPick("batteries2", {
    desc: "Bateria N2 de alumínio e lítio: guarda 2.500 MJ e devolve 80 MW no uso normal (120 MW forçada), com eficiência de 92%. A maior bateria da caverna.",
  }),
  { id: "caveCore", level: 5, name: "Coração Geotérmico (final)", desc: "O item final das Cavernas: na Montadora, 2 ligas de titânio + 6 cristais da caverna + 4 obsidianas + 2 baterias viram 1 Coração Geotérmico em 20s. Entregue no Terminal de entregas: tela de agradecimento e modo livre na caverna.", cost: { titaniumAlloy: 2, caveCrystal: 6 }, requires: "titanium" },
];
export function researchForWorld(type: WorldType): ResearchDef[] {
  return type === "cave" ? RESEARCH_CAVE : RESEARCH;
}
export function researchDefFor(type: WorldType, id: string): ResearchDef | undefined {
  return researchForWorld(type).find((r) => r.id === id)
    ?? RESEARCH.find((r) => r.id === id)
    ?? RESEARCH_CAVE.find((r) => r.id === id);
}

/** Biome-exclusive tools: the cave has no oil/solar/nuclear chain and
 *  caps at level 5 (no belt N4 / fusion / void); the classic has no
 *  lava generator. Everything else — belts, pipes, hotbar — is shared. */
export const CAVE_ONLY_TOOLS = new Set(["lavaGenerator"]);
export const CLASSIC_ONLY_TOOLS = new Set([
  "extractor", "oilGenerator", "solarPanel", "fuelGenerator",
  "nuclearReactor", "fusionReactor", "voidGenerator", "accumulator",
  "advancedAssembler", "particleAccelerator", "wasteStorage", "belt4",
]);
export function toolAllowedInWorld(type: WorldType, id: string): boolean {
  if (type === "cave") return !CLASSIC_ONLY_TOOLS.has(id);
  return !CAVE_ONLY_TOOLS.has(id);
}
/** Which research gates a tool/building, or null when always available. */
export function researchGate(tool: string): string | null {
  switch (tool) {
    case "belt3": return "belt3";
    case "belt4": return "belt4";
    case "waterPump": case "hydroGenerator": return "water";
    case "pipe": case "tank": case "pipeBridge": return "fluids"; // water OR oil research unlocks
    case "extractor": case "refinery": case "oilGenerator": return "oil";
    case "fuelGenerator": return "advancedElectronics";
    case "dronePad": return "drone";
    case "floor": case "fence": case "sign": return "decor";
    case "lamp": return "glass"; // poste de luz pede vidro (N3)
    case "assembler": return "titanium";
    case "nuclearReactor": case "wasteStorage": return "nuclear";
    case "fusionReactor": case "accumulator": return "fusion";
    case "solarPanel": return "solar";
    case "batteryBank": return "batteries";
    case "batteryBank2": return "batteries2";
    case "advancedAssembler": case "voidGenerator": case "particleAccelerator": return "exotic";
    case "silo": case "bigTank": return "bigStorage";
    case "rail": case "trainStation": return "railway";
    case "bigPowerPole": return "bigPole";
    case "crusher": return "crushing";
    case "arcFurnace": return "steel";
    case "lavaGenerator": return "caveHeat";
    default: return null;
  }
}
/** Research gate in a given world (cave refinery = acid chemistry). */
export function researchGateFor(type: WorldType, tool: string): string | null {
  if (type === "cave" && tool === "refinery") return "chemistry";
  return researchGate(tool);
}
// ---------- grade de evolução: níveis 1..7 ----------
// Each level: energy tier, new resources, machines/recipes, and a calm
// delivery objective (paid at the delivery terminal) that unlocks the next.
// Costs/pace grow ~2-3x per level; overload only slows, never destroys.

export interface LevelDef {
  level: number;
  name: string;
  energy: string;
  resources: string;
  machines: string;
  /** delivery that unlocks the next level (null on the final level) */
  objective: Cost | null;
  objectiveText: string;
  reward: Cost;
}
export const LEVELS: LevelDef[] = [
  { level: 1, name: "Água", energy: "Gerador a água · 15 MW", resources: "Ferro, cobre, carvão e água (lago azul)", machines: "Mineradora (2 MW), fornalha (3 MW), construtora (4 MW) · poste e cabo · placa, fio, parafuso, engrenagem e placa reforçada · esteira N1 (1 item/s)", objective: { ironPlate: 20 }, objectiveText: "Entregue 20 placas de ferro no Terminal de entregas", reward: { copperWire: 20, coal: 20, gear: 6 } },
  { level: 2, name: "Carvão", energy: "Gerador a carvão · 30 MW", resources: "Nós ricos e puros longe da base · quartzo a uma viagem curta (silício)", machines: "Esteira N2 (2,5 itens/s), divisor, misturador, elevador de carga, central de estoque, drone em pares · triturador, combustível sólido e silício (pesquisas)", objective: { gear: 12 }, objectiveText: "Entregue 12 engrenagens", reward: { ironPlate: 40, copperWire: 30 } },
  { level: 3, name: "Óleo", energy: "Gerador a óleo · 50 MW · solar até 25 MW", resources: "Petróleo → plástico (+enxofre), borracha e polímero · areia → vidro · enxofre + água → ácido · bauxita → alumínio", machines: "Extrator/bomba (8 MW), canos, tanque, refinaria (12 MW) · cabo isolado, motor elétrico, estrutura modular e circuito com silício · painel solar, tecido e ácido (pesquisas) · mineradora/extrator/bomba N2", objective: { circuit: 6 }, objectiveText: "Entregue 6 circuitos", reward: { plastic: 10, ironPlate: 40, silicon: 8 } },
  { level: 4, name: "Combustível, ouro e lítio", energy: "Gerador a combustível refinado · 90 MW · bateria N1 500 MJ", resources: "Ouro → lingote · lingotes + carvão → aço e ímã · lítio longe da base", machines: "Esteira N3 de alumínio (5 itens/s), máquinas N2, módulos overclock/eficiência, poste grande, bateria N1, ferrovia e fornalha de arco (22 MW) · circuito avançado", objective: { advancedCircuit: 4 }, objectiveText: "Entregue 4 circuitos avançados", reward: { crystal: 6, goldIngot: 6, copperWire: 40 } },
  { level: 5, name: "Nuclear", energy: "Reator nuclear · 250 MW · bateria N2 2.500 MJ", resources: "Titânio → liga com alumínio · urânio raro → célula · resíduo → isótopo reprocessado · gelo longe (neve)", machines: "Montadora (18 MW; 120 MW reprocessando): microprocessador, bateria de lítio, célula de urânio · bateria N2 e depósito de resíduo · mineradora/extrator/bomba N3", objective: { titaniumAlloy: 6 }, objectiveText: "Entregue 6 ligas de titânio", reward: { advancedCircuit: 6, crystal: 8 } },
  { level: 6, name: "Fusão e cristais", energy: "Reator de fusão · 600 MW + bateria N3 12.000 MJ", resources: "Cristal de energia (nós ciano longe) · silício → vidro temperado", machines: "Esteira N4 (10 itens/s), drone rápido de alumínio · blindagem composta, chip de memória, estrutura de aço e computador quântico · 3º robô ajudante", objective: { quantumComputer: 2 }, objectiveText: "Entregue 2 computadores quânticos", reward: { titaniumAlloy: 6, energyCrystal: 4 } },
  { level: 7, name: "Vazio exótico", energy: "Gerador do vazio · 1.500 MW", resources: "Matéria exótica (cantos do mundo) ou isótopo reprocessado → antimatéria no acelerador", machines: "Acelerador de partículas (350 MW, só a 100% de carga → antimatéria em 12s) · montadora avançada (250 MW) · Núcleo da Fábrica, o item final", objective: { factoryCore: 1 }, objectiveText: "Entregue 1 Núcleo da Fábrica — o objetivo supremo. Depois, tela de agradecimento e modo livre: todas as construções liberadas e pedidos infinitos!", reward: { ironPlate: 200, copperWire: 200, titaniumAlloy: 10 } },
];
export function levelDef(level: number, type: WorldType = "classic"): LevelDef {
  const table = type === "cave" ? CAVE_LEVELS : LEVELS;
  return table[Math.min(table.length, Math.max(1, level)) - 1] ?? table[0]!;
}
export function levelsForWorld(type: WorldType): LevelDef[] {
  return type === "cave" ? CAVE_LEVELS : LEVELS;
}

/** Cavernas progression: 5 levels, lava/heat energy, crystal resin
 *  instead of oil, and its own finale (Coração Geotérmico) + free mode.
 *  The classic grade stays the biggest (7). */
export const CAVE_LEVELS: LevelDef[] = [
  { level: 1, name: "Calor da lava", energy: "Gerador de lava · 40 MW · rio subterrâneo 15 MW", resources: "Ferro, cobre, carvão, cristais brilhantes e poças de lava perto da base", machines: "Mineradora (2 MW), fornalha (3 MW), construtora (4 MW) · poste e cabo · medidor de calor: perto de lava/cristal as máquinas rendem até +35%, longe ficam ~20% mais lentas · esteira N1 (1 item/s)", objective: { ironPlate: 20 }, objectiveText: "Entregue 20 placas de ferro no Terminal de entregas", reward: { copperWire: 20, coal: 20, gear: 6 } },
  { level: 2, name: "Cristais e carvão", energy: "Gerador a carvão · 30 MW (soma com a lava)", resources: "Nós ricos longe da base · quartzo (silício) · cristais da caverna aquecendo a fábrica", machines: "Esteira N2 (2,5 itens/s), divisor, misturador, elevador de carga, central de estoque, drone em pares · triturador e silício (pesquisas) · 2º robô ajudante no nível 3", objective: { gear: 12 }, objectiveText: "Entregue 12 engrenagens", reward: { ironPlate: 40, copperWire: 30 } },
  { level: 3, name: "Resina de cristal", energy: "Lava + carvão + rio · baterias no nível 4", resources: "Cristal + carvão → plástico · cristal → borracha e polímero · areia → vidro · enxofre + água do rio → ácido · bauxita → alumínio", machines: "Resina de cristal (pesquisa): cabo isolado, motor elétrico, estrutura modular e circuito com silício · refinaria de ácido · mineradora/bomba N2 · 2º robô ajudante", objective: { circuit: 6 }, objectiveText: "Entregue 6 circuitos", reward: { plastic: 10, ironPlate: 40, silicon: 8 } },
  { level: 4, name: "Ouro, aço e baterias", energy: "Bateria N1 500 MJ guardando o calor excedente", resources: "Ouro → lingote · lingotes + carvão → aço e ímã · lítio longe da base", machines: "Esteira N3 de alumínio (5 itens/s), máquinas N2, módulos overclock/eficiência, poste grande, bateria N1, ferrovia e fornalha de arco (22 MW) · circuito avançado", objective: { advancedCircuit: 4 }, objectiveText: "Entregue 4 circuitos avançados", reward: { crystal: 6, goldIngot: 6, copperWire: 40 } },
  { level: 5, name: "Coração Geotérmico", energy: "Bateria N2 2.500 MJ · lava, carvão e rio somando", resources: "Titânio → liga com alumínio · obsidiana perto da lava distante → vidro temperado · cristais puros", machines: "Montadora (18 MW): microprocessador, bateria de lítio, liga de titânio e o Coração Geotérmico · bateria N2 · mineradora/bomba N3 · 3º robô ajudante", objective: { thermalCore: 1 }, objectiveText: "Entregue 1 Coração Geotérmico — o objetivo final das Cavernas. Depois, tela de agradecimento e modo livre: todas as construções da caverna liberadas e pedidos infinitos!", reward: { ironPlate: 120, copperWire: 120, caveCrystal: 10 } },
];
/**
 * Pay the current level objective at the delivery terminal.
 * Returns "advanced" (next level), "core" (final core delivered),
 * "no-terminal", "missing" or "done".
 */
export function tryAdvanceLevel(s: GameState): "advanced" | "core" | "no-terminal" | "missing" | "creative" {
  if (s.creative) return "creative"; // goals pause in creative mode
  const def = levelDef(s.level, s.worldType);
  if (!def.objective) return "missing";
  if (!s.buildings.some((b) => b.kind === "delivery")) return "no-terminal";
  if (!canAfford(s, def.objective)) return "missing";
  payCost(s, def.objective);
  grantItems(s, def.reward);
  if (s.level >= maxLevelFor(s.worldType)) {
    const firstCore = s.coresDelivered === 0;
    s.coresDelivered += 1;
    // ALL objectives done (level 7 reached + core delivered): free mode
    // unlocks every construction/research; orders keep coming forever.
    // The thank-you screen shows once (endingSeen), then is revisitable.
    s.freeMode = true;
    for (const r of researchForWorld(s.worldType)) if (!s.research.includes(r.id)) s.research.push(r.id);
    if (firstCore) s.endingSeen = false;
    return "core";
  }
  s.level += 1;
  return "advanced";
}

/** Tools unlocked by progression level itself (no research). The coal
 *  generator is the level-2 energy tier: at level 1 the water generator
 *  is the power source, so coal cannot be built before level 2. */
export function levelGate(tool: string): number | null {
  // beltBridge (elevador de carga) joins the level-2 logistics tier:
  // crossings matter once splitter/merger/belt N2 make lines cross
  if (tool === "belt2" || tool === "splitter" || tool === "merger" || tool === "storageTerminal" || tool === "generator" || tool === "beltBridge") return 2;
  return null;
}

/** Whether a NEW building of this kind may be built right now (level +
 *  research gates; creative/free mode unlock everything). Buildings that
 *  already stand are never re-checked — relocating one stays allowed. */
export function buildingUnlocked(s: GameState, kind: BuildingKind): boolean {
  if (!toolAllowedInWorld(s.worldType, kind)) return false;
  if (s.creative || s.freeMode) return true;
  const lvl = levelGate(kind);
  if (lvl !== null && s.level < lvl) return false;
  const gate = researchGateFor(s.worldType, kind);
  if (!gate) return true;
  if (gate === "fluids") return hasResearch(s, "water") || hasResearch(s, "oil");
  return hasResearch(s, gate);
}

// ---------- delivery orders (calm goals, no timer, no failure) ----------

const DELIVERY_TABLE: Array<{ item: ItemId; need: number; reward: Cost; minLevel: number }> = [
  { item: "ironPlate", need: 20, reward: { copperWire: 20, coal: 15 }, minLevel: 1 },
  { item: "copperWire", need: 20, reward: { ironPlate: 25 }, minLevel: 1 },
  { item: "screw", need: 16, reward: { ironPlate: 20, copperWire: 15 }, minLevel: 1 },
  { item: "gear", need: 8, reward: { ironPlate: 25, copperWire: 15 }, minLevel: 1 },
  { item: "reinforcedPlate", need: 5, reward: { cable: 6, coal: 20 }, minLevel: 2 },
  { item: "cable", need: 6, reward: { reinforcedPlate: 4 }, minLevel: 3 },
  { item: "modularFrame", need: 2, reward: { ironPlate: 50, copperWire: 40 }, minLevel: 3 },
  { item: "electricMotor", need: 4, reward: { ironPlate: 50, copperWire: 40, gear: 8 }, minLevel: 3 },
  { item: "silicon", need: 8, reward: { quartz: 8, copperWire: 30 }, minLevel: 3 },
  { item: "aluminumIngot", need: 8, reward: { ironPlate: 50, plastic: 8 }, minLevel: 3 },
  { item: "orePowder", need: 12, reward: { ironPlate: 30, coal: 20 }, minLevel: 2 },
  { item: "solidFuel", need: 6, reward: { coal: 30, copperWire: 20 }, minLevel: 2 },
  { item: "plastic", need: 10, reward: { goldIngot: 4, copperWire: 30 }, minLevel: 3 },
  { item: "rubber", need: 10, reward: { plastic: 8, copperWire: 30 }, minLevel: 3 },
  { item: "circuit", need: 6, reward: { modularFrame: 2, coal: 40 }, minLevel: 3 },
  { item: "glass", need: 8, reward: { plastic: 10, copperWire: 20 }, minLevel: 3 },
  { item: "polymer", need: 8, reward: { rubber: 8, copperWire: 20 }, minLevel: 3 },
  { item: "industrialFabric", need: 8, reward: { plastic: 8, cable: 4 }, minLevel: 3 },
  { item: "acid", need: 6, reward: { plastic: 10, copperWire: 20 }, minLevel: 3 },
  { item: "goldIngot", need: 8, reward: { crystal: 6, ironPlate: 60 }, minLevel: 4 },
  { item: "advancedCircuit", need: 4, reward: { crystal: 8, modularFrame: 3 }, minLevel: 4 },
  { item: "steel", need: 8, reward: { modularFrame: 2, copperWire: 30 }, minLevel: 4 },
  { item: "quartzLens", need: 4, reward: { goldIngot: 6, crystal: 4 }, minLevel: 4 },
  { item: "magnet", need: 6, reward: { cable: 6, ironPlate: 40 }, minLevel: 4 },
  { item: "titaniumAlloy", need: 4, reward: { advancedCircuit: 6, ironPlate: 80 }, minLevel: 5 },
  { item: "titaniumScrew", need: 12, reward: { titaniumAlloy: 2, advancedCircuit: 4 }, minLevel: 5 },
  { item: "carbonFiber", need: 6, reward: { advancedCircuit: 4, rubber: 10 }, minLevel: 5 },
  { item: "microprocessor", need: 4, reward: { titaniumAlloy: 4, crystal: 8 }, minLevel: 5 },
  { item: "battery", need: 4, reward: { titaniumAlloy: 4, crystal: 8 }, minLevel: 5 },
  { item: "reprocessedIsotope", need: 2, reward: { titaniumAlloy: 6, acid: 8 }, minLevel: 6 },
  { item: "compositeArmor", need: 4, reward: { titaniumAlloy: 8, energyCrystal: 4 }, minLevel: 6 },
  { item: "quantumComputer", need: 2, reward: { titaniumAlloy: 8, energyCrystal: 4 }, minLevel: 6 },
  { item: "temperedGlass", need: 6, reward: { energyCrystal: 2, crystal: 8 }, minLevel: 6 },
  { item: "steelStructure", need: 2, reward: { titaniumAlloy: 6, energyCrystal: 2 }, minLevel: 6 },
  { item: "memoryChip", need: 4, reward: { crystal: 8, advancedCircuit: 4 }, minLevel: 6 },
  { item: "exoticMatter", need: 4, reward: { energyCrystal: 4, titaniumAlloy: 6 }, minLevel: 7 },
  { item: "antimatterCell", need: 2, reward: { quantumComputer: 1, energyCrystal: 6 }, minLevel: 7 },
];
export function makeDelivery(index: number, level = 7): DeliveryOrder {
  const eligible = DELIVERY_TABLE.filter((d) => d.minLevel <= level);
  const table = eligible.length ? eligible : DELIVERY_TABLE;
  const base = table[index % table.length] ?? table[0]!;
  const round = Math.floor(index / table.length);
  const scale = 1 + round * 0.5;
  const reward: Cost = {};
  for (const [k, v] of Object.entries(base.reward)) reward[k as ItemId] = Math.round((v ?? 0) * scale);
  return { item: base.item, need: Math.round(base.need * scale), delivered: 0, reward, index };
}
/** Count one delivered item; returns true when the order completed. */
export function countDelivery(s: GameState, item: ItemId): boolean {
  if (s.creative) return false; // orders pause in creative mode
  if (item !== s.delivery.item || s.delivery.delivered >= s.delivery.need) return false;
  s.delivery.delivered += 1;
  if (s.delivery.delivered >= s.delivery.need) {
    grantItems(s, s.delivery.reward);
    s.deliveriesDone += 1;
    s.delivery = makeDelivery(s.delivery.index + 1, s.level);
    return true;
  }
  return false;
}

// ---------- achievements (relaxing collection) ----------

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  progress: (s: GameState) => [number, number];
}
const totalProduced = (s: GameState) => Object.values(s.produced).reduce((n, v) => n + (v ?? 0), 0);
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "firstLine", name: "Primeira linha automática", desc: "Armazene o primeiro item num baú.", progress: (s) => [Math.min(1, s.storedTotal), 1] },
  { id: "stored100", name: "Estoque cheio", desc: "Armazene 100 itens no total.", progress: (s) => [Math.min(100, s.storedTotal), 100] },
  { id: "stored1000", name: "Depósito da vila", desc: "Armazene 1.000 itens no total.", progress: (s) => [Math.min(1000, s.storedTotal), 1000] },
  { id: "produced10000", name: "Fábrica de verdade", desc: "Produza 10.000 itens no total.", progress: (s) => [Math.min(10000, totalProduced(s)), 10000] },
  { id: "firstResearch", name: "Ciência!", desc: "Complete a primeira pesquisa.", progress: (s) => [Math.min(1, s.research.length), 1] },
  { id: "allResearch", name: "Mente brilhante", desc: "Complete todas as pesquisas.", progress: (s) => [Math.min(s.research.length, researchForWorld(s.worldType).length), researchForWorld(s.worldType).length] },
  { id: "firstDelivery", name: "Entrega feita", desc: "Complete um pedido de entrega.", progress: (s) => [Math.min(1, s.deliveriesDone), 1] },
  { id: "deliveries10", name: "Correio da fábrica", desc: "Complete 10 pedidos de entrega.", progress: (s) => [Math.min(10, s.deliveriesDone), 10] },
  { id: "plastic", name: "Era do plástico", desc: "Refine o primeiro plástico do petróleo.", progress: (s) => [Math.min(1, s.produced.plastic ?? 0), 1] },
  { id: "droneTrip", name: "Carga voadora", desc: "Um drone entrega itens na outra estação.", progress: (s) => [Math.min(1, s.droneDeliveries), 1] },
  { id: "machine2", name: "Turbinada", desc: "Melhore uma máquina para o nível 2.", progress: (s) => [s.buildings.some((b) => b.level >= 2) ? 1 : 0, 1] },
  { id: "decor10", name: "Base bonita", desc: "Coloque 10 peças de decoração ou piso.", progress: (s) => [Math.min(10, s.floors.length + s.buildings.filter((b) => b.kind === "lamp" || b.kind === "fence" || b.kind === "sign").length), 10] },
  { id: "explorer", name: "Explorador", desc: "Viaje 80 blocos para longe da base.", progress: (s) => [Math.min(80, Math.floor(s.maxExplore)), 80] },
  { id: "hydro", name: "Força da água", desc: "Um gerador a água (N1) gerando energia.", progress: (s) => [s.buildings.some((b) => b.kind === "hydroGenerator" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "oilPower", name: "Ouro negro", desc: "Um gerador a óleo (N3) gerando energia.", progress: (s) => [s.buildings.some((b) => b.kind === "oilGenerator" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "gold", name: "Brilho dourado", desc: "Funda o primeiro lingote de ouro.", progress: (s) => [Math.min(1, s.produced.goldIngot ?? 0), 1] },
  { id: "level4", name: "Meio caminho", desc: "Alcance o nível 4 da grade de evolução.", progress: (s) => [Math.min(4, s.level), 4] },
  { id: "nuclear", name: "Átomo calmo", desc: "Um reator nuclear gerando 250 MW.", progress: (s) => [s.buildings.some((b) => b.kind === "nuclearReactor" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "fusion", name: "Sol em miniatura", desc: "Um reator de fusão gerando 600 MW.", progress: (s) => [s.buildings.some((b) => b.kind === "fusionReactor" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "accumulator", name: "Rede segura", desc: "Um acumulador com energia guardada.", progress: (s) => [s.buildings.some((b) => b.kind === "accumulator" && b.charge > 50) ? 1 : 0, 1] },
  { id: "solar", name: "Sol trabalhando", desc: "Um painel solar gerando de dia.", progress: (s) => [s.buildings.some((b) => b.kind === "solarPanel") && solarFactor(s) > 0.25 ? 1 : 0, 1] },
  { id: "battery", name: "Energia para a noite", desc: "Uma bateria com carga guardada.", progress: (s) => [s.buildings.some((b) => (b.kind === "batteryBank" || b.kind === "batteryBank2") && b.charge > 50) ? 1 : 0, 1] },
  { id: "ice", name: "Gelo do fim do mundo", desc: "Minere o primeiro gelo nos depósitos congelados.", progress: (s) => [Math.min(1, s.produced.ice ?? 0), 1] },
  { id: "level7", name: "Topo da grade", desc: "Alcance o nível 7: o vazio exótico.", progress: (s) => [Math.min(7, s.level), 7] },
  { id: "core", name: "Núcleo da Fábrica", desc: "Entregue o Núcleo da Fábrica, o item final.", progress: (s) => [Math.min(1, s.coresDelivered), 1] },
  { id: "wired10", name: "Rede de verdade", desc: "10 máquinas ligadas por postes e cabos a uma rede com energia.", progress: (s) => { const n = computePowerNetworks(s).networks.reduce((m, net) => Math.max(m, net.capacity > 0 ? net.machineIds.length : 0), 0); return [Math.min(10, n), 10]; } },
  { id: "robotHelp", name: "Ajudante fiel", desc: "O robô ajudante completa uma entrega.", progress: (s) => [Math.min(1, s.robotDeliveries), 1] },
  { id: "bigStorage", name: "Depósito gigante", desc: "Um silo grande com itens guardados.", progress: (s) => [s.buildings.some((b) => b.kind === "silo" && totalOf(b.storage) > 0) ? 1 : 0, 1] },
  { id: "glassSteel", name: "Vidro e aço", desc: "Produza vidro e aço: a cadeia de materiais engrenou.", progress: (s) => [Math.min(1, s.produced.glass ?? 0) + Math.min(1, s.produced.steel ?? 0), 2] },
  { id: "fullChain", name: "Cadeia completa", desc: "Produza um chip de memória e uma estrutura de aço.", progress: (s) => [Math.min(1, s.produced.memoryChip ?? 0) + Math.min(1, s.produced.steelStructure ?? 0), 2] },
  { id: "miner3", name: "Broca suprema", desc: "Uma mineradora, extrator ou bomba no nível 3.", progress: (s) => [s.buildings.some((b) => isExtractorKind(b.kind) && b.level === 3) ? 1 : 0, 1] },
  { id: "accelerator", name: "Colisão de partículas", desc: "Produza a primeira antimatéria no acelerador de partículas.", progress: (s) => [Math.min(1, s.produced.antimatterCell ?? 0), 1] },
  { id: "voidPower", name: "Energia do vazio", desc: "Um gerador do vazio gerando 1.500 MW.", progress: (s) => [s.buildings.some((b) => b.kind === "voidGenerator" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "freeMode", name: "Fábrica livre", desc: "Complete todos os objetivos e entre no modo livre.", progress: (s) => [s.freeMode ? 1 : 0, 1] },
  { id: "lavaPower", name: "Calor da terra", desc: "Um gerador de lava gerando 40 MW na caverna.", progress: (s) => [s.buildings.some((b) => b.kind === "lavaGenerator" && b.burnLeft > 0) ? 1 : 0, 1] },
  { id: "caveCrystal", name: "Luz da caverna", desc: "Minere o primeiro cristal da caverna.", progress: (s) => [Math.min(1, s.produced.caveCrystal ?? 0), 1] },
  { id: "thermalCore", name: "Coração Geotérmico", desc: "Entregue o Coração Geotérmico, o final das Cavernas.", progress: (s) => [s.worldType === "cave" ? Math.min(1, s.coresDelivered) : 0, 1] },
];
/** Achievements that belong to a world (classic-only chains hide in the
 *  cave, cave ones hide in the classic; shared ones show in both). */
const CLASSIC_ONLY_ACHIEVEMENTS = new Set([
  "oilPower", "nuclear", "fusion", "accumulator", "solar",
  "ice", "level7", "core", "accelerator", "voidPower",
]);
const CAVE_ONLY_ACHIEVEMENTS = new Set(["lavaPower", "caveCrystal", "thermalCore"]);
export function achievementsForWorld(type: WorldType): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) =>
    type === "cave" ? !CLASSIC_ONLY_ACHIEVEMENTS.has(a.id) : !CAVE_ONLY_ACHIEVEMENTS.has(a.id));
}

// ---------- world construction ----------

export const STARTER_KIT: Cost = { ironPlate: 50, copperWire: 30, screw: 20, gear: 8, coal: 30 };

/** The 9 quick slots (hotbar minimizada) a fresh world starts with:
 *  everything here is already unlocked at level 1, so the bar is useful
 *  from the first minute — the player swaps any slot by holding it. */
export const DEFAULT_QUICK_SLOTS: string[] = [
  "move", "belt", "miner", "furnace", "constructor",
  "chest", "powerPole", "cable", "demolish",
];

/** Coerce a saved quickSlots value to exactly 9 tool-id strings: a
 *  missing/short/damaged list keeps what it has and pads with the
 *  defaults, so old saves (no field at all) open with the default bar
 *  and no world ever loses its other state over this field. */
export function normalizeQuickSlots(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : [];
  return DEFAULT_QUICK_SLOTS.map((fallback, i) => {
    const v = list[i];
    return typeof v === "string" && v.length > 0 ? v : fallback;
  });
}

export function freshState(worldSeed: number = LEGACY_SEED, creative = false, worldType: WorldType = "classic"): GameState {
  const type: WorldType = worldType === "cave" ? "cave" : "classic";
  const seed = type === "cave" && worldSeed <= 0 ? 1 : worldSeed;
  return {
    version: 1,
    worldSeed: seed,
    iceWorld: type === "classic" && seed > 0,
    worldType: type,
    buildings: [],
    belts: [],
    items: [],
    nextId: 2,
    inventoryCoal: STARTER_KIT.coal ?? 30,
    inventory: { ...STARTER_KIT },
    missionIndex: 0,
    produced: {},
    storedTotal: 0,
    tutorialSeen: false,
    camera: type === "cave" ? { x: CAVE_SPAWN.x, y: CAVE_SPAWN.y, cell: 34 } : { x: 8.5, y: 8.5, cell: 34 },
    playSeconds: 0,
    blueprints: [],
    dayTime: 0.38,
    fixDay: false,
    soundOn: true,
    volume: 0.7,
    musicOn: true,
    musicVolume: 0.35,
    musicMode: "auto",
    showBottlenecks: true,
    statsHistory: [],
    starterGranted: true,
    pipes: [],
    floors: [],
    drones: [],
    research: [],
    achievements: [],
    delivery: makeDelivery(0, 1),
    deliveriesDone: 0,
    droneDeliveries: 0,
    maxExplore: 0,
    showDpad: false,
    dpadChosen: false,
    showGrid: true,
    hotbarMinimized: false,
    quickSlots: [...DEFAULT_QUICK_SLOTS],
    missionMinimized: false,
    mapMaximized: false,
    farAccum: 0,
    level: 1,
    coresDelivered: 0,
    freeMode: false,
    endingSeen: false,
    cables: [],
    robots: [makeRobot(1, 0)],
    robotEnabled: true,
    robotDeliveries: 0,
    creative,
    creativePower: false,
    powerNotice: false,
    rails: [],
    trains: [],
    batteryCapV: 3,
    balanceV: 1,
    weatherOn: true,
    weather: { kind: "clear", until: 150, intensity: 0 },
  };
}

export function makeBuilding(id: number, kind: BuildingKind, x: number, y: number, dir: Dir): Building {
  return {
    id,
    kind,
    x,
    y,
    dir,
    resource: kind === "miner" ? oreAt(x, y) : null,
    input: {},
    output: {},
    storage: {},
    fuel: 0,
    burnLeft: 0,
    progress: 0,
    crafting: null,
    recipe: kind === "assembler" ? "titaniumAlloy" : kind === "advancedAssembler" ? "factoryCore"
      : kind === "particleAccelerator" ? "antimatterCell"
      : kind === "crusher" ? "orePowder" : kind === "arcFurnace" ? "steel" : null,
    splitIndex: 0,
    state: "parada",
    level: 1,
    oil: 0,
    fluid: kind === "waterPump" || kind === "hydroGenerator" || kind === "nuclearReactor" ? "water"
      : kind === "extractor" || kind === "refinery" || kind === "oilGenerator" ? "oil"
      : null,
    charge: 0,
    craftingRecipeId: null,
    module: null,
    trainMode: kind === "trainStation" ? "load" : undefined,
    droneChannel: kind === "dronePad" ? "A" : undefined,
    centralOutput: kind === "storageTerminal" ? false : undefined,
  };
}

export function buildingAt(s: GameState, x: number, y: number): Building | undefined {
  // footprint-aware: the 2×2 silo/big tank answer for all four cells
  return s.buildings.find((b) => {
    const size = buildingSize(b.kind);
    return x >= b.x && x < b.x + size && y >= b.y && y < b.y + size;
  });
}
export function buildingById(s: GameState, id: number): Building | undefined {
  return s.buildings.find((b) => b.id === id);
}
/** Belt on one layer of a cell: ground (default) or the raised deck
 *  (elevador de carga). A cell can hold one of each — that is the crossing. */
export function beltAt(s: GameState, x: number, y: number, elev = false): Belt | undefined {
  return s.belts.find((b) => b.x === x && b.y === y && (b.elev === true) === elev);
}
/** Pipe on one layer of a cell: ground (default) or raised deck. */
export function pipeAt(s: GameState, x: number, y: number, elev = false): Pipe | undefined {
  return s.pipes.find((pp) => pp.x === x && pp.y === y && (pp.elev === true) === elev);
}
/** Whatever already occupies the raised deck of a cell (belt or pipe
 *  bridge): the deck holds one structure per cell. */
export function deckAt(s: GameState, x: number, y: number): Belt | Pipe | undefined {
  return beltAt(s, x, y, true) ?? pipeAt(s, x, y, true);
}

export function canPlaceBuilding(
  s: GameState,
  kind: BuildingKind,
  x: number,
  y: number,
  /** relocating: the building being moved does not block its own footprint,
      and an existing miner is not re-checked against research gates */
  ignoreId?: number,
): boolean {
  setActiveWorld(s);
  // new constructions respect the level/research gates (coal generator
  // only from level 2, oil generator with its research, …); moving a
  // building that already stands (ignoreId) is never re-gated
  if (ignoreId === undefined && !buildingUnlocked(s, kind)) return false;
  const size = buildingSize(kind);
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const cx = x + dx;
      const cy = y + dy;
      const occupant = buildingAt(s, cx, cy);
      if (!inGrid(cx, cy) || (occupant && occupant.id !== ignoreId) || beltAt(s, cx, cy) || pipeAt(s, cx, cy) || railAt(s, cx, cy) || deckAt(s, cx, cy)) return false;
      const t = terrainAt(cx, cy);
      if (t === "tree" || t === "caveRock") return false;
      // lakes/pools: only the machines that drink from them may stand in them
      if (t === "water" && kind !== "waterPump" && kind !== "hydroGenerator") return false;
      if (t === "oilLake" && kind !== "extractor" && kind !== "oilGenerator") return false;
      if (t === "lava" && kind !== "lavaGenerator") return false;
    }
  }
  if (kind === "miner") {
    const ore = oreAt(x, y);
    if (!ore) return false;
    const gate = mineGate(ore);
    if (ignoreId === undefined && gate && !hasResearch(s, gate)) return false;
    return true;
  }
  if (kind === "extractor") return oreAt(x, y) === null && canExtractOilAt(x, y);
  if (kind === "waterPump") return oreAt(x, y) === null && canPumpWaterAt(x, y);
  if (kind === "lavaGenerator") return oreAt(x, y) === null && canGenerateLavaAt(x, y);
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      if (oreAt(x + dx, y + dy) !== null) return false;
      // classic wells: the generator that drinks from the well may stand
      // on it, exactly like the pump/extractor
      if (isOilAt(x + dx, y + dy) && kind !== "oilGenerator") return false;
      if (isWaterWellAt(x + dx, y + dy) && kind !== "hydroGenerator") return false;
    }
  }
  return true;
}

/** Whether an existing building can be moved to (x, y): same placement
 *  rules as building it there, except it does not block itself. */
export function canRelocateBuilding(s: GameState, b: Building, x: number, y: number): boolean {
  return canPlaceBuilding(s, b.kind, x, y, b.id);
}

export interface RelocateResult {
  ok: boolean;
  /** cables that were attached and got disconnected by the move */
  removedCables: Cable[];
  /** wire refunded for those cables (empty in creative) */
  refund: Cost;
}

/**
 * Move a building to a new cell, free of charge, preserving everything
 * inside it: stored items, input/output buffers, fluid, recipe, fuel,
 * charge, level and crafting progress all travel with it (it is the same
 * building, only x/y/dir — and a miner's resource — change). Belts and
 * pipes stay where they are; attached power cables disconnect and their
 * wire returns to stock, ready to reconnect at the new spot. Dropping it
 * back on its own cell only applies the rotation and disconnects nothing.
 */
export function relocateBuilding(s: GameState, id: number, x: number, y: number, dir: Dir): RelocateResult {
  const b = buildingById(s, id);
  if (!b || !canRelocateBuilding(s, b, x, y)) return { ok: false, removedCables: [], refund: {} };
  if (b.x === x && b.y === y) {
    b.dir = dir;
    return { ok: true, removedCables: [], refund: {} };
  }
  const removedCables = s.cables.filter((c) => c.a === id || c.b === id);
  const refund: Cost = {};
  for (const cable of removedCables) {
    const a = buildingById(s, cable.a);
    const other = buildingById(s, cable.b);
    if (a && other) {
      for (const [k, v] of Object.entries(cableCost(a, other))) {
        const item = k as ItemId;
        refund[item] = (refund[item] ?? 0) + (v ?? 0);
      }
    }
  }
  grantItems(s, refund); // no-op in creative, like demolish refunds
  if (removedCables.length) {
    const gone = new Set(removedCables.map((c) => c.id));
    s.cables = s.cables.filter((c) => !gone.has(c.id));
  }
  b.x = x;
  b.y = y;
  b.dir = dir;
  if (b.kind === "miner") b.resource = oreAt(x, y);
  // a robot walking to/from the old spot starts over; cargo is conserved
  for (const robot of s.robots) {
    if (robot.sourceId === id || robot.targetId === id) {
      if (robot.carryItem && robot.carryCount > 0) {
        s.inventory[robot.carryItem] = (s.inventory[robot.carryItem] ?? 0) + robot.carryCount;
        s.inventoryCoal = s.inventory.coal ?? 0;
      }
      robot.phase = "idle";
      robot.task = null;
      robot.sourceId = null;
      robot.targetId = null;
      robot.carryItem = null;
      robot.carryCount = 0;
      robot.path = [];
      robot.scan = 0.5;
    }
  }
  return { ok: true, removedCables, refund: s.creative ? {} : refund };
}

export function railAt(s: GameState, x: number, y: number): Rail | undefined {
  return s.rails.find((r) => r.x === x && r.y === y);
}

/** All rail cells connected (4-way) to the given cell — one "linha".
 *  Empty when the cell itself has no rail. */
export function railLineCells(s: GameState, x: number, y: number): Set<string> {
  const rails = new Set(s.rails.map((r) => key(r.x, r.y)));
  const line = new Set<string>();
  if (!rails.has(key(x, y))) return line;
  const queue = [{ x, y }];
  line.add(key(x, y));
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    for (const [dx, dy] of DIR_VEC) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = key(nx, ny);
      if (!rails.has(nk) || line.has(nk)) continue;
      line.add(nk);
      queue.push({ x: nx, y: ny });
    }
  }
  return line;
}

/** The train already serving the connected line through (x, y), if any.
 *  One train per line is the rule: buying at any station of a line that
 *  already has its train must not spawn a second one (the old buy
 *  button had no guard at all, so a double tap — or buying again at
 *  the other station — duplicated the train and both fought over the
 *  same stations). Separate, unconnected lines each keep their own. */
export function trainOnLine(s: GameState, x: number, y: number): Train | undefined {
  const line = railLineCells(s, x, y);
  if (!line.size) return undefined;
  return s.trains.find((tr) => line.has(key(Math.floor(tr.x), Math.floor(tr.y))));
}

/** Enforce one train per connected rail line, cleaning duplicates an
 *  older save (or a fresh rail joining two lines) may carry. The kept
 *  train is the one carrying the most cargo (oldest on a tie); a
 *  removed duplicate's cargo is never lost — it merges into the kept
 *  train when it fits/same item, otherwise it returns to the player's
 *  stock — and its build cost is refunded in full, like demolishing.
 *  Trains stranded off any rail (line demolished under them) only
 *  dedupe against an exact same-cell twin. Returns how many went. */
export function dedupeTrains(s: GameState): number {
  if (s.trains.length < 2) return 0;
  const rails = new Set(s.rails.map((r) => key(r.x, r.y)));
  const lineOf = new Map<string, number>();
  let lineCount = 0;
  const groupKey = (tr: Train): string => {
    const cx = Math.floor(tr.x);
    const cy = Math.floor(tr.y);
    if (!rails.has(key(cx, cy))) return `off:${cx},${cy}`;
    const known = lineOf.get(key(cx, cy));
    if (known !== undefined) return `line:${known}`;
    const id = lineCount++;
    for (const cell of railLineCells(s, cx, cy)) lineOf.set(cell, id);
    return `line:${id}`;
  };
  const groups = new Map<string, Train[]>();
  for (const tr of s.trains) {
    const gk = groupKey(tr);
    const arr = groups.get(gk);
    if (arr) arr.push(tr);
    else groups.set(gk, [tr]);
  }
  const returnCargo = (item: ItemId, count: number) => {
    s.inventory[item] = (s.inventory[item] ?? 0) + count;
    s.inventoryCoal = s.inventory.coal ?? 0;
  };
  const removed = new Set<number>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const kept = [...group].sort(
      (a, b) => b.cargoCount - a.cargoCount || a.id - b.id,
    )[0]!;
    for (const dup of group) {
      if (dup === kept) continue;
      removed.add(dup.id);
      if (dup.cargoItem && dup.cargoCount > 0) {
        if (!kept.cargoItem || kept.cargoCount === 0) {
          kept.cargoItem = dup.cargoItem;
          kept.cargoCount = Math.min(TRAIN_CAPACITY, dup.cargoCount);
          const excess = dup.cargoCount - kept.cargoCount;
          if (excess > 0) returnCargo(dup.cargoItem, excess);
        } else if (kept.cargoItem === dup.cargoItem) {
          const room = Math.max(0, TRAIN_CAPACITY - kept.cargoCount);
          const merged = Math.min(room, dup.cargoCount);
          kept.cargoCount += merged;
          if (dup.cargoCount > merged) {
            returnCargo(dup.cargoItem, dup.cargoCount - merged);
          }
        } else {
          returnCargo(dup.cargoItem, dup.cargoCount);
        }
      }
      grantItems(s, TRAIN_COST); // full refund, like demolishing
    }
  }
  if (removed.size) s.trains = s.trains.filter((tr) => !removed.has(tr.id));
  return removed.size;
}

export function canPlaceBelt(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || buildingAt(s, x, y) || pipeAt(s, x, y) || railAt(s, x, y)) return false;
  const t = terrainAt(x, y);
  return t !== "tree" && t !== "water" && t !== "oilLake" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && !isOilAt(x, y) && !isWaterWellAt(x, y);
}

export function canPlacePipe(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || buildingAt(s, x, y) || beltAt(s, x, y) || railAt(s, x, y)) return false;
  const t = terrainAt(x, y);
  // Pipes may run over a lake (water/oil): a pump/extractor standing
  // inside the lake — a placement the game itself invites — must be able
  // to reach the shore, or it fills its buffer and can never deliver.
  // Classic wells and ore nodes stay blocked (nothing to pipe over).
  return t !== "tree" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && t !== "oil" && t !== "waterWell";
}

export function canPlaceRail(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || buildingAt(s, x, y) || beltAt(s, x, y) || pipeAt(s, x, y)) return false;
  const t = terrainAt(x, y);
  return t !== "tree" && t !== "water" && t !== "oilLake" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && !isOilAt(x, y) && !isWaterWellAt(x, y);
}

/** Elevador de carga (raised belt): spans OVER a ground belt, pipe or
 *  rail — that is its whole job — but never over a building, and the deck
 *  itself holds one structure per cell. Terrain follows the belt rules
 *  (no deck over lakes/ore/trees: the ramps need footing). */
export function canPlaceBeltBridge(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || buildingAt(s, x, y) || deckAt(s, x, y)) return false;
  const t = terrainAt(x, y);
  return t !== "tree" && t !== "water" && t !== "oilLake" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && !isOilAt(x, y) && !isWaterWellAt(x, y);
}

/** Elevador de cano (raised pipe): same deck rules; like the ground pipe
 *  it may also span a lake, so a pump line can cross water on the deck. */
export function canPlacePipeBridge(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || buildingAt(s, x, y) || deckAt(s, x, y)) return false;
  const t = terrainAt(x, y);
  return t !== "tree" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && t !== "oil" && t !== "waterWell";
}

export function canPlaceFloor(s: GameState, x: number, y: number): boolean {
  setActiveWorld(s);
  if (!inGrid(x, y) || s.floors.includes(key(x, y))) return false;
  const t = terrainAt(x, y);
  return t !== "tree" && t !== "water" && t !== "oilLake" && t !== "lava" && t !== "caveRock" && oreAt(x, y) === null && !isOilAt(x, y) && !isWaterWellAt(x, y);
}

/**
 * Whether a building accepts an item delivered into it.
 * `fromDir` is the direction the item is travelling (belt/machine push dir),
 * which matters for splitter (only from behind) and merger (not from front).
 */
export function accepts(b: Building, item: ItemId, fromDir?: Dir): boolean {
  if (b.off) return false; // switched off: pulls no items (belt/chest wait)
  switch (b.kind) {
    case "furnace":
      return (item === "ironOre" || item === "copperOre" || item === "goldOre" || item === "titaniumOre" || item === "bauxite" || item === "quartz" || item === "orePowder" || item === "sand" || item === "obsidian") && totalOf(b.input) < 20;
    case "constructor":
    case "assembler":
    case "advancedAssembler":
    case "particleAccelerator":
    case "crusher":
    case "arcFurnace": {
      if (totalOf(b.input) >= 40) return false;
      const recipes = recipesForWorld(
        b.kind === "constructor" ? CONSTRUCTOR_RECIPES
        : b.kind === "assembler" ? ASSEMBLER_RECIPES
        : b.kind === "crusher" ? CRUSHER_RECIPES
        : b.kind === "arcFurnace" ? ARC_FURNACE_RECIPES
        : b.kind === "particleAccelerator" ? ACCELERATOR_RECIPES
        : ADVANCED_RECIPES,
        activeWorldType,
      );
      if (b.recipe) {
        // any variant of the selected output (cave resin plastic etc.)
        const variants = recipes.filter((c) => c.out === b.recipe);
        if (b.recipe === "circuit") return item === "ironPlate" || item === "copperWire" || item === "plastic" || item === "silicon";
        return variants.some((r) => (r.inputs[item] ?? 0) > 0);
      }
      if (b.kind === "constructor") return item === "ironIngot" || item === "copperIngot";
      return recipes.some((r) => (r.inputs[item] ?? 0) > 0);
    }
    case "refinery":
      // só a receita de ácido recebe item por esteira (enxofre);
      // o resto da refinaria é fluido por cano
      return b.recipe === "acid" && item === "sulfur" && totalOf(b.input) < 20;
    case "generator":
      return (item === "coal" || item === "solidFuel") && b.fuel < 20;
    case "fuelGenerator":
      return item === "fuel" && b.fuel < 20;
    case "nuclearReactor":
      return (item === "uraniumCell" && b.fuel < 10) || (item === "ice" && (b.input.ice ?? 0) < 10);
    case "fusionReactor":
      return (item === "energyCrystal" && b.fuel < 10) || (item === "ice" && (b.input.ice ?? 0) < 10);
    case "voidGenerator":
      return item === "antimatterCell" && b.fuel < 10;
    case "dronePad":
      return totalOf(b.input) < 60;
    case "delivery":
      return true; // sim counts only the requested item; see deliverDelivery
    case "extractor":
    case "waterPump":
    case "hydroGenerator":
    case "oilGenerator":
    case "lavaGenerator":
    case "tank":
    case "bigTank":
    case "accumulator":
    case "solarPanel":
    case "batteryBank":
    case "batteryBank2":
    case "lamp":
    case "fence":
    case "sign":
    case "powerPole":
    case "bigPowerPole":
      return false;
    case "silo":
      return totalOf(b.storage) < SILO_CAPACITY;
    case "trainStation":
      return totalOf(b.storage) < STATION_CAPACITY;
    case "chest":
    case "storageTerminal":
      return true;
    case "wasteStorage":
      return item === "nuclearWaste" && totalOf(b.storage) < WASTE_CAPACITY;
    case "splitter":
      return totalOf(b.input) < 12 && (fromDir === undefined || fromDir === b.dir);
    case "merger":
      return totalOf(b.input) < 12 && (fromDir === undefined || fromDir !== ((b.dir + 2) % 4));
    case "miner":
      return false;
  }
}

export function deliver(b: Building, item: ItemId): void {
  if (b.kind === "chest" || b.kind === "storageTerminal" || b.kind === "wasteStorage" || b.kind === "silo" || b.kind === "trainStation") b.storage[item] = (b.storage[item] ?? 0) + 1;
  else if (
    item !== "ice" &&
    (b.kind === "generator" || b.kind === "fuelGenerator" || b.kind === "nuclearReactor" ||
    b.kind === "fusionReactor" || b.kind === "voidGenerator")
  ) b.fuel += item === "solidFuel" ? 3 : 1; // prensado: vale por 3 carvões
  else b.input[item] = (b.input[item] ?? 0) + 1;
}

export function totalOf(rec: Partial<Record<ItemId, number>>): number {
  let n = 0;
  for (const v of Object.values(rec)) n += v ?? 0;
  return n;
}

export function firstItem(rec: Partial<Record<ItemId, number>>): ItemId | null {
  for (const [k, v] of Object.entries(rec)) {
    if ((v ?? 0) > 0) return k as ItemId;
  }
  return null;
}

// ---------- inventory & costs ----------

/** Items the player can spend: personal inventory + everything in chests. */
export function availableOf(s: GameState, item: ItemId): number {
  let n = s.inventory[item] ?? 0;
  for (const b of s.buildings) if (b.kind === "chest" || b.kind === "storageTerminal" || b.kind === "silo") n += b.storage[item] ?? 0;
  return n;
}

export function missingCost(s: GameState, cost: Cost): Cost {
  if (s.creative) return {}; // creative mode: building is free
  const missing: Cost = {};
  for (const [k, v] of Object.entries(cost)) {
    const need = v ?? 0;
    const have = availableOf(s, k as ItemId);
    if (have < need) missing[k as ItemId] = need - have;
  }
  return missing;
}
export function canAfford(s: GameState, cost: Cost): boolean {
  return Object.keys(missingCost(s, cost)).length === 0;
}

/** Pay from inventory first, then chests. Caller checks canAfford first. */
export function payCost(s: GameState, cost: Cost): void {
  if (s.creative) return; // creative mode never touches the stock
  for (const [k, v] of Object.entries(cost)) {
    const item = k as ItemId;
    let need = v ?? 0;
    const fromInv = Math.min(need, s.inventory[item] ?? 0);
    s.inventory[item] = (s.inventory[item] ?? 0) - fromInv;
    need -= fromInv;
    for (const b of s.buildings) {
      if (need <= 0) break;
      if (b.kind !== "chest" && b.kind !== "storageTerminal" && b.kind !== "silo") continue;
      const take = Math.min(need, b.storage[item] ?? 0);
      b.storage[item] = (b.storage[item] ?? 0) - take;
      need -= take;
    }
  }
  s.inventoryCoal = s.inventory.coal ?? 0;
}

/** Demolish refund / mission reward: straight into the personal inventory. */
export function grantItems(s: GameState, cost: Cost): void {
  if (s.creative) return; // demolishing/rewards in creative don't inflate stock
  for (const [k, v] of Object.entries(cost)) {
    const item = k as ItemId;
    s.inventory[item] = (s.inventory[item] ?? 0) + (v ?? 0);
  }
  s.inventoryCoal = s.inventory.coal ?? 0;
}

/** Equip/remove/swap the module in a machine's single slot. The old
 *  module returns to stock and the new one is paid from stock (free in
 *  creative); crafting progress and buffers are never touched. */
export function setBuildingModule(
  s: GameState,
  b: Building,
  next: ModuleKind | null,
): { ok: boolean; reason: string } {
  if (!canUseModule(b.kind)) return { ok: false, reason: "Esta máquina não tem slot de módulo." };
  if ((b.module ?? null) === next) return { ok: true, reason: "" };
  if (next && !s.creative && !s.freeMode && !hasResearch(s, "modules")) {
    return { ok: false, reason: "Pesquise Módulos de máquina (nível 4) na tela Progresso." };
  }
  if (next && !canAfford(s, { [MODULE_ITEM[next]]: 1 })) {
    return { ok: false, reason: `Falta 1 ${ITEM_LABEL[MODULE_ITEM[next]]} no estoque (fabrique na construtora).` };
  }
  if (b.module) grantItems(s, { [MODULE_ITEM[b.module]]: 1 });
  if (next) payCost(s, { [MODULE_ITEM[next]]: 1 });
  b.module = next;
  return { ok: true, reason: "" };
}

// ---------- drone pairs & communicating centrals ----------

/** Pair/channel of a drone pad ("A" when unnamed / from an old save).
 *  Pads only ever fly to pads of the SAME channel: A with A, B with B,
 *  "Minério" with "Minério" — the player names the pair in the panel. */
export function droneChannelOf(b: Building): string {
  const ch = typeof b.droneChannel === "string" ? b.droneChannel.trim() : "";
  return ch || "A";
}
/** Stable badge colours per channel name, so a pair reads at a glance
 *  on the pad and on the drone in flight. */
export const DRONE_CHANNEL_COLORS = [
  "#ffd970", "#2ec4d6", "#e85ad0", "#8fe388", "#f08c2e", "#b45ae8", "#ff8589", "#7ee0c8",
];
export function droneChannelColor(channel: string): string {
  let h = 0;
  for (let i = 0; i < channel.length; i++) h = (h * 31 + channel.charCodeAt(i)) >>> 0;
  return DRONE_CHANNEL_COLORS[h % DRONE_CHANNEL_COLORS.length] ?? "#ffd970";
}

/** The "central" is the Central de estoque (storageTerminal): every
 *  central in the world communicates and shares ONE network stock, so
 *  the player accesses the same items from any central, however far.
 *  Chests stay local (their stock still pays construction, as always,
 *  but only a central shows/withdraws the shared network and only a
 *  central can be fed by dumping every chest into it). The shared
 *  stock physically lives spread across the centrals' own storage —
 *  no migration, nothing moves until the player asks, and demolishing
 *  a central refunds exactly what was inside it. */
export function centralsOf(s: GameState): Building[] {
  return s.buildings.filter((b) => b.kind === "storageTerminal");
}
/** Shared stock of the whole central network, summed over centrals. */
export function centralStock(s: GameState): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  for (const b of s.buildings) {
    if (b.kind !== "storageTerminal") continue;
    for (const [k, v] of Object.entries(b.storage)) {
      if ((v ?? 0) > 0) out[k as ItemId] = (out[k as ItemId] ?? 0) + (v ?? 0);
    }
  }
  return out;
}
export function centralTotal(s: GameState): number {
  return totalOf(centralStock(s));
}
/** Everything sitting in local chests right now (items, not buildings). */
export function chestTotal(s: GameState): number {
  let n = 0;
  for (const b of s.buildings) if (b.kind === "chest") n += totalOf(b.storage);
  return n;
}
/** Dump EVERY chest into this central: concentrates all chest stock in
 *  the central network. Conservation is exact — items only move. */
export function dumpChestsToCentral(s: GameState, central: Building): number {
  let moved = 0;
  for (const b of s.buildings) {
    if (b.kind !== "chest") continue;
    for (const [k, v] of Object.entries(b.storage)) {
      const n = v ?? 0;
      if (n <= 0) continue;
      central.storage[k as ItemId] = (central.storage[k as ItemId] ?? 0) + n;
      moved += n;
    }
    b.storage = {};
  }
  return moved;
}
/** Send one chest's whole content to the first central. 0 if no central. */
export function sendChestToCentral(s: GameState, chest: Building): number {
  const central = centralsOf(s)[0];
  if (!central) return 0;
  let moved = 0;
  for (const [k, v] of Object.entries(chest.storage)) {
    const n = v ?? 0;
    if (n <= 0) continue;
    central.storage[k as ItemId] = (central.storage[k as ItemId] ?? 0) + n;
    moved += n;
  }
  chest.storage = {};
  return moved;
}
/** Withdraw up to n of an item from the central network into the
 *  player's personal stock (this central first, then the others).
 *  Returns how many actually moved. */
export function withdrawFromCentrals(
  s: GameState,
  item: ItemId,
  n: number,
  prefer?: Building,
): number {
  let need = Math.max(0, Math.floor(n));
  const ordered = centralsOf(s).sort(
    (a, b) => Number(b.id === prefer?.id) - Number(a.id === prefer?.id) || a.id - b.id,
  );
  let taken = 0;
  for (const b of ordered) {
    if (need <= 0) break;
    const take = Math.min(need, b.storage[item] ?? 0);
    if (take > 0) {
      b.storage[item] = (b.storage[item] ?? 0) - take;
      need -= take;
      taken += take;
    }
  }
  if (taken > 0) {
    s.inventory[item] = (s.inventory[item] ?? 0) + taken;
    s.inventoryCoal = s.inventory.coal ?? 0;
  }
  return taken;
}
/** Guard the player's whole personal stock in this central. */
export function depositInventoryToCentral(s: GameState, central: Building): number {
  let moved = 0;
  for (const [k, v] of Object.entries(s.inventory)) {
    const n = v ?? 0;
    if (n <= 0) continue;
    central.storage[k as ItemId] = (central.storage[k as ItemId] ?? 0) + n;
    s.inventory[k as ItemId] = 0;
    moved += n;
  }
  s.inventoryCoal = s.inventory.coal ?? 0;
  return moved;
}
/** Take one item out of the central network (this central first) for
 *  the belt output. Returns the item taken, or null when empty. */
export function takeFromCentralNetwork(s: GameState, prefer: Building): ItemId | null {
  const ordered = centralsOf(s).sort(
    (a, b) => Number(b.id === prefer.id) - Number(a.id === prefer.id) || a.id - b.id,
  );
  for (const b of ordered) {
    const item = firstItem(b.storage);
    if (item) {
      b.storage[item] = (b.storage[item] ?? 0) - 1;
      return item;
    }
  }
  return null;
}
/** Put one item back into a central (belt output could not leave). */
export function returnToCentral(central: Building, item: ItemId): void {
  central.storage[item] = (central.storage[item] ?? 0) + 1;
}

export function costText(cost: Cost): string {
  const parts = Object.entries(cost)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k, v]) => `${v} ${ITEM_SHORT[k as ItemId]}`);
  return parts.length ? parts.join(" + ") : "grátis";
}

export function addCosts(...costs: Cost[]): Cost {
  const out: Cost = {};
  for (const c of costs) {
    for (const [k, v] of Object.entries(c)) {
      const item = k as ItemId;
      out[item] = (out[item] ?? 0) + (v ?? 0);
    }
  }
  return out;
}

// ---------- blueprints ----------

export function captureBlueprint(
  s: GameState,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  name: string,
): Blueprint | null {
  let minX = Math.min(x0, x1);
  let minY = Math.min(y0, y1);
  let maxX = Math.max(x0, x1);
  let maxY = Math.max(y0, y1);
  // a 2x2 building touched by the rectangle joins whole: the module
  // grows to its footprint instead of silently leaving it behind
  const touched = s.buildings.filter((b) => {
    const size = buildingSize(b.kind);
    return b.x <= maxX && b.x + size - 1 >= minX && b.y <= maxY && b.y + size - 1 >= minY;
  });
  for (const b of touched) {
    const size = buildingSize(b.kind);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + size - 1);
    maxY = Math.max(maxY, b.y + size - 1);
  }
  const buildings = touched.map((b) => ({
    kind: b.kind, dx: b.x - minX, dy: b.y - minY, dir: b.dir, recipe: b.recipe,
    module: b.module ?? null, trainMode: b.trainMode, droneChannel: b.droneChannel,
    centralOutput: b.centralOutput,
    off: b.off,
  }));
  const belts = s.belts
    .filter((b) => b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY)
    .map((b) => ({ dx: b.x - minX, dy: b.y - minY, dir: b.dir, tier: b.tier, elev: b.elev === true ? true : undefined }));
  const pipes = s.pipes
    .filter((pp) => pp.x >= minX && pp.x <= maxX && pp.y >= minY && pp.y <= maxY)
    .map((pp) => ({ dx: pp.x - minX, dy: pp.y - minY, elev: pp.elev === true ? true : undefined, dir: pp.dir }));
  const rails = s.rails
    .filter((r) => r.x >= minX && r.x <= maxX && r.y >= minY && r.y <= maxY)
    .map((r) => ({ dx: r.x - minX, dy: r.y - minY }));
  const floors = s.floors
    .map((k) => k.split(",").map(Number))
    .filter(([fx = -1, fy = -1]) => fx >= minX && fx <= maxX && fy >= minY && fy <= maxY)
    .map(([fx = 0, fy = 0]) => ({ dx: fx - minX, dy: fy - minY }));
  const capturedIds = new Set(touched.map((b) => b.id));
  const cables = s.cables
    .filter((c) => capturedIds.has(c.a) && capturedIds.has(c.b))
    .map((c) => {
      const a = buildingById(s, c.a)!;
      const b = buildingById(s, c.b)!;
      return { ax: a.x - minX, ay: a.y - minY, bx: b.x - minX, by: b.y - minY };
    });
  if (!buildings.length && !belts.length && !pipes.length && !rails.length) return null;
  return {
    id: s.nextId++,
    name,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
    buildings,
    belts,
    pipes,
    rails,
    floors,
    cables,
  };
}

export interface PlacedBlueprint {
  w: number;
  h: number;
  buildings: BlueprintBuilding[];
  belts: BlueprintBelt[];
  pipes: Array<{ dx: number; dy: number; elev?: boolean; dir?: Dir }>;
  rails: Array<{ dx: number; dy: number }>;
  floors: Array<{ dx: number; dy: number }>;
  cables: Array<{ ax: number; ay: number; bx: number; by: number }>;
}

/** Rotate a blueprint 0..3 quarter turns clockwise. */
export function rotateBlueprint(bp: Blueprint, rot: number): PlacedBlueprint {
  let cur: PlacedBlueprint = { w: bp.w, h: bp.h, buildings: bp.buildings, belts: bp.belts, pipes: bp.pipes ?? [], rails: bp.rails ?? [], floors: bp.floors ?? [], cables: bp.cables ?? [] };
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) {
    const h = cur.h;
    cur = {
      w: cur.h,
      h: cur.w,
      buildings: cur.buildings.map((b) => ({
        ...b,
        // 2×2 footprints rotate as a block: anchor shifts by the extra cell
        dx: h - buildingSize(b.kind) - b.dy,
        dy: b.dx,
        dir: ((b.dir + 1) % 4) as Dir,
      })),
      belts: cur.belts.map((b) => ({
        ...b,
        dx: h - 1 - b.dy,
        dy: b.dx,
        dir: ((b.dir + 1) % 4) as Dir,
      })),
      pipes: cur.pipes.map((pp) => ({ ...pp, dx: h - 1 - pp.dy, dy: pp.dx, dir: pp.dir !== undefined ? (((pp.dir + 1) % 4) as Dir) : undefined })),
      rails: cur.rails.map((r) => ({ dx: h - 1 - r.dy, dy: r.dx })),
      floors: cur.floors.map((f) => ({ dx: h - 1 - f.dy, dy: f.dx })),
      cables: cur.cables.map((c) => ({
        ax: h - 1 - c.ay, ay: c.ax, bx: h - 1 - c.by, by: c.bx,
      })),
    };
  }
  return cur;
}

export function blueprintCost(bp: Blueprint): Cost {
  const costs: Cost[] = [];
  for (const b of bp.buildings) {
    costs.push(BUILD_COST[b.kind]);
    if (b.module) costs.push({ [MODULE_ITEM[b.module]]: 1 });
  }
  for (const b of bp.belts) costs.push(b.elev ? BELT_BRIDGE_COST : BELT_COST[b.tier]);
  for (const pp of bp.pipes ?? []) costs.push(pp.elev ? PIPE_BRIDGE_COST : PIPE_COST);
  for (const _r of bp.rails ?? []) costs.push(RAIL_COST);
  for (const _f of bp.floors ?? []) costs.push(FLOOR_COST);
  for (const c of bp.cables ?? []) {
    costs.push({ copperWire: Math.max(1, Math.ceil(Math.hypot(c.bx - c.ax, c.by - c.ay))) });
  }
  return addCosts(...costs);
}

/** Exact cost of pasting HERE: floors already painted (or unpaintable,
 *  e.g. under the module on a lake edge) are not charged again, so a
 *  paste never eats items for pieces it does not place. */
export function blueprintPasteCost(
  s: GameState,
  bp: Blueprint,
  ox: number,
  oy: number,
  rot: number,
): Cost {
  const placed = rotateBlueprint(bp, rot);
  const costs: Cost[] = [];
  for (const b of placed.buildings) {
    costs.push(BUILD_COST[b.kind]);
    if (b.module) costs.push({ [MODULE_ITEM[b.module]]: 1 });
  }
  for (const b of placed.belts) costs.push(b.elev ? BELT_BRIDGE_COST : BELT_COST[b.tier]);
  for (const pp of placed.pipes) costs.push(pp.elev ? PIPE_BRIDGE_COST : PIPE_COST);
  for (const _r of placed.rails) costs.push(RAIL_COST);
  for (const f of placed.floors) {
    if (canPlaceFloor(s, ox + f.dx, oy + f.dy)) costs.push(FLOOR_COST);
  }
  for (const c of placed.cables) {
    costs.push({ copperWire: Math.max(1, Math.ceil(Math.hypot(c.bx - c.ax, c.by - c.ay))) });
  }
  return addCosts(...costs);
}

export function canPasteBlueprint(
  s: GameState,
  bp: Blueprint,
  ox: number,
  oy: number,
  rot: number,
): { ok: boolean; reason: string } {
  setActiveWorld(s);
  const placed = rotateBlueprint(bp, rot);
  // internal overlap (2×2 footprints vs belts/pipes of the module itself)
  const occupied = new Set<string>();
  for (const b of placed.buildings) {
    const size = buildingSize(b.kind);
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      const k = key(b.dx + dx, b.dy + dy);
      if (occupied.has(k)) return { ok: false, reason: "Algum bloco do blueprint está ocupado ou bloqueado." };
      occupied.add(k);
    }
  }
  // layer-aware internal overlap: ground belt/pipe share no cell with
  // each other or a building; the raised deck (elevador) may cross over
  // the module's own ground line, but never over its buildings, and the
  // deck itself holds one structure per cell
  const groundTaken = new Set<string>();
  const deckTaken = new Set<string>();
  for (const b of placed.belts) {
    const k = key(b.dx, b.dy);
    if (occupied.has(k)) return { ok: false, reason: "Alguma esteira do blueprint cai num bloco ocupado." };
    const taken = b.elev ? deckTaken : groundTaken;
    if (taken.has(k)) return { ok: false, reason: "Alguma esteira do blueprint cai num bloco ocupado." };
    taken.add(k);
  }
  for (const pp of placed.pipes) {
    const k = key(pp.dx, pp.dy);
    if (occupied.has(k)) return { ok: false, reason: "Algum cano do blueprint cai num bloco ocupado." };
    const taken = pp.elev ? deckTaken : groundTaken;
    if (taken.has(k)) return { ok: false, reason: "Algum cano do blueprint cai num bloco ocupado." };
    taken.add(k);
  }
  for (const r of placed.rails) {
    const k = key(r.dx, r.dy);
    if (occupied.has(k) || groundTaken.has(k)) return { ok: false, reason: "Algum trilho do blueprint cai num bloco ocupado." };
    groundTaken.add(k);
  }
  for (const b of placed.buildings) {
    const x = ox + b.dx;
    const y = oy + b.dy;
    if (!inGrid(x, y) || !inGrid(x + buildingSize(b.kind) - 1, y + buildingSize(b.kind) - 1)) return { ok: false, reason: "O blueprint sai do mapa aí." };
    if (!canPlaceBuilding(s, b.kind, x, y)) {
      return {
        ok: false,
        reason: !buildingUnlocked(s, b.kind)
          ? `O blueprint tem ${BUILDING_LABEL[b.kind]}, ainda bloqueado neste nível/pesquisa.`
          : b.kind === "miner"
            ? "A mineradora do blueprint precisa cair sobre um nó de minério livre."
            : "Algum bloco do blueprint está ocupado ou bloqueado.",
      };
    }
  }
  for (const b of placed.belts) {
    const x = ox + b.dx;
    const y = oy + b.dy;
    const ok = b.elev
      ? inGrid(x, y) && canPlaceBeltBridge(s, x, y)
      : inGrid(x, y) && canPlaceBelt(s, x, y) && !beltAt(s, x, y);
    if (!ok) {
      return { ok: false, reason: "Alguma esteira do blueprint cai num bloco ocupado." };
    }
  }
  for (const pp of placed.pipes) {
    const x = ox + pp.dx;
    const y = oy + pp.dy;
    const ok = pp.elev
      ? inGrid(x, y) && canPlacePipeBridge(s, x, y)
      : inGrid(x, y) && canPlacePipe(s, x, y) && !pipeAt(s, x, y);
    if (!ok) {
      return { ok: false, reason: "Algum cano do blueprint cai num bloco ocupado." };
    }
  }
  for (const r of placed.rails) {
    const x = ox + r.dx;
    const y = oy + r.dy;
    if (!inGrid(x, y) || railAt(s, x, y) || !canPlaceRail(s, x, y)) {
      return { ok: false, reason: "Algum trilho do blueprint cai num bloco ocupado." };
    }
  }
  const missing = missingCost(s, blueprintPasteCost(s, bp, ox, oy, rot));
  if (Object.keys(missing).length) {
    return { ok: false, reason: `Faltam itens para colar: ${costText(missing)}.` };
  }
  return { ok: true, reason: "" };
}

/** Paste after canPasteBlueprint passes; pays the summed cost. */
export function pasteBlueprint(s: GameState, bp: Blueprint, ox: number, oy: number, rot: number): void {
  setActiveWorld(s);
  const placed = rotateBlueprint(bp, rot);
  payCost(s, blueprintPasteCost(s, bp, ox, oy, rot));
  const placedByAnchor = new Map<string, number>();
  for (const b of placed.buildings) {
    const nb = makeBuilding(s.nextId++, b.kind, ox + b.dx, oy + b.dy, b.dir);
    nb.recipe = b.recipe;
    nb.module = b.module ?? null;
    if (b.trainMode) nb.trainMode = b.trainMode;
    if (b.droneChannel) nb.droneChannel = b.droneChannel;
    if (b.centralOutput !== undefined) nb.centralOutput = b.centralOutput;
    if (b.off !== undefined) nb.off = b.off;
    s.buildings.push(nb);
    placedByAnchor.set(key(b.dx, b.dy), nb.id);
  }
  for (const c of placed.cables) {
    const a = placedByAnchor.get(key(c.ax, c.ay));
    const b = placedByAnchor.get(key(c.bx, c.by));
    if (a !== undefined && b !== undefined && a !== b) {
      s.cables.push({ id: s.nextId++, a, b });
    }
  }
  for (const b of placed.belts) {
    s.belts.push({ x: ox + b.dx, y: oy + b.dy, dir: b.dir, tier: b.tier, elev: b.elev === true ? true : undefined });
  }
  for (const pp of placed.pipes) {
    s.pipes.push({ x: ox + pp.dx, y: oy + pp.dy, oil: 0, fluid: null, elev: pp.elev === true ? true : undefined, dir: pp.dir });
  }
  for (const r of placed.rails) {
    s.rails.push({ x: ox + r.dx, y: oy + r.dy });
  }
  if (placed.rails.length) dedupeTrains(s); // pasted rails may join two lines
  for (const f of placed.floors) {
    const k = key(ox + f.dx, oy + f.dy);
    if (!s.floors.includes(k) && canPlaceFloor(s, ox + f.dx, oy + f.dy)) s.floors.push(k);
  }
}

// ---------- power: poles, cables and separate networks ----------
// Machines only run inside the coverage radius of a pole whose network
// (poles + generators + accumulators joined by cables) has generation.
// Each network balances on its own: overload slows only that network.
// Belts and pipes draw nothing — cables are for machines.

export interface PowerNetwork {
  /** display number, 1-based, stable by lowest node id */
  id: number;
  nodeIds: number[];
  poleIds: number[];
  generatorIds: number[];
  /** generators in this network generating at reduced yield (4th+ of type) */
  reducedGeneratorIds: number[];
  accumulatorIds: number[];
  /** battery banks (N4) in this network */
  batteryIds: number[];
  /** all energy storage (batteries + accumulators) in this network */
  storageIds: number[];
  /** consumer buildings assigned to this network */
  machineIds: number[];
  capacity: number;
  demand: number;
  /** MW solar panels in this network are generating right now */
  solarMw: number;
  /** MW currently supplied by storage in this network */
  discharge: number;
  accumulatorCharge: number;
  /** total stored energy (batteries + accumulators) */
  storageCharge: number;
  /** 0..1 speed multiplier for machines in this network */
  factor: number;
  overloaded: boolean;
}

export interface BuildingPower {
  networkId: number | null;
  connected: boolean;
  factor: number;
}

export interface PowerNetworks {
  networks: PowerNetwork[];
  byBuilding: Map<number, BuildingPower>;
  capacity: number;
  demand: number;
  factor: number;
  discharge: number;
  accumulatorCharge: number;
  storageCharge: number;
  solarMw: number;
  unconnectedMachines: number;
  /** generators generating at reduced yield (4th+ of their type) */
  reducedGeneratorIds: number[];
  /** yield (multiplier/rank) of every generator, for panel/report */
  yieldByGenerator: Map<number, GeneratorYield>;
  /** per-type generation with diminishing returns, for panel/report */
  generatorCap: GeneratorCapInfo[];
}

export function computePowerNetworks(s: GameState): PowerNetworks {
  setActiveWorld(s); // lake/well/lava checks read this world
  const nodes = s.buildings.filter((b) => isPowerNode(b.kind));
  const nodeIndex = new Map<number, number>();
  nodes.forEach((b, i) => nodeIndex.set(b.id, i));
  const parent = nodes.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while ((parent[root] ?? root) !== root) root = parent[root] ?? root;
    let cur = i;
    while ((parent[cur] ?? cur) !== root) {
      const next = parent[cur] ?? cur;
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  for (const cable of s.cables) {
    const ai = nodeIndex.get(cable.a);
    const bi = nodeIndex.get(cable.b);
    if (ai === undefined || bi === undefined) continue;
    const ra = find(ai);
    const rb = find(bi);
    if (ra !== rb) parent[ra] = rb;
  }
  // group nodes into networks, numbered by lowest node id for stability
  const groups = new Map<number, Building[]>();
  nodes.forEach((b, i) => {
    const root = find(i);
    const arr = groups.get(root);
    if (arr) arr.push(b);
    else groups.set(root, [b]);
  });
  const groupMinId = (g: Building[]) => {
    let m = Infinity;
    for (const b of g) if (b.id < m) m = b.id;
    return m;
  };
  const sortedGroups = [...groups.values()].sort((g1, g2) => groupMinId(g1) - groupMinId(g2));
  // Diminishing returns per type across the WHOLE world (all networks
  // summed): the 4th generator of a type contributes half its MW here
  // and burns proportionally slower in the sim, the 5th a quarter, …
  const capEntries: GeneratorCapEntry[] = [];
  for (const group of sortedGroups) {
    const hasPole = group.some((b) => b.kind === "powerPole" || b.kind === "bigPowerPole");
    for (const b of group) {
      if (isGeneratorKind(b.kind)) capEntries.push({ b, output: generatorOutputMw(s, b), hasPole });
    }
  }
  const yieldByGenerator = generatorYields(capEntries);
  const reducedIds = new Set(
    capEntries
      .filter((e) => e.output > 0 && (yieldByGenerator.get(e.b.id)?.multiplier ?? 1) < 1)
      .map((e) => e.b.id),
  );
  const generatorCap: GeneratorCapInfo[] = GENERATOR_KINDS.flatMap((kind) => {
    const ofKind = capEntries.filter((e) => e.b.kind === kind);
    if (!ofKind.length) return [];
    const generating = ofKind.filter((e) => e.output > 0);
    const reduced = generating.filter((e) => reducedIds.has(e.b.id)).length;
    return [{
      kind,
      total: ofKind.length,
      generating: generating.length,
      reduced,
      mw: generating.reduce(
        (sum, e) => sum + e.output * (yieldByGenerator.get(e.b.id)?.multiplier ?? 1),
        0,
      ),
      diminishing: reduced > 0,
    }];
  });
  // generator output was already computed for the yield ranking above;
  // reuse it instead of re-checking every generator a second time
  const outputById = new Map<number, number>();
  for (const e of capEntries) {
    outputById.set(e.b.id, e.output * (yieldByGenerator.get(e.b.id)?.multiplier ?? 1));
  }
  const networks: PowerNetwork[] = sortedGroups.map((group, i) => {
    let capacity = 0;
    let solarMw = 0;
    let accumulatorCharge = 0;
    let storageCharge = 0;
    for (const b of group) {
      if (isGeneratorKind(b.kind)) {
        const out = outputById.get(b.id) ?? 0;
        capacity += out;
        if (b.kind === "solarPanel") solarMw += out;
      }
      if (b.kind === "accumulator") accumulatorCharge += Math.max(0, b.charge);
      if (isStorageKind(b.kind)) storageCharge += Math.max(0, b.charge);
    }
    return {
      id: i + 1,
      nodeIds: group.map((b) => b.id),
      poleIds: group.filter((b) => b.kind === "powerPole" || b.kind === "bigPowerPole").map((b) => b.id),
      generatorIds: group.filter((b) => isGeneratorKind(b.kind)).map((b) => b.id),
      reducedGeneratorIds: group.filter((b) => reducedIds.has(b.id)).map((b) => b.id),
      accumulatorIds: group.filter((b) => b.kind === "accumulator").map((b) => b.id),
      batteryIds: group.filter((b) => b.kind === "batteryBank" || b.kind === "batteryBank2").map((b) => b.id),
      storageIds: group.filter((b) => isStorageKind(b.kind)).map((b) => b.id),
      machineIds: [],
      capacity,
      demand: 0,
      solarMw,
      discharge: 0,
      accumulatorCharge,
      storageCharge,
      factor: 1,
      overloaded: false,
    };
  });
  const networkOfNode = new Map<number, PowerNetwork>();
  networks.forEach((net) => net.nodeIds.forEach((id) => networkOfNode.set(id, net)));
  const nodeById = new Map<number, Building>();
  for (const b of nodes) nodeById.set(b.id, b);

  // spatial buckets of poles so coverage checks stay cheap in a big
  // world (numeric bucket keys: this runs every sim tick and HUD frame,
  // so string keys here were pure garbage-collector pressure)
  const BUCKET = 8;
  const poleBuckets = new Map<number, Building[]>();
  for (const b of nodes) {
    if (b.kind !== "powerPole" && b.kind !== "bigPowerPole") continue;
    const k = Math.floor(b.x / BUCKET) * 64 + Math.floor(b.y / BUCKET);
    const arr = poleBuckets.get(k);
    if (arr) arr.push(b);
    else poleBuckets.set(k, [b]);
  }
  const coveringNetworks = (b: Building): PowerNetwork[] => {
    const c = buildingCenter(b);
    const bx = Math.floor(c.x / BUCKET);
    const by = Math.floor(c.y / BUCKET);
    const found = new Map<number, PowerNetwork>();
    for (let gy = by - 1; gy <= by + 1; gy++) {
      for (let gx = bx - 1; gx <= bx + 1; gx++) {
        for (const pole of poleBuckets.get(gx * 64 + gy) ?? []) {
          const pc = buildingCenter(pole);
          if (Math.hypot(pc.x - c.x, pc.y - c.y) <= poleRadius(pole.kind)) {
            const net = networkOfNode.get(pole.id);
            if (net) found.set(net.id, net);
          }
        }
      }
    }
    return [...found.values()];
  };

  const byBuilding = new Map<number, BuildingPower>();
  for (const net of networks) {
    for (const id of net.nodeIds) byBuilding.set(id, { networkId: net.id, connected: true, factor: 1 });
  }
  const infinite = s.creative && s.creativePower;
  let unconnectedMachines = 0;
  for (const b of s.buildings) {
    const demand = consumerDemand(b);
    if (demand <= 0) continue;
    const covering = coveringNetworks(b);
    if (!covering.length) {
      unconnectedMachines += 1;
      byBuilding.set(b.id, { networkId: null, connected: infinite, factor: infinite ? 1 : 0 });
      continue;
    }
    // covered by several networks: join the one generating the most
    covering.sort((n1, n2) => n2.capacity - n1.capacity || n1.id - n2.id);
    const net = covering[0]!;
    net.demand += demand;
    net.machineIds.push(b.id);
    byBuilding.set(b.id, { networkId: net.id, connected: true, factor: 1 });
  }
  let capacity = 0;
  let demand = 0;
  let discharge = 0;
  let accumulatorCharge = 0;
  let storageCharge = 0;
  let solarMw = 0;
  for (const net of networks) {
    if (net.storageCharge > 1 && net.demand > net.capacity) {
      // each charged storage contributes its own discharge rate
      // (battery 30 MW, accumulator 120 MW); several sum
      let rate = 0;
      for (const id of net.storageIds) {
        const b = nodeById.get(id);
        if (b && b.charge > 1) rate += storageDischargeMw(b.kind);
      }
      net.discharge = Math.min(net.demand - net.capacity, rate, net.storageCharge);
      net.capacity += net.discharge;
    }
    net.factor = infinite || net.demand <= 0 ? 1 : Math.min(1, net.capacity / net.demand);
    net.overloaded = !infinite && net.demand > net.capacity && net.demand > 0;
    for (const id of net.machineIds) {
      const bp = byBuilding.get(id);
      if (bp) bp.factor = net.factor;
    }
    for (const id of net.nodeIds) {
      const bp = byBuilding.get(id);
      if (bp) bp.factor = net.factor;
    }
    capacity += net.capacity;
    demand += net.demand;
    discharge += net.discharge;
    accumulatorCharge += net.accumulatorCharge;
    storageCharge += net.storageCharge;
    solarMw += net.solarMw;
  }
  return {
    networks,
    byBuilding,
    capacity,
    demand,
    factor: infinite || demand <= 0 ? 1 : Math.min(1, capacity / demand),
    discharge,
    accumulatorCharge,
    storageCharge,
    solarMw,
    unconnectedMachines,
    reducedGeneratorIds: [...reducedIds],
    yieldByGenerator,
    generatorCap,
  };
}

export interface PowerInfo {
  capacity: number;
  demand: number;
  factor: number; // 0..1 aggregate speed multiplier
  /** MW currently supplied by storage (batteries + accumulators) */
  discharge: number;
  /** total stored energy in accumulators */
  accumulatorCharge: number;
  /** total stored energy (batteries + accumulators) */
  storageCharge: number;
  /** MW solar panels are generating right now */
  solarMw: number;
  networks: PowerNetwork[];
  byBuilding: Map<number, BuildingPower>;
  unconnectedMachines: number;
  /** generators generating at reduced yield (4th+ of their type) */
  reducedGeneratorIds: number[];
  /** yield (multiplier/rank) of every generator, for panel/report */
  yieldByGenerator: Map<number, GeneratorYield>;
  /** per-type generation with diminishing returns, for panel/report */
  generatorCap: GeneratorCapInfo[];
}

/** Aggregate view (HUD totals, stats) over the separate networks. */
export function powerInfo(s: GameState): PowerInfo {
  const nets = computePowerNetworks(s);
  return {
    capacity: nets.capacity,
    demand: nets.demand,
    factor: nets.factor,
    discharge: nets.discharge,
    accumulatorCharge: nets.accumulatorCharge,
    storageCharge: nets.storageCharge,
    solarMw: nets.solarMw,
    networks: nets.networks,
    byBuilding: nets.byBuilding,
    unconnectedMachines: nets.unconnectedMachines,
    reducedGeneratorIds: nets.reducedGeneratorIds,
    yieldByGenerator: nets.yieldByGenerator,
    generatorCap: nets.generatorCap,
  };
}

/** Wire cost of a cable between two node buildings (1 fio per cell). */
export function cableCost(a: Building, b: Building): Cost {
  const ca = buildingCenter(a);
  const cb = buildingCenter(b);
  return { copperWire: Math.max(1, Math.ceil(Math.hypot(cb.x - ca.x, cb.y - ca.y))) };
}
export function cableDistance(a: Building, b: Building): number {
  const ca = buildingCenter(a);
  const cb = buildingCenter(b);
  return Math.hypot(cb.x - ca.x, cb.y - ca.y);
}

/** Create a cable if legal; pays the wire cost (free in creative). */
export function createCable(
  s: GameState,
  aId: number,
  bId: number,
): { ok: boolean; reason: string; cost: Cost } {
  const a = buildingById(s, aId);
  const b = buildingById(s, bId);
  if (!a || !b || a.id === b.id || !isPowerNode(a.kind) || !isPowerNode(b.kind)) {
    return { ok: false, reason: "Ligue o cabo entre postes, geradores, painel solar ou bateria/acumulador.", cost: {} };
  }
  if (s.cables.some((c) => (c.a === aId && c.b === bId) || (c.a === bId && c.b === aId))) {
    return { ok: false, reason: "Esses dois já estão ligados por um cabo.", cost: {} };
  }
  const dist = cableDistance(a, b);
  const span = Math.min(nodeSpan(a.kind), nodeSpan(b.kind));
  if (dist > span) {
    return {
      ok: false,
      reason: `Longe demais: alcance de ${span} células (distância ${Math.ceil(dist)}). Coloque um poste no meio.`,
      cost: {},
    };
  }
  const cost = cableCost(a, b);
  if (!canAfford(s, cost)) {
    return { ok: false, reason: `Falta: ${costText(missingCost(s, cost))}`, cost };
  }
  payCost(s, cost);
  s.cables.push({ id: s.nextId++, a: aId, b: bId });
  return { ok: true, reason: "", cost };
}

/** Cable whose line passes near a cell (for demolish/inspect taps). */
export function cableAtCell(s: GameState, x: number, y: number): Cable | undefined {
  const px = x + 0.5;
  const py = y + 0.5;
  let best: Cable | undefined;
  let bestDist = 0.55;
  for (const cable of s.cables) {
    const a = buildingById(s, cable.a);
    const b = buildingById(s, cable.b);
    if (!a || !b) continue;
    const ca = buildingCenter(a);
    const cb = buildingCenter(b);
    const vx = cb.x - ca.x;
    const vy = cb.y - ca.y;
    const len2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((px - ca.x) * vx + (py - ca.y) * vy) / len2));
    const dist = Math.hypot(px - (ca.x + vx * t), py - (ca.y + vy * t));
    if (dist < bestDist) {
      bestDist = dist;
      best = cable;
    }
  }
  return best;
}

export interface DemolishPlan {
  buildingIds: number[];
  cableIds: number[];
  pipeKeys: string[];
  railKeys: string[];
  beltKeys: string[];
  floorKeys: string[];
  /** 2x2 buildings swept by a drag: highlighted, never deleted by the drag */
  protectedBuildingIds: number[];
  /** cells to paint red in the preview (building footprints expanded) */
  highlightCells: Array<{ x: number; y: number }>;
  protectedCells: Array<{ x: number; y: number }>;
  /** full refund the commit will grant (creative grants nothing) */
  refund: Cost;
  counts: { buildings: number; cables: number; pipes: number; rails: number; belts: number; floors: number };
  total: number;
}

/**
 * Plan a demolition over a set of cells without mutating anything, so the
 * UI can preview exactly what will go and the total refund before commit.
 * Per cell the priority matches the old single-cell demolish: building
 * (plus its cables), cable, raised deck (elevador), ground pipe, rail,
 * ground belt, floor. Belt/pipe keys carry the layer ("x,y,1" = deck). With includeLarge=false
 * (a drag sweep) 2x2 buildings (silo, big tank) are protected: reported
 * separately and left standing — deleting one takes a direct tap.
 */
export function planDemolish(
  s: GameState,
  cells: Array<{ x: number; y: number }>,
  includeLarge = true,
  allLayers = false,
): DemolishPlan {
  const buildingIds = new Set<number>();
  const cableIds = new Set<number>();
  const pipeKeys = new Set<string>();
  const railKeys = new Set<string>();
  const beltKeys = new Set<string>();
  const floorKeys = new Set<string>();
  const protectedBuildingIds = new Set<number>();
  const highlight = new Map<string, { x: number; y: number }>();
  const protectedCells = new Map<string, { x: number; y: number }>();
  const seenCells = new Set<string>();
  for (const cell of cells) {
    const ck = key(cell.x, cell.y);
    if (seenCells.has(ck) || !inGrid(cell.x, cell.y)) continue;
    seenCells.add(ck);
    const b = buildingAt(s, cell.x, cell.y);
    if (b) {
      const large = buildingSize(b.kind) > 1;
      const target = large && !includeLarge ? protectedCells : highlight;
      for (const c of buildingCells(b)) target.set(key(c.x, c.y), c);
      if (large && !includeLarge) protectedBuildingIds.add(b.id);
      else buildingIds.add(b.id);
      if (!allLayers) continue;
    }
    const cable = cableAtCell(s, cell.x, cell.y);
    if (cable) {
      cableIds.add(cable.id);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    // raised deck first (it is on top), then the ground line under it;
    // keys carry the layer ("x,y,1" = deck) so a crossing demolishes
    // one layer at a time on a tap, both on a drag sweep (allLayers)
    if (!b && pipeAt(s, cell.x, cell.y, true)) {
      pipeKeys.add(`${ck},1`);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    if (!b && beltAt(s, cell.x, cell.y, true)) {
      beltKeys.add(`${ck},1`);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    if (!b && pipeAt(s, cell.x, cell.y)) {
      pipeKeys.add(`${ck},0`);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    if (!b && railAt(s, cell.x, cell.y)) {
      railKeys.add(ck);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    if (!b && beltAt(s, cell.x, cell.y)) {
      beltKeys.add(`${ck},0`);
      highlight.set(ck, cell);
      if (!allLayers) continue;
    }
    if (s.floors.includes(ck)) {
      floorKeys.add(ck);
      highlight.set(ck, cell);
    }
  }
  // cables attached to demolished buildings go with them (and refund)
  for (const cable of s.cables) {
    if (buildingIds.has(cable.a) || buildingIds.has(cable.b)) cableIds.add(cable.id);
  }
  const refund: Cost = {};
  const addRefund = (cost: Cost) => {
    for (const [k, v] of Object.entries(cost)) {
      const item = k as ItemId;
      refund[item] = (refund[item] ?? 0) + (v ?? 0);
    }
  };
  for (const id of buildingIds) {
    const b = buildingById(s, id);
    if (!b) continue;
    addRefund(BUILD_COST[b.kind]);
    if (isExtractorKind(b.kind)) {
      if (b.level >= 2) addRefund(EXTRACTOR_UPGRADE_COST[2]);
      if (b.level >= 3) addRefund(EXTRACTOR_UPGRADE_COST[3]);
    } else if (b.level === 2) addRefund(b.kind === "dronePad" ? DRONE_UPGRADE_COST : UPGRADE_COST);
    if (b.module) addRefund({ [MODULE_ITEM[b.module]]: 1 });
    if (b.kind === "chest" || b.kind === "storageTerminal" || b.kind === "silo" || b.kind === "wasteStorage" || b.kind === "trainStation") {
      addRefund(b.storage); // contents come back, nothing is lost
    }
  }
  for (const id of cableIds) {
    const cable = s.cables.find((c) => c.id === id);
    if (!cable) continue;
    const a = buildingById(s, cable.a);
    const b = buildingById(s, cable.b);
    if (a && b) addRefund(cableCost(a, b));
  }
  for (const pk of pipeKeys) addRefund(pk.endsWith(",1") ? PIPE_BRIDGE_COST : PIPE_COST);
  for (const _k of railKeys) addRefund(RAIL_COST);
  for (const bk of beltKeys) {
    const [bx = 0, by = 0, layer = 0] = bk.split(",").map(Number);
    const belt = beltAt(s, bx, by, layer === 1);
    if (belt) addRefund(layer === 1 ? BELT_BRIDGE_COST : BELT_COST[belt.tier]);
  }
  // items riding a demolished belt layer come back to stock, like chest
  // contents — demolishing never eats cargo
  for (const it of s.items) {
    if (beltKeys.has(`${it.x},${it.y},${it.elev === true ? 1 : 0}`)) {
      addRefund({ [it.item]: 1 } as Cost);
    }
  }
  for (const _k of floorKeys) addRefund(FLOOR_COST);
  const counts = {
    buildings: buildingIds.size,
    cables: cableIds.size,
    pipes: pipeKeys.size,
    rails: railKeys.size,
    belts: beltKeys.size,
    floors: floorKeys.size,
  };
  return {
    buildingIds: [...buildingIds],
    cableIds: [...cableIds],
    pipeKeys: [...pipeKeys],
    railKeys: [...railKeys],
    beltKeys: [...beltKeys],
    floorKeys: [...floorKeys],
    protectedBuildingIds: [...protectedBuildingIds],
    highlightCells: [...highlight.values()],
    protectedCells: [...protectedCells.values()],
    refund,
    counts,
    total: counts.buildings + counts.cables + counts.pipes + counts.rails + counts.belts + counts.floors,
  };
}

/** Apply a demolition plan: refund in full, remove exactly the planned
 *  pieces. Demolishing a pole never deletes machines; they just lose
 *  connection. In creative nothing is granted back. */
export function applyDemolishPlan(s: GameState, plan: DemolishPlan): void {
  if (!plan.total) return;
  grantItems(s, plan.refund);
  const buildingIds = new Set(plan.buildingIds);
  const cableIds = new Set(plan.cableIds);
  const pipeKeys = new Set(plan.pipeKeys);
  const railKeys = new Set(plan.railKeys ?? []);
  const beltKeys = new Set(plan.beltKeys);
  const floorKeys = new Set(plan.floorKeys);
  s.cables = s.cables.filter((c) => !cableIds.has(c.id));
  s.buildings = s.buildings.filter((b) => !buildingIds.has(b.id));
  s.pipes = s.pipes.filter((pp) => !pipeKeys.has(`${pp.x},${pp.y},${pp.elev === true ? 1 : 0}`));
  s.rails = s.rails.filter((r) => !railKeys.has(key(r.x, r.y)));
  s.belts = s.belts.filter((belt) => !beltKeys.has(`${belt.x},${belt.y},${belt.elev === true ? 1 : 0}`));
  s.items = s.items.filter((i) => !beltKeys.has(`${i.x},${i.y},${i.elev === true ? 1 : 0}`));
  s.floors = s.floors.filter((fk) => !floorKeys.has(fk));
  // A train whose rail was demolished under it is never left stranded
  // as a ghost beside the line (which then looked like a duplicate
  // when a new train was bought): it rolls to the nearest remaining
  // rail cell, cargo aboard; with no rails left at all it is removed
  // with cargo returned and cost refunded, like a duplicate.
  if (railKeys.size && s.trains.length) {
    const railCells = new Set(s.rails.map((r) => key(r.x, r.y)));
    const survivors: Train[] = [];
    for (const tr of s.trains) {
      if (railCells.has(key(Math.floor(tr.x), Math.floor(tr.y)))) {
        survivors.push(tr);
        continue;
      }
      let best: Rail | null = null;
      let bestDist = Infinity;
      for (const r of s.rails) {
        const d = Math.hypot(r.x + 0.5 - tr.x, r.y + 0.5 - tr.y);
        if (d < bestDist) { bestDist = d; best = r; }
      }
      if (best) {
        tr.x = best.x + 0.5;
        tr.y = best.y + 0.5;
        tr.path = [];
        tr.phase = "idle";
        tr.wait = 0.5;
        tr.speed = 0;
        if (tr.stationId !== null && !s.buildings.some((b) => b.id === tr.stationId)) tr.stationId = null;
        survivors.push(tr);
      } else {
        if (tr.cargoItem && tr.cargoCount > 0) {
          s.inventory[tr.cargoItem] = (s.inventory[tr.cargoItem] ?? 0) + tr.cargoCount;
          s.inventoryCoal = s.inventory.coal ?? 0;
        }
        grantItems(s, TRAIN_COST);
      }
    }
    s.trains = survivors;
    dedupeTrains(s);
  }
  for (const robot of s.robots) {
    if (
      (robot.sourceId !== null && buildingIds.has(robot.sourceId)) ||
      (robot.targetId !== null && buildingIds.has(robot.targetId))
    ) {
      robot.phase = "idle";
      robot.task = null;
      robot.sourceId = null;
      robot.targetId = null;
      robot.path = [];
      robot.scan = 0.5;
    }
  }
}

/**
 * Demolish whatever is at a cell (Editar tool only in the UI): building
 * (plus its cables), cable, pipe, belt or floor. Refunds the full cost —
 * and stored contents — except in creative, where nothing is granted.
 */
export function demolishAtCell(
  s: GameState,
  x: number,
  y: number,
): { kind: "building" | "cable" | "pipe" | "belt" | "floor" | null; buildingId: number | null } {
  const plan = planDemolish(s, [{ x, y }], true);
  if (!plan.total) return { kind: null, buildingId: null };
  const kind = plan.buildingIds.length ? "building"
    : plan.cableIds.length ? "cable"
    : plan.pipeKeys.length ? "pipe"
    : plan.beltKeys.length ? "belt"
    : "floor";
  const buildingId = plan.buildingIds[0] ?? null;
  applyDemolishPlan(s, plan);
  return { kind, buildingId };
}

/**
 * v5 migration for pre-cable saves: the existing factory must keep running.
 * Poles are auto-placed (free) covering every consumer machine, then all
 * generators/accumulators/poles are wired into one network with free
 * cables, inserting intermediate poles when a span is too long.
 */
export function migratePower(s: GameState): { polesAdded: number; cablesAdded: number; uncovered: number } {
  let polesAdded = 0;
  let cablesAdded = 0;
  const consumers = s.buildings.filter((b) => consumerDemand(b) > 0);
  const coveredByPole = (b: Building, pole: Building) => {
    const c = buildingCenter(b);
    const pc = buildingCenter(pole);
    return Math.hypot(pc.x - c.x, pc.y - c.y) <= poleRadius(pole.kind);
  };
  const isCovered = (b: Building) =>
    s.buildings.some(
      (o) => (o.kind === "powerPole" || o.kind === "bigPowerPole") && coveredByPole(b, o),
    );
  let guard = 0;
  while (guard++ < 2000) {
    const uncovered = consumers.filter((b) => !isCovered(b));
    if (!uncovered.length) break;
    const target = uncovered[0]!;
    const tc = buildingCenter(target);
    let placed = false;
    for (const kind of ["powerPole", "bigPowerPole"] as const) {
      const radius = poleRadius(kind);
      const reach = Math.ceil(radius);
      let best: { x: number; y: number; gain: number; dist: number } | null = null;
      for (let cy = Math.floor(tc.y) - reach; cy <= Math.floor(tc.y) + reach; cy++) {
        for (let cx = Math.floor(tc.x) - reach; cx <= Math.floor(tc.x) + reach; cx++) {
          if (!canPlaceBuilding(s, kind, cx, cy)) continue;
          const probe = { ...target, kind, x: cx, y: cy } as Building;
          if (!coveredByPole(target, probe)) continue;
          const gain = uncovered.filter((b) => coveredByPole(b, probe)).length;
          const dist = Math.hypot(cx + 0.5 - tc.x, cy + 0.5 - tc.y);
          if (!best || gain > best.gain || (gain === best.gain && dist < best.dist)) {
            best = { x: cx, y: cy, gain, dist };
          }
        }
      }
      if (best) {
        s.buildings.push(makeBuilding(s.nextId++, kind, best.x, best.y, 0));
        polesAdded += 1;
        placed = true;
        break;
      }
    }
    if (!placed) break; // completely boxed in: leave it, player can fix
  }
  // wire every node into one network (closest pairs first, free cables)
  const nodesOf = () => s.buildings.filter((b) => isPowerNode(b.kind));
  guard = 0;
  while (guard++ < 3000) {
    const nodes = nodesOf();
    if (nodes.length < 2) break;
    const nets = computePowerNetworks(s);
    if (nets.networks.length <= 1) break;
    const netIdOf = new Map<number, number>();
    nets.networks.forEach((net) => net.nodeIds.forEach((id) => netIdOf.set(id, net.id)));
    let bestPair: { a: Building; b: Building; dist: number } | null = null;
    for (const a of nodes) {
      for (const b of nodes) {
        if (a.id >= b.id) continue;
        if (netIdOf.get(a.id) === netIdOf.get(b.id)) continue;
        const dist = cableDistance(a, b);
        if (!bestPair || dist < bestPair.dist) bestPair = { a, b, dist };
      }
    }
    if (!bestPair) break;
    const span = Math.min(nodeSpan(bestPair.a.kind), nodeSpan(bestPair.b.kind));
    if (bestPair.dist <= span) {
      s.cables.push({ id: s.nextId++, a: bestPair.a.id, b: bestPair.b.id });
      cablesAdded += 1;
      continue;
    }
    // too far: drop an intermediate pole near the midpoint and retry
    const ca = buildingCenter(bestPair.a);
    const cb = buildingCenter(bestPair.b);
    const mx = Math.floor((ca.x + cb.x) / 2);
    const my = Math.floor((ca.y + cb.y) / 2);
    let placed = false;
    for (let r = 0; r <= 8 && !placed; r++) {
      for (let dy = -r; dy <= r && !placed; dy++) {
        for (let dx = -r; dx <= r && !placed; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const kind = bestPair.dist > 16 ? "bigPowerPole" : "powerPole";
          if (canPlaceBuilding(s, kind, mx + dx, my + dy)) {
            s.buildings.push(makeBuilding(s.nextId++, kind, mx + dx, my + dy, 0));
            polesAdded += 1;
            placed = true;
          }
        }
      }
    }
    if (!placed) break;
  }
  const uncovered = consumers.filter((b) => !isCovered(b)).length;
  return { polesAdded, cablesAdded, uncovered };
}

// ---------- factory report (bottlenecks, calm suggestions) ----------

export interface ReportIssue {
  id: string;
  label: string;
  count: number;
  suggestion: string;
  x: number;
  y: number;
  buildingId: number | null;
}

export interface FactoryReport {
  networks: PowerNetwork[];
  capacity: number;
  demand: number;
  unconnectedMachines: number;
  issues: ReportIssue[];
  /** per-type generation with diminishing returns */
  generatorCap: GeneratorCapInfo[];
}

export function factoryReport(s: GameState): FactoryReport {
  const nets = computePowerNetworks(s);
  const groups = new Map<string, { label: string; suggestion: string; buildings: Building[] }>();
  const add = (id: string, label: string, suggestion: string, b: Building) => {
    const g = groups.get(id);
    if (g) g.buildings.push(b);
    else groups.set(id, { label, suggestion, buildings: [b] });
  };
  const reducedSet = new Set(nets.reducedGeneratorIds);
  for (const b of s.buildings) {
    if (reducedSet.has(b.id)) {
      const y = nets.yieldByGenerator.get(b.id);
      add(
        "reducedYield",
        "Gerador com rendimento reduzido",
        `Os 3 primeiros geradores de cada tipo geram 100%; o 4º gera 50%, o 5º 25%, o 6º 12,5%… (consumo na mesma proporção, sem desperdício)${y ? ` — este é o ${y.rank}º do tipo, rendendo ${yieldPercentText(y.multiplier)}` : ""}. Para gerar muito mais, combine outro tipo de energia ou suba de nível.`,
        b,
      );
      continue;
    }
    const demand = consumerDemand(b);
    const bp = nets.byBuilding.get(b.id);
    if (demand > 0 && bp && !bp.connected) {
      add("unconnected", "Máquina sem ligação", "Coloque um poste perto dela e ligue um cabo do poste até um gerador.", b);
      continue;
    }
    if (b.state === "sem energia") {
      add("noPower", "Rede sem energia", "O gerador dessa rede está parado ou falta gerador: alimente-o ou ligue outro com cabo.", b);
    } else if (b.state === "sobrecarga: lenta") {
      add("overload", "Rede sobrecarregada (lenta)", "Consumo maior que a geração nessa rede: outro gerador, painel solar de dia ou uma bateria/acumulador ligado nela resolve.", b);
    } else if (b.state === "saída cheia" || b.state === "resíduo aguardando saída") {
      add("outputFull", "Saída cheia", "A saída está entupida: esteira até um baú/silo, ou libere o destino da linha.", b);
    } else if (b.state === "sem entrada" || b.state === "esperando ingredientes" || b.state === "sem receita") {
      add("noInput", "Falta ingrediente", "Nada chegando por esteira: confira a linha de entrada e a receita escolhida.", b);
    } else if (
      b.state === "sem carvão" || b.state === "sem combustível" || b.state === "sem cristal de energia" ||
      b.state === "sem antimatéria" || b.state === "sem célula de urânio" || b.state === "sem água" ||
      b.state === "sem petróleo" || b.state === "sem água de resfriamento"
    ) {
      add("hungry", "Gerador faminto", "Entregue o combustível por esteira ou pelo painel — o robô ajudante também leva.", b);
    } else if (b.state === "saídas bloqueadas" || b.state === "saída bloqueada") {
      add("blocked", "Saída bloqueada", "Divisor/misturador sem para onde empurrar: ligue esteiras nas saídas.", b);
    }
  }
  const issues: ReportIssue[] = [...groups.entries()].map(([id, g]) => {
    const first = g.buildings[0]!;
    const c = buildingCenter(first);
    return {
      id,
      label: g.label,
      count: g.buildings.length,
      suggestion: g.suggestion,
      x: c.x,
      y: c.y,
      buildingId: first.id,
    };
  });
  // saturated belts: items waiting at the very end of a cell
  const stuck = s.items.filter((i) => i.t >= 0.99);
  if (stuck.length >= 3) {
    const first = stuck[0]!;
    issues.push({
      id: "beltSaturated",
      label: "Esteira saturada",
      count: stuck.length,
      suggestion: "Itens parados esperando: destino cheio ou linha sem saída. Um divisor ou esteira de nível maior ajuda.",
      x: first.x + 0.5,
      y: first.y + 0.5,
      buildingId: null,
    });
  }
  const order = ["unconnected", "noPower", "hungry", "reducedYield", "overload", "outputFull", "blocked", "noInput", "beltSaturated"];
  issues.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return {
    networks: nets.networks,
    capacity: nets.capacity,
    demand: nets.demand,
    unconnectedMachines: nets.unconnectedMachines,
    issues,
    generatorCap: nets.generatorCap,
  };
}


// ---------- quality of life: copy config, bottlenecks, machine search ----------

/** Recipe + adjustments copied from one machine to another of the same
 *  kind. Direction and level stay local (orientation is the line's, the
 *  level was paid per machine); the module travels through the normal
 *  stock rules — old module back, new one paid, free in creative. */
export interface MachineConfig {
  kind: BuildingKind;
  recipe: ItemId | null;
  module: ModuleKind | null;
  trainMode?: "load" | "unload";
  droneChannel?: string;
  centralOutput?: boolean;
  /** power switch state travels with the copied adjustments */
  off?: boolean;
}

export function copyMachineConfig(b: Building): MachineConfig {
  return {
    kind: b.kind,
    recipe: b.recipe,
    module: b.module ?? null,
    trainMode: b.trainMode,
    droneChannel: b.droneChannel,
    centralOutput: b.centralOutput,
    off: hasSwitch(b.kind) ? Boolean(b.off) : undefined,
  };
}

/** Human summary of a copied config, for the banner/toast. */
export function machineConfigText(c: MachineConfig): string {
  const parts: string[] = [];
  if (c.recipe) parts.push(ITEM_LABEL[c.recipe]);
  else if (c.kind === "constructor") parts.push("receita automática");
  if (c.module) parts.push(c.module === "overclock" ? "módulo overclock" : "módulo de eficiência");
  if (c.trainMode) parts.push(c.trainMode === "unload" ? "descarga" : "carga");
  if (c.droneChannel) parts.push(`par ${c.droneChannel}`);
  if (c.centralOutput !== undefined) parts.push(c.centralOutput ? "saída ligada" : "saída desligada");
  if (c.off !== undefined) parts.push(c.off ? "desligada" : "ligada");
  return parts.length ? parts.join(" · ") : "ajustes padrão";
}

export function applyMachineConfig(
  s: GameState,
  target: Building,
  c: MachineConfig,
): { ok: boolean; reason: string } {
  if (target.kind !== c.kind) {
    return { ok: false, reason: `Isso é ${BUILDING_LABEL[target.kind]} — a receita copiada é de ${BUILDING_LABEL[c.kind]}.` };
  }
  // module first: it is the only step that can fail (stock/research),
  // so a failure never leaves a half-applied configuration behind
  if (canUseModule(target.kind)) {
    const res = setBuildingModule(s, target, c.module);
    if (!res.ok) return res;
  }
  target.recipe = c.recipe;
  if (c.trainMode) target.trainMode = c.trainMode;
  if (c.droneChannel) target.droneChannel = c.droneChannel;
  if (c.centralOutput !== undefined) target.centralOutput = c.centralOutput;
  if (c.off !== undefined && hasSwitch(target.kind)) target.off = c.off;
  return { ok: true, reason: "" };
}

export type BottleneckKind = "noPower" | "outputFull" | "noInput" | "overload";

export interface Bottleneck {
  buildingId: number;
  kind: BuildingKind;
  x: number;
  y: number;
  category: BottleneckKind;
  /** the machine state as the panel shows it */
  state: string;
}

/** Machines currently stuck, one entry each, worst first. Calm by
 *  design: reduced-yield generators and merely idle machines are not
 *  bottlenecks, and a machine waiting for ingredients only counts when
 *  the sim says it is actually starved. */
export function bottlenecks(s: GameState): Bottleneck[] {
  const nets = computePowerNetworks(s);
  const out: Bottleneck[] = [];
  for (const b of s.buildings) {
    const demand = consumerDemand(b);
    const bp = nets.byBuilding.get(b.id);
    let category: BottleneckKind | null = null;
    if ((demand > 0 && bp && !bp.connected) || b.state === "sem ligação" || b.state === "sem energia") {
      category = "noPower";
    } else if (
      b.state === "saída cheia" || b.state === "resíduo aguardando saída" ||
      b.state === "saídas bloqueadas" || b.state === "saída bloqueada"
    ) {
      category = "outputFull";
    } else if (
      b.state === "sem entrada" || b.state === "esperando ingredientes" || b.state === "sem receita" ||
      b.state === "sem carvão" || b.state === "sem combustível" || b.state === "sem cristal de energia" ||
      b.state === "sem antimatéria" || b.state === "sem célula de urânio" || b.state === "sem água" ||
      b.state === "sem petróleo" || b.state === "sem água de resfriamento"
    ) {
      category = "noInput";
    } else if (b.state === "sobrecarga: lenta") {
      category = "overload";
    }
    if (!category) continue;
    const c = buildingCenter(b);
    out.push({ buildingId: b.id, kind: b.kind, x: c.x, y: c.y, category, state: b.state });
  }
  const order: Record<BottleneckKind, number> = { noPower: 0, outputFull: 1, noInput: 2, overload: 3 };
  out.sort((a, b) => order[a.category] - order[b.category] || a.buildingId - b.buildingId);
  return out;
}

export interface MachineSearchGroup {
  kind: BuildingKind;
  label: string;
  buildings: Building[];
}

const foldText = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Buildings grouped by kind for the machine search, filtered by a
 *  free-text query (accent-insensitive: "fornalha", "bau", "gerador").
 *  Only kinds actually built appear, alphabetical by label. */
export function searchMachines(s: GameState, query: string): MachineSearchGroup[] {
  const q = foldText(query.trim());
  const byKind = new Map<BuildingKind, Building[]>();
  for (const b of s.buildings) {
    const list = byKind.get(b.kind);
    if (list) list.push(b);
    else byKind.set(b.kind, [b]);
  }
  return [...byKind.entries()]
    .map(([kind, buildings]) => ({ kind, label: BUILDING_LABEL[kind], buildings }))
    .filter((g) => !q || foldText(g.label).includes(q) || foldText(g.kind).includes(q))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

// ---------- missions ----------

export interface Mission {
  title: string;
  hint: string;
  reward: Cost;
  check: (s: GameState) => boolean;
}

export const MISSIONS: Mission[] = [
  {
    title: "Coloque uma mineradora no ferro",
    hint: "Toque na Mineradora na barra e depois num bloco de pedra com manchas bege (ferro, à esquerda). A seta amarela é a saída. Construir gasta placas do seu estoque — demolir devolve tudo.",
    reward: { ironPlate: 10, coal: 10 },
    check: (s) => s.buildings.some((b) => b.kind === "miner" && b.resource === "ironOre"),
  },
  {
    title: "Ligue o gerador com poste e cabo",
    hint: "Energia do nível 1 é a água: pesquise Energia a água (Extra → Progresso), coloque o Gerador a água na margem ou dentro do lago azul (ou no poço de água) — ele gera direto da água — e ligue um Cabo dele até um Poste perto da mineradora. Máquina dentro do raio do poste ligado funciona; fora dele, mostra “sem ligação”. O gerador a carvão libera no nível 2.",
    reward: { ironPlate: 10, copperWire: 15 },
    check: (s) => computePowerNetworks(s).networks.some((net) => net.capacity > 0 && net.machineIds.length > 0),
  },
  {
    title: "Produza 1 lingote de ferro",
    hint: "Coloque uma Fornalha e arraste uma esteira da saída da mineradora até ela. Arraste com curvas se precisar!",
    reward: { ironPlate: 12 },
    check: (s) => (s.produced.ironIngot ?? 0) >= 1,
  },
  {
    title: "Fabrique 1 placa de ferro",
    hint: "Coloque uma Construtora e ligue a saída da fornalha nela com esteira. Lingote entra, placa sai — placa é o que paga suas construções.",
    reward: { copperWire: 12 },
    check: (s) => (s.produced.ironPlate ?? 0) >= 1,
  },
  {
    title: "Armazene 10 itens num baú",
    hint: "Coloque um Baú no fim da linha e ligue a construtora nele. Tudo que chegar fica guardado e também paga construções.",
    reward: { ironPlate: 15, coal: 10 },
    check: (s) => s.storedTotal >= 10,
  },
  {
    title: "Expanda: 50 itens armazenados",
    hint: "Hora de crescer: mine cobre e carvão e faça fios. No nível 2 o gerador a carvão libera — aí a mineradora tira o carvão e ele chega ao gerador por esteira ou pelo baú. Um Divisor reparte uma linha em até três!",
    reward: { ironPlate: 20, copperWire: 15 },
    check: (s) => s.storedTotal >= 50,
  },
  {
    title: "Fabrique 4 parafusos",
    hint: "Toque numa Construtora e escolha a receita Parafuso: 1 placa de ferro vira 4 parafusos em 2s. Mande placas por esteira pra ela. Na mesma construtora, 2 placas viram 1 engrenagem — o objetivo do nível 2.",
    reward: { screw: 12, ironPlate: 10 },
    check: (s) => (s.produced.screw ?? 0) >= 4,
  },
  {
    title: "Fabrique 1 placa reforçada",
    hint: "Receita na Construtora: 2 placas + 6 parafusos em 4s. Toque na Construtora, escolha Placa reforçada e mande placas e parafusos por esteiras para ela (um baú ligado por esteira também alimenta a máquina).",
    reward: { reinforcedPlate: 2, copperWire: 15 },
    check: (s) => (s.produced.reinforcedPlate ?? 0) >= 1,
  },
  {
    title: "Fabrique 1 cabo",
    hint: "Cabo isolado precisa de borracha: pesquise Petróleo (nível 3), refine borracha e junte 2 fios + 1 borracha na Construtora (3s). Com cabo vêm motor elétrico e estrutura modular.",
    reward: { cable: 4, ironPlate: 15 },
    check: (s) => (s.produced.cable ?? 0) >= 1,
  },
  {
    title: "Fabrique 1 estrutura modular",
    hint: "1 placa reforçada + 2 cabos isolados na Construtora (nível 3, com borracha do petróleo). Depois explore o mapa — deserto, neve e planalto têm nós puros e ricos, bem mais rápidos.",
    reward: { ironPlate: 30, copperWire: 30, coal: 30 },
    check: (s) => (s.produced.modularFrame ?? 0) >= 1,
  },
  {
    title: "Pesquise qualquer tecnologia",
    hint: "Abra Pesquisas na aba Extra: decoração, esteira N3, máquinas N2, petróleo, drone... Gaste itens produzidos e abra sistemas novos. O mundo tem 160×160 — afaste o zoom até ver a fábrica inteira e siga a grade de evolução 1→7 na aba Extra (Progresso).",
    reward: { ironPlate: 20, copperWire: 20 },
    check: (s) => s.research.length >= 1,
  },
  {
    title: "Complete 1 pedido de entrega",
    hint: "Coloque um Terminal de entregas (aba Máquinas) e entregue o pedido atual por esteira ou pelo painel Entregas. Sem prazo, só recompensa.",
    reward: { ironPlate: 25, coal: 20 },
    check: (s) => s.deliveriesDone >= 1,
  },
  {
    title: "Energia nível 1: gerador a água",
    hint: "Pesquise Energia a água e coloque o Gerador a água (15 MW) na margem ou dentro do lago azul perto da base (ou no poço): ele capta direto da água. Ligue um cabo dele até um poste. Longe da água, bomba + canos levam até ele. A escada: água → carvão (nível 2) → óleo → combustível refinado.",
    reward: { ironPlate: 15, copperWire: 15 },
    check: (s) => s.buildings.some((b) => b.kind === "hydroGenerator" && b.burnLeft > 0),
  },
  {
    title: "Refine 1 plástico",
    hint: "Pesquise Petróleo, ache um lago de petróleo (mancha preta), extrator na margem + canos até a refinaria: 2 petróleo viram 1 plástico e 1 enxofre de subproduto. Plástico + silício (quartzo) abrem o circuito básico.",
    reward: { plastic: 6, copperWire: 20 },
    check: (s) => (s.produced.plastic ?? 0) >= 1,
  },
  {
    title: "Drone entregando carga",
    hint: "Pesquise o Drone e coloque duas Estações: itens que entram numa voam até a outra. Ótimo para nós longe da base.",
    reward: { ironPlate: 40, copperWire: 30 },
    check: (s) => s.droneDeliveries >= 1,
  },
  {
    title: "Suba de nível: objetivo de entrega",
    hint: "Na aba Extra → Progresso fica a grade 1→7: cada nível tem energia, recursos e um objetivo de entrega no Terminal que destrava o próximo. Entregue o objetivo do seu nível atual.",
    reward: { ironPlate: 20, copperWire: 20 },
    check: (s) => s.level >= 2,
  },
  {
    title: "Reator nuclear gerando (N5)",
    hint: "Nível 5: titânio e urânio ficam longe da base. Montadora faz liga, microprocessador, bateria de lítio e células; o reator gera 250 MW por 60s por célula, com água de resfriamento e 1 resíduo por célula — que dá para reprocessar em isótopo.",
    reward: { titaniumAlloy: 4, advancedCircuit: 4 },
    check: (s) => s.buildings.some((b) => b.kind === "nuclearReactor" && b.burnLeft > 0),
  },
  {
    title: "Fusão acesa (N6)",
    hint: "Cristais de energia (nós ciano longe) alimentam o reator de fusão: 600 MW. Blindagem composta e computador quântico saem da montadora; a Bateria N3 (12.000 MJ) segura os picos.",
    reward: { energyCrystal: 4, titaniumAlloy: 4 },
    check: (s) => s.buildings.some((b) => b.kind === "fusionReactor" && b.burnLeft > 0),
  },
  {
    title: "Núcleo da Fábrica (N7)",
    hint: "Matéria exótica nos cantos do mundo (ou isótopo reprocessado) → antimatéria no acelerador de partículas (350 MW, só a 100% de carga, 12s) → Núcleo da Fábrica na montadora avançada (250 MW). Entregue no Terminal: tela de agradecimento e modo livre.",
    reward: { ironPlate: 100, copperWire: 100 },
    check: (s) => s.coresDelivered >= 1,
  },
];

/** Cavernas missions: same calm guided shape, cave chain (lava first,
 *  crystal resin instead of oil, Coração Geotérmico finale at level 5). */
export const CAVE_MISSIONS: Mission[] = [
  {
    title: "Coloque uma mineradora no ferro",
    hint: "Toque na Mineradora na barra e depois num bloco de pedra com manchas bege (ferro) perto da base. A seta amarela é a saída. Os cristais ciano brilham e aquecem as máquinas perto deles.",
    reward: { ironPlate: 10, coal: 10 },
    check: (s) => s.buildings.some((b) => b.kind === "miner" && b.resource === "ironOre"),
  },
  {
    title: "Ligue o gerador de lava com poste e cabo",
    hint: "Energia da caverna é calor: pesquise Calor da lava (Extra → Progresso), coloque o Gerador de lava na margem ou dentro de uma poça de lava (40 MW, sem combustível) e ligue um Cabo dele até um Poste perto da mineradora. Máquina dentro do raio do poste ligado funciona; fora dele, mostra “sem ligação”. Perto da lava as máquinas trabalham aquecidas — veja o medidor de calor no painel delas.",
    reward: { ironPlate: 10, copperWire: 15 },
    check: (s) => computePowerNetworks(s).networks.some((net) => net.capacity > 0 && net.machineIds.length > 0),
  },
  {
    title: "Produza 1 lingote de ferro",
    hint: "Coloque uma Fornalha e arraste uma esteira da saída da mineradora até ela. Fornalha perto da lava ou de um cristal rende mais (calor!).",
    reward: { ironPlate: 12 },
    check: (s) => (s.produced.ironIngot ?? 0) >= 1,
  },
  {
    title: "Fabrique 1 placa de ferro",
    hint: "Coloque uma Construtora e ligue a saída da fornalha nela com esteira. Lingote entra, placa sai — placa é o que paga suas construções.",
    reward: { copperWire: 12 },
    check: (s) => (s.produced.ironPlate ?? 0) >= 1,
  },
  {
    title: "Armazene 10 itens num baú",
    hint: "Coloque um Baú no fim da linha e ligue a construtora nele. Tudo que chegar fica guardado e também paga construções.",
    reward: { ironPlate: 15, coal: 10 },
    check: (s) => s.storedTotal >= 10,
  },
  {
    title: "Minere 1 cristal da caverna",
    hint: "Os nós de cristais ciano/violeta brilham no escuro e aquecem as máquinas ao redor. Coloque uma mineradora num deles: o cristal vira resina (plástico e borracha) no nível 3 e entra no Coração Geotérmico.",
    reward: { caveCrystal: 4, ironPlate: 15 },
    check: (s) => (s.produced.caveCrystal ?? 0) >= 1,
  },
  {
    title: "Fabrique 4 parafusos",
    hint: "Toque numa Construtora e escolha a receita Parafuso: 1 placa de ferro vira 4 parafusos em 2s. Na mesma construtora, 2 placas viram 1 engrenagem — o objetivo do nível 2.",
    reward: { screw: 12, ironPlate: 10 },
    check: (s) => (s.produced.screw ?? 0) >= 4,
  },
  {
    title: "Fabrique 1 placa reforçada",
    hint: "Receita na Construtora: 2 placas + 6 parafusos em 4s. Mande placas e parafusos por esteiras para ela (um baú ligado por esteira também alimenta a máquina).",
    reward: { reinforcedPlate: 2, copperWire: 15 },
    check: (s) => (s.produced.reinforcedPlate ?? 0) >= 1,
  },
  {
    title: "Faça resina: 1 plástico de cristal",
    hint: "Sem petróleo na caverna: pesquise Resina de cristal (nível 3) e na Construtora junte 1 cristal da caverna + 1 carvão para fazer plástico. Com resina vêm borracha, cabo isolado, motor e circuito.",
    reward: { plastic: 6, caveCrystal: 4 },
    check: (s) => (s.produced.plastic ?? 0) >= 1,
  },
  {
    title: "Fabrique 1 circuito",
    hint: "Circuito básico na Construtora: 2 placas + 4 fios + 1 plástico de resina + 1 silício (quartzo fundido na fornalha). É o objetivo do nível 3.",
    reward: { circuit: 4, copperWire: 20 },
    check: (s) => (s.produced.circuit ?? 0) >= 1,
  },
  {
    title: "Pesquise qualquer tecnologia",
    hint: "Abra Pesquisas na aba Extra: calor da lava, rio subterrâneo, triturador, resina de cristal, drone... A caverna tem 112×112 e vai até o nível 5 — siga a grade na aba Extra (Progresso).",
    reward: { ironPlate: 20, copperWire: 20 },
    check: (s) => s.research.length >= 1,
  },
  {
    title: "Complete 1 pedido de entrega",
    hint: "Coloque um Terminal de entregas (aba Máquinas) e entregue o pedido atual por esteira ou pelo painel Entregas. Sem prazo, só recompensa.",
    reward: { ironPlate: 25, coal: 20 },
    check: (s) => s.deliveriesDone >= 1,
  },
  {
    title: "Suba de nível: objetivo de entrega",
    hint: "Na aba Extra → Progresso fica a grade das Cavernas (1→5): cada nível tem energia, recursos e um objetivo de entrega no Terminal que destrava o próximo.",
    reward: { ironPlate: 20, copperWire: 20 },
    check: (s) => s.level >= 2,
  },
  {
    title: "Coração Geotérmico (N5)",
    hint: "Nível 5: titânio e obsidiana ficam longe, perto da lava distante. Na Montadora: 2 ligas de titânio + 6 cristais da caverna + 4 obsidianas + 2 baterias viram o Coração Geotérmico. Entregue no Terminal: agradecimento e modo livre na caverna.",
    reward: { ironPlate: 80, copperWire: 80 },
    check: (s) => s.coresDelivered >= 1,
  },
];
export function missionsForWorld(type: WorldType): Mission[] {
  return type === "cave" ? CAVE_MISSIONS : MISSIONS;
}

// ---------- save (de)serialization with migration ----------

export function serialize(s: GameState): string {
  s.inventoryCoal = s.inventory.coal ?? 0;
  return JSON.stringify(s);
}

export function deserialize(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.buildings) || !Array.isArray(parsed.belts)) {
      return null;
    }
    const base = freshState();
    const state: GameState = {
      ...base,
      ...parsed,
      // worlds saved before seeds are the classic map, exactly as built
      worldSeed: typeof parsed.worldSeed === "number" && parsed.worldSeed > 0
        ? Math.floor(parsed.worldSeed)
        : LEGACY_SEED,
      // only worlds created with gelo carry ice deposits; older saves
      // (no flag) keep their terrain exactly as built
      iceWorld: parsed.iceWorld === true &&
        typeof parsed.worldSeed === "number" && parsed.worldSeed > 0,
      // absent in every older save = the classic world, untouched
      worldType: parsed.worldType === "cave" ? "cave" : "classic",
      items: Array.isArray(parsed.items) ? parsed.items : [],
      produced: parsed.produced ?? {},
      camera: parsed.camera ?? base.camera,
      blueprints: Array.isArray(parsed.blueprints) ? parsed.blueprints : [],
      pipes: Array.isArray(parsed.pipes) ? parsed.pipes : [],
      floors: Array.isArray(parsed.floors) ? parsed.floors : [],
      drones: Array.isArray(parsed.drones) ? parsed.drones : [],
      research: Array.isArray(parsed.research) ? parsed.research : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      delivery: parsed.delivery ?? makeDelivery(0),
      deliveriesDone: parsed.deliveriesDone ?? 0,
      droneDeliveries: parsed.droneDeliveries ?? 0,
      maxExplore: parsed.maxExplore ?? 0,
      // D-pad off by default (screen space): a saved showDpad only counts
      // when the player explicitly chose it; old saves where it was
      // auto-enabled on touch screens (dpadChosen false) open with it off.
      showDpad: parsed.dpadChosen === true && parsed.showDpad === true,
      dpadChosen: parsed.dpadChosen === true,
      showGrid: parsed.showGrid !== false,
      hotbarMinimized: parsed.hotbarMinimized === true,
      quickSlots: normalizeQuickSlots(parsed.quickSlots),
      missionMinimized: parsed.missionMinimized === true,
      mapMaximized: parsed.mapMaximized === true,
      farAccum: 0,
      level: typeof parsed.level === "number"
        ? Math.min(parsed.worldType === "cave" ? 5 : 7, Math.max(1, parsed.level))
        : 1,
      coresDelivered: typeof parsed.coresDelivered === "number" ? parsed.coresDelivered : 0,
      // free mode is earned only by delivering the core (legacy saves
      // that already delivered it keep the unlock; nothing is taken away)
      freeMode: parsed.freeMode === true || (typeof parsed.coresDelivered === "number" && parsed.coresDelivered > 0),
      endingSeen: parsed.endingSeen === true,
      statsHistory: Array.isArray(parsed.statsHistory) ? parsed.statsHistory.slice(-144) : [],
      inventory: parsed.inventory ?? { coal: parsed.inventoryCoal ?? 30 },
      cables: Array.isArray(parsed.cables) ? parsed.cables : [],
      robots: Array.isArray(parsed.robots) && parsed.robots.length ? parsed.robots : [makeRobot(900001, 0)],
      robotEnabled: parsed.robotEnabled !== false,
      robotDeliveries: typeof parsed.robotDeliveries === "number" ? parsed.robotDeliveries : 0,
      creative: parsed.creative === true,
      creativePower: parsed.creativePower === true,
      powerNotice: parsed.powerNotice === true,
      rails: Array.isArray(parsed.rails) ? parsed.rails : [],
      trains: Array.isArray(parsed.trains) ? parsed.trains : [],
      batteryCapV: typeof parsed.batteryCapV === "number" ? parsed.batteryCapV : undefined,
      balanceV: typeof parsed.balanceV === "number" ? parsed.balanceV : undefined,
      weatherOn: parsed.weatherOn !== false,
      weather:
        parsed.weather && (parsed.weather.kind === "rain" || parsed.weather.kind === "wind" || parsed.weather.kind === "clear")
          ? parsed.weather
          : { kind: "clear", until: 150, intensity: 0 },
    } as GameState;
    // terrain queries from here on (migrations included) see this world
    setActiveWorld(state);
    // normalize fields added after v1
    for (const b of state.buildings) {
      b.recipe = b.recipe ?? null;
      b.splitIndex = b.splitIndex ?? 0;
      b.level = b.level === 3 && isExtractorKind(b.kind) ? 3 : b.level === 2 || b.level === 3 ? 2 : 1;
      b.oil = typeof b.oil === "number" ? b.oil : 0;
      b.fluid = b.fluid ?? (b.kind === "waterPump" || b.kind === "hydroGenerator" || b.kind === "nuclearReactor" ? "water"
        : b.kind === "extractor" || b.kind === "refinery" || b.kind === "oilGenerator" ? "oil" : null);
      b.charge = typeof b.charge === "number" ? b.charge : 0;
      // stored energy is preserved as saved (capacities unchanged);
      // only kept inside the tier's limit
      if (isStorageKind(b.kind)) b.charge = Math.min(storageCapacity(b.kind), Math.max(0, b.charge));
      b.module = b.module === "overclock" || b.module === "efficiency" ? b.module : null;
      b.craftingRecipeId = typeof b.craftingRecipeId === "string" ? b.craftingRecipeId : null;
      b.input = b.input ?? {};
      b.output = b.output ?? {};
      b.storage = b.storage ?? {};
      // legacy crafting stored the input item; map it to the recipe output
      if (b.crafting === "ironOre") b.crafting = "ironIngot";
      else if (b.crafting === "copperOre") b.crafting = "copperIngot";
      else if (b.crafting === "ironIngot" && b.kind === "constructor") b.crafting = "ironPlate";
      else if (b.crafting === "copperIngot" && b.kind === "constructor") b.crafting = "copperWire";
    }
    for (const belt of state.belts) {
      belt.tier = belt.tier === 4 ? 4 : belt.tier === 3 ? 3 : belt.tier === 2 ? 2 : 1;
      belt.elev = belt.elev === true ? true : undefined; // elevador de carga deck
    }
    for (const pp of state.pipes) {
      pp.fluid = pp.fluid ?? (pp.oil > 0 ? "oil" : null);
      pp.elev = pp.elev === true ? true : undefined;
      pp.dir = pp.dir === 1 || pp.dir === 2 || pp.dir === 3 ? pp.dir : pp.elev ? 0 : undefined;
    }
    for (const it of state.items) it.elev = it.elev === true ? true : undefined;
    state.dayTime = typeof state.dayTime === "number" ? state.dayTime : 0.38;
    state.volume = typeof state.volume === "number" ? state.volume : 0.7;
    state.soundOn = state.soundOn !== false;
    state.musicOn = parsed.musicOn !== false;
    state.musicVolume = typeof parsed.musicVolume === "number"
      ? Math.min(1, Math.max(0, parsed.musicVolume)) : 0.35;
    state.musicMode = typeof parsed.musicMode === "string" ? parsed.musicMode : "auto";
    state.showBottlenecks = parsed.showBottlenecks !== false;
    state.fixDay = state.fixDay === true;
    // v1 worlds were built for free: grant the starter kit once so the new
    // build costs never lock an existing player out of expanding.
    if (!parsed.starterGranted) {
      grantItems(state, STARTER_KIT);
      state.starterGranted = true;
    }
    // v4 grade 1..7: infer the level an existing world already earned so
    // nothing they unlocked or built is ever taken away.
    const grantResearch = (id: string) => { if (!state.research.includes(id)) state.research.push(id); };
    const hasKind = (k: BuildingKind) => state.buildings.some((b) => b.kind === k);
    const made = (i: ItemId) => (state.produced[i] ?? 0) > 0;
    if (hasKind("hydroGenerator") || hasKind("waterPump")) grantResearch("water");
    if (hasKind("lamp") || hasKind("fence") || hasKind("sign") || state.floors.length) grantResearch("decor");
    if (hasKind("lamp")) { grantResearch("oil"); grantResearch("electronics"); grantResearch("glass"); }
    if (hasKind("dronePad") || state.droneDeliveries > 0) grantResearch("drone");
    if (hasKind("extractor") || hasKind("refinery") || hasKind("oilGenerator") || made("plastic") || made("fuel")) grantResearch("oil");
    if (made("circuit") || made("crystal")) { grantResearch("oil"); grantResearch("electronics"); }
    if (made("crystal") || made("goldIngot")) grantResearch("minerals");
    if (state.belts.some((b) => b.tier >= 3)) grantResearch("belt3");
    if (state.belts.some((b) => b.tier >= 4)) grantResearch("belt4");
    if (state.buildings.some((b) => b.level === 2 && !isExtractorKind(b.kind))) grantResearch("machines2");
    if (hasKind("fuelGenerator") || made("fuel")) { grantResearch("electronics"); grantResearch("advancedElectronics"); }
    if (hasKind("assembler") || made("titaniumAlloy") || made("titaniumIngot")) grantResearch("titanium");
    if (hasKind("nuclearReactor") || hasKind("wasteStorage") || made("uraniumCell")) { grantResearch("titanium"); grantResearch("nuclear"); }
    if (state.rails.length || hasKind("trainStation") || state.trains.length) grantResearch("railway");
    if (hasKind("solarPanel")) { grantResearch("oil"); grantResearch("electronics"); grantResearch("glass"); grantResearch("solar"); }
    if (hasKind("batteryBank")) { grantResearch("oil"); grantResearch("electronics"); grantResearch("glass"); grantResearch("solar"); grantResearch("polymer"); grantResearch("batteries"); }
    if (hasKind("batteryBank2")) { grantResearch("oil"); grantResearch("electronics"); grantResearch("glass"); grantResearch("solar"); grantResearch("polymer"); grantResearch("crushing"); grantResearch("steel"); grantResearch("batteries"); grantResearch("batteries2"); }
    // cadeia de materiais: quem já produziu/construiu ganha a pesquisa
    if (hasKind("crusher") || made("orePowder") || made("solidFuel")) grantResearch("crushing");
    if (made("glass") || made("sand")) { grantResearch("oil"); grantResearch("electronics"); grantResearch("glass"); }
    if (made("polymer") || made("industrialFabric")) { grantResearch("oil"); grantResearch("polymer"); }
    if (hasKind("arcFurnace") || made("steel") || made("magnet")) { grantResearch("crushing"); grantResearch("steel"); }
    if (made("temperedGlass") || made("memoryChip")) {
      grantResearch("crushing"); grantResearch("steel"); grantResearch("titanium");
      grantResearch("advancedMaterials"); grantResearch("fusion");
    }
    if (made("acid") || made("sulfur")) { grantResearch("oil"); grantResearch("polymer"); grantResearch("chemistry"); }
    if (made("quartzLens")) { grantResearch("minerals"); grantResearch("optics"); }
    if (made("titaniumScrew") || made("carbonFiber") || made("steelStructure")) {
      grantResearch("titanium"); grantResearch("advancedMaterials");
    }
    if (hasKind("assembler")) { grantResearch("crushing"); grantResearch("steel"); }
    if (hasKind("accumulator")) { grantResearch("oil"); grantResearch("polymer"); grantResearch("chemistry"); }
    if (hasKind("advancedAssembler")) {
      grantResearch("crushing"); grantResearch("steel"); grantResearch("titanium"); grantResearch("advancedMaterials");
    }
    if (state.belts.some((b) => b.tier >= 4)) { grantResearch("oil"); grantResearch("polymer"); }
    if (state.buildings.some((b) => b.kind === "dronePad" && b.level === 2)) {
      grantResearch("titanium"); grantResearch("advancedMaterials");
    }
    if (made("ice")) { grantResearch("titanium"); grantResearch("iceCooling"); }
    if (hasKind("fusionReactor") || hasKind("accumulator") || made("battery") || made("quantumComputer")) grantResearch("fusion");
    if (hasKind("advancedAssembler") || hasKind("voidGenerator") || hasKind("particleAccelerator") || made("antimatterCell") || made("factoryCore")) grantResearch("exotic");
    // raw research list here, not hasResearch(): creative unlocks every
    // research without earning levels, and a legacy creative world must
    // keep exactly the level (and mode) it already had
    let inferred = 1;
    if (
      (state.produced.ironPlate ?? 0) >= 20 || state.missionIndex >= 5 || hasKind("splitter") || hasKind("merger") ||
      state.belts.some((b) => b.tier >= 2) || made("reinforcedPlate") || made("cable") || made("modularFrame") ||
      state.research.some((r) => r !== "water" && r !== "decor") ||
      made("orePowder") || made("solidFuel") || hasKind("crusher")
    ) inferred = 2;
    if (
      (state.produced.modularFrame ?? 0) >= 2 || state.research.includes("oil") || state.research.includes("electronics") ||
      made("plastic") || made("circuit") || hasKind("extractor") || hasKind("refinery") || hasKind("solarPanel") ||
      made("glass") || made("polymer") || made("industrialFabric") || made("acid") || made("sulfur")
    ) inferred = Math.max(inferred, 3);
    if (
      (state.produced.circuit ?? 0) >= 6 || state.research.includes("minerals") || state.research.includes("belt3") ||
      state.research.includes("machines2") || state.research.includes("advancedElectronics") ||
      made("crystal") || made("goldIngot") || made("fuel") || hasKind("fuelGenerator") || hasKind("batteryBank") ||
      made("steel") || made("quartzLens") || made("magnet") || hasKind("arcFurnace")
    ) inferred = Math.max(inferred, 4);
    if (
      (state.produced.advancedCircuit ?? 0) >= 4 || state.research.includes("titanium") || state.research.includes("nuclear") ||
      made("titaniumAlloy") || hasKind("assembler") || hasKind("nuclearReactor") || made("ice") || hasKind("batteryBank2") ||
      made("titaniumScrew") || made("carbonFiber")
    ) inferred = Math.max(inferred, 5);
    if (
      (state.produced.titaniumAlloy ?? 0) >= 6 || state.research.includes("fusion") || state.research.includes("belt4") ||
      made("battery") || made("quantumComputer") || hasKind("fusionReactor") || hasKind("accumulator") ||
      made("memoryChip") || made("temperedGlass") || made("steelStructure")
    ) inferred = Math.max(inferred, 6);
    if (
      (state.produced.quantumComputer ?? 0) >= 2 || state.research.includes("exotic") ||
      made("antimatterCell") || made("factoryCore") || hasKind("voidGenerator") || hasKind("advancedAssembler") || hasKind("particleAccelerator")
    ) inferred = 7;
    state.level = Math.min(maxLevelFor(state.worldType), Math.max(state.level, inferred));
    // a pending order must be reachable at the player's level
    const orderDef = DELIVERY_TABLE.find((d) => d.item === state.delivery.item);
    if (!orderDef || orderDef.minLevel > state.level) {
      state.delivery = makeDelivery(state.delivery.index, state.level);
    }
    // v5 cables: a pre-cable save gets free poles + cables wiring the
    // existing factory into one network, so nothing stops working.
    if (!Array.isArray(parsed.cables) && state.buildings.length) {
      const migrated = migratePower(state);
      if (migrated.polesAdded > 0 || migrated.cablesAdded > 0) state.powerNotice = true;
    }
    // drop cables pointing at buildings that no longer exist
    const buildingIds = new Set(state.buildings.map((b) => b.id));
    state.cables = state.cables.filter((c) => buildingIds.has(c.a) && buildingIds.has(c.b) && c.a !== c.b);
    for (const robot of state.robots) {
      robot.path = Array.isArray(robot.path) ? robot.path : [];
      robot.carryCount = typeof robot.carryCount === "number" ? robot.carryCount : 0;
      robot.scan = typeof robot.scan === "number" ? robot.scan : 0;
      robot.enabled = robot.enabled !== false;
      if (robot.sourceId !== null && !buildingIds.has(robot.sourceId)) robot.sourceId = null;
      if (robot.targetId !== null && !buildingIds.has(robot.targetId)) robot.targetId = null;
    }
    // Robots now unlock by level (1st from the start, 2nd at N3, 3rd at N6)
    // instead of the old Robôs/Frota researches: drop those retired ids so
    // research counts stay honest. Robots already earned stay in the world
    // (robotLimit never drops below the current team). Done after the level
    // inference above so an old save keeps the level it had earned.
    for (const train of state.trains) {
      train.path = Array.isArray(train.path) ? train.path : [];
      train.cargoCount = typeof train.cargoCount === "number" ? train.cargoCount : 0;
      train.wait = typeof train.wait === "number" ? train.wait : 0;
      train.speed = 0;
      train.angle = typeof train.angle === "number" ? train.angle : 0;
      if (train.stationId !== null && !buildingIds.has(train.stationId)) train.stationId = null;
    }
    // Battery table v3 (500/2.500/12.000 MJ): rescale the stored
    // charge proportionally ONCE from whichever table the save used,
    // so a full battery stays full and a half one stays half.
    if (state.batteryCapV !== 3) {
      const oldCaps = state.batteryCapV === 2
        ? { batteryBank: 300, batteryBank2: 900, accumulator: 2400 }
        : { batteryBank: 300, batteryBank2: 600, accumulator: 1000 };
      for (const b of state.buildings) {
        if (isStorageKind(b.kind)) {
          const oldCap = oldCaps[b.kind as keyof typeof oldCaps];
          b.charge = Math.min(storageCapacity(b.kind), Math.max(0, b.charge) * (storageCapacity(b.kind) / oldCap));
        }
      }
      state.batteryCapV = 3;
    }
    // One-time balance migration: a world already past a new resource's
    // level keeps access without re-paying research, and gets a small
    // gear kit for the new build costs. Nothing is removed or charged;
    // new nodes appear far from spawn (see buildLayout) and existing
    // constructions stay exactly where they stand.
    if (state.balanceV !== 1) {
      if (state.level >= 3) grantResearch("silicon");
      if (state.level >= 4) { grantResearch("silicon"); grantResearch("aluminum"); }
      if (state.level >= 5) { grantResearch("lithium"); grantResearch("modules"); }
      if (state.level >= 6 || made("nuclearWaste")) grantResearch("reprocessing");
      if (!state.creative) grantItems(state, { gear: 8 });
      // Recipe rebalance: nothing already inside a machine is lost.
      // A constructor mid-craft of acid (now a refinery recipe) gets
      // its 2 acids delivered; buffer items that no recipe of that
      // machine uses any more return to the player's stock; a selected
      // recipe that no longer exists there resets to automatic/default.
      const recipeTables: Partial<Record<BuildingKind, Recipe[]>> = {
        constructor: CONSTRUCTOR_RECIPES,
        assembler: ASSEMBLER_RECIPES,
        advancedAssembler: ADVANCED_RECIPES,
        particleAccelerator: ACCELERATOR_RECIPES,
        crusher: CRUSHER_RECIPES,
        arcFurnace: ARC_FURNACE_RECIPES,
      };
      for (const b of state.buildings) {
        if (b.kind === "constructor" && b.crafting === "acid") {
          b.output.acid = (b.output.acid ?? 0) + 2;
          b.crafting = null;
          b.craftingRecipeId = null;
          b.progress = 0;
        }
        const table = recipeTables[b.kind];
        if (table) {
          if (b.recipe && !table.some((r) => r.out === b.recipe)) b.recipe = null;
          const used = new Set<ItemId>();
          for (const r of table) for (const k of Object.keys(r.inputs)) used.add(k as ItemId);
          for (const [k, v] of Object.entries(b.input) as Array<[ItemId, number]>) {
            if (v > 0 && !used.has(k)) {
              grantItems(state, { [k]: v });
              b.input[k] = 0;
            }
          }
        }
        if (b.kind === "refinery" && b.recipe && !REFINERY_RECIPES.some((r) => r.out === b.recipe)) {
          b.recipe = "plastic";
        }
      }
      state.balanceV = 1;
    }
    // One train per connected line: older saves may carry duplicates
    // from the unguarded buy button — clean them here (cargo merged
    // or returned to stock, cost refunded), line and stations intact.
    dedupeTrains(state);
    for (const b of state.buildings) {
      if (b.kind === "trainStation" && b.trainMode !== "unload") b.trainMode = "load";
      // drone pairs: pads from before channels existed all join pair
      // "A", so an existing drone route keeps flying exactly as before
      if (b.kind === "dronePad") {
        const ch = typeof b.droneChannel === "string" ? b.droneChannel.trim().slice(0, 14) : "";
        b.droneChannel = ch || "A";
      }
      // central output starts off in old worlds (opt-in in the panel),
      // so no existing central drains onto a belt by surprise
      if (b.kind === "storageTerminal") b.centralOutput = b.centralOutput === true;
      // power switch: absent in old saves = on; only switchable kinds keep it
      b.off = hasSwitch(b.kind) && b.off === true ? true : undefined;
      // negative buffers came from the old selected-recipe bug
      // (machine consuming ingredients it did not have): clamp the
      // debt to zero, keep every real item exactly as saved
      for (const rec of [b.input, b.output, b.storage]) {
        for (const k of Object.keys(rec)) {
          const v = rec[k as ItemId] ?? 0;
          if (!(v > 0)) delete rec[k as ItemId];
        }
      }
      if (!(b.fuel > 0)) b.fuel = 0;
      if (!(b.oil > 0)) b.oil = 0;
      if (!(b.charge > 0)) b.charge = 0;
    }
    // Antimatter moved to the particle accelerator: an advanced
    // assembler set to (or mid-craft of) antimatter keeps everything —
    // a finished cell lands in its output, its recipe becomes the core,
    // and exotic inputs already buffered stay buffered for the player
    // to move. Nothing is deleted.
    for (const b of state.buildings) {
      if (b.kind === "advancedAssembler") {
        if (b.crafting === "antimatterCell") {
          b.output.antimatterCell = (b.output.antimatterCell ?? 0) + 1;
          b.crafting = null;
          b.progress = 0;
        }
        if (b.recipe === "antimatterCell" || b.recipe === null) b.recipe = "factoryCore";
      }
      if (b.kind === "particleAccelerator" && !b.recipe) b.recipe = "antimatterCell";
    }
    if (hasKind("particleAccelerator")) grantResearch("exotic");
    // balanceamento: quem já usava a cadeia antiga não perde acesso
    if (state.research.includes("minerals") || made("quartz") || made("crystal") || made("silicon")) grantResearch("silicon");
    if (made("bauxite") || made("aluminumIngot") || state.belts.some((b) => b.tier >= 3)) grantResearch("aluminum");
    if (made("lithium") || made("battery")) grantResearch("lithium");
    if (made("moduleOverclock") || made("moduleEfficiency") || state.buildings.some((b) => b.module)) grantResearch("modules");
    if (made("reprocessedIsotope")) grantResearch("reprocessing");
    // free mode already earned: every research stays unlocked
    if (state.freeMode) for (const r of researchForWorld(state.worldType)) grantResearch(r.id);
    const knownResearch = new Set([...RESEARCH, ...RESEARCH_CAVE].map((r) => r.id));
    state.research = state.research.filter((id) => knownResearch.has(id));
    if (state.worldType === "cave") {
      if (state.worldSeed <= 0) state.worldSeed = 1;
      state.iceWorld = false;
      state.level = Math.min(5, state.level);
      setActiveWorld(state);
    }
    state.inventoryCoal = state.inventory.coal ?? 0;
    state.camera.x = Math.min(worldWidthFor(state.worldType), Math.max(0, state.camera.x));
    state.camera.y = Math.min(worldHeightFor(state.worldType), Math.max(0, state.camera.y));
    return state;
  } catch {
    return null;
  }
}
