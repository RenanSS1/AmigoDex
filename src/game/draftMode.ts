import { INITIAL_CARDS } from './cards';
import { createSeededRng, generateMatchSeed } from './seededRng';
import { hashSeedString } from './weeklyMutator';
import type { CardDefinition, EvolutionStage, OpponentPreset } from './types';

export const DRAFT_STAGE_PREFIX = 'draft_';
export const DRAFT_STAGE_ID = 'draft_random';
export const DRAFT_DECK_SIZE = 8;
export const DRAFT_OPTIONS_PER_ROUND = 3;
export const DRAFT_MAX_COPIES_PER_CARD = 2;
export const DRAFT_LOW_COST_MAX = 2;
export const DRAFT_GUARANTEED_LOW_COST_ROUNDS: readonly number[] = [0, 1];

export interface DraftDeckEntry {
  card: CardDefinition;
  stage: EvolutionStage;
}

export interface DraftSessionState {
  seed: number;
  roundIndex: number;
  totalRounds: number;
  pickedCards: CardDefinition[];
  currentOptions: CardDefinition[];
  botDeck: CardDefinition[];
  battlePreset: OpponentPreset;
}

export function isDraftStageId(stageId?: string | null): boolean {
  return Boolean(stageId && stageId.startsWith(DRAFT_STAGE_PREFIX));
}

export function isDraftEligibleCard(
  card: CardDefinition | null | undefined
): card is CardDefinition {
  if (!card || typeof card.id !== 'string' || !card.id.trim()) return false;
  if (card.cardKind === 'acessorio') return false;
  if (card.isPromo || card.rarity === 'mitica' || card.pityOnly) return false;
  if (!Number.isFinite(card.cost) || card.cost < 1) return false;
  if (!Number.isFinite(card.baseHp) || card.baseHp <= 0) return false;
  if (!Number.isFinite(card.baseAtk) || card.baseAtk < 0) return false;
  return true;
}

export function getDraftEligiblePool(
  catalog: readonly CardDefinition[] = INITIAL_CARDS
): CardDefinition[] {
  const seen = new Set<string>();
  const pool: CardDefinition[] = [];
  for (const card of catalog) {
    if (!isDraftEligibleCard(card)) continue;
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    pool.push(card);
  }
  return pool;
}

export function isDraftLowCostRound(roundIndex: number): boolean {
  return DRAFT_GUARANTEED_LOW_COST_ROUNDS.includes(roundIndex);
}

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildCopyCounts(cards: readonly CardDefinition[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const card of cards) {
    counts.set(card.id, (counts.get(card.id) ?? 0) + 1);
  }
  return counts;
}

function sortByLowestCostShuffled(
  cards: readonly CardDefinition[],
  rng: () => number
): CardDefinition[] {
  const byCost = new Map<number, CardDefinition[]>();
  for (const card of cards) {
    const list = byCost.get(card.cost);
    if (list) {
      list.push(card);
    } else {
      byCost.set(card.cost, [card]);
    }
  }
  const orderedCosts = Array.from(byCost.keys()).sort((a, b) => a - b);
  const result: CardDefinition[] = [];
  for (const cost of orderedCosts) {
    result.push(...shuffleArray(byCost.get(cost)!, rng));
  }
  return result;
}

export function generateDraftRoundOptions(params: {
  catalog?: readonly CardDefinition[];
  pickedCards: readonly CardDefinition[];
  roundIndex: number;
  rng?: () => number;
  maxCopies?: number;
  optionsCount?: number;
}): CardDefinition[] {
  const pool = getDraftEligiblePool(params.catalog ?? INITIAL_CARDS);
  const rng = params.rng ?? Math.random;
  const maxCopies = params.maxCopies ?? DRAFT_MAX_COPIES_PER_CARD;
  const optionsCount = params.optionsCount ?? DRAFT_OPTIONS_PER_ROUND;
  const counts = buildCopyCounts(params.pickedCards);

  const available = pool.filter((card) => (counts.get(card.id) ?? 0) < maxCopies);
  if (available.length === 0) return [];

  if (isDraftLowCostRound(params.roundIndex)) {
    const lowCostAvailable = available.filter((c) => c.cost <= DRAFT_LOW_COST_MAX);
    const chosen = shuffleArray(lowCostAvailable, rng).slice(0, optionsCount);

    if (chosen.length < optionsCount) {
      const chosenIds = new Set(chosen.map((c) => c.id));
      const fallback = sortByLowestCostShuffled(
        available.filter((c) => !chosenIds.has(c.id)),
        rng
      );
      for (const card of fallback) {
        if (chosen.length >= optionsCount) break;
        chosen.push(card);
      }
    }

    return chosen;
  }

  return shuffleArray(available, rng).slice(0, optionsCount);
}

