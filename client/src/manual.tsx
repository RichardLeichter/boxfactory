import { useMemo, useState, type ReactNode } from "react";
import {
  BUILDING_LABEL,
  ITEM_COLOR,
  ITEM_GROUP,
  ITEM_LABEL,
  ITEM_LEVEL,
  ITEMS_BY_GROUP,
  POWER_USE,
  RESEARCH,
  levelGate,
  researchGate,
  type BuildingKind,
  type ItemId,
} from "./game";

/**
 * Super manual (bestiário do BoxFactory): um card para tudo do jogo —
 * minérios, fluidos (água e petróleo inclusos), itens, máquinas, energia,
 * transporte e edição/decoração. Ícones desenhados em código, reaproveitando
 * o desenho das ferramentas da barra (ToolIcon, passado pelo App) e as cores
 * dos itens; nada de imagem pesada. Só a categoria aberta (ou o resultado da
 * busca) é renderizada, então abrir e rolar continua leve no celular.
 */

/** Descrição breve de cada item: onde acha/faz e para que serve. */
const ITEM_DESC: Record<ItemId, string> = {
  // matéria-prima (nós no mapa, com a mineradora)
  ironOre: "Nós de pedra com manchas bege, perto da base. Na fornalha vira lingote de ferro; no triturador rende ainda mais.",
  copperOre: "Nós com manchas laranja, perto da base. Na fornalha vira lingote de cobre, base de fio e cabo.",
  coal: "Nós pretos perto da base. Queima no gerador a carvão e entra no aço, na liga de titânio e na fibra de carbono.",
  sand: "Depósitos claros no deserto e longe da base (nível 3); o triturador também moe quartzo em areia. Na fornalha vira vidro.",
  sulfur: "Depósitos amarelos longe da base (nível 3) e subproduto do plástico na refinaria. Com água vira ácido na refinaria.",
  quartz: "Nós claros longe da base (nível 3). Dois viram 1 silício na fornalha; também vira cristal e lente de quartzo.",
  goldOre: "Nós dourados longe da base (nível 4). Na fornalha vira lingote de ouro, do circuito avançado.",
  titaniumOre: "Nós longe da base (nível 5). Na fornalha vira lingote de titânio, para liga e parafuso de titânio.",
  uraniumOre: "Nós verdes raros, bem longe (nível 5). Com ácido e placa vira célula de urânio para o reator nuclear.",
  ice: "Depósitos congelados na neve, bem longe (nível 5). Resfria reatores: no nuclear substitui a água; na fusão estica cada cristal.",
  energyCrystal: "Nós ciano longe da base (nível 6). Combustível do reator de fusão e ingrediente da antimatéria.",
  exoticMatter: "Nos cantos do mundo (nível 7). No acelerador de partículas vira antimatéria.",
  // intermediários
  ironIngot: "Minério de ferro (ou pó) fundido na fornalha. Vira placa, parafuso e entra em várias receitas.",
  copperIngot: "Minério de cobre fundido na fornalha. Vira fio de cobre.",
  ironPlate: "Lingote de ferro na construtora. O material de construir quase tudo no começo — e paga construções.",
  copperWire: "Lingote de cobre na construtora (rende 2). Vira cabo e entra em circuitos, baterias e postes.",
  screw: "Lingote de ferro na construtora (rende 4). Fecha a placa reforçada e várias construções.",
  reinforcedPlate: "Placa + parafusos na construtora (nível 2). Base da estrutura modular e de máquinas melhores.",
  cable: "2 fios + 1 borracha na construtora (nível 3). Motor elétrico, estrutura modular e construções.",
  modularFrame: "Placa reforçada + cabos na construtora (nível 2). Estrutura de máquinas, ferrovia e do objetivo do nível 2.",
  orePowder: "Triturador: 1 minério vira 2 pós (nível 2). Cada pó vira 1 lingote — a mesma mina rende o dobro.",
  solidFuel: "Dois carvões prensados na construtora (nível 2). No gerador a carvão vale por 3 carvões.",
  plastic: "Petróleo na refinaria (nível 3). Entra em circuito, bateria, fibra de carbono e pesquisas.",
  rubber: "Petróleo na refinaria (nível 3). Tecido industrial, esteira nível 4 e drone rápido.",
  polymer: "Petróleo na refinaria (nível 3, pesquisa Polímero). Vira tecido industrial e entra no chip de memória.",
  industrialFabric: "Polímero + borracha na construtora (rende 2). Filtra o ácido e reforça a esteira nível 4.",
  glass: "Duas areias fundidas na fornalha (nível 3). Painel solar, poste de luz e lente de quartzo.",
  acid: "Enxofre + água na refinaria (nível 3). Bateria, célula de urânio e Bateria N3.",
  circuit: "2 placas + 4 fios + plástico + silício na construtora (nível 3). Eletrônica da fábrica e objetivo do nível 3.",
  fuel: "Petróleo refinado na refinaria (nível 3). Queima no gerador a combustível (90 MW).",
  crystal: "Dois quartzos na construtora (nível 4). Circuito avançado e pesquisas de fusão.",
  goldIngot: "Minério de ouro fundido na fornalha (nível 4). Entra no circuito avançado.",
  advancedCircuit: "Circuito + cristal + lingote de ouro (nível 4). Montadora, baterias N2 e objetivo do nível 4.",
  steel: "3 ferros + 1 carvão na fornalha de arco rendem 2 aços (nível 4). Ímã, Bateria N2, reator e blindagem.",
  quartzLens: "Quartzo + vidro na construtora (nível 4). Chip de memória e antimatéria do nível 7.",
  magnet: "Aço + fio na construtora (nível 4). Peça-chave para montar a Montadora.",
  titaniumIngot: "Minério de titânio fundido na fornalha (nível 5). Liga de titânio e parafuso de titânio.",
  titaniumAlloy: "Lingotes de titânio + placa + carvão na montadora (nível 5). Reatores, pesquisas finais e objetivo do nível 5.",
  uraniumCell: "Urânio + ácido + placa na montadora (rende 2, nível 5). Cada célula gera 250 MW por 60s no reator nuclear.",
  titaniumScrew: "Lingote de titânio na construtora (rende 4, nível 5). Fecha a estrutura de aço.",
  carbonFiber: "Plástico + carvão na montadora (nível 5). Drone rápido e computador quântico.",
  battery: "Lítio + alumínio + cabo na montadora (nível 5). Constrói as Baterias N2/N3 e entra no computador quântico. (É item, não a bateria de energia.)",
  memoryChip: "Circuito avançado + polímero + lente na montadora (nível 6). Cérebro do computador quântico.",
  temperedGlass: "2 silícios na fornalha de arco (nível 6). Blindagem composta e estrutura de aço do fim do jogo.",
  // finais
  nuclearWaste: "Sobra de cada célula queimada no reator nuclear. Guarde no Depósito ou reprocesse na montadora em isótopo — só logística, sem perigo.",
  steelStructure: "Aço + parafusos de titânio + vidro temperado na montadora (nível 6). Uma das três peças do Núcleo da Fábrica.",
  quantumComputer: "2 microprocessadores + liga de titânio + 2 baterias na montadora (nível 6). Objetivo do nível 6 e peça do Núcleo.",
  antimatterCell: "Acelerador de partículas (350 MW, só a 100% de carga): 2 matérias exóticas ou isótopos + 2 cristais + lente (nível 7). Alimenta o Gerador do vazio e entra no Núcleo.",
  factoryCore: "2 computadores quânticos + 2 estruturas modulares + blindagem composta + antimatéria na montadora avançada. O item final: entregue no Terminal e abra o modo livre.",
  // balanceamento: novos recursos e cadeia elétrica
  silicon: "2 quartzos fundidos na fornalha (nível 3). Cérebro do circuito básico e do microprocessador; também vira vidro temperado no arco.",
  bauxite: "Nós avermelhados longe da base (nível 3). Na fornalha vira alumínio.",
  aluminumIngot: "Bauxita fundida na fornalha (nível 3). Estruturas leves, esteira N3, drones e bateria de lítio.",
  lithium: "Nós claros bem longe da base (nível 4). Coração da bateria (item) das Baterias N2/N3.",
  gear: "2 placas de ferro na construtora (nível 1). Peça de máquinas básicas e do motor elétrico; objetivo do nível 2.",
  electricMotor: "2 fios + 2 engrenagens + 1 cabo na construtora (nível 3). Mineradoras, esteiras rápidas, robôs e estações de trem.",
  microprocessor: "Circuito + 2 silícios + lingote de ouro na montadora (nível 5). Cérebro do computador quântico.",
  compositeArmor: "Titânio + aço + vidro temperado + plástico na montadora (nível 6). Reatores e peça do Núcleo da Fábrica.",
  moduleOverclock: "Encaixe numa máquina (nível 4): +50% de velocidade, +40% de consumo de energia. Tire quando quiser, sem perder a produção.",
  moduleEfficiency: "Encaixe numa máquina (nível 4): −30% de consumo de energia, mesma velocidade. Tire quando quiser.",
  reprocessedIsotope: "Resíduo nuclear reprocessado na montadora (nível 5, gasta bastante energia). No acelerador, substitui a matéria exótica sintética.",
};

