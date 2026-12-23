import React, { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  AlertTriangle,
  Check,
  Copy,
  Globe,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Share2,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { MAX_DECK_SIZE } from '../game/decks';
import { isValidRoomCode, normalizeRoomCode } from '../game/seededRng';
import {
  buildPvpShareUrl,
  buildPvpWhatsAppUrl,
  clearActivePvpRoomCode,
  createPvpRoom,
  fetchPvpRoom,
  finishPvpRoom,
  joinPvpRoom,
  saveActivePvpRoomCode,
  subscribeToPvpRoom,
  unsubscribeFromPvpRoom,
  type PvpDeckSnapshot,
  type PvpRoomRow,
} from '../services/pvp';
import { signInWithGoogle } from '../services/supabase';

export interface PvpLobbyModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  isSupabaseAvailable: boolean;
  isDeckReady: boolean;
  activeDeckName: string;
  activeDeckCount: number;
  deckSnapshot: PvpDeckSnapshot;
  playerName: string;
  initialJoinCode?: string | null;
  onEditDeck: () => void;
  onMatchReady: (room: PvpRoomRow) => void;
}

export const PvpLobbyModal: React.FC<PvpLobbyModalProps> = ({
  isOpen,
  onClose,
  isAuthenticated,
  isSupabaseAvailable,
  isDeckReady,
  activeDeckName,
  activeDeckCount,
  deckSnapshot,
  playerName,
  initialJoinCode,
  onEditDeck,
  onMatchReady,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [hostingRoom, setHostingRoom] = useState<PvpRoomRow | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<'none' | 'code' | 'link'>('none');

  const channelRef = useRef<RealtimeChannel | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const startedRef = useRef(false);
  const copiedTimerRef = useRef<number | null>(null);

  const cleanupLobbySubscription = async () => {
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
  };

  useEffect(() => {
    if (isOpen && initialJoinCode && !hostingRoom) {
      setJoinCode(normalizeRoomCode(initialJoinCode));
    }
  }, [hostingRoom, initialJoinCode, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setCopiedState('none');
      startedRef.current = false;
      void cleanupLobbySubscription();
      return;
    }
    return () => {
      void cleanupLobbySubscription();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, [isOpen]);

  // Escuta Realtime + polling fallback enquanto anfitrião aguarda oponente
  useEffect(() => {
    if (!isOpen || !hostingRoom) return;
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
        setErrorMsg('A sala foi encerrada.');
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
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao conectar canal Realtime.');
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
  }, [hostingRoom?.code, isOpen]);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = hostingRoom ? buildPvpShareUrl(origin, hostingRoom.code) : '';
  const whatsappUrl = hostingRoom ? buildPvpWhatsAppUrl(origin, hostingRoom.code) : '';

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
      setErrorMsg('Não foi possível copiar automaticamente. Copie o código manualmente.');
    }
  };

  const handleSignIn = async () => {
    setErrorMsg(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao iniciar login com Google.');
      setIsSigningIn(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!isDeckReady || isCreating) return;
    setErrorMsg(null);
    setIsCreating(true);
    try {
      const created = await createPvpRoom(deckSnapshot, playerName, {
        isPublic: isPublicRoom,
      });
      saveActivePvpRoomCode(created.code);
      soundFx.playCardFlip();
      setHostingRoom(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar sala PvP.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCancelRoom = async () => {
    const roomToCancel = hostingRoom;
    if (!roomToCancel) {
      onClose();
      return;
    }
    setIsCancelling(true);
    setErrorMsg(null);
    try {
      await cleanupLobbySubscription();
      await finishPvpRoom(roomToCancel.code, null, 'abandoned');
    } catch {
      // Mesmo se houver falha de rede, libera a UI do usuário
    } finally {
      clearActivePvpRoomCode();
      setHostingRoom(null);
      setIsCancelling(false);
    }
  };

  const handleCloseModal = async () => {
    if (hostingRoom) {
      await handleCancelRoom();
    }
    onClose();
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const normalized = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(normalized) || !isDeckReady || isJoining) return;

    setErrorMsg(null);
    setIsJoining(true);
    try {
      const joined = await joinPvpRoom(normalized, deckSnapshot, playerName);
      saveActivePvpRoomCode(joined.code);
      soundFx.playVictory();
      onMatchReady(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível entrar na sala.');
    } finally {
      setIsJoining(false);
    }
  };

  const canSubmitJoin = isValidRoomCode(joinCode) && isDeckReady && !isJoining && !isCreating;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lobby PvP por Código de Sala"
      data-testid="pvp-lobby-modal"
      className="fixed inset-0 z-50 bg-[#040712]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        if (!hostingRoom) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0C1226] border-2 border-[#C89B3C]/70 shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#141B38] via-[#101630] to-[#141B38] border-b border-[#C89B3C]/35 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1F294E] border border-[#C89B3C]/60 flex items-center justify-center text-[#F6E2A5] shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#F6E2A5] truncate">
                Duelo PvP · Código de Sala
              </h2>
              <p className="text-[11px] font-semibold text-sky-300 truncate">
                0 moedas · 0 XP (Duelo Amistoso)
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar lobby PvP"
            disabled={isCancelling}
            onClick={() => void handleCloseModal()}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              data-testid="pvp-lobby-error"
              className="rounded-xl bg-rose-950/60 border border-rose-500/60 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-100"
            >
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span className="leading-snug">{errorMsg}</span>
            </div>
          )}

          {/* Auth Gate */}
          {!isSupabaseAvailable ? (
            <div className="rounded-xl bg-[#101730] border border-amber-400/50 p-4 text-center space-y-2">
              <AlertTriangle className="w-6 h-6 text-amber-300 mx-auto" />
              <p className="text-sm font-bold text-[#F6E2A5]">Modo Local Ativo</p>
              <p className="text-xs text-slate-300 leading-relaxed">
                O Supabase não está configurado neste ambiente. O PvP online requer conexão com o Supabase.
              </p>
            </div>
          ) : !isAuthenticated ? (
            <div
              data-testid="pvp-auth-required"
              className="rounded-xl bg-[#101730] border border-sky-400/50 p-4 text-center space-y-3"
            >
              <LogIn className="w-7 h-7 text-sky-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#F6E2A5]">
                  Login necessário para duelos PvP
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Entre com sua conta Google para criar uma sala ou desafiar um amigo pelo código compartilhado.
                </p>
              </div>
              <button
                type="button"
                data-testid="pvp-google-login-btn"
                disabled={isSigningIn}
                onClick={() => void handleSignIn()}
                className="w-full min-h-[44px] rounded-xl bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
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
            /* Waiting Room View (Host) */
            <div data-testid="pvp-waiting-room" className="space-y-4 text-center">
              <div className="rounded-xl bg-[#070B18] border border-[#C89B3C]/65 p-4 space-y-2">
                <p className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
                  Código da Sala
                </p>
                <p
                  data-testid="pvp-room-code-display"
                  className="font-mono-num text-4xl font-extrabold tracking-[0.22em] text-[#F6E2A5] pl-[0.22em] select-all"
                >
                  {hostingRoom.code}
                </p>
                <p className="text-[11px] text-slate-400 break-all">{shareUrl}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="pvp-copy-code-btn"
                  onClick={() => void copyText(hostingRoom.code, 'code')}
                  className="min-h-[42px] rounded-xl bg-[#162044] hover:bg-[#1F2D5C] border border-[#C89B3C]/45 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
                  className="min-h-[42px] rounded-xl bg-[#162044] hover:bg-[#1F2D5C] border border-[#C89B3C]/45 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-lg"
              >
                <Share2 className="w-4 h-4" />
                <span>Compartilhar no WhatsApp</span>
              </a>

              <div className="rounded-xl bg-[#101833] border border-sky-400/35 px-3.5 py-3 flex items-center justify-center gap-2.5 text-xs font-semibold text-sky-200">
                <Loader2 className="w-4 h-4 animate-spin text-sky-300 shrink-0" />
                <span>Aguardando oponente...</span>
              </div>

              <button
                type="button"
                data-testid="pvp-cancel-room-btn"
                disabled={isCancelling}
                onClick={() => void handleCancelRoom()}
                className="w-full min-h-[42px] rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
              >
                {isCancelling ? 'Cancelando sala...' : 'Cancelar Sala'}
              </button>
            </div>
          ) : (
            /* Default Create / Join View */
            <div className="space-y-4">
              {!isDeckReady && (
                <div
                  data-testid="pvp-deck-required"
                  className="rounded-xl bg-amber-950/55 border border-amber-400/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-100"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <p className="leading-snug">
                      Deck <span className="font-bold">{activeDeckName}</span> incompleto (
                      <span className="font-mono-num font-bold">
                        {activeDeckCount}/{MAX_DECK_SIZE}
                      </span>
                      ). Complete 8 cartas para duelar.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="pvp-edit-deck-btn"
                    onClick={() => {
                      onClose();
                      onEditDeck();
                    }}
                    className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#070913] font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Editar Deck</span>
                  </button>
                </div>
              )}

              {/* Create Room Section */}
              <div className="rounded-xl bg-[#101730] border border-[#C89B3C]/40 p-4 space-y-2.5">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F6E2A5]">Criar Sala</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Gere um código de 6 caracteres e envie pelo WhatsApp para seu amigo entrar na hora.
                  </p>
                </div>
                <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#070B18] border border-slate-700/80">
                  <button
                    type="button"
                    aria-pressed={isPublicRoom}
                    onClick={() => setIsPublicRoom(true)}
                    className={`min-h-[32px] px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      isPublicRoom
                        ? 'bg-sky-500/25 text-sky-200 border border-sky-400/55'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>Pública</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={!isPublicRoom}
                    onClick={() => setIsPublicRoom(false)}
                    className={`min-h-[32px] px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      !isPublicRoom
                        ? 'bg-[#C89B3C]/22 text-[#F6E2A5] border border-[#C89B3C]/55'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Privada</span>
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="pvp-create-room-btn"
                  disabled={!isDeckReady || isCreating || isJoining}
                  onClick={() => void handleCreateRoom()}
                  className="w-full min-h-[44px] rounded-xl bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isCreating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Swords className="w-4 h-4" />
                  )}
                  <span>{isCreating ? 'Criando sala...' : 'Criar Sala'}</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
                <span className="h-px flex-1 bg-white/10" />
                <span>ou</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              {/* Join Room Section */}
              <form
                onSubmit={(e) => void handleJoinRoom(e)}
                className="rounded-xl bg-[#101730] border border-sky-400/35 p-4 space-y-3"
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-sky-200">Entrar em Sala</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Digite o código de 6 caracteres recebido do anfitrião.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setJoinCode(normalizeRoomCode(e.target.value));
                    }}
                    placeholder="EX: A7K9P2"
                    aria-label="Código da sala PvP"
                    data-testid="pvp-join-code-input"
                    disabled={!isDeckReady || isJoining || isCreating}
                    className="flex-1 min-w-0 h-11 rounded-xl bg-[#070B18] border border-slate-600 focus:border-sky-400 px-3 font-mono-num text-base font-extrabold tracking-[0.2em] text-center uppercase text-[#F6E2A5] placeholder:text-slate-600 placeholder:tracking-wider outline-none disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    data-testid="pvp-join-room-btn"
                    disabled={!canSubmitJoin}
                    className="h-11 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#070913] font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isJoining ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>{isJoining ? 'Entrando' : 'Entrar'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
