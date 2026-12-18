import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EFFECTIVENESS_MATRIX,
  ELEMENT_LIST,
  calculateAttackDamage,
  getDualTypeEffectiveness,
  hasStab,
} from './elements';
import { CREATOR_CARD_ID, INITIAL_CARDS, OPPONENT_PRESETS, RARITY_META } from './cards';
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
  applyPackOpening,
  chooseStarterCard,
  createStarterState,
  deleteSavedDeck,
  migrateRemovedVariants,
  saveDeck,
  selectActiveDeck,
  type PersistedAppState,
} from '../services/repository';
import {
  MAX_SAVED_DECKS,
  computeManaCurve,
  getMaxDeckCopiesForCard,
  isDeckBattleReady,
} from './decks';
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
import { NEUTRAL_CARD_TILT, computeCardTilt } from './cardTilt';
import {
  chooseNextAiAction,
  createHearthstoneMatch,
  endTurn,
  executeAttack,
  getEffectiveAttack,
  getElementalBonus,
  getValidAttackTargets,
  playHandCard,
} from './hearthstoneEngine';
import { sanitizeDeckIds } from '../services/repository';
import type { CombatantState, PlayerProfile } from './types';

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
    lastDailyPackDate: null,
    lastWeeklyCoinPackAt: null,
    clearedPveIds: [],
    packsOpenedCount: 0,
    packsSinceRare: 0,
    hasChosenStarter: true,
    ...overrides,
  };
}

test('Elemental matrix matches official spec (2 advantages per attacker, 2 weaknesses per defender)', () => {
  for (const atk of ELEMENT_LIST) {
    const rowValues = Object.values(EFFECTIVENESS_MATRIX[atk]);
    const supers = rowValues.filter((v) => v === 1.5).length;
    assert.equal(supers, 2, `${atk} should have exactly 2 offensive advantages (1.5x)`);
  }
  for (const def of ELEMENT_LIST) {
    const incomingSupers = ELEMENT_LIST.filter((atk) => EFFECTIVENESS_MATRIX[atk][def] === 1.5).length;
    assert.equal(incomingSupers, 2, `${def} should take 1.5x from exactly 2 types`);
  }
  // Light vs Dark mutual 1.5x note from spec
  assert.equal(EFFECTIVENESS_MATRIX.sombra.clerigo, 1.5);
  assert.equal(EFFECTIVENESS_MATRIX.clerigo.sombra, 1.5);
});

test('Dual type effectiveness applies 2.0x cap, 0.5x floor, and 1.125 -> 1.0x cross-neutral', () => {
  // Caos vs Grind (1.5) + Mente (1.5) => 2.25 capped at 2.0
  const doubleSuper = getDualTypeEffectiveness('caos', 'grind', 'mente');
  assert.equal(doubleSuper.multiplier, 2.0);
  assert.equal(doubleSuper.label, 'super');

  // Caos vs Chill (0.75) + Clérigo (0.75) => 0.5625 floored at 0.5
  const doubleResist = getDualTypeEffectiveness('caos', 'chill', 'clerigo');
  assert.equal(doubleResist.multiplier, 0.5);
  assert.equal(doubleResist.label, 'resistido');

  // Caos vs Grind (1.5) + Chill (0.75) => 1.125 treated as 1.0 neutro
  const crossNeutral = getDualTypeEffectiveness('caos', 'grind', 'chill');
  assert.equal(crossNeutral.multiplier, 1.0);
  assert.equal(crossNeutral.label, 'neutro');
});

test('STAB +15% bonus applies when move type matches primary or secondary type', () => {
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!;
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!;
  assert.equal(hasStab('sombra', renan), true);
  assert.equal(hasStab('hype', renan), true);
  assert.equal(hasStab('caos', renan), false);

  const attacker: CombatantState = {
    instanceId: 'a1',
    card: renan,
    stage: 1,
    maxHp: renan.baseHp,
    currentHp: renan.baseHp,
    atk: renan.baseAtk,
    def: renan.baseDef,
    spd: renan.baseSpd,
    shieldHp: 0,
    atkBonusPct: 0,
    defBonusPct: 0,
    atkDebuffPct: 0,
    defDebuffPct: 0,
    adminGuardUsed: false,
    turnsActive: 0,
    autoHuntStacks: 0,
    confusedTurns: 0,
  };
  const defender: CombatantState = {
    ...attacker,
    instanceId: 'd1',
    card: pinto,
    maxHp: pinto.baseHp,
    currentHp: pinto.baseHp,
    atk: pinto.baseAtk,
    def: pinto.baseDef,
    spd: pinto.baseSpd,
  };

  const result = calculateAttackDamage(attacker, defender, 1, { ignorePassiveRandom: true });
  assert.equal(result.isStab, true);
  assert.ok(result.damage > 0);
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

  const card = INITIAL_CARDS.find((c) => c.baseAtk >= 3 && c.baseHp >= 3) ?? INITIAL_CARDS[0];
  const e1 = getScaledStats(card, 1);
  const e4 = getScaledStats(card, 4);
  assert.equal(e4.hp, e1.hp);
  assert.equal(e4.atk, e1.atk);
  assert.equal(e4.def, e1.def);
  assert.equal(e4.spd, e1.spd);
});

