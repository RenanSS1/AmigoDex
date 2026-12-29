import { OPPONENT_PRESETS } from './cards';
import { createSeededRng, generateMatchSeed } from './seededRng';
import { hashSeedString } from './weeklyMutator';
import type {
  CardDefinition,
  ElementType,
  EvolutionStage,
  OpponentPreset,
} from './types';

export type TowerBuffKind =
  | 'heal'
  | 'type_stat'
  | 'rhythm'
  | 'robustness'
  | 'global_stat';

export interface TowerBuff {
  id: string;
  kind: TowerBuffKind;
  title: string;
  description: string;
  shortLabel: string;
  isRare?: boolean;
  healAmount?: number;
  maxHpBonus?: number;
  extraStartingMana?: number;
  element?: ElementType;
  stat?: 'atk' | 'hp';
  amount?: number;
}

export interface TowerBuffSummary {
  heroMaxHpBonus: number;
  extraStartingMana: number;
  globalAtkBonus: number;
  globalHpBonus: number;
  typeAtkBonus: Record<ElementType, number>;
  typeHpBonus: Record<ElementType, number>;
}

export interface TowerEnemyScaling {
  bonusHeroHp: number;
  bonusMinionAtk: number;
  bonusMinionHp: number;
}

export interface TowerDeckEntry {
  card: CardDefinition;
  stage: EvolutionStage;
}

export interface TowerFloorEncounter {
  floor: number;
  stageId: string;
  basePreset: OpponentPreset;
  battlePreset: OpponentPreset;
  enemyDeck: TowerDeckEntry[];
  scaling: TowerEnemyScaling;
}

export type TowerRunPhase = 'in_battle' | 'choose_buff';

export interface TowerRunState {
  runId: string;
  runSeed: number;
  currentFloor: number;
  floorsCleared: number;
  heroHp: number;
  maxHeroHp: number;
  buffs: TowerBuff[];
  phase: TowerRunPhase;
  pendingBuffChoices: TowerBuff[];
  lastPresetId?: string;
  deckId: string;
  deckCardIds: string[];
  deckAccessoryCardId: string | null;
  startedAt: string;
  updatedAt: string;
}

export const TOWER_STAGE_PREFIX = 'tower_floor_';
export const TOWER_RUN_STORAGE_KEY = 'amigodex_tower_run_v1';
export const TOWER_BEST_FLOOR_STORAGE_KEY = 'amigodex_tower_best_v1';
export const TOWER_STARTING_HERO_HP = 20;
export const TOWER_MAX_EXTRA_STARTING_MANA = 3;

