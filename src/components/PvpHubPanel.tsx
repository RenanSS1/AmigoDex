import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Globe,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Medal,
  Pencil,
  RefreshCw,
  Share2,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { MAX_DECK_SIZE } from '../game/decks';
import { isValidRoomCode, normalizeRoomCode } from '../game/seededRng';
import type { PlayerProfile } from '../game/types';
import {
  buildPvpShareUrl,
  buildPvpWhatsAppUrl,
  clearActivePvpRoomCode,
  createPvpRoom,
  fetchMyWaitingPvpRoom,
  fetchOpenPvpRooms,
  fetchPvpRanking,
  fetchPvpRoom,
  fetchRecentPvpMatches,
  findPlayerRankingPosition,
  finishPvpRoom,
  formatRelativeTimePtBr,
  joinPvpRoom,
  saveActivePvpRoomCode,
  subscribeToPvpRoom,
  unsubscribeFromPvpRoom,
  type OpenPvpRoom,
  type PvpDeckSnapshot,
  type PvpRankingEntry,
  type PvpRoomRow,
  type RecentPvpMatch,
} from '../services/pvp';
import { signInWithGoogle } from '../services/supabase';
import { ArenaChamferPlate, ArenaHorizontalFillet } from './ArenaHudPrimitives';

export interface PvpHubPanelProps {
  profile?: Pick<PlayerProfile, 'id' | 'displayName' | 'avatarUrl' | 'level' | 'winsPvp' | 'isTestAccount'>;
  isAuthenticated: boolean;
  isSupabaseAvailable: boolean;
  isDeckReady: boolean;
  activeDeckName: string;
  activeDeckCount: number;
  deckSnapshot: PvpDeckSnapshot;
  initialJoinCode?: string | null;
  pvpReconnectRoom: PvpRoomRow | null;
  pvpReconnecting: boolean;
  refreshTrigger?: number;
  onReconnectMatch: (room: PvpRoomRow) => void;
  onEditDeck: () => void;
  onMatchReady: (room: PvpRoomRow) => void;
  onClearInvite?: () => void;
  onOpenRoomsCountChange?: (count: number) => void;
  hidePlayerSummary?: boolean;
  onPlayerSummaryChange?: (summary: { rank: number | null; winsPvp: number }) => void;
}

export interface PvpPlayerSummaryCardProps {
  profile?: Pick<PlayerProfile, 'id' | 'displayName' | 'avatarUrl' | 'level' | 'winsPvp' | 'isTestAccount'>;
  rank: number | null;
  winsPvp: number;
  pvpReconnectRoom: PvpRoomRow | null;
  pvpReconnecting: boolean;
  onReconnectMatch: (room: PvpRoomRow) => void;
  className?: string;
}

