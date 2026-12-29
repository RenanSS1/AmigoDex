import { isSupabaseConfigured, supabase } from './supabase';

export interface TowerRankingEntry {
  id: string;
  displayName: string;
  avatarUrl?: string;
  level: number;
  bestTowerFloor: number;
}

/**
 * Converte linhas brutas da RPC `get_tower_ranking()` em entradas tipadas,
 * mantendo apenas jogadores com `best_tower_floor > 0` ordenados por andar DESC.
 */
export function mapTowerRankingRows(rows: unknown): TowerRankingEntry[] {
  if (!Array.isArray(rows)) return [];
  const entries: TowerRankingEntry[] = [];

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const bestFloorRaw = Number(rec.best_tower_floor);
    const bestTowerFloor =
      Number.isFinite(bestFloorRaw) && bestFloorRaw > 0
        ? Math.floor(bestFloorRaw)
        : 0;
    if (!id || bestTowerFloor <= 0) continue;

    const rawName =
      typeof rec.display_name === 'string' ? rec.display_name.trim() : '';
    const avatarUrl =
      typeof rec.avatar_url === 'string' && rec.avatar_url.trim()
        ? rec.avatar_url.trim()
        : undefined;
    const levelRaw = Number(rec.level);
    const level =
      Number.isFinite(levelRaw) && levelRaw >= 1 ? Math.floor(levelRaw) : 1;

    entries.push({
      id,
      displayName: rawName || 'Desafiante',
      avatarUrl,
      level,
      bestTowerFloor,
    });
  }

  entries.sort((a, b) => {
    if (b.bestTowerFloor !== a.bestTowerFloor) {
      return b.bestTowerFloor - a.bestTowerFloor;
    }
    if (b.level !== a.level) {
      return b.level - a.level;
    }
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  return entries;
}

/**
 * Encontra a posição do jogador no ranking da Torre Infinita.
 */
export function findPlayerTowerRank(
  ranking: readonly TowerRankingEntry[],
  userId?: string,
  fallbackBestFloor = 0
): { rank: number | null; bestFloor: number } {
  const safeFallback =
    Number.isFinite(fallbackBestFloor) && fallbackBestFloor > 0
      ? Math.floor(fallbackBestFloor)
      : 0;

  if (!userId) {
    return { rank: null, bestFloor: safeFallback };
  }

  const idx = ranking.findIndex((entry) => entry.id === userId);
  if (idx === -1) {
    return { rank: null, bestFloor: safeFallback };
  }

  return {
    rank: idx + 1,
    bestFloor: Math.max(safeFallback, ranking[idx].bestTowerFloor),
  };
}

/**
 * Busca o ranking público da Torre Infinita via RPC `get_tower_ranking()`.
 */
export async function fetchTowerRanking(): Promise<TowerRankingEntry[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Falha ao verificar sessão autenticada: ${sessionErr.message}`);
  }
  if (!sessionData.session) return [];

  const { data, error } = await supabase.rpc('get_tower_ranking');
  if (error) {
    const codeSuffix = error.code ? ` (${error.code})` : '';
    throw new Error(`Erro ao carregar ranking da Torre${codeSuffix}: ${error.message}`);
  }

  return mapTowerRankingRows(data);
}

/**
 * Atualiza o recorde da Torre Infinita do jogador autenticado via RPC `record_tower_floor(floor_reached)`.
 * Só sobrescreve no banco quando `floor_reached > best_tower_floor`.
 */
export async function recordTowerFloor(floorReached: number): Promise<number> {
  const safeFloor =
    Number.isFinite(floorReached) && floorReached >= 1
      ? Math.floor(floorReached)
      : 0;
  if (safeFloor <= 0 || !isSupabaseConfigured || !supabase) return 0;

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Falha ao verificar sessão autenticada: ${sessionErr.message}`);
  }
  if (!sessionData.session) return 0;

  const { data, error } = await supabase.rpc('record_tower_floor', {
    floor_reached: safeFloor,
  });

  if (error) {
    const codeSuffix = error.code ? ` (${error.code})` : '';
    throw new Error(`Erro ao registrar andar da Torre${codeSuffix}: ${error.message}`);
  }

  const parsed = Number(data);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : safeFloor;
}