export const TOWER_BUFF_CATALOG: readonly TowerBuff[] = [
  {
    id: 'heal_5',
    kind: 'heal',
    title: 'Cura de Andar',
    description: 'Recupera +5 HP do seu Herói (limitado ao HP máximo).',
    shortLabel: '+5 HP',
    healAmount: 5,
  },
  {
    id: 'type_tanque_atk',
    kind: 'type_stat',
    title: 'Vanguarda Afiada',
    description: 'Suas cartas Tanque ganham +1 ATQ nesta run.',
    shortLabel: 'Tanque +1 ATQ',
    element: 'tanque',
    stat: 'atk',
    amount: 1,
  },
  {
    id: 'type_tanque_hp',
    kind: 'type_stat',
    title: 'Muralha Viva',
    description: 'Suas cartas Tanque ganham +1 Vida nesta run.',
    shortLabel: 'Tanque +1 Vida',
    element: 'tanque',
    stat: 'hp',
    amount: 1,
  },
  {
    id: 'type_fisico_atk',
    kind: 'type_stat',
    title: 'Punhos de Ferro',
    description: 'Suas cartas Físico ganham +1 ATQ nesta run.',
    shortLabel: 'Físico +1 ATQ',
    element: 'fisico',
    stat: 'atk',
    amount: 1,
  },
  {
    id: 'type_fisico_hp',
    kind: 'type_stat',
    title: 'Fôlego de Luta',
    description: 'Suas cartas Físico ganham +1 Vida nesta run.',
    shortLabel: 'Físico +1 Vida',
    element: 'fisico',
    stat: 'hp',
    amount: 1,
  },
  {
    id: 'type_suporte_atk',
    kind: 'type_stat',
    title: 'Apoio Ofensivo',
    description: 'Suas cartas Suporte ganham +1 ATQ nesta run.',
    shortLabel: 'Suporte +1 ATQ',
    element: 'suporte',
    stat: 'atk',
    amount: 1,
  },
  {
    id: 'type_suporte_hp',
    kind: 'type_stat',
    title: 'Bastião Solidário',
    description: 'Suas cartas Suporte ganham +1 Vida nesta run.',
    shortLabel: 'Suporte +1 Vida',
    element: 'suporte',
    stat: 'hp',
    amount: 1,
  },
  {
    id: 'type_magia_atk',
    kind: 'type_stat',
    title: 'Pulso Arcano',
    description: 'Suas cartas Magia ganham +1 ATQ nesta run.',
    shortLabel: 'Magia +1 ATQ',
    element: 'magia',
    stat: 'atk',
    amount: 1,
  },
  {
    id: 'type_magia_hp',
    kind: 'type_stat',
    title: 'Aura Protetora',
    description: 'Suas cartas Magia ganham +1 Vida nesta run.',
    shortLabel: 'Magia +1 Vida',
    element: 'magia',
    stat: 'hp',
    amount: 1,
  },
  {
    id: 'rhythm_mana',
    kind: 'rhythm',
    title: 'Ritmo Acelerado',
    description: 'Começa todos os próximos andares com +1 Cristal de Poder no Turno 1 nesta run.',
    shortLabel: '+1 Poder T1',
    extraStartingMana: 1,
  },
  {
    id: 'robustness_2',
    kind: 'robustness',
    title: 'Robustez',
    description: 'Aumenta o HP máximo do Herói em +2 nesta run e cura +2 HP.',
    shortLabel: '+2 HP Máx',
    maxHpBonus: 2,
    healAmount: 2,
  },
  {
    id: 'global_hp_1',
    kind: 'global_stat',
    title: 'Vantagem Global: Vida',
    description: 'Todas as suas cartas ganham +1 Vida nesta run.',
    shortLabel: 'Global +1 Vida',
    stat: 'hp',
    amount: 1,
  },
  {
    id: 'global_atk_1_rare',
    kind: 'global_stat',
    title: 'Vantagem Global: Ataque',
    description: 'Raro! Todas as suas cartas ganham +1 ATQ nesta run.',
    shortLabel: 'Global +1 ATQ',
    isRare: true,
    stat: 'atk',
    amount: 1,
  },
] as const;

export function getTowerFloorStageId(floor: number): string {
  const safeFloor = Number.isFinite(floor) && floor >= 1 ? Math.floor(floor) : 1;
  return `${TOWER_STAGE_PREFIX}${safeFloor}`;
}

export function isTowerStageId(stageId?: string | null): boolean {
  return Boolean(stageId && stageId.startsWith(TOWER_STAGE_PREFIX));
}

export function getTowerBuffById(id: string): TowerBuff | undefined {
  return TOWER_BUFF_CATALOG.find((buff) => buff.id === id);
}

export function resolveCanonicalTowerBuff(buff: TowerBuff): TowerBuff {
  const canonical = getTowerBuffById(buff.id);
  if (canonical) {
    return { ...canonical };
  }
  return { ...buff };
}

export function countActiveTowerBuffs(buffs?: readonly TowerBuff[]): number {
  if (!buffs || buffs.length === 0) return 0;
  let count = 0;
  for (const raw of buffs) {
    const buff = resolveCanonicalTowerBuff(raw);
    if (buff.kind !== 'heal') {
      count += 1;
    }
  }
  return count;
}

const TOWER_ELEMENT_LABELS: Record<ElementType, string> = {
  tanque: 'Tanque',
  fisico: 'Físico',
  suporte: 'Suporte',
  magia: 'Magia',
};

