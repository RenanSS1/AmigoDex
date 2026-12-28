import { CREATOR_CARD_ID } from './cards';
import { getLocalDayKey } from './economy';
import type { BattleMode, CardDefinition } from './types';

export const DAILY_MISSION_REWARD = 10;
export const DAILY_MISSION_TARGET = 1;
export const WEEKLY_MISSION_REWARD = 40;
export const WEEKLY_MISSION_TARGET = 3;
export const WEEKLY_MISSION_COIN_CAP = 110;

export const DAILY_SHOP_SLOT_COUNT = 4;
export const DAILY_SHOP_PURCHASE_LIMIT = 1;

export const DAILY_SHOP_REROLL_LIMIT = 2;
export const DAILY_SHOP_SECOND_REROLL_COST = 15;
export const DAILY_SHOP_REROLL_COSTS: readonly [number, number] = [0, DAILY_SHOP_SECOND_REROLL_COST];

export const SHOP_PRICE_BY_COST: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 30,
  2: 50,
  3: 80,
  4: 120,
  5: 160,
};

export const SHOP_WEIGHT_BY_COST: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 35,
  2: 30,
  3: 20,
  4: 10,
  5: 5,
};

export const LOCAL_SHOP_MISSIONS_STORAGE_KEY = 'amigodex_shop_missions_v1';

export type MissionType = 'daily' | 'weekly';

export interface MissionItemState {
  type: MissionType;
  periodKey: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
  claimed: boolean;
}

export interface DailyShopOffer {
  slotIndex: number;
  cardId: string;
  priceCoins: number;
  purchased: boolean;
  purchasedAt?: string | null;
}

export interface ShopAndMissionsState {
  dayKey: string;
  weekKey: string;
  dailyPurchasesUsed: number;
  dailyPurchasesLimit: number;
  weeklyMissionCoinsEarned: number;
  weeklyMissionCoinsCap: number;
  dailyRerollsUsed: number;
  dailyRerollsLimit: number;
  offers: DailyShopOffer[];
  missions: {
    daily: MissionItemState;
    weekly: MissionItemState;
  };
}

export type ShopOfferPurchaseStatus =
  | 'available'
  | 'purchased'
  | 'daily_limit'
  | 'insufficient_coins';

export type ShopRerollStatus =
  | 'free'
  | 'paid_available'
  | 'insufficient_coins'
  | 'limit_reached';

export type DevShopResetMode = 'all' | 'purchase' | 'rerolls' | 'showcase';

export interface LocalShopMissionsLedger {
  dayKey: string;
  weekKey: string;
  offers: DailyShopOffer[];
  dailyRerollsUsed: number;
  dailyPurchasesUsed: number;
  dailyPvePlayed: number;
  weeklyWins: number;
  dailyClaimedDate: string | null;
  weeklyClaimedWeekKey: string | null;
  weeklyMissionCoinsEarned: number;
}

export function getShopCostBucket(cost: number): 1 | 2 | 3 | 4 | 5 {
  const safeCost = Number.isFinite(cost) ? Math.floor(cost) : 1;
  if (safeCost <= 1) return 1;
  if (safeCost === 2) return 2;
  if (safeCost === 3) return 3;
  if (safeCost === 4) return 4;
  return 5;
}

export function getShopCardPrice(cost: number): number {
  return SHOP_PRICE_BY_COST[getShopCostBucket(cost)];
}

export function getShopBucketWeight(cost: number): number {
  return SHOP_WEIGHT_BY_COST[getShopCostBucket(cost)];
}

/**
 * Exclui cartas exclusivas/promo, míticas, pityOnly (ex.: Amizade) e a Carta do Criador.
 */
export function isCardEligibleForShop(card: CardDefinition): boolean {
  if (!card) return false;
  if (card.id === CREATOR_CARD_ID) return false;
  if (card.isPromo) return false;
  if (card.rarity === 'mitica') return false;
  if (card.pityOnly) return false;
  return true;
}

export function getShopEligiblePool(catalog: CardDefinition[]): CardDefinition[] {
  return catalog.filter(isCardEligibleForShop);
}

