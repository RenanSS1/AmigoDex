import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENT_LIST, ELEMENT_META, SYNERGY_THRESHOLD, isValidElementType } from './elements';
import {
  AMIZADE_CARD_ID,
  CREATOR_CARD_ID,
  INITIAL_CARDS,
  OPPONENT_PRESETS,
  RARITY_META,
} from './cards';
import { calculateCardCost } from './cardCost';
import {
  getMaxEligibleStage,
  getNextStageInfo,
  getScaledStats,
  toCompactAttack,
  toCompactHealth,
} from './evolution';
import { generateBoosterPack, getPackEligiblePool } from './packs';
import {
  applyBattleOutcome,
  applyPackOpening,
  buildHydratedStateFromRemote,
  chooseStarterCard,
  createStarterState,
  deleteSavedDeck,
  devUnlockAllCards,
  getEffectiveCardSerialNumber,
  migrateRemovedVariants,
  resolveCreatorCardSerial,
  saveDeck,
  selectActiveDeck,
  type PersistedAppState,
} from '../services/repository';
import {
  MAX_SAVED_DECKS,
  computeManaCurve,
  getMaxDeckCopiesForCard,
  isDeckBattleReady,
  sanitizeAccessoryId,
} from './decks';
import {
  BATTLE_TUTORIAL_STORAGE_KEY,
  hasSeenBattleTutorial,
  markBattleTutorialSeen,
} from './battleTutorial';
import {
  getDeckReadinessGuidance,
  getStarterEligibleCards,
  getUsableDeckCardCount,
} from './onboarding';
import {
  WEEKLY_COIN_PACK_COOLDOWN_MS,
  canBuyWeeklyCoinPack,
  canClaimDailyPack,
  formatCountdownHMS,
  getLocalDayKey,
  getMsUntilNextDailyPack,
  resolvePveBattleRewards,
} from './economy';
import {
  CAROUSEL_PACK_THEMES,
  evaluateTearRelease,
  getCarouselSignedOffset,
  wrapCarouselIndex,
} from './packGesture';
import {
  DEFAULT_ALBUM_PREFS,
  loadAlbumPreferences,
  saveAlbumPreferences,
  sanitizeAlbumPreferences,
} from './albumPrefs';
import {
  formatWeeklyMutatorCountdown,
  getWeeklyMutatorChallenge,
  getWeeklyMutatorRules,
  getWeeklyMutatorWeekInfo,
  isWeeklyMutatorPairAllowed,
  isWeeklyMutatorStageId,
  loadLocalWeeklyMutatorRecord,
  saveLocalWeeklyMutatorRecord,
  WEEKLY_MUTATORS,
} from './weeklyMutator';
import { NEUTRAL_CARD_TILT, computeCardTilt } from './cardTilt';
import {
  DRAFT_DECK_SIZE,
  DRAFT_LOW_COST_MAX,
  DRAFT_MAX_COPIES_PER_CARD,
  DRAFT_OPTIONS_PER_ROUND,
  DRAFT_STAGE_ID,
  createDraftSession,
  generateDraftRoundOptions,
  generateRandomBotDraftDeck,
  getDraftEligiblePool,
  isDraftComplete,
  isDraftLowCostRound,
  isDraftStageId,
  pickDraftCard,
  toDraftDeckEntries,
} from './draftMode';
import {
  TOWER_RUN_STORAGE_KEY,
  advanceTowerRunWithBuff,
  aggregateTowerBuffs,
  clearActiveTowerRun,
  completeTowerFloorVictory,
  countActiveTowerBuffs,
  createTowerRun,
  formatStackedTowerBuffLabel,
  getTowerBuffById,
  getTowerEnemyScaling,
  getTowerFloorStageId,
  isTowerStageId,
  loadActiveTowerRun,
  resolveCanonicalTowerBuff,
  rollTowerBuffChoices,
  saveActiveTowerRun,
  summarizeActiveTowerBuffs,
} from './towerMode';
import { findPlayerTowerRank, mapTowerRankingRows } from '../services/tower';
import {
  chooseNextAiAction,
  concedeMatch,
  createArenaMatch,
  createTowerFloorMatch,
  endTurn,
  executeAttack,
  getActiveSynergies,
  getCardBaseCompactStats,
  getEffectiveAttack,
  getValidAttackTargets,
  hasSynergy,
  isOutOfResources,
  makePowerCrystalCard,
  playHandCard,
  resolveMatchOutcome,
  type BoardMinion,
  type HandCard,
} from './arenaEngine';
import {
  PASSIVE_ANIM_TIMINGS,
  PASSIVE_ANIM_TOTAL_MS,
  buildPassiveAnimationSteps,
  classifyPassiveEffectType,
  computeProjectileArc,
  getEffectivePassiveTimings,
} from './passiveAnimation';
import { sanitizeDeckIds } from '../services/repository';
import {
  capturePendingRoomFromUrl,
  consumePendingRoomCode,
  formatFriendlySyncError,
  resolveHydrationOutcome,
  resolvePostSyncDestination,
  type StorageLike,
} from '../services/authGate';
import { PVP_PENDING_INVITE_STORAGE_KEY } from '../services/pvp';
import {
  ROOM_CODE_ALPHABET,
  createSeededRng,
  generateMatchSeed,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from './seededRng';
import {
  PVP_EMOTES,
  PVP_EMOTE_COOLDOWN_MS,
  buildPvpDeckSnapshot,
  buildPvpShareUrl,
  buildPvpWhatsAppUrl,
  canSendPvpEmote,
  findPlayerRankingPosition,
  formatRelativeTimePtBr,
  getPvpEmoteById,
  mapOpenRoomRows,
  mapRankingRows,
  mapRecentMatchRows,
  reconstructPvpMatchState,
  reducePvpRematchState,
  type PvpActionPayload,
  type PvpActionRow,
  type PvpRoomRow,
} from '../services/pvp';
import {
  formatPveClearCountLabel,
  formatPveRoundsCompact,
  formatPveRoundsLabel,
  groupPveStageClearsByStage,
  mapPveStageClearRows,
  mergeLocalPveStageClear,
  normalizePveRounds,
} from '../services/pveClears';
import {
  DAILY_MISSION_REWARD,
  DAILY_SHOP_PURCHASE_LIMIT,
  DAILY_SHOP_REROLL_LIMIT,
  DAILY_SHOP_SECOND_REROLL_COST,
  DAILY_SHOP_SLOT_COUNT,
  SHOP_WEIGHT_BY_COST,
  WEEKLY_MISSION_COIN_CAP,
  WEEKLY_MISSION_REWARD,
  buyLocalDailyShopCard,
  claimLocalMission,
  createEmptyLocalLedger,
  devResetLocalDailyShop,
  ensureLocalShopAndMissionsForDate,
  generateDailyShopOffers,
  getClaimableMissionCount,
  getDailyShopRerollCost,
  getMondayWeekKey,
  getShopBucketWeight,
  getShopCardPrice,
  getShopEligiblePool,
  getShopOfferPurchaseStatus,
  getShopRerollStatus,
  hasClaimableMission,
  isCardEligibleForShop,
  recordLocalBattleForMissions,
  rerollLocalDailyShop,
  toShopAndMissionsState,
} from './shopMissions';
import { mapShopAndMissionsRpcPayload } from '../services/shopMissions';
import type { CardDefinition, PlayerProfile } from './types';

function makeTestProfile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return {
    id: 'test-player',
    displayName: 'Test',
    level: 1,
    xp: 0,
    coins: 200,
    winsPve: 0,
    winsPvp: 0,
    creatorChallengeCleared: false,
    isAdmin: false,
    isTestAccount: false,
    lastDailyPackDate: null,
    lastWeeklyCoinPackAt: null,
    clearedPveIds: [],
    packsOpenedCount: 0,
    packsSinceRare: 0,
    hasChosenStarter: true,
    ...overrides,
  };
}

test('Single-type 4-class system (tanque, fisico, suporte, magia) and exact catalog type assignments', () => {
  assert.deepEqual(ELEMENT_LIST, ['tanque', 'fisico', 'suporte', 'magia']);
  assert.equal(SYNERGY_THRESHOLD, 2);
  assert.equal(ELEMENT_META.tanque.label, 'Tanque');
  assert.equal(ELEMENT_META.fisico.label, 'Físico');
  assert.equal(ELEMENT_META.suporte.label, 'Suporte');
  assert.equal(ELEMENT_META.magia.label, 'Magia');

  assert.equal(isValidElementType('tanque'), true);
  assert.equal(isValidElementType('fisico'), true);
  assert.equal(isValidElementType('suporte'), true);
  assert.equal(isValidElementType('magia'), true);
  assert.equal(isValidElementType('caos'), false);
  assert.equal(isValidElementType('hype'), false);

  const expectedTypes: Record<string, string> = {
    pinto_t1: 'tanque',
    thomas_t1: 'tanque',
    yago_t1: 'tanque',
    leonardo_ceschin: 'tanque',
    jonathan_t1: 'fisico',
    enrico: 'fisico',
    erick_gordao_t1: 'fisico',
    daniel_frodo_t1: 'fisico',
    victor_t1: 'fisico',
    maga_t1: 'suporte',
    matheus_jean_t1: 'suporte',
    vinicius_cintra_t1: 'suporte',
    davisao_t1: 'suporte',
    matheux_t1: 'suporte',
    renan_sousa_t1: 'magia',
    juka_t1: 'magia',
    rafael_foscolo_t1: 'magia',
    [CREATOR_CARD_ID]: 'magia',
    [AMIZADE_CARD_ID]: 'suporte',
  };

  for (const card of INITIAL_CARDS) {
    assert.equal(card.primaryType, expectedTypes[card.id], `${card.id} must have expected single type`);
    assert.equal('secondaryType' in card, false, `${card.id} must not have secondaryType`);
    for (const move of card.moves ?? []) {
      assert.equal(move.type, card.primaryType, `Move ${move.id} must match card primaryType`);
    }
  }
});

test('Evolution stages follow E1:1, E2:3, E3:7, E4:12 thresholds and are 100% cosmetic', () => {
  assert.equal(getMaxEligibleStage(1), 1);
  assert.equal(getMaxEligibleStage(2), 1);
  assert.equal(getMaxEligibleStage(3), 2);
  assert.equal(getMaxEligibleStage(6), 2);
  assert.equal(getMaxEligibleStage(7), 3);
  assert.equal(getMaxEligibleStage(11), 3);
  assert.equal(getMaxEligibleStage(12), 4);

  const next = getNextStageInfo(1, 2);
  assert.equal(next.nextStage, 2);
  assert.equal(next.remainingCopies, 1);
  assert.equal(next.canEvolveNow, false);

  const readyToEvolve = getNextStageInfo(1, 3);
  assert.equal(readyToEvolve.nextStage, 2);
  assert.equal(readyToEvolve.remainingCopies, 0);
  assert.equal(readyToEvolve.canEvolveNow, true);

  const maxed = getNextStageInfo(4, 12);
  assert.equal(maxed.nextStage, null);
  assert.equal(maxed.remainingCopies, 0);
  assert.equal(maxed.canEvolveNow, false);

  const card = INITIAL_CARDS.find((c) => c.baseAtk >= 3 && c.baseHp >= 3) ?? INITIAL_CARDS[0];
  const e1 = getScaledStats(card, 1);
  const e4 = getScaledStats(card, 4);
  assert.equal(e4.hp, e1.hp);
  assert.equal(e4.atk, e1.atk);
  assert.equal(e4.def, e1.def);
  assert.equal(e4.spd, e1.spd);
});

test('Creator Promo card NEVER drops in booster packs, Amizade is pity-only (1x per account on 5th pack), and pity guarantees Rare+ when available', () => {
  const pool = getPackEligiblePool(INITIAL_CARDS);
  assert.equal(
    pool.some((c) => c.id === CREATOR_CARD_ID),
    false,
    'Promo card must be excluded from pack pool'
  );
  assert.equal(
    pool.some((c) => c.id === AMIZADE_CARD_ID),
    false,
    'pityOnly card (Amizade) must be excluded from random pack pool'
  );

  // Pure-comum catalog safely falls back to 'comum' without errors
  const comumOnlyCatalog = INITIAL_CARDS.filter((c) => c.rarity === 'comum' || c.isPromo);
  for (let i = 0; i < 200; i++) {
    const { pulls } = generateBoosterPack(comumOnlyCatalog, {}, 4);
    assert.equal(pulls.length, 4);
    for (const item of pulls) {
      assert.notEqual(item.card.id, CREATOR_CARD_ID);
      assert.equal(item.card.isPromo, false);
      assert.equal(item.card.rarity, 'comum');
    }
  }

  // packsSinceRare between 0 and 3: Amizade NEVER appears in any slot (and Creator Promo never appears)
  for (let packsSinceRare = 0; packsSinceRare <= 3; packsSinceRare++) {
    for (let i = 0; i < 50; i++) {
      const { pulls } = generateBoosterPack(INITIAL_CARDS, {}, packsSinceRare);
      assert.equal(pulls.length, 4);
      for (const item of pulls) {
        assert.notEqual(item.card.id, AMIZADE_CARD_ID, `Amizade must never drop with packsSinceRare=${packsSinceRare}`);
        assert.notEqual(item.card.id, CREATOR_CARD_ID);
        assert.equal(item.card.isPromo, false);
      }
    }
  }

  // packsSinceRare = 4 WITHOUT Amizade in inventory: Slot 4 delivers exactly Amizade and pulledRareOrHigher === true
  for (let i = 0; i < 100; i++) {
    const { pulls, pulledRareOrHigher } = generateBoosterPack(INITIAL_CARDS, {}, 4);
    assert.equal(pulls.length, 4);
    assert.equal(pulledRareOrHigher, true);
    assert.equal(pulls[3].card.id, AMIZADE_CARD_ID, 'Slot 4 must guarantee Amizade on 5th pack when not owned');
    for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
      assert.notEqual(pulls[slotIdx].card.id, AMIZADE_CARD_ID);
    }
    for (const item of pulls) {
      assert.notEqual(item.card.id, CREATOR_CARD_ID);
      assert.equal(item.card.isPromo, false);
    }
  }

  // packsSinceRare = 4 WITH Amizade already in inventory (copies: 1): Amizade NEVER drops again
  const inventoryWithAmizade = {
    [AMIZADE_CARD_ID]: {
      cardId: AMIZADE_CARD_ID,
      copies: 1,
      stage: 1 as const,
      unlockedAt: '2026-12-01T00:00:00.000Z',
    },
  };
  for (let i = 0; i < 100; i++) {
    const { pulls } = generateBoosterPack(INITIAL_CARDS, inventoryWithAmizade, 4);
    assert.equal(pulls.length, 4);
    for (const item of pulls) {
      assert.notEqual(item.card.id, AMIZADE_CARD_ID, 'Amizade must not drop again once owned');
      assert.notEqual(item.card.id, CREATOR_CARD_ID);
      assert.equal(item.card.isPromo, false);
    }
  }

  // When other 'rara'/'epica' cards exist in the catalog, pity at packsSinceRare=4 still guarantees Rara+ even after Amizade is owned
  const catalogWithVariants = [
    ...INITIAL_CARDS,
    { ...INITIAL_CARDS[0], id: 'mock_rara', isPromo: false, rarity: 'rara' as const },
    { ...INITIAL_CARDS[1], id: 'mock_epica', isPromo: false, rarity: 'epica' as const },
  ];
  for (let i = 0; i < 100; i++) {
    const { pulls, pulledRareOrHigher } = generateBoosterPack(catalogWithVariants, inventoryWithAmizade, 4);
    assert.equal(pulls.length, 4);
    assert.equal(pulledRareOrHigher, true, 'Pity at packsSinceRare=4 must guarantee Rara+ when available');
    assert.equal(
      pulls.some((p) => ['rara', 'epica'].includes(p.card.rarity)),
      true
    );
    for (const item of pulls) {
      assert.notEqual(item.card.id, AMIZADE_CARD_ID);
      assert.notEqual(item.card.id, CREATOR_CARD_ID);
    }
  }
});

test('Catalog has 17 Tier 1/base characters, 1 Mythic Creator, and 1 Accessory (19 cards total)', () => {
  assert.equal(INITIAL_CARDS.length, 19);

  const countsBySlug = new Map<string, number>();
  for (const c of INITIAL_CARDS) {
    countsBySlug.set(c.characterSlug, (countsBySlug.get(c.characterSlug) ?? 0) + 1);
  }

  assert.equal(countsBySlug.size, 18);
  for (const [slug, count] of countsBySlug.entries()) {
    if (slug === 'renan_sousa') {
      assert.equal(count, 2, 'renan_sousa must have base + Mythic Creator version');
    } else {
      assert.equal(count, 1, `${slug} must not have duplicate versions`);
    }
  }

  const amizade = INITIAL_CARDS.find((c) => c.id === AMIZADE_CARD_ID);
  assert.ok(amizade);
  assert.equal(amizade.cardKind, 'acessorio');
  assert.equal(amizade.rarity, 'rara');
  assert.equal(amizade.cost, 2);

  const creator = INITIAL_CARDS.find((c) => c.id === CREATOR_CARD_ID);
  assert.ok(creator);
  assert.equal(creator.rarity, 'mitica');
  assert.equal(creator.isPromo, true);

  const cardIds = new Set(INITIAL_CARDS.map((c) => c.id));
  for (const preset of OPPONENT_PRESETS) {
    for (const slot of preset.team) {
      assert.ok(cardIds.has(slot.cardId), `Opponent ${preset.id} references missing card ${slot.cardId}`);
    }
  }

  const starter = createStarterState();
  assert.equal(Object.keys(starter.inventory).length, 0);
  assert.equal(starter.savedDecks.length, 0);
  assert.equal(starter.activeDeckIds.length, 0);
  assert.equal(starter.profile.coins, 100);
  assert.equal(starter.profile.hasChosenStarter, false);
  assert.equal(starter.profile.lastDailyPackDate, null);
  assert.equal(starter.profile.lastWeeklyCoinPackAt, null);
});

test('Legacy removed variant IDs migrate cleanly to base Tier 1 cards', () => {
  const starter = createStarterState();
  const legacy = {
    ...starter,
    savedDecks: undefined as unknown as PersistedAppState['savedDecks'],
    inventory: {
      pinto_diadetreino: { cardId: 'pinto_diadetreino', copies: 2, stage: 1 as const, unlockedAt: '2026-12-01T00:00:00.000Z' },
      pinto_t1: { cardId: 'pinto_t1', copies: 1, stage: 1 as const, unlockedAt: '2026-12-02T00:00:00.000Z' },
      juka_maraca: { cardId: 'juka_maraca', copies: 1, stage: 1 as const, unlockedAt: '2026-12-01T00:00:00.000Z' },
      yago_chifrao: { cardId: 'yago_chifrao', copies: 3, stage: 2 as const, unlockedAt: '2026-12-01T00:00:00.000Z' },
    },
    activeDeckIds: ['pinto_diadetreino', 'juka_maraca', 'yago_chifrao'],
  };

  const migrated = migrateRemovedVariants(legacy);
  assert.equal(migrated.inventory.pinto_diadetreino, undefined);
  assert.equal(migrated.inventory.juka_maraca, undefined);
  assert.equal(migrated.inventory.yago_chifrao, undefined);
  assert.equal(migrated.inventory.pinto_t1?.copies, 3);
  assert.equal(migrated.inventory.pinto_t1?.stage, 2);
  assert.equal(migrated.inventory.juka_t1?.copies, 1);
  assert.equal(migrated.inventory.yago_t1?.copies, 3);
  assert.deepEqual(migrated.activeDeckIds, ['pinto_t1', 'juka_t1', 'yago_t1']);
});

test('Daily pack lock and countdown to local midnight work accurately', () => {
  const sampleNow = new Date(2026, 11, 17, 22, 30, 15, 0);
  const todayKey = getLocalDayKey(sampleNow);
  assert.equal(todayKey, '2026-12-17');

  const freshProfile = makeTestProfile({ lastDailyPackDate: null });
  assert.equal(canClaimDailyPack(freshProfile, sampleNow), true);

  const claimedProfile = makeTestProfile({ lastDailyPackDate: todayKey });
  assert.equal(canClaimDailyPack(claimedProfile, sampleNow), false);

  const nextDay = new Date(2026, 11, 18, 0, 0, 1, 0);
  assert.equal(canClaimDailyPack(claimedProfile, nextDay), true);

  const msLeft = getMsUntilNextDailyPack(sampleNow);
  assert.equal(formatCountdownHMS(msLeft), '01:29:45');
});

test('Weekly extra coin pack is strictly capped at 1 per 7 days', () => {
  const purchaseTime = new Date('2026-12-17T12:00:00.000Z');
  const fresh = makeTestProfile({ lastWeeklyCoinPackAt: null });
  assert.equal(canBuyWeeklyCoinPack(fresh, purchaseTime), true);

  const bought = makeTestProfile({ lastWeeklyCoinPackAt: purchaseTime.toISOString() });
  const twoDaysLater = new Date(purchaseTime.getTime() + 2 * 24 * 60 * 60 * 1000);
  assert.equal(canBuyWeeklyCoinPack(bought, twoDaysLater), false);

  const sevenDaysLater = new Date(purchaseTime.getTime() + WEEKLY_COIN_PACK_COOLDOWN_MS);
  assert.equal(canBuyWeeklyCoinPack(bought, sevenDaysLater), true);
});

test('PvE rewards apply First Clear only and grant 0 coins on replay or defeat', () => {
  const profile = makeTestProfile({ clearedPveIds: [] });

  // Defeat grants 0 coins (no defeat-farming)
  const defeat = resolvePveBattleRewards(profile, {
    mode: 'pve',
    opponentId: 'pve_lobby_lol',
    won: false,
    rewardCoins: 60,
    rewardXp: 40,
  });
  assert.equal(defeat.gainedCoins, 0);
  assert.equal(defeat.gainedXp, 0);
  assert.equal(defeat.nextClearedPveIds.length, 0);

  // First victory grants reward and marks clearedPveIds
  const firstClear = resolvePveBattleRewards(profile, {
    mode: 'pve',
    opponentId: 'pve_lobby_lol',
    won: true,
    rewardCoins: 60,
    rewardXp: 40,
  });
  assert.equal(firstClear.isFirstClear, true);
  assert.equal(firstClear.isTrainingReplay, false);
  assert.equal(firstClear.gainedCoins, 60);
  assert.equal(firstClear.gainedXp, 40);
  assert.deepEqual(firstClear.nextClearedPveIds, ['pve_lobby_lol']);

  // Replay victory grants 0 coins and flags Modo Treino
  const clearedProfile = makeTestProfile({ clearedPveIds: firstClear.nextClearedPveIds });
  const replay = resolvePveBattleRewards(clearedProfile, {
    mode: 'pve',
    opponentId: 'pve_lobby_lol',
    won: true,
    rewardCoins: 60,
    rewardXp: 40,
  });
  assert.equal(replay.isFirstClear, false);
  assert.equal(replay.isTrainingReplay, true);
  assert.equal(replay.gainedCoins, 0);
  assert.equal(replay.gainedXp, 0);
});

test('3D carousel circular offsets and booster tear thresholds work as specified', () => {
  assert.equal(CAROUSEL_PACK_THEMES.length, 5);
  assert.equal(wrapCarouselIndex(-1, 5), 4);
  assert.equal(wrapCarouselIndex(5, 5), 0);

  // When active=0, item 4 is immediately to the left (-1) and item 1 to the right (+1)
  assert.equal(getCarouselSignedOffset(4, 0, 5), -1);
  assert.equal(getCarouselSignedOffset(3, 0, 5), -2);
  assert.equal(getCarouselSignedOffset(0, 0, 5), 0);
  assert.equal(getCarouselSignedOffset(1, 0, 5), 1);
  assert.equal(getCarouselSignedOffset(2, 0, 5), 2);

  // Releasing below 0.65 / 0.75 snaps back; >= 0.75 completes tear
  assert.equal(evaluateTearRelease(0.4), 'snap_back');
  assert.equal(evaluateTearRelease(0.64), 'snap_back');
  assert.equal(evaluateTearRelease(0.74), 'snap_back');
  assert.equal(evaluateTearRelease(0.75), 'complete');
  assert.equal(evaluateTearRelease(0.95), 'complete');
});

test('Album filter preferences persist and sanitize invalid stored values safely', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.deepEqual(loadAlbumPreferences(mockStorage), DEFAULT_ALBUM_PREFS);

  saveAlbumPreferences(
    {
      search: 'juka',
      typeFilter: 'magia',
      rarityFilter: 'rara',
      ownershipFilter: 'owned',
      gridCols: 3,
    },
    mockStorage
  );

  assert.deepEqual(loadAlbumPreferences(mockStorage), {
    search: 'juka',
    typeFilter: 'magia',
    rarityFilter: 'rara',
    ownershipFilter: 'owned',
    gridCols: 3,
  });

  assert.deepEqual(
    sanitizeAlbumPreferences({
      search: 123,
      typeFilter: 'invalid_type',
      rarityFilter: 'lendaria',
      ownershipFilter: 'other',
      gridCols: 5,
    }),
    DEFAULT_ALBUM_PREFS
  );
});

test('calculateCardCost formula and reduced Arena card curve (ATK 1-6, HP 1-7, Cost 1-6) are consistent', () => {
  assert.equal(calculateCardCost(1, 2, 'none'), 1);
  assert.equal(calculateCardCost(1, 2, 'light'), 1);
  assert.equal(calculateCardCost(2, 1, 'light'), 1);
  assert.equal(calculateCardCost(2, 3, 'light'), 2);
  assert.equal(calculateCardCost(3, 4, 'medium'), 3);
  assert.equal(calculateCardCost(4, 5, 'medium'), 4);
  assert.equal(calculateCardCost(5, 6, 'strong'), 5);
  assert.equal(calculateCardCost(6, 7, 'strong'), 6);
  assert.equal(calculateCardCost(10, 10, 'strong'), 6); // clamped at 6

  for (const card of INITIAL_CARDS) {
    assert.ok(card.cost >= 1 && card.cost <= 6, `${card.id} cost must be 1..6`);
    if (card.cardKind === 'acessorio') {
      assert.equal(card.baseAtk, 0, `${card.id} accessory baseAtk must be 0`);
      assert.equal(card.baseHp, 0, `${card.id} accessory baseHp must be 0`);
      continue;
    }
    assert.ok(card.baseAtk >= 1 && card.baseAtk <= 6, `${card.id} baseAtk must be 1..6`);
    assert.ok(card.baseHp >= 1 && card.baseHp <= 7, `${card.id} baseHp must be 1..7`);
    assert.equal(
      card.cost,
      calculateCardCost(card.baseAtk, card.baseHp, card.passiveTier ?? 'none'),
      `${card.id} cost must match calculateCardCost`
    );
  }

  const cost1Cards = INITIAL_CARDS.filter((c) => c.cost === 1);
  assert.ok(cost1Cards.length >= 2, 'Catalog must include at least 2 cost-1 cards for Turn 1');

  // Balance updates: Thomas nerf "0,01 centavo" (2/4, Custo 2, Provocar sem Escudo), Matheus Jean (2/3, Custo 2), Enrico (3/3, Custo 3)
  const thomasCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  assert.equal(thomasCard.baseAtk, 2);
  assert.equal(thomasCard.baseHp, 4);
  assert.equal(thomasCard.passiveTier, 'light');
  assert.equal(thomasCard.cost, 2);
  assert.equal(thomasCard.hasTaunt, true);
  assert.equal(thomasCard.hasShield, false);
  assert.equal(thomasCard.primaryType, 'tanque');
  assert.equal(thomasCard.passiveName, 'Mão de Vaca');
  assert.equal(thomasCard.passiveDesc, 'Provocar. Não dou nada, não recebo nada.');

  const matheusJeanCard = INITIAL_CARDS.find((c) => c.id === 'matheus_jean_t1')!;
  assert.equal(matheusJeanCard.baseAtk, 2);
  assert.equal(matheusJeanCard.baseHp, 3);
  assert.equal(matheusJeanCard.cost, 2);
  assert.equal(matheusJeanCard.primaryType, 'suporte');

  // Enrico (Tier 2 ficha oficial): 3/3 medium -> (3*1.0 + 3*0.75 + 1.5)/2.5 = 2.7 -> Custo 3
  const enricoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  assert.equal(enricoCard.rarity, 'comum');
  assert.equal(enricoCard.primaryType, 'fisico');
  assert.equal(enricoCard.baseAtk, 3);
  assert.equal(enricoCard.baseHp, 3);
  assert.equal(enricoCard.passiveTier, 'medium');
  assert.equal(enricoCard.cost, 3);
  assert.equal(enricoCard.imageUrl, '/cards/enrico.webp');
  assert.equal(calculateCardCost(3, 3, 'medium'), 3);

  // Fichas fechadas: Rafael Foscolo (1/4, light -> 4.75 pts -> custo 2, magia) e Erick Gordão (4/2, medium -> 7.0 pts -> custo 3, fisico)
  const rafaelCard = INITIAL_CARDS.find((c) => c.id === 'rafael_foscolo_t1')!;
  assert.equal(rafaelCard.baseAtk, 1);
  assert.equal(rafaelCard.baseHp, 4);
  assert.equal(rafaelCard.passiveTier, 'light');
  assert.equal(rafaelCard.hasTaunt, true);
  assert.equal(rafaelCard.primaryType, 'magia');
  assert.equal(rafaelCard.cost, 2);

  const erickCard = INITIAL_CARDS.find((c) => c.id === 'erick_gordao_t1')!;
  assert.equal(erickCard.baseAtk, 4);
  assert.equal(erickCard.baseHp, 2);
  assert.equal(erickCard.passiveTier, 'medium');
  assert.equal(erickCard.primaryType, 'fisico');
  assert.equal(erickCard.cost, 3);

  assert.equal(toCompactAttack(1), 1);
  assert.equal(toCompactAttack(6), 6);
  assert.equal(toCompactAttack(98), 5);
  assert.equal(toCompactHealth(1), 1);
  assert.equal(toCompactHealth(2), 2);
  assert.equal(toCompactHealth(7), 7);
  assert.equal(toCompactHealth(116), 6);
});

test('Moves have no numeric power field and always use valid single-type values', () => {
  for (const card of INITIAL_CARDS) {
    for (const move of card.moves ?? []) {
      assert.equal('power' in (move as unknown as Record<string, unknown>), false, `Move ${move.id} must not have power`);
      assert.equal(isValidElementType(move.type), true, `Move ${move.id} must use one of the 4 official types`);
    }
  }
});

