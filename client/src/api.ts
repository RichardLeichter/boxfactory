// Versão pública: os saves moram no navegador do jogador (localStorage),
// com a mesma interface e semântica das ações do servidor no Muse —
// 6 slots de mundos, slot 1 é o save único original (a chave antiga
// "boxfactory-save-v1" continua sendo o slot 1, sem perder o mundo de
// quem já jogava), listSlots resume cada slot, load devolve
// state/updatedAt/name ou null, save grava o documento inteiro no slot,
// rename troca o nome, reset apaga só aquele slot e setCurrentSlot
// lembra qual mundo estava aberto. Escrita resiliente: se o
// localStorage falhar (modo privado, cota), o jogo continua em memória
// nesta sessão em vez de quebrar.

const LEGACY_KEY = "boxfactory-save-v1";
const LEGACY_UPDATED_KEY = "boxfactory-save-v1-updated-at";
const CURRENT_SLOT_KEY = "boxfactory-save-v1-current-slot";

function clampSlot(slot: number | undefined): number {
  return Math.min(6, Math.max(1, Math.trunc(slot ?? 1) || 1));
}
function stateKey(slot: number): string {
  return slot === 1 ? LEGACY_KEY : `boxfactory-save-v1-slot${slot}`;
}
function updatedKey(slot: number): string {
  return slot === 1 ? LEGACY_UPDATED_KEY : `boxfactory-save-v1-slot${slot}-updated-at`;
}
function nameKey(slot: number): string {
  return `boxfactory-save-v1-slot${slot}-name`;
}

interface SlotData {
  state: string | null;
  updatedAt: string | null;
  name: string | null;
}

const memory = new Map<string, string>();

function readKey(key: string): string | null {
  try {
    const value = window.localStorage.getItem(key);
    if (value !== null) return value;
  } catch {
    // localStorage indisponível: usa a cópia em memória.
  }
  return memory.get(key) ?? null;
}

function writeKey(key: string, value: string | null) {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Sem persistência neste navegador; a sessão continua em memória.
  }
}

function readSlot(slot: number): SlotData {
  return {
    state: readKey(stateKey(slot)),
    updatedAt: readKey(updatedKey(slot)),
    name: readKey(nameKey(slot)),
  };
}

export const api = {
  async listSlots(_args: Record<string, never>): Promise<{
    currentSlot: number;
    slots: Array<{
      slot: number;
      worldSeed: number;
      worldType?: "classic" | "cave" | "moon" | "beach" | "custom";
      creative: boolean;
      name: string | null;
      updatedAt: string;
      level: number;
      buildings: number;
      playSeconds: number;
    }>;
  }> {
    const currentSlot = clampSlot(Number(readKey(CURRENT_SLOT_KEY) ?? 1));
    const slots = [];
    for (let slot = 1; slot <= 6; slot++) {
      const data = readSlot(slot);
      if (data.state === null) continue;
      let worldSeed = 0;
      let worldType: "classic" | "cave" | "moon" | "beach" | "custom" | undefined;
      let creative = false;
      let level = 1;
      let buildings = 0;
      let playSeconds = 0;
      try {
        const parsed = JSON.parse(data.state) as {
          worldSeed?: unknown;
          worldType?: unknown;
          creative?: unknown;
          level?: unknown;
          buildings?: unknown;
          playSeconds?: unknown;
        };
        if (typeof parsed.worldSeed === "number" && parsed.worldSeed > 0)
          worldSeed = Math.floor(parsed.worldSeed);
        if (parsed.worldType === "classic" || parsed.worldType === "cave" || parsed.worldType === "moon" || parsed.worldType === "beach" || parsed.worldType === "custom") worldType = parsed.worldType;
        if (parsed.creative === true) creative = true;
        if (typeof parsed.level === "number") level = parsed.level;
        if (Array.isArray(parsed.buildings)) buildings = parsed.buildings.length;
        if (typeof parsed.playSeconds === "number") playSeconds = parsed.playSeconds;
      } catch {
        // um slot danificado ainda lista, com os campos padrão
      }
      slots.push({
        slot,
        worldSeed,
        worldType,
        creative,
        name: data.name,
        updatedAt: data.updatedAt ?? new Date(0).toISOString(),
        level,
        buildings,
        playSeconds,
      });
    }
    return { currentSlot, slots };
  },

  async setCurrentSlot(args: { slot: number }): Promise<{
    ok: boolean;
    currentSlot: number;
  }> {
    const slot = clampSlot(args.slot);
    writeKey(CURRENT_SLOT_KEY, String(slot));
    return { ok: true, currentSlot: slot };
  },

  async renameSlot(args: { slot: number; name: string }): Promise<{ ok: boolean }> {
    const slot = clampSlot(args.slot);
    if (readSlot(slot).state !== null) {
      writeKey(nameKey(slot), args.name.trim().slice(0, 40));
    }
    return { ok: true };
  },

  async loadGame(args: { slot?: number }): Promise<SlotData> {
    return readSlot(clampSlot(args.slot));
  },

  async saveGame(args: {
    state: string;
    slot?: number;
    name?: string;
  }): Promise<{ ok: boolean; updatedAt: string }> {
    const slot = clampSlot(args.slot);
    const now = new Date().toISOString();
    writeKey(stateKey(slot), args.state);
    writeKey(updatedKey(slot), now);
    if (args.name) writeKey(nameKey(slot), args.name.trim().slice(0, 40));
    return { ok: true, updatedAt: now };
  },

  async resetGame(args: { slot?: number }): Promise<{ ok: boolean }> {
    const slot = clampSlot(args.slot);
    writeKey(stateKey(slot), null);
    writeKey(updatedKey(slot), null);
    writeKey(nameKey(slot), null);
    return { ok: true };
  },
};
