import { ELEMENT_LIST, SYNERGY_THRESHOLD } from './elements';
import { getScaledStats, toCompactAttack, toCompactHealth } from './evolution';
import {
  aggregateTowerBuffs,
  getTowerFloorEncounter,
  resolveCanonicalTowerBuff,
  type TowerBuff,
  type TowerEnemyScaling,
  type TowerFloorEncounter,
  type TowerRunState,
} from './towerMode';
import { getWeeklyMutatorRules, type WeeklyMutatorId } from './weeklyMutator';
import type { CardDefinition, CardKind, ElementType, EvolutionStage, OpponentPreset } from './types';

export type { TowerBuff, TowerEnemyScaling, TowerFloorEncounter, WeeklyMutatorId };

export type BattleSide = 'player' | 'enemy';

export type ArenaEndReason = 'hp_zero' | 'no_cards' | 'concede';

export const POWER_CRYSTAL_CARD_ID = 'power_crystal_coin';
export const MAX_BOARD_SIZE = 4;
export const MAX_HAND_SIZE = 7;
export const MAX_MANA = 10;
export const STARTING_HERO_HP = 20;

export interface DeckCardEntry {
  card: CardDefinition;
  stage: EvolutionStage;
}

export interface HandCard {
  uid: string;
  isCoin: boolean;
  cardKind: CardKind;
  cost: number;
  card?: CardDefinition;
  stage: EvolutionStage;
  name: string;
  attack: number;
  hp: number;
  taunt: boolean;
  shield: boolean;
  charge: boolean;
  primaryType: ElementType;
  passiveName: string;
  passiveDesc: string;
}

export interface BoardMinion {
  uid: string;
  card: CardDefinition;
  stage: EvolutionStage;
  name: string;
  cost: number;
  attack: number;
  hp: number;
  maxHp: number;
  shield: boolean;
  taunt: boolean;
  charge: boolean;
  sleeping: boolean;
  hasAttackedThisTurn: boolean;
  primaryType: ElementType;
  passiveName: string;
  passiveDesc: string;
  adminGuardUsed: boolean;
  hitsTaken?: number;
  autoHuntStacks: number;
  tankSynergyUsedThisTurn?: boolean;
  appliedAccessories?: string[];
  appliedAccessorySynergy?: boolean;
}

export interface PlayerSideState {
  heroHp: number;
  maxHeroHp: number;
  mana: number;
  maxMana: number;
  adminGuardUsed: boolean;
  deck: HandCard[];
  hand: HandCard[];
  board: BoardMinion[];
  activeSynergies: ElementType[];
}

export type ArenaEventKind =
  | 'passive'
  | 'synergy'
  | 'attack'
  | 'shield'
  | 'shield_break'
  | 'death'
  | 'keyword'
  | 'mana'
  | 'accessory';

export interface ArenaEvent {
  id: number;
  targetUid: string;
  side: BattleSide;
  text: string;
  tone: 'buff' | 'heal' | 'damage' | 'synergy' | 'shield';
  sourceUid?: string;
  kind?: ArenaEventKind;
  badge?: string;
  shieldBroken?: boolean;
  killed?: boolean;
}

export interface ArenaMatchState {
  turnNumber: number;
  activeSide: BattleSide;
  firstSide: BattleSide;
  player: PlayerSideState;
  enemy: PlayerSideState;
  winner: BattleSide | null;
  endReason?: ArenaEndReason | null;
  mutator?: WeeklyMutatorId;
  towerBuffs?: TowerBuff[];
  log: string[];
  recentEvents: ArenaEvent[];
  nextUid: number;
}

export type AttackTarget =
  | { type: 'hero' }
  | { type: 'minion'; uid: string };

export type AiAction =
  | { type: 'play_card'; handUid: string }
  | { type: 'attack'; attackerUid: string; target: AttackTarget }
  | { type: 'end_turn' };

export function isCardTaunt(card: Pick<CardDefinition, 'hasTaunt' | 'primaryType'>): boolean {
  return Boolean(card.hasTaunt || card.primaryType === 'tanque');
}

export function isCardShield(card: Pick<CardDefinition, 'hasShield'>): boolean {
  return Boolean(card.hasShield);
}

export function isCardCharge(card: Pick<CardDefinition, 'hasCharge'>): boolean {
  return Boolean(card.hasCharge);
}

export function hasCardType(
  card: Pick<CardDefinition, 'primaryType'>,
  type: ElementType
): boolean {
  return card.primaryType === type;
}

export function getBoardTypeCounts(
  board: readonly Pick<BoardMinion, 'primaryType'>[]
): Record<ElementType, number> {
  const counts: Record<ElementType, number> = {
    tanque: 0,
    fisico: 0,
    suporte: 0,
    magia: 0,
  };
  for (const minion of board) {
    counts[minion.primaryType] = (counts[minion.primaryType] ?? 0) + 1;
  }
  return counts;
}

export function getActiveSynergies(
  board: readonly Pick<BoardMinion, 'primaryType'>[]
): ElementType[] {
  const counts = getBoardTypeCounts(board);
  return ELEMENT_LIST.filter((type) => counts[type] >= SYNERGY_THRESHOLD);
}

export function hasSynergy(
  board: readonly Pick<BoardMinion, 'primaryType'>[],
  type: ElementType
): boolean {
  let count = 0;
  for (const minion of board) {
    if (minion.primaryType === type) {
      count += 1;
      if (count >= SYNERGY_THRESHOLD) return true;
    }
  }
  return false;
}

function withSyncedSynergies(sideState: PlayerSideState): PlayerSideState {
  return {
    ...sideState,
    activeSynergies: getActiveSynergies(sideState.board),
  };
}

/**
 * Ataque efetivo dinâmico na mesa (inclui bônus condicionais como Victor: +1 ATQ com HP > metade,
 * e Sinergia 2+ Físico: +1 ATQ ao atacar).
 */
export function getPassiveAtkBonus(minion: Pick<BoardMinion, 'card' | 'hp' | 'maxHp'>): number {
  if (minion.card.characterSlug === 'victor' && minion.hp > minion.maxHp / 2) {
    return 1;
  }
  return 0;
}

export function getSynergyAtkBonus(
  minion: Pick<BoardMinion, 'primaryType'>,
  board?: readonly Pick<BoardMinion, 'primaryType'>[],
  isAttacking: boolean = false
): number {
  if (isAttacking && minion.primaryType === 'fisico' && board && hasSynergy(board, 'fisico')) {
    return 1;
  }
  return 0;
}

export function getEffectiveAttack(
  minion: Pick<BoardMinion, 'card' | 'attack' | 'hp' | 'maxHp' | 'primaryType'>,
  options?: {
    board?: readonly Pick<BoardMinion, 'primaryType'>[];
    isAttacking?: boolean;
  }
): number {
  return (
    minion.attack +
    getPassiveAtkBonus(minion) +
    getSynergyAtkBonus(minion, options?.board, Boolean(options?.isAttacking))
  );
}

