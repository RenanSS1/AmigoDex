import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  concedeMatch,
  createArenaMatch,
  endTurn,
  executeAttack,
  playHandCard,
  type ArenaEvent,
  type ArenaMatchState,
  type AttackTarget,
  type BattleSide,
  type DeckCardEntry,
} from '../game/arenaEngine';
import {
  createSeededRng,
  generateMatchSeed,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from '../game/seededRng';
import { sanitizeAccessoryId, type SavedDeck } from '../game/decks';
import type { CardDefinition, EvolutionStage, UserCardState } from '../game/types';
import { supabase } from './supabase';

export const PVP_ACTIVE_ROOM_STORAGE_KEY = 'amigodex_pvp_active_room';
export const PVP_PENDING_INVITE_STORAGE_KEY = 'amigodex_pvp_pending_invite';
export const PVP_TURN_DURATION_SECONDS = 60;
export const PVP_MAX_CONSECUTIVE_TIMEOUTS = 2;

export function buildPvpDeckSnapshot(
  deck: Pick<SavedDeck, 'cardIds' | 'accessoryCardId'>,
  inventory: Record<string, UserCardState>,
  catalog: readonly CardDefinition[]
): PvpDeckSnapshot {
  const cleanAccessoryId = sanitizeAccessoryId(
    deck.accessoryCardId ?? null,
    inventory,
    catalog as CardDefinition[]
  );
  const stages: Record<string, number> = {};
  for (const id of deck.cardIds) {
    stages[id] = inventory[id]?.stage ?? 1;
  }
  if (cleanAccessoryId) {
    stages[cleanAccessoryId] = inventory[cleanAccessoryId]?.stage ?? 1;
  }
  return {
    cardIds: [...deck.cardIds],
    accessoryCardId: cleanAccessoryId,
    stages,
  };
}

export function buildPvpShareUrl(origin: string, code: string): string {
  const normalized = normalizeRoomCode(code);
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?sala=${normalized}`;
}

export function buildPvpWhatsAppUrl(origin: string, code: string): string {
  const normalized = normalizeRoomCode(code);
  const shareUrl = buildPvpShareUrl(origin, normalized);
  const text = `Bora um duelo no AmigoDex! Código da sala: ${normalized} — entre direto pelo link: ${shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function readSessionStorageCode(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const normalized = normalizeRoomCode(raw);
    return isValidRoomCode(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function writeSessionStorageCode(key: string, code: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const normalized = normalizeRoomCode(code);
    if (!isValidRoomCode(normalized)) return;
    window.sessionStorage.setItem(key, normalized);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

function removeSessionStorageCode(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function saveActivePvpRoomCode(code: string): void {
  writeSessionStorageCode(PVP_ACTIVE_ROOM_STORAGE_KEY, code);
}

export function loadActivePvpRoomCode(): string | null {
  return readSessionStorageCode(PVP_ACTIVE_ROOM_STORAGE_KEY);
}

export function clearActivePvpRoomCode(): void {
  removeSessionStorageCode(PVP_ACTIVE_ROOM_STORAGE_KEY);
}

export function savePendingPvpInviteCode(code: string): void {
  writeSessionStorageCode(PVP_PENDING_INVITE_STORAGE_KEY, code);
}

export function loadPendingPvpInviteCode(): string | null {
  return readSessionStorageCode(PVP_PENDING_INVITE_STORAGE_KEY);
}

export function clearPendingPvpInviteCode(): void {
  removeSessionStorageCode(PVP_PENDING_INVITE_STORAGE_KEY);
}

export type PvpRoomStatus = 'waiting' | 'playing' | 'finished' | 'abandoned';

export interface PvpDeckSnapshot {
  cardIds: string[];
  accessoryCardId: string | null;
  stages: Record<string, number>;
}

export interface PvpRoomRow {
  code: string;
  host_id: string;
  host_name: string;
  guest_id: string | null;
  guest_name: string | null;
  host_deck: PvpDeckSnapshot;
  guest_deck: PvpDeckSnapshot | null;
  seed: number;
  status: PvpRoomStatus;
  winner_id: string | null;
  created_at: string;
  updated_at: string;
}

export type PvpActionPayload =
  | { type: 'play_card'; handUid: string }
  | { type: 'attack'; attackerUid: string; target: AttackTarget }
  | { type: 'end_turn' }
  | { type: 'concede' };

export interface PvpActionRow {
  id: number;
  room_code: string;
  seq: number;
  actor_id: string;
  action: PvpActionPayload;
  created_at: string;
}

export interface PvpRoomCallbacks {
  onRoomUpdate?: (room: PvpRoomRow) => void;
  onAction?: (actionRow: PvpActionRow) => void;
  onDisconnect?: (status: string, err?: Error) => void;
}

const MAX_ROOM_CODE_RETRIES = 5;
const PVP_BROADCAST_EVENT = 'pvp_action';

function requireSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase não configurado neste ambiente. PvP online indisponível.');
  }
  return supabase;
}

async function requireAuthenticatedUserId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new Error(`Falha ao verificar sessão autenticada: ${error.message}`);
  }
  const userId = data.session?.user?.id;
  if (!userId) {
    throw new Error('Você precisa estar conectado com sua conta para jogar PvP online.');
  }
  return userId;
}

function getValidatedRoomCode(rawCode: string): string {
  const normalized = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(normalized)) {
    throw new Error('Código de sala inválido. Use 6 caracteres sem 0, O, 1 ou I.');
  }
  return normalized;
}

/**
 * Cria uma nova sala PvP com código curto único e seed determinística compartilhada.
 * Partidas PvP sempre concedem 0 moedas e 0 XP.
 */
export async function createPvpRoom(
  deckSnapshot: PvpDeckSnapshot,
  hostName: string
): Promise<PvpRoomRow> {
  const client = requireSupabaseClient();
  const hostId = await requireAuthenticatedUserId(client);
  const safeHostName = hostName.trim().slice(0, 40) || 'Desafiante';

  for (let attempt = 0; attempt < MAX_ROOM_CODE_RETRIES; attempt += 1) {
    const code = generateRoomCode();
    const seed = generateMatchSeed();

    const { data, error } = await client
      .from('pvp_rooms')
      .insert({
        code,
        host_id: hostId,
        host_name: safeHostName,
        host_deck: deckSnapshot,
        seed,
        status: 'waiting',
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505' && attempt < MAX_ROOM_CODE_RETRIES - 1) {
        continue;
      }
      throw new Error(`Erro ao criar sala PvP: ${error.message}`);
    }

    if (!data) {
      throw new Error('Erro ao criar sala PvP: resposta vazia do servidor.');
    }

    return data as PvpRoomRow;
  }

  throw new Error('Não foi possível gerar um código de sala único. Tente novamente.');
}

/**
 * Entra em uma sala PvP existente. Também permite reconexão segura se o mesmo convidado
 * já estiver vinculado à sala em andamento.
 */
export async function joinPvpRoom(
  code: string,
  deckSnapshot: PvpDeckSnapshot,
  guestName: string
): Promise<PvpRoomRow> {
  const client = requireSupabaseClient();
  const guestId = await requireAuthenticatedUserId(client);
  const normalizedCode = getValidatedRoomCode(code);
  const safeGuestName = guestName.trim().slice(0, 40) || 'Desafiante';

  const existing = await fetchPvpRoom(normalizedCode);
  if (!existing) {
    throw new Error('Sala não encontrada. Confira o código e tente novamente.');
  }

  if (existing.host_id === guestId) {
    throw new Error('Você já é o anfitrião desta sala.');
  }

  // Reconexão segura para o convidado que já entrou nesta partida
  if (existing.guest_id === guestId && existing.status === 'playing') {
    return existing;
  }

  if (existing.status !== 'waiting' || existing.guest_id !== null) {
    throw new Error('Esta sala já está cheia ou foi encerrada.');
  }

  const { data, error } = await client
    .from('pvp_rooms')
    .update({
      guest_id: guestId,
      guest_name: safeGuestName,
      guest_deck: deckSnapshot,
      status: 'playing',
      updated_at: new Date().toISOString(),
    })
    .eq('code', normalizedCode)
    .eq('status', 'waiting')
    .is('guest_id', null)
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao entrar na sala PvP: ${error.message}`);
  }

  if (!data) {
    throw new Error('Outro jogador acabou de entrar nesta sala.');
  }

  return data as PvpRoomRow;
}

/**
 * Busca os dados atuais da sala PvP (útil para entrada e reconexão do PWA).
 */
export async function fetchPvpRoom(code: string): Promise<PvpRoomRow | null> {
  const client = requireSupabaseClient();
  const normalizedCode = getValidatedRoomCode(code);

  const { data, error } = await client
    .from('pvp_rooms')
    .select('*')
    .eq('code', normalizedCode)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao carregar sala PvP: ${error.message}`);
  }

  return (data as PvpRoomRow | null) ?? null;
}

