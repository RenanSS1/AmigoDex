import { CREATOR_CARD_ID, INITIAL_CARDS, SEASON_1_ID } from '../game/cards';
import {
  WEEKLY_COIN_PACK_COST,
  canBuyWeeklyCoinPack,
  canClaimDailyPack,
  getLocalDayKey,
  resolvePveBattleRewards,
} from '../game/economy';
import { calculateCardCost } from '../game/cardCost';
import { isValidElementType } from '../game/elements';
import { EVOLUTION_THRESHOLDS, getMaxEligibleStage, toCompactAttack, toCompactHealth } from '../game/evolution';
import { generateBoosterPack } from '../game/packs';
import {
  MAX_DECK_SIZE,
  MAX_SAVED_DECKS,
  resolveActiveDeck,
  sanitizeAccessoryId,
  sanitizeDeckIds,
  type SavedDeck,
} from '../game/decks';
import { getStarterEligibleCards } from '../game/onboarding';
import { isDraftStageId } from '../game/draftMode';
import { isTowerStageId } from '../game/towerMode';
import { isWeeklyMutatorStageId } from '../game/weeklyMutator';
import type {
  BattleMode,
  CardDefinition,
  EvolutionStage,
  PackPullItem,
  PlayerProfile,
  UserCardState,
} from '../game/types';
import { isSupabaseConfigured, supabase } from './supabase';
import { normalizePveRounds, recordPveStageClear } from './pveClears';

const STORAGE_KEY = 'amigodex_palheimmon_t1_v1';

export { MAX_DECK_SIZE, MAX_SAVED_DECKS, sanitizeAccessoryId, sanitizeDeckIds, type SavedDeck };

export interface DevFlags {
  devModeEnabled: boolean;
  devInfinitePacks: boolean;
  devFreeEvolution: boolean;
}

export const DEFAULT_DEV_FLAGS: DevFlags = {
  devModeEnabled: false,
  devInfinitePacks: false,
  devFreeEvolution: false,
};

function isProdEnvironment(): boolean {
  return Boolean((import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD);
}

export function canUseDevCheats(
  profile: Pick<PlayerProfile, 'isAdmin'>,
  isProd: boolean = isProdEnvironment()
): boolean {
  return !isProd || Boolean(profile.isAdmin);
}

/**
 * Sanitizes a card serial number. Test accounts never display or hold an official serial number.
 */
export function getEffectiveCardSerialNumber(
  serialNumber: number | null | undefined,
  isTestAccount = false
): number | undefined {
  if (isTestAccount) return undefined;
  if (typeof serialNumber !== 'number' || !Number.isFinite(serialNumber) || serialNumber <= 0) {
    return undefined;
  }
  return Math.floor(serialNumber);
}

/**
 * Resolves the serial number granted when unlocking the Creator card.
 * Never falls back to #001 for test accounts or when Supabase explicitly returns null.
 */
export function resolveCreatorCardSerial(params: {
  isTestAccount: boolean;
  claimedViaSupabase: boolean;
  rpcSerial: unknown;
  fallbackSerial: number;
}): number | undefined {
  if (params.isTestAccount) {
    return undefined;
  }
  if (params.claimedViaSupabase) {
    return getEffectiveCardSerialNumber(params.rpcSerial as number | null | undefined, false);
  }
  return getEffectiveCardSerialNumber(params.fallbackSerial, false);
}

export function getEffectiveDevFlags(
  state: Pick<PersistedAppState, 'profile' | 'devFlags'>,
  isProd: boolean = isProdEnvironment()
): DevFlags {
  if (!canUseDevCheats(state.profile, isProd)) {
    return { ...DEFAULT_DEV_FLAGS };
  }
  return {
    ...DEFAULT_DEV_FLAGS,
    ...(state.devFlags ?? {}),
  };
}

export interface PersistedAppState {
  profile: PlayerProfile;
  inventory: Record<string, UserCardState>;
  activeDeckIds: string[];
  savedDecks: SavedDeck[];
  activeDeckId: string;
  customCards: CardDefinition[];
  localCreatorSerialCounter: number;
  lastPackPulls: PackPullItem[];
  devFlags?: DevFlags;
}

export function getTodayKey(): string {
  return getLocalDayKey();
}

const REMOVED_VARIANT_TO_BASE: Record<string, string> = {
  pinto_diadetreino: 'pinto_t1',
  juka_maraca: 'juka_t1',
  davisao_stellantis: 'davisao_t1',
  matheux_padeiro: 'matheux_t1',
  victor_cfo_paris: 'victor_t1',
  yago_chifrao: 'yago_t1',
};

export function migrateRemovedVariants(state: PersistedAppState): PersistedAppState {
  const migratedInventory: Record<string, UserCardState> = {};

  for (const [key, item] of Object.entries(state.inventory)) {
    const targetId = REMOVED_VARIANT_TO_BASE[key] ?? key;
    const existing = migratedInventory[targetId];
    if (existing) {
      const mergedCopies = existing.copies + item.copies;
      migratedInventory[targetId] = {
        ...existing,
        copies: mergedCopies,
        stage: Math.max(existing.stage, item.stage, getMaxEligibleStage(mergedCopies)) as EvolutionStage,
        unlockedAt: existing.unlockedAt < item.unlockedAt ? existing.unlockedAt : item.unlockedAt,
        serialNumber: existing.serialNumber ?? item.serialNumber,
      };
    } else {
      migratedInventory[targetId] = {
        ...item,
        cardId: targetId,
      };
    }
  }

  const migratedCustomCards = (state.customCards ?? []).filter(
    (c) => !(c.id in REMOVED_VARIANT_TO_BASE)
  );
  const catalog = mergeCatalog(migratedCustomCards);

  const migratedLegacyDeck = sanitizeDeckIds(
    (state.activeDeckIds ?? []).map((rawId) => REMOVED_VARIANT_TO_BASE[rawId] ?? rawId),
    migratedInventory,
    catalog
  );

  const fallbackDeck =
    migratedLegacyDeck.length > 0
      ? migratedLegacyDeck
      : sanitizeDeckIds(Object.keys(migratedInventory), migratedInventory, catalog);

  const nowIso = new Date().toISOString();
  const rawSavedDecks = Array.isArray(state.savedDecks) ? state.savedDecks : [];
  const normalizedDecks: SavedDeck[] = rawSavedDecks
    .slice(0, MAX_SAVED_DECKS)
    .map((deck, idx) => ({
      id: typeof deck.id === 'string' && deck.id.trim() ? deck.id : `deck_${idx + 1}`,
      name:
        typeof deck.name === 'string' && deck.name.trim()
          ? deck.name.trim().slice(0, 28)
          : `Deck ${idx + 1}`,
      cardIds: sanitizeDeckIds(
        (Array.isArray(deck.cardIds) ? deck.cardIds : []).map(
          (rawId) => REMOVED_VARIANT_TO_BASE[rawId] ?? rawId
        ),
        migratedInventory,
        catalog
      ),
      accessoryCardId: sanitizeAccessoryId(
        deck.accessoryCardId ?? null,
        migratedInventory,
        catalog
      ),
      updatedAt: typeof deck.updatedAt === 'string' ? deck.updatedAt : nowIso,
    }));

  const hasLegacyDeckPayload = !Array.isArray(state.savedDecks);
  const savedDecks: SavedDeck[] =
    normalizedDecks.length > 0
      ? normalizedDecks
      : hasLegacyDeckPayload && fallbackDeck.length > 0
      ? [
          {
            id: 'deck_principal',
            name: 'Deck Principal',
            cardIds: fallbackDeck,
            accessoryCardId: null,
            updatedAt: nowIso,
          },
        ]
      : [];

  const activeDeck = resolveActiveDeck(savedDecks, state.activeDeckId);

  const migratedLastPulls = (state.lastPackPulls ?? []).filter(
    (p) => !(p.card.id in REMOVED_VARIANT_TO_BASE)
  );

  const hasOwnedCards = Object.keys(migratedInventory).length > 0;
  const resolvedHasChosenStarter =
    typeof state.profile.hasChosenStarter === 'boolean'
      ? state.profile.hasChosenStarter
      : hasOwnedCards;

  return {
    ...state,
    profile: {
      ...state.profile,
      hasChosenStarter: resolvedHasChosenStarter,
    },
    inventory: migratedInventory,
    savedDecks,
    activeDeckId: activeDeck?.id ?? '',
    activeDeckIds: activeDeck?.cardIds ?? [],
    customCards: migratedCustomCards,
    lastPackPulls: migratedLastPulls,
  };
}

export function createStarterState(): PersistedAppState {
  return {
    profile: {
      id: 'local-player-t1',
      displayName: 'Desafiante do Grupo',
      level: 1,
      xp: 0,
      coins: 100,
      winsPve: 0,
      winsPvp: 0,
      creatorChallengeCleared: false,
      isAdmin: !isProdEnvironment(),
      isTestAccount: false,
      lastDailyPackDate: null,
      lastWeeklyCoinPackAt: null,
      clearedPveIds: [],
      packsOpenedCount: 0,
      packsSinceRare: 0,
      hasChosenStarter: false,
    },
    inventory: {},
    activeDeckIds: [],
    activeDeckId: '',
    savedDecks: [],
    customCards: [],
    localCreatorSerialCounter: 1,
    lastPackPulls: [],
    devFlags: { ...DEFAULT_DEV_FLAGS },
  };
}

export function loadLocalState(): PersistedAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const starter = createStarterState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(starter));
      return starter;
    }
    const parsed = JSON.parse(raw) as PersistedAppState;
    if (!parsed.profile || !parsed.inventory) {
      return createStarterState();
    }

    const existingCleared = Array.isArray(parsed.profile.clearedPveIds)
      ? parsed.profile.clearedPveIds.filter(
          (id) => !isWeeklyMutatorStageId(id) && !isTowerStageId(id) && !isDraftStageId(id)
        )
      : [];
    const normalizedCleared =
      parsed.profile.creatorChallengeCleared && !existingCleared.includes('creator_challenge')
        ? [...existingCleared, 'creator_challenge']
        : existingCleared;

    const isTestAccount = Boolean(parsed.profile.isTestAccount);
    const sanitizedInventory: Record<string, UserCardState> = isTestAccount
      ? Object.fromEntries(
          Object.entries(parsed.inventory).map(([cardId, item]) => [
            cardId,
            {
              ...item,
              serialNumber: getEffectiveCardSerialNumber(item.serialNumber, true),
            },
          ])
        )
      : parsed.inventory;

    const normalizedState = migrateRemovedVariants({
      ...parsed,
      inventory: sanitizedInventory,
      devFlags: {
        ...DEFAULT_DEV_FLAGS,
        ...(parsed.devFlags ?? {}),
      },
      profile: {
        ...parsed.profile,
        isTestAccount,
        lastWeeklyCoinPackAt: parsed.profile.lastWeeklyCoinPackAt ?? null,
        clearedPveIds: normalizedCleared,
      },
    });

    return normalizedState;
  } catch {
    return createStarterState();
  }
}

