import type { BattleMode, PlayerProfile } from './types';
import { isDraftStageId } from './draftMode';
import { isTowerStageId } from './towerMode';
import { isWeeklyMutatorStageId } from './weeklyMutator';

export const WEEKLY_COIN_PACK_COST = 100;
export const WEEKLY_COIN_PACK_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Local calendar day key (YYYY-MM-DD) so daily pack reset matches local midnight.
 */
export function getLocalDayKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function canClaimDailyPack(profile: PlayerProfile, now: Date = new Date()): boolean {
  return profile.lastDailyPackDate !== getLocalDayKey(now);
}

/**
 * Milliseconds remaining until next local midnight (00:00:00) for the next daily pack.
 */
export function getMsUntilNextDailyPack(now: Date = new Date()): number {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

export function formatCountdownHMS(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Weekly cap: at most 1 coin-bought extra pack per 7-day window.
 */
export function canBuyWeeklyCoinPack(profile: PlayerProfile, now: Date = new Date()): boolean {
  if (!profile.lastWeeklyCoinPackAt) return true;
  const lastMs = new Date(profile.lastWeeklyCoinPackAt).getTime();
  if (Number.isNaN(lastMs)) return true;
  return now.getTime() - lastMs >= WEEKLY_COIN_PACK_COOLDOWN_MS;
}

export function getMsUntilNextWeeklyPack(profile: PlayerProfile, now: Date = new Date()): number {
  if (!profile.lastWeeklyCoinPackAt) return 0;
  const lastMs = new Date(profile.lastWeeklyCoinPackAt).getTime();
  if (Number.isNaN(lastMs)) return 0;
  return Math.max(0, lastMs + WEEKLY_COIN_PACK_COOLDOWN_MS - now.getTime());
}

export function formatWeeklyCooldown(ms: number): string {
  const totalHours = Math.max(1, Math.ceil(ms / (60 * 60 * 1000)));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  return `${hours}h`;
}

export interface PveRewardResolution {
  isFirstClear: boolean;
  isTrainingReplay: boolean;
  gainedCoins: number;
  gainedXp: number;
  nextClearedPveIds: string[];
}

/**
 * Anti-farm & PvP rules:
 * - PvE / Raid / Creator Challenge award coins and XP ONLY on the player's first victory (First Clear).
 * - Replaying an already-cleared PvE grants 0 coins and 0 XP (Modo Treino).
 * - PvP always grants 0 coins and 0 XP (battle and victory tracking only).
 * - Defeats never award coins (prevents defeat-farming).
 */
export function resolvePveBattleRewards(
  profile: PlayerProfile,
  params: {
    mode: BattleMode;
    opponentId: string;
    won: boolean;
    rewardCoins: number;
    rewardXp: number;
  }
): PveRewardResolution {
  const clearedIds = Array.isArray(profile.clearedPveIds) ? profile.clearedPveIds : [];

  if (params.mode === 'pvp') {
    return {
      isFirstClear: false,
      isTrainingReplay: false,
      gainedCoins: 0,
      gainedXp: 0,
      nextClearedPveIds: clearedIds,
    };
  }

  if (
    isWeeklyMutatorStageId(params.opponentId) ||
    isTowerStageId(params.opponentId) ||
    isDraftStageId(params.opponentId)
  ) {
    return {
      isFirstClear: false,
      isTrainingReplay: false,
      gainedCoins: 0,
      gainedXp: 0,
      nextClearedPveIds: clearedIds,
    };
  }

  const alreadyCleared = clearedIds.includes(params.opponentId);

  if (!params.won) {
    return {
      isFirstClear: false,
      isTrainingReplay: alreadyCleared,
      gainedCoins: 0,
      gainedXp: 0,
      nextClearedPveIds: clearedIds,
    };
  }

  if (alreadyCleared) {
    return {
      isFirstClear: false,
      isTrainingReplay: true,
      gainedCoins: 0,
      gainedXp: 0,
      nextClearedPveIds: clearedIds,
    };
  }

  return {
    isFirstClear: true,
    isTrainingReplay: false,
    gainedCoins: params.rewardCoins,
    gainedXp: params.rewardXp,
    nextClearedPveIds: [...clearedIds, params.opponentId],
  };
}
