import { isWeeklyMutatorStageId } from '../game/weeklyMutator';
import { isSupabaseConfigured, supabase } from './supabase';

export interface PveStageClearEntry {
  stageId: string;
  userId: string;
  displayName: string;
  rounds: number;
  clearedAt: string;
}

export interface PveStageClearSummary {
  stageId: string;
  totalClears: number;
  firstClear: PveStageClearEntry | null;
  clears: PveStageClearEntry[];
}

export function normalizePveRounds(rounds: number): number {
  return Number.isFinite(rounds) && rounds >= 1 ? Math.floor(rounds) : 1;
}

export function formatPveClearCountLabel(count: number): string {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  return safeCount === 1 ? '1 clear' : `${safeCount} clears`;
}

export function formatPveRoundsCompact(rounds: number): string {
  return `${normalizePveRounds(rounds)}r`;
}

export function formatPveRoundsLabel(rounds: number): string {
  const safeRounds = normalizePveRounds(rounds);
  return safeRounds === 1 ? '1 round' : `${safeRounds} rounds`;
}

function compareClearChronologically(a: PveStageClearEntry, b: PveStageClearEntry): number {
  const timeA = Date.parse(a.clearedAt);
  const timeB = Date.parse(b.clearedAt);
  const validA = Number.isFinite(timeA);
  const validB = Number.isFinite(timeB);

  if (validA && validB && timeA !== timeB) {
    return timeA - timeB;
  }
  if (a.clearedAt !== b.clearedAt) {
    return a.clearedAt.localeCompare(b.clearedAt);
  }
  return a.userId.localeCompare(b.userId);
}

function compareClearByFewestRounds(a: PveStageClearEntry, b: PveStageClearEntry): number {
  if (a.rounds !== b.rounds) {
    return a.rounds - b.rounds;
  }
  return compareClearChronologically(a, b);
}

function getStageClearComparator(
  stageId: string
): (a: PveStageClearEntry, b: PveStageClearEntry) => number {
  return isWeeklyMutatorStageId(stageId)
    ? compareClearByFewestRounds
    : compareClearChronologically;
}

/**
 * Converte linhas brutas da RPC `get_pve_stage_clears_summary()` em entries tipadas e sanitizadas.
 */
export function mapPveStageClearRows(rows: unknown): PveStageClearEntry[] {
  if (!Array.isArray(rows)) return [];
  const entries: PveStageClearEntry[] = [];

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const stageId = typeof rec.stage_id === 'string' ? rec.stage_id.trim() : '';
    const userId = typeof rec.user_id === 'string' ? rec.user_id.trim() : '';
    const clearedAt = typeof rec.cleared_at === 'string' ? rec.cleared_at.trim() : '';
    if (!stageId || !userId || !clearedAt) continue;

    const rawName = typeof rec.display_name === 'string' ? rec.display_name.trim() : '';
    const displayName = rawName || 'Desafiante';
    const roundsRaw = Number(rec.rounds);

    entries.push({
      stageId,
      userId,
      displayName,
      rounds: normalizePveRounds(roundsRaw),
      clearedAt,
    });
  }

  return entries;
}

/**
 * Agrupa clears por fase deduplicando por usuário (mantém o clearedAt mais antigo
 * e o menor número de rounds). Fases do Mutador da Semana ordenam por menos rounds
 * (desempate por clearedAt ASC); demais fases ordenam cronologicamente por clearedAt ASC.
 */
