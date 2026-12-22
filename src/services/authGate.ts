import { isValidRoomCode, normalizeRoomCode } from '../game/seededRng';
import {
  PVP_PENDING_INVITE_STORAGE_KEY,
  clearPendingPvpInviteCode,
  loadPendingPvpInviteCode,
  savePendingPvpInviteCode,
} from './pvp';
import type { PersistedAppState } from './repository';

export type AuthGateStatus =
  | 'checking'
  | 'unauthenticated'
  | 'syncing'
  | 'sync_error'
  | 'ready';

export interface HydrationResultLike {
  state: PersistedAppState;
  email?: string;
  skippedDueToPendingSync?: boolean;
  error?: string;
}

export interface HydrationOutcome {
  nextStatus: AuthGateStatus;
  errorMessage: string | null;
  shouldApplyState: boolean;
  email?: string;
}

export type PostSyncDestination = 'starter_picker' | 'arena_pvp' | 'app';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Traduz mensagens técnicas de rede/Supabase em texto amigável para o jogador.
 */
export function formatFriendlySyncError(rawError?: string): string {
  const trimmed = (rawError ?? '').trim();
  if (!trimmed) {
    return 'Não foi possível conectar ao servidor para carregar sua coleção. Verifique sua conexão e tente novamente.';
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch')
  ) {
    return 'Sem conexão com o servidor do AmigoDex. Verifique sua internet ou tente novamente em instantes.';
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('504')) {
    return 'O servidor demorou para responder. Tente sincronizar novamente em alguns segundos.';
  }
  if (lower.includes('503') || lower.includes('502') || lower.includes('paused') || lower.includes('unavailable')) {
    return 'O servidor está temporariamente indisponível. Tente novamente em instantes.';
  }
  return `Não foi possível sincronizar sua coleção agora (${trimmed}). Tente novamente.`;
}

/**
 * Decide o próximo estado do gate obrigatório a partir do retorno de `hydrateFromSupabaseIfSignedIn`.
 * Nunca libera o jogo sem sessão válida + sincronização bem-sucedida.
 */
export function resolveHydrationOutcome(
  res: HydrationResultLike,
  wasAlreadyReady: boolean
): HydrationOutcome {
  if (res.error) {
    return {
      nextStatus: 'sync_error',
      errorMessage: formatFriendlySyncError(res.error),
      shouldApplyState: false,
      email: res.email,
    };
  }

  if (res.skippedDueToPendingSync) {
    if (wasAlreadyReady && res.email) {
      return {
        nextStatus: 'ready',
        errorMessage: null,
        shouldApplyState: false,
        email: res.email,
      };
    }
    return {
      nextStatus: 'sync_error',
      errorMessage:
        'Uma sincronização anterior ainda está em andamento. Clique em "Tentar novamente" em instantes.',
      shouldApplyState: false,
      email: res.email,
    };
  }

  if (!res.email) {
    return {
      nextStatus: 'unauthenticated',
      errorMessage: null,
      shouldApplyState: false,
    };
  }

  return {
    nextStatus: 'ready',
    errorMessage: null,
    shouldApplyState: true,
    email: res.email,
  };
}

/**
 * Extrai e normaliza `?sala=CODIGO` da query string.
 */
export function extractValidRoomCodeFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawSala = params.get('sala');
  if (!rawSala) return null;
  const normalized = normalizeRoomCode(rawSala);
  return isValidRoomCode(normalized) ? normalized : null;
}

/**
 * Captura `?sala=CODIGO` na carga inicial (antes de qualquer redirect OAuth) e persiste no sessionStorage.
 * Se a URL não trouxer `?sala=`, restaura eventual código salvo previamente no sessionStorage.
 */
export function capturePendingRoomFromUrl(
  search: string,
  storage?: StorageLike | null
): string | null {
  const fromUrl = extractValidRoomCodeFromSearch(search);
  if (fromUrl) {
    if (storage) {
      try {
        storage.setItem(PVP_PENDING_INVITE_STORAGE_KEY, fromUrl);
      } catch {
        // Ignore storage errors
      }
    } else {
      savePendingPvpInviteCode(fromUrl);
    }
    return fromUrl;
  }

  if (storage) {
    try {
      const raw = storage.getItem(PVP_PENDING_INVITE_STORAGE_KEY);
      if (!raw) return null;
      const normalized = normalizeRoomCode(raw);
      return isValidRoomCode(normalized) ? normalized : null;
    } catch {
      return null;
    }
  }

  return loadPendingPvpInviteCode();
}

/**
 * Consome o código de sala pendente no sessionStorage após login + sync concluírem,
 * removendo a chave para evitar reaberturas indesejadas em recarregamentos futuros.
 */
export function consumePendingRoomCode(
  fallbackCode: string | null,
  storage?: StorageLike | null
): string | null {
  let code: string | null = null;
  if (storage) {
    try {
      const raw = storage.getItem(PVP_PENDING_INVITE_STORAGE_KEY);
      if (raw) {
        const normalized = normalizeRoomCode(raw);
        if (isValidRoomCode(normalized)) {
          code = normalized;
        }
      }
      storage.removeItem(PVP_PENDING_INVITE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  } else {
    code = loadPendingPvpInviteCode();
    clearPendingPvpInviteCode();
  }

  if (code) return code;
  if (fallbackCode) {
    const normalized = normalizeRoomCode(fallbackCode);
    return isValidRoomCode(normalized) ? normalized : null;
  }
  return null;
}

/**
 * Define o destino imediatamente após login + sincronização bem-sucedida.
 */
export function resolvePostSyncDestination(
  hasChosenStarter: boolean,
  pendingRoomCode: string | null
): PostSyncDestination {
  if (!hasChosenStarter) return 'starter_picker';
  if (pendingRoomCode && isValidRoomCode(normalizeRoomCode(pendingRoomCode))) {
    return 'arena_pvp';
  }
  return 'app';
}
