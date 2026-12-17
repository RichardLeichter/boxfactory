import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
  ACHIEVEMENTS,
  BIG_TANK_CAPACITY,
  ADVANCED_RECIPES,
  ASSEMBLER_RECIPES,
  BELT3_UPGRADE_COST,
  BELT4_UPGRADE_COST,
  BELT_COST,
  BELT_UPGRADE_COST,
  BIOME_LABEL,
  BUILDING_DESC,
  BUILDING_LABEL,
  BUILD_COST,
  CONSTRUCTOR_RECIPES,
  DIR_NAMES,
  DIR_VEC,
  DRONE_UPGRADE_COST,
  GRID_H,
  GRID_W,
  FLOOR_COST,
  ITEM_LABEL,
  ITEM_SHORT,
  LEVELS,
  LEVEL2_RECIPES,
  MISSIONS,
  PIPE_COST,
  RECIPE_GATE,
  SILO_CAPACITY,
  REFINERY_RECIPES,
  RESEARCH,
  UPGRADE_COST,
  availableOf,
  beltAt,
  biomeAt,
  buildingCenter,
  blueprintCost,
  buildingAt,
  canAfford,
  canPasteBlueprint,
  canPlaceBelt,
  canPlaceBuilding,
  canPlaceFloor,
  canPlacePipe,
  cableAtCell,
  computePowerNetworks,
  countDelivery,
  createCable,
  demolishAtCell,
  captureBlueprint,
  costText,
  deserialize,
  factoryReport,
  freshState,
  grantItems,
  hasResearch,
  isNight,
  isPowerNode,
  isOilAt,
  isWaterWellAt,
  levelDef,
  levelGate,
  makeBuilding,
  mineGate,
  missingCost,
  nodeGradeLabel,
  nodeSpan,
  oreAt,
  pasteBlueprint,
  pipeAt,
  poleRadius,
  researchGate,
  robotLimit,
  payCost,
  powerInfo,
  recipeText,
  rotateBlueprint,
  serialize,
  terrainAt,
  tryAdvanceLevel,
  totalOf,
  type Belt,
  type Blueprint,
  type Building,
  type BuildingKind,
  type Cost,
  type Dir,
  type GameState,
  type ItemId,
} from "./game";
import { BELT_SPEED, tick } from "./sim";
import { drawWorld, screenToWorld, type Ghost } from "./render";
import { gameAudio } from "./audio";

type Tool =
  | "move"
  | "cable"
  | "demolish"
  | "belt"
  | "belt2"
  | "belt3"
  | "belt4"
  | "pipe"
  | "floor"
  | "blueprintSelect"
  | "blueprintPaste"
  | BuildingKind;

type Category = "machines" | "energy" | "belts" | "fluids" | "advanced" | "edit" | "extra";

const TOOL_META: Record<string, { label: string; short: string; tip: string }> = {
  move: { label: "Mover câmera / selecionar", short: "Mover", tip: "Arraste para passear. Toque numa máquina para ver o painel. Com D-pad/setas, o cursor anda célula a célula e o botão central confirma." },
  miner: { label: "Mineradora", short: "Mina", tip: "Toque num nó de minério. Nós puros longe da base mineram 2× mais rápido." },
  furnace: { label: "Fornalha", short: "Forn.", tip: "Minério vira lingote. Ligue a mineradora nela com esteira." },
  constructor: { label: "Construtora", short: "Constr.", tip: "Fabrica a receita escolhida no painel dela: placa, fio, parafuso e mais." },
  generator: { label: "Gerador a carvão", short: "Gerador", tip: "Queima carvão e gera 30 MW para a rede ligada a ele por cabos. Ligue um cabo dele até um poste perto das máquinas." },
  powerPole: { label: "Poste de energia", short: "Poste", tip: "Máquinas dentro do raio do poste funcionam se ele estiver ligado por cabo a um gerador. O círculo mostra o raio ao posicionar." },
  bigPowerPole: { label: "Poste grande de energia", short: "Poste G", tip: "Raio de cobertura e alcance de cabo bem maiores (14 células). Para ligar áreas distantes com poucos postes." },
  cable: { label: "Cabo de energia", short: "Cabo", tip: "Arraste de um poste/gerador a outro (ou toque nos dois; D-pad: ✓ nos dois). Alcance 8 células no poste comum, 14 no grande." },
  silo: { label: "Silo grande", short: "Silo", tip: "2×2, guarda até 5.000 itens que chegam por esteira e devolve pela seta de saída. O estoque dele paga construções." },
  bigTank: { label: "Tanque grande", short: "Tanque G", tip: "2×2, guarda até 2.000 de água ou petróleo. Canos enchem e esvaziam por qualquer lado." },
  chest: { label: "Baú de armazenamento", short: "Baú", tip: "Guarda o que chega por esteira. O estoque também paga construções." },
  belt: { label: "Esteira", short: "Esteira", tip: "Arraste traçando o caminho, com curvas. Solte para construir." },
  belt2: { label: "Esteira nível 2", short: "Esteira N2", tip: "2× mais rápida, com trilhos laranja. Arraste sobre esteiras antigas para melhorar." },
  splitter: { label: "Divisor de esteira", short: "Divisor", tip: "Entra por trás, sai repartido para frente, esquerda e direita. Gire com o botão Girar." },
  merger: { label: "Misturador de esteira", short: "Mistur.", tip: "Junta até 3 entradas (trás e lados) numa saída só, a da seta amarela." },
  demolish: { label: "Demolir", short: "Demolir", tip: "Toque ou arraste para apagar. O custo volta inteiro para o seu estoque." },
  blueprintSelect: { label: "Selecionar área do blueprint", short: "Blueprint", tip: "Arraste um retângulo sobre máquinas e esteiras para salvar o módulo." },
  blueprintPaste: { label: "Colar blueprint", short: "Colar", tip: "Toque onde quer colar. Girar gira o módulo. O custo é a soma das peças." },
  belt3: { label: "Esteira nível 3", short: "Esteira N3", tip: "3× a velocidade da comum, trilhos ciano. Arraste sobre esteiras antigas para melhorar." },
  belt4: { label: "Esteira nível 4", short: "Esteira N4", tip: "A mais rápida (trilhos roxos, usa borracha). Arraste sobre esteiras antigas para melhorar." },
  assembler: { label: "Montadora", short: "Montadora", tip: "Receitas de 3 ingredientes: liga de titânio, célula de urânio, bateria, computador quântico. Escolha no painel." },
  advancedAssembler: { label: "Montadora avançada", short: "Mont. adv.", tip: "Antimatéria e o Núcleo da Fábrica, o item final do nível 7." },
  nuclearReactor: { label: "Reator nuclear (N5)", short: "Nuclear", tip: "250 MW: célula de urânio por esteira + água de resfriamento por cano. Deixa resíduo na saída." },
  fusionReactor: { label: "Reator de fusão (N6)", short: "Fusão", tip: "600 MW queimando cristal de energia, sem resíduo." },
  voidGenerator: { label: "Gerador do vazio (N7)", short: "Vazio", tip: "1.500 MW queimando antimatéria. Energia para tudo." },
  accumulator: { label: "Acumulador de energia", short: "Acumulador", tip: "Ligue com cabo na rede: guarda o que sobra e devolve até 120 MW quando aquela rede aperta." },
  storageTerminal: { label: "Terminal de estoque", short: "Estoque", tip: "Armazém central: guarda tudo e o estoque paga construções, como um baú gigante." },
  wasteStorage: { label: "Depósito de resíduo", short: "Resíduo", tip: "Guarda até 500 resíduos nucleares. Leve o resíduo do reator até ele por esteira." },
  pipe: { label: "Cano", short: "Cano", tip: "Arraste traçando o caminho. Leva água ou petróleo (não mistura). Ligue bomba/extrator, tanque e geradores/refinaria." },
  floor: { label: "Piso de fábrica", short: "Piso", tip: "Arraste para pintar o chão da base. Fica embaixo de máquinas e esteiras." },
  waterPump: { label: "Bomba d'água", short: "Bomba", tip: "Sobre um poço de água (círculo azul, ao sul da base). Energia N1 começa aqui." },
  hydroGenerator: { label: "Gerador a água (N1)", short: "Ger. água", tip: "15 MW recebendo água por cano. Ligue um cabo dele até um poste. O degrau mais simples da escada de energia." },
  oilGenerator: { label: "Gerador a óleo (N3)", short: "Ger. óleo", tip: "50 MW queimando petróleo cru vindo por cano." },
  extractor: { label: "Extrator de petróleo", short: "Extrator", tip: "Sobre um poço de petróleo (mancha preta). Bombeia para canos/tanques vizinhos." },
  tank: { label: "Tanque", short: "Tanque", tip: "Guarda 200 de água ou petróleo. Ligue canos nele." },
  refinery: { label: "Refinaria", short: "Refinaria", tip: "Petróleo vira plástico, borracha ou combustível. Escolha no painel dela." },
  fuelGenerator: { label: "Gerador a combustível (N4)", short: "Ger. comb.", tip: "90 MW queimando combustível refinado da refinaria." },
  dronePad: { label: "Estação de drone", short: "Drone", tip: "Itens que chegam voam até outra estação (10 por viagem; 20 na N2 rápida) e saem pela seta dela." },
  delivery: { label: "Terminal de entregas", short: "Entrega", tip: "Entregue os pedidos por esteira ou pelo painel. Sem prazo, só recompensa." },
  lamp: { label: "Poste de luz", short: "Poste", tip: "Acende sozinho à noite." },
  fence: { label: "Cerca", short: "Cerca", tip: "Decoração para desenhar a base." },
  sign: { label: "Placa", short: "Placa", tip: "Decoração para marcar áreas." },
};

const CATEGORIES: Array<{ id: Category; label: string; short: string; tools: string[] }> = [
  { id: "machines", label: "Máquinas", short: "Máq.", tools: ["move", "miner", "furnace", "constructor", "chest", "silo", "storageTerminal", "delivery"] },
  { id: "energy", label: "Energia", short: "Energia", tools: ["move", "powerPole", "cable", "bigPowerPole", "waterPump", "hydroGenerator", "generator", "oilGenerator", "fuelGenerator", "accumulator"] },
  { id: "belts", label: "Transporte", short: "Transp.", tools: ["move", "belt", "belt2", "belt3", "belt4", "splitter", "merger", "dronePad"] },
  { id: "fluids", label: "Fluidos", short: "Fluidos", tools: ["move", "pipe", "tank", "bigTank", "extractor", "refinery"] },
  { id: "advanced", label: "Avançado", short: "Avanç.", tools: ["move", "assembler", "advancedAssembler", "nuclearReactor", "fusionReactor", "voidGenerator", "wasteStorage"] },
  { id: "edit", label: "Editar", short: "Editar", tools: ["move", "demolish", "blueprint", "floor", "lamp", "fence", "sign"] },
  { id: "extra", label: "Extra", short: "Extra", tools: ["move", "progress", "report", "orders", "achievements", "robot", "dpad", "sound", "daynight"] },
];

/** Zoom range: far enough out to see the whole 160x160 factory at once
 *  (LOD rendering keeps it light), close enough to place with a finger. */
const MIN_CELL = 2.2;
const MAX_CELL = 72;

/** Lock reason for a tool ("o nível 3…", "a pesquisa X…"), or null when free. */
function toolLock(s: GameState, id: string): string | null {
  const lvl = levelGate(id);
  if (lvl !== null && s.level < lvl) return `o nível ${lvl} na tela Progresso (aba Extra)`;
  const gate = researchGate(id);
  if (!gate) return null;
  if (gate === "fluids") {
    return hasResearch(s, "water") || hasResearch(s, "oil") ? null : "a pesquisa Energia a água ou Petróleo e canos";
  }
  if (hasResearch(s, gate)) return null;
  const def = RESEARCH.find((r) => r.id === gate);
  if (def && s.level < def.level) return `o nível ${def.level} e a pesquisa ${def.name} (tela Progresso)`;
  return `a pesquisa ${def?.name ?? gate} (tela Progresso)`;
}

function toolCost(id: string): Cost | null {
  if (id === "belt") return BELT_COST[1];
  if (id === "belt2") return BELT_COST[2];
  if (id === "belt3") return BELT_COST[3];
  if (id === "belt4") return BELT_COST[4];
  if (id === "pipe") return PIPE_COST;
  if (id === "floor") return FLOOR_COST;
  if (id === "cable") return { copperWire: 1 };
  if (id in BUILD_COST) return BUILD_COST[id as BuildingKind];
  return null;
}