export function saveLocalState(state: PersistedAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota warnings
  }
}

export function clearLocalState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function mergeCatalog(customCards: CardDefinition[]): CardDefinition[] {
  const byId = new Map<string, CardDefinition>();
  for (const c of INITIAL_CARDS) {
    byId.set(c.id, c);
  }
  for (const c of customCards) {
    byId.set(c.id, c);
  }
  return Array.from(byId.values());
}

export { canClaimDailyPack, canBuyWeeklyCoinPack };

export function chooseStarterCard(
  state: PersistedAppState,
  cardId: string,
  now: Date = new Date()
): { nextState: PersistedAppState; error?: string } {
  if (state.profile.hasChosenStarter && Object.keys(state.inventory).length > 0) {
    return { nextState: state, error: 'Carta inicial já escolhida.' };
  }

  const catalog = mergeCatalog(state.customCards);
  const eligible = getStarterEligibleCards(catalog);
  const chosenCard = eligible.find((c) => c.id === cardId);
  if (!chosenCard) {
    return { nextState: state, error: 'Carta inicial inválida ou indisponível.' };
  }

  const nowIso = now.toISOString();
  const existing = state.inventory[chosenCard.id];
  const nextCardState: UserCardState = existing
    ? {
        ...existing,
        copies: existing.copies + 1,
      }
    : {
        cardId: chosenCard.id,
        copies: 1,
        stage: 1,
        unlockedAt: nowIso,
      };

  const nextState: PersistedAppState = {
    ...state,
    inventory: {
      ...state.inventory,
      [chosenCard.id]: nextCardState,
    },
    profile: {
      ...state.profile,
      hasChosenStarter: true,
    },
  };

  saveLocalState(nextState);
  void enqueueSupabaseSync('syncStarterChoiceToSupabase', () =>
    syncStarterChoiceToSupabase(nextCardState, nextState.profile.displayName, nextState.profile.avatarUrl)
  );
  return { nextState };
}

