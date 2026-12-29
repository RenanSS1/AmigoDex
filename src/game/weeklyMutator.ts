import { OPPONENT_PRESETS } from './cards';
import { createSeededRng } from './seededRng';
import type { OpponentPreset } from './types';

export type WeeklyMutatorId =
  | 'turbinado'
  | 'vida_curta'
  | 'guerra_fisica'
  | 'sem_provocar';

export interface WeeklyMutatorDefinition {
  id: WeeklyMutatorId;
  name: string;
  shortDesc: string;
  badgeLabel: string;
}

export interface WeeklyMutatorRules {
  startingHeroHp: number;
  extraStartingMana: number;
  fisicoEntryStatBonus: number;
  disableTauntAndAllowFreeAttack: boolean;
}

export interface WeeklyMutatorChallenge {
  weekKey: string;
  weekStartDateKey: string;
  stageId: string;
  seed: number;
  mutator: WeeklyMutatorDefinition;
  basePreset: OpponentPreset;
  battlePreset: OpponentPreset;
}

export interface WeeklyMutatorLocalRecord {
  weekKey: string;
  bestRounds: number;
  clearedAt: string;
  mutatorId: WeeklyMutatorId;
  basePresetId: string;
}

export const WEEKLY_MUTATOR_STAGE_PREFIX = 'weekly_mutator_';
export const WEEKLY_MUTATOR_STORAGE_KEY = 'amigodex_weekly_mutator_records_v1';
export const WEEKLY_MUTATOR_TIMEZONE = 'America/Sao_Paulo';

const DEFAULT_STARTING_HERO_HP = 20;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;

export const WEEKLY_MUTATORS: readonly WeeklyMutatorDefinition[] = [
  {
    id: 'turbinado',
    name: 'Turbinado',
    shortDesc: 'Ambos os lados começam com +1 Cristal de Poder extra no Turno 1.',
    badgeLabel: 'Turbinado',
  },
  {
    id: 'vida_curta',
    name: 'Vida Curta',
    shortDesc: 'Ambos os Heróis começam com 14 HP em vez de 20 HP.',
    badgeLabel: 'Vida Curta',
  },
  {
    id: 'guerra_fisica',
    name: 'Guerra Física',
    shortDesc: 'Todas as cartas do tipo Físico ganham +1/+1 ao entrar em campo.',
    badgeLabel: 'Guerra Física',
  },
  {
    id: 'sem_provocar',
    name: 'Sem Provocar',
    shortDesc:
      'Provocar fica desativado para ambos os lados (ataques livres no Herói ou em qualquer alvo).',
    badgeLabel: 'Sem Provocar',
  },
] as const;

const DEFAULT_MUTATOR_RULES: WeeklyMutatorRules = {
  startingHeroHp: DEFAULT_STARTING_HERO_HP,
  extraStartingMana: 0,
  fisicoEntryStatBonus: 0,
  disableTauntAndAllowFreeAttack: false,
};

export function isWeeklyMutatorStageId(stageId?: string | null): boolean {
  return Boolean(stageId && stageId.startsWith(WEEKLY_MUTATOR_STAGE_PREFIX));
}

export function getWeeklyMutatorStageId(weekKey: string): string {
  return `${WEEKLY_MUTATOR_STAGE_PREFIX}${weekKey}`;
}

export function getWeeklyMutatorById(
  id?: WeeklyMutatorId
): WeeklyMutatorDefinition | undefined {
  if (!id) return undefined;
  return WEEKLY_MUTATORS.find((m) => m.id === id);
}

export function getWeeklyMutatorRules(
  mutator?: WeeklyMutatorId
): WeeklyMutatorRules {
  switch (mutator) {
    case 'turbinado':
      return { ...DEFAULT_MUTATOR_RULES, extraStartingMana: 1 };
    case 'vida_curta':
      return { ...DEFAULT_MUTATOR_RULES, startingHeroHp: 14 };
    case 'guerra_fisica':
      return { ...DEFAULT_MUTATOR_RULES, fisicoEntryStatBonus: 1 };
    case 'sem_provocar':
      return { ...DEFAULT_MUTATOR_RULES, disableTauntAndAllowFreeAttack: true };
    default:
      return DEFAULT_MUTATOR_RULES;
  }
}

function getZonedDateParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: WEEKLY_MUTATOR_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(now);
    const get = (type: Intl.DateTimeFormatPartTypes): number => {
      const found = parts.find((p) => p.type === type)?.value;
      return found ? Number.parseInt(found, 10) : 0;
    };
    const rawHour = get('hour');
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: rawHour === 24 ? 0 : rawHour,
      minute: get('minute'),
      second: get('second'),
    };
  } catch {
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
    };
  }
}

function formatDateKeyUtc(utcDate: Date): string {
  const year = utcDate.getUTCFullYear();
  const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calcula a chave ISO da semana (`YYYY-WXX`), a data da segunda-feira (`YYYY-MM-DD`)
 * e o tempo restante até a próxima segunda-feira 00:00 em `America/Sao_Paulo`.
 */
export function getWeeklyMutatorWeekInfo(now: Date = new Date()): {
  weekKey: string;
  weekStartDateKey: string;
  msUntilNextRotation: number;
} {
  const { year, month, day, hour, minute, second } = getZonedDateParts(now);
  const currentDayUtc = new Date(Date.UTC(year, month - 1, day));
  const dow = currentDayUtc.getUTCDay();
  const daysSinceMonday = (dow + 6) % 7;

  const mondayUtc = new Date(Date.UTC(year, month - 1, day - daysSinceMonday));
  const weekStartDateKey = formatDateKeyUtc(mondayUtc);

  // ISO week number: Thursday of the current Monday-based week determines ISO year.
  const thursdayUtc = new Date(
    Date.UTC(
      mondayUtc.getUTCFullYear(),
      mondayUtc.getUTCMonth(),
      mondayUtc.getUTCDate() + 3
    )
  );
  const isoYear = thursdayUtc.getUTCFullYear();
  const jan4Utc = new Date(Date.UTC(isoYear, 0, 4));
  const jan4DaysSinceMonday = (jan4Utc.getUTCDay() + 6) % 7;
  const week1MondayMs = Date.UTC(isoYear, 0, 4 - jan4DaysSinceMonday);
  const weekNum =
    Math.floor((mondayUtc.getTime() - week1MondayMs) / (7 * MS_PER_DAY)) + 1;
  const weekKey = `${isoYear}-W${String(weekNum).padStart(2, '0')}`;

  const nextMondayMs = Date.UTC(year, month - 1, day + (7 - daysSinceMonday), 0, 0, 0);
  const currentZonedMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const msUntilNextRotation = Math.max(0, nextMondayMs - currentZonedMs);

  return {
    weekKey,
    weekStartDateKey,
    msUntilNextRotation,
  };
}

/**
 * Hash FNV-1a de 32 bits determinístico para derivar a seed da semana.
 */
export function hashSeedString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

/**
 * Evita combinações injustas/quebradas com o chefe mais extremo.
 */
export function isWeeklyMutatorPairAllowed(
  presetId: string,
  mutatorId: WeeklyMutatorId
): boolean {
  if (
    presetId === 'creator_challenge' &&
    (mutatorId === 'vida_curta' || mutatorId === 'turbinado')
  ) {
    return false;
  }
  return true;
}

export function getWeeklyMutatorChallenge(
  now: Date = new Date(),
  presets: readonly OpponentPreset[] = OPPONENT_PRESETS
): WeeklyMutatorChallenge {
  const weekInfo = getWeeklyMutatorWeekInfo(now);
  const seed = hashSeedString(`amigodex:weekly_mutator:${weekInfo.weekKey}`);
  const rng = createSeededRng(seed);

  const mutatorIdx = Math.floor(rng() * WEEKLY_MUTATORS.length) % WEEKLY_MUTATORS.length;
  const mutator = WEEKLY_MUTATORS[mutatorIdx];

  const allowedPresets = presets.filter((p) =>
    isWeeklyMutatorPairAllowed(p.id, mutator.id)
  );
  const pool = allowedPresets.length > 0 ? allowedPresets : presets;
  const presetIdx = Math.floor(rng() * pool.length) % pool.length;
  const basePreset = pool[presetIdx];

  const stageId = getWeeklyMutatorStageId(weekInfo.weekKey);
  const battlePreset: OpponentPreset = {
    id: stageId,
    name: basePreset.name,
    subtitle: `Mutador da Semana · ${mutator.name}`,
    mode: 'pve',
    difficultyLabel: basePreset.difficultyLabel,
    rewardCoins: 0,
    rewardXp: 0,
    team: basePreset.team,
    description: mutator.shortDesc,
  };

  return {
    weekKey: weekInfo.weekKey,
    weekStartDateKey: weekInfo.weekStartDateKey,
    stageId,
    seed,
    mutator,
    basePreset,
    battlePreset,
  };
}

export function formatWeeklyMutatorCountdown(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (safeMs >= MS_PER_DAY) {
    const days = Math.floor(safeMs / MS_PER_DAY);
    const hours = Math.floor((safeMs % MS_PER_DAY) / MS_PER_HOUR);
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (safeMs >= MS_PER_HOUR) {
    const hours = Math.floor(safeMs / MS_PER_HOUR);
    const minutes = Math.floor((safeMs % MS_PER_HOUR) / MS_PER_MINUTE);
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (safeMs >= MS_PER_MINUTE) {
    const minutes = Math.floor(safeMs / MS_PER_MINUTE);
    return `${minutes}m`;
  }
  return 'menos de 1m';
}

function getRecordStorageKey(userId: string, weekKey: string): string {
  const safeUser = userId.trim() || 'local';
  return `${safeUser}:${weekKey}`;
}

function readLocalRecordMap(): Record<string, WeeklyMutatorLocalRecord> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(WEEKLY_MUTATOR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, WeeklyMutatorLocalRecord>;
  } catch {
    return {};
  }
}

export function loadLocalWeeklyMutatorRecord(
  userId: string,
  weekKey: string
): WeeklyMutatorLocalRecord | null {
  const map = readLocalRecordMap();
  const entry = map[getRecordStorageKey(userId, weekKey)];
  if (!entry || typeof entry !== 'object') return null;
  if (
    typeof entry.weekKey !== 'string' ||
    !Number.isFinite(entry.bestRounds) ||
    entry.bestRounds < 1
  ) {
    return null;
  }
  return {
    ...entry,
    bestRounds: Math.floor(entry.bestRounds),
  };
}

export function saveLocalWeeklyMutatorRecord(
  userId: string,
  record: WeeklyMutatorLocalRecord
): WeeklyMutatorLocalRecord {
  const safeRounds =
    Number.isFinite(record.bestRounds) && record.bestRounds >= 1
      ? Math.floor(record.bestRounds)
      : 1;
  const key = getRecordStorageKey(userId, record.weekKey);
  const map = readLocalRecordMap();
  const existing = map[key];

  const merged: WeeklyMutatorLocalRecord =
    existing && Number.isFinite(existing.bestRounds) && existing.bestRounds >= 1
      ? {
          weekKey: record.weekKey,
          bestRounds: Math.min(Math.floor(existing.bestRounds), safeRounds),
          clearedAt:
            typeof existing.clearedAt === 'string' && existing.clearedAt
              ? existing.clearedAt
              : record.clearedAt,
          mutatorId: record.mutatorId,
          basePresetId: record.basePresetId,
        }
      : {
          ...record,
          bestRounds: safeRounds,
        };

  map[key] = merged;

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(WEEKLY_MUTATOR_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }

  return merged;
}

export function clearLocalWeeklyMutatorRecords(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(WEEKLY_MUTATOR_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
