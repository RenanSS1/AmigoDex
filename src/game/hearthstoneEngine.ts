import { ELEMENT_LIST, SYNERGY_THRESHOLD } from './elements';
import { getScaledStats, toCompactAttack, toCompactHealth } from './evolution';
import type { CardDefinition, ElementType, EvolutionStage } from './types';

export type BattleSide = 'player' | 'enemy';

export const HEXTECH_CRYSTAL_CARD_ID = 'hextech_crystal_coin';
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
  autoHuntStacks: number;
  tankSynergyUsedThisTurn?: boolean;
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

export type HearthstoneEventKind =
  | 'passive'
  | 'synergy'
  | 'attack'
  | 'shield'
  | 'shield_break'
  | 'death'
  | 'keyword'
  | 'mana';

export interface HearthstoneEvent {
  id: number;
  targetUid: string;
  side: BattleSide;
  text: string;
  tone: 'buff' | 'heal' | 'damage' | 'synergy' | 'shield';
  sourceUid?: string;
  kind?: HearthstoneEventKind;
  badge?: string;
  shieldBroken?: boolean;
  killed?: boolean;
}

export interface HearthstoneMatchState {
  turnNumber: number;
  activeSide: BattleSide;
  firstSide: BattleSide;
  player: PlayerSideState;
  enemy: PlayerSideState;
  winner: BattleSide | null;
  log: string[];
  recentEvents: HearthstoneEvent[];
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

function makeHandCard(entry: DeckCardEntry, uid: string): HandCard {
  const scaled = getScaledStats(entry.card, entry.stage);
  return {
    uid,
    isCoin: false,
    cost: entry.card.cost,
    card: entry.card,
    stage: entry.stage,
    name: entry.card.name,
    attack: toCompactAttack(scaled.atk),
    hp: toCompactHealth(scaled.hp),
    taunt: isCardTaunt(entry.card),
    shield: isCardShield(entry.card),
    charge: isCardCharge(entry.card),
    primaryType: entry.card.primaryType,
    passiveName: entry.card.passiveName,
    passiveDesc: entry.card.passiveDesc,
  };
}

export function makeHextechCrystalCard(uid: string): HandCard {
  return {
    uid,
    isCoin: true,
    cost: 0,
    stage: 1,
    name: 'Cristal Hextech',
    attack: 0,
    hp: 0,
    taunt: false,
    shield: false,
    charge: false,
    primaryType: 'magia',
    passiveName: 'Cristal Hextech',
    passiveDesc: 'Concede +1 de Poder somente neste turno.',
  };
}

function pushEvent(
  events: HearthstoneEvent[],
  nextId: number,
  event: Omit<HearthstoneEvent, 'id'>
): { events: HearthstoneEvent[]; nextId: number } {
  return {
    events: [...events.slice(-12), { ...event, id: nextId }],
    nextId: nextId + 1,
  };
}

export function createHearthstoneMatch(params: {
  playerCards: DeckCardEntry[];
  enemyCards: DeckCardEntry[];
  playerGoesFirst?: boolean;
  rng?: () => number;
}): HearthstoneMatchState {
  const rng = params.rng ?? Math.random;
  const playerGoesFirst =
    typeof params.playerGoesFirst === 'boolean' ? params.playerGoesFirst : rng() < 0.5;
  const firstSide: BattleSide = playerGoesFirst ? 'player' : 'enemy';

  let uidCounter = 1;
  const pDeck = shuffleWithRng(
    params.playerCards.map((entry) => makeHandCard(entry, `p_c_${uidCounter++}`)),
    rng
  );
  const eDeck = shuffleWithRng(
    params.enemyCards.map((entry) => makeHandCard(entry, `e_c_${uidCounter++}`)),
    rng
  );

  const pDrawCount = playerGoesFirst ? 3 : 4;
  const eDrawCount = playerGoesFirst ? 4 : 3;

  const pHand = pDeck.splice(0, pDrawCount);
  const eHand = eDeck.splice(0, eDrawCount);

  if (!playerGoesFirst) {
    pHand.push(makeHextechCrystalCard(`p_coin_${uidCounter++}`));
  } else {
    eHand.push(makeHextechCrystalCard(`e_coin_${uidCounter++}`));
  }

  return {
    turnNumber: 1,
    activeSide: firstSide,
    firstSide,
    player: {
      heroHp: STARTING_HERO_HP,
      maxHeroHp: STARTING_HERO_HP,
      mana: playerGoesFirst ? 1 : 0,
      maxMana: playerGoesFirst ? 1 : 0,
      adminGuardUsed: false,
      deck: pDeck,
      hand: pHand,
      board: [],
      activeSynergies: [],
    },
    enemy: {
      heroHp: STARTING_HERO_HP,
      maxHeroHp: STARTING_HERO_HP,
      mana: playerGoesFirst ? 0 : 1,
      maxMana: playerGoesFirst ? 0 : 1,
      adminGuardUsed: false,
      deck: eDeck,
      hand: eHand,
      board: [],
      activeSynergies: [],
    },
    winner: null,
    log: [
      playerGoesFirst
        ? 'Você começa em 1º (3 cartas, 1/1 Poder).'
        : 'Inimigo começa em 1º! Você recebeu 4 cartas + Cristal Hextech.',
    ],
    recentEvents: [],
    nextUid: uidCounter,
  };
}

function getOtherSide(side: BattleSide): BattleSide {
  return side === 'player' ? 'enemy' : 'player';
}

export function isOutOfResources(
  sideState: Pick<PlayerSideState, 'board' | 'hand' | 'deck'>
): boolean {
  return (
    sideState.board.length === 0 &&
    sideState.hand.length === 0 &&
    sideState.deck.length === 0
  );
}

/**
 * Resolve o vencedor da partida após todos os efeitos pendentes da ação/fim de turno.
 * Condições de derrota:
 * 1) HP do Herói <= 0
 * 2) Sem recursos: campo vazio && mão vazia && deck vazio (derrota imediata)
 */
export function resolveMatchWinner(
  player: PlayerSideState,
  enemy: PlayerSideState,
  activeSide: BattleSide
): BattleSide | null {
  const playerLostByHp = player.heroHp <= 0;
  const enemyLostByHp = enemy.heroHp <= 0;

  if (playerLostByHp && enemyLostByHp) {
    return activeSide;
  }
  if (enemyLostByHp) return 'player';
  if (playerLostByHp) return 'enemy';

  const playerOutOfResources = isOutOfResources(player);
  const enemyOutOfResources = isOutOfResources(enemy);

  if (playerOutOfResources && enemyOutOfResources) {
    if (player.heroHp !== enemy.heroHp) {
      return player.heroHp > enemy.heroHp ? 'player' : 'enemy';
    }
    return activeSide;
  }
  if (enemyOutOfResources) return 'player';
  if (playerOutOfResources) return 'enemy';

  return null;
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
  events: HearthstoneEvent[],
  nextUid: number,
  log: string[]
): {
  sideState: PlayerSideState;
  events: HearthstoneEvent[];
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

export function endTurn(state: HearthstoneMatchState): HearthstoneMatchState {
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
      const nextHp = Math.min(targetAlly.maxHp, targetAlly.hp + 1);
      updatedEndingBoard[woundedIdx] = { ...targetAlly, hp: nextHp };
      const ev = pushEvent(events, nextUid, {
        targetUid: targetAlly.uid,
        side: endingSide,
        text: '+1 HP (Suporte)',
        tone: 'heal',
        kind: 'synergy',
        badge: 'SINERGIA',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else if (endingHeroHp < endingMaxHeroHp) {
      endingHeroHp = Math.min(endingMaxHeroHp, endingHeroHp + 1);
      const ev = pushEvent(events, nextUid, {
        targetUid: `${endingSide}_hero`,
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
  const winner = resolveMatchWinner(nextPlayer, nextEnemy, nextSide);
  const finalLog = appendOutOfResourcesLog(drawn.log, winner, nextPlayer, nextEnemy);

  return {
    ...state,
    turnNumber: nextTurnNumber,
    activeSide: nextSide,
    player: nextPlayer,
    enemy: nextEnemy,
    winner,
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
  passiveTone?: HearthstoneEvent['tone'];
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
  let passiveTone: HearthstoneEvent['tone'] | undefined;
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

  // Rafael Foscolo (Guarda Hextech): recebe -1 de dano de cartas Físico (mínimo 1)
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
  let nextShield: boolean = minion.shield;
  let triggeredAdminGuard = false;

  // Yago (fatalPrevented 1x por partida): evita dano fatal ficando com 1 de Vida e Escudo
  if (
    minion.card.characterSlug === 'yago' &&
    !options.sideAdminGuardUsed &&
    !adminGuardUsed &&
    nextHp <= 0
  ) {
    adminGuardUsed = true;
    triggeredAdminGuard = true;
    nextHp = 1;
    nextShield = true;
    passiveText = 'ADMIN! +ESCUDO';
    passiveTone = 'shield';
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
      shield: nextShield,
      adminGuardUsed,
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
  state: HearthstoneMatchState,
  handUid: string,
  rng: () => number = Math.random
): HearthstoneMatchState {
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

  // Cristal Hextech (Cost 0 -> +1 Mana this turn)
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
    const winner = resolveMatchWinner(nextPlayer, nextEnemy, side);
    const coinLog = appendOutOfResourcesLog(
      [
        `${side === 'player' ? 'Você' : 'Inimigo'} usou Cristal Hextech (+1 Poder).`,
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
      recentEvents: ev.events,
      nextUid: ev.nextId,
      log: coinLog,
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
    autoHuntStacks: 0,
    tankSynergyUsedThisTurn: false,
  };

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
  const winner = state.winner ?? resolveMatchWinner(nextPlayer, nextEnemy, side);
  const finalLog = appendOutOfResourcesLog(log, winner, nextPlayer, nextEnemy);

  return {
    ...state,
    player: nextPlayer,
    enemy: nextEnemy,
    winner,
    recentEvents: events,
    nextUid,
    log: finalLog,
  };
}

export function getValidAttackTargets(
  state: HearthstoneMatchState,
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
  state: HearthstoneMatchState,
  attackerUid: string,
  target: AttackTarget
): HearthstoneMatchState {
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
    const winner = resolveMatchWinner(nextPlayer, nextEnemy, side);
    const finalLog = appendOutOfResourcesLog(log, winner, nextPlayer, nextEnemy);

    return {
      ...state,
      player: nextPlayer,
      enemy: nextEnemy,
      winner,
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
  let defTone: HearthstoneEvent['tone'];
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

  // onKill: Erick Gordão (Mistura Borbulhante) ganha +1 de Ataque sempre que destrói uma carta inimiga
  if (
    updatedDefender.hp <= 0 &&
    updatedAttacker.hp > 0 &&
    updatedAttacker.card.characterSlug === 'erick_gordao'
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
    updatedDefender.card.characterSlug === 'erick_gordao'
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
  const winner = resolveMatchWinner(nextPlayer, nextEnemy, side);
  const finalLog = appendOutOfResourcesLog(log, winner, nextPlayer, nextEnemy);

  return {
    ...state,
    player: nextPlayer,
    enemy: nextEnemy,
    winner,
    recentEvents: events,
    nextUid,
    log: finalLog,
  };
}

export function hasAvailableAction(
  state: HearthstoneMatchState,
  side: BattleSide = state.activeSide
): boolean {
  if (state.winner || state.activeSide !== side) return false;
  const sideState = state[side];

  const canPlayCard = sideState.hand.some(
    (c) => sideState.mana >= c.cost && (c.isCoin || sideState.board.length < MAX_BOARD_SIZE)
  );
  if (canPlayCard) return true;

  return sideState.board.some(
    (m) =>
      !m.sleeping &&
      !m.hasAttackedThisTurn &&
      getEffectiveAttack(m, { board: sideState.board, isAttacking: true }) > 0
  );
}

export function chooseNextAiAction(state: HearthstoneMatchState): AiAction {
  if (state.winner || state.activeSide !== 'enemy') {
    return { type: 'end_turn' };
  }

  const enemyState = state.enemy;
  const playerState = state.player;

  // 1. Check if playing Cristal Hextech unlocks a stronger card right now
  const coin = enemyState.hand.find((c) => c.isCoin);
  const directPlayable = enemyState.hand.filter(
    (c) => !c.isCoin && c.cost <= enemyState.mana && enemyState.board.length < MAX_BOARD_SIZE
  );

  if (coin && enemyState.board.length < MAX_BOARD_SIZE) {
    const unlocksHigherCard = enemyState.hand.some(
      (c) => !c.isCoin && c.cost === enemyState.mana + 1
    );
    if (unlocksHigherCard) {
      return { type: 'play_card', handUid: coin.uid };
    }
  }

  // 2. Play best minion that fits current Mana & board cap (prefer completing 2+ synergy, Taunt, Charge)
  if (directPlayable.length > 0) {
    const currentCounts = getBoardTypeCounts(enemyState.board);
    const sorted = [...directPlayable].sort((a, b) => {
      const aSynergy = currentCounts[a.primaryType] === 1 ? 1.2 : 0;
      const bSynergy = currentCounts[b.primaryType] === 1 ? 1.2 : 0;
      const aBonus = (enemyState.heroHp <= 10 && a.taunt ? 2 : 0) + (a.charge ? 0.5 : 0) + aSynergy;
      const bBonus = (enemyState.heroHp <= 10 && b.taunt ? 2 : 0) + (b.charge ? 0.5 : 0) + bSynergy;
      return b.cost + bBonus - (a.cost + aBonus);
    });
    return { type: 'play_card', handUid: sorted[0].uid };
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