export function formatStackedTowerBuffLabel(buff: TowerBuff, count: number): string {
  const resolved = resolveCanonicalTowerBuff(buff);
  if (count <= 1) return resolved.shortLabel;

  if (resolved.kind === 'type_stat' && resolved.element && resolved.stat) {
    const elLabel = TOWER_ELEMENT_LABELS[resolved.element];
    const total = Math.max(0, Math.floor(resolved.amount ?? 1)) * count;
    const statLabel = resolved.stat === 'atk' ? 'ATQ' : 'Vida';
    return `${elLabel} +${total} ${statLabel} (${count}x)`;
  }

  if (resolved.kind === 'global_stat' && resolved.stat) {
    const total = Math.max(0, Math.floor(resolved.amount ?? 1)) * count;
    const statLabel = resolved.stat === 'atk' ? 'ATQ' : 'Vida';
    return `Global +${total} ${statLabel} (${count}x)`;
  }

  if (resolved.kind === 'rhythm') {
    const total = Math.max(0, Math.floor(resolved.extraStartingMana ?? 1)) * count;
    return `+${total} Poder T1 (${count}x)`;
  }

  if (resolved.kind === 'robustness') {
    const total = Math.max(0, Math.floor(resolved.maxHpBonus ?? 2)) * count;
    return `+${total} HP Máx (${count}x)`;
  }

  return `${count}x ${resolved.shortLabel}`;
}

export function createEmptyTowerBuffSummary(): TowerBuffSummary {
  return {
    heroMaxHpBonus: 0,
    extraStartingMana: 0,
    globalAtkBonus: 0,
    globalHpBonus: 0,
    typeAtkBonus: { tanque: 0, fisico: 0, suporte: 0, magia: 0 },
    typeHpBonus: { tanque: 0, fisico: 0, suporte: 0, magia: 0 },
  };
}

export function aggregateTowerBuffs(
  buffs?: readonly TowerBuff[]
): TowerBuffSummary {
  const summary = createEmptyTowerBuffSummary();
  if (!buffs || buffs.length === 0) return summary;

  for (const rawBuff of buffs) {
    const buff = resolveCanonicalTowerBuff(rawBuff);
    if (buff.kind === 'robustness') {
      summary.heroMaxHpBonus += Math.max(0, Math.floor(buff.maxHpBonus ?? 0));
    } else if (buff.kind === 'rhythm') {
      summary.extraStartingMana += Math.max(0, Math.floor(buff.extraStartingMana ?? 0));
    } else if (buff.kind === 'global_stat') {
      const amount = Math.max(0, Math.floor(buff.amount ?? 0));
      if (buff.stat === 'atk') {
        summary.globalAtkBonus += amount;
      } else if (buff.stat === 'hp') {
        summary.globalHpBonus += amount;
      }
    } else if (buff.kind === 'type_stat' && buff.element) {
      const amount = Math.max(0, Math.floor(buff.amount ?? 0));
      if (buff.stat === 'atk') {
        summary.typeAtkBonus[buff.element] += amount;
      } else if (buff.stat === 'hp') {
        summary.typeHpBonus[buff.element] += amount;
      }
    }
  }

  return summary;
}

export function summarizeActiveTowerBuffs(
  buffs: readonly TowerBuff[]
): Array<{ buff: TowerBuff; count: number }> {
  const map = new Map<string, { buff: TowerBuff; count: number }>();
  for (const rawBuff of buffs) {
    const buff = resolveCanonicalTowerBuff(rawBuff);
    if (buff.kind === 'heal') continue;
    const existing = map.get(buff.id);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(buff.id, { buff, count: 1 });
    }
  }
  return Array.from(map.values());
}

export function getTowerEnemyScaling(floor: number): TowerEnemyScaling {
  const safeFloor = Number.isFinite(floor) && floor >= 1 ? Math.floor(floor) : 1;
  return {
    bonusHeroHp: Math.floor((safeFloor - 1) / 2) * 2,
    bonusMinionHp: Math.floor((safeFloor - 1) / 3),
    bonusMinionAtk: Math.floor((safeFloor - 1) / 4),
  };
}

function buildTowerEnemyDeckFromPreset(
  preset: OpponentPreset,
  catalog: readonly CardDefinition[]
): TowerDeckEntry[] {
  const deck: TowerDeckEntry[] = [];
  for (const slot of preset.team) {
    const card = catalog.find((c) => c.id === slot.cardId);
    if (!card) continue;
    deck.push({ card, stage: slot.stage });
    if (deck.length < 6) {
      deck.push({ card, stage: slot.stage });
    }
  }
  return deck;
}