export const PvpPlayerSummaryCard: React.FC<PvpPlayerSummaryCardProps> = ({
  profile,
  rank,
  winsPvp,
  pvpReconnectRoom,
  pvpReconnecting,
  onReconnectMatch,
  className = '',
}) => {
  const playerName = profile?.displayName ?? 'Desafiante';

  return (
    <ArenaChamferPlate
      shape="md"
      tone="gold"
      surface="default"
      testId="pvp-player-summary"
      className={className}
      innerClassName="h-full p-3.5 sm:p-4 flex flex-col justify-center gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <PlayerAvatar
            name={playerName}
            avatarUrl={profile?.avatarUrl}
            size="lg"
            ringClassName="border-[#F6E2A5]/80"
          />
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-bold text-[#F6E2A5] truncate">
              {playerName}
            </p>
            <div className="flex items-center gap-2 flex-wrap mt-0.5">
              <span
                data-testid="pvp-player-rank-badge"
                className={`text-xs font-bold whitespace-nowrap ${
                  profile?.isTestAccount ? 'text-amber-300' : 'text-sky-300'
                }`}
              >
                {profile?.isTestAccount
                  ? 'Conta de testes · fora do ranking oficial'
                  : rank !== null
                  ? `#${rank} no Ranking`
                  : 'Sem ranking ainda'}
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 pl-3 border-l border-[#C89B3C]/25">
          <p
            data-testid="pvp-player-wins-count"
            className="font-mono-num text-xl sm:text-2xl font-extrabold leading-none text-[#F6E2A5]"
          >
            {winsPvp}
          </p>
          <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mt-0.5">
            {winsPvp === 1 ? 'Vitória' : 'Vitórias'}
          </p>
        </div>
      </div>

      {pvpReconnectRoom && (
        <button
          type="button"
          data-testid="arena-pvp-reconnect-btn"
          disabled={pvpReconnecting}
          onClick={() => onReconnectMatch(pvpReconnectRoom)}
          className="arena-clip-chamfer-sm w-full min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
        >
          {pvpReconnecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Swords className="w-4 h-4" />
          )}
          <span>Reconectar à Sala {pvpReconnectRoom.code}</span>
        </button>
      )}
    </ArenaChamferPlate>
  );
};

const PlayerAvatar: React.FC<{
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  ringClassName?: string;
}> = ({ name, avatarUrl, size = 'md', ringClassName = 'border-[#C89B3C]/55' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initial = (name.trim()[0] || '?').toUpperCase();
  const sizeClass =
    size === 'lg'
      ? 'w-11 h-11 text-base'
      : size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : 'w-9 h-9 text-xs';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border ${ringClassName} bg-[#0B1228] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full border ${ringClassName} bg-gradient-to-br from-[#1B2952] to-[#0B1228] text-[#F6E2A5] font-display font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
};

const formatWinsLabel = (wins: number) => (wins === 1 ? '1 vitória' : `${wins} vitórias`);

const PODIUM_STYLES = [
  {
    rank: 1,
    badgeLabel: '1º · Ouro',
    containerClass:
      'bg-gradient-to-r from-[#2B200B]/95 via-[#1C1714]/95 to-[#101830]/95 border-[#F6E2A5]/75',
    badgeClass: 'bg-[#F6E2A5]/20 border-[#F6E2A5]/75 text-[#FFF3C4]',
    ringClass: 'border-[#F6E2A5]',
    winsTextClass: 'text-[#FFF3C4]',
    icon: Crown,
  },
  {
    rank: 2,
    badgeLabel: '2º · Prata',
    containerClass:
      'bg-gradient-to-r from-[#1E2534]/95 via-[#151C2E]/95 to-[#0E1528]/95 border-slate-300/65',
    badgeClass: 'bg-slate-300/18 border-slate-300/70 text-slate-100',
    ringClass: 'border-slate-300',
    winsTextClass: 'text-slate-100',
    icon: Medal,
  },
  {
    rank: 3,
    badgeLabel: '3º · Bronze',
    containerClass:
      'bg-gradient-to-r from-[#2A180D]/95 via-[#1B141A]/95 to-[#0E1528]/95 border-amber-600/70',
    badgeClass: 'bg-amber-600/20 border-amber-500/70 text-amber-200',
    ringClass: 'border-amber-500',
    winsTextClass: 'text-amber-200',
    icon: Medal,
  },
] as const;

export const PvpHubPanel: React.FC<PvpHubPanelProps> = ({
  profile,
  isAuthenticated,
  isSupabaseAvailable,
  isDeckReady,
  activeDeckName,
  activeDeckCount,
  deckSnapshot,
  initialJoinCode,
  pvpReconnectRoom,
  pvpReconnecting,
  refreshTrigger = 0,
  onReconnectMatch,
  onEditDeck,
  onMatchReady,
  onClearInvite,
  onOpenRoomsCountChange,
  hidePlayerSummary = false,
  onPlayerSummaryChange,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [hostingRoom, setHostingRoom] = useState<PvpRoomRow | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [joiningOpenCode, setJoiningOpenCode] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [closingRoomCode, setClosingRoomCode] = useState<string | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<'none' | 'code' | 'link'>('none');

  const [openRooms, setOpenRooms] = useState<OpenPvpRoom[]>([]);
  const [ranking, setRanking] = useState<PvpRankingEntry[]>([]);
  const [recentMatches, setRecentMatches] = useState<RecentPvpMatch[]>([]);
  const [isLoadingHub, setIsLoadingHub] = useState(false);
  const [isRefreshingRooms, setIsRefreshingRooms] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [rankingError, setRankingError] = useState<string | null>(null);
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const startedRef = useRef(false);
  const copiedTimerRef = useRef<number | null>(null);

  const playerName = profile?.displayName ?? 'Desafiante';
  const myId = profile?.id;

  const cleanupLobbySubscription = useCallback(async () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    const ch = channelRef.current;
    channelRef.current = null;
    if (ch) {
      try {
        await unsubscribeFromPvpRoom(ch);
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  const loadOpenRooms = useCallback(
    async (silent = false) => {
      if (!isSupabaseAvailable || !isAuthenticated) {
        setOpenRooms([]);
        onOpenRoomsCountChange?.(0);
        return;
      }
      if (!silent) setIsRefreshingRooms(true);
      try {
        const list = await fetchOpenPvpRooms();
        setOpenRooms(list);
        setRoomsError(null);
        onOpenRoomsCountChange?.(list.length);
      } catch (err) {
        setRoomsError(
          err instanceof Error ? err.message : 'Não foi possível carregar salas abertas.'
        );
      } finally {
        if (!silent) setIsRefreshingRooms(false);
      }
    },
    [isAuthenticated, isSupabaseAvailable, onOpenRoomsCountChange]
  );

  const loadHubData = useCallback(async () => {
    if (!isSupabaseAvailable || !isAuthenticated) {
      setOpenRooms([]);
      setRanking([]);
      setRecentMatches([]);
      setRoomsError(null);
      setRankingError(null);
      setMatchesError(null);
      setHasLoadedOnce(true);
      onOpenRoomsCountChange?.(0);
      return;
    }

    setIsLoadingHub(true);
    const [roomsRes, rankingRes, matchesRes, myRoomRes] = await Promise.allSettled([
      fetchOpenPvpRooms(),
      fetchPvpRanking(),
      fetchRecentPvpMatches(8),
      fetchMyWaitingPvpRoom(),
    ]);

    if (myRoomRes.status === 'fulfilled') {
      const myWaiting = myRoomRes.value;
      if (myWaiting) {
        setHostingRoom(myWaiting);
        saveActivePvpRoomCode(myWaiting.code);
      } else {
        setHostingRoom(null);
      }
    }

    if (roomsRes.status === 'fulfilled') {
      setOpenRooms(roomsRes.value);
      setRoomsError(null);
      onOpenRoomsCountChange?.(roomsRes.value.length);
    } else {
      setRoomsError(
        roomsRes.reason instanceof Error
          ? roomsRes.reason.message
          : 'Erro ao carregar salas abertas.'
      );
    }

    if (rankingRes.status === 'fulfilled') {
      setRanking(rankingRes.value);
      setRankingError(null);
    } else {
      setRankingError(
        rankingRes.reason instanceof Error
          ? rankingRes.reason.message
          : 'Erro ao carregar ranking PvP.'
      );
    }

    if (matchesRes.status === 'fulfilled') {
      setRecentMatches(matchesRes.value);
      setMatchesError(null);
    } else {
      setMatchesError(
        matchesRes.reason instanceof Error
          ? matchesRes.reason.message
          : 'Erro ao carregar últimos duelos.'
      );
    }

    setIsLoadingHub(false);
    setHasLoadedOnce(true);
  }, [isAuthenticated, isSupabaseAvailable, onOpenRoomsCountChange]);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData, refreshTrigger]);

  useEffect(() => {
    if (initialJoinCode && !hostingRoom) {
      setJoinCode(normalizeRoomCode(initialJoinCode));
    }
  }, [hostingRoom, initialJoinCode]);

  useEffect(() => {
    return () => {
      void cleanupLobbySubscription();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, [cleanupLobbySubscription]);

  // Escuta Realtime + polling fallback enquanto anfitrião aguarda oponente
  useEffect(() => {
    if (!hostingRoom) return;
    startedRef.current = false;

    const handleRoomPlaying = async (room: PvpRoomRow) => {
      if (startedRef.current) return;
      if (room.status === 'playing' && room.guest_id && room.guest_deck) {
        startedRef.current = true;
        saveActivePvpRoomCode(room.code);
        await cleanupLobbySubscription();
        setHostingRoom(null);
        soundFx.playVictory();
        onMatchReady(room);
      } else if (room.status === 'abandoned' || room.status === 'finished') {
        await cleanupLobbySubscription();
        clearActivePvpRoomCode();
        setHostingRoom(null);
        setLobbyError('A sala foi encerrada.');
        void loadOpenRooms(true);
      }
    };

    try {
      const ch = subscribeToPvpRoom(hostingRoom.code, {
        onRoomUpdate: (updated) => {
          void handleRoomPlaying(updated);
        },
      });
      channelRef.current = ch;
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Erro ao conectar canal Realtime.');
    }

    pollTimerRef.current = window.setInterval(() => {
      if (startedRef.current) return;
      void fetchPvpRoom(hostingRoom.code)
        .then((latest) => {
          if (latest) {
            void handleRoomPlaying(latest);
          }
        })
        .catch(() => {
          // Polling silencioso enquanto aguarda
        });
    }, 4000);

    return () => {
      void cleanupLobbySubscription();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostingRoom?.code]);

  const showCopied = (kind: 'code' | 'link') => {
    setCopiedState(kind);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedState('none');
      copiedTimerRef.current = null;
    }, 2000);
  };

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const input = document.createElement('textarea');
        input.value = text;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      soundFx.playClick();
      showCopied(kind);
    } catch {
      setLobbyError('Não foi possível copiar automaticamente. Copie o código manualmente.');
    }
  };

  const handleSignIn = async () => {
    setLobbyError(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Falha ao iniciar login com Google.');
      setIsSigningIn(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!isDeckReady || isCreating || isJoining) return;
    setLobbyError(null);
    setIsCreating(true);
    try {
      const created = await createPvpRoom(deckSnapshot, playerName, {
        isPublic: isPublicRoom,
      });
      saveActivePvpRoomCode(created.code);
      soundFx.playCardFlip();
      setHostingRoom(created);
      if (isPublicRoom) {
        void loadOpenRooms(true);
      }
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Erro ao criar sala PvP.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCancelRoom = async () => {
    const roomToCancel = hostingRoom;
    if (!roomToCancel) return;
    setIsCancelling(true);
    setLobbyError(null);
    try {
      await cleanupLobbySubscription();
      await finishPvpRoom(roomToCancel.code, null, 'abandoned');
    } catch {
      // Libera UI mesmo se a rede falhar
    } finally {
      clearActivePvpRoomCode();
      setHostingRoom(null);
      setIsCancelling(false);
      void loadOpenRooms(true);
    }
  };

  const handleCloseOwnOpenRoom = async (code: string) => {
    setClosingRoomCode(code);
    setLobbyError(null);
    try {
      if (hostingRoom?.code === code) {
        await cleanupLobbySubscription();
        clearActivePvpRoomCode();
        setHostingRoom(null);
      }
      await finishPvpRoom(code, null, 'abandoned');
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Erro ao fechar sala.');
    } finally {
      setClosingRoomCode(null);
      void loadOpenRooms(true);
    }
  };

  const handleManageOwnOpenRoom = async (code: string) => {
    setLobbyError(null);
    try {
      const room = await fetchPvpRoom(code);
      if (!room || room.status !== 'waiting') {
        setLobbyError('Esta sala não está mais aguardando oponente.');
        void loadOpenRooms(true);
        return;
      }
      saveActivePvpRoomCode(room.code);
      setHostingRoom(room);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Erro ao carregar sala.');
    }
  };

  const joinRoomByCode = async (rawCode: string, fromOpenList = false) => {
    const normalized = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(normalized) || !isDeckReady || isJoining || isCreating) return;

    setLobbyError(null);
    setIsJoining(true);
    if (fromOpenList) setJoiningOpenCode(normalized);
    try {
      const joined = await joinPvpRoom(normalized, deckSnapshot, playerName);
      saveActivePvpRoomCode(joined.code);
      soundFx.playVictory();
      onMatchReady(joined);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Não foi possível entrar na sala.');
      if (fromOpenList) {
        void loadOpenRooms(true);
      }
    } finally {
      setIsJoining(false);
      setJoiningOpenCode(null);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void joinRoomByCode(joinCode, false);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = hostingRoom ? buildPvpShareUrl(origin, hostingRoom.code) : '';
  const whatsappUrl = hostingRoom ? buildPvpWhatsAppUrl(origin, hostingRoom.code) : '';
  const hostingIsPublic = hostingRoom ? hostingRoom.is_public !== false : isPublicRoom;

  const { rank: myRank, winsPvp: myWins } = findPlayerRankingPosition(
    ranking,
    myId,
    profile?.winsPvp ?? 0
  );

  useEffect(() => {
    onPlayerSummaryChange?.({ rank: myRank, winsPvp: myWins });
  }, [myRank, myWins, onPlayerSummaryChange]);

  const podium = ranking.slice(0, 3);
  const others = ranking.slice(3);
  const normalizedInvite = initialJoinCode ? normalizeRoomCode(initialJoinCode) : null;
  const canSubmitJoin = isValidRoomCode(joinCode) && isDeckReady && !isJoining && !isCreating;

  return (
    <div
      data-testid="pvp-hub-panel"
      className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 lg:gap-4 items-start"
    >
      {/* Coluna esquerda (no desktop): (opcionalmente) Resumo, Jogar PvP e Desafios ao Vivo */}
      <div className="lg:col-span-1 space-y-4 min-w-0">
      {/* (a) Resumo do Jogador no Topo (quando não promovido ao cabeçalho da Arena) */}
      {!hidePlayerSummary && (
        <PvpPlayerSummaryCard
          profile={profile}
          rank={myRank}
          winsPvp={myWins}
          pvpReconnectRoom={pvpReconnectRoom}
          pvpReconnecting={pvpReconnecting}
          onReconnectMatch={onReconnectMatch}
        />
      )}

      {/* (b) Jogar PvP: Criar Sala / Entrar com Código */}
      <ArenaChamferPlate
        shape="md"
        tone="default"
        surface="default"
        testId="arena-pvp-card"
        innerClassName="p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#F6E2A5] flex items-center gap-2">
            <Swords className="w-4 h-4 text-sky-300 shrink-0" />
            <span>Jogar PvP</span>
          </h2>
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300/90">
            Duelo Amistoso
          </span>
        </div>

        {lobbyError && (
          <div
            role="alert"
            data-testid="pvp-hub-error"
            className="rounded-lg bg-rose-950/65 border border-rose-500/60 px-3 py-2 flex items-start gap-2 text-xs text-rose-100"
          >
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span className="leading-snug">{lobbyError}</span>
          </div>
        )}

        {!isSupabaseAvailable ? (
          <div className="rounded-lg bg-[#080D1F] border border-amber-400/45 p-3.5 text-center space-y-1">
            <p className="text-xs font-bold text-[#F6E2A5]">Modo Local Ativo</p>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              O Supabase não está configurado neste ambiente. O PvP online requer conexão com o Supabase.
            </p>
          </div>
        ) : !isAuthenticated ? (
          <div
            data-testid="pvp-auth-required"
            className="rounded-lg bg-[#080D1F] border border-sky-400/45 p-3.5 text-center space-y-2.5"
          >
            <p className="text-xs text-slate-200 leading-relaxed">
              Faça login com sua conta Google para criar salas, desafiar ao vivo e entrar no ranking PvP.
            </p>
            <button
              type="button"
              data-testid="arena-pvp-login-btn"
              disabled={isSigningIn}
              onClick={() => void handleSignIn()}
              className="arena-clip-chamfer-sm w-full min-h-[42px] bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{isSigningIn ? 'Abrindo login...' : 'Entrar com Google'}</span>
            </button>
          </div>
        ) : hostingRoom ? (
          /* Sala aguardando oponente (Host) */
          <div data-testid="pvp-waiting-room" className="space-y-3 text-center">
            <div className="rounded-lg bg-[#070B18] border border-[#C89B3C]/65 p-3.5 space-y-1.5">
              <div className="flex items-center justify-center gap-1.5 text-[10px] uppercase tracking-wider font-bold">
                {hostingIsPublic ? (
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <Globe className="w-3 h-3" />
                    Sala Pública · Visível em Desafios ao Vivo
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Lock className="w-3 h-3" />
                    Sala Privada · Somente por código
                  </span>
                )}
              </div>
              <p
                data-testid="pvp-room-code-display"
                className="font-mono-num text-3xl sm:text-4xl font-extrabold tracking-[0.22em] text-[#F6E2A5] pl-[0.22em] select-all"
              >
                {hostingRoom.code}
              </p>
              <p className="text-[10px] text-slate-400 break-all">{shareUrl}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="pvp-copy-code-btn"
                onClick={() => void copyText(hostingRoom.code, 'code')}
                className="arena-clip-chamfer-sm min-h-[40px] bg-[#162044] hover:bg-[#1F2D5C] border border-[#C89B3C]/45 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedState === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="text-emerald-200">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Código</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="pvp-copy-link-btn"
                onClick={() => void copyText(shareUrl, 'link')}
                className="arena-clip-chamfer-sm min-h-[40px] bg-[#162044] hover:bg-[#1F2D5C] border border-[#C89B3C]/45 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedState === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="text-emerald-200">Link copiado!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Copiar Link</span>
                  </>
                )}
              </button>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="pvp-whatsapp-share-btn"
              className="arena-clip-chamfer-sm w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-lg"
            >
              <Share2 className="w-4 h-4" />
              <span>Compartilhar no WhatsApp</span>
            </a>

            <div className="rounded-lg bg-[#0D1630] border border-sky-400/35 px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-sky-200">
              <Loader2 className="w-4 h-4 animate-spin text-sky-300 shrink-0" />
              <span>Aguardando oponente...</span>
            </div>

            <button
              type="button"
              data-testid="pvp-cancel-room-btn"
              disabled={isCancelling}
              onClick={() => void handleCancelRoom()}
              className="arena-clip-chamfer-sm w-full min-h-[38px] bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
            >
              {isCancelling ? 'Cancelando sala...' : 'Cancelar Sala'}
            </button>
          </div>
        ) : (
          /* Estado padrão: Criar Sala + Entrar com Código */
          <div className="space-y-3">
            {normalizedInvite && isValidRoomCode(normalizedInvite) && (
              <div
                data-testid="pvp-invite-banner"
                className="rounded-lg bg-sky-950/55 border border-sky-400/60 px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Convite recebido
                  </p>
                  <p className="text-xs font-bold text-[#F6E2A5] font-mono-num">
                    Sala {normalizedInvite}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!isDeckReady || isJoining || isCreating}
                    onClick={() => void joinRoomByCode(normalizedInvite, false)}
                    className="h-8 px-3 rounded-md bg-sky-400 hover:bg-sky-300 text-[#070913] text-xs font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    Entrar
                  </button>
                  {onClearInvite && (
                    <button
                      type="button"
                      aria-label="Dispensar convite"
                      onClick={onClearInvite}
                      className="w-8 h-8 rounded-md bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isDeckReady && (
              <div
                data-testid="pvp-deck-required"
                className="rounded-lg bg-amber-950/55 border border-amber-400/55 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-100"
              >
                <p className="leading-snug min-w-0">
                  Deck <span className="font-bold">{activeDeckName}</span> incompleto (
                  <span className="font-mono-num font-bold">
                    {activeDeckCount}/{MAX_DECK_SIZE}
                  </span>
                  ).
                </p>
                <button
                  type="button"
                  data-testid="pvp-edit-deck-btn"
                  onClick={onEditDeck}
                  className="h-7 px-2.5 rounded-md bg-amber-400 hover:bg-amber-300 text-[#070913] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Editar</span>
                </button>
              </div>
            )}

            {/* Toggle Sala Pública / Privada + Criar Sala */}
            <div className="space-y-2">
              <div
                role="group"
                aria-label="Visibilidade da sala"
                className="grid grid-cols-2 p-0.5 rounded-lg bg-[#070B18] border border-slate-700/80"
              >
                <button
                  type="button"
                  data-testid="pvp-visibility-public"
                  aria-pressed={isPublicRoom}
                  onClick={() => {
                    soundFx.playClick();
                    setIsPublicRoom(true);
                  }}
                  className={`min-h-[32px] px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    isPublicRoom
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/55'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>Sala Pública</span>
                </button>
                <button
                  type="button"
                  data-testid="pvp-visibility-private"
                  aria-pressed={!isPublicRoom}
                  onClick={() => {
                    soundFx.playClick();
                    setIsPublicRoom(false);
                  }}
                  className={`min-h-[32px] px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    !isPublicRoom
                      ? 'bg-[#C89B3C]/22 text-[#F6E2A5] border border-[#C89B3C]/55'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Privada por Código</span>
                </button>
              </div>

              <button
                type="button"
                data-testid="pvp-create-room-btn"
                disabled={!isDeckReady || isCreating || isJoining}
                onClick={() => void handleCreateRoom()}
                className="arena-clip-chamfer-sm w-full min-h-[42px] bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isCreating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Swords className="w-4 h-4" />
                )}
                <span>{isCreating ? 'Criando sala...' : 'Criar Sala'}</span>
              </button>
            </div>

            <ArenaHorizontalFillet className="py-0.5 opacity-60" />

            {/* Entrar com Código */}
            <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={6}
                value={joinCode}
                onChange={(e) => {
                  setLobbyError(null);
                  setJoinCode(normalizeRoomCode(e.target.value));
                }}
                placeholder="CÓDIGO (EX: A7K9P2)"
                aria-label="Código da sala PvP"
                data-testid="pvp-join-code-input"
                disabled={!isDeckReady || isJoining || isCreating}
                className="flex-1 min-w-0 h-10 rounded-lg bg-[#070B18] border border-slate-600 focus:border-sky-400 px-3 font-mono-num text-sm font-extrabold tracking-[0.16em] text-center uppercase text-[#F6E2A5] placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-semibold outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                data-testid="pvp-join-room-btn"
                disabled={!canSubmitJoin}
                className="arena-clip-chamfer-sm h-10 px-4 bg-sky-400 hover:bg-sky-300 text-[#070913] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isJoining && !joiningOpenCode ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : null}
                <span>Entrar</span>
              </button>
            </form>
          </div>
        )}
      </ArenaChamferPlate>

      {/* (c) Desafios ao Vivo (Salas Abertas) */}
      <ArenaChamferPlate
        shape="md"
        tone="cyan"
        surface="deep"
        testId="pvp-open-rooms-section"
        innerClassName="p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${
                openRooms.length > 0 ? 'bg-sky-400 animate-pulse' : 'bg-slate-600'
              }`}
            />
            <h2 className="font-display text-sm font-bold text-[#F6E2A5] truncate">
              Desafios ao Vivo
            </h2>
            {openRooms.length > 0 && (
              <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200">
                {openRooms.length}
              </span>
            )}
          </div>

          {isSupabaseAvailable && isAuthenticated && (
            <button
              type="button"
              data-testid="pvp-refresh-rooms-btn"
              disabled={isRefreshingRooms || isLoadingHub}
              onClick={() => {
                soundFx.playClick();
                void loadHubData();
              }}
              aria-label="Atualizar salas abertas"
              className="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-sky-400/30 text-sky-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRefreshingRooms || isLoadingHub ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
          )}
        </div>

        {!isSupabaseAvailable || !isAuthenticated ? (
          <p className="text-[11px] text-slate-400">
            Conecte-se para ver e aceitar desafios ao vivo.
          </p>
        ) : roomsError ? (
          <p className="text-[11px] text-amber-300/90 leading-snug">
            Salas abertas indisponíveis no momento.
          </p>
        ) : !hasLoadedOnce && isLoadingHub ? (
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin text-sky-300" />
            <span>Carregando salas abertas...</span>
          </p>
        ) : openRooms.length === 0 ? (
          <p
            data-testid="pvp-open-rooms-empty"
            className="text-[11px] text-slate-400 truncate"
          >
            Nenhuma sala pública aberta no momento.
          </p>
        ) : (
          <ul data-testid="pvp-open-rooms-list" className="space-y-1.5">
            {openRooms.map((room) => {
              const isMine = Boolean(myId && room.hostId === myId);
              const isJoiningThis = joiningOpenCode === room.code;

              return (
                <li
                  key={room.code}
                  data-testid={`pvp-open-room-${room.code}`}
                  className="rounded-lg bg-[#0D1630]/90 border border-sky-400/30 px-2.5 py-2 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerAvatar
                      name={room.hostName}
                      size="sm"
                      ringClassName="border-sky-400/60"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-100 truncate">
                        {room.hostName}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono-num truncate">
                        #{room.code} · {formatRelativeTimePtBr(room.createdAt)}
                      </p>
                    </div>
                  </div>

                  {isMine ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-[#C89B3C]/18 border border-[#C89B3C]/45 text-[#F6E2A5]">
                        Sua sala
                      </span>
                      {hostingRoom?.code !== room.code && (
                        <button
                          type="button"
                          data-testid={`pvp-manage-btn-${room.code}`}
                          onClick={() => void handleManageOwnOpenRoom(room.code)}
                          className="arena-clip-chamfer-sm h-7 px-2 bg-[#162044] hover:bg-[#1F2D5C] border border-[#C89B3C]/45 text-[#F6E2A5] text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          Gerenciar
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`pvp-close-own-btn-${room.code}`}
                        disabled={closingRoomCode === room.code}
                        onClick={() => void handleCloseOwnOpenRoom(room.code)}
                        className="arena-clip-chamfer-sm h-7 px-2 bg-rose-950/75 hover:bg-rose-900/85 border border-rose-500/50 text-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {closingRoomCode === room.code ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : null}
                        <span>Fechar</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid={`pvp-challenge-btn-${room.code}`}
                      disabled={!isDeckReady || isJoining || isCreating}
                      onClick={() => void joinRoomByCode(room.code, true)}
                      className="arena-clip-chamfer-sm h-8 px-3 bg-sky-400 hover:bg-sky-300 text-[#070913] text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {isJoiningThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Swords className="w-3.5 h-3.5" />
                      )}
                      <span>Desafiar</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </ArenaChamferPlate>
      </div>

      {/* Coluna direita (no desktop): Ranking PvP e Últimos Duelos */}
      <div className="lg:col-span-2 space-y-4 min-w-0">
      {/* (d) Ranking PvP (somente vitórias) */}
      <ArenaChamferPlate
        shape="md"
        tone="gold"
        surface="default"
        testId="pvp-ranking-section"
        innerClassName="p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#F6E2A5] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#E5C16C] shrink-0" />
            <span>Ranking PvP</span>
          </h2>
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
            Vitórias
          </span>
        </div>

        {!isSupabaseAvailable || !isAuthenticated ? (
          <p className="text-[11px] text-slate-400">
            Faça login para visualizar o ranking PvP do grupo.
          </p>
        ) : rankingError ? (
          <p className="text-[11px] text-amber-300/90 leading-snug">
            Ranking indisponível no momento.
          </p>
        ) : !hasLoadedOnce && isLoadingHub ? (
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin text-[#E5C16C]" />
            <span>Carregando ranking...</span>
          </p>
        ) : ranking.length === 0 ? (
          <p data-testid="pvp-ranking-empty" className="text-[11px] text-slate-400">
            Nenhum duelo PvP finalizado ainda. Seja o primeiro a entrar no ranking!
          </p>
        ) : (
          <div className="space-y-2">
            {/* Pódio: 1º Ouro, 2º Prata, 3º Bronze */}
            <div data-testid="pvp-ranking-podium" className="space-y-1.5">
              {podium.map((entry, idx) => {
                const style = PODIUM_STYLES[idx];
                const Icon = style.icon;
                const isMe = Boolean(myId && entry.id === myId);

                return (
                  <div
                    key={entry.id}
                    data-testid={`pvp-rank-row-${idx + 1}`}
                    data-is-me={isMe ? 'true' : 'false'}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 ${
                      style.containerClass
                    } ${isMe ? 'ring-1 ring-sky-400/75' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        name={entry.displayName}
                        avatarUrl={entry.avatarUrl}
                        size="md"
                        ringClassName={style.ringClass}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-[1px] text-[9.5px] font-extrabold uppercase tracking-wider shrink-0 ${style.badgeClass}`}
                          >
                            <Icon className="w-2.5 h-2.5" />
                            {style.badgeLabel}
                          </span>
                          {isMe && (
                            <span className="rounded-full bg-sky-500/20 border border-sky-400/60 px-1.5 py-[1px] text-[9px] font-bold uppercase text-sky-200">
                              Você
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[#F8F3E6] truncate mt-0.5">
                          {entry.displayName}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-num text-base font-extrabold leading-none ${style.winsTextClass}`}
                      >
                        {entry.winsPvp}
                      </p>
                      <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                        {entry.winsPvp === 1 ? 'vitória' : 'vitórias'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 4º em diante */}
            {others.length > 0 && (
              <ol
                start={4}
                data-testid="pvp-ranking-rest"
                className="divide-y divide-white/8 rounded-lg bg-[#080D1F]/70 border border-white/8 overflow-hidden"
              >
                {others.map((entry, idx) => {
                  const position = idx + 4;
                  const isMe = Boolean(myId && entry.id === myId);

                  return (
                    <li
                      key={entry.id}
                      data-testid={`pvp-rank-row-${position}`}
                      data-is-me={isMe ? 'true' : 'false'}
                      className={`px-3 py-2 flex items-center justify-between gap-2.5 ${
                        isMe ? 'bg-sky-500/14 ring-1 ring-inset ring-sky-400/55' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 font-mono-num text-xs font-bold text-slate-400 shrink-0">
                          {position}.
                        </span>
                        <PlayerAvatar
                          name={entry.displayName}
                          avatarUrl={entry.avatarUrl}
                          size="sm"
                          ringClassName={isMe ? 'border-sky-400/80' : 'border-slate-600/70'}
                        />
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {entry.displayName}
                        </span>
                        {isMe && (
                          <span className="rounded-full bg-sky-500/20 border border-sky-400/60 px-1.5 py-[1px] text-[9px] font-bold uppercase text-sky-200 shrink-0">
                            Você
                          </span>
                        )}
                      </div>

                      <span className="font-mono-num text-xs font-bold text-[#F6E2A5] shrink-0">
                        {formatWinsLabel(entry.winsPvp)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </ArenaChamferPlate>

      {/* (e) Últimos Duelos (Mini-feed) */}
      <ArenaChamferPlate
        shape="md"
        tone="subtle"
        surface="deep"
        testId="pvp-recent-matches-section"
        innerClassName="p-3.5 sm:p-4 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#F6E2A5] flex items-center gap-2">
            <Swords className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
            <span>Últimos Duelos</span>
          </h2>
          {recentMatches.length > 0 && (
            <span className="text-[10px] font-mono-num text-slate-400">
              {recentMatches.length} recentes
            </span>
          )}
        </div>

        {!isSupabaseAvailable || !isAuthenticated ? (
          <p className="text-[11px] text-slate-400">
            Conecte-se para acompanhar os últimos resultados do grupo.
          </p>
        ) : matchesError ? (
          <p className="text-[11px] text-amber-300/90 leading-snug">
            Feed de duelos indisponível no momento.
          </p>
        ) : recentMatches.length === 0 ? (
          <p data-testid="pvp-recent-matches-empty" className="text-[11px] text-slate-400">
            Nenhum duelo recente ainda.
          </p>
        ) : (
          <ul data-testid="pvp-recent-matches-list" className="divide-y divide-white/8">
            {recentMatches.map((m) => (
              <li
                key={`${m.roomId}-${m.finishedAt}`}
                className="py-1.5 flex items-center justify-between gap-2 text-xs"
              >
                <p className="min-w-0 truncate text-slate-300">
                  <span className="font-bold text-[#F6E2A5]">{m.winnerName}</span>{' '}
                  <span className="text-slate-400">venceu</span>{' '}
                  <span className="font-semibold text-slate-200">{m.loserName}</span>
                </p>
                <span className="text-[10px] font-mono-num text-slate-400 whitespace-nowrap shrink-0">
                  {formatRelativeTimePtBr(m.finishedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ArenaChamferPlate>
      </div>
    </div>
  );
};
