import type { CardDefinition, CombatantState, DamageResult, ElementType } from './types';

export interface ElementMeta {
  id: ElementType;
  label: string;
  accentHex: string;
  glowRgba: string;
  bgTint: string;
  borderTint: string;
  concept: string;
}

export const ELEMENT_LIST: ElementType[] = [
  'caos',
  'grind',
  'chill',
  'tanque',
  'hype',
  'mente',
  'sombra',
  'clerigo',
];

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  caos: {
    id: 'caos',
    label: 'Caos',
    accentHex: '#EF4444',
    glowRgba: 'rgba(239, 68, 68, 0.38)',
    bgTint: 'rgba(239, 68, 68, 0.14)',
    borderTint: 'rgba(239, 68, 68, 0.5)',
    concept: 'Rage, tilt, explosão e treta instantânea',
  },
  grind: {
    id: 'grind',
    label: 'Grind',
    accentHex: '#22C55E',
    glowRgba: 'rgba(34, 197, 94, 0.35)',
    bgTint: 'rgba(34, 197, 94, 0.14)',
    borderTint: 'rgba(34, 197, 94, 0.5)',
    concept: 'Farm, academia, código e consistência',
  },
  chill: {
    id: 'chill',
    label: 'Chill',
    accentHex: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.38)',
    bgTint: 'rgba(56, 189, 248, 0.14)',
    borderTint: 'rgba(56, 189, 248, 0.5)',
    concept: 'Apaziguador, calmo, rolê e resenha',
  },
  tanque: {
    id: 'tanque',
    label: 'Tanque',
    accentHex: '#D97706',
    glowRgba: 'rgba(217, 119, 6, 0.36)',
    bgTint: 'rgba(217, 119, 6, 0.14)',
    borderTint: 'rgba(217, 119, 6, 0.5)',
    concept: 'Resistência, teimosia, shape e defesa',
  },
  hype: {
    id: 'hype',
    label: 'Hype',
    accentHex: '#FACC15',
    glowRgba: 'rgba(250, 204, 21, 0.38)',
    bgTint: 'rgba(250, 204, 21, 0.14)',
    borderTint: 'rgba(250, 204, 21, 0.5)',
    concept: 'Agitação, meme rápido e energia alta',
  },
  mente: {
    id: 'mente',
    label: 'Mente',
    accentHex: '#EC4899',
    glowRgba: 'rgba(236, 72, 153, 0.36)',
    bgTint: 'rgba(236, 72, 153, 0.14)',
    borderTint: 'rgba(236, 72, 153, 0.5)',
    concept: 'Debate, análise, finanças e leitura de jogo',
  },
  sombra: {
    id: 'sombra',
    label: 'Sombra',
    accentHex: '#A855F7',
    glowRgba: 'rgba(168, 85, 247, 0.40)',
    bgTint: 'rgba(168, 85, 247, 0.15)',
    borderTint: 'rgba(168, 85, 247, 0.52)',
    concept: 'Ironia, sarcasmo, banimento e trollagem',
  },
  clerigo: {
    id: 'clerigo',
    label: 'Clérigo',
    accentHex: '#FDE68A',
    glowRgba: 'rgba(253, 230, 138, 0.38)',
    bgTint: 'rgba(253, 230, 138, 0.14)',
    borderTint: 'rgba(253, 230, 138, 0.52)',
    concept: 'Moral, RNG abençoado, amizade e buff',
  },
};

/**
 * Matriz Oficial (01_SISTEMA_ELEMENTAL_7384f243.md)
 * Cada tipo tem exatamente 2 vantagens (1.5x) e 2 fraquezas (0.75x).
 */
