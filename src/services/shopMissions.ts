import {
  DAILY_MISSION_REWARD,
  DAILY_MISSION_TARGET,
  DAILY_SHOP_PURCHASE_LIMIT,
  DAILY_SHOP_REROLL_LIMIT,
  DAILY_SHOP_SECOND_REROLL_COST,
  WEEKLY_MISSION_COIN_CAP,
  WEEKLY_MISSION_REWARD,
  WEEKLY_MISSION_TARGET,
  type DailyShopOffer,
  type DevShopResetMode,
  type MissionItemState,
  type MissionType,
  type ShopAndMissionsState,
} from '../game/shopMissions';
import type { EvolutionStage } from '../game/types';
import { waitForPendingSupabaseSync } from './repository';
import { isSupabaseConfigured, supabase } from './supabase';

export interface ClaimMissionResult {
  missionType: MissionType;
  periodKey: string;
  rewardCoins: number;
  coins: number;
}

export interface BuyDailyShopCardResult {
  coins: number;
  cardId: string;
  priceCoins: number;
  newCopies: number;
  stage: EvolutionStage;
  dailyPurchasesUsed: number;
  dailyPurchasesLimit: number;
}

export interface RerollDailyShopResult {
  dayKey: string;
  weekKey: string;
  coins: number;
  rerollCost: number;
  dailyRerollsUsed: number;
  dailyRerollsLimit: number;
  dailyPurchasesUsed: number;
  dailyPurchasesLimit: number;
  offers: DailyShopOffer[];
}

function toSafeInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : fallback;
}

function parseMission(
  raw: unknown,
  type: MissionType,
  fallbackPeriodKey: string
): MissionItemState {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const targetDefault = type === 'daily' ? DAILY_MISSION_TARGET : WEEKLY_MISSION_TARGET;
  const rewardDefault = type === 'daily' ? DAILY_MISSION_REWARD : WEEKLY_MISSION_REWARD;
  const target = Math.max(1, toSafeInt(rec.target, targetDefault));
  const progress = Math.min(target, toSafeInt(rec.progress, 0));

  return {
    type,
    periodKey:
      typeof rec.period_key === 'string' && rec.period_key.trim()
        ? rec.period_key.trim()
        : fallbackPeriodKey,
    title: type === 'daily' ? 'Missão Diária' : 'Missão Semanal',
    description:
      type === 'daily' ? 'Concluir 1 partida PvE' : 'Vencer 3 batalhas na semana',
    progress,
    target,
    rewardCoins: toSafeInt(rec.reward_coins, rewardDefault),
    completed: Boolean(rec.completed) || progress >= target,
    claimed: Boolean(rec.claimed),
  };
}

function parseShopOffers(rawOffers: unknown): DailyShopOffer[] {
  const list = Array.isArray(rawOffers) ? rawOffers : [];
  const offers: DailyShopOffer[] = [];
  const seenCardIds = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const cardId = typeof o.card_id === 'string' ? o.card_id.trim() : '';
    if (!cardId || seenCardIds.has(cardId)) continue;
    seenCardIds.add(cardId);
    offers.push({
      slotIndex: toSafeInt(o.slot_index, offers.length),
      cardId,
      priceCoins: toSafeInt(o.price_coins, 30),
      purchased: Boolean(o.purchased),
      purchasedAt: typeof o.purchased_at === 'string' ? o.purchased_at : null,
    });
  }

  offers.sort((a, b) => a.slotIndex - b.slotIndex);
  return offers;
}

/**
 * Converte de forma defensiva o JSON retornado pela RPC `get_shop_and_missions_state()`.
 */
