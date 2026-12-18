import type { PassiveTier } from './cardCost';

export type ElementType =
  | 'caos'
  | 'grind'
  | 'chill'
  | 'tanque'
  | 'hype'
  | 'mente'
  | 'sombra'
  | 'clerigo';

export type Rarity =
  | 'comum'
  | 'incomum'
  | 'rara'
  | 'epica'
  | 'mitica';

export type EvolutionStage = 1 | 2 | 3 | 4;

export interface Move {
  id: string;
  name: string;
  type: ElementType;
  description: string;
  healAmount?: number;
  critChanceBonus?: number;
  ignoreDefPct?: number;
  atkBuffPct?: number;
  defBuffPct?: number;
  enemyAtkDebuffPct?: number;
  enemyDefDebuffPct?: number;
  doubleDmgChance?: number;
  lowHpBonus?: boolean;
}

export interface CardDefinition {
  id: string;
  seasonId: string;
  characterSlug: string;
  name: string;
  subtitle: string;
  rarity: Rarity;
  isPromo: boolean;
  isTier1Base: boolean;
  primaryType: ElementType;
  secondaryType?: ElementType;
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  baseSpd: number;
  cost: number;
  passiveTier?: PassiveTier;
  hasTaunt?: boolean;
  hasShield?: boolean;
  hasCharge?: boolean;
  passiveName: string;
  passiveDesc: string;
  moves: Move[];
  imageUrl?: string;
  cropZoom?: boolean;
  artStyleKey: string;
  lore: string;
  activityRank?: string;
}

export interface UserCardState {
  cardId: string;
  copies: number;
  stage: EvolutionStage;
  serialNumber?: number;
  unlockedAt: string;
}

export interface PlayerProfile {
  id: string;
  displayName: string;
  avatarUrl?: string;
  level: number;
  xp: number;
  coins: number;
  winsPve: number;
  winsPvp: number;
  creatorChallengeCleared: boolean;
  isAdmin: boolean;
  lastDailyPackDate: string | null;
  lastWeeklyCoinPackAt: string | null;
  clearedPveIds: string[];
  packsOpenedCount: number;
  packsSinceRare: number;
  hasChosenStarter: boolean;
}

export type BattleMode = 'pve' | 'creator_challenge' | 'raid' | 'pvp';

export interface OpponentPreset {
  id: string;
  name: string;
  subtitle: string;
  mode: BattleMode;
  difficultyLabel: string;
  rewardCoins: number;
  rewardXp: number;
  team: {
    cardId: string;
    stage: EvolutionStage;
  }[];
  description: string;
}

export interface CombatantState {
  instanceId: string;
  card: CardDefinition;
  stage: EvolutionStage;
  maxHp: number;
  currentHp: number;
  atk: number;
  def: number;
  spd: number;
  shieldHp: number;
  atkBonusPct: number;
  defBonusPct: number;
  atkDebuffPct: number;
  defDebuffPct: number;
  adminGuardUsed: boolean;
  turnsActive: number;
  autoHuntStacks: number;
  confusedTurns: number;
}

export interface DamageResult {
  damage: number;
  healed: number;
  effectiveness: number;
  effectivenessLabel: 'super' | 'resistido' | 'neutro';
  isStab: boolean;
  isCrit: boolean;
  passiveTriggered?: string;
  blockedByAdminGuard?: boolean;
  shieldAbsorbed: number;
}

export interface PackPullItem {
  card: CardDefinition;
  isNew: boolean;
  previousCopies: number;
  newCopies: number;
  previousStage: EvolutionStage;
  newStage: EvolutionStage;
}