test('computeCardTilt maps pointer/touch coordinates to -18deg..+18deg and clamps bounds', () => {
  const rect = { left: 100, top: 200, width: 200, height: 300 };

  const center = computeCardTilt(200, 350, rect);
  assert.equal(center.rx, 0);
  assert.equal(center.ry, 0);
  assert.equal(center.mx, 50);
  assert.equal(center.my, 50);
  assert.equal(center.active, true);

  const topRight = computeCardTilt(300, 200, rect);
  assert.equal(topRight.rx, 18);
  assert.equal(topRight.ry, 18);
  assert.equal(topRight.mx, 100);
  assert.equal(topRight.my, 0);

  const outOfBounds = computeCardTilt(-50, 900, rect);
  assert.equal(outOfBounds.rx, -18);
  assert.equal(outOfBounds.ry, -18);
  assert.equal(outOfBounds.mx, 0);
  assert.equal(outOfBounds.my, 100);

  assert.deepEqual(computeCardTilt(10, 10, { left: 0, top: 0, width: 0, height: 0 }), NEUTRAL_CARD_TILT);
});

test('Deck builder supports up to 8 cards, caps non-Mythic at min(2, owned) and Mythic/Promo at 1, computes mana curve, and manages up to 5 saved decks', () => {
  const starter = createStarterState();
  const nowIso = new Date().toISOString();
  const inv = {
    pinto_t1: { cardId: 'pinto_t1', copies: 1, stage: 1 as const, unlockedAt: nowIso },
    juka_t1: { cardId: 'juka_t1', copies: 3, stage: 1 as const, unlockedAt: nowIso },
    davisao_t1: { cardId: 'davisao_t1', copies: 2, stage: 1 as const, unlockedAt: nowIso },
    [CREATOR_CARD_ID]: {
      cardId: CREATOR_CARD_ID,
      copies: 2,
      stage: 1 as const,
      unlockedAt: nowIso,
    },
    renan_sousa_t1: {
      cardId: 'renan_sousa_t1',
      copies: 2,
      stage: 1 as const,
      unlockedAt: nowIso,
    },
    maga_t1: {
      cardId: 'maga_t1',
      copies: 2,
      stage: 1 as const,
      unlockedAt: nowIso,
    },
  };
  const deck = sanitizeDeckIds(
    [
      'pinto_t1',
      'pinto_t1',
      'juka_t1',
      'juka_t1',
      'juka_t1',
      'davisao_t1',
      'davisao_t1',
      CREATOR_CARD_ID,
      CREATOR_CARD_ID,
    ],
    inv,
    INITIAL_CARDS
  );
  // pinto has 1 owned -> max 1; juka has 3 -> max 2; davisao has 2 -> max 2; Mythic Promo -> max 1 even if 2 owned!
  assert.deepEqual(deck, [
    'pinto_t1',
    'juka_t1',
    'juka_t1',
    'davisao_t1',
    'davisao_t1',
    CREATOR_CARD_ID,
  ]);
  assert.equal(isDeckBattleReady(deck), false);

  const creatorCard = INITIAL_CARDS.find((c) => c.id === CREATOR_CARD_ID)!;
  assert.equal(getMaxDeckCopiesForCard(creatorCard, 2), 1);

  const fullDeck = [
    ...deck,
    'renan_sousa_t1',
    'maga_t1',
  ];
  assert.equal(fullDeck.length, 8);
  assert.equal(isDeckBattleReady(fullDeck), true);

  const curve = computeManaCurve(fullDeck, INITIAL_CARDS);
  assert.equal(curve.length, 6);
  // Costs: pinto(3), juka(3)x2, davisao(2)x2, creator(6), renan(1), maga(2)
  assert.deepEqual(
    curve.map((b) => b.count),
    [1, 3, 3, 0, 0, 1]
  );

  // Multi-deck CRUD (create from 0 up to 5, switch active, delete with 1-deck guard)
  let s: PersistedAppState = { ...starter, inventory: inv };
  const d1 = saveDeck(s, { name: 'Deck Principal', cardIds: ['pinto_t1', 'juka_t1', 'davisao_t1'] }, true);
  s = d1.nextState;
  assert.equal(s.savedDecks.length, 1);

  const d2 = saveDeck(s, { name: 'Rush T1', cardIds: fullDeck }, true);
  s = d2.nextState;
  assert.equal(s.savedDecks.length, 2);
  assert.equal(s.activeDeckId, d2.savedDeck.id);
  assert.deepEqual(s.activeDeckIds, fullDeck);

  // Switch back to first deck
  s = selectActiveDeck(s, d1.savedDeck.id);
  assert.equal(s.activeDeckId, d1.savedDeck.id);
  assert.equal(s.activeDeckIds.length, 3);

  // Fill up to MAX_SAVED_DECKS (5)
  for (let i = 3; i <= MAX_SAVED_DECKS; i += 1) {
    s = saveDeck(s, { name: `Deck ${i}`, cardIds: fullDeck }).nextState;
  }
  assert.equal(s.savedDecks.length, MAX_SAVED_DECKS);

  // Delete all except 1; last deck cannot be deleted
  while (s.savedDecks.length > 1) {
    s = deleteSavedDeck(s, s.savedDecks[s.savedDecks.length - 1].id);
  }
  assert.equal(s.savedDecks.length, 1);
  s = deleteSavedDeck(s, s.savedDecks[0].id);
  assert.equal(s.savedDecks.length, 1);
});

test('Arena match enforces initial hand, Cristal de Poder, summoning sickness, Taunt, Hero block when enemy minions exist, simultaneous combat without elemental bonus, and empty-deck no-draw without damage', () => {
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!; // cost 1, 1/2, magia
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // cost 2, 2/3, suporte
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!; // cost 2, 1/4, suporte (NON-TAUNT)
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // cost 3, 2/5, tanque (TAUNT)

  // Player goes 2nd -> gets 4 cards + Cristal de Poder
  let match = createArenaMatch({
    playerCards: [
      { card: renan, stage: 1 },
      { card: davisao, stage: 1 },
      { card: pinto, stage: 1 },
      { card: renan, stage: 1 },
      { card: davisao, stage: 1 },
    ],
    enemyCards: [
      { card: maga, stage: 1 },
      { card: maga, stage: 1 },
      { card: pinto, stage: 1 },
    ],
    playerGoesFirst: false,
    rng: () => 0.1,
  });

  assert.equal(match.player.heroHp, 20);
  assert.equal(match.enemy.heroHp, 20);
  assert.equal(match.activeSide, 'enemy');
  assert.equal(match.enemy.hand.length, 3);
  assert.equal(match.player.hand.length, 5);
  assert.equal(match.player.hand.some((c) => c.isCoin), true);

  // Enemy ends turn -> Player starts with 1/1 mana and draws 1 card
  match = endTurn(match);
  assert.equal(match.activeSide, 'player');
  assert.equal(match.player.maxMana, 1);
  assert.equal(match.player.mana, 1);

  // Play Cristal de Poder (+1 Mana this turn -> 2/1) and summon Davisão (cost 2) right on Turn 1!
  const coin = match.player.hand.find((c) => c.isCoin)!;
  match = playHandCard(match, coin.uid, () => 0.9);
  assert.equal(match.player.mana, 2);

  const davisaoCard = match.player.hand.find((c) => c.card?.id === 'davisao_t1')!;
  match = playHandCard(match, davisaoCard.uid, () => 0.9);
  assert.equal(match.player.board.length, 1);
  assert.equal(match.player.board[0].sleeping, true);
  assert.deepEqual(getValidAttackTargets(match, match.player.board[0].uid), {
    minionUids: [],
    canHitHero: false,
  });

  // Advance to Turn 2: Enemy plays NON-Taunt Maga (cost 2); Player wakes Davisão
  match = endTurn(match); // enemy mana 2
  const enemyMaga = match.enemy.hand.find((c) => c.card?.id === 'maga_t1')!;
  match = playHandCard(match, enemyMaga.uid, () => 0.9);
  assert.equal(match.enemy.board.length, 1);
  assert.equal(match.enemy.board[0].taunt, false);

  match = endTurn(match); // player wakes Davisão, deck empty -> no draw, no extra Hero damage
  assert.equal(match.player.deck.length, 0);
  assert.equal(match.player.heroHp, 20);
  assert.equal(match.player.board[0].sleeping, false);

  // Even WITHOUT Taunt, Hero CANNOT be attacked while enemy has a minion on board!
  const blockedHeroTargets = getValidAttackTargets(match, match.player.board[0].uid);
  assert.equal(blockedHeroTargets.canHitHero, false);
  assert.deepEqual(blockedHeroTargets.minionUids, [enemyMaga.uid]);

  const attemptedFace = executeAttack(match, match.player.board[0].uid, { type: 'hero' });
  assert.equal(attemptedFace.enemy.heroHp, 20, 'Direct Hero attack must be blocked while enemy minion is alive');

  // Attack enemy Maga (simultaneous combat)
  const davisaoUid = match.player.board[0].uid;
  const beforeMagaHp = match.enemy.board[0].hp;
  const beforeDavisaoHp = match.player.board[0].hp;
  const davisaoAtk = match.player.board[0].attack;
  const magaAtk = match.enemy.board[0].attack;
  match = executeAttack(match, davisaoUid, { type: 'minion', uid: enemyMaga.uid });
  assert.equal(match.enemy.board[0].hp, beforeMagaHp - davisaoAtk);
  assert.equal(match.player.board[0].hp, beforeDavisaoHp - magaAtk);

  // Once enemy board is cleared, direct Hero attack becomes valid!
  match = {
    ...match,
    enemy: { ...match.enemy, board: [] },
    player: {
      ...match.player,
      board: [{ ...match.player.board[0], hasAttackedThisTurn: false, sleeping: false }],
    },
  };
  const openHeroTargets = getValidAttackTargets(match, davisaoUid);
  assert.equal(openHeroTargets.canHitHero, true);
  assert.deepEqual(openHeroTargets.minionUids, []);
  match = executeAttack(match, davisaoUid, { type: 'hero' });
  assert.equal(match.enemy.heroHp, 20 - davisaoAtk);
  assert.deepEqual(match.player.activeSynergies, []);
});

test('PvE AI chooses playable cards, blocks Hero attacks until board is clear, and ends turn cleanly', () => {
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // cost 2
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // cost 3
  let match = createArenaMatch({
    playerCards: [{ card: davisao, stage: 1 }],
    enemyCards: [
      { card: pinto, stage: 1 },
      { card: pinto, stage: 1 },
      { card: pinto, stage: 1 },
    ],
    playerGoesFirst: false,
    rng: () => 0.1,
  });

  // Enemy at 1 mana with only cost-3 cards -> AI should end turn
  assert.equal(chooseNextAiAction(match).type, 'end_turn');

  // If enemy has a ready minion and player has a non-Taunt minion on board, AI must NOT hit Hero
  match = {
    ...match,
    player: {
      ...match.player,
      board: [
        {
          uid: 'p_m1',
          card: davisao,
          stage: 1,
          name: 'Davisão',
          cost: 2,
          attack: 2,
          hp: 3,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: 'suporte',
          passiveName: 'P',
          passiveDesc: 'D',
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
    enemy: {
      ...match.enemy,
      board: [
        {
          uid: 'e_m1',
          card: davisao,
          stage: 1,
          name: 'Davisão',
          cost: 2,
          attack: 2,
          hp: 3,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: 'suporte',
          passiveName: 'P',
          passiveDesc: 'D',
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };
  const aiAtk = chooseNextAiAction(match);
  assert.equal(aiAtk.type, 'attack');
  if (aiAtk.type === 'attack') {
    assert.deepEqual(aiAtk.target, { type: 'minion', uid: 'p_m1' });
  }
});

test('Keywords (Charge, Shield, Taunt) and all card passive triggers execute faithfully', () => {
  const bySlug = (slug: string, promo = false) =>
    INITIAL_CARDS.find((c) => c.characterSlug === slug && Boolean(c.isPromo) === promo)!;

  const jonathan = bySlug('jonathan');
  const thomas = bySlug('thomas');
  const danielFrodo = bySlug('daniel_frodo');
  const renan = bySlug('renan_sousa', false);
  const criador = bySlug('renan_sousa', true);
  const davisao = bySlug('davisao');
  const matheusJean = bySlug('matheus_jean');
  const maga = bySlug('maga');
  const vinicius = bySlug('vinicius_cintra');
  const rafael = bySlug('rafael_foscolo');
  const pinto = bySlug('pinto');
  const juka = bySlug('juka');
  const erickGordao = bySlug('erick_gordao');
  const victor = bySlug('victor');
  const matheux = bySlug('matheux');
  const yago = bySlug('yago');

  // 1. Charge (Jonathan) enters ready immediately without summoning sickness
  let m = createArenaMatch({
    playerCards: [
      { card: jonathan, stage: 1 },
      { card: thomas, stage: 1 },
      { card: davisao, stage: 1 },
    ],
    enemyCards: [
      { card: danielFrodo, stage: 1 },
      { card: davisao, stage: 1 },
      { card: davisao, stage: 1 },
    ],
    playerGoesFirst: true,
    rng: () => 0.1,
  });
  const jUid = m.player.hand.find((c) => c.card?.id === jonathan.id)!.uid;
  m = playHandCard(m, jUid, () => 0.1);
  assert.equal(m.player.board[0].charge, true);
  assert.equal(m.player.board[0].sleeping, false);
  assert.equal(getValidAttackTargets(m, m.player.board[0].uid).canHitHero, true);
  m = executeAttack(m, m.player.board[0].uid, { type: 'hero' });
  assert.equal(m.enemy.heroHp, 18);

  // 2. Shield (Daniel Frodo) annuls any positive damage once and breaks; Thomas (Taunt only, no Shield)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      maxMana: 10,
      hand: [
        {
          uid: 't_hand',
          isCoin: false,
          cardKind: 'miniao',
          cost: thomas.cost,
          card: thomas,
          stage: 1,
          name: thomas.name,
          attack: thomas.baseAtk,
          hp: thomas.baseHp,
          taunt: true,
          shield: false,
          charge: false,
          primaryType: thomas.primaryType,
          passiveName: thomas.passiveName,
          passiveDesc: thomas.passiveDesc,
        },
        {
          uid: 'df_hand',
          isCoin: false,
          cardKind: 'miniao',
          cost: danielFrodo.cost,
          card: danielFrodo,
          stage: 1,
          name: danielFrodo.name,
          attack: danielFrodo.baseAtk,
          hp: danielFrodo.baseHp,
          taunt: false,
          shield: true,
          charge: false,
          primaryType: danielFrodo.primaryType,
          passiveName: danielFrodo.passiveName,
          passiveDesc: danielFrodo.passiveDesc,
        },
      ],
      board: [],
    },
    enemy: {
      ...m.enemy,
      board: [
        {
          uid: 'e_heavy',
          card: yago,
          stage: 1,
          name: yago.name,
          cost: 5,
          attack: 5,
          hp: 6,
          maxHp: 6,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: yago.primaryType,
          passiveName: yago.passiveName,
          passiveDesc: yago.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };
  m = playHandCard(m, 't_hand');
  assert.equal(m.player.board[0].shield, false);
  assert.equal(m.player.board[0].taunt, true);
  m = playHandCard(m, 'df_hand');
  assert.equal(m.player.board[1].shield, true);

  // Ready Daniel Frodo attacks 5-ATK Yago: Daniel Frodo's Shield annuls all 5 damage and breaks!
  m = {
    ...m,
    player: {
      ...m.player,
      board: m.player.board.map((b) => ({ ...b, sleeping: false })),
    },
  };
  m = executeAttack(m, 'df_hand', { type: 'minion', uid: 'e_heavy' });
  assert.equal(m.player.board[1].hp, danielFrodo.baseHp, 'Shield must annul full 5 damage');
  assert.equal(m.player.board[1].shield, false, 'Shield must break after absorbing damage');

  // 3. onTurnEnd: Matheus Jean (2/3) heals self +1 HP, Maga heals Hero +1 HP (+ 2+ Suporte synergy!)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      heroHp: 15,
      board: [
        {
          uid: 'mj_1',
          card: matheusJean,
          stage: 1,
          name: matheusJean.name,
          cost: 2,
          attack: 2,
          hp: 1,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: matheusJean.primaryType,
          passiveName: matheusJean.passiveName,
          passiveDesc: matheusJean.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
        {
          uid: 'mg_1',
          card: maga,
          stage: 1,
          name: maga.name,
          cost: 2,
          attack: 1,
          hp: 4,
          maxHp: 4,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: maga.primaryType,
          passiveName: maga.passiveName,
          passiveDesc: maga.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
    enemy: {
      ...m.enemy,
      deck: [
        {
          uid: 'e_d1',
          isCoin: false,
          cardKind: 'miniao',
          cost: 1,
          card: renan,
          stage: 1,
          name: renan.name,
          attack: 1,
          hp: 2,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: renan.primaryType,
          passiveName: renan.passiveName,
          passiveDesc: renan.passiveDesc,
        },
      ],
    },
  };
  m = endTurn(m);
  // Matheus Jean heals +1 from own passive (1->2) AND +1 from 2+ Suporte synergy (2->3) since he is wounded!
  assert.equal(m.player.board[0].hp, 3, 'Matheus Jean heals +1 own passive +1 from 2+ Suporte synergy');
  assert.equal(m.player.heroHp, 16, 'Maga heals Hero +1 HP at turn end');

  // 4. onPlay: Vinícius Cintra heals wounded ally (+2 HP) OR Hero (+2 HP)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      heroHp: 14,
      hand: [
        {
          uid: 'vc_1',
          isCoin: false,
          cardKind: 'miniao',
          cost: 2,
          card: vinicius,
          stage: 1,
          name: vinicius.name,
          attack: 1,
          hp: 3,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: vinicius.primaryType,
          passiveName: vinicius.passiveName,
          passiveDesc: vinicius.passiveDesc,
        },
        {
          uid: 'vc_2',
          isCoin: false,
          cardKind: 'miniao',
          cost: 2,
          card: vinicius,
          stage: 1,
          name: vinicius.name,
          attack: 1,
          hp: 3,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: vinicius.primaryType,
          passiveName: vinicius.passiveName,
          passiveDesc: vinicius.passiveDesc,
        },
      ],
      board: [
        {
          uid: 'wounded_ally',
          card: maga,
          stage: 1,
          name: maga.name,
          cost: 2,
          attack: 1,
          hp: 1,
          maxHp: 4,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: maga.primaryType,
          passiveName: maga.passiveName,
          passiveDesc: maga.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };
  m = playHandCard(m, 'vc_1');
  assert.equal(m.player.board[0].hp, 3, 'Vinícius heals wounded ally +2 HP');
  // Heal ally to full, then 2nd Vinícius heals Hero +2 HP
  m = {
    ...m,
    player: {
      ...m.player,
      board: m.player.board.map((b) => ({ ...b, hp: b.maxHp })),
    },
  };
  m = playHandCard(m, 'vc_2');
  assert.equal(m.player.heroHp, 16, 'Vinícius heals Hero +2 HP when no ally is wounded');

  // 5. onPlay: MatheuX (50% Shiny +1/+1 vs 50% +2 HP Hero) & Renan base (1 ping) & Criador (1 AoE + Shield)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      heroHp: 15,
      board: [],
      hand: [
        {
          uid: 'mx_shiny',
          isCoin: false,
          cardKind: 'miniao',
          cost: 4,
          card: matheux,
          stage: 1,
          name: matheux.name,
          attack: matheux.baseAtk,
          hp: matheux.baseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: matheux.primaryType,
          passiveName: matheux.passiveName,
          passiveDesc: matheux.passiveDesc,
        },
        {
          uid: 'mx_heal',
          isCoin: false,
          cardKind: 'miniao',
          cost: 4,
          card: matheux,
          stage: 1,
          name: matheux.name,
          attack: matheux.baseAtk,
          hp: matheux.baseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: matheux.primaryType,
          passiveName: matheux.passiveName,
          passiveDesc: matheux.passiveDesc,
        },
        {
          uid: 'rn_1',
          isCoin: false,
          cardKind: 'miniao',
          cost: 1,
          card: renan,
          stage: 1,
          name: renan.name,
          attack: renan.baseAtk,
          hp: renan.baseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: renan.primaryType,
          passiveName: renan.passiveName,
          passiveDesc: renan.passiveDesc,
        },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        {
          uid: 'e_t1',
          card: maga,
          stage: 1,
          name: maga.name,
          cost: 2,
          attack: 1,
          hp: 3,
          maxHp: 4,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: maga.primaryType,
          passiveName: maga.passiveName,
          passiveDesc: maga.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };
  m = playHandCard(m, 'mx_shiny', () => 0.1);
  assert.equal(m.player.board[0].attack, 5);
  assert.equal(m.player.board[0].hp, 6);
  m = playHandCard(m, 'mx_heal', () => 0.8);
  assert.equal(m.player.heroHp, 17);
  m = playHandCard(m, 'rn_1', () => 0.0);
  assert.equal(m.enemy.board[0].hp, 2, 'Renan base deals 1 damage to random enemy minion');

  // Criador Mythic deals 1 AoE to ALL enemy minions + gains Shield (alone = 1 dmg)
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      board: [],
      hand: [
        {
          uid: 'rc_1',
          isCoin: false,
          cardKind: 'miniao',
          cost: 6,
          card: criador,
          stage: 1,
          name: criador.name,
          attack: criador.baseAtk,
          hp: criador.baseHp,
          taunt: false,
          shield: true,
          charge: false,
          primaryType: criador.primaryType,
          passiveName: criador.passiveName,
          passiveDesc: criador.passiveDesc,
        },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        { ...m.enemy.board[0], uid: 'aoe_1', hp: 2, maxHp: 3, card: maga, primaryType: 'suporte' },
        { ...m.enemy.board[0], uid: 'aoe_2', hp: 1, maxHp: 1, card: jonathan, primaryType: 'fisico' },
      ],
    },
  };
  m = playHandCard(m, 'rc_1');
  assert.equal(m.player.board[0].shield, true, 'Criador gains Shield on entry');
  assert.equal(m.enemy.board.length, 1, 'Criador 1 AoE kills 1 HP minion and damages 2 HP minion');
  assert.equal(m.enemy.board[0].hp, 1);

  // 6. Dynamic passiveAtkBonus (Victor), onKill (Erick Gordão), and Rafael Foscolo (-1 vs Físico)
  const victorHealthy: BoardMinion = {
    uid: 'v_1',
    card: victor,
    stage: 1 as const,
    name: victor.name,
    cost: 4,
    attack: 4,
    hp: 3,
    maxHp: 5,
    shield: false,
    taunt: false,
    charge: false,
    sleeping: false,
    hasAttackedThisTurn: false,
    primaryType: victor.primaryType,
    passiveName: victor.passiveName,
    passiveDesc: victor.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
  };
  assert.equal(getEffectiveAttack(victorHealthy), 5, 'Victor at 3/5 HP (> 2.5) gets +1 ATK');
  assert.equal(getEffectiveAttack({ ...victorHealthy, hp: 2 }), 4, 'Victor at 2/5 HP (<= 2.5) loses +1 ATK');

  // Erick Gordão (+1 ATK on kill) vs 3 HP enemy
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        {
          ...victorHealthy,
          uid: 'en_1',
          card: erickGordao,
          name: erickGordao.name,
          attack: 4,
          hp: 2,
          maxHp: 2,
          primaryType: erickGordao.primaryType,
        },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        {
          ...victorHealthy,
          uid: 'e_weak',
          card: maga,
          name: maga.name,
          attack: 1,
          hp: 3,
          maxHp: 4,
          primaryType: maga.primaryType,
        },
      ],
    },
  };
  m = executeAttack(m, 'en_1', { type: 'minion', uid: 'e_weak' });
  assert.equal(m.enemy.board.length, 0);
  assert.equal(m.player.board[0].attack, 5, 'Erick Gordão gains +1 Attack after destroying enemy minion');

  // Rafael Foscolo (Guarda Arcana): receives -1 damage from Físico attackers (min 1)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'phys_atk', card: jonathan, attack: 3, hp: 2, maxHp: 2, primaryType: 'fisico' },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        { ...victorHealthy, uid: 'e_raf', card: rafael, attack: 1, hp: 4, maxHp: 4, taunt: true, primaryType: 'magia' },
      ],
    },
  };
  m = executeAttack(m, 'phys_atk', { type: 'minion', uid: 'e_raf' });
  assert.equal(m.enemy.board[0].hp, 2, 'Rafael Foscolo reduces 3 Físico damage by 1 (3 - 1 = 2 dmg -> 2 HP)');

  // 7. Yago Autoridade de Admin (1x per match, 1st hit only, fatal damage >= 6 -> 1 HP, NO Shield)
  assert.equal(
    yago.passiveDesc,
    'Provocar. 1x por partida, evita dano fatal ficando com 1 de Vida.'
  );
  assert.equal(yago.passiveDesc.toLowerCase().includes('escudo'), false);

  // 7a. 1st hit with fatal damage >= 6: activates, stays at 1 HP and WITHOUT Shield
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'big_1', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'magia' },
        { ...victorHealthy, uid: 'big_2', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'magia' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: false,
      board: [
        { ...victorHealthy, uid: 'e_yago', card: yago, attack: 2, hp: 6, maxHp: 6, hitsTaken: 0, taunt: true, primaryType: 'tanque' },
      ],
    },
  };
  m = executeAttack(m, 'big_1', { type: 'minion', uid: 'e_yago' });
  assert.equal(m.enemy.board.length, 1);
  assert.equal(m.enemy.board[0].hp, 1, '1st fatal hit >= 6 leaves Yago at 1 HP');
  assert.equal(m.enemy.board[0].shield, false, 'Autoridade de Admin must NOT grant Shield');
  assert.equal(m.enemy.adminGuardUsed, true);

  // Next hit kills Yago immediately (no Shield and passive already used)
  m = executeAttack(m, 'big_2', { type: 'minion', uid: 'e_yago' });
  assert.equal(m.enemy.board.length, 0, 'Follow-up hit kills 1 HP Yago cleanly without Shield');

  // 7b. 2nd fatal hit (even >= 6) after taking a smaller 1st hit does NOT trigger
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'chip_1', card: jonathan, attack: 2, hp: 5, maxHp: 5, primaryType: 'fisico' },
        { ...victorHealthy, uid: 'big_after_chip', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'magia' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: false,
      board: [
        { ...victorHealthy, uid: 'e_yago_chip', card: yago, attack: 2, hp: 6, maxHp: 6, hitsTaken: 0, taunt: true, primaryType: 'tanque' },
      ],
    },
  };
  m = executeAttack(m, 'chip_1', { type: 'minion', uid: 'e_yago_chip' });
  assert.equal(m.enemy.board[0].hp, 4, '1st smaller hit reduces Yago to 4 HP');
  assert.equal(m.enemy.adminGuardUsed, false);

  m = executeAttack(m, 'big_after_chip', { type: 'minion', uid: 'e_yago_chip' });
  assert.equal(m.enemy.board.length, 0, '2nd fatal hit >= 6 must kill Yago because it is not the 1st hit');
  assert.equal(m.enemy.adminGuardUsed, false, 'Passive must not be consumed when it did not activate');

  // 7c. 1st hit < 6 followed by lethal hits < 6 does NOT trigger upon reaching 0 HP (and direct fatal < 6 also does not trigger)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'mid_1', card: jonathan, attack: 3, hp: 5, maxHp: 5, primaryType: 'fisico' },
        { ...victorHealthy, uid: 'mid_2', card: criador, attack: 3, hp: 5, maxHp: 5, primaryType: 'magia' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: false,
      board: [
        { ...victorHealthy, uid: 'e_yago_mid', card: yago, attack: 2, hp: 6, maxHp: 6, hitsTaken: 0, taunt: true, primaryType: 'tanque' },
      ],
    },
  };
  m = executeAttack(m, 'mid_1', { type: 'minion', uid: 'e_yago_mid' });
  assert.equal(m.enemy.board[0].hp, 3);
  m = executeAttack(m, 'mid_2', { type: 'minion', uid: 'e_yago_mid' });
  assert.equal(m.enemy.board.length, 0, 'Hits < 6 reaching 0 HP must kill Yago without activating passive');
  assert.equal(m.enemy.adminGuardUsed, false);

  // Direct 1st hit fatal with damage < 6 (e.g. 5 dmg on 5/5 Yago) also must NOT trigger
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'five_atk', card: jonathan, attack: 5, hp: 5, maxHp: 5, primaryType: 'fisico' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: false,
      board: [
        { ...victorHealthy, uid: 'e_yago_5hp', card: yago, attack: 2, hp: 5, maxHp: 5, hitsTaken: 0, taunt: true, primaryType: 'tanque' },
      ],
    },
  };
  m = executeAttack(m, 'five_atk', { type: 'minion', uid: 'e_yago_5hp' });
  assert.equal(m.enemy.board.length, 0, 'Fatal 1st hit with damage < 6 must NOT activate Autoridade de Admin');
  assert.equal(m.enemy.adminGuardUsed, false);

  // 7d. Attempting to trigger a 2nd time in the same match (another full-HP Yago after adminGuardUsed = true) must NOT trigger
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'big_second_match', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'magia' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: true,
      board: [
        { ...victorHealthy, uid: 'e_yago_second', card: yago, attack: 2, hp: 6, maxHp: 6, hitsTaken: 0, adminGuardUsed: false, taunt: true, primaryType: 'tanque' },
      ],
    },
  };
  m = executeAttack(m, 'big_second_match', { type: 'minion', uid: 'e_yago_second' });
  assert.equal(m.enemy.board.length, 0, 'Autoridade de Admin must not activate a 2nd time in the same match');
});