function findMostWoundedAllyIndex(
  board: readonly BoardMinion[],
  predicate?: (ally: BoardMinion) => boolean
): number {
  let bestIdx = -1;
  let lowestHpRatio = 1;
  board.forEach((ally, idx) => {
    if (predicate && !predicate(ally)) return;
    if (ally.hp < ally.maxHp) {
      const ratio = ally.hp / ally.maxHp;
      if (bestIdx === -1 || ratio < lowestHpRatio) {
        lowestHpRatio = ratio;
        bestIdx = idx;
      }
    }
  });
  return bestIdx;
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function isHandCardAccessory(
  card: Pick<HandCard, 'cardKind' | 'card'>
): boolean {
  return card.cardKind === 'acessorio' || card.card?.cardKind === 'acessorio';
}

export function canPlayHandCard(
  sideState: Pick<PlayerSideState, 'mana' | 'board'>,
  handCard: HandCard
): boolean {
  if (sideState.mana < handCard.cost) return false;
  if (handCard.isCoin) return true;
  if (isHandCardAccessory(handCard)) {
    return Boolean(handCard.card) && sideState.board.length >= 1;
  }
  return Boolean(handCard.card) && sideState.board.length < MAX_BOARD_SIZE;
}

export function getCardBaseCompactStats(
  card: Pick<CardDefinition, 'cardKind' | 'baseHp' | 'baseAtk' | 'baseDef' | 'baseSpd'>,
  stage: EvolutionStage
): { attack: number; hp: number } {
  if ((card.cardKind ?? 'miniao') === 'acessorio') {
    return { attack: 0, hp: 0 };
  }
  const scaled = getScaledStats(card, stage);
  return {
    attack: toCompactAttack(scaled.atk),
    hp: toCompactHealth(scaled.hp),
  };
}

function makeHandCard(
  entry: DeckCardEntry,
  uid: string,
  statBonus?: { atk: number; hp: number }
): HandCard {
  const cardKind: CardKind = entry.card.cardKind ?? 'miniao';
  const isAccessory = cardKind === 'acessorio';
  const baseStats = getCardBaseCompactStats(entry.card, entry.stage);
  const bonusAtk = isAccessory ? 0 : statBonus?.atk ?? 0;
  const bonusHp = isAccessory ? 0 : statBonus?.hp ?? 0;
  return {
    uid,
    isCoin: false,
    cardKind,
    cost: entry.card.cost,
    card: entry.card,
    stage: entry.stage,
    name: entry.card.name,
    attack: isAccessory ? 0 : baseStats.attack + bonusAtk,
    hp: isAccessory ? 0 : baseStats.hp + bonusHp,
    taunt: isAccessory ? false : isCardTaunt(entry.card),
    shield: isAccessory ? false : isCardShield(entry.card),
    charge: isAccessory ? false : isCardCharge(entry.card),
    primaryType: entry.card.primaryType,
    passiveName: entry.card.passiveName,
    passiveDesc: entry.card.passiveDesc,
  };
}

export function makePowerCrystalCard(uid: string): HandCard {
  return {
    uid,
    isCoin: true,
    cardKind: 'miniao',
    cost: 0,
    stage: 1,
    name: 'Cristal de Poder',
    attack: 0,
    hp: 0,
    taunt: false,
    shield: false,
    charge: false,
    primaryType: 'magia',
    passiveName: 'Cristal de Poder',
    passiveDesc: 'Concede +1 de Poder somente neste turno.',
  };
}

function pushEvent(
  events: ArenaEvent[],
  nextId: number,
  event: Omit<ArenaEvent, 'id'>
): { events: ArenaEvent[]; nextId: number } {
  return {
    events: [...events.slice(-12), { ...event, id: nextId }],
    nextId: nextId + 1,
  };
}

export function createArenaMatch(params: {
  playerCards: DeckCardEntry[];
  enemyCards: DeckCardEntry[];
  playerAccessory?: DeckCardEntry | null;
  enemyAccessory?: DeckCardEntry | null;
  playerGoesFirst?: boolean;
  mutator?: WeeklyMutatorId;
  towerBuffs?: readonly TowerBuff[];
  towerEnemyScaling?: TowerEnemyScaling;
  playerHeroHp?: number;
  rng?: () => number;
}): ArenaMatchState {
  const rng = params.rng ?? Math.random;
  const mutatorRules = getWeeklyMutatorRules(params.mutator);
  const startingHp = mutatorRules.startingHeroHp;
  const firstMana = Math.min(MAX_MANA, 1 + mutatorRules.extraStartingMana);
  const secondMana = Math.min(MAX_MANA, mutatorRules.extraStartingMana);
  const normalizedTowerBuffs =
    params.towerBuffs && params.towerBuffs.length > 0
      ? params.towerBuffs.map(resolveCanonicalTowerBuff)
      : undefined;
  const towerSummary = aggregateTowerBuffs(normalizedTowerBuffs);

  const playerMaxHeroHp = startingHp + towerSummary.heroMaxHpBonus;
  const playerStartingHeroHp =
    typeof params.playerHeroHp === 'number' && Number.isFinite(params.playerHeroHp)
      ? Math.min(playerMaxHeroHp, Math.max(1, Math.floor(params.playerHeroHp)))
      : playerMaxHeroHp;

  const enemyBonusHeroHp = Math.max(
    0,
    Math.floor(params.towerEnemyScaling?.bonusHeroHp ?? 0)
  );
  const enemyBonusMinionAtk = Math.max(
    0,
    Math.floor(params.towerEnemyScaling?.bonusMinionAtk ?? 0)
  );
  const enemyBonusMinionHp = Math.max(
    0,
    Math.floor(params.towerEnemyScaling?.bonusMinionHp ?? 0)
  );
  const enemyMaxHeroHp = startingHp + enemyBonusHeroHp;

  const playerFirstMana = Math.min(
    MAX_MANA,
    firstMana + towerSummary.extraStartingMana
  );
  const playerSecondMana = Math.min(
    MAX_MANA,
    secondMana + towerSummary.extraStartingMana
  );

  const playerGoesFirst =
    typeof params.playerGoesFirst === 'boolean' ? params.playerGoesFirst : rng() < 0.5;
  const firstSide: BattleSide = playerGoesFirst ? 'player' : 'enemy';

  const playerEntries = params.playerAccessory
    ? [...params.playerCards, params.playerAccessory]
    : params.playerCards;
  const enemyEntries = params.enemyAccessory
    ? [...params.enemyCards, params.enemyAccessory]
    : params.enemyCards;

  const hasTowerBuffs = Boolean(normalizedTowerBuffs && normalizedTowerBuffs.length > 0);
  const hasEnemyScaling = enemyBonusMinionAtk > 0 || enemyBonusMinionHp > 0;

  let uidCounter = 1;
  const pDeck = shuffleWithRng(
    playerEntries.map((entry) => {
      const bonus = hasTowerBuffs
        ? {
            atk:
              towerSummary.globalAtkBonus +
              towerSummary.typeAtkBonus[entry.card.primaryType],
            hp:
              towerSummary.globalHpBonus +
              towerSummary.typeHpBonus[entry.card.primaryType],
          }
        : undefined;
      return makeHandCard(entry, `p_c_${uidCounter++}`, bonus);
    }),
    rng
  );
  const eDeck = shuffleWithRng(
    enemyEntries.map((entry) => {
      const bonus = hasEnemyScaling
        ? { atk: enemyBonusMinionAtk, hp: enemyBonusMinionHp }
        : undefined;
      return makeHandCard(entry, `e_c_${uidCounter++}`, bonus);
    }),
    rng
  );

  const pDrawCount = playerGoesFirst ? 3 : 4;
  const eDrawCount = playerGoesFirst ? 4 : 3;

  const pHand = pDeck.splice(0, pDrawCount);
  const eHand = eDeck.splice(0, eDrawCount);

  if (!playerGoesFirst) {
    pHand.push(makePowerCrystalCard(`p_coin_${uidCounter++}`));
  } else {
    eHand.push(makePowerCrystalCard(`e_coin_${uidCounter++}`));
  }

  return {
    turnNumber: 1,
    activeSide: firstSide,
    firstSide,
    player: {
      heroHp: playerStartingHeroHp,
      maxHeroHp: playerMaxHeroHp,
      mana: playerGoesFirst ? playerFirstMana : playerSecondMana,
      maxMana: playerGoesFirst ? playerFirstMana : playerSecondMana,
      adminGuardUsed: false,
      deck: pDeck,
      hand: pHand,
      board: [],
      activeSynergies: [],
    },
    enemy: {
      heroHp: enemyMaxHeroHp,
      maxHeroHp: enemyMaxHeroHp,
      mana: playerGoesFirst ? secondMana : firstMana,
      maxMana: playerGoesFirst ? secondMana : firstMana,
      adminGuardUsed: false,
      deck: eDeck,
      hand: eHand,
      board: [],
      activeSynergies: [],
    },
    winner: null,
    endReason: null,
    ...(params.mutator ? { mutator: params.mutator } : {}),
    ...(hasTowerBuffs ? { towerBuffs: [...normalizedTowerBuffs!] } : {}),
    log: [
      playerGoesFirst
        ? `Você começa em 1º (3 cartas, ${playerFirstMana}/${playerFirstMana} Poder).`
        : 'Inimigo começa em 1º! Você recebeu 4 cartas + Cristal de Poder.',
    ],
    recentEvents: [],
    nextUid: uidCounter,
  };
}

/**
 * Cria a partida de um andar da Torre Infinita renovando completamente as 8 cartas do deck
 * do jogador (mão/mesa/cemitério reiniciados), preservando HP atual e aplicando buffs da run.
 */
export function createTowerFloorMatch(params: {
  run: TowerRunState;
  playerCards: DeckCardEntry[];
  playerAccessory?: DeckCardEntry | null;
  catalog: readonly CardDefinition[];
  presets?: readonly OpponentPreset[];
  playerGoesFirst?: boolean;
  rng?: () => number;
}): { match: ArenaMatchState; encounter: TowerFloorEncounter } {
  const encounter = getTowerFloorEncounter(
    params.run.runSeed,
    params.run.currentFloor,
    params.catalog,
    params.presets,
    params.run.lastPresetId
  );

  const match = createArenaMatch({
    playerCards: params.playerCards,
    playerAccessory: params.playerAccessory,
    enemyCards: encounter.enemyDeck,
    playerGoesFirst: params.playerGoesFirst,
    towerBuffs: params.run.buffs,
    towerEnemyScaling: encounter.scaling,
    playerHeroHp: params.run.heroHp,
    rng: params.rng,
  });

  return { match, encounter };
}

function getOtherSide(side: BattleSide): BattleSide {
  return side === 'player' ? 'enemy' : 'player';
}

export function isOutOfResources(
  sideState: Pick<PlayerSideState, 'board' | 'hand' | 'deck'>
): boolean {
  if (sideState.board.length > 0) return false;
  const hasPlayableHandResource = sideState.hand.some((c) => !isHandCardAccessory(c));
  const hasPlayableDeckResource = sideState.deck.some((c) => !isHandCardAccessory(c));
  return !hasPlayableHandResource && !hasPlayableDeckResource;
}

export interface ArenaMatchOutcome {
  winner: BattleSide | null;
  endReason: ArenaEndReason | null;
}

/**
 * Resolve o vencedor e o motivo explícito do encerramento da partida após todos os
 * efeitos pendentes da ação/fim de turno.
 * Condições de derrota:
 * 1) HP do Herói <= 0 ('hp_zero')
 * 2) Sem recursos: campo vazio && mão vazia && deck vazio ('no_cards')
 */
export function resolveMatchOutcome(
  player: PlayerSideState,
  enemy: PlayerSideState,
  activeSide: BattleSide
): ArenaMatchOutcome {
  const playerLostByHp = player.heroHp <= 0;
  const enemyLostByHp = enemy.heroHp <= 0;

  if (playerLostByHp && enemyLostByHp) {
    return { winner: activeSide, endReason: 'hp_zero' };
  }
  if (enemyLostByHp) return { winner: 'player', endReason: 'hp_zero' };
  if (playerLostByHp) return { winner: 'enemy', endReason: 'hp_zero' };

  const playerOutOfResources = isOutOfResources(player);
  const enemyOutOfResources = isOutOfResources(enemy);

  if (playerOutOfResources && enemyOutOfResources) {
    if (player.heroHp !== enemy.heroHp) {
      return {
        winner: player.heroHp > enemy.heroHp ? 'player' : 'enemy',
        endReason: 'no_cards',
      };
    }
    return { winner: activeSide, endReason: 'no_cards' };
  }
  if (enemyOutOfResources) return { winner: 'player', endReason: 'no_cards' };
  if (playerOutOfResources) return { winner: 'enemy', endReason: 'no_cards' };

  return { winner: null, endReason: null };
}

export function resolveMatchWinner(
  player: PlayerSideState,
  enemy: PlayerSideState,
  activeSide: BattleSide
): BattleSide | null {
  return resolveMatchOutcome(player, enemy, activeSide).winner;
}

/**
 * Encerra a partida imediatamente por desistência/saída voluntária.
 */
export function concedeMatch(
  state: ArenaMatchState,
  concedingSide: BattleSide = 'player'
): ArenaMatchState {
  if (state.winner) return state;
  const winner = getOtherSide(concedingSide);
  const msg =
    concedingSide === 'player'
      ? 'Você desistiu da partida.'
      : 'Oponente desistiu da partida.';
  return {
    ...state,
    winner,
    endReason: 'concede',
    log: [msg, ...state.log].slice(0, 12),
  };
}

function appendOutOfResourcesLog(
  log: string[],
  winner: BattleSide | null,
  player: PlayerSideState,
  enemy: PlayerSideState
): string[] {
  if (!winner) return log;
  const loserSide = getOtherSide(winner);
  const loserState = loserSide === 'player' ? player : enemy;
  if (loserState.heroHp > 0 && isOutOfResources(loserState)) {
    return [
      `${loserSide === 'player' ? 'Você ficou' : 'Inimigo ficou'} sem cartas em campo, na mão e no deck — derrota imediata!`,
      ...log,
    ].slice(0, 12);
  }
  return log;
}

function drawCardForSide(
  sideState: PlayerSideState,
  events: ArenaEvent[],
  nextUid: number,
  log: string[]
): {
  sideState: PlayerSideState;
  events: ArenaEvent[];
  nextUid: number;
  log: string[];
} {
  if (sideState.deck.length === 0) {
    return {
      sideState,
      events,
      nextUid,
      log,
    };
  }

  const [drawn, ...restDeck] = sideState.deck;
  if (sideState.hand.length >= MAX_HAND_SIZE) {
    return {
      sideState: { ...sideState, deck: restDeck },
      events,
      nextUid,
      log: [`Mão cheia! ${drawn.name} foi descartada.`, ...log].slice(0, 12),
    };
  }

  return {
    sideState: {
      ...sideState,
      deck: restDeck,
      hand: [...sideState.hand, drawn],
    },
    events,
    nextUid,
    log,
  };
}

export function endTurn(state: ArenaMatchState): ArenaMatchState {
  if (state.winner) return state;

  const endingSide = state.activeSide;
  const nextSide = getOtherSide(endingSide);
  let nextUid = state.nextUid;
  let events = [...state.recentEvents];
  const log = [...state.log];
  let endingHeroHp = state[endingSide].heroHp;
  const endingMaxHeroHp = state[endingSide].maxHeroHp;

  // onTurnEnd passives on ending side:
  // - Matheus Jean: cura +1 de Vida nesta carta
  // - Maga: cura +1 de Vida do seu Herói
  const updatedEndingBoard = state[endingSide].board.map((m) => {
    const baseMinion = { ...m, tankSynergyUsedThisTurn: false };
    if (baseMinion.card.characterSlug === 'matheus_jean' && baseMinion.hp < baseMinion.maxHp) {
      const nextHp = Math.min(baseMinion.maxHp, baseMinion.hp + 1);
      const ev = pushEvent(events, nextUid, {
        targetUid: baseMinion.uid,
        sourceUid: baseMinion.uid,
        side: endingSide,
        text: '+1 HP',
        tone: 'heal',
        kind: 'passive',
        badge: 'PASSIVA',
      });
      events = ev.events;
      nextUid = ev.nextId;
      return {
        ...baseMinion,
        hp: nextHp,
      };
    }
    if (baseMinion.card.characterSlug === 'maga' && endingHeroHp < endingMaxHeroHp) {
      endingHeroHp = Math.min(endingMaxHeroHp, endingHeroHp + 1);
      const evHero = pushEvent(events, nextUid, {
        targetUid: `${endingSide}_hero`,
        sourceUid: baseMinion.uid,
        side: endingSide,
        text: '+1 HP',
        tone: 'heal',
        kind: 'passive',
        badge: 'PASSIVA',
      });
      events = evHero.events;
      nextUid = evHero.nextId;
      const evMinion = pushEvent(events, nextUid, {
        targetUid: baseMinion.uid,
        sourceUid: baseMinion.uid,
        side: endingSide,
        text: '+1 HP Herói',
        tone: 'heal',
        kind: 'passive',
        badge: 'PASSIVA',
      });
      events = evMinion.events;
      nextUid = evMinion.nextId;
    }
    return baseMinion;
  });

  // Sinergia 2+ Suporte: ao fim do turno do dono, cura +1 de Vida do aliado mais ferido
  // (se nenhum estiver ferido, cura +1 do Herói).
  if (hasSynergy(updatedEndingBoard, 'suporte')) {
    const woundedIdx = findMostWoundedAllyIndex(updatedEndingBoard);
    if (woundedIdx !== -1) {
      const targetAlly = updatedEndingBoard[woundedIdx];
      const supportSource =
        updatedEndingBoard.find((m) => m.primaryType === 'suporte' && m.uid !== targetAlly.uid) ??
        updatedEndingBoard.find((m) => m.primaryType === 'suporte');
      const nextHp = Math.min(targetAlly.maxHp, targetAlly.hp + 1);
      updatedEndingBoard[woundedIdx] = { ...targetAlly, hp: nextHp };
      const ev = pushEvent(events, nextUid, {
        targetUid: targetAlly.uid,
        sourceUid: supportSource?.uid,
        side: endingSide,
        text: '+1 HP (Suporte)',
        tone: 'heal',
        kind: 'synergy',
        badge: 'SINERGIA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else if (endingHeroHp < endingMaxHeroHp) {
      const supportSource = updatedEndingBoard.find((m) => m.primaryType === 'suporte');
      endingHeroHp = Math.min(endingMaxHeroHp, endingHeroHp + 1);
      const ev = pushEvent(events, nextUid, {
        targetUid: `${endingSide}_hero`,
        sourceUid: supportSource?.uid,
        side: endingSide,
        text: '+1 HP (Suporte)',
        tone: 'heal',
        kind: 'synergy',
        badge: 'SINERGIA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    }
  }

  const updatedEndingState: PlayerSideState = withSyncedSynergies({
    ...state[endingSide],
    heroHp: endingHeroHp,
    board: updatedEndingBoard,
  });

  // Start of next turn: +1 maxMana (cap 10), refill mana, wake minions, reset per-turn tank guard, draw 1 card
  const incomingRaw = state[nextSide];
  const nextMaxMana = Math.min(MAX_MANA, incomingRaw.maxMana + 1);
  const wokenBoard = incomingRaw.board.map((m) => ({
    ...m,
    sleeping: false,
    hasAttackedThisTurn: false,
    tankSynergyUsedThisTurn: false,
  }));

  const drawn = drawCardForSide(
    withSyncedSynergies({
      ...incomingRaw,
      maxMana: nextMaxMana,
      mana: nextMaxMana,
      board: wokenBoard,
    }),
    events,
    nextUid,
    log
  );

  const nextTurnNumber = nextSide === state.firstSide ? state.turnNumber + 1 : state.turnNumber;
  const syncedNextSideState = withSyncedSynergies(drawn.sideState);
  const nextPlayer = endingSide === 'player' ? updatedEndingState : syncedNextSideState;
  const nextEnemy = endingSide === 'enemy' ? updatedEndingState : syncedNextSideState;
  const { winner, endReason } = resolveMatchOutcome(nextPlayer, nextEnemy, nextSide);
  const finalLog = appendOutOfResourcesLog(drawn.log, winner, nextPlayer, nextEnemy);

  return {
    ...state,
    turnNumber: nextTurnNumber,
    activeSide: nextSide,
    player: nextPlayer,
    enemy: nextEnemy,
    winner,
    endReason,
    recentEvents: drawn.events,
    nextUid: drawn.nextUid,
    log: finalLog,
  };
}

interface ApplyMinionDamageOptions {
  attackerCard?: Pick<CardDefinition, 'primaryType'>;
  sideAdminGuardUsed?: boolean;
  isIncomingAttack?: boolean;
  isCombatAttack?: boolean;
  sideHasTankSynergy?: boolean;
  sideHasSupportAlly?: boolean;
}

function applyMinionDamage(
  minion: BoardMinion,
  rawDamage: number,
  options: ApplyMinionDamageOptions = {}
): {
  updated: BoardMinion;
  damageTaken: number;
  passiveText?: string;
  passiveTone?: ArenaEvent['tone'];
  triggeredAdminGuard: boolean;
  shieldBroken: boolean;
} {
  if (rawDamage <= 0) {
    return {
      updated: minion,
      damageTaken: 0,
      triggeredAdminGuard: false,
      shieldBroken: false,
    };
  }

  // Escudo (Divine Shield): anula completamente o próximo dano recebido e quebra
  if (minion.shield) {
    return {
      updated: {
        ...minion,
        shield: false,
        hitsTaken: (minion.hitsTaken ?? 0) + 1,
      },
      damageTaken: 0,
      passiveText: 'ESCUDO!',
      passiveTone: 'shield',
      triggeredAdminGuard: false,
      shieldBroken: true,
    };
  }

  let effectiveDamage = rawDamage;
  let passiveText: string | undefined;
  let passiveTone: ArenaEvent['tone'] | undefined;
  let tankSynergyUsedThisTurn = Boolean(minion.tankSynergyUsedThisTurn);

  // Sinergia 2+ Tanque: cartas tanque sofrem -1 de dano no 1º ataque recebido por turno (mínimo 1)
  if (
    options.isIncomingAttack &&
    options.sideHasTankSynergy &&
    minion.primaryType === 'tanque' &&
    !tankSynergyUsedThisTurn
  ) {
    tankSynergyUsedThisTurn = true;
    const reduced = Math.max(1, effectiveDamage - 1);
    if (reduced < effectiveDamage) {
      effectiveDamage = reduced;
      passiveText = `-${effectiveDamage} (Tanque)`;
      passiveTone = 'synergy';
    }
  }

  // Rafael Foscolo (Guarda Arcana): recebe -1 de dano de cartas Físico (mínimo 1)
  if (
    minion.card.characterSlug === 'rafael_foscolo' &&
    options.attackerCard?.primaryType === 'fisico'
  ) {
    const reduced = Math.max(1, effectiveDamage - 1);
    if (reduced < effectiveDamage) {
      effectiveDamage = reduced;
      passiveText = '-1 GUARDA';
      passiveTone = 'shield';
    }
  }

  let nextHp = minion.hp - effectiveDamage;
  let adminGuardUsed = minion.adminGuardUsed;
  const prevHitsTaken = minion.hitsTaken ?? 0;
  const isFirstHit = prevHitsTaken === 0 && minion.hp === minion.maxHp;
  let triggeredAdminGuard = false;

  // Yago (Autoridade de Admin — 1x por partida): apenas no 1º hit recebido, se sofrer dano fatal >= 6, sobrevive com 1 de Vida (sem Escudo)
  if (
    minion.card.characterSlug === 'yago' &&
    !options.sideAdminGuardUsed &&
    !adminGuardUsed &&
    isFirstHit &&
    effectiveDamage >= 6 &&
    nextHp <= 0
  ) {
    adminGuardUsed = true;
    triggeredAdminGuard = true;
    nextHp = 1;
    passiveText = 'ADMIN! 1 HP';
    passiveTone = 'buff';
  }

  // Pinto (Projeto Shape): ao sobreviver a um ataque, cura +1 de Vida se houver um aliado Suporte em campo
  if (
    minion.card.characterSlug === 'pinto' &&
    options.isCombatAttack &&
    nextHp > 0 &&
    options.sideHasSupportAlly
  ) {
    const healedHp = Math.min(minion.maxHp, nextHp + 1);
    if (healedHp > nextHp) {
      nextHp = healedHp;
      passiveText = '+1 HP';
      passiveTone = 'heal';
    }
  }

  return {
    updated: {
      ...minion,
      hp: Math.max(0, nextHp),
      adminGuardUsed,
      hitsTaken: prevHitsTaken + 1,
      tankSynergyUsedThisTurn,
    },
    damageTaken: effectiveDamage,
    passiveText,
    passiveTone,
    triggeredAdminGuard,
    shieldBroken: false,
  };
}

export function playHandCard(
  state: ArenaMatchState,
  handUid: string,
  rng: () => number = Math.random
): ArenaMatchState {
  if (state.winner) return state;

  const side = state.activeSide;
  const oppSide = getOtherSide(side);
  const sideState = state[side];
  const oppState = state[oppSide];

  const cardIdx = sideState.hand.findIndex((c) => c.uid === handUid);
  if (cardIdx === -1) return state;
  const handCard = sideState.hand[cardIdx];

  if (sideState.mana < handCard.cost) return state;

  const nextHand = [...sideState.hand];
  nextHand.splice(cardIdx, 1);
  let nextMana = sideState.mana - handCard.cost;
  let events = [...state.recentEvents];
  let nextUid = state.nextUid;
  let log = [...state.log];

  // Cristal de Poder (Cost 0 -> +1 Mana this turn)
  if (handCard.isCoin) {
    nextMana += 1;
    const ev = pushEvent(events, nextUid, {
      targetUid: `${side}_mana`,
      side,
      text: '+1 Poder',
      tone: 'buff',
      kind: 'mana',
      badge: 'PODER',
    });
    const nextSideState = withSyncedSynergies({
      ...sideState,
      mana: nextMana,
      hand: nextHand,
    });
    const nextPlayer = side === 'player' ? nextSideState : oppState;
    const nextEnemy = side === 'enemy' ? nextSideState : oppState;
    const { winner, endReason } = resolveMatchOutcome(nextPlayer, nextEnemy, side);
    const coinLog = appendOutOfResourcesLog(
      [
        `${side === 'player' ? 'Você' : 'Inimigo'} usou Cristal de Poder (+1 Poder).`,
        ...log,
      ].slice(0, 12),
      winner,
      nextPlayer,
      nextEnemy
    );
    return {
      ...state,
      player: nextPlayer,
      enemy: nextEnemy,
      winner,
      endReason,
      recentEvents: ev.events,
      nextUid: ev.nextId,
      log: coinLog,
    };
  }

  // Carta Acessório (uso único, jogável com board cheio 4/4, exige board.length >= 1)
  if (isHandCardAccessory(handCard)) {
    if (!handCard.card || sideState.board.length < 1) {
      return state;
    }

    const accessoryCard = handCard.card;
    let nextSideBoard = [...sideState.board];

    if (accessoryCard.id === 'amizade_rara' || accessoryCard.characterSlug === 'amizade') {
      const boardSlugs = sideState.board.map((m) => m.card.characterSlug);
      const isSynergy =
        sideState.board.length === 2 &&
        boardSlugs.includes('yago') &&
        boardSlugs.includes('victor');
      const statGain = isSynergy ? 2 : 1;

      nextSideBoard = sideState.board.map((m) => {
        const existingAccessories = m.appliedAccessories ?? [];
        const appliedAccessories = existingAccessories.includes(accessoryCard.id)
          ? existingAccessories
          : [...existingAccessories, accessoryCard.id];
        return {
          ...m,
          attack: m.attack + statGain,
          hp: m.hp + statGain,
          maxHp: m.maxHp + statGain,
          shield: isSynergy ? true : m.shield,
          appliedAccessories,
          appliedAccessorySynergy: isSynergy ? true : m.appliedAccessorySynergy,
        };
      });

      for (const ally of nextSideBoard) {
        const ev = pushEvent(events, nextUid, {
          targetUid: ally.uid,
          sourceUid: handCard.uid,
          side,
          text: isSynergy ? '+2/+2 +ESCUDO' : '+1/+1',
          tone: isSynergy ? 'synergy' : 'buff',
          kind: 'accessory',
          badge: isSynergy ? 'SINERGIA' : 'ACESSÓRIO',
        });
        events = ev.events;
        nextUid = ev.nextId;
      }

      log = [
        isSynergy
          ? `${side === 'player' ? 'Você' : 'Inimigo'} ativou ${accessoryCard.name} — SINERGIA Yago + Victor (+2/+2 e Escudo)!`
          : `${side === 'player' ? 'Você' : 'Inimigo'} ativou ${accessoryCard.name} (+1/+1 em todos os aliados).`,
        ...log,
      ].slice(0, 12);
    } else {
      const ev = pushEvent(events, nextUid, {
        targetUid: nextSideBoard[0].uid,
        sourceUid: handCard.uid,
        side,
        text: accessoryCard.name,
        tone: 'buff',
        kind: 'accessory',
        badge: 'ACESSÓRIO',
      });
      events = ev.events;
      nextUid = ev.nextId;
      log = [
        `${side === 'player' ? 'Você' : 'Inimigo'} ativou ${accessoryCard.name} (${handCard.cost} Poder).`,
        ...log,
      ].slice(0, 12);
    }

    const nextSideState = withSyncedSynergies({
      ...sideState,
      mana: nextMana,
      hand: nextHand,
      board: nextSideBoard,
    });
    const nextPlayer = side === 'player' ? nextSideState : oppState;
    const nextEnemy = side === 'enemy' ? nextSideState : oppState;
    const resolved = state.winner
      ? { winner: state.winner, endReason: state.endReason ?? null }
      : resolveMatchOutcome(nextPlayer, nextEnemy, side);
    const finalLog = appendOutOfResourcesLog(log, resolved.winner, nextPlayer, nextEnemy);

    return {
      ...state,
      player: nextPlayer,
      enemy: nextEnemy,
      winner: resolved.winner,
      endReason: resolved.endReason,
      recentEvents: events,
      nextUid,
      log: finalLog,
    };
  }

  if (!handCard.card || sideState.board.length >= MAX_BOARD_SIZE) {
    return state;
  }

  const startsWithShield = handCard.shield || isCardShield(handCard.card);
  const hasCharge = handCard.charge || isCardCharge(handCard.card);

  let minion: BoardMinion = {
    uid: handCard.uid,
    card: handCard.card,
    stage: handCard.stage,
    name: handCard.name,
    cost: handCard.cost,
    attack: handCard.attack,
    hp: handCard.hp,
    maxHp: handCard.hp,
    shield: startsWithShield,
    taunt: handCard.taunt,
    charge: hasCharge,
    sleeping: !hasCharge,
    hasAttackedThisTurn: false,
    primaryType: handCard.card.primaryType,
    passiveName: handCard.passiveName,
    passiveDesc: handCard.passiveDesc,
    adminGuardUsed: false,
    hitsTaken: 0,
    autoHuntStacks: 0,
    tankSynergyUsedThisTurn: false,
  };

  // Regras centralizadas do Mutador da Semana na invocação (no-op quando state.mutator é undefined)
  const mutatorRules = getWeeklyMutatorRules(state.mutator);
  if (mutatorRules.disableTauntAndAllowFreeAttack && minion.taunt) {
    minion = { ...minion, taunt: false };
  }
  if (mutatorRules.fisicoEntryStatBonus > 0 && minion.primaryType === 'fisico') {
    const bonus = mutatorRules.fisicoEntryStatBonus;
    minion = {
      ...minion,
      attack: minion.attack + bonus,
      hp: minion.hp + bonus,
      maxHp: minion.maxHp + bonus,
    };
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      sourceUid: minion.uid,
      side,
      text: `+${bonus}/+${bonus} (Mutador)`,
      tone: 'buff',
      kind: 'passive',
      badge: 'MUTADOR',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  let nextHeroHp = sideState.heroHp;
  let nextOppHeroHp = oppState.heroHp;
  let nextSideBoard = [...sideState.board];
  let nextOppBoard = [...oppState.board];
  let nextOppAdminUsed = oppState.adminGuardUsed;
  const slug = minion.card.characterSlug;

  // Sinergia 2+ Magia conta a carta Magia que está entrando em campo junto aos aliados já presentes
  const hasMagiaSynergyOnPlay =
    minion.primaryType === 'magia' && hasSynergy([...nextSideBoard, minion], 'magia');
  let hasEntryDamageAbility = false;

  // Keyword visual feedback on entry
  if (hasCharge) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      sourceUid: minion.uid,
      side,
      text: 'INVESTIDA!',
      tone: 'buff',
      kind: 'keyword',
      badge: 'INVESTIDA',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  if (startsWithShield) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      sourceUid: minion.uid,
      side,
      text: 'ESCUDO!',
      tone: 'shield',
      kind: 'shield',
      badge: 'ESCUDO',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  // onPlay triggers
  if (slug === 'victor' && minion.hp > minion.maxHp / 2) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      sourceUid: minion.uid,
      side,
      text: '+1 ATQ',
      tone: 'buff',
      kind: 'passive',
      badge: 'ENTRADA',
    });
    events = ev.events;
    nextUid = ev.nextId;
  } else if (slug === 'leonardo_ceschin') {
    // Leonardo Ceschin: Provocar. Entrada: se houver outro aliado Tanque ou Suporte em campo, ganha +1 de Vida.
    const hasAllyMatch = nextSideBoard.some(
      (ally) => ally.primaryType === 'tanque' || ally.primaryType === 'suporte'
    );
    if (hasAllyMatch) {
      minion = {
        ...minion,
        hp: minion.hp + 1,
        maxHp: minion.maxHp + 1,
      };
      const ev = pushEvent(events, nextUid, {
        targetUid: minion.uid,
        sourceUid: minion.uid,
        side,
        text: '+1 HP',
        tone: 'buff',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    }
  } else if (slug === 'davisao') {
    // Davisão: Entrada: se houver aliado Tanque ou Físico em campo, concede +1 de Vida a um deles
    // (priorizando o mais ferido ou primeiro da fila); caso contrário, cura +1 do Herói.
    const isEligible = (ally: BoardMinion) =>
      ally.primaryType === 'tanque' || ally.primaryType === 'fisico';
    let targetIdx = findMostWoundedAllyIndex(nextSideBoard, isEligible);
    if (targetIdx === -1) {
      targetIdx = nextSideBoard.findIndex(isEligible);
    }

    if (targetIdx !== -1) {
      const targetAlly = nextSideBoard[targetIdx];
      nextSideBoard[targetIdx] = {
        ...targetAlly,
        hp: targetAlly.hp + 1,
        maxHp: targetAlly.maxHp + 1,
      };
      const ev = pushEvent(events, nextUid, {
        targetUid: targetAlly.uid,
        sourceUid: minion.uid,
        side,
        text: '+1 HP',
        tone: 'buff',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else {
      const healedHero = Math.min(1, sideState.maxHeroHp - nextHeroHp);
      nextHeroHp += healedHero;
      const ev = pushEvent(events, nextUid, {
        targetUid: `${side}_hero`,
        sourceUid: minion.uid,
        side,
        text: '+1 HP',
        tone: 'heal',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    }
  } else if (slug === 'matheux') {
    if (rng() < 0.5) {
      minion = {
        ...minion,
        attack: minion.attack + 1,
        hp: minion.hp + 1,
        maxHp: minion.maxHp + 1,
      };
      const ev = pushEvent(events, nextUid, {
        targetUid: minion.uid,
        sourceUid: minion.uid,
        side,
        text: 'SHINY +1/+1',
        tone: 'buff',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else {
      nextHeroHp = Math.min(sideState.maxHeroHp, nextHeroHp + 2);
      const evHero = pushEvent(events, nextUid, {
        targetUid: `${side}_hero`,
        sourceUid: minion.uid,
        side,
        text: '+2 HP',
        tone: 'heal',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = evHero.events;
      nextUid = evHero.nextId;
      const evMinion = pushEvent(events, nextUid, {
        targetUid: minion.uid,
        sourceUid: minion.uid,
        side,
        text: '+2 HP Herói',
        tone: 'heal',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = evMinion.events;
      nextUid = evMinion.nextId;
    }
  } else if (slug === 'vinicius_cintra') {
    const bestIdx = findMostWoundedAllyIndex(nextSideBoard);
    if (bestIdx !== -1) {
      const targetAlly = nextSideBoard[bestIdx];
      const healedAmount = Math.min(2, targetAlly.maxHp - targetAlly.hp);
      nextSideBoard[bestIdx] = { ...targetAlly, hp: targetAlly.hp + healedAmount };
      const ev = pushEvent(events, nextUid, {
        targetUid: targetAlly.uid,
        sourceUid: minion.uid,
        side,
        text: `+${healedAmount} HP`,
        tone: 'heal',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else {
      const healedHero = Math.min(2, sideState.maxHeroHp - nextHeroHp);
      nextHeroHp += healedHero;
      const ev = pushEvent(events, nextUid, {
        targetUid: `${side}_hero`,
        sourceUid: minion.uid,
        side,
        text: '+2 HP',
        tone: 'heal',
        kind: 'passive',
        badge: 'ENTRADA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    }
  } else if (slug === 'juka') {
    // Juka: Entrada: se houver outro aliado Magia em campo, causa 2 de dano a uma carta inimiga aleatória.
    const hasOtherMagia = nextSideBoard.some((ally) => ally.primaryType === 'magia');
    if (hasOtherMagia) {
      hasEntryDamageAbility = true;
      const entryDmg = 2 + (hasMagiaSynergyOnPlay ? 1 : 0);
      if (nextOppBoard.length > 0) {
        const targetIdx = Math.floor(rng() * nextOppBoard.length);
        const target = nextOppBoard[targetIdx];
        const hit = applyMinionDamage(target, entryDmg, {
          attackerCard: minion.card,
          sideAdminGuardUsed: nextOppAdminUsed,
          isIncomingAttack: false,
          isCombatAttack: false,
        });
        if (hit.triggeredAdminGuard) nextOppAdminUsed = true;
        const ev = pushEvent(events, nextUid, {
          targetUid: target.uid,
          sourceUid: minion.uid,
          side: oppSide,
          text: hit.passiveText
            ? hit.passiveText
            : hasMagiaSynergyOnPlay
            ? `-${hit.damageTaken} (Magia)`
            : `-${hit.damageTaken}`,
          tone: hit.passiveTone ?? (hasMagiaSynergyOnPlay ? 'synergy' : 'damage'),
          kind: hit.shieldBroken
            ? 'shield_break'
            : hasMagiaSynergyOnPlay
            ? 'synergy'
            : 'passive',
          badge: hasMagiaSynergyOnPlay ? 'SINERGIA' : 'ENTRADA',
          shieldBroken: hit.shieldBroken,
          killed: hit.updated.hp <= 0,
        });
        events = ev.events;
        nextUid = ev.nextId;
        if (hit.updated.hp <= 0) {
          nextOppBoard.splice(targetIdx, 1);
        } else {
          nextOppBoard[targetIdx] = hit.updated;
        }
      }
    }
  } else if (slug === 'renan_sousa' && !minion.card.isPromo) {
    // Renan Sousa (Comum): Entrada: causa 1 de dano a uma carta inimiga aleatória (+1 com Sinergia 2+ Magia)
    hasEntryDamageAbility = true;
    const entryDmg = 1 + (hasMagiaSynergyOnPlay ? 1 : 0);
    if (nextOppBoard.length > 0) {
      const targetIdx = Math.floor(rng() * nextOppBoard.length);
      const target = nextOppBoard[targetIdx];
      const hit = applyMinionDamage(target, entryDmg, {
        attackerCard: minion.card,
        sideAdminGuardUsed: nextOppAdminUsed,
        isIncomingAttack: false,
        isCombatAttack: false,
      });
      if (hit.triggeredAdminGuard) nextOppAdminUsed = true;
      const ev = pushEvent(events, nextUid, {
        targetUid: target.uid,
        sourceUid: minion.uid,
        side: oppSide,
        text: hit.passiveText
          ? hit.passiveText
          : hasMagiaSynergyOnPlay
          ? `-${hit.damageTaken} (Magia)`
          : `-${hit.damageTaken}`,
        tone: hit.passiveTone ?? (hasMagiaSynergyOnPlay ? 'synergy' : 'damage'),
        kind: hit.shieldBroken
          ? 'shield_break'
          : hasMagiaSynergyOnPlay
          ? 'synergy'
          : 'passive',
        badge: hasMagiaSynergyOnPlay ? 'SINERGIA' : 'ENTRADA',
        shieldBroken: hit.shieldBroken,
        killed: hit.updated.hp <= 0,
      });
      events = ev.events;
      nextUid = ev.nextId;
      if (hit.updated.hp <= 0) {
        nextOppBoard.splice(targetIdx, 1);
      } else {
        nextOppBoard[targetIdx] = hit.updated;
      }
    }
  } else if (slug === 'renan_sousa' && minion.card.isPromo) {
    // Renan Sousa (Mítica Exclusiva): Entrada: causa 1 de dano em TODAS as cartas inimigas (+1 com 2+ Magia) e ganha Escudo
    hasEntryDamageAbility = true;
    const entryDmg = 1 + (hasMagiaSynergyOnPlay ? 1 : 0);
    const survivingOpp: BoardMinion[] = [];
    for (const target of nextOppBoard) {
      const hit = applyMinionDamage(target, entryDmg, {
        attackerCard: minion.card,
        sideAdminGuardUsed: nextOppAdminUsed,
        isIncomingAttack: false,
        isCombatAttack: false,
      });
      if (hit.triggeredAdminGuard) nextOppAdminUsed = true;
      const ev = pushEvent(events, nextUid, {
        targetUid: target.uid,
        sourceUid: minion.uid,
        side: oppSide,
        text: hit.passiveText
          ? hit.passiveText
          : hasMagiaSynergyOnPlay
          ? `-${hit.damageTaken} (Magia)`
          : `-${hit.damageTaken}`,
        tone: hit.passiveTone ?? (hasMagiaSynergyOnPlay ? 'synergy' : 'damage'),
        kind: hit.shieldBroken
          ? 'shield_break'
          : hasMagiaSynergyOnPlay
          ? 'synergy'
          : 'passive',
        badge: hasMagiaSynergyOnPlay ? 'SINERGIA' : 'ENTRADA',
        shieldBroken: hit.shieldBroken,
        killed: hit.updated.hp <= 0,
      });
      events = ev.events;
      nextUid = ev.nextId;
      if (hit.updated.hp > 0) {
        survivingOpp.push(hit.updated);
      }
    }
    nextOppBoard = survivingOpp;
  }

  // Sinergia 2+ Magia: se a carta Magia não tiver dano de entrada, causa 1 de dano ao Herói inimigo ao entrar
  if (hasMagiaSynergyOnPlay && !hasEntryDamageAbility) {
    nextOppHeroHp = Math.max(0, nextOppHeroHp - 1);
    const ev = pushEvent(events, nextUid, {
      targetUid: `${oppSide}_hero`,
      sourceUid: minion.uid,
      side: oppSide,
      text: '-1 (Magia)',
      tone: 'synergy',
      kind: 'synergy',
      badge: 'SINERGIA',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  nextSideBoard = [...nextSideBoard, minion];

  log = [
    `${side === 'player' ? 'Você' : 'Inimigo'} invocou ${minion.name} (${minion.cost} Poder).`,
    ...log,
  ].slice(0, 12);

  const nextSideState = withSyncedSynergies({
    ...sideState,
    heroHp: nextHeroHp,
    mana: nextMana,
    hand: nextHand,
    board: nextSideBoard,
  });
  const nextOppState = withSyncedSynergies({
    ...oppState,
    heroHp: nextOppHeroHp,
    adminGuardUsed: nextOppAdminUsed,
    board: nextOppBoard,
  });
  const nextPlayer = side === 'player' ? nextSideState : nextOppState;
  const nextEnemy = side === 'enemy' ? nextSideState : nextOppState;
  const resolved = state.winner
    ? { winner: state.winner, endReason: state.endReason ?? null }
    : resolveMatchOutcome(nextPlayer, nextEnemy, side);
  const finalLog = appendOutOfResourcesLog(log, resolved.winner, nextPlayer, nextEnemy);

  return {
    ...state,
    player: nextPlayer,
    enemy: nextEnemy,
    winner: resolved.winner,
    endReason: resolved.endReason,
    recentEvents: events,
    nextUid,
    log: finalLog,
  };
}

export function getValidAttackTargets(
  state: ArenaMatchState,
  attackerUid: string
): { minionUids: string[]; canHitHero: boolean } {
  if (state.winner) return { minionUids: [], canHitHero: false };
  const sideState = state[state.activeSide];
  const oppState = state[getOtherSide(state.activeSide)];

  const attacker = sideState.board.find((m) => m.uid === attackerUid);
  if (
    !attacker ||
    attacker.sleeping ||
    attacker.hasAttackedThisTurn ||
    getEffectiveAttack(attacker, { board: sideState.board, isAttacking: true }) <= 0
  ) {
    return { minionUids: [], canHitHero: false };
  }

  if (getWeeklyMutatorRules(state.mutator).disableTauntAndAllowFreeAttack) {
    return {
      minionUids: oppState.board.map((m) => m.uid),
      canHitHero: true,
    };
  }

  const tauntTargets = oppState.board.filter((m) => m.taunt).map((m) => m.uid);
  if (tauntTargets.length > 0) {
    return { minionUids: tauntTargets, canHitHero: false };
  }

  // Regra: Herói adversário só pode ser atacado quando não houver NENHUMA carta inimiga viva na mesa
  if (oppState.board.length > 0) {
    return {
      minionUids: oppState.board.map((m) => m.uid),
      canHitHero: false,
    };
  }

  return {
    minionUids: [],
    canHitHero: true,
  };
}

export function executeAttack(
  state: ArenaMatchState,
  attackerUid: string,
  target: AttackTarget
): ArenaMatchState {
  if (state.winner) return state;

  const side = state.activeSide;
  const oppSide = getOtherSide(side);
  const sideState = state[side];
  const oppState = state[oppSide];

  const attackerIdx = sideState.board.findIndex((m) => m.uid === attackerUid);
  if (attackerIdx === -1) return state;
  const attacker = sideState.board[attackerIdx];
  const fisicoSynergyBonus = getSynergyAtkBonus(attacker, sideState.board, true);
  const attackerEffectiveAtk = getEffectiveAttack(attacker, {
    board: sideState.board,
    isAttacking: true,
  });

  const valid = getValidAttackTargets(state, attackerUid);
  let events = [...state.recentEvents];
  let nextUid = state.nextUid;
  let log = [...state.log];

  if (target.type === 'hero') {
    if (!valid.canHitHero) return state;

    const nextOppHeroHp = Math.max(0, oppState.heroHp - attackerEffectiveAtk);
    const nextBoard = [...sideState.board];
    nextBoard[attackerIdx] = { ...attacker, hasAttackedThisTurn: true };

    const ev = pushEvent(events, nextUid, {
      targetUid: `${oppSide}_hero`,
      sourceUid: attacker.uid,
      side: oppSide,
      text: fisicoSynergyBonus > 0 ? `-${attackerEffectiveAtk} (Físico)` : `-${attackerEffectiveAtk}`,
      tone: fisicoSynergyBonus > 0 ? 'synergy' : 'damage',
      kind: 'attack',
      badge: fisicoSynergyBonus > 0 ? 'SINERGIA' : undefined,
      killed: nextOppHeroHp <= 0,
    });

    log = [
      `${attacker.name} atacou o Herói ${oppSide === 'enemy' ? 'inimigo' : 'aliado'} (-${attackerEffectiveAtk} HP).`,
      ...log,
    ].slice(0, 12);

    const nextSideState = withSyncedSynergies({ ...sideState, board: nextBoard });
    const nextOppState = withSyncedSynergies({ ...oppState, heroHp: nextOppHeroHp });
    const nextPlayer = side === 'player' ? nextSideState : nextOppState;
    const nextEnemy = side === 'enemy' ? nextSideState : nextOppState;
    const { winner, endReason } = resolveMatchOutcome(nextPlayer, nextEnemy, side);
    const finalLog = appendOutOfResourcesLog(log, winner, nextPlayer, nextEnemy);

    return {
      ...state,
      player: nextPlayer,
      enemy: nextEnemy,
      winner,
      endReason,
      recentEvents: ev.events,
      nextUid: ev.nextId,
      log: finalLog,
    };
  }

  if (!valid.minionUids.includes(target.uid)) return state;
  const defenderIdx = oppState.board.findIndex((m) => m.uid === target.uid);
  if (defenderIdx === -1) return state;
  const defender = oppState.board[defenderIdx];

  const dmgToDefender = attackerEffectiveAtk;
  const dmgToAttacker = getEffectiveAttack(defender);

  const oppHasTankSynergy = hasSynergy(oppState.board, 'tanque');
  const oppHasSupportAlly = oppState.board.some((m) => m.primaryType === 'suporte');
  const sideHasSupportAlly = sideState.board.some((m) => m.primaryType === 'suporte');

  const defHit = applyMinionDamage(defender, dmgToDefender, {
    attackerCard: attacker.card,
    sideAdminGuardUsed: oppState.adminGuardUsed,
    isIncomingAttack: true,
    isCombatAttack: true,
    sideHasTankSynergy: oppHasTankSynergy,
    sideHasSupportAlly: oppHasSupportAlly,
  });
  const atkHit = applyMinionDamage(attacker, dmgToAttacker, {
    attackerCard: defender.card,
    sideAdminGuardUsed: sideState.adminGuardUsed,
    isIncomingAttack: false,
    isCombatAttack: true,
    sideHasTankSynergy: false,
    sideHasSupportAlly,
  });

  const nextSideAdminUsed = sideState.adminGuardUsed || atkHit.triggeredAdminGuard;
  const nextOppAdminUsed = oppState.adminGuardUsed || defHit.triggeredAdminGuard;

  let defText: string;
  let defTone: ArenaEvent['tone'];
  if (defHit.shieldBroken || defHit.triggeredAdminGuard || defHit.passiveText) {
    defText = defHit.passiveText!;
    defTone = defHit.passiveTone ?? 'shield';
  } else if (fisicoSynergyBonus > 0) {
    defText = `-${defHit.damageTaken} (+1 Físico)`;
    defTone = 'synergy';
  } else {
    defText = `-${defHit.damageTaken}`;
    defTone = 'damage';
  }

  const evDef = pushEvent(events, nextUid, {
    targetUid: defender.uid,
    sourceUid: attacker.uid,
    side: oppSide,
    text: defText,
    tone: defTone,
    kind: defHit.shieldBroken ? 'shield_break' : 'attack',
    badge: fisicoSynergyBonus > 0 ? 'SINERGIA' : defHit.shieldBroken ? 'ESCUDO' : undefined,
    shieldBroken: defHit.shieldBroken,
    killed: defHit.updated.hp <= 0,
  });
  events = evDef.events;
  nextUid = evDef.nextId;

  if (dmgToAttacker > 0) {
    const evAtk = pushEvent(events, nextUid, {
      targetUid: attacker.uid,
      sourceUid: defender.uid,
      side,
      text: atkHit.passiveText ? atkHit.passiveText : `-${atkHit.damageTaken}`,
      tone: atkHit.passiveTone ?? 'damage',
      kind: atkHit.shieldBroken ? 'shield_break' : 'attack',
      badge: atkHit.shieldBroken ? 'ESCUDO' : undefined,
      shieldBroken: atkHit.shieldBroken,
      killed: atkHit.updated.hp <= 0,
    });
    events = evAtk.events;
    nextUid = evAtk.nextId;
  }

  let updatedAttacker: BoardMinion = { ...atkHit.updated, hasAttackedThisTurn: true };
  let updatedDefender: BoardMinion = { ...defHit.updated };

  // onKill: cartas com gatilho +1 ATQ ao destruir uma carta inimiga
  // (Erick Gordão — Mistura Borbulhante; Enrico — Olho de Mercado (550M))
  const hasOnKillAtkBuff = (slug: string) => slug === 'erick_gordao' || slug === 'enrico';

  if (
    updatedDefender.hp <= 0 &&
    updatedAttacker.hp > 0 &&
    hasOnKillAtkBuff(updatedAttacker.card.characterSlug)
  ) {
    updatedAttacker = { ...updatedAttacker, attack: updatedAttacker.attack + 1 };
    const evKill = pushEvent(events, nextUid, {
      targetUid: updatedAttacker.uid,
      sourceUid: updatedAttacker.uid,
      side,
      text: '+1 ATQ',
      tone: 'buff',
      kind: 'passive',
      badge: 'PASSIVA',
    });
    events = evKill.events;
    nextUid = evKill.nextId;
  }

  if (
    updatedAttacker.hp <= 0 &&
    updatedDefender.hp > 0 &&
    hasOnKillAtkBuff(updatedDefender.card.characterSlug)
  ) {
    updatedDefender = { ...updatedDefender, attack: updatedDefender.attack + 1 };
    const evKillDef = pushEvent(events, nextUid, {
      targetUid: updatedDefender.uid,
      sourceUid: updatedDefender.uid,
      side: oppSide,
      text: '+1 ATQ',
      tone: 'buff',
      kind: 'passive',
      badge: 'PASSIVA',
    });
    events = evKillDef.events;
    nextUid = evKillDef.nextId;
  }

  const nextSideBoard = [...sideState.board];
  if (updatedAttacker.hp <= 0) {
    nextSideBoard.splice(attackerIdx, 1);
  } else {
    nextSideBoard[attackerIdx] = updatedAttacker;
  }

  const nextOppBoard = [...oppState.board];
  if (updatedDefender.hp <= 0) {
    nextOppBoard.splice(defenderIdx, 1);
  } else {
    nextOppBoard[defenderIdx] = updatedDefender;
  }

  log = [
    `${attacker.name} atacou ${defender.name} (-${defHit.damageTaken} / -${atkHit.damageTaken}).`,
    ...log,
  ].slice(0, 12);

  const nextSideState = withSyncedSynergies({
    ...sideState,
    adminGuardUsed: nextSideAdminUsed,
    board: nextSideBoard,
  });
  const nextOppState = withSyncedSynergies({
    ...oppState,
    adminGuardUsed: nextOppAdminUsed,
    board: nextOppBoard,
  });
  const nextPlayer = side === 'player' ? nextSideState : nextOppState;
  const nextEnemy = side === 'enemy' ? nextSideState : nextOppState;
  const { winner, endReason } = resolveMatchOutcome(nextPlayer, nextEnemy, side);
  const finalLog = appendOutOfResourcesLog(log, winner, nextPlayer, nextEnemy);

  return {
    ...state,
    player: nextPlayer,
    enemy: nextEnemy,
    winner,
    endReason,
    recentEvents: events,
    nextUid,
    log: finalLog,
  };
}

export function hasAvailableAction(
  state: ArenaMatchState,
  side: BattleSide = state.activeSide
): boolean {
  if (state.winner || state.activeSide !== side) return false;
  const sideState = state[side];

  const canPlayCard = sideState.hand.some((c) => canPlayHandCard(sideState, c));
  if (canPlayCard) return true;

  return sideState.board.some(
    (m) =>
      !m.sleeping &&
      !m.hasAttackedThisTurn &&
      getEffectiveAttack(m, { board: sideState.board, isAttacking: true }) > 0
  );
}

export function chooseNextAiAction(state: ArenaMatchState): AiAction {
  if (state.winner || state.activeSide !== 'enemy') {
    return { type: 'end_turn' };
  }

  const enemyState = state.enemy;
  const playerState = state.player;

  const coin = enemyState.hand.find((c) => c.isCoin);
  const directPlayableMinions = enemyState.hand.filter(
    (c) =>
      !c.isCoin &&
      !isHandCardAccessory(c) &&
      c.cost <= enemyState.mana &&
      enemyState.board.length < MAX_BOARD_SIZE
  );
  const amizadeCard = enemyState.hand.find(
    (c) =>
      isHandCardAccessory(c) &&
      (c.card?.id === 'amizade_rara' || c.card?.characterSlug === 'amizade')
  );
  const enemySlugs = enemyState.board.map((m) => m.card.characterSlug);
  const isYagoVictorSynergyBoard =
    enemyState.board.length === 2 &&
    enemySlugs.includes('yago') &&
    enemySlugs.includes('victor');

  // 0. High priority: if Yago and Victor are the ONLY allies on board, activate Amizade immediately!
  if (amizadeCard && isYagoVictorSynergyBoard) {
    if (enemyState.mana >= amizadeCard.cost) {
      return { type: 'play_card', handUid: amizadeCard.uid };
    }
    if (coin && enemyState.mana + 1 >= amizadeCard.cost) {
      return { type: 'play_card', handUid: coin.uid };
    }
  }

  // 1. Check if playing Cristal de Poder unlocks a stronger minion (or accessory with allies on board)
  if (coin) {
    const unlocksHigherMinion =
      enemyState.board.length < MAX_BOARD_SIZE &&
      enemyState.hand.some(
        (c) => !c.isCoin && !isHandCardAccessory(c) && c.cost === enemyState.mana + 1
      );
    const unlocksAccessory =
      enemyState.board.length >= 1 &&
      enemyState.hand.some(
        (c) => isHandCardAccessory(c) && c.cost === enemyState.mana + 1
      );
    if (unlocksHigherMinion || unlocksAccessory) {
      return { type: 'play_card', handUid: coin.uid };
    }
  }

  // 2. Play best minion that fits current Mana & board cap (never summon accessory as a creature)
  if (directPlayableMinions.length > 0) {
    const currentCounts = getBoardTypeCounts(enemyState.board);
    const sorted = [...directPlayableMinions].sort((a, b) => {
      const aSynergy = currentCounts[a.primaryType] === 1 ? 1.2 : 0;
      const bSynergy = currentCounts[b.primaryType] === 1 ? 1.2 : 0;
      const aBonus = (enemyState.heroHp <= 10 && a.taunt ? 2 : 0) + (a.charge ? 0.5 : 0) + aSynergy;
      const bBonus = (enemyState.heroHp <= 10 && b.taunt ? 2 : 0) + (b.charge ? 0.5 : 0) + bSynergy;
      return b.cost + bBonus - (a.cost + aBonus);
    });
    return { type: 'play_card', handUid: sorted[0].uid };
  }

  // 2.5. Play accessory (e.g., Amizade) when board >= 1 and enough Mana, before attacking
  const playableAccessory = enemyState.hand.find(
    (c) => isHandCardAccessory(c) && canPlayHandCard(enemyState, c)
  );
  if (playableAccessory) {
    return { type: 'play_card', handUid: playableAccessory.uid };
  }

  // 3. Ready attackers
  const readyAttackers = enemyState.board.filter(
    (m) =>
      !m.sleeping &&
      !m.hasAttackedThisTurn &&
      getEffectiveAttack(m, { board: enemyState.board, isAttacking: true }) > 0
  );
  if (readyAttackers.length > 0) {
    const attacker = readyAttackers[0];
    const attackerAtk = getEffectiveAttack(attacker, {
      board: enemyState.board,
      isAttacking: true,
    });
    const valid = getValidAttackTargets(state, attacker.uid);

    // Check lethal on Hero if allowed
    if (valid.canHitHero) {
      const totalReadyAtk = readyAttackers.reduce(
        (sum, m) => sum + getEffectiveAttack(m, { board: enemyState.board, isAttacking: true }),
        0
      );
      if (totalReadyAtk >= playerState.heroHp) {
        return { type: 'attack', attackerUid: attacker.uid, target: { type: 'hero' } };
      }
    }

    // Evaluate favorable minion trades
    const playerHasTankSynergy = hasSynergy(playerState.board, 'tanque');
    const candidateMinions = playerState.board.filter((m) => valid.minionUids.includes(m.uid));
    let bestTarget: BoardMinion | null = null;
    let bestScore = -999;

    for (const target of candidateMinions) {
      const tankReduction =
        !target.shield &&
        playerHasTankSynergy &&
        target.primaryType === 'tanque' &&
        !target.tankSynergyUsedThisTurn
          ? 1
          : 0;
      const expectedDmg = target.shield ? 0 : Math.max(1, attackerAtk - tankReduction);
      const targetAtk = getEffectiveAttack(target);
      const killsTarget = !target.shield && expectedDmg >= target.hp;
      const attackerSurvives = attacker.shield || targetAtk < attacker.hp;

      let score = 0;
      if (target.shield) score = attackerAtk <= 2 ? 32 : 12; // pop shield with small attacker!
      else if (killsTarget && attackerSurvives) score = 50 + targetAtk * 3 + target.cost;
      else if (killsTarget) score = 20 + target.cost - attacker.cost;
      else if (attackerSurvives) score = 8 + expectedDmg;
      else score = targetAtk - attackerAtk;

      if (score > bestScore) {
        bestScore = score;
        bestTarget = target;
      }
    }

    if (bestTarget && (!valid.canHitHero || bestScore >= 20)) {
      return {
        type: 'attack',
        attackerUid: attacker.uid,
        target: { type: 'minion', uid: bestTarget.uid },
      };
    }

    if (valid.canHitHero) {
      return { type: 'attack', attackerUid: attacker.uid, target: { type: 'hero' } };
    }

    if (bestTarget) {
      return {
        type: 'attack',
        attackerUid: attacker.uid,
        target: { type: 'minion', uid: bestTarget.uid },
      };
    }
  }

  return { type: 'end_turn' };
}