test('Creator Promo card NEVER drops in booster packs, falls back to comum when higher rarities are absent, and pity guarantees Rare+ when available', () => {
  const pool = getPackEligiblePool(INITIAL_CARDS);
  assert.equal(
    pool.some((c) => c.id === CREATOR_CARD_ID),
    false,
    'Promo card must be excluded from pack pool'
  );

  // Temporada 1 base pool has only 'comum' cards -> must safely fall back to 'comum' without errors
  for (let i = 0; i < 400; i++) {
    const { pulls } = generateBoosterPack(INITIAL_CARDS, {}, 4);
    assert.equal(pulls.length, 4);
    for (const item of pulls) {
      assert.notEqual(item.card.id, CREATOR_CARD_ID);
      assert.equal(item.card.isPromo, false);
      assert.equal(item.card.rarity, 'comum');
    }
  }

  // When 'rara'/'epica' variants exist in the catalog, pity at packsSinceRare=4 must guarantee Rara+
  const catalogWithVariants = [
    ...INITIAL_CARDS,
    { ...INITIAL_CARDS[0], id: 'mock_rara', isPromo: false, rarity: 'rara' as const },
    { ...INITIAL_CARDS[1], id: 'mock_epica', isPromo: false, rarity: 'epica' as const },
  ];
  for (let i = 0; i < 100; i++) {
    const { pulls, pulledRareOrHigher } = generateBoosterPack(catalogWithVariants, {}, 4);
    assert.equal(pulls.length, 4);
    assert.equal(pulledRareOrHigher, true, 'Pity at packsSinceRare=4 must guarantee Rara+ when available');
    assert.equal(
      pulls.some((p) => ['rara', 'epica'].includes(p.card.rarity)),
      true
    );
  }
});

