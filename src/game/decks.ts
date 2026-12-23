import { INITIAL_CARDS } from './cards';
import type { CardDefinition, UserCardState } from './types';

export const MAX_DECK_SIZE = 8;
export const MAX_SAVED_DECKS = 5;

export interface SavedDeck {
  id: string;
  name: string;
  cardIds: string[];
  accessoryCardId?: string | null;
  updatedAt: string;
}

export function isAccessoryCard(card?: Pick<CardDefinition, 'cardKind'> | null): boolean {
  return card?.cardKind === 'acessorio';
}

export function isSingleCopyOnlyCard(
  card?: Pick<CardDefinition, 'rarity' | 'isPromo'> | null
): boolean {
  if (!card) return false;
  return card.rarity === 'mitica' || card.isPromo;
}

export function getMaxDeckCopiesForCard(
  card: Pick<CardDefinition, 'rarity' | 'isPromo'> | undefined,
  ownedCopies: number
): number {
  if (ownedCopies <= 0) return 0;
  const limit = isSingleCopyOnlyCard(card) ? 1 : 2;
  return Math.min(limit, ownedCopies);
}

export function sanitizeDeckIds(
  cardIds: string[],
  inventory: Record<string, UserCardState>,
  catalog: CardDefinition[] = INITIAL_CARDS
): string[] {
  const cardById = new Map<string, CardDefinition>();
  for (const c of catalog) {
    cardById.set(c.id, c);
  }

  const counts = new Map<string, number>();
  const validIds: string[] = [];

  for (const id of cardIds) {
    const ownedCopies = inventory[id]?.copies ?? 0;
    if (ownedCopies <= 0) continue;

    const card = cardById.get(id);
    if (card?.cardKind === 'acessorio') continue;

    const maxAllowed = getMaxDeckCopiesForCard(card, ownedCopies);
    const curr = counts.get(id) ?? 0;

    if (curr < maxAllowed && validIds.length < MAX_DECK_SIZE) {
      validIds.push(id);
      counts.set(id, curr + 1);
    }
  }

  return validIds;
}

export function sanitizeAccessoryId(
  accessoryCardId: string | null | undefined,
  inventory: Record<string, UserCardState>,
  catalog: CardDefinition[] = INITIAL_CARDS
): string | null {
  if (!accessoryCardId || typeof accessoryCardId !== 'string') return null;
  const ownedCopies = inventory[accessoryCardId]?.copies ?? 0;
  if (ownedCopies <= 0) return null;

  const card = catalog.find((c) => c.id === accessoryCardId);
  if (!card || card.cardKind !== 'acessorio') return null;

  return card.id;
}

export function isDeckBattleReady(cardIds: string[]): boolean {
  return cardIds.length === MAX_DECK_SIZE;
}

/**
 * Seleciona o deck ativo de forma consistente entre repositório, Álbum e Arena.
 * Se `activeDeckId` for nulo/vazio ou não existir em `savedDecks`, faz fallback
 * automático para o primeiro deck completo (8 cartas) e, se nenhum estiver
 * completo, para o primeiro deck salvo.
 */
export function resolveActiveDeck(
  savedDecks: SavedDeck[],
  activeDeckId: string | null | undefined
): SavedDeck | null {
  if (savedDecks.length === 0) return null;
  if (activeDeckId) {
    const exactMatch = savedDecks.find((deck) => deck.id === activeDeckId);
    if (exactMatch) return exactMatch;
  }
  return savedDecks.find((deck) => isDeckBattleReady(deck.cardIds)) ?? savedDecks[0];
}

export interface ManaCurveBucket {
  cost: number;
  label: string;
  count: number;
}

export function computeManaCurve(
  cardIds: string[],
  catalog: CardDefinition[] = INITIAL_CARDS
): ManaCurveBucket[] {
  const cardById = new Map<string, CardDefinition>();
  for (const c of catalog) {
    cardById.set(c.id, c);
  }

  const counts = [0, 0, 0, 0, 0, 0];
  for (const id of cardIds) {
    const card = cardById.get(id);
    if (!card) continue;
    const bucketIdx = Math.max(0, Math.min(5, Math.round(card.cost) - 1));
    counts[bucketIdx] += 1;
  }

  return counts.map((count, idx) => ({
    cost: idx + 1,
    label: idx === 5 ? '6+' : String(idx + 1),
    count,
  }));
}

export interface GroupedDeckEntry {
  card: CardDefinition;
  count: number;
  maxAllowed: number;
}

export function groupDeckEntries(
  cardIds: string[],
  catalog: CardDefinition[],
  inventory: Record<string, UserCardState>
): GroupedDeckEntry[] {
  const cardById = new Map<string, CardDefinition>();
  for (const c of catalog) {
    cardById.set(c.id, c);
  }

  const counts = new Map<string, number>();
  for (const id of cardIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const entries: GroupedDeckEntry[] = [];
  for (const [id, count] of counts.entries()) {
    const card = cardById.get(id);
    if (!card) continue;
    const owned = inventory[id]?.copies ?? 0;
    entries.push({
      card,
      count,
      maxAllowed: getMaxDeckCopiesForCard(card, owned),
    });
  }

  return entries.sort((a, b) => {
    if (a.card.cost !== b.card.cost) return a.card.cost - b.card.cost;
    return a.card.name.localeCompare(b.card.name, 'pt-BR');
  });
}

export function getDeckCoverCard(
  cardIds: string[],
  catalog: CardDefinition[]
): CardDefinition | undefined {
  for (const id of cardIds) {
    const found = catalog.find((c) => c.id === id);
    if (found) return found;
  }
  return catalog[0];
}

export function getDefaultNewDeckName(existingDecks: SavedDeck[]): string {
  const used = new Set(existingDecks.map((d) => d.name.trim().toLowerCase()));
  for (let i = 1; i <= 12; i += 1) {
    const candidate = `Deck ${i}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `Deck ${existingDecks.length + 1}`;
}