/**
 * Chave YYYY-MM-DD da segunda-feira correspondente à semana local de `now`.
 */
export function getMondayWeekKey(now: Date = new Date()): string {
  const diffToMonday = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
  return getLocalDayKey(monday);
}

/**
 * Sorteia até 4 cartas distintas ponderadas pelo bucket de Custo (35/30/20/10/5).
 * Nunca repete o mesmo ID na vitrine.
 */
export function generateDailyShopOffers(
  catalog: CardDefinition[],
  rng: () => number = Math.random,
  slotCount: number = DAILY_SHOP_SLOT_COUNT
): DailyShopOffer[] {
  const pool = getShopEligiblePool(catalog);
  const selectedIds = new Set<string>();
  const offers: DailyShopOffer[] = [];

  for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
    const remaining = pool.filter((card) => !selectedIds.has(card.id));
    if (remaining.length === 0) break;

    // Agrupa por bucket de custo disponível e pondera conforme SHOP_WEIGHT_BY_COST
    const buckets = new Map<1 | 2 | 3 | 4 | 5, CardDefinition[]>();
    for (const card of remaining) {
      const bucket = getShopCostBucket(card.cost);
      const list = buckets.get(bucket);
      if (list) {
        list.push(card);
      } else {
        buckets.set(bucket, [card]);
      }
    }

    const orderedBuckets = Array.from(buckets.keys()).sort((a, b) => a - b);
    const totalWeight = orderedBuckets.reduce((sum, b) => sum + SHOP_WEIGHT_BY_COST[b], 0);
    let roll = rng() * totalWeight;
    let chosenBucket = orderedBuckets[orderedBuckets.length - 1];

    for (const b of orderedBuckets) {
      roll -= SHOP_WEIGHT_BY_COST[b];
      if (roll <= 0) {
        chosenBucket = b;
        break;
      }
    }

    const bucketCards = buckets.get(chosenBucket) ?? remaining;
    const pickIdx = Math.min(
      bucketCards.length - 1,
      Math.max(0, Math.floor(rng() * bucketCards.length))
    );
    const picked = bucketCards[pickIdx];

    selectedIds.add(picked.id);
    offers.push({
      slotIndex,
      cardId: picked.id,
      priceCoins: getShopCardPrice(picked.cost),
      purchased: false,
      purchasedAt: null,
    });
  }

  return offers;
}

export function getClaimableMissionCount(
  state: ShopAndMissionsState | null | undefined
): number {
  if (!state) return 0;
  let count = 0;
  if (state.missions.daily.completed && !state.missions.daily.claimed) count += 1;
  if (state.missions.weekly.completed && !state.missions.weekly.claimed) count += 1;
  return count;
}

export function hasClaimableMission(
  state: ShopAndMissionsState | null | undefined
): boolean {
  return getClaimableMissionCount(state) > 0;
}

export function getShopOfferPurchaseStatus(params: {
  offer: DailyShopOffer;
  coins: number;
  dailyPurchasesUsed: number;
  dailyPurchasesLimit?: number;
}): ShopOfferPurchaseStatus {
  const limit = params.dailyPurchasesLimit ?? DAILY_SHOP_PURCHASE_LIMIT;
  if (params.offer.purchased) return 'purchased';
  if (params.dailyPurchasesUsed >= limit) return 'daily_limit';
  if (params.coins < params.offer.priceCoins) return 'insufficient_coins';
  return 'available';
}

export function getDailyShopRerollCost(
  dailyRerollsUsed: number,
  dailyRerollsLimit: number = DAILY_SHOP_REROLL_LIMIT
): number | null {
  const safeLimit = Math.max(1, Math.floor(dailyRerollsLimit));
  const safeUsed = Number.isFinite(dailyRerollsUsed) ? Math.max(0, Math.floor(dailyRerollsUsed)) : 0;
  if (safeUsed >= safeLimit) return null;
  if (safeUsed === 0) return DAILY_SHOP_REROLL_COSTS[0];
  return DAILY_SHOP_REROLL_COSTS[1];
}