test('Catalog has only 1 version per character except Mythic Renan Sousa (16 cards total)', () => {
  assert.equal(INITIAL_CARDS.length, 16);

  const countsBySlug = new Map<string, number>();
  for (const c of INITIAL_CARDS) {
    countsBySlug.set(c.characterSlug, (countsBySlug.get(c.characterSlug) ?? 0) + 1);
  }

  assert.equal(countsBySlug.size, 15);
  for (const [slug, count] of countsBySlug.entries()) {
    if (slug === 'renan_sousa') {
      assert.equal(count, 2, 'renan_sousa must have base + Mythic Creator version');
    } else {
      assert.equal(count, 1, `${slug} must not have duplicate versions`);
    }
  }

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
      typeFilter: 'chill',
      rarityFilter: 'rara',
      ownershipFilter: 'owned',
      gridCols: 3,
    },
    mockStorage
  );

  assert.deepEqual(loadAlbumPreferences(mockStorage), {
    search: 'juka',
    typeFilter: 'chill',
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

test('calculateCardCost formula and reduced Hearthstone card curve (ATK 1-6, HP 1-7, Cost 1-6) are consistent', () => {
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
    assert.ok(card.baseAtk >= 1 && card.baseAtk <= 6, `${card.id} baseAtk must be 1..6`);
    assert.ok(card.baseHp >= 1 && card.baseHp <= 7, `${card.id} baseHp must be 1..7`);
    assert.ok(card.cost >= 1 && card.cost <= 6, `${card.id} cost must be 1..6`);
    assert.equal(
      card.cost,
      calculateCardCost(card.baseAtk, card.baseHp, card.passiveTier ?? 'none'),
      `${card.id} cost must match calculateCardCost`
    );
  }

  const cost1Cards = INITIAL_CARDS.filter((c) => c.cost === 1);
  assert.ok(cost1Cards.length >= 2, 'Catalog must include at least 2 cost-1 cards for Turn 1');

  assert.equal(toCompactAttack(1), 1);
  assert.equal(toCompactAttack(6), 6);
  assert.equal(toCompactAttack(98), 5);
  assert.equal(toCompactHealth(1), 1);
  assert.equal(toCompactHealth(2), 2);
  assert.equal(toCompactHealth(7), 7);
  assert.equal(toCompactHealth(116), 6);
});

test('Moves have no numeric power field and combat damage scales with attacker Attack and elemental multiplier', () => {
  for (const card of INITIAL_CARDS) {
    for (const move of card.moves) {
      assert.equal('power' in (move as unknown as Record<string, unknown>), false, `Move ${move.id} must not have power`);
    }
  }

  const matheux = INITIAL_CARDS.find((c) => c.id === 'matheux_t1')!;
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!;

  const baseAttacker: CombatantState = {
    instanceId: 'a1',
    card: matheux,
    stage: 1,
    maxHp: matheux.baseHp,
    currentHp: matheux.baseHp,
    atk: matheux.baseAtk,
    def: matheux.baseDef,
    spd: matheux.baseSpd,
    shieldHp: 0,
    atkBonusPct: 0,
    defBonusPct: 0,
    atkDebuffPct: 0,
    defDebuffPct: 0,
    adminGuardUsed: false,
    turnsActive: 0,
    autoHuntStacks: 0,
    confusedTurns: 0,
  };
  const boostedAttacker: CombatantState = {
    ...baseAttacker,
    atk: matheux.baseAtk + 40,
  };
  const defender: CombatantState = {
    ...baseAttacker,
    instanceId: 'd1',
    card: pinto,
    maxHp: pinto.baseHp,
    currentHp: pinto.baseHp,
    atk: pinto.baseAtk,
    def: pinto.baseDef,
    spd: pinto.baseSpd,
  };

  const baseRes = calculateAttackDamage(baseAttacker, defender, 0, { ignorePassiveRandom: true });
  const boostedRes = calculateAttackDamage(boostedAttacker, defender, 0, { ignorePassiveRandom: true });
  assert.ok(baseRes.damage > 0);
  assert.ok(boostedRes.damage > baseRes.damage);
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

test('Hearthstone match enforces initial hand, Cristal Hextech, summoning sickness, Taunt, Hero block when enemy minions exist, simultaneous combat, +1 elemental bonus, and fatigue', () => {
  const renan = INITIAL_CARDS.find((c) => c.id === 'renan_sousa_t1')!; // cost 1, 1/2
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // cost 2, 2/3, mente
  const maga = INITIAL_CARDS.find((c) => c.id === 'maga_t1')!; // cost 2, 1/4, chill (NON-TAUNT)
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // cost 3, 2/5, tanque (TAUNT)

  // Player goes 2nd -> gets 4 cards + Cristal Hextech
  let match = createHearthstoneMatch({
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

  // Play Cristal Hextech (+1 Mana this turn -> 2/1) and summon Davisão (cost 2) right on Turn 1!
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

  match = endTurn(match); // player wakes Davisão, deck empty -> fatigue 1!
  assert.ok(match.player.fatigueCount >= 1);
  assert.ok(match.player.heroHp < 20);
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

  // Elemental +1 bonus helper check: Chill (Juka) vs Tanque (Pinto) -> +1
  assert.equal(getElementalBonus('chill', 'tanque'), 1);
});

test('PvE AI chooses playable cards, blocks Hero attacks until board is clear, and ends turn cleanly', () => {
  const davisao = INITIAL_CARDS.find((c) => c.id === 'davisao_t1')!; // cost 2
  const pinto = INITIAL_CARDS.find((c) => c.id === 'pinto_t1')!; // cost 3
  let match = createHearthstoneMatch({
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
          primaryType: 'mente',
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
          primaryType: 'mente',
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
  let m = createHearthstoneMatch({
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

  // 2. Shield (Thomas & Daniel Frodo) annuls any positive damage once and breaks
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
          cost: thomas.cost,
          card: thomas,
          stage: 1,
          name: thomas.name,
          attack: thomas.baseAtk,
          hp: thomas.baseHp,
          taunt: true,
          shield: true,
          charge: false,
          primaryType: thomas.primaryType,
          passiveName: thomas.passiveName,
          passiveDesc: thomas.passiveDesc,
        },
        {
          uid: 'df_hand',
          isCoin: false,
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
          secondaryType: yago.secondaryType,
          passiveName: yago.passiveName,
          passiveDesc: yago.passiveDesc,
          adminGuardUsed: false,
          autoHuntStacks: 0,
        },
      ],
    },
  };
  m = playHandCard(m, 't_hand');
  assert.equal(m.player.board[0].shield, true);
  assert.equal(m.player.board[0].taunt, true);
  m = playHandCard(m, 'df_hand');
  assert.equal(m.player.board[1].shield, true);

  // Ready Thomas attacks 5-ATK Yago: Thomas's Shield annuls all 5 damage and breaks!
  m = {
    ...m,
    player: {
      ...m.player,
      board: m.player.board.map((b) => ({ ...b, sleeping: false })),
    },
  };
  m = executeAttack(m, 't_hand', { type: 'minion', uid: 'e_heavy' });
  assert.equal(m.player.board[0].hp, thomas.baseHp, 'Shield must annul full 5 damage');
  assert.equal(m.player.board[0].shield, false, 'Shield must break after absorbing damage');

  // 3. onTurnEnd: Matheus Jean heals self +1 HP, Maga heals Hero +1 HP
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
          maxHp: 2,
          shield: false,
          taunt: false,
          charge: false,
          sleeping: false,
          hasAttackedThisTurn: false,
          primaryType: matheusJean.primaryType,
          secondaryType: matheusJean.secondaryType,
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
          secondaryType: maga.secondaryType,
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
  assert.equal(m.player.board[0].hp, 2, 'Matheus Jean heals +1 HP at turn end');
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
          secondaryType: maga.secondaryType,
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

  // Criador Mythic deals 1 AoE to ALL enemy minions + gains Shield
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
        { ...m.enemy.board[0], uid: 'aoe_1', hp: 2, maxHp: 3, card: maga, primaryType: 'chill', secondaryType: 'mente' },
        { ...m.enemy.board[0], uid: 'aoe_2', hp: 1, maxHp: 1, card: jonathan, primaryType: 'hype' },
      ],
    },
  };
  m = playHandCard(m, 'rc_1');
  assert.equal(m.player.board[0].shield, true, 'Criador gains Shield on entry');
  assert.equal(m.enemy.board.length, 1, 'Criador 1 AoE kills 1 HP minion and damages 2 HP minion');
  assert.equal(m.enemy.board[0].hp, 1);

  // 6. Dynamic passiveAtkBonus (Victor), onKill (Erick Gordão), +1 vs Grind/Tanque (Juka), and damage reduction / survive (Davisão, Rafael Foscolo, Pinto)
  const victorHealthy = {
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
    secondaryType: victor.secondaryType,
    passiveName: victor.passiveName,
    passiveDesc: victor.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
  };
  assert.equal(getEffectiveAttack(victorHealthy), 5, 'Victor at 3/5 HP (> 2.5) gets +1 ATK');
  assert.equal(getEffectiveAttack({ ...victorHealthy, hp: 2 }), 4, 'Victor at 2/5 HP (<= 2.5) loses +1 ATK');

  // Erick Gordão (+1 ATK on kill) vs 1 HP enemy, and Juka (+1 vs Tanque)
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
          secondaryType: erickGordao.secondaryType,
        },
        {
          ...victorHealthy,
          uid: 'jk_1',
          card: juka,
          name: juka.name,
          attack: 3,
          hp: 4,
          maxHp: 4,
          primaryType: juka.primaryType,
          secondaryType: juka.secondaryType,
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
          secondaryType: maga.secondaryType,
        },
      ],
    },
  };
  m = executeAttack(m, 'en_1', { type: 'minion', uid: 'e_weak' });
  assert.equal(m.enemy.board.length, 0);
  assert.equal(m.player.board[0].attack, 5, 'Erick Gordão gains +1 Attack after destroying enemy minion');

  // Davisão (-1 from Caos/Hype), Rafael Foscolo (-1 from Caos), Pinto (+1 HP on surviving Caos/Hype)
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'chaos_atk', card: thomas, attack: 3, hp: 4, maxHp: 4, primaryType: 'caos', secondaryType: 'tanque' },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        { ...victorHealthy, uid: 'e_dav', card: davisao, attack: 1, hp: 3, maxHp: 3, primaryType: 'mente', secondaryType: 'grind' },
        { ...victorHealthy, uid: 'e_raf', card: rafael, attack: 1, hp: 4, maxHp: 4, taunt: true, primaryType: 'tanque', secondaryType: 'chill' },
        { ...victorHealthy, uid: 'e_pin', card: pinto, attack: 1, hp: 5, maxHp: 5, taunt: true, primaryType: 'tanque', secondaryType: 'chill' },
      ],
    },
  };
  // Thomas (3 ATK, Caos) hits Taunt Rafael Foscolo (4 HP): -1 Guarda = 2 dmg -> Rafael at 2 HP!
  m = executeAttack(m, 'chaos_atk', { type: 'minion', uid: 'e_raf' });
  assert.equal(m.enemy.board.find((b) => b.uid === 'e_raf')?.hp, 2);

  // Davisão (-1 from Caos/Hype): 2 ATK Caos + 1 elem vs Mente = 3 raw - 1 Garrafinha = 2 dmg -> 1 HP!
  m = {
    ...m,
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'chaos_atk_dav', card: thomas, attack: 2, hp: 4, maxHp: 4, primaryType: 'caos', secondaryType: 'tanque' },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        { ...victorHealthy, uid: 'e_dav_only', card: davisao, attack: 1, hp: 3, maxHp: 3, primaryType: 'mente', secondaryType: 'grind' },
      ],
    },
  };
  m = executeAttack(m, 'chaos_atk_dav', { type: 'minion', uid: 'e_dav_only' });
  assert.equal(m.enemy.board[0].hp, 1, 'Davisão reduces 3 Caos damage by 1 (3 - 1 = 2 dmg -> 1 HP)');

  // Juka (3 ATK, Chill) hits Taunt Pinto (5 HP, Tanque): 3 + 1 Elem + 1 Juka = 5 dmg -> lethal!
  // Let's test Pinto surviving Caos attack (3 ATK Thomas -> 5 - 3 = 2, then Projeto Shape heals +1 HP -> 3 HP!)
  m = {
    ...m,
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'chaos_atk2', card: thomas, attack: 3, hp: 4, maxHp: 4, primaryType: 'caos', secondaryType: 'tanque' },
      ],
    },
    enemy: {
      ...m.enemy,
      board: [
        { ...victorHealthy, uid: 'e_pin', card: pinto, attack: 1, hp: 5, maxHp: 5, taunt: true, primaryType: 'tanque', secondaryType: 'chill' },
      ],
    },
  };
  m = executeAttack(m, 'chaos_atk2', { type: 'minion', uid: 'e_pin' });
  assert.equal(m.enemy.board[0].hp, 3, 'Pinto survives 3 Chaos damage and heals +1 HP (5 - 3 + 1 = 3)');

  // 7. Yago fatalPrevented 1x per match -> leaves 1 HP + Shield
  m = {
    ...m,
    activeSide: 'player',
    player: {
      ...m.player,
      board: [
        { ...victorHealthy, uid: 'big_1', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'sombra', secondaryType: 'hype' },
        { ...victorHealthy, uid: 'big_2', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'sombra', secondaryType: 'hype' },
        { ...victorHealthy, uid: 'big_3', card: criador, attack: 6, hp: 7, maxHp: 7, primaryType: 'sombra', secondaryType: 'hype' },
      ],
    },
    enemy: {
      ...m.enemy,
      adminGuardUsed: false,
      board: [
        { ...victorHealthy, uid: 'e_yago', card: yago, attack: 2, hp: 4, maxHp: 6, taunt: true, primaryType: 'sombra', secondaryType: 'tanque' },
      ],
    },
  };
  // 1st lethal attack triggers Yago's Autoridade de Admin -> 1 HP + Shield!
  m = executeAttack(m, 'big_1', { type: 'minion', uid: 'e_yago' });
  assert.equal(m.enemy.board[0].hp, 1);
  assert.equal(m.enemy.board[0].shield, true);
  assert.equal(m.enemy.adminGuardUsed, true);

  // 2nd attack breaks the newly gained Shield (1 HP remains)
  m = executeAttack(m, 'big_2', { type: 'minion', uid: 'e_yago' });
  assert.equal(m.enemy.board[0].hp, 1);
  assert.equal(m.enemy.board[0].shield, false);

  // 3rd attack kills Yago cleanly since fatalPrevented is 1x per match
  m = executeAttack(m, 'big_3', { type: 'minion', uid: 'e_yago' });
  assert.equal(m.enemy.board.length, 0);
});

test('Onboarding flow: empty start (0 cards, 0 decks, 100 coins), starter choice excludes Mythic Promo, Day 1 reaches 9 cards & 0 coins, and contextual guidance updates', () => {
  const eligible = getStarterEligibleCards(INITIAL_CARDS);
  assert.equal(eligible.length, 15);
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
    juka_t1: 'comum',
    daniel_frodo_t1: 'comum',
    erick_gordao_t1: 'comum',
    matheux_t1: 'comum',
    victor_t1: 'comum',
    yago_t1: 'comum',
    renan_sousa_criador_mitica: 'mitica',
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


