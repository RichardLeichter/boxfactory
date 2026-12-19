import { useMemo, useState, type ReactNode } from "react";
import {
BUILDING_LABEL,
ITEM_COLOR,
ITEM_GROUP,
ITEM_LABEL,
ITEM_LEVEL,
ITEMS_BY_GROUP,
POWER_USE,
levelGate,
researchDefFor,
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
  sulfur: "Depósitos amarelos longe da base (nível 3) e subproduto do plástico na refinaria. Com água vira ácido sulfúrico na refinaria.",
  quartz: "Nós claros a uma viagem curta da base (nível 2–3, pesquisa Quartzo e silício). 2 quartzos viram silício na fornalha; também vira cristal e lente.",
  goldOre: "Nós dourados longe da base (nível 4). Na fornalha vira lingote de ouro, do circuito avançado e do microprocessador.",
  titaniumOre: "Nós longe da base (nível 5). Na fornalha vira lingote de titânio, para liga e parafuso de titânio.",
  uraniumOre: "Nós verdes raros, bem longe (nível 5). Com aço e circuito vira célula de urânio para o reator nuclear.",
  ice: "Depósitos congelados na neve, bem longe (nível 5). Resfria reatores: no nuclear substitui a água; na fusão estica cada cristal.",
  energyCrystal: "Nós ciano longe da base (nível 6). Combustível do reator de fusão e ingrediente da antimatéria.",
  exoticMatter: "Nos cantos do mundo (nível 7). No acelerador de partículas vira antimatéria.",
  caveCrystal: "Só nas Cavernas: clusters ciano/violeta brilhantes perto da clareira e espalhados pelo mapa (nível 2). Aquece as máquinas perto dele e vira resina de cristal e o Coração Geotérmico.",
  obsidian: "Só nas Cavernas: fragmentos preto-violeta perto das lavas distantes (nível 5, pesquisa Materiais avançados). Na fornalha, 2 obsidianas viram vidro temperado; também entra no Coração Geotérmico.",
  // intermediários
  ironIngot: "Minério de ferro (ou pó) fundido na fornalha. Vira placa, parafuso e entra em várias receitas.",
  copperIngot: "Minério de cobre fundido na fornalha. Vira fio de cobre.",
  ironPlate: "Lingote de ferro na construtora. O material de construir quase tudo no começo — e paga construções.",
  copperWire: "Lingote de cobre na construtora (rende 2). Vira cabo e entra em circuitos, baterias e postes.",
  screw: "Placa de ferro na construtora (1 placa → 4 parafusos, 2s). Fecha a placa reforçada e várias construções.",
  reinforcedPlate: "2 placas + 6 parafusos na construtora (4s, nível 2). Base da estrutura modular e de máquinas melhores.",
  cable: "2 fios + 1 borracha na construtora (3s, nível 3). Cabo isolado: motor elétrico, estrutura modular, bateria e poste grande.",
  modularFrame: "Placa reforçada + 2 cabos na construtora (nível 3). Estrutura de máquinas, ferrovia e peça do Núcleo da Fábrica.",
  orePowder: "Triturador: 1 minério de ferro vira 2 pós em 2s (nível 2). Cada pó vira 1 lingote na fornalha em 2s.",
  solidFuel: "Dois carvões prensados na construtora (nível 2). No gerador a carvão vale por 3 carvões.",
  plastic: "2 petróleo na refinaria viram 1 plástico + 1 enxofre de subproduto (6s, nível 3). Nas Cavernas, 1 cristal da caverna + 1 carvão na construtora (resina de cristal). Entra em circuito, blindagem e fibra de carbono.",
  rubber: "2 petróleo na refinaria viram 1 borracha (6s, nível 3). Nas Cavernas, 2 cristais da caverna na construtora (resina de cristal). Cabo isolado, tecido industrial, esteira nível 4 e drone rápido.",
  polymer: "3 petróleo na refinaria viram 1 polímero (7s, pesquisa Polímero). Nas Cavernas, cristal da caverna + plástico na construtora. Vira tecido industrial e entra no chip de memória e nas baterias.",
  industrialFabric: "Polímero + borracha na construtora (rende 2). Reforça a esteira nível 4.",
  glass: "Duas areias fundidas na fornalha (nível 3). Painel solar, poste de luz e lente de quartzo.",
  acid: "Ácido sulfúrico: 2 enxofres + 4 de água por cano na refinaria viram 2 ácidos (8s, nível 3). Bateria N3, reprocessamento e matéria exótica sintética.",
  circuit: "Circuito básico: 2 placas + 4 fios + plástico + silício na construtora (5s, nível 3). Objetivo do nível 3 e base da eletrônica.",
  fuel: "3 petróleo na refinaria viram 2 combustíveis (8s, nível 3). Queima no gerador a combustível (90 MW).",
  crystal: "Dois quartzos na construtora (6s). Circuito avançado e pesquisas de fusão.",
  goldIngot: "Minério de ouro fundido na fornalha em 3s (nível 4). Circuito avançado e microprocessador.",
  advancedCircuit: "Circuito + cristal + lingote de ouro (nível 4). Montadora, baterias N2 e objetivo do nível 4.",
  steel: "3 lingotes de ferro + 1 carvão na fornalha de arco viram 2 aços em 6s (nível 4). Ímã, célula de urânio, blindagem e reprocessamento.",
  quartzLens: "Quartzo + vidro na construtora (nível 4). Chip de memória e antimatéria do nível 7.",
  magnet: "Aço + 2 fios na construtora (8s, nível 4). Montadora e módulo overclock.",
  titaniumIngot: "Minério de titânio fundido na fornalha (nível 5). Liga de titânio e parafuso de titânio.",
  titaniumAlloy: "2 lingotes de titânio + alumínio + carvão na montadora (15s, nível 5). Reatores, computador quântico e objetivo do nível 5.",
  uraniumCell: "1 urânio + 1 aço + 1 circuito na montadora (10s, nível 5). Cada célula gera 250 MW por 60s e deixa 1 resíduo.",
  titaniumScrew: "Lingote de titânio na construtora (rende 4, nível 5). Fecha a estrutura de aço.",
  carbonFiber: "2 plásticos + 2 carvões na montadora (12s, nível 5). Drone rápido.",
  battery: "1 lítio + 1 alumínio + 1 cabo na montadora (6s, nível 5). Entra no computador quântico e na Bateria N3. (É item, não a bateria de energia.)",
  memoryChip: "Circuito avançado + polímero + lente na montadora (18s, nível 6). Gerador do vazio e pedidos.",
  temperedGlass: "2 silícios na fornalha de arco viram 1 vidro temperado em 5s (nível 6). Nas Cavernas, 2 obsidianas na fornalha (nível 5). Blindagem composta e estrutura de aço.",
  // finais
  nuclearWaste: "Sobra de cada célula queimada no reator nuclear. Guarde no Depósito ou reprocesse na Montadora (120 MW) em isótopo — só logística, sem perigo.",
  steelStructure: "2 aços + 4 parafusos de titânio + 2 vidros temperados na montadora (20s, nível 6). Reforça acelerador e montadora avançada.",
  quantumComputer: "2 microprocessadores + liga de titânio + 2 baterias na montadora (15s, nível 6). Objetivo do nível 6; o Núcleo pede 2.",
  antimatterCell: "Acelerador: 2 matérias exóticas + 2 cristais de energia + lente em 12s, a 350 MW e só com rede a 100% (nível 7). Gerador do vazio e Núcleo.",
  factoryCore: "2 computadores quânticos + 2 estruturas modulares + blindagem composta + antimatéria na montadora avançada (250 MW). O item final: entregue no Terminal e abra o modo livre.",
  thermalCore: "Só nas Cavernas, o item final: 2 ligas de titânio + 6 cristais da caverna + 4 obsidianas + 2 baterias na montadora em 20s (nível 5). Entregue no Terminal e abra o modo livre das Cavernas.",
  silicon: "2 quartzos fundidos na fornalha viram 1 silício em 4s (nível 2–3). Circuito básico, painel solar, baterias, módulos, microprocessador e vidro temperado.",
  bauxite: "Depósitos avermelhados longe da base (nível 3–4, pesquisa Bauxita e alumínio). Na fornalha vira alumínio.",
  aluminumIngot: "Bauxita fundida na fornalha em 3s. Metal leve: esteira N3/N4, drone rápido, liga de titânio, bateria e baterias N2/N3.",
  lithium: "Depósitos claros bem longe da base (nível 4–5, pesquisa Lítio). Bateria (item) e baterias N2/N3.",
  gear: "2 placas de ferro na construtora viram 1 engrenagem em 2s (nível 1). Objetivo do nível 2, motor elétrico e custos de máquinas.",
  electricMotor: "2 fios + 2 engrenagens + 1 cabo na construtora em 5s (nível 3, com borracha). Extrator, refinaria, montadora, trem e módulo overclock.",
  microprocessor: "Circuito + 2 silícios + lingote de ouro na montadora em 6s (nível 5). Computador quântico e máquinas finais.",
  compositeArmor: "Lingote de titânio + aço + vidro temperado + plástico na montadora em 8s (nível 6). Núcleo da Fábrica e reator nuclear.",
  moduleOverclock: "Motor elétrico + circuito avançado + ímã na construtora (nível 4). Equipe no painel da máquina: +50% de velocidade, +40% de energia. Tirar devolve ao estoque sem perder a produção.",
  moduleEfficiency: "2 circuitos + 2 silícios + alumínio na construtora (nível 4). Equipe no painel da máquina: −30% de energia, mesma velocidade. Tirar devolve ao estoque sem perder a produção.",
  regolith: "Só na Lua: poeira e pedra da superfície lunar, perto da base. Na fornalha vira vidro lunar; na construtora, compósito que substitui plástico e borracha (sem líquidos na Lua).",
  lunarGlass: "Regolito fundido na fornalha. Painel solar lunar, matriz solar, Central de energia e cabo de fibra de vidro lunar.",
  shieldPlate: "Placa de blindagem lunar: protege a base dos raios cósmicos na Central de energia e entra na matriz solar e no Núcleo Lunar.",
  ilmenite: "Só na Lua: mineral escuro longe da base (nível 5). Na fornalha vira titânio e aço lunar; base da liga lunar.",
  moonAlloy: "Liga lunar montada com titânio de ilmenita e alumínio. Objetivo do nível 5 e peça do Núcleo Lunar.",
  helium3: "Só na Lua: gás raro nos cantos do mapa (nível 6). Combustível limpo que fecha o Núcleo Lunar.",
  lunarCore: "O item final da Lua (nível 6): hélio-3, liga lunar, blindagem e baterias montados. Entregue no Terminal para concluir a expansão e liberar o modo livre.",
  palmWood: "Só na Praia: palmeiras da ilha inicial. Vira tecido de vela, carvão vegetal e resina que substitui o petróleo.",
  salt: "Só na Praia: sal marinho na costa (nível 2). Entra no vidro do mar e nas receitas da ilha.",
  pearl: "Só na Praia: pérolas nas ilhotas do oceano (nível 3), alcançadas de barco. Vira bússola e fecha o Farol do Porto.",
  coral: "Só na Praia: coral das ilhotas (nível 3). Pigmento e material do vidro do mar e do Farol.",
  sailCloth: "Tecido de vela feito da palmeira (nível 2). Objetivo do nível 2; vela dos barcos, turbina eólica e porto.",
  seaGlass: "Vidro do mar: areia, sal e coral fundidos (nível 3). Janelas do Farol e peças da Praia.",
  compass: "Bússola de pérola e ouro (nível 4): guia dos barcos e peça do Farol do Porto.",
  beachCore: "Farol do Porto, o item final da Praia (nível 4): bússola, vidro do mar, pérola e aço. Entregue no Terminal para concluir a expansão e liberar o modo livre.",
  reprocessedIsotope: "2 resíduos nucleares + 2 ácidos + aço na Montadora a 120 MW (20s, nível 5–6). No acelerador, 2 isótopos sintetizam matéria exótica.",
};