export function mapShopAndMissionsRpcPayload(
  raw: unknown
): { state: ShopAndMissionsState; coins: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;

  const dayKey = typeof rec.day_key === 'string' ? rec.day_key.trim() : '';
  const weekKey = typeof rec.week_key === 'string' ? rec.week_key.trim() : '';
  if (!dayKey || !weekKey) return null;

  const offers = parseShopOffers(rec.offers);

  const missionsRaw =
    rec.missions && typeof rec.missions === 'object'
      ? (rec.missions as Record<string, unknown>)
      : {};

  return {
    coins: toSafeInt(rec.coins, 0),
    state: {
      dayKey,
      weekKey,
      dailyPurchasesUsed: toSafeInt(rec.daily_purchases_used, 0),
      dailyPurchasesLimit: Math.max(
        1,
        toSafeInt(rec.daily_purchases_limit, DAILY_SHOP_PURCHASE_LIMIT)
      ),
      weeklyMissionCoinsEarned: toSafeInt(rec.weekly_mission_coins_earned, 0),
      weeklyMissionCoinsCap: Math.max(
        1,
        toSafeInt(rec.weekly_mission_coins_cap, WEEKLY_MISSION_COIN_CAP)
      ),
      dailyRerollsUsed: toSafeInt(rec.daily_rerolls_used, 0),
      dailyRerollsLimit: Math.max(
        1,
        toSafeInt(rec.daily_rerolls_limit, DAILY_SHOP_REROLL_LIMIT)
      ),
      offers,
      missions: {
        daily: parseMission(missionsRaw.daily, 'daily', dayKey),
        weekly: parseMission(missionsRaw.weekly, 'weekly', weekKey),
      },
    },
  };
}

export async function fetchShopAndMissionsState(): Promise<{
  state: ShopAndMissionsState;
  coins: number;
} | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  await waitForPendingSupabaseSync();

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error(`Falha ao verificar sessão autenticada: ${sessionErr.message}`);
  }
  if (!sessionData.session) return null;

  const { data, error } = await supabase.rpc('get_shop_and_missions_state');
  if (error) {
    const codeSuffix = error.code ? ` (${error.code})` : '';
    throw new Error(`Erro ao carregar Loja e Missões${codeSuffix}: ${error.message}`);
  }

  return mapShopAndMissionsRpcPayload(data);
}

export async function claimMissionViaSupabase(
  missionType: MissionType
): Promise<ClaimMissionResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  await waitForPendingSupabaseSync();

  const { data, error } = await supabase.rpc('claim_mission', {
    p_mission_type: missionType,
  });

  if (error) {
    throw new Error(error.message || 'Não foi possível resgatar a missão.');
  }

  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  return {
    missionType: rec.mission_type === 'weekly' ? 'weekly' : 'daily',
    periodKey: typeof rec.period_key === 'string' ? rec.period_key : '',
    rewardCoins: toSafeInt(
      rec.reward_coins,
      missionType === 'daily' ? DAILY_MISSION_REWARD : WEEKLY_MISSION_REWARD
    ),
    coins: toSafeInt(rec.coins, 0),
  };
}

export async function buyDailyShopCardViaSupabase(
  cardId: string
): Promise<BuyDailyShopCardResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  await waitForPendingSupabaseSync();

  const { data, error } = await supabase.rpc('buy_daily_shop_card', {
    p_card_id: cardId,
  });

  if (error) {
    const rawMsg = error.message || '';
    if (rawMsg.includes('limite_diario_atingido')) {
      throw new Error('Limite diário de 1 compra atingido.');
    }
    throw new Error(rawMsg || 'Não foi possível comprar esta carta.');
  }

  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const rawStage = toSafeInt(rec.stage, 1);
  const stage: EvolutionStage =
    rawStage >= 4 ? 4 : rawStage === 3 ? 3 : rawStage === 2 ? 2 : 1;

  return {
    coins: toSafeInt(rec.coins, 0),
    cardId: typeof rec.card_id === 'string' ? rec.card_id : cardId,
    priceCoins: toSafeInt(rec.price_coins, 0),
    newCopies: Math.max(1, toSafeInt(rec.new_copies, 1)),
    stage,
    dailyPurchasesUsed: toSafeInt(rec.daily_purchases_used, 0),
    dailyPurchasesLimit: Math.max(
      1,
      toSafeInt(rec.daily_purchases_limit, DAILY_SHOP_PURCHASE_LIMIT)
    ),
  };
}