test('Onboarding flow: empty start (0 cards, 0 decks, 100 coins), starter choice excludes Mythic Promo, Day 1 reaches 9 cards & 0 coins, and contextual guidance updates', () => {
  const eligible = getStarterEligibleCards(INITIAL_CARDS);
  assert.equal(eligible.length, 17);
  assert.equal(
    eligible.some((c) => c.id === CREATOR_CARD_ID || c.isPromo || c.rarity === 'mitica'),
    false,
    'Starter selection must exclude Mythic/Promo cards'
  );

  // 1. Fresh state starts with 0 cards, 0 decks, 100 coins, hasChosenStarter = false
  let state = createStarterState();
  assert.equal(Object.keys(state.inventory).length, 0);
  assert.equal(state.savedDecks.length, 0);
  assert.equal(state.profile.coins, 100);
  assert.equal(state.profile.hasChosenStarter, false);

  // Rejects Promo card as starter
  const rejected = chooseStarterCard(state, CREATOR_CARD_ID);
  assert.ok(rejected.error);
  assert.equal(rejected.nextState.profile.hasChosenStarter, false);

  // 2. Choose eligible starter card -> 1 copy added, hasChosenStarter = true
  const picked = chooseStarterCard(state, 'davisao_t1');
  assert.equal(picked.error, undefined);
  state = picked.nextState;
  assert.equal(state.profile.hasChosenStarter, true);
  assert.equal(state.inventory.davisao_t1?.copies, 1);

  // Cannot choose starter twice
  const secondPick = chooseStarterCard(state, 'pinto_t1');
  assert.ok(secondPick.error);

  // Guidance shows need_cards (1/8)
  let guidance = getDeckReadinessGuidance(INITIAL_CARDS, state.inventory, state.savedDecks);
  assert.deepEqual(guidance, { status: 'need_cards', cardCount: 1, targetCount: 8 });

  // 3. Open 1st daily free pack (+4 cards -> 5 total, still 100 coins)
  const day1Now = new Date(2026, 11, 18, 10, 0, 0);
  const dailyRes = applyPackOpening(state, 'daily', day1Now);
  assert.equal(dailyRes.error, undefined);
  assert.equal(dailyRes.pulls.length, 4);
  state = dailyRes.nextState;
  assert.equal(state.profile.coins, 100);

  const totalCopiesAfterDaily = Object.values(state.inventory).reduce((s, c) => s + c.copies, 0);
  assert.equal(totalCopiesAfterDaily, 5);
  guidance = getDeckReadinessGuidance(INITIAL_CARDS, state.inventory, state.savedDecks);
  assert.equal(guidance.status, 'need_cards');

  // 4. Open 2nd extra pack for 100 coins (+4 cards -> 9 total, 0 coins)
  const coinRes = applyPackOpening(state, 'coins', day1Now);
  assert.equal(coinRes.error, undefined);
  assert.equal(coinRes.pulls.length, 4);
  state = coinRes.nextState;
  assert.equal(state.profile.coins, 0);

  const totalCopiesDay1 = Object.values(state.inventory).reduce((s, c) => s + c.copies, 0);
  assert.equal(totalCopiesDay1, 9);

  // Guidance transitions to need_deck once >= 8 deckable cards are collected
  const usable = getUsableDeckCardCount(INITIAL_CARDS, state.inventory);
  if (usable >= 8) {
    guidance = getDeckReadinessGuidance(INITIAL_CARDS, state.inventory, state.savedDecks);
    assert.equal(guidance.status, 'need_deck');
  }

  // Deterministic >= 8 card inventory + saving first 8/8 deck -> guidance becomes 'ready'
  const readyInv: PersistedAppState['inventory'] = {
    renan_sousa_t1: { cardId: 'renan_sousa_t1', copies: 2, stage: 1, unlockedAt: day1Now.toISOString() },
    jonathan_t1: { cardId: 'jonathan_t1', copies: 2, stage: 1, unlockedAt: day1Now.toISOString() },
    davisao_t1: { cardId: 'davisao_t1', copies: 2, stage: 1, unlockedAt: day1Now.toISOString() },
    maga_t1: { cardId: 'maga_t1', copies: 2, stage: 1, unlockedAt: day1Now.toISOString() },
    pinto_t1: { cardId: 'pinto_t1', copies: 1, stage: 1, unlockedAt: day1Now.toISOString() },
  };
  state = { ...state, inventory: readyInv };
  assert.equal(getDeckReadinessGuidance(INITIAL_CARDS, state.inventory, state.savedDecks).status, 'need_deck');

  const built = saveDeck(
    state,
    {
      name: 'Meu 1º Deck',
      cardIds: [
        'renan_sousa_t1',
        'renan_sousa_t1',
        'jonathan_t1',
        'jonathan_t1',
        'davisao_t1',
        'davisao_t1',
        'maga_t1',
        'maga_t1',
      ],
    },
    true
  );
  state = built.nextState;
  assert.equal(getDeckReadinessGuidance(INITIAL_CARDS, state.inventory, state.savedDecks).status, 'ready');
});

test('Rarity system uses ONLY the 5 official rarities and excludes mitica from packs', () => {
  const officialRarities = ['comum', 'incomum', 'rara', 'epica', 'mitica'];
  assert.deepEqual(Object.keys(RARITY_META), officialRarities);

  for (const card of INITIAL_CARDS) {
    assert.ok(officialRarities.includes(card.rarity), `Invalid rarity on ${card.id}: ${card.rarity}`);
  }

  assert.equal(
    sanitizeAlbumPreferences({ rarityFilter: 'recorrente' }).rarityFilter,
    'all'
  );
  assert.equal(
    sanitizeAlbumPreferences({ rarityFilter: 'especial' }).rarityFilter,
    'all'
  );

  const expectedById: Record<string, string> = {
    renan_sousa_t1: 'comum',
    pinto_t1: 'comum',
    maga_t1: 'comum',
    jonathan_t1: 'comum',
    thomas_t1: 'comum',
    matheus_jean_t1: 'comum',
    davisao_t1: 'comum',
    vinicius_cintra_t1: 'comum',
    rafael_foscolo_t1: 'comum',
    leonardo_ceschin: 'comum',
    enrico: 'comum',
    juka_t1: 'comum',
    daniel_frodo_t1: 'comum',
    erick_gordao_t1: 'comum',
    matheux_t1: 'comum',
    victor_t1: 'comum',
    yago_t1: 'comum',
    renan_sousa_criador_mitica: 'mitica',
    amizade_rara: 'rara',
  };

  for (const [id, expectedRarity] of Object.entries(expectedById)) {
    const card = INITIAL_CARDS.find((c) => c.id === id);
    assert.ok(card, `Missing card ${id}`);
    assert.equal(card.rarity, expectedRarity, `${id} should be ${expectedRarity}`);
  }

  const fakeNonPromoMythic = { ...INITIAL_CARDS[0], id: 'fake_mitica', isPromo: false, rarity: 'mitica' as const };
  const pool = getPackEligiblePool([...INITIAL_CARDS, fakeNonPromoMythic]);
  assert.equal(pool.some((c) => c.rarity === 'mitica'), false, 'Mitica cards must never drop in packs');
});



function makeMinion(
  card: CardDefinition,
  uid: string,
  overrides: Partial<BoardMinion> = {}
): BoardMinion {
  return {
    uid,
    card,
    stage: 1,
    name: card.name,
    cost: card.cost,
    attack: card.baseAtk,
    hp: card.baseHp,
    maxHp: card.baseHp,
    shield: Boolean(card.hasShield),
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    charge: Boolean(card.hasCharge),
    sleeping: false,
    hasAttackedThisTurn: false,
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
    tankSynergyUsedThisTurn: false,
    ...overrides,
  };
}

function makeHandCardFromDef(card: CardDefinition, uid: string): HandCard {
  const isAccessory = card.cardKind === 'acessorio';
  return {
    uid,
    isCoin: false,
    cardKind: card.cardKind ?? 'miniao',
    cost: card.cost,
    card,
    stage: 1,
    name: card.name,
    attack: isAccessory ? 0 : card.baseAtk,
    hp: isAccessory ? 0 : card.baseHp,
    taunt: isAccessory ? false : Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    shield: isAccessory ? false : Boolean(card.hasShield),
    charge: isAccessory ? false : Boolean(card.hasCharge),
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
  };
}

test('2+ Tanque synergy reduces first incoming attack per turn by 1 (min 1, shield still annuls) and deactivates below 2', () => {
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // tanque 2/5
  const thomas = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!; // tanque 2/4
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!; // fisico 2/1
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!; // suporte 1/4

  let m = createArenaMatch({
    playerCards: [{ card: jonathan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // Enemy controls 2 Tanks (Pinto without shield, Thomas with shield) -> 2+ Tanque ACTIVE
  const enemyBoard = [
    makeMinion(pinto, 'e_pinto', { hp: 5, maxHp: 5, shield: false }),
    makeMinion(thomas, 'e_thomas', { hp: 4, maxHp: 4, shield: true }),
  ];
  assert.deepEqual(getActiveSynergies(enemyBoard), ['tanque']);
  assert.equal(hasSynergy(enemyBoard, 'tanque'), true);

  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        makeMinion(maga, 'p_atk1', { attack: 3, hp: 5, maxHp: 5 }),
        makeMinion(maga, 'p_atk2', { attack: 2, hp: 5, maxHp: 5 }),
        makeMinion(maga, 'p_atk3', { attack: 1, hp: 5, maxHp: 5 }),
      ],
    },
    enemy: {
      ...m.enemy,
      deck: [makeHandCardFromDef(maga, 'e_d1')],
      board: enemyBoard,
      activeSynergies: getActiveSynergies(enemyBoard),
    },
  };

  // 1st incoming attack on Pinto (3 ATK): reduced by 1 -> 2 dmg (5 -> 3 HP)
  m = executeAttack(m, 'p_atk1', { type: 'minion', uid: 'e_pinto' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_pinto')?.hp, 3);
  assert.deepEqual(m.enemy.activeSynergies, ['tanque']);

  // 2nd incoming attack on Pinto SAME turn (2 ATK): full 2 dmg (3 -> 1 HP)
  m = executeAttack(m, 'p_atk2', { type: 'minion', uid: 'e_pinto' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_pinto')?.hp, 1);

  // Attack on Thomas WITH Shield (1 ATK): Escudo annuls completely (0 dmg, breaks shield)
  m = executeAttack(m, 'p_atk3', { type: 'minion', uid: 'e_thomas' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_thomas')?.hp, 4);
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_thomas')?.shield, false);

  // Advance round (reset per-turn tank guard): 1 ATK on Thomas (min 1 dmg -> 3 HP), then kill Pinto -> drops below 2 Tanks!
  m = endTurn(m); // enemy turn
  m = { ...m, player: { ...m.player, deck: [makeHandCardFromDef(maga, 'p_d1')] } };
  m = endTurn(m); // player turn again -> tankSynergyUsedThisTurn reset!

  // 1 ATK on Thomas (no shield now): min 1 damage applies -> 4 -> 3 HP
  m = {
    ...m,
    player: {
      ...m.player,
      board: [
        makeMinion(maga, 'p_min1', { attack: 1, hp: 5, maxHp: 5 }),
        makeMinion(maga, 'p_kill', { attack: 3, hp: 5, maxHp: 5 }),
        makeMinion(maga, 'p_after', { attack: 2, hp: 5, maxHp: 5 }),
      ],
    },
  };
  m = executeAttack(m, 'p_min1', { type: 'minion', uid: 'e_thomas' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_thomas')?.hp, 3, 'Minimum 1 damage enforced');

  // Kill Pinto (1 HP) with p_kill (3 ATK -> -1 tank = 2 dmg -> lethal!)
  m = executeAttack(m, 'p_kill', { type: 'minion', uid: 'e_pinto' });
  assert.equal(m.enemy.board.length, 1);
  assert.deepEqual(m.enemy.activeSynergies, [], '2+ Tanque synergy deactivates when count drops below 2');

  // Next turn, Thomas alone (1 Tank) receives full 2 ATK with NO reduction (3 -> 1 HP)
  m = { ...m, enemy: { ...m.enemy, deck: [makeHandCardFromDef(maga, 'e_d2')] } };
  m = endTurn(m);
  m = { ...m, player: { ...m.player, deck: [makeHandCardFromDef(maga, 'p_d2')] } };
  m = endTurn(m);
  m = executeAttack(m, 'p_after', { type: 'minion', uid: 'e_thomas' });
  assert.equal(m.enemy.board[0].hp, 1, 'With only 1 Tank, no -1 reduction applies');
});

test('2+ Físico synergy grants +1 ATK only when attacking and deactivates below 2', () => {
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!; // fisico 2/1
  const erick = INITIAL_CARDS.find((c) => c.id === 'erick_gordao_t1')!; // fisico 4/2
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!; // suporte 1/4

  let m = createArenaMatch({
    playerCards: [{ card: jonathan, stage: 1 }],
    enemyCards: [{ card: maga, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // Player plays 1st Físico (Jonathan) -> synergy inactive
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      hand: [makeHandCardFromDef(jonathan, 'h_j1'), makeHandCardFromDef(erick, 'h_e1')],
      board: [],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(maga, 'e_m1', { attack: 1, hp: 4, maxHp: 4 })],
    },
  };
  m = playHandCard(m, 'h_j1');
  assert.deepEqual(m.player.activeSynergies, []);

  // Play 2nd Físico (Erick) -> 2+ Físico ACTIVE!
  m = playHandCard(m, 'h_e1');
  assert.deepEqual(m.player.activeSynergies, ['fisico']);

  // Jonathan (2 base ATK) attacks enemy Maga (4 HP) with +1 Físico synergy -> deals 3 damage (4 -> 1 HP)!
  // Jonathan (1 HP) dies to Maga's 1 ATK retaliation -> player drops to 1 Físico -> synergy DEACTIVATES!
  m = executeAttack(m, 'h_j1', { type: 'minion', uid: 'e_m1' });
  assert.equal(m.enemy.board[0].hp, 1, '2+ Físico grants +1 ATK on attack (2 + 1 = 3 dmg)');
  assert.equal(m.player.board.length, 1);
  assert.deepEqual(m.player.activeSynergies, [], '2+ Físico deactivates when falling to 1 Físico');

  // Verify 2+ Físico does NOT boost defending retaliation damage:
  m = {
    ...m,
    activeSide: 'enemy',
    player: {
      ...m.player,
      board: [
        makeMinion(jonathan, 'p_f1', { attack: 2, hp: 5, maxHp: 5 }),
        makeMinion(erick, 'p_f2', { attack: 4, hp: 5, maxHp: 5 }),
      ],
      activeSynergies: ['fisico'],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(maga, 'e_atk', { attack: 1, hp: 5, maxHp: 5 })],
    },
  };
  // Enemy attacks player's Jonathan (2 ATK): retaliation must be base 2 (NOT 3)!
  m = executeAttack(m, 'e_atk', { type: 'minion', uid: 'p_f1' });
  assert.equal(m.enemy.board[0].hp, 3, '2+ Físico must NOT grant +1 ATK when defending');

  // Verify 2+ Físico also grants +1 ATK when attacking enemy Hero directly:
  m = {
    ...m,
    activeSide: 'player',
    enemy: { ...m.enemy, heroHp: 20, board: [] },
    player: {
      ...m.player,
      board: [
        makeMinion(jonathan, 'p_f1', { attack: 2, hp: 5, maxHp: 5 }),
        makeMinion(erick, 'p_f2', { attack: 4, hp: 5, maxHp: 5 }),
      ],
      activeSynergies: ['fisico'],
    },
  };
  m = executeAttack(m, 'p_f1', { type: 'hero' });
  assert.equal(m.enemy.heroHp, 17, '2+ Físico adds +1 ATK on Hero attack (2 + 1 = 3 dmg)');
});

test('2+ Suporte synergy heals most wounded ally (or Hero if all full) at owner turn end and deactivates below 2', () => {
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // suporte
  const vinicius = INITIAL_CARDS.find((c) => c.id === 'vinicius_cintra_t1')!; // suporte
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // tanque 2/5
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;

  let m = createArenaMatch({
    playerCards: [{ card: davisao, stage: 1 }],
    enemyCards: [{ card: renan, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // Case A: 2 Suporte + 1 wounded ally -> heals most wounded ally +1 HP
  const boardWithWounded = [
    makeMinion(davisao, 'p_s1', { hp: 3, maxHp: 3 }),
    makeMinion(vinicius, 'p_s2', { hp: 3, maxHp: 3 }),
    makeMinion(pinto, 'p_tank', { hp: 2, maxHp: 5 }),
  ];
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      heroHp: 15,
      board: boardWithWounded,
      activeSynergies: getActiveSynergies(boardWithWounded),
    },
    enemy: { ...m.enemy, deck: [makeHandCardFromDef(renan, 'e_d1')] },
  };
  assert.deepEqual(m.player.activeSynergies, ['suporte']);
  m = endTurn(m);
  assert.equal(m.player.board.find((b) => b.uid === 'p_tank')?.hp, 3, '2+ Suporte heals wounded ally +1 HP');
  assert.equal(m.player.heroHp, 15, 'Hero not healed when an ally was wounded');

  // Case B: 2 Suporte and ALL allies full HP -> heals Hero +1 HP
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      heroHp: 15,
      board: [
        makeMinion(davisao, 'p_s1', { hp: 3, maxHp: 3 }),
        makeMinion(vinicius, 'p_s2', { hp: 3, maxHp: 3 }),
      ],
    },
    enemy: { ...m.enemy, deck: [makeHandCardFromDef(renan, 'e_d2')] },
  };
  m = endTurn(m);
  assert.equal(m.player.heroHp, 16, '2+ Suporte heals Hero +1 HP when no ally is wounded');

  // Case C: Drops to 1 Suporte -> synergy deactivates, NO heal at end of turn
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      heroHp: 15,
      board: [makeMinion(davisao, 'p_s1', { hp: 2, maxHp: 3 })],
    },
    enemy: { ...m.enemy, deck: [makeHandCardFromDef(renan, 'e_d3')] },
  };
  m = endTurn(m);
  assert.deepEqual(m.player.activeSynergies, []);
  assert.equal(m.player.board[0].hp, 2, '1 Suporte does not trigger 2+ Suporte heal');
  assert.equal(m.player.heroHp, 15);
});

test('2+ Magia synergy adds +1 entry damage (or 1 Hero dmg if no entry damage) and deactivates below 2', () => {
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!; // magia, entry 1 dmg
  const rafael = INITIAL_CARDS.find((c) => c.id === 'rafael_foscolo_t1')!; // magia, NO entry dmg
  const criador = INITIAL_CARDS.find((c) => c.id === CREATOR_CARD_ID)!; // magia, entry 1 AoE
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // tanque 2/5

  let m = createArenaMatch({
    playerCards: [{ card: renan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // 1st Magia (Renan alone): synergy NOT active -> deals base 1 dmg
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      hand: [
        makeHandCardFromDef(renan, 'h_r1'),
        makeHandCardFromDef(renan, 'h_r2'),
        makeHandCardFromDef(rafael, 'h_rf1'),
      ],
      board: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [makeMinion(pinto, 'e_p1', { hp: 5, maxHp: 5 })],
    },
  };
  m = playHandCard(m, 'h_r1', () => 0.0);
  assert.deepEqual(m.player.activeSynergies, []);
  assert.equal(m.enemy.board[0].hp, 4, '1st Magia deals base 1 entry damage');

  // 2nd Magia (Renan with entry damage): 2+ Magia ACTIVE -> deals 1 + 1 = 2 entry damage!
  m = playHandCard(m, 'h_r2', () => 0.0);
  assert.deepEqual(m.player.activeSynergies, ['magia']);
  assert.equal(m.enemy.board[0].hp, 2, '2nd Magia deals 1 + 1 = 2 entry damage');

  // 3rd Magia WITHOUT entry damage (Rafael Foscolo): 2+ Magia ACTIVE -> deals 1 damage to enemy Hero!
  m = playHandCard(m, 'h_rf1', () => 0.0);
  assert.equal(m.enemy.heroHp, 19, 'Magia without entry damage deals 1 damage to enemy Hero under 2+ Magia');

  // Criador Mythic entering with another Magia ally -> AoE deals 1 + 1 = 2 damage to all enemies!
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      board: [makeMinion(rafael, 'p_rf_exist')],
      hand: [makeHandCardFromDef(criador, 'h_cr1')],
    },
    enemy: {
      ...m.enemy,
      board: [
        makeMinion(pinto, 'e_a1', { hp: 5, maxHp: 5 }),
        makeMinion(pinto, 'e_a2', { hp: 2, maxHp: 5 }),
      ],
    },
  };
  m = playHandCard(m, 'h_cr1');
  assert.deepEqual(m.player.activeSynergies, ['magia']);
  assert.equal(m.enemy.board.length, 1, 'Criador with 2+ Magia deals 2 AoE (kills 2 HP enemy)');
  assert.equal(m.enemy.board[0].hp, 3, 'Criador with 2+ Magia reduces 5 HP enemy to 3 HP');

  // Drop back to 0 Magia on board -> playing Rafael alone does NOT ping Hero
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      board: [],
      hand: [makeHandCardFromDef(rafael, 'h_rf_solo')],
    },
    enemy: { ...m.enemy, heroHp: 20, board: [] },
  };
  m = playHandCard(m, 'h_rf_solo');
  assert.deepEqual(m.player.activeSynergies, []);
  assert.equal(m.enemy.heroHp, 20, 'Solo Magia without entry damage does NOT ping Hero');
});

test('Refactored passives (leonardo_ceschin, davisao, pinto, juka) trigger accurately on field synergy', () => {
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // suporte
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // tanque
  const juka = INITIAL_CARDS.find((c) => c.id === 'juka_t1')!; // magia
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!; // magia
  const thomas = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!; // tanque
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!; // fisico
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!; // suporte

  const leonardoCeschin = INITIAL_CARDS.find((c) => c.id === 'leonardo_ceschin')!;
  assert.ok(leonardoCeschin, 'leonardo_ceschin must be registered in INITIAL_CARDS');
  assert.equal(leonardoCeschin.rarity, 'comum');
  assert.equal(leonardoCeschin.primaryType, 'tanque');
  assert.equal(leonardoCeschin.cost, 2);
  assert.equal(leonardoCeschin.baseAtk, 1);
  assert.equal(leonardoCeschin.baseHp, 4);
  assert.equal(leonardoCeschin.passiveTier, 'light');
  assert.equal(leonardoCeschin.hasTaunt, true);
  assert.equal(leonardoCeschin.imageUrl, '/cards/leonardo_ceschin.webp');
  assert.equal('moves' in leonardoCeschin, false, 'leonardo_ceschin must not define a moves field');

  let m = createArenaMatch({
    playerCards: [{ card: davisao, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // 1. Leonardo Ceschin: alone (or with Físico only) -> stays 1/4; with Suporte/Tanque -> becomes 1/5!
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      board: [makeMinion(jonathan, 'p_fis')],
      hand: [makeHandCardFromDef(leonardoCeschin, 'h_leo1')],
    },
  };
  m = playHandCard(m, 'h_leo1');
  assert.equal(m.player.board.find((b) => b.uid === 'h_leo1')?.taunt, true);
  assert.equal(m.player.board.find((b) => b.uid === 'h_leo1')?.hp, 4, 'Leonardo does NOT gain +1 HP with only Físico ally');

  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      board: [makeMinion(maga, 'p_sup')],
      hand: [makeHandCardFromDef(leonardoCeschin, 'h_leo2')],
    },
  };
  m = playHandCard(m, 'h_leo2');
  assert.equal(m.player.board.find((b) => b.uid === 'h_leo2')?.hp, 5, 'Leonardo gains +1 HP with Suporte ally');
  assert.equal(m.player.board.find((b) => b.uid === 'h_leo2')?.maxHp, 5);

  // 2. Davisão: prioritizes wounded Tanque/Físico (+1 HP/maxHp); else first Tanque/Físico; else heals Hero +1 HP
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      heroHp: 15,
      board: [
        makeMinion(thomas, 'p_t_full', { hp: 4, maxHp: 4 }),
        makeMinion(jonathan, 'p_f_wounded', { hp: 1, maxHp: 3 }),
      ],
      hand: [makeHandCardFromDef(davisao, 'h_dav1')],
    },
  };
  m = playHandCard(m, 'h_dav1');
  assert.equal(m.player.board.find((b) => b.uid === 'p_f_wounded')?.hp, 2, 'Davisão prioritizes wounded Físico/Tanque');
  assert.equal(m.player.board.find((b) => b.uid === 'p_f_wounded')?.maxHp, 4);
  assert.equal(m.player.board.find((b) => b.uid === 'p_t_full')?.hp, 4);

  // When no Tanque/Físico is wounded, picks first in line
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      heroHp: 15,
      board: [
        makeMinion(thomas, 'p_t_first', { hp: 4, maxHp: 4 }),
        makeMinion(jonathan, 'p_f_second', { hp: 1, maxHp: 1 }),
      ],
      hand: [makeHandCardFromDef(davisao, 'h_dav2')],
    },
  };
  m = playHandCard(m, 'h_dav2');
  assert.equal(m.player.board.find((b) => b.uid === 'p_t_first')?.hp, 5, 'Davisão buffs first Tanque/Físico when none wounded');
  assert.equal(m.player.board.find((b) => b.uid === 'p_t_first')?.maxHp, 5);

  // When no Tanque/Físico on board, heals Hero +1 HP
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      heroHp: 15,
      board: [makeMinion(maga, 'p_maga_only')],
      hand: [makeHandCardFromDef(davisao, 'h_dav3')],
    },
  };
  m = playHandCard(m, 'h_dav3');
  assert.equal(m.player.heroHp, 16, 'Davisão heals Hero +1 HP when no Tanque/Físico ally is on board');

  // 3. Pinto: Provocar; when surviving an attack, heals +1 HP ONLY if a Suporte ally is on board
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [makeMinion(jonathan, 'p_hit1', { attack: 3, hp: 5, maxHp: 5 })],
    },
    enemy: {
      ...m.enemy,
      board: [
        makeMinion(pinto, 'e_pinto', { hp: 5, maxHp: 5, taunt: true }),
        makeMinion(maga, 'e_sup'),
      ],
    },
  };
  m = executeAttack(m, 'p_hit1', { type: 'minion', uid: 'e_pinto' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_pinto')?.hp, 3, 'Pinto survives 3 dmg (5-3=2) and heals +1 HP (3) with Suporte ally');

  // Without Suporte ally, Pinto does NOT heal on surviving attack
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [makeMinion(jonathan, 'p_hit2', { attack: 3, hp: 5, maxHp: 5 })],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(pinto, 'e_pinto_solo', { hp: 5, maxHp: 5, taunt: true })],
    },
  };
  m = executeAttack(m, 'p_hit2', { type: 'minion', uid: 'e_pinto_solo' });
  assert.equal(m.enemy.board[0].hp, 2, 'Pinto does NOT heal without Suporte ally (5-3=2)');

  // 4. Juka: Entrada deals 2 (+1 from 2+ Magia synergy = 3) to random enemy if another Magia ally is on board; 0 if alone
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      mana: 10,
      board: [],
      hand: [makeHandCardFromDef(juka, 'h_juka_solo')],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(pinto, 'e_target', { hp: 5, maxHp: 5 })],
    },
  };
  m = playHandCard(m, 'h_juka_solo', () => 0.0);
  assert.equal(m.enemy.board[0].hp, 5, 'Juka alone deals 0 entry damage');

  // With another Magia ally (Renan) already on board -> triggers Juka (2) + 2+ Magia synergy (+1) = 3 dmg!
  m = {
    ...m,
    player: {
      ...m.player,
      mana: 10,
      board: [makeMinion(renan, 'p_renan_ally')],
      hand: [makeHandCardFromDef(juka, 'h_juka_syn')],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(pinto, 'e_target2', { hp: 5, maxHp: 5 })],
    },
  };
  m = playHandCard(m, 'h_juka_syn', () => 0.0);
  assert.deepEqual(m.player.activeSynergies, ['magia']);
  assert.equal(m.enemy.board[0].hp, 2, 'Juka with Magia ally deals 2 + 1 (2+ Magia synergy) = 3 damage (5 -> 2 HP)');
});