/** Descrição breve de cada construção (a completa fica no painel dela). */
const BUILDING_SHORT: Record<BuildingKind, string> = {
  miner: "Sobre um nó de minério, empurra o recurso pela seta. Consome 2 MW; melhora no painel: N2 no nível 3 (3 MW), N3 no nível 5 (4 MW).",
  furnace: "Minério → lingote em 3s, 2 quartzos → silício em 4s, pó → lingote em 2s, areia → vidro; nas Cavernas, 2 obsidianas → vidro temperado. Consome 3 MW.",
  constructor: "Receita do painel: placa, fio, parafuso, engrenagem, motor, circuito, módulos e mais. Consome 4 MW.",
  crusher: "1 minério de ferro vira 2 pós em 2s; também moe quartzo em areia. Consome 6 MW.",
  arcFurnace: "3 lingotes de ferro + carvão viram 2 aços em 6s; no nível 6, silício vira vidro temperado. Consome 22 MW.",
  assembler: "Microprocessador, bateria de lítio e, no Clássico, célula de urânio, blindagem, computador quântico e reprocessamento (120 MW); nas Cavernas monta o Coração Geotérmico. Base: 18 MW.",
  advancedAssembler: "Monta o Núcleo da Fábrica, o item final do nível 7. Consome 250 MW.",
  particleAccelerator: "Antimatéria em 12s a 350 MW — só trabalha com a rede a 100%; sem carga total, pausa sem perder progresso.",
  chest: "Baú local: guarda o que chega por esteira e alimenta a máquina se uma esteira sair dele até ela — envia só o que a máquina aceita. O estoque paga construções.",
  silo: "Guarda até 5.000 itens e devolve pela seta de saída. Ocupa 2×2.",
  storageTerminal: "Todas as centrais compartilham o mesmo estoque: acesse de qualquer uma, despeje os baús e alimente esteiras pela seta.",
  delivery: "Entregue objetivos e pedidos por esteira ou pelo painel. Sem prazo, só recompensa.",
  wasteStorage: "Guarda até 500 resíduos nucleares com segurança. Só logística calma.",
  hydroGenerator: "Na margem ou dentro do lago azul (ou no poço; nas Cavernas, no rio subterrâneo) gera direto da água; longe, recebe por cano.",
  lavaGenerator: "Só nas Cavernas: na margem ou dentro da poça de lava gera 40 MW direto do calor, sem combustível. Ligue um cabo até um poste; do 4º do mesmo tipo em diante rende menos.",
  generator: "Queima carvão entregue a ele (esteira, baú via robô ou painel). Sem carvão, não gera.",
  oilGenerator: "Na margem ou dentro do lago de petróleo capta direto; longe, queima petróleo cru por cano.",
  solarPanel: "Até 25 MW no pico do meio-dia, zero à noite, sem combustível. Combine com baterias.",
  fuelGenerator: "Queima combustível refinado entregue por esteira, baú ou painel.",
  nuclearReactor: "Célula de urânio + água de resfriamento (ou gelo). Deixa resíduo na saída.",
  fusionReactor: "Queima cristal de energia, sem resíduo. Gelo estica cada cristal.",
  voidGenerator: "O último reator: queima antimatéria do acelerador e gera energia para a fábrica inteira.",
  batteryBank: "Guarda 500 MJ e devolve 20 MW no uso normal ou 30 MW forçada. Eficiência de 85%; forçar acima do normal reduz até −5 pontos percentuais.",
  batteryBank2: "Alumínio e lítio: guarda 2.500 MJ e devolve 80 MW no uso normal ou 120 MW forçada, com eficiência de 92%.",
  accumulator: "A maior e mais eficiente (97%): guarda 12.000 MJ e devolve 300 MW no uso normal ou 450 MW forçada.",
  powerPole: "Máquinas dentro do raio funcionam se o poste estiver ligado por cabos a um gerador.",
  bigPowerPole: "Raio de cobertura e alcance de cabo bem maiores: liga áreas distantes com poucos postes.",
  splitter: "Entra por trás e reparte igualmente entre frente, esquerda e direita.",
  merger: "Junta trás, esquerda e direita numa saída só, a da seta.",
  dronePad: "Drones em pares nomeáveis (A com A, B com B): só voam entre estações do mesmo par.",
  trainStation: "Encostada num trilho: modo Carga enche o trem, modo Descarga entrega e empurra pela seta. Um trem por linha conectada.",
  waterPump: "Na margem ou dentro do lago azul (nas Cavernas, do rio subterrâneo), bombeia água para canos e tanques. Consome 8 MW (12/16 MW nas melhorias).",
  extractor: "Sobre ou na margem do lago de petróleo, bombeia para canos e tanques. Consome 8 MW (12/16 MW nas melhorias).",
  tank: "Guarda até 200 de água ou petróleo. Canos enchem e esvaziam por qualquer lado.",
  bigTank: "Guarda até 2.000 de água ou petróleo (10× o comum). Ocupa 2×2.",
  refinery: "Petróleo vira plástico (+enxofre), borracha, combustível ou polímero; enxofre + água vira ácido (nas Cavernas, só o ácido, com a água do rio). Consome 12 MW.",
  lamp: "Poste de luz decorativo: acende sozinho à noite.",
  fence: "Cerca decorativa para desenhar caminhos e cercar a fábrica.",
  sign: "Placa com texto seu (até 48 caracteres): toque para escrever e organizar a base; o texto fica salvo no mundo.",
  wall: "Parede decorativa em linha: arraste para fechar setores com acabamento contínuo; cantos, T e cruzamentos se ligam sozinhos. Sobre esteira, cano ou trilho já colocados, a célula vira passagem.",
  banner: "Bandeira colorida para marcar setores da base. Toque nela para trocar a cor (8 cores); a cor fica salva no mundo.",
  solarArray: "Só na Lua: matriz de vidro lunar e blindagem, até 120 MW no pico do meio-dia lunar e zero à noite. Guarde o excedente em baterias e na Central.",
  powerCentral: "Só na Lua: guarda 3.000 MJ (100 MW normal, 150 forçada, 94%) e projeta escudo antirradiação de 12 células — máquina dentro dele nunca é fritada pelos raios cósmicos.",
  tideGenerator: "Só na Praia: na margem ou dentro do oceano, até 35 MW com a maré e nunca zera (mínimo ~12 MW).",
  windTurbine: "Só na Praia: o vento do mar gera até 30 MW (brisa comum ~16 MW), sem combustível.",
  port: "Só na Praia: na margem do oceano. Modo Carga enche o estoque e o barco leva até 40 itens; modo Descarga recebe e empurra pela seta. Compre o barco no painel.",
};