function ToolIcon({ tool }: { tool: string }) {
  const p = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    viewBox: "0 0 24 24",
    className: "h-6 w-6",
    "aria-hidden": true,
  };
  switch (tool) {
    case "move":
      return (<svg {...p}><path d="M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3M3 12l3 3M21 12l-3-3m3 3-3 3" /></svg>);
    case "miner":
      return (<svg {...p}><path d="M4 20 14 10M14 4l6 6-3 1-4-4-1-3zM5 15l4 4" /></svg>);
    case "belt":
      return (<svg {...p}><path d="M3 17h18M3 21h18M7 8l4 4-4 4M13 8l4 4-4 4" /></svg>);
    case "belt2":
      return (<svg {...p}><path d="M2 17h20M2 21h20M5 7l5 5-5 5M12 7l5 5-5 5" /></svg>);
    case "splitter":
      return (<svg {...p}><path d="M3 12h7M10 12l6-6M10 12h11M10 12l6 6M16 3l3 3-3 3M18 9l3 3-3 3M16 15l3 3-3 3" /></svg>);
    case "merger":
      return (<svg {...p}><path d="M14 12h7M4 6l7 6M3 12h8M4 18l7-6M18 9l3 3-3 3" /></svg>);
    case "furnace":
      return (<svg {...p}><path d="M12 3c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3 0-5 0-7z" /></svg>);
    case "constructor":
      return (<svg {...p}><circle cx="12" cy="12" r="3.2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></svg>);
    case "generator":
      return (<svg {...p}><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" /></svg>);
    case "chest":
      return (<svg {...p}><path d="M3 8h18v11H3zM3 8l2-4h14l2 4M10 12h4v4h-4z" /></svg>);
    case "blueprint":
    case "blueprintSelect":
    case "blueprintPaste":
      return (<svg {...p}><rect x="3" y="3" width="18" height="18" rx="1" strokeDasharray="4 3" /><path d="M3 12h18M12 3v18" /></svg>);
    case "sound":
      return (<svg {...p}><path d="M4 10v4h4l5 5V5l-5 5H4zM16 9c1.5 1.8 1.5 4.2 0 6M18.5 6.5c3 3.4 3 7.6 0 11" /></svg>);
    case "daynight":
      return (<svg {...p}><path d="M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z" /></svg>);
    case "belt3":
      return (<svg {...p}><path d="M2 17h20M2 21h20M4 6l6 6-6 6M11 6l6 6-6 6M18 6l4 6-4 6" /></svg>);
    case "pipe":
      return (<svg {...p}><path d="M3 9h13a5 5 0 0 1 5 5v7M3 15h7a5 5 0 0 1 5 5M3 9v6M21 15v6" /></svg>);
    case "floor":
      return (<svg {...p}><path d="M3 9h18M3 15h18M9 3v18M15 3v18M3 3h18v18H3z" /></svg>);
    case "waterPump":
      return (<svg {...p}><path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 1 1-12 0c0-3.5 3-6.5 6-11z" /></svg>);
    case "hydroGenerator":
      return (<svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" /></svg>);
    case "oilGenerator":
    case "fuelGenerator":
      return (<svg {...p}><path d="M5 21V8l7-5 7 5v13M5 21h14M9 21v-6h6v6M12 3v4" /></svg>);
    case "extractor":
      return (<svg {...p}><path d="M4 21h16M7 21l5-9 5 9M12 12V5M5 7l14-2" /></svg>);
    case "tank":
      return (<svg {...p}><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></svg>);
    case "refinery":
      return (<svg {...p}><path d="M6 21V9h5v12M14 21V5h5v16M3 21h18M8.5 5V3M16.5 3V2" /></svg>);
    case "dronePad":
      return (<svg {...p}><path d="M4 8h4M16 8h4M4 16h4M16 16h4M8 8l3 3M16 8l-3 3M8 16l3-3M16 16l-3-3" /><circle cx="12" cy="12" r="2.4" /></svg>);
    case "delivery":
    case "orders":
      return (<svg {...p}><path d="M3 8l9-5 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8" /></svg>);
    case "lamp":
      return (<svg {...p}><path d="M12 21v-9M8 21h8" /><circle cx="12" cy="8" r="4" /></svg>);
    case "fence":
      return (<svg {...p}><path d="M5 4v16M12 4v16M19 4v16M3 9h18M3 15h18" /></svg>);
    case "sign":
      return (<svg {...p}><path d="M12 12v9M5 4h14v8H5zM8 8h8" /></svg>);
    case "belt4":
      return (<svg {...p}><path d="M2 17h20M2 21h20M3 5l7 7-7 7M10 5l7 7-7 7M17 5l5 7-5 7" /></svg>);
    case "assembler":
    case "advancedAssembler":
      return (<svg {...p}><path d="M4 4l6 6M20 4l-6 6M10 10l-2 5M14 10l2 5M4 21h16M8 21v-3h8v3" /></svg>);
    case "nuclearReactor":
      return (<svg {...p}><path d="M7 21l2-13h6l2 13M7 21h10M9 8h6" /><circle cx="12" cy="15" r="2" /></svg>);
    case "fusionReactor":
    case "voidGenerator":
      return (<svg {...p}><circle cx="12" cy="12" r="8" strokeDasharray="5 3" /><circle cx="12" cy="12" r="2.6" /></svg>);
    case "accumulator":
      return (<svg {...p}><path d="M7 7h10v13H7zM10 4h4v3h-4zM13 10l-3 5h3l-1 4 4-6h-3l1-3z" /></svg>);
    case "storageTerminal":
      return (<svg {...p}><path d="M3 10h18v10H3zM3 10l2-5h14l2 5M9 15h6" /><circle cx="12" cy="7.5" r="0.5" /></svg>);
    case "wasteStorage":
      return (<svg {...p}><path d="M7 5h10M7 5v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V5M7 11h10M7 16h10" /></svg>);
    case "progress":
    case "research":
      return (<svg {...p}><path d="M10 3h4M11 3v6l-5 9a2.4 2.4 0 0 0 2 3.6h8A2.4 2.4 0 0 0 18 18l-5-9V3M8 15h8" /></svg>);
    case "achievements":
      return (<svg {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 5H4a4 4 0 0 0 4 4M16 5h4a4 4 0 0 1-4 4M12 13v4M8 21h8M10 17h4l1 4H9l1-4z" /></svg>);
    case "dpad":
      return (<svg {...p}><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" /></svg>);
    case "powerPole":
      return (<svg {...p}><path d="M12 21V7M5 7h14M7 7V4M12 7V4M17 7V4M8 21l4-6 4 6" /></svg>);
    case "bigPowerPole":
      return (<svg {...p}><path d="M12 21V4M4 6h16M6 6V3M12 6V3M18 6V3M5 11h14M7 21l5-8 5 8" /></svg>);
    case "cable":
      return (<svg {...p}><path d="M4 5v6M4 11c0 6 16 2 16 8M20 19v-4M2 5h4M18 15h4" /><circle cx="4" cy="5" r="1.6" /><circle cx="20" cy="19" r="1.6" /></svg>);
    case "silo":
      return (<svg {...p}><path d="M7 21V9a5 5 0 0 1 10 0v12M5 21h14M7 13h10M7 17h10" /></svg>);
    case "bigTank":
      return (<svg {...p}><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>);
    case "report":
      return (<svg {...p}><path d="M5 21V10M10 21V4M15 21v-8M20 21V7M3 21h19" /></svg>);
    case "robot":
      return (<svg {...p}><rect x="6" y="8" width="12" height="9" rx="2" /><path d="M12 8V4M9 21h6" /><circle cx="12" cy="12.5" r="2.2" /><circle cx="12" cy="3.5" r="1" /></svg>);
    case "help":
      return (<svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5A2.5 2.5 0 1 1 12 12v2M12 17.5v.5" /></svg>);
    default:
      return (<svg {...p}><path d="M14 4l6 6M11 7l6 6-8 8H3v-6l8-8zM13 5l6 6" /></svg>);
  }
}

const TUTORIAL = [
  {
    title: "Bem-vindo ao BoxFactory!",
    body: "Um jogo calmo de montar máquinas. Arraste com a ferramenta Mover para passear e use pinça ou os botões +/− para zoom — afaste até ver a fábrica inteira de uma vez (o botão ⤢ faz isso). Os nós de minério são pedra com manchas: bege é ferro, preto é carvão, laranja é cobre. Longe da base os nós são puros e bem mais rápidos.",
  },
  {
    title: "Construindo (com custo suave)",
    body: "As ferramentas ficam em abas embaixo (Máquinas, Energia, Transporte, Fluidos, Avançado, Editar, Extra). Construir gasta itens do estoque; demolir (aba Editar) devolve 100%, então monte sem medo. No celular, o D-pad move um cursor célula a célula para posicionar máquinas com precisão — o botão central confirma, traça esteira/cano e liga cabos entre postes. Arrastar com o dedo também funciona. A seta amarela é a saída; gire com o botão Girar.",
  },
  {
    title: "Esteiras, divisor e misturador",
    body: "Arraste a Esteira traçando o caminho, com curvas. A Esteira N2 (trilhos laranja) é 2× mais rápida e melhora trechos antigos arrastando por cima. O Divisor reparte uma linha em até três; o Misturador junta até três numa só — perfeito para receitas com dois ingredientes.",
  },
  {
    title: "Receitas em cadeia",
    body: "Mineradora → Fornalha (lingote) → Construtora. Toque na Construtora para escolher a receita: placa, fio, parafuso, placa reforçada, cabo e estrutura modular. As missões no topo guiam cada passo e pagam recompensa.",
  },
  {
    title: "Energia com postes e cabos",
    body: "Nada funciona sem energia — e agora ela viaja por cabos: coloque um Poste perto das máquinas (o círculo mostra o raio dele) e arraste um Cabo do gerador até o poste. Máquina dentro do raio de um poste ligado funciona; fora dele, mostra o selo laranja “sem ligação”. Redes separadas têm produção e consumo próprios, e o Relatório (aba Extra) aponta gargalos e leva a câmera até eles. Um robozinho ajudante já mora na fábrica: ele leva carvão a geradores famintos e esvazia máquinas cheias. Bom relaxamento!",
  },
  {
    title: "Grade de evolução 1 → 7",
    body: "O jogo sobe em 7 níveis (aba Extra → Progresso): 1 Água 15 MW → 2 Carvão 30 → 3 Óleo 50 → 4 Combustível/quartzo/ouro 90 → 5 Nuclear 250 → 6 Fusão 600 → 7 Vazio 1.500 MW, com titânio, urânio, cristais de energia e matéria exótica nos cantos do mundo. Cada nível tem um objetivo de entrega no Terminal que destrava o próximo, e as pesquisas moram na mesma tela, organizadas por nível. No fim, o Núcleo da Fábrica — depois dele, modo livre. Sem pressa: nada tem prazo.",
  },
];

interface PointerTrack {
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export function App() {
  const load = useQuery({ queryKey: ["game-save"], queryFn: () => api.loadGame({}) });
  const saveMutation = useMutation({
    mutationFn: (state: string) => api.saveGame({ state }),
    onError: () => setSaveNote("Não consegui salvar agora — tento de novo já já."),
  });
  const resetMutation = useMutation({ mutationFn: () => api.resetGame({}), onError: () => {} });

  const gameRef = useRef<GameState>(freshState());
  const loadedRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 390, h: 600 });
  const ghostRef = useRef<Ghost | null>(null);
  const beltPathRef = useRef<Array<{ x: number; y: number }>>([]);
  const pipePathRef = useRef<Array<{ x: number; y: number }>>([]);
  /** cable being dragged/traced: start node building id */
  const cableStartRef = useRef<number | null>(null);
  /** D-pad / keyboard build cursor (cell), tracing mode and camera follow */
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  const tracingRef = useRef(false);
  const cameraTargetRef = useRef<{ x: number; y: number } | null>(null);
  const dpadRepeatRef = useRef<{ timeout: number; interval: number } | null>(null);
  const beltEndRef = useRef<{ x: number; y: number } | null>(null);
  const pointersRef = useRef(new Map<number, PointerTrack>());
  const pinchRef = useRef<{ dist: number; cell: number } | null>(null);
  const prodEventsRef = useRef<Array<{ t: number; item: ItemId }>>([]);
  const saveTimerRef = useRef<number | null>(null);
  const selectionRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const bpHoverRef = useRef<{ x: number; y: number } | null>(null);
  const lastSampleRef = useRef(0);
  const flashRef = useRef<Array<{ x: number; y: number; at: number }>>([]);
  const flashCells = (cells: Array<{ x: number; y: number }>) => {
    const now = performance.now() / 1000;
    for (const c of cells) flashRef.current.push({ x: c.x, y: c.y, at: now });
  };

  const [ready, setReady] = useState(false);
  const [showTitle, setShowTitle] = useState(true);
  /** panel open over the title screen menu */
  const [titlePanel, setTitlePanel] = useState<null | "saves" | "settings" | "confirmNew" | "confirmDelete">(null);
  /** whether a saved world exists (null until the first load finishes) */
  const [saveExists, setSaveExists] = useState<boolean | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  /** after deleting the save on the title screen, autosave stays off until
      the player actually enters a world again (so the delete sticks) */
  const deletedRef = useRef(false);
  const [category, setCategory] = useState<Category>("machines");
  const [tool, setToolState] = useState<Tool>("move");
  const [dir, setDirState] = useState<Dir>(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedBelt, setSelectedBelt] = useState<{ x: number; y: number } | null>(null);
  const [paused, setPausedState] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [overlay, setOverlay] = useState<
    null | "help" | "production" | "menu" | "confirmNew" | "blueprints" | "blueprintName"
    | "progress" | "orders" | "achievements" | "report"
  >(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [saveNote, setSaveNote] = useState("");
  const [pendingBp, setPendingBp] = useState<Blueprint | null>(null);
  const [bpName, setBpName] = useState("");
  const [selectedBpId, setSelectedBpId] = useState<number | null>(null);
  const [bpRot, setBpRotState] = useState(0);
  const [graphItem, setGraphItem] = useState<ItemId>("ironPlate");
  const [, setUiTick] = useState(0);

  const toolRef = useRef(tool);
  const dirRef = useRef(dir);
  const pausedRef = useRef(paused);
  const speedRef = useRef(speed);
  const selectedRef = useRef(selectedId);
  const selectedBpRef = useRef(selectedBpId);
  const bpRotRef = useRef(bpRot);
  const setTool = (t: Tool) => {
    toolRef.current = t;
    setToolState(t);
    tracingRef.current = false;
    beltPathRef.current = [];
    pipePathRef.current = [];
    cableStartRef.current = null;
    if (!cursorRef.current) {
      const s0 = gameRef.current;
      cursorRef.current = {
        x: Math.min(GRID_W - 1, Math.max(0, Math.floor(s0.camera.x))),
        y: Math.min(GRID_H - 1, Math.max(0, Math.floor(s0.camera.y))),
      };
    }
    refreshGhost();
  };
  const setDir = (d: Dir) => { dirRef.current = d; setDirState(d); };
  const setPaused = (v: boolean) => { pausedRef.current = v; setPausedState(v); };
  const setSpeed = (v: number) => { speedRef.current = v; setSpeedState(v); };
  const setSelected = (id: number | null) => { selectedRef.current = id; setSelectedId(id); if (id !== null) setSelectedBelt(null); };
  const setSelectedBp = (id: number | null) => { selectedBpRef.current = id; setSelectedBpId(id); };
  const setBpRot = (r: number) => { bpRotRef.current = r; setBpRotState(r); };

  const showToast = (msg: string, ms = 2600) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), ms);
  };

  const saveNow = () => {
    if (!loadedRef.current || deletedRef.current) return;
    saveMutation.mutate(serialize(gameRef.current), {
      onSuccess: (res) => {
        setSaveNote("Mundo salvo ✓");
        setSaveExists(true);
        setLastSavedAt(res.updatedAt);
      },
    });
  };
  const saveSoon = () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(saveNow, 900);
  };

  const syncAudio = () => {
    const s = gameRef.current;
    gameAudio.enabled = s.soundOn;
    gameAudio.volume = s.volume;
    gameAudio.setEnabled(s.soundOn);
    gameAudio.setVolume(s.volume);
  };

  // ---- initial load ----
  useEffect(() => {
    if (loadedRef.current || load.isPending) return;
    const restored = deserialize(load.data?.state ?? null);
    if (restored) {
      gameRef.current = restored;
    } else {
      const fresh = freshState();
      fresh.camera.cell = window.innerWidth < 640 ? 28 : 42;
      gameRef.current = fresh;
    }
    // Opening framing: readable zoom, centred on the player's machines.
    // A saved camera lost far from any building (exploring with the old
    // camera D-pad) recentres on the factory; a normal saved view is kept.
    // The wide zoom-out stays one pinch / ⤢ away, it is just not the opening.
    {
      const g = gameRef.current;
      const openingCell = Math.min(44, Math.max(24, window.innerWidth / 36));
      g.camera.cell = Math.min(MAX_CELL, Math.max(openingCell, g.camera.cell));
      const anchor = g.buildings.length
        ? {
            x: g.buildings.reduce((n, b) => n + b.x + 0.5, 0) / g.buildings.length,
            y: g.buildings.reduce((n, b) => n + b.y + 0.5, 0) / g.buildings.length,
          }
        : { x: 8.5, y: 8.5 };
      const nearest = g.buildings.length
        ? Math.min(...g.buildings.map((b) => Math.hypot(b.x + 0.5 - g.camera.x, b.y + 0.5 - g.camera.y)))
        : Math.hypot(anchor.x - g.camera.x, anchor.y - g.camera.y);
      if (nearest > 35) {
        g.camera.x = anchor.x;
        g.camera.y = anchor.y;
      }
    }
    if (!gameRef.current.dpadChosen) {
      // default: D-pad on touch screens, off with mouse; player can change
      gameRef.current.showDpad = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    }
    loadedRef.current = true;
    setSaveExists(load.data?.state != null);
    setLastSavedAt(load.data?.updatedAt ?? null);
    if (gameRef.current.powerNotice) {
      // v5 migration: old factory was wired up for free, tell the player once
      gameRef.current.powerNotice = false;
      window.setTimeout(() => {
        showToast("⚡ Novidade: energia agora vai por postes e cabos! Coloquei postes e cabos de graça ligando sua fábrica atual — reorganize quando quiser (aba Energia).", 7000);
        saveSoon();
      }, 600);
    }
    lastSampleRef.current = gameRef.current.playSeconds;
    syncAudio();
    setReady(true);
    if (!gameRef.current.tutorialSeen) setTutorialStep(0);
    if (load.isError) setSaveNote("Sem conexão com o save — jogando neste aparelho por enquanto.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load.isPending, load.data, load.isError]);

  // sound starts after the first touch anywhere (autoplay policy)
  useEffect(() => {
    const unlock = () => gameAudio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // ---- canvas sizing + main loop ----
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      sizeRef.current = { w: Math.max(200, rect.width), h: Math.max(200, rect.height) };
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(sizeRef.current.w * dpr);
      canvas.height = Math.round(sizeRef.current.h * dpr);
      canvas.style.width = `${sizeRef.current.w}px`;
      canvas.style.height = `${sizeRef.current.h}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = gameRef.current;
      if (loadedRef.current && cameraTargetRef.current) {
        const target = cameraTargetRef.current;
        const dx = target.x - s.camera.x;
        const dy = target.y - s.camera.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.05) cameraTargetRef.current = null;
        else {
          const step = Math.min(dist, Math.max(7, dist * 4.5) * dt);
          s.camera.x = clamp(s.camera.x + (dx / dist) * step, 0, GRID_W);
          s.camera.y = clamp(s.camera.y + (dy / dist) * step, 0, GRID_H);
        }
      }
      if (loadedRef.current && !pausedRef.current && dt > 0) {
        let remaining = dt * speedRef.current;
        while (remaining > 0) {
          const step = Math.min(0.05, remaining);
          tick(s, {
            onProduce: (item) => prodEventsRef.current.push({ t: s.playSeconds, item }),
            onStore: () => gameAudio.store(),
            onDelivery: () => { gameAudio.mission(); showToast("📦 Pedido entregue! Recompensa no estoque."); },
            onRobotDeliver: () => gameAudio.robot(),
          }, step);
          remaining -= step;
        }
        if (prodEventsRef.current.length > 4000) {
          prodEventsRef.current = prodEventsRef.current.filter((e) => e.t > s.playSeconds - 90);
        }
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const tier = (toolRef.current === "belt4" ? 4 : toolRef.current === "belt3" ? 3 : toolRef.current === "belt2" ? 2 : 1) as 1 | 2 | 3 | 4;
      const preview = beltPathRef.current.length
        ? pathToBelts(beltPathRef.current, dirRef.current, beltEndRef.current, tier)
        : null;
      const pipePreview = pipePathRef.current.length ? [...pipePathRef.current] : null;
      let bpPreview = null;
      if (toolRef.current === "blueprintPaste" && bpHoverRef.current) {
        const bp = s.blueprints.find((b) => b.id === selectedBpRef.current);
        if (bp) {
          const placed = rotateBlueprint(bp, bpRotRef.current);
          bpPreview = {
            x: bpHoverRef.current.x,
            y: bpHoverRef.current.y,
            w: placed.w,
            h: placed.h,
            valid: canPasteBlueprint(s, bp, bpHoverRef.current.x, bpHoverRef.current.y, bpRotRef.current).ok,
            buildings: placed.buildings,
            belts: placed.belts,
            pipes: placed.pipes,
            floors: placed.floors,
            cables: placed.cables,
          };
        }
      }
      let cablePreview = null;
      if (toolRef.current === "cable" && cableStartRef.current !== null && cursorRef.current) {
        const from = s.buildings.find((b) => b.id === cableStartRef.current);
        if (from) {
          const fc = buildingCenter(from);
          const target = buildingAt(s, cursorRef.current.x, cursorRef.current.y);
          const valid = Boolean(
            target && target.id !== from.id && isPowerNode(target.kind) &&
            Math.hypot(buildingCenter(target).x - fc.x, buildingCenter(target).y - fc.y) <=
              Math.min(nodeSpan(from.kind), nodeSpan(target.kind)) &&
            !s.cables.some((c) => (c.a === from.id && c.b === target.id) || (c.a === target.id && c.b === from.id)),
          );
          cablePreview = {
            fromX: fc.x,
            fromY: fc.y - 0.3,
            toX: cursorRef.current.x + 0.5,
            toY: cursorRef.current.y + 0.5,
            valid,
            span: nodeSpan(from.kind),
          };
        }
      }
      drawWorld(ctx, s, sizeRef.current.w, sizeRef.current.h, {
        time: now / 1000,
        ghost: ghostRef.current,
        beltPreview: preview,
        pipePreview,
        selectedId: selectedRef.current,
        showGrid: toolRef.current !== "move",
        selection: selectionRef.current,
        blueprintPreview: bpPreview,
        flashes: flashRef.current.filter((f) => now / 1000 - f.at < 0.6),
        cursor: toolRef.current !== "move" || s.showDpad ? cursorRef.current : null,
        cablePreview,
        highlightNodes: toolRef.current === "cable",
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const rateFor = (item: ItemId): number => {
    const s = gameRef.current;
    const windowSec = Math.min(60, Math.max(15, s.playSeconds));
    const count = prodEventsRef.current.filter((e) => e.item === item && e.t > s.playSeconds - windowSec).length;
    return Math.round((count / windowSec) * 60 * 10) / 10;
  };

  // ---- periodic UI refresh, missions, stats sampling, hum, autosave ----
  useEffect(() => {
    const iv = window.setInterval(() => {
      setUiTick((n) => n + 1);
      const s = gameRef.current;
      if (!loadedRef.current) return;
      let advanced = false;
      while (!s.creative && s.missionIndex < MISSIONS.length) {
        const mission = MISSIONS[s.missionIndex];
        if (!mission || !mission.check(s)) break;
        s.missionIndex += 1;
        grantItems(s, mission.reward);
        advanced = true;
        gameAudio.mission();
        showToast(`★ ${mission.title} · +${costText(mission.reward)}`);
      }
      if (advanced) saveSoon();
      for (const ach of s.creative ? [] : ACHIEVEMENTS) {
        if (s.achievements.includes(ach.id)) continue;
        const [cur, goal] = ach.progress(s);
        if (cur >= goal) {
          s.achievements.push(ach.id);
          gameAudio.mission();
          showToast(`🏆 ${ach.name}`);
          saveSoon();
        }
      }
      // production stats sample every 5s of play time (cap ~12 min)
      if (s.playSeconds - lastSampleRef.current >= 5) {
        lastSampleRef.current = s.playSeconds;
        const rates: Partial<Record<ItemId, number>> = {};
        for (const item of Object.keys(ITEM_LABEL) as ItemId[]) rates[item] = rateFor(item);
        const p = powerInfo(s);
        s.statsHistory.push({ t: s.playSeconds, rates, demand: Math.round(p.demand * 10) / 10, capacity: p.capacity });
        if (s.statsHistory.length > 144) s.statsHistory.splice(0, s.statsHistory.length - 144);
      }
      const active = s.buildings.filter(
        (b) => b.state === "trabalhando" || b.state === "minerando" || b.state === "gerando energia",
      ).length;
      gameAudio.setHum(active, powerInfo(s).factor);
    }, 400);
    const saveIv = window.setInterval(() => { if (loadedRef.current) saveNow(); }, 10000);
    const onVis = () => { if (document.visibilityState === "hidden") saveNow(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(saveIv);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rotateCurrent = () => {
    if (toolRef.current === "blueprintPaste") setBpRot((bpRotRef.current + 1) % 4);
    else setDir(((dirRef.current + 1) % 4) as Dir);
    gameAudio.select();
  };

  // ---- keyboard ----
  // With a build tool selected, arrows/WASD move the build cursor cell by
  // cell (Shift = 5 cells) and Enter confirms — same as the D-pad.
  // In Mover mode they pan the camera. R rotates, Space pauses, Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const s = gameRef.current;
      const stepCells = e.shiftKey ? 4 : 1.5;
      const cursorStep = e.shiftKey ? 5 : 1;
      const building = toolRef.current !== "move";
      if (e.key === "r" || e.key === "R") rotateCurrent();
      else if (e.key === "Enter") { e.preventDefault(); confirmCursor(); }
      else if (e.key === "w" || e.key === "W" || e.key === "ArrowUp") {
        e.preventDefault();
        if (building) moveCursor(0, -1, cursorStep);
        else { cameraTargetRef.current = null; s.camera.y = clamp(s.camera.y - stepCells, 0, GRID_H); }
      } else if (e.key === "s" || e.key === "S" || e.key === "ArrowDown") {
        e.preventDefault();
        if (building) moveCursor(0, 1, cursorStep);
        else { cameraTargetRef.current = null; s.camera.y = clamp(s.camera.y + stepCells, 0, GRID_H); }
      } else if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") {
        e.preventDefault();
        if (building) moveCursor(-1, 0, cursorStep);
        else { cameraTargetRef.current = null; s.camera.x = clamp(s.camera.x - stepCells, 0, GRID_W); }
      } else if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") {
        e.preventDefault();
        if (building) moveCursor(1, 0, cursorStep);
        else { cameraTargetRef.current = null; s.camera.x = clamp(s.camera.x + stepCells, 0, GRID_W); }
      } else if (e.key === "+" || e.key === "=") zoomBy(1.25);
      else if (e.key === "-") zoomBy(0.8);
      else if (e.key === " ") { e.preventDefault(); setPaused(!pausedRef.current); }
      else if (e.key === "Escape") { setOverlay(null); setSelected(null); setSelectedBelt(null); tracingRef.current = false; cableStartRef.current = null; }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- pointer handling ----
  const cellAt = (sx: number, sy: number) => {
    const { w, h } = sizeRef.current;
    const world = screenToWorld(gameRef.current, w, h, sx, sy);
    return { x: Math.floor(world.x), y: Math.floor(world.y), world };
  };

  function refreshGhost() {
    const t = toolRef.current;
    const cur = cursorRef.current;
    if (!cur || t === "move" || t === "blueprintSelect" || t === "blueprintPaste") {
      ghostRef.current = null;
      if (t === "blueprintPaste" && cur) bpHoverRef.current = { ...cur };
      return;
    }
    const { x, y } = cur;
    const s = gameRef.current;
    let valid = false;
    if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") {
      const existing = beltAt(s, x, y);
      const tier = t === "belt4" ? 4 : t === "belt3" ? 3 : t === "belt2" ? 2 : 1;
      valid = canPlaceBelt(s, x, y) && (!existing || existing.tier < tier || t === "belt");
    } else if (t === "pipe") valid = canPlacePipe(s, x, y) && !pipeAt(s, x, y);
    else if (t === "floor") valid = canPlaceFloor(s, x, y);
    else if (t === "cable") {
      const node = buildingAt(s, x, y);
      valid = Boolean(node && isPowerNode(node.kind));
    }
    else if (t === "demolish") valid = Boolean(buildingAt(s, x, y) || beltAt(s, x, y) || pipeAt(s, x, y) || cableAtCell(s, x, y) || s.floors.includes(`${x},${y}`));
    else valid = canPlaceBuilding(s, t, x, y) && canAfford(s, BUILD_COST[t]);
    ghostRef.current = { x, y, valid, kind: t, dir: dirRef.current };
  }

  const updateGhost = (sx: number, sy: number) => {
    const { x, y } = cellAt(sx, sy);
    cursorRef.current = {
      x: Math.min(GRID_W - 1, Math.max(0, x)),
      y: Math.min(GRID_H - 1, Math.max(0, y)),
    };
    refreshGhost();
  };

  const placeBuilding = (x: number, y: number) => {
    const t = toolRef.current;
    const s = gameRef.current;
    if (t === "move" || t === "cable" || t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "pipe" || t === "floor" || t === "demolish" || t === "blueprintSelect" || t === "blueprintPaste") return;
    if (buildingAt(s, x, y)) return; // occupied: ghost already shows red, no plate
    if (!canPlaceBuilding(s, t, x, y)) {
      gameAudio.error();
      const oreHere = oreAt(x, y);
      const gate = oreHere ? mineGate(oreHere) : null;
      if (t === "miner" && oreHere && gate && !hasResearch(s, gate)) showToast(`🔒 Pesquise ${RESEARCH.find((r) => r.id === gate)?.name ?? gate} para minerar ${ITEM_LABEL[oreHere]}.`);
      else if (t === "miner" && !oreHere) showToast("Mineradora vai sobre um nó de minério.");
      else if (t === "extractor" && !isOilAt(x, y)) showToast("Extrator vai sobre um poço de petróleo (mancha preta).");
      else if (t === "waterPump" && !isWaterWellAt(x, y)) showToast("Bomba vai sobre um poço de água (círculo azul).");
      else if (isOilAt(x, y)) showToast("Poço de petróleo: só extrator.");
      else if (isWaterWellAt(x, y)) showToast("Poço de água: só bomba d'água.");
      else if (oreHere) showToast("Nó de minério: só mineradora.");
      else if (terrainAt(x, y) === "tree") showToast("Árvore no caminho.");
      else if (terrainAt(x, y) === "water") showToast("Na água não dá.");
      else showToast("Não dá para construir aí.");
      return;
    }
    const cost = BUILD_COST[t];
    if (!canAfford(s, cost)) {
      gameAudio.error();
      showToast(`Falta: ${costText(missingCost(s, cost))}`);
      return;
    }
    payCost(s, cost);
    const b = makeBuilding(s.nextId++, t, x, y, dirRef.current);
    s.buildings.push(b);
    if (t === "assembler" || t === "advancedAssembler" || t === "nuclearReactor" || t === "fusionReactor" || t === "voidGenerator") gameAudio.advanced();
    else gameAudio.place();
    refreshGhost();
    flashCells([{ x, y }]);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const demolishAt = (x: number, y: number, quiet = false) => {
    const s = gameRef.current;
    const result = demolishAtCell(s, x, y);
    if (!result.kind) return;
    if (result.buildingId !== null && selectedRef.current === result.buildingId) setSelected(null);
    if (result.kind === "belt") {
      setSelectedBelt((cur) => (cur && cur.x === x && cur.y === y ? null : cur));
    }
    void quiet;
    refreshGhost();
    gameAudio.demolish();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Cable tool: connect two node buildings (poste/gerador/acumulador). */
  const tryCableTo = (targetId: number): boolean => {
    const s = gameRef.current;
    const fromId = cableStartRef.current;
    if (fromId === null || fromId === targetId) return false;
    const result = createCable(s, fromId, targetId);
    if (!result.ok) {
      gameAudio.error();
      showToast(result.reason);
      return false;
    }
    cableStartRef.current = null;
    gameAudio.place();
    const a = s.buildings.find((b) => b.id === fromId);
    const b = s.buildings.find((o) => o.id === targetId);
    if (a && b) flashCells([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
    saveSoon();
    setUiTick((v) => v + 1);
    return true;
  };

  /** Cable tool tap/confirm on a cell: start on a node, finish on another. */
  const cableTapCell = (x: number, y: number) => {
    const s = gameRef.current;
    const node = buildingAt(s, x, y);
    if (cableStartRef.current === null) {
      if (node && isPowerNode(node.kind)) {
        cableStartRef.current = node.id;
        gameAudio.select();
        showToast("Cabo iniciado: toque/arraste até outro poste ou gerador.");
      } else {
        gameAudio.error();
        showToast("Comece o cabo num poste, gerador ou acumulador (círculos dourados).");
      }
      return;
    }
    if (node && node.id === cableStartRef.current) {
      cableStartRef.current = null;
      gameAudio.select();
      return;
    }
    if (node && isPowerNode(node.kind)) {
      tryCableTo(node.id);
      return;
    }
    gameAudio.error();
    showToast("Solte o cabo sobre um poste ou gerador dentro do alcance (círculo tracejado).");
  };

  const beltDragTo = (x: number, y: number) => {
    const s = gameRef.current;
    beltEndRef.current = { x, y };
    const path = beltPathRef.current;
    const lastCell = path[path.length - 1];
    if (!lastCell) {
      if (canPlaceBelt(s, x, y)) { path.push({ x, y }); gameAudio.beltCell(); }
      return;
    }
    let cx = lastCell.x;
    let cy = lastCell.y;
    let guard = 0;
    while ((cx !== x || cy !== y) && guard++ < 120) {
      if (cx !== x) cx += Math.sign(x - cx);
      else cy += Math.sign(y - cy);
      const prev = path[path.length - 2];
      if (prev && prev.x === cx && prev.y === cy) {
        path.pop();
        continue;
      }
      if (path.some((c) => c.x === cx && c.y === cy)) continue;
      if (canPlaceBelt(s, cx, cy)) { path.push({ x: cx, y: cy }); gameAudio.beltCell(); }
      else break;
    }
  };

  const commitBelts = () => {
    const s = gameRef.current;
    const tier = (toolRef.current === "belt4" ? 4 : toolRef.current === "belt3" ? 3 : toolRef.current === "belt2" ? 2 : 1) as 1 | 2 | 3 | 4;
    const belts = pathToBelts(beltPathRef.current, dirRef.current, beltEndRef.current, tier);
    beltPathRef.current = [];
    beltEndRef.current = null;
    if (!belts.length) return;
    let placed = 0;
    let upgraded = 0;
    let skipped = 0;
    const doneCells: Array<{ x: number; y: number }> = [];
    for (const nb of belts) {
      const existing = beltAt(s, nb.x, nb.y);
      if (existing) {
        if (tier > existing.tier) {
          const upCost: Cost =
            existing.tier === 1 && tier === 4 ? { ironPlate: 1, copperWire: 2, rubber: 1 }
            : existing.tier === 2 && tier === 4 ? { copperWire: 1, rubber: 1 }
            : existing.tier === 1 && tier === 3 ? { ironPlate: 1, copperWire: 2 }
            : tier === 4 ? BELT4_UPGRADE_COST
            : tier === 3 ? BELT3_UPGRADE_COST
            : BELT_UPGRADE_COST;
          if (canAfford(s, upCost)) {
            payCost(s, upCost);
            existing.tier = tier;
            existing.dir = nb.dir;
            upgraded += 1;
            doneCells.push({ x: nb.x, y: nb.y });
          } else skipped += 1;
        } else if (tier === existing.tier) {
          existing.dir = nb.dir; // re-aiming an existing belt is free
        }
        continue;
      }
      if (canAfford(s, BELT_COST[tier])) {
        payCost(s, BELT_COST[tier]);
        s.belts.push(nb);
        placed += 1;
        doneCells.push({ x: nb.x, y: nb.y });
      } else skipped += 1;
    }
    if (placed || upgraded) { gameAudio.place(); flashCells(doneCells); }
    if (skipped > 0) {
      gameAudio.error();
      showToast(`Faltaram itens p/ ${skipped} esteira(s).`);
    }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const pipeDragTo = (x: number, y: number) => {
    const s = gameRef.current;
    const path = pipePathRef.current;
    const lastCell = path[path.length - 1];
    if (!lastCell) {
      if (canPlacePipe(s, x, y) && !pipeAt(s, x, y)) { path.push({ x, y }); gameAudio.beltCell(); }
      return;
    }
    let cx = lastCell.x;
    let cy = lastCell.y;
    let guard = 0;
    while ((cx !== x || cy !== y) && guard++ < 160) {
      if (cx !== x) cx += Math.sign(x - cx);
      else cy += Math.sign(y - cy);
      const prev = path[path.length - 2];
      if (prev && prev.x === cx && prev.y === cy) { path.pop(); continue; }
      if (path.some((c) => c.x === cx && c.y === cy)) continue;
      if (canPlacePipe(s, cx, cy) && !pipeAt(s, cx, cy)) { path.push({ x: cx, y: cy }); gameAudio.beltCell(); }
      else if (pipeAt(s, cx, cy)) { path.push({ x: cx, y: cy }); } // pass through existing pipe
      else break;
    }
  };

  const commitPipes = () => {
    const s = gameRef.current;
    const cells = pipePathRef.current;
    pipePathRef.current = [];
    let placed = 0;
    let skipped = 0;
    const doneCells: Array<{ x: number; y: number }> = [];
    for (const c of cells) {
      if (pipeAt(s, c.x, c.y)) continue;
      if (!canPlacePipe(s, c.x, c.y)) continue;
      if (canAfford(s, PIPE_COST)) {
        payCost(s, PIPE_COST);
        s.pipes.push({ x: c.x, y: c.y, oil: 0, fluid: null });
        placed += 1;
        doneCells.push(c);
      } else skipped += 1;
    }
    if (placed) { gameAudio.place(); flashCells(doneCells); }
    if (skipped > 0) { gameAudio.error(); showToast(`Faltaram itens p/ ${skipped} cano(s).`); }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const paintFloor = (x: number, y: number) => {
    const s = gameRef.current;
    if (!canPlaceFloor(s, x, y)) return;
    if (!canAfford(s, FLOOR_COST)) return;
    payCost(s, FLOOR_COST);
    s.floors.push(`${x},${y}`);
    gameAudio.beltCell();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const tryPasteBlueprint = (x: number, y: number) => {
    const s = gameRef.current;
    const bp = s.blueprints.find((b) => b.id === selectedBpRef.current);
    if (!bp) {
      showToast("Escolha um blueprint na aba Editar.");
      setOverlay("blueprints");
      return;
    }
    const check = canPasteBlueprint(s, bp, x, y, bpRotRef.current);
    if (!check.ok) {
      gameAudio.error();
      showToast(check.reason);
      return;
    }
    const placedBp = rotateBlueprint(bp, bpRotRef.current);
    pasteBlueprint(s, bp, x, y, bpRotRef.current);
    gameAudio.paste();
    flashCells([
      ...placedBp.buildings.map((b) => ({ x: x + b.dx, y: y + b.dy })),
      ...placedBp.belts.map((b) => ({ x: x + b.dx, y: y + b.dy })),
    ]);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Inspect a cell like a tap in Mover mode (panel or node toast). */
  function inspectCell(x: number, y: number) {
    const s = gameRef.current;
    const b = buildingAt(s, x, y);
    if (b) setSelected(b.id);
    else if (beltAt(s, x, y)) {
      setSelected(null);
      setSelectedBelt({ x, y });
    } else {
      setSelected(null);
      setSelectedBelt(null);
      const ore = oreAt(x, y);
      if (ore) {
        const gate = mineGate(ore);
        showToast(`${ITEM_LABEL[ore]} · ${nodeGradeLabel(x, y)}${gate && !hasResearch(s, gate) ? ` · 🔒 ${RESEARCH.find((r) => r.id === gate)?.name}` : ""}`);
      } else if (isOilAt(x, y)) showToast(`Poço de petróleo · ${nodeGradeLabel(x, y)}`);
      else if (isWaterWellAt(x, y)) showToast(`Poço de água · ${nodeGradeLabel(x, y)}`);
      else {
        const pp = pipeAt(s, x, y);
        const cable = cableAtCell(s, x, y);
        if (pp) showToast(pp.fluid === "water" ? `Cano com água (${pp.oil.toFixed(1)})` : pp.fluid === "oil" ? `Cano com petróleo (${pp.oil.toFixed(1)})` : "Cano vazio");
        else if (cable) {
          const nets = computePowerNetworks(s);
          const netId = nets.byBuilding.get(cable.a)?.networkId;
          const net = nets.networks.find((n) => n.id === netId);
          showToast(net
            ? `Cabo de energia · rede ${net.id}: ${Math.round(net.capacity)}/${Math.round(net.demand)} MW · ${net.machineIds.length} máquina(s) ligada(s). Demolir fica na aba Editar.`
            : "Cabo de energia. Demolir fica na aba Editar.");
        }
      }
    }
  }

  /** D-pad / arrows: move the build cursor cell by cell; the camera
   *  follows smoothly when the cursor nears the edge of the view. While
   *  tracing, each step extends the belt/pipe path (or paints/demolishes). */
  function moveCursor(dx: number, dy: number, steps = 1) {
    const s = gameRef.current;
    if (!cursorRef.current) {
      cursorRef.current = {
        x: Math.min(GRID_W - 1, Math.max(0, Math.floor(s.camera.x))),
        y: Math.min(GRID_H - 1, Math.max(0, Math.floor(s.camera.y))),
      };
    }
    const t = toolRef.current;
    for (let i = 0; i < steps; i++) {
      const cur: { x: number; y: number } = cursorRef.current;
      const nx = Math.min(GRID_W - 1, Math.max(0, cur.x + dx));
      const ny = Math.min(GRID_H - 1, Math.max(0, cur.y + dy));
      if (nx === cur.x && ny === cur.y) break;
      cursorRef.current = { x: nx, y: ny };
      if (tracingRef.current) {
        if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") beltDragTo(nx, ny);
        else if (t === "pipe") pipeDragTo(nx, ny);
        else if (t === "floor") paintFloor(nx, ny);
        else if (t === "demolish") demolishAt(nx, ny, true);
      }
      if (t === "blueprintSelect" && selectionRef.current) {
        selectionRef.current.x1 = nx;
        selectionRef.current.y1 = ny;
      }
      if (t === "blueprintPaste") bpHoverRef.current = { x: nx, y: ny };
    }
    gameAudio.cursor();
    refreshGhost();
    // camera follow: keep the cursor inside a margin of the visible area
    const cur: { x: number; y: number } = cursorRef.current;
    const { w, h } = sizeRef.current;
    const halfW = w / (2 * s.camera.cell);
    const halfH = h / (2 * s.camera.cell);
    const marginX = Math.min(3, halfW * 0.35);
    const marginY = Math.min(3, halfH * 0.35);
    let tx = s.camera.x;
    let ty = s.camera.y;
    if (cur.x + 0.5 < s.camera.x - halfW + marginX) tx = cur.x + 0.5 + halfW - marginX;
    else if (cur.x + 0.5 > s.camera.x + halfW - marginX) tx = cur.x + 0.5 - halfW + marginX;
    if (cur.y + 0.5 < s.camera.y - halfH + marginY) ty = cur.y + 0.5 + halfH - marginY;
    else if (cur.y + 0.5 > s.camera.y + halfH - marginY) ty = cur.y + 0.5 - halfH + marginY;
    if (tx !== s.camera.x || ty !== s.camera.y) {
      cameraTargetRef.current = { x: clamp(tx, 0, GRID_W), y: clamp(ty, 0, GRID_H) };
    }
    setUiTick((v) => v + 1);
  }

  /** D-pad centre / Enter: place, start/finish a belt or pipe trace,
   *  paint, demolish, paste, or inspect — depending on the tool. */
  function confirmCursor() {
    const s = gameRef.current;
    if (!cursorRef.current) {
      cursorRef.current = {
        x: Math.min(GRID_W - 1, Math.max(0, Math.floor(s.camera.x))),
        y: Math.min(GRID_H - 1, Math.max(0, Math.floor(s.camera.y))),
      };
    }
    const { x, y } = cursorRef.current;
    const t = toolRef.current;
    gameAudio.unlock();
    if (t === "move") {
      inspectCell(x, y);
      gameAudio.select();
    } else if (t === "cable") {
      cableTapCell(x, y);
    } else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") {
      if (!tracingRef.current) {
        tracingRef.current = true;
        beltPathRef.current = [];
        beltDragTo(x, y);
        gameAudio.select();
        showToast("Traçando esteira: D-pad anda, ✓ constrói.");
      } else {
        tracingRef.current = false;
        commitBelts();
      }
    } else if (t === "pipe") {
      if (!tracingRef.current) {
        tracingRef.current = true;
        pipePathRef.current = [];
        pipeDragTo(x, y);
        gameAudio.select();
        showToast("Traçando cano: D-pad anda, ✓ constrói.");
      } else {
        tracingRef.current = false;
        commitPipes();
      }
    } else if (t === "floor") {
      tracingRef.current = !tracingRef.current;
      if (tracingRef.current) paintFloor(x, y);
      gameAudio.select();
    } else if (t === "demolish") {
      tracingRef.current = !tracingRef.current;
      if (tracingRef.current) demolishAt(x, y);
      else gameAudio.select();
    } else if (t === "blueprintSelect") {
      if (!selectionRef.current) {
        selectionRef.current = { x0: x, y0: y, x1: x, y1: y };
        gameAudio.select();
        showToast("Canto inicial marcado: ande com o D-pad e confirme o outro canto.");
      } else {
        const sel = selectionRef.current;
        selectionRef.current = null;
        const bp = captureBlueprint(s, sel.x0, sel.y0, sel.x1, sel.y1, `Módulo ${s.blueprints.length + 1}`);
        if (!bp) {
          gameAudio.error();
          showToast("Nada nessa área — marque sobre a fábrica.");
        } else {
          setPendingBp(bp);
          setBpName(bp.name);
          setOverlay("blueprintName");
          gameAudio.select();
        }
      }
    } else if (t === "blueprintPaste") {
      bpHoverRef.current = { x, y };
      tryPasteBlueprint(x, y);
    } else {
      placeBuilding(x, y);
    }
    refreshGhost();
    setUiTick((v) => v + 1);
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    gameAudio.unlock();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: sx, y: sy, startX: sx, startY: sy, moved: false });
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const a = pts[0]; const b = pts[1];
      if (a && b) pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cell: gameRef.current.camera.cell };
      beltPathRef.current = [];
      pipePathRef.current = [];
      selectionRef.current = null;
      return;
    }
    updateGhost(sx, sy);
    const { x, y } = cellAt(sx, sy);
    const t = toolRef.current;
    if (t === "cable") {
      // tap-tap or drag: starting on a node arms the cable; tapping a
      // second node (or releasing the drag on it) completes it
      const node = buildingAt(gameRef.current, x, y);
      if (cableStartRef.current !== null && node && isPowerNode(node.kind) && node.id !== cableStartRef.current) {
        tryCableTo(node.id);
      } else if (node && isPowerNode(node.kind)) {
        cableStartRef.current = node.id;
        gameAudio.select();
      }
    }
    else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") { beltPathRef.current = []; beltDragTo(x, y); }
    else if (t === "pipe") { pipePathRef.current = []; pipeDragTo(x, y); }
    else if (t === "floor") paintFloor(x, y);
    else if (t === "demolish") demolishAt(x, y);
    else if (t === "blueprintSelect") selectionRef.current = { x0: x, y0: y, x1: x, y1: y };
    else if (t === "blueprintPaste") { bpHoverRef.current = { x, y }; }
    else if (t !== "move") placeBuilding(x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const track = pointersRef.current.get(e.pointerId);
    if (track && Math.hypot(sx - track.startX, sy - track.startY) > 7) track.moved = true;
    if (pointersRef.current.size === 2 && pinchRef.current) {
      if (track) { track.x = sx; track.y = sy; }
      const pts = [...pointersRef.current.values()];
      const a = pts[0]; const b = pts[1];
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const s = gameRef.current;
        s.camera.cell = clamp(pinchRef.current.cell * (dist / Math.max(20, pinchRef.current.dist)), MIN_CELL, MAX_CELL);
      }
      return;
    }
    updateGhost(sx, sy);
    const t = toolRef.current;
    if (t === "blueprintPaste") {
      const { x, y } = cellAt(sx, sy);
      bpHoverRef.current = { x, y };
    }
    if (!track) return;
    const s = gameRef.current;
    if (t === "move") {
      cameraTargetRef.current = null;
      const dx = sx - track.x;
      const dy = sy - track.y;
      s.camera.x = clamp(s.camera.x - dx / s.camera.cell, 0, GRID_W);
      s.camera.y = clamp(s.camera.y - dy / s.camera.cell, 0, GRID_H);
    } else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") {
      const { x, y } = cellAt(sx, sy);
      beltDragTo(x, y);
    } else if (t === "pipe") {
      const { x, y } = cellAt(sx, sy);
      pipeDragTo(x, y);
    } else if (t === "floor" && track.moved) {
      const { x, y } = cellAt(sx, sy);
      paintFloor(x, y);
    } else if (t === "demolish" && track.moved) {
      const { x, y } = cellAt(sx, sy);
      demolishAt(x, y, true);
    } else if (t === "blueprintSelect" && selectionRef.current) {
      const { x, y } = cellAt(sx, sy);
      selectionRef.current.x1 = clamp(x, 0, GRID_W - 1);
      selectionRef.current.y1 = clamp(y, 0, GRID_H - 1);
    }
    track.x = sx;
    track.y = sy;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const track = pointersRef.current.get(e.pointerId);
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const t = toolRef.current;
    const { x, y } = cellAt(sx, sy);
    if (t === "cable" && track?.moved && cableStartRef.current !== null) {
      const node = buildingAt(gameRef.current, x, y);
      if (node && isPowerNode(node.kind) && node.id !== cableStartRef.current) {
        tryCableTo(node.id);
      } else {
        cableStartRef.current = null;
        gameAudio.error();
        showToast("Solte o cabo sobre um poste ou gerador dentro do alcance (círculo tracejado).");
      }
    }
    else if ((t === "belt" || t === "belt2" || t === "belt3" || t === "belt4") && beltPathRef.current.length) commitBelts();
    else if (t === "pipe" && pipePathRef.current.length) commitPipes();
    else if (t === "blueprintSelect" && selectionRef.current) {
      const sel = selectionRef.current;
      selectionRef.current = null;
      const s = gameRef.current;
      const bp = captureBlueprint(s, sel.x0, sel.y0, sel.x1, sel.y1, `Módulo ${s.blueprints.length + 1}`);
      if (!bp) {
        gameAudio.error();
        showToast("Nada nessa área — arraste sobre a fábrica.");
      } else {
        setPendingBp(bp);
        setBpName(bp.name);
        setOverlay("blueprintName");
        gameAudio.select();
      }
    } else if (t === "blueprintPaste" && track && !track.moved) {
      tryPasteBlueprint(x, y);
    } else if (t === "move" && track && !track.moved) {
      inspectCell(x, y);
    }
    if (t === "move") saveSoon();
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const s = gameRef.current;
    const { w, h } = sizeRef.current;
    const before = screenToWorld(s, w, h, sx, sy);
    s.camera.cell = clamp(s.camera.cell * Math.exp(-e.deltaY * 0.0012), MIN_CELL, MAX_CELL);
    const after = screenToWorld(s, w, h, sx, sy);
    s.camera.x = clamp(s.camera.x + (before.x - after.x), 0, GRID_W);
    s.camera.y = clamp(s.camera.y + (before.y - after.y), 0, GRID_H);
  };

  const zoomBy = (factor: number) => {
    const s = gameRef.current;
    s.camera.cell = clamp(s.camera.cell * factor, MIN_CELL, MAX_CELL);
    gameAudio.select();
  };

  /** Zoom all the way out: the whole 160x160 world / factory in one view. */
  const zoomFit = () => {
    const s = gameRef.current;
    const { w, h } = sizeRef.current;
    s.camera.cell = clamp(Math.min(w, h) / (GRID_W + 4), MIN_CELL, MAX_CELL);
    cameraTargetRef.current = { x: GRID_W / 2, y: GRID_H / 2 };
    gameAudio.select();
    saveSoon();
  };

  const s = gameRef.current;
  const power = powerInfo(s);
  const mission = MISSIONS[s.missionIndex];
  const selected: Building | undefined = s.buildings.find((b) => b.id === selectedId);
  const selBelt = selectedBelt ? beltAt(s, selectedBelt.x, selectedBelt.y) : undefined;
  // HUD shows the selected building's network, else the busiest one;
  // any other overloaded network still raises the alert
  const selectedNetId = selected ? power.byBuilding.get(selected.id)?.networkId ?? null : null;
  const principalNet =
    power.networks.find((n) => n.id === selectedNetId) ??
    [...power.networks].sort((a, b) => b.demand - a.demand || b.capacity - a.capacity)[0];
  const hudCapacity = principalNet ? principalNet.capacity : 0;
  const hudDemand = principalNet ? principalNet.demand : 0;
  const otherOverloaded = power.networks.find((n) => n.overloaded && n.id !== principalNet?.id);
  const overload = Boolean(principalNet?.overloaded || otherOverloaded);
  const powerPct = hudDemand <= 0 ? 0 : Math.min(100, (hudCapacity / Math.max(hudDemand, 1)) * 100);
  const night = isNight(s.dayTime);
  const biome = BIOME_LABEL[biomeAt(clamp(Math.floor(s.camera.x), 0, GRID_W - 1), clamp(Math.floor(s.camera.y), 0, GRID_H - 1))];
  const selectedBp = s.blueprints.find((b) => b.id === selectedBpId);

  const insertFuelItem = (b: Building, item: ItemId, n: number, cap: number) => {
    const have = availableOf(s, item);
    const amount = s.creative ? Math.min(n, cap - b.fuel) : Math.min(n, have, cap - b.fuel);
    if (amount <= 0) {
      showToast(have <= 0 ? `Sem ${ITEM_LABEL[item]} no estoque.` : "Reservatório cheio.");
      return;
    }
    payCost(s, { [item]: amount } as Cost);
    b.fuel += amount;
    gameAudio.place();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const deliverFromStock = () => {
    if (s.creative) {
      showToast("Pedidos pausados no modo criativo — desligue no menu para entregar.");
      return;
    }
    if (!s.buildings.some((b) => b.kind === "delivery")) {
      showToast("Coloque um Terminal de entregas primeiro (aba Máquinas).");
      return;
    }
    const item = s.delivery.item;
    const want = s.delivery.need - s.delivery.delivered;
    const have = availableOf(s, item);
    const amount = Math.min(want, have);
    if (amount <= 0) {
      showToast(`Sem ${ITEM_LABEL[item]} no estoque.`);
      return;
    }
    payCost(s, { [item]: amount } as Cost);
    let completed = false;
    for (let i = 0; i < amount; i++) completed = countDelivery(s, item) || completed;
    gameAudio.mission();
    showToast(completed ? "📦 Pedido entregue! Recompensa no estoque." : `Entregues ${amount} ${ITEM_SHORT[item]}.`);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const doResearch = (id: string) => {
    const def = RESEARCH.find((r) => r.id === id);
    if (!def || hasResearch(s, id)) return;
    if (s.level < def.level) {
      showToast(`🔒 Alcance o nível ${def.level} primeiro (objetivo de entrega na tela Progresso).`);
      return;
    }
    if (def.requires && !hasResearch(s, def.requires)) {
      showToast(`Pesquise ${RESEARCH.find((r) => r.id === def.requires)?.name} antes.`);
      return;
    }
    if (!canAfford(s, def.cost)) {
      gameAudio.error();
      showToast(`Falta: ${costText(missingCost(s, def.cost))}`);
      return;
    }
    payCost(s, def.cost);
    s.research.push(id);
    gameAudio.mission();
    showToast(`🔬 ${def.name} desbloqueado!`);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleRobot = () => {
    s.robotEnabled = !s.robotEnabled;
    gameAudio.select();
    showToast(s.robotEnabled
      ? `🤖 Robô ajudante ligado (${s.robots.length} na fábrica).`
      : "🤖 Robô ajudante desligado — estacionado onde está.");
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleCreative = () => {
    s.creative = !s.creative;
    gameAudio.select();
    showToast(s.creative
      ? "✦ Modo criativo ligado: construir grátis, estoque intocado, pedidos/conquistas pausados."
      : "Modo normal: construções do criativo ficam, custos voltam.", 4200);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleDpad = () => {
    s.showDpad = !s.showDpad;
    s.dpadChosen = true;
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const newWorld = (enterGame = false) => {
    deletedRef.current = false;
    resetMutation.mutate();
    const fresh = freshState();
    fresh.tutorialSeen = true;
    fresh.camera.cell = window.innerWidth < 640 ? 28 : 42;
    fresh.soundOn = s.soundOn;
    fresh.volume = s.volume;
    fresh.fixDay = s.fixDay;
    fresh.showDpad = s.showDpad;
    fresh.dpadChosen = s.dpadChosen;
    fresh.robotEnabled = s.robotEnabled;
    gameRef.current = fresh;
    prodEventsRef.current = [];
    lastSampleRef.current = 0;
    setSelected(null);
    setSelectedBelt(null);
    setSelectedBp(null);
    setTool("move");
    setOverlay(null);
    setTitlePanel(null);
    setSaveExists(true);
    if (enterGame) setShowTitle(false);
    window.setTimeout(saveNow, 350);
  };

  /** Delete the saved world from the title screen (single save slot). */
  const deleteSave = () => {
    resetMutation.mutate();
    const fresh = freshState();
    fresh.tutorialSeen = s.tutorialSeen;
    fresh.camera.cell = window.innerWidth < 640 ? 28 : 42;
    fresh.soundOn = s.soundOn;
    fresh.volume = s.volume;
    fresh.fixDay = s.fixDay;
    fresh.showDpad = s.showDpad;
    fresh.dpadChosen = s.dpadChosen;
    fresh.robotEnabled = s.robotEnabled;
    gameRef.current = fresh;
    prodEventsRef.current = [];
    lastSampleRef.current = 0;
    deletedRef.current = true;
    setSaveExists(false);
    setLastSavedAt(null);
    setSelected(null);
    setSelectedBelt(null);
    setSelectedBp(null);
    setTool("move");
    setTitlePanel("saves");
    setUiTick((v) => v + 1);
  };

  /** Leave the title screen into the current world. */
  const enterGame = () => {
    gameAudio.unlock();
    gameAudio.select();
    deletedRef.current = false;
    setTitlePanel(null);
    setShowTitle(false);
    saveSoon();
  };

  const finishTutorial = () => {
    gameRef.current.tutorialSeen = true;
    setTutorialStep(null);
    saveSoon();
  };

  const chestStored = (item: ItemId): number =>
    s.buildings.filter((b) => b.kind === "chest" || b.kind === "storageTerminal").reduce((n, b) => n + (b.storage[item] ?? 0), 0);

  const toggleSound = () => {
    s.soundOn = !s.soundOn;
    syncAudio();
    if (s.soundOn) { gameAudio.unlock(); gameAudio.select(); }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleFixDay = () => {
    s.fixDay = !s.fixDay;
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const onExtraAction = (id: string) => {
    if (id === "blueprint") setOverlay("blueprints");
    else if (id === "sound") toggleSound();
    else if (id === "daynight") toggleFixDay();
    else if (id === "help") setOverlay("help");
    else if (id === "progress" || id === "research") setOverlay("progress");
    else if (id === "orders") setOverlay("orders");
    else if (id === "achievements") setOverlay("achievements");
    else if (id === "report") setOverlay("report");
    else if (id === "robot") toggleRobot();
    else if (id === "dpad") toggleDpad();
    else {
      const lock = toolLock(s, id);
      if (lock) {
        gameAudio.error();
        showToast(`🔒 Desbloqueie ${lock}.`);
        setOverlay("progress");
        return;
      }
      setTool(id as Tool);
    }
  };

  const extraLabel = (id: string): string => {
    if (id === "blueprint") return "Blueprints";
    if (id === "sound") return "Som";
    if (id === "daynight") return s.fixDay ? "Dia fixo" : "Dia/noite";
    if (id === "help") return "Ajuda";
    if (id === "progress" || id === "research") return "Níveis";
    if (id === "orders") return "Entrega";
    if (id === "achievements") return "Troféus";
    if (id === "report") return "Relatório";
    if (id === "robot") return "Robô";
    if (id === "dpad") return "D-pad";
    return TOOL_META[id]?.short ?? id;
  };

  const currentTip = (): string => {
    const meta = TOOL_META[tool];
    if (!meta) return "";
    const lock = toolLock(s, tool);
    let text = lock ? `🔒 ${meta.label} — desbloqueie ${lock}.` : `${meta.label} — ${meta.tip}`;
    const cost = toolCost(tool);
    if (cost) {
      const have = Object.entries(cost)
        .map(([k]) => `${availableOf(s, k as ItemId)} ${ITEM_SHORT[k as ItemId]}`)
        .join(", ");
      text += s.creative
        ? " Custo: grátis no modo criativo."
        : ` Custo: ${costText(cost)}${tool.startsWith("belt") || tool === "pipe" || tool === "floor" || tool === "cable" ? " por célula" : ""} (você tem ${have}).`;
    }
    if (tool === "blueprintPaste" && selectedBp) {
      text += ` Colando “${selectedBp.name}” (${costText(blueprintCost(selectedBp))}).`;
    }
    return text;
  };

  const avgDemand = s.statsHistory.length
    ? Math.round((s.statsHistory.reduce((n, p) => n + p.demand, 0) / s.statsHistory.length) * 10) / 10
    : 0;

  const hasSave = saveExists ?? (load.data?.state != null);

  const settingRow = (
    label: string,
    value: string,
    on: boolean,
    ariaLabel: string,
    onClick: () => void,
    hint?: string,
    disabled = false,
  ) => (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className="action-btn !py-2.5 text-left disabled:opacity-40"
    >
      <span className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${on ? "bg-[#c9a227] text-black" : "bg-black/40 text-white/55"}`}>
          {value}
        </span>
      </span>
      {hint && <span className="mt-0.5 block text-[12px] font-normal text-white/60">{hint}</span>}
    </button>
  );

  /** All settings in one clean list, shared by the title screen and the menu. */
  const settingsList = (
    <div className="flex flex-col gap-2">
      {settingRow("🔊 Som", s.soundOn ? "ligado" : "desligado", s.soundOn,
        s.soundOn ? "Desligar som" : "Ligar som", toggleSound)}
      <label className="flex items-center gap-3 rounded-lg border-2 border-black/65 bg-[#3a3f47] px-3 py-2.5 text-[14px] font-bold">
        Volume
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(s.volume * 100)}
          aria-label="Volume do som"
          onChange={(e) => {
            s.volume = Number(e.target.value) / 100;
            if (s.volume > 0) s.soundOn = true;
            syncAudio();
            gameAudio.unlock();
            saveSoon();
            setUiTick((v) => v + 1);
          }}
          className="min-w-0 flex-1 accent-[#c9a227]"
        />
        <span className="font-mono text-[13px]">{Math.round(s.volume * 100)}%</span>
      </label>
      {settingRow("✛ D-pad de posicionar", s.showDpad ? "ligado" : "desligado", s.showDpad,
        s.showDpad ? "Desligar D-pad na tela" : "Ligar D-pad na tela", toggleDpad,
        "Move o cursor de construção célula a célula. Você escolhe se ele fica na tela.")}
      {settingRow("☀ Dia / noite", s.fixDay ? "dia fixo" : "ciclo ligado", s.fixDay,
        s.fixDay ? "Ligar ciclo dia e noite" : "Fixar dia", toggleFixDay)}
      {settingRow("🤖 Robô ajudante", s.robotEnabled ? "ligado" : "desligado", s.robotEnabled,
        s.robotEnabled ? "Desligar robô ajudante" : "Ligar robô ajudante", toggleRobot)}
      {settingRow("✦ Modo criativo", s.creative ? "ligado" : "desligado", s.creative,
        s.creative ? "Desligar modo criativo" : "Ligar modo criativo", toggleCreative,
        "Construir e pesquisar grátis, estoque intocado. Pedidos, missões e conquistas pausam.")}
      {settingRow("⚡ Energia infinita", s.creativePower ? "ligada" : "desligada", s.creativePower,
        s.creativePower ? "Desligar energia infinita do criativo" : "Ligar energia infinita do criativo",
        () => {
          s.creativePower = !s.creativePower;
          gameAudio.select();
          showToast(s.creativePower
            ? "⚡ Energia infinita ligada: máquinas funcionam sem poste/cabo enquanto o criativo estiver ativo."
            : "Energia infinita desligada: cabos e postes voltam a valer.");
          saveSoon();
          setUiTick((v) => v + 1);
        },
        "Só no criativo: dispensa postes e cabos enquanto estiver ligada.",
        !s.creative)}
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-[#1c1f24] text-white">
      <div aria-hidden="true" style={{ height: "env(safe-area-inset-top, 0px)", background: "#1c1f24", flexShrink: 0 }} />

      {/* HUD: energy + stock + mission only; everything else on demand */}
      <header className="z-10 px-2 pt-1.5">
        <div className="flex items-center gap-2">
          <div
            className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-md border px-2 py-1 ${overload ? "border-[#e5484d] bg-[#3a2226]" : "border-black/60 bg-[#2b2f36]"}`}
            role="status"
            aria-label={`Energia${principalNet ? ` da rede ${principalNet.id}` : ""}: ${s.creative && s.creativePower ? "infinita no modo criativo" : `${Math.round(hudCapacity)} de ${Math.round(hudDemand)} megawatts`}${overload ? ", sobrecarga" : ""}${power.unconnectedMachines ? `, ${power.unconnectedMachines} máquina(s) sem ligação` : ""}. Estoque: ${availableOf(s, "ironPlate")} placas, ${availableOf(s, "copperWire")} fios, ${availableOf(s, "coal")} carvão.`}
          >
            <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 ${overload ? "text-[#e5484d]" : "text-[#ffc93c]"}`} fill="currentColor" aria-hidden>
              <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
            </svg>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5 whitespace-nowrap font-mono text-[11.5px] leading-none">
                <span className="font-bold">
                  {s.creative && s.creativePower ? "∞" : `${Math.round(hudCapacity)}/${Math.round(hudDemand)}`} MW
                  {power.networks.length > 1 && principalNet ? <span className="font-normal text-white/55"> rede {principalNet.id}</span> : null}
                </span>
                <span className={`text-[10px] ${overload || power.unconnectedMachines ? "font-bold text-[#ff8589]" : "text-white/60"}`}>
                  {s.creative && s.creativePower
                    ? "criativo"
                    : principalNet?.overloaded
                      ? hudCapacity <= 0 ? "parado!" : "lento!"
                      : otherOverloaded
                        ? `rede ${otherOverloaded.id} lenta!`
                        : power.unconnectedMachines
                          ? `${power.unconnectedMachines} sem ligação`
                          : hudDemand <= 0 ? "livre" : "ok"}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-black/50">
                <div
                  className={`h-full transition-all ${overload ? "bg-[#e5484d]" : "bg-[#ffc93c]"}`}
                  style={{ width: `${hudDemand <= 0 ? 100 : powerPct}%` }}
                />
              </div>
            </div>
          </div>
          <button type="button" aria-label={paused ? "Continuar simulação" : "Pausar simulação"} onClick={() => setPaused(!paused)} className="hud-btn !h-9 !w-9">
            {paused ? "▶" : "❚❚"}
          </button>
          <button type="button" aria-label={`Velocidade ${speed}x, toque para alternar`} onClick={() => setSpeed(speed === 1 ? 2 : 1)} className="hud-btn !h-9 !w-9 font-mono text-[12px] font-bold">
            {speed}x
          </button>
          <button type="button" aria-label="Painel de produção e gráfico" onClick={() => setOverlay("production")} className="hud-btn !h-9 !w-9">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>
          </button>
          <button type="button" aria-label="Menu do jogo" onClick={() => setOverlay("menu")} className="hud-btn !h-9 !w-9">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>

        <div className="mt-1.5 flex items-stretch gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-black/60 bg-[#2b2f36]/95 px-2 py-1" role="status" aria-label={mission ? `Missão atual: ${mission.title}` : "Todas as missões cumpridas"}>
            <span className="shrink-0 rounded bg-[#c9a227] px-1 py-px font-mono text-[10px] font-bold text-black">
              {mission ? `${s.missionIndex + 1}/${MISSIONS.length}` : "★"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold leading-tight">
                {mission ? mission.title : "Fábrica completa — continue expandindo!"}
              </p>
              <p className="hidden truncate text-[10.5px] leading-tight text-white/60 sm:block">
                {mission ? mission.hint : "Explore os biomas, cole blueprints e veja a fábrica acesa à noite."}
              </p>
            </div>
          </div>
          <div
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-black/60 bg-[#2b2f36]/95 px-1.5 py-1 font-mono text-[10px] leading-none text-white/70"
            role="status"
            aria-label={`Nível ${s.level} de 7, ${levelDef(s.level).name}. Estoque para construir: ${availableOf(s, "ironPlate")} placas, ${availableOf(s, "copperWire")} fios, ${availableOf(s, "coal")} carvão`}
          >
            <span className="rounded bg-[#c9a227] px-1 py-px font-bold text-black">Nv {s.level}</span>
            <span><b className="text-[12px] text-white">{availableOf(s, "ironPlate")}</b> pl.</span>
            <span><b className="text-[12px] text-white">{availableOf(s, "copperWire")}</b> fio</span>
            <span><b className="text-[12px] text-white">{availableOf(s, "coal")}</b> carv.</span>
          </div>
        </div>
      </header>

      {/* map */}
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          role="application"
          aria-label="Mapa da fábrica. Arraste para mover, pinça para zoom, toque para construir com a ferramenta selecionada."
          className="block touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
        />
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-[#2e5d23]/80 text-lg font-bold">
            Carregando seu mundo…
          </div>
        )}
        <div className="absolute left-2 top-2 flex flex-col gap-1.5">
          <button type="button" aria-label="Aproximar zoom" onClick={() => zoomBy(1.25)} className="zoom-btn">+</button>
          <button type="button" aria-label="Afastar zoom" onClick={() => zoomBy(0.8)} className="zoom-btn">−</button>
          <button
            type="button"
            aria-label="Ver a fábrica inteira, zoom máximo para fora"
            onClick={zoomFit}
            className="zoom-btn !text-[13px]"
          >
            ⤢
          </button>
          <button
            type="button"
            aria-label="Voltar para a base"
            onClick={() => { cameraTargetRef.current = null; s.camera.x = 8.5; s.camera.y = 8.5; if (s.camera.cell < 16) s.camera.cell = 28; gameAudio.select(); saveSoon(); }}
            className="zoom-btn !text-[13px]"
          >
            ⌂
          </button>
        </div>

        <div
          className="absolute right-2 top-2 rounded-lg border-2 border-black/65 bg-[#2b2f36]/92 px-2 py-1 text-[11px] font-bold shadow-lg"
          role="status"
          aria-label={`${night ? "Noite" : "Dia"} · ${biome} · nível ${s.level}, ${levelDef(s.level).name}${s.creative ? " · modo criativo ativo" : ""}`}
        >
          {night ? "☾" : "☀"} {biome} · Nv {s.level}{s.creative ? <span className="text-[#ffd970]"> · ✦ Criativo</span> : null}
        </div>

        {(tool !== "move" && tool !== "cable" && tool !== "demolish" && tool !== "blueprintSelect" && tool !== "pipe" && tool !== "floor" && tool !== "lamp" && tool !== "fence" && tool !== "sign" && tool !== "tank" && tool !== "bigTank" && tool !== "delivery" && tool !== "hydroGenerator" && tool !== "oilGenerator" && tool !== "fuelGenerator" && tool !== "generator" && tool !== "chest" && tool !== "fusionReactor" && tool !== "voidGenerator" && tool !== "accumulator" && tool !== "storageTerminal" && tool !== "wasteStorage" && tool !== "powerPole" && tool !== "bigPowerPole") && !selected && (
          <button
            type="button"
            aria-label={tool === "blueprintPaste" ? "Girar blueprint" : `Girar saída, atualmente para ${DIR_NAMES[dir]}`}
            onClick={rotateCurrent}
            className="absolute bottom-3 right-2 flex items-center gap-1.5 rounded-lg border-2 border-black/70 bg-[#2b2f36] px-3 py-2 text-sm font-bold shadow-lg active:bg-[#3a3f47]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4" />
            </svg>
            {tool === "blueprintPaste" ? "Girar módulo" : `Girar · ${DIR_NAMES[dir]}`}
          </button>
        )}
        <p className={`pointer-events-none absolute bottom-2 left-2 text-[11px] font-bold text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)] ${s.showDpad && !selected ? "hidden" : ""}`}>
          Criado por r_leichter
        </p>

        {s.showDpad && !selected && (
          <div
            className="absolute bottom-3 left-2 z-20 grid grid-cols-3 gap-1 opacity-95"
            role="group"
            aria-label="D-pad para posicionar: setas movem o cursor célula a célula, botão central confirma"
          >
            {([
              null,
              { d: { x: 0, y: -1 }, glyph: "▲", label: "Mover cursor para cima" },
              null,
              { d: { x: -1, y: 0 }, glyph: "◀", label: "Mover cursor para esquerda" },
              "confirm",
              { d: { x: 1, y: 0 }, glyph: "▶", label: "Mover cursor para direita" },
              null,
              { d: { x: 0, y: 1 }, glyph: "▼", label: "Mover cursor para baixo" },
              null,
            ] as const).map((cell, idx) => {
              if (cell === null) return <span key={idx} className="h-11 w-11" aria-hidden />;
              if (cell === "confirm") {
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={
                      tool === "move" ? "Confirmar: selecionar o que está no cursor"
                      : tracingRef.current ? "Confirmar: construir o traçado"
                      : tool.startsWith("belt") || tool === "pipe" ? "Confirmar: começar o traçado aqui"
                      : "Confirmar: posicionar aqui"
                    }
                    className={`grid h-11 w-11 touch-none place-items-center rounded-full border-2 text-[17px] font-bold shadow-lg ${
                      tracingRef.current
                        ? "border-[#8fe388] bg-[#2e5c2e] text-white"
                        : "border-black/65 bg-[#c9a227] text-black active:bg-[#ffd970]"
                    }`}
                    onPointerDown={(e) => { e.preventDefault(); confirmCursor(); }}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    ✓
                  </button>
                );
              }
              const stopRepeat = () => {
                if (dpadRepeatRef.current) {
                  window.clearTimeout(dpadRepeatRef.current.timeout);
                  window.clearInterval(dpadRepeatRef.current.interval);
                  dpadRepeatRef.current = null;
                }
              };
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={cell.label}
                  className="grid h-11 w-11 touch-none place-items-center rounded-lg border-2 border-black/65 bg-[#2b2f36]/88 text-[16px] font-bold text-white shadow-lg active:bg-[#c9a227] active:text-black"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    stopRepeat();
                    moveCursor(cell.d.x, cell.d.y);
                    const timeout = window.setTimeout(() => {
                      const interval = window.setInterval(() => moveCursor(cell.d.x, cell.d.y), 130);
                      if (dpadRepeatRef.current) dpadRepeatRef.current.interval = interval;
                    }, 380);
                    dpadRepeatRef.current = { timeout, interval: 0 };
                  }}
                  onPointerUp={stopRepeat}
                  onPointerLeave={stopRepeat}
                  onPointerCancel={stopRepeat}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  {cell.glyph}
                </button>
              );
            })}
          </div>
        )}

        {selected && (
          <section aria-label={`Painel da ${BUILDING_LABEL[selected.kind]}`} className="absolute inset-x-2 bottom-2 z-20 max-h-[52%] overflow-y-auto rounded-xl border-2 border-black/70 bg-[#2b2f36]/97 p-3 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">
                  {BUILDING_LABEL[selected.kind]}{selected.level === 2 ? " · Nível 2" : ""}
                  {selected.kind === "miner" && selected.resource
                    ? ` · ${ITEM_LABEL[selected.resource]} (${nodeGradeLabel(selected.x, selected.y)})`
                    : ""}
                </h2>
                <p className="text-[12px] capitalize text-white/65">
                  Estado: <span className={selected.state === "sem ligação" ? "font-bold text-[#f5a54a]" : selected.state.includes("sem") || selected.state.includes("bloquead") ? "font-bold text-[#ff8589]" : "font-bold text-[#8fe388]"}>{selected.state}</span>
                  {["miner", "furnace", "constructor", "refinery", "dronePad", "splitter", "merger", "assembler", "advancedAssembler", "nuclearReactor", "silo"].includes(selected.kind) ? ` · saída para ${DIR_NAMES[selected.dir]}` : ""}
                </p>
              </div>
              <button type="button" aria-label="Fechar painel" onClick={() => setSelected(null)} className="hud-btn shrink-0">✕</button>
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-white/75">{BUILDING_DESC[selected.kind]}</p>
            {(() => {
              const bp = power.byBuilding.get(selected.id);
              const net = bp?.networkId !== null && bp?.networkId !== undefined
                ? power.networks.find((n) => n.id === bp.networkId)
                : undefined;
              if (selected.kind === "powerPole" || selected.kind === "bigPowerPole") {
                return (
                  <p className="mt-1.5 font-mono text-[12.5px] text-[#ffd970]">
                    {net
                      ? `Rede ${net.id}: produção ${Math.round(net.capacity)} MW · consumo ${Math.round(net.demand)} MW · ${net.machineIds.length} máquina(s) ligada(s) · ${net.generatorIds.length} gerador(es) · ${net.poleIds.length} poste(s)${net.overloaded ? " · sobrecarregada (lenta)" : ""}`
                      : "Sem rede."}
                    {` · raio ${poleRadius(selected.kind)} · alcance de cabo ${nodeSpan(selected.kind)} células`}
                  </p>
                );
              }
              if (bp && (net || !bp.connected)) {
                return (
                  <p className={`mt-1.5 font-mono text-[12.5px] ${bp.connected ? "text-white/70" : "font-bold text-[#f5a54a]"}`}>
                    {s.creative && s.creativePower
                      ? "Energia infinita do modo criativo (cabos dispensados enquanto ligado)."
                      : bp.connected && net
                        ? `Ligada à rede ${net.id}: ${Math.round(net.capacity)}/${Math.round(net.demand)} MW${net.overloaded ? " · sobrecarregada (lenta)" : ""}`
                        : "Sem ligação: coloque um poste perto e ligue um cabo dele até um gerador."}
                  </p>
                );
              }
              return null;
            })()}
            {selected.kind === "silo" && (
              <p className="mt-1.5 font-mono text-[12.5px]">
                Guardado: {totalOf(selected.storage)}/{SILO_CAPACITY} itens · saída para {DIR_NAMES[selected.dir]} (gire abaixo)
              </p>
            )}
            {selected.kind === "bigTank" && (
              <p className="mt-1.5 font-mono text-[12.5px]">
                {selected.fluid === "water" ? "Água" : "Petróleo"} guardado: {Math.floor(selected.oil)}/{BIG_TANK_CAPACITY}
              </p>
            )}

            {(selected.kind === "constructor" || selected.kind === "assembler" || selected.kind === "advancedAssembler") && (
              <div className="mt-2">
                <p className="text-[12.5px] font-bold text-white/85">Receita:</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {selected.kind === "constructor" && (
                    <button
                      type="button"
                      aria-label="Receita automática: placa ou fio"
                      aria-pressed={selected.recipe === null}
                      onClick={() => { selected.recipe = null; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                      className={`rounded-lg border-2 px-2 py-1.5 text-[12px] font-bold ${selected.recipe === null ? "border-[#ffc93c] bg-[#4a4230] text-[#ffd970]" : "border-white/15 bg-[#33383f]"}`}
                    >
                      Automática
                    </button>
                  )}
                  {(selected.kind === "constructor" ? CONSTRUCTOR_RECIPES : selected.kind === "assembler" ? ASSEMBLER_RECIPES : ADVANCED_RECIPES)
                    .filter((r) => {
                      if (selected.recipe === r.out) return true; // never take a set recipe away
                      const gate = RECIPE_GATE[r.out];
                      if (gate && !hasResearch(s, gate)) return false;
                      if (LEVEL2_RECIPES.includes(r.out) && s.level < 2) return false;
                      return true;
                    })
                    .map((r) => (
                      <button
                        key={r.out}
                        type="button"
                        aria-label={`Receita ${ITEM_LABEL[r.out]}: ${recipeText(r)}`}
                        aria-pressed={selected.recipe === r.out}
                        onClick={() => { selected.recipe = r.out; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                        className={`rounded-lg border-2 px-2 py-1.5 text-[12px] font-bold ${selected.recipe === r.out ? "border-[#ffc93c] bg-[#4a4230] text-[#ffd970]" : "border-white/15 bg-[#33383f]"}`}
                      >
                        {ITEM_LABEL[r.out]}
                        <span className="block font-mono text-[10.5px] font-normal text-white/60">{recipeText(r)}</span>
                      </button>
                    ))}
                </div>
                {selected.kind === "constructor" && s.level < 2 && (
                  <p className="mt-1.5 text-[12px] text-[#ffd970]">Placa reforçada, cabo e estrutura destravam no nível 2 (objetivo na tela Progresso).</p>
                )}
              </div>
            )}
            {selected.kind === "furnace" && (
              <p className="mt-1.5 font-mono text-[12.5px]">Receita: minério de ferro/cobre/ouro/titânio → lingote</p>
            )}
            {selected.kind === "refinery" && (
              <div className="mt-2">
                <p className="text-[12.5px] font-bold text-white/85">Produto (petróleo no tanque interno: {selected.oil.toFixed(1)}):</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {REFINERY_RECIPES.map((r) => (
                    <button
                      key={r.out}
                      type="button"
                      aria-label={`Refinar ${ITEM_LABEL[r.out]}: ${r.oil} de petróleo viram ${r.n}`}
                      aria-pressed={(selected.recipe ?? "plastic") === r.out}
                      onClick={() => { selected.recipe = r.out; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                      className={`rounded-lg border-2 px-2 py-1.5 text-[12px] font-bold ${(selected.recipe ?? "plastic") === r.out ? "border-[#ffc93c] bg-[#4a4230] text-[#ffd970]" : "border-white/15 bg-[#33383f]"}`}
                    >
                      {ITEM_LABEL[r.out]}
                      <span className="block font-mono text-[10.5px] font-normal text-white/60">{r.oil} petróleo → {r.n} {ITEM_SHORT[r.out]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(selected.kind === "extractor" || selected.kind === "waterPump" || selected.kind === "tank" || selected.kind === "hydroGenerator" || selected.kind === "oilGenerator" || selected.kind === "nuclearReactor") && (
              <p className="mt-1.5 font-mono text-[12.5px]">
                {selected.kind === "tank"
                  ? `${selected.fluid === "water" ? "Água" : "Petróleo"} guardado: ${Math.floor(selected.oil)}/200`
                  : selected.kind === "nuclearReactor"
                    ? `Água de resfriamento: ${selected.oil.toFixed(1)} (usa 5 por célula) · células: ${selected.fuel}/10`
                    : `${selected.fluid === "water" ? "Água" : "Petróleo"} no reservatório: ${selected.oil.toFixed(1)}`}
                {selected.burnLeft > 0 ? ` · gerando (${Math.ceil(selected.burnLeft)}s)` : ""}
              </p>
            )}
            {selected.kind === "dronePad" && (
              <p className="mt-1.5 font-mono text-[12.5px]">
                Estações no mapa: {s.buildings.filter((b) => b.kind === "dronePad").length} · entregas de drone: {s.droneDeliveries}
              </p>
            )}
            {selected.kind === "accumulator" && (
              <div className="mt-2">
                <div className="h-2.5 overflow-hidden rounded bg-black/50" aria-label="Carga do acumulador">
                  <div className="h-full bg-[#8fe388] transition-all" style={{ width: `${Math.min(100, (selected.charge / 1000) * 100)}%` }} />
                </div>
                <p className="mt-1 font-mono text-[12.5px] text-white/75">
                  Carga: {Math.floor(selected.charge)}/1.000 · devolve até 120 MW quando a rede dele aperta
                  {(() => {
                    const netId = power.byBuilding.get(selected.id)?.networkId;
                    const net = power.networks.find((n) => n.id === netId);
                    return net && net.discharge > 0 ? ` · rede ${net.id} fornecendo ${Math.round(net.discharge)} MW agora` : "";
                  })()}
                </p>
              </div>
            )}
            {selected.kind === "delivery" && (
              <div className="mt-2 rounded-lg bg-black/25 p-2.5">
                <p className="text-[13.5px] font-bold">
                  Pedido: {s.delivery.need} {ITEM_LABEL[s.delivery.item]} · entregues {s.delivery.delivered}/{s.delivery.need}
                </p>
                <div className="mt-1.5 h-2 overflow-hidden rounded bg-black/50">
                  <div className="h-full bg-[#8fe388]" style={{ width: `${(s.delivery.delivered / s.delivery.need) * 100}%` }} />
                </div>
                <p className="mt-1 font-mono text-[12px] text-white/70">
                  Recompensa: {costText(s.delivery.reward)} · você tem {availableOf(s, s.delivery.item)} {ITEM_SHORT[s.delivery.item]}
                </p>
                <button type="button" aria-label="Entregar pedido usando o estoque" onClick={deliverFromStock} className="action-btn mt-2 !bg-[#c9a227] !text-black">
                  Entregar do estoque
                </button>
              </div>
            )}
            {selected.crafting && (
              <div className="mt-2 h-2 overflow-hidden rounded bg-black/50" aria-label="Progresso de fabricação">
                <div
                  className="h-full bg-[#8fe388]"
                  style={{
                    width: `${Math.min(100, (selected.progress / ([...CONSTRUCTOR_RECIPES, ...ASSEMBLER_RECIPES, ...ADVANCED_RECIPES].find((r) => r.out === selected.crafting)?.time ?? REFINERY_RECIPES.find((r) => r.out === selected.crafting)?.time ?? 3)) * 100)}%`,
                  }}
                />
              </div>
            )}
            <BufferLine label="Entrada" rec={selected.input} />
            <BufferLine label="Saída" rec={selected.output} />
            {(selected.kind === "chest" || selected.kind === "storageTerminal" || selected.kind === "wasteStorage" || selected.kind === "silo") && <BufferLine label="Guardado" rec={selected.storage} />}
            {([
              ["generator", "coal", 20],
              ["fuelGenerator", "fuel", 20],
              ["nuclearReactor", "uraniumCell", 10],
              ["fusionReactor", "energyCrystal", 10],
              ["voidGenerator", "antimatterCell", 10],
            ] as const).map(([kind, item, cap]) =>
              selected.kind === kind ? (
                <div key={kind} className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[13px]">
                    {ITEM_LABEL[item]}: <b>{selected.fuel}</b>/{cap} · estoque: <b>{availableOf(s, item)}</b>
                    {selected.burnLeft > 0 ? ` · gerando (${Math.ceil(selected.burnLeft)}s)` : ""}
                  </span>
                  <button type="button" aria-label={`Inserir 1 ${ITEM_LABEL[item]}`} onClick={() => insertFuelItem(selected, item, 1, cap)} className="action-btn">+1 {ITEM_SHORT[item]}</button>
                  <button type="button" aria-label={`Inserir 10 ${ITEM_LABEL[item]}`} onClick={() => insertFuelItem(selected, item, 10, cap)} className="action-btn">+10 {ITEM_SHORT[item]}</button>
                </div>
              ) : null,
            )}
            {(selected.kind === "miner" || selected.kind === "furnace" || selected.kind === "constructor" || selected.kind === "assembler" || selected.kind === "dronePad") && selected.level === 1 && (
              <div className="mt-2.5">
                {(() => {
                  const isDrone = selected.kind === "dronePad";
                  const researchId = isDrone ? "fastDrone" : "machines2";
                  const cost = isDrone ? DRONE_UPGRADE_COST : UPGRADE_COST;
                  const researchName = isDrone ? "Drone rápido" : "Máquinas nível 2";
                  return (
                    <button
                      type="button"
                      aria-label={isDrone ? "Melhorar estação para drone rápido" : "Melhorar máquina para o nível 2"}
                      onClick={() => {
                        if (!hasResearch(s, researchId)) {
                          showToast(`🔒 Pesquise ${researchName} na tela Progresso (aba Extra).`);
                          setOverlay("progress");
                          return;
                        }
                        if (!canAfford(s, cost)) {
                          gameAudio.error();
                          showToast(`Falta: ${costText(missingCost(s, cost))}`);
                          return;
                        }
                        payCost(s, cost);
                        selected.level = 2;
                        gameAudio.advanced();
                        flashCells([{ x: selected.x, y: selected.y }]);
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn !bg-[#c9a227] !text-black"
                    >
                      {hasResearch(s, researchId)
                        ? isDrone
                          ? `Drone rápido — 20 itens, voa mais rápido (${costText(cost)})`
                          : `Melhorar p/ N2 — 2× rápido (${costText(cost)})`
                        : `🔒 ${isDrone ? "Drone rápido" : "Nível 2"}: pesquise ${researchName}`}
                    </button>
                  );
                })()}
              </div>
            )}
            {["miner", "furnace", "constructor", "refinery", "dronePad", "splitter", "merger", "assembler", "advancedAssembler", "nuclearReactor", "silo"].includes(selected.kind) && (
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  aria-label="Girar máquina selecionada"
                  onClick={() => { selected.dir = ((selected.dir + 1) % 4) as Dir; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                  className="action-btn"
                >
                  Girar saída
                </button>
              </div>
            )}
          </section>
        )}

        {!selected && selBelt && selectedBelt && (
          <section aria-label="Painel da esteira" className="absolute inset-x-2 bottom-2 z-20 rounded-xl border-2 border-black/70 bg-[#2b2f36]/97 p-3 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">
                  Esteira nível {selBelt.tier}
                </h2>
                <p className="text-[12.5px] text-white/70">
                  Velocidade: {BELT_SPEED[selBelt.tier]} células/s · sentido {DIR_NAMES[selBelt.dir]}
                  {selBelt.tier === 1 ? " · a N2 anda o dobro; a N3, o triplo; a N4 voa." : selBelt.tier === 2 ? " · trilhos laranja." : selBelt.tier === 3 ? " · trilhos ciano." : " · trilhos roxos, a mais rápida."}
                </p>
              </div>
              <button type="button" aria-label="Fechar painel da esteira" onClick={() => setSelectedBelt(null)} className="hud-btn shrink-0">✕</button>
            </div>
            {selBelt.tier < 4 && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-label={`Melhorar esta esteira para o nível ${selBelt.tier + 1}`}
                  onClick={() => {
                    const nextTier = (selBelt.tier + 1) as 2 | 3 | 4;
                    if (nextTier === 3 && !hasResearch(s, "belt3")) {
                      showToast("🔒 Pesquise Esteira nível 3 na tela Progresso (aba Extra).");
                      setOverlay("progress");
                      return;
                    }
                    if (nextTier === 4 && !hasResearch(s, "belt4")) {
                      showToast("🔒 Pesquise Esteira nível 4 na tela Progresso (aba Extra).");
                      setOverlay("progress");
                      return;
                    }
                    if (nextTier === 2 && s.level < 2) {
                      showToast("🔒 Esteira N2 destrava no nível 2 (tela Progresso).");
                      setOverlay("progress");
                      return;
                    }
                    const upCost = nextTier === 4 ? BELT4_UPGRADE_COST : nextTier === 3 ? BELT3_UPGRADE_COST : BELT_UPGRADE_COST;
                    if (!canAfford(s, upCost)) {
                      gameAudio.error();
                      showToast(`Falta: ${costText(missingCost(s, upCost))}`);
                      return;
                    }
                    payCost(s, upCost);
                    selBelt.tier = nextTier;
                    gameAudio.place();
                    if (selectedBelt) flashCells([selectedBelt]);
                    saveSoon();
                    setUiTick((v) => v + 1);
                  }}
                  className="action-btn !bg-[#c9a227] !text-black"
                >
                  Melhorar p/ N{selBelt.tier + 1} ({costText(selBelt.tier === 3 ? BELT4_UPGRADE_COST : selBelt.tier === 2 ? BELT3_UPGRADE_COST : BELT_UPGRADE_COST)})
                </button>
              </div>
            )}
          </section>
        )}

        {toast && (
          <div role="status" className="absolute left-1/2 top-2 z-20 w-max max-w-[88%] -translate-x-1/2 rounded-md border border-black/70 bg-[#2b2f36]/95 px-2.5 py-1 text-center text-[11.5px] font-bold shadow-lg">
            {toast}
          </div>
        )}
      </div>

      {/* hotbar: clean category tabs, one-line tip for the selected tool */}
      <nav aria-label="Barra de ferramentas de construção" className="z-10 px-2 pb-safe">
        <p className="mx-auto mb-1.5 max-w-xl rounded-md border border-black/50 bg-[#22262c]/95 px-2.5 py-1 text-[11.5px] leading-snug text-white/85" role="status">
          {currentTip()}
        </p>
        <div className="mx-auto max-w-xl rounded-xl border-2 border-black/70 bg-[#22262c]/97 p-1.5 shadow-xl">
          <div className="mb-1.5 flex gap-1" role="tablist" aria-label="Categorias de ferramentas">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={category === c.id}
                aria-label={`Categoria ${c.label}`}
                onClick={() => { setCategory(c.id); gameAudio.select(); }}
                className={`min-w-0 flex-1 whitespace-nowrap rounded-lg px-0 py-1.5 text-[10px] font-bold tracking-tight ${
                  category === c.id ? "bg-[#c9a227] text-black" : "bg-[#33383f] text-white/80 active:bg-[#3f454e]"
                }`}
              >
                {c.short}
              </button>
            ))}
          </div>
          <div className={`grid gap-1 ${(CATEGORIES.find((c) => c.id === category)?.tools.length ?? 0) > 7 ? "grid-cols-5" : "grid-cols-7"}`}>
            {(CATEGORIES.find((c) => c.id === category)?.tools ?? []).map((id) => {
              const isExtraAction = ["blueprint", "sound", "daynight", "help", "progress", "orders", "achievements", "dpad", "report", "robot"].includes(id);
              const lock = isExtraAction ? null : toolLock(s, id);
              const active =
                tool === id ||
                (id === "blueprint" && (tool === "blueprintSelect" || tool === "blueprintPaste")) ||
                (id === "sound" && s.soundOn) ||
                (id === "robot" && s.robotEnabled) ||
                (id === "dpad" && s.showDpad) ||
                (id === "daynight" && s.fixDay);
              const cost = toolCost(id);
              const label = isExtraAction
                ? ({ progress: "Progresso e pesquisas, níveis 1 a 7", report: "Relatório da fábrica: redes, produção e gargalos", robot: s.robotEnabled ? "Robô ajudante ligado, toque para desligar" : "Robô ajudante desligado, toque para ligar", orders: "Entregas", achievements: "Conquistas", dpad: s.showDpad ? "D-pad ligado, toque para desligar" : "D-pad desligado, toque para ligar", sound: s.soundOn ? "Som ligado" : "Som desligado", daynight: s.fixDay ? "Dia fixo" : "Dia e noite", blueprint: "Blueprints", help: "Ajuda" } as Record<string, string>)[id] ?? extraLabel(id)
                : TOOL_META[id]?.label ?? id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={lock ? `${label}, bloqueado: desbloqueie ${lock}` : cost ? `${label}, custo ${costText(cost)}` : label}
                  aria-pressed={active}
                  onClick={() => (isExtraAction || lock ? onExtraAction(id) : setTool(id as Tool))}
                  className={`flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border-2 px-0.5 py-1 text-[10px] font-bold leading-none tracking-tight transition-colors ${
                    active
                      ? "border-[#ffc93c] bg-[#4a4230] text-[#ffd970]"
                      : "border-white/12 bg-[#33383f] text-white/85 active:bg-[#3f454e]"
                  }`}
                >
                  <ToolIcon tool={id} />
                  <span className="max-w-full truncate">{lock ? "🔒 " : ""}{isExtraAction ? extraLabel(id) : TOOL_META[id]?.short}</span>
                  {cost && <span className="max-w-full truncate font-mono text-[8.5px] font-normal text-white/55">{s.creative ? "grátis" : costText(cost)}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="h-2" />
      </nav>

      {/* overlays */}
      {tutorialStep !== null && (
        <Overlay label="Tutorial">
          {(() => {
            const step = TUTORIAL[tutorialStep] ?? TUTORIAL[0]!;
            return (
              <>
                <p className="font-mono text-[12px] text-white/55">Passo {tutorialStep + 1} de {TUTORIAL.length}</p>
                <h2 className="mt-1 text-xl font-bold">{step.title}</h2>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/85">{step.body}</p>
                <div className="mt-4 flex gap-2">
                  <button type="button" aria-label="Pular tutorial" onClick={finishTutorial} className="action-btn flex-1">Pular</button>
                  {tutorialStep < TUTORIAL.length - 1 ? (
                    <button type="button" aria-label="Próximo passo do tutorial" onClick={() => setTutorialStep(tutorialStep + 1)} className="action-btn flex-1 !bg-[#c9a227] !text-black">Próximo</button>
                  ) : (
                    <button type="button" aria-label="Começar a jogar" onClick={finishTutorial} className="action-btn flex-1 !bg-[#c9a227] !text-black">Começar a construir!</button>
                  )}
                </div>
                <p className="mt-3 text-center text-[12px] text-white/50">Criado por r_leichter</p>
              </>
            );
          })()}
        </Overlay>
      )}

      {overlay === "menu" && (
        <Overlay label="Menu do jogo" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Menu</h2>
          <p className="mt-1 text-[13px] text-white/65">{saveNote || "O mundo salva sozinho a cada poucos segundos."}</p>
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" aria-label="Rever tutorial" onClick={() => { setOverlay(null); setTutorialStep(0); }} className="action-btn !py-3 text-left">Rever tutorial</button>
            <button type="button" aria-label="Abrir painel de produção" onClick={() => setOverlay("production")} className="action-btn !py-3 text-left">Produção e gráfico</button>
            <button type="button" aria-label="Abrir blueprints" onClick={() => setOverlay("blueprints")} className="action-btn !py-3 text-left">Blueprints ({s.blueprints.length})</button>
            <button type="button" aria-label="Abrir progresso e pesquisas" onClick={() => setOverlay("progress")} className="action-btn !py-3 text-left">Progresso — nível {s.level}/7 · pesquisas {s.research.length}/{RESEARCH.length}</button>
            <button type="button" aria-label="Abrir pedidos de entrega" onClick={() => setOverlay("orders")} className="action-btn !py-3 text-left">Entregas — pedido: {s.delivery.need} {ITEM_SHORT[s.delivery.item]} ({s.delivery.delivered}/{s.delivery.need})</button>
            <button type="button" aria-label="Abrir conquistas" onClick={() => setOverlay("achievements")} className="action-btn !py-3 text-left">Conquistas ({s.achievements.length}/{ACHIEVEMENTS.length})</button>
            <button type="button" aria-label="Abrir relatório da fábrica" onClick={() => setOverlay("report")} className="action-btn !py-3 text-left">Relatório da fábrica — redes e gargalos</button>
            <button type="button" aria-label="Abrir ajuda" onClick={() => setOverlay("help")} className="action-btn !py-3 text-left">Ajuda — como jogar</button>
            <h3 className="mt-2 text-[13px] font-bold uppercase tracking-wide text-white/55">⚙ Configurações</h3>
            {settingsList}
            <button type="button" aria-label="Salvar agora" onClick={() => saveNow()} className="action-btn !py-3 text-left">Salvar agora</button>
            <button type="button" aria-label="Começar um novo mundo" onClick={() => setOverlay("confirmNew")} className="action-btn !bg-[#5a2b2e] !py-3 text-left text-[#ffb3b5]">Novo mundo (apaga o atual)</button>
          </div>
          <p className="mt-4 text-center text-[12px] text-white/50">BoxFactory · Criado por r_leichter</p>
        </Overlay>
      )}

      {overlay === "confirmNew" && (
        <Overlay label="Confirmar novo mundo" onClose={() => setOverlay("menu")}>
          <h2 className="text-xl font-bold">Começar um novo mundo?</h2>
          <p className="mt-2 text-[14.5px] text-white/85">Sua fábrica atual, estoques, blueprints e missões serão apagados de vez. Não tem volta!</p>
          <div className="mt-4 flex gap-2">
            <button type="button" aria-label="Cancelar novo mundo" onClick={() => setOverlay("menu")} className="action-btn flex-1">Cancelar</button>
            <button type="button" aria-label="Confirmar novo mundo" onClick={() => newWorld()} className="action-btn flex-1 !bg-[#e5484d] !text-white">Sim, apagar tudo</button>
          </div>
        </Overlay>
      )}

      {overlay === "blueprints" && (
        <Overlay label="Blueprints" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Blueprints</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            Salve um módulo pronto (máquinas, esteiras, canos, postes e cabos) e cole repetido onde quiser. O custo é a soma das peças.
          </p>
          <button
            type="button"
            aria-label="Criar novo blueprint selecionando uma área"
            onClick={() => { setOverlay(null); setCategory("edit"); setTool("blueprintSelect"); }}
            className="action-btn mt-3 w-full !bg-[#c9a227] !py-3 !text-black"
          >
            + Criar: selecionar área no mapa
          </button>
          <div className="mt-3 max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {s.blueprints.length === 0 && (
              <p className="rounded-lg bg-black/25 px-3 py-3 text-[13.5px] text-white/70">
                Nenhum blueprint ainda. Monte um modulozinho (ex.: mineradora + fornalha + construtora) e salve ele aqui.
              </p>
            )}
            {s.blueprints.map((bp) => (
              <div key={bp.id} className="rounded-lg border border-white/12 bg-[#33383f] p-2.5">
                <p className="text-[15px] font-bold">{bp.name}</p>
                <p className="font-mono text-[12px] text-white/65">
                  {bp.w}×{bp.h} · {bp.buildings.length} máquinas · {bp.belts.length} esteiras{(bp.cables?.length ?? 0) > 0 ? ` · ${bp.cables?.length} cabos` : ""} · custo {costText(blueprintCost(bp))}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    aria-label={`Colar blueprint ${bp.name}`}
                    onClick={() => {
                      setSelectedBp(bp.id);
                      setBpRot(0);
                      setOverlay(null);
                      setCategory("edit");
                      setTool("blueprintPaste");
                    }}
                    className="action-btn flex-1 !bg-[#c9a227] !text-black"
                  >
                    Colar
                  </button>
                  <button
                    type="button"
                    aria-label={`Apagar blueprint ${bp.name}`}
                    onClick={() => {
                      s.blueprints = s.blueprints.filter((o) => o.id !== bp.id);
                      if (selectedBpId === bp.id) setSelectedBp(null);
                      gameAudio.demolish();
                      saveSoon();
                      setUiTick((v) => v + 1);
                    }}
                    className="action-btn !bg-[#5a2b2e] text-[#ffb3b5]"
                  >
                    Apagar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Overlay>
      )}

      {overlay === "blueprintName" && pendingBp && (
        <Overlay label="Salvar blueprint">
          <h2 className="text-xl font-bold">Salvar blueprint</h2>
          <p className="mt-1 font-mono text-[13px] text-white/70">
            {pendingBp.w}×{pendingBp.h} · {pendingBp.buildings.length} máquinas · {pendingBp.belts.length} esteiras{(pendingBp.cables?.length ?? 0) > 0 ? ` · ${pendingBp.cables?.length} cabos` : ""} · custo ao colar: {costText(blueprintCost(pendingBp))}
          </p>
          <label className="mt-3 block text-[13px] font-bold text-white/80">
            Nome do módulo
            <input
              type="text"
              value={bpName}
              maxLength={40}
              aria-label="Nome do blueprint"
              onChange={(e) => setBpName(e.target.value)}
              className="mt-1 w-full rounded-lg border-2 border-black/60 bg-[#22262c] px-3 py-2.5 text-[15px] text-white outline-none focus:border-[#c9a227]"
            />
          </label>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              aria-label="Cancelar blueprint"
              onClick={() => { setPendingBp(null); setOverlay(null); setTool("move"); }}
              className="action-btn flex-1"
            >
              Cancelar
            </button>
            <button
              type="button"
              aria-label="Salvar blueprint"
              onClick={() => {
                const bp = { ...pendingBp, name: bpName.trim() || pendingBp.name };
                s.blueprints.push(bp);
                setSelectedBp(bp.id);
                setPendingBp(null);
                setOverlay(null);
                setTool("blueprintPaste");
                gameAudio.paste();
                saveSoon();
                setUiTick((v) => v + 1);
              }}
              className="action-btn flex-1 !bg-[#c9a227] !text-black"
            >
              Salvar
            </button>
          </div>
        </Overlay>
      )}

      {overlay === "progress" && (
        <Overlay label="Progresso e pesquisas" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Progresso · nível {s.level} de 7</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            A grade de evolução: cada nível traz uma energia nova, recursos e máquinas.
            Entregue o objetivo do nível atual no Terminal de entregas para destravar o próximo — sem prazo e sem punição.
          </p>
          <div className="mt-3 max-h-[62vh] space-y-2 overflow-y-auto pr-1">
            {LEVELS.map((lv) => {
              const isCurrent = lv.level === s.level;
              const isDone = lv.level < s.level || (lv.level === 7 && s.coresDelivered > 0);
              const locked = lv.level > s.level;
              const objective = lv.objective ?? {};
              const afford = canAfford(s, objective);
              const hasTerminal = s.buildings.some((b) => b.kind === "delivery");
              return (
                <section
                  key={lv.level}
                  aria-label={`Nível ${lv.level}, ${lv.name}${isCurrent ? ", nível atual" : isDone ? ", completo" : ", bloqueado"}`}
                  className={`rounded-lg border-2 p-2.5 ${
                    isCurrent ? "border-[#ffc93c] bg-[#3a3423]" : isDone ? "border-[#8fe388]/50 bg-[#26332a]" : "border-white/12 bg-[#33383f] opacity-75"
                  }`}
                >
                  <p className="text-[15px] font-bold">
                    {isDone ? "✓ " : locked ? "🔒 " : "▶ "}Nível {lv.level} · {lv.name}
                    {isCurrent ? <span className="ml-2 rounded bg-[#c9a227] px-1.5 py-px text-[11px] font-bold text-black">atual</span> : null}
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-white/75">⚡ {lv.energy}</p>
                  <p className="text-[12.5px] leading-snug text-white/75">⛏ {lv.resources}</p>
                  <p className="text-[12.5px] leading-snug text-white/75">🏭 {lv.machines}</p>
                  <p className="mt-1 text-[12.5px] font-bold text-white/85">
                    Objetivo: {lv.objectiveText}
                    {isCurrent && (
                      <span className="font-mono font-normal text-white/65">
                        {" "}· você tem {Object.entries(objective).map(([k, v]) => `${availableOf(s, k as ItemId)}/${v} ${ITEM_SHORT[k as ItemId]}`).join(", ")}
                        {" "}· recompensa {costText(lv.reward)}
                      </span>
                    )}
                    {lv.level === 7 && s.coresDelivered > 0 && (
                      <span className="font-mono font-normal text-white/65"> · núcleos entregues: {s.coresDelivered} (modo livre)</span>
                    )}
                  </p>
                  {isCurrent && (
                    <button
                      type="button"
                      aria-label={lv.level >= 7 ? "Entregar o Núcleo da Fábrica" : `Entregar objetivo e subir para o nível ${lv.level + 1}`}
                      disabled={!afford || !hasTerminal}
                      onClick={() => {
                        const result = tryAdvanceLevel(s);
                        if (result === "advanced") {
                          gameAudio.levelUp();
                          showToast(`🎉 Nível ${s.level} desbloqueado: ${levelDef(s.level).name}!`);
                        } else if (result === "core") {
                          gameAudio.levelUp();
                          showToast("🌟 Núcleo da Fábrica entregue! Modo livre: pedidos infinitos.");
                        } else if (result === "creative") {
                          showToast("Objetivos de nível pausados no modo criativo — desligue no menu para entregar.");
                        } else if (result === "no-terminal") {
                          showToast("Coloque um Terminal de entregas primeiro (aba Máquinas).");
                        } else {
                          gameAudio.error();
                          showToast(`Falta: ${costText(missingCost(s, objective))}`);
                        }
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn mt-2 w-full !bg-[#c9a227] !py-2.5 !text-black disabled:opacity-40"
                    >
                      {!hasTerminal
                        ? "Falta o Terminal de entregas (aba Máquinas)"
                        : afford
                          ? lv.level >= 7 ? "Entregar o Núcleo da Fábrica" : `Entregar e subir para o nível ${lv.level + 1}`
                          : `Falta: ${costText(missingCost(s, objective))}`}
                    </button>
                  )}
                  {/* pesquisas deste nível */}
                  <div className="mt-2 space-y-1.5">
                    {RESEARCH.filter((r) => r.level === lv.level).map((r) => {
                      const done = hasResearch(s, r.id);
                      const prereqOk = !r.requires || hasResearch(s, r.requires);
                      const levelOk = s.level >= r.level;
                      const canPay = canAfford(s, r.cost);
                      return (
                        <div key={r.id} className={`rounded-md border p-2 ${done ? "border-[#8fe388]/40 bg-black/20" : "border-white/10 bg-black/25"}`}>
                          <p className="text-[13.5px] font-bold">{done ? "✓ " : "🔬 "}{r.name}</p>
                          <p className="text-[12px] leading-snug text-white/70">{r.desc}</p>
                          {!done && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <span className="font-mono text-[11.5px] text-white/70">
                                Custo: {costText(r.cost)}
                                {!levelOk ? ` · requer nível ${r.level}` : ""}
                                {levelOk && !prereqOk ? ` · requer ${RESEARCH.find((o) => o.id === r.requires)?.name}` : ""}
                                {levelOk && prereqOk && !canPay ? ` · falta ${costText(missingCost(s, r.cost))}` : ""}
                              </span>
                              <button
                                type="button"
                                aria-label={`Pesquisar ${r.name}`}
                                disabled={!levelOk || !prereqOk || !canPay}
                                onClick={() => doResearch(r.id)}
                                className="action-btn ml-auto shrink-0 !bg-[#c9a227] !text-black disabled:opacity-40"
                              >
                                Pesquisar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </Overlay>
      )}

      {overlay === "orders" && (
        <Overlay label="Pedidos de entrega" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Entregas</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            Pedidos calmos, sem prazo e sem falha. Entregue pelo Terminal de entregas (esteira até ele) ou direto do estoque.
          </p>
          <div className="mt-3 rounded-lg bg-black/25 p-3">
            <p className="text-[16px] font-bold">
              Entregue {s.delivery.need} {ITEM_LABEL[s.delivery.item]}
            </p>
            <div className="mt-2 h-2.5 overflow-hidden rounded bg-black/50">
              <div className="h-full bg-[#8fe388] transition-all" style={{ width: `${(s.delivery.delivered / s.delivery.need) * 100}%` }} />
            </div>
            <p className="mt-1.5 font-mono text-[13px] text-white/75">
              {s.delivery.delivered}/{s.delivery.need} entregues · recompensa: {costText(s.delivery.reward)}
            </p>
            <p className="font-mono text-[13px] text-white/75">
              No seu estoque: {availableOf(s, s.delivery.item)} {ITEM_SHORT[s.delivery.item]} · pedidos completos: {s.deliveriesDone}
            </p>
            <button type="button" aria-label="Entregar pedido usando o estoque" onClick={deliverFromStock} className="action-btn mt-3 w-full !bg-[#c9a227] !py-3 !text-black">
              Entregar do estoque
            </button>
            {!s.buildings.some((b) => b.kind === "delivery") && (
              <p className="mt-2 text-[12.5px] text-[#ffd970]">Falta o Terminal de entregas: aba Máquinas → Entregas (10 placas).</p>
            )}
          </div>
        </Overlay>
      )}

      {overlay === "achievements" && (
        <Overlay label="Conquistas" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Conquistas</h2>
          <p className="mt-1 text-[13.5px] text-white/75">{s.achievements.length} de {ACHIEVEMENTS.length} — coleção relaxante, sem pressa.</p>
          <div className="mt-3 max-h-[56vh] space-y-2 overflow-y-auto pr-1">
            {ACHIEVEMENTS.map((a) => {
              const done = s.achievements.includes(a.id);
              const [cur, goal] = a.progress(s);
              return (
                <div key={a.id} className={`rounded-lg border-2 p-2.5 ${done ? "border-[#ffc93c]/60 bg-[#3a3423]" : "border-white/12 bg-[#33383f]"}`}>
                  <p className="text-[15px] font-bold">{done ? "🏆 " : "☆ "}{a.name}</p>
                  <p className="text-[12.5px] text-white/70">{a.desc}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded bg-black/50">
                      <div className={`h-full ${done ? "bg-[#ffc93c]" : "bg-[#8fe388]"}`} style={{ width: `${Math.min(100, (cur / goal) * 100)}%` }} />
                    </div>
                    <span className="font-mono text-[11.5px] text-white/65">{cur}/{goal}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Overlay>
      )}

      {overlay === "report" && (() => {
        const report = factoryReport(s);
        const totalRate = Math.round(
          (Object.keys(ITEM_LABEL) as ItemId[]).reduce((n, item) => n + rateFor(item), 0) * 10,
        ) / 10;
        return (
          <Overlay label="Relatório da fábrica" onClose={() => setOverlay(null)}>
            <h2 className="text-xl font-bold">Relatório da fábrica</h2>
            <p className="mt-1 font-mono text-[13px] text-white/70">
              Produção total: <b className="text-[#ffd970]">{totalRate} itens/min</b> · {s.buildings.length} construções · {s.cables.length} cabos
              {s.creative ? " · ✦ modo criativo" : ""}
            </p>
            <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              <section aria-label="Redes de energia">
                <h3 className="text-[14px] font-bold text-white/85">⚡ Redes de energia</h3>
                {report.networks.length === 0 && (
                  <p className="mt-1 rounded-lg bg-black/25 px-3 py-2.5 text-[13px] text-white/70">
                    Nenhuma rede ainda: coloque um poste perto das máquinas e arraste um cabo do gerador até ele (aba Energia).
                  </p>
                )}
                <div className="mt-1.5 space-y-1.5">
                  {report.networks.map((net) => (
                    <div
                      key={net.id}
                      className={`rounded-lg border-2 p-2.5 ${net.overloaded ? "border-[#e5484d]/70 bg-[#3a2226]" : "border-white/12 bg-[#33383f]"}`}
                    >
                      <p className="font-mono text-[13px]">
                        <b>Rede {net.id}</b> · {s.creative && s.creativePower ? "∞" : `${Math.round(net.capacity)}/${Math.round(net.demand)} MW`}
                        {net.overloaded ? <span className="font-bold text-[#ff8589]"> · sobrecarregada (lenta)</span> : net.demand > 0 && net.capacity > 0 ? <span className="text-[#8fe388]"> · ok</span> : null}
                      </p>
                      <p className="font-mono text-[12px] text-white/65">
                        {net.machineIds.length} máquina(s) · {net.generatorIds.length} gerador(es) · {net.poleIds.length} poste(s)
                        {net.accumulatorIds.length ? ` · ${net.accumulatorIds.length} acumulador(es), ${Math.floor(net.accumulatorCharge)} guardado${net.discharge > 0 ? `, fornecendo ${Math.round(net.discharge)} MW` : ""}` : ""}
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-black/50">
                        <div
                          className={`h-full ${net.overloaded ? "bg-[#e5484d]" : "bg-[#ffc93c]"}`}
                          style={{ width: `${net.demand <= 0 ? 100 : Math.min(100, (net.capacity / Math.max(net.demand, 1)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                {report.unconnectedMachines > 0 && (
                  <p className="mt-1.5 text-[13px] font-bold text-[#f5a54a]">
                    {report.unconnectedMachines} máquina(s) sem ligação — fora do raio de qualquer poste.
                  </p>
                )}
              </section>

              <section aria-label="Gargalos detectados">
                <h3 className="text-[14px] font-bold text-white/85">🔍 Gargalos</h3>
                {report.issues.length === 0 ? (
                  <p className="mt-1 rounded-lg bg-black/25 px-3 py-2.5 text-[13px] text-[#8fe388]">
                    Nenhum gargalo agora — a fábrica está fluindo. ☀
                  </p>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    {report.issues.map((issue) => (
                      <div key={issue.id} className="flex items-start gap-2 rounded-lg border border-white/12 bg-[#33383f] p-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-bold">
                            {issue.label} <span className="font-mono text-[12px] font-normal text-white/60">×{issue.count}</span>
                          </p>
                          <p className="text-[12.5px] leading-snug text-white/70">{issue.suggestion}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Ver no mapa: ${issue.label}`}
                          onClick={() => {
                            cameraTargetRef.current = { x: issue.x, y: issue.y };
                            if (s.camera.cell < 18) s.camera.cell = 28;
                            if (issue.buildingId !== null) setSelected(issue.buildingId);
                            setOverlay(null);
                            gameAudio.select();
                          }}
                          className="action-btn shrink-0 !bg-[#c9a227] !text-black"
                        >
                          Ver
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section aria-label="Robôs ajudantes">
                <h3 className="text-[14px] font-bold text-white/85">🤖 Robôs ajudantes</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-white/70">
                  {s.robots.length} de {robotLimit(s)} na fábrica · {s.robotDeliveries} entrega(s) feita(s) ·{" "}
                  {s.robotEnabled ? "ligados: levam combustível a geradores famintos e esvaziam máquinas cheias para o baú/silo mais próximo." : "desligados (aba Extra ou menu para ligar)."}
                  {robotLimit(s) < 4 ? " Pesquisas Robôs ajudantes (N2) e Frota de robôs (N5) aumentam a equipe." : ""}
                </p>
              </section>
            </div>
          </Overlay>
        );
      })()}

      {overlay === "help" && (
        <Overlay label="Ajuda" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Como jogar</h2>
          <div className="mt-2 max-h-[58vh] space-y-2.5 overflow-y-auto pr-1 text-[14px] leading-relaxed text-white/85">
            <p><b>Objetivo:</b> relaxar montando máquinas e subir a grade de evolução 1→7. Siga as missões no topo e o objetivo do seu nível na tela Progresso.</p>
            <p><b>Interface:</b> sete abas embaixo (Máquinas, Energia, Transporte, Fluidos, Avançado, Editar, Extra). A linha acima da barra explica a ferramenta e o custo; 🔒 mostra o nível/pesquisa que falta. HUD mostra a rede de energia principal (ou a da máquina selecionada) e avisa se outra rede está lenta ou se há máquina sem ligação. Demolir fica só na aba Editar.</p>
            <p><b>Postes, cabos e redes:</b> máquina só funciona dentro do raio de um poste (círculo dourado ao posicionar/selecionar o poste) ligado por cabos a um gerador. Ferramenta Cabo (aba Energia): arraste de um poste/gerador/acumulador a outro, toque nos dois, ou use o D-pad com ✓ nos dois pontos — o círculo tracejado mostra o alcance (8 células; 14 no poste grande, pesquisa do nível 4) e custa 1 fio por célula. Cada rede separada tem produção/consumo próprios: sobrecarga desacelera só aquela rede. Selo laranja com raio cortado = sem ligação; selo vermelho = sem energia na rede. Tocar num poste mostra a rede dele; tocar num cabo também. Demolir poste/cabo (aba Editar) devolve o custo e nunca apaga máquinas — elas só desligam. Esteiras e canos não consomem energia.</p>
            <p><b>D-pad de posicionar:</b> no celular ele move um cursor dourado célula a célula (segurar repete) e o botão central ✓ confirma: coloca a máquina, começa/termina o traçado de esteira ou cano, liga o cabo entre dois postes/geradores, pinta piso, demole ou seleciona. A câmera acompanha o cursor. Arrastar com o dedo continua funcionando. Liga/desliga na aba Extra ou no menu — quem escolhe é você. No PC, com uma ferramenta selecionada, setas/WASD movem o cursor (Shift = 5 células) e Enter confirma; na ferramenta Mover, elas passeiam a câmera.</p>
            <p><b>Zoom amplo:</b> pinça, rodinha ou +/−; o botão ⤢ afasta até ver a fábrica inteira (160×160) de uma vez, com desenho simplificado para não travar — máquinas viram blocos coloridos com pontinho de estado (verde trabalhando, laranja sem ligação, vermelho sem energia) e os cabos viram traço fino. ⌂ volta à base.</p>
            <p><b>Grade 1→7:</b> 1 Água (15 MW) → 2 Carvão (30, esteira N2/divisor/misturador/estrutura) → 3 Óleo (50, plástico/borracha/circuito) → 4 Combustível, quartzo e ouro (90, esteira N3, máquinas N2, circuito avançado) → 5 Nuclear (250, titânio, montadora, urânio e resíduo) → 6 Fusão (600, cristais de energia, esteira N4, drone rápido, acumulador, computador quântico) → 7 Vazio (1.500, matéria exótica nos cantos, antimatéria e o Núcleo da Fábrica). Cada nível pede entregar um objetivo no Terminal; as pesquisas ficam na mesma tela Progresso, por nível. Depois do Núcleo, modo livre com pedidos infinitos.</p>
            <p><b>Custos suaves:</b> construir gasta itens do inventário, dos baús, do silo e do terminal de estoque. Demolir (aba Editar) devolve 100% do custo e o conteúdo guardado. Sobrecarga só desacelera aquela rede, nunca destrói; nada tem prazo.</p>
            <p><b>Armazenamento grande (pesquisa, nível 3):</b> silo 2×2 guarda 5.000 itens, paga construções com o estoque dele e devolve itens pela seta de saída; tanque grande 2×2 guarda 2.000 de água ou petróleo por canos em qualquer lado.</p>
            <p><b>Robô ajudante:</b> um robozinho já mora na fábrica (pesquisas nos níveis 2 e 5 aumentam para 2 e depois 4). Ele leva até 5 de combustível a geradores famintos (do baú/silo mais próximo ou do seu estoque) e esvazia máquinas com a saída cheia para o armazenamento mais próximo. Liga/desliga na aba Extra ou no menu; desligado, estaciona onde está.</p>
            <p><b>Relatório da fábrica (aba Extra):</b> produção total por minuto, cada rede com produção/consumo e gargalos detectados (sem ligação, sem energia, saída cheia, falta de ingrediente, gerador faminto, esteira saturada) com sugestão curta e botão Ver que leva a câmera até o problema.</p>
            <p><b>Modo criativo (menu):</b> construir e pesquisar grátis, estoque intocado e construções permanecem ao voltar ao modo normal. Pedidos, missões, conquistas e objetivos de nível pausam no criativo; demolir nele não devolve itens. A energia infinita é um interruptor separado do criativo: ligada, dispensa postes e cabos; desligada, os cabos valem normalmente. O selo ✦ Criativo aparece no canto do mapa enquanto ativo.</p>
            <p><b>Fluidos:</b> canos levam água OU petróleo, nunca misturam; tanque guarda 200. Bomba no poço azul, extrator no poço preto, refinaria faz plástico/borracha/combustível, e o reator nuclear bebe água de resfriamento por cano.</p>
            <p><b>Esteiras:</b> arraste ou trace com o D-pad, com curvas. N2 laranja (2×), N3 ciano (3×), N4 roxa (a mais rápida, usa borracha). Arraste por cima das antigas para melhorar. Divisor reparte 1→3, misturador junta 3→1; setas amarelas são saída, azuis entrada.</p>
            <p><b>Receitas:</b> construtora faz placa, fio, parafuso, placa reforçada, cabo, estrutura, cristal, circuito e circuito avançado. A montadora (N5) junta 3 ingredientes: liga de titânio, célula de urânio, bateria e computador quântico. A montadora avançada (N7) faz antimatéria e o Núcleo.</p>
            <p><b>Consumo:</b> mineradora 5 MW, fornalha/construtora 8, montadora 20, montadora avançada 35, bomba 3, extrator 10, refinaria 12, drone 8, divisor/misturador 1 — sempre da rede do poste que cobre a máquina. Esteira e cano não consomem. O acumulador, ligado por cabo, guarda o que sobra na rede dele e devolve até 120 MW nos picos.</p>
            <p><b>Blueprints:</b> aba Editar → Blueprints → selecionar área arrastando ou com o D-pad (confirma os dois cantos). Postes e cabos dentro da área entram no módulo. Cole repetido pagando a soma das peças.</p>
            <p><b>Dia/noite e som:</b> ciclo lento, máquinas acesas à noite; fixe o dia na aba Extra. Teclas: R gira, Enter confirma o cursor, +/− zoom, espaço pausa, Esc fecha.</p>
            <p><b>Save:</b> automático, com seu nível e desbloqueios preservados. Fábricas de antes dos cabos ganharam postes e cabos de graça ligando tudo, para nada parar de funcionar. Na tela inicial ficam Continuar, Saves (ver, carregar e apagar o save), Novo Jogo e o botão pequeno de Configurações no canto.</p>
          </div>
          <p className="mt-3 text-center text-[12px] text-white/50">Criado por r_leichter</p>
        </Overlay>
      )}

      {overlay === "production" && (
        <Overlay label="Painel de produção" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Produção</h2>
          <p className="mt-1 font-mono text-[13px] text-white/70">
            Nível {s.level}/7 ({levelDef(s.level).name}) · Energia {Math.round(power.capacity)}/{Math.round(power.demand)} MW (média {avgDemand} MW) · {s.buildings.length} máquinas · {s.belts.length} esteiras · {s.items.length} itens viajando
          </p>
          <p className="mt-1 font-mono text-[12.5px] leading-relaxed text-white/65">
            {([
              ["hydroGenerator", "água", 15], ["generator", "carvão", 30], ["oilGenerator", "óleo", 50],
              ["fuelGenerator", "combustível", 90], ["nuclearReactor", "nuclear", 250],
              ["fusionReactor", "fusão", 600], ["voidGenerator", "vazio", 1500],
            ] as const)
              .map(([kind, label, mw]) => {
                const n = s.buildings.filter((b) => b.kind === kind && b.burnLeft > 0).length;
                return n > 0 ? `${label} ${n * mw} MW` : null;
              })
              .filter(Boolean)
              .join(" · ") || "nenhum gerador ligado"}
            {power.accumulatorCharge > 0 ? ` · acumulador ${Math.floor(power.accumulatorCharge)} guardado${power.discharge > 0 ? `, fornecendo ${Math.round(power.discharge)} MW` : ""}` : ""}
            {" "}· objetivo do nível: {levelDef(s.level).objectiveText}
          </p>
          <p className="mt-1 font-mono text-[12.5px] leading-relaxed text-white/65">
            {power.networks.length
              ? power.networks.map((n) => `rede ${n.id}: ${Math.round(n.capacity)}/${Math.round(n.demand)} MW · ${n.machineIds.length} máq.${n.overloaded ? " (lenta)" : ""}`).join(" · ")
              : "nenhuma rede: coloque um poste e ligue cabos (aba Energia)"}
            {power.unconnectedMachines ? ` · ${power.unconnectedMachines} máquina(s) sem ligação` : ""}
          </p>
          <button type="button" aria-label="Abrir relatório da fábrica" onClick={() => setOverlay("report")} className="action-btn mt-2 w-full !bg-[#c9a227] !text-black">
            Relatório da fábrica — gargalos e sugestões
          </button>

          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Item do gráfico">
            {(Object.keys(ITEM_LABEL) as ItemId[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-label={`Gráfico de ${ITEM_LABEL[item]}`}
                aria-pressed={graphItem === item}
                onClick={() => setGraphItem(item)}
                className={`rounded-full border-2 px-2.5 py-1 text-[12px] font-bold ${
                  graphItem === item ? "border-[#ffc93c] bg-[#4a4230] text-[#ffd970]" : "border-white/15 bg-[#33383f] text-white/80"
                }`}
              >
                {ITEM_SHORT[item]}
              </button>
            ))}
          </div>
          <ProductionGraph s={s} item={graphItem} currentRate={rateFor(graphItem)} />

          <div className="mt-3 max-h-[34vh] overflow-y-auto rounded-lg border border-white/12">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-black/35 text-white/60">
                <tr>
                  <th className="px-2.5 py-1.5 font-bold">Item</th>
                  <th className="px-2.5 py-1.5 text-right font-bold">/min</th>
                  <th className="px-2.5 py-1.5 text-right font-bold">Produzido</th>
                  <th className="px-2.5 py-1.5 text-right font-bold">Estoque</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {(Object.keys(ITEM_LABEL) as ItemId[]).map((item) => (
                  <tr key={item} className="border-t border-white/8">
                    <td className="px-2.5 py-1.5 font-sans">{ITEM_LABEL[item]}</td>
                    <td className="px-2.5 py-1.5 text-right">{rateFor(item)}</td>
                    <td className="px-2.5 py-1.5 text-right">{s.produced[item] ?? 0}</td>
                    <td className="px-2.5 py-1.5 text-right">{availableOf(s, item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 font-mono text-[13px] text-white/75">
            Total armazenado: <b className="text-white">{s.storedTotal}</b> · nos baús/terminal agora:{" "}
            <b className="text-white">{(Object.keys(ITEM_LABEL) as ItemId[]).reduce((n, i) => n + chestStored(i), 0)}</b>
          </p>
        </Overlay>
      )}

      {/* tela inicial */}
      {showTitle && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center overflow-y-auto bg-[#1c1f24] px-6 py-6 text-center"
          role="dialog"
          aria-label="Tela inicial do BoxFactory"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        >
          {/* configurações: botão pequeno e organizado no canto */}
          <button
            type="button"
            aria-label="Abrir configurações"
            onClick={() => { gameAudio.unlock(); gameAudio.select(); setTitlePanel("settings"); }}
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex items-center gap-1.5 rounded-full border-2 border-black/65 bg-[#2b2f36]/95 px-3 py-1.5 text-[12.5px] font-bold text-white/90 shadow-[0_3px_0_rgba(0,0,0,0.55)] active:translate-y-0.5 active:shadow-none"
          >
            <span aria-hidden className="text-[15px] leading-none">⚙</span> Configurações
          </button>
          {/* cubinhos voxel */}
          <div className="mb-4 mt-auto flex items-end gap-1.5" aria-hidden>
            {["#4c9a3f", "#8a8f98", "#c9a227", "#b0653a", "#4c9a3f"].map((c, i) => (
              <span
                key={i}
                className="block rounded-[3px] border-2 border-black/70"
                style={{
                  width: i === 2 ? 30 : 22,
                  height: i === 2 ? 30 : 22,
                  background: `linear-gradient(180deg, ${c} 0 38%, rgba(0,0,0,0.28) 38% 100%), ${c}`,
                  boxShadow: "inset 0 3px 0 rgba(255,255,255,0.35), 0 3px 0 rgba(0,0,0,0.55)",
                }}
              />
            ))}
          </div>
          {/* logo: o "o" de Box é uma fornalha acesa; esteira, engrenagens e poste enfeitam */}
          <div className="relative max-w-full px-1 pt-9">
            {/* poste com fio e faísca sobre o nome */}
            <svg className="pointer-events-none absolute inset-x-0 top-0 h-10 w-full" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden>
              <path d="M26 6 Q300 52 574 12" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" />
              <path d="M26 2v56M10 12h32" stroke="#8a6b45" strokeWidth="6" strokeLinecap="round" />
              <circle cx="26" cy="8" r="4" fill="#ffc93c" />
              <path d="M520 22l3 7 7 1-6 4 2 7-6-4-6 4 2-7-6-4 7-1z" fill="#ffd970" />
            </svg>
            {/* engrenagens no canto */}
            <svg className="logo-gear pointer-events-none absolute -top-1 right-6 h-8 w-8 text-[#c9a227]" viewBox="0 0 100 100" aria-hidden>
              <g fill="currentColor">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                  <rect key={a} x="42" y="4" width="16" height="20" rx="3" transform={`rotate(${a} 50 50)`} />
                ))}
                <circle cx="50" cy="50" r="30" />
              </g>
              <circle cx="50" cy="50" r="13" fill="#1c1f24" />
            </svg>
            <svg className="logo-gear-rev pointer-events-none absolute right-0 top-5 h-6 w-6 text-[#8a8f98]" viewBox="0 0 100 100" aria-hidden>
              <g fill="currentColor">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                  <rect key={a} x="42" y="4" width="16" height="20" rx="3" transform={`rotate(${a} 50 50)`} />
                ))}
                <circle cx="50" cy="50" r="30" />
              </g>
              <circle cx="50" cy="50" r="13" fill="#1c1f24" />
            </svg>
            <h1
              className="flex items-end justify-center font-black leading-none tracking-tight"
              style={{
                fontSize: "clamp(42px, 12.5vw, 82px)",
                textShadow: "0 3px 0 #6b5510, 0 6px 0 rgba(0,0,0,0.55), 0 10px 22px rgba(0,0,0,0.6)",
              }}
              aria-label="BoxFactory"
            >
              <span aria-hidden>B</span>
              {/* fornalha no lugar do "o" */}
              <svg
                className="mx-[0.02em] shrink-0"
                style={{ width: "0.74em", height: "0.74em", filter: "drop-shadow(0 5px 0 rgba(0,0,0,0.5))" }}
                viewBox="0 0 100 100"
                role="img"
                aria-label="o, uma fornalha acesa"
              >
                <defs>
                  <radialGradient id="furnaceFire" cx="50%" cy="58%" r="55%">
                    <stop offset="0%" stopColor="#fff3b0" />
                    <stop offset="38%" stopColor="#ffb703" />
                    <stop offset="72%" stopColor="#fb8500" />
                    <stop offset="100%" stopColor="#9d0208" />
                  </radialGradient>
                </defs>
                {/* chaminé */}
                <rect x="62" y="2" width="16" height="16" rx="2" fill="#565d66" stroke="rgba(0,0,0,0.7)" strokeWidth="3" />
                <rect x="58" y="0" width="24" height="7" rx="2" fill="#6b727c" stroke="rgba(0,0,0,0.7)" strokeWidth="3" />
                {/* corpo voxel da fornalha */}
                <rect x="6" y="14" width="88" height="82" rx="10" fill="#3a3f47" stroke="rgba(0,0,0,0.75)" strokeWidth="4" />
                <rect x="6" y="14" width="88" height="20" rx="10" fill="#565d66" />
                <rect x="6" y="78" width="88" height="18" rx="9" fill="#2b2f36" />
                {/* rebites */}
                {[[16, 24], [84, 24], [16, 86], [84, 86]].map(([cx, cy]) => (
                  <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.4" fill="#c9a227" stroke="rgba(0,0,0,0.6)" strokeWidth="1.4" />
                ))}
                {/* boca redonda acesa = a letra O */}
                <circle cx="50" cy="56" r="27" fill="#17130e" stroke="#c9a227" strokeWidth="5" />
                <circle className="logo-furnace-glow" cx="50" cy="56" r="21" fill="url(#furnaceFire)" />
                <path d="M36 70c4-8 8-4 10-12 1 6 6 6 8 0 3 7 8 5 10 12-8 4-20 4-28 0z" fill="#fff3b0" opacity="0.9" />
                <path d="M32 56h36M50 38v36" stroke="rgba(0,0,0,0.45)" strokeWidth="3.4" strokeLinecap="round" />
              </svg>
              <span aria-hidden>x<span className="text-[#ffc93c]">Factory</span></span>
            </h1>
            {/* esteirinha com itens passando sob as letras */}
            <div className="relative mt-1 h-[27px] overflow-hidden" aria-hidden>
              {[
                { c: "#d7dbe0", d: "0s" },
                { c: "#e07a3f", d: "2.3s" },
                { c: "#ffc93c", d: "4.6s" },
              ].map((it, i) => (
                <span
                  key={i}
                  className="logo-belt-item absolute bottom-[13px] left-0 block h-[13px] w-[13px] rounded-[3px] border-2 border-black/70"
                  style={{ background: `linear-gradient(180deg, rgba(255,255,255,0.45) 0 35%, rgba(0,0,0,0.22) 35% 100%), ${it.c}`, animationDelay: it.d }}
                />
              ))}
              <div
                className="absolute inset-x-0 bottom-0 h-[13px] rounded-md border-2 border-black/70 bg-[#22262c]"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(90deg, rgba(255,255,255,0.20) 0 3px, transparent 3px 18px)",
                }}
              />
            </div>
          </div>
          <p className="mt-3 max-w-xs text-[13.5px] leading-relaxed text-white/70">
            Monte sua fábrica, ligue as esteiras e relaxe vendo tudo funcionar.
          </p>

          {/* menu principal organizado */}
          <nav aria-label="Menu principal" className="mb-auto mt-6 flex w-full max-w-[300px] flex-col gap-2.5">
            {hasSave ? (
              <button
                type="button"
                aria-label={ready ? "Continuar jogando BoxFactory" : "Carregando o BoxFactory"}
                disabled={!ready}
                onClick={enterGame}
                className="w-full rounded-xl border-2 border-black/70 bg-[#c9a227] px-6 py-4 text-[19px] font-black tracking-wide text-black shadow-[0_5px_0_rgba(0,0,0,0.6)] transition-transform active:translate-y-1 active:shadow-[0_1px_0_rgba(0,0,0,0.6)] disabled:opacity-60"
              >
                {ready ? "▶ CONTINUAR" : "Carregando…"}
              </button>
            ) : (
              <button
                type="button"
                aria-label={ready ? "Começar um novo jogo" : "Carregando o BoxFactory"}
                disabled={!ready}
                onClick={() => { gameAudio.unlock(); gameAudio.select(); newWorld(true); }}
                className="w-full rounded-xl border-2 border-black/70 bg-[#c9a227] px-6 py-4 text-[19px] font-black tracking-wide text-black shadow-[0_5px_0_rgba(0,0,0,0.6)] transition-transform active:translate-y-1 active:shadow-[0_1px_0_rgba(0,0,0,0.6)] disabled:opacity-60"
              >
                {ready ? "▶ NOVO JOGO" : "Carregando…"}
              </button>
            )}
            {ready && hasSave && (
              <p className="-mt-1 font-mono text-[11.5px] text-white/55">
                Nível {s.level} de 7 · {levelDef(s.level).name} · {s.buildings.length} construções · {formatPlayTime(s.playSeconds)} de jogo
              </p>
            )}
            <button
              type="button"
              aria-label="Abrir saves"
              disabled={!ready}
              onClick={() => { gameAudio.unlock(); gameAudio.select(); setTitlePanel("saves"); }}
              className="action-btn flex w-full items-center justify-center gap-2 !py-3 text-[15px] disabled:opacity-60"
            >
              <span aria-hidden>💾</span> Saves
              {ready && hasSave && (
                <span className="rounded-full bg-black/40 px-2 py-0.5 font-mono text-[11px] text-white/70">Nv {s.level}</span>
              )}
            </button>
            {hasSave && (
              <button
                type="button"
                aria-label="Começar um novo jogo"
                disabled={!ready}
                onClick={() => { gameAudio.unlock(); gameAudio.select(); setTitlePanel("confirmNew"); }}
                className="action-btn flex w-full items-center justify-center gap-2 !py-3 text-[15px] disabled:opacity-60"
              >
                <span aria-hidden>✦</span> Novo jogo
              </button>
            )}
            <button
              type="button"
              aria-label="Como jogar BoxFactory"
              onClick={() => { gameAudio.unlock(); setShowTitle(false); setOverlay("help"); }}
              className="action-btn flex w-full items-center justify-center gap-2 !py-3 text-[15px]"
            >
              <span aria-hidden>?</span> Como jogar
            </button>
          </nav>
          <p className="mt-6 pb-safe text-center text-[12px] text-white/45">
            Criado por r_leichter
          </p>

          {/* painel: saves */}
          {titlePanel === "saves" && (
            <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Saves">
              <div className="my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">💾 Saves</h2>
                  <button type="button" aria-label="Fechar saves" onClick={() => setTitlePanel(null)} className="hud-btn">✕</button>
                </div>
                {hasSave ? (
                  <>
                    <div className="mt-3 rounded-xl border border-white/12 bg-black/25 p-3">
                      <p className="text-[15px] font-bold">Minha fábrica</p>
                      <p className="mt-1 font-mono text-[12.5px] leading-relaxed text-white/75">
                        Nível {s.level} de 7 · {levelDef(s.level).name}
                        <br />
                        {s.buildings.length} construções · {s.belts.length} esteiras · {s.cables.length} cabos
                        <br />
                        Tempo de jogo: {formatPlayTime(s.playSeconds)} · Conquistas {s.achievements.length}/{ACHIEVEMENTS.length}
                        <br />
                        Missão: {MISSIONS[s.missionIndex]?.title ?? "todas cumpridas ★"}
                        {lastSavedAt && (
                          <>
                            <br />
                            Salvo em {formatSavedAt(lastSavedAt)}
                          </>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Carregar o save e jogar"
                      onClick={enterGame}
                      className="mt-3 w-full rounded-xl border-2 border-black/70 bg-[#c9a227] px-4 py-3 text-[16px] font-black text-black shadow-[0_4px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none"
                    >
                      ▶ Carregar e jogar
                    </button>
                    <button
                      type="button"
                      aria-label="Apagar o save"
                      onClick={() => setTitlePanel("confirmDelete")}
                      className="action-btn mt-2 w-full !bg-[#5a2b2e] !py-2.5 text-[#ffb3b5]"
                    >
                      🗑 Apagar save
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mt-3 rounded-xl border border-white/12 bg-black/25 p-3 text-[13.5px] leading-relaxed text-white/75">
                      Nenhum save ainda. Comece um novo jogo e sua fábrica fica salva aqui, automaticamente.
                    </p>
                    <button
                      type="button"
                      aria-label="Começar um novo jogo a partir dos saves"
                      onClick={() => { gameAudio.unlock(); gameAudio.select(); newWorld(true); }}
                      className="mt-3 w-full rounded-xl border-2 border-black/70 bg-[#c9a227] px-4 py-3 text-[16px] font-black text-black shadow-[0_4px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none"
                    >
                      ▶ Novo jogo
                    </button>
                  </>
                )}
                <p className="mt-3 text-center text-[11.5px] text-white/45">
                  O mundo salva sozinho a cada poucos segundos.
                </p>
              </div>
            </div>
          )}

          {/* painel: confirmar apagar save */}
          {titlePanel === "confirmDelete" && (
            <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Confirmar apagar save">
              <div className="my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl">
                <h2 className="text-lg font-bold">Apagar o save?</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-white/85">
                  Sua fábrica de nível {s.level}, com {s.buildings.length} construções, será apagada de vez. Não tem volta!
                </p>
                <div className="mt-4 flex gap-2">
                  <button type="button" aria-label="Cancelar apagar save" onClick={() => setTitlePanel("saves")} className="action-btn flex-1 !py-3">Cancelar</button>
                  <button type="button" aria-label="Confirmar apagar save" onClick={deleteSave} className="action-btn flex-1 !bg-[#e5484d] !py-3 !text-white">Sim, apagar</button>
                </div>
              </div>
            </div>
          )}

          {/* painel: confirmar novo jogo */}
          {titlePanel === "confirmNew" && (
            <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Confirmar novo jogo">
              <div className="my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl">
                <h2 className="text-lg font-bold">Começar um novo jogo?</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-white/85">
                  Você já tem uma fábrica de nível {s.level} com {s.buildings.length} construções. O novo jogo apaga esse save e começa do zero.
                </p>
                <div className="mt-4 flex gap-2">
                  <button type="button" aria-label="Cancelar novo jogo" onClick={() => setTitlePanel(null)} className="action-btn flex-1 !py-3">Cancelar</button>
                  <button
                    type="button"
                    aria-label="Confirmar novo jogo"
                    onClick={() => { gameAudio.unlock(); gameAudio.select(); newWorld(true); }}
                    className="action-btn flex-1 !bg-[#e5484d] !py-3 !text-white"
                  >
                    Sim, novo jogo
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* painel: configurações */}
          {titlePanel === "settings" && (
            <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Configurações">
              <div className="my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">⚙ Configurações</h2>
                  <button type="button" aria-label="Fechar configurações" onClick={() => setTitlePanel(null)} className="hud-btn">✕</button>
                </div>
                <div className="mt-3">{settingsList}</div>
                <button
                  type="button"
                  aria-label="Fechar configurações e voltar ao menu"
                  onClick={() => setTitlePanel(null)}
                  className="action-btn mt-3 w-full !py-3"
                >
                  Voltar ao menu
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProductionGraph({ s, item, currentRate }: { s: GameState; item: ItemId; currentRate: number }) {
  const points = s.statsHistory.map((p) => p.rates[item] ?? 0);
  const W = 340;
  const H = 110;
  const max = Math.max(5, ...points, currentRate);
  const coords = points.map((v, i) => {
    const x = points.length <= 1 ? W / 2 : (i / (points.length - 1)) * (W - 16) + 8;
    const y = H - 14 - (v / max) * (H - 30);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <div className="mt-2 rounded-lg border border-white/12 bg-black/25 p-2">
      <p className="font-mono text-[12.5px] text-white/75">
        {ITEM_LABEL[item]}: <b className="text-[#ffd970]">{currentRate}/min</b> agora · pico {Math.round(max * 10) / 10}/min
        {points.length > 1 ? ` · últimos ${Math.round((points.length * 5) / 60 * 10) / 10} min` : ""}
      </p>
      {points.length < 2 ? (
        <p className="py-6 text-center text-[13px] text-white/60">
          Coletando amostras a cada 5s — deixe a fábrica rodar um pouquinho e o gráfico aparece.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mt-1 w-full"
          role="img"
          aria-label={`Gráfico de ${ITEM_LABEL[item]} por minuto ao longo do tempo, agora ${currentRate} por minuto`}
        >
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1={8} x2={W - 8} y1={H - 14 - f * (H - 30)} y2={H - 14 - f * (H - 30)} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          ))}
          <polygon
            points={`8,${H - 14} ${coords.join(" ")} ${W - 8},${H - 14}`}
            fill="rgba(201,162,39,0.25)"
          />
          <polyline points={coords.join(" ")} fill="none" stroke="#ffc93c" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <text x={10} y={14} fill="rgba(255,255,255,0.55)" fontSize="10" fontFamily="monospace">
            {Math.round(max * 10) / 10}/min
          </text>
          <text x={10} y={H - 3} fill="rgba(255,255,255,0.55)" fontSize="10" fontFamily="monospace">
            tempo →
          </text>
        </svg>
      )}
    </div>
  );
}

/** "2h 15min" / "35 min" / "menos de 1 min" for the save card. */
function formatPlayTime(seconds: number): string {
  const totalMin = Math.floor(seconds / 60);
  if (totalMin < 1) return "menos de 1 min";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m} min`;
}

function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Turn a dragged cell path into belts with directions (curves included). */
function pathToBelts(
  path: Array<{ x: number; y: number }>,
  fallbackDir: Dir,
  endCell: { x: number; y: number } | null,
  tier: 1 | 2 | 3 | 4,
): Belt[] {
  return path.map((cell, i) => {
    const next = path[i + 1];
    let dir: Dir = fallbackDir;
    if (next) dir = dirBetween(cell, next) ?? fallbackDir;
    else {
      const prev = path[i - 1];
      if (endCell && Math.abs(endCell.x - cell.x) + Math.abs(endCell.y - cell.y) === 1) {
        dir = dirBetween(cell, endCell) ?? fallbackDir;
      } else if (prev) dir = dirBetween(prev, cell) ?? fallbackDir;
    }
    return { x: cell.x, y: cell.y, dir, tier };
  });
}

function dirBetween(a: { x: number; y: number }, b: { x: number; y: number }): Dir | null {
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  for (let d = 0; d < 4; d++) {
    const [vx, vy] = DIR_VEC[d] ?? [0, 0];
    if (vx === dx && vy === dy) return d as Dir;
  }
  return null;
}

function BufferLine({ label, rec }: { label: string; rec: Partial<Record<ItemId, number>> }) {
  const entries = Object.entries(rec).filter(([, v]) => (v ?? 0) > 0);
  if (!entries.length || totalOf(rec) === 0) return null;
  return (
    <p className="mt-1.5 font-mono text-[12.5px] text-white/85">
      {label}: {entries.map(([k, v]) => `${ITEM_LABEL[k as ItemId]} ×${v}`).join(" · ")}
    </p>
  );
}

function Overlay({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label={label}>
      <div className="my-auto w-full max-w-md rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 shadow-2xl">
        {onClose && (
          <div className="mb-1 flex justify-end">
            <button type="button" aria-label={`Fechar ${label}`} onClick={onClose} className="hud-btn">✕</button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