/**
 * Busca todo o histórico ordenado de ações da sala para reconexão determinística.
 */
export async function fetchPvpActions(code: string): Promise<PvpActionRow[]> {
  const client = requireSupabaseClient();
  const normalizedCode = getValidatedRoomCode(code);

  const { data, error } = await client
    .from('pvp_room_actions')
    .select('*')
    .eq('room_code', normalizedCode)
    .order('seq', { ascending: true });

  if (error) {
    throw new Error(`Erro ao carregar histórico de ações PvP: ${error.message}`);
  }

  return (data as PvpActionRow[] | null) ?? [];
}

/**
 * Persiste uma ação em `pvp_room_actions` (fonte da verdade para reconexão)
 * e envia broadcast via Supabase Realtime para resposta instantânea no oponente.
 */
export async function sendPvpAction(
  code: string,
  seq: number,
  action: PvpActionPayload,
  channel: RealtimeChannel
): Promise<PvpActionRow> {
  const client = requireSupabaseClient();
  const actorId = await requireAuthenticatedUserId(client);
  const normalizedCode = getValidatedRoomCode(code);

  const { data, error } = await client
    .from('pvp_room_actions')
    .insert({
      room_code: normalizedCode,
      seq,
      actor_id: actorId,
      action,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao registrar ação PvP (seq ${seq}): ${error.message}`);
  }

  if (!data) {
    throw new Error(`Erro ao registrar ação PvP (seq ${seq}): resposta vazia do servidor.`);
  }

  const row = data as PvpActionRow;

  try {
    const sendResult = await channel.send({
      type: 'broadcast',
      event: PVP_BROADCAST_EVENT,
      payload: row,
    });
    if (sendResult !== 'ok') {
      console.warn('[PvP Realtime] Broadcast retornou status não-ok:', sendResult);
    }
  } catch (err) {
    console.warn('[PvP Realtime] Falha ao enviar broadcast (ação já persistida no Postgres):', err);
  }

  return row;
}

/**
 * Encerra a sala PvP de forma idempotente (não recompensa moedas nem XP).
 */
export async function finishPvpRoom(
  code: string,
  winnerId: string | null,
  status: 'finished' | 'abandoned' = 'finished'
): Promise<PvpRoomRow | null> {
  const client = requireSupabaseClient();
  await requireAuthenticatedUserId(client);
  const normalizedCode = getValidatedRoomCode(code);

  const { data, error } = await client
    .from('pvp_rooms')
    .update({
      status,
      winner_id: winnerId,
      updated_at: new Date().toISOString(),
    })
    .eq('code', normalizedCode)
    .in('status', ['waiting', 'playing'])
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao finalizar sala PvP: ${error.message}`);
  }

  return (data as PvpRoomRow | null) ?? null;
}