export async function rerollDailyShopViaSupabase(): Promise<RerollDailyShopResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  await waitForPendingSupabaseSync();

  const { data, error } = await supabase.rpc('reroll_daily_shop');

  if (error) {
    const rawMsg = error.message || '';
    if (rawMsg.includes('limite_diario_atingido')) {
      throw new Error(`Renovações esgotadas hoje (${DAILY_SHOP_REROLL_LIMIT}/${DAILY_SHOP_REROLL_LIMIT}).`);
    }
    if (rawMsg.includes('saldo_insuficiente')) {
      throw new Error(
        `Moedas insuficientes para renovar a vitrine (${DAILY_SHOP_SECOND_REROLL_COST} moedas).`
      );
    }
    throw new Error(rawMsg || 'Não foi possível renovar a vitrine.');
  }

  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  return {
    dayKey: typeof rec.day_key === 'string' ? rec.day_key.trim() : '',
    weekKey: typeof rec.week_key === 'string' ? rec.week_key.trim() : '',
    coins: toSafeInt(rec.coins, 0),
    rerollCost: toSafeInt(rec.reroll_cost, 0),
    dailyRerollsUsed: toSafeInt(rec.daily_rerolls_used, 0),
    dailyRerollsLimit: Math.max(
      1,
      toSafeInt(rec.daily_rerolls_limit, DAILY_SHOP_REROLL_LIMIT)
    ),
    dailyPurchasesUsed: toSafeInt(rec.daily_purchases_used, 0),
    dailyPurchasesLimit: Math.max(
      1,
      toSafeInt(rec.daily_purchases_limit, DAILY_SHOP_PURCHASE_LIMIT)
    ),
    offers: parseShopOffers(rec.offers),
  };
}

export interface DevResetDailyShopResult {
  mode: DevShopResetMode;
  dayKey: string;
  weekKey: string;
  coins: number;
  dailyRerollsUsed: number;
  dailyRerollsLimit: number;
  dailyPurchasesUsed: number;
  dailyPurchasesLimit: number;
  offers: DailyShopOffer[];
}

export async function devResetDailyShopViaSupabase(
  mode: DevShopResetMode = 'all'
): Promise<DevResetDailyShopResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  await waitForPendingSupabaseSync();

  const { data, error } = await supabase.rpc('dev_reset_daily_shop', {
    p_mode: mode,
  });

  if (error) {
    const rawMsg = error.message || '';
    if (rawMsg.includes('acesso_negado')) {
      throw new Error('Acesso negado: recurso exclusivo para conta de teste.');
    }
    throw new Error(rawMsg || 'Não foi possível resetar a Loja Diária.');
  }

  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const rawMode = typeof rec.mode === 'string' ? rec.mode : mode;
  const resolvedMode: DevShopResetMode =
    rawMode === 'purchase' || rawMode === 'rerolls' || rawMode === 'showcase'
      ? rawMode
      : 'all';

  return {
    mode: resolvedMode,
    dayKey: typeof rec.day_key === 'string' ? rec.day_key.trim() : '',
    weekKey: typeof rec.week_key === 'string' ? rec.week_key.trim() : '',
    coins: toSafeInt(rec.coins, 0),
    dailyRerollsUsed: toSafeInt(rec.daily_rerolls_used, 0),
    dailyRerollsLimit: Math.max(
      1,
      toSafeInt(rec.daily_rerolls_limit, DAILY_SHOP_REROLL_LIMIT)
    ),
    dailyPurchasesUsed: toSafeInt(rec.daily_purchases_used, 0),
    dailyPurchasesLimit: Math.max(
      1,
      toSafeInt(rec.daily_purchases_limit, DAILY_SHOP_PURCHASE_LIMIT)
    ),
    offers: parseShopOffers(rec.offers),
  };
}
