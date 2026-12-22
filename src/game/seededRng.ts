/**
 * PRNG determinístico (mulberry32) e gerador de código curto para salas PvP.
 * Totalmente compatível com os parâmetros `rng?: () => number` de `arenaEngine.ts`.
 */

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

const MAX_POSTGRES_INT32 = 0x7fffffff; // 2147483647

/**
 * Cria um gerador pseudo-aleatório determinístico (mulberry32) que produz
 * números em [0, 1) idênticos em ambos os clientes para a mesma seed.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gera uma seed inteira positiva compatível com `integer` do Postgres (1..2147483647).
 */
export function generateMatchSeed(rng?: () => number): number {
  if (rng) {
    const val = Math.floor(rng() * (MAX_POSTGRES_INT32 - 1)) + 1;
    return Math.min(MAX_POSTGRES_INT32, Math.max(1, val));
  }

  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    const masked = buf[0] & MAX_POSTGRES_INT32;
    return masked === 0 ? 1 : masked;
  }

  return Math.floor(Math.random() * (MAX_POSTGRES_INT32 - 1)) + 1;
}

/**
 * Normaliza um código digitado pelo usuário (maiúsculas, sem espaços/símbolos).
 */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Valida se o código tem exatamente 6 caracteres pertencentes ao alfabeto sem ambiguidade.
 */
export function isValidRoomCode(code: string): boolean {
  if (code.length !== ROOM_CODE_LENGTH) return false;
  for (let i = 0; i < code.length; i += 1) {
    if (!ROOM_CODE_ALPHABET.includes(code[i])) return false;
  }
  return true;
}

/**
 * Gera um código curto de 6 caracteres maiúsculos sem 0/O/1/I.
 */
export function generateRoomCode(rng?: () => number): string {
  const alphabetLen = ROOM_CODE_ALPHABET.length; // 32 (divisor exato de 256)
  let code = '';

  if (rng) {
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      const idx = Math.floor(rng() * alphabetLen) % alphabetLen;
      code += ROOM_CODE_ALPHABET[idx];
    }
    return code;
  }

  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(ROOM_CODE_LENGTH);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      code += ROOM_CODE_ALPHABET[bytes[i] % alphabetLen];
    }
    return code;
  }

  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = Math.floor(Math.random() * alphabetLen);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}