/**
 * Inscreve no canal Realtime da sala (`pvp:<CODE>`) para mudanças em `pvp_rooms`
 * e broadcast instantâneo de ações.
 */
export function subscribeToPvpRoom(
  code: string,
  callbacks: PvpRoomCallbacks
): RealtimeChannel {
  const client = requireSupabaseClient();
  const normalizedCode = getValidatedRoomCode(code);

  const channel = client.channel(`pvp:${normalizedCode}`, {
    config: {
      broadcast: { self: false },
    },
  });

  channel
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'pvp_rooms',
        filter: `code=eq.${normalizedCode}`,
      },
      (payload) => {
        if (payload.new && callbacks.onRoomUpdate) {
          callbacks.onRoomUpdate(payload.new as PvpRoomRow);
        }
      }
    )
    .on('broadcast', { event: PVP_BROADCAST_EVENT }, (msg) => {
      const actionRow = msg?.payload as PvpActionRow | undefined;
      if (actionRow && callbacks.onAction) {
        callbacks.onAction(actionRow);
      }
    })
    .subscribe((status, err) => {
      if (
        (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') &&
        callbacks.onDisconnect
      ) {
        callbacks.onDisconnect(status, err);
      }
    });

  return channel;
}

/**
 * Remove a inscrição do canal Realtime com segurança.
 */
