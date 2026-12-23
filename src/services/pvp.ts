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
export const PVP_OPEN_ROOM_TTL_MS = 15 * 60 * 1000;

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
  is_public?: boolean;
  winner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PvpRankingEntry {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  level: number;
  winsPvp: number;
}

export interface OpenPvpRoom {
  code: string;
  hostId: string;
  hostName: string;
  createdAt: string;
}

export interface RecentPvpMatch {
  roomId: string;
  winnerId: string;
  winnerName: string;
  loserName: string;
  finishedAt: string;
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

export const PVP_EMOTE_DISPLAY_MS = 2500;
export const PVP_EMOTE_COOLDOWN_MS = 3000;

export type PvpEmoteId = 'nice_play' | 'fregues' | 'eita' | 'gg';

export interface PvpEmoteDefinition {
  id: PvpEmoteId;
  emoji: string;
  label: string;
}

export const PVP_EMOTES: readonly PvpEmoteDefinition[] = [
  { id: 'nice_play', emoji: '👏', label: 'Boa jogada' },
  { id: 'fregues', emoji: '😂', label: 'Freguês' },
  { id: 'eita', emoji: '😱', label: 'Eita!' },
  { id: 'gg', emoji: '🫡', label: 'GG' },
] as const;

export interface PvpEmotePayload {
  emoteId: PvpEmoteId;
  senderId: string;
  sentAt: number;
}

export type PvpRematchStatus =
  | 'idle'
  | 'waiting_opponent'
  | 'opponent_requested'
  | 'starting'
  | 'declined';

export type PvpRematchEvent =
  | 'local_request'
  | 'remote_request'
  | 'remote_declined'
  | 'reset';

export interface PvpRematchSignalPayload {
  senderId: string;
}

export interface PvpRematchStartPayload {
  roomCode: string;
  senderId: string;
}

export function getPvpEmoteById(id: unknown): PvpEmoteDefinition | null {
  if (typeof id !== 'string') return null;
  return PVP_EMOTES.find((item) => item.id === id) ?? null;
}

export function canSendPvpEmote(
  lastSentAtMs: number | null,
  nowMs: number = Date.now()
): { allowed: boolean; remainingMs: number } {
  if (lastSentAtMs === null || !Number.isFinite(lastSentAtMs)) {
    return { allowed: true, remainingMs: 0 };
  }
  const elapsed = Math.max(0, nowMs - lastSentAtMs);
  if (elapsed >= PVP_EMOTE_COOLDOWN_MS) {
    return { allowed: true, remainingMs: 0 };
  }
  return { allowed: false, remainingMs: PVP_EMOTE_COOLDOWN_MS - elapsed };
}

export function reducePvpRematchState(
  current: PvpRematchStatus,
  event: PvpRematchEvent
): PvpRematchStatus {
  if (event === 'reset') return 'idle';
  if (event === 'local_request') {
    if (current === 'idle') return 'waiting_opponent';
    if (current === 'opponent_requested') return 'starting';
    return current;
  }
  if (event === 'remote_request') {
    if (current === 'idle') return 'opponent_requested';
    if (current === 'waiting_opponent') return 'starting';
    return current;
  }
  if (event === 'remote_declined') {
    if (current === 'starting') return 'starting';
    return 'declined';
  }
  return current;
}

export interface PvpRoomCallbacks {
  onRoomUpdate?: (room: PvpRoomRow) => void;
  onAction?: (actionRow: PvpActionRow) => void;
  onEmote?: (payload: PvpEmotePayload) => void;
  onRematchRequest?: (payload: PvpRematchSignalPayload) => void;
  onRematchStart?: (payload: PvpRematchStartPayload) => void;
  onRematchDeclined?: (payload: PvpRematchSignalPayload) => void;
  onDisconnect?: (status: string, err?: Error) => void;
}

const MAX_ROOM_CODE_RETRIES = 5;
const PVP_BROADCAST_EVENT = 'pvp_action';
const PVP_EMOTE_EVENT = 'pvp_emote';
const PVP_REMATCH_REQUEST_EVENT = 'rematch_request';
const PVP_REMATCH_START_EVENT = 'rematch_start';
const PVP_REMATCH_DECLINED_EVENT = 'rematch_declined';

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
 * Busca a sala PvP em aberto (`status = 'waiting'`, últimos 15 min) criada pelo usuário autenticado.
 * Usada para restaurar o gerenciamento após recarregar a página e impedir múltiplas salas abertas.
 */
export async function fetchMyWaitingPvpRoom(): Promise<PvpRoomRow | null> {
  const client = requireSupabaseClient();
  const hostId = await requireAuthenticatedUserId(client);
  const cutoffIso = new Date(Date.now() - PVP_OPEN_ROOM_TTL_MS).toISOString();

  const { data, error } = await client
    .from('pvp_rooms')
    .select('*')
    .eq('host_id', hostId)
    .eq('status', 'waiting')
    .is('guest_id', null)
    .gte('created_at', cutoffIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao verificar sala aberta: ${error.message}`);
  }

  return (data as PvpRoomRow | null) ?? null;
}

/**
 * Cria uma nova sala PvP com código curto único e seed determinística compartilhada.
 * Partidas PvP sempre concedem 0 moedas e 0 XP.
 */
export async function createPvpRoom(
  deckSnapshot: PvpDeckSnapshot,
  hostName: string,
  options?: { isPublic?: boolean }
): Promise<PvpRoomRow> {
  const client = requireSupabaseClient();
  const hostId = await requireAuthenticatedUserId(client);
  const safeHostName = hostName.trim().slice(0, 40) || 'Desafiante';
  const isPublic = options?.isPublic ?? true;

  const existingOpen = await fetchMyWaitingPvpRoom();
  if (existingOpen) {
    throw new Error(
      `Você já tem uma sala aberta (#${existingOpen.code}) aguardando oponente. Gerencie ou feche a sala atual antes de criar outra.`
    );
  }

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
        is_public: isPublic,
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
 * Cria automaticamente uma nova sala privada de revanche (mesmos decks e jogadores,
 * nova seed e novo código) mantendo ambos direto em `status = 'playing'`.
 * Apenas o host original pode executar esta chamada (RLS de INSERT exige auth.uid() = host_id).
 */
export async function createPvpRematchRoom(previousRoom: PvpRoomRow): Promise<PvpRoomRow> {
  const client = requireSupabaseClient();
  const hostId = await requireAuthenticatedUserId(client);
  if (hostId !== previousRoom.host_id) {
    throw new Error('Apenas o anfitrião da partida pode criar a sala de revanche.');
  }
  if (!previousRoom.guest_id || !previousRoom.guest_deck) {
    throw new Error('Dados do oponente incompletos para iniciar a revanche.');
  }

  const safeHostName = previousRoom.host_name.trim().slice(0, 40) || 'Desafiante';
  const safeGuestName = (previousRoom.guest_name ?? 'Desafiante').trim().slice(0, 40) || 'Desafiante';

  for (let attempt = 0; attempt < MAX_ROOM_CODE_RETRIES; attempt += 1) {
    const code = generateRoomCode();
    const seed = generateMatchSeed();

    const { data, error } = await client
      .from('pvp_rooms')
      .insert({
        code,
        host_id: hostId,
        host_name: safeHostName,
        guest_id: previousRoom.guest_id,
        guest_name: safeGuestName,
        host_deck: previousRoom.host_deck,
        guest_deck: previousRoom.guest_deck,
        seed,
        status: 'playing',
        is_public: false,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505' && attempt < MAX_ROOM_CODE_RETRIES - 1) {
        continue;
      }
      throw new Error(`Erro ao criar sala de revanche: ${error.message}`);
    }

    if (!data) {
      throw new Error('Erro ao criar sala de revanche: resposta vazia do servidor.');
    }

    return data as PvpRoomRow;
  }

  throw new Error('Não foi possível gerar um código único para a revanche. Tente novamente.');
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
 * Converte linhas brutas da RPC `get_pvp_ranking()` em entries tipadas e sanitizadas.
 */
export function mapRankingRows(rows: unknown): PvpRankingEntry[] {
  if (!Array.isArray(rows)) return [];
  const entries: PvpRankingEntry[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (!id) continue;
    const rawName = typeof rec.display_name === 'string' ? rec.display_name.trim() : '';
    const displayName = rawName || 'Desafiante';
    const avatarUrl =
      typeof rec.avatar_url === 'string' && rec.avatar_url.trim().length > 0
        ? rec.avatar_url.trim()
        : null;
    const levelRaw = Number(rec.level);
    const winsRaw = Number(rec.wins_pvp);
    entries.push({
      id,
      displayName,
      avatarUrl,
      level: Number.isFinite(levelRaw) && levelRaw > 0 ? Math.floor(levelRaw) : 1,
      winsPvp: Number.isFinite(winsRaw) && winsRaw > 0 ? Math.floor(winsRaw) : 0,
    });
  }
  return entries;
}

/**
 * Converte linhas brutas da RPC `get_open_pvp_rooms()` em salas tipadas e sanitizadas.
 */
export function mapOpenRoomRows(rows: unknown): OpenPvpRoom[] {
  if (!Array.isArray(rows)) return [];
  const rooms: OpenPvpRoom[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const rawCode = typeof rec.code === 'string' ? normalizeRoomCode(rec.code) : '';
    if (!isValidRoomCode(rawCode)) continue;
    const hostId = typeof rec.host_id === 'string' ? rec.host_id.trim() : '';
    if (!hostId) continue;
    const rawName = typeof rec.host_name === 'string' ? rec.host_name.trim() : '';
    const createdAt = typeof rec.created_at === 'string' ? rec.created_at : '';
    if (!createdAt) continue;
    rooms.push({
      code: rawCode,
      hostId,
      hostName: rawName || 'Desafiante',
      createdAt,
    });
  }
  return rooms;
}

/**
 * Converte linhas brutas da RPC `get_recent_pvp_matches()` em duelos tipados e sanitizados.
 */
export function mapRecentMatchRows(rows: unknown): RecentPvpMatch[] {
  if (!Array.isArray(rows)) return [];
  const matches: RecentPvpMatch[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const roomId = typeof rec.room_id === 'string' ? rec.room_id.trim() : '';
    const winnerId = typeof rec.winner_id === 'string' ? rec.winner_id.trim() : '';
    if (!roomId || !winnerId) continue;
    const winnerName =
      typeof rec.winner_name === 'string' && rec.winner_name.trim().length > 0
        ? rec.winner_name.trim()
        : 'Jogador';
    const loserName =
      typeof rec.loser_name === 'string' && rec.loser_name.trim().length > 0
        ? rec.loser_name.trim()
        : 'Jogador';
    const finishedAt = typeof rec.finished_at === 'string' ? rec.finished_at : '';
    if (!finishedAt) continue;
    matches.push({
      roomId,
      winnerId,
      winnerName,
      loserName,
      finishedAt,
    });
  }
  return matches;
}

/**
 * Localiza a posição atual (1-indexed) e vitórias do jogador no ranking PvP.
 */
export function findPlayerRankingPosition(
  ranking: readonly PvpRankingEntry[],
  playerId: string | undefined,
  fallbackWins = 0
): { rank: number | null; winsPvp: number } {
  const safeFallback =
    Number.isFinite(fallbackWins) && fallbackWins > 0 ? Math.floor(fallbackWins) : 0;
  if (!playerId) {
    return { rank: null, winsPvp: safeFallback };
  }
  const index = ranking.findIndex((entry) => entry.id === playerId);
  if (index === -1) {
    return { rank: null, winsPvp: safeFallback };
  }
  return {
    rank: index + 1,
    winsPvp: ranking[index].winsPvp,
  };
}

/**
 * Formata timestamp ISO em tempo relativo curto em pt-BR (ex.: "agora", "há 10 min").
 */
export function formatRelativeTimePtBr(isoDate: string, nowMs: number = Date.now()): string {
  const targetMs = Date.parse(isoDate);
  if (!Number.isFinite(targetMs)) return 'recente';
  const diffSeconds = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  if (diffSeconds < 45) return 'agora';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `há ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'há 1 dia';
  return `há ${diffDays} dias`;
}

/**
 * Carrega o Ranking PvP (apenas jogadores que já jogaram PvP, ordenado por vitórias).
 */
export async function fetchPvpRanking(): Promise<PvpRankingEntry[]> {
  const client = requireSupabaseClient();
  await requireAuthenticatedUserId(client);

  const { data, error } = await client.rpc('get_pvp_ranking');
  if (error) {
    throw new Error(`Erro ao carregar ranking PvP: ${error.message}`);
  }
  return mapRankingRows(data);
}

/**
 * Lista salas públicas abertas aguardando oponente (últimos 15 minutos).
 */
export async function fetchOpenPvpRooms(): Promise<OpenPvpRoom[]> {
  const client = requireSupabaseClient();
  await requireAuthenticatedUserId(client);

  const { data, error } = await client.rpc('get_open_pvp_rooms');
  if (error) {
    throw new Error(`Erro ao carregar salas abertas: ${error.message}`);
  }
  return mapOpenRoomRows(data);
}

/**
 * Lista os últimos duelos PvP finalizados para o mini-feed da Arena.
 */
export async function fetchRecentPvpMatches(limitCount = 8): Promise<RecentPvpMatch[]> {
  const client = requireSupabaseClient();
  await requireAuthenticatedUserId(client);

  const safeLimit = Math.max(1, Math.min(Math.floor(limitCount) || 8, 50));
  const { data, error } = await client.rpc('get_recent_pvp_matches', {
    limit_count: safeLimit,
  });
  if (error) {
    throw new Error(`Erro ao carregar últimos duelos PvP: ${error.message}`);
  }
  return mapRecentMatchRows(data);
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
    .on('broadcast', { event: PVP_EMOTE_EVENT }, (msg) => {
      const payload = msg?.payload as Partial<PvpEmotePayload> | undefined;
      if (
        payload &&
        typeof payload.senderId === 'string' &&
        getPvpEmoteById(payload.emoteId) &&
        callbacks.onEmote
      ) {
        callbacks.onEmote({
          emoteId: payload.emoteId as PvpEmoteId,
          senderId: payload.senderId,
          sentAt: typeof payload.sentAt === 'number' ? payload.sentAt : Date.now(),
        });
      }
    })
    .on('broadcast', { event: PVP_REMATCH_REQUEST_EVENT }, (msg) => {
      const payload = msg?.payload as Partial<PvpRematchSignalPayload> | undefined;
      if (payload && typeof payload.senderId === 'string' && callbacks.onRematchRequest) {
        callbacks.onRematchRequest({ senderId: payload.senderId });
      }
    })
    .on('broadcast', { event: PVP_REMATCH_START_EVENT }, (msg) => {
      const payload = msg?.payload as Partial<PvpRematchStartPayload> | undefined;
      if (
        payload &&
        typeof payload.senderId === 'string' &&
        typeof payload.roomCode === 'string' &&
        isValidRoomCode(payload.roomCode) &&
        callbacks.onRematchStart
      ) {
        callbacks.onRematchStart({
          roomCode: normalizeRoomCode(payload.roomCode),
          senderId: payload.senderId,
        });
      }
    })
    .on('broadcast', { event: PVP_REMATCH_DECLINED_EVENT }, (msg) => {
      const payload = msg?.payload as Partial<PvpRematchSignalPayload> | undefined;
      if (payload && typeof payload.senderId === 'string' && callbacks.onRematchDeclined) {
        callbacks.onRematchDeclined({ senderId: payload.senderId });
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
 * Envia uma reação rápida via Broadcast Realtime (sem gravar no banco de dados).
 */
export async function sendPvpEmote(
  channel: RealtimeChannel,
  emoteId: PvpEmoteId,
  senderId: string
): Promise<void> {
  try {
    await channel.send({
      type: 'broadcast',
      event: PVP_EMOTE_EVENT,
      payload: {
        emoteId,
        senderId,
        sentAt: Date.now(),
      } satisfies PvpEmotePayload,
    });
  } catch (err) {
    console.warn('[PvP Realtime] Falha ao enviar emote:', err);
  }
}

/**
 * Solicita ou aceita revanche no canal Realtime da sala atual.
 */
export async function sendPvpRematchRequest(
  channel: RealtimeChannel,
  senderId: string
): Promise<void> {
  try {
    await channel.send({
      type: 'broadcast',
      event: PVP_REMATCH_REQUEST_EVENT,
      payload: { senderId } satisfies PvpRematchSignalPayload,
    });
  } catch (err) {
    console.warn('[PvP Realtime] Falha ao enviar pedido de revanche:', err);
  }
}

/**
 * Notifica o convidado sobre a nova sala de revanche criada pelo host.
 */
export async function sendPvpRematchStart(
  channel: RealtimeChannel,
  roomCode: string,
  senderId: string
): Promise<void> {
  const normalizedCode = getValidatedRoomCode(roomCode);
  const res = await channel.send({
    type: 'broadcast',
    event: PVP_REMATCH_START_EVENT,
    payload: {
      roomCode: normalizedCode,
      senderId,
    } satisfies PvpRematchStartPayload,
  });
  if (res !== 'ok') {
    throw new Error(`Falha ao notificar oponente sobre a revanche (${res}).`);
  }
}

/**
 * Avisa o oponente que o jogador saiu/recusou a revanche para liberar o botão OK.
 */
export async function sendPvpRematchDeclined(
  channel: RealtimeChannel,
  senderId: string
): Promise<void> {
  try {
    await channel.send({
      type: 'broadcast',
      event: PVP_REMATCH_DECLINED_EVENT,
      payload: { senderId } satisfies PvpRematchSignalPayload,
    });
  } catch (err) {
    console.warn('[PvP Realtime] Falha ao enviar recusa de revanche:', err);
  }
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
