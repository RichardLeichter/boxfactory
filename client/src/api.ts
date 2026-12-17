// Versão pública: o save mora no navegador do jogador (localStorage),
// com a mesma interface e semântica das ações do servidor no Muse —
// um único slot com o mundo inteiro em JSON, load devolve state|null,
// save grava o documento inteiro, reset apaga o slot. Escrita resiliente:
// se o localStorage falhar (modo privado, cota), o jogo continua em
// memória nesta sessão em vez de quebrar.

const SAVE_KEY = "boxfactory-save-v1";
const UPDATED_KEY = "boxfactory-save-v1-updated-at";

let memoryState: string | null = null;
let memoryUpdatedAt: string | null = null;

function readStored(): { state: string | null; updatedAt: string | null } {
  try {
    const state = window.localStorage.getItem(SAVE_KEY);
    if (state !== null) {
      return { state, updatedAt: window.localStorage.getItem(UPDATED_KEY) };
    }
  } catch {
    // localStorage indisponível: usa a cópia em memória.
  }
  return { state: memoryState, updatedAt: memoryUpdatedAt };
}

export const api = {
  async loadGame(_args: Record<string, never>): Promise<{
    state: string | null;
    updatedAt: string | null;
  }> {
    return readStored();
  },

  async saveGame(args: { state: string }): Promise<{
    ok: boolean;
    updatedAt: string;
  }> {
    const now = new Date().toISOString();
    memoryState = args.state;
    memoryUpdatedAt = now;
    try {
      window.localStorage.setItem(SAVE_KEY, args.state);
      window.localStorage.setItem(UPDATED_KEY, now);
    } catch {
      // Sem persistência neste navegador; a sessão continua em memória.
    }
    return { ok: true, updatedAt: now };
  },

  async resetGame(_args: Record<string, never>): Promise<{ ok: boolean }> {
    memoryState = null;
    memoryUpdatedAt = null;
    try {
      window.localStorage.removeItem(SAVE_KEY);
      window.localStorage.removeItem(UPDATED_KEY);
    } catch {
      // Nada a apagar fora da memória.
    }
    return { ok: true };
  },
};
