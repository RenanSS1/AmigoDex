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
  sanitizeAccessoryId,
  sanitizeDeckIds,
  type SavedDeck,
} from '../game/decks';
import { getStarterEligibleCards } from '../game/onboarding';
import type {
  BattleMode,
  CardDefinition,
  EvolutionStage,
  PackPullItem,
  PlayerProfile,
  UserCardState,
} from '../game/types';
import { isSupabaseConfigured, supabase } from './supabase';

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

export function getEffectiveDevFlags(
  state: Pick<PersistedAppState, 'profile' | 'devFlags'>,
  isProd: boolean = isProdEnvironment()
): DevFlags {
  const raw: DevFlags = {
    ...DEFAULT_DEV_FLAGS,
    ...(state.devFlags ?? {}),
  };
  if (!canUseDevCheats(state.profile, isProd)) {
    return {
      ...raw,
      devInfinitePacks: false,
      devFreeEvolution: false,
    };
  }
  return raw;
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

  const activeDeck =
    savedDecks.find((d) => d.id === state.activeDeckId) ?? savedDecks[0] ?? null;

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
      isAdmin: true,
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
      ? parsed.profile.clearedPveIds
      : [];
    const normalizedCleared =
      parsed.profile.creatorChallengeCleared && !existingCleared.includes('creator_challenge')
        ? [...existingCleared, 'creator_challenge']
        : existingCleared;

    const normalizedState = migrateRemovedVariants({
      ...parsed,
      devFlags: {
        ...DEFAULT_DEV_FLAGS,
        ...(parsed.devFlags ?? {}),
      },
      profile: {
        ...parsed.profile,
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
  syncUserCardToSupabase(nextCardState).catch(() => {});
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
    syncPackToSupabase(nextState, source, pulls).catch(() => {});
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
    syncUserCardToSupabase(nextState.inventory[cardId]).catch(() => {});
  }
  return { nextState, newStage: nextStage };
}

// === LOCAL-ONLY DEV / TEST HELPERS (never write to Supabase) ===

export function updateDevFlags(
  state: PersistedAppState,
  patch: Partial<DevFlags>
): PersistedAppState {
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
  const catalog = mergeCatalog(state.customCards);
  const includeCreator = Boolean(options?.includeCreatorPromo);
  const nextInventory: Record<string, UserCardState> = { ...state.inventory };
  let nextSerialCounter = state.localCreatorSerialCounter;
  const nowIso = new Date().toISOString();

  for (const card of catalog) {
    if (card.isPromo && !includeCreator) continue;
    if (!nextInventory[card.id]) {
      const serial = card.id === CREATOR_CARD_ID ? nextSerialCounter++ : undefined;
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
  isFirstClear: boolean;
  isTrainingReplay: boolean;
  gainedCoins: number;
  gainedXp: number;
}> {
  let unlockedCreatorSerial: number | undefined;
  const nextInventory = { ...state.inventory };
  let nextSerialCounter = state.localCreatorSerialCounter;

  if (params.won && params.mode === 'creator_challenge' && !nextInventory[CREATOR_CARD_ID]) {
    let serial = nextSerialCounter;
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session) {
          const { data: rpcSerial, error } = await supabase.rpc('claim_creator_card', {
            p_card_id: CREATOR_CARD_ID,
          });
          if (!error && typeof rpcSerial === 'number') {
            serial = rpcSerial;
          }
        }
      } catch {
        // Fallback to local serial
      }
    }
    unlockedCreatorSerial = serial;
    nextSerialCounter += 1;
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
  syncBattleToSupabase(nextState, params).catch(() => {});
  return {
    nextState,
    unlockedCreatorSerial,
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
  syncDeckToSupabase(validIds).catch(() => {});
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
  syncDeckToSupabase(activeDeck.cardIds).catch(() => {});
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
  syncDeckToSupabase(found.cardIds).catch(() => {});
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
  syncDeckToSupabase(nextActive.cardIds).catch(() => {});
  return nextState;
}

export function saveAdminCard(state: PersistedAppState, card: CardDefinition): PersistedAppState {
  const filtered = state.customCards.filter((c) => c.id !== card.id);
  const nextState: PersistedAppState = {
    ...state,
    customCards: [...filtered, card],
  };
  saveLocalState(nextState);
  syncAdminCardToSupabase(card).catch(() => {});
  return nextState;
}

export async function hydrateFromSupabaseIfSignedIn(
  fallbackState: PersistedAppState
): Promise<{ state: PersistedAppState; email?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { state: fallbackState };
  }
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) {
      return { state: fallbackState };
    }

    const [
      { data: profileRow },
      { data: userCardsRows },
      { data: deckRow },
      { data: remoteCards },
      { data: wonBattlesRows },
      { data: weeklyPackRows },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('user_cards').select('*').eq('user_id', user.id),
      supabase.from('decks').select('*').eq('user_id', user.id).eq('is_active', true).maybeSingle(),
      supabase.from('cards').select('*').eq('season_id', SEASON_1_ID),
      supabase.from('battles').select('opponent_id').eq('player_id', user.id).eq('won', true),
      supabase
        .from('pack_openings')
        .select('created_at')
        .eq('user_id', user.id)
        .eq('source', 'pve_reward')
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    const inventory: Record<string, UserCardState> = { ...fallbackState.inventory };
    if (userCardsRows && userCardsRows.length > 0) {
      for (const row of userCardsRows) {
        inventory[row.card_id] = {
          cardId: row.card_id,
          copies: row.copies,
          stage: row.stage as EvolutionStage,
          serialNumber: row.serial_number ?? undefined,
          unlockedAt: row.unlocked_at,
        };
      }
    }

    const remoteCleared = Array.from(
      new Set([
        ...(fallbackState.profile.clearedPveIds ?? []),
        ...((wonBattlesRows ?? []).map((b) => b.opponent_id).filter(Boolean) as string[]),
      ])
    );

    const lastWeeklyFromDb = weeklyPackRows?.[0]?.created_at ?? null;

    const customCards: CardDefinition[] = (remoteCards ?? []).map((r) => ({
      id: r.id,
      seasonId: r.season_id,
      characterSlug: r.character_slug,
      name: r.name,
      subtitle: r.subtitle ?? '',
      rarity: r.rarity,
      isPromo: r.is_promo,
      isTier1Base: false,
      primaryType: isValidElementType(r.primary_type) ? r.primary_type : 'fisico',
      baseHp: r.base_hp,
      baseAtk: r.base_atk,
      baseDef: r.base_def,
      baseSpd: r.base_spd,
      cost: calculateCardCost(
        toCompactAttack(r.base_atk),
        toCompactHealth(r.base_hp),
        r.rarity === 'mitica' || r.rarity === 'epica' ? 'strong' : 'light'
      ),
      hasTaunt: r.primary_type === 'tanque',
      passiveName: r.passive_name,
      passiveDesc: r.passive_desc,
      moves: Array.isArray(r.moves) ? r.moves : [],
      imageUrl: r.image_url,
      artStyleKey: r.character_slug,
      lore: r.subtitle ?? 'Carta sincronizada do catálogo Supabase.',
    }));

    const nextState: PersistedAppState = {
      ...fallbackState,
      inventory,
      customCards: customCards.length > 0 ? customCards : fallbackState.customCards,
      activeDeckIds:
        deckRow?.card_ids && deckRow.card_ids.length > 0
          ? deckRow.card_ids
          : fallbackState.activeDeckIds,
      profile: profileRow
        ? {
            ...fallbackState.profile,
            id: profileRow.id,
            displayName: profileRow.display_name,
            avatarUrl: profileRow.avatar_url ?? undefined,
            level: profileRow.level,
            xp: profileRow.xp,
            coins: profileRow.coins,
            winsPve: profileRow.wins_pve,
            winsPvp: profileRow.wins_pvp,
            creatorChallengeCleared: profileRow.creator_challenge_cleared,
            isAdmin: profileRow.is_admin,
            clearedPveIds: remoteCleared,
            lastWeeklyCoinPackAt: lastWeeklyFromDb ?? fallbackState.profile.lastWeeklyCoinPackAt,
            hasChosenStarter:
              fallbackState.profile.hasChosenStarter || Object.keys(inventory).length > 0,
          }
        : {
            ...fallbackState.profile,
            clearedPveIds: remoteCleared,
            lastWeeklyCoinPackAt: lastWeeklyFromDb ?? fallbackState.profile.lastWeeklyCoinPackAt,
            hasChosenStarter:
              fallbackState.profile.hasChosenStarter || Object.keys(inventory).length > 0,
          },
    };

    return { state: migrateRemovedVariants(nextState), email: user.email };
  } catch {
    return { state: fallbackState };
  }
}

async function syncPackToSupabase(
  state: PersistedAppState,
  source: 'daily' | 'coins',
  pulls: PackPullItem[]
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return;

  await supabase.from('pack_openings').insert({
    user_id: uid,
    source: source === 'daily' ? 'daily' : 'pve_reward',
    card_ids: pulls.map((p) => p.card.id),
  });

  await supabase
    .from('profiles')
    .update({
      coins: state.profile.coins,
      xp: state.profile.xp,
      level: state.profile.level,
    })
    .eq('id', uid);

  for (const pull of pulls) {
    const item = state.inventory[pull.card.id];
    if (item) await syncUserCardToSupabase(item);
  }
}

async function syncUserCardToSupabase(item: UserCardState) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return;

  await supabase.from('user_cards').upsert(
    {
      user_id: uid,
      card_id: item.cardId,
      copies: item.copies,
      stage: item.stage,
      serial_number: item.serialNumber ?? null,
    },
    { onConflict: 'user_id,card_id' }
  );
}