/** Descrição breve de cada construção (a completa fica no painel dela). */
const BUILDING_SHORT: Record<BuildingKind, string> = {
  miner: "Sobre um nó de minério, empurra o recurso pela seta. Melhora no painel: N2 no nível 3, N3 no nível 5.",
  furnace: "Funde minério em lingote, pó em lingote de ferro e areia em vidro. Saída pela seta.",
  constructor: "Fabrica a receita escolhida no painel: placa, fio, parafuso, circuito, ácido, lente e mais.",
  crusher: "1 minério vira 2 pós — o dobro de lingote na fornalha; também moe quartzo em areia.",
  arcFurnace: "Ferro + carvão viram aço; no nível 6, silício vira vidro temperado.",
  assembler: "Receitas de 3 ingredientes: liga de titânio, célula de urânio, microprocessador, bateria, blindagem, computador quântico e reprocessamento de resíduo…",
  advancedAssembler: "Monta o Núcleo da Fábrica, o item final do nível 7.",
  particleAccelerator: "O anel que fabrica antimatéria a partir de matéria exótica, cristal e lente.",
  chest: "Baú local: guarda o que chega por esteira, aqui neste lugar. Esteira saindo do baú até uma máquina faz ela puxar os itens guardados, só os da receita. O estoque paga construções.",
  silo: "Guarda até 5.000 itens e devolve pela seta de saída. Ocupa 2×2.",
  storageTerminal: "Todas as centrais compartilham o mesmo estoque: acesse de qualquer uma, despeje os baús e alimente esteiras pela seta.",
  delivery: "Entregue objetivos e pedidos por esteira ou pelo painel. Sem prazo, só recompensa.",
  wasteStorage: "Guarda até 500 resíduos nucleares com segurança. Só logística calma.",
  hydroGenerator: "Na margem ou dentro do lago azul (ou no poço) gera direto da água; longe, recebe por cano.",
  generator: "Queima carvão entregue a ele (esteira, baú via robô ou painel). Sem carvão, não gera.",
  oilGenerator: "Na margem ou dentro do lago de petróleo capta direto; longe, queima petróleo cru por cano.",
  solarPanel: "Até 25 MW no pico do meio-dia, zero à noite, sem combustível. Combine com baterias.",
  fuelGenerator: "Queima combustível refinado entregue por esteira, baú ou painel.",
  nuclearReactor: "Célula de urânio + água de resfriamento (ou gelo). Deixa resíduo na saída.",
  fusionReactor: "Queima cristal de energia, sem resíduo. Gelo estica cada cristal.",
  voidGenerator: "O último reator: queima antimatéria do acelerador e gera energia para a fábrica inteira.",
  batteryBank: "Guarda o excedente (solar de dia, qualquer gerador) e devolve quando a rede aperta. Várias somam.",
  batteryBank2: "O triplo da N1, com carga mais rápida e menos perda, para segurar a noite da fábrica maior.",
  accumulator: "A maior bateria: guarda muito, devolve forte e perde bem pouco. Armazenamento, não geração.",
  powerPole: "Máquinas dentro do raio funcionam se o poste estiver ligado por cabos a um gerador.",
  bigPowerPole: "Raio de cobertura e alcance de cabo bem maiores: liga áreas distantes com poucos postes.",
  splitter: "Entra por trás e reparte igualmente entre frente, esquerda e direita.",
  merger: "Junta trás, esquerda e direita numa saída só, a da seta.",
  dronePad: "Drones em pares nomeáveis (A com A, B com B): só voam entre estações do mesmo par.",
  trainStation: "Encostada num trilho: modo Carga enche o trem, modo Descarga entrega e empurra pela seta.",
  waterPump: "Na margem ou dentro do lago azul, bombeia água para canos e tanques vizinhos.",
  extractor: "Sobre ou na margem do lago de petróleo, bombeia para canos e tanques. Melhora como a mineradora.",
  tank: "Guarda até 200 de água ou petróleo. Canos enchem e esvaziam por qualquer lado.",
  bigTank: "Guarda até 2.000 de água ou petróleo (10× o comum). Ocupa 2×2.",
  refinery: "Petróleo vira plástico, borracha, combustível ou polímero (escolha no painel).",
  lamp: "Poste de luz decorativo: acende sozinho à noite.",
  fence: "Cerca decorativa para desenhar caminhos e cercar a fábrica.",
  sign: "Placa decorativa para marcar áreas da fábrica.",
};