export function getShopRerollStatus(params: {
  dailyRerollsUsed: number;
  coins: number;
  dailyRerollsLimit?: number;
}): ShopRerollStatus {
  const cost = getDailyShopRerollCost(
    params.dailyRerollsUsed,
    params.dailyRerollsLimit ?? DAILY_SHOP_REROLL_LIMIT
  );
  if (cost === null) return 'limit_reached';
  if (cost === 0) return 'free';
  if (params.coins < cost) return 'insufficient_coins';
  return 'paid_available';
}

export function createEmptyLocalLedger(now: Date = new Date()): LocalShopMissionsLedger {
  return {
    dayKey: getLocalDayKey(now),
    weekKey: getMondayWeekKey(now),
    offers: [],
    dailyRerollsUsed: 0,
    dailyPurchasesUsed: 0,
    dailyPvePlayed: 0,
    weeklyWins: 0,
    dailyClaimedDate: null,
    weeklyClaimedWeekKey: null,
    weeklyMissionCoinsEarned: 0,
  };
}

export function ensureLocalShopAndMissionsForDate(
  ledger: LocalShopMissionsLedger,
  catalog: CardDefinition[],
  now: Date = new Date(),
  rng: () => number = Math.random
): LocalShopMissionsLedger {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);

  const isNewDay = ledger.dayKey !== todayKey;
  const isNewWeek = ledger.weekKey !== weekKey;

  const eligibleIds = new Set(getShopEligiblePool(catalog).map((c) => c.id));
  const hasValidOffers =
    !isNewDay &&
    ledger.offers.length === Math.min(DAILY_SHOP_SLOT_COUNT, eligibleIds.size) &&
    new Set(ledger.offers.map((o) => o.cardId)).size === ledger.offers.length &&
    ledger.offers.every((o) => eligibleIds.has(o.cardId));

  return {
    dayKey: todayKey,
    weekKey,
    offers: hasValidOffers ? ledger.offers : generateDailyShopOffers(catalog, rng),
    dailyRerollsUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyRerollsUsed || 0)),
    dailyPurchasesUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0)),
    dailyPvePlayed: isNewDay ? 0 : Math.max(0, ledger.dailyPvePlayed),
    weeklyWins: isNewWeek ? 0 : Math.max(0, ledger.weeklyWins),
    dailyClaimedDate: isNewDay ? null : ledger.dailyClaimedDate,
    weeklyClaimedWeekKey: isNewWeek ? null : ledger.weeklyClaimedWeekKey,
    weeklyMissionCoinsEarned: isNewWeek ? 0 : Math.max(0, ledger.weeklyMissionCoinsEarned),
  };
}

export function recordLocalBattleForMissions(
  ledger: LocalShopMissionsLedger,
  battle: { mode: BattleMode; won: boolean },
  now: Date = new Date()
): LocalShopMissionsLedger {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);
  const isNewDay = ledger.dayKey !== todayKey;
  const isNewWeek = ledger.weekKey !== weekKey;

  const baseDaily = isNewDay ? 0 : ledger.dailyPvePlayed;
  const baseWeeklyWins = isNewWeek ? 0 : ledger.weeklyWins;
  const isPveLike = battle.mode !== 'pvp';

  return {
    ...ledger,
    dayKey: todayKey,
    weekKey,
    offers: isNewDay ? [] : ledger.offers,
    dailyRerollsUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyRerollsUsed || 0)),
    dailyPurchasesUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0)),
    dailyClaimedDate: isNewDay ? null : ledger.dailyClaimedDate,
    weeklyClaimedWeekKey: isNewWeek ? null : ledger.weeklyClaimedWeekKey,
    weeklyMissionCoinsEarned: isNewWeek ? 0 : ledger.weeklyMissionCoinsEarned,
    dailyPvePlayed: isPveLike ? Math.min(DAILY_MISSION_TARGET, baseDaily + 1) : baseDaily,
    weeklyWins: battle.won ? Math.min(WEEKLY_MISSION_TARGET, baseWeeklyWins + 1) : baseWeeklyWins,
  };
}