async function syncDeckToSupabase(cardIds: string[]) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return;

  await supabase.from('decks').upsert({
    user_id: uid,
    name: 'Deck Principal',
    card_ids: cardIds,
    is_active: true,
  });
}

async function syncBattleToSupabase(
  state: PersistedAppState,
  params: { mode: BattleMode; opponentId: string; won: boolean; turns: number }
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return;

  await supabase.from('battles').insert({
    player_id: uid,
    mode: params.mode,
    opponent_id: params.opponentId,
    won: params.won,
    turns: params.turns,
  });

  await supabase
    .from('profiles')
    .update({
      level: state.profile.level,
      xp: state.profile.xp,
      coins: state.profile.coins,
      wins_pve: state.profile.winsPve,
      wins_pvp: state.profile.winsPvp,
      creator_challenge_cleared: state.profile.creatorChallengeCleared,
    })
    .eq('id', uid);
}

async function syncAdminCardToSupabase(card: CardDefinition) {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('cards').upsert({
    id: card.id,
    season_id: card.seasonId,
    character_slug: card.characterSlug,
    name: card.name,
    subtitle: card.subtitle,
    rarity: card.rarity,
    is_promo: card.isPromo,
    primary_type: card.primaryType,
    secondary_type: null,
    base_hp: card.baseHp,
    base_atk: card.baseAtk,
    base_def: card.baseDef,
    base_spd: card.baseSpd,
    passive_name: card.passiveName,
    passive_desc: card.passiveDesc,
    moves: card.moves,
    image_url: card.imageUrl ?? '',
  });
}