/** MW que cada gerador entrega (para a linha de dados do card). */
const GENERATOR_MW_TEXT: Record<string, string> = {
  hydroGenerator: "gera 15 MW",
  lavaGenerator: "gera 40 MW · só nas Cavernas",
  generator: "gera 30 MW",
  oilGenerator: "gera 50 MW",
  solarPanel: "gera até 25 MW de dia",
  fuelGenerator: "gera 90 MW",
  nuclearReactor: "gera 250 MW",
  fusionReactor: "gera 600 MW",
  voidGenerator: "gera 1.500 MW",
  batteryBank: "guarda 500 MJ · devolve 20 MW (30 forçada) · eficiência 85%",
  batteryBank2: "guarda 2.500 MJ · devolve 80 MW (120 forçada) · eficiência 92%",
  accumulator: "guarda 12.000 MJ · devolve 300 MW (450 forçada) · eficiência 97%",
  solarArray: "gera até 120 MW de dia · só na Lua",
  powerCentral: "guarda 3.000 MJ · devolve 100 MW (150 forçada) · escudo de 12 células",
  tideGenerator: "gera 12–35 MW com a maré · só na Praia",
  windTurbine: "gera até 30 MW com o vento · só na Praia",
};

function unlockText(id: string): string {
  const lvl = levelGate(id);
  if (lvl !== null) return `libera no nível ${lvl}`;
  const gate = researchGate(id);
  if (!gate) return "desde o início";
  if (gate === "fluids") return "pesquisa Energia a água ou Petróleo e canos";
  const def = researchDefFor("classic", gate) ?? researchDefFor("cave", gate) ?? researchDefFor("moon", gate) ?? researchDefFor("beach", gate);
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

/** Poça de lava: superfície molten laranja com crosta escura. */
function LavaIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden>
      <rect x="3" y="8" width="34" height="25" rx="7" fill="#e85d04" stroke="rgba(0,0,0,0.65)" strokeWidth="2.4" />
      <path d="M8 16c5-3 9 2 14 0s8-2 11 1M9 26c6-3 10 2 16 0" stroke="#ffd60a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <polygon points="10,11 17,10 15,15 9,15" fill="#3a2418" />
      <polygon points="25,27 32,26 31,31 24,31" fill="#3a2418" />
      <circle cx="27" cy="17" r="2.2" fill="#fff3b0" />
    </svg>
  );
}