export function getTowerFloorEncounter(
  runSeed: number,
  floor: number,
  catalog: readonly CardDefinition[],
  presets: readonly OpponentPreset[] = OPPONENT_PRESETS,
  previousPresetId?: string
): TowerFloorEncounter {
  const safeFloor = Number.isFinite(floor) && floor >= 1 ? Math.floor(floor) : 1;
  const rng = createSeededRng(
    hashSeedString(`amigodex:tower:${runSeed}:floor:${safeFloor}`)
  );

  let pool: readonly OpponentPreset[];
  if (safeFloor === 1) {
    const earlyPool = presets.filter(
      (p) => p.mode !== 'raid' && p.id !== 'creator_challenge'
    );
    pool = earlyPool.length > 0 ? earlyPool : presets;
  } else if (safeFloor <= 3) {
    const midPool = presets.filter((p) => p.id !== 'creator_challenge');
    pool = midPool.length > 0 ? midPool : presets;
  } else {
    pool = presets;
  }

  if (previousPresetId && pool.length > 1) {
    const nonRepeating = pool.filter((p) => p.id !== previousPresetId);
    if (nonRepeating.length > 0) {
      pool = nonRepeating;
    }
  }

  const presetIdx = Math.floor(rng() * pool.length) % pool.length;
  const basePreset = pool[presetIdx];
  const stageId = getTowerFloorStageId(safeFloor);
  const scaling = getTowerEnemyScaling(safeFloor);

  const scalingParts: string[] = [];
  if (scaling.bonusHeroHp > 0) scalingParts.push(`+${scaling.bonusHeroHp} HP Herói`);
  if (scaling.bonusMinionAtk > 0) scalingParts.push(`+${scaling.bonusMinionAtk} ATQ`);
  if (scaling.bonusMinionHp > 0) scalingParts.push(`+${scaling.bonusMinionHp} Vida`);

  const battlePreset: OpponentPreset = {
    id: stageId,
    name: basePreset.name,
    subtitle: `Torre Infinita · Andar ${safeFloor}`,
    mode: 'pve',
    difficultyLabel: `Andar ${safeFloor}`,
    rewardCoins: 0,
    rewardXp: 0,
    team: basePreset.team,
    description:
      scalingParts.length > 0
        ? `Inimigo escalonado (${scalingParts.join(' · ')}).`
        : 'Andar inicial da Torre Infinita.',
  };

  return {
    floor: safeFloor,
    stageId,
    basePreset,
    battlePreset,
    enemyDeck: buildTowerEnemyDeckFromPreset(basePreset, catalog),
    scaling,
  };
}

function getTowerBuffWeight(buff: TowerBuff): number {
  if (buff.isRare) return 0.35;
  if (buff.kind === 'type_stat') return 0.55;
  return 1.0;
}

export function rollTowerBuffChoices(params: {
  runSeed: number;
  floorCleared: number;
  heroHp: number;
  maxHeroHp: number;
  activeBuffs: readonly TowerBuff[];
  rng?: () => number;
}): TowerBuff[] {
  const rng =
    params.rng ??
    createSeededRng(
      hashSeedString(`amigodex:tower:${params.runSeed}:draft:${params.floorCleared}`)
    );
  const summary = aggregateTowerBuffs(params.activeBuffs);

  let pool = TOWER_BUFF_CATALOG.filter((buff) => {
    if (buff.kind === 'heal' && params.heroHp >= params.maxHeroHp) return false;
    if (
      buff.kind === 'rhythm' &&
      summary.extraStartingMana >= TOWER_MAX_EXTRA_STARTING_MANA
    ) {
      return false;
    }
    return true;
  });

  if (pool.length < 3) {
    pool = [...TOWER_BUFF_CATALOG];
  }

  const chosen: TowerBuff[] = [];
  let typeStatCount = 0;

  while (chosen.length < 3 && pool.length > 0) {
    const candidates =
      typeStatCount >= 2
        ? pool.filter((b) => b.kind !== 'type_stat')
        : pool;
    const activeCandidates = candidates.length > 0 ? candidates : pool;

    const totalWeight = activeCandidates.reduce(
      (sum, item) => sum + getTowerBuffWeight(item),
      0
    );
    let roll = rng() * totalWeight;
    let picked = activeCandidates[activeCandidates.length - 1];

    for (const candidate of activeCandidates) {
      roll -= getTowerBuffWeight(candidate);
      if (roll <= 0) {
        picked = candidate;
        break;
      }
    }

    chosen.push(picked);
    if (picked.kind === 'type_stat') {
      typeStatCount += 1;
    }
    pool = pool.filter((b) => b.id !== picked.id);
  }

  return chosen;
}