/** MW que cada gerador entrega (para a linha de dados do card). */
const GENERATOR_MW_TEXT: Record<string, string> = {
  hydroGenerator: "gera 15 MW",
  generator: "gera 30 MW",
  oilGenerator: "gera 50 MW",
  solarPanel: "gera até 25 MW de dia",
  fuelGenerator: "gera 90 MW",
  nuclearReactor: "gera 250 MW",
  fusionReactor: "gera 600 MW",
  voidGenerator: "gera 1.500 MW",
  batteryBank: "guarda 500 MJ · devolve 20 MW (forçada 30) · eficiência 85%",
  batteryBank2: "guarda 2.500 MJ · devolve 80 MW (forçada 120) · eficiência 92%",
  accumulator: "guarda 12.000 MJ · devolve 300 MW (forçada 450) · eficiência 97%",
};

function unlockText(id: string): string {
  const lvl = levelGate(id);
  if (lvl !== null) return `libera no nível ${lvl}`;
  const gate = researchGate(id);
  if (!gate) return "desde o início";
  if (gate === "fluids") return "pesquisa Energia a água ou Petróleo e canos";
  const def = RESEARCH.find((r) => r.id === gate);
  return def ? `pesquisa ${def.name} · nível ${def.level}` : "por pesquisa";
}

