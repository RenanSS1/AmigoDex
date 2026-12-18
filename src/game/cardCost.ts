export type PassiveTier = 'none' | 'light' | 'medium' | 'strong';

export const PASSIVE_WEIGHTS: Record<PassiveTier, number> = {
  none: 0,
  light: 0.75,
  medium: 1.5,
  strong: 2.5,
};

export const PASSIVE_TIER_LABELS: Record<PassiveTier, string> = {
  none: 'Nenhuma (+0)',
  light: 'Leve (+0.75)',
  medium: 'Média (+1.5)',
  strong: 'Forte (+2.5)',
};

/**
 * Fórmula padronizada de precificação de custo (1 a 6) estilo Hearthstone Pocket:
 * Custo = clamp(1, 6, round((atk * 1.0 + hp * 0.75 + passiveWeight) / 2.5))
 */
export function calculateCardCost(
  atk: number,
  hp: number,
  passiveTier: PassiveTier = 'none'
): number {
  const passiveWeight = PASSIVE_WEIGHTS[passiveTier] ?? 0;
  const raw = (atk * 1.0 + hp * 0.75 + passiveWeight) / 2.5;
  return Math.max(1, Math.min(6, Math.round(raw)));
}