export function claimLocalMission(
  ledger: LocalShopMissionsLedger,
  currentCoins: number,
  missionType: MissionType,
  now: Date = new Date()
): {
  nextLedger: LocalShopMissionsLedger;
  nextCoins: number;
  rewardCoins: number;
  error?: string;
} {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);
  const isNewDay = ledger.dayKey !== todayKey;
  const isNewWeek = ledger.weekKey !== weekKey;

  const normalized: LocalShopMissionsLedger = {
    ...ledger,
    dayKey: todayKey,
    weekKey,
    dailyRerollsUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyRerollsUsed || 0)),
    dailyPurchasesUsed: isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0)),
    dailyPvePlayed: isNewDay ? 0 : ledger.dailyPvePlayed,
    dailyClaimedDate: isNewDay ? null : ledger.dailyClaimedDate,
    weeklyWins: isNewWeek ? 0 : ledger.weeklyWins,
    weeklyClaimedWeekKey: isNewWeek ? null : ledger.weeklyClaimedWeekKey,
    weeklyMissionCoinsEarned: isNewWeek ? 0 : ledger.weeklyMissionCoinsEarned,
  };

  if (missionType === 'daily') {
    if (normalized.dailyClaimedDate === todayKey) {
      return {
        nextLedger: normalized,
        nextCoins: currentCoins,
        rewardCoins: 0,
        error: 'Missão já resgatada neste período.',
      };
    }
    if (normalized.dailyPvePlayed < DAILY_MISSION_TARGET) {
      return {
        nextLedger: normalized,
        nextCoins: currentCoins,
        rewardCoins: 0,
        error: 'Missão ainda não concluída.',
      };
    }
    if (normalized.weeklyMissionCoinsEarned + DAILY_MISSION_REWARD > WEEKLY_MISSION_COIN_CAP) {
      return {
        nextLedger: normalized,
        nextCoins: currentCoins,
        rewardCoins: 0,
        error: `Teto semanal de ${WEEKLY_MISSION_COIN_CAP} moedas em missões atingido.`,
      };
    }
    return {
      nextLedger: {
        ...normalized,
        dailyClaimedDate: todayKey,
        weeklyMissionCoinsEarned: normalized.weeklyMissionCoinsEarned + DAILY_MISSION_REWARD,
      },
      nextCoins: currentCoins + DAILY_MISSION_REWARD,
      rewardCoins: DAILY_MISSION_REWARD,
    };
  }

  if (normalized.weeklyClaimedWeekKey === weekKey) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rewardCoins: 0,
      error: 'Missão já resgatada neste período.',
    };
  }
  if (normalized.weeklyWins < WEEKLY_MISSION_TARGET) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rewardCoins: 0,
      error: 'Missão ainda não concluída.',
    };
  }
  if (normalized.weeklyMissionCoinsEarned + WEEKLY_MISSION_REWARD > WEEKLY_MISSION_COIN_CAP) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rewardCoins: 0,
      error: `Teto semanal de ${WEEKLY_MISSION_COIN_CAP} moedas em missões atingido.`,
    };
  }
  return {
    nextLedger: {
      ...normalized,
      weeklyClaimedWeekKey: weekKey,
      weeklyMissionCoinsEarned: normalized.weeklyMissionCoinsEarned + WEEKLY_MISSION_REWARD,
    },
    nextCoins: currentCoins + WEEKLY_MISSION_REWARD,
    rewardCoins: WEEKLY_MISSION_REWARD,
  };
}