export function createTowerRun(params: {
  deckId: string;
  deckCardIds: string[];
  deckAccessoryCardId: string | null;
  runSeed?: number;
  now?: Date;
}): TowerRunState {
  const nowIso = (params.now ?? new Date()).toISOString();
  const runSeed =
    typeof params.runSeed === 'number' && Number.isFinite(params.runSeed)
      ? Math.max(1, Math.floor(params.runSeed))
      : generateMatchSeed();

  return {
    runId: `tower_${runSeed}_${Date.now().toString(36)}`,
    runSeed,
    currentFloor: 1,
    floorsCleared: 0,
    heroHp: TOWER_STARTING_HERO_HP,
    maxHeroHp: TOWER_STARTING_HERO_HP,
    buffs: [],
    phase: 'in_battle',
    pendingBuffChoices: [],
    deckId: params.deckId,
    deckCardIds: [...params.deckCardIds],
    deckAccessoryCardId: params.deckAccessoryCardId ?? null,
    startedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function completeTowerFloorVictory(
  run: TowerRunState,
  survivingHeroHp: number,
  options?: {
    lastPresetId?: string;
    rng?: () => number;
    now?: Date;
  }
): TowerRunState {
  const hydratedBuffs = run.buffs.map(resolveCanonicalTowerBuff);
  const effectiveMaxHp = Math.max(
    Math.floor(run.maxHeroHp),
    TOWER_STARTING_HERO_HP + aggregateTowerBuffs(hydratedBuffs).heroMaxHpBonus
  );
  const clampedHp = Math.min(
    effectiveMaxHp,
    Math.max(1, Math.floor(survivingHeroHp))
  );
  const floorsCleared = Math.max(run.floorsCleared, run.currentFloor);
  const choices = rollTowerBuffChoices({
    runSeed: run.runSeed,
    floorCleared: run.currentFloor,
    heroHp: clampedHp,
    maxHeroHp: effectiveMaxHp,
    activeBuffs: hydratedBuffs,
    rng: options?.rng,
  });

  return {
    ...run,
    floorsCleared,
    heroHp: clampedHp,
    maxHeroHp: effectiveMaxHp,
    buffs: hydratedBuffs,
    phase: 'choose_buff',
    pendingBuffChoices: choices,
    lastPresetId: options?.lastPresetId ?? run.lastPresetId,
    updatedAt: (options?.now ?? new Date()).toISOString(),
  };
}

export function advanceTowerRunWithBuff(
  run: TowerRunState,
  chosenBuff: TowerBuff,
  now?: Date
): TowerRunState {
  const normalizedBuff = resolveCanonicalTowerBuff(chosenBuff);
  const nextBuffs = [...run.buffs.map(resolveCanonicalTowerBuff), normalizedBuff];
  const baseMaxHp = Math.max(
    Math.floor(run.maxHeroHp),
    TOWER_STARTING_HERO_HP + aggregateTowerBuffs(run.buffs).heroMaxHpBonus
  );
  let nextMaxHp = Math.max(
    baseMaxHp +
      (normalizedBuff.kind === 'robustness'
        ? Math.max(0, Math.floor(normalizedBuff.maxHpBonus ?? 2))
        : 0),
    TOWER_STARTING_HERO_HP + aggregateTowerBuffs(nextBuffs).heroMaxHpBonus
  );
  let nextHeroHp = Math.min(nextMaxHp, Math.max(1, Math.floor(run.heroHp)));

  if (normalizedBuff.kind === 'heal') {
    nextHeroHp = Math.min(
      nextMaxHp,
      nextHeroHp + Math.max(0, Math.floor(normalizedBuff.healAmount ?? 5))
    );
  } else if (normalizedBuff.kind === 'robustness') {
    nextHeroHp = Math.min(
      nextMaxHp,
      nextHeroHp + Math.max(0, Math.floor(normalizedBuff.healAmount ?? 2))
    );
  }

  return {
    ...run,
    currentFloor: run.currentFloor + 1,
    heroHp: nextHeroHp,
    maxHeroHp: nextMaxHp,
    buffs: nextBuffs,
    phase: 'in_battle',
    pendingBuffChoices: [],
    updatedAt: (now ?? new Date()).toISOString(),
  };
}

function getUserStorageKey(userId: string): string {
  return userId.trim() || 'local';
}

function readJsonMap<T>(storageKey: string): Record<string, T> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, T>;
  } catch {
    return {};
  }
}