export function groupPveStageClearsByStage(
  entries: readonly PveStageClearEntry[]
): Record<string, PveStageClearSummary> {
  const byStage = new Map<string, Map<string, PveStageClearEntry>>();

  for (const rawEntry of entries) {
    const stageId = rawEntry.stageId.trim();
    const userId = rawEntry.userId.trim();
    const clearedAt = rawEntry.clearedAt.trim();
    if (!stageId || !userId || !clearedAt) continue;

    const entry: PveStageClearEntry = {
      stageId,
      userId,
      displayName: rawEntry.displayName.trim() || 'Desafiante',
      rounds: normalizePveRounds(rawEntry.rounds),
      clearedAt,
    };

    let stageMap = byStage.get(stageId);
    if (!stageMap) {
      stageMap = new Map<string, PveStageClearEntry>();
      byStage.set(stageId, stageMap);
    }

    const existing = stageMap.get(userId);
    if (!existing) {
      stageMap.set(userId, entry);
      continue;
    }

    const isEarlier = compareClearChronologically(entry, existing) < 0;
    stageMap.set(userId, {
      stageId,
      userId,
      displayName:
        entry.displayName !== 'Desafiante' ? entry.displayName : existing.displayName,
      rounds: Math.min(existing.rounds, entry.rounds),
      clearedAt: isEarlier ? entry.clearedAt : existing.clearedAt,
    });
  }

  const summaries: Record<string, PveStageClearSummary> = {};
  for (const [stageId, stageMap] of byStage.entries()) {
    const clears = Array.from(stageMap.values()).sort(getStageClearComparator(stageId));
    summaries[stageId] = {
      stageId,
      totalClears: clears.length,
      firstClear: clears[0] ?? null,
      clears,
    };
  }

  return summaries;
}

/**
 * Atualiza de forma imutável o resumo local de clears (atualização otimista).
 * Preserva o `clearedAt` original se o usuário já concluiu a fase e mantém o menor `rounds`.
 */
export function mergeLocalPveStageClear(
  summaries: Record<string, PveStageClearSummary>,
  entry: PveStageClearEntry
): Record<string, PveStageClearSummary> {
  const stageId = entry.stageId.trim();
  const userId = entry.userId.trim();
  const clearedAt = entry.clearedAt.trim();
  if (!stageId || !userId || !clearedAt) return summaries;

  const existingSummary = summaries[stageId];
  const existingClears = existingSummary?.clears ?? [];
  const nextEntry: PveStageClearEntry = {
    stageId,
    userId,
    displayName: entry.displayName.trim() || 'Desafiante',
    rounds: normalizePveRounds(entry.rounds),
    clearedAt,
  };

  const existingIdx = existingClears.findIndex((item) => item.userId === userId);
  const nextClears =
    existingIdx === -1
      ? [...existingClears, nextEntry]
      : existingClears.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                displayName:
                  nextEntry.displayName !== 'Desafiante'
                    ? nextEntry.displayName
                    : item.displayName,
                rounds: Math.min(item.rounds, nextEntry.rounds),
                clearedAt: item.clearedAt,
              }
            : item
        );

  nextClears.sort(getStageClearComparator(stageId));

  return {
    ...summaries,
    [stageId]: {
      stageId,
      totalClears: nextClears.length,
      firstClear: nextClears[0] ?? null,
      clears: nextClears,
    },
  };
}

/**
 * Registra ou atualiza o clear do usuário autenticado via RPC `record_pve_stage_clear`.
 * Preserva o `cleared_at` do primeiro clear e mantém o menor número de rounds.
 */
export async function recordPveStageClear(stageId: string, rounds: number): Promise<void> {
  const cleanStageId = stageId.trim();
  const safeRounds = normalizePveRounds(rounds);
  if (!cleanStageId || !isSupabaseConfigured || !supabase) return;

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Falha ao verificar sessão autenticada: ${sessionErr.message}`);
  }
  if (!sessionData.session) return;

  const { error } = await supabase.rpc('record_pve_stage_clear', {
    p_stage_id: cleanStageId,
    p_rounds: safeRounds,
  });

  if (error) {
    const codeSuffix = error.code ? ` (${error.code})` : '';
    throw new Error(`Erro ao registrar clear PvE${codeSuffix}: ${error.message}`);
  }
}

/**
 * Busca o resumo público coletivo de clears por fase via RPC `get_pve_stage_clears_summary`.
 */
export async function fetchPveStageClearsSummary(): Promise<Record<string, PveStageClearSummary>> {
  if (!isSupabaseConfigured || !supabase) return {};

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Falha ao verificar sessão autenticada: ${sessionErr.message}`);
  }
  if (!sessionData.session) return {};

  const { data, error } = await supabase.rpc('get_pve_stage_clears_summary');
  if (error) {
    const codeSuffix = error.code ? ` (${error.code})` : '';
    throw new Error(`Erro ao carregar clears PvE${codeSuffix}: ${error.message}`);
  }

  return groupPveStageClearsByStage(mapPveStageClearRows(data));
}