export const EFFECTIVENESS_MATRIX: Record<ElementType, Record<ElementType, number>> = {
  caos: {
    caos: 1.0,
    grind: 1.5,
    chill: 0.75,
    tanque: 1.0,
    hype: 1.0,
    mente: 1.5,
    sombra: 1.0,
    clerigo: 0.75,
  },
  grind: {
    caos: 0.75,
    grind: 1.0,
    chill: 1.5,
    tanque: 1.5,
    hype: 1.0,
    mente: 0.75,
    sombra: 1.0,
    clerigo: 1.0,
  },
  chill: {
    caos: 1.5,
    grind: 0.75,
    chill: 1.0,
    tanque: 1.5,
    hype: 0.75,
    mente: 1.0,
    sombra: 1.0,
    clerigo: 1.0,
  },
  tanque: {
    caos: 1.0,
    grind: 0.75,
    chill: 0.75,
    tanque: 1.0,
    hype: 1.5,
    mente: 1.0,
    sombra: 1.0,
    clerigo: 1.5,
  },
  hype: {
    caos: 1.0,
    grind: 1.0,
    chill: 1.5,
    tanque: 0.75,
    hype: 1.0,
    mente: 0.75,
    sombra: 1.5,
    clerigo: 1.0,
  },
  mente: {
    caos: 0.75,
    grind: 1.5,
    chill: 1.0,
    tanque: 1.0,
    hype: 1.5,
    mente: 1.0,
    sombra: 0.75,
    clerigo: 1.0,
  },
  sombra: {
    caos: 1.0,
    grind: 1.0,
    chill: 1.0,
    tanque: 1.0,
    hype: 0.75,
    mente: 1.5,
    sombra: 1.0,
    clerigo: 1.5,
  },
  clerigo: {
    caos: 1.5,
    grind: 1.0,
    chill: 1.0,
    tanque: 0.75,
    hype: 1.0,
    mente: 1.0,
    sombra: 1.5,
    clerigo: 1.0,
  },
};

export function getSingleEffectiveness(moveType: ElementType, defenderType: ElementType): number {
  return EFFECTIVENESS_MATRIX[moveType][defenderType];
}

export function getDualTypeEffectiveness(
  moveType: ElementType,
  primaryType: ElementType,
  secondaryType?: ElementType
): { multiplier: number; label: 'super' | 'resistido' | 'neutro' } {
  const m1 = getSingleEffectiveness(moveType, primaryType);
  const m2 = secondaryType ? getSingleEffectiveness(moveType, secondaryType) : 1.0;
  const raw = m1 * m2;

  // Regra oficial:
  // - Neutro cruzado: 1.5 * 0.75 = 1.125 -> trata como 1.0x
  // - Limite máximo (cap): 2.0x (1.5 * 1.5 = 2.25 -> 2.0)
  // - Limite mínimo (piso): 0.5x (0.75 * 0.75 = 0.5625 -> 0.5)
  let multiplier = raw;
  if (Math.abs(raw - 1.125) < 0.001) {
    multiplier = 1.0;
  } else if (raw >= 2.2) {
    multiplier = 2.0;
  } else if (raw < 0.6) {
    multiplier = 0.5;
  }

  const label = multiplier > 1.05 ? 'super' : multiplier < 0.95 ? 'resistido' : 'neutro';
  return { multiplier, label };
}

export function hasStab(moveType: ElementType, card: Pick<CardDefinition, 'primaryType' | 'secondaryType'>): boolean {
  return card.primaryType === moveType || card.secondaryType === moveType;
}

export interface AttackCalculationOptions {
  rng?: () => number;
  ignorePassiveRandom?: boolean;
}