export function buyLocalDailyShopCard(
  ledger: LocalShopMissionsLedger,
  currentCoins: number,
  cardId: string,
  now: Date = new Date()
): {
  nextLedger: LocalShopMissionsLedger;
  nextCoins: number;
  priceCoins: number;
  error?: string;
  errorCode?:
    | 'limite_diario_atingido'
    | 'vitrine_expirada'
    | 'carta_indisponivel'
    | 'ja_comprada'
    | 'saldo_insuficiente';
} {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);

  if (ledger.dayKey !== todayKey) {
    return {
      nextLedger: ledger,
      nextCoins: currentCoins,
      priceCoins: 0,
      error: 'A vitrine foi renovada. Atualize a Loja.',
      errorCode: 'vitrine_expirada',
    };
  }

  const dailyUsed = Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0));
  if (dailyUsed >= DAILY_SHOP_PURCHASE_LIMIT) {
    return {
      nextLedger: { ...ledger, weekKey, dailyPurchasesUsed: dailyUsed },
      nextCoins: currentCoins,
      priceCoins: 0,
      error: 'Limite diário de 1 compra atingido.',
      errorCode: 'limite_diario_atingido',
    };
  }

  const offer = ledger.offers.find((o) => o.cardId === cardId);
  if (!offer) {
    return {
      nextLedger: ledger,
      nextCoins: currentCoins,
      priceCoins: 0,
      error: 'Esta carta não está na vitrine de hoje.',
      errorCode: 'carta_indisponivel',
    };
  }
  if (offer.purchased) {
    return {
      nextLedger: ledger,
      nextCoins: currentCoins,
      priceCoins: 0,
      error: 'Esta carta já foi comprada hoje.',
      errorCode: 'ja_comprada',
    };
  }
  if (currentCoins < offer.priceCoins) {
    return {
      nextLedger: ledger,
      nextCoins: currentCoins,
      priceCoins: 0,
      error: 'Moedas insuficientes para comprar esta carta.',
      errorCode: 'saldo_insuficiente',
    };
  }

  const nowIso = now.toISOString();
  return {
    nextLedger: {
      ...ledger,
      weekKey,
      dailyPurchasesUsed: dailyUsed + 1,
      offers: ledger.offers.map((o) =>
        o.cardId === cardId ? { ...o, purchased: true, purchasedAt: nowIso } : o
      ),
    },
    nextCoins: currentCoins - offer.priceCoins,
    priceCoins: offer.priceCoins,
  };
}

export function rerollLocalDailyShop(
  ledger: LocalShopMissionsLedger,
  currentCoins: number,
  catalog: CardDefinition[],
  now: Date = new Date(),
  rng: () => number = Math.random
): {
  nextLedger: LocalShopMissionsLedger;
  nextCoins: number;
  rerollCost: number;
  error?: string;
  errorCode?: 'limite_diario_atingido' | 'saldo_insuficiente' | 'sem_cartas';
} {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);
  const isNewDay = ledger.dayKey !== todayKey;
  const isNewWeek = ledger.weekKey !== weekKey;

  const rerollsUsed = isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyRerollsUsed || 0));
  const dailyUsed = isNewDay ? 0 : Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0));

  const normalized: LocalShopMissionsLedger = {
    ...ledger,
    dayKey: todayKey,
    weekKey,
    offers: isNewDay ? [] : ledger.offers,
    dailyRerollsUsed: rerollsUsed,
    dailyPurchasesUsed: dailyUsed,
    dailyPvePlayed: isNewDay ? 0 : ledger.dailyPvePlayed,
    weeklyWins: isNewWeek ? 0 : ledger.weeklyWins,
    dailyClaimedDate: isNewDay ? null : ledger.dailyClaimedDate,
    weeklyClaimedWeekKey: isNewWeek ? null : ledger.weeklyClaimedWeekKey,
    weeklyMissionCoinsEarned: isNewWeek ? 0 : ledger.weeklyMissionCoinsEarned,
  };

  const cost = getDailyShopRerollCost(rerollsUsed, DAILY_SHOP_REROLL_LIMIT);
  if (cost === null) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rerollCost: 0,
      error: 'Renovações esgotadas hoje (2/2).',
      errorCode: 'limite_diario_atingido',
    };
  }

  if (cost > 0 && currentCoins < cost) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rerollCost: 0,
      error: `Moedas insuficientes para renovar a vitrine (${cost} moedas).`,
      errorCode: 'saldo_insuficiente',
    };
  }

  const eligiblePool = getShopEligiblePool(catalog);
  if (eligiblePool.length === 0) {
    return {
      nextLedger: normalized,
      nextCoins: currentCoins,
      rerollCost: 0,
      error: 'Nenhuma carta elegível disponível para a vitrine.',
      errorCode: 'sem_cartas',
    };
  }

  const prevKey = normalized.offers
    .map((o) => o.cardId)
    .slice()
    .sort()
    .join('|');
  const shouldDiffer = prevKey.length > 0 && eligiblePool.length > DAILY_SHOP_SLOT_COUNT;

  let nextOffers = generateDailyShopOffers(catalog, rng);
  if (shouldDiffer) {
    for (let attempt = 1; attempt < 3; attempt += 1) {
      const nextKey = nextOffers
        .map((o) => o.cardId)
        .slice()
        .sort()
        .join('|');
      if (nextKey !== prevKey) break;
      nextOffers = generateDailyShopOffers(catalog, rng);
    }
  }

  // Trava de economia obrigatória: dailyPurchasesUsed NUNCA é resetado ou reduzido ao renovar.
  return {
    nextLedger: {
      ...normalized,
      offers: nextOffers,
      dailyRerollsUsed: rerollsUsed + 1,
      dailyPurchasesUsed: dailyUsed,
    },
    nextCoins: currentCoins - cost,
    rerollCost: cost,
  };
}