function isValidTowerBuff(value: unknown): value is TowerBuff {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    typeof rec.kind === 'string' &&
    typeof rec.title === 'string' &&
    typeof rec.description === 'string' &&
    typeof rec.shortLabel === 'string'
  );
}

function isValidTowerRunState(value: unknown): value is TowerRunState {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.runId === 'string' &&
    typeof rec.runSeed === 'number' &&
    Number.isFinite(rec.runSeed) &&
    typeof rec.currentFloor === 'number' &&
    Number.isFinite(rec.currentFloor) &&
    rec.currentFloor >= 1 &&
    typeof rec.floorsCleared === 'number' &&
    Number.isFinite(rec.floorsCleared) &&
    rec.floorsCleared >= 0 &&
    typeof rec.heroHp === 'number' &&
    Number.isFinite(rec.heroHp) &&
    rec.heroHp >= 1 &&
    typeof rec.maxHeroHp === 'number' &&
    Number.isFinite(rec.maxHeroHp) &&
    rec.maxHeroHp >= 1 &&
    Array.isArray(rec.buffs) &&
    rec.buffs.every(isValidTowerBuff) &&
    (rec.phase === 'in_battle' || rec.phase === 'choose_buff') &&
    Array.isArray(rec.pendingBuffChoices) &&
    rec.pendingBuffChoices.every(isValidTowerBuff) &&
    typeof rec.deckId === 'string' &&
    Array.isArray(rec.deckCardIds) &&
    rec.deckCardIds.every((id) => typeof id === 'string')
  );
}

export function loadActiveTowerRun(userId: string): TowerRunState | null {
  const map = readJsonMap<unknown>(TOWER_RUN_STORAGE_KEY);
  const entry = map[getUserStorageKey(userId)];
  if (!isValidTowerRunState(entry)) return null;
  const hydratedBuffs = entry.buffs.map(resolveCanonicalTowerBuff);
  const hydratedPending = entry.pendingBuffChoices.map(resolveCanonicalTowerBuff);
  const maxHeroHp = Math.max(
    1,
    Math.floor(entry.maxHeroHp),
    TOWER_STARTING_HERO_HP + aggregateTowerBuffs(hydratedBuffs).heroMaxHpBonus
  );
  return {
    ...entry,
    buffs: hydratedBuffs,
    pendingBuffChoices: hydratedPending,
    deckAccessoryCardId:
      typeof entry.deckAccessoryCardId === 'string' ? entry.deckAccessoryCardId : null,
    currentFloor: Math.floor(entry.currentFloor),
    floorsCleared: Math.floor(entry.floorsCleared),
    heroHp: Math.min(maxHeroHp, Math.max(1, Math.floor(entry.heroHp))),
    maxHeroHp,
  };
}

export function saveActiveTowerRun(userId: string, run: TowerRunState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const map = readJsonMap<TowerRunState>(TOWER_RUN_STORAGE_KEY);
    map[getUserStorageKey(userId)] = run;
    localStorage.setItem(TOWER_RUN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveTowerRun(userId: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const map = readJsonMap<TowerRunState>(TOWER_RUN_STORAGE_KEY);
    delete map[getUserStorageKey(userId)];
    localStorage.setItem(TOWER_RUN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage access errors
  }
}

export function loadLocalTowerBestFloor(userId: string): number {
  const map = readJsonMap<unknown>(TOWER_BEST_FLOOR_STORAGE_KEY);
  const raw = map[getUserStorageKey(userId)];
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) return 0;
  return Math.floor(raw);
}

export function saveLocalTowerBestFloor(userId: string, floor: number): number {
  const safeFloor = Number.isFinite(floor) && floor >= 1 ? Math.floor(floor) : 0;
  const key = getUserStorageKey(userId);
  const map = readJsonMap<number>(TOWER_BEST_FLOOR_STORAGE_KEY);
  const existing =
    typeof map[key] === 'number' && Number.isFinite(map[key]) && map[key] > 0
      ? Math.floor(map[key])
      : 0;
  const nextBest = Math.max(existing, safeFloor);
  if (nextBest > 0) {
    map[key] = nextBest;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(TOWER_BEST_FLOOR_STORAGE_KEY, JSON.stringify(map));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
  return nextBest;
}

export function clearLocalTowerState(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(TOWER_RUN_STORAGE_KEY);
    localStorage.removeItem(TOWER_BEST_FLOOR_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