test('Arena defeat rules: Hero HP <= 0 and immediate defeat on empty board, empty hand, and empty deck', () => {
  const bySlug = (slug: string, promo = false) =>
    INITIAL_CARDS.find((c) => c.characterSlug === slug && Boolean(c.isPromo) === promo)!;

  const jonathan = bySlug('jonathan');
  const renan = bySlug('renan_sousa', false);
  const pinto = bySlug('pinto');
  const yago = bySlug('yago');

  const makeMinion = (card: CardDefinition, uid: string, overrides: Partial<BoardMinion> = {}): BoardMinion => ({
    uid,
    card,
    stage: 1,
    name: card.name,
    cost: card.cost,
    attack: card.baseAtk,
    hp: card.baseHp,
    maxHp: card.baseHp,
    shield: Boolean(card.hasShield),
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    charge: Boolean(card.hasCharge),
    sleeping: false,
    hasAttackedThisTurn: false,
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
    tankSynergyUsedThisTurn: false,
    ...overrides,
  });

  const makeHand = (card: CardDefinition, uid: string): HandCard => ({
    uid,
    isCoin: false,
    cardKind: card.cardKind ?? 'miniao',
    cost: card.cost,
    card,
    stage: 1,
    name: card.name,
    attack: card.baseAtk,
    hp: card.baseHp,
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    shield: Boolean(card.hasShield),
    charge: Boolean(card.hasCharge),
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
  });

  // 1. Defeat by Hero HP <= 0 (direct Hero attack when enemy board is empty)
  let m = createArenaMatch({
    playerCards: [{ card: jonathan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });
  m = {
    ...m,
    activeSide: 'player',
    winner: null,
    player: {
      ...m.player,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_atk', { attack: 4, hp: 3, maxHp: 3 })],
      hand: [makeHand(renan, 'p_h1')],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 3,
      board: [],
      hand: [makeHand(pinto, 'e_h1')],
      deck: [makeHand(pinto, 'e_d1')],
    },
  };
  m = executeAttack(m, 'p_atk', { type: 'hero' });
  assert.equal(m.enemy.heroHp, 0);
  assert.equal(m.winner, 'player', 'Hero HP <= 0 must end the match immediately');

  // 2. Immediate defeat on combat death when board, hand, and deck are all empty (even with Hero HP = 20)
  m = {
    ...m,
    activeSide: 'player',
    winner: null,
    player: {
      ...m.player,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_last', { attack: 2, hp: 2, maxHp: 2 })],
      hand: [],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [makeMinion(pinto, 'e_wall', { attack: 3, hp: 5, maxHp: 5 })],
      hand: [makeHand(pinto, 'e_h1')],
      deck: [],
    },
  };
  assert.equal(isOutOfResources(m.player), false, 'Player still has 1 minion on board');
  m = executeAttack(m, 'p_last', { type: 'minion', uid: 'e_wall' });
  assert.equal(m.player.board.length, 0);
  assert.equal(m.player.heroHp, 20);
  assert.equal(isOutOfResources(m.player), true);
  assert.equal(m.winner, 'enemy', 'Player with empty board, hand, and deck loses immediately regardless of Hero HP');

  // 3. Immediate defeat when entry damage (playHandCard) clears opponent's last minion with empty hand & deck
  m = {
    ...m,
    activeSide: 'player',
    winner: null,
    player: {
      ...m.player,
      mana: 10,
      heroHp: 20,
      board: [],
      hand: [makeHand(renan, 'p_renan_entry')],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [makeMinion(jonathan, 'e_last_1hp', { hp: 1, maxHp: 1 })],
      hand: [],
      deck: [],
    },
  };
  m = playHandCard(m, 'p_renan_entry', () => 0.0);
  assert.equal(m.enemy.board.length, 0);
  assert.equal(m.enemy.heroHp, 20);
  assert.equal(m.winner, 'player', 'Enemy losing last minion to entry damage with empty hand & deck loses immediately');

  // 4. Yago Admin Guard (1x fatal prevented) keeps Yago on board -> NOT defeated for out of resources
  m = {
    ...m,
    activeSide: 'player',
    winner: null,
    player: {
      ...m.player,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_killer', { attack: 6, hp: 5, maxHp: 5 })],
      hand: [],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      adminGuardUsed: false,
      board: [makeMinion(yago, 'e_yago_last', { attack: 1, hp: 6, maxHp: 6, hitsTaken: 0 })],
      hand: [],
      deck: [],
    },
  };
  m = executeAttack(m, 'p_killer', { type: 'minion', uid: 'e_yago_last' });
  assert.equal(m.enemy.board.length, 1, 'Yago survives 1st fatal hit >= 6 with 1 HP (no Shield)');
  assert.equal(m.enemy.board[0].hp, 1);
  assert.equal(m.enemy.board[0].shield, false);
  assert.equal(m.winner, null, 'Match must continue while Yago survives on board');

  // 5. Playing Cristal de Poder as the very last card with empty board & deck triggers immediate defeat
  m = {
    ...m,
    activeSide: 'player',
    winner: null,
    player: {
      ...m.player,
      heroHp: 20,
      mana: 1,
      board: [],
      hand: [makePowerCrystalCard('p_last_coin')],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [],
      hand: [makeHand(pinto, 'e_h_alive')],
      deck: [],
    },
  };
  m = playHandCard(m, 'p_last_coin');
  assert.equal(isOutOfResources(m.player), true);
  assert.equal(m.winner, 'enemy', 'Using Cristal de Poder leaving 0 board, 0 hand, 0 deck triggers immediate defeat');

  // 6. Having 1 card in deck (even with empty board & hand) does NOT trigger out-of-resources defeat
  m = {
    ...m,
    activeSide: 'enemy',
    winner: null,
    player: {
      ...m.player,
      heroHp: 20,
      board: [],
      hand: [],
      deck: [makeHand(renan, 'p_only_deck')],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [makeMinion(pinto, 'e_b1')],
      hand: [],
      deck: [makeHand(pinto, 'e_d1')],
    },
  };
  m = endTurn(m); // player draws their last card into hand -> hand.length === 1
  assert.equal(m.player.deck.length, 0);
  assert.equal(m.player.hand.length, 1);
  assert.equal(m.player.heroHp, 20, 'Drawing the last card from deck must not damage Hero');
  assert.equal(m.winner, null, 'Player who still has a card in deck/hand must not lose');
});

test('Drawing with an empty deck causes no Hero damage, while out-of-resources defeat still triggers', () => {
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!;
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;

  const makeHand = (card: CardDefinition, uid: string): HandCard => ({
    uid,
    isCoin: false,
    cardKind: card.cardKind ?? 'miniao',
    cost: card.cost,
    card,
    stage: 1,
    name: card.name,
    attack: card.baseAtk,
    hp: card.baseHp,
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    shield: Boolean(card.hasShield),
    charge: Boolean(card.hasCharge),
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
  });

  let m = createArenaMatch({
    playerCards: [{ card: renan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // Give player empty deck and 1 Cristal de Poder in hand (not out of resources yet), with 4 HP
  m = {
    ...m,
    activeSide: 'enemy',
    winner: null,
    recentEvents: [],
    player: {
      ...m.player,
      heroHp: 4,
      board: [],
      hand: [makePowerCrystalCard('p_hold_coin')],
      deck: [],
    },
    enemy: {
      ...m.enemy,
      heroHp: 20,
      board: [],
      hand: [makeHand(pinto, 'e_hold')],
      deck: [makeHand(pinto, 'e_d1'), makeHand(pinto, 'e_d2'), makeHand(pinto, 'e_d3')],
    },
  };

  // Turn draw 1 on empty deck -> no card drawn, Hero HP stays 4, no damage event
  m = endTurn(m);
  assert.equal(m.player.heroHp, 4);
  assert.equal(m.player.hand.length, 1);
  assert.equal(m.player.deck.length, 0);
  assert.equal(m.winner, null);
  assert.equal(
    m.recentEvents.some((ev) => ev.targetUid === 'player_hero'),
    false,
    'Empty-deck draw must not emit any Hero damage event'
  );

  // Enemy turn, then Turn draw 2 on empty deck -> still no damage
  m = endTurn(m);
  m = endTurn(m);
  assert.equal(m.player.heroHp, 4);
  assert.equal(m.player.hand.length, 1);
  assert.equal(m.winner, null);

  // Enemy turn, then Turn draw 3 on empty deck -> still no damage
  m = endTurn(m);
  m = endTurn(m);
  assert.equal(m.player.heroHp, 4);
  assert.equal(m.winner, null);

  // Spending the last card in hand leaves board=[], hand=[], deck=[] -> immediate out-of-resources defeat
  m = playHandCard(m, 'p_hold_coin');
  assert.equal(isOutOfResources(m.player), true);
  assert.equal(m.player.heroHp, 4);
  assert.equal(m.winner, 'enemy', 'Empty board + empty hand + empty deck must still trigger immediate defeat');
});

test('Passive 3-beat animation timings (450/350/400ms), reduced-motion fallback, AoE fan grouping, and deduplication work accurately', () => {
  // 1. Centralized timing constants (Option A ~1.2s total)
  assert.equal(PASSIVE_ANIM_TIMINGS.ACTIVATION_MS, 450);
  assert.equal(PASSIVE_ANIM_TIMINGS.TRAVEL_MS, 350);
  assert.equal(PASSIVE_ANIM_TIMINGS.IMPACT_MS, 400);
  assert.equal(PASSIVE_ANIM_TOTAL_MS, 1200);

  assert.deepEqual(getEffectivePassiveTimings(false), {
    activationMs: 450,
    travelMs: 350,
    impactMs: 400,
  });
  const reduced = getEffectivePassiveTimings(true);
  assert.equal(reduced.travelMs, 0, 'prefers-reduced-motion skips projectile travel');
  assert.ok(reduced.activationMs > 0 && reduced.activationMs < 200);
  assert.ok(reduced.impactMs > 0 && reduced.impactMs < 250);

  // 2. Real engine run: Renan Sousa (Criador Mítica) AoE vs 3 enemy minions (normal + Shield + Yago Admin)
  const criador = INITIAL_CARDS.find((c) => c.id === CREATOR_CARD_ID)!;
  const thomas = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const yago = INITIAL_CARDS.find((c) => c.id === 'yago_t1')!;
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!;
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!;
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!;

  const makeMinion = (card: CardDefinition, uid: string, overrides: Partial<BoardMinion> = {}): BoardMinion => ({
    uid,
    card,
    stage: 1,
    name: card.name,
    cost: card.cost,
    attack: card.baseAtk,
    hp: card.baseHp,
    maxHp: card.baseHp,
    shield: Boolean(card.hasShield),
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    charge: Boolean(card.hasCharge),
    sleeping: false,
    hasAttackedThisTurn: false,
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
    tankSynergyUsedThisTurn: false,
    ...overrides,
  });

  const makeHand = (card: CardDefinition, uid: string): HandCard => ({
    uid,
    isCoin: false,
    cardKind: card.cardKind ?? 'miniao',
    cost: card.cost,
    card,
    stage: 1,
    name: card.name,
    attack: card.baseAtk,
    hp: card.baseHp,
    taunt: Boolean(card.hasTaunt || card.primaryType === 'tanque'),
    shield: Boolean(card.hasShield),
    charge: Boolean(card.hasCharge),
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
  });

  let m = createArenaMatch({
    playerCards: [{ card: criador, stage: 1 }],
    enemyCards: [{ card: thomas, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  m = {
    ...m,
    activeSide: 'player',
    recentEvents: [],
    player: {
      ...m.player,
      mana: 10,
      board: [],
      hand: [makeHand(criador, 'p_criador')],
    },
    enemy: {
      ...m.enemy,
      board: [
        makeMinion(yago, 'e_yago', { hp: 1, maxHp: 6, shield: false }),
        makeMinion(thomas, 'e_thomas', { hp: 4, maxHp: 4, shield: true }),
        makeMinion(jonathan, 'e_jon', { hp: 1, maxHp: 2, shield: false }),
      ],
    },
  };

  const afterCriador = playHandCard(m, 'p_criador');
  const criadorSteps = buildPassiveAnimationSteps(afterCriador.recentEvents);

  // Step 0: Self Shield; Step 1: Single AoE damage step fanning to all 3 enemies simultaneously!
  assert.equal(criadorSteps.length, 2, 'Criador must emit Shield step + 1 grouped AoE step (not 4 sequential steps)');
  assert.equal(criadorSteps[0].effectType, 'shield');
  assert.equal(criadorSteps[0].pillLabel, '🛡️ ESCUDO!');
  assert.equal(criadorSteps[0].grantsSelfShield, true);
  assert.equal(criadorSteps[1].effectType, 'damage');
  assert.equal(criadorSteps[1].isAoe, true);
  assert.equal(criadorSteps[1].pillLabel, '⚡ ENTRADA!');
  assert.equal(criadorSteps[1].targets.length, 3, 'All 3 AoE targets fire in one simultaneous fan');
  assert.equal(criadorSteps[1].targets.find((t) => t.targetUid === 'e_thomas')?.shieldBroken, true);
  assert.equal(criadorSteps[1].targets.find((t) => t.targetUid === 'e_jon')?.killed, true);

  // 3. AoE fan geometry separates outer beams laterally
  const arcLeft = computeProjectileArc({ x: 180, y: 380 }, { x: 80, y: 180 }, 0, 3);
  const arcCenter = computeProjectileArc({ x: 180, y: 380 }, { x: 180, y: 180 }, 1, 3);
  const arcRight = computeProjectileArc({ x: 180, y: 380 }, { x: 280, y: 180 }, 2, 3);
  assert.notEqual(arcLeft.control.x, arcLeft.from.x);
  assert.equal(arcCenter.control.x, 180);
  assert.ok(arcLeft.pathD.startsWith('M ') && arcRight.pathD.includes(' Q '));

  // 4. End-turn Maga + 2+ Suporte synergy: deduplicates companion "+1 HP Herói" echo and supplies sourceUid
  let endTurnMatch = createArenaMatch({
    playerCards: [{ card: maga, stage: 1 }],
    enemyCards: [{ card: thomas, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });
  endTurnMatch = {
    ...endTurnMatch,
    activeSide: 'player',
    recentEvents: [],
    player: {
      ...endTurnMatch.player,
      heroHp: 15,
      board: [
        makeMinion(maga, 'p_maga', { hp: 4, maxHp: 4 }),
        makeMinion(davisao, 'p_dav', { hp: 2, maxHp: 3 }),
      ],
    },
    enemy: {
      ...endTurnMatch.enemy,
      deck: [makeHand(thomas, 'e_d1')],
    },
  };
  const afterEnd = endTurn(endTurnMatch);
  const endSteps = buildPassiveAnimationSteps(afterEnd.recentEvents);
  assert.equal(endSteps.length, 2, 'Maga hero heal (deduped) + 2+ Suporte ally heal = 2 clean sequential steps');
  assert.equal(endSteps[0].sourceUid, 'p_maga');
  assert.equal(endSteps[0].targets[0].targetUid, 'player_hero');
  assert.equal(endSteps[0].effectType, 'heal');
  assert.equal(endSteps[0].pillLabel, '💚 CURA!');
  assert.equal(endSteps[1].sourceUid, 'p_maga', '2+ Suporte synergy uses a real Suporte minion on board as origin');
  assert.equal(endSteps[1].targets[0].targetUid, 'p_dav');
  assert.equal(endSteps[1].effectType, 'heal');
  assert.equal(endSteps[1].pillLabel, '✨ SINERGIA!');

  // 5. Effect type classification: HP buff = heal (green/gold), ATK buff = buff_atk (amber/gold)
  assert.equal(
    classifyPassiveEffectType({
      id: 1,
      targetUid: 'p_1',
      sourceUid: 'p_dav',
      side: 'player',
      text: '+1 HP',
      tone: 'buff',
      kind: 'passive',
      badge: 'ENTRADA',
    }),
    'heal'
  );
  assert.equal(
    classifyPassiveEffectType({
      id: 2,
      targetUid: 'p_erick',
      sourceUid: 'p_erick',
      side: 'player',
      text: '+1 ATQ',
      tone: 'buff',
      kind: 'passive',
      badge: 'PASSIVA',
    }),
    'buff_atk'
  );
});

test('Accessory system: deck sanitization, onboarding exclusion, repository persistence, shuffle (9 cards), anti-deadlock, Amizade rules, and AI', () => {
  const amizade = INITIAL_CARDS.find((c) => c.id === AMIZADE_CARD_ID)!;
  const yago = INITIAL_CARDS.find((c) => c.id === 'yago_t1')!;
  const victor = INITIAL_CARDS.find((c) => c.id === 'victor_t1')!;
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!;
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!;
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!;
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!;
  const thomas = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const nowIso = '2026-12-21T12:00:00.000Z';

  assert.ok(amizade);
  assert.equal(amizade.cardKind, 'acessorio');
  assert.equal(amizade.cost, 2);
  assert.equal(amizade.rarity, 'rara');

  const invWithAccessory: PersistedAppState['inventory'] = {
    [AMIZADE_CARD_ID]: { cardId: AMIZADE_CARD_ID, copies: 2, stage: 1, unlockedAt: nowIso },
    yago_t1: { cardId: 'yago_t1', copies: 2, stage: 1, unlockedAt: nowIso },
    victor_t1: { cardId: 'victor_t1', copies: 2, stage: 1, unlockedAt: nowIso },
    pinto_t1: { cardId: 'pinto_t1', copies: 2, stage: 1, unlockedAt: nowIso },
    maga_t1: { cardId: 'maga_t1', copies: 1, stage: 1, unlockedAt: nowIso },
  };

  // 1. sanitizeDeckIds rejects accessories from the main 8-character list
  const sanitizedMain = sanitizeDeckIds(
    [AMIZADE_CARD_ID, 'yago_t1', AMIZADE_CARD_ID, 'victor_t1', 'pinto_t1'],
    invWithAccessory,
    INITIAL_CARDS
  );
  assert.deepEqual(sanitizedMain, ['yago_t1', 'victor_t1', 'pinto_t1']);
  assert.equal(sanitizedMain.includes(AMIZADE_CARD_ID), false);

  // 2. sanitizeAccessoryId accepts only an owned accessory card and returns null otherwise
  assert.equal(sanitizeAccessoryId(AMIZADE_CARD_ID, invWithAccessory, INITIAL_CARDS), AMIZADE_CARD_ID);
  assert.equal(sanitizeAccessoryId(AMIZADE_CARD_ID, {}, INITIAL_CARDS), null, 'Unowned accessory returns null');
  assert.equal(sanitizeAccessoryId('yago_t1', invWithAccessory, INITIAL_CARDS), null, 'Minion card is rejected as accessory');
  assert.equal(sanitizeAccessoryId('non_existent', invWithAccessory, INITIAL_CARDS), null);
  assert.equal(sanitizeAccessoryId(null, invWithAccessory, INITIAL_CARDS), null);
  assert.equal(sanitizeAccessoryId(undefined, invWithAccessory, INITIAL_CARDS), null);

  // 3. Onboarding ignores accessories in minimum 8-card count and starter selection
  const starters = getStarterEligibleCards(INITIAL_CARDS);
  assert.equal(starters.some((c) => c.cardKind === 'acessorio'), false);
  // invWithAccessory has yago(2) + victor(2) + pinto(2) + maga(1) = 7 usable minions (amizade's 2 copies must NOT count!)
  assert.equal(getUsableDeckCardCount(INITIAL_CARDS, invWithAccessory), 7);
  const guidance = getDeckReadinessGuidance(INITIAL_CARDS, invWithAccessory, []);
  assert.deepEqual(guidance, { status: 'need_cards', cardCount: 7, targetCount: 8 });

  // Repository persistence preserves accessoryCardId and defaults legacy decks to null
  const starterState = createStarterState();
  const stateWithInv: PersistedAppState = { ...starterState, inventory: invWithAccessory };
  const saved = saveDeck(
    stateWithInv,
    {
      name: 'Deck Irmãos',
      cardIds: ['yago_t1', 'victor_t1', AMIZADE_CARD_ID],
      accessoryCardId: AMIZADE_CARD_ID,
    },
    true
  );
  assert.deepEqual(saved.savedDeck.cardIds, ['yago_t1', 'victor_t1']);
  assert.equal(saved.savedDeck.accessoryCardId, AMIZADE_CARD_ID);

  const migratedLegacy = migrateRemovedVariants({
    ...stateWithInv,
    savedDecks: [
      { id: 'legacy_1', name: 'Antigo', cardIds: ['yago_t1'], updatedAt: nowIso },
      saved.savedDeck,
    ],
  });
  assert.equal(migratedLegacy.savedDecks[0].accessoryCardId, null);
  assert.equal(migratedLegacy.savedDecks[1].accessoryCardId, AMIZADE_CARD_ID);

  // 4. createArenaMatch shuffles the optional accessory into the deck (9 total cards)
  const eightPlayerCards = [
    { card: yago, stage: 1 as const },
    { card: victor, stage: 1 as const },
    { card: pinto, stage: 1 as const },
    { card: maga, stage: 1 as const },
    { card: renan, stage: 1 as const },
    { card: davisao, stage: 1 as const },
    { card: jonathan, stage: 1 as const },
    { card: thomas, stage: 1 as const },
  ];
  const match9 = createArenaMatch({
    playerCards: eightPlayerCards,
    playerAccessory: { card: amizade, stage: 1 },
    enemyCards: eightPlayerCards,
    playerGoesFirst: true,
    rng: () => 0.42,
  });
  const totalPlayerCards = match9.player.hand.length + match9.player.deck.length;
  assert.equal(totalPlayerCards, 9, '8 character cards + 1 accessory = 9 total drawable cards');
  assert.equal(
    [...match9.player.hand, ...match9.player.deck].filter((c) => c.cardKind === 'acessorio').length,
    1
  );

  // 5. isOutOfResources returns true when board is empty and only accessories remain in hand/deck (no deadlock)
  const amizadeHand = makeHandCardFromDef(amizade, 'h_acc_1');
  assert.equal(isOutOfResources({ board: [], hand: [amizadeHand], deck: [] }), true);
  assert.equal(isOutOfResources({ board: [], hand: [], deck: [amizadeHand] }), true);
  assert.equal(isOutOfResources({ board: [], hand: [amizadeHand], deck: [amizadeHand] }), true);
  assert.equal(
    isOutOfResources({ board: [makeMinion(yago, 'm_yago')], hand: [amizadeHand], deck: [] }),
    false
  );
  assert.equal(
    isOutOfResources({ board: [], hand: [amizadeHand, makeHandCardFromDef(renan, 'h_r')], deck: [] }),
    false
  );

  // Also verify immediate defeat resolves when last board minion dies leaving only Amizade in hand
  let deadlockMatch = createArenaMatch({
    playerCards: [{ card: jonathan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });
  deadlockMatch = {
    ...deadlockMatch,
    activeSide: 'player',
    winner: null,
    player: {
      ...deadlockMatch.player,
      mana: 10,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_last_jon', { attack: 2, hp: 1, maxHp: 1 })],
      hand: [makeHandCardFromDef(amizade, 'p_stuck_acc')],
      deck: [],
    },
    enemy: {
      ...deadlockMatch.enemy,
      heroHp: 20,
      board: [makeMinion(pinto, 'e_big_pinto', { attack: 3, hp: 5, maxHp: 5 })],
      hand: [makeHandCardFromDef(pinto, 'e_h_1')],
      deck: [],
    },
  };
  deadlockMatch = executeAttack(deadlockMatch, 'p_last_jon', { type: 'minion', uid: 'e_big_pinto' });
  assert.equal(deadlockMatch.player.board.length, 0);
  assert.equal(deadlockMatch.player.hand.length, 1);
  assert.equal(deadlockMatch.winner, 'enemy', 'Holding only Amizade with empty board triggers immediate defeat');

  // 6. Amizade rules:
  const makeAmizadeScenario = (board: BoardMinion[]) => ({
    ...deadlockMatch,
    activeSide: 'player' as const,
    winner: null,
    recentEvents: [],
    player: {
      ...deadlockMatch.player,
      mana: 5,
      maxMana: 5,
      board,
      hand: [makeHandCardFromDef(amizade, 'h_amizade')],
      deck: [makeHandCardFromDef(renan, 'd_keep_alive')],
    },
    enemy: {
      ...deadlockMatch.enemy,
      board: [makeMinion(pinto, 'e_p1')],
      hand: [makeHandCardFromDef(pinto, 'e_h1')],
      deck: [makeHandCardFromDef(pinto, 'e_d1')],
    },
  });

  // 6a. Blocked on empty board (0 allies)
  const emptyBoardMatch = makeAmizadeScenario([]);
  const afterEmpty = playHandCard(emptyBoardMatch, 'h_amizade');
  assert.equal(afterEmpty, emptyBoardMatch, 'Amizade must be blocked when board is empty');
  assert.equal(afterEmpty.player.mana, 5);
  assert.equal(afterEmpty.player.hand.length, 1);

  // 6b. +1/+1 without Shield with 1 ally
  const oneAllyMatch = makeAmizadeScenario([makeMinion(pinto, 'p_1', { attack: 2, hp: 5, maxHp: 5, shield: false })]);
  const afterOne = playHandCard(oneAllyMatch, 'h_amizade');
  assert.equal(afterOne.player.mana, 3, 'Costs 2 Mana');
  assert.equal(afterOne.player.hand.length, 0, 'Consumed after single use');
  assert.equal(afterOne.player.board.length, 1, 'Does not occupy a board slot');
  assert.equal(afterOne.player.board[0].attack, 3);
  assert.equal(afterOne.player.board[0].hp, 6);
  assert.equal(afterOne.player.board[0].maxHp, 6);
  assert.equal(afterOne.player.board[0].shield, false);
  assert.deepEqual(afterOne.player.board[0].appliedAccessories, [AMIZADE_CARD_ID]);
  assert.equal(afterOne.player.board[0].appliedAccessorySynergy, undefined);
  const oneEvent = afterOne.recentEvents.find((e) => e.kind === 'accessory');
  assert.ok(oneEvent);
  assert.equal(oneEvent.tone, 'buff');
  assert.equal(oneEvent.badge, 'ACESSÓRIO');

  // 6c. +1/+1 without Shield with 3 allies (including Yago + Victor + 3rd ally -> NO duo synergy!)
  const trioMatch = makeAmizadeScenario([
    makeMinion(yago, 'p_yago', { attack: 5, hp: 6, maxHp: 6, shield: false }),
    makeMinion(victor, 'p_victor', { attack: 4, hp: 5, maxHp: 5, shield: false }),
    makeMinion(maga, 'p_maga', { attack: 1, hp: 4, maxHp: 4, shield: false }),
  ]);
  const afterTrio = playHandCard(trioMatch, 'h_amizade');
  assert.equal(afterTrio.player.board[0].attack, 6);
  assert.equal(afterTrio.player.board[0].hp, 7);
  assert.equal(afterTrio.player.board[0].shield, false, 'Yago + Victor + 3rd ally must NOT grant Shield');
  assert.equal(afterTrio.player.board[1].attack, 5);
  assert.equal(afterTrio.player.board[1].hp, 6);
  assert.equal(afterTrio.player.board[1].shield, false);
  assert.equal(afterTrio.player.board[2].attack, 2);
  assert.equal(afterTrio.player.board[2].hp, 5);
  assert.equal(afterTrio.player.board[2].shield, false);
  assert.equal(afterTrio.recentEvents.every((e) => e.kind === 'accessory' && e.tone === 'buff' && e.badge === 'ACESSÓRIO'), true);

  // 6d. +2/+2 and Shield when Yago and Victor are the ONLY allies on board!
  const duoMatch = makeAmizadeScenario([
    makeMinion(yago, 'p_yago', { attack: 5, hp: 6, maxHp: 6, shield: false }),
    makeMinion(victor, 'p_victor', { attack: 4, hp: 5, maxHp: 5, shield: false }),
  ]);
  const afterDuo = playHandCard(duoMatch, 'h_amizade');
  assert.equal(afterDuo.player.board[0].attack, 7);
  assert.equal(afterDuo.player.board[0].hp, 8);
  assert.equal(afterDuo.player.board[0].maxHp, 8);
  assert.equal(afterDuo.player.board[0].shield, true);
  assert.deepEqual(afterDuo.player.board[0].appliedAccessories, [AMIZADE_CARD_ID]);
  assert.equal(afterDuo.player.board[0].appliedAccessorySynergy, true);
  assert.equal(afterDuo.player.board[1].attack, 6);
  assert.equal(afterDuo.player.board[1].hp, 7);
  assert.equal(afterDuo.player.board[1].maxHp, 7);
  assert.equal(afterDuo.player.board[1].shield, true);
  assert.deepEqual(afterDuo.player.board[1].appliedAccessories, [AMIZADE_CARD_ID]);
  assert.equal(afterDuo.player.board[1].appliedAccessorySynergy, true);
  const duoEvents = afterDuo.recentEvents.filter((e) => e.kind === 'accessory');
  assert.equal(duoEvents.length, 2);
  assert.equal(duoEvents.every((e) => e.tone === 'synergy' && e.badge === 'SINERGIA'), true);

  // 6e. Playable even on a FULL board (4/4)
  const fullBoardMatch = makeAmizadeScenario([
    makeMinion(renan, 'p_1', { attack: 1, hp: 2, maxHp: 2 }),
    makeMinion(maga, 'p_2', { attack: 1, hp: 4, maxHp: 4 }),
    makeMinion(davisao, 'p_3', { attack: 2, hp: 3, maxHp: 3 }),
    makeMinion(pinto, 'p_4', { attack: 2, hp: 5, maxHp: 5 }),
  ]);
  const afterFull = playHandCard(fullBoardMatch, 'h_amizade');
  assert.equal(afterFull.player.board.length, 4);
  assert.equal(afterFull.player.hand.length, 0);
  assert.equal(afterFull.player.mana, 3);
  assert.deepEqual(
    afterFull.player.board.map((m) => [m.attack, m.hp]),
    [
      [2, 3],
      [2, 5],
      [3, 4],
      [3, 6],
    ]
  );

  // 7. AI behavior with accessories: never summons on empty board; prioritizes Amizade on Yago+Victor duo
  const aiEmptyBoard = {
    ...deadlockMatch,
    activeSide: 'enemy' as const,
    winner: null,
    enemy: {
      ...deadlockMatch.enemy,
      mana: 5,
      maxMana: 5,
      board: [],
      hand: [makeHandCardFromDef(amizade, 'e_acc')],
      deck: [makeHandCardFromDef(pinto, 'e_d1')],
    },
  };
  assert.deepEqual(chooseNextAiAction(aiEmptyBoard), { type: 'end_turn' });

  const aiSynergyBoard = {
    ...aiEmptyBoard,
    enemy: {
      ...aiEmptyBoard.enemy,
      mana: 5,
      maxMana: 5,
      board: [makeMinion(yago, 'e_yago'), makeMinion(victor, 'e_victor')],
      hand: [makeHandCardFromDef(pinto, 'e_pinto_h'), makeHandCardFromDef(amizade, 'e_acc')],
    },
  };
  assert.deepEqual(chooseNextAiAction(aiSynergyBoard), {
    type: 'play_card',
    handUid: 'e_acc',
  });
});

test('Arena endReason explicitly reports hp_zero, no_cards, and concede across match resolutions', () => {
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!;
  const jonathan = INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!;

  const makeMinion = (card: CardDefinition, uid: string, overrides: Partial<BoardMinion> = {}): BoardMinion => ({
    uid,
    card,
    stage: 1,
    name: card.name,
    cost: card.cost,
    attack: 2,
    hp: 3,
    maxHp: 3,
    shield: false,
    taunt: false,
    charge: false,
    sleeping: false,
    hasAttackedThisTurn: false,
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
    ...overrides,
  });

  const makeHandCard = (card: CardDefinition, uid: string): HandCard => ({
    uid,
    isCoin: false,
    cardKind: card.cardKind ?? 'miniao',
    cost: card.cost,
    card,
    stage: 1,
    name: card.name,
    attack: 2,
    hp: 3,
    taunt: false,
    shield: false,
    charge: false,
    primaryType: card.primaryType,
    passiveName: card.passiveName,
    passiveDesc: card.passiveDesc,
  });

  // 1. Fresh match starts with endReason === null
  const baseMatch = createArenaMatch({
    playerCards: [{ card: jonathan, stage: 1 }],
    enemyCards: [{ card: pinto, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });
  assert.equal(baseMatch.winner, null);
  assert.equal(baseMatch.endReason, null);

  // 2. Hero HP <= 0 sets endReason === 'hp_zero'
  const lethalMatch: typeof baseMatch = {
    ...baseMatch,
    activeSide: 'player',
    winner: null,
    endReason: null,
    player: {
      ...baseMatch.player,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_atk', { attack: 5, hp: 5, maxHp: 5 })],
      hand: [makeHandCard(jonathan, 'p_h')],
      deck: [],
    },
    enemy: {
      ...baseMatch.enemy,
      heroHp: 3,
      board: [],
      hand: [makeHandCard(pinto, 'e_h')],
      deck: [],
    },
  };
  const afterLethal = executeAttack(lethalMatch, 'p_atk', { type: 'hero' });
  assert.equal(afterLethal.winner, 'player');
  assert.equal(afterLethal.endReason, 'hp_zero');

  // 3. Empty board + empty hand + empty deck sets endReason === 'no_cards'
  const noCardsMatch: typeof baseMatch = {
    ...baseMatch,
    activeSide: 'player',
    winner: null,
    endReason: null,
    player: {
      ...baseMatch.player,
      heroHp: 20,
      board: [makeMinion(jonathan, 'p_last', { attack: 1, hp: 1, maxHp: 1 })],
      hand: [],
      deck: [],
    },
    enemy: {
      ...baseMatch.enemy,
      heroHp: 20,
      board: [makeMinion(pinto, 'e_wall', { attack: 3, hp: 5, maxHp: 5 })],
      hand: [makeHandCard(pinto, 'e_h')],
      deck: [],
    },
  };
  const afterNoCards = executeAttack(noCardsMatch, 'p_last', { type: 'minion', uid: 'e_wall' });
  assert.equal(afterNoCards.winner, 'enemy');
  assert.equal(afterNoCards.endReason, 'no_cards');

  // 4. resolveMatchOutcome respects priority: hp_zero over no_cards
  const bothOutcome = resolveMatchOutcome(
    { ...baseMatch.player, heroHp: 0, board: [], hand: [], deck: [] },
    { ...baseMatch.enemy, heroHp: 10, board: [], hand: [], deck: [] },
    'player'
  );
  assert.deepEqual(bothOutcome, { winner: 'enemy', endReason: 'hp_zero' });

  // 5. concedeMatch sets endReason === 'concede' and picks the opposing winner
  const afterPlayerConcede = concedeMatch(baseMatch, 'player');
  assert.equal(afterPlayerConcede.winner, 'enemy');
  assert.equal(afterPlayerConcede.endReason, 'concede');

  const afterEnemyConcede = concedeMatch(baseMatch, 'enemy');
  assert.equal(afterEnemyConcede.winner, 'player');
  assert.equal(afterEnemyConcede.endReason, 'concede');
});

test('PvP battles always grant 0 coins and 0 XP and do not touch clearedPveIds', () => {
  const profile = makeTestProfile({ clearedPveIds: ['pve_lobby_lol'] });

  const pvpWin = resolvePveBattleRewards(profile, {
    mode: 'pvp',
    opponentId: 'pvp_friend_123',
    won: true,
    rewardCoins: 100,
    rewardXp: 75,
  });
  assert.equal(pvpWin.isFirstClear, false);
  assert.equal(pvpWin.isTrainingReplay, false);
  assert.equal(pvpWin.gainedCoins, 0);
  assert.equal(pvpWin.gainedXp, 0);
  assert.deepEqual(pvpWin.nextClearedPveIds, ['pve_lobby_lol']);

  const pvpLoss = resolvePveBattleRewards(profile, {
    mode: 'pvp',
    opponentId: 'pvp_friend_123',
    won: false,
    rewardCoins: 100,
    rewardXp: 75,
  });
  assert.equal(pvpLoss.isFirstClear, false);
  assert.equal(pvpLoss.isTrainingReplay, false);
  assert.equal(pvpLoss.gainedCoins, 0);
  assert.equal(pvpLoss.gainedXp, 0);
  assert.deepEqual(pvpLoss.nextClearedPveIds, ['pve_lobby_lol']);
});

test('buildHydratedStateFromRemote treats Supabase as single source of truth and hydrates all new fields', () => {
  const hydrated = buildHydratedStateFromRemote({
    userId: 'user-uuid-1',
    displayNameFallback: 'Fallback',
    profileRow: {
      id: 'user-uuid-1',
      display_name: 'Renan Real',
      avatar_url: 'https://example.com/a.png',
      level: 3,
      xp: 320,
      coins: 150,
      wins_pve: 4,
      wins_pvp: 2,
      creator_challenge_cleared: false,
      is_admin: false,
      has_chosen_starter: true,
      last_daily_pack_date: '2026-12-22',
      last_weekly_coin_pack_at: '2026-12-20T12:00:00.000Z',
      packs_opened_count: 5,
      packs_since_rare: 2,
      cleared_pve_ids: ['pve_lobby_lol'],
    },
    userCardsRows: [
      {
        card_id: 'pinto_t1',
        copies: 2,
        stage: 1,
        serial_number: null,
        unlocked_at: '2026-12-10T10:00:00.000Z',
      },
      {
        card_id: AMIZADE_CARD_ID,
        copies: 1,
        stage: 1,
        serial_number: null,
        unlocked_at: '2026-12-12T10:00:00.000Z',
      },
    ],
    deckRows: [
      {
        client_deck_id: 'deck_a',
        name: 'Deck A',
        card_ids: ['pinto_t1'],
        accessory_card_id: null,
        is_active: false,
        updated_at: '2026-12-15T10:00:00.000Z',
      },
      {
        client_deck_id: 'deck_b',
        name: 'Deck B',
        card_ids: ['pinto_t1', 'pinto_t1'],
        accessory_card_id: AMIZADE_CARD_ID,
        is_active: true,
        updated_at: '2026-12-16T10:00:00.000Z',
      },
    ],
    remoteCards: [
      {
        id: 'amizade_rara',
        season_id: 't1-palheimmon',
        character_slug: 'amizade',
        name: 'Amizade',
        subtitle: 'Em Nome da Amizade',
        rarity: 'rara',
        card_kind: 'acessorio',
        is_promo: false,
        pity_only: true,
        is_tier1_base: false,
        primary_type: 'suporte',
        base_hp: 0,
        base_atk: 0,
        base_def: 0,
        base_spd: 0,
        cost: 2,
        passive_tier: 'strong',
        has_taunt: false,
        has_shield: false,
        has_charge: false,
        passive_name: 'Em nome da AMIZAAAAAAAADE!',
        passive_desc: 'Buff',
        moves: [],
        image_url: '/cards/amizade.webp',
      },
    ],
    wonBattleOpponentIds: ['pve_farmadores'],
  });

  // Inventory only contains remote cards (no local DEV leakage)
  assert.deepEqual(Object.keys(hydrated.inventory).sort(), [AMIZADE_CARD_ID, 'pinto_t1'].sort());

  // Profile fields hydrated completely
  assert.equal(hydrated.profile.id, 'user-uuid-1');
  assert.equal(hydrated.profile.displayName, 'Renan Real');
  assert.equal(hydrated.profile.hasChosenStarter, true);
  assert.equal(hydrated.profile.lastDailyPackDate, '2026-12-22');
  assert.equal(hydrated.profile.lastWeeklyCoinPackAt, '2026-12-20T12:00:00.000Z');
  assert.equal(hydrated.profile.packsOpenedCount, 5);
  assert.equal(hydrated.profile.packsSinceRare, 2);
  assert.deepEqual(hydrated.profile.clearedPveIds.sort(), ['pve_farmadores', 'pve_lobby_lol'].sort());

  // Multi-deck hydration preserves accessoryCardId and is_active selection
  assert.equal(hydrated.savedDecks.length, 2);
  assert.equal(hydrated.activeDeckId, 'deck_b');
  assert.deepEqual(hydrated.activeDeckIds, ['pinto_t1', 'pinto_t1']);
  assert.equal(hydrated.savedDecks[1].accessoryCardId, AMIZADE_CARD_ID);

  // Remote cards preserve new columns
  assert.equal(hydrated.customCards[0].cardKind, 'acessorio');
  assert.equal(hydrated.customCards[0].cost, 2);
  assert.equal(hydrated.customCards[0].pityOnly, true);
  assert.equal(hydrated.customCards[0].passiveTier, 'strong');
});

test('buildHydratedStateFromRemote returns empty inventory and decks for fresh remote account', () => {
  const hydrated = buildHydratedStateFromRemote({
    userId: 'fresh-user',
    displayNameFallback: 'Novo Jogador',
    profileRow: {
      id: 'fresh-user',
      display_name: 'Novo Jogador',
      level: 1,
      xp: 0,
      coins: 100,
      wins_pve: 0,
      wins_pvp: 0,
      creator_challenge_cleared: false,
      is_admin: false,
      has_chosen_starter: false,
      last_daily_pack_date: null,
      last_weekly_coin_pack_at: null,
      packs_opened_count: 0,
      packs_since_rare: 0,
      cleared_pve_ids: [],
    },
    userCardsRows: [],
    deckRows: [],
    remoteCards: [],
  });

  assert.equal(Object.keys(hydrated.inventory).length, 0);
  assert.equal(hydrated.savedDecks.length, 0);
  assert.equal(hydrated.activeDeckId, '');
  assert.deepEqual(hydrated.activeDeckIds, []);
  assert.equal(hydrated.profile.hasChosenStarter, false);
});

test('createSeededRng produces identical deterministic sequences across clients and stays in [0, 1)', () => {
  const seeds = [1, 42, 1337, 2147483647];

  for (const seed of seeds) {
    const rngA = createSeededRng(seed);
    const rngB = createSeededRng(seed);
    const seqA = Array.from({ length: 100 }, () => rngA());
    const seqB = Array.from({ length: 100 }, () => rngB());

    assert.deepEqual(seqA, seqB, `Seed ${seed} must produce identical sequences`);
    for (const val of seqA) {
      assert.ok(val >= 0 && val < 1, `PRNG value ${val} must be in [0, 1)`);
    }
  }

  const rng1 = createSeededRng(100);
  const rng2 = createSeededRng(101);
  assert.notDeepEqual(
    Array.from({ length: 10 }, () => rng1()),
    Array.from({ length: 10 }, () => rng2())
  );
});

test('generateRoomCode generates 6 valid unambiguous uppercase chars and generateMatchSeed fits Postgres int32', () => {
  const ambiguous = new Set(['0', 'O', '1', 'I']);

  for (let i = 0; i < 200; i += 1) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(code, code.toUpperCase());
    assert.equal(isValidRoomCode(code), true, `Generated code ${code} must be valid`);
    for (const ch of code) {
      assert.equal(ambiguous.has(ch), false, `Code ${code} must not contain ambiguous char ${ch}`);
      assert.equal(ROOM_CODE_ALPHABET.includes(ch), true, `Char ${ch} must be in ROOM_CODE_ALPHABET`);
    }

    const seed = generateMatchSeed();
    assert.equal(Number.isInteger(seed), true);
    assert.ok(seed >= 1 && seed <= 2147483647, `Seed ${seed} must fit positive Postgres integer`);
  }

  assert.equal(normalizeRoomCode(' ab-c2 34 '), 'ABC234');
  assert.equal(isValidRoomCode('ABC01O'), false);
  assert.equal(isValidRoomCode('ABCDE'), false);
  assert.equal(isValidRoomCode('ABCDEFG'), false);
  assert.equal(isValidRoomCode('ABC234'), true);
});

test('reconstructPvpMatchState produces exact mirrored states for host and guest across RNG cards, combat, dedup/sort, and concede', () => {
  const hostId = 'host-uuid-001';
  const guestId = 'guest-uuid-002';

  const baseRoom: PvpRoomRow = {
    code: 'PAL42X',
    host_id: hostId,
    host_name: 'Host',
    guest_id: guestId,
    guest_name: 'Guest',
    host_deck: {
      cardIds: [
        'renan_sousa_t1',
        'renan_sousa_t1',
        'jonathan_t1',
        'jonathan_t1',
        'davisao_t1',
        'juka_t1',
        'matheux_t1',
        'pinto_t1',
      ],
      accessoryCardId: AMIZADE_CARD_ID,
      stages: { renan_sousa_t1: 2, pinto_t1: 3 },
    },
    guest_deck: {
      cardIds: [
        'renan_sousa_t1',
        'jonathan_t1',
        'jonathan_t1',
        'davisao_t1',
        'maga_t1',
        'juka_t1',
        'matheux_t1',
        'thomas_t1',
      ],
      accessoryCardId: AMIZADE_CARD_ID,
      stages: { thomas_t1: 2, maga_t1: 4 },
    },
    seed: 987654321,
    status: 'playing',
    winner_id: null,
    created_at: '2026-12-22T15:00:00.000Z',
    updated_at: '2026-12-22T15:01:00.000Z',
  };

  // Waiting room & non-participant safely return null
  assert.equal(
    reconstructPvpMatchState({ ...baseRoom, guest_id: null, guest_deck: null }, [], hostId, INITIAL_CARDS),
    null
  );
  assert.equal(reconstructPvpMatchState(baseRoom, [], 'stranger-uuid', INITIAL_CARDS), null);

  // Build a realistic multi-turn action log dynamically driven by the active side
  const actions: PvpActionRow[] = [];
  let seq = 1;

  const pushAction = (actorId: string, action: PvpActionPayload) => {
    actions.push({
      id: seq,
      room_code: baseRoom.code,
      seq,
      actor_id: actorId,
      action,
      created_at: '2026-12-22T15:02:00.000Z',
    });
    seq += 1;
  };

  // Simulate up to 6 turns playing affordable cards and attacking valid targets
  for (let step = 0; step < 6; step += 1) {
    let hostSnapshot = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
    if (hostSnapshot.winner) break;

    const actorSide = hostSnapshot.activeSide;
    const actorId = actorSide === 'player' ? hostId : guestId;

    // Play up to 2 playable cards this turn
    for (let p = 0; p < 2; p += 1) {
      hostSnapshot = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
      if (hostSnapshot.winner || hostSnapshot.activeSide !== actorSide) break;
      const sideState = hostSnapshot[actorSide];
      const playable = sideState.hand.find((c) => {
        if (sideState.mana < c.cost) return false;
        if (c.isCoin) return true;
        if (c.cardKind === 'acessorio') return sideState.board.length >= 1;
        return sideState.board.length < 4;
      });
      if (!playable) break;
      pushAction(actorId, { type: 'play_card', handUid: playable.uid });
    }

    // Attack with any ready minion
    hostSnapshot = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
    const sideAfterPlay = hostSnapshot[actorSide];
    for (const minion of sideAfterPlay.board) {
      const current = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
      if (current.winner || current.activeSide !== actorSide) break;
      const valid = getValidAttackTargets(current, minion.uid);
      if (valid.minionUids.length > 0) {
        pushAction(actorId, {
          type: 'attack',
          attackerUid: minion.uid,
          target: { type: 'minion', uid: valid.minionUids[0] },
        });
      } else if (valid.canHitHero) {
        pushAction(actorId, {
          type: 'attack',
          attackerUid: minion.uid,
          target: { type: 'hero' },
        });
      }
    }

    pushAction(actorId, { type: 'end_turn' });
  }

  // Test duplicate & out-of-order seq resilience before final comparison
  const shuffledWithDupes = [...actions, actions[0]].reverse();

  const hostView = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
  const guestView = reconstructPvpMatchState(baseRoom, shuffledWithDupes, guestId, INITIAL_CARDS)!;

  assert.equal(hostView.turnNumber, guestView.turnNumber);
  assert.equal(hostView.firstSide === 'player', guestView.firstSide === 'enemy');
  assert.equal(hostView.activeSide === 'player', guestView.activeSide === 'enemy');
  assert.equal(hostView.winner, guestView.winner ? (guestView.winner === 'player' ? 'enemy' : 'player') : null);
  assert.equal(hostView.endReason ?? null, guestView.endReason ?? null);
  assert.deepEqual(hostView.player, guestView.enemy);
  assert.deepEqual(hostView.enemy, guestView.player);

  // Check mirrored recentEvents side and hero/mana targetUid
  assert.equal(hostView.recentEvents.length, guestView.recentEvents.length);
  hostView.recentEvents.forEach((hEv, idx) => {
    const gEv = guestView.recentEvents[idx];
    assert.equal(hEv.side === 'player', gEv.side === 'enemy');
    if (hEv.targetUid === 'player_hero') assert.equal(gEv.targetUid, 'enemy_hero');
    else if (hEv.targetUid === 'enemy_hero') assert.equal(gEv.targetUid, 'player_hero');
    else if (hEv.targetUid === 'player_mana') assert.equal(gEv.targetUid, 'enemy_mana');
    else if (hEv.targetUid === 'enemy_mana') assert.equal(gEv.targetUid, 'player_mana');
    else assert.equal(hEv.targetUid, gEv.targetUid);
  });

  // Off-turn concede works for either participant and mirrors winner/endReason accurately
  pushAction(guestId, { type: 'concede' });
  const hostAfterConcede = reconstructPvpMatchState(baseRoom, actions, hostId, INITIAL_CARDS)!;
  const guestAfterConcede = reconstructPvpMatchState(baseRoom, actions, guestId, INITIAL_CARDS)!;
  assert.equal(hostAfterConcede.winner, 'player');
  assert.equal(guestAfterConcede.winner, 'enemy');
  assert.equal(hostAfterConcede.endReason, 'concede');
  assert.equal(guestAfterConcede.endReason, 'concede');
});

test('PvP deck snapshot, share link, and WhatsApp URL helpers work accurately', () => {
  const nowIso = '2026-12-22T15:00:00.000Z';
  const inv = {
    pinto_t1: { cardId: 'pinto_t1', copies: 3, stage: 2 as const, unlockedAt: nowIso },
    juka_t1: { cardId: 'juka_t1', copies: 7, stage: 3 as const, unlockedAt: nowIso },
    [AMIZADE_CARD_ID]: { cardId: AMIZADE_CARD_ID, copies: 1, stage: 1 as const, unlockedAt: nowIso },
  };

  const snapshot = buildPvpDeckSnapshot(
    { cardIds: ['pinto_t1', 'juka_t1'], accessoryCardId: AMIZADE_CARD_ID },
    inv,
    INITIAL_CARDS
  );
  assert.deepEqual(snapshot.cardIds, ['pinto_t1', 'juka_t1']);
  assert.equal(snapshot.accessoryCardId, AMIZADE_CARD_ID);
  assert.equal(snapshot.stages.pinto_t1, 2);
  assert.equal(snapshot.stages.juka_t1, 3);
  assert.equal(snapshot.stages[AMIZADE_CARD_ID], 1);

  // Unowned accessory is sanitized to null
  const sanitizedSnapshot = buildPvpDeckSnapshot(
    { cardIds: ['pinto_t1'], accessoryCardId: AMIZADE_CARD_ID },
    { pinto_t1: inv.pinto_t1 },
    INITIAL_CARDS
  );
  assert.equal(sanitizedSnapshot.accessoryCardId, null);
  assert.equal(sanitizedSnapshot.stages[AMIZADE_CARD_ID], undefined);

  // Share & WhatsApp URLs normalize room code and trailing slashes
  assert.equal(
    buildPvpShareUrl('https://amigodex.app///', ' a7k-9p2 '),
    'https://amigodex.app/?sala=A7K9P2'
  );
  const waUrl = buildPvpWhatsAppUrl('https://amigodex.app', 'a7k9p2');
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(waUrl.slice('https://wa.me/?text='.length));
  assert.ok(decoded.includes('A7K9P2'));
  assert.ok(decoded.includes('https://amigodex.app/?sala=A7K9P2'));
});

test('AuthGate: preserves ?sala=CODIGO across OAuth via sessionStorage and clears key on consumption', () => {
  const store = new Map<string, string>();
  const mockSessionStorage: StorageLike = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };

  // 1. User lands with ?sala=a7k9p2 before OAuth redirect -> saved normalized in sessionStorage
  const capturedBeforeOAuth = capturePendingRoomFromUrl('?sala=a7k-9p2', mockSessionStorage);
  assert.equal(capturedBeforeOAuth, 'A7K9P2');
  assert.equal(store.get(PVP_PENDING_INVITE_STORAGE_KEY), 'A7K9P2');

  // 2. After OAuth returns to origin without ?sala=, code is restored from sessionStorage
  const restoredAfterOAuth = capturePendingRoomFromUrl('?code=oauth_code_123', mockSessionStorage);
  assert.equal(restoredAfterOAuth, 'A7K9P2');
  assert.equal(store.get(PVP_PENDING_INVITE_STORAGE_KEY), 'A7K9P2');

  // 3. Consuming after login + sync returns code and clears sessionStorage key
  const consumed = consumePendingRoomCode(restoredAfterOAuth, mockSessionStorage);
  assert.equal(consumed, 'A7K9P2');
  assert.equal(store.has(PVP_PENDING_INVITE_STORAGE_KEY), false);

  // 4. Subsequent loads without ?sala= return null
  assert.equal(capturePendingRoomFromUrl('', mockSessionStorage), null);

  // 5. Invalid room codes in URL are ignored and never stored
  assert.equal(capturePendingRoomFromUrl('?sala=INVALID01', mockSessionStorage), null);
  assert.equal(store.has(PVP_PENDING_INVITE_STORAGE_KEY), false);
});

test('AuthGate: enforces 2-state login & Supabase sync gate and never unlocks on sync error', () => {
  const starterState = createStarterState();

  // State 1: No session -> unauthenticated (blocks game)
  const noSession = resolveHydrationOutcome({ state: starterState }, false);
  assert.equal(noSession.nextStatus, 'unauthenticated');
  assert.equal(noSession.shouldApplyState, false);
  assert.equal(noSession.errorMessage, null);

  // State 2 error: Network/Supabase error -> sync_error (blocks game, does NOT apply local state)
  const networkFailure = resolveHydrationOutcome(
    { state: starterState, email: 'player@example.com', error: 'Failed to fetch' },
    false
  );
  assert.equal(networkFailure.nextStatus, 'sync_error');
  assert.equal(networkFailure.shouldApplyState, false);
  assert.equal(networkFailure.email, 'player@example.com');
  assert.ok(networkFailure.errorMessage?.includes('Sem conexão'));

  // State 2 error when Supabase is paused/unavailable
  const pausedMsg = formatFriendlySyncError('503 Service Unavailable');
  assert.ok(pausedMsg.includes('temporariamente indisponível'));

  // Pending sync before initial ready cannot unlock with local state
  const pendingBeforeReady = resolveHydrationOutcome(
    { state: starterState, email: 'player@example.com', skippedDueToPendingSync: true },
    false
  );
  assert.equal(pendingBeforeReady.nextStatus, 'sync_error');
  assert.equal(pendingBeforeReady.shouldApplyState, false);

  // Pending sync while already ready keeps user in game without overwriting state
  const pendingWhileReady = resolveHydrationOutcome(
    { state: starterState, email: 'player@example.com', skippedDueToPendingSync: true },
    true
  );
  assert.equal(pendingWhileReady.nextStatus, 'ready');
  assert.equal(pendingWhileReady.shouldApplyState, false);

  // State 3: Successful sync with session -> ready and applies remote state
  const synced = resolveHydrationOutcome(
    { state: starterState, email: 'player@example.com' },
    false
  );
  assert.equal(synced.nextStatus, 'ready');
  assert.equal(synced.shouldApplyState, true);
  assert.equal(synced.errorMessage, null);
  assert.equal(synced.email, 'player@example.com');

  // Post-sync routing respects has_chosen_starter first, then pending PvP room
  assert.equal(resolvePostSyncDestination(false, null), 'starter_picker');
  assert.equal(resolvePostSyncDestination(false, 'A7K9P2'), 'starter_picker');
  assert.equal(resolvePostSyncDestination(true, 'A7K9P2'), 'arena_pvp');
  assert.equal(resolvePostSyncDestination(true, null), 'app');
});

test('battleTutorial: persists seen flag safely in localStorage', () => {
  const store = new Map<string, string>();
  const mockStorage: Pick<Storage, 'getItem' | 'setItem'> = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };

  assert.equal(hasSeenBattleTutorial(mockStorage), false);
  markBattleTutorialSeen(mockStorage);
  assert.equal(store.get(BATTLE_TUTORIAL_STORAGE_KEY), 'true');
  assert.equal(hasSeenBattleTutorial(mockStorage), true);

  // Undefined storage returns false and does not throw
  assert.equal(hasSeenBattleTutorial(undefined), false);
  assert.doesNotThrow(() => markBattleTutorialSeen(undefined));
});

test('Enrico passive "Olho de Mercado (550M)": gains +1 ATK on kill (attacking and defending)', () => {
  const enrico = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!; // 1/2 magia

  let m = createArenaMatch({
    playerCards: [{ card: enrico, stage: 1 }],
    enemyCards: [{ card: renan, stage: 1 }],
    playerGoesFirst: true,
    rng: () => 0.1,
  });

  // 1. Attacking kill: Enrico (3/3) destroys Renan (1/2), survives at 3/2 and gains +1 ATK -> 4/2
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [makeMinion(enrico, 'p_enrico', { attack: 3, hp: 3, maxHp: 3 })],
    },
    enemy: {
      ...m.enemy,
      board: [makeMinion(renan, 'e_renan_1', { attack: 1, hp: 2, maxHp: 2 })],
    },
  };
  m = executeAttack(m, 'p_enrico', { type: 'minion', uid: 'e_renan_1' });
  assert.equal(m.enemy.board.length, 0);
  assert.equal(m.player.board.length, 1);
  assert.equal(m.player.board[0].attack, 4, 'Enrico gains +1 ATK when killing as attacker');
  assert.equal(m.player.board[0].hp, 2);

  // 2. Defending kill: enemy attacks Enrico (4/2) with Renan (1/2), Renan dies, Enrico survives at 1 HP and gains +1 ATK -> 5/1
  m = {
    ...m,
    activeSide: 'enemy',
    enemy: {
      ...m.enemy,
      board: [makeMinion(renan, 'e_renan_2', { attack: 1, hp: 2, maxHp: 2 })],
    },
  };
  m = executeAttack(m, 'e_renan_2', { type: 'minion', uid: 'p_enrico' });
  assert.equal(m.enemy.board.length, 0);
  assert.equal(m.player.board.length, 1);
  assert.equal(m.player.board[0].attack, 5, 'Enrico gains +1 ATK when killing as defender');
  assert.equal(m.player.board[0].hp, 1);
});

test('PvP Hub helpers: map RPC rows, locate player rank, and format relative time in pt-BR', () => {
  const ranking = mapRankingRows([
    { id: 'u1', display_name: 'Yago', avatar_url: 'https://img/y.png', level: 4, wins_pvp: 7 },
    { id: 'u2', display_name: '  ', avatar_url: '', level: 0, wins_pvp: -2 },
    { id: '', display_name: 'Inválido', level: 1, wins_pvp: 9 },
    null,
  ]);
  assert.deepEqual(ranking, [
    { id: 'u1', displayName: 'Yago', avatarUrl: 'https://img/y.png', level: 4, winsPvp: 7 },
    { id: 'u2', displayName: 'Desafiante', avatarUrl: null, level: 1, winsPvp: 0 },
  ]);

  assert.deepEqual(findPlayerRankingPosition(ranking, 'u1', 0), { rank: 1, winsPvp: 7 });
  assert.deepEqual(findPlayerRankingPosition(ranking, 'u2', 3), { rank: 2, winsPvp: 0 });
  assert.deepEqual(findPlayerRankingPosition(ranking, 'unranked', 2), { rank: null, winsPvp: 2 });
  assert.deepEqual(findPlayerRankingPosition(ranking, undefined, 0), { rank: null, winsPvp: 0 });

  const openRooms = mapOpenRoomRows([
    { code: 'a7k9p2', host_id: 'u1', host_name: 'Yago', created_at: '2026-12-23T19:00:00.000Z' },
    { code: 'BAD', host_id: 'u2', host_name: 'X', created_at: '2026-12-23T19:00:00.000Z' },
    { code: 'Z8M4Q2', host_id: '', host_name: 'SemHost', created_at: '2026-12-23T19:00:00.000Z' },
  ]);
  assert.deepEqual(openRooms, [
    { code: 'A7K9P2', hostId: 'u1', hostName: 'Yago', createdAt: '2026-12-23T19:00:00.000Z' },
  ]);

  const recent = mapRecentMatchRows([
    {
      room_id: 'A7K9P2',
      winner_id: 'u1',
      winner_name: 'Yago',
      loser_name: 'Renan',
      finished_at: '2026-12-23T18:50:00.000Z',
    },
    { room_id: '', winner_id: 'u1', winner_name: 'A', loser_name: 'B', finished_at: '2026-12-23T18:50:00.000Z' },
  ]);
  assert.deepEqual(recent, [
    {
      roomId: 'A7K9P2',
      winnerId: 'u1',
      winnerName: 'Yago',
      loserName: 'Renan',
      finishedAt: '2026-12-23T18:50:00.000Z',
    },
  ]);

  const baseNow = Date.parse('2026-12-23T19:00:00.000Z');
  assert.equal(formatRelativeTimePtBr('2026-12-23T18:59:35.000Z', baseNow), 'agora');
  assert.equal(formatRelativeTimePtBr('2026-12-23T18:50:00.000Z', baseNow), 'há 10 min');
  assert.equal(formatRelativeTimePtBr('2026-12-23T17:00:00.000Z', baseNow), 'há 2 h');
  assert.equal(formatRelativeTimePtBr('2026-12-22T19:00:00.000Z', baseNow), 'há 1 dia');
  assert.equal(formatRelativeTimePtBr('2026-12-20T19:00:00.000Z', baseNow), 'há 3 dias');
  assert.equal(formatRelativeTimePtBr('data-invalida', baseNow), 'recente');
});

test('PvP Emotes & Rematch helpers: 4 reactions, 3s cooldown, and rematch state transitions', () => {
  // Exact 4 reactions
  assert.equal(PVP_EMOTES.length, 4);
  assert.deepEqual(
    PVP_EMOTES.map((e) => `${e.emoji} ${e.label}`),
    ['👏 Boa jogada', '😂 Freguês', '😱 Eita!', '🫡 GG']
  );
  assert.equal(getPvpEmoteById('gg')?.label, 'GG');
  assert.equal(getPvpEmoteById('unknown'), null);
  assert.equal(getPvpEmoteById(null), null);

  // Cooldown 3000ms
  assert.deepEqual(canSendPvpEmote(null, 10000), { allowed: true, remainingMs: 0 });
  assert.deepEqual(canSendPvpEmote(10000, 11200), {
    allowed: false,
    remainingMs: PVP_EMOTE_COOLDOWN_MS - 1200,
  });
  assert.deepEqual(canSendPvpEmote(10000, 13000), { allowed: true, remainingMs: 0 });

  // Rematch state machine
  assert.equal(reducePvpRematchState('idle', 'local_request'), 'waiting_opponent');
  assert.equal(reducePvpRematchState('waiting_opponent', 'remote_request'), 'starting');
  assert.equal(reducePvpRematchState('idle', 'remote_request'), 'opponent_requested');
  assert.equal(reducePvpRematchState('opponent_requested', 'local_request'), 'starting');
  assert.equal(reducePvpRematchState('waiting_opponent', 'remote_declined'), 'declined');
  assert.equal(reducePvpRematchState('starting', 'remote_declined'), 'starting');
  assert.equal(reducePvpRematchState('declined', 'reset'), 'idle');
});

test('PvE stage clears helpers: normalization, row mapping, chronological 1st clear, deduplication, and optimistic merge', () => {
  // normalizePveRounds
  assert.equal(normalizePveRounds(0), 1);
  assert.equal(normalizePveRounds(-4), 1);
  assert.equal(normalizePveRounds(Number.NaN), 1);
  assert.equal(normalizePveRounds(3.9), 3);
  assert.equal(normalizePveRounds(7), 7);

  // format helpers
  assert.equal(formatPveClearCountLabel(0), '0 clears');
  assert.equal(formatPveClearCountLabel(1), '1 clear');
  assert.equal(formatPveClearCountLabel(4), '4 clears');
  assert.equal(formatPveRoundsCompact(0), '1r');
  assert.equal(formatPveRoundsCompact(5), '5r');
  assert.equal(formatPveRoundsLabel(1), '1 round');
  assert.equal(formatPveRoundsLabel(6), '6 rounds');

  // mapPveStageClearRows
  const mapped = mapPveStageClearRows([
    {
      stage_id: 'pve_lobby_lol',
      user_id: 'u2',
      display_name: '  Yago  ',
      rounds: 4,
      cleared_at: '2026-12-23T12:00:00.000Z',
    },
    {
      stage_id: 'pve_lobby_lol',
      user_id: 'u1',
      display_name: '   ',
      rounds: 0,
      cleared_at: '2026-12-23T10:00:00.000Z',
    },
    // Malformed rows ignored
    { stage_id: '', user_id: 'u3', display_name: 'X', rounds: 2, cleared_at: '2026-12-23T11:00:00.000Z' },
    { stage_id: 'pve_lobby_lol', user_id: '', display_name: 'X', rounds: 2, cleared_at: '2026-12-23T11:00:00.000Z' },
    { stage_id: 'pve_lobby_lol', user_id: 'u4', display_name: 'X', rounds: 2, cleared_at: '' },
    null,
  ]);
  assert.deepEqual(mapped, [
    {
      stageId: 'pve_lobby_lol',
      userId: 'u2',
      displayName: 'Yago',
      rounds: 4,
      clearedAt: '2026-12-23T12:00:00.000Z',
    },
    {
      stageId: 'pve_lobby_lol',
      userId: 'u1',
      displayName: 'Desafiante',
      rounds: 1,
      clearedAt: '2026-12-23T10:00:00.000Z',
    },
  ]);

  // groupPveStageClearsByStage: chronological 1st clear wins even if a later player had fewer rounds
  const grouped = groupPveStageClearsByStage([
    {
      stageId: 'pve_farmadores',
      userId: 'u2',
      displayName: 'Fast Player',
      rounds: 2,
      clearedAt: '2026-12-23T15:00:00.000Z',
    },
    {
      stageId: 'pve_farmadores',
      userId: 'u1',
      displayName: 'First Player',
      rounds: 7,
      clearedAt: '2026-12-23T09:00:00.000Z',
    },
    // Duplicate entry for u1: later timestamp, better rounds -> keep earliest clearedAt and lowest rounds
    {
      stageId: 'pve_farmadores',
      userId: 'u1',
      displayName: 'First Player',
      rounds: 4,
      clearedAt: '2026-12-23T18:00:00.000Z',
    },
  ]);

  assert.equal(grouped.pve_farmadores.totalClears, 2);
  assert.deepEqual(grouped.pve_farmadores.firstClear, {
    stageId: 'pve_farmadores',
    userId: 'u1',
    displayName: 'First Player',
    rounds: 4,
    clearedAt: '2026-12-23T09:00:00.000Z',
  });
  assert.deepEqual(
    grouped.pve_farmadores.clears.map((c) => c.userId),
    ['u1', 'u2']
  );

  // mergeLocalPveStageClear: first clear on empty stage
  const afterFirst = mergeLocalPveStageClear({}, {
    stageId: 'creator_challenge',
    userId: 'u1',
    displayName: 'Renan',
    rounds: 8,
    clearedAt: '2026-12-23T10:00:00.000Z',
  });
  assert.equal(afterFirst.creator_challenge.totalClears, 1);
  assert.equal(afterFirst.creator_challenge.firstClear?.displayName, 'Renan');
  assert.equal(afterFirst.creator_challenge.firstClear?.rounds, 8);

  // Second player clears faster later -> 1st clear stays Renan
  const afterSecond = mergeLocalPveStageClear(afterFirst, {
    stageId: 'creator_challenge',
    userId: 'u2',
    displayName: 'Victor',
    rounds: 5,
    clearedAt: '2026-12-23T11:00:00.000Z',
  });
  assert.equal(afterSecond.creator_challenge.totalClears, 2);
  assert.equal(afterSecond.creator_challenge.firstClear?.userId, 'u1');

  // Replay by u1 with worse rounds -> keeps 8r and original clearedAt
  const afterWorseReplay = mergeLocalPveStageClear(afterSecond, {
    stageId: 'creator_challenge',
    userId: 'u1',
    displayName: 'Renan',
    rounds: 12,
    clearedAt: '2026-12-23T12:00:00.000Z',
  });
  assert.equal(afterWorseReplay.creator_challenge.firstClear?.rounds, 8);
  assert.equal(
    afterWorseReplay.creator_challenge.firstClear?.clearedAt,
    '2026-12-23T10:00:00.000Z'
  );

  // Replay by u1 with better rounds -> updates rounds to 3r while preserving original clearedAt
  const afterBetterReplay = mergeLocalPveStageClear(afterWorseReplay, {
    stageId: 'creator_challenge',
    userId: 'u1',
    displayName: 'Renan',
    rounds: 3,
    clearedAt: '2026-12-23T14:00:00.000Z',
  });
  assert.equal(afterBetterReplay.creator_challenge.totalClears, 2);
  assert.equal(afterBetterReplay.creator_challenge.firstClear?.rounds, 3);
  assert.equal(
    afterBetterReplay.creator_challenge.firstClear?.clearedAt,
    '2026-12-23T10:00:00.000Z'
  );

  // Weekly mutator stages sort by fewest rounds first, breaking ties chronologically
  const weeklyStageId = 'weekly_mutator_2026-W53';
  const weeklyGrouped = groupPveStageClearsByStage([
    {
      stageId: weeklyStageId,
      userId: 'u1',
      displayName: 'Renan Sousa',
      rounds: 6,
      clearedAt: '2026-12-29T16:30:00.000Z',
    },
    {
      stageId: weeklyStageId,
      userId: 'u2',
      displayName: 'David Bezerra',
      rounds: 4,
      clearedAt: '2026-12-29T16:33:00.000Z',
    },
    {
      stageId: weeklyStageId,
      userId: 'u3',
      displayName: 'Tied Earlier',
      rounds: 4,
      clearedAt: '2026-12-29T16:31:00.000Z',
    },
  ]);

  assert.equal(weeklyGrouped[weeklyStageId].firstClear?.userId, 'u3');
  assert.deepEqual(
    weeklyGrouped[weeklyStageId].clears.map((c) => c.userId),
    ['u3', 'u2', 'u1']
  );

  // mergeLocalPveStageClear on weekly mutator promotes a faster replay immediately
  const afterWeeklyImproved = mergeLocalPveStageClear(weeklyGrouped, {
    stageId: weeklyStageId,
    userId: 'u1',
    displayName: 'Renan Sousa',
    rounds: 3,
    clearedAt: '2026-12-29T16:40:00.000Z',
  });
  assert.equal(afterWeeklyImproved[weeklyStageId].firstClear?.userId, 'u1');
  assert.equal(afterWeeklyImproved[weeklyStageId].firstClear?.rounds, 3);
  assert.equal(
    afterWeeklyImproved[weeklyStageId].firstClear?.clearedAt,
    '2026-12-29T16:30:00.000Z'
  );
  assert.deepEqual(
    afterWeeklyImproved[weeklyStageId].clears.map((c) => c.userId),
    ['u1', 'u3', 'u2']
  );
});

test('Test accounts (is_test_account): hydration, serial sanitization, Creator claim, and devUnlockAllCards', async () => {
  // getEffectiveCardSerialNumber
  assert.equal(getEffectiveCardSerialNumber(1, false), 1);
  assert.equal(getEffectiveCardSerialNumber(2.9, false), 2);
  assert.equal(getEffectiveCardSerialNumber(1, true), undefined);
  assert.equal(getEffectiveCardSerialNumber(null, false), undefined);
  assert.equal(getEffectiveCardSerialNumber(0, false), undefined);
  assert.equal(getEffectiveCardSerialNumber(-3, false), undefined);
  assert.equal(getEffectiveCardSerialNumber(Number.NaN, false), undefined);

  // resolveCreatorCardSerial
  assert.equal(
    resolveCreatorCardSerial({
      isTestAccount: false,
      claimedViaSupabase: true,
      rpcSerial: 1,
      fallbackSerial: 9,
    }),
    1
  );
  assert.equal(
    resolveCreatorCardSerial({
      isTestAccount: false,
      claimedViaSupabase: true,
      rpcSerial: null,
      fallbackSerial: 1,
    }),
    undefined
  );
  assert.equal(
    resolveCreatorCardSerial({
      isTestAccount: true,
      claimedViaSupabase: true,
      rpcSerial: 1,
      fallbackSerial: 1,
    }),
    undefined
  );
  assert.equal(
    resolveCreatorCardSerial({
      isTestAccount: true,
      claimedViaSupabase: false,
      rpcSerial: undefined,
      fallbackSerial: 1,
    }),
    undefined
  );
  assert.equal(
    resolveCreatorCardSerial({
      isTestAccount: false,
      claimedViaSupabase: false,
      rpcSerial: undefined,
      fallbackSerial: 3,
    }),
    3
  );

  // buildHydratedStateFromRemote strips serial_number for test accounts
  const hydratedTest = buildHydratedStateFromRemote({
    userId: 'test-uuid',
    displayNameFallback: 'Lab',
    profileRow: {
      id: 'test-uuid',
      display_name: 'sann labs',
      level: 1,
      xp: 0,
      coins: 100,
      wins_pve: 1,
      wins_pvp: 0,
      creator_challenge_cleared: true,
      is_admin: true,
      is_test_account: true,
    },
    userCardsRows: [
      {
        card_id: CREATOR_CARD_ID,
        copies: 1,
        stage: 1,
        serial_number: 1,
        unlocked_at: '2026-12-20T10:00:00.000Z',
      },
    ],
    deckRows: [],
    remoteCards: [],
  });
  assert.equal(hydratedTest.profile.isTestAccount, true);
  assert.equal(hydratedTest.inventory[CREATOR_CARD_ID]?.serialNumber, undefined);

  // buildHydratedStateFromRemote preserves serial_number for real accounts (false or omitted)
  const hydratedRealFalse = buildHydratedStateFromRemote({
    userId: 'real-uuid-1',
    displayNameFallback: 'Jogador',
    profileRow: {
      id: 'real-uuid-1',
      display_name: 'Jogador Real',
      level: 2,
      xp: 150,
      coins: 120,
      wins_pve: 2,
      wins_pvp: 1,
      creator_challenge_cleared: true,
      is_admin: false,
      is_test_account: false,
    },
    userCardsRows: [
      {
        card_id: CREATOR_CARD_ID,
        copies: 1,
        stage: 1,
        serial_number: 1,
        unlocked_at: '2026-12-21T10:00:00.000Z',
      },
    ],
    deckRows: [],
    remoteCards: [],
  });
  assert.equal(hydratedRealFalse.profile.isTestAccount, false);
  assert.equal(hydratedRealFalse.inventory[CREATOR_CARD_ID]?.serialNumber, 1);

  const hydratedRealOmitted = buildHydratedStateFromRemote({
    userId: 'real-uuid-2',
    displayNameFallback: 'Jogador 2',
    profileRow: {
      id: 'real-uuid-2',
      display_name: 'Jogador Real 2',
      level: 1,
      xp: 0,
      coins: 100,
      wins_pve: 1,
      wins_pvp: 0,
      creator_challenge_cleared: true,
      is_admin: false,
    },
    userCardsRows: [
      {
        card_id: CREATOR_CARD_ID,
        copies: 1,
        stage: 1,
        serial_number: 2,
        unlocked_at: '2026-12-22T10:00:00.000Z',
      },
    ],
    deckRows: [],
    remoteCards: [],
  });
  assert.equal(hydratedRealOmitted.profile.isTestAccount, false);
  assert.equal(hydratedRealOmitted.inventory[CREATOR_CARD_ID]?.serialNumber, 2);

  // devUnlockAllCards with isTestAccount: true must NOT assign a serialNumber
  const testDevState = createStarterState();
  testDevState.profile.isAdmin = true;
  testDevState.profile.isTestAccount = true;
  const unlockedForTest = devUnlockAllCards(testDevState, { includeCreatorPromo: true });
  assert.ok(unlockedForTest.inventory[CREATOR_CARD_ID]);
  assert.equal(unlockedForTest.inventory[CREATOR_CARD_ID].serialNumber, undefined);
  assert.equal(unlockedForTest.localCreatorSerialCounter, 1);

  // applyBattleOutcome offline for creator_challenge with isTestAccount: true
  const outcomeTest = await applyBattleOutcome(testDevState, {
    mode: 'creator_challenge',
    opponentId: 'creator_challenge',
    won: true,
    turns: 5,
    rewardCoins: 100,
    rewardXp: 50,
  });
  assert.equal(outcomeTest.unlockedCreatorCard, true);
  assert.equal(outcomeTest.unlockedCreatorSerial, undefined);
  assert.equal(outcomeTest.nextState.inventory[CREATOR_CARD_ID]?.serialNumber, undefined);
  assert.equal(outcomeTest.nextState.localCreatorSerialCounter, 1);
});

test('Shop pricing, weights, exclusions, and daily showcase generation enforce all rules', () => {
  // Fixed prices by cost
  assert.equal(getShopCardPrice(0), 30);
  assert.equal(getShopCardPrice(1), 30);
  assert.equal(getShopCardPrice(2), 50);
  assert.equal(getShopCardPrice(3), 80);
  assert.equal(getShopCardPrice(4), 120);
  assert.equal(getShopCardPrice(5), 160);
  assert.equal(getShopCardPrice(6), 160);

  // Frequency weights by cost bucket
  assert.equal(getShopBucketWeight(1), 35);
  assert.equal(getShopBucketWeight(2), 30);
  assert.equal(getShopBucketWeight(3), 20);
  assert.equal(getShopBucketWeight(4), 10);
  assert.equal(getShopBucketWeight(5), 5);
  assert.equal(getShopBucketWeight(6), 5);
  assert.deepEqual(SHOP_WEIGHT_BY_COST, { 1: 35, 2: 30, 3: 20, 4: 10, 5: 5 });

  // Exclusive / numbered / mythic / pityOnly cards are excluded
  const creator = INITIAL_CARDS.find((c) => c.id === CREATOR_CARD_ID)!;
  const amizade = INITIAL_CARDS.find((c) => c.id === AMIZADE_CARD_ID)!;
  assert.equal(isCardEligibleForShop(creator), false);
  assert.equal(isCardEligibleForShop(amizade), false);

  const pool = getShopEligiblePool(INITIAL_CARDS);
  assert.equal(pool.some((c) => c.id === CREATOR_CARD_ID), false);
  assert.equal(pool.some((c) => c.id === AMIZADE_CARD_ID), false);
  assert.equal(pool.some((c) => c.isPromo || c.rarity === 'mitica' || c.pityOnly), false);

  // Always 4 distinct card IDs in showcase and cheaper cards appear far more often than cost 4/5+
  const costCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const rng = createSeededRng(424242);
  const runs = 1500;
  for (let i = 0; i < runs; i += 1) {
    const offers = generateDailyShopOffers(INITIAL_CARDS, rng);
    assert.equal(offers.length, DAILY_SHOP_SLOT_COUNT);
    const uniqueIds = new Set(offers.map((o) => o.cardId));
    assert.equal(uniqueIds.size, DAILY_SHOP_SLOT_COUNT, 'Showcase must never repeat a card ID');
    for (const offer of offers) {
      assert.notEqual(offer.cardId, CREATOR_CARD_ID);
      assert.notEqual(offer.cardId, AMIZADE_CARD_ID);
      const card = INITIAL_CARDS.find((c) => c.id === offer.cardId)!;
      assert.equal(offer.priceCoins, getShopCardPrice(card.cost));
      const bucket = Math.min(5, Math.max(1, card.cost));
      costCounts[bucket] += 1;
    }
  }
  assert.ok(costCounts[1] > costCounts[4], `Cost 1 (${costCounts[1]}) must appear more often than Cost 4 (${costCounts[4]})`);
  assert.ok(costCounts[1] > costCounts[5], `Cost 1 (${costCounts[1]}) must appear more often than Cost 5+ (${costCounts[5]})`);
  assert.ok(costCounts[2] > costCounts[4], `Cost 2 (${costCounts[2]}) must appear more often than Cost 4 (${costCounts[4]})`);
  assert.ok(costCounts[3] > costCounts[5], `Cost 3 (${costCounts[3]}) must appear more often than Cost 5+ (${costCounts[5]})`);
});

test('Shop daily 1/1 purchase cap, daily persistence/reset, Monday week key, and status states work cleanly', () => {
  // Monday, Wednesday, Sunday of same ISO week all share Monday key 2026-12-28
  assert.equal(getMondayWeekKey(new Date(2026, 11, 28, 10, 0)), '2026-12-28'); // Mon
  assert.equal(getMondayWeekKey(new Date(2026, 11, 30, 15, 0)), '2026-12-28'); // Wed
  assert.equal(getMondayWeekKey(new Date(2027, 0, 3, 23, 59)), '2026-12-28'); // Sun
  assert.equal(getMondayWeekKey(new Date(2027, 0, 4, 0, 1)), '2027-01-04'); // Next Mon

  const mon = new Date(2026, 11, 28, 12, 0);
  const tue = new Date(2026, 11, 29, 12, 0);
  const rng = createSeededRng(777);

  let ledger = ensureLocalShopAndMissionsForDate(createEmptyLocalLedger(mon), INITIAL_CARDS, mon, rng);
  assert.equal(ledger.offers.length, 4);
  const mondayOfferIds = ledger.offers.map((o) => o.cardId);

  // Same day keeps the exact same showcase
  const sameDayLedger = ensureLocalShopAndMissionsForDate(ledger, INITIAL_CARDS, new Date(2026, 11, 28, 22, 0), rng);
  assert.deepEqual(sameDayLedger.offers.map((o) => o.cardId), mondayOfferIds);

  // Insufficient coins state
  assert.equal(
    getShopOfferPurchaseStatus({
      offer: ledger.offers[0],
      coins: 0,
      dailyPurchasesUsed: 0,
      dailyPurchasesLimit: DAILY_SHOP_PURCHASE_LIMIT,
    }),
    'insufficient_coins'
  );

  // Buy 1st card on Monday — reaches 1/1 daily limit
  let coins = 1000;
  const buy1 = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, mon);
  assert.equal(buy1.error, undefined);
  assert.equal(buy1.nextLedger.dailyPurchasesUsed, 1);
  assert.equal(buy1.nextCoins, coins - ledger.offers[0].priceCoins);
  assert.equal(buy1.nextLedger.offers[0].purchased, true);
  assert.equal(
    getShopOfferPurchaseStatus({
      offer: buy1.nextLedger.offers[0],
      coins: buy1.nextCoins,
      dailyPurchasesUsed: 1,
    }),
    'purchased'
  );
  ledger = buy1.nextLedger;
  coins = buy1.nextCoins;

  // Duplicate buy of same card blocked by daily 1/1 cap
  const dupBuy = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, mon);
  assert.ok(dupBuy.error);
  assert.equal(dupBuy.errorCode, 'limite_diario_atingido');
  assert.equal(dupBuy.nextCoins, coins);

  // 2nd card on the same day blocked by daily 1/1 cap even with plenty of coins
  const buy2SameDay = buyLocalDailyShopCard(ledger, coins, ledger.offers[1].cardId, mon);
  assert.ok(buy2SameDay.error);
  assert.equal(buy2SameDay.errorCode, 'limite_diario_atingido');
  assert.equal(buy2SameDay.nextCoins, coins);
  assert.equal(
    getShopOfferPurchaseStatus({
      offer: ledger.offers[1],
      coins: 9999,
      dailyPurchasesUsed: ledger.dailyPurchasesUsed,
    }),
    'daily_limit'
  );

  // Next day (Tuesday) resets daily purchase counter to 0 along with showcase
  ledger = ensureLocalShopAndMissionsForDate(ledger, INITIAL_CARDS, tue, rng);
  assert.equal(ledger.dailyPurchasesUsed, 0);
  const buyTue = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, tue);
  assert.equal(buyTue.error, undefined);
  assert.equal(buyTue.nextLedger.dailyPurchasesUsed, 1);
  ledger = buyTue.nextLedger;
  coins = buyTue.nextCoins;

  // 2nd purchase on Tuesday blocked again by daily 1/1 cap
  const buyTueBlocked = buyLocalDailyShopCard(ledger, coins, ledger.offers[1].cardId, tue);
  assert.ok(buyTueBlocked.error);
  assert.equal(buyTueBlocked.errorCode, 'limite_diario_atingido');
  assert.equal(buyTueBlocked.nextCoins, coins);
  assert.equal(
    getShopOfferPurchaseStatus({
      offer: ledger.offers[1],
      coins: 9999,
      dailyPurchasesUsed: ledger.dailyPurchasesUsed,
    }),
    'daily_limit'
  );
});

test('Missions enforce daily (+10), weekly (+40), anti-inflation lock, and 110 coins/week hard cap', () => {
  assert.equal(DAILY_MISSION_REWARD * 7 + WEEKLY_MISSION_REWARD, WEEKLY_MISSION_COIN_CAP);
  assert.equal(WEEKLY_MISSION_COIN_CAP, 110);

  let ledger = createEmptyLocalLedger(new Date(2026, 11, 28, 10, 0)); // Monday
  let coins = 100;

  // Play all 7 days of the week (2 PvE matches each day — winning)
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const dayDate = new Date(2026, 11, 28 + dayOffset, 12, 0);
    ledger = ensureLocalShopAndMissionsForDate(ledger, INITIAL_CARDS, dayDate, createSeededRng(10 + dayOffset));

    // Before playing PvE, daily mission cannot be claimed
    const beforeClaim = claimLocalMission(ledger, coins, 'daily', dayDate);
    assert.ok(beforeClaim.error);

    ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: true }, dayDate);
    ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: true }, dayDate);

    const view = toShopAndMissionsState(ledger, dayDate);
    assert.equal(hasClaimableMission(view), true);
    assert.equal(getClaimableMissionCount(view), dayOffset === 1 ? 2 : 1);

    const dailyClaim = claimLocalMission(ledger, coins, 'daily', dayDate);
    assert.equal(dailyClaim.error, undefined);
    assert.equal(dailyClaim.rewardCoins, 10);
    ledger = dailyClaim.nextLedger;
    coins = dailyClaim.nextCoins;

    // Anti-inflation: claiming daily a 2nd time on the same day is blocked
    const dupDaily = claimLocalMission(ledger, coins, 'daily', dayDate);
    assert.ok(dupDaily.error);
    assert.equal(dupDaily.nextCoins, coins);

    // Weekly mission unlocks at 3 wins (dayOffset === 1 -> 4 wins)
    if (dayOffset === 1) {
      const weeklyClaim = claimLocalMission(ledger, coins, 'weekly', dayDate);
      assert.equal(weeklyClaim.error, undefined);
      assert.equal(weeklyClaim.rewardCoins, 40);
      ledger = weeklyClaim.nextLedger;
      coins = weeklyClaim.nextCoins;

      // Anti-inflation: claiming weekly a 2nd time in the same week is blocked
      const dupWeekly = claimLocalMission(ledger, coins, 'weekly', dayDate);
      assert.ok(dupWeekly.error);
      assert.equal(dupWeekly.nextCoins, coins);
    }
  }

  assert.equal(ledger.weeklyMissionCoinsEarned, 110);
  assert.equal(coins, 210); // 100 start + 7*10 + 40
});

test('mapShopAndMissionsRpcPayload safely parses RPC payload and deduplicates offers', () => {
  const parsed = mapShopAndMissionsRpcPayload({
    day_key: '2026-12-28',
    week_key: '2026-12-28',
    coins: 140,
    daily_purchases_used: 1,
    daily_purchases_limit: 1,
    weekly_mission_coins_earned: 50,
    weekly_mission_coins_cap: 110,
    offers: [
      { slot_index: 1, card_id: 'davisao_t1', price_coins: 50, purchased: false },
      { slot_index: 0, card_id: 'renan_sousa_t1', price_coins: 30, purchased: true },
      { slot_index: 2, card_id: 'davisao_t1', price_coins: 50, purchased: false },
    ],
    missions: {
      daily: { type: 'daily', period_key: '2026-12-28', progress: 1, target: 1, reward_coins: 10, completed: true, claimed: false },
      weekly: { type: 'weekly', period_key: '2026-12-28', progress: 2, target: 3, reward_coins: 40, completed: false, claimed: false },
    },
  });

  assert.ok(parsed);
  assert.equal(parsed.coins, 140);
  assert.equal(parsed.state.dailyPurchasesUsed, 1);
  assert.equal(parsed.state.dailyPurchasesLimit, 1);
  assert.equal(parsed.state.weeklyMissionCoinsEarned, 50);
  assert.equal(parsed.state.offers.length, 2);
  assert.equal(parsed.state.offers[0].cardId, 'renan_sousa_t1');
  assert.equal(parsed.state.offers[0].purchased, true);
  assert.equal(parsed.state.missions.daily.completed, true);
  assert.equal(parsed.state.missions.daily.claimed, false);
  assert.equal(parsed.state.missions.weekly.progress, 2);
  assert.equal(hasClaimableMission(parsed.state), true);
  assert.equal(getClaimableMissionCount(parsed.state), 1);

  assert.equal(mapShopAndMissionsRpcPayload(null), null);
  assert.equal(mapShopAndMissionsRpcPayload({}), null);
});

test('Shop reroll enforces hybrid rule (1st free, 2nd 15 coins, max 2/day), daily reset, and never resets daily 1/1 purchase lock', () => {
  assert.equal(DAILY_SHOP_REROLL_LIMIT, 2);
  assert.equal(DAILY_SHOP_SECOND_REROLL_COST, 15);

  // Cost curve
  assert.equal(getDailyShopRerollCost(0), 0);
  assert.equal(getDailyShopRerollCost(1), 15);
  assert.equal(getDailyShopRerollCost(2), null);
  assert.equal(getDailyShopRerollCost(5), null);

  // UI status states
  assert.equal(getShopRerollStatus({ dailyRerollsUsed: 0, coins: 0 }), 'free');
  assert.equal(getShopRerollStatus({ dailyRerollsUsed: 1, coins: 15 }), 'paid_available');
  assert.equal(getShopRerollStatus({ dailyRerollsUsed: 1, coins: 14 }), 'insufficient_coins');
  assert.equal(getShopRerollStatus({ dailyRerollsUsed: 2, coins: 999 }), 'limit_reached');

  const mon = new Date(2026, 11, 28, 12, 0);
  const tue = new Date(2026, 11, 29, 12, 0);
  const rng = createSeededRng(991122);

  let ledger = ensureLocalShopAndMissionsForDate(
    createEmptyLocalLedger(mon),
    INITIAL_CARDS,
    mon,
    rng
  );
  let coins = 1000;

  // Buy the daily card (1/1) before rerolling
  const buy1 = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, mon);
  assert.equal(buy1.error, undefined);
  ledger = buy1.nextLedger;
  coins = buy1.nextCoins;
  assert.equal(ledger.dailyPurchasesUsed, 1);

  // 1st reroll of the day: FREE (0 coins), preserves dailyPurchasesUsed (1/1)
  const reroll1 = rerollLocalDailyShop(ledger, 0, INITIAL_CARDS, mon, rng);
  assert.equal(reroll1.error, undefined);
  assert.equal(reroll1.rerollCost, 0);
  assert.equal(reroll1.nextCoins, 0);
  assert.equal(reroll1.nextLedger.dailyRerollsUsed, 1);
  assert.equal(reroll1.nextLedger.dailyPurchasesUsed, 1);
  assert.equal(reroll1.nextLedger.offers.length, DAILY_SHOP_SLOT_COUNT);
  assert.equal(new Set(reroll1.nextLedger.offers.map((o) => o.cardId)).size, DAILY_SHOP_SLOT_COUNT);
  for (const offer of reroll1.nextLedger.offers) {
    assert.notEqual(offer.cardId, CREATOR_CARD_ID);
    assert.notEqual(offer.cardId, AMIZADE_CARD_ID);
  }
  ledger = reroll1.nextLedger;

  // Buying after free reroll stays blocked (1/1)
  const blockedAfterReroll1 = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, mon);
  assert.equal(blockedAfterReroll1.errorCode, 'limite_diario_atingido');
  assert.equal(blockedAfterReroll1.nextCoins, coins);

  // 2nd reroll with insufficient balance (< 15 coins) fails cleanly
  const prevOfferIds = ledger.offers.map((o) => o.cardId);
  const reroll2Fail = rerollLocalDailyShop(ledger, 14, INITIAL_CARDS, mon, rng);
  assert.equal(reroll2Fail.errorCode, 'saldo_insuficiente');
  assert.equal(reroll2Fail.nextCoins, 14);
  assert.equal(reroll2Fail.nextLedger.dailyRerollsUsed, 1);
  assert.deepEqual(reroll2Fail.nextLedger.offers.map((o) => o.cardId), prevOfferIds);

  // 2nd reroll with sufficient balance debits exactly 15 coins and preserves dailyPurchasesUsed (1/1)
  const reroll2Ok = rerollLocalDailyShop(ledger, coins, INITIAL_CARDS, mon, rng);
  assert.equal(reroll2Ok.error, undefined);
  assert.equal(reroll2Ok.rerollCost, 15);
  assert.equal(reroll2Ok.nextCoins, coins - 15);
  assert.equal(reroll2Ok.nextLedger.dailyRerollsUsed, 2);
  assert.equal(reroll2Ok.nextLedger.dailyPurchasesUsed, 1);
  assert.equal(reroll2Ok.nextLedger.offers.length, DAILY_SHOP_SLOT_COUNT);
  assert.equal(new Set(reroll2Ok.nextLedger.offers.map((o) => o.cardId)).size, DAILY_SHOP_SLOT_COUNT);
  ledger = reroll2Ok.nextLedger;
  coins = reroll2Ok.nextCoins;

  // Buying after paid reroll stays blocked (1/1)
  const blockedAfterReroll2 = buyLocalDailyShopCard(ledger, coins, ledger.offers[0].cardId, mon);
  assert.equal(blockedAfterReroll2.errorCode, 'limite_diario_atingido');
  assert.equal(blockedAfterReroll2.nextCoins, coins);

  // 3rd reroll on the same day is blocked by hard daily cap
  const lockedOfferIds = ledger.offers.map((o) => o.cardId);
  const reroll3 = rerollLocalDailyShop(ledger, coins, INITIAL_CARDS, mon, rng);
  assert.equal(reroll3.errorCode, 'limite_diario_atingido');
  assert.equal(reroll3.nextCoins, coins);
  assert.equal(reroll3.nextLedger.dailyRerollsUsed, 2);
  assert.deepEqual(reroll3.nextLedger.offers.map((o) => o.cardId), lockedOfferIds);

  // Next day resets both dailyRerollsUsed and dailyPurchasesUsed to 0
  const nextDayLedger = ensureLocalShopAndMissionsForDate(ledger, INITIAL_CARDS, tue, rng);
  assert.equal(nextDayLedger.dailyRerollsUsed, 0);
  assert.equal(nextDayLedger.dailyPurchasesUsed, 0);

  const nextDayReroll = rerollLocalDailyShop(nextDayLedger, coins, INITIAL_CARDS, tue, rng);
  assert.equal(nextDayReroll.error, undefined);
  assert.equal(nextDayReroll.rerollCost, 0);
  assert.equal(nextDayReroll.nextLedger.dailyRerollsUsed, 1);
  assert.equal(nextDayReroll.nextLedger.dailyPurchasesUsed, 0);
  assert.equal(toShopAndMissionsState(nextDayReroll.nextLedger, tue).dailyRerollsUsed, 1);
  assert.equal(toShopAndMissionsState(nextDayReroll.nextLedger, tue).dailyRerollsLimit, 2);

  // On the new day, 1 purchase is allowed again
  const nextDayBuy = buyLocalDailyShopCard(
    nextDayReroll.nextLedger,
    nextDayReroll.nextCoins,
    nextDayReroll.nextLedger.offers[0].cardId,
    tue
  );
  assert.equal(nextDayBuy.error, undefined);
  assert.equal(nextDayBuy.nextLedger.dailyPurchasesUsed, 1);

  // RPC payload mapping parses daily_rerolls_used / limit and safely defaults when omitted
  const withReroll = mapShopAndMissionsRpcPayload({
    day_key: '2026-12-28',
    week_key: '2026-12-28',
    coins: 50,
    daily_rerolls_used: 1,
    daily_rerolls_limit: 2,
    offers: [],
    missions: {},
  });
  assert.ok(withReroll);
  assert.equal(withReroll.state.dailyRerollsUsed, 1);
  assert.equal(withReroll.state.dailyRerollsLimit, 2);

  const withoutReroll = mapShopAndMissionsRpcPayload({
    day_key: '2026-12-28',
    week_key: '2026-12-28',
    coins: 50,
    offers: [],
    missions: {},
  });
  assert.ok(withoutReroll);
  assert.equal(withoutReroll.state.dailyRerollsUsed, 0);
  assert.equal(withoutReroll.state.dailyRerollsLimit, 2);
});

test('devResetLocalDailyShop handles rerolls, purchase, showcase, and all modes accurately', () => {
  const day = new Date(2026, 11, 28, 12, 0);
  const rng = createSeededRng(123456);

  let ledger = ensureLocalShopAndMissionsForDate(
    createEmptyLocalLedger(day),
    INITIAL_CARDS,
    day,
    rng
  );
  ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: true }, day);

  // Use 1 purchase (1/1) and 2 rerolls (2/2)
  const r1 = rerollLocalDailyShop(ledger, 500, INITIAL_CARDS, day, rng);
  ledger = r1.nextLedger;
  const r2 = rerollLocalDailyShop(ledger, r1.nextCoins, INITIAL_CARDS, day, rng);
  ledger = r2.nextLedger;
  const b1 = buyLocalDailyShopCard(ledger, r2.nextCoins, ledger.offers[0].cardId, day);
  assert.equal(b1.error, undefined);
  ledger = b1.nextLedger;

  assert.equal(ledger.dailyRerollsUsed, 2);
  assert.equal(ledger.dailyPurchasesUsed, 1);
  assert.equal(ledger.offers[0].purchased, true);
  assert.equal(ledger.dailyPvePlayed, 1);

  const originalOfferIds = ledger.offers.map((o) => o.cardId);

  // mode: rerolls -> only resets rerolls to 0
  const afterRerolls = devResetLocalDailyShop(ledger, INITIAL_CARDS, 'rerolls', day, rng);
  assert.equal(afterRerolls.dailyRerollsUsed, 0);
  assert.equal(afterRerolls.dailyPurchasesUsed, 1);
  assert.equal(afterRerolls.offers[0].purchased, true);
  assert.deepEqual(afterRerolls.offers.map((o) => o.cardId), originalOfferIds);
  assert.equal(afterRerolls.dailyPvePlayed, 1);

  // mode: purchase -> only resets purchase to 0 and unmarks purchased offers
  const afterPurchase = devResetLocalDailyShop(ledger, INITIAL_CARDS, 'purchase', day, rng);
  assert.equal(afterPurchase.dailyPurchasesUsed, 0);
  assert.equal(afterPurchase.offers.every((o) => !o.purchased), true);
  assert.equal(afterPurchase.dailyRerollsUsed, 2);
  assert.deepEqual(afterPurchase.offers.map((o) => o.cardId), originalOfferIds);
  assert.equal(afterPurchase.dailyPvePlayed, 1);

  // mode: showcase -> draws 4 distinct eligible cards without touching rerolls/purchase counts
  const afterShowcase = devResetLocalDailyShop(ledger, INITIAL_CARDS, 'showcase', day, rng);
  assert.equal(afterShowcase.offers.length, DAILY_SHOP_SLOT_COUNT);
  assert.equal(new Set(afterShowcase.offers.map((o) => o.cardId)).size, DAILY_SHOP_SLOT_COUNT);
  assert.equal(afterShowcase.dailyRerollsUsed, 2);
  assert.equal(afterShowcase.dailyPurchasesUsed, 1);
  assert.equal(afterShowcase.dailyPvePlayed, 1);

  // mode: all -> resets rerolls (0/2), purchase (0/1), and draws a new showcase
  const afterAll = devResetLocalDailyShop(ledger, INITIAL_CARDS, 'all', day, rng);
  assert.equal(afterAll.dailyRerollsUsed, 0);
  assert.equal(afterAll.dailyPurchasesUsed, 0);
  assert.equal(afterAll.offers.length, DAILY_SHOP_SLOT_COUNT);
  assert.equal(new Set(afterAll.offers.map((o) => o.cardId)).size, DAILY_SHOP_SLOT_COUNT);
  assert.equal(afterAll.offers.every((o) => !o.purchased), true);
  assert.equal(afterAll.dailyPvePlayed, 1);
  for (const offer of afterAll.offers) {
    assert.notEqual(offer.cardId, CREATOR_CARD_ID);
    assert.notEqual(offer.cardId, AMIZADE_CARD_ID);
  }
});