export function devResetLocalDailyShop(
  ledger: LocalShopMissionsLedger,
  catalog: CardDefinition[],
  mode: DevShopResetMode = 'all',
  now: Date = new Date(),
  rng: () => number = Math.random
): LocalShopMissionsLedger {
  const normalized = ensureLocalShopAndMissionsForDate(ledger, catalog, now, rng);

  let nextOffers = normalized.offers;
  let nextDailyRerollsUsed = normalized.dailyRerollsUsed;
  let nextDailyPurchasesUsed = normalized.dailyPurchasesUsed;

  if (mode === 'rerolls' || mode === 'all') {
    nextDailyRerollsUsed = 0;
  }

  if (mode === 'purchase' || mode === 'all') {
    nextDailyPurchasesUsed = 0;
    nextOffers = nextOffers.map((offer) => ({
      ...offer,
      purchased: false,
      purchasedAt: null,
    }));
  }

  if (mode === 'showcase' || mode === 'all') {
    const eligiblePool = getShopEligiblePool(catalog);
    const prevKey = nextOffers
      .map((o) => o.cardId)
      .slice()
      .sort()
      .join('|');
    const shouldDiffer = prevKey.length > 0 && eligiblePool.length > DAILY_SHOP_SLOT_COUNT;

    let regenerated = generateDailyShopOffers(catalog, rng);
    if (shouldDiffer) {
      for (let attempt = 1; attempt < 3; attempt += 1) {
        const nextKey = regenerated
          .map((o) => o.cardId)
          .slice()
          .sort()
          .join('|');
        if (nextKey !== prevKey) break;
        regenerated = generateDailyShopOffers(catalog, rng);
      }
    }
    nextOffers = regenerated;
  }

  return {
    ...normalized,
    offers: nextOffers,
    dailyRerollsUsed: nextDailyRerollsUsed,
    dailyPurchasesUsed: nextDailyPurchasesUsed,
  };
}

