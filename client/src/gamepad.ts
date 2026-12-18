// Suporte a controle (Xbox e qualquer gamepad com mapeamento "standard"
// da Gamepad API — navegador do Xbox/Edge, PC e celular). Este módulo é
// só a lógica pura: índices dos botões, zona morta, direção do analógico,
// repetição suave do cursor e o conteúdo do manual das Configurações.
// Quem liga isso no jogo é o App.tsx, reusando o cursor do D-pad da tela.

/** Índices do mapeamento padrão (standard mapping) da Gamepad API. */
export const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  view: 8, // Select / View (⧉)
  menu: 9, // Start / Menu (☰)
  l3: 10, // clique do analógico esquerdo
  r3: 11, // clique do analógico direito
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** Zona morta do analógico: abaixo disso é descanso, acima reescala 0..1. */
export function applyDeadzone(value: number, deadzone = 0.22): number {
  const mag = Math.abs(value);
  if (mag <= deadzone) return 0;
  return (Math.sign(value) * (mag - deadzone)) / (1 - deadzone);
}

/**
 * Direção cardinal dominante do analógico (o eixo mais inclinado vence),
 * para o cursor andar célula a célula igual ao D-pad — inclusive traçando
 * esteira/cano/cabo sem diagonal. Null = analógico em repouso.
 */
export function stickDirection(
  x: number,
  y: number,
): { dx: number; dy: number; magnitude: number } | null {
  const ax = applyDeadzone(x);
  const ay = applyDeadzone(y);
  const magnitude = Math.min(1, Math.hypot(ax, ay));
  if (magnitude <= 0) return null;
  if (Math.abs(ax) >= Math.abs(ay)) return { dx: Math.sign(ax), dy: 0, magnitude };
  return { dx: 0, dy: Math.sign(ay), magnitude };
}

/**
 * Repetição suave de um passo segurado: o primeiro passo sai na hora,
 * depois espera um respiro e repete cada vez mais rápido quanto mais
 * inclinado o analógico (ou quanto mais tempo o D-pad fica segurado).
 */
export class RepeatGate {
  private key = "";
  private nextAt = 0;
  private heldSince = 0;

  /** true quando um passo deve acontecer agora. key identifica a direção. */
  due(key: string, now: number, magnitude = 1): boolean {
    if (!key) {
      this.key = "";
      return false;
    }
    if (key !== this.key) {
      this.key = key;
      this.heldSince = now;
      this.nextAt = now + 260; // respiro antes de repetir
      return true;
    }
    if (now < this.nextAt) return false;
    const held = now - this.heldSince;
    const accel = Math.min(1, held / 1400); // acelera segurando
    const drive = Math.max(magnitude, accel);
    const interval = 150 - 95 * drive; // 150ms → 55ms
    this.nextAt = now + interval;
    return true;
  }

  reset() {
    this.key = "";
    this.nextAt = 0;
  }
}

/** Botões que apertaram / soltaram entre duas leituras. */
export function buttonEdges(
  prev: boolean[],
  cur: boolean[],
): { pressed: number[]; released: number[] } {
  const pressed: number[] = [];
  const released: number[] = [];
  for (let i = 0; i < cur.length; i++) {
    if (cur[i] && !prev[i]) pressed.push(i);
    else if (!cur[i] && prev[i]) released.push(i);
  }
  return { pressed, released };
}

// ---- manual do controle (Configurações) ----

export type PadGlyph =
  | "a" | "b" | "x" | "y"
  | "lb" | "rb" | "lt" | "rt"
  | "ls" | "rs" | "dpad" | "view" | "menu" | "l3" | "r3";

export interface PadManualEntry {
  /** id do destaque ao vivo (botão apertado acende no manual) */
  id: PadGlyph;
  label: string;
  fn: string;
}

export interface PadManualGroup {
  title: string;
  entries: PadManualEntry[];
}

export const PAD_MANUAL: PadManualGroup[] = [
  {
    title: "Construir",
    entries: [
      { id: "ls", label: "Analógico esquerdo", fn: "Move o cursor célula a célula; sem ferramenta, passeia a câmera (o cursor acompanha o centro)" },
      { id: "dpad", label: "D-pad", fn: "Cursor célula a célula, igual ao D-pad da tela (segurar repete)" },
      { id: "a", label: "A", fn: "Colocar direto no cursor (sem confirmar). No Mover, levanta a construção e o A de novo confirma onde soltar. Começa e termina traçado de esteira, cano, cabo e trilho. Segurar sobre uma construção abre Mover / Girar / Deletar. No inventário criativo, A pega o item e a barra aparece embaixo: D-pad escolhe o slot e soltar o A (ou A de novo) coloca nele" },
      { id: "b", label: "B", fn: "Cancelar / voltar / fechar painel. No inventário criativo, B cancela o item carregado sem mudar a barra; sem carregar, fecha o inventário" },
      { id: "x", label: "X", fn: "Girar a construção ou o fantasma (a seta de saída)" },
    ],
  },
  {
    title: "Ferramentas e câmera",
    entries: [
      { id: "y", label: "Y", fn: "Trocar de aba de ferramentas (Máquinas → Energia → Transporte…). Com o menu minimizado, edita o slot rápido atual (no Criativo, abre o inventário). Com o inventário criativo aberto, troca de aba dele" },
      { id: "lb", label: "LB", fn: "Ferramenta anterior da aba. Com o menu minimizado, slot rápido anterior. No inventário criativo, aba anterior" },
      { id: "rb", label: "RB", fn: "Próxima ferramenta da aba. Com o menu minimizado, próximo slot rápido. No inventário criativo, próxima aba" },
      { id: "lt", label: "LT", fn: "Zoom para longe (segurar, suave)" },
      { id: "rt", label: "RT", fn: "Zoom para perto (segurar, suave)" },
      { id: "rs", label: "Analógico direito", fn: "Mover a câmera livremente" },
      { id: "l3", label: "Clique do analógico esq.", fn: "Desfazer a última edição (↩)" },
      { id: "r3", label: "Clique do analógico dir.", fn: "Maximizar o mapa escondendo a interface / restaurar" },
    ],
  },
  {
    title: "Menus",
    entries: [
      { id: "menu", label: "Menu (☰)", fn: "Abrir / fechar o menu do jogo" },
      { id: "view", label: "View (⧉)", fn: "Minimizar o menu de máquinas (vira a barra de slots rápidos: 8 no celular, 9 em telas maiores) / expandir de volta. No Criativo, abre e fecha o inventário criativo" },
      { id: "dpad", label: "D-pad + A nos menus", fn: "Navegar entre os botões e confirmar; B volta. No inventário criativo, o D-pad anda pela grade de itens e, carregando um item, escolhe o slot da barra" },
    ],
  },
];

/** Nome amigável do controle conectado (corta o sufixo técnico do navegador). */
export function padDisplayName(id: string): string {
  const clean = id.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (/xbox/i.test(clean)) return "Controle do Xbox";
  return clean || "Controle";
}