export async function unsubscribeFromPvpRoom(channel: RealtimeChannel): Promise<void> {
  if (!supabase) return;
  await supabase.removeChannel(channel);
}

function clampStage(rawStage: number | undefined): EvolutionStage {
  if (!rawStage || !Number.isFinite(rawStage)) return 1;
  const rounded = Math.round(rawStage);
  if (rounded <= 1) return 1;
  if (rounded >= 4) return 4;
  return rounded as EvolutionStage;
}

function resolveDeckSnapshotEntries(
  snapshot: PvpDeckSnapshot,
  catalogById: Map<string, CardDefinition>
): { cards: DeckCardEntry[]; accessory: DeckCardEntry | null } {
  const cards: DeckCardEntry[] = [];
  for (const cardId of snapshot.cardIds) {
    const card = catalogById.get(cardId);
    if (!card || card.cardKind === 'acessorio') continue;
    cards.push({
      card,
      stage: clampStage(snapshot.stages[cardId]),
    });
  }

  let accessory: DeckCardEntry | null = null;
  if (snapshot.accessoryCardId) {
    const accCard = catalogById.get(snapshot.accessoryCardId);
    if (accCard && accCard.cardKind === 'acessorio') {
      accessory = {
        card: accCard,
        stage: clampStage(snapshot.stages[accCard.id]),
      };
    }
  }

  return { cards, accessory };
}

function flipSide(side: BattleSide): BattleSide {
  return side === 'player' ? 'enemy' : 'player';
}

function mirrorTargetUid(targetUid: string): string {
  if (targetUid === 'player_hero') return 'enemy_hero';
  if (targetUid === 'enemy_hero') return 'player_hero';
  if (targetUid === 'player_mana') return 'enemy_mana';
  if (targetUid === 'enemy_mana') return 'player_mana';
  return targetUid;
}

function mirrorLogLine(line: string): string {
  return line
    .replace(/Herói inimigo/g, '__HERO_OPP__')
    .replace(/Herói aliado/g, 'Herói inimigo')
    .replace(/__HERO_OPP__/g, 'Herói aliado')
    .replace(/^Você começa em 1º/, '__FIRST_ME__')
    .replace(/^Inimigo começa em 1º! Você recebeu 4 cartas \+ Cristal de Poder\.$/, 'Você começa em 1º (3 cartas, 1/1 Poder).')
    .replace(/^__FIRST_ME__.*$/, 'Inimigo começa em 1º! Você recebeu 4 cartas + Cristal de Poder.')
    .replace(/\bVocê\b/g, '__ACTOR_ME__')
    .replace(/\bInimigo\b/g, 'Você')
    .replace(/\bOponente\b/g, 'Você')
    .replace(/__ACTOR_ME__/g, 'Inimigo');
}