test('Weekly Mutator: deterministic weekly rotation, Monday BRT rollover, unfair pair guard, and countdown', () => {
  // Same ISO week in America/Sao_Paulo (Monday 00:05 BRT vs Sunday 23:55 BRT)
  const monStart = new Date('2026-12-28T03:05:00.000Z'); // 2026-12-28 00:05 BRT (Mon)
  const wedNoon = new Date('2026-12-30T15:00:00.000Z'); // 2026-12-30 12:00 BRT (Wed)
  const sunEnd = new Date('2027-01-04T02:55:00.000Z'); // 2027-01-03 23:55 BRT (Sun)
  const nextMon = new Date('2027-01-04T03:00:00.000Z'); // 2027-01-04 00:00 BRT (Mon)

  const cMon = getWeeklyMutatorChallenge(monStart);
  const cWed = getWeeklyMutatorChallenge(wedNoon);
  const cSun = getWeeklyMutatorChallenge(sunEnd);
  const cNext = getWeeklyMutatorChallenge(nextMon);

  assert.equal(cMon.weekKey, cWed.weekKey);
  assert.equal(cMon.weekKey, cSun.weekKey);
  assert.equal(cMon.seed, cWed.seed);
  assert.equal(cMon.mutator.id, cWed.mutator.id);
  assert.equal(cMon.mutator.id, cSun.mutator.id);
  assert.equal(cMon.basePreset.id, cWed.basePreset.id);
  assert.equal(cMon.stageId, `weekly_mutator_${cMon.weekKey}`);
  assert.equal(isWeeklyMutatorStageId(cMon.stageId), true);
  assert.equal(cMon.battlePreset.mode, 'pve');
  assert.equal(cMon.battlePreset.rewardCoins, 0);
  assert.equal(cMon.battlePreset.rewardXp, 0);

  // Monday 00:00 BRT rolls over to a new week
  assert.notEqual(cNext.weekKey, cSun.weekKey);
  assert.equal(cNext.weekStartDateKey, '2027-01-04');

  // Countdown remaining from Sunday 23:55 BRT is 5 minutes
  const sunInfo = getWeeklyMutatorWeekInfo(sunEnd);
  assert.equal(formatWeeklyMutatorCountdown(sunInfo.msUntilNextRotation), '5m');
  assert.equal(formatWeeklyMutatorCountdown(2 * 24 * 3600_000 + 3 * 3600_000), '2d 03h');
  assert.equal(formatWeeklyMutatorCountdown(5 * 3600_000 + 12 * 60_000), '5h 12m');
  assert.equal(formatWeeklyMutatorCountdown(30_000), 'menos de 1m');

  // Guard prevents creator_challenge paired with vida_curta or turbinado across 120 weeks
  const seenMutators = new Set<string>();
  const baseMs = Date.UTC(2026, 0, 5, 15, 0, 0);
  for (let w = 0; w < 120; w += 1) {
    const d = new Date(baseMs + w * 7 * 24 * 3600_000);
    const ch = getWeeklyMutatorChallenge(d);
    seenMutators.add(ch.mutator.id);
    assert.equal(isWeeklyMutatorPairAllowed(ch.basePreset.id, ch.mutator.id), true);
    if (ch.basePreset.id === 'creator_challenge') {
      assert.notEqual(ch.mutator.id, 'vida_curta');
      assert.notEqual(ch.mutator.id, 'turbinado');
    }
  }
  assert.equal(seenMutators.size, WEEKLY_MUTATORS.length);

  // Local weekly record persistence keeps min bestRounds, earliest clearedAt, and isolates users
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const store = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
  (globalThis as { localStorage?: Storage }).localStorage = fakeStorage;

  try {
    const r1 = saveLocalWeeklyMutatorRecord('user-a', {
      weekKey: cMon.weekKey,
      bestRounds: 8,
      clearedAt: '2026-12-28T10:00:00.000Z',
      mutatorId: cMon.mutator.id,
      basePresetId: cMon.basePreset.id,
    });
    assert.equal(r1.bestRounds, 8);
    assert.equal(loadLocalWeeklyMutatorRecord('user-b', cMon.weekKey), null);

    const r2 = saveLocalWeeklyMutatorRecord('user-a', {
      weekKey: cMon.weekKey,
      bestRounds: 5,
      clearedAt: '2026-12-29T10:00:00.000Z',
      mutatorId: cMon.mutator.id,
      basePresetId: cMon.basePreset.id,
    });
    assert.equal(r2.bestRounds, 5);
    assert.equal(r2.clearedAt, '2026-12-28T10:00:00.000Z');

    const r3 = saveLocalWeeklyMutatorRecord('user-a', {
      weekKey: cMon.weekKey,
      bestRounds: 9,
      clearedAt: '2026-12-30T10:00:00.000Z',
      mutatorId: cMon.mutator.id,
      basePresetId: cMon.basePreset.id,
    });
    assert.equal(r3.bestRounds, 5);
  } finally {
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('Weekly Mutator engine rules: turbinado, vida_curta, guerra_fisica, and sem_provocar', () => {
  const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const suporteCard = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!;
  const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;

  const deck = [
    { card: fisicoCard, stage: 1 as const },
    { card: suporteCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
  ];

  // 1. turbinado: both sides get +1 extra Power Crystal on Turn 1
  const turbMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    mutator: 'turbinado',
    rng: createSeededRng(7),
  });
  assert.equal(turbMatch.mutator, 'turbinado');
  assert.equal(turbMatch.player.mana, 2);
  assert.equal(turbMatch.player.maxMana, 2);
  assert.equal(turbMatch.enemy.mana, 1);
  assert.equal(turbMatch.enemy.maxMana, 1);

  const turbEnemyTurn = endTurn(turbMatch);
  assert.equal(turbEnemyTurn.activeSide, 'enemy');
  assert.equal(turbEnemyTurn.enemy.mana, 2);
  assert.equal(turbEnemyTurn.enemy.maxMana, 2);

  // 2. vida_curta: both Heroes start at 14 HP and cap heals at 14 HP
  const shortHpMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    mutator: 'vida_curta',
    rng: createSeededRng(7),
  });
  assert.equal(shortHpMatch.player.heroHp, 14);
  assert.equal(shortHpMatch.player.maxHeroHp, 14);
  assert.equal(shortHpMatch.enemy.heroHp, 14);
  assert.equal(shortHpMatch.enemy.maxHeroHp, 14);
  const shortHpAfterEnd = endTurn(shortHpMatch);
  assert.equal(shortHpAfterEnd.player.heroHp, 14);

  // 3. guerra_fisica: fisico cards gain +1/+1 on entry for both sides; non-fisico unchanged
  const fisBaseAtk = toCompactAttack(getScaledStats(fisicoCard, 1).atk);
  const fisBaseHp = toCompactHealth(getScaledStats(fisicoCard, 1).hp);
  const supBaseAtk = toCompactAttack(getScaledStats(suporteCard, 1).atk);
  const supBaseHp = toCompactHealth(getScaledStats(suporteCard, 1).hp);

  const gfMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    mutator: 'guerra_fisica',
    rng: createSeededRng(11),
  });
  const gfReady = {
    ...gfMatch,
    player: {
      ...gfMatch.player,
      mana: 10,
      maxMana: 10,
      hand: [
        {
          uid: 'p_fis',
          isCoin: false,
          cardKind: 'miniao' as const,
          cost: fisicoCard.cost,
          card: fisicoCard,
          stage: 1 as const,
          name: fisicoCard.name,
          attack: fisBaseAtk,
          hp: fisBaseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: fisicoCard.primaryType,
          passiveName: fisicoCard.passiveName,
          passiveDesc: fisicoCard.passiveDesc,
        },
        {
          uid: 'p_sup',
          isCoin: false,
          cardKind: 'miniao' as const,
          cost: suporteCard.cost,
          card: suporteCard,
          stage: 1 as const,
          name: suporteCard.name,
          attack: supBaseAtk,
          hp: supBaseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: suporteCard.primaryType,
          passiveName: suporteCard.passiveName,
          passiveDesc: suporteCard.passiveDesc,
        },
      ],
    },
    enemy: {
      ...gfMatch.enemy,
      mana: 10,
      maxMana: 10,
      hand: [
        {
          uid: 'e_fis',
          isCoin: false,
          cardKind: 'miniao' as const,
          cost: fisicoCard.cost,
          card: fisicoCard,
          stage: 1 as const,
          name: fisicoCard.name,
          attack: fisBaseAtk,
          hp: fisBaseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: fisicoCard.primaryType,
          passiveName: fisicoCard.passiveName,
          passiveDesc: fisicoCard.passiveDesc,
        },
      ],
    },
  };

  let gfState = playHandCard(gfReady, 'p_fis', createSeededRng(1));
  gfState = playHandCard(gfState, 'p_sup', createSeededRng(1));
  const pFis = gfState.player.board.find((m) => m.uid === 'p_fis')!;
  const pSup = gfState.player.board.find((m) => m.uid === 'p_sup')!;
  assert.equal(pFis.attack, fisBaseAtk + 1);
  assert.equal(pFis.hp, fisBaseHp + 1);
  assert.equal(pFis.maxHp, fisBaseHp + 1);
  assert.equal(pSup.attack, supBaseAtk);
  assert.equal(pSup.hp, supBaseHp);

  gfState = endTurn(gfState);
  gfState = playHandCard(gfState, 'e_fis', createSeededRng(1));
  const eFis = gfState.enemy.board.find((m) => m.uid === 'e_fis')!;
  assert.equal(eFis.attack, fisBaseAtk + 1);
  assert.equal(eFis.hp, fisBaseHp + 1);

  // 4. sem_provocar: disables Taunt on entry and allows free attacks on Hero or any minion
  const ntBase = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    mutator: 'sem_provocar',
    rng: createSeededRng(5),
  });
  const ntStateReady = {
    ...ntBase,
    player: {
      ...ntBase.player,
      mana: 10,
      maxMana: 10,
      hand: [
        {
          uid: 'p_tank',
          isCoin: false,
          cardKind: 'miniao' as const,
          cost: tanqueCard.cost,
          card: tanqueCard,
          stage: 1 as const,
          name: tanqueCard.name,
          attack: 2,
          hp: 4,
          taunt: true,
          shield: false,
          charge: false,
          primaryType: tanqueCard.primaryType,
          passiveName: tanqueCard.passiveName,
          passiveDesc: tanqueCard.passiveDesc,
        },
      ],
      board: [
        {
          uid: 'p_attacker',
          card: fisicoCard,
          stage: 1 as const,
          name: fisicoCard.name,
          cost: 3,
          attack: 3,
          hp: 3,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: fisicoCard.primaryType,
          passiveName: fisicoCard.passiveName,
          passiveDesc: fisicoCard.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
    enemy: {
      ...ntBase.enemy,
      board: [
        {
          uid: 'e_tank',
          card: tanqueCard,
          stage: 1 as const,
          name: tanqueCard.name,
          cost: 2,
          attack: 2,
          hp: 4,
          maxHp: 4,
          shield: false,
          taunt: true,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: tanqueCard.primaryType,
          passiveName: tanqueCard.passiveName,
          passiveDesc: tanqueCard.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
        {
          uid: 'e_backline',
          card: suporteCard,
          stage: 1 as const,
          name: suporteCard.name,
          cost: 2,
          attack: 2,
          hp: 3,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: suporteCard.primaryType,
          passiveName: suporteCard.passiveName,
          passiveDesc: suporteCard.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };

  const ntAfterPlay = playHandCard(ntStateReady, 'p_tank', createSeededRng(1));
  assert.equal(ntAfterPlay.player.board.find((m) => m.uid === 'p_tank')!.taunt, false);

  const targets = getValidAttackTargets(ntAfterPlay, 'p_attacker');
  assert.equal(targets.canHitHero, true);
  assert.deepEqual(targets.minionUids.sort(), ['e_backline', 'e_tank']);

  const afterDirectHeroHit = executeAttack(ntAfterPlay, 'p_attacker', { type: 'hero' });
  assert.equal(afterDirectHeroHit.enemy.heroHp, 17);
});

test('Zero regression when mutator is undefined: default HP/Mana, Taunt, base stats, and no fatigue', () => {
  assert.deepEqual(getWeeklyMutatorRules(undefined), {
    startingHeroHp: 20,
    extraStartingMana: 0,
    fisicoEntryStatBonus: 0,
    disableTauntAndAllowFreeAttack: false,
  });

  const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const deck = [
    { card: fisicoCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
  ];

  const baseMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    rng: createSeededRng(99),
  });
  assert.equal(baseMatch.mutator, undefined);
  assert.equal(baseMatch.player.heroHp, 20);
  assert.equal(baseMatch.enemy.heroHp, 20);
  assert.equal(baseMatch.player.mana, 1);
  assert.equal(baseMatch.enemy.mana, 0);

  const fisBaseAtk = toCompactAttack(getScaledStats(fisicoCard, 1).atk);
  const fisBaseHp = toCompactHealth(getScaledStats(fisicoCard, 1).hp);

  const staged = {
    ...baseMatch,
    player: {
      ...baseMatch.player,
      mana: 10,
      maxMana: 10,
      deck: [],
      hand: [
        {
          uid: 'p_fis',
          isCoin: false,
          cardKind: 'miniao' as const,
          cost: fisicoCard.cost,
          card: fisicoCard,
          stage: 1 as const,
          name: fisicoCard.name,
          attack: fisBaseAtk,
          hp: fisBaseHp,
          taunt: false,
          shield: false,
          charge: false,
          primaryType: fisicoCard.primaryType,
          passiveName: fisicoCard.passiveName,
          passiveDesc: fisicoCard.passiveDesc,
        },
      ],
      board: [
        {
          uid: 'p_atk',
          card: fisicoCard,
          stage: 1 as const,
          name: fisicoCard.name,
          cost: 3,
          attack: 3,
          hp: 3,
          maxHp: 3,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: fisicoCard.primaryType,
          passiveName: fisicoCard.passiveName,
          passiveDesc: fisicoCard.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
    enemy: {
      ...baseMatch.enemy,
      deck: [],
      board: [
        {
          uid: 'e_tank',
          card: tanqueCard,
          stage: 1 as const,
          name: tanqueCard.name,
          cost: 2,
          attack: 2,
          hp: 4,
          maxHp: 4,
          shield: false,
          taunt: true,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: tanqueCard.primaryType,
          passiveName: tanqueCard.passiveName,
          passiveDesc: tanqueCard.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };

  const afterPlay = playHandCard(staged, 'p_fis', createSeededRng(1));
  const playedFis = afterPlay.player.board.find((m) => m.uid === 'p_fis')!;
  assert.equal(playedFis.attack, fisBaseAtk);
  assert.equal(playedFis.hp, fisBaseHp);

  const targets = getValidAttackTargets(afterPlay, 'p_atk');
  assert.equal(targets.canHitHero, false);
  assert.deepEqual(targets.minionUids, ['e_tank']);

  // Empty deck draw triggers zero fatigue damage
  const afterEndTurn = endTurn(afterPlay);
  assert.equal(afterEndTurn.enemy.heroHp, 20);
  assert.equal(afterEndTurn.player.heroHp, 20);
});

test('Weekly Mutator economy: 0 extra coins, preserves clearedPveIds, and counts for Daily/Weekly missions', () => {
  const challenge = getWeeklyMutatorChallenge(new Date('2026-12-29T15:00:00.000Z'));
  const profile = makeTestProfile({ clearedPveIds: ['pve_lobby_lol'] });

  const winRes = resolvePveBattleRewards(profile, {
    mode: challenge.battlePreset.mode,
    opponentId: challenge.stageId,
    won: true,
    rewardCoins: 300,
    rewardXp: 250,
  });
  assert.equal(winRes.gainedCoins, 0);
  assert.equal(winRes.gainedXp, 0);
  assert.equal(winRes.isFirstClear, false);
  assert.equal(winRes.isTrainingReplay, false);
  assert.deepEqual(winRes.nextClearedPveIds, ['pve_lobby_lol']);

  const lossRes = resolvePveBattleRewards(profile, {
    mode: challenge.battlePreset.mode,
    opponentId: challenge.stageId,
    won: false,
    rewardCoins: 300,
    rewardXp: 250,
  });
  assert.equal(lossRes.gainedCoins, 0);
  assert.equal(lossRes.gainedXp, 0);
  assert.deepEqual(lossRes.nextClearedPveIds, ['pve_lobby_lol']);

  // Remote hydration strips weekly_mutator_* IDs from clearedPveIds
  const hydrated = buildHydratedStateFromRemote({
    userId: 'u1',
    displayNameFallback: 'Jogador',
    profileRow: {
      id: 'u1',
      display_name: 'Jogador',
      level: 1,
      xp: 0,
      coins: 100,
      wins_pve: 2,
      wins_pvp: 0,
      creator_challenge_cleared: false,
      is_admin: false,
      cleared_pve_ids: ['pve_lobby_lol', challenge.stageId],
    },
    userCardsRows: [],
    deckRows: [],
    remoteCards: [],
    wonBattleOpponentIds: ['pve_farmadores', challenge.stageId],
  });
  assert.deepEqual(hydrated.profile.clearedPveIds.sort(), ['pve_farmadores', 'pve_lobby_lol']);

  // Missions progress normally for Weekly Mutator (mode = 'pve')
  const day = new Date(2026, 11, 29, 12, 0);
  let ledger = createEmptyLocalLedger(day);
  ledger = recordLocalBattleForMissions(
    ledger,
    { mode: challenge.battlePreset.mode, won: false },
    day
  );
  assert.equal(ledger.dailyPvePlayed, 1);
  assert.equal(ledger.weeklyWins, 0);

  ledger = recordLocalBattleForMissions(
    ledger,
    { mode: challenge.battlePreset.mode, won: true },
    day
  );
  assert.equal(ledger.dailyPvePlayed, 1);
  assert.equal(ledger.weeklyWins, 1);
});

test('Tower Mode cumulative buffs apply accurately in arenaEngine without mutating base cards', () => {
  const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const suporteCard = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!;
  const magiaCard = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;
  const amizadeCard = INITIAL_CARDS.find((c) => c.id === AMIZADE_CARD_ID)!;

  const baseTanqueAtk = toCompactAttack(getScaledStats(tanqueCard, 1).atk);
  const baseTanqueHp = toCompactHealth(getScaledStats(tanqueCard, 1).hp);
  const baseFisicoAtk = toCompactAttack(getScaledStats(fisicoCard, 1).atk);
  const baseFisicoHp = toCompactHealth(getScaledStats(fisicoCard, 1).hp);
  const baseSuporteAtk = toCompactAttack(getScaledStats(suporteCard, 1).atk);
  const baseSuporteHp = toCompactHealth(getScaledStats(suporteCard, 1).hp);
  const baseMagiaAtk = toCompactAttack(getScaledStats(magiaCard, 1).atk);
  const baseMagiaHp = toCompactHealth(getScaledStats(magiaCard, 1).hp);

  const buffs = [
    getTowerBuffById('type_fisico_atk')!,
    getTowerBuffById('type_tanque_hp')!,
    getTowerBuffById('type_suporte_hp')!,
    getTowerBuffById('type_magia_atk')!,
    getTowerBuffById('global_hp_1')!,
    getTowerBuffById('global_atk_1_rare')!,
    getTowerBuffById('rhythm_mana')!,
    getTowerBuffById('rhythm_mana')!,
    getTowerBuffById('robustness_2')!,
  ];

  const summary = aggregateTowerBuffs(buffs);
  assert.equal(summary.heroMaxHpBonus, 2);
  assert.equal(summary.extraStartingMana, 2);
  assert.equal(summary.globalAtkBonus, 1);
  assert.equal(summary.globalHpBonus, 1);
  assert.equal(summary.typeAtkBonus.fisico, 1);
  assert.equal(summary.typeHpBonus.tanque, 1);
  assert.equal(summary.typeHpBonus.suporte, 1);
  assert.equal(summary.typeAtkBonus.magia, 1);

  const playerDeck = [
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
    { card: suporteCard, stage: 1 as const },
    { card: magiaCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
    { card: suporteCard, stage: 1 as const },
    { card: magiaCard, stage: 1 as const },
  ];
  const enemyDeck = [
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
    { card: suporteCard, stage: 1 as const },
    { card: magiaCard, stage: 1 as const },
  ];

  const matchFirst = createArenaMatch({
    playerCards: playerDeck,
    playerAccessory: { card: amizadeCard, stage: 1 },
    enemyCards: enemyDeck,
    playerGoesFirst: true,
    towerBuffs: buffs,
    towerEnemyScaling: { bonusHeroHp: 4, bonusMinionAtk: 1, bonusMinionHp: 2 },
    playerHeroHp: 17,
    rng: createSeededRng(101),
  });

  // Hero HP / maxHeroHp / starting Mana
  assert.equal(matchFirst.player.maxHeroHp, 22);
  assert.equal(matchFirst.player.heroHp, 17);
  assert.equal(matchFirst.player.mana, 3);
  assert.equal(matchFirst.player.maxMana, 3);

  // Enemy scaling does not grant extra starting mana
  assert.equal(matchFirst.enemy.maxHeroHp, 24);
  assert.equal(matchFirst.enemy.heroHp, 24);
  assert.equal(matchFirst.enemy.mana, 0);
  assert.equal(matchFirst.enemy.maxMana, 0);

  // Check player cards across hand + deck
  const allPlayerCards = [...matchFirst.player.hand, ...matchFirst.player.deck];
  const pTanque = allPlayerCards.find((c) => c.card?.id === 'thomas_t1')!;
  const pFisico = allPlayerCards.find((c) => c.card?.id === 'enrico')!;
  const pSuporte = allPlayerCards.find((c) => c.card?.id === 'maga_t1')!;
  const pMagia = allPlayerCards.find((c) => c.card?.id === 'renan_sousa_t1')!;
  const pAccessory = allPlayerCards.find((c) => c.card?.id === AMIZADE_CARD_ID)!;

  assert.equal(pTanque.attack, baseTanqueAtk + 1);
  assert.equal(pTanque.hp, baseTanqueHp + 2);
  assert.equal(pFisico.attack, baseFisicoAtk + 2);
  assert.equal(pFisico.hp, baseFisicoHp + 1);
  assert.equal(pSuporte.attack, baseSuporteAtk + 1);
  assert.equal(pSuporte.hp, baseSuporteHp + 2);
  assert.equal(pMagia.attack, baseMagiaAtk + 2);
  assert.equal(pMagia.hp, baseMagiaHp + 1);
  assert.equal(pAccessory.attack, 0, 'Accessories never receive minion stat buffs');
  assert.equal(pAccessory.hp, 0, 'Accessories never receive minion stat buffs');

  // Check enemy minion scaling
  const allEnemyCards = [...matchFirst.enemy.hand, ...matchFirst.enemy.deck].filter(
    (c) => !c.isCoin
  );
  const eTanque = allEnemyCards.find((c) => c.card?.id === 'thomas_t1')!;
  assert.equal(eTanque.attack, baseTanqueAtk + 1);
  assert.equal(eTanque.hp, baseTanqueHp + 2);

  // Going second also grants +2 starting mana on Turn 1 (+1 natural draw tick on player turn)
  const matchSecond = createArenaMatch({
    playerCards: playerDeck,
    enemyCards: enemyDeck,
    playerGoesFirst: false,
    towerBuffs: [getTowerBuffById('rhythm_mana')!],
    rng: createSeededRng(77),
  });
  assert.equal(matchSecond.player.mana, 1);
  assert.equal(matchSecond.player.maxMana, 1);
  assert.equal(matchSecond.enemy.mana, 1);
  assert.equal(matchSecond.enemy.maxMana, 1);

  // Base catalog cards remain untouched
  assert.equal(INITIAL_CARDS.find((c) => c.id === 'enrico')!.baseAtk, fisicoCard.baseAtk);
  assert.equal(INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!.baseHp, tanqueCard.baseHp);
});

test('Tower Mode renews all 8 deck cards between floors while keeping HP and stacked buffs', () => {
  const deckDefs = [
    INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'jonathan_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'matheus_jean_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'maga_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'juka_t1')!,
    INITIAL_CARDS.find((c) => c.id === 'enrico')!,
  ];
  const playerEntries = deckDefs.map((card) => ({ card, stage: 1 as const }));

  const run1 = createTowerRun({
    deckId: 'tower_deck',
    deckCardIds: deckDefs.map((c) => c.id),
    deckAccessoryCardId: null,
    runSeed: 4242,
  });
  assert.equal(run1.currentFloor, 1);
  assert.equal(run1.heroHp, 20);
  assert.equal(run1.maxHeroHp, 20);

  // Floor 1 battle: play cards and take Hero damage
  const floor1Built = createTowerFloorMatch({
    run: run1,
    playerCards: playerEntries,
    catalog: INITIAL_CARDS,
    playerGoesFirst: true,
    rng: createSeededRng(10),
  });
  assert.equal(
    floor1Built.match.player.hand.length + floor1Built.match.player.deck.length,
    8
  );

  // Simulate playing 1 card and taking damage so HP drops to 12
  const playableHand = floor1Built.match.player.hand.find((c) => c.cost <= 1);
  const afterPlay = playableHand
    ? playHandCard(floor1Built.match, playableHand.uid, createSeededRng(11))
    : floor1Built.match;
  const survivingHp = 12;
  assert.ok(afterPlay.player.heroHp > survivingHp);

  // Complete Floor 1 -> get 3 distinct buff choices
  const afterFloor1Win = completeTowerFloorVictory(run1, survivingHp, {
    lastPresetId: floor1Built.encounter.basePreset.id,
    rng: createSeededRng(12),
  });
  assert.equal(afterFloor1Win.phase, 'choose_buff');
  assert.equal(afterFloor1Win.floorsCleared, 1);
  assert.equal(afterFloor1Win.heroHp, 12);
  assert.equal(afterFloor1Win.pendingBuffChoices.length, 3);
  assert.equal(
    new Set(afterFloor1Win.pendingBuffChoices.map((b) => b.id)).size,
    3,
    'Buff draft must offer 3 distinct choices'
  );

  // Heal buff caps at maxHeroHp
  const healBuff = getTowerBuffById('heal_5')!;
  const runAfterHeal = advanceTowerRunWithBuff(afterFloor1Win, healBuff);
  assert.equal(runAfterHeal.heroHp, 17);
  assert.equal(runAfterHeal.maxHeroHp, 20);

  const almostFullWin = completeTowerFloorVictory(runAfterHeal, 19);
  const cappedHeal = advanceTowerRunWithBuff(almostFullWin, healBuff);
  assert.equal(cappedHeal.heroHp, 20, 'Heal buff cannot exceed maxHeroHp');

  // Choose Robustness (+2 max HP & +2 heal) then Global HP (+1 HP on all cards)
  const run2 = advanceTowerRunWithBuff(afterFloor1Win, getTowerBuffById('robustness_2')!);
  assert.equal(run2.currentFloor, 2);
  assert.equal(run2.maxHeroHp, 22);
  assert.equal(run2.heroHp, 14);
  assert.equal(run2.phase, 'in_battle');

  const floor2Built = createTowerFloorMatch({
    run: run2,
    playerCards: playerEntries,
    catalog: INITIAL_CARDS,
    playerGoesFirst: true,
    rng: createSeededRng(20),
  });
  assert.equal(floor2Built.match.player.board.length, 0, 'Board resets between floors');
  assert.equal(
    floor2Built.match.player.hand.length + floor2Built.match.player.deck.length,
    8,
    'All 8 deck cards are fully renewed for Floor 2'
  );
  assert.equal(floor2Built.match.player.heroHp, 14);
  assert.equal(floor2Built.match.player.maxHeroHp, 22);
  assert.equal(floor2Built.match.towerBuffs?.length, 1);

  // Verify progressive scaling increases with floor
  assert.deepEqual(getTowerEnemyScaling(1), { bonusHeroHp: 0, bonusMinionAtk: 0, bonusMinionHp: 0 });
  assert.ok(getTowerEnemyScaling(3).bonusHeroHp > 0);
  assert.ok(getTowerEnemyScaling(4).bonusMinionHp > 0);
  assert.ok(getTowerEnemyScaling(5).bonusMinionAtk > 0);

  // Full HP omits heal buff from draft options
  const fullHpChoices = rollTowerBuffChoices({
    runSeed: 55,
    floorCleared: 1,
    heroHp: 20,
    maxHeroHp: 20,
    activeBuffs: [],
    rng: createSeededRng(55),
  });
  assert.equal(fullHpChoices.length, 3);
  assert.equal(fullHpChoices.some((b) => b.kind === 'heal'), false);
});

test('Zero regression when towerBuffs is absent in createArenaMatch', () => {
  const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const deck = [
    { card: fisicoCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
  ];

  const m = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    rng: createSeededRng(123),
  });
  assert.equal(m.towerBuffs, undefined);
  assert.equal(m.player.heroHp, 20);
  assert.equal(m.player.maxHeroHp, 20);
  assert.equal(m.enemy.heroHp, 20);
  assert.equal(m.enemy.maxHeroHp, 20);
  assert.equal(m.player.mana, 1);
  assert.equal(m.enemy.mana, 0);

  const allCards = [...m.player.hand, ...m.player.deck];
  const fis = allCards.find((c) => c.card?.id === 'enrico')!;
  assert.equal(fis.attack, toCompactAttack(getScaledStats(fisicoCard, 1).atk));
  assert.equal(fis.hp, toCompactHealth(getScaledStats(fisicoCard, 1).hp));
});

test('Tower Mode economy (0 coins), mission progress, hydration, and ranking helpers', () => {
  const stageId = getTowerFloorStageId(3);
  assert.equal(stageId, 'tower_floor_3');
  assert.equal(isTowerStageId(stageId), true);
  assert.equal(isTowerStageId('pve_lobby_lol'), false);

  const profile = makeTestProfile({ clearedPveIds: ['pve_lobby_lol'] });
  const winReward = resolvePveBattleRewards(profile, {
    mode: 'pve',
    opponentId: stageId,
    won: true,
    rewardCoins: 300,
    rewardXp: 250,
  });
  assert.equal(winReward.gainedCoins, 0);
  assert.equal(winReward.gainedXp, 0);
  assert.equal(winReward.isFirstClear, false);
  assert.deepEqual(winReward.nextClearedPveIds, ['pve_lobby_lol']);

  // Missions progress normally on Tower floors
  const day = new Date(2026, 11, 29, 12, 0);
  let ledger = createEmptyLocalLedger(day);
  ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: true }, day);
  assert.equal(ledger.dailyPvePlayed, 1);
  assert.equal(ledger.weeklyWins, 1);

  // Hydration strips tower_floor_* from clearedPveIds and preserves bestTowerFloor
  const hydrated = buildHydratedStateFromRemote({
    userId: 'u1',
    displayNameFallback: 'Jogador',
    profileRow: {
      id: 'u1',
      display_name: 'Jogador',
      level: 3,
      xp: 350,
      coins: 120,
      wins_pve: 4,
      wins_pvp: 1,
      best_tower_floor: 7,
      creator_challenge_cleared: false,
      is_admin: false,
      cleared_pve_ids: ['pve_lobby_lol', 'tower_floor_1', 'tower_floor_2'],
    },
    userCardsRows: [],
    deckRows: [],
    remoteCards: [],
    wonBattleOpponentIds: ['pve_farmadores', 'tower_floor_3'],
  });
  assert.equal(hydrated.profile.bestTowerFloor, 7);
  assert.deepEqual(hydrated.profile.clearedPveIds.sort(), ['pve_farmadores', 'pve_lobby_lol']);

  // Ranking helpers filter out floor 0 and order DESC by floor, then level, then name
  const ranking = mapTowerRankingRows([
    { id: 'u_zero', display_name: 'Sem Run', level: 5, best_tower_floor: 0 },
    { id: 'u_b', display_name: 'Bruno', level: 2, best_tower_floor: 6 },
    { id: 'u_a', display_name: 'Ana', level: 4, best_tower_floor: 6 },
    { id: 'u_top', display_name: 'Yago', level: 3, best_tower_floor: 11 },
  ]);
  assert.deepEqual(
    ranking.map((r) => r.id),
    ['u_top', 'u_a', 'u_b']
  );
  assert.deepEqual(findPlayerTowerRank(ranking, 'u_a', 5), { rank: 2, bestFloor: 6 });
  assert.deepEqual(findPlayerTowerRank(ranking, 'u_unranked', 0), { rank: null, bestFloor: 0 });
});

test('Tower Mode persists and cumulatively reapplies multiple buffs across 4 consecutive floors and localStorage reloads', () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    configurable: true,
    writable: true,
  });

  try {
    const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
    const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
    const suporteCard = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!;
    const magiaCard = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;
    const deckDefs = [
      fisicoCard,
      fisicoCard,
      tanqueCard,
      tanqueCard,
      suporteCard,
      suporteCard,
      magiaCard,
      magiaCard,
    ];
    const playerEntries = deckDefs.map((card) => ({ card, stage: 1 as const }));
    const userId = 'tower_stack_user';

    const fisicoBase = getCardBaseCompactStats(fisicoCard, 1);
    const tanqueBase = getCardBaseCompactStats(tanqueCard, 1);

    // Floor 1: starts with 0 buffs
    let run = createTowerRun({
      deckId: 'tower_stack_deck',
      deckCardIds: deckDefs.map((c) => c.id),
      deckAccessoryCardId: null,
      runSeed: 9001,
    });
    const floor1 = createTowerFloorMatch({
      run,
      playerCards: playerEntries,
      catalog: INITIAL_CARDS,
      playerGoesFirst: true,
      rng: createSeededRng(1001),
    });
    const f1Fisico = [...floor1.match.player.hand, ...floor1.match.player.deck].find(
      (c) => c.card?.id === 'enrico'
    )!;
    assert.equal(f1Fisico.attack, fisicoBase.attack);
    assert.equal(f1Fisico.hp, fisicoBase.hp);

    // Win Floor 1 -> pick Buff A (Físico +1 ATQ) -> save & reload from localStorage
    const buffFisicoAtk = getTowerBuffById('type_fisico_atk')!;
    const buffGlobalHp = getTowerBuffById('global_hp_1')!;
    const buffRhythm = getTowerBuffById('rhythm_mana')!;
    const buffRobustness = getTowerBuffById('robustness_2')!;
    const buffHeal = getTowerBuffById('heal_5')!;

    run = completeTowerFloorVictory(run, 18, {
      lastPresetId: floor1.encounter.basePreset.id,
      rng: createSeededRng(1002),
    });
    run = advanceTowerRunWithBuff(run, buffFisicoAtk);
    saveActiveTowerRun(userId, run);
    const reloadedRun2 = loadActiveTowerRun(userId)!;
    assert.equal(reloadedRun2.currentFloor, 2);
    assert.equal(reloadedRun2.buffs.length, 1);
    assert.equal(countActiveTowerBuffs(reloadedRun2.buffs), 1);

    // Floor 2: keeps Buff A (+1 ATQ on Físico)
    const floor2 = createTowerFloorMatch({
      run: reloadedRun2,
      playerCards: playerEntries,
      catalog: INITIAL_CARDS,
      playerGoesFirst: true,
      rng: createSeededRng(2001),
    });
    const f2FisicoAll = [...floor2.match.player.hand, ...floor2.match.player.deck].filter(
      (c) => c.card?.id === 'enrico'
    );
    assert.equal(f2FisicoAll.length, 2);
    for (const c of f2FisicoAll) {
      assert.equal(c.attack, fisicoBase.attack + 1);
      assert.equal(c.hp, fisicoBase.hp);
    }

    // Win Floor 2 -> pick Buff B (same Físico +1 ATQ again) -> save & reload
    run = completeTowerFloorVictory(reloadedRun2, 16, {
      lastPresetId: floor2.encounter.basePreset.id,
      rng: createSeededRng(2002),
    });
    run = advanceTowerRunWithBuff(run, buffFisicoAtk);
    saveActiveTowerRun(userId, run);
    const reloadedRun3 = loadActiveTowerRun(userId)!;
    assert.equal(reloadedRun3.currentFloor, 3);
    assert.equal(reloadedRun3.buffs.length, 2);
    assert.equal(countActiveTowerBuffs(reloadedRun3.buffs), 2);
    assert.equal(
      formatStackedTowerBuffLabel(buffFisicoAtk, 2),
      'Físico +2 ATQ (2x)'
    );

    // Floor 3: applies A + B (+2 ATQ on Físico) across renewed 8-card deck & preserves HP 16
    const floor3 = createTowerFloorMatch({
      run: reloadedRun3,
      playerCards: playerEntries,
      catalog: INITIAL_CARDS,
      playerGoesFirst: true,
      rng: createSeededRng(3001),
    });
    assert.equal(floor3.match.player.board.length, 0);
    assert.equal(floor3.match.player.hand.length + floor3.match.player.deck.length, 8);
    assert.equal(floor3.match.player.heroHp, 16);
    for (const c of [...floor3.match.player.hand, ...floor3.match.player.deck].filter(
      (x) => x.card?.id === 'enrico'
    )) {
      assert.equal(c.attack, fisicoBase.attack + 2);
      assert.equal(c.hp, fisicoBase.hp);
    }

    // Win Floor 3 -> stack Global +1 HP, Ritmo (+1 Poder T1), Robustez (+2 HP máx), and instant Heal (+5 HP)
    run = completeTowerFloorVictory(reloadedRun3, 11, {
      lastPresetId: floor3.encounter.basePreset.id,
      rng: createSeededRng(3002),
    });
    run = advanceTowerRunWithBuff(run, buffGlobalHp);
    run = completeTowerFloorVictory(run, 11);
    run = advanceTowerRunWithBuff(run, buffRhythm);
    run = completeTowerFloorVictory(run, 11);
    run = advanceTowerRunWithBuff(run, buffRobustness);
    run = completeTowerFloorVictory(run, 13);
    run = advanceTowerRunWithBuff(run, buffHeal);

    // Instant heal does not inflate permanent active buff count
    assert.equal(run.buffs.length, 6);
    assert.equal(countActiveTowerBuffs(run.buffs), 5);
    assert.equal(
      summarizeActiveTowerBuffs(run.buffs).reduce((sum, item) => sum + item.count, 0),
      countActiveTowerBuffs(run.buffs)
    );
    assert.equal(run.maxHeroHp, 22);
    assert.equal(run.heroHp, 18);

    // Verify loadActiveTowerRun rehydrates partial/legacy buffs missing numeric effect fields
    const legacyPayload = {
      [userId]: {
        ...run,
        maxHeroHp: 20, // intentionally stale to verify reconciliation with robustness buff
        buffs: run.buffs.map(({ id, kind, title, description, shortLabel }) => ({
          id,
          kind,
          title,
          description,
          shortLabel,
        })),
      },
    };
    mockLocalStorage.setItem(TOWER_RUN_STORAGE_KEY, JSON.stringify(legacyPayload));
    const rehydrated = loadActiveTowerRun(userId)!;
    assert.equal(rehydrated.maxHeroHp, 22);
    assert.equal(resolveCanonicalTowerBuff(rehydrated.buffs[0]).element, 'fisico');
    assert.equal(resolveCanonicalTowerBuff(rehydrated.buffs[0]).amount, 1);

    const floorFinal = createTowerFloorMatch({
      run: rehydrated,
      playerCards: playerEntries,
      catalog: INITIAL_CARDS,
      playerGoesFirst: true,
      rng: createSeededRng(4001),
    });
    assert.equal(floorFinal.match.player.maxHeroHp, 22);
    assert.equal(floorFinal.match.player.heroHp, 18);
    assert.equal(floorFinal.match.player.mana, 2);
    assert.equal(floorFinal.match.player.maxMana, 2);
    assert.equal(floorFinal.match.player.hand.length + floorFinal.match.player.deck.length, 8);

    // Every Físico card in hand & deck has +2 ATQ / +1 Vida; every Tanque has +0 ATQ / +1 Vida
    for (const c of [...floorFinal.match.player.hand, ...floorFinal.match.player.deck]) {
      if (c.card?.id === 'enrico') {
        assert.equal(c.attack, fisicoBase.attack + 2);
        assert.equal(c.hp, fisicoBase.hp + 1);
      } else if (c.card?.id === 'thomas_t1') {
        assert.equal(c.attack, tanqueBase.attack);
        assert.equal(c.hp, tanqueBase.hp + 1);
      }
    }

    // Playing a card from hand & drawing a card both preserve all stacked buffs on the board
    const stateWithEnoughMana = {
      ...floorFinal.match,
      player: { ...floorFinal.match.player, mana: 10, maxMana: 10 },
    };
    const playableFisico =
      stateWithEnoughMana.player.hand.find((c) => c.card?.id === 'enrico') ??
      (() => {
        const afterEnemy = endTurn(endTurn(stateWithEnoughMana));
        return afterEnemy.player.hand.find((c) => c.card?.id === 'enrico')!;
      })();
    const stateBeforePlay = stateWithEnoughMana.player.hand.some(
      (c) => c.uid === playableFisico.uid
    )
      ? stateWithEnoughMana
      : endTurn(endTurn(stateWithEnoughMana));
    const afterPlay = playHandCard(
      { ...stateBeforePlay, player: { ...stateBeforePlay.player, mana: 10 } },
      playableFisico.uid,
      createSeededRng(4002)
    );
    const summonedFisico = afterPlay.player.board.find((m) => m.uid === playableFisico.uid)!;
    assert.equal(summonedFisico.attack, fisicoBase.attack + 2);
    assert.equal(summonedFisico.hp, fisicoBase.hp + 1);
    assert.equal(summonedFisico.maxHp, fisicoBase.hp + 1);

    // Drawing cards on next turn preserves buffs
    const drawnTurn = endTurn(endTurn(afterPlay));
    const allPostDraw = [
      ...drawnTurn.player.hand,
      ...drawnTurn.player.deck,
    ].filter((c) => c.card?.id === 'enrico');
    for (const c of allPostDraw) {
      assert.equal(c.attack, fisicoBase.attack + 2);
      assert.equal(c.hp, fisicoBase.hp + 1);
    }

    // Clear resets active run completely (defeat / abandon)
    clearActiveTowerRun(userId);
    assert.equal(loadActiveTowerRun(userId), null);
  } finally {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  }
});

test('Zero regression across PvE, Weekly Mutator, Draft Mode, and PvP modes', () => {
  const fisicoCard = INITIAL_CARDS.find((c) => c.id === 'enrico')!;
  const tanqueCard = INITIAL_CARDS.find((c) => c.id === 'thomas_t1')!;
  const baseFisico = getCardBaseCompactStats(fisicoCard, 1);
  const deck = [
    { card: fisicoCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
    { card: fisicoCard, stage: 1 as const },
    { card: tanqueCard, stage: 1 as const },
  ];

  // Normal PvE
  const pveMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    rng: createSeededRng(5001),
  });
  assert.equal(pveMatch.towerBuffs, undefined);
  assert.equal(pveMatch.player.maxHeroHp, 20);
  assert.equal(pveMatch.player.mana, 1);
  assert.equal(
    [...pveMatch.player.hand, ...pveMatch.player.deck].find((c) => c.card?.id === 'enrico')!.attack,
    baseFisico.attack
  );

  // Weekly Mutator
  const mutatorMatch = createArenaMatch({
    playerCards: deck,
    enemyCards: deck,
    playerGoesFirst: true,
    mutator: 'turbinado',
    rng: createSeededRng(5002),
  });
  assert.equal(mutatorMatch.towerBuffs, undefined);
  assert.equal(mutatorMatch.mutator, 'turbinado');
  assert.equal(mutatorMatch.player.mana, 2);
  assert.equal(mutatorMatch.enemy.mana, 1);

  // Draft Mode
  let draft = createDraftSession({ catalog: INITIAL_CARDS, seed: 5003 });
  while (!isDraftComplete(draft)) {
    draft = pickDraftCard(draft, draft.currentOptions[0].id, INITIAL_CARDS);
  }
  const draftMatch = createArenaMatch({
    playerCards: toDraftDeckEntries(draft.pickedCards),
    enemyCards: toDraftDeckEntries(draft.botDeck),
    playerGoesFirst: true,
    rng: createSeededRng(5005),
  });
  assert.equal(draftMatch.towerBuffs, undefined);
  assert.equal(draftMatch.player.maxHeroHp, 20);
  assert.equal(draftMatch.player.mana, 1);
  for (const c of [...draftMatch.player.hand, ...draftMatch.player.deck]) {
    if (c.card) {
      const base = getCardBaseCompactStats(c.card, c.stage);
      assert.equal(c.attack, base.attack);
      assert.equal(c.hp, base.hp);
    }
  }

  // PvP
  const hostId = 'host-regression-1';
  const guestId = 'guest-regression-2';
  const pvpDeck = {
    cardIds: deck.map((d) => d.card.id),
    accessoryCardId: null,
    stages: {},
  };
  const pvpRoom: PvpRoomRow = {
    code: 'REG123',
    host_id: hostId,
    host_name: 'Host',
    guest_id: guestId,
    guest_name: 'Guest',
    host_deck: pvpDeck,
    guest_deck: pvpDeck,
    seed: 5006,
    status: 'playing',
    winner_id: null,
    created_at: '2026-12-29T15:00:00.000Z',
    updated_at: '2026-12-29T15:00:00.000Z',
  };
  const pvpMatch = reconstructPvpMatchState(pvpRoom, [], hostId, INITIAL_CARDS)!;
  assert.equal(pvpMatch.towerBuffs, undefined);
  assert.equal(pvpMatch.player.maxHeroHp, 20);
  assert.equal(
    [...pvpMatch.player.hand, ...pvpMatch.player.deck].find((c) => c.card?.id === 'enrico')!.attack,
    baseFisico.attack
  );
});

test('Draft Mode eligible pool includes all 17 base cards and excludes promo/mythic/accessory/invalid cards', () => {
  const invalidCard = {
    ...INITIAL_CARDS[0],
    id: 'invalid_zero_hp',
    baseHp: 0,
  };
  const pool = getDraftEligiblePool([...INITIAL_CARDS, invalidCard]);
  assert.equal(pool.length, 17);
  assert.equal(pool.some((c) => c.id === AMIZADE_CARD_ID), false);
  assert.equal(pool.some((c) => c.id === CREATOR_CARD_ID), false);
  assert.equal(pool.some((c) => c.id === 'invalid_zero_hp'), false);
  assert.equal(pool.every((c) => c.cardKind !== 'acessorio' && !c.isPromo && c.rarity !== 'mitica'), true);
});

test('Draft Mode generates 3 distinct options per round and enforces cost 1-2 curve lock', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    let session = createDraftSession({ catalog: INITIAL_CARDS, seed });
    assert.equal(isDraftComplete(session), false);

    for (let round = 0; round < DRAFT_DECK_SIZE; round += 1) {
      assert.equal(session.roundIndex, round);
      assert.equal(
        session.currentOptions.length,
        DRAFT_OPTIONS_PER_ROUND,
        `Seed ${seed} round ${round} must offer 3 options`
      );
      const uniqueIds = new Set(session.currentOptions.map((c) => c.id));
      assert.equal(
        uniqueIds.size,
        DRAFT_OPTIONS_PER_ROUND,
        `Seed ${seed} round ${round} must not repeat options`
      );

      if (isDraftLowCostRound(round)) {
        assert.equal(
          session.currentOptions.every((c) => c.cost <= DRAFT_LOW_COST_MAX),
          true,
          `Seed ${seed} round ${round} must guarantee cost 1-2 options`
        );
      }

      const pickIdx = (seed + round) % session.currentOptions.length;
      session = pickDraftCard(session, session.currentOptions[pickIdx].id, INITIAL_CARDS);
    }

    assert.equal(isDraftComplete(session), true);
    assert.equal(session.currentOptions.length, 0);
    assert.equal(session.pickedCards.length, DRAFT_DECK_SIZE);

    const lowCostCount = session.pickedCards.filter((c) => c.cost <= DRAFT_LOW_COST_MAX).length;
    assert.ok(
      lowCostCount >= 2,
      `Seed ${seed} final draft deck must have at least 2 low-cost cards, got ${lowCostCount}`
    );
  }
});

test('Draft Mode enforces 8-card final deck and max 2 copies cap across rounds', () => {
  // Stress test: whenever a previously picked card appears again, always try to pick it
  for (let seed = 100; seed < 140; seed += 1) {
    let session = createDraftSession({ catalog: INITIAL_CARDS, seed });

    for (let round = 0; round < DRAFT_DECK_SIZE; round += 1) {
      const countsBefore = new Map<string, number>();
      for (const card of session.pickedCards) {
        countsBefore.set(card.id, (countsBefore.get(card.id) ?? 0) + 1);
      }

      for (const option of session.currentOptions) {
        assert.ok(
          (countsBefore.get(option.id) ?? 0) < DRAFT_MAX_COPIES_PER_CARD,
          `Card ${option.id} at copy cap must not reappear in draft options`
        );
      }

      const preferred =
        session.currentOptions.find((c) => (countsBefore.get(c.id) ?? 0) === 1) ??
        session.currentOptions[0];
      session = pickDraftCard(session, preferred.id, INITIAL_CARDS);
    }

    assert.equal(session.pickedCards.length, DRAFT_DECK_SIZE);
    const finalCounts = new Map<string, number>();
    for (const card of session.pickedCards) {
      const nextCount = (finalCounts.get(card.id) ?? 0) + 1;
      finalCounts.set(card.id, nextCount);
      assert.ok(
        nextCount <= DRAFT_MAX_COPIES_PER_CARD,
        `Card ${card.id} exceeded max ${DRAFT_MAX_COPIES_PER_CARD} copies`
      );
    }
  }

  // Direct option generator test with a card already at 2 copies
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;
  const opts = generateDraftRoundOptions({
    catalog: INITIAL_CARDS,
    pickedCards: [renan, renan],
    roundIndex: 0,
    rng: createSeededRng(77),
  });
  assert.equal(opts.length, 3);
  assert.equal(opts.some((c) => c.id === renan.id), false);
  assert.equal(opts.every((c) => c.cost <= DRAFT_LOW_COST_MAX), true);
});

test('Draft Mode bot deck has 8 valid cards with curve lock, copy cap, and works in createArenaMatch', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const botDeck = generateRandomBotDraftDeck({
      catalog: INITIAL_CARDS,
      rng: createSeededRng(seed * 13),
    });
    assert.equal(botDeck.length, DRAFT_DECK_SIZE);

    const lowCostCount = botDeck.filter((c) => c.cost <= DRAFT_LOW_COST_MAX).length;
    assert.ok(lowCostCount >= 2, `Bot deck seed ${seed} must have >= 2 cost 1-2 cards`);

    const counts = new Map<string, number>();
    for (const card of botDeck) {
      assert.equal(card.cardKind !== 'acessorio' && !card.isPromo && card.rarity !== 'mitica', true);
      const next = (counts.get(card.id) ?? 0) + 1;
      counts.set(card.id, next);
      assert.ok(next <= DRAFT_MAX_COPIES_PER_CARD);
    }
  }

  let session = createDraftSession({ catalog: INITIAL_CARDS, seed: 4242 });
  for (let r = 0; r < DRAFT_DECK_SIZE; r += 1) {
    session = pickDraftCard(session, session.currentOptions[0].id, INITIAL_CARDS);
  }
  const draftMatch = createArenaMatch({
    playerCards: toDraftDeckEntries(session.pickedCards),
    enemyCards: toDraftDeckEntries(session.botDeck),
    playerGoesFirst: true,
    rng: createSeededRng(99),
  });
  assert.equal(
    draftMatch.player.hand.length + draftMatch.player.deck.length,
    DRAFT_DECK_SIZE
  );
  assert.equal(
    draftMatch.enemy.hand.length + draftMatch.enemy.deck.length,
    DRAFT_DECK_SIZE + 1 // +1 Cristal de Poder for going second
  );
});

