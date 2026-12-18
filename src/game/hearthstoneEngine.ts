import { EFFECTIVENESS_MATRIX } from './elements';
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
  secondaryType?: ElementType;
  passiveName: string;
  passiveDesc: string;
  adminGuardUsed: boolean;
  autoHuntStacks: number;
}

export interface PlayerSideState {
  heroHp: number;
  maxHeroHp: number;
  mana: number;
  maxMana: number;
  fatigueCount: number;
  adminGuardUsed: boolean;
  deck: HandCard[];
  hand: HandCard[];
  board: BoardMinion[];
}

export interface HearthstoneEvent {
  id: number;
  targetUid: string;
  side: BattleSide;
  text: string;
  tone: 'buff' | 'heal' | 'damage' | 'elemental' | 'fatigue' | 'shield';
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

export function isCardTaunt(card: Pick<CardDefinition, 'hasTaunt' | 'primaryType' | 'secondaryType'>): boolean {
  return Boolean(card.hasTaunt || card.primaryType === 'tanque' || card.secondaryType === 'tanque');
}

export function isCardShield(card: Pick<CardDefinition, 'hasShield'>): boolean {
  return Boolean(card.hasShield);
}

export function isCardCharge(card: Pick<CardDefinition, 'hasCharge'>): boolean {
  return Boolean(card.hasCharge);
}

export function hasCardType(
  card: Pick<CardDefinition, 'primaryType' | 'secondaryType'>,
  type: ElementType
): boolean {
  return card.primaryType === type || card.secondaryType === type;
}

/**
 * Ataque efetivo dinâmico na mesa (inclui bônus condicionais como Victor: +1 ATQ com HP > metade).
 */
export function getPassiveAtkBonus(minion: Pick<BoardMinion, 'card' | 'hp' | 'maxHp'>): number {
  if (minion.card.characterSlug === 'victor' && minion.hp > minion.maxHp / 2) {
    return 1;
  }
  return 0;
}

export function getEffectiveAttack(minion: Pick<BoardMinion, 'card' | 'attack' | 'hp' | 'maxHp'>): number {
  return minion.attack + getPassiveAtkBonus(minion);
}

export function getElementalBonus(attackerType: ElementType, defenderType: ElementType): number {
  return EFFECTIVENESS_MATRIX[attackerType]?.[defenderType] === 1.5 ? 1 : 0;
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
    primaryType: 'hype',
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
      fatigueCount: 0,
      adminGuardUsed: false,
      deck: pDeck,
      hand: pHand,
      board: [],
    },
    enemy: {
      heroHp: STARTING_HERO_HP,
      maxHeroHp: STARTING_HERO_HP,
      mana: playerGoesFirst ? 0 : 1,
      maxMana: playerGoesFirst ? 0 : 1,
      fatigueCount: 0,
      adminGuardUsed: false,
      deck: eDeck,
      hand: eHand,
      board: [],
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

function drawCardForSide(
  sideState: PlayerSideState,
  sideName: BattleSide,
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
    const nextFatigue = sideState.fatigueCount + 1;
    const nextHp = Math.max(0, sideState.heroHp - nextFatigue);
    const ev = pushEvent(events, nextUid, {
      targetUid: `${sideName}_hero`,
      side: sideName,
      text: `-${nextFatigue} Fadiga`,
      tone: 'fatigue',
    });
    return {
      sideState: {
        ...sideState,
        heroHp: nextHp,
        fatigueCount: nextFatigue,
      },
      events: ev.events,
      nextUid: ev.nextId,
      log: [
        `${sideName === 'player' ? 'Você' : 'Inimigo'} sofreu ${nextFatigue} de dano de fadiga!`,
        ...log,
      ].slice(0, 12),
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
    if (m.card.characterSlug === 'matheus_jean' && m.hp < m.maxHp) {
      const nextHp = Math.min(m.maxHp, m.hp + 1);
      const ev = pushEvent(events, nextUid, {
        targetUid: m.uid,
        side: endingSide,
        text: '+1 HP',
        tone: 'heal',
      });
      events = ev.events;
      nextUid = ev.nextId;
      return {
        ...m,
        hp: nextHp,
      };
    }
    if (m.card.characterSlug === 'maga' && endingHeroHp < endingMaxHeroHp) {
      endingHeroHp = Math.min(endingMaxHeroHp, endingHeroHp + 1);
      const evHero = pushEvent(events, nextUid, {
        targetUid: `${endingSide}_hero`,
        side: endingSide,
        text: '+1 HP',
        tone: 'heal',
      });
      events = evHero.events;
      nextUid = evHero.nextId;
      const evMinion = pushEvent(events, nextUid, {
        targetUid: m.uid,
        side: endingSide,
        text: '+1 HP Herói',
        tone: 'heal',
      });
      events = evMinion.events;
      nextUid = evMinion.nextId;
    }
    return m;
  });

  const updatedEndingState: PlayerSideState = {
    ...state[endingSide],
    heroHp: endingHeroHp,
    board: updatedEndingBoard,
  };

  // Start of next turn: +1 maxMana (cap 10), refill mana, wake minions, draw 1 card
  const incomingRaw = state[nextSide];
  const nextMaxMana = Math.min(MAX_MANA, incomingRaw.maxMana + 1);
  const wokenBoard = incomingRaw.board.map((m) => ({
    ...m,
    sleeping: false,
    hasAttackedThisTurn: false,
  }));

  const drawn = drawCardForSide(
    {
      ...incomingRaw,
      maxMana: nextMaxMana,
      mana: nextMaxMana,
      board: wokenBoard,
    },
    nextSide,
    events,
    nextUid,
    log
  );

  const nextTurnNumber = nextSide === state.firstSide ? state.turnNumber + 1 : state.turnNumber;
  const winner: BattleSide | null = drawn.sideState.heroHp <= 0 ? endingSide : null;

  return {
    ...state,
    turnNumber: nextTurnNumber,
    activeSide: nextSide,
    [endingSide]: updatedEndingState,
    [nextSide]: drawn.sideState,
    winner,
    recentEvents: drawn.events,
    nextUid: drawn.nextUid,
    log: drawn.log,
  };
}

function applyMinionDamage(
  minion: BoardMinion,
  rawDamage: number,
  attackerCard?: Pick<CardDefinition, 'primaryType' | 'secondaryType'>,
  sideAdminGuardUsed: boolean = false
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

  let effectiveDamage = rawDamage;
  let passiveText: string | undefined;
  let passiveTone: HearthstoneEvent['tone'] | undefined;

  // Davisão: reduz em 1 o dano recebido de cartas Caos ou Hype
  if (
    minion.card.characterSlug === 'davisao' &&
    attackerCard &&
    (hasCardType(attackerCard, 'caos') || hasCardType(attackerCard, 'hype'))
  ) {
    effectiveDamage = Math.max(0, effectiveDamage - 1);
    passiveText = '-1 GARRAFINHA';
    passiveTone = 'shield';
  }

  // Rafael Foscolo: recebe -1 de dano de cartas Caos
  if (
    minion.card.characterSlug === 'rafael_foscolo' &&
    attackerCard &&
    hasCardType(attackerCard, 'caos')
  ) {
    effectiveDamage = Math.max(0, effectiveDamage - 1);
    passiveText = '-1 GUARDA';
    passiveTone = 'shield';
  }

  if (effectiveDamage <= 0) {
    return {
      updated: minion,
      damageTaken: 0,
      passiveText,
      passiveTone,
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

  let nextHp = minion.hp - effectiveDamage;
  let adminGuardUsed = minion.adminGuardUsed;
  let nextShield: boolean = minion.shield;
  let triggeredAdminGuard = false;

  // Yago (fatalPrevented 1x por partida): evita dano fatal ficando com 1 de Vida e Escudo
  if (
    minion.card.characterSlug === 'yago' &&
    !sideAdminGuardUsed &&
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

  // Pinto (onSurviveDamage): ao sobreviver a ataque de Caos ou Hype, cura +1 de Vida
  if (
    minion.card.characterSlug === 'pinto' &&
    nextHp > 0 &&
    attackerCard &&
    (hasCardType(attackerCard, 'caos') || hasCardType(attackerCard, 'hype'))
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
    });
    return {
      ...state,
      [side]: {
        ...sideState,
        mana: nextMana,
        hand: nextHand,
      },
      recentEvents: ev.events,
      nextUid: ev.nextId,
      log: [
        `${side === 'player' ? 'Você' : 'Inimigo'} usou Cristal Hextech (+1 Poder).`,
        ...log,
      ].slice(0, 12),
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
    secondaryType: handCard.card.secondaryType,
    passiveName: handCard.passiveName,
    passiveDesc: handCard.passiveDesc,
    adminGuardUsed: false,
    autoHuntStacks: 0,
  };

  let nextHeroHp = sideState.heroHp;
  let nextSideBoard = [...sideState.board];
  let nextOppBoard = [...oppState.board];
  let nextOppAdminUsed = oppState.adminGuardUsed;
  const slug = minion.card.characterSlug;

  // Keyword visual feedback on entry
  if (hasCharge) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      side,
      text: 'INVESTIDA!',
      tone: 'buff',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  if (startsWithShield) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      side,
      text: 'ESCUDO!',
      tone: 'shield',
    });
    events = ev.events;
    nextUid = ev.nextId;
  }