export function toShopAndMissionsState(
  ledger: LocalShopMissionsLedger,
  now: Date = new Date()
): ShopAndMissionsState {
  const todayKey = getLocalDayKey(now);
  const weekKey = getMondayWeekKey(now);
  const dailyProgress =
    ledger.dayKey === todayKey ? Math.min(DAILY_MISSION_TARGET, ledger.dailyPvePlayed) : 0;
  const dailyClaimed = ledger.dailyClaimedDate === todayKey;
  const weeklyProgress =
    ledger.weekKey === weekKey ? Math.min(WEEKLY_MISSION_TARGET, ledger.weeklyWins) : 0;
  const weeklyClaimed = ledger.weeklyClaimedWeekKey === weekKey;

  return {
    dayKey: todayKey,
    weekKey,
    dailyPurchasesUsed:
      ledger.dayKey === todayKey
        ? Math.min(DAILY_SHOP_PURCHASE_LIMIT, Math.max(0, Math.floor(ledger.dailyPurchasesUsed || 0)))
        : 0,
    dailyPurchasesLimit: DAILY_SHOP_PURCHASE_LIMIT,
    weeklyMissionCoinsEarned: ledger.weekKey === weekKey ? ledger.weeklyMissionCoinsEarned : 0,
    weeklyMissionCoinsCap: WEEKLY_MISSION_COIN_CAP,
    dailyRerollsUsed:
      ledger.dayKey === todayKey ? Math.max(0, Math.floor(ledger.dailyRerollsUsed || 0)) : 0,
    dailyRerollsLimit: DAILY_SHOP_REROLL_LIMIT,
    offers: ledger.dayKey === todayKey ? ledger.offers : [],
    missions: {
      daily: {
        type: 'daily',
        periodKey: todayKey,
        title: 'Missão Diária',
        description: 'Concluir 1 partida PvE',
        progress: dailyProgress,
        target: DAILY_MISSION_TARGET,
        rewardCoins: DAILY_MISSION_REWARD,
        completed: dailyProgress >= DAILY_MISSION_TARGET,
        claimed: dailyClaimed,
      },
      weekly: {
        type: 'weekly',
        periodKey: weekKey,
        title: 'Missão Semanal',
        description: 'Vencer 3 batalhas na semana',
        progress: weeklyProgress,
        target: WEEKLY_MISSION_TARGET,
        rewardCoins: WEEKLY_MISSION_REWARD,
        completed: weeklyProgress >= WEEKLY_MISSION_TARGET,
        claimed: weeklyClaimed,
      },
    },
  };
}

export function loadLocalShopMissionsLedger(now: Date = new Date()): LocalShopMissionsLedger {
  try {
    const raw = localStorage.getItem(LOCAL_SHOP_MISSIONS_STORAGE_KEY);
    if (!raw) return createEmptyLocalLedger(now);
    const parsed = JSON.parse(raw) as Partial<LocalShopMissionsLedger>;
    if (!parsed || typeof parsed !== 'object') return createEmptyLocalLedger(now);
    const todayKey = getLocalDayKey(now);
    const parsedDayKey = typeof parsed.dayKey === 'string' ? parsed.dayKey : todayKey;
    const parsedOffers = Array.isArray(parsed.offers) ? parsed.offers : [];
    const derivedDailyPurchases =
      parsedDayKey === todayKey
        ? parsedOffers.filter((o) => Boolean(o && o.purchased)).length
        : 0;
    return {
      dayKey: parsedDayKey,
      weekKey: typeof parsed.weekKey === 'string' ? parsed.weekKey : getMondayWeekKey(now),
      offers: parsedOffers,
      dailyRerollsUsed: Number.isFinite(parsed.dailyRerollsUsed)
        ? Math.max(0, Math.floor(parsed.dailyRerollsUsed as number))
        : 0,
      dailyPurchasesUsed: Number.isFinite(parsed.dailyPurchasesUsed)
        ? Math.max(0, Math.floor(parsed.dailyPurchasesUsed as number))
        : derivedDailyPurchases,
      dailyPvePlayed: Number.isFinite(parsed.dailyPvePlayed)
        ? Math.max(0, Math.floor(parsed.dailyPvePlayed as number))
        : 0,
      weeklyWins: Number.isFinite(parsed.weeklyWins)
        ? Math.max(0, Math.floor(parsed.weeklyWins as number))
        : 0,
      dailyClaimedDate: typeof parsed.dailyClaimedDate === 'string' ? parsed.dailyClaimedDate : null,
      weeklyClaimedWeekKey:
        typeof parsed.weeklyClaimedWeekKey === 'string' ? parsed.weeklyClaimedWeekKey : null,
      weeklyMissionCoinsEarned: Number.isFinite(parsed.weeklyMissionCoinsEarned)
        ? Math.max(0, Math.floor(parsed.weeklyMissionCoinsEarned as number))
        : 0,
    };
  } catch {
    return createEmptyLocalLedger(now);
  }
}

export function saveLocalShopMissionsLedger(ledger: LocalShopMissionsLedger): void {
  try {
    localStorage.setItem(LOCAL_SHOP_MISSIONS_STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalShopMissionsLedger(): void {
  try {
    localStorage.removeItem(LOCAL_SHOP_MISSIONS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