export function calculateAttackDamage(
  attacker: CombatantState,
  defender: CombatantState,
  moveIndex: number,
  options: AttackCalculationOptions = {}
): DamageResult {
  const move = attacker.card.moves[moveIndex] ?? attacker.card.moves[0];
  const rng = options.rng ?? Math.random;

  // Check Yago's passive: Autoridade de Admin (once per battle below 30% HP)
  if (
    defender.card.characterSlug === 'yago' &&
    !defender.adminGuardUsed &&
    defender.currentHp / defender.maxHp < 0.3
  ) {
    return {
      damage: 0,
      healed: move.healAmount ?? 0,
      effectiveness: 1.0,
      effectivenessLabel: 'neutro',
      isStab: hasStab(move.type, attacker.card),
      isCrit: false,
      passiveTriggered: 'Autoridade de Admin: Ataque anulado ("Removido do grupo")!',
      blockedByAdminGuard: true,
      shieldAbsorbed: 0,
    };
  }

  const { multiplier: effectiveness, label: effectivenessLabel } = getDualTypeEffectiveness(
    move.type,
    defender.card.primaryType,
    defender.card.secondaryType
  );

  const isStab = hasStab(move.type, attacker.card);
  const stabMult = isStab ? 1.15 : 1.0;

  let atkEffective = attacker.atk * (1 + attacker.atkBonusPct - attacker.atkDebuffPct);
  let defEffective = defender.def * (1 + defender.defBonusPct - defender.defDebuffPct);

  // Victor passive: Baleia de Ragnarok (+15% ATK while HP > 50%)
  let passiveTriggered: string | undefined;
  if (attacker.card.characterSlug === 'victor' && attacker.currentHp / attacker.maxHp > 0.5) {
    atkEffective *= 1.15;
    passiveTriggered = 'Baleia de Ragnarok (+15% ATQ)';
  }

  // Juka passive: Jukas Mentality (+12% pressure vs Grind/Tanque)
  if (
    attacker.card.characterSlug === 'juka' &&
    (defender.card.primaryType === 'grind' ||
      defender.card.secondaryType === 'grind' ||
      defender.card.primaryType === 'tanque' ||
      defender.card.secondaryType === 'tanque')
  ) {
    atkEffective *= 1.12;
    passiveTriggered = 'Jukas Mentality (+12% vs Grind/Tanque)';
  }

  // Ignore DEF from move
  if (move.ignoreDefPct) {
    defEffective *= 1 - move.ignoreDefPct;
  }

  defEffective = Math.max(18, defEffective);

  // Crit check
  const baseCritChance = 0.08 + (move.critChanceBonus ?? 0);
  let isCrit = !options.ignorePassiveRandom && rng() < baseCritChance;

  // MatheuX passive: RNG Boostado da Alt (25% chance Shiny +30% dmg)
  let shinyBonus = 1.0;
  if (attacker.card.characterSlug === 'matheux' && !options.ignorePassiveRandom && rng() < 0.25) {
    shinyBonus = 1.3;
    isCrit = true;
    passiveTriggered = 'RNG Boostado da Alt: Golpe Shiny (+30%)!';
  }

  // Pinto Truco double dmg chance
  let doubleMult = 1.0;
  if (move.doubleDmgChance && !options.ignorePassiveRandom && rng() < move.doubleDmgChance) {
    doubleMult = 2.0;
    passiveTriggered = 'Blefe do Truco: Dano Dobrado!';
  }

  // Pinto low HP vengeance bonus
  let lowHpMult = 1.0;
  if (move.lowHpBonus && attacker.currentHp / attacker.maxHp < 0.4) {
    lowHpMult = 1.35;
  }

  const critMult = isCrit && shinyBonus === 1.0 ? 1.35 : 1.0;
  // Cálculo provisório baseado apenas no Ataque da carta atacante × multiplicador elemental
  let rawDamage =
    atkEffective *
    0.36 *
    effectiveness *
    stabMult *
    critMult *
    shinyBonus *
    doubleMult *
    lowHpMult;

  // Davisão passive: Teste da Garrafinha (-15% dmg from Caos/Hype)
  if (
    defender.card.characterSlug === 'davisao' &&
    (move.type === 'caos' || move.type === 'hype')
  ) {
    rawDamage *= 0.85;
    passiveTriggered = passiveTriggered ?? 'Teste da Garrafinha (-15% dano Caos/Hype)';
  }

  let finalDamage = Math.max(4, Math.round(rawDamage));
  let shieldAbsorbed = 0;

  if (defender.shieldHp > 0) {
    shieldAbsorbed = Math.min(defender.shieldHp, finalDamage);
    finalDamage = Math.max(0, finalDamage - shieldAbsorbed);
    passiveTriggered = passiveTriggered ?? `Escudo absorveu ${shieldAbsorbed} de dano!`;
  }

  const healed = move.healAmount ?? 0;

  return {
    damage: finalDamage,
    healed,
    effectiveness,
    effectivenessLabel,
    isStab,
    isCrit,
    passiveTriggered,
    shieldAbsorbed,
  };
}
