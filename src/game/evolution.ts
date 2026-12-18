import type { CardDefinition, EvolutionStage } from './types';

export const EVOLUTION_THRESHOLDS: Record<EvolutionStage, number> = {
  1: 1,
  2: 3,
  3: 7,
  4: 12,
};

export const EVOLUTION_LABELS: Record<EvolutionStage, string> = {
  1: 'Nível 1 · Base',
  2: 'Nível 2 · Aprimorada',
  3: 'Nível 3 · Veterana',
  4: 'Nível 4 · Máximo',
};

// Evolução é 100% cosmética: não altera Custo, Ataque, Vida ou Passiva.
export const EVOLUTION_STAT_MULTIPLIERS: Record<EvolutionStage, number> = {
  1: 1.0,
  2: 1.0,
  3: 1.0,
  4: 1.0,
};

export function getMaxEligibleStage(copies: number): EvolutionStage {
  if (copies >= EVOLUTION_THRESHOLDS[4]) return 4;
  if (copies >= EVOLUTION_THRESHOLDS[3]) return 3;
  if (copies >= EVOLUTION_THRESHOLDS[2]) return 2;
  return 1;
}

export function getNextStageInfo(currentStage: EvolutionStage, copies: number): {
  nextStage: EvolutionStage | null;
  requiredCopies: number | null;
  remainingCopies: number;
  canEvolveNow: boolean;
  progressPct: number;
} {
  if (currentStage >= 4) {
    return {
      nextStage: null,
      requiredCopies: null,
      remainingCopies: 0,
      canEvolveNow: false,
      progressPct: 100,
    };
  }

  const nextStage = (currentStage + 1) as EvolutionStage;
  const requiredCopies = EVOLUTION_THRESHOLDS[nextStage];
  const prevThreshold = EVOLUTION_THRESHOLDS[currentStage];
  const remainingCopies = Math.max(0, requiredCopies - copies);
  const canEvolveNow = copies >= requiredCopies;
  const span = Math.max(1, requiredCopies - prevThreshold);
  const progressPct = Math.min(100, Math.max(0, Math.round(((copies - prevThreshold) / span) * 100)));

  return {
    nextStage,
    requiredCopies,
    remainingCopies,
    canEvolveNow,
    progressPct,
  };
}

export function getScaledStats(
  card: Pick<CardDefinition, 'baseHp' | 'baseAtk' | 'baseDef' | 'baseSpd'>,
  stage: EvolutionStage
): { hp: number; atk: number; def: number; spd: number } {
  const mult = EVOLUTION_STAT_MULTIPLIERS[stage];
  return {
    hp: Math.round(card.baseHp * mult),
    atk: Math.round(card.baseAtk * mult),
    def: Math.round(card.baseDef * mult),
    spd: Math.round(card.baseSpd * (1 + (mult - 1) * 0.65)),
  };
}

export function toCompactAttack(atk: number): number {
  if (atk <= 12) {
    return Math.max(1, Math.min(6, Math.round(atk)));
  }
  return Math.max(1, Math.min(6, Math.round((atk - 55) / 8)));
}

export function toCompactHealth(hp: number): number {
  if (hp <= 15) {
    return Math.max(1, Math.min(7, Math.round(hp)));
  }
  return Math.max(1, Math.min(7, Math.round((hp - 60) / 10)));
}