export function generateRandomBotDraftDeck(params?: {
  catalog?: readonly CardDefinition[];
  rng?: () => number;
  deckSize?: number;
  maxCopies?: number;
  minLowCostCards?: number;
}): CardDefinition[] {
  const pool = getDraftEligiblePool(params?.catalog ?? INITIAL_CARDS);
  const rng = params?.rng ?? Math.random;
  const deckSize = params?.deckSize ?? DRAFT_DECK_SIZE;
  const maxCopies = params?.maxCopies ?? DRAFT_MAX_COPIES_PER_CARD;
  const minLowCostCards = params?.minLowCostCards ?? 2;

  if (pool.length === 0 || deckSize <= 0) return [];

  const counts = new Map<string, number>();
  const deck: CardDefinition[] = [];

  const pickOne = (candidates: readonly CardDefinition[]): CardDefinition | null => {
    const eligible = candidates.filter((c) => (counts.get(c.id) ?? 0) < maxCopies);
    if (eligible.length === 0) return null;
    const idx = Math.floor(rng() * eligible.length) % eligible.length;
    const picked = eligible[idx];
    counts.set(picked.id, (counts.get(picked.id) ?? 0) + 1);
    deck.push(picked);
    return picked;
  };

  // Passo A: trava de curva inicial (pelo menos minLowCostCards de Custo 1-2)
  const lowCostPool = pool.filter((c) => c.cost <= DRAFT_LOW_COST_MAX);
  for (let i = 0; i < minLowCostCards && deck.length < deckSize; i += 1) {
    if (!pickOne(lowCostPool)) break;
  }

  // Passo B: equilíbrio mid/late (pelo menos 1 carta de Custo >= 3 se disponível)
  const highCostPool = pool.filter((c) => c.cost >= 3);
  if (highCostPool.length > 0 && deck.length < deckSize) {
    pickOne(highCostPool);
  }

  // Passo C: preenche os slots restantes respeitando o limite de cópias
  while (deck.length < deckSize) {
    if (!pickOne(pool)) break;
  }

  return shuffleArray(deck, rng);
}

export function createDraftBattlePreset(
  botDeck: readonly CardDefinition[]
): OpponentPreset {
  return {
    id: DRAFT_STAGE_ID,
    name: 'Bot Aleatório (Draft)',
    subtitle: 'Draft Aleatório · 8 Cartas',
    mode: 'pve',
    difficultyLabel: 'Draft',
    rewardCoins: 0,
    rewardXp: 0,
    team: botDeck.map((c) => ({ cardId: c.id, stage: 1 })),
    description: 'Deck temporário de 8 cartas sorteado na hora.',
  };
}

export function createDraftSession(params?: {
  catalog?: readonly CardDefinition[];
  seed?: number;
}): DraftSessionState {
  const catalog = params?.catalog ?? INITIAL_CARDS;
  const seed =
    typeof params?.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(1, Math.floor(params.seed))
      : generateMatchSeed();

  const botRng = createSeededRng(hashSeedString(`amigodex:draft:${seed}:bot`));
  const botDeck = generateRandomBotDraftDeck({ catalog, rng: botRng });

  const round0Rng = createSeededRng(hashSeedString(`amigodex:draft:${seed}:round:0`));
  const currentOptions = generateDraftRoundOptions({
    catalog,
    pickedCards: [],
    roundIndex: 0,
    rng: round0Rng,
  });

  return {
    seed,
    roundIndex: 0,
    totalRounds: DRAFT_DECK_SIZE,
    pickedCards: [],
    currentOptions,
    botDeck,
    battlePreset: createDraftBattlePreset(botDeck),
  };
}

export function pickDraftCard(
  session: DraftSessionState,
  cardId: string,
  catalog: readonly CardDefinition[] = INITIAL_CARDS
): DraftSessionState {
  if (session.roundIndex >= session.totalRounds) return session;

  const pickedCard = session.currentOptions.find((card) => card.id === cardId);
  if (!pickedCard) return session;

  const existingCopies = session.pickedCards.filter(
    (card) => card.id === pickedCard.id
  ).length;
  if (existingCopies >= DRAFT_MAX_COPIES_PER_CARD) return session;

  const nextPicked = [...session.pickedCards, pickedCard];
  const nextRoundIndex = session.roundIndex + 1;

  if (nextRoundIndex >= session.totalRounds) {
    return {
      ...session,
      roundIndex: nextRoundIndex,
      pickedCards: nextPicked,
      currentOptions: [],
    };
  }

  const nextRng = createSeededRng(
    hashSeedString(`amigodex:draft:${session.seed}:round:${nextRoundIndex}`)
  );
  const nextOptions = generateDraftRoundOptions({
    catalog,
    pickedCards: nextPicked,
    roundIndex: nextRoundIndex,
    rng: nextRng,
  });

  return {
    ...session,
    roundIndex: nextRoundIndex,
    pickedCards: nextPicked,
    currentOptions: nextOptions,
  };
}

export function isDraftComplete(session: DraftSessionState): boolean {
  return (
    session.pickedCards.length >= session.totalRounds &&
    session.roundIndex >= session.totalRounds
  );
}

export function toDraftDeckEntries(
  cards: readonly CardDefinition[]
): DraftDeckEntry[] {
  return cards.map((card) => ({ card, stage: 1 }));
}