  // onPlay triggers
  if (slug === 'victor' && minion.hp > minion.maxHp / 2) {
    const ev = pushEvent(events, nextUid, {
      targetUid: minion.uid,
      side,
      text: '+1 ATQ',
      tone: 'buff',
    });
    events = ev.events;
    nextUid = ev.nextId;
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
        side,
        text: 'SHINY +1/+1',
        tone: 'buff',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else {
      nextHeroHp = Math.min(sideState.maxHeroHp, nextHeroHp + 2);
      const evHero = pushEvent(events, nextUid, {
        targetUid: `${side}_hero`,
        side,
        text: '+2 HP',
        tone: 'heal',
      });
      events = evHero.events;
      nextUid = evHero.nextId;
      const evMinion = pushEvent(events, nextUid, {
        targetUid: minion.uid,
        side,
        text: '+2 HP Herói',
        tone: 'heal',
      });
      events = evMinion.events;
      nextUid = evMinion.nextId;
    }
  } else if (slug === 'vinicius_cintra') {
    let bestIdx = -1;
    let lowestHpRatio = 1;
    nextSideBoard.forEach((ally, idx) => {
      if (ally.hp < ally.maxHp) {
        const ratio = ally.hp / ally.maxHp;
        if (bestIdx === -1 || ratio < lowestHpRatio) {
          lowestHpRatio = ratio;
          bestIdx = idx;
        }
      }
    });

    if (bestIdx !== -1) {
      const targetAlly = nextSideBoard[bestIdx];
      const healedAmount = Math.min(2, targetAlly.maxHp - targetAlly.hp);
      nextSideBoard[bestIdx] = { ...targetAlly, hp: targetAlly.hp + healedAmount };
      const ev = pushEvent(events, nextUid, {
        targetUid: targetAlly.uid,
        side,
        text: `+${healedAmount} HP`,
        tone: 'heal',
      });
      events = ev.events;
      nextUid = ev.nextId;
    } else {
      const healedHero = Math.min(2, sideState.maxHeroHp - nextHeroHp);
      nextHeroHp += healedHero;
      const ev = pushEvent(events, nextUid, {
        targetUid: `${side}_hero`,
        side,
        text: '+2 HP',
        tone: 'heal',
      });
      events = ev.events;
      nextUid = ev.nextId;
    }
  } else if (slug === 'renan_sousa' && !minion.card.isPromo) {
    // Renan Sousa (Comum): Entrada: causa 1 de dano a uma carta inimiga aleatória
    if (nextOppBoard.length > 0) {
      const targetIdx = Math.floor(rng() * nextOppBoard.length);
      const target = nextOppBoard[targetIdx];
      const hit = applyMinionDamage(target, 1, minion.card, nextOppAdminUsed);
      if (hit.triggeredAdminGuard) nextOppAdminUsed = true;
      const ev = pushEvent(events, nextUid, {
        targetUid: target.uid,
        side: oppSide,
        text: hit.passiveText ? hit.passiveText : '-1',
        tone: hit.passiveTone ?? 'damage',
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
    // Renan Sousa (Mítica Exclusiva): Entrada: causa 1 de dano em TODAS as cartas inimigas e ganha Escudo
    const survivingOpp: BoardMinion[] = [];
    for (const target of nextOppBoard) {
      const hit = applyMinionDamage(target, 1, minion.card, nextOppAdminUsed);
      if (hit.triggeredAdminGuard) nextOppAdminUsed = true;
      const ev = pushEvent(events, nextUid, {
        targetUid: target.uid,
        side: oppSide,
        text: hit.passiveText ? hit.passiveText : '-1',
        tone: hit.passiveTone ?? 'damage',
      });
      events = ev.events;
      nextUid = ev.nextId;
      if (hit.updated.hp > 0) {
        survivingOpp.push(hit.updated);
      }
    }
    nextOppBoard = survivingOpp;
  }

  nextSideBoard = [...nextSideBoard, minion];

  log = [
    `${side === 'player' ? 'Você' : 'Inimigo'} invocou ${minion.name} (${minion.cost} Poder).`,
    ...log,
  ].slice(0, 12);

  return {
    ...state,
    [side]: {
      ...sideState,
      heroHp: nextHeroHp,
      mana: nextMana,
      hand: nextHand,
      board: nextSideBoard,
    },
    [oppSide]: {
      ...oppState,
      adminGuardUsed: nextOppAdminUsed,
      board: nextOppBoard,
    },
    recentEvents: events,
    nextUid,
    log,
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
    getEffectiveAttack(attacker) <= 0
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
  const attackerEffectiveAtk = getEffectiveAttack(attacker);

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
      side: oppSide,
      text: `-${attackerEffectiveAtk}`,
      tone: 'damage',
    });

    log = [
      `${attacker.name} atacou o Herói ${oppSide === 'enemy' ? 'inimigo' : 'aliado'} (-${attackerEffectiveAtk} HP).`,
      ...log,
    ].slice(0, 12);

    return {
      ...state,
      [side]: { ...sideState, board: nextBoard },
      [oppSide]: { ...oppState, heroHp: nextOppHeroHp },
      winner: nextOppHeroHp <= 0 ? side : null,
      recentEvents: ev.events,
      nextUid: ev.nextId,
      log,
    };
  }

  if (!valid.minionUids.includes(target.uid)) return state;
  const defenderIdx = oppState.board.findIndex((m) => m.uid === target.uid);
  if (defenderIdx === -1) return state;
  const defender = oppState.board[defenderIdx];

  const elementalBonus = getElementalBonus(attacker.primaryType, defender.primaryType);
  const jukaAtkBonus =
    attacker.card.characterSlug === 'juka' &&
    (hasCardType(defender.card, 'grind') || hasCardType(defender.card, 'tanque'))
      ? 1
      : 0;
  const jukaRetaliationBonus =
    defender.card.characterSlug === 'juka' &&
    (hasCardType(attacker.card, 'grind') || hasCardType(attacker.card, 'tanque'))
      ? 1
      : 0;

  const dmgToDefender = attackerEffectiveAtk + elementalBonus + jukaAtkBonus;
  const dmgToAttacker = getEffectiveAttack(defender) + jukaRetaliationBonus;

  const defHit = applyMinionDamage(defender, dmgToDefender, attacker.card, oppState.adminGuardUsed);
  const atkHit = applyMinionDamage(attacker, dmgToAttacker, defender.card, sideState.adminGuardUsed);

  const nextSideAdminUsed = sideState.adminGuardUsed || atkHit.triggeredAdminGuard;
  const nextOppAdminUsed = oppState.adminGuardUsed || defHit.triggeredAdminGuard;

  let defText: string;
  let defTone: HearthstoneEvent['tone'];
  if (defHit.shieldBroken || defHit.triggeredAdminGuard || defHit.passiveText) {
    defText = defHit.passiveText!;
    defTone = defHit.passiveTone ?? 'shield';
  } else if (elementalBonus > 0 || jukaAtkBonus > 0) {
    defText = `-${defHit.damageTaken} (+${elementalBonus + jukaAtkBonus})`;
    defTone = 'elemental';
  } else {
    defText = `-${defHit.damageTaken}`;
    defTone = 'damage';
  }

  const evDef = pushEvent(events, nextUid, {
    targetUid: defender.uid,
    side: oppSide,
    text: defText,
    tone: defTone,
  });
  events = evDef.events;
  nextUid = evDef.nextId;

  if (dmgToAttacker > 0) {
    const evAtk = pushEvent(events, nextUid, {
      targetUid: attacker.uid,
      side,
      text: atkHit.passiveText ? atkHit.passiveText : `-${atkHit.damageTaken}`,
      tone: atkHit.passiveTone ?? 'damage',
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
      side,
      text: '+1 ATQ',
      tone: 'buff',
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
      side: oppSide,
      text: '+1 ATQ',
      tone: 'buff',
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

  return {
    ...state,
    [side]: { ...sideState, adminGuardUsed: nextSideAdminUsed, board: nextSideBoard },
    [oppSide]: { ...oppState, adminGuardUsed: nextOppAdminUsed, board: nextOppBoard },
    recentEvents: events,
    nextUid,
    log,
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
    (m) => !m.sleeping && !m.hasAttackedThisTurn && getEffectiveAttack(m) > 0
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

  // 2. Play best minion that fits current Mana & board cap (prefer Charge/Taunt when relevant)
  if (directPlayable.length > 0) {
    const sorted = [...directPlayable].sort((a, b) => {
      const aBonus = (enemyState.heroHp <= 10 && a.taunt ? 2 : 0) + (a.charge ? 0.5 : 0);
      const bBonus = (enemyState.heroHp <= 10 && b.taunt ? 2 : 0) + (b.charge ? 0.5 : 0);
      return b.cost + bBonus - (a.cost + aBonus);
    });
    return { type: 'play_card', handUid: sorted[0].uid };
  }

  // 3. Ready attackers
  const readyAttackers = enemyState.board.filter(
    (m) => !m.sleeping && !m.hasAttackedThisTurn && getEffectiveAttack(m) > 0
  );
  if (readyAttackers.length > 0) {
    const attacker = readyAttackers[0];
    const attackerAtk = getEffectiveAttack(attacker);
    const valid = getValidAttackTargets(state, attacker.uid);

    // Check lethal on Hero if allowed
    if (valid.canHitHero) {
      const totalReadyAtk = readyAttackers.reduce((sum, m) => sum + getEffectiveAttack(m), 0);
      if (totalReadyAtk >= playerState.heroHp) {
        return { type: 'attack', attackerUid: attacker.uid, target: { type: 'hero' } };
      }
    }

    // Evaluate favorable minion trades
    const candidateMinions = playerState.board.filter((m) => valid.minionUids.includes(m.uid));
    let bestTarget: BoardMinion | null = null;
    let bestScore = -999;

    for (const target of candidateMinions) {
      const bonus =
        getElementalBonus(attacker.primaryType, target.primaryType) +
        (attacker.card.characterSlug === 'juka' &&
        (hasCardType(target.card, 'grind') || hasCardType(target.card, 'tanque'))
          ? 1
          : 0);
      const targetAtk = getEffectiveAttack(target);
      const killsTarget = !target.shield && attackerAtk + bonus >= target.hp;
      const attackerSurvives = attacker.shield || targetAtk < attacker.hp;

      let score = 0;
      if (target.shield) score = attackerAtk <= 2 ? 32 : 12; // pop shield with small attacker!
      else if (killsTarget && attackerSurvives) score = 50 + targetAtk * 3 + target.cost;
      else if (killsTarget) score = 20 + target.cost - attacker.cost;
      else if (attackerSurvives) score = 8 + bonus * 4;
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