export function applyPackOpening(
  state: PersistedAppState,
  source: 'daily' | 'coins',
  now: Date = new Date(),
  options?: { devInfinitePacks?: boolean }
): { nextState: PersistedAppState; pulls: PackPullItem[]; error?: string } {
  const isDevInfinite = Boolean(options?.devInfinitePacks) && canUseDevCheats(state.profile);
  const today = getLocalDayKey(now);
  if (!isDevInfinite) {
    if (source === 'daily' && state.profile.lastDailyPackDate === today) {
      return { nextState: state, pulls: [], error: 'Pacote diário de hoje já foi aberto.' };
    }
    if (source === 'coins') {
      if (!canBuyWeeklyCoinPack(state.profile, now)) {
        return {
          nextState: state,
          pulls: [],
          error: 'Limite semanal atingido: máximo de 1 pacote extra por semana.',
        };
      }
      if (state.profile.coins < WEEKLY_COIN_PACK_COST) {
        return {
          nextState: state,
          pulls: [],
          error: `Moedas insuficientes (precisa de ${WEEKLY_COIN_PACK_COST} moedas).`,
        };
      }
    }
  }

  const catalog = mergeCatalog(state.customCards);
  const { pulls, pulledRareOrHigher } = generateBoosterPack(
    catalog,
    state.inventory,
    state.profile.packsSinceRare
  );

  const nextInventory: Record<string, UserCardState> = { ...state.inventory };
  const nowIso = now.toISOString();

  for (const pull of pulls) {
    const existing = nextInventory[pull.card.id];
    if (existing) {
      nextInventory[pull.card.id] = {
        ...existing,
        copies: existing.copies + 1,
      };
    } else {
      nextInventory[pull.card.id] = {
        cardId: pull.card.id,
        copies: 1,
        stage: 1,
        unlockedAt: nowIso,
      };
    }
  }

  const nextXp = state.profile.xp + 25;
  const nextState: PersistedAppState = {
    ...state,
    inventory: nextInventory,
    lastPackPulls: pulls,
    profile: {
      ...state.profile,
      coins:
        !isDevInfinite && source === 'coins'
          ? state.profile.coins - WEEKLY_COIN_PACK_COST
          : state.profile.coins,
      lastDailyPackDate:
        !isDevInfinite && source === 'daily' ? today : state.profile.lastDailyPackDate,
      lastWeeklyCoinPackAt:
        !isDevInfinite && source === 'coins' ? nowIso : state.profile.lastWeeklyCoinPackAt,
      packsOpenedCount: state.profile.packsOpenedCount + 1,
      packsSinceRare: pulledRareOrHigher ? 0 : state.profile.packsSinceRare + 1,
      xp: nextXp,
      level: Math.floor(nextXp / 150) + 1,
    },
  };

  saveLocalState(nextState);
  if (!isDevInfinite) {
    void enqueueSupabaseSync('syncPackToSupabase', () =>
      syncPackToSupabase(nextState, source, pulls)
    );
  }
  return { nextState, pulls };
}

export function applyEvolution(
  state: PersistedAppState,
  cardId: string,
  options?: { devFreeEvolution?: boolean }
): { nextState: PersistedAppState; newStage: EvolutionStage | null } {
  const item = state.inventory[cardId];
  if (!item) return { nextState: state, newStage: null };
  const isDevFree = Boolean(options?.devFreeEvolution) && canUseDevCheats(state.profile);
  if (isDevFree) {
    if (item.stage >= 4) {
      return { nextState: state, newStage: null };
    }
  } else {
    const eligible = getMaxEligibleStage(item.copies);
    if (eligible <= item.stage) {
      return { nextState: state, newStage: null };
    }
  }
  const nextStage = (item.stage + 1) as EvolutionStage;
  const nextState: PersistedAppState = {
    ...state,
    inventory: {
      ...state.inventory,
      [cardId]: {
        ...item,
        stage: nextStage,
      },
    },
  };
  saveLocalState(nextState);
  if (!isDevFree) {
    const updatedCard = nextState.inventory[cardId];
    void enqueueSupabaseSync('syncUserCardToSupabase', () =>
      syncUserCardToSupabase(updatedCard)
    );
  }
  return { nextState, newStage: nextStage };
}

// === LOCAL-ONLY DEV / TEST HELPERS (never write to Supabase) ===

export function updateDevFlags(
  state: PersistedAppState,
  patch: Partial<DevFlags>
): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const nextState: PersistedAppState = {
    ...state,
    devFlags: {
      ...DEFAULT_DEV_FLAGS,
      ...(state.devFlags ?? {}),
      ...patch,
    },
  };
  saveLocalState(nextState);
  return nextState;
}

export function devUnlockAllCards(
  state: PersistedAppState,
  options?: { includeCreatorPromo?: boolean }
): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const catalog = mergeCatalog(state.customCards);
  const includeCreator = Boolean(options?.includeCreatorPromo);
  const nextInventory: Record<string, UserCardState> = { ...state.inventory };
  let nextSerialCounter = state.localCreatorSerialCounter;
  const nowIso = new Date().toISOString();

  for (const card of catalog) {
    if (card.isPromo && !includeCreator) continue;
    if (!nextInventory[card.id]) {
      const serial =
        card.id === CREATOR_CARD_ID && !state.profile.isTestAccount
          ? nextSerialCounter++
          : undefined;
      nextInventory[card.id] = {
        cardId: card.id,
        copies: 1,
        stage: 1,
        serialNumber: serial,
        unlockedAt: nowIso,
      };
    } else if (nextInventory[card.id].copies < 1) {
      nextInventory[card.id] = {
        ...nextInventory[card.id],
        copies: 1,
      };
    }
  }

  const nextState: PersistedAppState = {
    ...state,
    inventory: nextInventory,
    localCreatorSerialCounter: nextSerialCounter,
    profile: {
      ...state.profile,
      hasChosenStarter: true,
    },
  };
  saveLocalState(nextState);
  return nextState;
}

export function devMaxEvolutionAll(state: PersistedAppState): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const catalog = mergeCatalog(state.customCards);
  const promoIds = new Set(catalog.filter((c) => c.isPromo).map((c) => c.id));
  const nextInventory: Record<string, UserCardState> = { ...state.inventory };
  const maxCopies = EVOLUTION_THRESHOLDS[4];

  for (const [cardId, item] of Object.entries(nextInventory)) {
    if (promoIds.has(cardId)) continue;
    nextInventory[cardId] = {
      ...item,
      copies: Math.max(item.copies, maxCopies),
      stage: 4,
    };
  }

  const nextState: PersistedAppState = {
    ...state,
    inventory: nextInventory,
  };
  saveLocalState(nextState);
  return nextState;
}

export function devAddCoins(state: PersistedAppState, amount: number): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const nextState: PersistedAppState = {
    ...state,
    profile: {
      ...state.profile,
      coins: Math.max(0, state.profile.coins + amount),
    },
  };
  saveLocalState(nextState);
  return nextState;
}

