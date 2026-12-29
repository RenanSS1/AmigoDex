import type { PassiveTier } from './cardCost';

export type ElementType = 'tanque' | 'fisico' | 'suporte' | 'magia';

export type Rarity =
  | 'comum'
  | 'incomum'
  | 'rara'
  | 'epica'
  | 'mitica';

export type EvolutionStage = 1 | 2 | 3 | 4;

export type CardKind = 'miniao' | 'acessorio';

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
  cardKind?: CardKind;
  isPromo: boolean;
  pityOnly?: boolean;
  isTier1Base: boolean;
  primaryType: ElementType;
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
  moves?: Move[];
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
  bestTowerFloor?: number;
  creatorChallengeCleared: boolean;
  isAdmin: boolean;
  isTestAccount: boolean;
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

export interface PackPullItem {
  card: CardDefinition;
  isNew: boolean;
  previousCopies: number;
  newCopies: number;
  previousStage: EvolutionStage;
  newStage: EvolutionStage;
}
