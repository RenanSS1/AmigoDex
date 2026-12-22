import { INITIAL_CARDS } from './cards';
import {
  MAX_DECK_SIZE,
  getMaxDeckCopiesForCard,
  isDeckBattleReady,
  type SavedDeck,
} from './decks';
import type { CardDefinition, UserCardState } from './types';

export function getStarterEligibleCards(
  catalog: CardDefinition[] = INITIAL_CARDS
): CardDefinition[] {
  const seenSlugs = new Set<string>();
  const eligible: CardDefinition[] = [];

  for (const card of catalog) {
    if (
      card.cardKind === 'acessorio' ||
      !card.isTier1Base ||
      card.isPromo ||
      card.rarity === 'mitica'
    ) {
      continue;
    }
    if (seenSlugs.has(card.characterSlug)) {
      continue;
    }
    seenSlugs.add(card.characterSlug);
    eligible.push(card);
  }

  return eligible;
}

export function getUsableDeckCardCount(
  catalog: CardDefinition[],
  inventory: Record<string, UserCardState>
): number {
  let total = 0;
  for (const card of catalog) {
    if (card.cardKind === 'acessorio') continue;
    const owned = inventory[card.id]?.copies ?? 0;
    if (owned > 0) {
      total += getMaxDeckCopiesForCard(card, owned);
    }
  }
  return total;
}

export function hasCompleteSavedDeck(savedDecks: SavedDeck[]): boolean {
  return savedDecks.some((deck) => isDeckBattleReady(deck.cardIds));
}

export type DeckReadinessGuidance =
  | { status: 'ready' }
  | { status: 'need_cards'; cardCount: number; targetCount: number }
  | { status: 'need_deck'; cardCount: number; targetCount: number };

export function getDeckReadinessGuidance(
  catalog: CardDefinition[],
  inventory: Record<string, UserCardState>,
  savedDecks: SavedDeck[]
): DeckReadinessGuidance {
  if (hasCompleteSavedDeck(savedDecks)) {
    return { status: 'ready' };
  }

  const cardCount = getUsableDeckCardCount(catalog, inventory);
  if (cardCount < MAX_DECK_SIZE) {
    return {
      status: 'need_cards',
      cardCount,
      targetCount: MAX_DECK_SIZE,
    };
  }

  return {
    status: 'need_deck',
    cardCount,
    targetCount: MAX_DECK_SIZE,
  };
}