/** Cristal da caverna: fragmentos ciano/violeta brilhantes. */
function CaveCrystalIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden>
      <polygon points="14,34 18,8 24,34" fill="#22d3ee" stroke="rgba(0,0,0,0.6)" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="22,34 29,14 34,34" fill="#a78bfa" stroke="rgba(0,0,0,0.6)" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="5,34 10,19 15,34" fill="#67e8f9" stroke="rgba(0,0,0,0.6)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M18.5 12v18" stroke="rgba(255,255,255,0.85)" strokeWidth="2" strokeLinecap="round" />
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
            desc: "Lagos azuis e poços de água (nas Cavernas, o rio subterrâneo). Alimenta o gerador a água (15 MW) e resfria o reator nuclear; a bomba leva por canos até longe.",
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
        ] as BuildingKind[]).map(buildingCard).concat([
          toolCard("constructor", "Módulo overclock", "Item fabricável na construtora (motor + circuito avançado + ímã). Equipe no painel de uma máquina de produção: +50% de velocidade e +40% de energia. Um slot por máquina; tirar devolve ao estoque sem perder a produção em andamento.", "pesquisa Módulos de máquina · nível 4"),
          toolCard("constructor", "Módulo de eficiência", "Item fabricável na construtora (circuitos + silício + alumínio). Equipe no painel de uma máquina de produção: −30% de energia, mesma velocidade. Um slot por máquina; tirar devolve ao estoque sem perder a produção em andamento.", "pesquisa Módulos de máquina · nível 4"),
          toolCard("assembler", "Reprocessamento nuclear", "Na Montadora, a 120 MW: 2 resíduos + 2 ácidos + aço viram 1 isótopo reprocessado. No acelerador, 2 isótopos + cristal de energia + ácido sintetizam matéria exótica.", "pesquisa Reprocessamento nuclear · nível 5"),
        ]),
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
        id: "cavernas",
        label: "Cavernas",
        title: "Cavernas: lava, cristais e calor",
        cards: [
          {
            id: "cave-mapa",
            name: "Mapa das Cavernas",
            desc: "Expansão subterrânea de 112×112 (metade da área do Clássico), escura e aconchegante, com parede de pedra, chão de ardósia, estalactites e cogumelos brilhantes. Mesmas mecânicas — esteiras, canos e hotbar com brilho de cristal — e nível máximo 5 (o Clássico segue maior, com 7). Escolha o bioma ao criar o mundo; mesma seed + mesmo bioma = mesmo mundo.",
            meta: "bioma · níveis 1–5",
            icon: <CaveCrystalIcon />,
          },
          {
            id: "cave-lava",
            name: "Poça de lava",
            desc: "Lava molten espalhada pela caverna, com a primeira poça perto da clareira. Na margem ou dentro dela vai o gerador de lava; esteira, cano e trilho contornam. Aquece as máquinas perto (até 100/100).",
            meta: "nível 1 · energia e calor",
            icon: <LavaIcon />,
          },
          buildingCard("lavaGenerator"),
          {
            id: "cave-calor",
            name: "Medidor de calor",
            desc: "Embutido nas máquinas de produção das Cavernas (painel + selinho no mapa): fria longe de tudo (20/100, 0,80×), fresca a 35 (0,92×), morna a 45 (1,00×), aquecida a 65 (1,15×) e muito quente encostada na lava (100, 1,35×). Perto de cristal da caverna aquece até 72 (1,20×). Monte a linha perto do brilho para produzir mais rápido.",
            meta: "Cavernas · velocidade 0,80×–1,35×",
            icon: <span className="text-[#fb923c]">{toolIcon("furnace")}</span>,
          },
          itemCard("caveCrystal"),
          {
            id: "cave-resina",
            name: "Resina de cristal",
            desc: "Sem petróleo nas Cavernas: na construtora, cristal da caverna + carvão vira plástico, 2 cristais viram borracha e cristal + plástico vira polímero (pesquisa Resina de cristal, nível 3). Cabo, motor e estrutura dependem dela.",
            meta: "pesquisa Resina de cristal · nível 3",
            icon: <CaveCrystalIcon />,
          },
          {
            id: "cave-rio",
            name: "Rio subterrâneo",
            desc: "A água das Cavernas: bomba e gerador a água (15 MW) na margem ou dentro dele, e água por cano para o ácido da refinaria. Pesquisa Rio subterrâneo, nível 1 — também libera os canos.",
            meta: "nível 1 · água e canos",
            icon: <FluidIcon />,
          },
          itemCard("obsidian"),
          itemCard("thermalCore"),
          {
            id: "cave-decor",
            name: "Cogumelos e estalactites",
            desc: "Decoração viva da caverna: cogumelos ciano/violeta que brilham no escuro e sombras de estalactites no chão. Só ambientação — não bloqueiam construção nem produção.",
            meta: "ambientação · sem custo",
            icon: <CaveCrystalIcon />,
          },
        ] as ManualCard[],
      },
      {
        id: "lua",
        label: "Lua",
        title: "Lua: sol, baterias e escudo",
        cards: [
          {
            id: "moon-mapa",
            name: "Mapa da Lua",
            desc: "Expansão lunar de 143×143 (4/5 da área do Clássico), nível máximo 6. Sem líquidos: nada de canos, bombas ou lagos — a energia vem só do sol, com painel, matriz, baterias e Central de energia.",
            meta: "bioma · níveis 1–6",
            icon: <span className="text-[#a8d8ff]">{toolIcon("solarArray")}</span>,
          },
          buildingCard("solarArray"),
          buildingCard("powerCentral"),
          {
            id: "moon-raios",
            name: "Raios cósmicos",
            desc: "No espaço, raios podem fritar eletrônicos: de tempos em tempos um raio desliga uma máquina sem proteção por alguns segundos, sem destruir nada. Dentro do escudo da Central de energia (12 células), nada acontece.",
            meta: "Lua · escudo protege",
            icon: <span className="text-[#7ee8fa]">{toolIcon("powerCentral")}</span>,
          },
          itemCard("regolith"),
          itemCard("lunarGlass"),
          itemCard("shieldPlate"),
          itemCard("ilmenite"),
          itemCard("moonAlloy"),
          itemCard("helium3"),
          itemCard("lunarCore"),
        ] as ManualCard[],
      },
      {
        id: "praia",
        label: "Praia",
        title: "Praia: maré, vento e barcos",
        cards: [
          {
            id: "beach-mapa",
            name: "Mapa da Praia",
            desc: "O menor mapa do jogo: 101×101 (2/5 da área do Clássico), nível máximo 4. Ilha inicial grande, oceano na parte de baixo e ilhotas com pérola e coral alcançadas de barco.",
            meta: "bioma · níveis 1–4",
            icon: <span className="text-[#5ad6c9]">{toolIcon("port")}</span>,
          },
          buildingCard("tideGenerator"),
          buildingCard("windTurbine"),
          buildingCard("port"),
          toolCard("port", "Barco de carga", "Compre no painel do porto: navega pelo oceano levando até 40 itens entre um porto de Carga e um de Descarga, ida e volta.", "Praia · 40 itens por viagem"),
          itemCard("palmWood"),
          itemCard("salt"),
          itemCard("sailCloth"),
          itemCard("pearl"),
          itemCard("coral"),
          itemCard("seaGlass"),
          itemCard("compass"),
          itemCard("beachCore"),
        ] as ManualCard[],
      },
      {
        id: "decoracao",
        label: "Decoração",
        title: "Decoração da base",
        cards: [
          toolCard("floor", "Pisos", "Arraste para pintar o chão: concreto, metal, madeira, pedra da caverna, cristal, regolito e deck. Fica embaixo de máquinas e esteiras; repintar cobra só a diferença e Remover piso devolve o custo.", "aba Decoração"),
          buildingCard("wall"),
          buildingCard("fence"),
          buildingCard("sign"),
          buildingCard("banner"),
          buildingCard("lamp"),
        ] as ManualCard[],
      },
      {
        id: "transporte",
        label: "Transporte",
        title: "Transporte: esteiras, drones e trem",
        cards: [
          toolCard("belt", "Esteira", "Arraste traçando o caminho, com curvas em arco: 1 item/s. Se a frente encher, o item desvia pelo ramo do lado.", "desde o início · 1 item/s"),
          toolCard("belt2", "Esteira nível 2", "Trilhos laranja: 2,5 itens/s. Arraste sobre esteiras antigas para melhorar.", "libera no nível 2 · 2,5 itens/s"),
          toolCard("belt3", "Esteira nível 3", "Estrutura de alumínio, trilhos ciano: 5 itens/s. Arraste sobre as antigas para melhorar.", `${unlockText("belt3")} · 5 itens/s`),
          toolCard("belt4", "Esteira nível 4", "A mais rápida, trilhos roxos com alumínio, borracha e tecido: 10 itens/s.", `${unlockText("belt4")} · 10 itens/s`),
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
          toolCard("robot", "Robô ajudante", "Leva combustível a geradores famintos e esvazia máquinas cheias para o baú mais próximo. O 2º libera no nível 3 e o 3º no nível 6 (nas Cavernas, no nível 5).", "desde o início · liga/desliga na aba Extra"),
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
        placeholder="Buscar: lava, caverna, petróleo, bateria…"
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
            Nenhum card com esse nome — tente “lava”, “esteira” ou “água”.
          </p>
        )}
      </div>
    </div>
  );
}
