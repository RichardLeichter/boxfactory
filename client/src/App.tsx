import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
BIG_TANK_CAPACITY,
ACCELERATOR_MW,
ACCELERATOR_RECIPES,
ADVANCED_RECIPES,
ARC_FURNACE_RECIPES,
ASSEMBLER_RECIPES,
BELT3_UPGRADE_COST,
BELT4_UPGRADE_COST,
BELT_BRIDGE_COST,
BELT_COST,
BELT_UPGRADE_COST,
BIOME_LABEL,
BUILDING_DESC,
BUILDING_LABEL,
BUILD_COST,
buildCostFor,
BOAT_COST,
BOAT_CAPACITY,
PORT_CAPACITY,
POWER_CENTRAL_SHIELD_RADIUS,
SOLAR_ARRAY_PEAK_MW,
TIDE_PEAK_MW,
WIND_PEAK_MW,
ALL_TERRAINS,
cosmicShielded, cosmicVulnerable,
canGenerateTideAt,
canPlacePortAt,
spawnFor,
CONSTRUCTOR_RECIPES,
CRUSHER_RECIPES,
DEFAULT_QUICK_SLOTS,
DIR_NAMES,
DIR_VEC,
DRONE_UPGRADE_COST,
EXTRACTOR_UPGRADE_COST,
FLOOR_COSTS,
BANNER_COLORS,
SIGN_TEXT_MAX,
applyFloorPaint,
bannerColor,
floorKindAt,
floorPaintDelta,
removeFloorAt,
sanitizeSignText,
ITEMS_BY_GROUP,
ITEM_GROUP_LABEL,
ITEM_LABEL,
ITEM_SHORT,
PIPE_BRIDGE_COST,
PIPE_COST,
SILO_CAPACITY,
WORLD_TYPE_LABEL, solarPeakMw, tideFactor, windFactor,
REFINERY_RECIPES,
RAIL_COST,
ROBOT_UNLOCK_LEVELS,
TRAIN_CAPACITY,
TRAIN_COST,
UPGRADE_COST,
applyDemolishPlan,
applyMachineConfig, bottlenecks,
copyMachineConfig,
machineConfigText,
searchMachines,
achievementsForWorld,
availableOf,
beltAt,
biomeAt,
buildingCenter,
buildingHeat,
blueprintCost,
buildingAt,
buildingSize,
canAfford,
canExtractOilAt,
canGenerateLavaAt,
canPumpWaterAt,
canPasteBlueprint,
canPlaceBelt,
canPlaceBeltBridge,
canPlaceBuilding,
canPlacePipe,
canPlacePipeBridge,
canPlaceRail,
extractorMw,
extractorSpeed,
extractorTierUnlockLevel,
fluidGeneratorAtSource,
generatorMw,
generatorOutputMw,
hasSwitch,
generatorYieldMultiplier,
isGeneratorKind,
yieldPercentText,
canRelocateBuilding,
cableAtCell,
centralStock,
centralTotal,
centralsOf,
chestTotal,
depositInventoryToCentral,
droneChannelColor,
droneChannelOf,
dumpChestsToCentral,
cableCost,
computePowerNetworks,
countDelivery,
createCable,
captureBlueprint,
costText,
dedupeTrains,
deserialize,
setActiveWorld,
factoryReport,
freshState,
grantItems,
hasResearch,
heatAffects,
isNight,
isPowerNode,
isExtractorKind, isOilAt,
isWaterWellAt,
levelDef,
levelsForWorld,
levelGate,
makeBuilding,
maxLevelFor,
missionsForWorld,
minerIntervalFor,
normalizeQuickSlots,
mineGate,
missingCost,
nodeGradeLabel,
nodeSpan,
oreAt,
pasteBlueprint,
pipeAt,
planDemolish,
poleRadius,
railAt,
researchDefFor,
researchForWorld,
researchGateFor,
robotLimit,
payCost,
powerInfo,
recipeGateFor,
recipesForWorld,
recipeText,
refineryRecipeText,
canUseModule,
MODULE_ITEM,
setBuildingModule,
randomWorldSeed,
relocateBuilding,
rotateBlueprint,
sendChestToCentral,
serialize,
solarFactor,
storageCapacity,
storageChargeMw,
storageDischargeMw,
storageNormalDischargeMw,
storageEfficiencyText,
terrainAt,
trainOnLine,
tryAdvanceLevel,
withdrawFromCentrals,
toolAllowedInWorld,
totalOf,
worldHeightFor,
worldPreview,
worldWidthFor,
type Belt,
type BeltItem,
type Blueprint,
type Cable,
type DemolishPlan,
type Drone,
type Building,
type BuildingKind,
type Cost,
type Dir,
type FloorKind,
type GameState,
type ItemId,
type MachineConfig,
type ModuleKind,
type Pipe,
type Rail,
type Robot,
type Terrain,
type WorldType
} from "./game";
import { BELT_SPEED, portDockCell, tick } from "./sim";
import { aimAnchor, drawItemTextureIcon, drawMapTextureIcon, drawOverviewStatic, drawWorld, isOverviewZoom, screenToWorld, worldToScreen, type Ghost } from "./render";
import { gameAudio, MUSIC_TRACKS } from "./audio";
import { Manual } from "./manual";
import {
PAD,
PAD_MANUAL,
RepeatGate,
applyDeadzone,
buttonEdges,
padDisplayName,
stickDirection,
type PadGlyph,
} from "./gamepad";

type Tool =
  | "move"
  | "cable"
  | "demolish"
  | "relocate"
  | "belt"
  | "belt2"
  | "belt3"
  | "belt4"
  | "beltBridge"
  | "pipe"
  | "pipeBridge"
  | "rail"
  | "floor"
  | "floorMetal"
  | "floorWood"
  | "floorCaveStone"
  | "floorCrystal"
  | "floorMoon"
  | "floorDeck"
  | "floorRemove"
  | "terrainBrush"
  | "blueprintSelect"
  | "blueprintPaste"
  | BuildingKind;

type Category = "machines" | "energy" | "belts" | "fluids" | "advanced" | "decor" | "map" | "edit" | "extra";

const TOOL_META: Record<string, { label: string; short: string; tip: string }> = {
  move: { label: "Mover câmera / selecionar", short: "Câmera", tip: "Arraste para passear. Toque numa máquina para ver o painel. Com D-pad/setas, o cursor anda célula a célula e o botão central confirma." },
  relocate: { label: "Mover construção", short: "Mover", tip: "Toque numa máquina, baú, silo, tanque, gerador ou poste para levantar e posicionar em outro lugar, grátis e sem perder nada do que está dentro. Esteiras, canos e cabos ligados ficam onde estão (o fio do cabo volta pro estoque)." },
  miner: { label: "Mineradora", short: "Mina", tip: "Toque num nó de minério. N1: 1 item/2s nos nós comuns (2 MW); nós de nível alto demoram mais por item. Melhore no painel: N2 no nível 3 (2×, 3 MW), N3 no nível 5 (3,5×, 4 MW). Nós puros rendem mais." },
  furnace: { label: "Fornalha", short: "Forn.", tip: "Minério vira lingote em 3s; 2 quartzos viram silício, bauxita vira alumínio, pó vira lingote em 2s. Consome 3 MW." },
  constructor: { label: "Construtora", short: "Constr.", tip: "Fabrica a receita do painel: placa, fio, parafuso, engrenagem, motor, circuito, módulos e mais. Consome 4 MW." },
  crusher: { label: "Triturador (N2)", short: "Tritur.", tip: "1 minério de ferro vira 2 pós em 2s — cada pó vira 1 lingote na fornalha em 2s. Também moe quartzo em areia. Consome 6 MW." },
  arcFurnace: { label: "Fornalha de arco (N4)", short: "Arco", tip: "3 lingotes de ferro + carvão viram 2 aços em 6s; no Clássico nível 6, silício vira vidro temperado (nas Cavernas, vidro temperado vem da obsidiana na fornalha). Consome 22 MW." },
  generator: { label: "Gerador a carvão (N2)", short: "Gerador", tip: "Nível 2: queima carvão entregue a ele (esteira, baú via robô ou painel) e gera 30 MW. Sem carvão, não gera. Ligue um cabo dele até um poste." },
  powerPole: { label: "Poste de energia", short: "Poste", tip: "Máquinas dentro do raio do poste funcionam se ele estiver ligado por cabo a um gerador. O círculo mostra o raio ao posicionar." },
  bigPowerPole: { label: "Poste grande de energia", short: "Poste+", tip: "Raio de cobertura e alcance de cabo bem maiores (14 células). Para ligar áreas distantes com poucos postes." },
  cable: { label: "Cabo de energia", short: "Cabo", tip: "Arraste de um poste/gerador a outro (ou toque nos dois; D-pad: ✓ nos dois). Alcance 8 células no poste comum, 14 no grande." },
  silo: { label: "Silo grande", short: "Silo", tip: "2×2, guarda até 5.000 itens que chegam por esteira e devolve pela seta de saída. O estoque dele paga construções." },
  bigTank: { label: "Tanque grande", short: "Tanq.+", tip: "2×2, guarda até 2.000 de água ou petróleo. Canos enchem e esvaziam por qualquer lado." },
  chest: { label: "Baú de armazenamento", short: "Baú", tip: "Baú local: guarda o que chega por esteira, aqui neste lugar. Se uma esteira sair do baú até uma máquina, ela puxa os itens do baú — só o que a receita aceita. O estoque também paga construções." },
  belt: { label: "Esteira", short: "Esteira", tip: "Arraste traçando o caminho, com curvas: 1 item/s. Solte para construir." },
  belt2: { label: "Esteira nível 2", short: "Esteira N2", tip: "2,5 itens/s, trilhos laranja. Arraste sobre esteiras antigas para melhorar." },
  splitter: { label: "Divisor de esteira", short: "Divisor", tip: "Entra por trás, sai repartido para frente, esquerda e direita. Gire com o botão Girar." },
  merger: { label: "Misturador de esteira", short: "Mistur.", tip: "Junta até 3 entradas (trás e lados) numa saída só, a da seta amarela." },
  demolish: { label: "Demolir", short: "Demolir", tip: "Toque direto apaga na hora (inclusive máquina grande). Arraste pintando a linha/área: a prévia vermelha e o reembolso aparecem, solte para apagar. Silo e tanque grande ficam protegidos no arrasto. Dá para desfazer depois." },
  blueprintSelect: { label: "Selecionar área do blueprint", short: "Blueprint", tip: "Arraste um retângulo sobre máquinas e esteiras para salvar o módulo." },
  blueprintPaste: { label: "Colar blueprint", short: "Colar", tip: "Toque onde quer colar. Girar gira o módulo. O custo é a soma das peças." },
  belt3: { label: "Esteira nível 3", short: "Esteira N3", tip: "5 itens/s com alumínio, trilhos ciano. Arraste sobre esteiras antigas para melhorar." },
  belt4: { label: "Esteira nível 4", short: "Esteira N4", tip: "10 itens/s, trilhos roxos com alumínio, borracha e tecido. Arraste sobre as antigas para melhorar." },
  assembler: { label: "Montadora", short: "Montadora", tip: "Microprocessador, célula de urânio, bateria de lítio, blindagem, computador quântico e reprocessamento de resíduo (120 MW). Consome 18 MW." },
  advancedAssembler: { label: "Montadora avançada", short: "Mont. adv.", tip: "Monta o Núcleo da Fábrica (2 computadores quânticos + 2 estruturas modulares + blindagem + antimatéria) a 250 MW." },
  particleAccelerator: { label: "Acelerador de partículas (N7)", short: "Acelerador", tip: "Antimatéria em 12s a 350 MW — só com a rede a 100%; sem carga total, pausa sem perder progresso. Também sintetiza matéria exótica de isótopo reprocessado." },
  nuclearReactor: { label: "Reator nuclear (N5)", short: "Nuclear", tip: "250 MW: célula de urânio por esteira + água de resfriamento por cano. Deixa resíduo na saída." },
  fusionReactor: { label: "Reator de fusão (N6)", short: "Fusão", tip: "600 MW queimando cristal de energia, sem resíduo." },
  voidGenerator: { label: "Gerador do vazio (N7)", short: "Vazio", tip: "O último reator: 1.500 MW por 60s queimando 1 antimatéria do acelerador de partículas. Energia para tudo." },
  accumulator: { label: "Bateria N3 (acumulador)", short: "Bat.N3", tip: "A maior e mais eficiente (97%): guarda 12.000 MJ e devolve 300 MW no uso normal ou 450 MW forçada. Ligue com cabo na rede." },
  solarPanel: { label: "Painel solar (N3)", short: "Solar", tip: "Até 25 MW no pico do meio-dia, zero à noite, sem combustível. Ligue um cabo dele até um poste; combine com baterias para a noite." },
  batteryBank: { label: "Bateria N1 (nível 4)", short: "Bat.N1", tip: "Guarda 500 MJ e devolve 20 MW no uso normal ou 30 MW forçada, com eficiência de 85%. Ligue com cabo; várias somam." },
  batteryBank2: { label: "Bateria N2 (nível 5)", short: "Bat.N2", tip: "Alumínio e lítio: guarda 2.500 MJ e devolve 80 MW no uso normal ou 120 MW forçada, com eficiência de 92%. Ligue com cabo; várias somam." },
  storageTerminal: { label: "Central de estoque", short: "Central", tip: "Todas as centrais se comunicam: mesmo estoque em qualquer central, mesmo longe. No painel: despejar todos os baús aqui, retirar itens e ligar a saída pela seta." },
  wasteStorage: { label: "Depósito de resíduo", short: "Resíduo", tip: "Guarda até 500 resíduos nucleares. Leve o resíduo do reator até ele por esteira." },
  pipe: { label: "Cano", short: "Cano", tip: "Arraste traçando o caminho. Leva água ou petróleo (não mistura). Ligue bomba/extrator, tanque e geradores/refinaria." },
  beltBridge: { label: "Elevador de carga (esteira)", short: "Elevador", tip: "Nível 2: arraste traçando por cima de outra esteira, cano ou trilho — os itens sobem, cruzam sem misturar e descem do outro lado. Comece onde a esteira do chão termina (ou direto da máquina) e termine sobre a continuação." },
  pipeBridge: { label: "Elevador de cano", short: "Elev. cano", tip: "Arraste traçando por cima de outro cano, esteira ou trilho — o fluido cruza elevado sem misturar com o de baixo. Ligue nas pontas em cano do chão, tanque ou máquina, no sentido do traçado." },
  floor: { label: "Piso de concreto", short: "Concreto", tip: "Arraste para pintar setores. Fica embaixo de máquinas e esteiras, sem bloquear nada. Pintar outro piso por cima cobra só a diferença." },
  floorMetal: { label: "Piso de metal", short: "Metal", tip: "Chapa metálica com rebites para setores de máquinas. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  floorWood: { label: "Piso de madeira", short: "Madeira", tip: "Tábuas quentinhas para áreas de descanso e caminhos. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  floorCaveStone: { label: "Piso de pedra da caverna", short: "Pedra", tip: "Ardósia violeta com fissuras e brilho de cristal. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  floorCrystal: { label: "Piso de cristal", short: "Cristal", tip: "Laje facetada ciano/violeta que brilha de leve. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  floorRemove: { label: "Remover piso", short: "Sem piso", tip: "Arraste para tirar só o piso, devolvendo o custo. A máquina ou esteira em cima fica intacta." },
  waterPump: { label: "Bomba d'água", short: "Bomba", tip: "Na margem ou dentro do lago azul (nas Cavernas, o rio subterrâneo), bombeia água para canos. Consome 8 MW (12/16 MW nas melhorias). Energia N1 começa aqui." },
  hydroGenerator: { label: "Gerador a água (N1)", short: "Água", tip: "15 MW na margem ou dentro do lago azul (ou no poço), gerando direto da água. Longe, recebe por cano. Ligue um cabo dele até um poste." },
  lavaGenerator: { label: "Gerador de lava (geotérmico)", short: "Lava", tip: "Só nas Cavernas: 40 MW na margem ou dentro da poça de lava, gerando direto do calor, sem combustível. Ligue um cabo dele até um poste. Como todo gerador, do 4º do mesmo tipo em diante rende menos (50%, 25%…)." },
  oilGenerator: { label: "Gerador a óleo (N3)", short: "Óleo", tip: "50 MW na margem ou dentro do lago de petróleo (ou no poço), captando direto. Longe, petróleo cru por cano." },
  extractor: { label: "Extrator de petróleo", short: "Extrat.", tip: "Sobre ou na margem do lago de petróleo (mancha preta). Consome 8 MW; melhore no painel: N2 no nível 3 (2×, 12 MW), N3 no nível 5 (3,5×, 16 MW). Bomba d'água acompanha." },
  tank: { label: "Tanque", short: "Tanque", tip: "Guarda 200 de água ou petróleo. Ligue canos nele." },
  refinery: { label: "Refinaria", short: "Refin.", tip: "Petróleo vira plástico (+enxofre), borracha, combustível ou polímero; enxofre + água vira ácido (nas Cavernas, é só o ácido, com a água do rio subterrâneo). Consome 12 MW." },
  fuelGenerator: { label: "Gerador a combustível (N4)", short: "Comb.", tip: "90 MW queimando combustível refinado entregue por esteira, baú ou painel. Sem combustível, não gera." },
  dronePad: { label: "Estação de drone", short: "Drone", tip: "Drones em pares: estações com o mesmo nome de par (A com A, B com B) só voam entre si. Nomeie o par no painel. 10 itens por viagem (20 na N2)." },
  delivery: { label: "Terminal de entregas", short: "Entrega", tip: "Entregue os pedidos por esteira ou pelo painel. Sem prazo, só recompensa." },
  lamp: { label: "Poste de luz", short: "Poste", tip: "Acende sozinho à noite e deixa a base linda." },
  fence: { label: "Cerca", short: "Cerca", tip: "Arraste em linha: cantos e junções se ligam sozinhos. Sobre esteira/cano/trilho já colocados ela pula a célula (vira passagem) e continua depois — nada é apagado." },
  wall: { label: "Parede", short: "Parede", tip: "Arraste em linha para fechar setores: cantos, T e cruzamentos contínuos. Sobre esteira/cano/trilho já colocados ela pula a célula (vira passagem) e continua depois — nada é apagado." },
  sign: { label: "Placa com texto", short: "Placa", tip: "Coloque e toque nela para escrever até 48 caracteres. O texto fica salvo e legível no zoom." },
  banner: { label: "Bandeira", short: "Bandeira", tip: "Estandarte colorido para marcar setores. Toque nela para trocar a cor." },
  rail: { label: "Trilho", short: "Trilho", tip: "Arraste traçando a linha férrea, com curvas (pesquisa Ferrovia, nível 4). Ligue uma estação de Carga a uma de Descarga." },
  trainStation: { label: "Estação de trem", short: "Estação", tip: "Encostada num trilho. Modo Carga recebe das esteiras e o trem leva; modo Descarga recebe do trem e empurra pela seta. Compre o trem no painel dela — um trem por linha conectada." },
  solarArray: { label: "Matriz solar lunar (N4)", short: "Matriz", tip: "Só na Lua: até 120 MW no pico do meio-dia, zero à noite, sem combustível. A placa de blindagem protege dos raios cósmicos. Ligue um cabo até um poste e guarde o sol em baterias e na Central." },
  powerCentral: { label: "Central de energia + escudo", short: "Central ⚡", tip: "Só na Lua: guarda 3.000 MJ (descarga 100 MW normal, 150 MW forçada, eficiência 94%) e o escudo antirradiação protege as máquinas num raio de 12 células dos raios cósmicos. Ligue com cabo na rede." },
  tideGenerator: { label: "Gerador de maré (N1)", short: "Maré", tip: "Só na Praia: na margem ou dentro do oceano, até 35 MW com a maré — nunca zera, nem à noite. Ligue um cabo dele até um poste." },
  windTurbine: { label: "Turbina eólica (N2)", short: "Vento", tip: "Só na Praia: até 30 MW no vento forte, brisa comum gera metade. Combine com maré, sol e bateria. Ligue um cabo até um poste." },
  port: { label: "Porto", short: "Porto", tip: "Na margem do oceano (areia encostada na água ou píer dentro dela). Modo Carga recebe das esteiras e o barco leva; modo Descarga recebe do barco e empurra pela seta. Compre o barco no painel dele — 40 itens por viagem." },
  floorMoon: { label: "Piso lunar", short: "Lunar", tip: "Laje cinza com craterinhas para setores da base lunar. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  floorDeck: { label: "Piso de deck", short: "Deck", tip: "Tábuas claras de píer para o porto e caminhos da Praia. Arraste para pintar; fica embaixo de tudo, sem bloquear." },
  terrainBrush: { label: "Pincel de terreno", short: "Pincel", tip: "Mapa próprio (criativo): escolha o terreno na paleta e arraste para pintar o mapa — minérios, lagos, lava, oceano, tudo. Apagar volta ao terreno gerado pela seed." },
};

const CATEGORIES: Array<{ id: Category; label: string; short: string; tools: string[] }> = [
  { id: "machines", label: "Máquinas", short: "Máq.", tools: ["move", "miner", "furnace", "crusher", "constructor", "arcFurnace", "chest", "silo", "storageTerminal", "delivery"] },
  { id: "energy", label: "Energia", short: "Energia", tools: ["move", "powerPole", "cable", "bigPowerPole", "hydroGenerator", "lavaGenerator", "tideGenerator", "windTurbine", "generator", "oilGenerator", "solarPanel", "solarArray", "powerCentral", "fuelGenerator", "batteryBank", "batteryBank2", "accumulator"] },
  { id: "belts", label: "Transporte", short: "Transp.", tools: ["move", "belt", "belt2", "belt3", "belt4", "beltBridge", "splitter", "merger", "dronePad", "rail", "trainStation", "port"] },
  { id: "fluids", label: "Fluidos", short: "Fluidos", tools: ["move", "waterPump", "pipe", "pipeBridge", "tank", "bigTank", "extractor", "refinery"] },
  { id: "advanced", label: "Avançado", short: "Avanç.", tools: ["move", "assembler", "advancedAssembler", "particleAccelerator", "nuclearReactor", "fusionReactor", "voidGenerator", "wasteStorage"] },
  { id: "decor", label: "Decoração", short: "Decor.", tools: ["move", "floor", "floorMetal", "floorWood", "floorCaveStone", "floorCrystal", "floorMoon", "floorDeck", "floorRemove", "wall", "fence", "sign", "banner", "lamp"] },
  { id: "map", label: "Mapa", short: "Mapa", tools: ["move", "terrainBrush"] },
  { id: "edit", label: "Editar", short: "Editar", tools: ["move", "relocate", "demolish", "blueprint"] },
  { id: "extra", label: "Extra", short: "Extra", tools: ["move", "progress", "report", "orders", "achievements", "robot", "dpad", "sound", "daynight"] },
];

/** Tools that may live in a quick slot: every real build/edit tool from
 *  the tabs (no Extra actions, no blueprint overlay shortcut), in tab
 *  order, de-duplicated (Câmera appears once). */
const QUICK_SLOT_CHOICES: string[] = [
  ...new Set(
    CATEGORIES.filter((c) => c.id !== "extra").flatMap((c) => c.tools),
  ),
].filter((id) => id !== "blueprint");
const QUICK_SLOT_SET = new Set(QUICK_SLOT_CHOICES);
/** Abas visíveis em cada mundo: Mapa só no mapa próprio; Fluidos some
 *  na Lua (sem líquidos); o resto filtra as peças pelo bioma. */
function visibleCategories(type: WorldType) {
  return CATEGORIES.filter((c) =>
    (c.id !== "map" || type === "custom") && (c.id !== "fluids" || type !== "moon"));
}
function visibleCreativeTabs(type: WorldType) {
  return CREATIVE_TABS.filter((t) =>
    (t.id !== "map" || type === "custom") && (t.id !== "fluids" || type !== "moon"));
}

/** Inventário criativo (só no modo Criativo, estilo Minecraft): abas
 *  com ícone no topo — Tudo + as categorias de sempre — sobre uma
 *  grade grande de slots quadrados com tudo liberado e grátis e busca
 *  no topo. A barra rápida NÃO fica fixa embaixo: ela só aparece como
 *  destino enquanto o jogador arrasta um item (mouse, dedo ou A do
 *  controle), para soltar no slot que quiser; toque simples pega no
 *  slot atual e fecha. O modo Normal não usa nada disto. */
type CreativeTab = "all" | Category;
const CREATIVE_TABS: Array<{ id: CreativeTab; label: string; short: string; icon: string }> = [
  { id: "all", label: "Tudo", short: "Tudo", icon: "chest" },
  { id: "machines", label: "Máquinas", short: "Máq.", icon: "constructor" },
  { id: "energy", label: "Energia", short: "Energia", icon: "generator" },
  { id: "belts", label: "Transporte", short: "Transp.", icon: "belt" },
  { id: "fluids", label: "Fluidos", short: "Fluidos", icon: "pipe" },
  { id: "advanced", label: "Avançado", short: "Avanç.", icon: "assembler" },
  { id: "decor", label: "Decoração", short: "Decor.", icon: "wall" },
  { id: "map", label: "Mapa", short: "Mapa", icon: "terrainBrush" },
  { id: "edit", label: "Editar", short: "Editar", icon: "demolish" },
  { id: "extra", label: "Extra", short: "Extra", icon: "progress" },
];
/** Ações da aba Extra (não são colocáveis: abrem telas ou ligam/
 *  desligam coisas) — no inventário criativo elas ficam na aba Extra
 *  e também aparecem na busca, mas não vão para a barra. */
const EXTRA_ACTION_IDS = [
  "blueprint", "progress", "report", "orders", "achievements",
  "robot", "dpad", "sound", "daynight",
];
const EXTRA_ACTION_SET = new Set(EXTRA_ACTION_IDS);

/** Busca do inventário criativo sem acento nem caixa: "oleo" acha
 *  "Óleo", "esteira n2" acha a Esteira nível 2. */
function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** The world's 9 quick slots, always exactly 9 known tool ids: a slot
 *  holding something unknown (damaged/foreign save) falls back to the
 *  default for that position instead of breaking the bar. */
function quickSlotsOf(s: GameState): string[] {
  return normalizeQuickSlots(s.quickSlots).map((id, i) =>
    QUICK_SLOT_SET.has(id) && toolAllowedInWorld(s.worldType, id)
      ? id
      : (DEFAULT_QUICK_SLOTS[i] ?? "move"),
  );
}

/** Zoom range: far enough out to see the whole factory at once
 *  (that far out the detailed scene stops rendering and the numbers
 *  overview takes over — see isOverviewZoom in render.ts), close enough
 *  to place with a finger. */
const MIN_CELL = 2.2;
const MAX_CELL = 72;

/** A typed world seed: an integer 1–999999 (same seed = same world), or
 *  null when the field holds anything else (empty, letters, 0, too big). */
function parseSeedDraft(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 1 && n <= 999_999 ? n : null;
}

/** Lock reason for a tool ("o nível 3…", "a pesquisa X…"), or null when free. */
function toolLock(s: GameState, id: string): string | null {
  if (!toolAllowedInWorld(s.worldType, id)) {
    return s.worldType === "cave" ? "um mundo Clássico (não existe nas Cavernas)"
      : s.worldType === "moon" ? "outro bioma (na Lua não há líquidos nem essa peça)"
      : s.worldType === "beach" ? "outro bioma (não existe na Praia)"
      : "o bioma dela (só existe lá)";
  }
  if (s.freeMode || s.creative) return null; // free mode / creative: everything unlocked
  const lvl = levelGate(id);
  if (lvl !== null && s.level < lvl) return `o nível ${lvl} na tela Progresso (aba Extra)`;
  const gate = researchGateFor(s.worldType, id);
  if (!gate) return null;
  if (gate === "fluids") {
    if (hasResearch(s, "water") || hasResearch(s, "oil")) return null;
    return s.worldType === "cave"
      ? "a pesquisa Rio subterrâneo (tela Progresso)"
      : "a pesquisa Energia a água ou Petróleo e canos";
  }
  if (hasResearch(s, gate)) return null;
  const def = researchDefFor(s.worldType, gate);
  if (def && s.level < def.level) return `o nível ${def.level} e a pesquisa ${def.name} (tela Progresso)`;
  return `a pesquisa ${def?.name ?? gate} (tela Progresso)`;
}

function toolCost(id: string, worldType: WorldType = "classic"): Cost | null {
  if (id === "belt") return BELT_COST[1];
  if (id === "belt2") return BELT_COST[2];
  if (id === "belt3") return BELT_COST[3];
  if (id === "belt4") return BELT_COST[4];
  if (id === "pipe") return PIPE_COST;
  if (id === "beltBridge") return BELT_BRIDGE_COST;
  if (id === "pipeBridge") return PIPE_BRIDGE_COST;
  if (id === "rail") return RAIL_COST;
  if (id === "floor") return FLOOR_COSTS.concrete;
  if (id === "floorMetal") return FLOOR_COSTS.metal;
  if (id === "floorWood") return FLOOR_COSTS.wood;
  if (id === "floorCaveStone") return FLOOR_COSTS.caveStone;
  if (id === "floorCrystal") return FLOOR_COSTS.crystal;
  if (id === "floorMoon") return FLOOR_COSTS.moonStone;
  if (id === "floorDeck") return FLOOR_COSTS.deck;
  if (id === "cable") return { copperWire: 1 };
  if (Object.hasOwn(BUILD_COST, id)) return buildCostFor(worldType, id as BuildingKind);
  return null;
}

const FLOOR_TOOL_KIND: Record<string, FloorKind> = {
  floor: "concrete",
  floorMetal: "metal",
  floorWood: "wood",
  floorCaveStone: "caveStone",
  floorCrystal: "crystal",
  floorMoon: "moonStone",
  floorDeck: "deck",
};
function isFloorTool(t: string): boolean {
  // hasOwn: "constructor" is a building tool, and `in` would match it
  // through Object.prototype, sending the Construtora down the floor
  // painting path (and its icon to a floor facet) instead of placing it
  return Object.hasOwn(FLOOR_TOOL_KIND, t) || t === "floorRemove";
}
function isLineDecorTool(t: string): boolean {
  return t === "wall" || t === "fence";
}

/** Texture icons are rendered once per tool/biome into a small cached
 *  image (the exact map drawing), so a menu full of icons costs nothing
 *  per frame on the phone. Pure UI actions keep their line icons. */
const textureIconCache = new Map<string, string | null>();
function textureIconUrl(tool: string, cave: boolean | WorldType): string | null {
  const cacheKey = `${tool}|${typeof cave === "string" ? cave : cave ? "cave" : "classic"}`;
  const hit = textureIconCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let url: string | null = null;
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (ctx && drawMapTextureIcon(ctx, tool, 96, cave)) url = canvas.toDataURL();
  }
  textureIconCache.set(cacheKey, url);
  return url;
}
const itemIconCache = new Map<string, string>();
function ItemTextureIcon({ item, className = "h-5 w-5" }: { item: ItemId; className?: string }) {
  let url = itemIconCache.get(item);
  if (!url && typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      drawItemTextureIcon(ctx, item, 80);
      url = canvas.toDataURL();
      itemIconCache.set(item, url);
    }
  }
  return url
    ? <img src={url} alt="" aria-hidden className={`${className} shrink-0 object-contain`} draggable={false} />
    : <span aria-hidden className={`${className} shrink-0`} />;
}

function ToolIcon({ tool, cave = false }: { tool: string; cave?: boolean | WorldType }) {
  const url = textureIconUrl(tool, cave);
  if (url) {
    return <img src={url} alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain" draggable={false} />;
  }
  return <LineToolIcon tool={tool} />;
}

function LineToolIcon({ tool }: { tool: string }) {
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
    case "relocate":
      return (<svg {...p}><rect x="7" y="10" width="10" height="9" rx="1" /><path d="M7 14.5h10M12 10V4M9.5 6.5 12 4l2.5 2.5M5 14.5H2m0 0L4.5 12M2 14.5l2.5 2.5M19 14.5h3m0 0L19.5 12M22 14.5l-2.5 2.5" /></svg>);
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
    case "crusher":
      return (<svg {...p}><path d="M4 4h16l-5 7h-6L4 4z" /><circle cx="9" cy="17" r="3" /><circle cx="16" cy="17" r="3" /><path d="M9 14v6M6 17h6M16 14v6M13 17h6" /></svg>);
    case "arcFurnace":
      return (<svg {...p}><path d="M5 21V9h14v12M5 21h14M9 9l3 5 3-5M12 14v4" /><path d="M13 2 10 7h4l-3 4" /></svg>);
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
    case "beltBridge":
      return (<svg {...p}><path d="M3 20h18M7 20v-5M17 20v-5M4 15c3-4 13-4 16 0M8 10l4 3 4-3M5 15h14" /></svg>);
    case "pipeBridge":
      return (<svg {...p}><path d="M3 20h18M7 20v-6M17 20v-6M3 11h7a4 4 0 0 1 4 4v2M3 6h7a4 4 0 0 1 4 4M14 17h7M14 12h7" /></svg>);
    case "rail":
      return (<svg {...p}><path d="M8 3v18M16 3v18M5 7h14M5 12h14M5 17h14" /></svg>);
    case "trainStation":
      return (<svg {...p}><rect x="5" y="4" width="14" height="12" rx="3" /><path d="M5 11h14M8.5 20l2-4M15.5 20l-2-4" /><circle cx="9" cy="14" r="0.6" fill="currentColor" /><circle cx="15" cy="14" r="0.6" fill="currentColor" /></svg>);
    case "floor":
      return (<svg {...p}><path d="M3 9h18M3 15h18M9 3v18M15 3v18M3 3h18v18H3z" /></svg>);
    case "waterPump":
      return (<svg {...p}><path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 1 1-12 0c0-3.5 3-6.5 6-11z" /></svg>);
    case "hydroGenerator":
      return (<svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" /></svg>);
    case "lavaGenerator":
      return (<svg {...p}><path d="M4 20c2-1.6 4-1.6 6 0s4 1.6 6 0 3-1.4 4-.6M12 3c1.6 3 4.5 4.8 4.5 8.5a4.5 4.5 0 1 1-9 0C7.5 8 9.5 6.2 10.5 4.6c.7 1.2 1.4 1.8 2.2 1.9C12.4 5.2 12.2 4 12 3z" /></svg>);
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
    case "particleAccelerator":
      return (<svg {...p}><circle cx="12" cy="12" r="8.5" strokeDasharray="4 2.5" /><circle cx="12" cy="12" r="2.4" /><circle cx="19" cy="6" r="1.6" fill="currentColor" stroke="none" /><circle cx="5" cy="18" r="1.6" fill="currentColor" stroke="none" /></svg>);
    case "nuclearReactor":
      return (<svg {...p}><path d="M7 21l2-13h6l2 13M7 21h10M9 8h6" /><circle cx="12" cy="15" r="2" /></svg>);
    case "fusionReactor":
    case "voidGenerator":
      return (<svg {...p}><circle cx="12" cy="12" r="8" strokeDasharray="5 3" /><circle cx="12" cy="12" r="2.6" /></svg>);
    case "accumulator":
      return (<svg {...p}><path d="M7 7h10v13H7zM10 4h4v3h-4zM13 10l-3 5h3l-1 4 4-6h-3l1-3z" /></svg>);
    case "solarPanel":
      return (<svg {...p}><path d="M4 15l3-8h13l-3 8H4zM8.5 11.5h10M12 7l-1.5 8M16 7l-1.5 8M12 15v4M8 21h8" /><circle cx="20" cy="4" r="1.6" /></svg>);
    case "batteryBank":
      return (<svg {...p}><rect x="3" y="8" width="15" height="9" rx="1.5" /><path d="M21 11v3M6.5 11.5v2M10 11.5v2M13.5 11.5v2" /></svg>);
    case "batteryBank2":
      return (<svg {...p}><rect x="2.5" y="7" width="16" height="11" rx="1.5" /><path d="M21.5 10.5v4M11 9.5 8.5 13h3L9.5 16" /></svg>);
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
    case "terrainBrush":
      return (<svg {...p}><path d="M15 3l6 6-7.5 7.5-6-6L15 3zM7.5 10.5L3 21l10.5-4.5" /><path d="M4 21c2-1 4-1 6 0" /></svg>);
    case "solarArray":
      return (<svg {...p}><path d="M2 14l2.5-7h15L22 14H2zM6 10.5h12M9 7L7.5 14M12 7v7M15 7l1.5 7M12 14v5M7 21h10" /><circle cx="21" cy="3.5" r="1.5" /></svg>);
    case "powerCentral":
      return (<svg {...p}><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" /><path d="M13 7l-3.5 5H13l-1 4 3.5-5H12l1-4z" /></svg>);
    case "tideGenerator":
      return (<svg {...p}><circle cx="12" cy="9" r="4.5" /><path d="M12 4.5V9l3.5 2M3 18c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 21.5c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0" /></svg>);
    case "windTurbine":
      return (<svg {...p}><path d="M12 12V21M8 21h8M12 12L12 3M12 12l7.8 4.5M12 12l-7.8 4.5" /><circle cx="12" cy="12" r="1.6" /></svg>);
    case "port":
      return (<svg {...p}><path d="M12 3v10M12 7l6 5h-6M12 13c-4 0-7-2-8-5l-1 5c1 4 5 7 9 7s8-3 9-7l-1-5c-1 3-4 5-8 5z" /></svg>);
    default:
      return (<svg {...p}><path d="M14 4l6 6M11 7l6 6-8 8H3v-6l8-8zM13 5l6 6" /></svg>);
  }
}

const TUTORIAL = [
  {
    title: "Bem-vindo ao BoxFactory!",
    body: "Um jogo calmo de montar máquinas. Arraste com a ferramenta Mover para passear e use pinça para zoom, ou toque no ▼ à esquerda para abrir os botões +/− — afastando até o mapa todo (o botão ⤢ faz isso), o jogo entra na visão de números: o mapa vira um fundo leve e só os números continuam (energia e itens por minuto), sem travar nem em tela grande. Aproxime o zoom e o mapa volta. Os nós de minério são pedra com manchas: bege é ferro, preto é carvão, laranja é cobre. Longe da base os nós são puros e bem mais rápidos.",
  },
  {
    title: "Construindo (com custo suave)",
    body: "As ferramentas ficam em abas embaixo (Máquinas, Energia, Transporte, Fluidos, Avançado, Editar, Extra). Construir gasta itens do estoque; demolir (aba Editar) devolve 100%, então monte sem medo. Para colocar máquina: toque/arraste com o dedo (a máquina cai exatamente onde o dedo está), clique com o mouse ou ande com o D-pad/controle (D-pad da tela desligado por padrão para economizar tela; ligue nas Configurações) — ao soltar o dedo, clicar ou apertar A/✓, a máquina cai direto na célula apontada, sem botão de confirmar. Errou? ↩ Desfazer volta as últimas edições, uma por toque (até 30). A ferramenta continua selecionada para colocar várias seguidas. A seta amarela é a saída; gire com o botão Girar. Quer mudar uma já colocada de lugar? Na aba Editar, a ferramenta Mover levanta máquina ou baú e põe em outro lugar, grátis e sem perder o que está dentro — ou segure o dedo/mouse sobre a máquina e escolha Mover, Girar ou Deletar na abinha que abre. Mover é o único caso com confirmação: posicione o fantasma e toque no botão verde ✓ Soltar aqui (o ✕ devolve ao lugar original). O botão ▼ Minimizar menu troca as abas por uma barra rápida de slots quadrados com as máquinas que você escolher — no celular, 7 slots de máquina e o slot 8 vira o botão ✎ de editar os outros; em telas maiores, 9 slots, com o botão ▲ quadrado no canto direito (toque para usar, segure um slot para trocar o que fica nele; teclas 1–9 e LB/RB no controle circulam pelos slots) — e o ▲ traz as abas de volta. Num mundo Criativo, expandir abre o inventário criativo — grade de slots quadrados com tudo liberado e grátis, abas com ícone e busca no topo: toque num item e ele vai para o slot atual da sua barra, já na mão para construir — ou arraste o item (no celular, segure e arraste; no controle, A pega e o D-pad escolhe) até a barra que aparece embaixo e solte no slot que quiser, soltando fora para cancelar (no celular o slot 8 ✦ abre o inventário; no teclado, a tecla E); o botão de expandir na coluna do zoom maximiza o mapa escondendo toda a interface, e o Restaurar no canto volta. No menu (☰) tem tela cheia, grade liga/desliga e o resto das configurações.",
  },
  {
    title: "Esteiras, divisor e misturador",
    body: "Arraste a Esteira traçando o caminho, com curvas. Vazão por nível: N1 1 item/s, N2 2,5, N3 5 (com alumínio) e N4 10 itens/s — arraste por cima de trechos antigos para melhorar. O Divisor reparte uma linha em até três; o Misturador junta até três numa só — perfeito para receitas com dois ingredientes. Junção em T também funciona: se a máquina da frente encher, o item desvia sozinho pelo ramo do lado, em vez de travar a linha.",
  },
  {
    title: "Receitas em cadeia",
    body: "Mineradora → Fornalha (lingote em 3s) → Construtora: placa, fio, parafuso (1 placa → 4), engrenagem (2 placas) e placa reforçada. Quartzo vira silício para o circuito; bauxita vira alumínio; lítio entra nas baterias. Cabo e motor pedem borracha do petróleo (nível 3). As missões no topo guiam cada passo.",
  },
  {
    title: "Energia com postes e cabos",
    body: "Nada funciona sem energia — e agora ela viaja por cabos: coloque um Poste perto das máquinas (o círculo mostra o raio dele) e arraste um Cabo do gerador até o poste. Máquina dentro do raio de um poste ligado funciona; fora dele, mostra o selo laranja “sem ligação”. Redes separadas têm produção e consumo próprios, e o Relatório (aba Extra) aponta gargalos e leva a câmera até eles. Um robozinho ajudante já mora na fábrica (o 2º libera no nível 3 e o 3º no nível 6): ele leva carvão a geradores famintos e esvazia máquinas cheias. Bom relaxamento!",
  },
  {
    title: "Grade de evolução 1 → 7",
    body: "O jogo sobe em 7 níveis (aba Extra → Progresso): 1 Água 15 MW → 2 Carvão 30 → 3 Óleo 50 (solar até 25) → 4 Combustível 90 → 5 Nuclear 250 → 6 Fusão 600 → 7 Vazio 1.500 MW. Quartzo/silício, bauxita/alumínio e lítio entram no caminho; módulos overclock e de eficiência equipam nas máquinas (nível 4) e o resíduo nuclear pode ser reprocessado em isótopo. No fim, o acelerador (350 MW, só a 100%) faz antimatéria e o Núcleo fecha o jogo. Sem pressa: nada tem prazo.",
  },
];

/** Tutorial das Cavernas: mesmos passos, textos do bioma (lava/calor,
 *  resina sem petróleo, grade 1→5). O clássico acima não muda. */
const TUTORIAL_CAVE = [
  TUTORIAL[0]!,
  TUTORIAL[1]!,
  {
    title: "Esteiras, divisor e misturador",
    body: "Arraste a Esteira traçando o caminho, com curvas. Vazão por nível nas Cavernas: N1 1 item/s, N2 2,5 e N3 5 itens/s (com alumínio) — arraste por cima de trechos antigos para melhorar. Parede de pedra e poça de lava não aceitam esteira: contorne a rocha. O Divisor reparte uma linha em até três; o Misturador junta até três numa só. Junção em T também funciona: se a máquina da frente encher, o item desvia sozinho pelo ramo do lado.",
  },
  {
    title: "Receitas em cadeia (sem petróleo)",
    body: "Mineradora → Fornalha (lingote em 3s) → Construtora: placa, fio, parafuso (1 placa → 4), engrenagem (2 placas) e placa reforçada. Os cristais ciano brilhantes são o cristal da caverna: mineire para a resina de cristal (nível 3), que vira plástico, borracha e polímero sem petróleo. Quartzo vira silício para o circuito; bauxita vira alumínio; lítio entra nas baterias. As missões no topo guiam cada passo.",
  },
  {
    title: "Energia da lava e calor das máquinas",
    body: "Pesquise Calor da lava e coloque o Gerador de lava na margem ou dentro de uma poça de lava: 40 MW direto do calor, sem combustível. O rio subterrâneo dá o gerador a água de 15 MW. Ligue um Cabo do gerador até um Poste perto das máquinas. E fique de olho no medidor de calor de cada máquina: perto de lava ou cristal ela trabalha aquecida e mais rápido (até 1,35×); longe do brilho, fria e um pouco mais devagar (0,80×). Um robozinho ajudante já mora na fábrica (o 2º libera no nível 3 e o 3º no nível 5). Bom relaxamento!",
  },
  {
    title: "Grade das Cavernas 1 → 5",
    body: "As Cavernas sobem em 5 níveis (aba Extra → Progresso): 1 Calor da lava 40 MW → 2 Cristais e carvão 30 MW → 3 Resina de cristal → 4 Ouro, aço e baterias → 5 Coração Geotérmico, o item final montado com liga de titânio, cristais da caverna, obsidiana e baterias. Entregando o Coração, tela de agradecimento e modo livre. O mundo Clássico continua o maior, com 7 níveis. Sem pressa: nada tem prazo.",
  },
];

/** Tutorial da Lua: sem líquidos, energia do sol, escudo antirradiação. */
const TUTORIAL_MOON = [
  TUTORIAL[0]!,
  TUTORIAL[1]!,
  {
    title: "Esteiras na poeira lunar",
    body: "Arraste a Esteira traçando o caminho, com curvas. Vazão por nível na Lua: N1 1 item/s, N2 2,5 e N3 5 itens/s (com alumínio). Rocha lunar não aceita esteira: contorne a pedra. O Divisor reparte uma linha em até três; o Misturador junta até três numa só. Trem e drones funcionam na Lua — canos e bombas não existem aqui, porque não há líquidos.",
  },
  {
    title: "Receitas sem petróleo nem carvão",
    body: "Mineradora → Fornalha (lingote em 3s) → Construtora: placa, fio, parafuso (1 placa → 4), engrenagem (2 placas) e placa reforçada. A poeira cinza clara é o regolito: 2 na fornalha viram vidro lunar (pesquisa nível 1), e ele substitui o petróleo — plástico, borracha, polímero e cabo blindado saem do regolito e do vidro lunar. Quartzo vira silício para o circuito; bauxita vira alumínio; lítio entra nas baterias. As missões no topo guiam cada passo.",
  },
  {
    title: "Energia do sol e escudo antirradiação",
    body: "Na Lua não há atmosfera: o painel solar rende 50 MW de pico (o dobro) e a Matriz solar, 120 MW. Mas à noite é zero — guarde o excedente em baterias e na Central de energia (3.000 MJ). E atenção aos raios cósmicos: de vez em quando um atinge uma máquina ligada e ela reinicia por 18s, sem perder nada. Dentro do escudo da Central (círculo azul, raio 12) o raio é bloqueado. Ligue um Cabo do gerador até um Poste perto das máquinas. Um robozinho ajudante já mora na fábrica (o 2º libera no nível 3 e o 3º no nível 6). Bom relaxamento!",
  },
  {
    title: "Grade da Lua 1 → 6",
    body: "A Lua sobe em 6 níveis (aba Extra → Progresso): 1 Sol e vidro lunar → 2 Blindagem e baterias → 3 Eletrônica e alumínio → 4 Matriz solar, aço e ferrovia → 5 Ilmenita, liga lunar e hélio-3 a caminho → 6 Núcleo Lunar, o item final com ligas lunares, hélio-3, blindagens e baterias. Entregando o Núcleo, tela de agradecimento e modo livre. O mundo Clássico continua o maior, com 7 níveis. Sem pressa: nada tem prazo.",
  },
];

/** Tutorial da Praia: ilhas, barcos, maré e vento. */
const TUTORIAL_BEACH = [
  TUTORIAL[0]!,
  TUTORIAL[1]!,
  {
    title: "Esteiras na ilha, barcos no mar",
    body: "Arraste a Esteira traçando o caminho, com curvas. Vazão por nível na Praia: N1 1 item/s, N2 2,5 e N3 5 itens/s (com alumínio). Esteira não entra no oceano: para cruzar o mar, coloque um Porto na margem (modo Carga), outro na ilha de destino (modo Descarga) e compre um barco no painel do porto — ele leva 40 itens, entrega e volta vazio. O Divisor reparte uma linha em até três; o Misturador junta até três numa só.",
  },
  {
    title: "Receitas da praia (sem petróleo)",
    body: "Mineradora → Fornalha (lingote em 3s) → Construtora: placa, fio, parafuso (1 placa → 4), engrenagem (2 placas) e placa reforçada. Os palmeirais dão madeira de palmeira: 2 viram tecido de vela (nível 2), e ela substitui o petróleo — plástico com sal, borracha, polímero e combustível sólido (carvão vegetal). Nas ilhotas do oceano, pérolas e corais (pesquisa Mergulho, nível 3) vêm de barco. As missões no topo guiam cada passo.",
  },
  {
    title: "Energia da maré, do vento e do sol",
    body: "O Gerador de maré vai na margem ou dentro do oceano e nunca para: oscila entre 12 e 35 MW, dia e noite, sem combustível. A Turbina eólica gera até 30 MW — mais na chuva e nas ventanias, pouco na brisa. Painel solar e bateria N1 completam o conjunto, e a lagoa de água doce alimenta o gerador a água de 15 MW. Ligue um Cabo do gerador até um Poste perto das máquinas. Um robozinho ajudante já mora na fábrica (o 2º libera no nível 3 e o 3º no nível 4). Bom relaxamento!",
  },
  {
    title: "Grade da Praia 1 → 4",
    body: "A Praia é o menor mapa e sobe em 4 níveis (aba Extra → Progresso): 1 Maré e água → 2 Vento, barcos e tecido de vela → 3 Pérolas, vidro do mar e eletrônica → 4 Farol do Porto, o item final com bússolas, vidros do mar, tecidos de vela e circuitos avançados. Entregando o Farol, tela de agradecimento e modo livre. O mundo Clássico continua o maior, com 7 níveis. Sem pressa: nada tem prazo.",
  },
];

/** Tutorial do Mapa próprio: tudo liberado + pincel de terreno. */
const TUTORIAL_CUSTOM = [
  TUTORIAL[0]!,
  TUTORIAL[1]!,
  {
    title: "Todos os biomas num mapa só",
    body: "O Mapa próprio já nasce com recursos de todas as expansões espalhados — clássico, cavernas, lua e praia — e tudo liberado e grátis no Criativo: máquinas, receitas e pesquisas de todos os biomas. Na aba Mapa fica o Pincel de terreno: escolha grama, lava, oceano, regolito, cristal, palmeiral e qualquer outro terreno, e arraste para pintar o mapa do seu jeito (pincel 1×1, 3×3 ou 5×5; a borracha devolve ao gerado). Nós pintados mineram normalmente e oceano pintado aceita porto e gerador de maré.",
  },
  TUTORIAL[2]!,
  TUTORIAL[3]!,
  TUTORIAL[4]!,
];

interface PointerTrack {
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  pointerType: string;
  button: number;
  lastCell: { x: number; y: number } | null;
  /** press only closed the long-press options: ignore move/up */
  swallow?: boolean;
  /** long-press fired on this press: release must not inspect */
  longPressed?: boolean;
}

/** Buildings whose output direction matters (Girar in panel/options). */
const ROTATABLE_KINDS: BuildingKind[] = [
  "miner", "furnace", "constructor", "refinery", "dronePad", "splitter",
  "merger", "assembler", "advancedAssembler", "particleAccelerator", "nuclearReactor", "silo", "trainStation",
  "crusher", "arcFurnace", "storageTerminal",
];
const DIR_ARROWS = ["➔", "⬇", "⬅", "⬆"] as const;
/** Kinds with a recipe/adjustment worth copying to a sibling machine. */
const COPYABLE_KINDS: BuildingKind[] = [
  "furnace", "constructor", "assembler", "advancedAssembler",
  "particleAccelerator", "crusher", "arcFurnace", "refinery",
  "miner", "extractor", "waterPump", "trainStation", "dronePad",
  "storageTerminal", "splitter", "merger",
];
/** Hold time that opens the options tab (finger, mouse, D-pad ✓, Enter). */
const LONG_PRESS_MS = 450;

/** Snapshot of the world slices an undoable edit can touch. */
interface UndoSnapshot {
  buildings: Building[];
  belts: Belt[];
  pipes: Pipe[];
  rails: Rail[];
  cables: Cable[];
  floors: string[];
  floorTiles: Record<string, FloorKind>;
  items: BeltItem[];
  drones: Drone[];
  robots: Robot[];
  inventory: Partial<Record<ItemId, number>>;
}

/**
 * Inverse of one placement/demolition batch, diffed right after the edit
 * so undoing later only reverses that edit — never production since.
 */
interface UndoRecord {
  label: string;
  addedBuildingIds: number[];
  removedBuildings: Building[];
  modifiedBuildings: Building[];
  addedBeltKeys: string[];
  removedBelts: Belt[];
  modifiedBelts: Belt[];
  addedPipeKeys: string[];
  removedPipes: Pipe[];
  addedRailKeys: string[];
  removedRails: Rail[];
  addedCableIds: number[];
  removedCables: Cable[];
  addedFloors: string[];
  removedFloors: string[];
  /** floor variants before the edit, for cells whose variant changed */
  floorTilesBefore: Record<string, FloorKind | null>;
  removedItems: BeltItem[];
  inventoryDelta: Partial<Record<ItemId, number>>;
  /** a Mover edit: undo restores only position/rotation/resource, keeping
      whatever the building holds now (production since is never rewound);
      its disconnected cables ride in removedCables + inventoryDelta */
  movedBuilding?: { id: number; x: number; y: number; dir: Dir; resource: ItemId | null };
}

interface SlotInfo {
  slot: number;
  worldSeed: number;
  worldType?: WorldType;
  creative: boolean;
  name: string | null;
  updatedAt: string;
  level: number;
  buildings: number;
  playSeconds: number;
}
const MAX_SLOTS = 6;

export function App() {
  const slotsLoad = useQuery({ queryKey: ["save-slots"], queryFn: () => api.listSlots({}) });
  const load = useQuery({
    queryKey: ["game-save", slotsLoad.data?.currentSlot ?? 1],
    queryFn: () => api.loadGame({ slot: slotsLoad.data?.currentSlot ?? 1 }),
    enabled: Boolean(slotsLoad.data) || slotsLoad.isError,
  });
  const saveMutation = useMutation({
    mutationFn: (args: { state: string; slot: number; name?: string }) => api.saveGame(args),
    onError: () => setSaveNote("Não consegui salvar agora — tento de novo já já."),
  });
  const resetMutation = useMutation({
    mutationFn: (slot: number) => api.resetGame({ slot }),
    onError: () => {},
  });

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
  const rootRef = useRef<HTMLDivElement | null>(null);
  /** touch aim: ghost on the exact cell under the fingertip (same as
      mouse); releasing places new construction directly there (only
      moving an already-placed building waits for ✓ Soltar aqui) */
  const aimingRef = useRef<number | null>(null);
  /** demolish drag trail + its live preview plan (commit on release) */
  const demolishTrailRef = useRef<Array<{ x: number; y: number }>>([]);
  /** last cell painted in a wall/fence drag (interpolates fast sweeps) */
  const lineDecorLastRef = useRef<{ x: number; y: number } | null>(null);
  const demolishPlanRef = useRef<DemolishPlan | null>(null);
  /** Mover tool: building currently lifted (still standing at its origin
      until the drop commits, so cancelling/saving mid-carry loses nothing) */
  const relocateRef = useRef<{ id: number } | null>(null);
  /** press that picked the building up, so a drag-release can drop it */
  const relocatePressRef = useRef<{ pointerId: number; pickedUp: boolean } | null>(null);
  const undoRef = useRef<UndoRecord[]>([]);
  const undoBatchRef = useRef<{ label: string; before: UndoSnapshot } | null>(null);
  /** last belt/pipe commit end, for Shift+click straight-line extension */
  const lastBeltAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const lastPipeAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const flashCells = (cells: Array<{ x: number; y: number }>) => {
    const now = performance.now() / 1000;
    for (const c of cells) flashRef.current.push({ x: c.x, y: c.y, at: now });
  };

  const [ready, setReady] = useState(false);
  const [trackName, setTrackName] = useState("");
  useEffect(() => {
    gameAudio.onTrackChange = (_id, name) => setTrackName(name);
    return () => { gameAudio.onTrackChange = null; };
  }, []);
  const [showTitle, setShowTitle] = useState(true);
  /** panel open over the title screen menu */
  const [titlePanel, setTitlePanel] = useState<null | "saves" | "settings" | "confirmNew" | "newWorld">(null);
  /** whether a saved world exists (null until the first load finishes) */
  const [saveExists, setSaveExists] = useState<boolean | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  /** save slots: which world is open, and the slot list for the Saves panel */
  const [currentSlot, setCurrentSlotState] = useState(1);
  const currentSlotRef = useRef(1);
  const setCurrentSlot = (slot: number) => {
    currentSlotRef.current = slot;
    setCurrentSlotState(slot);
  };
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<number | null>(null);
  const [renamingSlot, setRenamingSlot] = useState<number | null>(null);
  const [slotNameDraft, setSlotNameDraft] = useState("");
  const [slotBusy, setSlotBusy] = useState(false);
  /** seed of the next new world: typed by the player (1–999999, same seed
   *  = same world) or rerolled with "🎲 Outro mundo"; each created world
   *  keeps its own seed in its save. pendingSeed is the last valid value;
   *  seedDraft is what is in the field (creation is blocked while invalid) */
  const [pendingSeed, setPendingSeed] = useState(() => randomWorldSeed());
  const pendingSeedRef = useRef(pendingSeed);
  const [seedDraft, setSeedDraft] = useState(() => String(pendingSeed));
  const rerollSeed = () => {
    const seed = randomWorldSeed();
    pendingSeedRef.current = seed;
    setPendingSeed(seed);
    setSeedDraft(String(seed));
    return seed;
  };
  /** mode chosen for the next new world (null = not chosen yet, creation
   *  blocked): Normal or Criativo, definitive for that world */
  const [pendingCreative, setPendingCreative] = useState<boolean | null>(null);
  /** biome chosen for the next new world (null = not chosen yet):
   *  Clássico or Cavernas, definitive for that world like the mode */
  const [pendingWorldType, setPendingWorldType] = useState<WorldType | null>(null);
  /** slot the dedicated new-world panel will create in, and where Cancel
   *  returns to (the Saves panel, or the title menu) */
  const [newWorldSlot, setNewWorldSlot] = useState<number | null>(null);
  const [newWorldReturn, setNewWorldReturn] = useState<null | "saves">(null);
  /** help opened from the title screen returns there on close (no world
      exists yet to fall back into) */
  const [helpFromTitle, setHelpFromTitle] = useState(false);
  /** no world to autosave yet (first run before creation, or after
      deleting the last save): autosave stays off until a world is
      actually created/entered, so no world is born without the player
      choosing Normal/Criativo and the delete sticks */
  const deletedRef = useRef(false);
  const [category, setCategory] = useState<Category>("machines");
  // mapa próprio: pincel de terreno (null = borracha, volta ao gerado)
  const [brushTerrain, setBrushTerrain] = useState<Terrain | null>("grass");
  const [brushSize, setBrushSize] = useState<1 | 3 | 5>(3);
  const brushRef = useRef<{ terrain: Terrain | null; size: number }>({ terrain: "grass", size: 3 });
  brushRef.current = { terrain: brushTerrain, size: brushSize };
  /** inventário criativo (só Criativo): aba aberta e texto da busca;
   *  o slot de destino do item pego é o slot rápido atual */
  const [creativeTab, setCreativeTab] = useState<CreativeTab>("all");
  const [creativeSearch, setCreativeSearch] = useState("");
  /** arrasto de item do inventário criativo até um slot da barra:
   *  só enquanto arrasta (mouse/dedo) ou carrega (A do controle) a
   *  barra aparece embaixo como destino, com o slot sob o dedo/
   *  cursor/foco em amarelo; soltar fora (ou B/Esc) cancela sem
   *  mudar nada. A posição do fantasma fica num ref e é aplicada
   *  direto no DOM, para o arrasto não re-renderizar o jogo todo a
   *  cada movimento — só a troca de slot destacado re-renderiza. */
  const [creativeDrag, setCreativeDragState] = useState<{
    id: string;
    source: "pointer" | "pad";
    hoverSlot: number | null;
  } | null>(null);
  const creativeDragRef = useRef<typeof creativeDrag>(null);
  const setCreativeDrag = (v: typeof creativeDrag) => {
    creativeDragRef.current = v;
    setCreativeDragState(v);
  };
  const creativeGhostRef = useRef<HTMLDivElement | null>(null);
  const creativeGhostPosRef = useRef({ x: 0, y: 0 });
  const creativeGridRef = useRef<HTMLDivElement | null>(null);
  /** gesto em andamento num item da grade: toque (pega), rolagem da
   *  grade (deslizar rápido no celular) ou arrasto (mouse arrasta
   *  direto; no dedo, segurar um instante levanta o item e aí
   *  arrasta — deslizar continua rolando a grade, como sempre) */
  const creativePointerRef = useRef<{
    pointerId: number;
    id: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    startScrollTop: number;
    mode: "pending" | "scroll" | "drag";
    holdTimer: number | null;
  } | null>(null);
  /** clique que o navegador dispara depois de arrastar/rolar não pega item */
  const creativeSuppressClickUntilRef = useRef(0);
  const creativeScrollMomentumRef = useRef(0);
  /** pontes para os efeitos de teclado/controle (registrados uma vez)
   *  chamarem os ajudantes do arrasto definidos mais abaixo */
  const creativePadRef = useRef<{
    pressA: (focused: HTMLElement | null) => "picked" | "placed" | "none";
    releaseA: (heldMs: number, initialSlot: number | null) => boolean;
    moveCarry: (dirSign: number) => void;
    cancelCarry: (announce?: boolean, refocus?: boolean) => boolean;
    closeInventory: () => void;
    aimSlot: (slot: number) => void;
  } | null>(null);
  useEffect(
    () => () => {
      if (creativePointerRef.current?.holdTimer) {
        window.clearTimeout(creativePointerRef.current.holdTimer);
      }
      if (creativeScrollMomentumRef.current) {
        cancelAnimationFrame(creativeScrollMomentumRef.current);
      }
    },
    [],
  );
  const [tool, setToolState] = useState<Tool>("move");
  /** quick slots (hotbar minimizada): which of the 9 slots is current,
   *  which slot the editor panel is editing (null = closed), and the
   *  hold-to-edit timer on a slot (tap selects, hold opens the editor) */
  const [quickSlotIndex, setQuickSlotIndexState] = useState(0);
  const quickSlotIndexRef = useRef(0);
  const setQuickSlotIndex = (i: number) => {
    quickSlotIndexRef.current = i;
    setQuickSlotIndexState(i);
  };
  const [quickEditSlot, setQuickEditSlotState] = useState<number | null>(null);
  const quickEditRef = useRef<number | null>(null);
  const setQuickEditSlot = (v: number | null) => {
    quickEditRef.current = v;
    setQuickEditSlotState(v);
  };
  const quickLongPressRef = useRef<{ timer: number; fired: boolean } | null>(null);
  /** the "segure um slot" hint shows once per session, on first minimise */
  const quickHintShownRef = useRef(false);
  /** phone-width screen (<640px): the minimised bar shows 7 bigger,
      comfortable tool slots and slot 8 becomes the ✎ button that opens
      the editor to choose the other slots' machines; tablet/PC/TV keep
      9 tool slots + ✎. Slots 8 and 9 stay saved in the world and return
      as tools on a bigger screen — only the phone display changes,
      never the choices. */
  const [phoneScreen, setPhoneScreen] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches,
  );
  const phoneScreenRef = useRef(phoneScreen);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = () => {
      phoneScreenRef.current = mq.matches;
      setPhoneScreen(mq.matches);
    };
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  /** tool slots shown in the minimised bar (the phone's 8th position is
      the ✎ edit button, not a tool) */
  const visibleQuickCount = phoneScreen ? 7 : 9;
  const [dir, setDirState] = useState<Dir>(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  /** two-tap confirmation for "despejar todos os baús na central" */
  const [confirmDumpChests, setConfirmDumpChests] = useState(false);
  const [selectedBelt, setSelectedBelt] = useState<{ x: number; y: number; elev?: boolean } | null>(null);
  const [paused, setPausedState] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [overlay, setOverlay] = useState<
    null | "help" | "manual" | "production" | "menu" | "confirmNew" | "blueprints" | "blueprintName"
    | "progress" | "orders" | "achievements" | "report" | "ending" | "search"
  >(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [saveNote, setSaveNote] = useState("");
  const [pendingBp, setPendingBp] = useState<Blueprint | null>(null);
  const [bpName, setBpName] = useState("");
  const [selectedBpId, setSelectedBpId] = useState<number | null>(null);
  /** copied recipe/adjustments waiting for a tap on a sibling machine */
  const [copiedConfig, setCopiedConfigState] = useState<MachineConfig | null>(null);
  const copiedConfigRef = useRef<MachineConfig | null>(null);
  const setCopiedConfig = (v: MachineConfig | null) => {
    copiedConfigRef.current = v;
    setCopiedConfigState(v);
  };
  /** machine search text + per-kind cycle position (Ir = next one) */
  const [machineSearch, setMachineSearch] = useState("");
  const searchCycleRef = useRef(new Map<BuildingKind, number>());
  const bottleneckCycleRef = useRef(-1);
  const [bpRot, setBpRotState] = useState(0);
  const [graphItem, setGraphItem] = useState<ItemId>("ironPlate");
  /** native fullscreen (synced via fullscreenchange) or expanded fallback */
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expandedFallback, setExpandedFallback] = useState(false);
  const expandedRef = useRef(false);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [demolishInfo, setDemolishInfo] = useState<{
    total: number;
    text: string;
    refund: string;
    protectedCount: number;
  } | null>(null);
  /** Mover banner while a building is lifted (label + cancel button) */
  const [relocateInfo, setRelocateInfo] = useState<{ label: string; kind: BuildingKind } | null>(null);
  /** Moving an already-placed building: the chosen drop area waiting for
      the ✓ Soltar aqui button — the ghost is locked on these exact cells
      and the building only moves when confirmed. New construction never
      waits here: it lands directly on release/tap. */
  const [pendingPlacement, setPendingPlacementState] = useState<{ x: number; y: number } | null>(null);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);
  const setPendingPlacement = (v: { x: number; y: number } | null) => {
    pendingRef.current = v;
    setPendingPlacementState(v);
  };
  /** Numbers overview at whole-map zoom: the detailed scene stops
      rendering (static snapshot + live numbers panel, simulation keeps
      ticking). The RAF loop flips this with hysteresis; handlers read
      the ref to refuse blind building while it is on. */
  const [overview, setOverviewState] = useState(false);
  const overviewRef = useRef(false);
  const setOverview = (v: boolean) => {
    overviewRef.current = v;
    setOverviewState(v);
  };
  /** side map menu (zoom / fit / home / maximize column): always starts
      minimized behind a single ▼ button to save screen, mainly on the
      phone; session-only state, never saved into the world */
  const [sideMenuOpen, setSideMenuOpen] = useState(false);
  /** signature of the last static overview snapshot drawn; while it
      matches, the canvas is not touched at all between frames */
  const overviewDrawnRef = useRef("");
  /** long-press options tab: building + anchor point inside the map */
  const [optionsFor, setOptionsForState] = useState<{ id: number; sx: number; sy: number } | null>(null);
  const optionsRef = useRef<{ id: number; sx: number; sy: number } | null>(null);
  const longPressRef = useRef<{ pointerId: number; timer: number } | null>(null);
  const holdConfirmRef = useRef<{ timer: number; fired: boolean } | null>(null);
  const setOptionsFor = (v: { id: number; sx: number; sy: number } | null) => {
    optionsRef.current = v;
    setOptionsForState(v);
  };
  /** controle (Xbox/Gamepad): nome quando conectado, "em uso" quando o
      jogador aperta algo nele (dicas com botões só aparecem aí) e os
      botões apertados agora, para o destaque ao vivo no manual */
  const [padName, setPadNameState] = useState<string | null>(null);
  const padNameRef = useRef<string | null>(null);
  const setPadName = (v: string | null) => { padNameRef.current = v; setPadNameState(v); };
  const [padActive, setPadActiveState] = useState(false);
  const padActiveRef = useRef(false);
  const setPadActive = (v: boolean) => { padActiveRef.current = v; setPadActiveState(v); };
  const [padPressed, setPadPressed] = useState<string[]>([]);
  const padFocusRef = useRef<HTMLElement | null>(null);
  /** foco do controle nos menus/inventário (contorno amarelo): um só
   *  lugar, usado pelo efeito do controle e pelos ajudantes do
   *  arrasto criativo (pegar item foca o slot da barra, cancelar
   *  volta o foco ao item, soltar fecha e limpa) */
  const focusPadElement = (el: HTMLElement | null) => {
    if (padFocusRef.current && padFocusRef.current !== el) {
      padFocusRef.current.classList.remove("pad-focus");
    }
    padFocusRef.current = el;
    if (el) {
      el.classList.add("pad-focus");
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };
  const showTitleRef = useRef(true);
  const titlePanelRef = useRef<typeof titlePanel>(null);
  const overlayRef = useRef<typeof overlay>(null);
  const categoryRef = useRef<Category>("machines");
  const tutorialStepRef = useRef<number | null>(null);
  const selectedBeltRef = useRef<{ x: number; y: number; elev?: boolean } | null>(null);
  useEffect(() => {
    showTitleRef.current = showTitle;
    titlePanelRef.current = titlePanel;
    overlayRef.current = overlay;
    categoryRef.current = category;
    tutorialStepRef.current = tutorialStep;
    selectedBeltRef.current = selectedBelt;
  });
  const [, setUiTick] = useState(0);

  const toolRef = useRef(tool);
  const dirRef = useRef(dir);
  const pausedRef = useRef(paused);
  const speedRef = useRef(speed);
  const selectedRef = useRef(selectedId);
  const selectedBpRef = useRef(selectedBpId);
  const bpRotRef = useRef(bpRot);
  const setTool = (t: Tool) => {
    if (t !== "move") setCopiedConfig(null);
    // pincel de terreno precisa da paleta visível: no Normal abre o
    // menu; no Criativo a paleta fica sobre a barra minimizada
    if (t === "terrainBrush" && !gameRef.current.creative) gameRef.current.hotbarMinimized = false;
    toolRef.current = t;
    setToolState(t);
    tracingRef.current = false;
    beltPathRef.current = [];
    pipePathRef.current = [];
    cableStartRef.current = null;
    aimingRef.current = null;
    demolishTrailRef.current = [];
    demolishPlanRef.current = null;
    setDemolishInfo(null);
    relocateRef.current = null;
    relocatePressRef.current = null;
    setRelocateInfo(null);
    setPendingPlacement(null);
    setOptionsFor(null);
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
    if (!cursorRef.current) {
      const s0 = gameRef.current;
      cursorRef.current = {
        x: Math.min(worldWidthFor(s0.worldType) - 1, Math.max(0, Math.floor(s0.camera.x))),
        y: Math.min(worldHeightFor(s0.worldType) - 1, Math.max(0, Math.floor(s0.camera.y))),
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

  // ---- undo history: the last 30 edits, undone one by one in reverse
  // (build, demolish, move, paste blueprint…), each reversing only its
  // own diff so production since is never rewound ----
  const pushUndo = (record: UndoRecord) => {
    undoRef.current.push(record);
    if (undoRef.current.length > 30) undoRef.current.splice(0, undoRef.current.length - 30);
    setUndoLabel(record.label);
    setUndoCount(undoRef.current.length);
  };
  const cloneJson = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const snapshotUndo = (): UndoSnapshot => {
    const s = gameRef.current;
    return cloneJson({
      buildings: s.buildings, belts: s.belts, pipes: s.pipes, rails: s.rails, cables: s.cables,
      floors: s.floors, floorTiles: s.floorTiles ?? {}, items: s.items, drones: s.drones, robots: s.robots,
      inventory: s.inventory,
    });
  };
  const finishUndo = (label: string, before: UndoSnapshot) => {
    const s = gameRef.current;
    const keyOf = (x: number, y: number) => `${x},${y}`;
    const diffById = <T extends { id: number }>(prev: T[], now: T[]) => {
      const prevMap = new Map(prev.map((o) => [o.id, o]));
      const nowMap = new Map(now.map((o) => [o.id, o]));
      return {
        added: now.filter((o) => !prevMap.has(o.id)).map((o) => o.id),
        removed: prev.filter((o) => !nowMap.has(o.id)),
        modified: prev.filter((o) => {
          const cur = nowMap.get(o.id);
          return cur && JSON.stringify(cur) !== JSON.stringify(o);
        }),
      };
    };
    const layerKeyOf = (o: { x: number; y: number; elev?: boolean }) => `${o.x},${o.y},${o.elev === true ? 1 : 0}`;
    const diffByCell = <T extends { x: number; y: number; elev?: boolean }>(prev: T[], now: T[], layered = false) => {
      const k = layered ? layerKeyOf : (o: T) => keyOf(o.x, o.y);
      const prevMap = new Map(prev.map((o) => [k(o), o]));
      const nowMap = new Map(now.map((o) => [k(o), o]));
      return {
        added: now.filter((o) => !prevMap.has(k(o))).map((o) => k(o)),
        removed: prev.filter((o) => !nowMap.has(k(o))),
        modified: prev.filter((o) => {
          const cur = nowMap.get(k(o));
          return cur && JSON.stringify(cur) !== JSON.stringify(o);
        }),
      };
    };
    const b = diffById(before.buildings, s.buildings);
    const belts = diffByCell(before.belts, s.belts, true);
    const pipes = diffByCell(before.pipes, s.pipes, true);
    const rails = diffByCell(before.rails, s.rails);
    const cables = diffById(before.cables, s.cables);
    const beforeItems = new Map(before.items.map((i) => [i.id, i]));
    const nowItemIds = new Set(s.items.map((i) => i.id));
    const inventoryDelta: Partial<Record<ItemId, number>> = {};
    for (const item of Object.keys(ITEM_LABEL) as ItemId[]) {
      const d = (s.inventory[item] ?? 0) - (before.inventory[item] ?? 0);
      if (d !== 0) inventoryDelta[item] = d;
    }
    const record: UndoRecord = {
      label,
      addedBuildingIds: b.added,
      removedBuildings: b.removed,
      modifiedBuildings: b.modified,
      addedBeltKeys: belts.added,
      removedBelts: belts.removed,
      modifiedBelts: belts.modified,
      addedPipeKeys: pipes.added,
      removedPipes: pipes.removed,
      addedRailKeys: rails.added,
      removedRails: rails.removed,
      addedCableIds: cables.added,
      removedCables: cables.removed,
      addedFloors: s.floors.filter((f) => !before.floors.includes(f)),
      removedFloors: before.floors.filter((f) => !s.floors.includes(f)),
      floorTilesBefore: Object.fromEntries(
        [...new Set([...Object.keys(before.floorTiles), ...Object.keys(s.floorTiles ?? {})])]
          .filter((k) => (before.floorTiles[k] ?? null) !== ((s.floorTiles ?? {})[k] ?? null))
          .map((k) => [k, before.floorTiles[k] ?? null]),
      ),
      removedItems: [...beforeItems.values()].filter((i) => !nowItemIds.has(i.id)),
      inventoryDelta,
    };
    const changed =
      record.addedBuildingIds.length + record.removedBuildings.length + record.modifiedBuildings.length +
      record.addedBeltKeys.length + record.removedBelts.length + record.modifiedBelts.length +
      record.addedPipeKeys.length + record.removedPipes.length +
      record.addedRailKeys.length + record.removedRails.length +
      record.addedCableIds.length + record.removedCables.length +
      record.addedFloors.length + record.removedFloors.length +
      Object.keys(record.floorTilesBefore).length;
    if (!changed) return;
    pushUndo(record);
  };
  const beginUndoBatch = (label: string) => {
    if (!undoBatchRef.current) undoBatchRef.current = { label, before: snapshotUndo() };
  };
  const endUndoBatch = () => {
    const batch = undoBatchRef.current;
    undoBatchRef.current = null;
    if (batch) finishUndo(batch.label, batch.before);
  };
  const undoLast = () => {
    const record = undoRef.current[undoRef.current.length - 1];
    if (!record) return;
    const s = gameRef.current;
    // undoing while carrying would fight the ghost: put the building down
    // (it never left its origin) before reversing the last edit
    if (relocateRef.current) {
      relocateRef.current = null;
      relocatePressRef.current = null;
      setRelocateInfo(null);
      setPendingPlacement(null);
    }
    // a demolition refund that was already spent cannot be repaid
    for (const [item, delta] of Object.entries(record.inventoryDelta)) {
      if ((delta ?? 0) > 0 && (s.inventory[item as ItemId] ?? 0) < (delta ?? 0)) {
        gameAudio.error();
        showToast("Não dá para desfazer: o reembolso já foi gasto.");
        return;
      }
    }
    for (const rb of record.removedBuildings) {
      const size = buildingSize(rb.kind);
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          if (buildingAt(s, rb.x + dx, rb.y + dy) || beltAt(s, rb.x + dx, rb.y + dy) || beltAt(s, rb.x + dx, rb.y + dy, true) || pipeAt(s, rb.x + dx, rb.y + dy) || pipeAt(s, rb.x + dx, rb.y + dy, true)) {
            gameAudio.error();
            showToast("Não dá para desfazer: o lugar já está ocupado.");
            return;
          }
        }
      }
    }
    if (record.movedBuilding) {
      const mb = record.movedBuilding;
      const building = s.buildings.find((o) => o.id === mb.id);
      if (!building) {
        gameAudio.error();
        showToast("Não dá para desfazer: a construção não está mais aí.");
        return;
      }
      const size = buildingSize(building.kind);
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          const occupant = buildingAt(s, mb.x + dx, mb.y + dy);
          if ((occupant && occupant.id !== mb.id) || beltAt(s, mb.x + dx, mb.y + dy) || beltAt(s, mb.x + dx, mb.y + dy, true) || pipeAt(s, mb.x + dx, mb.y + dy) || pipeAt(s, mb.x + dx, mb.y + dy, true)) {
            gameAudio.error();
            showToast("Não dá para desfazer: o lugar de origem já está ocupado.");
            return;
          }
        }
      }
    }
    const addedBuildings = new Set(record.addedBuildingIds);
    // contents/cables that arrived after placement come back to stock
    for (const b of s.buildings.filter((o) => addedBuildings.has(o.id))) {
      grantItems(s, b.storage);
      grantItems(s, b.input);
      grantItems(s, b.output);
    }
    const attached = s.cables.filter((c) => addedBuildings.has(c.a) || addedBuildings.has(c.b));
    for (const cable of attached) {
      const a = s.buildings.find((o) => o.id === cable.a);
      const bb = s.buildings.find((o) => o.id === cable.b);
      if (a && bb) grantItems(s, cableCost(a, bb));
    }
    const addedCables = new Set([...record.addedCableIds, ...attached.map((c) => c.id)]);
    s.cables = s.cables.filter((c) => !addedCables.has(c.id));
    if (selectedRef.current !== null && addedBuildings.has(selectedRef.current)) setSelected(null);
    s.buildings = s.buildings.filter((b) => !addedBuildings.has(b.id));
    for (const mb of record.modifiedBuildings) {
      const idx = s.buildings.findIndex((b) => b.id === mb.id);
      if (idx >= 0) s.buildings[idx] = cloneJson(mb);
    }
    for (const rb of record.removedBuildings) {
      if (!s.buildings.some((b) => b.id === rb.id)) s.buildings.push(cloneJson(rb));
    }
    if (record.movedBuilding) {
      const mb = record.movedBuilding;
      const building = s.buildings.find((o) => o.id === mb.id);
      if (building) {
        building.x = mb.x;
        building.y = mb.y;
        building.dir = mb.dir;
        building.resource = mb.resource;
        flashCells([{ x: mb.x, y: mb.y }]);
      }
    }
    const addedBelts = new Set(record.addedBeltKeys);
    const itemLayerKey = (i: { x: number; y: number; elev?: boolean }) => `${i.x},${i.y},${i.elev === true ? 1 : 0}`;
    for (const item of s.items.filter((i) => addedBelts.has(itemLayerKey(i)))) {
      grantItems(s, { [item.item]: 1 } as Cost);
    }
    s.items = s.items.filter((i) => !addedBelts.has(itemLayerKey(i)));
    s.belts = s.belts.filter((belt) => !addedBelts.has(itemLayerKey(belt)));
    for (const mb of record.modifiedBelts) {
      const cur = beltAt(s, mb.x, mb.y, mb.elev === true);
      if (cur) { cur.tier = mb.tier; cur.dir = mb.dir; }
    }
    for (const rb of record.removedBelts) {
      if (!beltAt(s, rb.x, rb.y, rb.elev === true)) s.belts.push(cloneJson(rb));
    }
    const addedPipes = new Set(record.addedPipeKeys);
    s.pipes = s.pipes.filter((pp) => !addedPipes.has(itemLayerKey(pp)));
    for (const rp of record.removedPipes) {
      if (!pipeAt(s, rp.x, rp.y, rp.elev === true)) s.pipes.push(cloneJson(rp));
    }
    const addedRails = new Set(record.addedRailKeys);
    s.rails = s.rails.filter((r) => !addedRails.has(`${r.x},${r.y}`));
    for (const rr of record.removedRails) {
      if (!railAt(s, rr.x, rr.y)) s.rails.push(cloneJson(rr));
    }
    dedupeTrains(s); // restored rails may rejoin two lines into one
    for (const rc of record.removedCables) {
      if (!s.cables.some((c) => c.id === rc.id) &&
          s.buildings.some((b) => b.id === rc.a) && s.buildings.some((b) => b.id === rc.b)) {
        s.cables.push(cloneJson(rc));
      }
    }
    s.floors = s.floors.filter((f) => !record.addedFloors.includes(f));
    for (const f of record.removedFloors) if (!s.floors.includes(f)) s.floors.push(f);
    if (!s.floorTiles) s.floorTiles = {};
    for (const f of record.addedFloors) delete s.floorTiles[f];
    for (const [k, v] of Object.entries(record.floorTilesBefore)) {
      if (v === null || !s.floors.includes(k)) delete s.floorTiles[k];
      else s.floorTiles[k] = v;
    }
    for (const item of record.removedItems) {
      if (!s.items.some((i) => i.id === item.id)) s.items.push(cloneJson(item));
    }
    for (const [item, delta] of Object.entries(record.inventoryDelta)) {
      const id = item as ItemId;
      s.inventory[id] = Math.max(0, (s.inventory[id] ?? 0) - (delta ?? 0));
    }
    s.inventoryCoal = s.inventory.coal ?? 0;
    undoRef.current.pop();
    const next = undoRef.current[undoRef.current.length - 1];
    setUndoLabel(next ? next.label : null);
    setUndoCount(undoRef.current.length);
    gameAudio.place();
    showToast(`↩ Desfeito: ${record.label}.${undoRef.current.length ? ` (${undoRef.current.length} p/ desfazer)` : ""}`);
    refreshGhost();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Put a lifted building back down: it never left its origin, so
      cancelling a move is always lossless. */
  const cancelRelocate = () => {
    relocateRef.current = null;
    relocatePressRef.current = null;
    setRelocateInfo(null);
    setPendingPlacement(null);
    gameAudio.select();
    refreshGhost();
    setUiTick((v) => v + 1);
  };

  /** Esc / right-click: close options, cancel the trace, then the tool. */
  const cancelCurrentAction = (): boolean => {
    if (copiedConfigRef.current) {
      setCopiedConfig(null);
      gameAudio.select();
      return true;
    }
    if (optionsRef.current) {
      setOptionsFor(null);
      gameAudio.select();
      return true;
    }
    if (relocateRef.current) {
      cancelRelocate();
      return true;
    }
    if (pendingRef.current) {
      setPendingPlacement(null);
      gameAudio.select();
      refreshGhost();
      setUiTick((v) => v + 1);
      return true;
    }
    if (demolishTrailRef.current.length || demolishPlanRef.current) {
      demolishTrailRef.current = [];
      demolishPlanRef.current = null;
      setDemolishInfo(null);
      tracingRef.current = false;
      gameAudio.select();
      return true;
    }
    if (tracingRef.current || beltPathRef.current.length || pipePathRef.current.length || cableStartRef.current !== null) {
      tracingRef.current = false;
      lineDecorLastRef.current = null;
      endUndoBatch();
      beltPathRef.current = [];
      pipePathRef.current = [];
      cableStartRef.current = null;
      gameAudio.select();
      refreshGhost();
      return true;
    }
    if (toolRef.current !== "move") {
      setTool("move");
      gameAudio.select();
      return true;
    }
    return false;
  };

  // ---- fullscreen: only the menu button (or native Esc) leaves it ----
  const setExpanded = (v: boolean) => {
    expandedRef.current = v;
    setExpandedFallback(v);
  };
  const toggleFullscreen = async () => {
    gameAudio.unlock();
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* already out */ }
      setNativeFullscreen(false);
      gameAudio.select();
      return;
    }
    if (expandedRef.current) {
      setExpanded(false);
      gameAudio.select();
      return;
    }
    const root = rootRef.current;
    let native = false;
    if (root && typeof root.requestFullscreen === "function") {
      try {
        await root.requestFullscreen();
        native = Boolean(document.fullscreenElement);
      } catch {
        native = false;
      }
    }
    if (native) {
      setNativeFullscreen(true);
      setOverlay(null);
      showToast("⛶ Tela cheia ligada — saia pelo menu (☰) ou com Esc no PC.");
    } else {
      // webview without the Fullscreen API: expand over the viewport
      setExpanded(true);
      setOverlay(null);
      showToast("⛶ Tela cheia expandida — saia pelo menu (☰) ou com Esc no PC.");
    }
    gameAudio.select();
  };

  const saveNow = () => {
    if (!loadedRef.current || deletedRef.current) return;
    saveMutation.mutate({ state: serialize(gameRef.current), slot: currentSlotRef.current }, {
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
    gameAudio.setMusic(s.musicOn, s.musicVolume, s.musicMode);
  };

  /** Maximise the map: HUD, hotbar and map buttons hide so the map takes
   *  the whole screen; a discreet "Restaurar" pill stays in the corner.
   *  Remembered in the save, like the minimised hotbar. */
  const toggleMapMaximized = () => {
    const g = gameRef.current;
    g.mapMaximized = !g.mapMaximized;
    gameAudio.select();
    if (g.mapMaximized) {
      showToast("🗺 Mapa maximizado — toque em Restaurar no canto para trazer a interface de volta.", 3200);
    }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  // ---- initial load ----
  useEffect(() => {
    if (loadedRef.current || load.isPending) return;
    const restored = deserialize(load.data?.state ?? null);
    if (restored) {
      gameRef.current = restored;
    } else {
      const fresh = freshState(pendingSeedRef.current);
      fresh.camera.cell = window.innerWidth < 640 ? 28 : 42;
      gameRef.current = fresh;
      // placeholder only: nothing is saved until the player creates the
      // world (choosing Normal/Criativo + seed on the title screen)
      deletedRef.current = true;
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
        : spawnFor(g.worldType);
      const nearest = g.buildings.length
        ? Math.min(...g.buildings.map((b) => Math.hypot(b.x + 0.5 - g.camera.x, b.y + 0.5 - g.camera.y)))
        : Math.hypot(anchor.x - g.camera.x, anchor.y - g.camera.y);
      if (nearest > 35) {
        g.camera.x = anchor.x;
        g.camera.y = anchor.y;
      }
    }
    // D-pad stays off by default on every screen (it eats map space on
    // phones); the player turns it on in Settings / the Extra tab, and
    // that explicit choice is what the save remembers (see deserialize).
    setActiveWorld(gameRef.current);
    loadedRef.current = true;
    if (slotsLoad.data) {
      setCurrentSlot(slotsLoad.data.currentSlot);
      setSlots(slotsLoad.data.slots);
    }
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
  }, [load.isPending, load.data, load.isError, slotsLoad.data]);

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

  // native Esc leaves fullscreen by itself; keep the button state honest
  useEffect(() => {
    const onFsChange = () => setNativeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // pause the title-screen logo animation while the tab is hidden
  useEffect(() => {
    const onVis = () => {
      document.documentElement.dataset.tabHidden = document.hidden ? "1" : "";
    };
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      delete document.documentElement.dataset.tabHidden;
    };
  }, []);

  // ---- canvas sizing + main loop ----
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let currentDpr = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      sizeRef.current = { w: Math.max(200, rect.width), h: Math.max(200, rect.height) };
      // Pixel ratio follows the zoom: the numbers overview (whole-map)
      // is a static snapshot, so 1x is plenty even on a TV; wide LOD
      // zoom renders at 1.25x (fill-bound on big screens); detailed
      // zoom keeps full sharpness.
      const cellNow = gameRef.current.camera.cell;
      const dprCap = isOverviewZoom(cellNow, sizeRef.current.w, sizeRef.current.h, overviewRef.current, gameRef.current.worldType === "cave", worldWidthFor(gameRef.current.worldType))
        ? 1
        : cellNow < 10 ? 1.25 : 2;
      const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      currentDpr = dpr;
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
          s.camera.x = clamp(s.camera.x + (dx / dist) * step, 0, worldWidthFor(s.worldType));
          s.camera.y = clamp(s.camera.y + (dy / dist) * step, 0, worldHeightFor(s.worldType));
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
            onTrainDepart: (x, y) => gameAudio.trainWhistle(Math.hypot(x - s.camera.x, y - s.camera.y)),
            onCosmicRay: (x, y, blocked) => {
              gameAudio.zap(Math.hypot(x - s.camera.x, y - s.camera.y));
              showToast(blocked
                ? "🛡️ Raio cósmico bloqueado pelo escudo da Central de energia."
                : "⚡ Raio cósmico fritou uma máquina sem escudo — ela reinicia em alguns segundos, sem perder nada.");
            },
            onBoatDepart: (x, y) => gameAudio.boatHorn(Math.hypot(x - s.camera.x, y - s.camera.y)),
          }, step);
          remaining -= step;
        }
        if (prodEventsRef.current.length > 4000) {
          prodEventsRef.current = prodEventsRef.current.filter((e) => e.t > s.playSeconds - 90);
        }
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      // Whole-map zoom: stop rendering the detailed scene. The static
      // snapshot below + the live numbers panel replace it while the
      // simulation above keeps ticking; zooming back in (past the
      // hysteresis band) resumes the normal scene exactly as it was.
      const overviewNow = isOverviewZoom(s.camera.cell, sizeRef.current.w, sizeRef.current.h, overviewRef.current, s.worldType === "cave", worldWidthFor(s.worldType));
      if (overviewNow !== overviewRef.current) setOverview(overviewNow);
      const wantDpr = Math.min(overviewNow ? 1 : s.camera.cell < 10 ? 1.25 : 2, window.devicePixelRatio || 1);
      if (Math.abs(wantDpr - currentDpr) > 0.01) resize();
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      if (overviewNow) {
        // Redraw the static snapshot only when the camera, viewport or
        // factory layout actually changed; while the player watches
        // the numbers, the canvas is not touched at all (zero draw
        // cost per frame, however big the screen).
        let layoutHash = s.buildings.length * 3 + s.belts.length * 5 + s.pipes.length * 7 + s.rails.length * 11 + s.cables.length * 13;
        for (const b of s.buildings) {
          layoutHash = (layoutHash * 31 + b.x * 160 + b.y + (b.state.startsWith("sem ") || b.state.includes("bloquead") || b.state.includes("cheia") ? 100003 : 0)) | 0;
        }
        for (const belt of s.belts) layoutHash = (layoutHash * 31 + belt.x * 160 + belt.y) | 0;
        for (const pipe of s.pipes) layoutHash = (layoutHash * 31 + pipe.x * 160 + pipe.y) | 0;
        const sig = [
          s.worldSeed, s.iceWorld ? 1 : 0,
          sizeRef.current.w, sizeRef.current.h, currentDpr,
          s.camera.cell.toFixed(3), s.camera.x.toFixed(2), s.camera.y.toFixed(2),
          layoutHash,
        ].join("|");
        if (sig !== overviewDrawnRef.current) {
          overviewDrawnRef.current = sig;
          drawOverviewStatic(ctx, s, sizeRef.current.w, sizeRef.current.h);
        }
        return;
      }
      overviewDrawnRef.current = "";
      const tier = (toolRef.current === "belt4" ? 4 : toolRef.current === "belt3" ? 3 : toolRef.current === "belt2" ? 2 : 1) as 1 | 2 | 3 | 4;
      const preview = beltPathRef.current.length
        ? aimSingleBelt(s, pathToBelts(beltPathRef.current, dirRef.current, beltEndRef.current, tier, toolRef.current === "beltBridge"))
        : null;
      const pipePreview = pipePathRef.current.length && toolRef.current === "pipe" ? [...pipePathRef.current] : null;
      const pipeBridgePreview = pipePathRef.current.length && toolRef.current === "pipeBridge"
        ? pathToPipeBridge(pipePathRef.current, dirRef.current)
        : null;
      const railPreview = pipePathRef.current.length && toolRef.current === "rail" ? [...pipePathRef.current] : null;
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
            rails: placed.rails,
            floors: placed.floors,
            cables: placed.cables,
            locked: false,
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
        pipeBridgePreview,
        railPreview,
        selectedId: selectedRef.current,
        showGrid: s.showGrid && toolRef.current !== "move",
        selection: selectionRef.current,
        blueprintPreview: bpPreview,
        flashes: flashRef.current.filter((f) => now / 1000 - f.at < 0.6),
        cursor: toolRef.current !== "move" || s.showDpad || padActiveRef.current ? cursorRef.current : null,
        cablePreview,
        highlightNodes: toolRef.current === "cable",
        demolishPreview: demolishPlanRef.current
          ? {
              cells: demolishPlanRef.current.highlightCells,
              protectedCells: demolishPlanRef.current.protectedCells,
            }
          : null,
        relocateId: relocateRef.current?.id ?? null,
        optionsId: optionsRef.current?.id ?? null,
        showBottlenecks: s.showBottlenecks,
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
      const worldMissions = missionsForWorld(s.worldType);
      while (!s.creative && s.missionIndex < worldMissions.length) {
        const mission = worldMissions[s.missionIndex];
        if (!mission || !mission.check(s)) break;
        s.missionIndex += 1;
        grantItems(s, mission.reward);
        advanced = true;
        gameAudio.mission();
        showToast(`★ ${mission.title} · +${costText(mission.reward)}`);
      }
      if (advanced) saveSoon();
      for (const ach of s.creative ? [] : achievementsForWorld(s.worldType)) {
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
        (b) => b.state === "trabalhando" || b.state === "minerando" || b.state.startsWith("gerando energia"),
      ).length;
      gameAudio.setHum(active, powerInfo(s).factor);
      // positional machine/train/weather sound: near = audible, far = silent
      gameAudio.updateAmbient({
        machines: s.buildings
          .filter((b) =>
            b.state === "trabalhando" || b.state === "minerando" || b.state.startsWith("gerando energia") ||
            b.state === "refinando" || b.state === "bombeando petróleo" || b.state === "bombeando água" ||
            b.burnLeft > 0)
          .map((b) => ({ kind: b.kind, dist: Math.hypot(b.x + 0.5 - s.camera.x, b.y + 0.5 - s.camera.y) })),
        trains: s.trains.map((tr) => ({
          dist: Math.hypot(tr.x - s.camera.x, tr.y - s.camera.y),
          speed: tr.speed,
        })),
        weather: s.weatherOn ? s.weather : { kind: "clear", intensity: 0 },
      });
      gameAudio.setMusicContext({
        night: isNight(s.dayTime),
        rain: s.weatherOn && s.weather.kind === "rain",
        level: s.level,
      });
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
    refreshGhost();
    setUiTick((v) => v + 1);
  };

  // ---- keyboard ----
  // With a build tool selected, arrows/WASD move the build cursor cell by
  // cell (Shift = 5 cells) and Enter confirms — same as the D-pad.
  // In Mover mode they pan the camera. Shortcuts: 1–9 escolhem o slot
  // rápido da barra minimizada, R gira, F tela cheia,
  // X demolir, V mover construção, B esteira, P cano, G grade, M câmera, H minimiza
  // o menu, I maximiza o mapa (esconde a interface), Ctrl+Z desfaz,
  // espaço pausa, Esc cancela (e sai da tela cheia expandida por último;
  // na tela cheia nativa quem sai é o Esc do próprio navegador).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const s = gameRef.current;
      const stepCells = e.shiftKey ? 4 : 1.5;
      const cursorStep = e.shiftKey ? 5 : 1;
      const building = toolRef.current !== "move";
      const key = e.key.toLowerCase();
      // arrastando/carregando um item do inventário criativo: só Esc
      // (cancela), números (miram o slot) e E/H (fecham) valem — o
      // resto não mexe na ferramenta atrás do inventário
      if (
        creativeDragRef.current &&
        e.key !== "Escape" &&
        !/^[1-9]$/.test(key) &&
        key !== "e" &&
        key !== "h"
      ) return;
      if ((e.ctrlKey || e.metaKey) && key === "z") { e.preventDefault(); undoLast(); }
      else if (/^[1-9]$/.test(key) && !showTitleRef.current && quickEditRef.current === null) {
        // phone bar: keys 1–7 pick a tool slot and key 8 is the ✎ edit
        // button (key 9 would pick a slot hidden on the phone); with
        // the creative inventory open, the number instead aims the
        // slot the next tapped item lands in — or, carrying an item
        // with the controller, moves the carry focus to that slot
        if (phoneScreenRef.current && key === "8" && !creativeDragRef.current) {
          openQuickSlotEditor(Math.min(activeQuickSlotIndex(), 6));
        } else if (Number(key) <= (phoneScreenRef.current ? 7 : 9)) {
          if (s.creative && !s.hotbarMinimized) {
            if (creativePadRef.current) creativePadRef.current.aimSlot(Number(key) - 1);
            else setQuickSlotIndex(Number(key) - 1);
          } else selectQuickSlot(Number(key) - 1);
        }
      }
      else if (key === "r") rotateCurrent();
      else if (key === "f") { e.preventDefault(); void toggleFullscreen(); }
      else if (key === "x") setTool("demolish");
      else if (key === "v") setTool("relocate");
      else if (key === "b") setTool("belt");
      else if (key === "p") setTool("pipe");
      else if (key === "e") {
        // no Criativo, E abre/fecha o inventário (como no Minecraft);
        // no Normal continua sendo o atalho do elevador de carga
        if (s.creative && !showTitleRef.current) {
          if (!s.hotbarMinimized) creativePadRef.current?.cancelCarry(false, false);
          s.hotbarMinimized = !s.hotbarMinimized;
          gameAudio.select();
          saveSoon();
          setUiTick((v) => v + 1);
        } else { setCategory("belts"); setTool("beltBridge"); }
      }
      else if (key === "t") setTool("rail");
      else if (key === "m") setTool("move");
      else if (key === "h") {
        const g = gameRef.current;
        if (g.creative && !g.hotbarMinimized) creativePadRef.current?.cancelCarry(false, false);
        g.hotbarMinimized = !g.hotbarMinimized;
        saveSoon();
        setUiTick((v) => v + 1);
      }
      else if (key === "i") toggleMapMaximized();
      else if (key === "g") {
        s.showGrid = !s.showGrid;
        showToast(s.showGrid ? "Grade de construção ligada." : "Grade de construção desligada.");
        saveSoon();
        setUiTick((v) => v + 1);
      }
      else if (key === "o") openOptionsAtCursor();
      else if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) holdConfirmStart(); }
      else if (key === "w" || e.key === "ArrowUp") {
        e.preventDefault();
        if (building) moveCursor(0, -1, cursorStep);
        else { cameraTargetRef.current = null; s.camera.y = clamp(s.camera.y - stepCells, 0, worldHeightFor(s.worldType)); }
      } else if (key === "s" || e.key === "ArrowDown") {
        e.preventDefault();
        if (building) moveCursor(0, 1, cursorStep);
        else { cameraTargetRef.current = null; s.camera.y = clamp(s.camera.y + stepCells, 0, worldHeightFor(s.worldType)); }
      } else if (key === "a" || e.key === "ArrowLeft") {
        e.preventDefault();
        if (building) moveCursor(-1, 0, cursorStep);
        else { cameraTargetRef.current = null; s.camera.x = clamp(s.camera.x - stepCells, 0, worldWidthFor(s.worldType)); }
      } else if (key === "d" || e.key === "ArrowRight") {
        e.preventDefault();
        if (building) moveCursor(1, 0, cursorStep);
        else { cameraTargetRef.current = null; s.camera.x = clamp(s.camera.x + stepCells, 0, worldWidthFor(s.worldType)); }
      } else if (e.key === "+" || e.key === "=") zoomBy(1.25);
      else if (e.key === "-") zoomBy(0.8);
      else if (e.key === " ") { e.preventDefault(); setPaused(!pausedRef.current); }
      else if (e.key === "Escape") {
        if (quickEditRef.current !== null) { setQuickEditSlot(null); return; }
        // arrastando/carregando item: Esc cancela o arrasto e o
        // inventário continua aberto, sem mudar a barra
        if (creativeDragRef.current && creativePadRef.current?.cancelCarry(true)) return;
        // inventário criativo aberto (sem tela por cima): Esc fecha e
        // volta ao mapa, sem cancelar a ferramenta da mão
        if (s.creative && !s.hotbarMinimized && overlayRef.current === null && !showTitleRef.current) {
          s.hotbarMinimized = true;
          saveSoon();
          setUiTick((v) => v + 1);
          return;
        }
        // layered: overlay, selection, trace/tool, expanded fullscreen last
        setOverlay((cur) => {
          if (cur) return null;
          if (selectedRef.current !== null) { setSelected(null); setSelectedBelt(null); return cur; }
          if (cancelCurrentAction()) return cur;
          if (expandedRef.current) setExpanded(false);
          return cur;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Enter") holdConfirmEnd();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ---- controle (Xbox / Gamepad API) ----
  // Mesmo cursor do D-pad da tela: analógico esquerdo e D-pad do controle
  // andam célula a célula, A confirma (segurar abre opções), B volta,
  // X gira, Y troca de aba (menu minimizado: edita o slot rápido atual),
  // LB/RB troca a ferramenta da aba (menu minimizado: circula pelos 9
  // slots rápidos, sem expandir), LT/RT zoom,
  // analógico direito câmera, Menu abre o menu, View minimiza as
  // máquinas, clique do analógico esquerdo desfaz. Nos menus/tela
  // inicial/painéis, D-pad/analógico navega entre os botões e A clica.
  // No inventário criativo aberto, D-pad/analógico navega pela grade
  // (espacial, como no Minecraft): A pega o item e a barra aparece
  // embaixo, D-pad escolhe o slot, soltar o A (ou A de novo) coloca
  // e B cancela; Y/LB/RB circulam pelas abas e B/View fecham.
  // Sem controle conectado, nada muda; dedo/mouse/teclado seguem iguais
  // (e escondem as dicas de botões até o controle ser usado de novo).
  useEffect(() => {
    if (typeof navigator === "undefined" || !("getGamepads" in navigator)) return;
    let raf = 0;
    let last = performance.now();
    let prevButtons: boolean[] = [];
    let aHeldInGame = false;
    /** A que pegou um item do inventário criativo: quando apertou e
     *  em qual slot a barra abriu — soltar depois de mover o foco
     *  (ou segurar um tempo) coloca; toque rápido deixa carregando
     *  e o próximo A coloca */
    let padCarryPressAt: number | null = null;
    let padCarryInitialSlot: number | null = null;
    let prevOptionsOpen = false;
    let pressedKey = "";
    const lsGate = new RepeatGate();
    const dpadGate = new RepeatGate();
    const navGate = new RepeatGate();

    const currentScope = (): HTMLElement | null => {
      const scopes = document.querySelectorAll<HTMLElement>("[data-pad-scope]");
      for (let i = scopes.length - 1; i >= 0; i--) {
        const el = scopes[i];
        if (el && el.getClientRects().length > 0) return el;
      }
      return null;
    };
    const focusablesIn = (scope: HTMLElement): HTMLElement[] =>
      Array.from(
        scope.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select:not([disabled])",
        ),
      ).filter((el) => el.getClientRects().length > 0);
    const setPadFocus = focusPadElement;
    const clearPadFocus = () => setPadFocus(null);
    const focusFirstInScope = () => {
      const scope = currentScope();
      if (!scope) return;
      const list = focusablesIn(scope);
      const primary = scope.querySelector<HTMLElement>("[data-pad-primary]:not([disabled])");
      setPadFocus(primary && list.includes(primary) ? primary : (list[0] ?? null));
    };
    const focusFirstSoon = () => {
      if (padActiveRef.current) requestAnimationFrame(() => focusFirstInScope());
    };
    const movePadFocus = (dirSign: number) => {
      const scope = currentScope();
      if (!scope) return;
      const list = focusablesIn(scope);
      if (!list.length) return;
      const cur = padFocusRef.current;
      const idx = cur && scope.contains(cur) ? list.indexOf(cur) : -1;
      if (idx < 0) {
        focusFirstInScope();
        return;
      }
      const next = list[(idx + dirSign + list.length) % list.length];
      if (next) {
        setPadFocus(next);
        gameAudio.cursor();
      }
    };
    /** navegação espacial do inventário criativo: D-pad/analógico
     *  anda pela grade na direção apertada (vizinho mais próximo
     *  naquela direção), entre abas, busca e itens — sem pular de
     *  uma ponta da grade para a outra. Os slots da barra destino
     *  ficam de fora: carregando item, quem anda neles é o
     *  moveCarry, um slot por vez. */
    const movePadFocusSpatial = (dx: number, dy: number) => {
      const scope = currentScope();
      if (!scope) return;
      const list = focusablesIn(scope).filter(
        (el) => !el.hasAttribute("data-creative-slot"),
      );
      if (!list.length) return;
      const cur = padFocusRef.current;
      if (!cur || !scope.contains(cur) || !list.includes(cur)) {
        focusFirstInScope();
        return;
      }
      const cr = cur.getBoundingClientRect();
      const cx = cr.left + cr.width / 2;
      const cy = cr.top + cr.height / 2;
      let best: HTMLElement | null = null;
      let bestScore = Infinity;
      for (const el of list) {
        if (el === cur) continue;
        const r = el.getBoundingClientRect();
        const ddx = r.left + r.width / 2 - cx;
        const ddy = r.top + r.height / 2 - cy;
        const primary = dx !== 0 ? ddx * dx : ddy * dy;
        if (primary < 8) continue;
        const perp = Math.abs(dx !== 0 ? ddy : ddx);
        const perpLimit =
          dx !== 0
            ? Math.max(cr.height, r.height) * 0.85
            : Math.max(cr.width, r.width) * 1.15;
        if (perp > perpLimit) continue;
        const score = primary + perp * 2.2;
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }
      if (best) {
        setPadFocus(best);
        gameAudio.cursor();
      }
    };
    const adjustRange = (input: HTMLInputElement, delta: number) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      const next = Math.min(100, Math.max(0, Number(input.value) + delta));
      if (setter) setter.call(input, String(next));
      else input.value = String(next);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const closeOverlayViaPad = () => {
      const scope = currentScope();
      const closeBtn = scope?.querySelector<HTMLElement>('button[aria-label^="Fechar"]');
      clearPadFocus();
      if (closeBtn) closeBtn.click();
      else setOverlay(null);
    };
    const padConfirmInMenu = () => {
      const scope = currentScope();
      const focused = padFocusRef.current;
      if (scope && focused && focused.isConnected && scope.contains(focused)) {
        // text field (e.g. the world seed): A focuses it so the TV/PC
        // virtual keyboard opens and typing edits the value
        if (focused instanceof HTMLInputElement && focused.type === "text") {
          focused.focus();
          focused.select();
          return;
        }
        focused.click();
        return;
      }
      if (tutorialStepRef.current !== null && scope) {
        const next = scope.querySelector<HTMLElement>(
          'button[aria-label="Próximo passo do tutorial"], button[aria-label="Começar a jogar"]',
        );
        if (next) {
          next.click();
          return;
        }
      }
      if (showTitleRef.current && !titlePanelRef.current && scope) {
        const primary = scope.querySelector<HTMLElement>("[data-pad-primary]:not([disabled])");
        if (primary) {
          primary.click();
          return;
        }
      }
      focusFirstInScope();
    };
    const panCamera = (ax: number, ay: number, pxPerSec: number, dt: number) => {
      const s = gameRef.current;
      const cells = (pxPerSec * dt) / s.camera.cell;
      cameraTargetRef.current = null;
      s.camera.x = clamp(s.camera.x + ax * cells, 0, worldWidthFor(s.worldType));
      s.camera.y = clamp(s.camera.y + ay * cells, 0, worldHeightFor(s.worldType));
    };
    const cursorToCameraCenter = () => {
      const s = gameRef.current;
      cursorRef.current = {
        x: clamp(Math.floor(s.camera.x), 0, worldWidthFor(s.worldType) - 1),
        y: clamp(Math.floor(s.camera.y), 0, worldHeightFor(s.worldType) - 1),
      };
    };
    const PSEUDO_TOOLS = new Set([
      "blueprint", "progress", "report", "orders", "achievements",
      "robot", "dpad", "sound", "daynight", "help",
    ]);
    const realTools = (cat: Category) =>
      (CATEGORIES.find((c) => c.id === cat)?.tools ?? ["move"]).filter(
        (id) => !PSEUDO_TOOLS.has(id) && toolAllowedInWorld(gameRef.current.worldType, id),
      );
    const pickTool = (id: string) => {
      gameRef.current.hotbarMinimized = false;
      setTool(id as Tool);
      gameAudio.select();
      showToast(TOOL_META[id]?.label ?? id, 1300);
    };
    const cycleCategory = () => {
      const idx = CATEGORIES.findIndex((c) => c.id === categoryRef.current);
      const next = CATEGORIES[(idx + 1) % CATEGORIES.length];
      if (!next) return;
      setCategory(next.id);
      categoryRef.current = next.id;
      const first =
        realTools(next.id).find((id) => id !== "move" && !toolLock(gameRef.current, id)) ??
        "move";
      gameRef.current.hotbarMinimized = false;
      setTool(first as Tool);
      gameAudio.select();
      showToast(`Aba ${next.label} · ${TOOL_META[first]?.label ?? first}`, 1500);
    };
    const cycleTool = (dirSign: number) => {
      const tools = realTools(categoryRef.current);
      if (tools.length < 2) {
        showToast("Nesta aba só a Câmera — Y troca de aba.", 1500);
        return;
      }
      let idx = tools.indexOf(toolRef.current);
      if (idx < 0) idx = 0;
      for (let n = 0; n < tools.length; n++) {
        idx = (idx + dirSign + tools.length) % tools.length;
        const id = tools[idx];
        if (id && (id === "move" || !toolLock(gameRef.current, id))) {
          pickTool(id);
          return;
        }
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = [...pads].find((g): g is Gamepad => !!g && g.connected) ?? null;
      if (!pad) {
        if (padNameRef.current) {
          setPadName(null);
          setPadActive(false);
          setPadPressed([]);
          pressedKey = "";
          clearPadFocus();
          if (holdConfirmRef.current) {
            window.clearTimeout(holdConfirmRef.current.timer);
            holdConfirmRef.current = null;
          }
          aHeldInGame = false;
          padCarryPressAt = null;
          padCarryInitialSlot = null;
          creativePadRef.current?.cancelCarry(false, false);
          showToast("🎮 Controle desconectado.");
        }
        prevButtons = [];
        return;
      }
      if (!padNameRef.current) {
        const name = padDisplayName(pad.id);
        setPadName(name);
        showToast(`🎮 ${name} conectado — A confirma, Menu (☰) abre o menu.`, 3400);
      }
      const buttons = pad.buttons.map((b) => b.pressed);
      const { pressed, released } = buttonEdges(prevButtons, buttons);
      prevButtons = buttons;
      const lsx = pad.axes[0] ?? 0;
      const lsy = pad.axes[1] ?? 0;
      const rsx = pad.axes[2] ?? 0;
      const rsy = pad.axes[3] ?? 0;
      const lsMag = Math.hypot(applyDeadzone(lsx), applyDeadzone(lsy));
      const rsMag = Math.hypot(applyDeadzone(rsx), applyDeadzone(rsy));
      const lt = pad.buttons[PAD.lt]?.value ?? 0;
      const rt = pad.buttons[PAD.rt]?.value ?? 0;
      if (pressed.length || lsMag > 0.45 || rsMag > 0.45 || lt > 0.35 || rt > 0.35) {
        if (!padActiveRef.current) {
          setPadActive(true);
          if (!cursorRef.current) cursorToCameraCenter();
        }
        gameAudio.unlock();
      }
      // destaque ao vivo no manual das Configurações
      const glyphOf: Record<number, string> = {
        [PAD.a]: "a", [PAD.b]: "b", [PAD.x]: "x", [PAD.y]: "y",
        [PAD.lb]: "lb", [PAD.rb]: "rb", [PAD.lt]: "lt", [PAD.rt]: "rt",
        [PAD.view]: "view", [PAD.menu]: "menu", [PAD.l3]: "l3", [PAD.r3]: "r3",
      };
      const ids: string[] = [];
      buttons.forEach((down, i) => {
        const glyph = glyphOf[i];
        if (down && glyph) ids.push(glyph);
      });
      if (buttons[PAD.up] || buttons[PAD.down] || buttons[PAD.left] || buttons[PAD.right]) {
        ids.push("dpad");
      }
      if (lsMag > 0.45) ids.push("ls");
      if (rsMag > 0.45) ids.push("rs");
      const idsKey = ids.join(",");
      if (idsKey !== pressedKey) {
        pressedKey = idsKey;
        setPadPressed(ids);
      }

      const inTitle = showTitleRef.current;
      const overlayOpen = overlayRef.current !== null;
      const optionsOpen = !!optionsRef.current;
      const panelOpen = selectedRef.current !== null || selectedBeltRef.current !== null;
      const tutorialOpen = tutorialStepRef.current !== null;
      /** inventário criativo aberto (sem tela por cima): o controle
       *  navega nele como menu — não constrói nem move o cursor do
       *  mapa atrás dele */
      const inventoryOpen =
        gameRef.current.creative &&
        !gameRef.current.hotbarMinimized &&
        !inTitle &&
        !overlayOpen &&
        !optionsOpen &&
        !panelOpen &&
        !tutorialOpen &&
        quickEditRef.current === null;
      const menuContext =
        inTitle || overlayOpen || optionsOpen || panelOpen || tutorialOpen ||
        quickEditRef.current !== null || inventoryOpen;
      if (optionsOpen && !prevOptionsOpen) focusFirstSoon();
      prevOptionsOpen = optionsOpen;

      for (const btn of pressed) {
        if (btn === PAD.menu) {
          if (inTitle) {
            if (titlePanelRef.current) {
              setTitlePanel(null);
              clearPadFocus();
            } else enterGame();
          } else if (overlayOpen) closeOverlayViaPad();
          else {
            creativePadRef.current?.cancelCarry(false, false);
            setOverlay("menu");
            focusFirstSoon();
          }
        } else if (btn === PAD.a) {
          if (inventoryOpen) {
            // A no item pega (barra aparece embaixo); A carregando
            // coloca no slot focado; aba/busca/Extra clicam normal
            const result =
              creativePadRef.current?.pressA(padFocusRef.current) ?? "none";
            if (result === "picked") {
              padCarryPressAt = now;
              padCarryInitialSlot = creativeDragRef.current?.hoverSlot ?? null;
            } else if (result === "none") padConfirmInMenu();
          } else if (menuContext) padConfirmInMenu();
          else {
            aHeldInGame = true;
            holdConfirmStart();
          }
        } else if (btn === PAD.b) {
          if (tutorialOpen) {
            finishTutorial();
            clearPadFocus();
          } else if (optionsOpen) {
            setOptionsFor(null);
            clearPadFocus();
            gameAudio.select();
          } else if (panelOpen) {
            setSelected(null);
            setSelectedBelt(null);
            clearPadFocus();
            gameAudio.select();
          } else if (quickEditRef.current !== null) {
            setQuickEditSlot(null);
            clearPadFocus();
            gameAudio.select();
          } else if (overlayOpen) closeOverlayViaPad();
          else if (inTitle) {
            if (titlePanelRef.current) {
              setTitlePanel(null);
              clearPadFocus();
            }
          } else if (inventoryOpen) {
            // carregando item: B cancela o arrasto (barra some,
            // nada muda); sem carregar, B fecha o inventário
            if (!creativePadRef.current?.cancelCarry(true)) {
              creativePadRef.current?.closeInventory();
            }
            padCarryPressAt = null;
            padCarryInitialSlot = null;
          } else cancelCurrentAction();
        } else if (btn === PAD.x) {
          const targetId = optionsOpen
            ? optionsRef.current?.id
            : panelOpen
              ? (selectedRef.current ?? undefined)
              : undefined;
          const target =
            targetId !== undefined
              ? gameRef.current.buildings.find((b) => b.id === targetId)
              : undefined;
          if (target && ROTATABLE_KINDS.includes(target.kind)) optionsRotate(target);
          else if (!menuContext) rotateCurrent();
        } else if (btn === PAD.y) {
          if (inventoryOpen) cycleCreativeTab(1);
          else if (!menuContext) {
            if (gameRef.current.hotbarMinimized) {
              openQuickSlotEditor(activeQuickSlotIndex());
              focusFirstSoon();
            } else if (gameRef.current.creative) cycleCreativeTab(1);
            else cycleCategory();
          }
        } else if (btn === PAD.lb) {
          if (inventoryOpen) cycleCreativeTab(-1);
          else if (!menuContext) {
            if (gameRef.current.hotbarMinimized) cycleQuickSlot(-1);
            else if (gameRef.current.creative) cycleCreativeTab(-1);
            else cycleTool(-1);
          }
        } else if (btn === PAD.rb) {
          if (inventoryOpen) cycleCreativeTab(1);
          else if (!menuContext) {
            if (gameRef.current.hotbarMinimized) cycleQuickSlot(1);
            else if (gameRef.current.creative) cycleCreativeTab(1);
            else cycleTool(1);
          }
        } else if (btn === PAD.view) {
          if (inventoryOpen) {
            creativePadRef.current?.closeInventory();
            padCarryPressAt = null;
            padCarryInitialSlot = null;
          } else if (!menuContext) {
            const g = gameRef.current;
            g.hotbarMinimized = !g.hotbarMinimized;
            gameAudio.select();
            saveSoon();
            setUiTick((v) => v + 1);
            // abriu o inventário criativo: foco já no 1º item
            if (g.creative && !g.hotbarMinimized) focusFirstSoon();
          }
        } else if (!menuContext) {
          if (btn === PAD.l3) undoLast();
          else if (btn === PAD.r3) toggleMapMaximized();
        }
      }
      if (released.includes(PAD.a) && padCarryPressAt !== null) {
        // soltar o A que pegou: coloca se o foco andou de slot ou
        // se segurou um tempo; toque rápido deixa carregando
        creativePadRef.current?.releaseA(now - padCarryPressAt, padCarryInitialSlot);
        padCarryPressAt = null;
        padCarryInitialSlot = null;
      }
      if (released.includes(PAD.a) && aHeldInGame) {
        aHeldInGame = false;
        holdConfirmEnd();
      }

      // navegação nos menus / cursor no mapa
      const ls = stickDirection(lsx, lsy);
      if (menuContext) {
        if (inventoryOpen) {
          // grade do inventário: direção de verdade (espacial);
          // carregando item, a direção anda slot a slot na barra
          const dpadVec = buttons[PAD.up]
            ? { dx: 0, dy: -1 }
            : buttons[PAD.down]
              ? { dx: 0, dy: 1 }
              : buttons[PAD.left]
                ? { dx: -1, dy: 0 }
                : buttons[PAD.right]
                  ? { dx: 1, dy: 0 }
                  : null;
          const vec = dpadVec ?? (ls ? { dx: ls.dx, dy: ls.dy } : null);
          if (vec) {
            const gate = dpadVec ? dpadGate : navGate;
            if (gate.due(`inv${vec.dx},${vec.dy}`, now, ls?.magnitude ?? 1)) {
              if (creativeDragRef.current?.source === "pad") {
                creativePadRef.current?.moveCarry(vec.dx !== 0 ? vec.dx : vec.dy);
              } else {
                movePadFocusSpatial(vec.dx, vec.dy);
              }
            }
          } else {
            dpadGate.reset();
            navGate.reset();
          }
          lsGate.reset();
        } else {
          const dpadDir =
            buttons[PAD.down] || buttons[PAD.right]
              ? 1
              : buttons[PAD.up] || buttons[PAD.left]
                ? -1
                : 0;
          const lsDir = ls ? (ls.dy !== 0 ? ls.dy : ls.dx) : 0;
          const focused = padFocusRef.current;
          const isRange = focused instanceof HTMLInputElement && focused.type === "range";
          if (isRange && (buttons[PAD.left] || buttons[PAD.right] || (ls && ls.dx !== 0))) {
            const dirSign = buttons[PAD.right] || (ls && ls.dx > 0) ? 1 : -1;
            if (navGate.due(`range${dirSign}`, now, ls?.magnitude ?? 1)) {
              adjustRange(focused, dirSign * 5);
            }
          } else {
            const dir = dpadDir || lsDir;
            const gate = dpadDir ? dpadGate : navGate;
            if (dir && gate.due(`nav${dir}`, now, ls?.magnitude ?? 1)) movePadFocus(dir);
            if (!dir) {
              dpadGate.reset();
              navGate.reset();
            }
          }
          lsGate.reset();
        }
      } else {
        const dpadVec = buttons[PAD.up]
          ? { dx: 0, dy: -1 }
          : buttons[PAD.down]
            ? { dx: 0, dy: 1 }
            : buttons[PAD.left]
              ? { dx: -1, dy: 0 }
              : buttons[PAD.right]
                ? { dx: 1, dy: 0 }
                : null;
        if (dpadVec) {
          if (dpadGate.due(`cur${dpadVec.dx},${dpadVec.dy}`, now, 1)) {
            moveCursor(dpadVec.dx, dpadVec.dy);
          }
        } else dpadGate.reset();
        navGate.reset();
        if (ls && toolRef.current === "move" && !tracingRef.current) {
          // sem ferramenta: analógico esquerdo passeia a câmera e o
          // cursor acompanha o centro (A seleciona o que está no meio)
          lsGate.reset();
          panCamera(applyDeadzone(lsx), applyDeadzone(lsy), 560, dt);
          cursorToCameraCenter();
        } else if (ls) {
          if (lsGate.due(`ls${ls.dx},${ls.dy}`, now, ls.magnitude)) {
            moveCursor(ls.dx, ls.dy);
          }
        } else lsGate.reset();
      }

      // analógico direito: câmera livre; LT/RT: zoom suave (não com
      // o inventário criativo aberto: nada mexe atrás dele)
      if (!inTitle && !overlayOpen && !inventoryOpen) {
        if (rsMag > 0) {
          panCamera(applyDeadzone(rsx), applyDeadzone(rsy), 640, dt);
          if (toolRef.current === "move" && !panelOpen && !optionsOpen) {
            cursorToCameraCenter();
          }
        }
        if (lt > 0.05 || rt > 0.05) {
          const s = gameRef.current;
          s.camera.cell = clamp(s.camera.cell * Math.exp((rt - lt) * 1.7 * dt), MIN_CELL, MAX_CELL);
        }
      }
    };

    const onConnect = (e: GamepadEvent) => {
      const name = padDisplayName(e.gamepad.id);
      setPadName(name);
      showToast(`🎮 ${name} conectado — A confirma, Menu (☰) abre o menu.`, 3400);
    };
    const onDisconnect = () => {
      prevButtons = [];
      aHeldInGame = false;
      padCarryPressAt = null;
      padCarryInitialSlot = null;
    };
    const onPointerOrKey = () => {
      if (padActiveRef.current) setPadActive(false);
    };
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    window.addEventListener("pointerdown", onPointerOrKey);
    window.addEventListener("keydown", onPointerOrKey);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
      window.removeEventListener("pointerdown", onPointerOrKey);
      window.removeEventListener("keydown", onPointerOrKey);
    };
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
    } else if (t === "beltBridge") valid = canPlaceBeltBridge(s, x, y) || Boolean(beltAt(s, x, y, true));
    else if (t === "pipeBridge") valid = canPlacePipeBridge(s, x, y) || Boolean(pipeAt(s, x, y, true));
    else if (t === "pipe") valid = canPlacePipe(s, x, y) && !pipeAt(s, x, y);
    else if (t === "rail") valid = canPlaceRail(s, x, y) && !railAt(s, x, y);
    else if (t === "terrainBrush") valid = s.worldType === "custom";
    else if (t === "floor" || t === "floorMetal" || t === "floorWood" || t === "floorCaveStone" || t === "floorCrystal" || t === "floorMoon" || t === "floorDeck" || t === "floorRemove") {
      if (t === "floorRemove") valid = floorKindAt(s, x, y) !== null;
      else {
        const delta = floorPaintDelta(s, x, y, FLOOR_TOOL_KIND[t] ?? "concrete");
        const due: Cost = {};
        if (delta) for (const [item, v] of Object.entries(delta)) if ((v ?? 0) > 0) due[item as ItemId] = v;
        valid = delta !== null && canAfford(s, due);
      }
    }
    else if (t === "cable") {
      const node = buildingAt(s, x, y);
      valid = Boolean(node && isPowerNode(node.kind));
    }
    else if (t === "demolish") valid = Boolean(buildingAt(s, x, y) || beltAt(s, x, y) || beltAt(s, x, y, true) || pipeAt(s, x, y) || pipeAt(s, x, y, true) || railAt(s, x, y) || cableAtCell(s, x, y) || s.floors.includes(`${x},${y}`));
    else if (t === "relocate") {
      const carried = relocateRef.current
        ? s.buildings.find((b) => b.id === relocateRef.current?.id)
        : undefined;
      if (carried) {
        ghostRef.current = {
          x, y,
          valid: canRelocateBuilding(s, carried, x, y),
          kind: carried.kind,
          dir: dirRef.current,
          label: "grátis",
          decorText: carried.decorText,
          decorColor: carried.decorColor,
          locked: pendingRef.current?.x === x && pendingRef.current?.y === y,
        };
      } else {
        const hover = buildingAt(s, x, y);
        ghostRef.current = hover
          ? { x: hover.x, y: hover.y, valid: true, kind: hover.kind, dir: hover.dir, label: "mover", decorText: hover.decorText, decorColor: hover.decorColor }
          : null;
      }
      return;
    }
    else valid = canPlaceBuilding(s, t, x, y) && canAfford(s, buildCostFor(s.worldType, t));
    // cost pill above the ghost; demolish shows its single-cell refund
    let label: string | undefined;
    if (t === "floorRemove") {
      const kind = floorKindAt(s, x, y);
      if (kind) label = s.creative ? "tirar piso" : `+${costText(FLOOR_COSTS[kind])}`;
    } else if (t === "terrainBrush") {
      label = brushRef.current.terrain ? TERRAIN_LABEL[brushRef.current.terrain] : "borracha";
    } else if (t === "floor" || t === "floorMetal" || t === "floorWood" || t === "floorCaveStone" || t === "floorCrystal" || t === "floorMoon" || t === "floorDeck") {
      const delta = floorPaintDelta(s, x, y, FLOOR_TOOL_KIND[t] ?? "concrete");
      if (delta) {
        const due: Cost = {};
        const back: Cost = {};
        for (const [item, v] of Object.entries(delta)) {
          if ((v ?? 0) > 0) due[item as ItemId] = v;
          else if ((v ?? 0) < 0) back[item as ItemId] = -(v ?? 0);
        }
        label = s.creative ? "grátis"
          : Object.keys(due).length ? (canAfford(s, due) ? costText(due) : `falta ${costText(missingCost(s, due))}`)
          : Object.keys(back).length ? `+${costText(back)}` : "trocar piso";
      }
    } else if (t === "demolish") {
      const plan = planDemolish(s, [{ x, y }], true);
      if (plan.total) label = s.creative ? "demolir" : `+${costText(plan.refund)}`;
    } else {
      const cost = toolCost(t, s.worldType);
      if (cost) {
        label = s.creative ? "grátis"
          : canAfford(s, cost) ? costText(cost)
          : `falta ${costText(missingCost(s, cost))}`;
      }
    }
    ghostRef.current = {
      x, y, valid, kind: t as Ghost["kind"], dir: dirRef.current, label, locked: false,
      decorText: t === "sign" ? "" : undefined,
      decorColor: t === "banner" ? "gold" : undefined,
    };
  }

  /** Footprint (w,h in cells) of what is being aimed right now. */
  const aimFootprint = (): { w: number; h: number } => {
    const t = toolRef.current;
    const s = gameRef.current;
    if (t === "relocate" && relocateRef.current) {
      const carried = s.buildings.find((b) => b.id === relocateRef.current?.id);
      if (carried) { const size = buildingSize(carried.kind); return { w: size, h: size }; }
      return { w: 1, h: 1 };
    }
    if (t === "blueprintPaste") {
      const bp = s.blueprints.find((b) => b.id === selectedBpRef.current);
      if (bp) { const placed = rotateBlueprint(bp, bpRotRef.current); return { w: placed.w, h: placed.h }; }
      return { w: 1, h: 1 };
    }
    if (isBuildingTool(t)) { const size = buildingSize(t); return { w: size, h: size }; }
    return { w: 1, h: 1 };
  };

  const updateGhost = (sx: number, sy: number) => {
    const { w, h } = sizeRef.current;
    const world = screenToWorld(gameRef.current, w, h, sx, sy);
    const foot = aimFootprint();
    // the aim point is the CENTRE of the footprint: a 2x2 machine lands
    // centred where the player pointed, never shifted a cell over
    const anchor = aimAnchor(world.x, world.y, foot.w, foot.h);
    cursorRef.current = {
      x: Math.min(worldWidthFor(s.worldType) - foot.w, Math.max(0, anchor.x)),
      y: Math.min(worldHeightFor(s.worldType) - foot.h, Math.max(0, anchor.y)),
    };
    if (toolRef.current === "blueprintPaste") bpHoverRef.current = { ...cursorRef.current };
    refreshGhost();
  };

  // Touch aims exactly like the mouse: the ghost sits on the very cell
  // under the fingertip (no lift/offset — an earlier above-the-finger
  // ghost placed machines 1–5 cells above where the player tapped,
  // depending on zoom). Releasing places new construction directly on
  // that cell; only moving an already-placed building locks the area
  // for the ✓ Soltar aqui confirmation.

  function isBuildingTool(t: Tool): t is BuildingKind {
    return t !== "move" && t !== "cable" && t !== "belt" && t !== "belt2" && t !== "belt3" &&
      t !== "belt4" && t !== "beltBridge" && t !== "pipe" && t !== "pipeBridge" && t !== "rail" &&
      t !== "floor" && t !== "floorMetal" && t !== "floorWood" && t !== "floorCaveStone" && t !== "floorCrystal" && t !== "floorMoon" && t !== "floorDeck" && t !== "floorRemove" && t !== "terrainBrush" &&
      t !== "demolish" && t !== "relocate" &&
      t !== "blueprintSelect" && t !== "blueprintPaste";
  }

  /** Place the selected building with its anchor exactly at (x, y).
   *  Returns true only when it really landed there. */
  const placeBuilding = (x: number, y: number): boolean => {
    const t = toolRef.current;
    const s = gameRef.current;
    if (!isBuildingTool(t)) return false;
    const lock = toolLock(s, t);
    if (lock) {
      gameAudio.error();
      showToast(`🔒 ${BUILDING_LABEL[t]} libera com ${lock}.`);
      return false;
    }
    if (buildingAt(s, x, y)) {
      gameAudio.error();
      showToast("Lugar ocupado — arraste o fantasma para uma área livre e solte.");
      return false;
    }
    if ((t === "wall" || t === "fence") && (beltAt(s, x, y) || beltAt(s, x, y, true) || pipeAt(s, x, y) || pipeAt(s, x, y, true) || railAt(s, x, y))) {
      gameAudio.error();
      showToast(`${BUILDING_LABEL[t]} não entra sobre esteira/cano/trilho já colocados — essa célula vira passagem. Arraste em linha que ela continua depois.`);
      return false;
    }
    if (!canPlaceBuilding(s, t, x, y)) {
      gameAudio.error();
      const oreHere = oreAt(x, y);
      const gate = oreHere ? mineGate(oreHere) : null;
      if (t === "miner" && oreHere && gate && !hasResearch(s, gate)) showToast(`🔒 Pesquise ${researchDefFor(s.worldType, gate)?.name ?? gate} para minerar ${ITEM_LABEL[oreHere]}.`);
      else if (t === "miner" && !oreHere) showToast("Mineradora vai sobre um nó de minério.");
      else if (t === "extractor" && !canExtractOilAt(x, y)) showToast("Extrator vai sobre ou na margem de um lago de petróleo (mancha preta).");
      else if (t === "waterPump" && !canPumpWaterAt(x, y)) showToast(s.worldType === "cave" ? "Bomba vai na margem ou dentro do rio subterrâneo (azul)." : "Bomba vai na margem ou dentro de um lago de água (azul).");
      else if (t === "lavaGenerator" && !canGenerateLavaAt(x, y)) showToast("Gerador de lava vai na margem ou dentro de uma poça de lava (laranja).");
      else if (t === "tideGenerator" && !canGenerateTideAt(x, y)) showToast("Gerador de maré vai na margem ou dentro do oceano (embaixo do mapa).");
      else if (t === "port" && !canPlacePortAt(x, y)) showToast("Porto vai na margem do oceano: areia encostada na água ou píer dentro dela.");
      else if (terrainAt(x, y) === "ocean") showToast("Oceano: só porto, gerador de maré e bomba/gerador a água.");
      else if (terrainAt(x, y) === "moonRock") showToast("Rocha lunar: nada constrói aí — contorne a pedra.");
      else if (terrainAt(x, y) === "lava") showToast("Poça de lava: só o gerador de lava, na margem ou dentro dela.");
      else if (terrainAt(x, y) === "caveRock") showToast("Parede de pedra: nada constrói aí — contorne a rocha.");
      else if (terrainAt(x, y) === "oilLake") showToast("Lago de petróleo: só extrator e gerador a óleo, na margem ou dentro dele.");
      else if (isOilAt(x, y)) showToast("Poço de petróleo: só extrator e gerador a óleo.");
      else if (isWaterWellAt(x, y)) showToast("Poço de água: só bomba d'água e gerador a água.");
      else if (oreHere) showToast("Nó de minério: só mineradora.");
      else if (terrainAt(x, y) === "tree") showToast("Árvore no caminho.");
      else if (terrainAt(x, y) === "water") showToast(s.worldType === "cave" ? "No rio subterrâneo só bomba e gerador a água." : "No lago só bomba e gerador a água.");
      else showToast("Não dá para construir aí.");
      return false;
    }
    const cost = buildCostFor(s.worldType, t);
    if (!canAfford(s, cost)) {
      gameAudio.error();
      showToast(`Falta: ${costText(missingCost(s, cost))}`);
      return false;
    }
    const before = snapshotUndo();
    payCost(s, cost);
    const b = makeBuilding(s.nextId++, t, x, y, dirRef.current);
    s.buildings.push(b);
    finishUndo(`colocação: ${BUILDING_LABEL[t]}`, before);
    if (isGeneratorKind(t)) {
      const count = s.buildings.filter((o) => o.kind === t).length;
      if (count > 3) {
        showToast(
          `⚡ É o ${count}º gerador deste tipo: rende ${yieldPercentText(generatorYieldMultiplier(count))} (os 3 primeiros rendem 100%; cada extra, metade do anterior).`,
          4200,
        );
      }
    }
    if (t === "assembler" || t === "advancedAssembler" || t === "particleAccelerator" || t === "nuclearReactor" || t === "fusionReactor" || t === "voidGenerator") gameAudio.advanced();
    else gameAudio.place();
    refreshGhost();
    flashCells([{ x, y }]);
    saveSoon();
    setUiTick((v) => v + 1);
    // placa/bandeira abrem o painel na hora: escrever / escolher a cor
    if (t === "sign" || t === "banner") setSelected(b.id);
    return true;
  };

  /** Recompute the demolish preview (counts + total refund) for the trail. */
  function updateDemolishPreview(includeLarge: boolean) {
    const s = gameRef.current;
    const plan = planDemolish(s, demolishTrailRef.current, includeLarge, !includeLarge);
    demolishPlanRef.current = plan.total || plan.protectedBuildingIds.length ? plan : null;
    if (!demolishTrailRef.current.length) {
      setDemolishInfo(null);
      return;
    }
    const parts: string[] = [];
    if (plan.counts.buildings) parts.push(`${plan.counts.buildings} máquina(s)`);
    if (plan.counts.belts) parts.push(`${plan.counts.belts} esteira(s)`);
    if (plan.counts.pipes) parts.push(`${plan.counts.pipes} cano(s)`);
    if (plan.counts.rails) parts.push(`${plan.counts.rails} trilho(s)`);
    if (plan.counts.cables) parts.push(`${plan.counts.cables} cabo(s)`);
    if (plan.counts.floors) parts.push(`${plan.counts.floors} piso(s)`);
    setDemolishInfo({
      total: plan.total,
      text: parts.join(" · ") || "nada aqui",
      refund: s.creative ? "sem reembolso no criativo" : plan.total ? `reembolso ${costText(plan.refund)}` : "",
      protectedCount: plan.protectedBuildingIds.length,
    });
  }

  const addDemolishTrailCell = (x: number, y: number) => {
    const trail = demolishTrailRef.current;
    const last = trail[trail.length - 1];
    if (!last) {
      trail.push({ x, y });
      return;
    }
    // interpolate so a fast sweep never skips cells in the line
    let cx = last.x;
    let cy = last.y;
    let guard = 0;
    while ((cx !== x || cy !== y) && guard++ < 200) {
      if (cx !== x) cx += Math.sign(x - cx);
      else cy += Math.sign(y - cy);
      if (!trail.some((c) => c.x === cx && c.y === cy)) trail.push({ x: cx, y: cy });
    }
  };

  /** Commit the demolish trail as one undoable batch. A direct tap
   *  (includeLarge) may take a 2x2 building; a drag sweep protects it. */
  const commitDemolishTrail = (includeLarge: boolean) => {
    const s = gameRef.current;
    const plan = planDemolish(s, demolishTrailRef.current, includeLarge, !includeLarge);
    demolishTrailRef.current = [];
    demolishPlanRef.current = null;
    setDemolishInfo(null);
    tracingRef.current = false;
    if (!plan.total) {
      if (plan.protectedBuildingIds.length) {
        showToast("Máquina grande protegida no arrasto — toque direto nela para demolir.");
      }
      refreshGhost();
      return;
    }
    const before = snapshotUndo();
    applyDemolishPlan(s, plan);
    finishUndo(`demolição de ${plan.total} peça(s)`, before);
    if (selectedRef.current !== null && plan.buildingIds.includes(selectedRef.current)) setSelected(null);
    setSelectedBelt((cur) => (cur && plan.beltKeys.includes(`${cur.x},${cur.y},${cur.elev === true ? 1 : 0}`) ? null : cur));
    gameAudio.demolish();
    if (plan.protectedBuildingIds.length) {
      showToast("Demolido ✓ · máquina grande protegida ficou de pé (toque direto nela para apagar).");
    }
    refreshGhost();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  // ---- Mover construção: lift a building and drop it elsewhere, free,
  // with everything inside. It stays standing at its origin until the
  // drop commits, so cancel/Esc/right-click always restores it intact.
  const pickUpBuilding = (b: Building) => {
    relocateRef.current = { id: b.id };
    cursorRef.current = { x: b.x, y: b.y };
    setPendingPlacement({ x: b.x, y: b.y });
    setDir(b.dir);
    setSelected(null);
    setSelectedBelt(null);
    setRelocateInfo({ label: BUILDING_LABEL[b.kind], kind: b.kind });
    gameAudio.select();
    refreshGhost();
    setUiTick((v) => v + 1);
  };

  /** Drop the lifted building with its anchor at (x, y). Invalid spots
   *  refuse and keep it lifted; dropping on its own cell just puts it
   *  back (applying any rotation). Returns true when it landed. */
  const dropBuilding = (x: number, y: number): boolean => {
    const s = gameRef.current;
    const carried = relocateRef.current
      ? s.buildings.find((b) => b.id === relocateRef.current?.id)
      : undefined;
    if (!carried) {
      relocateRef.current = null;
      setRelocateInfo(null);
      return false;
    }
    if (!canRelocateBuilding(s, carried, x, y)) {
      gameAudio.error();
      const occupant = buildingAt(s, x, y);
      if (carried.kind === "miner" && !oreAt(x, y)) showToast("Mineradora só vai sobre um nó de minério.");
      else if (carried.kind === "extractor" && !canExtractOilAt(x, y)) showToast("Extrator só vai sobre ou na margem de um lago de petróleo (mancha preta).");
      else if (carried.kind === "waterPump" && !canPumpWaterAt(x, y)) showToast(s.worldType === "cave" ? "Bomba só vai na margem ou dentro do rio subterrâneo (azul)." : "Bomba só vai na margem ou dentro de um lago de água (azul).");
      else if (carried.kind === "lavaGenerator" && !canGenerateLavaAt(x, y)) showToast("Gerador de lava só vai na margem ou dentro de uma poça de lava (laranja).");
      else if (occupant && occupant.id !== carried.id) showToast("Lugar ocupado — escolha outro cantinho.");
      else if (beltAt(s, x, y) || beltAt(s, x, y, true) || pipeAt(s, x, y) || pipeAt(s, x, y, true)) showToast("Esteira/cano/elevador no caminho — eles ficam onde estão; escolha outra célula.");
      else if (terrainAt(x, y) === "tree") showToast("Árvore no caminho.");
      else if (terrainAt(x, y) === "lava") showToast("Poça de lava: só o gerador de lava, na margem ou dentro dela.");
      else if (terrainAt(x, y) === "caveRock") showToast("Parede de pedra: nada constrói aí — contorne a rocha.");
      else if (terrainAt(x, y) === "water") showToast(s.worldType === "cave" ? "No rio subterrâneo só bomba e gerador a água." : "No lago só bomba e gerador a água.");
      else if (terrainAt(x, y) === "oilLake") showToast("Lago de petróleo: só extrator e gerador a óleo.");
      else if (oreAt(x, y)) showToast("Nó de minério: só mineradora.");
      else if (isOilAt(x, y)) showToast("Poço de petróleo: só extrator e gerador a óleo.");
      else if (isWaterWellAt(x, y)) showToast("Poço de água: só bomba d'água e gerador a água.");
      else showToast("Não cabe aí — o fantasma vermelho mostra onde não dá.");
      refreshGhost();
      return false;
    }
    const origin = { id: carried.id, x: carried.x, y: carried.y, dir: carried.dir, resource: carried.resource };
    const sameSpot = carried.x === x && carried.y === y;
    const result = relocateBuilding(s, carried.id, x, y, dirRef.current);
    relocateRef.current = null;
    relocatePressRef.current = null;
    setRelocateInfo(null);
    setPendingPlacement(null);
    if (!result.ok) {
      refreshGhost();
      return false;
    }
    if (!sameSpot) {
      pushUndo({
        label: `mover: ${BUILDING_LABEL[carried.kind]}`,
        addedBuildingIds: [],
        removedBuildings: [],
        modifiedBuildings: [],
        addedBeltKeys: [],
        removedBelts: [],
        modifiedBelts: [],
        addedPipeKeys: [],
        removedPipes: [],
        addedCableIds: [],
        removedCables: cloneJson(result.removedCables),
        addedFloors: [],
        removedFloors: [],
        floorTilesBefore: {},
        addedRailKeys: [],
        removedRails: [],
        removedItems: [],
        inventoryDelta: result.refund,
        movedBuilding: origin,
      });
      if (result.removedCables.length) {
        showToast(s.creative
          ? "Movido ✓ · cabo(s) desligado(s) — ligue de novo no lugar novo."
          : `Movido ✓ · cabo(s) desligado(s), fio de volta ao estoque (${costText(result.refund)}).`);
      }
    }
    gameAudio.place();
    flashCells([{ x, y }]);
    refreshGhost();
    saveSoon();
    setUiTick((v) => v + 1);
    return true;
  };

  /** Mover tap/confirm on a cell: lift what is there, or drop the lifted
   *  building with its anchor on that cell. */
  const relocateTapCell = (x: number, y: number) => {
    const s = gameRef.current;
    if (relocateRef.current) {
      dropBuilding(x, y);
      return;
    }
    const b = buildingAt(s, x, y);
    if (b) {
      cursorRef.current = { x: b.x, y: b.y };
      pickUpBuilding(b);
      return;
    }
    gameAudio.error();
    if (beltAt(s, x, y) || beltAt(s, x, y, true) || pipeAt(s, x, y) || pipeAt(s, x, y, true)) {
      showToast("Esteira, cano e elevador não movem — demola e refaz (reembolso total). Toque numa máquina ou baú.");
    } else {
      showToast("Toque numa máquina, baú, silo, tanque, gerador ou poste para mover.");
    }
  };

  // ---- confirm-the-area: ONLY for moving an already-placed building ----
  // New construction lands directly on release/tap, exactly on the ghost
  // cells. Moving is the one case that still locks the chosen drop area
  // (gold frame) and waits for the big ✓ Soltar aqui button (or Enter /
  // D-pad centre / a second click on the same area), so a building that
  // already exists — with everything inside it — never jumps to a cell
  // the finger happened to lift on.
  const armPendingPlacement = (x: number, y: number) => {
    cursorRef.current = { x, y };
    if (toolRef.current === "blueprintPaste") bpHoverRef.current = { x, y };
    setPendingPlacement({ x, y });
    refreshGhost();
    setUiTick((v) => v + 1);
  };

  /** ✓ Soltar aqui button: drop the lifted building on the locked area,
   *  exactly as shown. (New construction never reaches this.) */
  const confirmPendingPlacement = () => {
    const pending = pendingRef.current;
    if (!pending) return;
    gameAudio.unlock();
    if (toolRef.current !== "relocate") {
      setPendingPlacement(null);
      return;
    }
    const done = dropBuilding(pending.x, pending.y);
    if (done) {
      setPendingPlacement(null);
      refreshGhost();
    }
    // invalid area: stay locked so the player just drags to a better spot
    setUiTick((v) => v + 1);
  };

  /** ✕ button beside ✓ Soltar aqui: the lifted building goes back to
   *  its origin, intact. */
  const cancelPendingPlacement = () => {
    if (toolRef.current === "relocate" && relocateRef.current) {
      cancelRelocate();
      return;
    }
    setPendingPlacement(null);
    gameAudio.select();
    refreshGhost();
    setUiTick((v) => v + 1);
  };

  // ---- long-press options (Mover / Girar / Deletar) ----
  /** Open the small options tab anchored at a screen point in the map. */
  const openOptions = (b: Building, sx: number, sy: number) => {
    setSelected(null);
    setSelectedBelt(null);
    setOptionsFor({ id: b.id, sx, sy });
    gameAudio.select();
    try { navigator.vibrate?.(15); } catch { /* no haptics here */ }
    setUiTick((v) => v + 1);
  };

  // Keyboard shortcut (O): same options popover for the building under the
  // D-pad cursor, anchored at its screen position.
  const openOptionsAtCursor = () => {
    if (toolRef.current !== "move") return;
    const cursor = cursorRef.current;
    if (!cursor) return;
    const s = gameRef.current;
    const b = s.buildings.find(
      (o) =>
        cursor.x >= o.x && cursor.x < o.x + buildingSize(o.kind) &&
        cursor.y >= o.y && cursor.y < o.y + buildingSize(o.kind),
    );
    if (!b) return;
    const { w, h } = sizeRef.current;
    const cell = s.camera.cell;
    openOptions(
      b,
      (b.x + buildingSize(b.kind) / 2 - s.camera.x) * cell + w / 2,
      (b.y + buildingSize(b.kind) / 2 - s.camera.y) * cell + h / 2,
    );
  };

  const optionsMove = (b: Building) => {
    setOptionsFor(null);
    setCategory("edit");
    setTool("relocate");
    cursorRef.current = { x: b.x, y: b.y };
    pickUpBuilding(b);
  };

  const optionsRotate = (b: Building) => {
    b.dir = ((b.dir + 1) % 4) as Dir;
    gameAudio.select();
    flashCells([{ x: b.x, y: b.y }]);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Delete from the options tab: exactly the demolish care — full
      refund (building, upgrade, stored contents, attached cables) and
      the ↩ undo button reverses it. */
  const optionsDelete = (b: Building) => {
    const s = gameRef.current;
    const plan = planDemolish(s, [{ x: b.x, y: b.y }], true);
    setOptionsFor(null);
    if (!plan.total) return;
    const before = snapshotUndo();
    applyDemolishPlan(s, plan);
    finishUndo(`demolição: ${BUILDING_LABEL[b.kind]}`, before);
    if (selectedRef.current === b.id) setSelected(null);
    gameAudio.demolish();
    showToast(s.creative
      ? `🗑 ${BUILDING_LABEL[b.kind]} · ↩ desfazer volta`
      : `🗑 ${BUILDING_LABEL[b.kind]} · reembolso ${costText(plan.refund)} · ↩ desfazer volta`);
    refreshGhost();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Cable tool: connect two node buildings (poste/gerador/acumulador). */
  const tryCableTo = (targetId: number): boolean => {
    const s = gameRef.current;
    const fromId = cableStartRef.current;
    if (fromId === null || fromId === targetId) return false;
    const before = snapshotUndo();
    const result = createCable(s, fromId, targetId);
    if (!result.ok) {
      gameAudio.error();
      showToast(result.reason);
      return false;
    }
    cableStartRef.current = null;
    finishUndo("ligação de cabo", before);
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
        showToast("Comece o cabo num poste, gerador, painel solar ou bateria (círculos dourados).");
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
    const bridge = toolRef.current === "beltBridge";
    const traceable = (cx: number, cy: number) =>
      bridge ? canPlaceBeltBridge(s, cx, cy) || Boolean(beltAt(s, cx, cy, true)) : canPlaceBelt(s, cx, cy);
    beltEndRef.current = { x, y };
    const path = beltPathRef.current;
    const lastCell = path[path.length - 1];
    if (!lastCell) {
      if (traceable(x, y)) { path.push({ x, y }); gameAudio.beltCell(); }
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
      if (traceable(cx, cy)) { path.push({ x: cx, y: cy }); gameAudio.beltCell(); }
      else break;
    }
  };

  const commitBelts = () => {
    const s = gameRef.current;
    const bridge = toolRef.current === "beltBridge";
    const tier = (toolRef.current === "belt4" ? 4 : toolRef.current === "belt3" ? 3 : toolRef.current === "belt2" ? 2 : 1) as 1 | 2 | 3 | 4;
    const belts = aimSingleBelt(s, pathToBelts(beltPathRef.current, dirRef.current, beltEndRef.current, tier, bridge));
    const anchor = belts[belts.length - 1];
    beltPathRef.current = [];
    beltEndRef.current = null;
    if (!belts.length) return;
    if (anchor) lastBeltAnchorRef.current = { x: anchor.x, y: anchor.y };
    const before = snapshotUndo();
    let placed = 0;
    let upgraded = 0;
    let skipped = 0;
    const doneCells: Array<{ x: number; y: number }> = [];
    for (const nb of belts) {
      const existing = beltAt(s, nb.x, nb.y, bridge);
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
      if (bridge && !canPlaceBeltBridge(s, nb.x, nb.y)) continue;
      const cost = bridge ? BELT_BRIDGE_COST : BELT_COST[tier];
      if (canAfford(s, cost)) {
        payCost(s, cost);
        s.belts.push(nb);
        placed += 1;
        doneCells.push({ x: nb.x, y: nb.y });
      } else skipped += 1;
    }
    if (placed || upgraded) { gameAudio.place(); flashCells(doneCells); }
    finishUndo(bridge ? `elevador de carga (${placed})` : `esteiras (${placed + upgraded})`, before);
    if (skipped > 0) {
      gameAudio.error();
      showToast(`Faltaram itens p/ ${skipped} ${bridge ? "célula(s) do elevador" : "esteira(s)"}.`);
    }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  // pipe and rail share the drag-trace gesture (one path at a time)
  const pipeDragTo = (x: number, y: number) => {
    const s = gameRef.current;
    const rail = toolRef.current === "rail";
    const bridge = toolRef.current === "pipeBridge";
    const canPlace = rail ? canPlaceRail : bridge ? canPlacePipeBridge : canPlacePipe;
    const exists = rail ? railAt : (st: GameState, ex: number, ey: number) => pipeAt(st, ex, ey, bridge);
    const path = pipePathRef.current;
    const lastCell = path[path.length - 1];
    if (!lastCell) {
      if ((canPlace(s, x, y) && !exists(s, x, y)) || exists(s, x, y)) { path.push({ x, y }); gameAudio.beltCell(); }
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
      if (canPlace(s, cx, cy) && !exists(s, cx, cy)) { path.push({ x: cx, y: cy }); gameAudio.beltCell(); }
      else if (exists(s, cx, cy)) { path.push({ x: cx, y: cy }); } // pass through existing pipe/rail
      else break;
    }
  };

  const commitPipes = () => {
    const s = gameRef.current;
    const rail = toolRef.current === "rail";
    const bridge = toolRef.current === "pipeBridge";
    const bridgeCells = bridge ? pathToPipeBridge(pipePathRef.current, dirRef.current) : [];
    const cells = [...pipePathRef.current];
    pipePathRef.current = [];
    const anchor = cells[cells.length - 1];
    if (anchor) lastPipeAnchorRef.current = { ...anchor };
    const before = snapshotUndo();
    let placed = 0;
    let skipped = 0;
    const doneCells: Array<{ x: number; y: number }> = [];
    for (const c of cells) {
      if (bridge) {
        const dir = bridgeCells.find((b) => b.x === c.x && b.y === c.y)?.dir ?? dirRef.current;
        const existingDeck = pipeAt(s, c.x, c.y, true);
        if (existingDeck) { existingDeck.dir = dir; continue; } // re-aim free, fluid kept
        if (!canPlacePipeBridge(s, c.x, c.y)) continue;
        if (canAfford(s, PIPE_BRIDGE_COST)) {
          payCost(s, PIPE_BRIDGE_COST);
          s.pipes.push({ x: c.x, y: c.y, oil: 0, fluid: null, elev: true, dir });
          placed += 1;
          doneCells.push(c);
        } else skipped += 1;
        continue;
      }
      if (rail ? railAt(s, c.x, c.y) : pipeAt(s, c.x, c.y)) continue;
      if (!(rail ? canPlaceRail(s, c.x, c.y) : canPlacePipe(s, c.x, c.y))) continue;
      const cost = rail ? RAIL_COST : PIPE_COST;
      if (canAfford(s, cost)) {
        payCost(s, cost);
        if (rail) s.rails.push({ x: c.x, y: c.y });
        else s.pipes.push({ x: c.x, y: c.y, oil: 0, fluid: null });
        placed += 1;
        doneCells.push(c);
      } else skipped += 1;
    }
    if (placed) { gameAudio.place(); flashCells(doneCells); }
    if (rail && placed && dedupeTrains(s) > 0) {
      showToast("🚂 As linhas se juntaram: ficou um trem só nesta linha (o outro foi devolvido ao estoque, com a carga).");
    }
    finishUndo(rail ? `trilhos (${placed})` : bridge ? `elevador de cano (${placed})` : `canos (${placed})`, before);
    if (skipped > 0) { gameAudio.error(); showToast(`Faltaram itens p/ ${skipped} ${rail ? "trilho(s)" : bridge ? "célula(s) do elevador" : "cano(s)"}.`); }
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Paint/repaint/remove one floor cell with the selected floor tool.
   *  Repainting charges only the difference (refunding when cheaper);
   *  removing refunds in full and never touches what stands above. */
  const paintFloor = (x: number, y: number) => {
    const s = gameRef.current;
    const t = toolRef.current;
    if (!isFloorTool(t)) return;
    if (toolLock(s, t)) return;
    if (t === "floorRemove") {
      const kind = floorKindAt(s, x, y);
      if (!kind) return;
      beginUndoBatch("remover piso");
      const refund = removeFloorAt(s, x, y);
      if (refund && !s.creative) grantItems(s, refund);
      gameAudio.beltCell();
      saveSoon();
      setUiTick((v) => v + 1);
      return;
    }
    const kind = FLOOR_TOOL_KIND[t] ?? "concrete";
    const delta = floorPaintDelta(s, x, y, kind);
    if (!delta) return;
    const due: Cost = {};
    const back: Cost = {};
    for (const [item, v] of Object.entries(delta)) {
      if ((v ?? 0) > 0) due[item as ItemId] = v;
      else if ((v ?? 0) < 0) back[item as ItemId] = -(v ?? 0);
    }
    if (!canAfford(s, due)) return;
    beginUndoBatch(`piso: ${TOOL_META[t]?.short ?? "piso"}`);
    payCost(s, due);
    if (Object.keys(back).length) grantItems(s, back);
    applyFloorPaint(s, x, y, kind);
    gameAudio.beltCell();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** Mapa próprio: pinta/apaga terreno do pincel. Células com máquina,
   *  esteira, cano ou trilho são puladas — pintar nunca quebra o que já
   *  está construído. A borracha devolve a célula ao mapa gerado. */
  const paintTerrain = (x: number, y: number) => {
    const s = gameRef.current;
    if (s.worldType !== "custom") return;
    const { terrain, size } = brushRef.current;
    const half = Math.floor(size / 2);
    if (!s.customTerrain) s.customTerrain = {};
    beginUndoBatch("pintar mapa");
    let changed = false;
    for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
      const cx = x + dx, cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= worldWidthFor(s.worldType) || cy >= worldHeightFor(s.worldType)) continue;
      if (buildingAt(s, cx, cy) || beltAt(s, cx, cy) || beltAt(s, cx, cy, true) ||
          pipeAt(s, cx, cy) || pipeAt(s, cx, cy, true) || railAt(s, cx, cy)) continue;
      const key = `${cx},${cy}`;
      if (terrain === null) {
        if (key in s.customTerrain) { delete s.customTerrain[key]; changed = true; }
      } else if (s.customTerrain[key] !== terrain) {
        s.customTerrain[key] = terrain; changed = true;
      }
    }
    if (!changed) return;
    s.customTerrainVersion = (s.customTerrainVersion ?? 0) + 1;
    setActiveWorld(s);
    gameAudio.beltCell();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  /** One wall/fence cell in a drag line. Occupied cells — machine,
   *  belt, pipe, rail, deck — are skipped as a deliberate passage: the
   *  existing logistics is never erased or blocked retroactively, and
   *  the line simply continues on the other side. */
  const paintLineDecorCell = (x: number, y: number) => {
    const s = gameRef.current;
    const t = toolRef.current;
    if (!isLineDecorTool(t) || !isBuildingTool(t)) return;
    if (toolLock(s, t)) return;
    if (buildingAt(s, x, y) || beltAt(s, x, y) || beltAt(s, x, y, true) ||
        pipeAt(s, x, y) || pipeAt(s, x, y, true) || railAt(s, x, y)) return;
    if (!canPlaceBuilding(s, t, x, y)) return;
    const cost = buildCostFor(s.worldType, t);
    if (!canAfford(s, cost)) return;
    beginUndoBatch(t === "wall" ? "parede em linha" : "cerca em linha");
    payCost(s, cost);
    s.buildings.push(makeBuilding(s.nextId++, t, x, y, 0));
    gameAudio.beltCell();
    saveSoon();
    setUiTick((v) => v + 1);
  };
  const paintLineDecorTo = (x: number, y: number) => {
    const last = lineDecorLastRef.current;
    if (!last) {
      lineDecorLastRef.current = { x, y };
      paintLineDecorCell(x, y);
      return;
    }
    let cx = last.x;
    let cy = last.y;
    let guard = 0;
    while ((cx !== x || cy !== y) && guard++ < 240) {
      if (cx !== x) cx += Math.sign(x - cx);
      else cy += Math.sign(y - cy);
      paintLineDecorCell(cx, cy);
    }
    lineDecorLastRef.current = { x, y };
  };

  const tryPasteBlueprint = (x: number, y: number): boolean => {
    const s = gameRef.current;
    const bp = s.blueprints.find((b) => b.id === selectedBpRef.current);
    if (!bp) {
      showToast("Escolha um blueprint na aba Editar.");
      setOverlay("blueprints");
      return false;
    }
    const check = canPasteBlueprint(s, bp, x, y, bpRotRef.current);
    if (!check.ok) {
      gameAudio.error();
      showToast(check.reason);
      return false;
    }
    const placedBp = rotateBlueprint(bp, bpRotRef.current);
    const before = snapshotUndo();
    pasteBlueprint(s, bp, x, y, bpRotRef.current);
    finishUndo(`blueprint “${bp.name}”`, before);
    gameAudio.paste();
    flashCells([
      ...placedBp.buildings.map((b) => ({ x: x + b.dx, y: y + b.dy })),
      ...placedBp.belts.map((b) => ({ x: x + b.dx, y: y + b.dy })),
    ]);
    saveSoon();
    setUiTick((v) => v + 1);
    return true;
  };

  /** Copy recipe/adjustments from a machine; the next tap on a sibling
   *  of the same kind applies them (banner stays for more siblings). */
  const startCopyConfig = (b: Building) => {
    setTool("move");
    setSelected(null);
    setOptionsFor(null);
    setCopiedConfig(copyMachineConfig(b));
    gameAudio.select();
    setUiTick((v) => v + 1);
  };

  /** Fly the camera to a building, select it and flash its cell. */
  const goToBuilding = (b: Building) => {
    const s = gameRef.current;
    const c = buildingCenter(b);
    cameraTargetRef.current = { x: c.x, y: c.y };
    if (s.camera.cell < 18) s.camera.cell = 28;
    cursorRef.current = { x: b.x, y: b.y };
    setSelected(b.id);
    flashCells([{ x: b.x, y: b.y }]);
    gameAudio.select();
    setUiTick((v) => v + 1);
  };

  /** Tap on the bottleneck chip: cycle through stuck machines. */
  const goToNextBottleneck = () => {
    const s = gameRef.current;
    const stuck = bottlenecks(s);
    if (!stuck.length) return;
    bottleneckCycleRef.current = (bottleneckCycleRef.current + 1) % stuck.length;
    const hit = stuck[bottleneckCycleRef.current]!;
    const b = s.buildings.find((o) => o.id === hit.buildingId);
    if (!b) return;
    goToBuilding(b);
    showToast(`⚠ ${BUILDING_LABEL[b.kind]}: ${hit.state} (${bottleneckCycleRef.current + 1}/${stuck.length})`);
  };

  /** Inspect a cell like a tap in Mover mode (panel or node toast). */
  function inspectCell(x: number, y: number) {
    const s = gameRef.current;
    const b = buildingAt(s, x, y);
    if (b && copiedConfigRef.current) {
      const res = applyMachineConfig(s, b, copiedConfigRef.current);
      if (!res.ok) {
        gameAudio.error();
        showToast(res.reason);
        return;
      }
      setSelected(b.id);
      flashCells([{ x: b.x, y: b.y }]);
      gameAudio.paste();
      saveSoon();
      setUiTick((v) => v + 1);
      return;
    }
    if (b) setSelected(b.id);
    else if (beltAt(s, x, y, true)) {
      setSelected(null);
      setSelectedBelt({ x, y, elev: true });
    } else if (beltAt(s, x, y)) {
      setSelected(null);
      setSelectedBelt({ x, y });
    } else {
      setSelected(null);
      setSelectedBelt(null);
      const ore = oreAt(x, y);
      if (ore) {
        const gate = mineGate(ore);
        showToast(`${ITEM_LABEL[ore]} · ${nodeGradeLabel(x, y)}${gate && !hasResearch(s, gate) ? ` · 🔒 ${researchDefFor(s.worldType, gate)?.name}` : ""}`);
      } else if (terrainAt(x, y) === "oilLake") showToast(`Lago de petróleo · ${nodeGradeLabel(x, y)} · extrator na margem ou dentro`);
      else if (terrainAt(x, y) === "lava") showToast("Poça de lava · gerador de lava na margem ou dentro · aquece as máquinas perto");
      else if (terrainAt(x, y) === "caveRock") showToast("Parede de pedra das Cavernas");
      else if (terrainAt(x, y) === "moonRock") showToast("Rocha lunar · nada constrói aí");
      else if (terrainAt(x, y) === "ocean") showToast("Oceano · porto e gerador de maré na margem ou dentro · barcos navegam aqui");
      else if (terrainAt(x, y) === "moonGround") showToast("Chão lunar · poeira e crateras");
      else if (terrainAt(x, y) === "beachSand") showToast("Areia da praia · porto na margem do oceano");
      else if (terrainAt(x, y) === "water") showToast(s.worldType === "cave" ? "Rio subterrâneo · bomba e gerador a água na margem ou dentro" : `Lago de água · ${nodeGradeLabel(x, y)} · bomba na margem ou dentro`);
      else if (isOilAt(x, y)) showToast(`Poço de petróleo · ${nodeGradeLabel(x, y)}`);
      else if (isWaterWellAt(x, y)) showToast(`Poço de água · ${nodeGradeLabel(x, y)}`);
      else {
        const deckPipe = pipeAt(s, x, y, true);
        const pp = deckPipe ?? pipeAt(s, x, y);
        if (!pp && railAt(s, x, y)) showToast("Trilho da ferrovia — o trem passa por aqui entre as estações.");
        const cable = cableAtCell(s, x, y);
        if (pp) showToast(`${deckPipe ? "Cano elevado" : "Cano"} ${pp.fluid === "water" ? `com água (${pp.oil.toFixed(1)})` : pp.fluid === "oil" ? `com petróleo (${pp.oil.toFixed(1)})` : "vazio"}${deckPipe ? " · cruza por cima sem misturar" : ""}`);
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
        x: Math.min(worldWidthFor(s.worldType) - 1, Math.max(0, Math.floor(s.camera.x))),
        y: Math.min(worldHeightFor(s.worldType) - 1, Math.max(0, Math.floor(s.camera.y))),
      };
    }
    const t = toolRef.current;
    for (let i = 0; i < steps; i++) {
      const cur: { x: number; y: number } = cursorRef.current;
      const nx = Math.min(worldWidthFor(s.worldType) - 1, Math.max(0, cur.x + dx));
      const ny = Math.min(worldHeightFor(s.worldType) - 1, Math.max(0, cur.y + dy));
      if (nx === cur.x && ny === cur.y) break;
      cursorRef.current = { x: nx, y: ny };
      if (tracingRef.current) {
        if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "beltBridge") beltDragTo(nx, ny);
        else if (t === "pipe" || t === "pipeBridge" || t === "rail") pipeDragTo(nx, ny);
        else if (isFloorTool(t)) paintFloor(nx, ny);
        else if (t === "terrainBrush") paintTerrain(nx, ny);
        else if (isLineDecorTool(t)) paintLineDecorTo(nx, ny);
        else if (t === "demolish") {
          addDemolishTrailCell(nx, ny);
          updateDemolishPreview(demolishTrailRef.current.length <= 1);
        }
      }
      if (t === "blueprintSelect" && selectionRef.current) {
        selectionRef.current.x1 = nx;
        selectionRef.current.y1 = ny;
      }
      if (t === "blueprintPaste") bpHoverRef.current = { x: nx, y: ny };
    }
    gameAudio.cursor();
    refreshGhost();
    // positioning a lifted building with the D-pad/arrows locks the drop
    // area as it moves, so ✓ Soltar aqui always drops exactly on the
    // ghost; new construction just follows the cursor and lands on A/Enter
    if (t === "relocate" && relocateRef.current && cursorRef.current) {
      armPendingPlacement(cursorRef.current.x, cursorRef.current.y);
    }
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
      cameraTargetRef.current = { x: clamp(tx, 0, worldWidthFor(s.worldType)), y: clamp(ty, 0, worldHeightFor(s.worldType)) };
    }
    setUiTick((v) => v + 1);
  }

  /** D-pad centre / Enter: place, start/finish a belt or pipe trace,
   *  paint, demolish, paste, or inspect — depending on the tool. */
  function confirmCursor() {
    const s = gameRef.current;
    if (!cursorRef.current) {
      cursorRef.current = {
        x: Math.min(worldWidthFor(s.worldType) - 1, Math.max(0, Math.floor(s.camera.x))),
        y: Math.min(worldHeightFor(s.worldType) - 1, Math.max(0, Math.floor(s.camera.y))),
      };
    }
    const { x, y } = cursorRef.current;
    const t = toolRef.current;
    gameAudio.unlock();
    if (pendingRef.current && t === "relocate" && relocateRef.current) {
      confirmPendingPlacement();
      return;
    }
    if (overviewRef.current && t !== "move") {
      // numbers overview: the scene is not rendered, so nothing builds
      // blind — zoom back in to construct (the ✓ Soltar aqui button
      // above still drops a lifted building on its locked area)
      gameAudio.error();
      showToast("Visão de números: aproxime o zoom para construir.");
      return;
    }
    if (t === "move") {
      inspectCell(x, y);
      gameAudio.select();
    } else if (t === "cable") {
      cableTapCell(x, y);
    } else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "beltBridge") {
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
    } else if (t === "pipe" || t === "pipeBridge" || t === "rail") {
      if (!tracingRef.current) {
        tracingRef.current = true;
        pipePathRef.current = [];
        pipeDragTo(x, y);
        gameAudio.select();
        showToast(t === "rail" ? "Traçando trilho: D-pad anda, ✓ constrói." : t === "pipeBridge" ? "Traçando elevador de cano: D-pad anda, ✓ constrói." : "Traçando cano: D-pad anda, ✓ constrói.");
      } else {
        tracingRef.current = false;
        commitPipes();
      }
    } else if (isFloorTool(t) || isLineDecorTool(t) || t === "terrainBrush") {
      tracingRef.current = !tracingRef.current;
      if (tracingRef.current) {
        if (isLineDecorTool(t)) { lineDecorLastRef.current = null; paintLineDecorTo(x, y); }
        else if (t === "terrainBrush") paintTerrain(x, y);
        else paintFloor(x, y);
      } else {
        lineDecorLastRef.current = null;
        endUndoBatch();
      }
      gameAudio.select();
    } else if (t === "demolish") {
      if (!tracingRef.current) {
        tracingRef.current = true;
        demolishTrailRef.current = [{ x, y }];
        updateDemolishPreview(true);
        gameAudio.select();
        showToast("Demolindo: ande com o D-pad pintando a prévia, ✓ apaga. Esc cancela.");
      } else {
        commitDemolishTrail(demolishTrailRef.current.length <= 1);
      }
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
    } else if (t === "relocate") {
      relocateTapCell(x, y);
    } else {
      placeBuilding(x, y);
    }
    refreshGhost();
    setUiTick((v) => v + 1);
  }

  /** Hold ✓ (D-pad) or Enter in Câmera mode: opens the options tab for
   *  the building under the cursor; a short press confirms as usual.
   *  In build tools confirm stays immediate, exactly as before. */
  const holdConfirmStart = () => {
    if (toolRef.current !== "move" || holdConfirmRef.current) {
      confirmCursor();
      return;
    }
    const timer = window.setTimeout(() => {
      if (!holdConfirmRef.current) return;
      holdConfirmRef.current.fired = true;
      const s = gameRef.current;
      const cur = cursorRef.current;
      const b = cur ? buildingAt(s, cur.x, cur.y) : undefined;
      if (b) {
        const { w, h } = sizeRef.current;
        const size = buildingSize(b.kind);
        const p = worldToScreen(s, w, h, b.x + size / 2, b.y);
        openOptions(b, p.x, p.y);
      } else {
        confirmCursor();
      }
    }, LONG_PRESS_MS);
    holdConfirmRef.current = { timer, fired: false };
  };
  const holdConfirmEnd = () => {
    const hold = holdConfirmRef.current;
    if (!hold) return;
    holdConfirmRef.current = null;
    window.clearTimeout(hold.timer);
    if (!hold.fired) confirmCursor();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    gameAudio.unlock();
    // right-click cancels the trace/tool instead of placing anything
    if (e.button === 2) {
      e.preventDefault();
      cancelCurrentAction();
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, {
      x: sx, y: sy, startX: sx, startY: sy, moved: false,
      pointerType: e.pointerType, button: e.button, lastCell: null,
    });
    if (optionsRef.current) {
      // tap outside closes the options tab and does nothing else
      setOptionsFor(null);
      const track = pointersRef.current.get(e.pointerId);
      if (track) track.swallow = true;
      gameAudio.select();
      return;
    }
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const a = pts[0]; const b = pts[1];
      if (a && b) pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cell: gameRef.current.camera.cell };
      beltPathRef.current = [];
      pipePathRef.current = [];
      selectionRef.current = null;
      aimingRef.current = null;
      if (pendingRef.current) {
        cursorRef.current = { ...pendingRef.current };
        if (toolRef.current === "blueprintPaste") bpHoverRef.current = { ...pendingRef.current };
        refreshGhost();
      }
      demolishTrailRef.current = [];
      demolishPlanRef.current = null;
      setDemolishInfo(null);
      lineDecorLastRef.current = null;
      relocatePressRef.current = null;
      if (longPressRef.current) {
        window.clearTimeout(longPressRef.current.timer);
        longPressRef.current = null;
      }
      endUndoBatch();
      return;
    }
    const t = toolRef.current;
    if (overviewRef.current && t !== "move") {
      const track = pointersRef.current.get(e.pointerId);
      if (track) track.swallow = true;
      gameAudio.error();
      showToast("Visão de números: aproxime o zoom para construir.");
      return;
    }
    if (t === "move") {
      // hold on a building (finger or mouse) opens Mover/Girar/Deletar;
      // a short tap still inspects, dragging still pans the camera
      // (no long-press in the numbers overview: markers are too small
      // to aim options at — tap still inspects, pan/zoom still work)
      const cell = cellAt(sx, sy);
      const b = buildingAt(gameRef.current, cell.x, cell.y);
      if (b && !overviewRef.current) {
        const pointerId = e.pointerId;
        const timer = window.setTimeout(() => {
          longPressRef.current = null;
          const track = pointersRef.current.get(pointerId);
          if (!track || track.moved) return;
          if (!gameRef.current.buildings.some((o) => o.id === b.id)) return;
          track.longPressed = true;
          openOptions(b, sx, sy);
        }, LONG_PRESS_MS);
        longPressRef.current = { pointerId, timer };
      }
    }
    const touchAim = e.pointerType === "touch" && ((isBuildingTool(t) && !isLineDecorTool(t)) || t === "blueprintPaste" || t === "relocate");
    if (touchAim) {
      if (t === "relocate" && !relocateRef.current) {
        // finger down on a building lifts it; dragging aims the ghost
        // on the exact cell under the fingertip, release locks that
        // area for ✓ Soltar aqui (a plain tap just lifts)
        const cell = cellAt(sx, sy);
        const b = buildingAt(gameRef.current, cell.x, cell.y);
        if (!b) {
          relocateTapCell(cell.x, cell.y); // explains what can move
          return;
        }
        pickUpBuilding(b);
        relocatePressRef.current = { pointerId: e.pointerId, pickedUp: true };
      } else if (t === "relocate") {
        relocatePressRef.current = { pointerId: e.pointerId, pickedUp: false };
      }
      // finger aims the ghost on the exact cell it touches; release
      // places new construction directly there, no confirmation
      // (Mover locks the area for ✓ Soltar aqui instead)
      aimingRef.current = e.pointerId;
      if (!(t === "relocate" && relocatePressRef.current?.pickedUp)) {
        updateGhost(sx, sy);
      }
      gameAudio.select();
      return;
    }
    updateGhost(sx, sy);
    const { x, y } = cellAt(sx, sy);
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
    else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "beltBridge") {
      beltPathRef.current = [];
      const anchor = e.shiftKey ? lastBeltAnchorRef.current : null;
      if (anchor && (anchor.x !== x || anchor.y !== y)) {
        // Shift+click: straight L extension from the last belt end
        beltDragTo(anchor.x, anchor.y);
        beltDragTo(x, y);
      } else beltDragTo(x, y);
    }
    else if (t === "pipe" || t === "pipeBridge" || t === "rail") {
      pipePathRef.current = [];
      const anchor = e.shiftKey ? lastPipeAnchorRef.current : null;
      if (anchor && (anchor.x !== x || anchor.y !== y)) {
        pipeDragTo(anchor.x, anchor.y);
        pipeDragTo(x, y);
      } else pipeDragTo(x, y);
    }
    else if (isFloorTool(t)) paintFloor(x, y);
    else if (t === "terrainBrush") paintTerrain(x, y);
    else if (isLineDecorTool(t)) { lineDecorLastRef.current = null; paintLineDecorTo(x, y); }
    else if (t === "demolish") {
      demolishTrailRef.current = [{ x, y }];
      updateDemolishPreview(true);
      gameAudio.select();
    }
    else if (t === "blueprintSelect") selectionRef.current = { x0: x, y0: y, x1: x, y1: y };
    else if (t === "blueprintPaste") { bpHoverRef.current = { x, y }; }
    else if (t === "relocate") {
      // click lifts; while carrying, press/drag only aims — release locks
      // the drop area and ✓ Soltar aqui (or a second click) drops it there
      const wasCarrying = Boolean(relocateRef.current);
      if (!wasCarrying) relocateTapCell(x, y);
      relocatePressRef.current = {
        pointerId: e.pointerId,
        pickedUp: !wasCarrying && Boolean(relocateRef.current),
      };
    }
    // building tools: press/drag aims the ghost; release places directly
    // on the ghost cells — never where the press began
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const track = pointersRef.current.get(e.pointerId);
    if (track?.swallow) return;
    if (track && Math.hypot(sx - track.startX, sy - track.startY) > 7) {
      track.moved = true;
      if (longPressRef.current?.pointerId === e.pointerId) {
        window.clearTimeout(longPressRef.current.timer);
        longPressRef.current = null;
      }
    }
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
    const t = toolRef.current;
    if (aimingRef.current === e.pointerId) {
      updateGhost(sx, sy);
      if (t === "blueprintPaste" && cursorRef.current) bpHoverRef.current = { ...cursorRef.current };
      if (track) { track.x = sx; track.y = sy; }
      return;
    }
    if (!track && pendingRef.current && t === "relocate") {
      return; // drop area locked: hover does not move the ghost away from ✓
    }
    updateGhost(sx, sy);
    if (!track) return;
    const s = gameRef.current;
    // Shift while dragging belts/pipes locks the trace to a straight line
    const straighten = (x: number, y: number, path: Array<{ x: number; y: number }>) => {
      const start = path[0];
      if (!e.shiftKey || !start) return { x, y };
      return Math.abs(x - start.x) >= Math.abs(y - start.y) ? { x, y: start.y } : { x: start.x, y };
    };
    if (t === "move") {
      cameraTargetRef.current = null;
      const dx = sx - track.x;
      const dy = sy - track.y;
      s.camera.x = clamp(s.camera.x - dx / s.camera.cell, 0, worldWidthFor(s.worldType));
      s.camera.y = clamp(s.camera.y - dy / s.camera.cell, 0, worldHeightFor(s.worldType));
    } else if (t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "beltBridge") {
      const cell = cellAt(sx, sy);
      const target = straighten(cell.x, cell.y, beltPathRef.current);
      beltDragTo(target.x, target.y);
    } else if (t === "pipe" || t === "pipeBridge" || t === "rail") {
      const cell = cellAt(sx, sy);
      const target = straighten(cell.x, cell.y, pipePathRef.current);
      pipeDragTo(target.x, target.y);
    } else if (isFloorTool(t) && track.moved) {
      const { x, y } = cellAt(sx, sy);
      paintFloor(x, y);
    } else if (t === "terrainBrush" && track.moved) {
      const { x, y } = cellAt(sx, sy);
      paintTerrain(x, y);
    } else if (isLineDecorTool(t) && track.moved) {
      const { x, y } = cellAt(sx, sy);
      paintLineDecorTo(
        Math.min(worldWidthFor(s.worldType) - 1, Math.max(0, x)),
        Math.min(worldHeightFor(s.worldType) - 1, Math.max(0, y)),
      );
    } else if (t === "demolish" && track.moved) {
      const { x, y } = cellAt(sx, sy);
      addDemolishTrailCell(
        Math.min(worldWidthFor(s.worldType) - 1, Math.max(0, x)),
        Math.min(worldHeightFor(s.worldType) - 1, Math.max(0, y)),
      );
      updateDemolishPreview(false);
    } else if (t === "blueprintSelect" && selectionRef.current) {
      const { x, y } = cellAt(sx, sy);
      selectionRef.current.x1 = clamp(x, 0, worldWidthFor(s.worldType) - 1);
      selectionRef.current.y1 = clamp(y, 0, worldHeightFor(s.worldType) - 1);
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
    if (longPressRef.current?.pointerId === e.pointerId) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
    if (track?.swallow || track?.longPressed) return;
    const t = toolRef.current;
    if (overviewRef.current && t !== "move") {
      // pinch-out release in the numbers overview never builds blind
      aimingRef.current = null;
      return;
    }
    const { x, y } = cellAt(sx, sy);
    if (aimingRef.current === e.pointerId) {
      aimingRef.current = null;
      const press = relocatePressRef.current;
      relocatePressRef.current = null;
      if (t === "relocate" && press?.pickedUp && !track?.moved) {
        // plain tap only lifts: ghost stays on the building, ✓/drag next
        const carried = gameRef.current.buildings.find((b) => b.id === relocateRef.current?.id);
        if (carried) armPendingPlacement(carried.x, carried.y);
        return;
      }
      updateGhost(sx, sy);
      const cur = cursorRef.current;
      if (cur && t === "relocate") {
        // moving: release locks the exact drop area; ✓ Soltar aqui drops
        armPendingPlacement(cur.x, cur.y);
        gameAudio.select();
      } else if (cur && isBuildingTool(t)) {
        // new construction: release places directly on the ghost cells
        placeBuilding(cur.x, cur.y);
      } else if (cur && t === "blueprintPaste") {
        tryPasteBlueprint(cur.x, cur.y);
      }
      refreshGhost();
      return;
    }
    if (t === "relocate" && relocatePressRef.current?.pointerId === e.pointerId) {
      const press = relocatePressRef.current;
      relocatePressRef.current = null;
      if (relocateRef.current && (track?.moved || !press.pickedUp)) {
        updateGhost(sx, sy);
        const cur = cursorRef.current;
        if (cur) {
          // second plain click on the locked area confirms (shortcut);
          // anything else just locks the new area for the ✓ button
          if (!press.pickedUp && !track?.moved && pendingRef.current?.x === cur.x && pendingRef.current?.y === cur.y) {
            confirmPendingPlacement();
          } else {
            armPendingPlacement(cur.x, cur.y);
            gameAudio.select();
          }
        }
      }
      refreshGhost();
      return;
    }
    if (isLineDecorTool(t)) {
      lineDecorLastRef.current = null;
      endUndoBatch();
      refreshGhost();
      return;
    }
    if (isBuildingTool(t) || t === "blueprintPaste") {
      // click or drag-release places directly on the ghost cells the
      // hover/drag was showing — no confirmation step for new builds
      updateGhost(sx, sy);
      const cur = cursorRef.current;
      if (cur && isBuildingTool(t)) placeBuilding(cur.x, cur.y);
      else if (cur) tryPasteBlueprint(cur.x, cur.y);
      refreshGhost();
      return;
    }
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
    else if ((t === "belt" || t === "belt2" || t === "belt3" || t === "belt4" || t === "beltBridge") && beltPathRef.current.length) commitBelts();
    else if ((t === "pipe" || t === "pipeBridge" || t === "rail") && pipePathRef.current.length) commitPipes();
    else if (isFloorTool(t) || t === "terrainBrush" || isLineDecorTool(t)) endUndoBatch();
    else if (t === "demolish" && demolishTrailRef.current.length) {
      // direct tap may take a large machine; a drag sweep protects it
      commitDemolishTrail(!(track?.moved ?? false));
    }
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
    } else if (t === "move" && track && !track.moved) {
      inspectCell(x, y);
    }
    if (t === "move") saveSoon();
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (aimingRef.current === e.pointerId) aimingRef.current = null;
    if (pendingRef.current) {
      cursorRef.current = { ...pendingRef.current };
      if (toolRef.current === "blueprintPaste") bpHoverRef.current = { ...pendingRef.current };
    }
    beltPathRef.current = [];
    pipePathRef.current = [];
    selectionRef.current = null;
    demolishTrailRef.current = [];
    demolishPlanRef.current = null;
    setDemolishInfo(null);
    lineDecorLastRef.current = null;
    relocatePressRef.current = null;
    if (longPressRef.current?.pointerId === e.pointerId) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
    endUndoBatch();
    refreshGhost();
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
    s.camera.x = clamp(s.camera.x + (before.x - after.x), 0, worldWidthFor(s.worldType));
    s.camera.y = clamp(s.camera.y + (before.y - after.y), 0, worldHeightFor(s.worldType));
  };

  const zoomBy = (factor: number) => {
    const s = gameRef.current;
    s.camera.cell = clamp(s.camera.cell * factor, MIN_CELL, MAX_CELL);
    gameAudio.select();
  };

  /** Zoom all the way out: the whole world (160x160 classic, 112x112 cave) in one view. */
  const zoomFit = () => {
    const s = gameRef.current;
    const { w, h } = sizeRef.current;
    s.camera.cell = clamp(Math.min(w, h) / (worldWidthFor(s.worldType) + 4), MIN_CELL, MAX_CELL);
    cameraTargetRef.current = { x: worldWidthFor(s.worldType) / 2, y: worldHeightFor(s.worldType) / 2 };
    gameAudio.select();
    saveSoon();
  };

  const s = gameRef.current;
  const power = powerInfo(s);
  const mission = missionsForWorld(s.worldType)[s.missionIndex];
  const selected: Building | undefined = s.buildings.find((b) => b.id === selectedId);
  const optionsBuilding: Building | undefined = optionsFor
    ? s.buildings.find((b) => b.id === optionsFor.id)
    : undefined;
  const selBelt = selectedBelt ? beltAt(s, selectedBelt.x, selectedBelt.y, selectedBelt.elev === true) : undefined;
  // HUD shows the TOTAL of every network summed (generation / demand /
  // free), updated on the spot — the old display showed only one
  // network (the selected building's, else the busiest), so building
  // more generators elsewhere never appeared in the total and it looked
  // like the meter was stuck. Capacity already includes the
  // diminishing-returns yields and battery discharge; a single
  // overloaded network still raises its own named alert.
  const hudCapacity = power.capacity;
  const hudDemand = power.demand;
  const hudFree = hudCapacity - hudDemand;
  const generationMw = hudCapacity - power.discharge;
  const overloadedNet = power.networks.find((n) => n.overloaded);
  const overload = Boolean(overloadedNet);
  const powerPct = hudDemand <= 0 ? 0 : Math.min(100, (hudCapacity / Math.max(hudDemand, 1)) * 100);
  // HUD energy status, in a full and a short form: on a phone the meter
  // box is narrow (four buttons share the row), so below 600px the short
  // form shows and the supplementary bits (network count, battery
  // discharge, a plain "ok", and livre/falta when an alert takes the
  // space) step aside instead of spilling behind the buttons. The full
  // wording stays in the aria-label and the production report.
  const hudCreativePower = s.creative && s.creativePower;
  const hudStatus = hudCreativePower
    ? "criativo"
    : overloadedNet
      ? overloadedNet.capacity <= 0 ? `rede ${overloadedNet.id} parada!` : `rede ${overloadedNet.id} lenta!`
      : power.unconnectedMachines
        ? `${power.unconnectedMachines} sem ligação`
        : power.discharge > 0.5
          ? `bateria +${Math.round(power.discharge)} MW`
          : hudDemand <= 0 ? "livre" : "ok";
  const hudStatusShort = hudCreativePower
    ? "criativo"
    : overloadedNet
      ? overloadedNet.capacity <= 0 ? `R${overloadedNet.id} parada!` : `R${overloadedNet.id} lenta!`
      : power.unconnectedMachines
        ? `${power.unconnectedMachines} sem lig.`
        : power.discharge > 0.5
          ? `bat. +${Math.round(power.discharge)}`
          : hudDemand <= 0 ? "livre" : "ok";
  // On a phone only one alert fits beside the numbers: a shortage shows
  // as "falta N" (the actionable figure) and the named status waits for
  // a wider screen; with energy to spare, the alert status (overloaded
  // network / unconnected machines) shows instead of the livre suffix.
  // Supplementary statuses (battery, plain "ok") always yield on phones.
  const hudAlertStatus = !hudCreativePower && Boolean(overloadedNet || power.unconnectedMachines);
  const hudSuffixHiddenMobile = hudAlertStatus && hudFree >= 0;
  const hudStatusHiddenMobile =
    !hudCreativePower && hudDemand > 0 && (!hudAlertStatus || hudFree < 0);
  // Numbers overview data: production rates and alert tallies for the
  // compact live card that replaces the rendered scene at
  // whole-map zoom. Only computed while the overview is on.
  const overviewRates = overview
    ? (Object.keys(ITEM_LABEL) as ItemId[])
        .map((item) => ({ item, rate: rateFor(item) }))
        .filter((r) => r.rate > 0)
        .sort((a, b) => b.rate - a.rate)
    : [];
  const overviewTotalRate = Math.round(overviewRates.reduce((n, r) => n + r.rate, 0) * 10) / 10;
  const overviewAlerts = overview
    ? {
        unconnected: power.unconnectedMachines,
        overloaded: power.networks.filter((n) => n.overloaded).length,
        noPower: s.buildings.filter((b) => b.state === "sem energia").length,
        noFuel: s.buildings.filter((b) => b.state === "sem carvão" || b.state === "sem combustível" || b.state === "sem cristal de energia" || b.state === "sem antimatéria").length,
        blocked: s.buildings.filter((b) => b.state.includes("bloquead") || b.state.includes("cheia")).length,
      }
    : null;
  const stuckMachines = s.showBottlenecks ? bottlenecks(s) : [];
  const pasteBp = tool === "blueprintPaste"
    ? s.blueprints.find((b) => b.id === selectedBpId) ?? null
    : null;
  const night = isNight(s.dayTime);
  const biome = BIOME_LABEL[biomeAt(clamp(Math.floor(s.camera.x), 0, worldWidthFor(s.worldType) - 1), clamp(Math.floor(s.camera.y), 0, worldHeightFor(s.worldType) - 1))];

  const insertFuelItem = (b: Building, item: ItemId, n: number, cap: number) => {
    const have = availableOf(s, item);
    // combustível sólido prensado vale por 3 carvões no reservatório
    const per = item === "solidFuel" ? 3 : 1;
    const room = Math.floor((cap - b.fuel) / per);
    const amount = s.creative ? Math.min(n, room) : Math.min(n, have, room);
    if (amount <= 0) {
      showToast(have <= 0 ? `Sem ${ITEM_LABEL[item]} no estoque.` : "Reservatório cheio.");
      return;
    }
    payCost(s, { [item]: amount } as Cost);
    b.fuel += amount * per;
    gameAudio.place();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const insertIceItem = (b: Building, n: number) => {
    const have = availableOf(s, "ice");
    const room = 10 - (b.input.ice ?? 0);
    const amount = s.creative ? Math.min(n, room) : Math.min(n, have, room);
    if (amount <= 0) {
      showToast(have <= 0 ? "Sem gelo no estoque — minere nos depósitos congelados longe da base." : "Reservatório de gelo cheio.");
      return;
    }
    payCost(s, { ice: amount });
    b.input.ice = (b.input.ice ?? 0) + amount;
    gameAudio.place();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const deliverFromStock = () => {
    if (s.creative) {
      showToast("Pedidos ficam pausados neste mundo criativo — crie um mundo normal em Saves para entregar.");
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
    const def = researchDefFor(s.worldType, id);
    if (!def || hasResearch(s, id)) return;
    if (s.level < def.level) {
      showToast(`🔒 Alcance o nível ${def.level} primeiro (objetivo de entrega na tela Progresso).`);
      return;
    }
    if (def.requires && !hasResearch(s, def.requires)) {
      showToast(`Pesquise ${researchDefFor(s.worldType, def.requires)?.name} antes.`);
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
      ? `🤖 Robôs ajudantes ligados (${s.robots.length} na fábrica).`
      : "🤖 Robôs ajudantes desligados — voltam pra base e estacionam.");
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleRobotOne = (index: number) => {
    const robot = s.robots[index];
    if (!robot) return;
    robot.enabled = robot.enabled === false;
    gameAudio.select();
    showToast(robot.enabled
      ? `🤖 Robô ajudante ${index + 1} ligado.`
      : `🤖 Robô ajudante ${index + 1} desligado — volta pra base e estaciona.`);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const buyTrain = (station: Building) => {
    const dock = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: station.x + (dx ?? 0), y: station.y + (dy ?? 0) }))
      .find((c) => railAt(s, c.x, c.y));
    if (!dock) {
      gameAudio.error();
      showToast("🚂 Encoste um trilho na estação primeiro (aba Transporte → Trilho).");
      return;
    }
    // one train per connected line: a second buy (double tap, or the
    // other station of the same line) never spawns a duplicate
    if (trainOnLine(s, dock.x, dock.y)) {
      gameAudio.error();
      showToast("🚂 Esta linha já tem um trem — é um trem por trilho conectado. Linhas separadas podem ter um cada.");
      return;
    }
    if (!canAfford(s, TRAIN_COST)) {
      gameAudio.error();
      showToast(`Falta para o trem: ${costText(missingCost(s, TRAIN_COST))}`);
      return;
    }
    payCost(s, TRAIN_COST);
    // face along the rail from the start, so the wagon trails on the
    // track instead of pointing east on a north-south line
    const along = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .find(([dx, dy]) => railAt(s, dock.x + (dx ?? 0), dock.y + (dy ?? 0)));
    s.trains.push({
      id: s.nextId++,
      x: dock.x + 0.5,
      y: dock.y + 0.5,
      angle: along ? Math.atan2(along[1] ?? 0, along[0] ?? 1) : 0,
      cargoItem: null,
      cargoCount: 0,
      phase: "idle",
      stationId: station.id,
      path: [],
      wait: 0.3,
      speed: 0,
    });
    gameAudio.advanced();
    gameAudio.trainWhistle(Math.hypot(dock.x + 0.5 - s.camera.x, dock.y + 0.5 - s.camera.y));
    showToast(`🚂 Trem novo na linha! Ele leva até ${TRAIN_CAPACITY} itens da estação de Carga para a de Descarga.`);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const buyBoat = (port: Building) => {
    const dock = portDockCell(port);
    if (!dock) {
      gameAudio.error();
      showToast("⛵ O porto precisa encostar no oceano para o barco atracar.");
      return;
    }
    if (!canAfford(s, BOAT_COST)) {
      gameAudio.error();
      showToast(`Falta para o barco: ${costText(missingCost(s, BOAT_COST))}`);
      return;
    }
    payCost(s, BOAT_COST);
    s.boats.push({
      id: s.nextId++,
      x: dock.x + 0.5,
      y: dock.y + 0.5,
      angle: Math.PI / 2,
      cargoItem: null,
      cargoCount: 0,
      phase: "idle",
      portId: port.id,
      path: [],
      wait: 0.3,
      speed: 0,
    });
    gameAudio.advanced();
    showToast(`⛵ Barco novo no porto! Ele leva até ${BOAT_CAPACITY} itens do porto de Carga para o de Descarga e volta vazio.`);
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const toggleHotbar = () => {
    // fechar o inventário criativo cancela qualquer arrasto em curso
    if (s.creative && !s.hotbarMinimized) {
      setCreativeDrag(null);
      focusPadElement(null);
    }
    s.hotbarMinimized = !s.hotbarMinimized;
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
    if (s.hotbarMinimized && !quickHintShownRef.current) {
      quickHintShownRef.current = true;
      showToast(
        s.creative
          ? phoneScreenRef.current
            ? "Barra rápida: toque num slot para usar; o slot 8 ✦ abre o inventário — lá, arraste o item até o slot que quiser."
            : "Barra rápida: toque num slot para usar; segure um slot (ou ▲) para abrir o inventário e arrastar o item até o slot que quiser."
          : phoneScreenRef.current
            ? "Barra rápida: toque num slot para usar; o slot 8 ✎ edita as máquinas da barra."
            : "Barra rápida: toque num slot para usar; segure para trocar a máquina dele.",
        3400,
      );
    }
  };

  // ---- quick slots (hotbar minimizada, estilo Minecraft) ----
  // Minimizado, o menu vira slots quadrados com as máquinas/ferramentas
  // que o jogador escolheu (save do mundo, `quickSlots`): 9 em telas
  // maiores; no celular, 7 de ferramenta + o slot 8 como botão ✎ de
  // editar os outros. Toque seleciona e constrói direto, igual à aba
  // expandida; segurar (ou ✎, botão direito, Y no controle) abre o
  // editor do slot. Teclas 1–9 e LB/RB (minimizado) circulam pelos
  // slots visíveis sem expandir o menu.
  const activeQuickSlotIndex = (): number => {
    const slots = quickSlotsOf(gameRef.current);
    const cur = quickSlotIndexRef.current;
    if (slots[cur] === toolRef.current) return cur;
    const found = slots.indexOf(toolRef.current);
    return found >= 0 ? found : cur;
  };

  const selectQuickSlot = (i: number) => {
    const g = gameRef.current;
    const id = quickSlotsOf(g)[i] ?? "move";
    setQuickSlotIndex(i);
    const lock = toolLock(g, id);
    if (lock) {
      gameAudio.error();
      showToast(
        `🔒 ${TOOL_META[id]?.label ?? id}: desbloqueie ${lock}. ${
          phoneScreenRef.current ? "Toque no slot 8 ✎ para trocar." : "Segure o slot para trocar."
        }`,
      );
      return;
    }
    setTool(id as Tool);
    gameAudio.select();
  };

  /** LB/RB with the menu minimized: walk the visible tool slots — 7 on
   *  the phone (slot 8 there is the ✎ edit button, never a tool), 9 on
   *  bigger screens (skipping locked ones, like the tab cycling does),
   *  staying minimized. */
  const cycleQuickSlot = (dirSign: number) => {
    const g = gameRef.current;
    const slots = quickSlotsOf(g);
    const count = phoneScreenRef.current ? 7 : 9;
    let idx = activeQuickSlotIndex();
    // current slot hidden on the phone (the 8th/9th): start from the
    // edge the cycle is heading to, so the next pick is a visible slot
    if (idx >= count) idx = dirSign > 0 ? -1 : count;
    for (let n = 0; n < count; n++) {
      idx = (idx + dirSign + count) % count;
      const id = slots[idx];
      if (id && !toolLock(g, id)) {
        selectQuickSlot(idx);
        showToast(`${idx + 1} · ${TOOL_META[id]?.label ?? id}`, 1100);
        return;
      }
    }
  };

  /** Inventário criativo: abre expandido mirando um slot da barra —
   *  toque simples num item cai nesse slot e já fica na mão; para
   *  outro slot, arraste o item até a barra que aparece embaixo
   *  durante o arrasto. No Criativo ele substitui o editor de
   *  slots: segurar um slot, o slot 8 ✦ do celular, o ✦ de telas
   *  maiores, a tecla 8 no celular e o Y do controle abrem aqui,
   *  mirando o slot tocado. */
  const openCreativeInventory = (slot: number) => {
    const count = phoneScreenRef.current ? 7 : 9;
    setQuickSlotIndex(Math.min(Math.max(slot, 0), count - 1));
    setCreativeDrag(null);
    gameRef.current.hotbarMinimized = false;
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
  };

  const openQuickSlotEditor = (slot: number) => {
    if (gameRef.current.creative) {
      openCreativeInventory(slot);
      return;
    }
    setQuickEditSlot(slot);
    gameAudio.select();
  };

  /** Pegar um item do inventário criativo (toque no slot mirado ou
   *  soltar o arrasto num slot): vai para esse slot da barra rápida
   *  (salvo no mundo, como sempre), fica selecionado na mão e o
   *  inventário fecha — toque no mapa e construa. Tudo
   *  grátis/infinito, como já é no Criativo. */
  const pickCreativeItem = (id: string, slot: number) => {
    const g = gameRef.current;
    const slots = quickSlotsOf(g);
    slots[slot] = id;
    g.quickSlots = slots;
    setCreativeDrag(null);
    focusPadElement(null);
    g.hotbarMinimized = true;
    setQuickSlotIndex(slot);
    setTool(id as Tool);
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
    showToast(`✦ ${TOOL_META[id]?.label ?? id} no slot ${slot + 1} — na mão, é só construir.`, 1800);
  };

  /** Controle (Y/LB/RB) com o inventário criativo aberto: circula
   *  pelas abas, como no criativo do Minecraft (limpa a busca, igual
   *  tocar numa aba, e o foco vai ao 1º item da aba nova).
   *  Carregando um item, aba não troca: B cancela primeiro. */
  const cycleCreativeTab = (dirSign: number) => {
    if (creativeDragRef.current?.source === "pad") return;
    setCreativeTab((cur) => {
      const idx = CREATIVE_TABS.findIndex((t) => t.id === cur);
      const next = CREATIVE_TABS[(idx + dirSign + CREATIVE_TABS.length) % CREATIVE_TABS.length];
      return next?.id ?? "all";
    });
    setCreativeSearch("");
    gameAudio.select();
    if (padActiveRef.current) {
      requestAnimationFrame(() => {
        const primary = document.querySelector<HTMLElement>(
          "[data-creative-inventory] [data-pad-primary]",
        );
        if (primary) focusPadElement(primary);
      });
    }
  };

  // ---- arrastar item do inventário criativo até a barra ----
  // A barra não fica fixa no inventário: ela aparece embaixo só
  // durante o arrasto/carregamento, como destino. Mouse: clicar e
  // arrastar. Dedo: segurar um instante levanta o item (deslizar
  // rápido continua rolando a grade; arrastar para o lado também
  // levanta). Controle: A pega, D-pad escolhe o slot, soltar o A
  // ou A de novo coloca, B cancela. Soltar fora da barra, Esc ou B
  // cancela sem mudar nada; toque simples segue pegando no slot
  // mirado e fechando, como atalho.
  const creativeVisibleCount = () => (phoneScreenRef.current ? 7 : 9);

  /** slot sob o dedo/cursor: dentro da barra destino (com uma
   *  folga em volta para o dedo não precisar de mira perfeita),
   *  vale o slot mais perto na horizontal; fora dela, nenhum */
  const creativeHoverSlotAt = (x: number, y: number): number | null => {
    const tray = document.querySelector<HTMLElement>("[data-creative-tray]");
    if (!tray) return null;
    const r = tray.getBoundingClientRect();
    if (x < r.left - 8 || x > r.right + 8 || y < r.top - 24 || y > r.bottom + 12) {
      return null;
    }
    let best: number | null = null;
    let bestDist = Infinity;
    tray.querySelectorAll<HTMLElement>("[data-creative-slot]").forEach((el) => {
      const sr = el.getBoundingClientRect();
      const dist = Math.abs(x - (sr.left + sr.width / 2));
      if (dist < bestDist) {
        bestDist = dist;
        best = Number(el.dataset.creativeSlot);
      }
    });
    return best;
  };

  const moveCreativeGhost = (x: number, y: number) => {
    creativeGhostPosRef.current = { x, y };
    const ghost = creativeGhostRef.current;
    if (ghost) {
      ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -140%)`;
    }
  };

  const cancelCreativeDrag = (announce = false, refocus = true): boolean => {
    const drag = creativeDragRef.current;
    if (!drag) return false;
    setCreativeDrag(null);
    if (announce) showToast("Arrasto cancelado — a barra não mudou.", 1300);
    if (drag.source === "pad" && refocus) {
      // foco volta ao item de onde ele saiu
      requestAnimationFrame(() => {
        const item = document.querySelector<HTMLElement>(
          `[data-creative-item="${drag.id}"]`,
        );
        const primary = document.querySelector<HTMLElement>(
          "[data-creative-inventory] [data-pad-primary]",
        );
        focusPadElement(item ?? primary);
      });
    }
    return true;
  };

  const placeCreativeDrag = (slot: number) => {
    const drag = creativeDragRef.current;
    if (!drag) return;
    pickCreativeItem(drag.id, slot);
  };

  const focusCreativeSlot = (slot: number) => {
    const el = document.querySelector<HTMLElement>(
      `[data-creative-slot="${slot}"]`,
    );
    if (el) focusPadElement(el);
  };

  const startCreativePointerDrag = (
    session: NonNullable<typeof creativePointerRef.current>,
    x: number,
    y: number,
  ) => {
    if (session.holdTimer) {
      window.clearTimeout(session.holdTimer);
      session.holdTimer = null;
    }
    session.mode = "drag";
    creativeGhostPosRef.current = { x, y };
    setCreativeDrag({
      id: session.id,
      source: "pointer",
      hoverSlot: creativeHoverSlotAt(x, y),
    });
    gameAudio.cursor();
  };

  const stopCreativeScrollMomentum = () => {
    if (creativeScrollMomentumRef.current) {
      cancelAnimationFrame(creativeScrollMomentumRef.current);
      creativeScrollMomentumRef.current = 0;
    }
  };

  /** rolagem da grade com inércia, igual à rolagem nativa que o
   *  gesto manual substitui nos itens (touch-action none para o
   *  arrasto não ser roubado pelo navegador) */
  const startCreativeScrollMomentum = (velocityY: number) => {
    stopCreativeScrollMomentum();
    let velocity = velocityY;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      const grid = creativeGridRef.current;
      if (!grid || Math.abs(velocity) < 0.02) {
        creativeScrollMomentumRef.current = 0;
        return;
      }
      grid.scrollTop -= velocity * dt;
      velocity *= Math.pow(0.94, dt / 16.7);
      creativeScrollMomentumRef.current = requestAnimationFrame(step);
    };
    creativeScrollMomentumRef.current = requestAnimationFrame(step);
  };

  const creativeItemPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    id: string,
  ) => {
    if (e.button > 0 || creativeDragRef.current) return;
    stopCreativeScrollMomentum();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ponteiro já encerrado: o gesto segue sem captura
    }
    const session: NonNullable<typeof creativePointerRef.current> = {
      pointerId: e.pointerId,
      id,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocityY: 0,
      startScrollTop: creativeGridRef.current?.scrollTop ?? 0,
      mode: "pending",
      holdTimer: null,
    };
    creativePointerRef.current = session;
    if (e.pointerType === "touch") {
      // segurar levanta o item; deslizar antes disso rola a grade
      session.holdTimer = window.setTimeout(() => {
        if (creativePointerRef.current !== session || session.mode !== "pending") return;
        startCreativePointerDrag(session, session.lastX, session.lastY);
        navigator.vibrate?.(15);
      }, 220);
    }
  };

  const creativeItemPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const session = creativePointerRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - session.lastTime);
    session.velocityY = session.velocityY * 0.7 + ((e.clientY - session.lastY) / dt) * 0.3;
    session.lastX = e.clientX;
    session.lastY = e.clientY;
    session.lastTime = now;
    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;
    if (session.mode === "pending") {
      if (e.pointerType === "touch") {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          // arrastar para o lado não é rolagem: levanta o item
          startCreativePointerDrag(session, e.clientX, e.clientY);
        } else if (Math.abs(dy) > 10) {
          if (session.holdTimer) {
            window.clearTimeout(session.holdTimer);
            session.holdTimer = null;
          }
          session.mode = "scroll";
        } else return;
      } else if (Math.hypot(dx, dy) > 8) {
        startCreativePointerDrag(session, e.clientX, e.clientY);
      } else return;
    }
    if (session.mode === "scroll") {
      const grid = creativeGridRef.current;
      if (grid) grid.scrollTop = session.startScrollTop - dy;
      return;
    }
    if (session.mode === "drag") {
      moveCreativeGhost(e.clientX, e.clientY);
      const hover = creativeHoverSlotAt(e.clientX, e.clientY);
      const drag = creativeDragRef.current;
      if (drag && drag.hoverSlot !== hover) {
        setCreativeDrag({ ...drag, hoverSlot: hover });
      }
    }
  };

  const creativeItemPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const session = creativePointerRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (session.holdTimer) window.clearTimeout(session.holdTimer);
    creativePointerRef.current = null;
    if (session.mode === "drag") {
      creativeSuppressClickUntilRef.current = Date.now() + 400;
      const hover = creativeHoverSlotAt(e.clientX, e.clientY);
      if (hover !== null) {
        pickCreativeItem(session.id, hover);
      } else {
        cancelCreativeDrag(true, false);
      }
    } else if (session.mode === "scroll") {
      creativeSuppressClickUntilRef.current = Date.now() + 400;
      if (Math.abs(session.velocityY) > 0.25) {
        startCreativeScrollMomentum(session.velocityY);
      }
    }
    // toque simples: quem pega é o onClick de sempre (slot mirado)
  };

  const creativeItemPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const session = creativePointerRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (session.holdTimer) window.clearTimeout(session.holdTimer);
    creativePointerRef.current = null;
    if (session.mode !== "pending") {
      creativeSuppressClickUntilRef.current = Date.now() + 400;
    }
    if (session.mode === "drag") cancelCreativeDrag(true, false);
  };

  /** pontes do controle/teclado para o arrasto (efeitos registrados
   *  uma vez chamam daqui, sempre a versão atual) */
  creativePadRef.current = {
    pressA: (focused) => {
      const drag = creativeDragRef.current;
      if (drag?.source === "pad") {
        placeCreativeDrag(
          drag.hoverSlot ??
            Math.min(quickSlotIndexRef.current, creativeVisibleCount() - 1),
        );
        return "placed";
      }
      const itemId = focused?.dataset.creativeItem;
      if (itemId && focused?.dataset.creativeDraggable === "1") {
        const slot = Math.min(
          quickSlotIndexRef.current,
          creativeVisibleCount() - 1,
        );
        setCreativeDrag({ id: itemId, source: "pad", hoverSlot: slot });
        gameAudio.select();
        showToast(
          `✦ ${TOOL_META[itemId]?.label ?? itemId} na mão — D-pad escolhe o slot, A coloca, B cancela.`,
          2200,
        );
        requestAnimationFrame(() => focusCreativeSlot(slot));
        return "picked";
      }
      return "none";
    },
    releaseA: (heldMs, initialSlot) => {
      const drag = creativeDragRef.current;
      if (drag?.source !== "pad") return false;
      const moved = drag.hoverSlot !== null && drag.hoverSlot !== initialSlot;
      if (moved || heldMs >= 650) {
        placeCreativeDrag(
          drag.hoverSlot ??
            Math.min(quickSlotIndexRef.current, creativeVisibleCount() - 1),
        );
        return true;
      }
      return false; // toque rápido: continua carregando, próximo A coloca
    },
    moveCarry: (dirSign) => {
      const drag = creativeDragRef.current;
      if (drag?.source !== "pad") return;
      const count = creativeVisibleCount();
      const next = ((drag.hoverSlot ?? 0) + dirSign + count) % count;
      setCreativeDrag({ ...drag, hoverSlot: next });
      focusCreativeSlot(next);
      gameAudio.cursor();
    },
    cancelCarry: (announce = true, refocus = true) =>
      cancelCreativeDrag(announce, refocus),
    closeInventory: () => {
      cancelCreativeDrag(false, false);
      focusPadElement(null);
      gameRef.current.hotbarMinimized = true;
      gameAudio.select();
      saveSoon();
      setUiTick((v) => v + 1);
    },
    aimSlot: (slot) => {
      const drag = creativeDragRef.current;
      if (drag?.source === "pad") {
        setCreativeDrag({ ...drag, hoverSlot: slot });
        focusCreativeSlot(slot);
      } else {
        setQuickSlotIndex(slot);
      }
    },
  };

  /** Put a tool in a slot (editor only offers unlocked ones), remember
   *  it in this world's save, and select it right away so the player
   *  can build with it without another tap. */
  const assignQuickSlot = (slot: number, id: string) => {
    const g = gameRef.current;
    const slots = quickSlotsOf(g);
    slots[slot] = id;
    g.quickSlots = slots;
    setQuickEditSlot(null);
    setQuickSlotIndex(slot);
    setTool(id as Tool);
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
    showToast(`Slot ${slot + 1}: ${TOOL_META[id]?.label ?? id}`, 1400);
  };

  const resetQuickSlots = () => {
    const g = gameRef.current;
    g.quickSlots = [...DEFAULT_QUICK_SLOTS];
    setQuickSlotIndex(0);
    gameAudio.select();
    saveSoon();
    setUiTick((v) => v + 1);
    showToast("Slots rápidos de volta ao padrão.", 1600);
  };

  /** Minimise/maximise the mission box (the "what to do next" sequence):
   *  minimised it is one thin line — step + title — so the map gains the
   *  hint's space; maximised the full hint returns. Remembered in the save. */
  const toggleMission = () => {
    s.missionMinimized = !s.missionMinimized;
    gameAudio.select();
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

  const refreshSlots = async () => {
    try {
      const res = await api.listSlots({});
      setSlots(res.slots);
      return res.slots;
    } catch {
      return slots;
    }
  };

  /** Fresh world in the chosen mode (definitive for that world), keeping
   *  the player's interface preferences. */
  const freshWorldKeepingPrefs = (seed = pendingSeedRef.current, creative = false, worldType: WorldType = "classic") => {
    const fresh = freshState(seed, creative, worldType);
    fresh.tutorialSeen = true;
    fresh.camera.cell = window.innerWidth < 640 ? 28 : 42;
    fresh.soundOn = s.soundOn;
    fresh.volume = s.volume;
    fresh.musicOn = s.musicOn;
    fresh.musicVolume = s.musicVolume;
    fresh.musicMode = s.musicMode;
    fresh.showBottlenecks = s.showBottlenecks;
    fresh.fixDay = s.fixDay;
    fresh.showDpad = s.showDpad;
    fresh.dpadChosen = s.dpadChosen;
    fresh.showGrid = s.showGrid;
    fresh.hotbarMinimized = s.hotbarMinimized;
    fresh.quickSlots = normalizeQuickSlots(s.quickSlots);
    fresh.missionMinimized = s.missionMinimized;
    fresh.mapMaximized = s.mapMaximized;
    fresh.robotEnabled = s.robotEnabled;
    fresh.weatherOn = s.weatherOn;
    fresh.creativePower = creative && s.creativePower;
    return fresh;
  };

  const adoptWorld = (world: GameState) => {
    setActiveWorld(world);
    gameRef.current = world;
    prodEventsRef.current = [];
    lastSampleRef.current = world.playSeconds;
    undoRef.current = [];
    setUndoLabel(null);
    setUndoCount(0);
    setSelected(null);
    setSelectedBelt(null);
    setSelectedBp(null);
    setCopiedConfig(null);
    setTool("move");
    setQuickSlotIndex(0);
    setQuickEditSlot(null);
    setOverlay(null);
    syncAudio();
  };

  /** New world in a slot (default: the open slot, replacing it — callers
   *  confirm first, or pass an empty slot to keep every world), in the
   *  mode the player just chose: Normal or Criativo, definitive. */
  const newWorld = (enter = false, slot = currentSlotRef.current, creative = false, worldType: WorldType = "classic") => {
    deletedRef.current = false;
    setCurrentSlot(slot);
    void api.setCurrentSlot({ slot }).catch(() => {});
    resetMutation.mutate(slot);
    const seed = pendingSeedRef.current;
    adoptWorld(freshWorldKeepingPrefs(seed, creative, worldType));
    showToast(`🌱 Novo mundo ${WORLD_TYPE_LABEL[worldType]} ${creative ? "✦ criativo" : "🏭 normal"} criado no slot ${slot} (seed ${seed}).`);
    rerollSeed(); // the next new world gets a fresh seed of its own
    setTitlePanel(null);
    setSaveExists(true);
    if (enter) setShowTitle(false);
    window.setTimeout(() => {
      saveMutation.mutate(
        { state: serialize(gameRef.current), slot, name: slot === 1 ? "Minha fábrica" : `Mundo ${slot}` },
        { onSuccess: () => void refreshSlots() },
      );
    }, 350);
  };

  /** Save the open world, then load another slot and enter it. */
  const loadSlot = async (slot: number) => {
    if (slotBusy) return;
    setSlotBusy(true);
    try {
      if (!deletedRef.current && loadedRef.current) {
        await api.saveGame({ state: serialize(gameRef.current), slot: currentSlotRef.current });
      }
      const res = await api.loadGame({ slot });
      const restored = deserialize(res.state);
      if (!restored) {
        showToast("Esse slot está vazio — crie um novo mundo nele.");
        return;
      }
      await api.setCurrentSlot({ slot }).catch(() => {});
      setCurrentSlot(slot);
      deletedRef.current = false;
      adoptWorld(restored);
      setSaveExists(true);
      setLastSavedAt(res.updatedAt);
      setTitlePanel(null);
      setShowTitle(false);
      if (restored.freeMode && !restored.endingSeen) setOverlay("ending");
      gameAudio.unlock();
      gameAudio.select();
      showToast(`💾 ${res.name ?? `Mundo ${slot}`} carregado (${WORLD_TYPE_LABEL[restored.worldType]} · nível ${restored.level}/${maxLevelFor(restored.worldType)} · ${restored.creative ? "✦ criativo" : "🏭 normal"}).`);
      void refreshSlots();
    } catch {
      showToast("Não consegui carregar esse mundo agora — seu mundo atual está a salvo.");
    } finally {
      setSlotBusy(false);
    }
  };

  /** Create a fresh world in an empty slot, keeping the current one saved. */
  const createInSlot = async (slot: number, creative: boolean, worldType: WorldType) => {
    if (slotBusy) return;
    setSlotBusy(true);
    try {
      if (!deletedRef.current && loadedRef.current) {
        await api.saveGame({ state: serialize(gameRef.current), slot: currentSlotRef.current });
      }
    } catch {
      // current world autosaves anyway; creating must not lose it silently
      showToast("Não consegui salvar o mundo atual — tente de novo.");
      setSlotBusy(false);
      return;
    }
    setSlotBusy(false);
    newWorld(true, slot, creative, worldType);
  };

  /** Open a new-world choice (mode + seed): nothing is created until the
   *  player picks Normal/Criativo and confirms; the mode is definitive. */
  const openNewWorldChoice = (slot: number, returnTo: null | "saves") => {
    setPendingCreative(null);
    setPendingWorldType(null);
    setSeedDraft(String(pendingSeedRef.current));
    setNewWorldSlot(slot);
    setNewWorldReturn(returnTo);
    setTitlePanel("newWorld");
  };
  const openConfirmNew = () => {
    setPendingCreative(null);
    setPendingWorldType(null);
    setSeedDraft(String(pendingSeedRef.current));
  };

  /** Save the open world, then go back to the title screen (Continuar
   *  resumes exactly here). */
  const backToTitle = async () => {
    gameAudio.select();
    if (!deletedRef.current && loadedRef.current) {
      try {
        const res = await api.saveGame({ state: serialize(gameRef.current), slot: currentSlotRef.current });
        setSaveExists(true);
        setLastSavedAt(res.updatedAt);
        setSaveNote("Mundo salvo ✓");
      } catch {
        showToast("Não consegui salvar agora — o autosave continua tentando sozinho.");
      }
    }
    setOverlay(null);
    setTitlePanel(null);
    setShowTitle(true);
    void refreshSlots();
  };

  /** Delete one slot (confirmed in the UI); other worlds are untouched. */
  const deleteSlot = async (slot: number) => {
    if (slotBusy) return;
    setSlotBusy(true);
    setConfirmDeleteSlot(null);
    try {
      await api.resetGame({ slot });
      const remaining = (await refreshSlots()).filter((info) => info.slot !== slot);
      if (slot === currentSlotRef.current) {
        const next = remaining[0];
        if (next) {
          // open the next world instead of leaving a ghost behind
          const res = await api.loadGame({ slot: next.slot });
          const restored = deserialize(res.state);
          await api.setCurrentSlot({ slot: next.slot }).catch(() => {});
          setCurrentSlot(next.slot);
          if (restored) adoptWorld(restored);
          setSaveExists(Boolean(restored));
          setLastSavedAt(res.updatedAt);
        } else {
          adoptWorld(freshWorldKeepingPrefs());
          deletedRef.current = true;
          setSaveExists(false);
          setLastSavedAt(null);
        }
      }
      showToast(`🗑 Mundo do slot ${slot} apagado. Os outros continuam salvos.`);
      void refreshSlots();
    } catch {
      showToast("Não consegui apagar agora — nada foi alterado.");
    } finally {
      setSlotBusy(false);
    }
  };

  const renameSlot = async (slot: number) => {
    const name = slotNameDraft.trim().slice(0, 40);
    if (!name) return;
    try {
      await api.renameSlot({ slot, name });
      setRenamingSlot(null);
      void refreshSlots();
      showToast(`💾 Mundo renomeado para “${name}”.`);
    } catch {
      showToast("Não consegui renomear agora.");
    }
  };

  /** Leave the title screen into the current world. */
  const enterGame = () => {
    gameAudio.unlock();
    gameAudio.select();
    deletedRef.current = false;
    setTitlePanel(null);
    setShowTitle(false);
    if (gameRef.current.freeMode && !gameRef.current.endingSeen) setOverlay("ending");
    saveSoon();
  };

  /** Close the thank-you ending: mark seen once, free mode stays on. */
  const closeEnding = () => {
    s.endingSeen = true;
    setOverlay(null);
    saveSoon();
    setUiTick((v) => v + 1);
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

  const hasSave = saveExists ?? (load.data?.state != null);

  /** Seed + mode choice for the next new world, shared by every creation
   *  panel. The player types a seed (1–999999; same seed = same world) or
   *  rerolls with 🎲, and picks Normal/Criativo — definitive for that
   *  world. Creation stays blocked until both are valid/chosen. */
  const seedValue = parseSeedDraft(seedDraft);
  const seedValid = seedValue !== null;
  const canCreateWorld = seedValid && pendingCreative !== null && pendingWorldType !== null;
  /** One-line summary shown on the big create button. */
  const createSummary = !seedValid
    ? "Corrija a seed para continuar"
    : pendingWorldType === null
      ? "Escolha o bioma para continuar"
      : pendingCreative === null
        ? "Escolha Normal ou Criativo"
        : `${WORLD_TYPE_LABEL[pendingWorldType]} · ${pendingCreative ? "Criativo" : "Normal"} · seed ${seedValue}`;
  const seedRow = (
    <div className="w-full rounded-lg border border-white/12 bg-black/25 px-3 py-2.5">
      <label htmlFor="world-seed" className="text-[12.5px] font-bold text-white/75">
        Seed do mundo
        <span className="ml-1.5 text-[11.5px] font-normal text-white/50">mesma seed = mesmo mundo</span>
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          id="world-seed"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={9}
          value={seedDraft}
          aria-label="Seed do novo mundo, número de 1 a 999999"
          aria-invalid={!seedValid}
          aria-describedby={seedValid ? undefined : "world-seed-error"}
          onChange={(e) => {
            const value = e.target.value;
            setSeedDraft(value);
            const parsed = parseSeedDraft(value);
            if (parsed !== null) {
              pendingSeedRef.current = parsed;
              setPendingSeed(parsed);
            }
          }}
          onBlur={() => {
            if (seedValue !== null) setSeedDraft(String(seedValue));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="title-field h-11 min-w-0 flex-1 px-2 text-center font-mono text-[15px] font-bold"
        />
        <button
          type="button"
          aria-label="Sortear outra seed"
          onClick={() => { gameAudio.unlock(); gameAudio.select(); rerollSeed(); }}
          className="title-btn grid h-11 w-11 shrink-0 place-items-center"
        >
          <DiceIcon />
        </button>
      </div>
      <SeedMapPreview seed={seedValue} worldType={pendingWorldType} />
      {!seedValid && (
        <p id="world-seed-error" role="alert" className="mt-1.5 text-[11.5px] font-bold text-[#ffb3b5]">
          Seed inválida: use um número de 1 a 999999.
        </p>
      )}
    </div>
  );

  const biomePicker = (
    <div role="group" aria-label="Bioma do novo mundo" className="flex flex-col gap-2">
      <p className="text-[13px] font-bold text-white/85">Onde fica a sua fábrica?</p>
      <div className="grid grid-cols-2 gap-2">
        {([
          {
            type: "classic" as WorldType,
            label: "Clássico",
            aria: "Escolher bioma Clássico para o novo mundo",
            desc: "Mapa 160×160 · Nv 1–7",
            selectedClass: "border-[#ffc93c] bg-[#3a3423] shadow-[0_0_0_1px_#ffc93c]",
            badgeClass: "bg-[#c9a227] text-black",
          },
          {
            type: "cave" as WorldType,
            label: "Cavernas",
            aria: "Escolher bioma Cavernas para o novo mundo",
            desc: "Cristais e lava · Nv 1–5",
            selectedClass: "border-[#ffc93c] bg-[#1d2b3a] shadow-[0_0_0_1px_#ffc93c,0_0_14px_rgba(103,232,249,0.4)]",
            badgeClass: "bg-[#c9a227] text-black",
          },
          {
            type: "moon" as WorldType,
            label: "Lua",
            aria: "Escolher bioma Lua para o novo mundo",
            desc: "Sol e escudo · Nv 1–6",
            selectedClass: "border-[#ffc93c] bg-[#232a3d] shadow-[0_0_0_1px_#ffc93c,0_0_14px_rgba(160,200,255,0.45)]",
            badgeClass: "bg-[#c9a227] text-black",
          },
          {
            type: "beach" as WorldType,
            label: "Praia",
            aria: "Escolher bioma Praia para o novo mundo",
            desc: "Barcos e maré · Nv 1–4",
            selectedClass: "border-[#ffc93c] bg-[#1d3338] shadow-[0_0_0_1px_#ffc93c,0_0_14px_rgba(64,200,220,0.45)]",
            badgeClass: "bg-[#c9a227] text-black",
          },
          {
            type: "custom" as WorldType,
            label: "Mapa próprio ✎",
            aria: "Escolher Mapa próprio criativo para o novo mundo, com todos os recursos de todas as expansões",
            desc: "Criativo · pinte o mapa, tudo liberado",
            selectedClass: "border-[#ffc93c] bg-[#33304a] shadow-[0_0_0_1px_#ffc93c,0_0_14px_rgba(255,201,60,0.4)]",
            badgeClass: "bg-[#c9a227] text-black",
          },
        ]).map((biome) => {
          const selected = pendingWorldType === biome.type;
          return (
            <button
              key={biome.type}
              type="button"
              aria-label={biome.aria}
              aria-pressed={selected}
              onClick={() => {
                gameAudio.unlock();
                gameAudio.select();
                setPendingWorldType(biome.type);
                // mapa próprio só existe no criativo
                if (biome.type === "custom") setPendingCreative(true);
              }}
              className={`pick-card overflow-hidden rounded-xl border-2 text-left shadow-[0_5px_14px_rgba(0,0,0,0.4)] ${biome.type === "custom" ? "col-span-2 " : ""}${
                selected ? biome.selectedClass : "border-white/15 bg-black/25 active:bg-black/40"
              }`}
            >
              <BiomeScene type={biome.type} />
              <span className="block px-2.5 pb-2.5 pt-2">
                <span className="flex items-center justify-between gap-1 text-[15px] font-black leading-tight">
                  {biome.label}
                  {selected && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-bold ${biome.badgeClass}`}>✓</span>}
                </span>
                <span className="mt-0.5 block text-[11.5px] font-normal leading-snug text-white/65">{biome.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const modePicker = (
    <div role="group" aria-label="Modo do novo mundo" className="flex flex-col gap-2">
      <p className="text-[13px] font-bold text-white/85">Como você quer jogar?</p>
      <div className="grid grid-cols-2 gap-2">
        {([
          {
            creative: false,
            label: "Normal",
            aria: "Escolher modo Normal para o novo mundo",
            desc: "Missões, custos e conquistas",
            selectedClass: "border-[#ffc93c] bg-[#3a3423] shadow-[0_0_0_1px_#ffc93c]",
          },
          {
            creative: true,
            label: "Criativo",
            aria: "Escolher modo Criativo para o novo mundo",
            desc: "Tudo liberado e grátis",
            selectedClass: "border-[#ffc93c] bg-[#26304a] shadow-[0_0_0_1px_#ffc93c,0_0_14px_rgba(103,232,249,0.4)]",
          },
        ] as const).map((mode) => {
          const selected = pendingCreative === mode.creative;
          return (
            <button
              key={mode.label}
              type="button"
              aria-label={mode.aria}
              aria-pressed={selected}
              onClick={() => {
                gameAudio.unlock();
                gameAudio.select();
                setPendingCreative(mode.creative);
                // Normal não tem mapa próprio: volta para o Clássico
                if (!mode.creative && pendingWorldType === "custom") setPendingWorldType("classic");
              }}
              className={`pick-card overflow-hidden rounded-xl border-2 text-left shadow-[0_5px_14px_rgba(0,0,0,0.4)] ${
                selected ? mode.selectedClass : "border-white/15 bg-black/25 active:bg-black/40"
              }`}
            >
              <ModeScene creative={mode.creative} />
              <span className="block px-2.5 pb-2.5 pt-2">
                <span className="flex items-center justify-between gap-1 text-[15px] font-black leading-tight">
                  {mode.label}
                  {selected && <span className="shrink-0 rounded bg-[#c9a227] px-1.5 py-0.5 text-[10.5px] font-bold text-black">✓</span>}
                </span>
                <span className="mt-0.5 block text-[11.5px] font-normal leading-snug text-white/65">{mode.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-[11.5px] text-white/45">
        {pendingWorldType === "custom"
          ? "Mapa próprio é sempre Criativo. Bioma e modo são definitivos neste mundo."
          : "Bioma e modo são definitivos neste mundo."}
      </p>
    </div>
  );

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
      {!showTitle && (
        <button
          type="button"
          aria-label="Voltar à tela inicial, salvando o mundo antes"
          onClick={() => void backToTitle()}
          className="action-btn slot-on !py-3 text-left "
        >
          <span className="flex items-center justify-between gap-3">
            <span>🏠 Voltar à tela inicial</span>
          </span>
          <span className="mt-0.5 block text-[12px] font-normal text-black/70">
            Salva este mundo antes de sair — o Continuar retoma daqui.
          </span>
        </button>
      )}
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
      {settingRow("🎵 Trilha ambiente", s.musicOn ? "ligada" : "desligada", s.musicOn,
        s.musicOn ? "Desligar trilha sonora ambiente" : "Ligar trilha sonora ambiente",
        () => {
          s.musicOn = !s.musicOn;
          if (s.musicOn) { s.soundOn = true; gameAudio.unlock(); }
          syncAudio();
          showToast(s.musicOn ? "🎵 Trilha ambiente ligada — música calma de fábrica." : "Trilha ambiente desligada.");
          saveSoon();
          setUiTick((v) => v + 1);
        },
        "Música calma procedural, bem baixinha sob os sons da fábrica. Começa depois do primeiro toque.")}
      <label className="flex items-center gap-3 rounded-lg border-2 border-black/65 bg-[#3a3f47] px-3 py-2.5 text-[14px] font-bold">
        Volume da trilha
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(s.musicVolume * 100)}
          aria-label="Volume da trilha ambiente"
          onChange={(e) => {
            s.musicVolume = Number(e.target.value) / 100;
            if (s.musicVolume > 0) { s.musicOn = true; s.soundOn = true; }
            syncAudio();
            gameAudio.unlock();
            saveSoon();
            setUiTick((v) => v + 1);
          }}
          className="min-w-0 flex-1 accent-[#c9a227]"
        />
        <span className="font-mono text-[13px]">{Math.round(s.musicVolume * 100)}%</span>
      </label>
      <div className="rounded-lg border-2 border-black/65 bg-[#3a3f47] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-[170px] flex-1 text-[14px] font-bold leading-snug" aria-live="polite">
            🎶 {trackName ? `Tocando agora: ${trackName}` : "Seis trilhas calmas em rotação"}
          </span>
          <button
            type="button"
            className="action-btn ml-auto shrink-0"
            aria-label="Próxima faixa da trilha sonora"
            onClick={() => {
              s.musicOn = true;
              s.soundOn = true;
              gameAudio.unlock();
              if (s.musicMode !== "auto") {
                const idx = MUSIC_TRACKS.findIndex((t) => t.id === s.musicMode);
                const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length]!;
                s.musicMode = next.id;
                syncAudio();
                showToast(`🎶 ${next.name}`);
              } else {
                syncAudio();
                showToast(`🎶 ${gameAudio.skipTrack()}`);
              }
              saveSoon();
              setUiTick((v) => v + 1);
            }}
          >
            ⏭ Próxima faixa
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Escolha da trilha sonora">
          {[{ id: "auto", name: "Automático" }, ...MUSIC_TRACKS].map((t) => (
            <button
              key={t.id}
              type="button"
              className="select-btn px-2.5 py-1.5 text-[13px]"
              aria-pressed={s.musicMode === t.id}
              aria-label={t.id === "auto"
                ? "Trilha automática: roda todas as faixas sem repetir em sequência"
                : `Ouvir só a faixa ${t.name}`}
              onClick={() => {
                s.musicMode = t.id;
                s.musicOn = true;
                s.soundOn = true;
                gameAudio.unlock();
                syncAudio();
                showToast(t.id === "auto"
                  ? "🎶 Automático: as seis trilhas rodam sem repetir em sequência, combinando com dia, noite e chuva."
                  : `🎶 Só ${t.name} — volte ao Automático para rodar todas.`);
                saveSoon();
                setUiTick((v) => v + 1);
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-white/65">
          No Automático a faixa troca sozinha com transição suave — noite e chuva puxam trilhas mais quietas, e o Tema do vazio aparece mais no fim do jogo. Nunca repete a mesma em sequência.
        </p>
      </div>
      {settingRow("⚠ Avisos de gargalo", s.showBottlenecks ? "ligados" : "desligados", s.showBottlenecks,
        s.showBottlenecks ? "Desligar avisos de gargalo no mapa" : "Ligar avisos de gargalo no mapa",
        () => {
          s.showBottlenecks = !s.showBottlenecks;
          gameAudio.select();
          showToast(s.showBottlenecks
            ? "⚠ Avisos ligados: selo na máquina travada e botão que leva a câmera até ela."
            : "Avisos de gargalo desligados — o Relatório continua apontando tudo.");
          saveSoon();
          setUiTick((v) => v + 1);
        },
        "Selo discreto onde a linha travou (sem energia, saída cheia, falta ingrediente) e um botão ⚠ que leva a câmera até lá, um por um.")}
      {settingRow("✛ D-pad de posicionar", s.showDpad ? "ligado" : "desligado", s.showDpad,
        s.showDpad ? "Desligar D-pad na tela" : "Ligar D-pad na tela", toggleDpad,
        "Move o cursor de construção célula a célula. Vem desligado para economizar tela — ligue aqui ou na aba Extra se quiser.")}
      {settingRow(s.creative ? "✦ Inventário criativo" : "▼ Menu de máquinas", s.hotbarMinimized ? "minimizado" : "expandido", !s.hotbarMinimized,
        s.creative
          ? (s.hotbarMinimized ? "Abrir o inventário criativo" : "Fechar o inventário criativo")
          : (s.hotbarMinimized ? "Expandir menu de máquinas" : "Minimizar menu de máquinas"), toggleHotbar,
        s.creative
          ? "No Criativo, expandir abre o inventário: grade de slots com tudo liberado e grátis, abas com ícone e busca — toque num item e ele cai no slot escolhido da sua barra, já na mão. Minimizado fica só a barra rápida (no celular, o slot 8 ✦ abre o inventário; em telas maiores, ▲ ou segurar um slot)."
          : "Minimizado, as abas viram a barra rápida de slots com as máquinas que você escolheu — no celular, 7 slots e o slot 8 ✎ edita os outros; em telas maiores, 9 slots (segure um slot para trocar) — e o mapa ganha espaço; o ▲ quadrado no canto direito traz as abas de volta.")}
      {settingRow("★ Caixa de missão", s.missionMinimized ? "minimizada" : "expandida", !s.missionMinimized,
        s.missionMinimized ? "Maximizar caixa de missão: mostrar a dica completa" : "Minimizar caixa de missão: só passo e título", toggleMission,
        "Minimizada, sobra uma linha fina com o passo e o título da missão e o mapa ganha esse espaço — o botão ▲ Maximizar, na própria caixa, traz a dica completa de volta.")}
      {settingRow("⛶ Mapa maximizado", s.mapMaximized ? "maximizado" : "normal", s.mapMaximized,
        s.mapMaximized ? "Restaurar interface: mostrar o HUD e o menu de máquinas" : "Maximizar mapa: esconder a interface e usar a tela toda", toggleMapMaximized,
        "Esconde HUD, menu e botões para o mapa ocupar a tela toda. O botão Restaurar no canto traz a interface de volta.")}
      {settingRow("▦ Grade de construção", s.showGrid ? "ligada" : "desligada", s.showGrid,
        s.showGrid ? "Desligar grade de construção" : "Ligar grade de construção",
        () => {
          s.showGrid = !s.showGrid;
          gameAudio.select();
          saveSoon();
          setUiTick((v) => v + 1);
        },
        "Linhas suaves com mestras douradas a cada 5 células, só com ferramenta de construir. Some no zoom amplo.")}
      {settingRow("☀ Dia / noite", s.worldType === "cave" ? "subterrâneo" : s.fixDay ? "dia fixo" : "ciclo ligado", s.fixDay,
        s.fixDay ? "Ligar ciclo dia e noite" : "Fixar dia", toggleFixDay,
        s.worldType === "cave" ? "Nas Cavernas é sempre escuro e aconchegante: cristais, lava e máquinas iluminam a fábrica."
          : s.worldType === "moon" ? "Na Lua o ciclo manda na energia: de dia os painéis carregam, à noite as baterias e a Central seguram a fábrica."
          : undefined)}
      {settingRow("🌧 Clima suave", s.weatherOn ? "ligado" : "desligado", s.weatherOn,
        s.weatherOn ? "Desligar clima suave (chuva e vento)" : "Ligar clima suave (chuva e vento)",
        () => {
          s.weatherOn = !s.weatherOn;
          gameAudio.select();
          showToast(s.worldType === "cave" ? "🕳 Nas Cavernas não chove: o teto é de pedra. O clima vale no Clássico e na Praia."
            : s.worldType === "moon" ? "🌕 Na Lua não há atmosfera: sem chuva nem vento, só o sol e os raios cósmicos."
            : s.weatherOn ? "🌧 Clima ligado: chuva leve e vento de vez em quando." : "Clima desligado: céu sempre limpo.");
          saveSoon();
          setUiTick((v) => v + 1);
        },
        s.worldType === "cave" ? "Nas Cavernas não chove nem venta: o teto é de pedra. Vale no Clássico e na Praia."
          : s.worldType === "moon" ? "Na Lua não há atmosfera: o clima não se aplica."
          : s.worldType === "beach" ? "Na Praia o clima mexe na turbina eólica: chuva e ventania geram mais; a maré nunca para."
          : "Chuva leve e vento ocasionais, só atmosfera — não muda a produção.")}
      {settingRow("🤖 Robôs ajudantes", s.robotEnabled ? "ligados" : "desligados", s.robotEnabled,
        s.robotEnabled ? "Desligar todos os robôs ajudantes" : "Ligar todos os robôs ajudantes", toggleRobot,
        s.creative
          ? `No criativo a equipe vem completa: os 3 robôs (${s.robots.length} na fábrica agora). Desligado, o robô volta pra base e estaciona. Dá pra desligar um por um abaixo.`
          : `Um já vem com a fábrica, o 2º libera no nível 3 e o 3º no nível ${s.worldType === "cave" || s.worldType === "beach" ? maxLevelFor(s.worldType) : 6} (${s.robots.length} na fábrica agora). Desligado, o robô volta pra base e estaciona. Dá pra desligar um por um abaixo.`)}
      {s.robots.map((robot, i) => {
        const on = robot.enabled !== false;
        const unlock = i === 2 && (s.worldType === "cave" || s.worldType === "beach") ? maxLevelFor(s.worldType) : ROBOT_UNLOCK_LEVELS[i];
        return (
          <div key={robot.id} className="pl-4 [&>button]:w-full">
            {settingRow(
              `🤖 Robô ${i + 1}${!s.creative && unlock && unlock > 1 ? ` (nível ${unlock})` : i === 0 ? " (inicial)" : ""}`,
              on ? "ligado" : "desligado",
              on && s.robotEnabled,
              on ? `Desligar robô ajudante ${i + 1}` : `Ligar robô ajudante ${i + 1}`,
              () => toggleRobotOne(i),
            )}
          </div>
        );
      })}
      {/* modo do mundo: escolhido na criação, definitivo — aqui só mostra */}
      <div
        role="status"
        aria-label={
          showTitle && !hasSave
            ? "Bioma e modo do mundo: a escolher ao criar o mundo, Clássico, Cavernas, Lua, Praia ou Mapa próprio, e Normal ou Criativo, definitivos"
            : `Bioma e modo deste mundo: ${WORLD_TYPE_LABEL[s.worldType]}, ${s.creative ? "Criativo" : "Normal"}, escolhidos na criação e definitivos`
        }
        className="rounded-lg border-2 border-black/65 bg-[#3a3f47] px-3 py-2.5 text-left text-[14px] font-bold"
      >
        <span className="flex items-center justify-between gap-3">
          <span>{{ classic: "🌳", cave: "🕳", moon: "🌕", beach: "🏖️", custom: "✎" }[s.worldType]} Bioma e modo do mundo</span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${s.creative ? "bg-[#c9a227] text-black" : "bg-black/40 text-white/70"}`}>
            {showTitle && !hasSave ? "a escolher" : `${WORLD_TYPE_LABEL[s.worldType]} · ${s.creative ? "Criativo" : "Normal"}`}
          </span>
        </span>
        <span className="mt-0.5 block text-[12px] font-normal text-white/60">
          {showTitle && !hasSave
            ? "Você escolhe o bioma (Clássico, Cavernas, Lua, Praia ou Mapa próprio) e o modo (Normal ou Criativo) ao criar o mundo — e as escolhas são definitivas para ele."
            : s.creative
              ? "Escolhido na criação e definitivo: construir e pesquisar grátis e liberado, estoque intocado; pedidos, missões, conquistas e o final pausados. Para jogar no normal, crie outro mundo em Saves."
              : "Escolhido na criação e definitivo: custos, missões, pedidos e conquistas valem, até o final e o modo livre. Para testar no criativo, crie outro mundo em Saves."}
        </span>
      </div>
      {settingRow("⚡ Energia infinita", s.creativePower ? "ligada" : "desligada", s.creativePower,
        s.creativePower ? "Desligar energia infinita do criativo" : "Ligar energia infinita do criativo",
        () => {
          s.creativePower = !s.creativePower;
          gameAudio.select();
          showToast(s.creativePower
            ? "⚡ Energia infinita ligada: máquinas funcionam sem poste/cabo neste mundo criativo."
            : "Energia infinita desligada: cabos e postes voltam a valer.");
          saveSoon();
          setUiTick((v) => v + 1);
        },
        s.creative
          ? "Neste mundo criativo: dispensa postes e cabos enquanto estiver ligada."
          : "Só em mundos criativos: dispensa postes e cabos enquanto estiver ligada.",
        !s.creative)}
      {s.freeMode && settingRow("🌟 Modo livre", "liberado", true,
        "Rever a tela de agradecimento do final do jogo",
        () => { setShowTitle(false); setTitlePanel(null); setOverlay("ending"); },
        "Todos os objetivos completos: todas as construções e pesquisas liberadas, pedidos infinitos. Toque para rever a tela de agradecimento.")}
      {/* manual do controle: botões desenhados + função de cada um;
          com controle conectado, o botão apertado acende aqui */}
      <div className="rounded-lg border-2 border-black/65 bg-[#22262c] p-3">
        <h3 className="text-[14px] font-bold">🎮 Controle (Xbox e outros)</h3>
        <p className="mt-0.5 text-[12px] leading-snug text-white/60">
          {padName
            ? `Conectado: ${padName}. Aperte um botão e veja o destaque aqui no manual.`
            : "Nenhum controle conectado. Conecte por USB/Bluetooth (ou abra o jogo no navegador do Xbox) e aperte um botão."}
        </p>
        {PAD_MANUAL.map((group) => (
          <div key={group.title} className="mt-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-white/45">{group.title}</p>
            <div className="mt-1 flex flex-col gap-1">
              {group.entries.map((entry) => {
                const pressedNow = padPressed.includes(entry.id);
                return (
                  <div
                    key={`${group.title}-${entry.label}`}
                    className={`flex items-start gap-2.5 rounded-md px-1.5 py-1 ${pressedNow ? "bg-[#c9a227]/20" : ""}`}
                  >
                    <span className="grid w-11 shrink-0 place-items-center pt-0.5">
                      <PadGlyphChip glyph={entry.id} pressed={pressedNow} />
                    </span>
                    <p className="min-w-0 text-[12.5px] leading-snug text-white/80">
                      <b className="text-white">{entry.label}</b> — {entry.fn}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <p className="mt-2.5 text-[12px] leading-snug text-white/55">
          Na tela inicial e nos menus: D-pad ou analógico esquerdo navega entre os botões, <b>A</b> confirma e <b>B</b> volta.
          Esteira, cano, cabo e trilho: <b>A</b> começa o traçado, analógico/D-pad traça, <b>A</b> constrói.
          Inventário criativo: <b>A</b> pega o item e a barra aparece embaixo — D-pad escolhe o slot, soltar o <b>A</b> (ou <b>A</b> de novo) coloca, <b>B</b> cancela.
        </p>
      </div>
    </div>
  );

  const brushPalette = tool === "terrainBrush" && s.worldType === "custom" ? (
    <div className="mb-1.5 rounded-lg border border-white/15 bg-black/30 p-1.5">
      <div className="mb-1 flex items-center gap-1">
        <span className="text-[11px] font-bold text-white/80">🖌️ Pintar: <span className="text-[#ffd970]">{brushTerrain ? TERRAIN_LABEL[brushTerrain] : "borracha (volta ao gerado)"}</span></span>
        <span className="ml-auto flex gap-1" role="group" aria-label="Tamanho do pincel">
          {([1, 3, 5] as const).map((n) => (
            <button key={n} type="button" aria-pressed={brushSize === n} aria-label={`Pincel ${n} por ${n}`}
              onClick={() => { setBrushSize(n); gameAudio.select(); }}
              className={`select-btn rounded-md px-2 py-0.5 text-[11px] ${brushSize === n ? "" : ""}`}>{n}×{n}</button>
          ))}
          <button type="button" aria-pressed={brushTerrain === null} aria-label="Borracha: apagar a pintura"
            onClick={() => { setBrushTerrain(null); gameAudio.select(); }}
            className="select-btn rounded-md px-2 py-0.5 text-[11px]">🧽 Borracha</button>
        </span>
      </div>
      <div className="creative-scroll grid max-h-[132px] grid-cols-6 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-8" role="group" aria-label="Terrenos para pintar">
        {ALL_TERRAINS.map((t) => (
          <button key={t} type="button" aria-pressed={brushTerrain === t}
            aria-label={`Pintar ${TERRAIN_LABEL[t]}`} title={TERRAIN_LABEL[t]}
            onClick={() => { setBrushTerrain(t); gameAudio.select(); }}
            className={`slot-btn flex flex-col items-center gap-0.5 rounded-md px-0.5 py-1 ${brushTerrain === t ? "slot-on" : ""}`}>
            <span aria-hidden className="relative block h-5 w-5 rounded-[4px] border border-black/60" style={{ background: PREVIEW_BASE[t] }}>
              {PREVIEW_DOT[t] && <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40" style={{ background: PREVIEW_DOT[t] }} />}
            </span>
            <span className="w-full truncate text-center text-[8.5px] font-bold leading-tight">{TERRAIN_LABEL[t]}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 text-[10.5px] leading-snug text-white/55">Arraste no mapa para pintar. Células com máquina/esteira são puladas; a borracha devolve ao mapa gerado.</p>
    </div>
  ) : null;
  return (
    <div
      ref={rootRef}
      className={`game-root flex flex-col bg-[#1c1f24] text-white ${s.worldType === "cave" ? "cave-theme" : s.worldType === "moon" ? "moon-theme" : s.worldType === "beach" ? "beach-theme" : ""} ${
        expandedFallback ? "fixed inset-0 z-[70] h-[100dvh]" : "h-full"
      }`}
    >
      <div aria-hidden="true" style={{ height: "env(safe-area-inset-top, 0px)", background: "#1c1f24", flexShrink: 0 }} />

      {/* HUD: energy + stock + mission only; everything else on demand.
          Hidden while the map is maximised (the map takes the screen).
          ui-scale: gentle interface scaling on larger screens (theme.css);
          the map canvas stays unscaled so touch/pointer mapping is exact. */}
      <header className={`ui-scale z-10 mx-auto w-full max-w-[1060px] px-2 pt-1.5 ${s.mapMaximized ? "hidden" : ""}`}>
        <div className="flex items-center gap-2">
          <div
            className={`flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-md border px-2 py-1 ${overload ? "border-[#e5484d] bg-[#3a2226]" : "border-black/60 bg-[#2b2f36]"}`}
            role="status"
            aria-label={`Energia total de todas as redes: ${s.creative && s.creativePower ? "infinita no modo criativo" : `gerando ${Math.round(generationMw)} megawatts${power.discharge > 0.5 ? ` mais ${Math.round(power.discharge)} das baterias` : ""}, consumo ${Math.round(hudDemand)}, ${hudFree >= 0 ? `${Math.round(hudFree)} livres` : `faltando ${Math.round(-hudFree)}`}`}${overloadedNet ? `, rede ${overloadedNet.id} sobrecarregada` : ""}${power.unconnectedMachines ? `, ${power.unconnectedMachines} máquina(s) sem ligação` : ""}. Estoque: ${availableOf(s, "ironPlate")} placas, ${availableOf(s, "copperWire")} fios, ${availableOf(s, "coal")} carvão.`}
          >
            <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 ${overload ? "text-[#e5484d]" : "text-[#ffc93c]"}`} fill="currentColor" aria-hidden>
              <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
            </svg>
            <div className="min-w-0 flex-1 overflow-hidden">
              {/* Contained meter line: both halves truncate inside the box
                  (never behind the buttons), and on a phone the short
                  status shows while supplementary bits wait for 600px+. */}
              <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden whitespace-nowrap font-mono text-[10.5px] leading-none min-[420px]:text-[11.5px]">
                <span className="min-w-0 truncate font-bold">
                  {hudCreativePower ? "∞" : `${Math.round(hudCapacity)}/${Math.round(hudDemand)}`} MW
                  {!hudCreativePower && hudDemand > 0 ? (
                    <span className={`font-normal ${hudFree >= 0 ? "text-white/55" : "font-bold text-[#ff8589]"} ${hudSuffixHiddenMobile ? "hidden min-[600px]:inline" : ""}`}>
                      {" "}· {hudFree >= 0 ? `${Math.round(hudFree)} livre` : `falta ${Math.round(-hudFree)}`}
                    </span>
                  ) : null}
                  {power.networks.length > 1 ? <span className="hidden font-normal text-white/55 min-[600px]:inline"> · {power.networks.length} redes</span> : null}
                </span>
                <span className={`min-w-0 truncate text-[10px] ${overload || power.unconnectedMachines ? "font-bold text-[#ff8589]" : "text-white/60"} ${hudStatusHiddenMobile ? "hidden min-[600px]:block" : ""}`}>
                  <span className="min-[600px]:hidden">{hudStatusShort}</span>
                  <span className="hidden min-[600px]:inline">{hudStatus}</span>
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

        {/* Stock row, then the mission on its own full-width line below the
            HUD box: complete objective + hint, wrapping instead of being
            cut with ellipsis, so the player can always read what to do. */}
        <div
          className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-black/60 bg-[#2b2f36]/95 px-2 py-1 font-mono text-[10.5px] leading-none text-white/70"
          role="status"
          aria-label={`${WORLD_TYPE_LABEL[s.worldType]}, nível ${s.level} de ${maxLevelFor(s.worldType)}, ${levelDef(s.level, s.worldType).name}. Estoque para construir: ${availableOf(s, "ironPlate")} placas, ${availableOf(s, "copperWire")} fios, ${availableOf(s, "coal")} carvão`}
        >
          <span className="rounded bg-[#c9a227] px-1.5 py-0.5 font-bold text-black">Nv {s.level}/{maxLevelFor(s.worldType)}</span>
          <span className="flex items-center gap-2.5">
            <span><b className="text-[12.5px] text-white">{availableOf(s, "ironPlate")}</b> pl.</span>
            <span><b className="text-[12.5px] text-white">{availableOf(s, "copperWire")}</b> fio</span>
            <span><b className="text-[12.5px] text-white">{availableOf(s, "coal")}</b> carv.</span>
          </span>
        </div>
        {/* Mission box: ▼ Minimizar shrinks it to one thin line (step +
            title) so the map gains the hint's space; ▲ Maximizar brings
            the full hint back. The choice is remembered in the save, and
            the thin line still updates when the mission advances. The
            world info (biome · level · mode, plus day/night and weather
            in the classic world) lives at the bottom-right corner of
            this box and only shows while it is expanded — nothing
            floats over the map. */}
        <div
          className={`mt-1.5 rounded-md border border-black/60 bg-[#2b2f36]/95 px-2.5 ${s.missionMinimized ? "py-1" : "py-1.5"}`}
          role="status"
          aria-label={`${mission ? `Missão atual: ${mission.title}. ${mission.hint}` : "Todas as missões cumpridas"}${s.missionMinimized ? "" : s.worldType === "cave"
            ? ` Cavernas · nível ${s.level} de 5, ${levelDef(s.level, s.worldType).name} · ${s.creative ? "modo criativo" : "modo normal"}.`
            : ` ${s.worldType === "moon" ? (night ? "Noite lunar" : "Dia lunar") : night ? "Noite" : "Dia"} · ${WORLD_TYPE_LABEL[s.worldType]} · nível ${s.level} de ${maxLevelFor(s.worldType)}, ${levelDef(s.level, s.worldType).name}${s.worldType !== "moon" && s.weatherOn && s.weather.kind === "rain" ? " · chuva leve" : s.worldType !== "moon" && s.weatherOn && s.weather.kind === "wind" ? " · vento" : ""} · ${s.creative ? "modo criativo" : "modo normal"}.`}`}
        >
          <div className="flex items-center gap-2">
            <span className="shrink-0 rounded bg-[#c9a227] px-1.5 py-0.5 font-mono text-[11px] font-bold text-black">
              {mission ? `${s.missionIndex + 1}/${missionsForWorld(s.worldType).length}` : "★"}
            </span>
            <p className={`min-w-0 flex-1 font-bold leading-snug ${s.missionMinimized ? "truncate text-[12px]" : "text-[13px]"}`}>
              {mission ? mission.title : "Fábrica completa — continue expandindo!"}
            </p>
            <button
              type="button"
              aria-label={s.missionMinimized ? "Maximizar caixa de missão: mostrar a dica completa do que fazer" : "Minimizar caixa de missão: deixar só o passo e o título, para o mapa ganhar tela"}
              aria-expanded={!s.missionMinimized}
              title={s.missionMinimized ? "Maximizar missão" : "Minimizar missão"}
              onClick={toggleMission}
              className={`flex h-9 shrink-0 items-center gap-1 rounded-md border-2 border-black/65 bg-[#3a3f47] font-bold text-white active:bg-[#484e57] ${s.missionMinimized ? "px-1.5 text-[10.5px]" : "px-2 text-[11px]"}`}
            >
              <span aria-hidden>{s.missionMinimized ? "▲" : "▼"}</span>
              {s.missionMinimized ? "Maximizar" : "Minimizar"}
            </button>
          </div>
          {!s.missionMinimized && (
            <>
              <p className="mt-1 text-[11.5px] leading-snug text-white/65">
                {mission ? mission.hint
                  : s.worldType === "cave" ? "Explore as Cavernas, cole blueprints e veja a fábrica brilhando entre os cristais."
                  : s.worldType === "moon" ? "Explore a Lua, proteja a fábrica com escudos e veja os painéis carregando ao amanhecer."
                  : s.worldType === "beach" ? "Explore as ilhas, ligue portos com barcos e veja a maré trabalhando sem parar."
                  : s.worldType === "custom" ? "Pinte o mapa do seu jeito na aba Mapa e monte a fábrica dos sonhos com tudo liberado."
                  : "Explore os biomas, cole blueprints e veja a fábrica acesa à noite."}
              </p>
              {/* World info, bottom-right of the expanded mission box
                  only (Richard, 2026-12-19): biome · level · mode. */}
              <p className="mt-1 text-right text-[11px] font-bold leading-none text-white/80">
                {s.worldType === "cave" ? <>🕳 Cavernas · Nv {s.level}/5</>
                  : s.worldType === "moon" ? <>{night ? "☾" : "☀"} Lua · Nv {s.level}/6</>
                  : s.worldType === "beach" ? <>{night ? "☾" : "☀"} Praia · Nv {s.level}/4</>
                  : s.worldType === "custom" ? <>{night ? "☾" : "☀"} Mapa próprio · Nv {s.level}/7</>
                  : <>{night ? "☾" : "☀"} {biome} · Nv {s.level}</>}
                {s.worldType !== "cave" && s.worldType !== "moon" && s.weatherOn && s.weather.kind === "rain" ? " · 🌧" : s.worldType !== "cave" && s.worldType !== "moon" && s.weatherOn && s.weather.kind === "wind" ? " · 🍃" : ""}
                {s.creative ? <span className="text-[#ffd970]"> · ✦ Criativo</span> : <span className="text-white/55"> · Normal</span>}
              </p>
            </>
          )}
        </div>
      </header>

      {/* map */}
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          role="application"
          aria-label="Mapa da fábrica. Arraste para mover, pinça para zoom, toque para construir com a ferramenta selecionada. No zoom total o mapa vira a visão de números; aproxime o zoom para voltar a construir."
          className="block touch-none select-none [-webkit-touch-callout:none]"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && pointersRef.current.size === 0 && !pendingRef.current) ghostRef.current = null;
          }}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
        />
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-[#202329]/85 text-lg font-bold">
            Carregando seu mundo…
          </div>
        )}
        <div className={`ui-scale absolute left-2 top-2 flex-col gap-1.5 ${s.mapMaximized || showTitle ? "hidden" : "flex"}`}>
          <button
            type="button"
            aria-label={sideMenuOpen ? "Minimizar menu lateral do mapa" : "Mostrar menu lateral do mapa: zoom, ver tudo, base e tela cheia"}
            aria-expanded={sideMenuOpen}
            title={sideMenuOpen ? "Minimizar" : "Menu do mapa"}
            onClick={() => { setSideMenuOpen((v) => !v); gameAudio.select(); }}
            className="zoom-btn !text-[13px]"
          >
            {sideMenuOpen ? "▲" : "▼"}
          </button>
          {sideMenuOpen && (<>
          <button type="button" aria-label="Aproximar zoom" onClick={() => zoomBy(1.25)} className="zoom-btn">+</button>
          <button type="button" aria-label="Afastar zoom" onClick={() => zoomBy(0.8)} className="zoom-btn">−</button>
          <button
            type="button"
            aria-label="Ver a fábrica inteira na visão de números, zoom máximo para fora"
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
          <button
            type="button"
            aria-label="Buscar máquina no mapa"
            title="Buscar máquina"
            onClick={() => { setOverlay("search"); gameAudio.select(); }}
            className="zoom-btn !text-[13px]"
          >
            🔎
          </button>
          <button
            type="button"
            aria-label="Maximizar mapa: esconder a interface e usar a tela toda"
            aria-pressed={false}
            title="Maximizar mapa"
            onClick={toggleMapMaximized}
            className="zoom-btn"
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
            </svg>
          </button>
          </>)}
        </div>

        {s.mapMaximized && (
          <button
            type="button"
            aria-label="Restaurar interface: mostrar o HUD e o menu de máquinas"
            aria-pressed={true}
            title="Restaurar interface"
            onClick={toggleMapMaximized}
            className="absolute left-2 top-[max(0.5rem,env(safe-area-inset-top))] z-30 flex h-9 items-center gap-1.5 rounded-full border-2 border-black/65 bg-[#2b2f36]/85 px-3 text-[12px] font-bold text-white/90 shadow-lg active:bg-[#3a3f47]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />
            </svg>
            Restaurar
          </button>
        )}

        {overview && !selected && (
          <section
            role="status"
            aria-label={`Visão de números da fábrica inteira. Energia gerando ${Math.round(generationMw)} de ${Math.round(hudDemand)} megawatts de consumo, ${hudFree >= 0 ? `${Math.round(hudFree)} livres` : `faltando ${Math.round(-hudFree)}`}. Produção total ${overviewTotalRate} itens por minuto. Aproxime o zoom para voltar ao mapa e construir.`}
            className="overview-panel ui-scale pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-xl border-2 border-black/70 bg-[#22262c]/92 px-3 py-2 shadow-xl sm:inset-x-auto sm:bottom-auto sm:right-2 sm:top-2 sm:w-[300px]"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-bold leading-tight">📊 Visão de números</h2>
              <p className="text-[10px] leading-tight text-white/55">aproxime o zoom p/ voltar</p>
            </div>
            <p className="mt-1 truncate font-mono text-[13px] leading-snug">
              <span className="font-bold text-[#ffd970]">⚡</span>{" "}
              {s.creative && s.creativePower ? "∞" : `${Math.round(generationMw)}/${Math.round(hudDemand)}`} MW
              {!(s.creative && s.creativePower) && hudDemand > 0 ? (
                <span className={hudFree >= 0 ? "text-white/60" : "font-bold text-[#ff8589]"}>
                  {" "}· {hudFree >= 0 ? `${Math.round(hudFree)} livre` : `falta ${Math.round(-hudFree)}`}
                </span>
              ) : null}
              {power.discharge > 0.5 ? <span className="text-white/60"> · bateria +{Math.round(power.discharge)}</span> : null}
            </p>
            <p className="truncate font-mono text-[12.5px] leading-snug text-white/75">
              <span aria-hidden>🏭</span> <b className="text-[#8fe388]">{overviewTotalRate}</b> itens/min
              {overviewRates.length
                ? ` · ${overviewRates.slice(0, 3).map((r) => `${ITEM_LABEL[r.item]} ${r.rate}`).join(" · ")}${overviewRates.length > 3 ? " · …" : ""}`
                : " · nada agora"}
            </p>
            {overviewAlerts && (overviewAlerts.unconnected > 0 || overviewAlerts.overloaded > 0 || overviewAlerts.noPower > 0 || overviewAlerts.noFuel > 0 || overviewAlerts.blocked > 0) ? (
              <p className="mt-1 truncate text-[11.5px] font-bold leading-snug text-[#ffb3b5]">
                ⚠ {[
                  overviewAlerts.unconnected > 0 ? `${overviewAlerts.unconnected} sem ligação` : "",
                  overviewAlerts.overloaded > 0 ? `${overviewAlerts.overloaded} rede(s) sobrecarregada(s)` : "",
                  overviewAlerts.noPower > 0 ? `${overviewAlerts.noPower} sem energia` : "",
                  overviewAlerts.noFuel > 0 ? `${overviewAlerts.noFuel} sem combustível` : "",
                  overviewAlerts.blocked > 0 ? `${overviewAlerts.blocked} com saída bloqueada/cheia` : "",
                ].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </section>
        )}

        {(!overview && tool !== "move" && tool !== "cable" && tool !== "demolish" && tool !== "blueprintSelect" && tool !== "pipe" && tool !== "pipeBridge" && tool !== "rail" && !isFloorTool(tool) && tool !== "lamp" && tool !== "fence" && tool !== "sign" && tool !== "wall" && tool !== "banner" && tool !== "tank" && tool !== "bigTank" && tool !== "delivery" && tool !== "hydroGenerator" && tool !== "oilGenerator" && tool !== "fuelGenerator" && tool !== "generator" && tool !== "chest" && tool !== "fusionReactor" && tool !== "voidGenerator" && tool !== "accumulator" && tool !== "solarPanel" && tool !== "batteryBank" && tool !== "batteryBank2" && tool !== "storageTerminal" && tool !== "wasteStorage" && tool !== "powerPole" && tool !== "bigPowerPole" &&
          (tool !== "relocate" || (relocateInfo !== null && ROTATABLE_KINDS.includes(relocateInfo.kind)))) && !s.mapMaximized && !selected && (
          <button
            type="button"
            aria-label={tool === "blueprintPaste" ? "Girar blueprint" : `Girar saída, atualmente para ${DIR_NAMES[dir]}`}
            onClick={rotateCurrent}
            className="ui-scale absolute bottom-3 right-2 flex items-center gap-1.5 rounded-lg border-2 border-black/70 bg-[#2b2f36] px-3 py-2 text-sm font-bold shadow-lg active:bg-[#3a3f47]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4" />
            </svg>
            {padActive && <PadGlyphChip glyph="x" small />}
            {tool === "blueprintPaste" ? "Girar módulo" : `Girar · ${DIR_NAMES[dir]}`}
          </button>
        )}
        {s.showDpad && !s.mapMaximized && !selected && !overview && (
          <div
            className="ui-scale absolute bottom-3 left-2 z-20 grid grid-cols-3 gap-1 opacity-95"
            role="group"
            aria-label="D-pad para posicionar: setas movem o cursor célula a célula, botão central coloca direto (no Mover, confirma onde soltar)"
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
                      tool === "move" ? "Confirmar: selecionar o que está no cursor; segurar abre opções (mover, girar, deletar)"
                      : tool === "relocate" && relocateInfo ? `Confirmar: soltar ${relocateInfo.label} aqui`
                      : tool === "relocate" ? "Confirmar: levantar a construção do cursor para mover"
                      : tool === "demolish" && tracingRef.current ? "Confirmar: demolir a prévia"
                      : tool === "demolish" ? "Confirmar: começar a prévia de demolição aqui"
                      : tracingRef.current ? "Confirmar: construir o traçado"
                      : tool.startsWith("belt") || tool === "pipe" || tool === "pipeBridge" || tool === "rail" ? "Confirmar: começar o traçado aqui"
                      : "Colocar aqui, direto no cursor"
                    }
                    className={`grid h-11 w-11 touch-none place-items-center rounded-full border-2 text-[17px] font-bold shadow-lg ${
                      tracingRef.current
                        ? "border-[#8fe388] bg-[#2e5c2e] text-white"
                        : "border-black/65 bg-[#c9a227] text-black active:bg-[#ffd970]"
                    }`}
                    onPointerDown={(e) => { e.preventDefault(); holdConfirmStart(); }}
                    onPointerUp={(e) => { e.preventDefault(); holdConfirmEnd(); }}
                    onPointerLeave={() => holdConfirmEnd()}
                    onPointerCancel={() => holdConfirmEnd()}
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
                    // hold to repeat: gentle start, smoothly faster
                    let repeats = 0;
                    const step = () => {
                      repeats += 1;
                      moveCursor(cell.d.x, cell.d.y);
                      const delay = Math.max(65, 150 - repeats * 9);
                      if (dpadRepeatRef.current) {
                        dpadRepeatRef.current.timeout = window.setTimeout(step, delay);
                      }
                    };
                    const timeout = window.setTimeout(step, 340);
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
          <section data-pad-scope aria-label={`Painel da ${BUILDING_LABEL[selected.kind]}`} className={`ui-scale absolute inset-x-2 z-20 mx-auto max-h-[52%] max-w-[680px] overflow-y-auto rounded-xl border-2 border-black/70 bg-[#2b2f36]/97 p-3 shadow-xl ${s.mapMaximized ? "bottom-safe-offset-2" : "bottom-2"}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">
                  {BUILDING_LABEL[selected.kind]}{selected.level >= 2 ? ` · Nível ${selected.level}` : ""}
                  {selected.kind === "miner" && selected.resource
                    ? ` · ${ITEM_LABEL[selected.resource]} (${nodeGradeLabel(selected.x, selected.y)})`
                    : ""}
                </h2>
                <p className="text-[12px] capitalize text-white/65">
                  Estado: <span className={selected.off ? "font-bold text-white/60" : selected.state === "sem ligação" ? "font-bold text-[#f5a54a]" : selected.state.includes("sem") || selected.state.includes("bloquead") ? "font-bold text-[#ff8589]" : "font-bold text-[#8fe388]"}>{selected.off ? "desligada" : selected.state}</span>
                  {ROTATABLE_KINDS.includes(selected.kind) ? ` · saída para ${DIR_NAMES[selected.dir]}` : ""}
                </p>
              </div>
              <button type="button" aria-label="Fechar painel" onClick={() => setSelected(null)} className="hud-btn shrink-0">✕</button>
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-white/75">{BUILDING_DESC[selected.kind]}</p>
            {selected.kind === "sign" && (
              <div className="mt-2.5">
                <label htmlFor="sign-text" className="text-[12.5px] font-bold text-white/85">
                  Texto da placa <span className="font-normal text-white/55">(até {SIGN_TEXT_MAX} caracteres, salvo no mundo)</span>
                </label>
                <input
                  id="sign-text"
                  key={selected.id}
                  type="text"
                  defaultValue={selected.decorText ?? ""}
                  maxLength={SIGN_TEXT_MAX}
                  aria-label="Texto da placa"
                  placeholder="Ex.: Ferro, Energia, Porto…"
                  className="title-field mt-1.5 w-full px-3 py-2 text-[14px] font-bold"
                  onChange={(e) => {
                    selected.decorText = sanitizeSignText(e.target.value);
                    saveSoon();
                    setUiTick((v) => v + 1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                />
              </div>
            )}
            {selected.kind === "banner" && (
              <div className="mt-2.5">
                <p className="text-[12.5px] font-bold text-white/85">
                  Cor da bandeira: <span className="text-[#ffd970]">{bannerColor(selected.decorColor).label}</span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Cores da bandeira">
                  {BANNER_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Bandeira ${c.label.toLowerCase()}`}
                      aria-pressed={bannerColor(selected.decorColor).id === c.id}
                      onClick={() => {
                        selected.decorColor = c.id;
                        gameAudio.select();
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="select-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[12.5px]"
                    >
                      <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-sm border border-black/60" style={{ background: c.hex }} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {s.worldType === "cave" && heatAffects(selected.kind) && (() => {
              const heat = buildingHeat(s, selected);
              const pct = Math.round(heat.heat);
              const factorText = heat.factor.toFixed(2).replace(".", ",");
              const barColor = heat.heat < 35 ? "#38bdf8" : heat.heat < 45 ? "#22d3ee" : heat.heat < 65 ? "#facc15" : heat.heat < 85 ? "#fb923c" : "#f4511e";
              return (
                <div
                  className="mt-2 rounded-lg border border-[#67e8f9]/35 bg-[#16202e] px-2.5 py-2"
                  role="status"
                  aria-label={`Medidor de calor: ${pct} de 100, máquina ${heat.label}, velocidade ${factorText} vezes. Perto de lava ou cristal da caverna ela aquece e trabalha mais rápido; longe, esfria e anda um pouco mais devagar.`}
                >
                  <p className="flex items-center justify-between gap-2 text-[12.5px] font-bold text-white/90">
                    <span>🌡 Calor da máquina · {heat.label}</span>
                    <span className="font-mono text-[#ffd970]">{pct}/100 · {factorText}×</span>
                  </p>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded bg-black/55" aria-hidden>
                    <div className="h-full rounded transition-all" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                  <p className="mt-1 text-[11.5px] leading-snug text-white/60">
                    Perto de lava ou cristal da caverna ela aquece e trabalha mais rápido; longe, esfria e anda um pouco mais devagar.
                  </p>
                </div>
              );
            })()}
            {(ROTATABLE_KINDS.includes(selected.kind) || COPYABLE_KINDS.includes(selected.kind) || hasSwitch(selected.kind)) && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {hasSwitch(selected.kind) && (
                  <button
                    type="button"
                    aria-label={selected.off ? `Ligar ${BUILDING_LABEL[selected.kind]}` : `Desligar ${BUILDING_LABEL[selected.kind]}`}
                    aria-pressed={!selected.off}
                    onClick={() => {
                      selected.off = !selected.off;
                      if (selected.off) selected.state = "desligada";
                      gameAudio.select();
                      showToast(selected.off
                        ? `⏻ ${BUILDING_LABEL[selected.kind]} desligada: não produz, não consome energia nem puxa itens. O que está dentro fica guardado.`
                        : `⏻ ${BUILDING_LABEL[selected.kind]} ligada: retoma de onde parou.`);
                      saveSoon();
                      setUiTick((v) => v + 1);
                    }}
                    className="select-btn px-3 py-1.5 text-[13px]"
                  >
                    ⏻ {selected.off ? "Desligada" : "Ligada"}
                  </button>
                )}
                {ROTATABLE_KINDS.includes(selected.kind) && (
                  <button
                    type="button"
                    aria-label="Girar máquina selecionada"
                    onClick={() => { selected.dir = ((selected.dir + 1) % 4) as Dir; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                    className="action-btn"
                  >
                    Girar saída
                  </button>
                )}
                {COPYABLE_KINDS.includes(selected.kind) && (
                  <button
                    type="button"
                    aria-label={`Copiar receita e ajustes de ${BUILDING_LABEL[selected.kind]} para aplicar noutra igual`}
                    onClick={() => startCopyConfig(selected)}
                    className="action-btn slot-on"
                  >
                    📋 Copiar receita
                  </button>
                )}
              </div>
            )}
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
            {(selected.kind === "hydroGenerator" || selected.kind === "lavaGenerator" || selected.kind === "generator" || selected.kind === "oilGenerator" || selected.kind === "fuelGenerator" || selected.kind === "nuclearReactor" || selected.kind === "fusionReactor" || selected.kind === "voidGenerator") && (() => {
              const y = power.yieldByGenerator.get(selected.id);
              const mult = y?.multiplier ?? 1;
              const out = generatorOutputMw(s, selected) * mult;
              const max = generatorMw(selected.kind);
              const atSource = fluidGeneratorAtSource(selected);
              const reason = selected.off ? "desligado no interruptor — ligue no painel para voltar a gerar"
                : selected.kind === "lavaGenerator" ? "sem lava — coloque na margem ou dentro de uma poça de lava"
                : selected.kind === "hydroGenerator" ? (s.worldType === "cave" ? "sem água — coloque na margem/dentro do rio subterrâneo, ou ligue canos de uma bomba" : "sem água — coloque na margem/dentro do lago ou no poço, ou ligue canos de uma bomba")
                : selected.kind === "oilGenerator" ? "sem petróleo — coloque na margem/dentro do lago ou no poço, ou ligue canos de um extrator"
                : selected.kind === "generator" ? "sem combustível (carvão) — a mineradora tira do nó e ele chega por esteira, pelo baú (robô leva) ou pelo botão + abaixo"
                : selected.kind === "fuelGenerator" ? "sem combustível refinado — entregue por esteira, pelo baú (robô leva) ou pelo botão + abaixo"
                : selected.state;
              const yieldNote = y && mult < 1
                ? ` · rendimento ${yieldPercentText(mult)} — é o ${y.rank}º deste tipo (os 3 primeiros geram 100%; cada extra gera metade do anterior e consome na mesma proporção)`
                : y && y.total > 3
                  ? ` · rendimento 100% (${y.rank}º de ${y.total} deste tipo)`
                  : "";
              return (
                <p className={`mt-1.5 font-mono text-[12.5px] font-bold ${out > 0 ? (mult < 1 ? "text-[#ffd970]" : "text-[#8fe388]") : "text-[#ff8589]"}`}>
                  {out > 0
                    ? `⚡ Gerando agora: ${Math.round(out * 10) / 10} MW${mult < 1 ? ` de ${max} MW` : ""}${atSource ? (selected.kind === "lavaGenerator" ? " · gerando direto do calor da lava" : selected.kind === "hydroGenerator" ? " · captando direto da água" : " · captando direto do petróleo") : ""}${yieldNote}`
                    : `Parado: 0 de ${Math.round(max * mult * 10) / 10} MW · ${reason}${yieldNote}`}
                </p>
              );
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

            {(selected.kind === "constructor" || selected.kind === "assembler" || selected.kind === "advancedAssembler" || selected.kind === "particleAccelerator" || selected.kind === "crusher" || selected.kind === "arcFurnace") && (
              <div className="mt-2">
                <p className="text-[12.5px] font-bold text-white/85">Receita:</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {selected.kind === "constructor" && (
                    <button
                      type="button"
                      aria-label="Receita automática: placa ou fio"
                      aria-pressed={selected.recipe === null}
                      onClick={() => { selected.recipe = null; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                      className="select-btn px-2.5 py-1.5 text-[12.5px]"
                    >
                      Automática
                    </button>
                  )}
                  {recipesForWorld(selected.kind === "constructor" ? CONSTRUCTOR_RECIPES : selected.kind === "assembler" ? ASSEMBLER_RECIPES : selected.kind === "crusher" ? CRUSHER_RECIPES : selected.kind === "arcFurnace" ? ARC_FURNACE_RECIPES : selected.kind === "particleAccelerator" ? ACCELERATOR_RECIPES : ADVANCED_RECIPES, s.worldType)
                    .filter((r) => {
                      if (selected.recipe === r.out) return true; // never take a set recipe away
                      const gate = recipeGateFor(s.worldType, r.out);
                      if (gate && !hasResearch(s, gate) && !s.creative && !s.freeMode) return false;
                      return true;
                    })
                    .map((r) => (
                      <button
                        key={r.id ?? r.out}
                        type="button"
                        aria-label={`Receita ${ITEM_LABEL[r.out]}: ${recipeText(r)}`}
                        aria-pressed={selected.recipe === r.out}
                        onClick={() => { selected.recipe = r.out; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                        className="select-btn px-2.5 py-1.5 text-[12.5px]"
                      >
                        <span className="flex items-center gap-1.5">
                          <ItemTextureIcon item={r.out} className="h-6 w-6" />
                          {ITEM_LABEL[r.out]}
                        </span>
                        <span className="select-sub block font-mono text-[10.5px] font-normal">{recipeText(r)}</span>
                      </button>
                    ))}
                </div>
                {selected.kind === "constructor" && !s.creative && (
                  <p className="mt-1.5 text-[12px] text-[#ffd970]">
                    {s.worldType === "cave"
                      ? "Nas Cavernas, plástico, borracha e polímero vêm da resina de cristal (pesquisa Resina de cristal, nível 3) — sem petróleo."
                      : "Cabo, motor e estrutura pedem borracha do petróleo (pesquisa Petróleo)."}
                  </p>
                )}
              </div>
            )}
            {selected.kind === "furnace" && (
              <p className="mt-1.5 font-mono text-[12.5px]">Receitas automáticas: minério → lingote (3s) · 2 quartzos → silício (4s) · bauxita → alumínio (3s) · pó → lingote (2s) · areia → vidro{s.worldType === "cave" ? " · 2 obsidianas → vidro temperado (5s)" : s.worldType === "moon" ? " · 2 regolitos → vidro lunar · ilmenita → titânio" : s.worldType === "beach" ? " · 2 areias + sal → vidro do mar" : ""} · consome 3 MW</p>
            )}
            {selected.kind === "refinery" && (
              <div className="mt-2">
                <p className="text-[12.5px] font-bold text-white/85">{s.worldType === "cave" ? "Produto das Cavernas: ácido do enxofre com a água do rio" : "Produto"} (fluido no tanque interno: {selected.oil.toFixed(1)} de {selected.fluid === "water" ? "água" : "petróleo"}) · consome 12 MW:</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {recipesForWorld(REFINERY_RECIPES, s.worldType).filter((r) => {
                    if ((selected.recipe ?? "plastic") === r.out) return true;
                    const gate = recipeGateFor(s.worldType, r.out);
                    return !gate || hasResearch(s, gate) || s.creative || s.freeMode;
                  }).map((r) => (
                    <button
                      key={r.out}
                      type="button"
                      aria-label={`Refinar ${ITEM_LABEL[r.out]}: ${refineryRecipeText(r)}`}
                      aria-pressed={(selected.recipe ?? "plastic") === r.out}
                      onClick={() => { selected.recipe = r.out; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                      className="select-btn px-2.5 py-1.5 text-[12.5px]"
                    >
                      <span className="flex items-center gap-1.5">
                        <ItemTextureIcon item={r.out} className="h-6 w-6" />
                        {ITEM_LABEL[r.out]}
                      </span>
                      <span className="select-sub block font-mono text-[10.5px] font-normal">{refineryRecipeText(r)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(selected.kind === "extractor" || selected.kind === "waterPump") && (() => {
              const fluidLabel = selected.kind === "waterPump" ? "água" : "petróleo";
              const hasOutlet = DIR_VEC.some(([dx, dy], d) =>
                pipeAt(s, selected.x + dx, selected.y + dy) ||
                pipeAt(s, selected.x + dx, selected.y + dy, true)?.dir === ((d + 2) % 4) ||
                s.buildings.some((o) => (o.kind === "tank" || o.kind === "bigTank") &&
                  selected.x + dx >= o.x && selected.x + dx < o.x + buildingSize(o.kind) &&
                  selected.y + dy >= o.y && selected.y + dy < o.y + buildingSize(o.kind)));
              const bp = power.byBuilding.get(selected.id);
              const status =
                bp && !bp.connected
                  ? "⚠ Sem ligação: coloque um poste perto e ligue um cabo dele até um gerador."
                  : bp && bp.factor <= 0
                    ? "⚠ Sem energia na rede: o gerador está parado ou falta geração."
                    : !hasOutlet
                      ? `⚠ Captando ${fluidLabel} para o reservatório, mas sem saída: encoste um cano nela (o cano pode passar sobre o lago) até um tanque ou máquina.`
                      : selected.oil >= 20
                        ? `⚠ Reservatório cheio: a saída está entupida — confira o cano/tanque de destino.`
                        : `💧 Captando ${fluidLabel} ${s.worldType === "cave" && selected.kind === "waterPump" ? "do rio subterrâneo" : "do lago"} e empurrando pelo cano.`;
              return (
                <p className={`mt-1.5 font-mono text-[12.5px] font-bold ${status.startsWith("💧") ? "text-[#8fe388]" : "text-[#ffd970]"}`}>
                  {status} Reservatório: {selected.oil.toFixed(1)}/20.
                </p>
              );
            })()}
            {(selected.kind === "tank" || selected.kind === "hydroGenerator" || selected.kind === "oilGenerator" || selected.kind === "nuclearReactor") && (
              <p className="mt-1.5 font-mono text-[12.5px]">
                {selected.kind === "tank"
                  ? `${selected.fluid === "water" ? "Água" : "Petróleo"} guardado: ${Math.floor(selected.oil)}/200`
                  : selected.kind === "nuclearReactor"
                    ? `Resfriamento: água ${selected.oil.toFixed(1)} (5 por célula) ou gelo ${selected.input.ice ?? 0}/10 (1 por célula, sem cano) · células: ${selected.fuel}/10`
                    : `${selected.fluid === "water" ? "Água" : "Petróleo"} no reservatório: ${selected.oil.toFixed(1)}`}
                {selected.burnLeft > 0 ? ` · gerando (${Math.ceil(selected.burnLeft)}s)` : ""}
              </p>
            )}
            {selected.kind === "dronePad" && (() => {
              const channel = droneChannelOf(selected);
              const pads = s.buildings.filter((b) => b.kind === "dronePad");
              const partners = pads.filter((b) => b.id !== selected.id && droneChannelOf(b) === channel);
              const channels = [...new Set(pads.map((b) => droneChannelOf(b)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
              const setChannel = (name: string) => {
                const clean = name.trim().slice(0, 14) || "A";
                if (clean === channel) return;
                selected.droneChannel = clean;
                gameAudio.select();
                showToast(`🛸 Par ${clean}: esta estação só voa com estações do par ${clean}.`);
                saveSoon();
                setUiTick((v) => v + 1);
              };
              return (
                <div className="mt-2">
                  <p className="font-mono text-[12.5px]">
                    <span
                      aria-hidden
                      className="mr-1.5 inline-block h-3 w-3 rounded-full align-[-1px]"
                      style={{ background: droneChannelColor(channel) }}
                    />
                    Par <b>{channel}</b> · {partners.length
                      ? `${partners.length + 1} estações neste par (voa até a parceira mais perto)`
                      : "sem parceira — coloque outra estação e ponha o mesmo nome de par nela"}
                    {" "}· entregas de drone: {s.droneDeliveries}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-white/85">Nome do par:</span>
                    {["A", "B", "C", "D"].map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        aria-label={`Par ${letter}`}
                        aria-pressed={channel === letter}
                        onClick={() => setChannel(letter)}
                        className="select-btn px-2.5 py-1.5 text-[12.5px]"
                      >
                        <span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ background: droneChannelColor(letter) }} />
                        {letter}
                      </button>
                    ))}
                    {channels.filter((c) => !["A", "B", "C", "D"].includes(c)).map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Par ${c}`}
                        aria-pressed={channel === c}
                        onClick={() => setChannel(c)}
                        className="select-btn px-2.5 py-1.5 text-[12.5px]"
                      >
                        <span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ background: droneChannelColor(c) }} />
                        {c}
                      </button>
                    ))}
                    <input
                      key={`${selected.id}-${channel}`}
                      type="text"
                      defaultValue={channel}
                      maxLength={14}
                      aria-label="Nomear o par de drones desta estação"
                      placeholder="Nome do par"
                      className="w-32 rounded-lg border-2 border-white/15 bg-[#1c1f24] px-2 py-1.5 text-[12.5px] font-bold text-white outline-none focus:border-[#ffc93c]"
                      onBlur={(e) => setChannel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-white/65">
                    A com A, B com B: drones só se comunicam dentro do mesmo par. Dê o mesmo nome às duas estações da rota (ex.: “Minério” na mina e “Minério” na base).
                  </p>
                </div>
              );
            })()}
            {selected.kind === "trainStation" && (() => {
              const dockCell = [[1, 0], [-1, 0], [0, 1], [0, -1]]
                .map(([dx, dy]) => ({ x: selected.x + (dx ?? 0), y: selected.y + (dy ?? 0) }))
                .find((c) => railAt(s, c.x, c.y));
              const lineTrain = dockCell ? trainOnLine(s, dockCell.x, dockCell.y) : undefined;
              return (
              <div className="mt-2">
                <p className="font-mono text-[12.5px]">
                  {selected.trainMode === "unload" ? "Modo Descarga" : "Modo Carga"} · guardado {totalOf(selected.storage)} itens ·{" "}
                  {lineTrain ? "1 trem nesta linha" : "sem trem nesta linha"}
                  {s.trains.length > 1 ? ` (${s.trains.length} no mundo)` : ""} · saída para {DIR_NAMES[selected.dir]}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-label="Estação em modo carga: recebe das esteiras e o trem leva"
                    aria-pressed={selected.trainMode !== "unload"}
                    onClick={() => { selected.trainMode = "load"; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                    className="select-btn px-2.5 py-1.5 text-[12.5px]"
                  >
                    ⬆ Carga
                  </button>
                  <button
                    type="button"
                    aria-label="Estação em modo descarga: recebe do trem e empurra pela seta"
                    aria-pressed={selected.trainMode === "unload"}
                    onClick={() => { selected.trainMode = "unload"; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                    className="select-btn px-2.5 py-1.5 text-[12.5px]"
                  >
                    ⬇ Descarga
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(lineTrain)}
                    aria-label={lineTrain ? "Esta linha já tem um trem (um trem por trilho conectado)" : `Comprar um trem por ${costText(TRAIN_COST)}`}
                    onClick={() => buyTrain(selected)}
                    className={lineTrain ? "action-btn opacity-50" : "action-btn slot-on"}
                  >
                    {lineTrain ? "🚂 Trem já nesta linha" : `🚂 Novo trem (${costText(TRAIN_COST)})`}
                  </button>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-white/65">
                  Encoste trilhos na estação e ligue Carga → Descarga. O trem carrega até {TRAIN_CAPACITY} itens de um tipo, entrega e volta vazio, sem gastar energia. Um trem por linha conectada — linhas separadas podem ter um cada.
                </p>
              </div>
              );
            })()}
            {selected.kind === "port" && (() => {
              const docked = s.boats.filter((b) => b.portId === selected.id).length;
              return (
              <div className="mt-2">
                <p className="font-mono text-[12.5px]">
                  {selected.portMode === "unload" ? "Modo Descarga" : "Modo Carga"} · guardado {totalOf(selected.storage)}/{PORT_CAPACITY} itens ·{" "}
                  {s.boats.length ? `${s.boats.length} barco(s) no mar` : "sem barcos ainda"}
                  {docked ? ` · ${docked} neste porto` : ""} · entregas {s.boatDeliveries} · saída para {DIR_NAMES[selected.dir]}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button type="button" aria-label="Porto em modo carga: recebe das esteiras e o barco leva"
                    aria-pressed={selected.portMode !== "unload"}
                    onClick={() => { selected.portMode = "load"; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                    className="select-btn px-2.5 py-1.5 text-[12.5px]">⬆ Carga</button>
                  <button type="button" aria-label="Porto em modo descarga: recebe do barco e empurra pela seta"
                    aria-pressed={selected.portMode === "unload"}
                    onClick={() => { selected.portMode = "unload"; gameAudio.select(); saveSoon(); setUiTick((v) => v + 1); }}
                    className="select-btn px-2.5 py-1.5 text-[12.5px]">⬇ Descarga</button>
                  <button type="button" aria-label={`Comprar um barco por ${costText(BOAT_COST)}`}
                    onClick={() => buyBoat(selected)} className="action-btn slot-on">
                    ⛵ Novo barco ({costText(BOAT_COST)})
                  </button>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-white/65">
                  Ligue esteiras até um porto de Carga e outro de Descarga em outra ilha. O barco carrega até {BOAT_CAPACITY} itens de um tipo, navega pelo oceano, entrega e volta vazio, sem gastar energia.
                </p>
              </div>
              );
            })()}
            {(selected.kind === "powerCentral" || (selected.zapLeft ?? 0) > 0 || (s.worldType === "moon" && cosmicVulnerable(selected))) && (
              <div className="mt-2">
                {selected.kind === "powerCentral" ? (
                  <p className="font-mono text-[12.5px]">
                    🛡️ Escudo antirradiação raio {POWER_CENTRAL_SHIELD_RADIUS}: máquinas dentro do círculo azul ficam protegidas dos raios cósmicos. Bateria gigante de 3.000 MJ que também alimenta a rede à noite.
                  </p>
                ) : (selected.zapLeft ?? 0) > 0 ? (
                  <p className="font-mono text-[12.5px] text-[#d8b4fe]">
                    ⚡ Raio cósmico! Reiniciando em {Math.ceil(selected.zapLeft ?? 0)}s — nada se perdeu, só pausou. Uma Central de energia perto protege com o escudo.
                  </p>
                ) : (
                  <p className="font-mono text-[12.5px]">
                    {cosmicShielded(s, selected)
                      ? "🛡️ Dentro do escudo de uma Central de energia: raio cósmico não frita esta máquina."
                      : "⚠️ Sem escudo: um raio cósmico pode desligar esta máquina por alguns segundos. Coloque uma Central de energia perto para proteger."}
                  </p>
                )}
              </div>
            )}
            {selected.kind === "storageTerminal" && (() => {
              const centrals = centralsOf(s);
              const stock = centralStock(s);
              const stockEntries = (Object.entries(stock) as Array<[ItemId, number]>)
                .filter(([, v]) => v > 0)
                .sort((a, b) => b[1] - a[1]);
              const inChests = chestTotal(s);
              const personalTotal = totalOf(s.inventory);
              return (
                <div className="mt-2">
                  <p className="font-mono text-[12.5px]">
                    📡 Rede de centrais: <b>{centrals.length}</b> central(is) ligada(s) · <b>{centralTotal(s)}</b> itens na rede
                    {centrals.length > 1 ? " — o mesmo estoque aparece em todas, mesmo longe" : " — coloque outra central longe e acesse o mesmo estoque de lá"}
                  </p>
                  {stockEntries.length ? (
                    <div className="mt-1.5 space-y-1">
                      {stockEntries.slice(0, 12).map(([item, n]) => (
                        <div key={item} className="flex items-center gap-1.5">
                          <ItemTextureIcon item={item} className="h-6 w-6" />
                          <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
                            {ITEM_LABEL[item]} <b>×{n}</b>
                            <span className="text-white/50"> · com você: {s.inventory[item] ?? 0}</span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Retirar 10 ${ITEM_LABEL[item]} da rede de centrais`}
                            onClick={() => {
                              const took = withdrawFromCentrals(s, item, 10, selected);
                              if (took > 0) { gameAudio.place(); saveSoon(); setUiTick((v) => v + 1); }
                            }}
                            className="action-btn !px-2 !py-1 !text-[12px]"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            aria-label={`Retirar todos os ${ITEM_LABEL[item]} da rede de centrais`}
                            onClick={() => {
                              const took = withdrawFromCentrals(s, item, n, selected);
                              if (took > 0) { gameAudio.place(); saveSoon(); setUiTick((v) => v + 1); }
                            }}
                            className="action-btn !px-2 !py-1 !text-[12px]"
                          >
                            Tudo
                          </button>
                        </div>
                      ))}
                      {stockEntries.length > 12 ? (
                        <p className="font-mono text-[11.5px] text-white/55">…e mais {stockEntries.length - 12} tipos de item na rede (o estoque completo paga construções e pesquisas).</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[12.5px] text-white/65">Rede vazia: ligue esteiras até uma central ou despeje os baús aqui embaixo.</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      aria-label={confirmDumpChests ? "Confirmar: despejar todos os baús nesta central" : "Despejar todos os baús nesta central"}
                      onClick={() => {
                        if (!confirmDumpChests) {
                          setConfirmDumpChests(true);
                          window.setTimeout(() => setConfirmDumpChests(false), 4000);
                          return;
                        }
                        setConfirmDumpChests(false);
                        const moved = dumpChestsToCentral(s, selected);
                        gameAudio.advanced();
                        showToast(moved > 0
                          ? `📦 ${moved} itens de todos os baús concentrados na rede de centrais.`
                          : "Os baús já estavam vazios — nada para despejar.");
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className={`action-btn ${confirmDumpChests ? "title-btn-danger" : "slot-on"}`}
                    >
                      {confirmDumpChests
                        ? `Confirmar despejo (${inChests} itens dos baús)`
                        : `📦 Despejar todos os baús aqui${inChests > 0 ? ` (${inChests} itens)` : ""}`}
                    </button>
                    <button
                      type="button"
                      aria-label="Guardar todo o estoque pessoal nesta central"
                      onClick={() => {
                        const moved = depositInventoryToCentral(s, selected);
                        gameAudio.place();
                        showToast(moved > 0 ? `📦 ${moved} itens do seu estoque guardados na rede.` : "Seu estoque pessoal já está vazio.");
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn"
                    >
                      Guardar meu estoque{personalTotal > 0 ? ` (${personalTotal})` : ""}
                    </button>
                    <button
                      type="button"
                      aria-label={selected.centralOutput ? "Desligar a saída da central pela seta" : "Ligar a saída da central pela seta"}
                      aria-pressed={Boolean(selected.centralOutput)}
                      onClick={() => {
                        selected.centralOutput = !selected.centralOutput;
                        gameAudio.select();
                        showToast(selected.centralOutput
                          ? `➔ Saída ligada: a central devolve itens da rede pela seta (${DIR_NAMES[selected.dir]}). Gire no painel para mudar o lado.`
                          : "Saída da central desligada.");
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className={`action-btn ${selected.centralOutput ? "slot-on" : ""}`}
                    >
                      {selected.centralOutput ? `➔ Saída ligada (${DIR_NAMES[selected.dir]})` : "➔ Ligar saída pela seta"}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-white/65">
                    Baús são locais; centrais se comunicam. Com a saída ligada, esta central alimenta a esteira com itens da rede compartilhada — ideal para uma base longe do estoque principal.
                  </p>
                </div>
              );
            })()}
            {selected.kind === "chest" && (() => {
              const centrals = centralsOf(s);
              const here = totalOf(selected.storage);
              return (
                <div className="mt-2">
                  <p className="font-mono text-[12.5px]">
                    Baú local: <b>{here}</b> itens guardados aqui
                    {centrals.length
                      ? ` · rede de centrais: ${centralTotal(s)} itens em ${centrals.length} central(is)`
                      : " · nenhuma central no mapa ainda (aba Máquinas, nível 2)"}
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-white/65">
                    {selected.state === "alimentando a esteira"
                      ? "➔ Alimentando a esteira: a máquina no fim da linha está puxando itens deste baú."
                      : selected.state === "saída aguardando a máquina"
                        ? "➔ Esteira de saída ligada, aguardando: a máquina está cheia ou não aceita o que há no baú."
                        : "Ligue uma esteira saindo deste baú até uma máquina e ela puxa os itens guardados — só os que a receita aceita."}
                  </p>
                  {centrals.length > 0 && here > 0 ? (
                    <button
                      type="button"
                      aria-label="Enviar todo o conteúdo deste baú para a central"
                      onClick={() => {
                        const moved = sendChestToCentral(s, selected);
                        gameAudio.advanced();
                        showToast(`📦 ${moved} itens enviados para a rede de centrais.`);
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn mt-1.5 slot-on "
                    >
                      📦 Enviar este baú para a central ({here} itens)
                    </button>
                  ) : null}
                </div>
              );
            })()}
            {(selected.kind === "accumulator" || selected.kind === "batteryBank" || selected.kind === "batteryBank2" || selected.kind === "powerCentral") && (
              <div className="mt-2">
                <div className="h-2.5 overflow-hidden rounded bg-black/50" aria-label={`Carga da ${BUILDING_LABEL[selected.kind]}`}>
                  <div className="h-full bg-[#8fe388] transition-all" style={{ width: `${Math.min(100, (selected.charge / storageCapacity(selected.kind)) * 100)}%` }} />
                </div>
                <p className="mt-1 font-mono text-[12.5px] text-white/75">
                  Carga: {Math.floor(selected.charge)}/{storageCapacity(selected.kind).toLocaleString("pt-BR")} MJ ({Math.round((selected.charge / storageCapacity(selected.kind)) * 100)}%) · carrega a {storageChargeMw(selected.kind)} MW · devolve {storageNormalDischargeMw(selected.kind)} MW no uso normal ou {storageDischargeMw(selected.kind)} MW forçada · eficiência {storageEfficiencyText(selected.kind)} (acima do normal, cai até −5 pontos percentuais no máximo forçado)
                  {(() => {
                    const netId = power.byBuilding.get(selected.id)?.networkId;
                    const net = power.networks.find((n) => n.id === netId);
                    return net && net.discharge > 0 ? ` · rede ${net.id} fornecendo ${Math.round(net.discharge)} MW agora` : "";
                  })()}
                </p>
              </div>
            )}
            {(selected.kind === "solarPanel" || selected.kind === "solarArray") && (() => {
              const y = power.yieldByGenerator.get(selected.id);
              const mult = y?.multiplier ?? 1;
              return (
                <div className="mt-2">
                  <div className="h-2.5 overflow-hidden rounded bg-black/50" aria-label="Geração solar atual">
                    <div className="h-full bg-[#ffd94a] transition-all" style={{ width: `${selected.off ? 0 : Math.round(solarFactor(s) * mult * 100)}%` }} />
                  </div>
                  <p className="mt-1 font-mono text-[12.5px] text-white/75">
                    {selected.off ? "Desligado no interruptor: gerando 0 MW. " : ""}Gerando agora: {selected.off ? 0 : Math.round((selected.kind === "solarArray" ? SOLAR_ARRAY_PEAK_MW : solarPeakMw(s)) * solarFactor(s) * mult * 10) / 10} MW de {Math.round((selected.kind === "solarArray" ? SOLAR_ARRAY_PEAK_MW : solarPeakMw(s)) * mult * 10) / 10} MW (pico ao meio-dia{s.worldType === "moon" ? ", sem atmosfera" : ""})
                    {y && mult < 1 ? ` · rendimento ${yieldPercentText(mult)} — é o ${y.rank}º painel (os 3 primeiros geram 100%; cada extra, metade do anterior)` : ""}
                    {night ? " · noite: volta ao amanhecer" : s.weatherOn && s.weather.kind === "rain" ? " · chuva reduz um pouco" : ""}
                    {" "}· baterias guardam o excedente para a noite
                  </p>
                </div>
              );
            })()}
            {(selected.kind === "tideGenerator" || selected.kind === "windTurbine") && (() => {
              const y = power.yieldByGenerator.get(selected.id);
              const mult = y?.multiplier ?? 1;
              const peak = selected.kind === "tideGenerator" ? TIDE_PEAK_MW : WIND_PEAK_MW;
              const factor = selected.kind === "tideGenerator" ? tideFactor(s) : windFactor(s);
              return (
                <div className="mt-2">
                  <div className="h-2.5 overflow-hidden rounded bg-black/50" aria-label="Geração atual">
                    <div className="h-full bg-[#5ad6c9] transition-all" style={{ width: `${selected.off ? 0 : Math.round(factor * mult * 100)}%` }} />
                  </div>
                  <p className="mt-1 font-mono text-[12.5px] text-white/75">
                    {selected.off ? "Desligado no interruptor: gerando 0 MW. " : ""}Gerando agora: {selected.off ? 0 : Math.round(peak * factor * mult * 10) / 10} MW de {Math.round(peak * mult * 10) / 10} MW
                    {selected.kind === "tideGenerator" ? " · a maré nunca para: oscila entre 35% e 100% do pico, dia e noite" : " · vento mais forte na chuva e nas ventanias; na brisa, gera pouco"}
                    {y && mult < 1 ? ` · rendimento ${yieldPercentText(mult)} — é o ${y.rank}º deste tipo (os 3 primeiros geram 100%; cada extra, metade do anterior)` : ""}
                  </p>
                </div>
              );
            })()}
            {selected.kind === "particleAccelerator" && (
              <p className="mt-1.5 font-mono text-[12.5px] text-[#e8b8f0]">
                Consome {ACCELERATOR_MW} MW e só trabalha com a rede a 100% (sem carga total, pausa sem perder progresso) · antimatéria em 12s · cada célula = Gerador do vazio a 1.500 MW por 60s
              </p>
            )}
            {selected.kind === "voidGenerator" && (
              <p className="mt-1.5 font-mono text-[12.5px] text-[#e8b8f0]">
                Gera 1.500 MW por 60s a cada antimatéria do acelerador (que consome {ACCELERATOR_MW} MW a 100% de carga)
              </p>
            )}
            {(selected.kind === "nuclearReactor" || selected.kind === "fusionReactor") && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[13px]">
                  ❄ Gelo: <b>{selected.input.ice ?? 0}</b>/10 · estoque: <b>{availableOf(s, "ice")}</b>
                  <span className="block text-[12px] text-white/65">
                    {selected.kind === "nuclearReactor"
                      ? "1 gelo por ciclo substitui a água de resfriamento."
                      : "1 gelo por cristal estica a queima de 45s para 60s."}
                  </span>
                </span>
                <button type="button" aria-label="Inserir 1 gelo" onClick={() => insertIceItem(selected, 1)} className="action-btn">+1 gelo</button>
                <button type="button" aria-label="Inserir 10 gelos" onClick={() => insertIceItem(selected, 10)} className="action-btn">+10 gelo</button>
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
                <button type="button" aria-label="Entregar pedido usando o estoque" onClick={deliverFromStock} className="action-btn mt-2 slot-on ">
                  Entregar do estoque
                </button>
              </div>
            )}
            {selected.crafting && (
              <div className="mt-2 h-2 overflow-hidden rounded bg-black/50" aria-label="Progresso de fabricação">
                <div
                  className="h-full bg-[#8fe388]"
                  style={{
                    width: `${Math.min(100, (selected.progress / ([...CONSTRUCTOR_RECIPES, ...ASSEMBLER_RECIPES, ...ADVANCED_RECIPES, ...ACCELERATOR_RECIPES, ...CRUSHER_RECIPES, ...ARC_FURNACE_RECIPES].find((r) => (r.id ?? r.out) === selected.craftingRecipeId)?.time ?? [...CONSTRUCTOR_RECIPES, ...ASSEMBLER_RECIPES, ...ADVANCED_RECIPES, ...ACCELERATOR_RECIPES, ...CRUSHER_RECIPES, ...ARC_FURNACE_RECIPES].find((r) => r.out === selected.crafting)?.time ?? REFINERY_RECIPES.find((r) => r.out === selected.crafting)?.time ?? 3)) * 100)}%`,
                  }}
                />
              </div>
            )}
            {canUseModule(selected.kind) && (() => {
              const equip = (next: ModuleKind | null) => {
                const res = setBuildingModule(s, selected, next);
                if (res.ok) {
                  gameAudio.place();
                  showToast(next === "overclock"
                    ? "» Módulo overclock equipado: +50% de velocidade, +40% de energia. A produção em andamento continua."
                    : next === "efficiency"
                      ? "− Módulo de eficiência equipado: −30% de energia. A produção em andamento continua."
                      : "Módulo removido e devolvido ao estoque. A produção em andamento continua.");
                  saveSoon();
                } else {
                  showToast(`🔒 ${res.reason}`);
                }
                setUiTick((v) => v + 1);
              };
              const locked = !s.creative && !s.freeMode && !hasResearch(s, "modules");
              return (
                <div className="mt-2">
                  <p className="text-[12.5px] font-bold text-white/85">
                    Slot de módulo: {selected.module === "overclock" ? "» overclock (+50% velocidade, +40% energia)" : selected.module === "efficiency" ? "− eficiência (−30% energia)" : "vazio"}
                    {locked ? " · pesquisa Módulos de máquina (nível 4) libera equipar" : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      aria-label={`Equipar módulo overclock, mais 50 por cento de velocidade e mais 40 por cento de energia. Você tem ${availableOf(s, MODULE_ITEM.overclock)}`}
                      aria-pressed={selected.module === "overclock"}
                      onClick={() => equip("overclock")}
                      className="select-btn px-2.5 py-1.5 text-[12.5px]"
                    >
                      » Overclock <span className="select-sub font-mono text-[10.5px] font-normal">+50% vel. · +40% MW · tem {availableOf(s, MODULE_ITEM.overclock)}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Equipar módulo de eficiência, menos 30 por cento de energia. Você tem ${availableOf(s, MODULE_ITEM.efficiency)}`}
                      aria-pressed={selected.module === "efficiency"}
                      onClick={() => equip("efficiency")}
                      className="select-btn px-2.5 py-1.5 text-[12.5px]"
                    >
                      − Eficiência <span className="select-sub font-mono text-[10.5px] font-normal">−30% MW · tem {availableOf(s, MODULE_ITEM.efficiency)}</span>
                    </button>
                    {selected.module && (
                      <button
                        type="button"
                        aria-label="Remover o módulo equipado e devolver ao estoque"
                        onClick={() => equip(null)}
                        className="action-btn !px-2.5 !py-1.5 !text-[12.5px]"
                      >
                        Remover módulo
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
            <BufferLine label="Entrada" rec={selected.input} />
            <BufferLine label="Saída" rec={selected.output} />
            {(selected.kind === "chest" || selected.kind === "wasteStorage" || selected.kind === "silo" || selected.kind === "trainStation" || selected.kind === "port") && <BufferLine label="Guardado" rec={selected.storage} />}
            {([
              ["generator", "coal", 20],
              ["generator", "solidFuel", 20],
              ["fuelGenerator", "fuel", 20],
              ["nuclearReactor", "uraniumCell", 10],
              ["fusionReactor", "energyCrystal", 10],
              ["voidGenerator", "antimatterCell", 10],
            ] as const).map(([kind, item, cap]) =>
              selected.kind === kind ? (
                <div key={`${kind}-${item}`} className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[13px]">
                    {ITEM_LABEL[item]}: <b>{selected.fuel}</b>/{cap} · estoque: <b>{availableOf(s, item)}</b>
                    {selected.burnLeft > 0 ? ` · gerando (${Math.ceil(selected.burnLeft)}s)` : ""}
                  </span>
                  <button type="button" aria-label={`Inserir 1 ${ITEM_LABEL[item]}`} onClick={() => insertFuelItem(selected, item, 1, cap)} className="action-btn">+1 {ITEM_SHORT[item]}</button>
                  <button type="button" aria-label={`Inserir 10 ${ITEM_LABEL[item]}`} onClick={() => insertFuelItem(selected, item, 10, cap)} className="action-btn">+10 {ITEM_SHORT[item]}</button>
                </div>
              ) : null,
            )}
            {isExtractorKind(selected.kind) && (
              <div className="mt-2.5">
                <p className="font-mono text-[12.5px] text-white/75">
                  {BUILDING_LABEL[selected.kind]} N{selected.level}: {extractorSpeed(selected.level).toLocaleString("pt-BR")}× velocidade · {extractorMw(selected.kind, selected.level)} MW
                  {selected.kind === "miner" && selected.resource ? ` · 1 ${ITEM_SHORT[selected.resource]} a cada ${(minerIntervalFor(selected.resource) / extractorSpeed(selected.level)).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}s em nó normal (nós de nível alto demoram mais)` : ""}
                </p>
                {selected.level < 3 && (() => {
                  const nextTier = (selected.level + 1) as 2 | 3;
                  const unlockLevel = extractorTierUnlockLevel(nextTier);
                  const cost = EXTRACTOR_UPGRADE_COST[nextTier];
                  const unlocked = s.freeMode || s.creative || s.level >= unlockLevel;
                  return (
                    <button
                      type="button"
                      aria-label={`Melhorar ${BUILDING_LABEL[selected.kind]} para o nível ${nextTier}`}
                      onClick={() => {
                        if (!unlocked) {
                          showToast(`🔒 ${BUILDING_LABEL[selected.kind]} N${nextTier} destrava no nível ${unlockLevel} (tela Progresso).`);
                          setOverlay("progress");
                          return;
                        }
                        if (!canAfford(s, cost)) {
                          gameAudio.error();
                          showToast(`Falta: ${costText(missingCost(s, cost))}`);
                          return;
                        }
                        payCost(s, cost);
                        selected.level = nextTier;
                        gameAudio.advanced();
                        flashCells([{ x: selected.x, y: selected.y }]);
                        showToast(`⬆ ${BUILDING_LABEL[selected.kind]} N${nextTier}: ${extractorSpeed(nextTier).toLocaleString("pt-BR")}× velocidade, ${extractorMw(selected.kind, nextTier)} MW.`);
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn mt-1.5 slot-on "
                    >
                      {unlocked
                        ? `Melhorar p/ N${nextTier} — ${extractorSpeed(nextTier).toLocaleString("pt-BR")}× rápido, ${extractorMw(selected.kind, nextTier)} MW (${costText(cost)})`
                        : `🔒 N${nextTier} destrava no nível ${unlockLevel}`}
                    </button>
                  );
                })()}
              </div>
            )}
            {(selected.kind === "furnace" || selected.kind === "constructor" || selected.kind === "assembler" || selected.kind === "dronePad" || selected.kind === "crusher" || selected.kind === "arcFurnace") && selected.level === 1 && (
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
                      className="action-btn slot-on"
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
          </section>
        )}

        {!selected && selBelt && selectedBelt && (
          <section data-pad-scope aria-label={selBelt.elev === true ? "Painel do elevador de carga" : "Painel da esteira"} className={`ui-scale absolute inset-x-2 z-20 mx-auto max-w-[680px] rounded-xl border-2 border-black/70 bg-[#2b2f36]/97 p-3 shadow-xl ${s.mapMaximized ? "bottom-safe-offset-2" : "bottom-2"}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">
                  {selBelt.elev === true ? `Elevador de carga · esteira nível ${selBelt.tier}` : `Esteira nível ${selBelt.tier}`}
                </h2>
                <p className="text-[12.5px] text-white/70">
                  {selBelt.elev === true ? "Cruza por cima da outra linha sem misturar os itens. " : ""}
                  Velocidade: {BELT_SPEED[selBelt.tier]} células/s · sentido {DIR_NAMES[selBelt.dir]}
                  {selBelt.tier === 1 ? " · a N2 anda o dobro; a N3, o triplo; a N4 voa." : selBelt.tier === 2 ? " · trilhos laranja." : selBelt.tier === 3 ? " · trilhos ciano." : " · trilhos roxos, a mais rápida."}
                </p>
              </div>
              <button type="button" aria-label={selBelt.elev === true ? "Fechar painel do elevador de carga" : "Fechar painel da esteira"} onClick={() => setSelectedBelt(null)} className="hud-btn shrink-0">✕</button>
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
                    if (nextTier === 2 && s.level < 2 && !s.creative) {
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
                  className="action-btn slot-on"
                >
                  Melhorar p/ N{selBelt.tier + 1} ({costText(selBelt.tier === 3 ? BELT4_UPGRADE_COST : selBelt.tier === 2 ? BELT3_UPGRADE_COST : BELT_UPGRADE_COST)})
                </button>
              </div>
            )}
          </section>
        )}

        {padActive && !s.mapMaximized && !selected && !optionsFor && (
          <div
            role="status"
            aria-label="Dicas do controle"
            className={`pointer-events-none absolute ${s.showDpad ? "bottom-[7.75rem]" : s.hotbarMinimized ? "bottom-3" : "bottom-6"} left-1/2 z-20 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-black/70 bg-[#22262c]/92 px-3 py-1.5 text-[11px] font-bold text-white/85 shadow-lg`}
          >
            {pendingPlacement ? (
              <><PadGlyphChip glyph="a" small /> soltar aqui · <PadGlyphChip glyph="b" small /> devolver ao lugar</>
            ) : tracingRef.current ? (
              <><PadGlyphChip glyph="a" small /> construir · <PadGlyphChip glyph="b" small /> cancelar traçado</>
            ) : relocateInfo ? (
              <><PadGlyphChip glyph="a" small /> soltar aqui · <PadGlyphChip glyph="b" small /> devolver</>
            ) : tool === "move" ? (
              <><PadGlyphChip glyph="a" small /> selecionar · segurar <PadGlyphChip glyph="a" small /> opções · <PadGlyphChip glyph="y" small /> aba</>
            ) : (
              <><PadGlyphChip glyph="a" small /> colocar · <PadGlyphChip glyph="x" small /> girar · <PadGlyphChip glyph="b" small /> voltar</>
            )}
          </div>
        )}

        {toast && !demolishInfo && (
          <div role="status" className={`absolute left-1/2 z-30 w-max max-w-[88%] -translate-x-1/2 rounded-md border border-black/70 bg-[#2b2f36]/95 px-2.5 py-1 text-center text-[11.5px] font-bold shadow-lg ${relocateInfo && s.mapMaximized ? "top-[7.5rem]" : s.mapMaximized ? "top-14" : relocateInfo ? "top-[68px]" : "top-2"}`}>
            {toast}
          </div>
        )}

        {relocateInfo && (
          <div
            role="status"
            aria-label={`Movendo ${relocateInfo.label}, grátis e com tudo dentro. Posicione o fantasma e toque no botão verde de confirmar para soltar no lugar exato; o ✕ devolve ao lugar original.`}
            className={`absolute left-1/2 z-30 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-2 rounded-lg border-2 border-[#c9a227]/80 bg-[#2b2f36]/97 px-2.5 py-1.5 text-center shadow-lg ${s.mapMaximized ? "top-14" : "top-2"}`}
          >
            <p className="min-w-0 text-[11.5px] font-bold leading-tight">
              <span className="block truncate">✋ Movendo {relocateInfo.label} <span className="text-[#ffd970]">· grátis, com tudo dentro</span></span>
              <span className="block truncate text-[10.5px] font-normal text-white/65">posicione e toque ✓ Soltar aqui · Esc ou ✕ devolve</span>
            </p>
            <button
              type="button"
              aria-label="Cancelar mover e devolver ao lugar original"
              onClick={() => cancelRelocate()}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/25 bg-black/35 text-[13px] font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {pendingPlacement && !selected && tool === "relocate" && relocateInfo && (() => {
          // ✓ Soltar aqui exists ONLY while moving an already-placed
          // building; new construction lands directly on release/tap.
          // Keep the buttons away from the ghost: ghost low -> bar on
          // top, ghost high -> bar near the hotbar (thumb reach)
          const foot = buildingSize(relocateInfo.kind);
          const ghostScreen = worldToScreen(s, sizeRef.current.w, sizeRef.current.h, pendingPlacement.x + foot / 2, pendingPlacement.y + foot / 2);
          const ghostLow = ghostScreen.y > sizeRef.current.h * 0.52;
          const valid = ghostRef.current?.valid ?? true;
          const confirmLabel = "Soltar aqui";
          return (
            <div
              role="group"
              aria-label={`Movendo ${relocateInfo.label}: área selecionada${valid ? "" : " (não cabe aqui)"}. Confirme para soltar exatamente no fantasma dourado, ou cancele para devolver ao lugar original.`}
              className={`absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 ${ghostLow ? "top-16" : "bottom-40"}`}
            >
              <button
                type="button"
                aria-label="Cancelar mover e devolver ao lugar original"
                onClick={cancelPendingPlacement}
                className="relative grid h-12 w-12 place-items-center rounded-full border-2 border-black/70 bg-[#5a2b2e]/95 text-[18px] font-bold text-[#ffb3b5] shadow-xl active:bg-[#6e3539]"
              >
                {padActive && (
                  <span className="absolute -left-2 -top-2"><PadGlyphChip glyph="b" small /></span>
                )}
                ✕
              </button>
              <button
                type="button"
                aria-label={`Confirmar mover: soltar ${relocateInfo.label} exatamente onde está o fantasma`}
                onClick={confirmPendingPlacement}
                className={`flex h-14 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-5 text-[16px] font-bold shadow-xl ${
                  valid
                    ? "border-[#8fe388] bg-[#2e7d32] text-white active:bg-[#35963b]"
                    : "border-black/70 bg-[#4a4f57]/95 text-white/70 active:bg-[#565c65]"
                }`}
              >
                {padActive && <PadGlyphChip glyph="a" small />}
                <span aria-hidden className="text-[20px] leading-none">✓</span>
                {confirmLabel}
              </button>
            </div>
          );
        })()}

        {optionsFor && optionsBuilding && (
          <div
            data-pad-scope
            role="menu"
            aria-label={`Opções: ${BUILDING_LABEL[optionsBuilding.kind]}`}
            className="absolute z-30 w-[276px] max-w-[94vw] rounded-xl border-2 border-black/70 bg-[#2b2f36]/97 p-2 shadow-xl"
            style={{
              left: Math.min(Math.max(8, optionsFor.sx - 138), Math.max(8, sizeRef.current.w - 284)),
              top: optionsFor.sy > 170 ? optionsFor.sy - 104 : optionsFor.sy + 28,
            }}
          >
            <p className="truncate px-1 text-[12px] font-bold leading-tight">
              {BUILDING_LABEL[optionsBuilding.kind]}
              {ROTATABLE_KINDS.includes(optionsBuilding.kind) && (
                <span className="font-normal text-[#ffd970]">
                  {" "}· saída {DIR_ARROWS[optionsBuilding.dir]} {DIR_NAMES[optionsBuilding.dir]}
                </span>
              )}
            </p>
            <div className="mt-1.5 flex gap-1.5">
              <button
                type="button"
                role="menuitem"
                aria-label={`Mover ${BUILDING_LABEL[optionsBuilding.kind]} para outro lugar, com tudo dentro`}
                onClick={() => optionsMove(optionsBuilding)}
                className="slot-btn slot-on flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-bold"
              >
                <ToolIcon tool="relocate" />
                Mover
              </button>
              {ROTATABLE_KINDS.includes(optionsBuilding.kind) && (
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`Girar ${BUILDING_LABEL[optionsBuilding.kind]}: saída de ${DIR_NAMES[optionsBuilding.dir]} para ${DIR_NAMES[((optionsBuilding.dir + 1) % 4) as Dir]}`}
                  onClick={() => optionsRotate(optionsBuilding)}
                  className="slot-btn flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-bold"
                >
                  <span aria-hidden className="text-[15px] leading-none">
                    {DIR_ARROWS[optionsBuilding.dir]}→{DIR_ARROWS[((optionsBuilding.dir + 1) % 4) as Dir]}
                  </span>
                  Girar
                </button>
              )}
              {COPYABLE_KINDS.includes(optionsBuilding.kind) && (
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`Copiar receita e ajustes de ${BUILDING_LABEL[optionsBuilding.kind]}`}
                  onClick={() => startCopyConfig(optionsBuilding)}
                  className="slot-btn flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-bold"
                >
                  <span aria-hidden className="text-[15px] leading-none">📋</span>
                  Copiar
                </button>
              )}
              {hasSwitch(optionsBuilding.kind) && (
                <button
                  type="button"
                  role="menuitem"
                  aria-label={optionsBuilding.off ? `Ligar ${BUILDING_LABEL[optionsBuilding.kind]}` : `Desligar ${BUILDING_LABEL[optionsBuilding.kind]}`}
                  aria-pressed={!optionsBuilding.off}
                  onClick={() => {
                    optionsBuilding.off = !optionsBuilding.off;
                    if (optionsBuilding.off) optionsBuilding.state = "desligada";
                    gameAudio.select();
                    saveSoon();
                    setUiTick((v) => v + 1);
                  }}
                  className={`slot-btn flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-bold ${optionsBuilding.off ? "" : "slot-on"}`}
                >
                  <span aria-hidden className="text-[15px] leading-none">⏻</span>
                  {optionsBuilding.off ? "Desligada" : "Ligada"}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                aria-label={`Deletar ${BUILDING_LABEL[optionsBuilding.kind]} com reembolso total`}
                onClick={() => optionsDelete(optionsBuilding)}
                className="title-btn-danger flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px] font-bold"
              >
                <span aria-hidden className="text-[15px] leading-none">🗑</span>
                Deletar
              </button>
            </div>
          </div>
        )}

        {pasteBp && !s.mapMaximized && (
          <div
            role="status"
            aria-label={`Colando blueprint ${pasteBp.name}: ${s.creative ? "grátis no criativo" : `custo ${costText(blueprintCost(pasteBp))}`}. Toque onde quer colar; Girar módulo gira antes.`}
            className="ui-scale absolute left-1/2 top-2 z-30 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-2 rounded-lg border-2 border-[#c9a227] bg-[#2b2f36]/97 px-2.5 py-1.5 shadow-lg"
          >
            <p className="text-[11.5px] font-bold leading-tight">
              ▦ {pasteBp.name} · {pasteBp.w}×{pasteBp.h}
              <span className="block text-[10.5px] font-normal text-white/70">
                {s.creative
                  ? "grátis no Criativo"
                  : Object.keys(missingCost(s, blueprintCost(pasteBp))).length
                    ? `faltam: ${costText(missingCost(s, blueprintCost(pasteBp)))}`
                    : `custo: ${costText(blueprintCost(pasteBp))}`}
                {" · toque onde colar"}
              </span>
            </p>
            <button
              type="button"
              aria-label="Cancelar colar blueprint"
              onClick={() => { setTool("move"); gameAudio.select(); }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/25 bg-black/35 text-[13px] font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {copiedConfig && !s.mapMaximized && (
          <div
            role="status"
            aria-label={`Receita de ${BUILDING_LABEL[copiedConfig.kind]} copiada: ${machineConfigText(copiedConfig)}. Toque noutra igual para aplicar.`}
            className="ui-scale absolute left-1/2 top-2 z-30 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-2 rounded-lg border-2 border-[#c9a227] bg-[#3a3423]/97 px-2.5 py-1.5 shadow-lg"
          >
            <p className="text-[11.5px] font-bold leading-tight text-[#ffd970]">
              📋 {BUILDING_LABEL[copiedConfig.kind]}: {machineConfigText(copiedConfig)}
              <span className="block text-[10.5px] font-normal text-white/70">toque noutra igual para aplicar</span>
            </p>
            <button
              type="button"
              aria-label="Cancelar copiar receita"
              onClick={() => { setCopiedConfig(null); gameAudio.select(); }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/25 bg-black/35 text-[13px] font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {demolishInfo && (
          <div
            role="status"
            aria-label={`Prévia de demolição: ${demolishInfo.text}${demolishInfo.refund ? `, ${demolishInfo.refund}` : ""}${demolishInfo.protectedCount ? `, ${demolishInfo.protectedCount} máquina grande protegida` : ""}. Solte para apagar.`}
            className={`absolute left-1/2 z-30 flex w-max max-w-[94%] -translate-x-1/2 items-center gap-2 rounded-lg border-2 border-[#e5484d]/80 bg-[#3a2226]/97 px-2.5 py-1.5 text-center shadow-lg ${s.mapMaximized ? "top-14" : "top-2"}`}
          >
            <p className="text-[11.5px] font-bold leading-tight">
              🗑 {demolishInfo.text}
              {demolishInfo.refund ? <span className="text-[#ffd970]"> · {demolishInfo.refund}</span> : null}
              {demolishInfo.protectedCount ? (
                <span className="block text-[10.5px] font-normal text-[#f5a54a]">
                  máquina grande protegida no arrasto — toque direto nela
                </span>
              ) : (
                <span className="block text-[10.5px] font-normal text-white/65">solte para apagar</span>
              )}
            </p>
            <button
              type="button"
              aria-label="Cancelar demolição"
              onClick={() => cancelCurrentAction()}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/25 bg-black/35 text-[13px] font-bold"
            >
              ✕
            </button>
          </div>
        )}

        <div className={`absolute right-2 top-12 z-20 flex-col items-end gap-1.5 ${s.mapMaximized || showTitle ? "hidden" : "flex"}`}>
          {stuckMachines.length > 0 && (
            <button
              type="button"
              aria-label={`${stuckMachines.length} máquina(s) travada(s): tocar leva a câmera até a próxima`}
              onClick={goToNextBottleneck}
              className="flex items-center gap-1 rounded-lg border-2 border-[#f0a832]/80 bg-[#3a3423]/92 px-2.5 py-1.5 text-[12px] font-bold text-[#ffd970] shadow-lg active:bg-[#4a4230]"
            >
              ⚠ {stuckMachines.length} gargalo{stuckMachines.length > 1 ? "s" : ""}
            </button>
          )}
          {undoLabel && !selected && (
            <button
              type="button"
              aria-label={`Desfazer ${undoLabel}${undoCount > 1 ? ` (${undoCount} ações no histórico)` : ""}`}
              onClick={undoLast}
              className="flex items-center gap-1 rounded-lg border-2 border-black/65 bg-[#2b2f36]/92 px-2.5 py-1.5 text-[12px] font-bold shadow-lg active:bg-[#3a3f47]"
            >
              ↩ Desfazer{undoCount > 1 ? ` (${undoCount})` : ""}
            </button>
          )}
          {tool !== "move" && !selected && (
            <button
              type="button"
              aria-label="Cancelar ferramenta e voltar para Câmera"
              onClick={() => cancelCurrentAction()}
              className="flex items-center gap-1 rounded-lg border-2 border-black/65 bg-[#2b2f36]/92 px-2.5 py-1.5 text-[12px] font-bold shadow-lg active:bg-[#3a3f47]"
            >
              ✕ {TOOL_META[tool]?.short ?? "Ferramenta"}
            </button>
          )}
        </div>
      </div>

      {/* hotbar: clean category tabs; the centred ▼ handle minimises the
          menu into the quick-slot bar (player-chosen machines), and the
          square ▲ at the right corner expands it back (state saved) */}
      <nav aria-label="Barra de ferramentas de construção" className={`ui-scale z-10 px-2 pb-safe ${s.mapMaximized ? "hidden" : ""}`}>
        {s.hotbarMinimized ? (
          /* minimizado: barra rápida de slots quadrados (estilo
             Minecraft) com as máquinas que o jogador escolheu — no
             celular, 7 slots de ferramenta maiores e o slot 8 vira o
             botão ✎ de editar os outros; em telas maiores, 9 slots +
             ✎ ao lado (os slots 8 e 9 continuam salvos e voltam como
             ferramenta na tela maior) — e o botão de maximizar
             quadrado no canto direito, mesmo estilo de antes (borda
             amarela, ▲), sem texto largo apertando os ícones. Toque
             usa, segurar também troca o slot. */
          <>
          {brushPalette && <div className="mx-auto max-w-xl lg:max-w-2xl">{brushPalette}</div>}
          <div className="hotbar-anim cave-hotbar moon-hotbar beach-hotbar mx-auto flex max-w-xl items-center gap-1 rounded-lg border-2 border-black/70 bg-[#22262c]/97 px-1 py-1 shadow-xl lg:max-w-2xl">
            <div className="grid min-w-0 flex-1 grid-cols-8 gap-[3px] sm:grid-cols-9" role="group" aria-label="Slots rápidos de construção">
              {(() => {
                const slots = quickSlotsOf(s).slice(0, visibleQuickCount);
                const activeIdx =
                  slots[quickSlotIndex] === tool ? quickSlotIndex : slots.indexOf(tool);
                return (
                <>
                {slots.map((id, i) => {
                const lock = toolLock(s, id);
                const cost = toolCost(id, s.worldType);
                const label = TOOL_META[id]?.label ?? id;
                const active = i === activeIdx;
                const afford = !cost || s.creative || canAfford(s, cost);
                return (
                  <button
                    key={i}
                    type="button"
                    title={`${i + 1} · ${label}`}
                    aria-label={`Slot ${i + 1}: ${label}${lock ? `, bloqueado: desbloqueie ${lock}` : cost ? (s.creative ? ", grátis e infinito no criativo" : `, custo ${costText(cost)}`) : ""}. Toque para usar, ${s.creative ? "segure para abrir o inventário criativo neste slot" : "segure para trocar"}`}
                    aria-pressed={active}
                    onPointerDown={(e) => {
                      if (e.button > 0) return;
                      if (quickLongPressRef.current) window.clearTimeout(quickLongPressRef.current.timer);
                      quickLongPressRef.current = {
                        fired: false,
                        timer: window.setTimeout(() => {
                          if (quickLongPressRef.current) quickLongPressRef.current.fired = true;
                          openQuickSlotEditor(i);
                        }, 450),
                      };
                    }}
                    onPointerUp={() => {
                      if (quickLongPressRef.current) window.clearTimeout(quickLongPressRef.current.timer);
                    }}
                    onPointerLeave={() => {
                      if (quickLongPressRef.current) window.clearTimeout(quickLongPressRef.current.timer);
                    }}
                    onPointerCancel={() => {
                      if (quickLongPressRef.current) window.clearTimeout(quickLongPressRef.current.timer);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openQuickSlotEditor(i);
                    }}
                    onClick={() => {
                      if (quickLongPressRef.current?.fired) {
                        quickLongPressRef.current = null;
                        return;
                      }
                      selectQuickSlot(i);
                    }}
                    className={`slot-btn relative flex aspect-square min-h-9 min-w-0 select-none flex-col items-center justify-center rounded-lg px-0 py-0.5 leading-none ${active ? "slot-on" : ""} ${lock && !active ? "opacity-55" : ""}`}
                    style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
                  >
                    <span aria-hidden className={`absolute left-[3px] top-[2px] font-mono text-[8px] font-bold ${active ? "text-black/60" : "text-white/45"}`}>
                      {i + 1}
                    </span>
                    <span className="block [&>svg]:h-[22px] [&>svg]:w-[22px] sm:[&>svg]:h-6 sm:[&>svg]:w-6 lg:[&>svg]:h-7 lg:[&>svg]:w-7">
                      <ToolIcon tool={id} cave={s.worldType} />
                    </span>
                    {lock ? (
                      <span aria-hidden className="absolute bottom-[1px] right-[2px] text-[9px] leading-none">🔒</span>
                    ) : cost ? (
                      <span aria-hidden className={`max-w-full truncate px-0.5 font-mono text-[8px] leading-tight ${active ? "text-black/65" : afford ? "text-white/50" : "text-[#ff9d9d]"}`}>
                        {s.creative ? "∞" : costText(cost)}
                      </span>
                    ) : null}
                  </button>
                );
                })}
                {/* celular: o slot 8 é o botão de editar as máquinas dos
                    outros slots — mesmo quadrado dos slots, ✎ amarelo e
                    "editar" embaixo para ler de primeira; abre o editor
                    já no slot atual (ou no 1º) e lá o jogador toca no
                    slot que quer trocar e escolhe a máquina. No Criativo
                    ele vira o botão ✦ "itens" do inventário criativo */}
                {phoneScreen && (
                  <button
                    type="button"
                    title={s.creative ? "8 · Inventário criativo" : "8 · Editar slots"}
                    aria-label={s.creative ? "Slot 8: abrir o inventário criativo para pegar máquinas e ferramentas" : "Slot 8: editar slots rápidos, escolher a máquina de cada slot"}
                    onClick={() => openQuickSlotEditor(Math.min(activeQuickSlotIndex(), 6))}
                    className="slot-btn relative flex aspect-square min-h-9 min-w-0 select-none flex-col items-center justify-center rounded-lg px-0 py-0.5 leading-none text-[#ffd970]"
                    style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
                  >
                    <span aria-hidden className="absolute left-[3px] top-[2px] font-mono text-[8px] font-bold text-white/45">
                      8
                    </span>
                    <span aria-hidden className="block text-[20px] font-bold leading-none">{s.creative ? "✦" : "✎"}</span>
                    <span aria-hidden className="max-w-full truncate px-0.5 text-[8px] font-bold leading-tight text-white/60">
                      {s.creative ? "itens" : "editar"}
                    </span>
                  </button>
                )}
                </>
                );
              })()}
            </div>
            {/* ✎ ao lado só em telas maiores: no celular ele é o próprio
                slot 8 da barra, para não apertar os slots */}
            <button
              type="button"
              aria-label={s.creative ? "Abrir o inventário criativo para pegar máquinas e ferramentas" : "Editar slots rápidos: escolher a máquina de cada slot"}
              title={s.creative ? "Inventário criativo" : "Editar slots"}
              onClick={() => openQuickSlotEditor(activeQuickSlotIndex())}
              className="hidden h-11 w-10 shrink-0 place-items-center rounded-md border-2 border-black/65 bg-[#2b2f36] text-[15px] text-white/85 shadow-lg active:bg-[#3a3f47] sm:grid lg:h-12"
            >
              <span aria-hidden>{s.creative ? "✦" : "✎"}</span>
            </button>
            {/* maximizar: quadrado no canto direito, mesmo estilo visual
                de antes (fundo escuro, borda amarela, ▲ amarelo), sem o
                texto largo que agrupava os ícones no celular */}
            <button
              type="button"
              aria-label={s.creative ? "Abrir o inventário criativo: todas as máquinas e ferramentas" : "Expandir menu de máquinas: mostrar menu"}
              aria-expanded={false}
              title={s.creative ? "Inventário criativo" : "Mostrar menu"}
              onClick={toggleHotbar}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md border-2 border-[#c9a227]/80 bg-[#2b2f36]/97 text-[15px] font-bold text-[#ffd970] shadow-lg active:bg-[#3a3f47] sm:h-11 sm:w-11 lg:h-12 lg:w-12"
            >
              <span aria-hidden>▲</span>
            </button>
          </div>
          </>
        ) : s.creative ? (
          /* inventário criativo (só Criativo, estilo Minecraft): grade
             grande de slots quadrados com tudo liberado e grátis,
             abas com ícone no topo, busca e rolagem limpa — sem a
             barra fixa embaixo, a grade ganha o espaço. Toque num
             item e ele cai no slot mirado, já na mão; arraste o item
             (mouse, dedo ou A do controle) e a barra aparece embaixo
             como destino, para soltar no slot que quiser. ▼ fecha e
             volta ao mapa. O Normal segue nas abas de sempre. */
          (() => {
            const query = normalizeSearch(creativeSearch.trim());
            const extraIds = (CATEGORIES.find((c) => c.id === "extra")?.tools ?? []).filter(
              (id) => id !== "move",
            );
            const tabTools =
              creativeTab === "all"
                ? [...QUICK_SLOT_CHOICES, "blueprint"]
                : creativeTab === "extra"
                  ? extraIds
                  : (CATEGORIES.find((c) => c.id === creativeTab)?.tools ?? []).filter(
                      (id) => creativeTab === "edit" || id !== "move",
                    );
            const labelOf = (id: string) =>
              TOOL_META[id]?.label ?? extraLabel(id);
            const shortOf = (id: string) =>
              TOOL_META[id]?.short ?? extraLabel(id);
            const matches = (id: string) => {
              const cats = CATEGORIES.filter((c) => c.tools.includes(id))
                .map((c) => c.label)
                .join(" ");
              return normalizeSearch(`${labelOf(id)} ${shortOf(id)} ${cats}`).includes(query);
            };
            const items = (query
              ? [...QUICK_SLOT_CHOICES, ...extraIds].filter(matches)
              : tabTools
            ).filter((id) => toolAllowedInWorld(s.worldType, id));
            const target = Math.min(quickSlotIndex, visibleQuickCount - 1);
            const barSlots = quickSlotsOf(s).slice(0, visibleQuickCount);
            const primaryItemId =
              items.find((id) => !EXTRA_ACTION_SET.has(id)) ?? items[0];
            const dragLabel = creativeDrag ? labelOf(creativeDrag.id) : "";
            return (
              <>
              <div
                data-pad-scope
                data-creative-inventory="true"
                role="group"
                aria-label="Inventário criativo"
                className="hotbar-anim relative mx-auto flex h-[min(64dvh,600px)] max-w-xl flex-col rounded-xl border-2 border-black/70 bg-[#22262c]/97 px-2 pb-2 pt-2 shadow-xl lg:max-w-3xl"
              >
                <div className="flex items-center gap-2">
                  <p className="shrink-0 text-[13px] font-bold text-[#ffd970]">
                    <span aria-hidden>✦ </span>Inventário criativo
                  </p>
                  <span aria-hidden className="hidden shrink-0 rounded bg-[#c9a227] px-1.5 py-px font-mono text-[10px] font-bold text-black min-[480px]:inline">
                    ∞ grátis
                  </span>
                  <div className="relative min-w-0 flex-1">
                    <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                      <circle cx="11" cy="11" r="7" />
                      <path d="m20 20-3.8-3.8" />
                    </svg>
                    <input
                      type="text"
                      inputMode="search"
                      autoComplete="off"
                      value={creativeSearch}
                      onChange={(e) => setCreativeSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.currentTarget.blur();
                          toggleHotbar();
                        } else if (e.key === "Enter") {
                          const first = items.find((id) => !EXTRA_ACTION_SET.has(id));
                          if (first) pickCreativeItem(first, target);
                        }
                      }}
                      placeholder="Buscar…"
                      aria-label="Buscar máquina ou ferramenta no inventário criativo"
                      className="h-9 min-h-0 w-full rounded-md border-2 border-black/65 bg-[#171a1f] pl-8 pr-8 text-[13px] font-bold text-white placeholder:font-normal placeholder:text-white/40 outline-none focus:border-[#c9a227]/80"
                    />
                    {creativeSearch && (
                      <button
                        type="button"
                        aria-label="Limpar a busca do inventário criativo"
                        onClick={() => setCreativeSearch("")}
                        className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-[13px] font-bold text-white/60 active:bg-[#3a3f47]"
                      >
                        <span aria-hidden>✕</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar o inventário criativo e voltar ao mapa"
                    aria-expanded={true}
                    title="Fechar inventário"
                    onClick={toggleHotbar}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-md border-2 border-[#c9a227]/80 bg-[#2b2f36] text-[14px] font-bold text-[#ffd970] shadow-lg active:bg-[#3a3f47]"
                  >
                    <span aria-hidden>▼</span>
                  </button>
                </div>
                <div className="mt-2 flex gap-1" role="tablist" aria-label="Abas do inventário criativo">
                  {visibleCreativeTabs(s.worldType).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={!query && creativeTab === t.id}
                      aria-label={`Aba ${t.label} do inventário criativo`}
                      onClick={() => {
                        setCreativeTab(t.id);
                        setCreativeSearch("");
                        gameAudio.select();
                      }}
                      className={`slot-btn flex min-w-0 flex-1 flex-col items-center justify-center gap-px rounded-t-lg px-0 py-1 leading-none ${!query && creativeTab === t.id ? "slot-on" : ""}`}
                    >
                      <span aria-hidden className="block [&>svg]:h-5 [&>svg]:w-5">
                        <ToolIcon tool={t.icon} cave={s.worldType} />
                      </span>
                      <span aria-hidden className="max-w-full truncate text-[9px] font-bold tracking-tight">
                        {t.short}
                      </span>
                    </button>
                  ))}
                </div>
                {(tool === "terrainBrush" || creativeTab === "map") && brushPalette}
                <p className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] font-bold leading-tight text-white/55">
                  <span className="min-w-0 truncate">
                    {padActive
                      ? "🎮 A pega o item · D-pad escolhe o slot · A coloca · B cancela"
                      : phoneScreen
                        ? "Toque pega · segure e arraste até o slot que quiser"
                        : "Clique pega · arraste até o slot que quiser"}
                  </span>
                  <span className="shrink-0 font-normal text-white/40">
                    toque → slot {target + 1}
                  </span>
                </p>
                <div
                  ref={creativeGridRef}
                  className="creative-scroll mt-1 min-h-0 flex-1 overflow-y-auto rounded-lg border-2 border-black/60 bg-[#1a1d22] p-1.5"
                  role="group"
                  aria-label={
                    query
                      ? `Resultados da busca por ${creativeSearch.trim()} no inventário criativo`
                      : `Grade da aba ${CREATIVE_TABS.find((t) => t.id === creativeTab)?.label ?? "Tudo"} do inventário criativo`
                  }
                >
                  {items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                      <p className="text-[13px] font-bold text-white/75">
                        Nada com “{creativeSearch.trim()}” no inventário.
                      </p>
                      <button
                        type="button"
                        aria-label="Limpar a busca e mostrar tudo de novo"
                        onClick={() => setCreativeSearch("")}
                        className="action-btn"
                      >
                        Mostrar tudo
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-1 sm:grid-cols-7 lg:grid-cols-9">
                      {items.map((id) => {
                        const isExtra = EXTRA_ACTION_SET.has(id);
                        const active =
                          tool === id ||
                          (id === "sound" && s.soundOn) ||
                          (id === "robot" && s.robotEnabled) ||
                          (id === "dpad" && s.showDpad) ||
                          (id === "daynight" && s.fixDay);
                        const draggingThis = creativeDrag?.id === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            data-creative-item={id}
                            data-creative-draggable={!isExtra ? "1" : undefined}
                            data-pad-primary={id === primaryItemId ? "true" : undefined}
                            title={labelOf(id)}
                            aria-label={
                              isExtra
                                ? labelOf(id)
                                : `Pegar ${labelOf(id)}, grátis e infinito: toque coloca no slot ${target + 1} da barra; arraste para escolher outro slot`
                            }
                            aria-pressed={active}
                            onPointerDown={
                              !isExtra
                                ? (e) => creativeItemPointerDown(e, id)
                                : undefined
                            }
                            onPointerMove={
                              !isExtra ? creativeItemPointerMove : undefined
                            }
                            onPointerUp={
                              !isExtra ? creativeItemPointerUp : undefined
                            }
                            onPointerCancel={
                              !isExtra ? creativeItemPointerCancel : undefined
                            }
                            onContextMenu={
                              !isExtra ? (e) => e.preventDefault() : undefined
                            }
                            onClick={() => {
                              if (Date.now() < creativeSuppressClickUntilRef.current) return;
                              if (isExtra) onExtraAction(id);
                              else pickCreativeItem(id, target);
                            }}
                            className={`slot-btn relative flex aspect-square min-w-0 select-none flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 leading-none ${active || draggingThis ? "slot-on" : ""} ${draggingThis ? "scale-95 opacity-50" : ""}`}
                            style={{
                              touchAction: isExtra ? "manipulation" : "none",
                              WebkitTouchCallout: "none",
                            }}
                          >
                            {!isExtra && (
                              <span aria-hidden className="absolute right-[3px] top-[2px] font-mono text-[9px] font-bold text-[#ffd970]/80">
                                ∞
                              </span>
                            )}
                            <span aria-hidden className="block [&>svg]:h-7 [&>svg]:w-7">
                              <ToolIcon tool={id} cave={s.worldType} />
                            </span>
                            <span aria-hidden className="line-clamp-2 max-w-full text-center text-[9.5px] font-bold leading-[1.05] tracking-tight">
                              {shortOf(id)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                {creativeDrag && (
                  /* barra destino: só aparece arrastando/carregando,
                     sobre a parte de baixo da grade (sem empurrar o
                     layout); slot sob o dedo/cursor/foco em amarelo */
                  <div
                    data-creative-tray="true"
                    role="group"
                    aria-label={`Sua barra rápida: solte ${dragLabel} no slot que quiser`}
                    className="hotbar-anim absolute inset-x-2 bottom-2 z-20 rounded-xl border-2 border-[#c9a227]/80 bg-[#22262c]/98 p-2 shadow-2xl"
                  >
                    <p className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-bold leading-tight">
                      <span className="min-w-0 truncate text-[#ffd970]">
                        ✦ {dragLabel} →{" "}
                        {creativeDrag.hoverSlot !== null
                          ? `slot ${creativeDrag.hoverSlot + 1}`
                          : "escolha o slot"}
                      </span>
                      <span className="shrink-0 font-normal text-white/50">
                        {creativeDrag.source === "pad"
                          ? "A coloca · B cancela"
                          : "solte fora para cancelar"}
                      </span>
                    </p>
                    <div
                      className={`grid gap-[3px] ${phoneScreen ? "grid-cols-7" : "grid-cols-9"}`}
                    >
                      {barSlots.map((id, i) => (
                        <button
                          key={i}
                          type="button"
                          data-creative-slot={i}
                          title={`${i + 1} · ${labelOf(id)}`}
                          aria-label={`Slot ${i + 1} da barra: ${labelOf(id)}${i === creativeDrag.hoverSlot ? `, solte aqui para colocar ${dragLabel}` : ""}`}
                          aria-pressed={i === creativeDrag.hoverSlot}
                          onClick={() => placeCreativeDrag(i)}
                          className={`slot-btn relative flex aspect-square min-h-9 min-w-0 select-none flex-col items-center justify-center rounded-lg px-0 py-0.5 leading-none ${i === creativeDrag.hoverSlot ? "slot-on scale-[1.05]" : ""}`}
                          style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
                        >
                          <span aria-hidden className={`absolute left-[3px] top-[2px] font-mono text-[8px] font-bold ${i === creativeDrag.hoverSlot ? "text-black/60" : "text-white/45"}`}>
                            {i + 1}
                          </span>
                          <span aria-hidden className="block [&>svg]:h-[22px] [&>svg]:w-[22px]">
                            <ToolIcon tool={id} cave={s.worldType} />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {creativeDrag?.source === "pointer" && rootRef.current
                ? createPortal(
                    <div
                      aria-hidden
                      ref={(el) => {
                        creativeGhostRef.current = el;
                        if (el) {
                          const pos = creativeGhostPosRef.current;
                          el.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, -140%)`;
                        }
                      }}
                      className="pointer-events-none fixed left-0 top-0 z-[80] flex items-center gap-1.5 rounded-lg border-2 border-[#ffc93c] bg-[#22262c]/97 px-2 py-1.5 text-[#ffd970] shadow-2xl will-change-transform"
                    >
                      <span className="block [&>svg]:h-6 [&>svg]:w-6">
                        <ToolIcon tool={creativeDrag.id} cave={s.worldType} />
                      </span>
                      <span className="max-w-[140px] truncate text-[11px] font-bold text-white">
                        {shortOf(creativeDrag.id)}
                      </span>
                    </div>,
                    rootRef.current,
                  )
                : null}
              </>
            );
          })()
        ) : (
        <div className="hotbar-anim cave-hotbar moon-hotbar beach-hotbar relative mx-auto max-w-xl rounded-xl border-2 border-black/70 bg-[#22262c]/97 px-1.5 pb-1.5 pt-[26px] shadow-xl lg:max-w-2xl">
          <button
            type="button"
            aria-label="Minimizar menu de máquinas"
            aria-expanded={true}
            onClick={toggleHotbar}
            className="absolute -top-[18px] left-1/2 z-20 flex h-10 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md border-2 border-[#c9a227]/80 bg-[#2b2f36] px-4 text-[13px] font-bold text-[#ffd970] shadow-lg active:bg-[#3a3f47]"
          >
            <span aria-hidden>▼</span> Minimizar menu
          </button>
          {brushPalette}
          <div className="mb-1.5 flex gap-1" role="tablist" aria-label="Categorias de ferramentas">
            {visibleCategories(s.worldType).map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={category === c.id}
                aria-label={`Categoria ${c.label}`}
                onClick={() => { setCategory(c.id); gameAudio.select(); }}
                className={`slot-btn min-w-0 flex-1 whitespace-nowrap rounded-lg px-0 py-1.5 text-[10px] font-bold tracking-tight ${category === c.id ? "slot-on" : ""}`}
              >
                {c.short}
              </button>
            ))}
          </div>
          <div className={`grid gap-1 ${(() => { const n = (CATEGORIES.find((c) => c.id === category)?.tools ?? []).filter((id) => toolAllowedInWorld(s.worldType, id)).length; return n > 10 ? "grid-cols-6" : n > 7 ? "grid-cols-5" : "grid-cols-7"; })()}`}>
            {(CATEGORIES.find((c) => c.id === category)?.tools ?? []).filter((id) => toolAllowedInWorld(s.worldType, id)).map((id) => {
              const isExtraAction = ["blueprint", "sound", "daynight", "help", "progress", "orders", "achievements", "dpad", "report", "robot"].includes(id);
              const lock = isExtraAction ? null : toolLock(s, id);
              const active =
                tool === id ||
                (id === "blueprint" && (tool === "blueprintSelect" || tool === "blueprintPaste")) ||
                (id === "sound" && s.soundOn) ||
                (id === "robot" && s.robotEnabled) ||
                (id === "dpad" && s.showDpad) ||
                (id === "daynight" && s.fixDay);
              const cost = toolCost(id, s.worldType);
              const label = isExtraAction
                ? ({ progress: `Progresso e pesquisas, níveis 1 a ${maxLevelFor(s.worldType)}`, report: "Relatório da fábrica: redes, produção e gargalos", robot: s.robotEnabled ? `Robôs ajudantes ligados (${s.robots.length}), toque para desligar todos` : "Robôs ajudantes desligados, toque para ligar", orders: "Entregas", achievements: "Conquistas", dpad: s.showDpad ? "D-pad ligado, toque para desligar" : "D-pad desligado, toque para ligar", sound: s.soundOn ? "Som ligado" : "Som desligado", daynight: s.fixDay ? "Dia fixo" : "Dia e noite", blueprint: "Blueprints", help: "Ajuda" } as Record<string, string>)[id] ?? extraLabel(id)
                : TOOL_META[id]?.label ?? id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={lock ? `${label}, bloqueado: desbloqueie ${lock}` : cost ? `${label}, custo ${costText(cost)}` : label}
                  aria-pressed={active}
                  onClick={() => {
                    if (isExtraAction || lock) { onExtraAction(id); return; }
                    const qi = quickSlotsOf(s).indexOf(id);
                    if (qi >= 0) setQuickSlotIndex(qi);
                    setTool(id as Tool);
                  }}
                  className={`slot-btn flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[10px] font-bold leading-none tracking-tight ${active ? "slot-on" : ""}`}
                >
                  <ToolIcon tool={id} cave={s.worldType} />
                  <span className="max-w-full truncate">{lock ? "🔒 " : ""}{isExtraAction ? extraLabel(id) : TOOL_META[id]?.short}</span>
                  {cost && <span className={`max-w-full truncate font-mono text-[8.5px] font-normal ${active ? "text-black/60" : "text-white/55"}`}>{s.creative ? "grátis" : costText(cost)}</span>}
                </button>
              );
            })}
          </div>
        </div>
        )}
      </nav>

      {/* editor dos slots rápidos: escolher o que fica em cada um dos 9
          slots da barra minimizada (só ferramentas já liberadas) */}
      {quickEditSlot !== null && (() => {
        const slots = quickSlotsOf(s);
        const current = slots[quickEditSlot] ?? "move";
        const allowedChoices = QUICK_SLOT_CHOICES.filter((id) => toolAllowedInWorld(s.worldType, id));
        const unlocked = allowedChoices.filter((id) => !toolLock(s, id));
        const lockedCount = allowedChoices.length - unlocked.length;
        return (
          <Overlay label="Editar slots rápidos" onClose={() => setQuickEditSlot(null)}>
            <h2 className="text-xl font-bold">
              Slot {quickEditSlot + 1} · {TOOL_META[current]?.label ?? current}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-white/65">
              Toque no slot que quer trocar (linha abaixo) e depois numa máquina ou
              ferramenta liberada para deixar nele. Segurar um slot na barra também
              abre aqui. As escolhas ficam salvas neste mundo.
              {phoneScreen
                ? " No celular a barra mostra os slots 1 a 7 e o slot 8 é o botão ✎ de editar; os slots 8 e 9 continuam salvos aqui e aparecem como máquina em telas maiores."
                : " Em telas maiores a barra mostra os 9 slots; no celular, os slots 1 a 7, com o slot 8 virando o botão ✎ de editar."}
            </p>
            <div className="mt-3 grid grid-cols-9 gap-1" role="group" aria-label="Escolher qual slot editar">
              {slots.map((id, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Editar slot ${i + 1}: ${TOOL_META[id]?.label ?? id}${phoneScreen && i >= 7 ? ", aparece como máquina em telas maiores" : ""}`}
                  aria-pressed={i === quickEditSlot}
                  onClick={() => { setQuickEditSlot(i); gameAudio.select(); }}
                  className={`slot-btn relative flex aspect-square min-h-9 min-w-0 flex-col items-center justify-center rounded-lg leading-none ${i === quickEditSlot ? "slot-on" : ""} ${phoneScreen && i >= 7 ? "opacity-55" : ""}`}
                >
                  <span aria-hidden className={`absolute left-[3px] top-[2px] font-mono text-[8px] font-bold ${i === quickEditSlot ? "text-black/60" : "text-white/45"}`}>
                    {i + 1}
                  </span>
                  <span className="block [&>svg]:h-[18px] [&>svg]:w-[18px]">
                    <ToolIcon tool={id} cave={s.worldType} />
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 grid max-h-[44vh] grid-cols-4 gap-1.5 overflow-y-auto pr-1 min-[480px]:grid-cols-5">
              {unlocked.map((id) => {
                const cost = toolCost(id, s.worldType);
                const selected = id === current;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Colocar ${TOOL_META[id]?.label ?? id} no slot ${quickEditSlot + 1}${cost ? `, custo ${costText(cost)}` : ""}`}
                    aria-pressed={selected}
                    onClick={() => assignQuickSlot(quickEditSlot, id)}
                    className="select-btn flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-[10px] leading-none tracking-tight"
                  >
                    <ToolIcon tool={id} cave={s.worldType} />
                    <span className="max-w-full truncate">{TOOL_META[id]?.short ?? id}</span>
                    {cost && (
                      <span className="select-sub max-w-full truncate font-mono text-[8.5px] font-normal">
                        {s.creative ? "grátis" : costText(cost)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {lockedCount > 0 && (
              <p className="mt-2 text-[12px] text-white/50">
                🔒 Mais {lockedCount} máquinas/ferramentas ainda bloqueadas — elas aparecem
                aqui quando o nível ou a pesquisa liberar.
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                aria-label="Restaurar os 9 slots rápidos para o padrão"
                onClick={resetQuickSlots}
                className="action-btn flex-1"
              >
                Restaurar padrão
              </button>
              <button
                type="button"
                aria-label="Fechar o editor de slots rápidos"
                onClick={() => setQuickEditSlot(null)}
                className="action-btn slot-on flex-1"
              >
                Pronto
              </button>
            </div>
          </Overlay>
        );
      })()}

      {/* overlays */}
      {tutorialStep !== null && (
        <Overlay label="Tutorial">
          {(() => {
            const tutorial = s.worldType === "cave" ? TUTORIAL_CAVE
              : s.worldType === "moon" ? TUTORIAL_MOON
              : s.worldType === "beach" ? TUTORIAL_BEACH
              : s.worldType === "custom" ? TUTORIAL_CUSTOM
              : TUTORIAL;
            const step = tutorial[tutorialStep] ?? tutorial[0]!;
            return (
              <>
                <p className="font-mono text-[12px] text-white/55">Passo {tutorialStep + 1} de {tutorial.length}</p>
                <h2 className="mt-1 text-xl font-bold">{step.title}</h2>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/85">{step.body}</p>
                <div className="mt-4 flex gap-2">
                  <button type="button" aria-label="Pular tutorial" onClick={finishTutorial} className="action-btn flex-1">Pular</button>
                  {tutorialStep < tutorial.length - 1 ? (
                    <button type="button" aria-label="Próximo passo do tutorial" onClick={() => setTutorialStep(tutorialStep + 1)} className="action-btn slot-on flex-1">Próximo</button>
                  ) : (
                    <button type="button" aria-label="Começar a jogar" onClick={finishTutorial} className="action-btn slot-on flex-1">Começar a construir!</button>
                  )}
                </div>
                <p className="mt-3 text-center text-[12px] text-white/50"><a href="https://github.com/RichardLeichter" target="_blank" rel="noreferrer" aria-label="Criado por r_leichter — abrir GitHub do criador em nova aba" className="underline decoration-white/30 underline-offset-2 active:text-white/80">Criado por r_leichter</a></p>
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
            <button
              type="button"
              aria-label={nativeFullscreen || expandedFallback ? "Sair da tela cheia" : "Entrar em tela cheia"}
              aria-pressed={nativeFullscreen || expandedFallback}
              onClick={() => void toggleFullscreen()}
              className="action-btn !py-3 text-left"
            >
              <span className="flex items-center justify-between gap-3">
                <span>⛶ Tela cheia</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${nativeFullscreen || expandedFallback ? "bg-[#c9a227] text-black" : "bg-black/40 text-white/55"}`}>
                  {nativeFullscreen || expandedFallback ? "ligada" : "desligada"}
                </span>
              </span>
              <span className="mt-0.5 block text-[12px] font-normal text-white/60">
                Só sai tocando aqui de novo ou com Esc no PC. Arrastar e dar zoom não sai.
              </span>
            </button>
            <button type="button" aria-label={paused ? "Continuar a simulação pelo menu" : "Pausar a simulação pelo menu"} onClick={() => { setPaused(!paused); gameAudio.select(); }} className="action-btn !py-3 text-left">{paused ? "▶ Continuar simulação" : "❚❚ Pausar simulação"}</button>
            <button type="button" aria-label="Rever tutorial" onClick={() => { setOverlay(null); setTutorialStep(0); }} className="action-btn !py-3 text-left">Rever tutorial</button>
            <button type="button" aria-label="Abrir painel de produção" onClick={() => setOverlay("production")} className="action-btn !py-3 text-left">Produção e gráfico</button>
            <button type="button" aria-label="Abrir blueprints" onClick={() => setOverlay("blueprints")} className="action-btn !py-3 text-left">Blueprints ({s.blueprints.length})</button>
            <button type="button" aria-label="Buscar máquina no mapa" onClick={() => setOverlay("search")} className="action-btn !py-3 text-left">🔎 Buscar máquina — ir até ela no mapa</button>
            <button type="button" aria-label="Abrir progresso e pesquisas" onClick={() => setOverlay("progress")} className="action-btn !py-3 text-left">Progresso — {WORLD_TYPE_LABEL[s.worldType]} · nível {s.level}/{maxLevelFor(s.worldType)} · {s.creative ? "✦ criativo, pesquisas liberadas" : `pesquisas ${researchForWorld(s.worldType).filter((r) => s.research.includes(r.id)).length}/${researchForWorld(s.worldType).length}`}{s.freeMode ? " · 🌟 modo livre" : ""}</button>
            <button type="button" aria-label="Abrir pedidos de entrega" onClick={() => setOverlay("orders")} className="action-btn !py-3 text-left">Entregas — pedido: {s.delivery.need} {ITEM_SHORT[s.delivery.item]} ({s.delivery.delivered}/{s.delivery.need})</button>
            <button type="button" aria-label="Abrir conquistas" onClick={() => setOverlay("achievements")} className="action-btn !py-3 text-left">Conquistas ({achievementsForWorld(s.worldType).filter((a) => s.achievements.includes(a.id)).length}/{achievementsForWorld(s.worldType).length})</button>
            <button type="button" aria-label="Abrir relatório da fábrica" onClick={() => setOverlay("report")} className="action-btn !py-3 text-left">Relatório da fábrica — redes e gargalos</button>
            <button type="button" aria-label="Abrir ajuda" onClick={() => { setHelpFromTitle(false); setOverlay("help"); }} className="action-btn !py-3 text-left">Ajuda — como jogar</button>
            <button type="button" aria-label="Abrir manual de máquinas, itens e minérios" onClick={() => { setHelpFromTitle(false); setOverlay("manual"); }} className="action-btn !py-3 text-left">📖 Manual — máquinas, itens e minérios</button>
            <h3 className="mt-2 text-[13px] font-bold uppercase tracking-wide text-white/55">⚙ Configurações</h3>
            {settingsList}
            <button type="button" aria-label="Salvar agora" onClick={() => saveNow()} className="action-btn !py-3 text-left">Salvar agora</button>
            <button
              type="button"
              aria-label="Abrir mundos salvos para trocar de slot"
              onClick={() => { saveNow(); setOverlay(null); setShowTitle(true); setTitlePanel("saves"); void refreshSlots(); }}
              className="action-btn !py-3 text-left"
            >
              💾 Mundos salvos — slot {currentSlot} aberto, {slots.length} mundo(s)
            </button>
            <button type="button" aria-label="Começar um novo mundo" onClick={() => { openConfirmNew(); setOverlay("confirmNew"); }} className="title-btn-danger !py-3 text-left text-[#ffb3b5]">Novo mundo…</button>
          </div>
          <p className="mt-4 text-center text-[12px] text-white/50">BoxFactory · <a href="https://github.com/RichardLeichter" target="_blank" rel="noreferrer" aria-label="Criado por r_leichter — abrir GitHub do criador em nova aba" className="underline decoration-white/30 underline-offset-2 active:text-white/80">Criado por r_leichter</a></p>
        </Overlay>
      )}

      {overlay === "confirmNew" && (
        <Overlay label="Confirmar novo mundo" onClose={() => setOverlay("menu")} closeButtonClassName="title-btn grid h-10 w-10 place-items-center text-[15px] font-bold">
          <h2 className="text-xl font-bold">Começar um novo mundo?</h2>
          <p className="mt-2 text-[14.5px] text-white/85">
            O slot {currentSlot} continua salvo: crie o novo num slot vazio, ou apague o atual e recomece nele.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {biomePicker}
            {modePicker}
            {seedRow}
          </div>
          <div className="mt-4 flex flex-col gap-3">
            {slots.length < MAX_SLOTS && (
              <button
                type="button"
                aria-label="Novo mundo em slot vazio, mantendo o atual"
                disabled={!canCreateWorld || slotBusy}
                onClick={() => {
                  if (pendingCreative === null || pendingWorldType === null || !seedValid) return;
                  const empty = Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).find(
                    (slot) => !slots.some((entry) => entry.slot === slot),
                  );
                  if (empty) void createInSlot(empty, pendingCreative, pendingWorldType);
                }}
                className="title-btn-primary w-full px-4 py-3.5 disabled:opacity-60"
              >
                <span className="block text-[15px] font-black leading-tight">Criar mundo em slot vazio</span>
                <span className="block text-[12px] font-bold text-black/65">{createSummary} · mantém o atual</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Apagar o mundo atual e recomeçar nele"
              disabled={!canCreateWorld}
              onClick={() => { if (pendingCreative !== null && pendingWorldType !== null && seedValid) newWorld(false, currentSlotRef.current, pendingCreative, pendingWorldType); }}
              className="title-btn-danger w-full px-4 py-3.5 text-[15.5px] font-bold"
            >
              Apagar o atual e recomeçar
            </button>
            <button type="button" aria-label="Cancelar novo mundo" onClick={() => setOverlay("menu")} className="title-btn w-full px-4 py-3.5 text-[15.5px] font-bold">Cancelar</button>
          </div>
        </Overlay>
      )}

      {overlay === "search" && (
        <Overlay label="Buscar máquina" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">🔎 Buscar máquina</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            Toque num tipo para ir até ele no mapa. Tocando de novo, vai para a próxima igual.
          </p>
          <label className="mt-3 block text-[13px] font-bold text-white/80">
            Procurar
            <input
              type="search"
              value={machineSearch}
              maxLength={40}
              placeholder="fornalha, baú, gerador…"
              aria-label="Procurar máquina por nome"
              onChange={(e) => setMachineSearch(e.target.value)}
              className="mt-1 w-full rounded-lg border-2 border-black/60 bg-[#22262c] px-3 py-2.5 text-[15px] text-white outline-none focus:border-[#c9a227]"
            />
          </label>
          <div className="mt-3 max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
            {searchMachines(s, machineSearch).length === 0 && (
              <p className="rounded-lg bg-black/25 px-3 py-3 text-[13.5px] text-white/70">
                {s.buildings.length === 0
                  ? "Nenhuma máquina construída ainda — monte a primeira e ela aparece aqui."
                  : `Nada com “${machineSearch}” na fábrica.`}
              </p>
            )}
            {searchMachines(s, machineSearch).map((g) => (
              <button
                key={g.kind}
                type="button"
                aria-label={`Ir até ${g.label}: ${g.buildings.length} na fábrica, tocar vai para a próxima`}
                onClick={() => {
                  const idx = (searchCycleRef.current.get(g.kind) ?? -1) + 1;
                  searchCycleRef.current.set(g.kind, idx);
                  const target = g.buildings[idx % g.buildings.length]!;
                  setOverlay(null);
                  setTool("move");
                  goToBuilding(target);
                  showToast(`🔎 ${g.label} ${(idx % g.buildings.length) + 1} de ${g.buildings.length} · ${target.state}`);
                }}
                className="action-btn flex w-full items-center justify-between gap-3 !py-2.5 text-left"
              >
                <span>{g.label}</span>
                <span className="shrink-0 rounded bg-black/40 px-2 py-0.5 font-mono text-[11px] font-bold text-[#ffd970]">
                  ×{g.buildings.length} · Ir →
                </span>
              </button>
            ))}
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
            className="action-btn mt-3 w-full slot-on !py-3 "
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
              <div key={bp.id} className={`rounded-lg border-2 bg-[#33383f] p-2.5 ${selectedBpId === bp.id ? "border-[#c9a227]" : "border-white/12"}`}>
                <p className="text-[15px] font-bold">{bp.name}{selectedBpId === bp.id ? <span className="ml-2 rounded bg-[#c9a227] px-1.5 py-0.5 font-mono text-[10px] font-bold text-black">na mão</span> : null}</p>
                <p className="font-mono text-[12px] text-white/65">
                  {bp.w}×{bp.h} · {bp.buildings.length} máquinas · {bp.belts.length} esteiras{(bp.pipes?.length ?? 0) > 0 ? ` · ${bp.pipes?.length} canos` : ""}{(bp.rails?.length ?? 0) > 0 ? ` · ${bp.rails?.length} trilhos` : ""}{(bp.cables?.length ?? 0) > 0 ? ` · ${bp.cables?.length} cabos` : ""} · {s.creative ? "grátis no Criativo" : `custo ${costText(blueprintCost(bp))}`}
                </p>
                {!s.creative && Object.keys(missingCost(s, blueprintCost(bp))).length > 0 && (
                  <p className="font-mono text-[12px] font-bold text-[#ff8589]">
                    faltam: {costText(missingCost(s, blueprintCost(bp)))}
                  </p>
                )}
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
                    className="action-btn slot-on flex-1"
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
                    className="title-btn-danger text-[#ffb3b5]"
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
            {pendingBp.w}×{pendingBp.h} · {pendingBp.buildings.length} máquinas · {pendingBp.belts.length} esteiras{(pendingBp.pipes?.length ?? 0) > 0 ? ` · ${pendingBp.pipes?.length} canos` : ""}{(pendingBp.rails?.length ?? 0) > 0 ? ` · ${pendingBp.rails?.length} trilhos` : ""}{(pendingBp.cables?.length ?? 0) > 0 ? ` · ${pendingBp.cables?.length} cabos` : ""} · custo ao colar: {s.creative ? "grátis no Criativo" : costText(blueprintCost(pendingBp))}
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
              className="action-btn slot-on flex-1"
            >
              Salvar
            </button>
          </div>
        </Overlay>
      )}

      {overlay === "progress" && (
        <Overlay label="Progresso e pesquisas" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Progresso · {WORLD_TYPE_LABEL[s.worldType]} · nível {s.level} de {maxLevelFor(s.worldType)}</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            A grade de evolução: cada nível traz uma energia nova, recursos e máquinas.
            Entregue o objetivo do nível atual no Terminal de entregas para destravar o próximo — sem prazo e sem punição.
          </p>
          {s.creative && (
            <div className="mt-2 rounded-lg border-2 border-[#ffc93c]/70 bg-[#3a3423] p-2.5">
              <p className="text-[14px] font-bold text-[#ffd970]">✦ Mundo criativo — construções e pesquisas liberadas e grátis.</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-white/75">
                Objetivos de nível, pedidos, missões, conquistas e o final ficam pausados neste mundo
                (o modo foi escolhido na criação e é definitivo). Para subir os níveis, crie um mundo normal em Saves.
              </p>
            </div>
          )}
          {s.freeMode && (
            <div className="mt-2 rounded-lg border-2 border-[#ffc93c]/70 bg-[#3a3423] p-2.5">
              <p className="text-[14px] font-bold text-[#ffd970]">🌟 Modo livre liberado — todos os objetivos completos!</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-white/75">
                Todas as construções e pesquisas estão desbloqueadas e os pedidos continuam infinitos. Sua fábrica é sua, para sempre.
              </p>
              <button type="button" aria-label="Rever a tela de agradecimento" onClick={() => setOverlay("ending")} className="action-btn mt-2 slot-on ">
                Rever agradecimento
              </button>
            </div>
          )}
          <div className="mt-3 max-h-[62vh] space-y-2 overflow-y-auto pr-1">
            {levelsForWorld(s.worldType).map((lv) => {
              const isCurrent = lv.level === s.level;
              const isDone = lv.level < s.level || (lv.level === maxLevelFor(s.worldType) && s.coresDelivered > 0);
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
                    {lv.level === maxLevelFor(s.worldType) && s.coresDelivered > 0 && (
                      <span className="font-mono font-normal text-white/65"> · {{ classic: "núcleos", cave: "corações geotérmicos", moon: "núcleos lunares", beach: "faróis do porto", custom: "núcleos" }[s.worldType]} entregues: {s.coresDelivered} (modo livre)</span>
                    )}
                  </p>
                  {isCurrent && !s.creative && (
                    <button
                      type="button"
                      aria-label={lv.level >= maxLevelFor(s.worldType) ? (s.worldType === "cave" ? "Entregar o Coração Geotérmico" : "Entregar o Núcleo da Fábrica") : `Entregar objetivo e subir para o nível ${lv.level + 1}`}
                      disabled={!afford || !hasTerminal}
                      onClick={() => {
                        const robotsBefore = robotLimit(s);
                        const result = tryAdvanceLevel(s);
                        if (result === "advanced") {
                          gameAudio.levelUp();
                          const newRobot = robotLimit(s) > robotsBefore;
                          showToast(`🎉 Nível ${s.level} desbloqueado: ${levelDef(s.level, s.worldType).name}!${newRobot ? ` 🤖 Novo robô ajudante liberado (${robotLimit(s)} na equipe)!` : ""}`, newRobot ? 5200 : undefined);
                        } else if (result === "core") {
                          gameAudio.levelUp();
                          if (!s.endingSeen) setOverlay("ending");
                          else showToast(s.worldType === "cave" ? "🌟 Coração Geotérmico entregue! Modo livre: tudo liberado, pedidos infinitos." : "🌟 Núcleo da Fábrica entregue! Modo livre: tudo liberado, pedidos infinitos.");
                        } else if (result === "creative") {
                          showToast("Objetivos de nível ficam pausados neste mundo criativo.");
                        } else if (result === "no-terminal") {
                          showToast("Coloque um Terminal de entregas primeiro (aba Máquinas).");
                        } else {
                          gameAudio.error();
                          showToast(`Falta: ${costText(missingCost(s, objective))}`);
                        }
                        saveSoon();
                        setUiTick((v) => v + 1);
                      }}
                      className="action-btn mt-2 w-full slot-on !py-2.5 disabled:opacity-40"
                    >
                      {!hasTerminal
                        ? "Falta o Terminal de entregas (aba Máquinas)"
                        : afford
                          ? lv.level >= maxLevelFor(s.worldType) ? (s.worldType === "cave" ? "Entregar o Coração Geotérmico" : "Entregar o Núcleo da Fábrica") : `Entregar e subir para o nível ${lv.level + 1}`
                          : `Falta: ${costText(missingCost(s, objective))}`}
                    </button>
                  )}
                  {/* pesquisas deste nível */}
                  <div className="mt-2 space-y-1.5">
                    {researchForWorld(s.worldType).filter((r) => r.level === lv.level).map((r) => {
                      const done = hasResearch(s, r.id);
                      const prereqOk = !r.requires || hasResearch(s, r.requires);
                      const levelOk = s.level >= r.level;
                      const canPay = canAfford(s, r.cost);
                      return (
                        <div key={r.id} className={`rounded-md border p-2 ${done ? "border-[#8fe388]/40 bg-black/20" : "border-white/10 bg-black/25"}`}>
                          <p className="text-[13.5px] font-bold">{done ? "✓ " : "🔬 "}{r.name}{s.creative && !s.research.includes(r.id) ? <span className="ml-1.5 font-mono text-[11px] font-normal text-[#ffd970]">liberada no criativo</span> : null}</p>
                          <p className="text-[12px] leading-snug text-white/70">{r.desc}</p>
                          {!done && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <span className="font-mono text-[11.5px] text-white/70">
                                Custo: {costText(r.cost)}
                                {!levelOk ? ` · requer nível ${r.level}` : ""}
                                {levelOk && !prereqOk ? ` · requer ${researchDefFor(s.worldType, r.requires ?? "")?.name}` : ""}
                                {levelOk && prereqOk && !canPay ? ` · falta ${costText(missingCost(s, r.cost))}` : ""}
                              </span>
                              <button
                                type="button"
                                aria-label={`Pesquisar ${r.name}`}
                                disabled={!levelOk || !prereqOk || !canPay}
                                onClick={() => doResearch(r.id)}
                                className="action-btn ml-auto shrink-0 slot-on disabled:opacity-40"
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

      {overlay === "ending" && s.freeMode && (() => {
        const totalProduced = Object.values(s.produced).reduce((n, v) => n + (v ?? 0), 0);
        const stats: Array<[string, string]> = [
          ["⏱ Tempo de fábrica", formatPlayTime(s.playSeconds)],
          ["🏭 Construções", s.buildings.length.toLocaleString("pt-BR")],
          ["🛤 Esteiras", s.belts.length.toLocaleString("pt-BR")],
          ["📦 Itens produzidos", totalProduced.toLocaleString("pt-BR")],
          ["🚚 Pedidos completos", s.deliveriesDone.toLocaleString("pt-BR")],
          ["🔬 Pesquisas", `${researchForWorld(s.worldType).filter((r) => s.research.includes(r.id)).length}/${researchForWorld(s.worldType).length}`],
          ["🏆 Conquistas", `${achievementsForWorld(s.worldType).filter((a) => s.achievements.includes(a.id)).length}/${achievementsForWorld(s.worldType).length}`],
          [{ classic: "🌟 Núcleos entregues", cave: "🌋 Corações entregues", moon: "🌕 Núcleos lunares entregues", beach: "🏖️ Faróis entregues", custom: "🌟 Núcleos entregues" }[s.worldType], s.coresDelivered.toLocaleString("pt-BR")],
          ...(s.worldType === "beach" ? [["⛵ Viagens de barco", s.boatDeliveries.toLocaleString("pt-BR")] as [string, string]] : []),
        ];
        return (
          <Overlay label="Obrigado por jogar BoxFactory" onClose={closeEnding}>
            <div className="text-center">
              <p aria-hidden className="text-[44px] leading-none">🌟</p>
              <h2 className="mt-2 text-[26px] font-black leading-tight text-[#ffd970]">Obrigado por jogar!</h2>
              <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-white/85">
                {s.worldType === "cave" ? (
                  <>Você subiu os 5 níveis das Cavernas — do calor da lava aos cristais —, acendeu a
                  fábrica no escuro e entregou o <b>Coração Geotérmico</b>. Todos os objetivos completos. 🎉</>
                ) : s.worldType === "moon" ? (
                  <>Você subiu os 6 níveis da Lua — do regolito ao hélio-3 —, protegeu a fábrica dos
                  raios cósmicos e entregou o <b>Núcleo Lunar</b>. Todos os objetivos completos. 🎉</>
                ) : s.worldType === "beach" ? (
                  <>Você subiu os 4 níveis da Praia — da maré às pérolas —, ligou as ilhas com barcos
                  e entregou o <b>Farol do Porto</b>. Todos os objetivos completos. 🎉</>
                ) : (
                  <>Você subiu os 7 níveis — da água ao vazio —, ligou o acelerador de partículas,
                  forjou antimatéria e entregou o <b>Núcleo da Fábrica</b>. Todos os objetivos completos. 🎉</>
                )}
              </p>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-white/75">
                Agora é <b className="text-[#ffd970]">modo livre</b>: <b>todas as construções e pesquisas liberadas</b>,
                pedidos infinitos continuando e a fábrica inteira do seu jeito, sem pressa e sem fim.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-1.5" role="group" aria-label="Estatísticas da sua fábrica">
              {stats.map(([label, value]) => (
                <div key={label} className="rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-center">
                  <p className="text-[11.5px] font-bold text-white/60">{label}</p>
                  <p className="font-mono text-[16px] font-bold text-[#ffd970]">{value}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              aria-label="Entrar no modo livre e continuar jogando"
              onClick={closeEnding}
              className="action-btn mt-4 w-full slot-on !py-3.5 !text-[16px] "
            >
              🌟 Entrar no modo livre
            </button>
            <p className="mt-3 text-center text-[12.5px] text-white/55">
              <a href="https://github.com/RichardLeichter" target="_blank" rel="noreferrer" aria-label="Criado por r_leichter — abrir GitHub do criador em nova aba" className="underline decoration-white/30 underline-offset-2 active:text-white/80">Criado por r_leichter</a>
              {" "}· a tela fica guardada em Progresso e nas Configurações, para rever quando quiser.
            </p>
          </Overlay>
        );
      })()}

      {overlay === "orders" && (
        <Overlay label="Pedidos de entrega" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Entregas</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">
            Pedidos calmos, sem prazo e sem falha. Entregue pelo Terminal de entregas (esteira até ele) ou direto do estoque.
            {s.creative ? " Neste mundo criativo os pedidos ficam pausados." : ""}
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
            <button type="button" aria-label="Entregar pedido usando o estoque" onClick={deliverFromStock} className="action-btn mt-3 w-full slot-on !py-3 ">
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
          <p className="mt-1 text-[13.5px] text-white/75">{achievementsForWorld(s.worldType).filter((a) => s.achievements.includes(a.id)).length} de {achievementsForWorld(s.worldType).length} — coleção relaxante, sem pressa.</p>
          <div className="mt-3 max-h-[56vh] space-y-2 overflow-y-auto pr-1">
            {achievementsForWorld(s.worldType).map((a) => {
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
                        {net.machineIds.length} máquina(s) · {net.generatorIds.length} gerador(es){net.reducedGeneratorIds.length ? ` (${net.reducedGeneratorIds.length} com rendimento reduzido)` : ""} · {net.poleIds.length} poste(s)
                        {net.solarMw > 0.5 ? ` · ☀ solar ${Math.round(net.solarMw)} MW agora` : ""}
                        {net.storageIds.length ? ` · ${net.storageIds.length} bateria(s), ${Math.floor(net.storageCharge)} guardado${net.discharge > 0 ? `, fornecendo ${Math.round(net.discharge)} MW` : ""}` : ""}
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
                {report.generatorCap.length > 0 && (
                  <div className="mt-2 rounded-lg bg-black/25 px-3 py-2.5">
                    <p className="text-[13px] font-bold text-white/85">Geração por tipo</p>
                    <ul className="mt-1 space-y-0.5 font-mono text-[12.5px] text-white/70">
                      {report.generatorCap.map((g) => (
                        <li key={g.kind}>
                          {BUILDING_LABEL[g.kind]}: {g.generating} de {g.total} gerando · {Math.round(g.mw * 10) / 10} MW
                          {g.diminishing
                            ? <span className="font-bold text-[#ffd970]"> · {g.reduced} com rendimento reduzido (4º = 50%, 5º = 25%, 6º = 12,5%…)</span>
                            : g.total > 3
                              ? " · extras rendem metade do anterior quando gerarem"
                              : ""}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-[12px] leading-snug text-white/55">
                      Os 3 primeiros de cada tipo geram 100% (somando todas as redes); cada extra gera metade do anterior e consome na mesma proporção. Baterias são armazenamento e não têm redução.
                    </p>
                  </div>
                )}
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
                          className="action-btn shrink-0 slot-on "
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
                  {s.level < 3 ? ` O 2º robô libera no nível 3 e o 3º no nível ${s.worldType === "cave" ? 5 : 6}.` : s.level < (s.worldType === "cave" ? 5 : 6) ? ` O 3º robô libera no nível ${s.worldType === "cave" ? 5 : 6}.` : ""}
                </p>
              </section>

              <section aria-label="Ferrovia e clima">
                <h3 className="text-[14px] font-bold text-white/85">🚂 Ferrovia · 🌧 Clima</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-white/70">
                  {s.rails.length} trilho(s) · {s.buildings.filter((b) => b.kind === "trainStation").length} estação(ões) · {s.trains.length} trem(ns)
                  {s.trains.length ? ` (${s.trains.filter((tr) => tr.speed > 0).length} andando)` : ""} ·{" "}
                  {s.worldType === "cave"
                    ? "subterrâneo: sem chuva nem vento, só o brilho dos cristais e da lava"
                    : s.weatherOn
                      ? s.weather.kind === "rain" ? "chuva leve agora" : s.weather.kind === "wind" ? "vento agora" : "céu limpo agora"
                      : "clima desligado nas configurações"}
                  . Pesquisa Ferrovia (nível 4) libera trilho, estação e trem.
                </p>
              </section>
            </div>
          </Overlay>
        );
      })()}

      {overlay === "manual" && (
        <Overlay label="Manual" onClose={() => { setOverlay(null); if (helpFromTitle) setShowTitle(true); }}>
          <Manual toolIcon={(tool) => (<span className="block scale-150"><ToolIcon tool={tool} cave={s.worldType} /></span>)} />
        </Overlay>
      )}

      {overlay === "help" && (
        <Overlay label="Ajuda" onClose={() => { setOverlay(null); if (helpFromTitle) setShowTitle(true); }}>
          <h2 className="text-xl font-bold">Como jogar</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/65">
            Um jogo calmo de montar máquinas. Sem prazo, sem derrota — monte no seu ritmo. O card de cada minério, item e máquina fica no 📖 Manual, ao lado deste botão na tela inicial e no menu ☰ dentro do jogo.
          </p>
          <div className="mt-4 max-h-[62vh] space-y-5 overflow-y-auto pr-1 text-[14px] leading-relaxed text-white/85">
            <section aria-label="O objetivo">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🎯 O objetivo</h3>
              <p className="mt-1.5">
                Monte uma fábrica que se alimenta sozinha e suba os níveis de energia do seu bioma:
                no <b>Clássico</b>, 7 níveis da Água ao Vazio até o Núcleo da Fábrica; nas <b>Cavernas</b>,
                5 níveis do calor da lava até o Coração Geotérmico; na <b>Lua</b>, 6 níveis do sol e do
                escudo até o Núcleo Lunar; na <b>Praia</b>, 4 níveis da maré e dos barcos até o Farol do Porto.
                No <b>Mapa próprio</b> (criativo) você pinta o mapa e constrói com tudo liberado.
                As missões no topo guiam o caminho; cada nível pede uma entrega no Terminal.
                Depois do item final, tela de agradecimento e modo livre com tudo liberado.
              </p>
            </section>

            <section aria-label="Primeiros passos">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🌱 Primeiros passos</h3>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5">
                <li>Coloque uma <b>Mineradora</b> sobre um nó de minério (ferro bege, cobre laranja, carvão preto).</li>
                <li>Ligue uma <b>Esteira</b> da mineradora até uma <b>Fornalha</b> — ela transforma minério em lingote.</li>
                <li>Leve o lingote até um <b>Baú</b> ou uma <b>Construtora</b> (placa, fio, parafuso…).</li>
                <li>Dê energia: no nível 1, pesquise <b>Energia a água</b> e coloque o <b>Gerador a água</b> na margem ou dentro do lago azul (ou no poço) — ele gera direto da água. Ligue um <b>Cabo</b> dele até um <b>Poste</b> perto das máquinas. O gerador a carvão libera no nível 2 e só gera com carvão entregue (esteira ou baú).</li>
              </ol>
              <p className="mt-1.5">A seta amarela de cada máquina é a saída. Toque numa máquina para ver receita e estado.</p>
            </section>

            <section aria-label="Construir">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🔨 Construir</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>Escolha a ferramenta nas abas de baixo. 🔒 mostra o nível ou a pesquisa que falta.</li>
                <li>Toque/arraste com o dedo ou clique com o mouse: a construção cai direto <b>exatamente na célula apontada</b>, sem confirmar. Com o D-pad/controle, o ✓/A coloca direto na célula do cursor.</li>
                <li><b>Girar</b> muda a direção da saída antes de soltar.</li>
                <li><b>Mover</b> uma construção já colocada (aba Editar, ou segurar sobre ela) é o único caso com confirmação: posicione o fantasma e toque <b>✓ Soltar aqui</b>; o ✕ devolve ao lugar original.</li>
                <li>Esteira, cano, cabo e trilho: arraste traçando o caminho, com curvas.</li>
                <li><b>Segure</b> sobre uma construção para abrir <b>Mover · Girar · Copiar · Deletar</b>.</li>
                <li>Demolir devolve <b>100% do custo</b> e o conteúdo guardado. Errou? <b>↩ Desfazer</b> volta as últimas edições em sequência (até 30: construir, demolir, mover, colar blueprint), uma por toque.</li>
                <li><b>Blueprint</b> (aba Editar): arraste um retângulo sobre um pedaço pronto — máquinas, esteiras, canos, trilhos, postes e cabos, com receitas e ajustes — e cole repetido onde quiser, girando antes. O aviso mostra o custo somado (grátis no Criativo) e a prévia fica vermelha onde não cabe.</li>
                <li><b>📋 Copiar receita</b> no painel (ou segurar → Copiar): toque noutra máquina igual e ela recebe a mesma receita e ajustes, módulo incluso.</li>
                <li><b>⏻ Interruptor</b> no painel de cada máquina de produção e gerador: desligada não produz, não consome nem gera energia e não puxa itens — o que está dentro fica guardado e ligar retoma de onde parou. Baús, esteiras, divisores, baterias e postes não têm interruptor.</li>
              </ul>
            </section>

            <section aria-label="Energia e níveis">
              <h3 className="text-[15px] font-bold text-[#ffd970]">⚡ Energia e níveis</h3>
              <p className="mt-1.5">
                Máquina só funciona dentro do raio de um poste ligado por cabos a um gerador.
                Selo laranja = sem ligação; vermelho = sem energia. Sobrecarga só desacelera aquela rede.
              </p>
              <ul className="mt-2 space-y-1">
                <li><b>1 · Água</b> — 15 MW · ferro, cobre, carvão</li>
                <li><b>2 · Carvão</b> — 30 MW · esteira N2 (2,5 itens/s), divisor, drone · <b>triturador</b>: 1 minério → 2 pós → 2 lingotes; <b>quartzo → silício</b> (pesquisa); objetivo: 12 engrenagens</li>
                <li><b>3 · Óleo</b> — 50 MW · plástico (+enxofre de subproduto), borracha → <b>cabo, motor e estrutura</b> · circuito com silício · <b>bauxita → alumínio</b> · areia → vidro · enxofre + água → ácido na refinaria · <b>painel solar</b>: até 25 MW de dia, zero à noite</li>
                <li><b>4 · Combustível</b> — 90 MW · ouro, ferrovia, <b>lítio</b> · <b>aço</b> no arco (3 lingotes + carvão → 2), lente, ímã · <b>módulos</b> overclock/eficiência · <b>bateria N1</b>: 500 MJ, 20 MW normal (30 forçada), 85% — N2 2.500 MJ (80/120, 92%), N3 12.000 MJ (300/450, 97%)</li>
                <li><b>5 · Nuclear</b> — 250 MW (1 célula ≈ 60s + água de resfriamento, 1 resíduo por célula) · montadora: microprocessador, bateria de lítio, célula · <b>reprocessamento</b> do resíduo em isótopo (120 MW) · gelo longe na neve resfria reatores</li>
                <li><b>6 · Fusão</b> — 600 MW · cristais de energia, blindagem composta, computador quântico (2 micro + liga + 2 baterias), vidro temperado do silício, esteira N4 (10 itens/s)</li>
                <li><b>7 · Vazio</b> — 1.500 MW · o <b>acelerador</b> consome 350 MW e só trabalha a 100% de carga (pausa sem perder progresso): antimatéria em 12s; a <b>montadora avançada</b> (250 MW) monta o Núcleo com 2 computadores, 2 estruturas modulares, blindagem e antimatéria</li>
              </ul>
              <p className="mt-1.5">
                <b>Rendimento decrescente:</b> os <b>3 primeiros geradores de cada tipo</b> no mundo todo
                (somando todas as redes) geram <b>100%</b>; o <b>4º gera 50%</b>, o <b>5º 25%</b>, o
                <b> 6º 12,5%</b>… cada extra metade do anterior, consumindo combustível na mesma
                proporção (sem desperdício). Vale para todos os tipos — água, carvão, óleo, solar,
                combustível, nuclear, fusão e vazio. Para gerar muito mais, o caminho é subir de
                nível e usar o próximo tipo. <b>Baterias</b> são armazenamento, não geração: não têm
                redução e várias somam.
              </p>
              <p className="mt-1.5">
                Painel solar + bateria é a dupla calma: o painel sobra de dia, a bateria devolve à noite
                (N1 no nível 4, N2 no 5, N3 no 6). Cada bateria tem descarga <b>normal</b> e <b>forçada</b>:
                até o normal, a eficiência é a cheia (85%, 92% e 97%); forçando acima, ela cai aos
                poucos, até <b>−5 pontos percentuais</b> no máximo forçado. Quanto tempo a carga segura
                depende de quanto a rede pede.
                O <b>gelo</b> dos depósitos congelados (mundos novos, bem longe) vai por esteira ao reator:
                no nuclear substitui a água de resfriamento; na fusão, estica cada cristal.
              </p>
              <p className="mt-1.5">
                <b>Tempos de produção:</b> lingote 3s, placa/fio/parafuso/engrenagem 2s, circuito 5s,
                motor 5s, aço 6s, microprocessador 6s, computador quântico 15s, antimatéria 12s — o
                tempo aparece em cada receita no painel. Sobrecarga desacelera a rede proporcionalmente
                (50% de energia = 50% de velocidade); a exceção é o <b>acelerador</b>, que exige 100% e
                pausa sem perder progresso. Para produzir mais: máquinas em paralelo, melhorias N2 e
                <b> módulos</b> (overclock +50% de velocidade/+40% de energia; eficiência −30% de energia).
              </p>
              <p className="mt-1.5">
                A cadeia cresce junto e tudo tem destino: quartzo → silício (circuito, solar, módulos),
                bauxita → alumínio (esteiras rápidas, drones, baterias), lítio → baterias, enxofre +
                água → ácido (bateria N3, reprocessamento) e o resíduo nuclear volta como isótopo.
                Objetivo do nível e pesquisas ficam em <b>Extra → Progresso</b>.
              </p>
              <p className="mt-1.5">
                <b>Mineradora, extrator e bomba têm níveis próprios</b>, melhorando no painel sem sair do lugar:
                <b> N1</b> 1× (mineradora 1 item/2s nos nós comuns — nós raros de nível alto demoram mais por item —, 2 MW) → <b>N2 no nível 3</b> 2× (3 MW) → <b>N3 no nível 5</b> 3,5× (4 MW).
                Extrator e bomba: 8 → 12 → 16 MW. Consumo das máquinas: fornalha 3, construtora 4,
                triturador 6, refinaria 12, montadora 18, arco 22, acelerador 350, montadora avançada 250 MW.
              </p>
              <p className="mt-1.5">
                Entregando o Núcleo com todos os objetivos feitos, vem a <b>tela de agradecimento</b> e o
                <b> modo livre</b>: todas as construções e pesquisas liberadas e pedidos infinitos.
                Antes disso, nenhum atalho no modo normal — quem quer só construir escolhe o <b>criativo</b> ao criar o mundo.
              </p>
            </section>

            <section aria-label="Cavernas">
              <h3 className="text-[15px] font-bold text-[#67e8f9]">🕳 Cavernas</h3>
              <p className="mt-1.5">
                A expansão subterrânea: mapa <b>112×112</b> (metade da área do Clássico), escuro e
                aconchegante, com <b>cristais brilhantes</b>, <b>poças de lava</b>, <b>rio subterrâneo</b>,
                cogumelos que brilham e estalactites. As mecânicas são as mesmas — esteiras, canos,
                hotbar e interface — com temática própria e hotbar com brilho de cristal.
                Nível máximo <b>5</b>: o Clássico continua o maior, com 7.
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Gerador de lava (geotérmico): 40 MW</b> na margem ou dentro da poça de lava, sem combustível (pesquisa <b>Calor da lava</b>, nível 1). O rio subterrâneo dá o gerador a água de 15 MW e o carvão entra no nível 2 (30 MW). Como todo gerador, do 4º do mesmo tipo em diante rende menos.</li>
                <li><b>Medidor de calor</b> embutido nas máquinas de produção (painel + selinho no mapa): longe de tudo ela fica <b>fria (20/100, 0,80×)</b>; perto de <b>cristal da caverna</b> aquece até <b>72 (1,20×)</b>; encostada na <b>lava</b>, <b>muito quente (100, 1,35×)</b>. Morna (45) é o ritmo normal de 1,00×. Monte a linha perto do brilho para produzir mais rápido, sem punição brusca longe dele.</li>
                <li><b>Sem petróleo:</b> plástico, borracha e polímero vêm da <b>resina de cristal</b> (cristal da caverna + carvão, nível 3); a refinaria faz <b>ácido</b> com enxofre e a água do rio. <b>Obsidiana</b> perto das lavas distantes vira vidro temperado na fornalha (nível 5).</li>
                <li>Os 5 níveis: <b>1 Calor da lava</b> (20 placas) → <b>2 Cristais e carvão</b> (12 engrenagens) → <b>3 Resina de cristal</b> (6 circuitos) → <b>4 Ouro, aço e baterias</b> (4 circuitos avançados) → <b>5 Coração Geotérmico</b>: entregue 1 Coração (2 ligas de titânio + 6 cristais da caverna + 4 obsidianas + 2 baterias, na montadora) e abra o modo livre.</li>
                <li>Parede de pedra não aceita construção e na lava só entra o gerador de lava — esteira e cano contornam. O 3º robô ajudante libera no nível 5.</li>
              </ul>
            </section>

            <section aria-label="Lua">
              <h3 className="text-[15px] font-bold text-[#a8d8ff]">🌕 Lua</h3>
              <p className="mt-1.5">
                A expansão lunar: mapa <b>143×143</b> (4/5 da área do Clássico), poeira cinza, crateras,
                rochas lunares e céu preto estrelado. Nível máximo <b>6</b>: o Clássico continua o maior, com 7.
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Sem líquidos:</b> não há canos, bombas, lagos nem refinaria na Lua. A energia vem só do <b>sol</b>: painel rende <b>50 MW</b> de pico (sem atmosfera) e a <b>Matriz solar 120 MW</b> (nível 4); à noite, <b>baterias</b> e a <b>Central de energia</b> (3.000 MJ) seguram a fábrica.</li>
                <li><b>Raios cósmicos:</b> de vez em quando um atinge uma máquina ligada e ela <b>reinicia por 18s</b>, sem destruir nada nem perder progresso. Dentro do <b>escudo da Central</b> (círculo azul, raio 12) o raio é bloqueado.</li>
                <li><b>Sem petróleo nem carvão:</b> <b>regolito</b> vira <b>vidro lunar</b> e substitui o petróleo (plástico, borracha, polímero, cabo blindado); aço sai com <b>ilmenita</b> no arco. <b>Hélio-3</b> brilha nos cantos do mapa.</li>
                <li>Os 6 níveis: <b>1 Sol e vidro lunar</b> (20 placas) → <b>2 Blindagem e baterias</b> (12 engrenagens) → <b>3 Eletrônica e alumínio</b> (6 circuitos) → <b>4 Matriz solar e aço</b> (4 circuitos avançados) → <b>5 Ilmenita e liga lunar</b> (4 ligas lunares) → <b>6 Núcleo Lunar</b>: entregue 1 Núcleo (2 ligas lunares + 4 hélio-3 + 4 blindagens + 2 baterias, na montadora) e abra o modo livre.</li>
              </ul>
            </section>

            <section aria-label="Praia">
              <h3 className="text-[15px] font-bold text-[#5ad6c9]">🏖️ Praia</h3>
              <p className="mt-1.5">
                A expansão praiana: o <b>menor mapa</b>, <b>101×101</b> (2/5 da área do Clássico), com
                <b> ilha inicial grande</b> em cima, <b>oceano</b> embaixo e ilhotas de pérolas e corais.
                Nível máximo <b>4</b>.
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Barcos:</b> <b>Porto</b> na margem do oceano, modo <b>Carga</b> ou <b>Descarga</b> (guarda 500 itens). Compre o barco no painel do porto (20 placas + 4 tecidos de vela + 4 engrenagens): ele leva <b>40 itens</b> entre portos, entrega e volta vazio, sem gastar energia.</li>
                <li><b>Energia do mar:</b> <b>Gerador de maré</b> na margem ou dentro do oceano gera <b>12–35 MW sem parar</b>, dia e noite; <b>Turbina eólica</b> até <b>30 MW</b> (mais na chuva e nas ventanias); painel solar, bateria N1 e a lagoa de água doce completam.</li>
                <li><b>Sem petróleo:</b> <b>madeira de palmeira</b> vira <b>tecido de vela</b> e substitui o petróleo (plástico com sal, borracha, polímero, combustível sólido). <b>Sal</b> nas salinas, <b>pérolas e corais</b> nas ilhotas (Mergulho, nível 3).</li>
                <li>Os 4 níveis: <b>1 Maré e água</b> (20 placas) → <b>2 Vento e barcos</b> (6 tecidos de vela) → <b>3 Pérolas e eletrônica</b> (6 circuitos) → <b>4 Farol do Porto</b>: entregue 1 Farol (2 bússolas + 6 vidros do mar + 4 tecidos de vela + 2 circuitos avançados, na construtora) e abra o modo livre. O 3º robô libera no nível 4.</li>
              </ul>
            </section>

            <section aria-label="Mapa próprio">
              <h3 className="text-[15px] font-bold text-[#ffd970]">✎ Mapa próprio (Criativo)</h3>
              <p className="mt-1.5">
                Na criação de mundo, o card <b>Mapa próprio</b> abre um mundo <b>Criativo</b> de 160×160
                com <b>todos os recursos de todas as expansões</b> já espalhados e tudo liberado e grátis.
                Na aba <b>Mapa</b>, o <b>Pincel de terreno</b> pinta qualquer terreno de qualquer bioma —
                grama, lava, oceano, regolito, cristal, palmeiral… — com pincel 1×1, 3×3 ou 5×5; a
                borracha devolve ao mapa gerado e células com máquina/esteira são puladas. Nós pintados
                mineram normalmente; oceano pintado aceita porto e gerador de maré.
              </p>
            </section>

            <section aria-label="Transporte">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🚚 Transporte</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Esteiras</b> levam itens: N1 1/s, N2 2,5/s, N3 5/s e N4 10/s. Se a frente encher, o item desvia pelo ramo do lado.</li>
                <li><b>Divisor</b> reparte 1→3; <b>Misturador</b> junta 3→1.</li>
                <li><b>Elevador de carga</b> (nível 2, aba Transporte) e <b>elevador de cano</b> (aba Fluidos, com a pesquisa de fluidos): arraste por cima de outra esteira, cano ou trilho para cruzar <b>sem misturar</b> — sobe numa ponta, desce na outra.</li>
                <li><b>Canos</b> levam água ou petróleo (nunca misturam) para tanques e refinaria — e podem passar <b>sobre o lago</b>. A <b>bomba</b> fica na margem ou dentro do lago azul e o <b>extrator</b> na margem ou dentro do lago preto de petróleo; encoste um cano neles até um tanque ou máquina.</li>
                <li><b>Drone</b> voa com itens entre estações do <b>mesmo par</b>: nomeie o par no painel da estação (A com A, B com B, ou um nome seu, tipo “Minério”) e ele só se comunica com a parceira.</li>
                <li><b>Baú</b> é local e alimenta máquinas: ligue uma esteira <b>saindo do baú</b> até a máquina e ela puxa os itens guardados (só os da receita; se a máquina encher, o baú espera). Esteira chegando no baú continua guardando nele. <b>Central de estoque</b> (nível 2): todas as centrais se comunicam e compartilham o mesmo estoque — acesse de qualquer central, mesmo longe. No painel dela dá para <b>despejar todos os baús</b> na rede, retirar itens e ligar a <b>saída pela seta</b> para alimentar esteiras com o estoque compartilhado.</li>
                <li><b>Trem</b> (nível 4) leva até 50 itens entre estações ligadas por trilho — um trem por linha conectada. Na <b>Praia</b>, o transporte do mar é o <b>barco</b>: 40 itens entre portos de Carga e Descarga.</li>
              </ul>
            </section>

            <section aria-label="Robôs e relatório">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🤖 Robôs e relatório</h3>
              <p className="mt-1.5">
                Um robozinho ajuda desde o início (+1 no nível 3, +1 no nível 6 — nas Cavernas e na Praia, no nível final): leva combustível a
                geradores famintos e esvazia máquinas cheias. Liga e desliga na aba Extra ou nas configurações.
              </p>
              <p className="mt-1.5">
                O <b>Relatório da fábrica</b> (aba Extra) mostra produção, redes de energia e gargalos,
                com botão para levar a câmera até o problema. No mapa, o selo <b>!</b> marca onde a
                linha travou e o botão <b>⚠ gargalos</b> leva a câmera até cada um (desligável nas
                Configurações). Para achar uma máquina, <b>🔎 Buscar máquina</b> no menu ☰ (ou na
                coluna do zoom) lista os tipos construídos e vai até ela, uma por toque. E a
                <b> trilha ambiente</b> 🎵 toca baixinho nas Configurações, com volume próprio: são <b>seis faixas</b> (manhã, tarde, entardecer, noite, chuva e o Tema do vazio) rodando sem repetir em sequência, com botão de próxima faixa e opção de ouvir só a favorita.
              </p>
            </section>

            <section aria-label="Controles">
              <h3 className="text-[15px] font-bold text-[#ffd970]">🎮 Controles</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Dedo:</b> arrastar passeia a câmera; pinça dá zoom. Toque curto abre informações. Com ferramenta de construir, a máquina cai exatamente onde o dedo solta.</li>
                <li><b>Zoom total:</b> afastando até o mapa todo, o jogo para de desenhar a cena e mostra a <b>visão de números</b> (energia e itens por minuto, num card pequeno) sobre o mapa parado e levemente escurecido — a fábrica continua rodando e os números atualizam. Aproxime o zoom para voltar ao mapa e construir.</li>
                <li><b>Mouse e teclado:</b> WASD/setas movem, R gira, Enter coloca direto (no Mover, confirma onde soltar), Esc cancela, espaço pausa, F tela cheia, <b>1–9</b> escolhem o slot rápido da barra minimizada (botão direito num slot troca a máquina dele).</li>
                <li><b>D-pad da tela:</b> move o cursor célula a célula; o ✓ central coloca direto (no Mover, confirma onde soltar). Vem desligado para economizar tela — ligue nas <b>Configurações</b> ou na aba Extra.</li>
                <li><b>Menu de máquinas e slots rápidos:</b> o botão <b>▼ Minimizar menu</b> troca as abas por uma <b>barra rápida de slots quadrados</b> (estilo Minecraft) com as máquinas e ferramentas que você escolher — <b>no celular, 7 slots de máquina e o slot 8 vira o botão ✎ de editar os outros; em telas maiores, 9 slots</b> (os slots 8 e 9 continuam salvos e voltam na tela maior): toque num slot para usar e construir direto, toque no <b>slot 8 ✎</b> (ou <b>segure</b> um slot) para trocar o que fica em cada um — só entram ferramentas já liberadas, e as escolhas ficam salvas no mundo. O <b>▲ quadrado no canto direito</b> traz as abas de volta (tecla H, ou View no controle). Teclas <b>1–9</b> escolhem o slot; no controle, <b>LB/RB</b> circulam pelos slots com o menu minimizado e o <b>Y</b> edita o slot atual.</li>
                <li><b>Inventário criativo:</b> num mundo Criativo, expandir (▲, slot 8 ✦ no celular, tecla E ou View no controle) abre a grade com tudo liberado e grátis, abas e busca — sem a barra fixa embaixo, a grade ganha o espaço. <b>Toque/clique</b> num item pega no slot atual e fecha, já na mão. Para escolher o slot, <b>arraste o item</b>: com o mouse, clique e arraste; no celular, <b>segure um instante e arraste</b> (deslizar rápido continua rolando a grade); no controle, <b>A pega, D-pad escolhe o slot e soltar o A (ou A de novo) coloca</b>. Durante o arrasto a barra aparece embaixo com o slot em amarelo — solte nele para colocar, ou <b>solte fora (B/Esc no controle/teclado) para cancelar</b> sem mudar nada. Y/LB/RB trocam de aba no controle; números 1–9 miram o slot do toque.</li>
                <li><b>Caixa de missão:</b> o botão <b>▼ Minimizar</b> na caixa do que fazer deixa só uma linha fina com o passo e o título, para o mapa ganhar tela; <b>▲ Maximizar</b> traz a dica completa de volta.</li>
                <li><b>Mapa maximizado:</b> o botão de expandir na coluna do zoom (tecla I, ou clique do analógico direito) esconde HUD, menu e botões — o mapa toma a tela toda e o botão <b>Restaurar</b> no canto traz a interface de volta.</li>
                <li><b>Controle (Xbox e outros):</b> analógico/D-pad move, A coloca direto (no Mover, confirma onde soltar), B volta, X gira, LT/RT zoom.
                  O manual completo, com o desenho de cada botão, fica nas <b>Configurações</b>.</li>
              </ul>
            </section>

            <section aria-label="Mundos salvos e modo criativo">
              <h3 className="text-[15px] font-bold text-[#ffd970]">💾 Mundos e modo criativo</h3>
              <p className="mt-1.5">
                O jogo salva sozinho. Na tela inicial, <b>Saves</b> guarda até 6 mundos separados —
                criar, carregar, renomear e apagar (sempre com confirmação), cada um com seu bioma, seu modo e sua seed.
                Cada mundo novo é gerado pela <b>seed</b>: digite um número de 1 a 999999 para recriar
                um mundo que você já viu (mesma seed + mesmo bioma = mesmo mundo), ou sorteie outra no <b>🎲 Outro mundo</b>.
                Recursos de nível maior ficam mais longe de onde você nasce.
              </p>
              <p className="mt-1.5">
                Ao criar um mundo você escolhe o bioma (<b>🌳 Clássico</b>, <b>🕳 Cavernas</b>, <b>🌕 Lua</b>, <b>🏖️ Praia</b> ou <b>✎ Mapa próprio</b>) e o modo
                (<b>🏭 Normal</b> ou <b>✦ Criativo</b>) — e as escolhas são
                <b> definitivas</b> para aquele mundo, sem trocar depois. Mundos antigos são Clássico. No normal valem custos, missões,
                pedidos e conquistas até o final e o modo livre. No criativo, construções e pesquisas
                ficam liberadas e grátis, com pedidos, missões, conquistas e o final pausados.
                As <b>Configurações</b> (menu ☰) mostram o bioma e o modo do mundo e têm o botão
                <b> Voltar à tela inicial</b>, que salva antes de sair.
              </p>
            </section>
          </div>
          <p className="mt-3 text-center text-[12px] text-white/50"><a href="https://github.com/RichardLeichter" target="_blank" rel="noreferrer" aria-label="Criado por r_leichter — abrir GitHub do criador em nova aba" className="underline decoration-white/30 underline-offset-2 active:text-white/80">Criado por r_leichter</a></p>
        </Overlay>
      )}

      {overlay === "production" && (
        <Overlay label="Painel de produção" onClose={() => setOverlay(null)}>
          <h2 className="text-xl font-bold">Produção</h2>
          <button type="button" aria-label="Abrir relatório da fábrica" onClick={() => setOverlay("report")} className="action-btn mt-3 w-full slot-on ">
            Relatório da fábrica — gargalos e sugestões
          </button>

          <div className="mt-3 max-h-[22vh] space-y-2 overflow-y-auto pr-1" role="group" aria-label="Item do gráfico">
            {ITEMS_BY_GROUP.map(({ group, items }) => (
              <div key={group}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-white/50">{ITEM_GROUP_LABEL[group]}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {items.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-label={`Gráfico de ${ITEM_LABEL[item]}`}
                      aria-pressed={graphItem === item}
                      onClick={() => setGraphItem(item)}
                      className="select-btn px-2.5 py-1.5 text-[12.5px]"
                    >
                      {ITEM_SHORT[item]}
                    </button>
                  ))}
                </div>
              </div>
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
                {ITEMS_BY_GROUP.flatMap(({ group, items }) => [
                  <tr key={`group-${group}`} className="border-t border-white/12 bg-black/25">
                    <td colSpan={4} className="px-2.5 py-1 font-sans text-[11px] font-bold uppercase tracking-wide text-[#ffd970]">
                      {ITEM_GROUP_LABEL[group]}
                    </td>
                  </tr>,
                  ...items.map((item) => (
                    <tr key={item} className="border-t border-white/8">
                      <td className="px-2.5 py-1.5 font-sans">{ITEM_LABEL[item]}</td>
                      <td className="px-2.5 py-1.5 text-right">{rateFor(item)}</td>
                      <td className="px-2.5 py-1.5 text-right">{s.produced[item] ?? 0}</td>
                      <td className="px-2.5 py-1.5 text-right">{availableOf(s, item)}</td>
                    </tr>
                  )),
                ])}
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
          data-pad-scope
          className="fixed inset-0 z-40 flex flex-col items-center overflow-y-auto px-6 py-6 text-center"
          role="dialog"
          aria-label="Tela inicial do BoxFactory"
          style={{
            background:
              "radial-gradient(ellipse 90% 46% at 50% 30%, rgba(255,176,46,0.16), transparent 65%)," +
              "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)," +
              "linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)," +
              "linear-gradient(180deg, #232833 0%, #1c1f24 46%, #171a1f 100%)",
            backgroundSize: "auto, 28px 28px, 28px 28px, auto",
          }}
        >
          {/* cenário atrás do menu: silhueta de fábrica, colinas e fagulhas */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <svg className="absolute inset-x-0 bottom-0 h-[34vh] w-full" viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice">
              <path d="M0 190Q140 140 300 172T620 160T800 178V260H0Z" fill="#14171c" opacity="0.75" />
              <g fill="#101318">
                <rect x="36" y="128" width="86" height="92" rx="6" />
                <rect x="58" y="86" width="17" height="52" rx="3" />
                <rect x="128" y="152" width="64" height="68" rx="6" />
                <polygon points="128,152 160,128 192,152" />
                <rect x="612" y="138" width="96" height="82" rx="6" />
                <rect x="676" y="92" width="16" height="56" rx="3" />
                <rect x="540" y="164" width="58" height="56" rx="6" />
                <polygon points="540,164 569,142 598,164" />
              </g>
              <g fill="#ffc93c" opacity="0.75">
                {([[52, 146], [74, 146], [96, 146], [52, 168], [96, 168], [146, 172], [166, 172], [632, 156], [656, 156], [632, 178], [680, 178], [558, 184], [578, 184]] as const).map(([x, y]) => (
                  <rect key={`${x}-${y}`} x={x} y={y} width="9" height="11" rx="2" className="biome-blink" style={{ animationDelay: `${-((x + y) % 7) * 0.4}s` }} />
                ))}
              </g>
              <circle cx="66" cy="78" r="7" fill="#ffffff" opacity="0.1" className="logo-smoke" />
              <circle cx="684" cy="84" r="6" fill="#ffffff" opacity="0.1" className="logo-smoke" style={{ animationDelay: "-1.6s" }} />
              <path d="M0 226Q200 204 420 220T800 214V260H0Z" fill="#0d0f13" />
            </svg>
            {[
              { left: "12%", bottom: "16%", size: 5, d: "0s", c: "#ffb02e" },
              { left: "22%", bottom: "10%", size: 4, d: "-2.4s", c: "#ffd93c" },
              { left: "78%", bottom: "14%", size: 5, d: "-1.2s", c: "#ffb02e" },
              { left: "87%", bottom: "8%", size: 4, d: "-3.8s", c: "#ffe08a" },
              { left: "64%", bottom: "6%", size: 3.5, d: "-5.1s", c: "#ffd93c" },
              { left: "36%", bottom: "5%", size: 3.5, d: "-4.3s", c: "#ffb02e" },
            ].map((sp, i) => (
              <span
                key={i}
                className="title-spark absolute rounded-full"
                style={{ left: sp.left, bottom: sp.bottom, width: sp.size, height: sp.size, background: sp.c, boxShadow: `0 0 8px 2px ${sp.c}66`, animationDelay: sp.d }}
              />
            ))}
          </div>
          {/* configurações: botão pequeno e organizado no canto */}
          <button
            type="button"
            aria-label="Abrir configurações"
            onClick={() => { gameAudio.unlock(); gameAudio.select(); setTitlePanel("settings"); }}
            className="title-btn ui-scale absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex items-center gap-1.5 !rounded-full px-3.5 py-2 text-[12.5px] font-bold text-white/90"
          >
            <span aria-hidden className="text-[15px] leading-none">⚙</span> Configurações
          </button>
          {/* logo: o "o" de Box é uma fornalha acesa; máquina, esteira e baú embaixo */}
          <div className="relative z-[1] mt-auto max-w-full px-1 pt-2">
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
            {/* cena sob o nome: a máquina solta minérios, a esteira leva, o baú recebe */}
            <svg className="logo-scene mt-0.5 block h-auto w-full" viewBox="0 0 600 148" aria-hidden>
              <defs>
                <radialGradient id="sceneFire" cx="50%" cy="58%" r="55%">
                  <stop offset="0%" stopColor="#fff3b0" />
                  <stop offset="38%" stopColor="#ffb703" />
                  <stop offset="72%" stopColor="#fb8500" />
                  <stop offset="100%" stopColor="#9d0208" />
                </radialGradient>
                <clipPath id="sceneBeltClip">
                  <rect x="112" y="112" width="384" height="16" rx="8" />
                </clipPath>
                <linearGradient id="sceneMachine" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#9a7a3c" />
                  <stop offset="1" stopColor="#6b5327" />
                </linearGradient>
                <linearGradient id="sceneBelt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#33373f" />
                  <stop offset="1" stopColor="#1b1e24" />
                </linearGradient>
                <linearGradient id="sceneChest" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#b98548" />
                  <stop offset="1" stopColor="#7c5226" />
                </linearGradient>
                <radialGradient id="sceneGlow">
                  <stop offset="0" stopColor="#ffb02e" stopOpacity="0.5" />
                  <stop offset="1" stopColor="#ffb02e" stopOpacity="0" />
                </radialGradient>
              </defs>
              {/* sombra no chão */}
              <ellipse cx="300" cy="139" rx="292" ry="7" fill="rgba(0,0,0,0.4)" />
              <ellipse cx="66" cy="92" rx="86" ry="58" fill="url(#sceneGlow)" className="logo-furnace-glow" />

              {/* fumaça da chaminé */}
              {[0, -1.1, -2.2].map((d) => (
                <circle key={d} className="logo-smoke" cx="88" cy="16" r="7" fill="#ffffff" style={{ animationDelay: `${d}s` }} />
              ))}

              {/* máquina mineradora (cores da mineradora do jogo) */}
              <g className="logo-machine-bob">
                {/* chaminé */}
                <rect x="78" y="16" width="20" height="26" rx="2" fill="#565d66" stroke="rgba(0,0,0,0.7)" strokeWidth="3" />
                <rect x="72" y="10" width="32" height="9" rx="2" fill="#6b727c" stroke="rgba(0,0,0,0.7)" strokeWidth="3" />
                {/* funil com minérios esperando */}
                <polygon points="16,32 60,32 49,52 27,52" fill="#8a6d3b" stroke="rgba(0,0,0,0.7)" strokeWidth="3" strokeLinejoin="round" />
                <rect x="24" y="23" width="13" height="13" rx="2.5" fill="#ffc93c" stroke="rgba(0,0,0,0.65)" strokeWidth="2.2" />
                <rect x="39" y="20" width="13" height="13" rx="2.5" fill="#e07a3f" stroke="rgba(0,0,0,0.65)" strokeWidth="2.2" />
                {/* corpo voxel */}
                <rect x="14" y="50" width="104" height="78" rx="10" fill="url(#sceneMachine)" stroke="rgba(0,0,0,0.75)" strokeWidth="3.5" />
                <rect x="14" y="50" width="104" height="17" rx="8" fill="#c9a227" />
                <rect x="14" y="112" width="104" height="16" rx="8" fill="#5d4a26" />
                {[[25, 58], [107, 58], [25, 120], [107, 120]].map(([cx, cy]) => (
                  <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.2" fill="#3a3f47" stroke="rgba(0,0,0,0.6)" strokeWidth="1.3" />
                ))}
                {/* janelinha acesa */}
                <circle cx="50" cy="92" r="17" fill="#17130e" stroke="#c9a227" strokeWidth="4" />
                <circle className="logo-furnace-glow" cx="50" cy="92" r="12" fill="url(#sceneFire)" />
                {/* engrenagem girando na lateral */}
                <g className="logo-machine-gear">
                  <g fill="#c9a227" stroke="rgba(0,0,0,0.55)" strokeWidth="1.6">
                    {[0, 60, 120, 180, 240, 300].map((a) => (
                      <rect key={a} x="93" y="62" width="7" height="9" rx="1.6" transform={`rotate(${a} 96.5 84)`} />
                    ))}
                    <circle cx="96.5" cy="84" r="13" />
                  </g>
                  <circle cx="96.5" cy="84" r="5" fill="#5d4a26" />
                </g>
                {/* calha de saída apontando pra esteira */}
                <polygon points="116,76 160,92 160,106 116,98" fill="#565d66" stroke="rgba(0,0,0,0.7)" strokeWidth="3" strokeLinejoin="round" />
                <polygon points="116,76 160,92 160,97 116,84" fill="#6b727c" />
              </g>

              {/* esteira com ripas andando e roletes nas pontas */}
              <g>
                {[150, 292, 434].map((x) => (
                  <rect key={x} x={x} y="127" width="9" height="11" fill="#2b2f36" stroke="rgba(0,0,0,0.65)" strokeWidth="2" />
                ))}
                <rect x="112" y="112" width="384" height="16" rx="8" fill="url(#sceneBelt)" stroke="rgba(0,0,0,0.7)" strokeWidth="3" />
                <path d="M118 114.5h372M118 125.5h372" stroke="#e8862e" strokeWidth="2.2" opacity="0.8" />
                <g clipPath="url(#sceneBeltClip)">
                  <g className="logo-belt-stripes">
                    {Array.from({ length: 24 }, (_, i) => 94 + i * 18).map((x) => (
                      <rect key={x} x={x} y="114" width="7" height="12" rx="2" fill="rgba(255,255,255,0.20)" />
                    ))}
                  </g>
                </g>
                {[126, 482].map((cx) => (
                  <g key={cx} className="logo-roller">
                    <circle cx={cx} cy="120" r="6.5" fill="#3a3f47" stroke="rgba(0,0,0,0.7)" strokeWidth="2.2" />
                    <path d={`M${cx - 5} 120h10M${cx} 115v10`} stroke="#c9a227" strokeWidth="2.2" strokeLinecap="round" />
                  </g>
                ))}
              </g>

              {/* minérios viajando: saem da calha, andam na esteira, caem no baú */}
              {[
                { c: "#d7dbe0", d: "0s" },
                { c: "#e07a3f", d: "-2.8s" },
                { c: "#ffc93c", d: "-5.6s" },
              ].map((it) => (
                <g key={it.c} className="logo-ore" style={{ animationDelay: it.d }}>
                  <rect x="0" y="0" width="17" height="17" rx="3.5" fill={it.c} stroke="rgba(0,0,0,0.7)" strokeWidth="2.4" />
                  <rect x="0" y="0" width="17" height="6" rx="3" fill="rgba(255,255,255,0.45)" />
                  <circle cx="5.5" cy="11.5" r="1.7" fill="rgba(0,0,0,0.35)" />
                  <circle cx="12" cy="13" r="1.4" fill="rgba(0,0,0,0.35)" />
                </g>
              ))}

              {/* baú recebendo (cores do baú do jogo); desenhado depois dos
                  minérios pra eles sumirem atrás da frente ao cair dentro */}
              <g>
                <rect x="496" y="84" width="94" height="44" rx="6" fill="url(#sceneChest)" stroke="rgba(0,0,0,0.75)" strokeWidth="3.5" />
                <rect x="496" y="84" width="94" height="11" rx="5" fill="#b98548" />
                <rect x="512" y="84" width="9" height="44" fill="#6e4a22" />
                <rect x="565" y="84" width="9" height="44" fill="#6e4a22" />
                {/* boca escura aberta */}
                <rect x="501" y="75" width="84" height="12" rx="6" fill="#241708" stroke="rgba(0,0,0,0.7)" strokeWidth="2.5" />
                {/* fechadura dourada */}
                <rect x="535" y="95" width="16" height="18" rx="3" fill="#c9a227" stroke="rgba(0,0,0,0.65)" strokeWidth="2.4" />
                <circle cx="543" cy="102" r="2.8" fill="#241708" />
                <rect x="541.6" y="102" width="2.8" height="6" rx="1.4" fill="#241708" />
                {/* dobradiças atrás (lado direito): a tampa abre inclinada
                    para trás, longe da esteira, e o minério cai pela boca */}
                <rect x="580" y="70" width="12" height="10" rx="2.5" fill="#6e4a22" stroke="rgba(0,0,0,0.7)" strokeWidth="2.2" />
                {/* tampa aberta que bate a cada minério que cai */}
                <g className="logo-chest-lid">
                  <rect x="494" y="60" width="98" height="16" rx="7" fill="#b98548" stroke="rgba(0,0,0,0.75)" strokeWidth="3.5" />
                  <rect x="512" y="60" width="9" height="16" fill="#6e4a22" />
                  <rect x="565" y="60" width="9" height="16" fill="#6e4a22" />
                  <rect x="494" y="60" width="98" height="6" rx="3" fill="rgba(255,255,255,0.22)" />
                </g>
              </g>

              {/* +1 dourado a cada minério guardado */}
              {["0s", "-2.8s", "-5.6s"].map((d) => (
                <text
                  key={d}
                  className="logo-ore-plus"
                  x="572"
                  y="50"
                  textAnchor="middle"
                  fontSize="18"
                  fontWeight="900"
                  fill="#ffc93c"
                  stroke="rgba(0,0,0,0.55)"
                  strokeWidth="0.7"
                  style={{ animationDelay: d }}
                >
                  +1
                </text>
              ))}
            </svg>
          </div>
          {/* menu principal organizado */}
          <nav aria-label="Menu principal" className="ui-scale relative z-[1] mb-auto mt-12 flex w-full max-w-[320px] flex-col gap-3">
            <div className="relative w-full">
              {/* robozinho ajudante andando sobre o botão principal (não bloqueia o toque) */}
              <div
                className="logo-robot-track pointer-events-none absolute inset-x-3 -top-[38px] z-10 h-[42px]"
                style={{ containerType: "inline-size" }}
                aria-hidden
              >
                <div className="logo-robot-walk absolute bottom-0 left-0 w-[44px]">
                  <svg className="logo-robot-face block h-auto w-full" viewBox="0 0 64 62">
                    <ellipse cx="32" cy="58" rx="17" ry="3.6" fill="rgba(0,0,0,0.35)" />
                    <g className="logo-robot-bob">
                      {/* itemzinho carregado na cabeça */}
                      <rect x="38" y="2" width="13" height="13" rx="3" fill="#e07a3f" stroke="rgba(0,0,0,0.65)" strokeWidth="2.2" />
                      <rect x="38" y="2" width="13" height="5" rx="2.4" fill="rgba(255,255,255,0.45)" />
                      {/* antena com bolinha verde */}
                      <path d="M26 16V6" stroke="#2e3238" strokeWidth="3.4" strokeLinecap="round" />
                      <circle cx="26" cy="5" r="8" fill="#8fe388" opacity="0.3" className="logo-robot-antenna" />
                      <circle className="logo-robot-antenna" cx="26" cy="5" r="4.4" fill="#8fe388" stroke="rgba(0,0,0,0.55)" strokeWidth="1.6" />
                      {/* bracinho balançando */}
                      <g className="logo-robot-arm">
                        <rect x="47" y="28" width="6" height="17" rx="3" fill="#c98f1f" stroke="rgba(0,0,0,0.55)" strokeWidth="1.8" />
                        <circle cx="50" cy="46" r="4" fill="#2e3238" />
                      </g>
                      {/* corpo dourado voxel */}
                      <rect x="13" y="16" width="38" height="30" rx="7" fill="#e8b13c" stroke="rgba(0,0,0,0.65)" strokeWidth="2.6" />
                      <rect x="13" y="16" width="38" height="10" rx="5" fill="#f5cd6b" />
                      <rect x="13" y="39" width="38" height="7" rx="3.5" fill="#c98f1f" />
                      {/* olhão que pisca, olhando pra onde anda */}
                      <g className="logo-robot-eye">
                        <circle cx="35" cy="31" r="9" fill="#22262c" />
                        <circle cx="37.5" cy="31" r="5.2" fill="#bfe3ff" />
                        <circle cx="35.8" cy="28.8" r="1.9" fill="#ffffff" />
                      </g>
                      {/* luzinha no peito */}
                      <circle cx="20" cy="24" r="2.6" fill="#ffd93c" stroke="rgba(0,0,0,0.45)" strokeWidth="1.2" className="logo-robot-antenna" />
                      {/* bochecha */}
                      <circle cx="19" cy="37" r="3" fill="rgba(224,122,63,0.55)" />
                    </g>
                    {/* rodinha única girando */}
                    <g className="logo-robot-wheel">
                      <circle cx="32" cy="51" r="8" fill="#2e3238" stroke="rgba(0,0,0,0.7)" strokeWidth="2.2" />
                      <path d="M32 44v14M25 51h14" stroke="#c7d0d9" strokeWidth="2.6" strokeLinecap="round" />
                      <circle cx="32" cy="51" r="2.4" fill="#c9a227" />
                    </g>
                  </svg>
                </div>
              </div>
            {hasSave ? (
              <button
                type="button"
                aria-label={ready ? "Continuar jogando BoxFactory" : "Carregando o BoxFactory"}
                disabled={!ready}
                data-pad-primary
                onClick={enterGame}
                className="title-btn-primary w-full px-6 py-4 text-[20px] font-black tracking-wide disabled:opacity-60"
              >
                {ready ? "▶ CONTINUAR" : "Carregando…"}
              </button>
            ) : (
              <button
                type="button"
                aria-label={ready ? "Começar um novo jogo" : "Carregando o BoxFactory"}
                disabled={!ready}
                data-pad-primary
                onClick={() => { gameAudio.unlock(); gameAudio.select(); openNewWorldChoice(currentSlot, null); }}
                className="title-btn-primary w-full px-6 py-4 text-[20px] font-black tracking-wide disabled:opacity-60"
              >
                {ready ? "▶ NOVO JOGO" : "Carregando…"}
              </button>
            )}
            </div>
            <button
              type="button"
              aria-label="Abrir saves"
              disabled={!ready}
              onClick={() => { gameAudio.unlock(); gameAudio.select(); setTitlePanel("saves"); }}
              className="title-btn flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[15.5px] font-bold"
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
                onClick={() => { gameAudio.unlock(); gameAudio.select(); openConfirmNew(); setTitlePanel("confirmNew"); }}
                className="title-btn flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[15.5px] font-bold"
              >
                <span aria-hidden>✦</span> Novo jogo
              </button>
            )}
            <div className="flex w-full gap-2.5">
              <button
                type="button"
                aria-label="Como jogar BoxFactory"
                onClick={() => { gameAudio.unlock(); gameAudio.select(); setHelpFromTitle(true); setShowTitle(false); setOverlay("help"); }}
                className="title-btn flex flex-1 items-center justify-center gap-2 px-3 py-3.5 text-[15.5px] font-bold"
              >
                <span aria-hidden>?</span> Como jogar
              </button>
              <button
                type="button"
                aria-label="Abrir manual de máquinas, itens e minérios"
                onClick={() => { gameAudio.unlock(); gameAudio.select(); setHelpFromTitle(true); setShowTitle(false); setOverlay("manual"); }}
                className="title-btn flex flex-1 items-center justify-center gap-2 px-3 py-3.5 text-[15.5px] font-bold"
              >
                <span aria-hidden>📖</span> Manual
              </button>
            </div>
          </nav>
          {padName && (
            <p role="status" className="relative z-[1] mt-5 flex items-center gap-1.5 text-center text-[12.5px] font-bold text-white/70">
              🎮 {padName} conectado · <PadGlyphChip glyph="a" small /> continuar · D-pad navegar · <PadGlyphChip glyph="b" small /> voltar
            </p>
          )}
          <p className={`${padName ? "mt-3" : "mt-6"} relative z-[1] pb-safe text-center text-[12px] text-white/45`}>
            <a href="https://github.com/RichardLeichter" target="_blank" rel="noreferrer" aria-label="Criado por r_leichter — abrir GitHub do criador em nova aba" className="underline decoration-white/30 underline-offset-2 active:text-white/80">Criado por r_leichter</a>
          </p>

          {/* painel: saves — vários mundos, um por slot */}
          {titlePanel === "saves" && (
            <div data-pad-scope className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Saves">
              <div className="ui-scale my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl lg:max-w-md">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">💾 Mundos salvos</h2>
                  <button type="button" aria-label="Fechar saves" onClick={() => setTitlePanel(null)} className="hud-btn">✕</button>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-white/65">
                  Cada slot é um mundo separado, salvo sozinho, com seu bioma (Clássico/Cavernas/Lua/Praia/Mapa próprio), seu modo (Normal/Criativo) — os dois definitivos — e sua seed.
                  Trocar de mundo salva o atual antes — nada se perde.
                </p>
                <div className="mt-3 flex max-h-[58vh] flex-col gap-2 overflow-y-auto pr-1">
                  {Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).map((slot) => {
                    const info = slots.find((entry) => entry.slot === slot);
                    const isCurrent = slot === currentSlot;
                    const name = info?.name ?? (slot === 1 ? "Minha fábrica" : `Mundo ${slot}`);
                    if (!info && !(isCurrent && hasSave)) {
                      return (
                        <div key={slot} className="rounded-xl border border-dashed border-white/18 bg-black/20 p-3">
                          <p className="text-[14px] font-bold text-white/60">Slot {slot} · vazio</p>
                          <button
                            type="button"
                            aria-label={`Criar novo mundo no slot ${slot}`}
                            disabled={slotBusy}
                            onClick={() => { gameAudio.unlock(); gameAudio.select(); openNewWorldChoice(slot, "saves"); }}
                            className="action-btn mt-2 w-full !py-2.5 disabled:opacity-50"
                          >
                            🌱 Novo mundo aqui
                          </button>
                        </div>
                      );
                    }
                    const level = isCurrent ? s.level : info?.level ?? 1;
                    const worldType: WorldType = isCurrent ? s.worldType : info?.worldType ?? "classic";
                    const creative = isCurrent ? s.creative : info?.creative ?? false;
                    const buildings = isCurrent ? s.buildings.length : info?.buildings ?? 0;
                    const playSeconds = isCurrent ? s.playSeconds : info?.playSeconds ?? 0;
                    return (
                      <div
                        key={slot}
                        className={`rounded-xl border-2 p-3 ${isCurrent ? "border-[#ffc93c]/70 bg-[#3a3423]" : "border-white/12 bg-black/25"}`}
                      >
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-bold">
                          <span className="min-w-[7rem] flex-1 truncate">{name}</span>
                          <span className={`shrink-0 rounded px-1.5 py-px text-[10.5px] font-bold ${worldType === "cave" ? "bg-[#67e8f9] text-black" : "bg-white/15 text-white/75"}`}>
                            {{ classic: "🌳 Clássico", cave: "🕳 Cavernas", moon: "🌕 Lua", beach: "🏖️ Praia", custom: "✎ Mapa próprio" }[worldType]}
                          </span>
                          <span className={`shrink-0 rounded px-1.5 py-px text-[10.5px] font-bold ${creative ? "bg-[#c9a227] text-black" : "bg-white/15 text-white/75"}`}>
                            {creative ? "✦ Criativo" : "🏭 Normal"}
                          </span>
                          {isCurrent && (
                            <span className="shrink-0 rounded bg-[#8fe388] px-1.5 py-px text-[10.5px] font-bold text-black">aberto</span>
                          )}
                          <span className="ml-auto shrink-0 font-mono text-[11px] font-normal text-white/55">slot {slot}</span>
                        </p>
                        <p className="mt-0.5 font-mono text-[12px] leading-relaxed text-white/70">
                          Nível {level} de {maxLevelFor(worldType)} · {levelDef(level, worldType).name} · {buildings} construções
                          <br />
                          {(isCurrent ? s.worldSeed : info?.worldSeed ?? 0) > 0
                            ? <>seed {isCurrent ? s.worldSeed : info?.worldSeed} · </>
                            : <>mapa clássico original · </>}
                          Tempo de jogo: {formatPlayTime(playSeconds)}
                          {(isCurrent ? lastSavedAt ?? info?.updatedAt : info?.updatedAt) ? (
                            <> · salvo em {formatSavedAt((isCurrent ? lastSavedAt ?? info?.updatedAt : info?.updatedAt) as string)}</>
                          ) : null}
                        </p>
                        {renamingSlot === slot ? (
                          <div className="mt-2 flex gap-1.5">
                            <input
                              value={slotNameDraft}
                              onChange={(e) => setSlotNameDraft(e.target.value)}
                              maxLength={40}
                              aria-label={`Novo nome do mundo do slot ${slot}`}
                              className="min-w-0 flex-1 rounded-lg border-2 border-white/20 bg-black/35 px-2.5 py-2 text-[14px] font-bold text-white outline-none focus:border-[#ffc93c]"
                            />
                            <button type="button" aria-label="Salvar nome do mundo" onClick={() => void renameSlot(slot)} className="action-btn shrink-0 slot-on ">Salvar</button>
                            <button type="button" aria-label="Cancelar renomear" onClick={() => setRenamingSlot(null)} className="action-btn shrink-0">✕</button>
                          </div>
                        ) : confirmDeleteSlot === slot ? (
                          <div className="mt-2 rounded-lg bg-[#5a2b2e]/60 p-2">
                            <p className="text-[12.5px] font-bold text-[#ffb3b5]">
                              Apagar “{name}” de vez? Os outros mundos ficam intactos.
                            </p>
                            <div className="mt-1.5 flex gap-1.5">
                              <button type="button" aria-label="Cancelar apagar mundo" onClick={() => setConfirmDeleteSlot(null)} className="action-btn flex-1 !py-2">Cancelar</button>
                              <button
                                type="button"
                                aria-label={`Confirmar apagar mundo do slot ${slot}`}
                                disabled={slotBusy}
                                onClick={() => void deleteSlot(slot)}
                                className="title-btn-danger flex-1 !py-2 disabled:opacity-50"
                              >
                                Sim, apagar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 flex gap-1.5">
                            {isCurrent ? (
                              <button
                                type="button"
                                aria-label="Continuar neste mundo"
                                onClick={enterGame}
                                className="flex-1 rounded-lg border-2 border-black/70 bg-[#c9a227] px-3 py-2.5 text-[14px] font-black text-black active:translate-y-0.5"
                              >
                                ▶ Continuar
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Carregar e jogar o mundo do slot ${slot}`}
                                disabled={slotBusy}
                                onClick={() => void loadSlot(slot)}
                                className="flex-1 rounded-lg border-2 border-black/70 bg-[#c9a227] px-3 py-2.5 text-[14px] font-black text-black active:translate-y-0.5 disabled:opacity-50"
                              >
                                ▶ Carregar e jogar
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Renomear mundo do slot ${slot}`}
                              onClick={() => { setRenamingSlot(slot); setSlotNameDraft(name); }}
                              className="action-btn shrink-0 !px-3"
                            >
                              ✏️
                            </button>
                            <button
                              type="button"
                              aria-label={`Apagar mundo do slot ${slot}`}
                              onClick={() => setConfirmDeleteSlot(slot)}
                              className="action-btn shrink-0 !bg-[#5a2b2e] !px-3 text-[#ffb3b5]"
                            >
                              🗑
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-center text-[11.5px] text-white/45">
                  O mundo aberto salva sozinho a cada poucos segundos.
                </p>
              </div>
            </div>
          )}

          {/* painel: confirmar novo jogo */}
          {titlePanel === "confirmNew" && (
            <div data-pad-scope className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Confirmar novo jogo">
              <div className="ui-scale my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl lg:max-w-md">
                <h2 className="text-lg font-bold">Começar um novo jogo?</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-white/85">
                  O slot {currentSlot} continua salvo: crie o novo num slot vazio, ou apague o atual e recomece nele.
                </p>
                <div className="mt-3 flex flex-col gap-3">
                  {biomePicker}
            {modePicker}
                  {seedRow}
                </div>
                <div className="mt-4 flex flex-col gap-3">
                  {slots.length < MAX_SLOTS && (
                    <button
                      type="button"
                      aria-label="Novo mundo em slot vazio, mantendo o atual"
                      disabled={!canCreateWorld || slotBusy}
                      onClick={() => {
                        if (pendingCreative === null || pendingWorldType === null || !seedValid) return;
                        const empty = Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).find(
                          (slot) => !slots.some((entry) => entry.slot === slot),
                        );
                        if (empty) void createInSlot(empty, pendingCreative, pendingWorldType);
                      }}
                      className="title-btn-primary w-full px-4 py-3.5 disabled:opacity-60"
                    >
                      <span className="block text-[15px] font-black leading-tight">Criar mundo em slot vazio</span>
                      <span className="block text-[12px] font-bold text-black/65">{createSummary} · mantém o atual</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Apagar o mundo atual e recomeçar nele"
                    disabled={!canCreateWorld}
                    onClick={() => {
                      if (pendingCreative === null || pendingWorldType === null || !seedValid) return;
                      gameAudio.unlock();
                      gameAudio.select();
                      newWorld(true, currentSlotRef.current, pendingCreative, pendingWorldType);
                    }}
                    className="title-btn-danger w-full px-4 py-3.5 text-[15.5px] font-bold"
                  >
                    Apagar o atual e recomeçar
                  </button>
                  <button type="button" aria-label="Cancelar novo jogo" onClick={() => setTitlePanel(null)} className="title-btn w-full px-4 py-3.5 text-[15.5px] font-bold">Cancelar</button>
                </div>
              </div>
            </div>
          )}

          {/* painel: novo mundo — escolha de bioma + modo (definitivos) + seed */}
          {titlePanel === "newWorld" && newWorldSlot !== null && (
            <div data-pad-scope className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Novo mundo: escolher bioma, modo e seed">
              <div className="ui-scale my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl lg:max-w-md">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">Novo mundo</h2>
                  <button
                    type="button"
                    aria-label="Cancelar novo mundo"
                    onClick={() => setTitlePanel(newWorldReturn)}
                    className="title-btn grid h-10 w-10 shrink-0 place-items-center text-[15px] font-bold"
                  >
                    ✕
                  </button>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-white/60">
                  {newWorldReturn === "saves"
                    ? `Slot ${newWorldSlot} · os outros mundos continuam salvos.`
                    : "Sua primeira fábrica nasce aqui."}
                </p>
                <div className="mt-3 flex flex-col gap-3">
                  {biomePicker}
            {modePicker}
                  {seedRow}
                </div>
                <div className="mt-4 flex flex-col gap-3">
                  <button
                    type="button"
                    aria-label={
                      pendingWorldType === null
                        ? "Criar mundo: escolha o bioma primeiro"
                        : pendingCreative === null
                          ? "Criar mundo: escolha Normal ou Criativo primeiro"
                          : `Criar mundo ${WORLD_TYPE_LABEL[pendingWorldType]} ${pendingCreative ? "criativo" : "normal"} com a seed ${seedDraft} e começar`
                    }
                    disabled={!canCreateWorld || slotBusy}
                    data-pad-primary
                    onClick={() => {
                      if (pendingCreative === null || pendingWorldType === null || !seedValid) return;
                      gameAudio.unlock();
                      gameAudio.select();
                      if (newWorldSlot === currentSlotRef.current && !hasSave) {
                        newWorld(true, newWorldSlot, pendingCreative, pendingWorldType);
                      } else {
                        void createInSlot(newWorldSlot, pendingCreative, pendingWorldType);
                      }
                    }}
                    className="title-btn-primary w-full px-4 py-3.5 disabled:opacity-60"
                  >
                    <span className="block text-[17px] font-black leading-tight">Criar mundo</span>
                    <span className="block text-[12px] font-bold text-black/65">{createSummary}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Cancelar e voltar"
                    onClick={() => setTitlePanel(newWorldReturn)}
                    className="title-btn w-full px-4 py-3.5 text-[15.5px] font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* painel: configurações */}
          {titlePanel === "settings" && (
            <div data-pad-scope className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label="Configurações">
              <div className="ui-scale my-auto w-full max-w-sm rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 text-left shadow-2xl lg:max-w-md">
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

/** Mini scene drawn in code for each biome card — choose by eye, not
 *  text. Each card stars that biome's machine in the game's voxel style:
 *  the golden mineradora with its spinning rotor feeding a belt of ore
 *  into a chest (Clássico), and the lava generator with its molten core
 *  and turbine drinking from a lava pool beside glowing crystals
 *  (Cavernas). Pure SVG + CSS motion, no image weight. */
function BiomeScene({ type }: { type: WorldType }) {
  if (type === "cave") return <CaveBiomeScene />;
  if (type === "moon") return <MoonBiomeScene />;
  if (type === "beach") return <BeachBiomeScene />;
  if (type === "custom") return <CustomBiomeScene />;
  return <ClassicBiomeScene />;
}

function ClassicBiomeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="bc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fd0f7" />
          <stop offset="1" stopColor="#dff6ff" />
        </linearGradient>
        <linearGradient id="bc-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#63b843" />
          <stop offset="1" stopColor="#3f8f2e" />
        </linearGradient>
        <linearGradient id="bc-machine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9ae35" />
          <stop offset="1" stopColor="#a87f24" />
        </linearGradient>
        <linearGradient id="bc-machine-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0c94e" />
          <stop offset="1" stopColor="#c9a227" />
        </linearGradient>
        <linearGradient id="bc-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5ea8dd" />
          <stop offset="1" stopColor="#2f6fae" />
        </linearGradient>
        <linearGradient id="bc-belt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#33373f" />
          <stop offset="1" stopColor="#1d2026" />
        </linearGradient>
        <radialGradient id="bc-sun-glow">
          <stop offset="0" stopColor="#ffe98a" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffe98a" stopOpacity="0" />
        </radialGradient>
        <clipPath id="bc-belt-clip">
          <rect x="88" y="56" width="76" height="36" />
        </clipPath>
      </defs>

      {/* sky, sun, clouds, hills */}
      <rect width="200" height="56" fill="url(#bc-sky)" />
      <circle cx="174" cy="16" r="24" fill="url(#bc-sun-glow)" />
      <g className="biome-sun-rays" stroke="#ffd93c" strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
        <path d="M174 0v4M160 4l3 3M188 4l-3 3M156 16h4M188 16h4" />
      </g>
      <circle cx="174" cy="16" r="9.5" fill="#ffd93c" stroke="#e8a812" strokeWidth="2" />
      <circle cx="171" cy="13" r="3" fill="#fff3b0" />
      <g className="biome-cloud" fill="#ffffff" opacity="0.95">
        <ellipse cx="36" cy="15" rx="15" ry="6" />
        <ellipse cx="47" cy="11" rx="10" ry="6" />
        <ellipse cx="26" cy="11" rx="8" ry="5" />
      </g>
      <g className="biome-cloud" style={{ animationDelay: "-4.5s" }} fill="#ffffff" opacity="0.75">
        <ellipse cx="118" cy="9" rx="11" ry="4.5" />
        <ellipse cx="126" cy="6" rx="7" ry="4" />
      </g>
      <path d="M88 22q3-3 6 0q3-3 6 0M104 28q2.5-2.5 5 0q2.5-2.5 5 0" stroke="#3a5a72" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M0 56Q34 38 68 48T140 46T200 42V64H0Z" fill="#4c9c3c" opacity="0.65" />
      <path d="M0 58Q52 48 104 54T200 52V116H0Z" fill="url(#bc-grass)" />
      {/* voxel tile seams + sunlit patches */}
      <g stroke="#2e6e22" strokeWidth="1.4" opacity="0.35">
        <path d="M0 76Q100 68 200 72M0 96Q100 88 200 92" fill="none" />
        <path d="M34 56L26 116M78 54L74 116M122 54L124 116M164 52L172 116" fill="none" />
      </g>
      <ellipse cx="150" cy="66" rx="34" ry="7" fill="#a8e063" opacity="0.28" />
      <ellipse cx="44" cy="70" rx="26" ry="6" fill="#a8e063" opacity="0.22" />

      {/* power pole + wire to the machine */}
      <path d="M64 38Q104 24 140 36M152 36Q178 28 200 34" stroke="#4a3520" strokeWidth="1.7" fill="none" />
      <rect x="144" y="34" width="4.5" height="44" rx="1.5" fill="#7a4a21" stroke="#4a2c10" strokeWidth="1.4" />
      <rect x="134" y="36" width="24" height="4" rx="1.5" fill="#8a5a2b" stroke="#4a2c10" strokeWidth="1.4" />
      <circle cx="138" cy="35" r="2.4" fill="#f2f2f2" stroke="#4a2c10" strokeWidth="1" />
      <circle cx="154" cy="35" r="2.4" fill="#f2f2f2" stroke="#4a2c10" strokeWidth="1" />

      {/* tree */}
      <ellipse cx="22" cy="90" rx="17" ry="4.5" fill="#1e4d16" opacity="0.35" />
      <polygon points="19,90 21,66 25,66 27,90" fill="#7a4a21" stroke="#4a2c10" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M23 74L14 64M23 70L32 60" stroke="#7a4a21" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="13" cy="52" r="12" fill="#2e7d32" stroke="#1e5c24" strokeWidth="2" />
      <circle cx="27" cy="44" r="14" fill="#388e3c" stroke="#1e5c24" strokeWidth="2" />
      <circle cx="38" cy="55" r="10.5" fill="#43a047" stroke="#1e5c24" strokeWidth="2" />
      <circle cx="24" cy="60" r="11" fill="#35913c" stroke="#1e5c24" strokeWidth="2" />
      <circle cx="21" cy="40" r="4.5" fill="#66bb4a" />
      <circle cx="33" cy="50" r="3.6" fill="#66bb4a" />
      <circle cx="12" cy="48" r="3" fill="#57ab45" />
      <circle cx="17" cy="57" r="2" fill="#e5484d" />
      <circle cx="30" cy="62" r="2" fill="#e5484d" />
      <circle cx="36" cy="49" r="1.8" fill="#e5484d" />

      {/* ore patch the mineradora stands on */}
      <ellipse cx="56" cy="98" rx="36" ry="9" fill="#8d8271" />
      <ellipse cx="56" cy="96" rx="32" ry="7.5" fill="#9c917d" />
      {([[34, 95], [46, 99], [66, 100], [78, 95], [55, 93]] as const).map(([x, y]) => (
        <polygon key={`${x}-${y}`} points={`${x - 4},${y + 2} ${x - 1},${y - 3} ${x + 4},${y - 1} ${x + 3},${y + 3}`} fill="#e08a4c" stroke="#9c5a24" strokeWidth="1.2" strokeLinejoin="round" />
      ))}

      {/* the mineradora, hero of the card */}
      <ellipse cx="68" cy="96" rx="40" ry="7" fill="#1e4d16" opacity="0.4" />
      <polygon points="88,42 99,33 99,81 88,90" fill="#7a5c22" stroke="#4a380f" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="36,42 47,33 99,33 88,42" fill="url(#bc-machine-top)" stroke="#4a380f" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="44,40 52,35.5 92,35.5 84,40" fill="#f7dc7a" opacity="0.8" />
      <g stroke="#4a380f" strokeWidth="2" strokeLinecap="round" opacity="0.75">
        <path d="M92 52l4-3M92 60l4-3M92 68l4-3" />
      </g>
      <rect x="36" y="42" width="52" height="48" rx="4" fill="url(#bc-machine)" stroke="#4a380f" strokeWidth="2" />
      <rect x="41" y="47" width="42" height="36" rx="3" fill="#b98f2e" stroke="#7a5c22" strokeWidth="1.6" />
      <circle cx="62" cy="65" r="17" fill="#3a2f18" stroke="#5d4a26" strokeWidth="2" />
      <circle cx="62" cy="65" r="14.5" fill="#2b2f36" />
      <g className="biome-rotor">
        <g stroke="#d8d8de" strokeWidth="5" strokeLinecap="round">
          <path d="M62 65L62 52M62 65L73.3 71.5M62 65L50.7 71.5" />
        </g>
        <circle cx="62" cy="52" r="3.4" fill="#e8862e" stroke="#4a380f" strokeWidth="1.4" />
        <circle cx="73.3" cy="71.5" r="3.4" fill="#e8862e" stroke="#4a380f" strokeWidth="1.4" />
        <circle cx="50.7" cy="71.5" r="3.4" fill="#e8862e" stroke="#4a380f" strokeWidth="1.4" />
      </g>
      <circle cx="62" cy="65" r="5.2" fill="#e8e8e8" stroke="#4a4a50" strokeWidth="1.8" />
      <circle cx="62" cy="65" r="2" fill="#4a4a50" />
      {([[40, 46], [84, 46], [40, 86], [84, 86]] as const).map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="2" fill="#5d4a26" />
          <circle cx={x - 0.6} cy={y - 0.6} r="0.8" fill="#f7dc7a" />
        </g>
      ))}
      <circle cx="82" cy="51" r="4.6" fill="#7ee787" opacity="0.35" className="biome-glow-pulse" />
      <circle cx="82" cy="51" r="2.6" fill="#3fae4a" stroke="#1e5c24" strokeWidth="1.2" className="biome-blink" />
      <rect x="36" y="85" width="52" height="5" fill="#2b2f36" />
      <path d="M40 90l4-5M50 90l4-5M60 90l4-5M70 90l4-5M80 90l4-5" stroke="#ffd93c" strokeWidth="2.6" />
      <rect x="33" y="90" width="58" height="5" rx="2" fill="#5d4a26" stroke="#4a380f" strokeWidth="1.4" />
      <polygon points="88,72 97,68 97,81 88,85" fill="#5d4a26" stroke="#4a380f" strokeWidth="1.6" strokeLinejoin="round" />

      {/* belt carrying ore to the chest */}
      <ellipse cx="130" cy="94" rx="38" ry="5" fill="#1e4d16" opacity="0.35" />
      <polygon points="94,88 164,84 164,90 94,94" fill="#17191d" stroke="#0c0d10" strokeWidth="1.6" strokeLinejoin="round" />
      {[104, 118, 132, 146, 158].map((x) => (
        <circle key={x} cx={x} cy={90.5 - (x - 94) * 0.057} r="2.6" fill="#565d68" stroke="#0c0d10" strokeWidth="1.2" />
      ))}
      <polygon points="94,76 164,72 164,84 94,88" fill="url(#bc-belt)" stroke="#0c0d10" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M94 77.6L164 73.6M94 86.4L164 82.4" stroke="#e8862e" strokeWidth="2.6" />
      <path d="M104 78.5l4.5 3.4-4.5 3.4M122 77.5l4.5 3.4-4.5 3.4M140 76.5l4.5 3.4-4.5 3.4" stroke="#ffd93c" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
      <g clipPath="url(#bc-belt-clip)">
        <g className="biome-belt-items">
          {[82, 110, 138, 166].map((x) => (
            <g key={x} transform={`translate(${x} ${79 - (x - 82) * 0.045})`}>
              <polygon points="-6,3 -3,-4 3,-5 7,0 5,4 -3,4.5" fill="#e08a4c" stroke="#9c5a24" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="-3,-4 3,-5 2,-1 -2,0" fill="#f4b183" />
              <circle cx="2.5" cy="2" r="1.3" fill="#9c5a24" />
            </g>
          ))}
        </g>
      </g>

      {/* chest receiving the ore */}
      <ellipse cx="178" cy="94" rx="20" ry="4.5" fill="#1e4d16" opacity="0.4" />
      <polygon points="188,58 196,52 196,84 188,90" fill="#7c5226" stroke="#4a2c10" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="160,58 168,52 196,52 188,58" fill="#c98f4e" stroke="#4a2c10" strokeWidth="2" strokeLinejoin="round" />
      <rect x="160" y="58" width="28" height="32" rx="3" fill="#a9713a" stroke="#4a2c10" strokeWidth="2" />
      <rect x="160" y="58" width="28" height="9" fill="#8a5a2b" />
      <path d="M160 67h28M169 67v23M179 67v23" stroke="#6e4a22" strokeWidth="1.6" />
      <rect x="171" y="64" width="6.5" height="9" rx="1.4" fill="#ffd93c" stroke="#4a2c10" strokeWidth="1.5" />
      <circle cx="174.2" cy="68" r="1.5" fill="#4a2c10" />

      {/* pond, reeds, grass and flowers in front */}
      <ellipse cx="28" cy="108" rx="33" ry="9" fill="#e3c878" />
      <ellipse cx="28" cy="107" rx="28" ry="7.4" fill="url(#bc-water)" />
      <path d="M12 106q5-3 10 0q5 3 10 0" stroke="#cdeeff" strokeWidth="2" fill="none" strokeLinecap="round" className="biome-sparkle" />
      <path d="M50 110q4-2.4 8 0" stroke="#cdeeff" strokeWidth="1.8" fill="none" strokeLinecap="round" className="biome-sparkle" style={{ animationDelay: "-1.2s" }} />
      <g stroke="#2e7d32" strokeWidth="2" strokeLinecap="round">
        <path d="M4 108q-1-8 2-12M9 109q0-7 3-10" fill="none" />
      </g>
      <rect x="4.6" y="92" width="3.4" height="7" rx="1.7" fill="#7a4a21" />
      <g stroke="#2e6e22" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d="M112 108q-1-6-4-8M115 108q0-7 2-9M118 108q1-5 5-7" />
        <path d="M188 104q-1-6-4-8M191 104q0-7 2-9" />
        <path d="M70 110q-1-5-4-7M73 110q0-6 2-8" />
      </g>
      {([[124, 104, "#ff8fab"], [130, 108, "#ffd93c"], [104, 100, "#ffffff"], [196, 98, "#ff8fab"], [86, 106, "#ffd93c"]] as const).map(([x, y, c]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x} ${y + 5}v-5`} stroke="#2e6e22" strokeWidth="1.6" />
          <circle cx={x} cy={y - 1.5} r="2.4" fill={c} />
          <circle cx={x} cy={y - 1.5} r="1" fill="#fff3b0" />
        </g>
      ))}
    </svg>
  );
}

function CaveBiomeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <radialGradient id="bv-bg" cx="0.5" cy="0.42" r="0.95">
          <stop offset="0" stopColor="#2c3550" />
          <stop offset="0.6" stopColor="#1d2438" />
          <stop offset="1" stopColor="#12172a" />
        </radialGradient>
        <linearGradient id="bv-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d465e" />
          <stop offset="1" stopColor="#232a3d" />
        </linearGradient>
        <linearGradient id="bv-machine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d5638" />
          <stop offset="1" stopColor="#4a3226" />
        </linearGradient>
        <linearGradient id="bv-machine-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9a6c44" />
          <stop offset="1" stopColor="#6e4a33" />
        </linearGradient>
        <radialGradient id="bv-core">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.45" stopColor="#ffb02e" />
          <stop offset="0.8" stopColor="#f06414" />
          <stop offset="1" stopColor="#b83a08" />
        </radialGradient>
        <radialGradient id="bv-lava" cx="0.42" cy="0.4" r="0.85">
          <stop offset="0" stopColor="#ffb02e" />
          <stop offset="0.55" stopColor="#f06414" />
          <stop offset="1" stopColor="#c23c08" />
        </radialGradient>
        <radialGradient id="bv-glow-cyan">
          <stop offset="0" stopColor="#67e8f9" stopOpacity="0.5" />
          <stop offset="1" stopColor="#67e8f9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bv-glow-warm">
          <stop offset="0" stopColor="#ff8a2e" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff8a2e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bv-vignette" cx="0.5" cy="0.46" r="0.85">
          <stop offset="0.62" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.5" />
        </radialGradient>
        <clipPath id="bv-belt-clip">
          <rect x="6" y="82" width="120" height="26" />
        </clipPath>
      </defs>

      {/* cave wall: rock facets, stalactites, glow worms */}
      <rect width="200" height="116" fill="url(#bv-bg)" />
      <g opacity="0.55">
        <polygon points="0,0 52,0 34,34 0,44" fill="#28314a" />
        <polygon points="52,0 112,0 96,26 34,34" fill="#232c44" />
        <polygon points="112,0 200,0 200,36 150,24 96,26" fill="#2a3350" />
        <polygon points="0,44 34,34 44,78 0,86" fill="#202942" />
        <polygon points="200,36 200,84 168,74 150,24" fill="#242e48" />
      </g>
      <g stroke="#141a2c" strokeWidth="1.6" fill="none" opacity="0.8">
        <path d="M18 20l8 10-4 12M128 14l-6 12 6 10M186 52l-9 8 4 12" />
      </g>
      {([[0, 30, 26], [30, 16, 18], [58, 34, 24], [92, 18, 15], [118, 28, 21], [148, 15, 14], [172, 32, 24]] as const).map(([x, w, len]) => (
        <g key={x}>
          <polygon points={`${x},0 ${x + w},0 ${x + w / 2},${len}`} fill="#1a2136" stroke="#0e1322" strokeWidth="1.6" strokeLinejoin="round" />
          <path d={`M${x + w / 2} ${len}L${x + w - 3} 1`} stroke="#67e8f9" strokeWidth="1.2" opacity="0.28" />
        </g>
      ))}
      {([[24, 30], [76, 20], [106, 34], [136, 18], [192, 26], [48, 44]] as const).map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="#a5f3fc" className="biome-twinkle" style={{ animationDelay: `${-i * 0.7}s` }} />
      ))}

      {/* stone floor with light pools */}
      <path d="M0 84Q60 75 122 81T200 79V116H0Z" fill="url(#bv-floor)" />
      <g stroke="#171d2e" strokeWidth="1.6" opacity="0.7" fill="none">
        <path d="M0 98Q100 91 200 95M36 81L30 116M84 80L82 116M132 81L138 116" />
        <path d="M52 104l10 3-6 5M108 100l9-2 5 6" strokeWidth="1.3" />
      </g>
      <ellipse cx="168" cy="64" rx="42" ry="36" fill="url(#bv-glow-cyan)" className="biome-glow-pulse" />
      <ellipse cx="62" cy="62" rx="46" ry="40" fill="url(#bv-glow-warm)" className="biome-glow-pulse" style={{ animationDelay: "-1.6s" }} />
      <ellipse cx="152" cy="103" rx="56" ry="16" fill="url(#bv-glow-warm)" />

      {/* crystal cluster, faceted and glowing */}
      <ellipse cx="172" cy="86" rx="30" ry="6" fill="#0c101e" opacity="0.6" />
      <g strokeLinejoin="round">
        <polygon points="150,84 157,52 166,84" fill="#1d7d99" stroke="#0e3a44" strokeWidth="1.8" />
        <polygon points="150,84 157,52 159,84" fill="#67e8f9" />
        <polygon points="166,84 175,32 187,84" fill="#1899bd" stroke="#0e3a44" strokeWidth="2" />
        <polygon points="166,84 175,32 178,84" fill="#a5f3fc" />
        <polygon points="175,32 182,58 178,84" fill="#e0fbff" opacity="0.75" />
        <polygon points="184,84 191,56 198,84" fill="#1d7d99" stroke="#0e3a44" strokeWidth="1.8" />
        <polygon points="184,84 191,56 193,84" fill="#67e8f9" />
        <polygon points="158,86 163,68 169,86" fill="#22d3ee" stroke="#0e3a44" strokeWidth="1.6" />
      </g>
      <path d="M175 32L178 84M157 52L159 84" stroke="#ffffff" strokeWidth="1.6" opacity="0.85" />
      <polygon points="146,88 158,80 172,86 186,80 200,88 200,92 146,92" fill="#2c3347" stroke="#141a2c" strokeWidth="1.6" strokeLinejoin="round" />
      {([[152, 44], [188, 40], [170, 24]] as const).map(([x, y], i) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 5}l1.6 3.4L${x + 5} ${y}l-3.4 1.6L${x} ${y + 5}l-1.6-3.4L${x - 5} ${y}l3.4-1.6Z`} fill="#e0fbff" className="biome-sparkle" style={{ animationDelay: `${-i * 0.9}s` }} />
      ))}

      {/* small crystals + stalagmite on the left */}
      <polygon points="0,116 4,88 12,116" fill="#232c44" stroke="#10162a" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M4 88L9 112" stroke="#67e8f9" strokeWidth="1.2" opacity="0.3" />
      <g strokeLinejoin="round">
        <polygon points="13,98 18,80 23,98" fill="#22d3ee" stroke="#0e3a44" strokeWidth="1.6" />
        <polygon points="13,98 18,80 19.5,98" fill="#a5f3fc" />
        <polygon points="21,98 25,87 29,98" fill="#1899bd" stroke="#0e3a44" strokeWidth="1.4" />
      </g>
      <ellipse cx="20" cy="90" rx="15" ry="13" fill="url(#bv-glow-cyan)" opacity="0.7" />

      {/* the lava generator, hero of the card */}
      <ellipse cx="62" cy="95" rx="40" ry="7" fill="#0c101e" opacity="0.65" />
      <polygon points="84,43 95,34 95,82 84,91" fill="#38251a" stroke="#1e130c" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="32,43 43,34 95,34 84,43" fill="url(#bv-machine-top)" stroke="#1e130c" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="40,41 48,36.5 88,36.5 80,41" fill="#c98f5f" opacity="0.75" />
      <g stroke="#1e130c" strokeWidth="2" strokeLinecap="round" opacity="0.8">
        <path d="M88 53l4-3M88 61l4-3M88 69l4-3" />
      </g>
      <rect x="32" y="43" width="52" height="48" rx="4" fill="url(#bv-machine)" stroke="#1e130c" strokeWidth="2" />
      <rect x="37" y="48" width="42" height="36" rx="3" fill="#54382a" stroke="#2e1e14" strokeWidth="1.6" />
      <circle cx="58" cy="66" r="23" fill="url(#bv-glow-warm)" className="biome-glow-pulse" />
      <circle cx="58" cy="66" r="18.5" fill="#201409" stroke="#2e1e14" strokeWidth="2" />
      <circle cx="58" cy="66" r="15.5" fill="url(#bv-core)" />
      <g className="biome-turbine" stroke="#fff1d6" strokeWidth="4" strokeLinecap="round">
        <path d="M58 66L58 54M58 66L68.4 60M58 66L68.4 72M58 66L58 78M58 66L47.6 72M58 66L47.6 60" />
      </g>
      <circle cx="58" cy="66" r="5" fill="#ff8a2e" stroke="#7a2408" strokeWidth="1.8" />
      <circle cx="58" cy="66" r="2" fill="#fff3b0" />
      {([[36, 47], [80, 47], [36, 87], [80, 87]] as const).map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <polygon points={`${x},${y - 3.4} ${x + 2.8},${y} ${x},${y + 3.4} ${x - 2.8},${y}`} fill="#4a3568" stroke="#241539" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx={x - 0.8} cy={y - 1} r="0.9" fill="#c4b5fd" />
        </g>
      ))}
      {/* heat meter bars on the machine face */}
      <g>
        <rect x="75" y="54" width="4" height="7" rx="1.6" fill="#f06414" className="biome-heat" />
        <rect x="75" y="63" width="4" height="7" rx="1.6" fill="#ffb02e" className="biome-heat" style={{ animationDelay: "-0.5s" }} />
        <rect x="75" y="72" width="4" height="7" rx="1.6" fill="#ffd93c" className="biome-heat" style={{ animationDelay: "-1s" }} />
      </g>
      <circle cx="82" cy="49" r="7" fill="#ffd93c" stroke="#1e130c" strokeWidth="1.8" />
      <polygon points="83.6,44.4 79.8,50 82.2,50 80.8,54.2 85,48.4 82.6,48.4" fill="#1e130c" strokeLinejoin="round" />
      <rect x="29" y="91" width="58" height="5" rx="2" fill="#2e1e14" stroke="#1e130c" strokeWidth="1.4" />

      {/* belt in front: ores pop out of the machine chute, ride the belt
          and drop into the chest — lava in on the right, ore out here */}
      <polygon points="30,104 96,100 96,106 30,110" fill="#141821" stroke="#0a0d14" strokeWidth="1.6" strokeLinejoin="round" />
      {[40, 54, 68, 82, 93].map((x) => (
        <circle key={x} cx={x} cy={106 - (x - 30) * 0.06} r="2.5" fill="#3a4258" stroke="#0a0d14" strokeWidth="1.2" />
      ))}
      <polygon points="30,94 96,90 96,100 30,104" fill="#232833" stroke="#0a0d14" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M30 95.6L96 91.6M30 102.4L96 98.4" stroke="#22d3ee" strokeWidth="2.4" opacity="0.85" />
      <path d="M84 93l-4.5 3.2 4.5 3.2M66 94l-4.5 3.2 4.5 3.2M48 95l-4.5 3.2 4.5 3.2" stroke="#a5f3fc" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
      {/* chute under the machine mouth */}
      <polygon points="52,88 74,88 69,97 57,97" fill="#38251a" stroke="#1e130c" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="52,88 74,88 72,92 54,92" fill="#54382a" />
      {/* ores leaving the machine: iron chunks and crystal shards */}
      {[
        { d: "0s", crystal: false },
        { d: "-1.6s", crystal: true },
        { d: "-3.2s", crystal: false },
      ].map((it) => (
        <g key={it.d} className="biome-ore-out" style={{ animationDelay: it.d }}>
          {it.crystal ? (
            <>
              <polygon points="-4.5,4.5 0,-7 5.5,4.5" fill="#22d3ee" stroke="#0e3a44" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="-4.5,4.5 0,-7 1.2,4.5" fill="#a5f3fc" />
            </>
          ) : (
            <>
              <polygon points="-6,3.5 -3,-4.5 3.5,-5.5 7,0 5,4.5 -3,5" fill="#e08a4c" stroke="#9c5a24" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="-3,-4.5 3.5,-5.5 2,-1 -2,0" fill="#f4b183" />
              <circle cx="2.5" cy="2" r="1.3" fill="#9c5a24" />
            </>
          )}
        </g>
      ))}
      {/* chest receiving the ore (drawn after, ore vanishes inside) */}
      <ellipse cx="18" cy="110" rx="17" ry="4" fill="#0c101e" opacity="0.6" />
      <rect x="4" y="90" width="28" height="20" rx="3" fill="#6e4a33" stroke="#1e130c" strokeWidth="2" />
      <rect x="4" y="90" width="28" height="6" fill="#54382a" />
      <rect x="7" y="84" width="22" height="8" rx="3.5" fill="#160d06" stroke="#1e130c" strokeWidth="1.8" />
      <path d="M12 96v14M24 96v14" stroke="#3a2618" strokeWidth="1.6" />
      <rect x="15" y="97" width="6" height="7.5" rx="1.4" fill="#67e8f9" stroke="#1e130c" strokeWidth="1.4" />
      <circle cx="18" cy="100" r="1.4" fill="#1e130c" />

      {/* heat pipe drinking from the lava pool */}
      <path d="M86 86C104 90 120 96 140 102" stroke="#2e1e14" strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M86 86C104 90 120 96 140 102" stroke="#e8541e" strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <path d="M86 86C104 90 120 96 140 102" stroke="#ffe08a" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="6 6" className="biome-pipe-flow" />
      {/* lava blobs sucked from the pool into the machine */}
      {["0s", "-0.63s", "-1.27s"].map((d) => (
        <g key={d} className="biome-lava-blob" style={{ animationDelay: d }}>
          <circle r="4.6" fill="#ffb02e" opacity="0.45" />
          <circle r="2.7" fill="#ffe08a" />
        </g>
      ))}
      <circle cx="86" cy="86" r="6" fill="#54382a" stroke="#1e130c" strokeWidth="2" />
      <circle cx="86" cy="86" r="2.6" fill="#ffb02e" />

      {/* lava pool with crust plates and bubbles */}
      <ellipse cx="156" cy="107" rx="50" ry="13" fill="url(#bv-lava)" stroke="#7a2408" strokeWidth="2" />
      <ellipse cx="148" cy="105" rx="33" ry="8" fill="#ffb02e" opacity="0.8" />
      <g fill="#3a2418" stroke="#1e130c" strokeWidth="1.3" strokeLinejoin="round">
        <polygon points="118,104 132,100 140,105 128,109" />
        <polygon points="156,110 172,106 182,110 168,114" />
        <polygon points="178,102 190,100 196,104 186,107" />
      </g>
      <path d="M126 110q8-3 16 0M146 100q7-2.6 14 0" stroke="#fde68a" strokeWidth="2" fill="none" strokeLinecap="round" />
      {([[136, 106, 2.8], [162, 103, 2.2], [186, 108, 2.5]] as const).map(([x, y, r], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#ffe08a" className="biome-bubble" style={{ animationDelay: `${-i * 1.1}s` }} />
      ))}

      {/* suction rings at the pipe mouth: the pool is being drunk */}
      {["0s", "-0.95s"].map((d) => (
        <ellipse key={d} cx="142" cy="102" rx="11" ry="4.6" fill="none" stroke="#ffe08a" strokeWidth="1.8" className="biome-suction" style={{ animationDelay: d }} />
      ))}
      <circle cx="142" cy="102" r="3.4" fill="#2e1e14" stroke="#1e130c" strokeWidth="1.6" />
      <circle cx="142" cy="102" r="1.7" fill="#ffb02e" />

      {/* rising embers */}
      {([[128, 96], [150, 92], [172, 97], [96, 84], [188, 88]] as const).map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 2 === 0 ? 2 : 1.5} fill="#ffb02e" className="biome-ember" style={{ animationDelay: `${-i * 0.85}s` }} />
      ))}
      <rect width="200" height="116" fill="url(#bv-vignette)" />
    </svg>
  );
}

/** Mini scene for each mode card, same level as the biome cards:
 *  Normal stars the Construtora (gear turning) feeding plates by belt
 *  into the delivery terminal while the mission bar fills; Criativo
 *  floats a glowing cube with free items around it over the creative
 *  inventory grid. Pure SVG + CSS motion, no image weight. */

function MoonBiomeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="bm-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1026" />
          <stop offset="0.65" stopColor="#1a2340" />
          <stop offset="1" stopColor="#2a3350" />
        </linearGradient>
        <linearGradient id="bm-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a8aebc" />
          <stop offset="1" stopColor="#767d8c" />
        </linearGradient>
        <linearGradient id="bm-panel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a7fd6" />
          <stop offset="0.55" stopColor="#2b4a8e" />
          <stop offset="1" stopColor="#1c325e" />
        </linearGradient>
        <linearGradient id="bm-central" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#52688c" />
          <stop offset="1" stopColor="#33425e" />
        </linearGradient>
        <radialGradient id="bm-core">
          <stop offset="0" stopColor="#fff6c8" />
          <stop offset="0.55" stopColor="#ffd94a" />
          <stop offset="1" stopColor="#c9a227" />
        </radialGradient>
        <radialGradient id="bm-glow">
          <stop offset="0" stopColor="#7ad6f5" stopOpacity="0.5" />
          <stop offset="1" stopColor="#7ad6f5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bm-earth">
          <stop offset="0" stopColor="#bfe3ff" />
          <stop offset="0.55" stopColor="#4a9fd8" />
          <stop offset="1" stopColor="#1e5a96" />
        </radialGradient>
      </defs>
      <rect width="200" height="116" fill="url(#bm-sky)" />
      {([[14, 14], [44, 8], [78, 18], [108, 10], [138, 20], [186, 12], [64, 30], [160, 34], [26, 34]] as const).map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} fill="#e8f2ff" className="biome-twinkle" style={{ animationDelay: `${-i * 0.6}s` }} />
      ))}
      {/* Earth hanging in the black sky */}
      <circle cx="176" cy="24" r="13" fill="url(#bm-earth)" />
      <path d="M168 18q6-4 11 0-2 5-8 4-4-1-3-4zM172 30q7-2 10 3-5 4-10 1-2-3 0-4z" fill="#5da86a" opacity="0.9" />
      <path d="M166 24q5-3 9 0M174 14q4 2 7 6" stroke="#ffffff" strokeWidth="1.8" fill="none" opacity="0.75" strokeLinecap="round" />
      {/* lunar ground with craters */}
      <path d="M0 82Q55 74 110 80T200 78V116H0Z" fill="url(#bm-ground)" />
      <g fill="#6e7482" opacity="0.8">
        <ellipse cx="30" cy="102" rx="17" ry="5" />
        <ellipse cx="150" cy="106" rx="21" ry="6" />
        <ellipse cx="104" cy="92" rx="10" ry="3.4" />
      </g>
      <g stroke="#e8ecf4" strokeWidth="1.6" fill="none" opacity="0.8">
        <path d="M13 100a17 5 0 0 1 34 0M129 104a21 6 0 0 1 42 0" />
      </g>
      {([[18, 90], [66, 108], [124, 100], [188, 92]] as const).map(([x, y]) => (
        <polygon key={`${x}-${y}`} points={`${x - 5},${y + 3} ${x - 1},${y - 4} ${x + 5},${y + 3}`} fill="#7d8494" stroke="#4c525e" strokeWidth="1.4" strokeLinejoin="round" />
      ))}
      {/* solar array, hero left: tilted panels drinking the sun */}
      <ellipse cx="46" cy="94" rx="36" ry="6" fill="#141a2c" opacity="0.55" />
      <path d="M46 88v-16M30 92l16-10 16 10" stroke="#3a4149" strokeWidth="4" strokeLinecap="round" fill="none" />
      <g strokeLinejoin="round">
        <polygon points="8,66 84,50 88,74 12,90" fill="url(#bm-panel)" stroke="#ffd94a" strokeWidth="2.4" />
        <g stroke="rgba(210,235,255,0.6)" strokeWidth="1.3">
          <path d="M24 62.5L28 86.5M40 59L44 83M56 55.5L60 79.5M72 52.5L76 76.5" />
          <path d="M9.5 74L85.5 58M11 82L87 66" />
        </g>
        <polygon points="8,66 40,59.5 44,83 12,90" fill="#ffffff" opacity="0.14" className="biome-glow-pulse" />
      </g>
      <circle cx="92" cy="42" r="9" fill="#ffd94a" className="biome-glow-pulse" />
      <g stroke="#ffd94a" strokeWidth="2.2" strokeLinecap="round" className="biome-glow-pulse">
        <path d="M92 27v-6M92 57v6M77 42h-6M107 42h6M81 31l-4-4M103 31l4-4M81 53l-4 4M103 53l4 4" />
      </g>
      {/* power central with shield dome, hero right */}
      <ellipse cx="146" cy="96" rx="34" ry="6" fill="#141a2c" opacity="0.55" />
      <ellipse cx="146" cy="66" rx="44" ry="40" fill="url(#bm-glow)" className="biome-glow-pulse" />
      <path d="M104 92a44 40 0 0 1 84 0" fill="none" stroke="#7ad6f5" strokeWidth="2.4" strokeDasharray="6 5" opacity="0.9" className="biome-shield-dash" />
      <rect x="124" y="56" width="44" height="38" rx="5" fill="url(#bm-central)" stroke="#1c2738" strokeWidth="2" />
      <rect x="129" y="61" width="34" height="28" rx="4" fill="#232c3d" stroke="#141a26" strokeWidth="1.6" />
      <circle cx="146" cy="72" r="11" fill="none" stroke="#7ad6f5" strokeWidth="2.4" className="biome-glow-pulse" />
      <circle cx="146" cy="72" r="6.5" fill="url(#bm-core)" stroke="#8a6d1f" strokeWidth="1.6" />
      <rect x="134" y="84" width="24" height="4" rx="2" fill="#141a26" />
      <rect x="134" y="84" width="18" height="4" rx="2" fill="#7ee08a" />
      {/* cosmic ray bouncing off the shield */}
      <g className="biome-cosmic-bolt">
        <path d="M118 6l-9 20 7 1-12 22" fill="none" stroke="#c4aaff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M118 6l-9 20 7 1-12 22" fill="none" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {([[104, 52], [96, 44], [110, 40]] as const).map(([x, y], i) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 5}l1.6 3.4L${x + 5} ${y}l-3.4 1.6L${x} ${y + 5}l-1.6-3.4L${x - 5} ${y}l3.4-1.6Z`} fill="#e8dcff" className="biome-sparkle" style={{ animationDelay: `${-i * 0.8}s` }} />
      ))}
      {/* regolith ore riding a little belt into a chest */}
      <rect x="86" y="98" width="34" height="7" rx="3" fill="#2c3342" stroke="#141a26" strokeWidth="1.4" />
      <g className="biome-belt-items-cave">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${78 + i * 26} 95)`}>
            <polygon points="-5,3 -1,-4 5,3" fill="#c9cfda" stroke="#7d8494" strokeWidth="1.3" strokeLinejoin="round" />
            <rect x="-1.5" y="-2.5" width="3" height="3" fill="#ffffff" />
          </g>
        ))}
      </g>
    </svg>
  );
}

function BeachBiomeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="bp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6ec9f2" />
          <stop offset="0.7" stopColor="#c8f0ff" />
          <stop offset="1" stopColor="#fff3d0" />
        </linearGradient>
        <linearGradient id="bp-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2aa8c9" />
          <stop offset="1" stopColor="#14708f" />
        </linearGradient>
        <linearGradient id="bp-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6e8bc" />
          <stop offset="1" stopColor="#e8d194" />
        </linearGradient>
      </defs>
      <rect width="200" height="116" fill="url(#bp-sky)" />
      <circle cx="28" cy="22" r="12" fill="#ffd94a" className="biome-glow-pulse" />
      <g stroke="#ffd94a" strokeWidth="2.4" strokeLinecap="round" className="biome-glow-pulse">
        <path d="M28 4v-3M28 40v3M10 22H7M49 22h-3M15 9l-2-2M41 9l2-2M15 35l-2 2M41 35l2 2" />
      </g>
      <g fill="#ffffff" opacity="0.92" className="biome-cloud">
        <ellipse cx="92" cy="20" rx="20" ry="7" />
        <ellipse cx="106" cy="15" rx="13" ry="6" />
        <ellipse cx="162" cy="30" rx="16" ry="6" />
      </g>
      {/* island with palms, left */}
      <path d="M0 66Q34 54 74 62L84 78H0Z" fill="#6cbf4a" />
      <path d="M0 76Q40 68 86 76L92 88H0Z" fill="url(#bp-sand)" />
      {([[24, 70], [52, 64]] as const).map(([x, y], i) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x} ${y + 12}q3-16 9-24`} stroke="#a8793c" strokeWidth="4.4" fill="none" strokeLinecap="round" />
          <g stroke="#2f8e4a" strokeWidth="3.4" fill="none" strokeLinecap="round" className="biome-palm-sway" style={{ animationDelay: `${-i * 1.1}s` }}>
            <path d={`M${x + 9} ${y - 12}q-14-8-22-2M${x + 9} ${y - 12}q-6-13-16-13M${x + 9} ${y - 12}q4-13 14-14M${x + 9} ${y - 12}q13-6 20 2`} />
          </g>
          <circle cx={x + 6} cy={y - 8} r="3" fill="#7a5a2e" />
          <circle cx={x + 12} cy={y - 7} r="2.6" fill="#7a5a2e" />
        </g>
      ))}
      {/* wind turbine on the island */}
      <path d="M118 84l3-30h4l3 30z" fill="#f5f0e6" stroke="#b5ab94" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="119" y="76" width="8" height="4" fill="#2e96a8" />
      <g className="biome-turbine-blades">
        {[0, 120, 240].map((a) => (
          <polygon key={a} points="123,52 119,30 127,30" fill="#f8f3e8" stroke="#b5ab94" strokeWidth="1.4" strokeLinejoin="round" transform={`rotate(${a} 123 52)`} />
        ))}
      </g>
      <circle cx="123" cy="52" r="4.4" fill="#2e96a8" stroke="#144a52" strokeWidth="1.6" />
      {/* ocean with waves */}
      <path d="M0 88Q50 82 100 87T200 86V116H0Z" fill="url(#bp-sea)" />
      <g stroke="#dcf8ff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.85">
        <path d="M8 96q8-4 16 0t16 0" className="biome-wave-drift" />
        <path d="M120 104q8-4 16 0t16 0" className="biome-wave-drift" style={{ animationDelay: "-1.4s" }} />
        <path d="M52 110q8-4 16 0t16 0" className="biome-wave-drift" style={{ animationDelay: "-2.6s" }} />
      </g>
      <path d="M0 88Q50 82 100 87T200 86" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.9" />
      {/* port pier + crates */}
      <g>
        <rect x="58" y="80" width="42" height="7" rx="2" fill="#b5854d" stroke="#6e4a22" strokeWidth="1.6" />
        <path d="M64 87v9M78 87v9M92 87v9" stroke="#6e4a22" strokeWidth="3.4" strokeLinecap="round" />
        <rect x="62" y="68" width="13" height="12" fill="#9a6a35" stroke="#6e4a22" strokeWidth="1.6" />
        <rect x="77" y="71" width="11" height="9" fill="#b98548" stroke="#6e4a22" strokeWidth="1.6" />
        <path d="M62 68l13 12M75 68L62 80" stroke="#6e4a22" strokeWidth="1.2" opacity="0.7" />
      </g>
      {/* cargo boat sailing, hero */}
      <g className="biome-boat-sail">
        <ellipse cx="152" cy="102" rx="30" ry="5" fill="#0e4a63" opacity="0.45" />
        <path d="M122 96q4 12 30 12t30-12l-6-5h-48z" fill="#8a5a30" stroke="#5d3d1e" strokeWidth="2" strokeLinejoin="round" />
        <path d="M126 93h52l-3 5h-46z" fill="#e5484d" />
        <rect x="132" y="80" width="15" height="12" fill="#9a6a35" stroke="#6e4a22" strokeWidth="1.6" />
        <path d="M158 92V58" stroke="#6e4a22" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M160 60q20 12 2 30z" fill="#f8f3e8" stroke="#c9b896" strokeWidth="1.6" strokeLinejoin="round" className="biome-sail-belly" />
        <path d="M156 62q-14 10-1 26z" fill="#f2e2b0" stroke="#c9b896" strokeWidth="1.4" strokeLinejoin="round" />
        <polygon points="158,58 172,62 158,66" fill="#e5484d" />
        <path d="M118 104q-10 2-18-2M124 108q-8 3-16 0" stroke="#ffffff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.8" />
      </g>
      {/* tide generator buoy */}
      <g className="biome-buoy-bob">
        <rect x="16" y="98" width="26" height="8" rx="3" fill="#e5484d" stroke="#8e2328" strokeWidth="1.6" />
        <rect x="16" y="98" width="26" height="3" rx="1.5" fill="#f5f0e6" />
        <g className="biome-turbine-blades">
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} d="M29 92L29 80" stroke="#dff6ff" strokeWidth="3.4" strokeLinecap="round" transform={`rotate(${a} 29 92)`} />
          ))}
        </g>
        <circle cx="29" cy="92" r="4" fill="#ffd94a" stroke="#8a6d1f" strokeWidth="1.6" />
      </g>
      {/* pearl + coral sparkle on the shore */}
      <circle cx="44" cy="84" r="3.4" fill="#fff0f6" stroke="#e8a8bc" strokeWidth="1.6" className="biome-sparkle" />
      <path d="M186 84v-12M186 78l-6-6M186 76l6-7" stroke="#f2789f" strokeWidth="3.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function CustomBiomeScene() {
  return (
    <svg viewBox="0 0 400 116" className="biome-scene block h-auto w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bx-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a3350" />
          <stop offset="1" stopColor="#1d2438" />
        </linearGradient>
      </defs>
      <rect width="400" height="116" fill="url(#bx-bg)" />
      {/* patchwork map: classic grass, cave crystal, moon dust, beach sea */}
      <g stroke="#141a2c" strokeWidth="2">
        <rect x="18" y="16" width="86" height="84" rx="6" fill="#57a639" />
        <rect x="104" y="16" width="86" height="84" rx="6" fill="#3d424f" />
        <rect x="190" y="16" width="86" height="84" rx="6" fill="#9aa0ab" />
        <rect x="276" y="16" width="86" height="84" rx="6" fill="#f2e2b0" />
      </g>
      <circle cx="48" cy="42" r="13" fill="#3f7fbf" />
      <path d="M40 40q8-4 16 0" stroke="#dcf8ff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <polygon points="72,86 82,58 94,86" fill="#2f7a26" stroke="#1e4d18" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="126,88 136,50 148,88" fill="#35d6c4" stroke="#0e3a44" strokeWidth="2" strokeLinejoin="round" className="biome-glow-pulse" />
      <polygon points="150,88 158,62 168,88" fill="#8a6ee8" stroke="#3a2e5f" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="160" cy="92" rx="22" ry="7" fill="#f06414" className="biome-glow-pulse" />
      <ellipse cx="226" cy="78" rx="24" ry="8" fill="#6e7482" />
      <path d="M202 76a24 8 0 0 1 48 0" stroke="#e8ecf4" strokeWidth="2" fill="none" />
      <polygon points="206,52 232,42 238,62 212,72" fill="#2b4a8e" stroke="#ffd94a" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="256" cy="36" r="8" fill="#ffd94a" className="biome-glow-pulse" />
      <path d="M276 74q22-8 43-2t43 0v28h-86z" fill="#1e7fa8" />
      <path d="M284 86q8-4 16 0t16 0M322 94q8-4 16 0t16 0" stroke="#dcf8ff" strokeWidth="2.2" fill="none" strokeLinecap="round" className="biome-wave-drift" />
      <path d="M300 66q2-14 9-21" stroke="#a8793c" strokeWidth="4.4" fill="none" strokeLinecap="round" />
      <g stroke="#2f8e4a" strokeWidth="3.4" fill="none" strokeLinecap="round" className="biome-palm-sway">
        <path d="M309 45q-14-8-22-2M309 45q-6-13-16-13M309 45q4-13 14-14M309 45q13-6 20 2" />
      </g>
      {/* the brush painting it all */}
      <g className="biome-brush-paint">
        <path d="M330 96l34-44 12 10-34 44z" fill="#c9a227" stroke="#6e5510" strokeWidth="2" strokeLinejoin="round" />
        <path d="M330 96l-8 14 16-4z" fill="#7ad6f5" stroke="#2e7a9e" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="316" cy="106" r="4" fill="#7ad6f5" className="biome-sparkle" />
        <circle cx="302" cy="100" r="3" fill="#ffd94a" className="biome-sparkle" style={{ animationDelay: "-0.8s" }} />
      </g>
      {([[60, 26], [140, 28], [222, 26], [344, 30]] as const).map(([x, y], i) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 6}l2 4.2L${x + 6} ${y}l-4.2 2L${x} ${y + 6}l-2-4.2L${x - 6} ${y}l4.2-2Z`} fill="#fff6c8" className="biome-sparkle" style={{ animationDelay: `${-i * 0.7}s` }} />
      ))}
    </svg>
  );
}

function ModeScene({ creative }: { creative: boolean }) {
  return creative ? <CreativeModeScene /> : <NormalModeScene />;
}

function NormalModeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene mode-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="mn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd8f7" />
          <stop offset="1" stopColor="#fff0c8" />
        </linearGradient>
        <linearGradient id="mn-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#63b843" />
          <stop offset="1" stopColor="#3f8f2e" />
        </linearGradient>
        <linearGradient id="mn-machine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b93b5" />
          <stop offset="1" stopColor="#3e6e8e" />
        </linearGradient>
        <linearGradient id="mn-machine-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fc3dd" />
          <stop offset="1" stopColor="#5b93b5" />
        </linearGradient>
        <linearGradient id="mn-belt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#33373f" />
          <stop offset="1" stopColor="#1d2026" />
        </linearGradient>
        <radialGradient id="mn-sun-glow">
          <stop offset="0" stopColor="#ffe98a" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffe98a" stopOpacity="0" />
        </radialGradient>
        <clipPath id="mn-belt-clip">
          <rect x="82" y="66" width="82" height="34" />
        </clipPath>
      </defs>

      {/* sky, sun, cloud, hills */}
      <rect width="200" height="62" fill="url(#mn-sky)" />
      <circle cx="182" cy="15" r="22" fill="url(#mn-sun-glow)" />
      <circle cx="182" cy="15" r="8.5" fill="#ffd93c" stroke="#e8a812" strokeWidth="2" />
      <circle cx="179" cy="12" r="2.8" fill="#fff3b0" />
      <g className="biome-cloud" fill="#ffffff" opacity="0.95">
        <ellipse cx="34" cy="14" rx="14" ry="5.5" />
        <ellipse cx="44" cy="10" rx="9" ry="5.5" />
        <ellipse cx="25" cy="10" rx="7.5" ry="4.5" />
      </g>
      <path d="M0 62Q40 46 84 54T200 50V116H0Z" fill="#4c9c3c" opacity="0.55" />
      <path d="M0 68Q60 58 120 64T200 62V116H0Z" fill="url(#mn-grass)" />
      <g stroke="#2e6e22" strokeWidth="1.4" opacity="0.3">
        <path d="M0 86Q100 79 200 83" fill="none" />
        <path d="M40 64L34 116M96 62L96 116M150 62L156 116" fill="none" />
      </g>

      {/* distant factory silhouette, sawtooth roof + chimney smoke */}
      <g opacity="0.85">
        <rect x="118" y="30" width="7" height="30" fill="#8a5a33" stroke="#5c3a14" strokeWidth="1.6" />
        <circle cx="121" cy="26" r="3.6" fill="#eef2f5" className="logo-smoke" />
        <circle cx="121" cy="26" r="3" fill="#eef2f5" className="logo-smoke" style={{ animationDelay: "-1.1s" }} />
        <circle cx="121" cy="26" r="4.2" fill="#eef2f5" className="logo-smoke" style={{ animationDelay: "-2.2s" }} />
        <path d="M112 66L112 50L128 56L128 50L144 56L144 50L160 56L160 66Z" fill="#c9a227" stroke="#5c4a08" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="120" y="58" width="6" height="6" fill="#fff3b0" className="biome-blink" />
        <rect x="136" y="58" width="6" height="6" fill="#a8dcff" />
        <rect x="150" y="58" width="6" height="6" fill="#fff3b0" className="biome-blink" style={{ animationDelay: "-0.9s" }} />
      </g>

      {/* the Construtora, hero of the card: blue body, turning gear */}
      <ellipse cx="52" cy="95" rx="38" ry="6.5" fill="#1e4d16" opacity="0.4" />
      <polygon points="78,40 88,32 88,82 78,90" fill="#2a4c63" stroke="#16303f" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="26,40 36,32 88,32 78,40" fill="url(#mn-machine-top)" stroke="#16303f" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="34,38 42,34.5 80,34.5 72,38" fill="#cdeaf7" opacity="0.8" />
      <rect x="26" y="40" width="52" height="50" rx="4" fill="url(#mn-machine)" stroke="#16303f" strokeWidth="2" />
      <rect x="31" y="45" width="42" height="38" rx="3" fill="#4a7d9c" stroke="#2a4c63" strokeWidth="1.6" />
      <circle cx="52" cy="64" r="18" fill="#1d3444" stroke="#2a4c63" strokeWidth="2" />
      <g className="mode-gear">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect key={deg} x="48.5" y="48" width="7" height="9" rx="1.6" fill="#d8dee6" stroke="#5a6672" strokeWidth="1.2" transform={`rotate(${deg} 52 64)`} />
        ))}
        <circle cx="52" cy="64" r="11.5" fill="#d8dee6" stroke="#5a6672" strokeWidth="1.6" />
        <circle cx="52" cy="64" r="5" fill="#2a4c63" />
        <circle cx="52" cy="64" r="2" fill="#cdeaf7" />
      </g>
      {([[30, 44], [74, 44], [30, 86], [74, 86]] as const).map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="2" fill="#2a4c63" />
          <circle cx={x - 0.6} cy={y - 0.6} r="0.8" fill="#cdeaf7" />
        </g>
      ))}
      <circle cx="72" cy="50" r="4.4" fill="#7ee787" opacity="0.35" className="biome-glow-pulse" />
      <circle cx="72" cy="50" r="2.5" fill="#3fae4a" stroke="#1e5c24" strokeWidth="1.2" className="biome-blink" />
      <rect x="23" y="90" width="58" height="5" rx="2" fill="#2a4c63" stroke="#16303f" strokeWidth="1.4" />
      {/* output arrow toward the belt */}
      <polygon points="82,72 93,77 82,82" fill="#ffc93c" stroke="#8a6d1f" strokeWidth="1.4" strokeLinejoin="round" className="biome-blink" />

      {/* belt carrying plates to the delivery terminal */}
      <ellipse cx="122" cy="95" rx="42" ry="5" fill="#1e4d16" opacity="0.35" />
      <polygon points="84,90 162,86 162,92 84,96" fill="#17191d" stroke="#0c0d10" strokeWidth="1.6" strokeLinejoin="round" />
      {[94, 108, 122, 136, 150].map((x) => (
        <circle key={x} cx={x} cy={92.5 - (x - 84) * 0.051} r="2.6" fill="#565d68" stroke="#0c0d10" strokeWidth="1.2" />
      ))}
      <polygon points="84,78 162,74 162,86 84,90" fill="url(#mn-belt)" stroke="#0c0d10" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M84 79.6L162 75.6M84 88.4L162 84.4" stroke="#e8862e" strokeWidth="2.6" />
      <path d="M96 80.5l4.5 3.4-4.5 3.4M114 79.5l4.5 3.4-4.5 3.4M132 78.5l4.5 3.4-4.5 3.4" stroke="#ffd93c" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
      <g clipPath="url(#mn-belt-clip)">
        <g className="biome-belt-items">
          {[72, 100, 128, 156].map((x) => (
            <g key={x} transform={`translate(${x} ${80 - (x - 72) * 0.045})`}>
              <rect x="-7" y="-4.5" width="14" height="9" rx="1.6" fill="#c7d0d9" stroke="#5a6672" strokeWidth="1.4" />
              <rect x="-7" y="-4.5" width="14" height="3.4" fill="#e8eef4" />
              <circle cx="-4" cy="1.8" r="1.1" fill="#5a6672" />
              <circle cx="4" cy="1.8" r="1.1" fill="#5a6672" />
            </g>
          ))}
        </g>
      </g>

      {/* delivery terminal receiving the plates */}
      <ellipse cx="178" cy="95" rx="20" ry="4.5" fill="#1e4d16" opacity="0.4" />
      <polygon points="188,56 196,50 196,84 188,90" fill="#7a6a2b" stroke="#4a3f14" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="158,56 166,50 196,50 188,56" fill="#c9b458" stroke="#4a3f14" strokeWidth="2" strokeLinejoin="round" />
      <rect x="158" y="56" width="30" height="34" rx="3" fill="#a68f3c" stroke="#4a3f14" strokeWidth="2" />
      <rect x="163" y="62" width="20" height="15" rx="2" fill="#f2e3b3" stroke="#7a6a2b" strokeWidth="1.6" />
      <path d="M163 63.5L173 71L183 63.5" stroke="#7a6a2b" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
      <circle cx="173" cy="74" r="2.6" fill="#c9a227" stroke="#7a6a2b" strokeWidth="1.2" />
      <rect x="163" y="81" width="20" height="4.5" rx="2" fill="#7a6a2b" />
      {/* mission done: check badge pops over the terminal */}
      <g className="mode-check">
        <circle cx="190" cy="44" r="10" fill="#3fae4a" stroke="#1e5c24" strokeWidth="2" />
        <path d="M184.5 44.5L188.5 48.5L196 40" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {([[166, 52], [182, 46], [196, 58]] as const).map(([x, y], i) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 4.5}l1.4 3L${x + 4.5} ${y}l-3 1.4L${x} ${y + 4.5}l-1.4-3L${x - 4.5} ${y}l3-1.4Z`} fill="#ffd93c" className="biome-sparkle" style={{ animationDelay: `${-i * 0.8}s` }} />
      ))}

      {/* mission progress bar with level pips filling up */}
      <rect x="24" y="102" width="152" height="9" rx="4.5" fill="#1d2026" stroke="#0c0d10" strokeWidth="1.6" />
      <rect x="26.5" y="104.5" width="147" height="4" rx="2" fill="#ffd93c" className="mode-progress" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <circle key={i} cx={38 + i * 21} cy="106.5" r="3.1" fill="#ffffff" stroke="#8a6d1f" strokeWidth="1.3" className="mode-pip" style={{ animationDelay: `${i * 0.55}s` }} />
      ))}
    </svg>
  );
}

function CreativeModeScene() {
  return (
    <svg viewBox="0 0 200 116" className="biome-scene mode-scene block h-auto w-full" aria-hidden="true">
      <defs>
        <radialGradient id="mc-bg" cx="0.5" cy="0.4" r="0.95">
          <stop offset="0" stopColor="#3a3560" />
          <stop offset="0.6" stopColor="#272448" />
          <stop offset="1" stopColor="#171433" />
        </radialGradient>
        <linearGradient id="mc-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#332e5c" />
          <stop offset="1" stopColor="#1e1a3d" />
        </linearGradient>
        <radialGradient id="mc-glow">
          <stop offset="0" stopColor="#67e8f9" stopOpacity="0.55" />
          <stop offset="1" stopColor="#67e8f9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mc-vignette" cx="0.5" cy="0.46" r="0.85">
          <stop offset="0.62" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.45" />
        </radialGradient>
      </defs>

      {/* twilight sky, stars, moon */}
      <rect width="200" height="116" fill="url(#mc-bg)" />
      {([[16, 14], [44, 8], [72, 16], [128, 10], [156, 18], [188, 30], [30, 34], [172, 44]] as const).map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 2 === 0 ? 1.8 : 1.3} fill="#e0fbff" className="biome-twinkle" style={{ animationDelay: `${-i * 0.6}s` }} />
      ))}
      <circle cx="182" cy="15" r="9" fill="#f2e3b3" stroke="#c9b458" strokeWidth="1.8" />
      <circle cx="178" cy="12" r="2" fill="#e3cf8a" />
      <circle cx="186" cy="18" r="1.5" fill="#e3cf8a" />
      <path d="M0 84Q60 74 122 80T200 78V116H0Z" fill="url(#mc-floor)" />
      <g stroke="#14102e" strokeWidth="1.6" opacity="0.7" fill="none">
        <path d="M0 98Q100 91 200 95M40 80L34 116M100 79L100 116M158 79L164 116" />
      </g>
      <ellipse cx="100" cy="52" rx="52" ry="42" fill="url(#mc-glow)" className="biome-glow-pulse" />

      {/* floating chest, left */}
      <g className="mode-float" style={{ animationDelay: "-0.8s" }}>
        <polygon points="38,34 46,29 46,47 38,52" fill="#7c5226" stroke="#3a2410" strokeWidth="1.8" strokeLinejoin="round" />
        <polygon points="16,34 24,29 46,29 38,34" fill="#c98f4e" stroke="#3a2410" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="16" y="34" width="22" height="18" rx="2.5" fill="#a9713a" stroke="#3a2410" strokeWidth="1.8" />
        <rect x="16" y="34" width="22" height="6" fill="#8a5a2b" />
        <rect x="24.5" y="38.5" width="5" height="7" rx="1.2" fill="#ffd93c" stroke="#3a2410" strokeWidth="1.3" />
      </g>
      <ellipse cx="30" cy="60" rx="15" ry="3.4" fill="#0c0a20" opacity="0.55" />

      {/* floating gear, right */}
      <g className="mode-float" style={{ animationDelay: "-1.9s" }}>
        <g className="mode-gear">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect key={deg} x="163.5" y="26" width="7" height="9" rx="1.6" fill="#ffd93c" stroke="#8a6d1f" strokeWidth="1.2" transform={`rotate(${deg} 167 42)`} />
          ))}
          <circle cx="167" cy="42" r="11.5" fill="#ffd93c" stroke="#8a6d1f" strokeWidth="1.6" />
          <circle cx="167" cy="42" r="5" fill="#272448" />
        </g>
      </g>
      <ellipse cx="167" cy="62" rx="15" ry="3.4" fill="#0c0a20" opacity="0.55" />

      {/* floating crystal, lower right */}
      <g className="mode-float" style={{ animationDelay: "-2.6s" }} strokeLinejoin="round">
        <polygon points="156,84 163,62 171,84" fill="#1899bd" stroke="#0e3a44" strokeWidth="1.8" />
        <polygon points="156,84 163,62 165,84" fill="#a5f3fc" />
        <polygon points="169,84 175,70 180,84" fill="#22d3ee" stroke="#0e3a44" strokeWidth="1.6" />
      </g>

      {/* floating belt piece, lower left */}
      <g className="mode-float" style={{ animationDelay: "-0.2s" }}>
        <polygon points="12,72 48,68 48,79 12,83" fill="#232833" stroke="#0c0d10" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M12 73.6L48 69.6M12 81.4L48 77.4" stroke="#e8862e" strokeWidth="2.4" />
        <path d="M20 73.5l4 3-4 3M32 72.3l4 3-4 3" stroke="#ffd93c" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <polygon points="26,63 32,60 36,65 30,68" fill="#e08a4c" stroke="#9c5a24" strokeWidth="1.3" strokeLinejoin="round" />
      </g>

      {/* the glowing cube, hero of the card */}
      <ellipse cx="100" cy="86" rx="30" ry="5.5" fill="#0c0a20" opacity="0.6" />
      <ellipse cx="100" cy="86" rx="22" ry="4" fill="url(#mc-glow)" className="biome-glow-pulse" />
      <g className="mode-float">
        <polygon points="100,22 128,37 100,52 72,37" fill="#a5f3fc" stroke="#0e3a44" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="72,37 100,52 100,82 72,67" fill="#2b8fb0" stroke="#0e3a44" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="128,37 100,52 100,82 128,67" fill="#6a4ac9" stroke="#241539" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="100,28 117,37 100,46 83,37" fill="#e0fbff" opacity="0.85" />
        <path d="M79 44L93 52M79 56L93 64" stroke="#a5f3fc" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
        <path d="M121 44L107 52M121 56L107 64" stroke="#c4b5fd" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
        <path d="M100 56l2.2 4.8L107 63l-4.8 2.2L100 70l-2.2-4.8L93 63l4.8-2.2Z" fill="#ffd93c" className="biome-sparkle" />
      </g>
      {([[62, 26], [140, 24], [52, 52], [148, 56], [100, 12]] as const).map(([x, y], i) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 5}l1.6 3.4L${x + 5} ${y}l-3.4 1.6L${x} ${y + 5}l-1.6-3.4L${x - 5} ${y}l3.4-1.6Z`} fill="#ffd93c" className="biome-sparkle" style={{ animationDelay: `${-i * 0.7}s` }} />
      ))}

      {/* creative inventory grid along the bottom, slots popping */}
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} className="mode-slot" style={{ animationDelay: `${i * 0.45}s` }}>
          <rect x={22 + i * 33} y="92" width="27" height="20" rx="4" fill="#2e2a52" stroke={i === 2 ? "#ffd93c" : "#4a4480"} strokeWidth={i === 2 ? 2.4 : 1.8} />
        </g>
      ))}
      <g strokeLinejoin="round">
        <circle cx="35.5" cy="102" r="5.5" fill="#5b93b5" stroke="#16303f" strokeWidth="1.6" />
        <circle cx="35.5" cy="102" r="2.2" fill="#cdeaf7" />
        <rect x="62" y="97" width="13" height="10" rx="1.6" fill="#a9713a" stroke="#3a2410" strokeWidth="1.5" />
        <rect x="66.5" y="100" width="4" height="5" fill="#ffd93c" />
        <polygon points="101.5,95 106,102 101.5,109 97,102" fill="#67e8f9" stroke="#0e3a44" strokeWidth="1.5" />
        <path d="M128 97l5 5-5 5M136 97l5 5-5 5" stroke="#ffd93c" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="167.5" cy="100" r="4.6" fill="#ffe9a8" stroke="#8a6d1f" strokeWidth="1.6" />
        <rect x="166" y="104.5" width="3" height="5" fill="#4a4f57" />
      </g>
      <rect width="200" height="116" fill="url(#mc-vignette)" />
    </svg>
  );
}

/** Drawn dice for the seed reroll button. */
function DiceIcon() {
  return (
    <svg viewBox="0 0 28 28" className="h-6 w-6" aria-hidden="true">
      <rect x="2.5" y="2.5" width="23" height="23" rx="5" fill="#f2f2f2" stroke="#111" strokeWidth="2" />
      <circle cx="9" cy="9" r="2.6" fill="#22262c" />
      <circle cx="19" cy="9" r="2.6" fill="#22262c" />
      <circle cx="14" cy="14" r="2.6" fill="#c0392b" />
      <circle cx="9" cy="19" r="2.6" fill="#22262c" />
      <circle cx="19" cy="19" r="2.6" fill="#22262c" />
    </svg>
  );
}

const PREVIEW_BASE: Record<Terrain, string> = {
  grass: "#57a639", dirt: "#8a5a33", stone: "#7d7d84", tree: "#2e7d32",
  sand: "#e3c878", snow: "#eef2f5", rock: "#8d8578", water: "#3f7fbf",
  ironOre: "#938a76", copperOre: "#938a76", coal: "#7f7b72", quartz: "#938a76",
  goldOre: "#938a76", oil: "#3a3a40", oilLake: "#232329", waterWell: "#3f7fbf",
  titaniumOre: "#8d99a2", uraniumOre: "#6a7a5c", energyCrystal: "#7a8a94",
  ice: "#cfeef8", exoticMatter: "#4a3a5c", sandNode: "#e9d08a", sulfur: "#8a7a4a",
  bauxite: "#9a6a52", lithium: "#cfc49a",
  caveFloor: "#3d424f", caveRock: "#1d212b", lava: "#e8541e",
  caveCrystal: "#2e3440", obsidian: "#2c2438",
  moonGround: "#9aa0a8", moonRock: "#565d68", regolith: "#b8bcc2",
  ilmenite: "#7a7290", helium3: "#a89a6a", ocean: "#1e7fa8",
  beachSand: "#f2e2b0", palmWood: "#e8d9a8", salt: "#f5f2e8",
  pearl: "#f2e2b0", coral: "#2a9ab8",
};
export const TERRAIN_LABEL: Record<Terrain, string> = {
  grass: "Grama", dirt: "Terra", stone: "Pedra", tree: "Árvore", sand: "Areia",
  snow: "Neve", rock: "Rocha", water: "Água", ironOre: "Minério de ferro",
  copperOre: "Minério de cobre", coal: "Carvão", quartz: "Quartzo",
  goldOre: "Minério de ouro", oil: "Poço de petróleo", oilLake: "Lago de petróleo",
  waterWell: "Poço de água", titaniumOre: "Minério de titânio",
  uraniumOre: "Minério de urânio", energyCrystal: "Cristal de energia",
  ice: "Gelo", exoticMatter: "Matéria exótica", sandNode: "Areia (nó)",
  sulfur: "Enxofre", bauxite: "Bauxita", lithium: "Lítio",
  caveFloor: "Chão de caverna", caveRock: "Parede de pedra", lava: "Lava",
  caveCrystal: "Cristal da caverna", obsidian: "Obsidiana",
  moonGround: "Chão lunar", moonRock: "Rocha lunar", regolith: "Regolito",
  ilmenite: "Ilmenita", helium3: "Hélio-3", ocean: "Oceano",
  beachSand: "Areia da praia", palmWood: "Palmeiral", salt: "Salina",
  pearl: "Conchas de pérola", coral: "Coral",
};
const PREVIEW_DOT: Partial<Record<Terrain, string>> = {
  ironOre: "#e8c39a", copperOre: "#f08a3c", coal: "#141414", quartz: "#ffffff",
  goldOre: "#ffd93c", titaniumOre: "#e8f2f8", uraniumOre: "#7ee787",
  energyCrystal: "#67e8f9", exoticMatter: "#c084fc", sulfur: "#fde047",
  bauxite: "#e8a87c", lithium: "#ffffff", caveCrystal: "#67e8f9",
  obsidian: "#a78bfa", tree: "#43a047",
  regolith: "#e8eaee", ilmenite: "#b8a8e8", helium3: "#ffd93c",
  palmWood: "#2e8b3a", pearl: "#ffffff", coral: "#ff7ab8", salt: "#ffffff",
};

/** Live mini map of the typed/rerolled seed, from the real generation. */
function SeedMapPreview({ seed, worldType }: { seed: number | null; worldType: WorldType | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shown, setShown] = useState<{ seed: number; worldType: WorldType } | null>(null);
  useEffect(() => {
    if (seed === null || worldType === null) return;
    const t = setTimeout(() => setShown({ seed, worldType }), 180);
    return () => clearTimeout(t);
  }, [seed, worldType]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !shown) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const preview = worldPreview(shown.seed, shown.worldType, 44);
    const size = canvas.width;
    const cell = size / preview.cols;
    for (let gy = 0; gy < preview.rows; gy++) {
      for (let gx = 0; gx < preview.cols; gx++) {
        const t = preview.cells[gy * preview.cols + gx] ?? "grass";
        ctx.fillStyle = PREVIEW_BASE[t];
        ctx.fillRect(gx * cell, gy * cell, cell + 0.5, cell + 0.5);
        const dot = PREVIEW_DOT[t];
        if (dot) {
          ctx.fillStyle = dot;
          ctx.beginPath();
          ctx.arc((gx + 0.5) * cell, (gy + 0.5) * cell, cell * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // spawn marker: white ring, yellow heart
    const sx = preview.spawnX * size;
    const sy = preview.spawnY * size;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffd93c";
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }, [shown]);
  return (
    <div className="mt-2.5 flex items-center gap-3">
      <canvas
        ref={canvasRef}
        width={132}
        height={132}
        role="img"
        aria-label={
          worldType === null
            ? "Prévia do mapa: escolha o bioma para ver"
            : `Prévia do mapa da seed ${seed ?? ""} no bioma ${WORLD_TYPE_LABEL[worldType]}`
        }
        className={`h-[76px] w-[76px] shrink-0 rounded-md border-2 border-black/70 bg-[#22262c] [image-rendering:pixelated] ${
          worldType === null || seed === null ? "opacity-35" : ""
        }`}
      />
      <p className="text-[11.5px] leading-snug text-white/55">
        {worldType === null
          ? "Escolha o bioma para ver a prévia do mapa desta seed."
          : seed === null
            ? "Corrija a seed para ver a prévia do mapa."
            : "Prévia do mapa desta seed. O ponto amarelo é onde a fábrica nasce."}
      </p>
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
  elev = false,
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
    return { x: cell.x, y: cell.y, dir, tier, elev: elev ? true : undefined };
  });
}

/** Turn a dragged path into elevated pipe cells with span directions. */
function pathToPipeBridge(
  path: Array<{ x: number; y: number }>,
  fallbackDir: Dir,
): Array<{ x: number; y: number; dir: Dir }> {
  return path.map((cell, i) => {
    const next = path[i + 1];
    const prev = path[i - 1];
    const dir = (next ? dirBetween(cell, next) : prev ? dirBetween(prev, cell) : null) ?? fallbackDir;
    return { x: cell.x, y: cell.y, dir };
  });
}

/** One-block belt snap: a single new belt cell placed between a
 *  feeder (machine/chest/belt pushing into it) and a line or machine
 *  on another side bends toward that connection when the chosen
 *  rotation would run into empty grass — so machine → 1 block →
 *  curve/T/machine connects directly instead of staying straight
 *  and unconnected. A rotation that already leads somewhere, an
 *  existing belt being re-aimed, and multi-cell traces are never
 *  overridden. */
function aimSingleBelt(s: GameState, belts: Belt[]): Belt[] {
  if (belts.length !== 1) return belts;
  const belt = belts[0];
  if (!belt || beltAt(s, belt.x, belt.y, belt.elev === true)) return belts;
  const elev = belt.elev === true;
  const [fdx, fdy] = DIR_VEC[belt.dir] ?? [1, 0];
  if (beltAt(s, belt.x + fdx, belt.y + fdy, elev) || buildingAt(s, belt.x + fdx, belt.y + fdy)) {
    return belts; // chosen rotation already connects
  }
  const feeders: Dir[] = [];
  const candidates: Dir[] = [];
  const accepting = new Set([
    "furnace", "constructor", "assembler", "advancedAssembler", "particleAccelerator",
    "crusher", "arcFurnace", "generator", "fuelGenerator", "nuclearReactor",
    "fusionReactor", "voidGenerator", "dronePad", "delivery", "silo", "chest",
    "storageTerminal", "wasteStorage", "refinery",
  ]);
  for (let d = 0; d < 4; d++) {
    const [vx, vy] = DIR_VEC[d] ?? [0, 0];
    const nx = belt.x + vx;
    const ny = belt.y + vy;
    const nb = beltAt(s, nx, ny, elev);
    if (nb) {
      if (nb.dir === ((d + 2) % 4)) feeders.push(d as Dir);
      else if (nb.dir === d) candidates.push(d as Dir);
      continue;
    }
    const b = buildingAt(s, nx, ny);
    if (!b) continue;
    const [bx, by] = DIR_VEC[b.dir] ?? [1, 0];
    const outputsHere =
      b.kind === "chest" ||
      ((b.kind === "miner" || b.kind === "furnace" || b.kind === "constructor" ||
        b.kind === "assembler" || b.kind === "advancedAssembler" ||
        b.kind === "particleAccelerator" || b.kind === "crusher" ||
        b.kind === "arcFurnace" || b.kind === "refinery" || b.kind === "merger" ||
        b.kind === "dronePad" || b.kind === "storageTerminal" ||
        (b.kind === "trainStation" && b.trainMode === "unload")) &&
        bx === -vx && by === -vy) ||
      (b.kind === "splitter" && d !== b.dir) ||
      (b.kind === "silo" &&
        (b.dir === 0 ? b.x + 2 : b.dir === 2 ? b.x - 1 : b.x) === belt.x &&
        (b.dir === 1 ? b.y + 2 : b.dir === 3 ? b.y - 1 : b.y) === belt.y);
    if (outputsHere) feeders.push(d as Dir);
    else if (accepting.has(b.kind) ||
      (b.kind === "splitter" && d === b.dir) ||
      (b.kind === "merger" && d !== ((b.dir + 2) % 4)) ||
      b.kind === "trainStation") {
      candidates.push(d as Dir);
    }
  }
  const exits = candidates.filter((d) => !feeders.includes(d));
  if (!feeders.length || exits.length !== 1) return belts;
  const dir = exits[0];
  return dir === undefined ? belts : [{ ...belt, dir }];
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

function PadGlyphChip({
  glyph,
  pressed = false,
  small = false,
}: {
  glyph: PadGlyph;
  pressed?: boolean;
  small?: boolean;
}) {
  const ring = pressed
    ? "ring-2 ring-[#ffc93c] scale-110 brightness-125 shadow-[0_0_10px_rgba(255,201,60,0.65)]"
    : "ring-1 ring-black/60";
  const base = `inline-grid shrink-0 place-items-center font-black leading-none transition-transform ${ring}`;
  const face: Partial<Record<PadGlyph, { bg: string; fg: string; label: string }>> = {
    a: { bg: "#3f9e4d", fg: "#ffffff", label: "A" },
    b: { bg: "#d64545", fg: "#ffffff", label: "B" },
    x: { bg: "#3a7bd5", fg: "#ffffff", label: "X" },
    y: { bg: "#e3b505", fg: "#1c1f24", label: "Y" },
  };
  const f = face[glyph];
  if (f) {
    return (
      <span
        aria-hidden
        className={`${base} rounded-full ${small ? "h-5 w-5 text-[10px]" : "h-7 w-7 text-[13px]"}`}
        style={{ background: f.bg, color: f.fg }}
      >
        {f.label}
      </span>
    );
  }
  if (glyph === "lb" || glyph === "rb" || glyph === "lt" || glyph === "rt") {
    const trigger = glyph === "lt" || glyph === "rt";
    return (
      <span
        aria-hidden
        className={`${base} border border-white/25 bg-[#33383f] text-white/90 ${
          trigger ? "rounded-t-lg rounded-b-md" : "rounded-md"
        } ${small ? "h-5 px-1.5 text-[9px]" : "h-7 px-2 text-[11px]"} tracking-wide`}
      >
        {glyph.toUpperCase()}
      </span>
    );
  }
  if (glyph === "ls" || glyph === "rs" || glyph === "l3" || glyph === "r3") {
    return (
      <span
        aria-hidden
        className={`${base} rounded-full border border-white/25 bg-[#33383f] text-white/90 ${
          small ? "h-5 w-5 text-[8px]" : "h-9 w-9 text-[10px]"
        }`}
      >
        <span className="flex flex-col items-center gap-0.5">
          <span className={`rounded-full bg-[#c9a227] ${small ? "h-1 w-1" : "h-1.5 w-1.5"}`} />
          {glyph.toUpperCase()}
        </span>
      </span>
    );
  }
  if (glyph === "dpad") {
    return (
      <span
        aria-hidden
        className={`${base} rounded-md border border-white/25 bg-[#33383f] text-white/90 ${
          small ? "h-5 w-5 text-[12px]" : "h-9 w-9 text-[19px]"
        }`}
      >
        ✚
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`${base} rounded-full border border-white/25 bg-[#33383f] text-white/90 ${
        small ? "h-5 w-7 text-[10px]" : "h-7 w-10 text-[13px]"
      }`}
    >
      {glyph === "menu" ? "☰" : "⧉"}
    </span>
  );
}

function Overlay({
  label,
  onClose,
  closeButtonClassName = "hud-btn",
  children,
}: {
  label: string;
  onClose?: () => void;
  /** Creation-of-world test: its close button follows the title-screen
   *  button pattern; every other overlay keeps the plain hud button. */
  closeButtonClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-pad-scope className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/65 p-4" role="dialog" aria-label={label}>
      <div className="ui-scale my-auto w-full max-w-md rounded-2xl border-2 border-black/80 bg-[#2b2f36] p-4 shadow-2xl lg:max-w-lg">
        {onClose && (
          <div className="mb-1 flex justify-end">
            <button type="button" aria-label={`Fechar ${label}`} onClick={onClose} className={closeButtonClassName}>✕</button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