function mirrorEvent(ev: ArenaEvent): ArenaEvent {
  return {
    ...ev,
    side: flipSide(ev.side),
    targetUid: mirrorTargetUid(ev.targetUid),
  };
}

/**
 * Espelha uma partida canônica (host = `player`, guest = `enemy`) para a visão do guest.
 * Preserva todos os UIDs de cartas/lacaios para consistência determinística de ações.
 */
export function mirrorArenaMatchState(state: ArenaMatchState): ArenaMatchState {
  return {
    ...state,
    activeSide: flipSide(state.activeSide),
    firstSide: flipSide(state.firstSide),
    player: state.enemy,
    enemy: state.player,
    winner: state.winner ? flipSide(state.winner) : null,
    log: state.log.map(mirrorLogLine),
    recentEvents: state.recentEvents.map(mirrorEvent),
  };
}

/**
 * Helper puro que reconstrói o `ArenaMatchState` determinístico a partir de
 * `(room, actions, myUserId, catalog)`, garantindo espelhamento exato onde
 * `player` = eu e `enemy` = oponente em ambos os clientes.
 *
 * A simulação sempre roda de forma canônica (host = `player`, guest = `enemy`)
 * usando uma única instância de `createSeededRng(room.seed)` para que ordem de
 * embaralhamento, moeda inicial, RNG de passivas e UIDs fiquem 100% idênticos.
 */
export function reconstructPvpMatchState(
  room: PvpRoomRow,
  actions: readonly Pick<PvpActionRow, 'seq' | 'actor_id' | 'action'>[],
  myUserId: string,
  catalog: readonly CardDefinition[]
): ArenaMatchState | null {
  if (!room.guest_id || !room.guest_deck) {
    return null;
  }

  const isHost = myUserId === room.host_id;
  const isGuest = myUserId === room.guest_id;
  if (!isHost && !isGuest) {
    return null;
  }

  const catalogById = new Map<string, CardDefinition>();
  for (const card of catalog) {
    catalogById.set(card.id, card);
  }

  const hostDeck = resolveDeckSnapshotEntries(room.host_deck, catalogById);
  const guestDeck = resolveDeckSnapshotEntries(room.guest_deck, catalogById);

  const rng = createSeededRng(room.seed);
  let state = createArenaMatch({
    playerCards: hostDeck.cards,
    playerAccessory: hostDeck.accessory,
    enemyCards: guestDeck.cards,
    enemyAccessory: guestDeck.accessory,
    rng,
  });

  // Deduplica por seq e ordena de forma crescente
  const bySeq = new Map<number, Pick<PvpActionRow, 'seq' | 'actor_id' | 'action'>>();
  for (const entry of actions) {
    bySeq.set(entry.seq, entry);
  }
  const orderedActions = Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);

  for (const entry of orderedActions) {
    if (state.winner) break;

    let actorSide: BattleSide | null = null;
    if (entry.actor_id === room.host_id) {
      actorSide = 'player';
    } else if (entry.actor_id === room.guest_id) {
      actorSide = 'enemy';
    } else {
      continue;
    }

    const action = entry.action;
    if (action.type === 'concede') {
      state = concedeMatch(state, actorSide);
      continue;
    }

    if (state.activeSide !== actorSide) {
      continue;
    }

    if (action.type === 'play_card') {
      state = playHandCard(state, action.handUid, rng);
    } else if (action.type === 'attack') {
      state = executeAttack(state, action.attackerUid, action.target);
    } else if (action.type === 'end_turn') {
      state = endTurn(state);
    }
  }

  // Em caso de sala finalizada/abandonada com vencedor definido sem ação final no log
  if (
    !state.winner &&
    (room.status === 'finished' || room.status === 'abandoned') &&
    room.winner_id
  ) {
    if (room.winner_id === room.host_id) {
      state = concedeMatch(state, 'enemy');
    } else if (room.winner_id === room.guest_id) {
      state = concedeMatch(state, 'player');
    }
  }

  return isHost ? state : mirrorArenaMatchState(state);
}