export function devUnlockDailyPack(state: PersistedAppState): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const nextState: PersistedAppState = {
    ...state,
    profile: {
      ...state.profile,
      lastDailyPackDate: null,
      lastWeeklyCoinPackAt: null,
    },
  };
  saveLocalState(nextState);
  return nextState;
}

export function devResetPveFirstClear(state: PersistedAppState): PersistedAppState {
  if (!canUseDevCheats(state.profile)) return state;
  const nextState: PersistedAppState = {
    ...state,
    profile: {
      ...state.profile,
      clearedPveIds: [],
      creatorChallengeCleared: false,
    },
  };
  saveLocalState(nextState);
  return nextState;
}

export async function applyBattleOutcome(
  state: PersistedAppState,
  params: {
    mode: BattleMode;
    opponentId: string;
    won: boolean;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
  }
): Promise<{
  nextState: PersistedAppState;
  unlockedCreatorSerial?: number;
  unlockedCreatorCard?: boolean;
  isFirstClear: boolean;
  isTrainingReplay: boolean;
  gainedCoins: number;
  gainedXp: number;
}> {
  let unlockedCreatorSerial: number | undefined;
  let unlockedCreatorCard = false;
  const nextInventory = { ...state.inventory };
  let nextSerialCounter = state.localCreatorSerialCounter;

  if (params.won && params.mode === 'creator_challenge' && !nextInventory[CREATOR_CARD_ID]) {
    let claimedViaSupabase = false;
    let rpcSerialValue: unknown = undefined;
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
        assertNoSupabaseError('auth.getSession (claim_creator_card)', sessionErr);
        if (sessionData.session) {
          claimedViaSupabase = true;
          const { data: rpcSerial, error } = await supabase.rpc('claim_creator_card', {
            p_card_id: CREATOR_CARD_ID,
          });
          if (error) {
            console.error('[Supabase Sync Error]', 'rpc.claim_creator_card', error);
          } else {
            rpcSerialValue = rpcSerial;
          }
        }
      } catch (err) {
        console.error('[Supabase Sync Error]', 'claim_creator_card', err);
      }
    }
    const serial = resolveCreatorCardSerial({
      isTestAccount: Boolean(state.profile.isTestAccount),
      claimedViaSupabase,
      rpcSerial: rpcSerialValue,
      fallbackSerial: nextSerialCounter,
    });
    unlockedCreatorCard = true;
    unlockedCreatorSerial = serial;
    if (!claimedViaSupabase && serial !== undefined) {
      nextSerialCounter += 1;
    }
    nextInventory[CREATOR_CARD_ID] = {
      cardId: CREATOR_CARD_ID,
      copies: 1,
      stage: 1,
      serialNumber: serial,
      unlockedAt: new Date().toISOString(),
    };
  }

  const rewardResolution = resolvePveBattleRewards(state.profile, {
    mode: params.mode,
    opponentId: params.opponentId,
    won: params.won,
    rewardCoins: params.rewardCoins,
    rewardXp: params.rewardXp,
  });

  const totalXp = state.profile.xp + rewardResolution.gainedXp;

  const nextState: PersistedAppState = {
    ...state,
    inventory: nextInventory,
    localCreatorSerialCounter: nextSerialCounter,
    profile: {
      ...state.profile,
      coins: state.profile.coins + rewardResolution.gainedCoins,
      xp: totalXp,
      level: Math.floor(totalXp / 150) + 1,
      winsPve: params.won && params.mode !== 'pvp' ? state.profile.winsPve + 1 : state.profile.winsPve,
      winsPvp: params.won && params.mode === 'pvp' ? state.profile.winsPvp + 1 : state.profile.winsPvp,
      clearedPveIds: rewardResolution.nextClearedPveIds,
      creatorChallengeCleared:
        state.profile.creatorChallengeCleared || (params.won && params.mode === 'creator_challenge'),
    },
  };

  saveLocalState(nextState);
  void enqueueSupabaseSync('syncBattleToSupabase', () =>
    syncBattleToSupabase(nextState, params)
  );
  return {
    nextState,
    unlockedCreatorSerial,
    unlockedCreatorCard,
    isFirstClear: rewardResolution.isFirstClear,
    isTrainingReplay: rewardResolution.isTrainingReplay,
    gainedCoins: rewardResolution.gainedCoins,
    gainedXp: rewardResolution.gainedXp,
  };
}

export function updateActiveDeck(state: PersistedAppState, cardIds: string[]): PersistedAppState {
  const catalog = mergeCatalog(state.customCards);
  const validIds = sanitizeDeckIds(cardIds, state.inventory, catalog);
  const activeId = state.activeDeckId || state.savedDecks[0]?.id || 'deck_principal';
  const nowIso = new Date().toISOString();
  const nextSaved = state.savedDecks.map((d) =>
    d.id === activeId
      ? {
          ...d,
          cardIds: validIds,
          accessoryCardId: sanitizeAccessoryId(d.accessoryCardId ?? null, state.inventory, catalog),
          updatedAt: nowIso,
        }
      : d
  );

  const nextState: PersistedAppState = {
    ...state,
    activeDeckId: activeId,
    activeDeckIds: validIds,
    savedDecks: nextSaved,
  };
  saveLocalState(nextState);
  const updatedDeck = nextSaved.find((d) => d.id === activeId);
  if (updatedDeck) {
    void enqueueSupabaseSync('syncDeckToSupabase', () =>
      syncDeckToSupabase(updatedDeck, true)
    );
  }
  return nextState;
}