interface ManualCard {
  id: string;
  name: string;
  desc: string;
  meta: string;
  icon: ReactNode;
}

/** Ícone do item no estilo do jogo: minério é pedra com manchas coloridas,
 *  intermediário é a peça colorida e final é um losango brilhante. */
function ItemIcon({ item }: { item: ItemId }) {
  const color = ITEM_COLOR[item];
  const group = ITEM_GROUP[item];
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden>
      {group === "raw" ? (
        <>
          <rect x="4" y="7" width="32" height="27" rx="5" fill="#8d9299" stroke="rgba(0,0,0,0.65)" strokeWidth="2.4" />
          <rect x="4" y="7" width="32" height="9" rx="4" fill="#a7adb5" />
          <circle cx="13" cy="18" r="3.6" fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" />
          <circle cx="25" cy="14" r="2.8" fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" />
          <circle cx="21" cy="26" r="4" fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" />
          <circle cx="31" cy="27" r="2.4" fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" />
        </>
      ) : group === "final" ? (
        <>
          <polygon points="20,4 34,16 20,36 6,16" fill={color} stroke="rgba(0,0,0,0.65)" strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="20,4 34,16 6,16" fill="rgba(255,255,255,0.4)" />
          <path d="M6 16h28M20 4v32" stroke="rgba(0,0,0,0.3)" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <rect x="5" y="9" width="30" height="23" rx="4" fill={color} stroke="rgba(0,0,0,0.65)" strokeWidth="2.4" />
          <rect x="5" y="9" width="30" height="8" rx="4" fill="rgba(255,255,255,0.38)" />
          <rect x="5" y="25" width="30" height="7" rx="3.5" fill="rgba(0,0,0,0.22)" />
        </>
      )}
    </svg>
  );
}