test('Draft Mode economy (0 coins), mission progress, and clearedPveIds isolation', () => {
  assert.equal(isDraftStageId(DRAFT_STAGE_ID), true);
  assert.equal(isDraftStageId('draft_custom'), true);
  assert.equal(isDraftStageId('pve_lobby_lol'), false);

  const profile = makeTestProfile({ clearedPveIds: ['pve_lobby_lol'] });
  const winReward = resolvePveBattleRewards(profile, {
    mode: 'pve',
    opponentId: DRAFT_STAGE_ID,
    won: true,
    rewardCoins: 300,
    rewardXp: 250,
  });
  assert.equal(winReward.gainedCoins, 0);
  assert.equal(winReward.gainedXp, 0);
  assert.equal(winReward.isFirstClear, false);
  assert.deepEqual(winReward.nextClearedPveIds, ['pve_lobby_lol']);

  // Missions progress normally for Draft (mode: 'pve')
  const day = new Date(2026, 11, 29, 12, 0);
  let ledger = createEmptyLocalLedger(day);
  ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: false }, day);
  assert.equal(ledger.dailyPvePlayed, 1);
  assert.equal(ledger.weeklyWins, 0);
  ledger = recordLocalBattleForMissions(ledger, { mode: 'pve', won: true }, day);
  assert.equal(ledger.dailyPvePlayed, 1);
  assert.equal(ledger.weeklyWins, 1);

  // Hydration strips draft_* from clearedPveIds
  const hydrated = buildHydratedStateFromRemote({
    userId: 'u1',
    displayNameFallback: 'Jogador',
    profileRow: {
      id: 'u1',
      display_name: 'Jogador',
      level: 2,
      xp: 120,
      coins: 50,
      wins_pve: 3,
      wins_pvp: 0,
      creator_challenge_cleared: false,
      is_admin: false,
      cleared_pve_ids: ['pve_lobby_lol', DRAFT_STAGE_ID],
    },
    userCardsRows: [],
    deckRows: [],
    remoteCards: [],
    wonBattleOpponentIds: ['pve_farmadores', DRAFT_STAGE_ID],
  });
  assert.deepEqual(hydrated.profile.clearedPveIds.sort(), ['pve_farmadores', 'pve_lobby_lol']);
});
