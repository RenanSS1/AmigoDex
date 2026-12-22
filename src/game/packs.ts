import { AMIZADE_CARD_ID } from './cards';
import { getMaxEligibleStage } from './evolution';
import type { CardDefinition, PackPullItem, Rarity, UserCardState } from './types';

export const RARITY_WEIGHTS: Record<Rarity, number> = {
  comum: 45,
  incomum: 28,
  rara: 18,
  epica: 9,
  mitica: 0,
};

export function getPackEligiblePool(catalog: CardDefinition[]): CardDefinition[] {
  // Regra crítica: cartas promo, míticas exclusivas e pityOnly NUNCA caem no sorteio aleatório!
  return catalog.filter((card) => !card.isPromo && card.rarity !== 'mitica' && !card.pityOnly);
}

function pickWeightedCard(
  pool: CardDefinition[],
  allowedRarities: Rarity[],
  rng: () => number
): CardDefinition {
  const candidates = pool.filter((c) => allowedRarities.includes(c.rarity));
  const comumFallback = candidates.length === 0 ? pool.filter((c) => c.rarity === 'comum') : [];
  const fallbackPool =
    candidates.length > 0 ? candidates : comumFallback.length > 0 ? comumFallback : pool;

  const totalWeight = fallbackPool.reduce((sum, card) => sum + (RARITY_WEIGHTS[card.rarity] ?? 10), 0);
  if (totalWeight <= 0) {
    return fallbackPool[Math.floor(rng() * fallbackPool.length) % fallbackPool.length];
  }
  let roll = rng() * totalWeight;

  for (const card of fallbackPool) {
    roll -= RARITY_WEIGHTS[card.rarity] ?? 10;
    if (roll <= 0) {
      return card;
    }
  }
  return fallbackPool[fallbackPool.length - 1];
}

export function generateBoosterPack(
  catalog: CardDefinition[],
  currentInventory: Record<string, UserCardState>,
  packsSinceRare: number,
  rng: () => number = Math.random
): {
  pulls: PackPullItem[];
  pulledRareOrHigher: boolean;
} {
  const pool = getPackEligiblePool(catalog);
  if (pool.length === 0) {
    return { pulls: [], pulledRareOrHigher: false };
  }

  const chosen: CardDefinition[] = [];
  const mustGuaranteeRare = packsSinceRare >= 4; // 5º pacote sem Rara+ garante Rara+

  // Slot 1: Comum, Incomum ou Rara
  chosen.push(pickWeightedCard(pool, ['comum', 'incomum', 'rara'], rng));
  // Slot 2: Qualquer raridade elegível (não-promo / não-mítica)
  chosen.push(pickWeightedCard(pool, ['comum', 'incomum', 'rara', 'epica'], rng));
  // Slot 3: Garantia mínima Incomum+
  chosen.push(pickWeightedCard(pool, ['incomum', 'rara', 'epica'], rng));
  // Slot 4: Slot nobre (ou Pity garantido Rara+; 1x por conta entrega Amizade)
  const ownsAmizade = (currentInventory[AMIZADE_CARD_ID]?.copies ?? 0) > 0;
  const amizadeCard = catalog.find((c) => c.id === AMIZADE_CARD_ID);
  if (mustGuaranteeRare && !ownsAmizade && amizadeCard) {
    chosen.push(amizadeCard);
  } else {
    chosen.push(
      pickWeightedCard(
        pool,
        mustGuaranteeRare ? ['rara', 'epica'] : ['incomum', 'rara', 'epica'],
        rng
      )
    );
  }

  const runningCounts: Record<string, number> = {};
  const runningStages: Record<string, 1 | 2 | 3 | 4> = {};

  const pulls: PackPullItem[] = chosen.map((card) => {
    const existing = currentInventory[card.id];
    const prevCopies = runningCounts[card.id] ?? existing?.copies ?? 0;
    const prevStage = runningStages[card.id] ?? existing?.stage ?? 1;
    const newCopies = prevCopies + 1;
    const newStage = getMaxEligibleStage(newCopies);

    runningCounts[card.id] = newCopies;
    runningStages[card.id] = newStage;

    return {
      card,
      isNew: prevCopies === 0,
      previousCopies: prevCopies,
      newCopies,
      previousStage: prevStage,
      newStage,
    };
  });

  const pulledRareOrHigher = chosen.some(
    (c) => c.rarity === 'rara' || c.rarity === 'epica' || c.rarity === 'mitica'
  );

  return { pulls, pulledRareOrHigher };
}