/** Gota do fluido (água azul, petróleo preto brilhante). */
function FluidIcon({ oil }: { oil?: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden>
      <path
        d="M20 3c5 7.5 10 12.5 10 19a10 10 0 1 1-20 0c0-6.5 5-11.5 10-19z"
        fill={oil ? "#232329" : "#3a9ad9"}
        stroke="rgba(0,0,0,0.65)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <ellipse cx="15.5" cy="23" rx="3" ry="5" fill="rgba(255,255,255,0.5)" transform="rotate(-18 15.5 23)" />
      {oil && <path d="M13 31c4 2.4 10 2.4 14 0" stroke="#7a4fd0" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
    </svg>
  );
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Manual({ toolIcon }: { toolIcon: (tool: string) => ReactNode }) {
  const [category, setCategory] = useState("minerios");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const itemCard = (item: ItemId): ManualCard => ({
      id: `item-${item}`,
      name: ITEM_LABEL[item],
      desc: ITEM_DESC[item],
      meta: `nível ${ITEM_LEVEL[item]}`,
      icon: <ItemIcon item={item} />,
    });
    const buildingCard = (kind: BuildingKind): ManualCard => {
      const power = GENERATOR_MW_TEXT[kind]
        ?? (POWER_USE[kind] > 0 ? `consome ${POWER_USE[kind]} MW` : "sem consumo");
      return {
        id: `building-${kind}`,
        name: BUILDING_LABEL[kind],
        desc: BUILDING_SHORT[kind],
        meta: `${unlockText(kind)} · ${power}`,
        icon: <span className="text-[#ffd970]">{toolIcon(kind)}</span>,
      };
    };
    const toolCard = (tool: string, name: string, desc: string, meta: string): ManualCard => ({
      id: `tool-${tool}`,
      name,
      desc,
      meta,
      icon: <span className="text-[#ffd970]">{toolIcon(tool)}</span>,
    });
    const rawItems = ITEMS_BY_GROUP.find((g) => g.group === "raw")?.items ?? [];
    const madeItems = ITEMS_BY_GROUP.filter((g) => g.group !== "raw").flatMap((g) => g.items);
    return [
      {
        id: "minerios",
        label: "Minérios",
        title: "Minérios e recursos",
        cards: rawItems.map(itemCard),
      },
      {
        id: "fluidos",
        label: "Fluidos",
        title: "Fluidos: água, petróleo e canos",
        cards: [
          {
            id: "fluid-agua",
            name: "Água",
            desc: "Lagos azuis e poços de água. Alimenta o gerador a água (15 MW) e resfria o reator nuclear; a bomba leva por canos até longe.",
            meta: "nível 1 · lago azul / poço",
            icon: <FluidIcon />,
          },
          {
            id: "fluid-petroleo",
            name: "Petróleo",
            desc: "Lagos pretos brilhantes e poços de petróleo (nível 3). O gerador a óleo capta direto (50 MW) e a refinaria transforma em plástico, borracha, combustível e polímero.",
            meta: "nível 3 · lago preto / poço",
            icon: <FluidIcon oil />,
          },
          buildingCard("waterPump"),
          buildingCard("extractor"),
          toolCard("pipe", "Cano", "Arraste traçando o caminho, com curvas em arco. Leva água ou petróleo — nunca mistura os dois — e pode passar sobre o lago.", `${unlockText("pipe")} · sem consumo`),
          toolCard("pipeBridge", "Elevador de cano", "Cruza por cima de outro cano, esteira ou trilho sem misturar o fluido com o de baixo.", `${unlockText("pipeBridge")} · sem consumo`),
          buildingCard("tank"),
          buildingCard("bigTank"),
          buildingCard("refinery"),
        ] as ManualCard[],
      },
      {
        id: "itens",
        label: "Itens",
        title: "Itens fabricados",
        cards: madeItems.map(itemCard),
      },
      {
        id: "maquinas",
        label: "Máquinas",
        title: "Máquinas de produção e estoque",
        cards: ([
          "miner", "furnace", "crusher", "constructor", "arcFurnace", "assembler",
          "advancedAssembler", "particleAccelerator", "chest", "silo",
          "storageTerminal", "delivery", "wasteStorage",
        ] as BuildingKind[]).map(buildingCard),
      },
      {
        id: "energia",
        label: "Energia",
        title: "Energia: geradores, baterias e postes",
        cards: [
          ...([
            "hydroGenerator", "generator", "oilGenerator", "solarPanel", "fuelGenerator",
            "nuclearReactor", "fusionReactor", "voidGenerator",
            "batteryBank", "batteryBank2", "accumulator", "powerPole", "bigPowerPole",
          ] as BuildingKind[]).map(buildingCard),
          toolCard("cable", "Cabo de energia", "Arraste de um poste ou gerador a outro: é o cabo que leva a energia até as máquinas. Alcance de 8 células (14 no poste grande).", "desde o início · 1 fio por célula"),
        ],
      },
      {
        id: "transporte",
        label: "Transporte",
        title: "Transporte: esteiras, drones e trem",
        cards: [
          toolCard("belt", "Esteira", "Arraste traçando o caminho, com curvas em arco. Leva itens da máquina ao destino; se a frente encher, o item desvia pelo ramo do lado.", "desde o início · consome 0,1 MW"),
          toolCard("belt2", "Esteira nível 2", "2× mais rápida, trilhos laranja. Arraste sobre esteiras antigas para melhorar.", "libera no nível 2"),
          toolCard("belt3", "Esteira nível 3", "3× a velocidade da comum, trilhos ciano. Arraste sobre as antigas para melhorar.", `${unlockText("belt3")}`),
          toolCard("belt4", "Esteira nível 4", "A mais rápida, trilhos roxos (usa borracha e tecido). Arraste sobre as antigas para melhorar.", `${unlockText("belt4")}`),
          toolCard("beltBridge", "Elevador de carga (esteira)", "Cruza por cima de outra esteira, cano ou trilho sem misturar: sobe numa ponta, desce na outra.", "libera no nível 2"),
          buildingCard("splitter"),
          buildingCard("merger"),
          buildingCard("dronePad"),
          toolCard("rail", "Trilho", "Arraste traçando a linha férrea, com curvas. Liga uma estação de Carga a uma de Descarga.", `${unlockText("rail")}`),
          buildingCard("trainStation"),
          toolCard("trainStation", "Trem", "Compre no painel da estação: leva até 50 itens entre Carga e Descarga, ida e volta, sem gastar energia.", `${unlockText("trainStation")}`),
        ],
      },
      {
        id: "editar",
        label: "Editar",
        title: "Editar, decoração e ajudantes",
        cards: [
          toolCard("move", "Câmera / selecionar", "Arraste para passear, pinça para zoom, toque numa máquina para abrir o painel dela.", "desde o início"),
          toolCard("relocate", "Mover construção", "Levanta máquina, baú, gerador ou poste e põe em outro lugar, grátis e sem perder o conteúdo. É o único caso com confirmação ✓.", "desde o início"),
          toolCard("demolish", "Demolir", "Toque apaga na hora; arraste pintando a área e solte para apagar. Devolve 100% do custo e do conteúdo — e dá para desfazer.", "desde o início"),
          toolCard("blueprint", "Blueprint", "Selecione uma área de máquinas e esteiras, salve o módulo e cole cópias dele onde quiser (girando se precisar).", "desde o início"),
          toolCard("floor", "Piso de fábrica", "Arraste para pintar o chão da base. Fica embaixo de máquinas e esteiras.", `${unlockText("floor")}`),
          buildingCard("lamp"),
          buildingCard("fence"),
          buildingCard("sign"),
          toolCard("robot", "Robô ajudante", "Leva combustível a geradores famintos e esvazia máquinas cheias para o baú mais próximo. O 2º libera no nível 3 e o 3º no nível 6.", "desde o início · liga/desliga na aba Extra"),
        ],
      },
    ];
  }, [toolIcon]);

  const total = categories.reduce((n, c) => n + c.cards.length, 0);
  const searching = query.trim().length > 0;
  const results = searching
    ? categories.flatMap((c) =>
        c.cards
          .filter((card) => normalize(`${card.name} ${card.desc}`).includes(normalize(query.trim())))
          .map((card) => ({ ...card, id: `${c.id}-${card.id}` })),
      )
    : [];
  const active = categories.find((c) => c.id === category) ?? categories[0]!;
  const shown = searching ? results : active.cards;

  return (
    <div>
      <h2 className="text-xl font-bold">📖 Manual</h2>
      <p className="mt-1 text-[13.5px] leading-relaxed text-white/65">
        O bestiário da fábrica: {total} cards de minérios, fluidos, itens e máquinas.
      </p>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Buscar no manual"
        placeholder="Buscar: petróleo, fornalha, bateria…"
        className="mt-3 w-full rounded-lg border-2 border-white/20 bg-black/35 px-3 py-2.5 text-[14px] font-bold text-white outline-none placeholder:font-normal placeholder:text-white/40 focus:border-[#ffc93c]"
      />
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Categorias do manual">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-label={`Manual: ${c.title} (${c.cards.length} cards)`}
            aria-pressed={!searching && category === c.id}
            onClick={() => { setCategory(c.id); setQuery(""); }}
            className="select-btn px-2.5 py-1.5 text-[12.5px]"
          >
            {c.label} <span className="select-sub font-mono text-[11px]">{c.cards.length}</span>
          </button>
        ))}
      </div>
      <h3 className="mt-3 text-[14px] font-bold text-[#ffd970]">
        {searching ? `Busca por “${query.trim()}” · ${results.length} card(s)` : `${active.title} · ${active.cards.length} cards`}
      </h3>
      <div className="mt-2 grid max-h-[52vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {shown.map((card) => (
          <article
            key={card.id}
            aria-label={`Card: ${card.name}`}
            className="flex items-start gap-2.5 rounded-lg border border-white/12 bg-[#33383f] p-2.5"
          >
            <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-lg border-2 border-black/55 bg-[#22262c]">
              {card.icon}
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold leading-tight">{card.name}</p>
              <p className="font-mono text-[11px] leading-tight text-[#ffd970]/85">{card.meta}</p>
              <p className="mt-1 text-[12.5px] leading-snug text-white/75">{card.desc}</p>
            </div>
          </article>
        ))}
        {shown.length === 0 && (
          <p className="rounded-lg bg-black/25 px-3 py-3 text-[13px] text-white/70">
            Nenhum card com esse nome — tente “esteira”, “água” ou “reator”.
          </p>
        )}
      </div>
    </div>
  );
}