export function saveDeck(
  state: PersistedAppState,
  payload: { id?: string; name: string; cardIds: string[]; accessoryCardId?: string | null },
  setAsActive = false
): { nextState: PersistedAppState; savedDeck: SavedDeck } {
  const catalog = mergeCatalog(state.customCards);
  const cleanIds = sanitizeDeckIds(payload.cardIds, state.inventory, catalog);
  const cleanName = payload.name.trim().slice(0, 28) || 'Novo Deck';
  const nowIso = new Date().toISOString();

  const existingIdx = payload.id
    ? state.savedDecks.findIndex((d) => d.id === payload.id)
    : -1;

  const rawAccessoryId =
    payload.accessoryCardId !== undefined
      ? payload.accessoryCardId
      : existingIdx !== -1
      ? state.savedDecks[existingIdx].accessoryCardId ?? null
      : null;
  const cleanAccessoryId = sanitizeAccessoryId(rawAccessoryId, state.inventory, catalog);

  let nextSavedDecks = [...state.savedDecks];
  let savedDeck: SavedDeck;

  if (existingIdx !== -1) {
    savedDeck = {
      ...nextSavedDecks[existingIdx],
      name: cleanName,
      cardIds: cleanIds,
      accessoryCardId: cleanAccessoryId,
      updatedAt: nowIso,
    };
    nextSavedDecks[existingIdx] = savedDeck;
  } else {
    if (nextSavedDecks.length >= MAX_SAVED_DECKS) {
      const target = nextSavedDecks[nextSavedDecks.length - 1];
      savedDeck = {
        ...target,
        name: cleanName,
        cardIds: cleanIds,
        accessoryCardId: cleanAccessoryId,
        updatedAt: nowIso,
      };
      nextSavedDecks[nextSavedDecks.length - 1] = savedDeck;
    } else {
      const newId = payload.id || `deck_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      savedDeck = {
        id: newId,
        name: cleanName,
        cardIds: cleanIds,
        accessoryCardId: cleanAccessoryId,
        updatedAt: nowIso,
      };
      nextSavedDecks = [...nextSavedDecks, savedDeck];
    }
  }

  const nextActiveId =
    setAsActive || !state.activeDeckId ? savedDeck.id : state.activeDeckId;
  const activeDeck =
    nextSavedDecks.find((d) => d.id === nextActiveId) ?? savedDeck;

  const nextState: PersistedAppState = {
    ...state,
    savedDecks: nextSavedDecks,
    activeDeckId: activeDeck.id,
    activeDeckIds: activeDeck.cardIds,
  };
  saveLocalState(nextState);
  void enqueueSupabaseSync('syncDeckToSupabase', () =>
    syncDeckToSupabase(savedDeck, savedDeck.id === activeDeck.id)
  );
  return { nextState, savedDeck };
}

export function selectActiveDeck(state: PersistedAppState, deckId: string): PersistedAppState {
  const found = state.savedDecks.find((d) => d.id === deckId);
  if (!found) return state;
  const nextState: PersistedAppState = {
    ...state,
    activeDeckId: found.id,
    activeDeckIds: found.cardIds,
  };
  saveLocalState(nextState);
  void enqueueSupabaseSync('syncActiveDeckSelectionToSupabase', () =>
    syncActiveDeckSelectionToSupabase(found)
  );
  return nextState;
}

export function deleteSavedDeck(state: PersistedAppState, deckId: string): PersistedAppState {
  if (state.savedDecks.length <= 1) return state;
  const filtered = state.savedDecks.filter((d) => d.id !== deckId);
  if (filtered.length === state.savedDecks.length) return state;

  const nextActive =
    state.activeDeckId === deckId
      ? filtered[0]
      : filtered.find((d) => d.id === state.activeDeckId) ?? filtered[0];

  const nextState: PersistedAppState = {
    ...state,
    savedDecks: filtered,
    activeDeckId: nextActive.id,
    activeDeckIds: nextActive.cardIds,
  };
  saveLocalState(nextState);
  void enqueueSupabaseSync('syncDeleteDeckToSupabase', () =>
    syncDeleteDeckToSupabase(deckId, nextActive)
  );
  return nextState;
}

export function saveAdminCard(state: PersistedAppState, card: CardDefinition): PersistedAppState {
  const filtered = state.customCards.filter((c) => c.id !== card.id);
  const nextState: PersistedAppState = {
    ...state,
    customCards: [...filtered, card],
  };
  saveLocalState(nextState);
  void enqueueSupabaseSync('syncAdminCardToSupabase', () =>
    syncAdminCardToSupabase(card)
  );
  return nextState;
}

export interface RemoteProfileRow {
  id: string;
  display_name: string;
  avatar_url?: string | null;
  level: number;
  xp: number;
  coins: number;
  wins_pve: number;
  wins_pvp: number;
  best_tower_floor?: number | null;
  creator_challenge_cleared: boolean;
  is_admin: boolean;
  is_test_account?: boolean | null;
  has_chosen_starter?: boolean | null;
  last_daily_pack_date?: string | null;
  last_weekly_coin_pack_at?: string | null;
  packs_opened_count?: number | null;
  packs_since_rare?: number | null;
  cleared_pve_ids?: string[] | null;
}

export interface RemoteUserCardRow {
  card_id: string;
  copies: number;
  stage: number;
  serial_number?: number | null;
  unlocked_at: string;
}

export interface RemoteDeckRow {
  id?: string;
  client_deck_id?: string | null;
  name?: string | null;
  card_ids?: string[] | null;
  accessory_card_id?: string | null;
  is_active?: boolean | null;
  updated_at?: string | null;
}

export interface RemoteCardRow {
  id: string;
  season_id: string;
  character_slug: string;
  name: string;
  subtitle?: string | null;
  rarity: CardDefinition['rarity'];
  card_kind?: CardDefinition['cardKind'] | null;
  is_promo: boolean;
  pity_only?: boolean | null;
  is_tier1_base?: boolean | null;
  primary_type: string;
  base_hp: number;
  base_atk: number;
  base_def: number;
  base_spd: number;
  cost?: number | null;
  passive_tier?: CardDefinition['passiveTier'] | null;
  has_taunt?: boolean | null;
  has_shield?: boolean | null;
  has_charge?: boolean | null;
  passive_name: string;
  passive_desc: string;
  moves?: CardDefinition['moves'] | null;
  image_url?: string | null;
}

/**
 * Pure builder that treats Supabase rows as the single source of truth.
 * Never merges local fallback inventory or savedDecks into the authenticated account.
 */
export function buildHydratedStateFromRemote(params: {
  userId: string;
  displayNameFallback: string;
  profileRow: RemoteProfileRow | null;
  userCardsRows: RemoteUserCardRow[] | null;
  deckRows: RemoteDeckRow[] | null;
  remoteCards: RemoteCardRow[] | null;
  wonBattleOpponentIds?: string[];
  devFlags?: DevFlags;
}): PersistedAppState {
  const {
    userId,
    displayNameFallback,
    profileRow,
    userCardsRows,
    deckRows,
    remoteCards,
    wonBattleOpponentIds = [],
    devFlags,
  } = params;

  const isTestAccount = Boolean(profileRow?.is_test_account);
  const inventory: Record<string, UserCardState> = {};
  for (const row of userCardsRows ?? []) {
    inventory[row.card_id] = {
      cardId: row.card_id,
      copies: row.copies,
      stage: row.stage as EvolutionStage,
      serialNumber: getEffectiveCardSerialNumber(row.serial_number, isTestAccount),
      unlockedAt: row.unlocked_at,
    };
  }

  const profileCleared = Array.isArray(profileRow?.cleared_pve_ids)
    ? profileRow.cleared_pve_ids.filter(
        (id) =>
          Boolean(id) &&
          !isWeeklyMutatorStageId(id) &&
          !isTowerStageId(id) &&
          !isDraftStageId(id)
      )
    : [];
  const remoteCleared = Array.from(
    new Set([
      ...profileCleared,
      ...wonBattleOpponentIds.filter(
        (id) =>
          Boolean(id) &&
          !isWeeklyMutatorStageId(id) &&
          !isTowerStageId(id) &&
          !isDraftStageId(id)
      ),
    ])
  );

  const customCards: CardDefinition[] = (remoteCards ?? []).map((r) => ({
    id: r.id,
    seasonId: r.season_id,
    characterSlug: r.character_slug,
    name: r.name,
    subtitle: r.subtitle ?? '',
    rarity: r.rarity,
    cardKind: r.card_kind === 'acessorio' ? 'acessorio' : 'miniao',
    isPromo: Boolean(r.is_promo),
    pityOnly: Boolean(r.pity_only),
    isTier1Base: Boolean(r.is_tier1_base),
    primaryType: isValidElementType(r.primary_type) ? r.primary_type : 'fisico',
    baseHp: r.base_hp,
    baseAtk: r.base_atk,
    baseDef: r.base_def,
    baseSpd: r.base_spd,
    cost:
      typeof r.cost === 'number' && r.cost >= 1 && r.cost <= 6
        ? r.cost
        : calculateCardCost(
            toCompactAttack(r.base_atk),
            toCompactHealth(r.base_hp),
            r.rarity === 'mitica' || r.rarity === 'epica' ? 'strong' : 'light'
          ),
    passiveTier: r.passive_tier ?? 'none',
    hasTaunt: r.has_taunt != null ? Boolean(r.has_taunt) : r.primary_type === 'tanque',
    hasShield: Boolean(r.has_shield),
    hasCharge: Boolean(r.has_charge),
    passiveName: r.passive_name,
    passiveDesc: r.passive_desc,
    moves: Array.isArray(r.moves) ? r.moves : [],
    imageUrl: r.image_url ?? '',
    artStyleKey: r.character_slug,
    lore: r.subtitle ?? 'Carta sincronizada do catálogo Supabase.',
  }));

  const nowIso = new Date().toISOString();
  const savedDecks: SavedDeck[] = (deckRows ?? []).slice(0, MAX_SAVED_DECKS).map((d, idx) => ({
    id:
      (typeof d.client_deck_id === 'string' && d.client_deck_id.trim()) ||
      (typeof d.id === 'string' && d.id.trim()) ||
      `deck_${idx + 1}`,
    name:
      typeof d.name === 'string' && d.name.trim()
        ? d.name.trim().slice(0, 28)
        : `Deck ${idx + 1}`,
    cardIds: Array.isArray(d.card_ids) ? d.card_ids : [],
    accessoryCardId: d.accessory_card_id ?? null,
    updatedAt: typeof d.updated_at === 'string' ? d.updated_at : nowIso,
  }));

  // Diagnóstico não-destrutivo: avisa se houver cartas locais ausentes em public.cards
  // ou IDs em decks salvos que não existem em public.user_cards / catálogo (ex.: FK pendente).
  if (remoteCards && remoteCards.length > 0) {
    const remoteCardIds = new Set(remoteCards.map((c) => c.id));
    const missingInRemoteCards = INITIAL_CARDS.map((c) => c.id).filter(
      (id) => !remoteCardIds.has(id)
    );
    if (missingInRemoteCards.length > 0) {
      console.warn(
        `[AmigoDex Hydration] Carta(s) do catálogo local ausente(s) em public.cards no Supabase (INSERT pendente): ${missingInRemoteCards.join(', ')}`
      );
    }
  }

  const mergedCatalogIds = new Set(mergeCatalog(customCards).map((c) => c.id));
  for (const deck of savedDecks) {
    const missingFromCatalog = Array.from(
      new Set(deck.cardIds.filter((id) => !mergedCatalogIds.has(id)))
    );
    const missingFromInventory = Array.from(
      new Set(deck.cardIds.filter((id) => (inventory[id]?.copies ?? 0) <= 0))
    );
    if (missingFromCatalog.length > 0 || missingFromInventory.length > 0) {
      const parts: string[] = [];
      if (missingFromCatalog.length > 0) {
        parts.push(`ausente(s) no catálogo: ${missingFromCatalog.join(', ')}`);
      }
      if (missingFromInventory.length > 0) {
        parts.push(`ausente(s) em public.user_cards: ${missingFromInventory.join(', ')}`);
      }
      console.warn(
        `[AmigoDex Hydration] Deck "${deck.name}" (${deck.id}) possui carta(s) órfã(s) que serão descartadas na sanitização — ${parts.join(' | ')}. Verifique se há INSERT pendente em public.cards.`
      );
    }
  }

  const activeRemoteRow = (deckRows ?? []).find((d) => Boolean(d.is_active));
  const activeRemoteId = activeRemoteRow
    ? (activeRemoteRow.client_deck_id || activeRemoteRow.id || '').trim()
    : '';
  const activeDeck = resolveActiveDeck(savedDecks, activeRemoteId);

  const hasCards = Object.keys(inventory).length > 0;
  const resolvedHasChosenStarter =
    typeof profileRow?.has_chosen_starter === 'boolean'
      ? profileRow.has_chosen_starter
      : hasCards;

  const nextState: PersistedAppState = {
    profile: {
      id: profileRow?.id ?? userId,
      displayName: profileRow?.display_name ?? displayNameFallback,
      avatarUrl: profileRow?.avatar_url ?? undefined,
      level: profileRow?.level ?? 1,
      xp: profileRow?.xp ?? 0,
      coins: profileRow?.coins ?? 100,
      winsPve: profileRow?.wins_pve ?? 0,
      winsPvp: profileRow?.wins_pvp ?? 0,
      bestTowerFloor:
        typeof profileRow?.best_tower_floor === 'number' &&
        Number.isFinite(profileRow.best_tower_floor)
          ? Math.max(0, Math.floor(profileRow.best_tower_floor))
          : 0,
      creatorChallengeCleared: Boolean(profileRow?.creator_challenge_cleared),
      isAdmin: Boolean(profileRow?.is_admin),
      isTestAccount,
      hasChosenStarter: resolvedHasChosenStarter,
      lastDailyPackDate: profileRow?.last_daily_pack_date ?? null,
      lastWeeklyCoinPackAt: profileRow?.last_weekly_coin_pack_at ?? null,
      packsOpenedCount: profileRow?.packs_opened_count ?? 0,
      packsSinceRare: profileRow?.packs_since_rare ?? 0,
      clearedPveIds: remoteCleared,
    },
    inventory,
    savedDecks,
    activeDeckId: activeDeck?.id ?? '',
    activeDeckIds: activeDeck?.cardIds ?? [],
    customCards,
    localCreatorSerialCounter: 1,
    lastPackPulls: [],
    devFlags: { ...DEFAULT_DEV_FLAGS, ...(devFlags ?? {}) },
  };

  return migrateRemovedVariants(nextState);
}

export interface SupabaseErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

export function assertNoSupabaseError(step: string, error: SupabaseErrorLike | null | undefined): void {
  if (!error) return;
  console.error('[Supabase Sync Error]', step, error);
  const codeSuffix = error.code ? ` (${error.code})` : '';
  throw new Error(`${step}: ${error.message || 'Erro desconhecido no Supabase'}${codeSuffix}`);
}

type SyncErrorListener = (message: string, step: string) => void;
const syncErrorListeners = new Set<SyncErrorListener>();

export function subscribeSupabaseSyncError(listener: SyncErrorListener): () => void {
  syncErrorListeners.add(listener);
  return () => {
    syncErrorListeners.delete(listener);
  };
}

function notifySupabaseSyncError(step: string, err: unknown): void {
  const message =
    err instanceof Error && err.message
      ? err.message
      : `Falha ao sincronizar (${step}).`;
  console.error('[Supabase Sync Error]', step, err);
  for (const listener of syncErrorListeners) {
    try {
      listener(message, step);
    } catch {
      // Ignore UI listener errors
    }
  }
}

let pendingSyncCount = 0;
let syncQueue: Promise<void> = Promise.resolve();

export function hasPendingSupabaseSync(): boolean {
  return pendingSyncCount > 0;
}

export function waitForPendingSupabaseSync(): Promise<void> {
  return syncQueue.catch(() => undefined);
}

function enqueueSupabaseSync(step: string, task: () => Promise<void>): Promise<void> {
  pendingSyncCount += 1;
  const run = syncQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await task();
      } catch (err) {
        notifySupabaseSyncError(step, err);
      } finally {
        pendingSyncCount = Math.max(0, pendingSyncCount - 1);
      }
    });
  syncQueue = run;
  return run;
}

export async function hydrateFromSupabaseIfSignedIn(
  fallbackState: PersistedAppState
): Promise<{
  state: PersistedAppState;
  email?: string;
  skippedDueToPendingSync?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { state: fallbackState };
  }
  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    assertNoSupabaseError('auth.getSession (hydrate)', sessionErr);
    const user = sessionData.session?.user;
    if (!user) {
      return { state: fallbackState };
    }

    if (hasPendingSupabaseSync()) {
      return { state: fallbackState, email: user.email, skippedDueToPendingSync: true };
    }

    const displayNameFallback =
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Desafiante';
    const avatarUrlFallback =
      (user.user_metadata?.avatar_url as string | undefined) || null;

    const [profileRes, userCardsRes, decksRes, remoteCardsRes, wonBattlesRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('user_cards').select('*').eq('user_id', user.id),
      supabase
        .from('decks')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: true }),
      supabase.from('cards').select('*').eq('season_id', SEASON_1_ID),
      supabase
        .from('battles')
        .select('opponent_id, mode')
        .eq('player_id', user.id)
        .eq('won', true)
        .neq('mode', 'pvp'),
    ]);

    if (profileRes.error) {
      console.error('[Supabase Sync Error]', 'hydrate.profiles.select', profileRes.error);
      return { state: fallbackState, email: user.email, error: profileRes.error.message };
    }

    if (userCardsRes.error) {
      console.error('[Supabase Sync Error]', 'hydrate.user_cards.select', userCardsRes.error);
      return { state: fallbackState, email: user.email, error: userCardsRes.error.message };
    }

    if (decksRes.error) {
      console.error('[Supabase Sync Error]', 'hydrate.decks.select', decksRes.error);
    }
    if (remoteCardsRes.error) {
      console.error('[Supabase Sync Error]', 'hydrate.cards.select', remoteCardsRes.error);
    }
    if (wonBattlesRes.error) {
      console.error('[Supabase Sync Error]', 'hydrate.battles.select', wonBattlesRes.error);
    }

    let profileRow = (profileRes.data as RemoteProfileRow | null) ?? null;

    // Se o usuário foi criado antes do trigger existir, tenta criar a linha em public.profiles
    if (!profileRow) {
      const { data: createdProfile, error: upsertProfileErr } = await supabase
        .from('profiles')
        .upsert(
          {
            id: user.id,
            display_name: displayNameFallback,
            avatar_url: avatarUrlFallback,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .maybeSingle();

      assertNoSupabaseError('hydrate.profiles.upsert', upsertProfileErr);
      profileRow = (createdProfile as RemoteProfileRow | null) ?? null;
    }

    const wonBattleOpponentIds = (wonBattlesRes.data ?? [])
      .map((b) => b.opponent_id)
      .filter(Boolean) as string[];

    const hydrated = buildHydratedStateFromRemote({
      userId: user.id,
      displayNameFallback,
      profileRow,
      userCardsRows: (userCardsRes.data as RemoteUserCardRow[] | null) ?? [],
      deckRows: decksRes.error ? null : ((decksRes.data as RemoteDeckRow[] | null) ?? []),
      remoteCards: remoteCardsRes.error
        ? null
        : ((remoteCardsRes.data as RemoteCardRow[] | null) ?? []),
      wonBattleOpponentIds,
      devFlags: fallbackState.devFlags,
    });

    return { state: hydrated, email: user.email };
  } catch (err) {
    console.error('[Supabase Sync Error]', 'hydrateFromSupabaseIfSignedIn', err);
    return {
      state: fallbackState,
      error: err instanceof Error ? err.message : 'Erro ao carregar dados da nuvem.',
    };
  }
}

async function syncStarterChoiceToSupabase(
  item: UserCardState,
  displayNameFallback?: string,
  avatarUrlFallback?: string
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (starter)', sessionErr);
  const user = data.session?.user;
  const uid = user?.id;
  if (!uid) return;

  const { data: updatedProfile, error: updateProfileErr } = await supabase
    .from('profiles')
    .update({ has_chosen_starter: true })
    .eq('id', uid)
    .select('id')
    .maybeSingle();
  assertNoSupabaseError('syncStarterChoice.profiles.update', updateProfileErr);

  if (!updatedProfile) {
    const resolvedName =
      displayNameFallback ||
      (user?.user_metadata?.full_name as string | undefined) ||
      user?.email?.split('@')[0] ||
      'Desafiante';
    const resolvedAvatar =
      avatarUrlFallback ||
      (user?.user_metadata?.avatar_url as string | undefined) ||
      null;
    const { error: upsertProfileErr } = await supabase.from('profiles').upsert(
      {
        id: uid,
        display_name: resolvedName,
        avatar_url: resolvedAvatar,
        has_chosen_starter: true,
      },
      { onConflict: 'id' }
    );
    assertNoSupabaseError('syncStarterChoice.profiles.upsert', upsertProfileErr);
  }

  await syncUserCardToSupabase(item);
}

async function syncPackToSupabase(
  state: PersistedAppState,
  source: 'daily' | 'coins',
  pulls: PackPullItem[]
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (pack)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  const { error: insertPackErr } = await supabase.from('pack_openings').insert({
    user_id: uid,
    source: source === 'daily' ? 'daily' : 'coins',
    card_ids: pulls.map((p) => p.card.id),
  });
  assertNoSupabaseError('syncPack.pack_openings.insert', insertPackErr);

  const { error: updateProfileErr } = await supabase
    .from('profiles')
    .update({
      coins: state.profile.coins,
      xp: state.profile.xp,
      level: state.profile.level,
      last_daily_pack_date: state.profile.lastDailyPackDate,
      last_weekly_coin_pack_at: state.profile.lastWeeklyCoinPackAt,
      packs_opened_count: state.profile.packsOpenedCount,
      packs_since_rare: state.profile.packsSinceRare,
    })
    .eq('id', uid);
  assertNoSupabaseError('syncPack.profiles.update', updateProfileErr);

  for (const pull of pulls) {
    const item = state.inventory[pull.card.id];
    if (item) await syncUserCardToSupabase(item);
  }
}

async function syncUserCardToSupabase(item: UserCardState) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (user_card)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  const { error: upsertErr } = await supabase.from('user_cards').upsert(
    {
      user_id: uid,
      card_id: item.cardId,
      copies: item.copies,
      stage: item.stage,
      serial_number: item.serialNumber ?? null,
    },
    { onConflict: 'user_id,card_id' }
  );
  assertNoSupabaseError(`syncUserCard.upsert (${item.cardId})`, upsertErr);
}

async function syncDeckToSupabase(deck: SavedDeck, isActive: boolean) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (deck)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  if (isActive) {
    const { error: deactivateErr } = await supabase
      .from('decks')
      .update({ is_active: false })
      .eq('user_id', uid)
      .neq('client_deck_id', deck.id);
    assertNoSupabaseError('syncDeck.decks.deactivateOthers', deactivateErr);
  }

  const { error: upsertErr } = await supabase.from('decks').upsert(
    {
      user_id: uid,
      client_deck_id: deck.id,
      name: deck.name,
      card_ids: deck.cardIds,
      accessory_card_id: deck.accessoryCardId ?? null,
      is_active: isActive,
      updated_at: deck.updatedAt,
    },
    { onConflict: 'user_id,client_deck_id' }
  );
  assertNoSupabaseError('syncDeck.decks.upsert', upsertErr);
}

async function syncActiveDeckSelectionToSupabase(activeDeck: SavedDeck) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (active_deck)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  const { error: deactivateErr } = await supabase
    .from('decks')
    .update({ is_active: false })
    .eq('user_id', uid)
    .neq('client_deck_id', activeDeck.id);
  assertNoSupabaseError('syncActiveDeck.decks.deactivateOthers', deactivateErr);

  const { error: upsertErr } = await supabase.from('decks').upsert(
    {
      user_id: uid,
      client_deck_id: activeDeck.id,
      name: activeDeck.name,
      card_ids: activeDeck.cardIds,
      accessory_card_id: activeDeck.accessoryCardId ?? null,
      is_active: true,
      updated_at: activeDeck.updatedAt,
    },
    { onConflict: 'user_id,client_deck_id' }
  );
  assertNoSupabaseError('syncActiveDeck.decks.upsert', upsertErr);
}

async function syncDeleteDeckToSupabase(deletedDeckId: string, nextActiveDeck: SavedDeck) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (delete_deck)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  const { error: deleteErr } = await supabase
    .from('decks')
    .delete()
    .eq('user_id', uid)
    .eq('client_deck_id', deletedDeckId);
  assertNoSupabaseError('syncDeleteDeck.decks.delete', deleteErr);

  await syncActiveDeckSelectionToSupabase(nextActiveDeck);
}

async function syncBattleToSupabase(
  state: PersistedAppState,
  params: { mode: BattleMode; opponentId: string; won: boolean; turns: number }
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error: sessionErr } = await supabase.auth.getSession();
  assertNoSupabaseError('auth.getSession (battle)', sessionErr);
  const uid = data.session?.user?.id;
  if (!uid) return;

  const { error: insertBattleErr } = await supabase.from('battles').insert({
    player_id: uid,
    mode: params.mode,
    opponent_id: params.opponentId,
    won: params.won,
    turns: normalizePveRounds(params.turns),
  });
  assertNoSupabaseError('syncBattle.battles.insert', insertBattleErr);

  const { error: updateProfileErr } = await supabase
    .from('profiles')
    .update({
      level: state.profile.level,
      xp: state.profile.xp,
      coins: state.profile.coins,
      wins_pve: state.profile.winsPve,
      wins_pvp: state.profile.winsPvp,
      creator_challenge_cleared: state.profile.creatorChallengeCleared,
      cleared_pve_ids: state.profile.clearedPveIds,
    })
    .eq('id', uid);
  assertNoSupabaseError('syncBattle.profiles.update', updateProfileErr);

  if (
    params.won &&
    params.mode !== 'pvp' &&
    !state.profile.isTestAccount &&
    !isTowerStageId(params.opponentId) &&
    !isDraftStageId(params.opponentId)
  ) {
    await recordPveStageClear(params.opponentId, normalizePveRounds(params.turns));
  }
}

async function syncAdminCardToSupabase(card: CardDefinition) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error: upsertErr } = await supabase.from('cards').upsert({
    id: card.id,
    season_id: card.seasonId,
    character_slug: card.characterSlug,
    name: card.name,
    subtitle: card.subtitle,
    rarity: card.rarity,
    card_kind: card.cardKind ?? 'miniao',
    is_promo: card.isPromo,
    pity_only: Boolean(card.pityOnly),
    is_tier1_base: Boolean(card.isTier1Base),
    primary_type: card.primaryType,
    secondary_type: null,
    base_hp: card.baseHp,
    base_atk: card.baseAtk,
    base_def: card.baseDef,
    base_spd: card.baseSpd,
    cost: card.cost,
    passive_tier: card.passiveTier ?? 'none',
    has_taunt: Boolean(card.hasTaunt),
    has_shield: Boolean(card.hasShield),
    has_charge: Boolean(card.hasCharge),
    passive_name: card.passiveName,
    passive_desc: card.passiveDesc,
    moves: card.moves ?? [],
    image_url: card.imageUrl ?? '',
  });
  assertNoSupabaseError('syncAdminCard.cards.upsert', upsertErr);
}
