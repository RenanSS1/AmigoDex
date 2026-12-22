import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Coins, PackageOpen, Settings, Swords, User, Volume2, VolumeX } from 'lucide-react';
import { AmigoDexAlbum, type AlbumMode } from './components/AmigoDexAlbum';
import { BattleArena } from './components/BattleArena';
import { CardCornerOrnaments } from './components/CardCornerOrnaments';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PackOpener } from './components/PackOpener';
import { ProfileAdminView } from './components/ProfileAdminView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StarterPickerScreen } from './components/StarterPickerScreen';
import { soundFx } from './game/audio';
import { formatCountdownHMS, getMsUntilNextDailyPack } from './game/economy';
import { isValidRoomCode, normalizeRoomCode } from './game/seededRng';
import type { BattleMode, CardDefinition } from './game/types';
import {
  clearActivePvpRoomCode,
  clearPendingPvpInviteCode,
  loadActivePvpRoomCode,
  loadPendingPvpInviteCode,
  savePendingPvpInviteCode,
} from './services/pvp';
import {
  DEFAULT_DEV_FLAGS,
  applyBattleOutcome,
  applyEvolution,
  applyPackOpening,
  canClaimDailyPack,
  chooseStarterCard,
  clearLocalState,
  createStarterState,
  deleteSavedDeck,
  devAddCoins,
  devMaxEvolutionAll,
  devResetPveFirstClear,
  devUnlockAllCards,
  devUnlockDailyPack,
  getEffectiveDevFlags,
  hydrateFromSupabaseIfSignedIn,
  loadLocalState,
  mergeCatalog,
  saveAdminCard,
  saveDeck,
  saveLocalState,
  selectActiveDeck,
  subscribeSupabaseSyncError,
  updateDevFlags,
  type DevFlags,
  type PersistedAppState,
  type SavedDeck,
} from './services/repository';
import { supabase } from './services/supabase';

type AppTab = 'packs' | 'album' | 'arena' | 'deck';

export default function App() {
  const [pendingPvpRoomCode, setPendingPvpRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const rawSala = params.get('sala');
    if (rawSala) {
      const normalized = normalizeRoomCode(rawSala);
      if (isValidRoomCode(normalized)) {
        savePendingPvpInviteCode(normalized);
        return normalized;
      }
    }
    return loadPendingPvpInviteCode();
  });

  const [gamePhase, setGamePhase] = useState<'title' | 'playing'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('autostart') === '1' ||
        params.has('code') ||
        params.has('sala') ||
        window.location.hash.includes('access_token=') ||
        Boolean(loadPendingPvpInviteCode()) ||
        Boolean(loadActivePvpRoomCode())
      ) {
        return 'playing';
      }
    }
    return 'title';
  });

  const [state, setState] = useState<PersistedAppState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<AppTab>('packs');
  const [albumMode, setAlbumMode] = useState<AlbumMode>('collection');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [inBattle, setInBattle] = useState(false);
  const [muted, setMuted] = useState(false);
  const [supabaseEmail, setSupabaseEmail] = useState<string | undefined>();
  const [syncError, setSyncError] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const stateRef = useRef(state);
  const hydratedEmailRef = useRef<string | null>(null);
  const syncToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const showSyncError = (message: string) => {
      setSyncError(message);
      if (syncToastTimerRef.current !== null) {
        window.clearTimeout(syncToastTimerRef.current);
      }
      syncToastTimerRef.current = window.setTimeout(() => {
        setSyncError(null);
        syncToastTimerRef.current = null;
      }, 8000);
    };

    const unsubscribe = subscribeSupabaseSyncError((message) => {
      showSyncError(`Erro ao salvar na nuvem: ${message}`);
    });

    return () => {
      unsubscribe();
      if (syncToastTimerRef.current !== null) {
        window.clearTimeout(syncToastTimerRef.current);
        syncToastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.body.dataset.state = gamePhase;
  }, [gamePhase]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    let authTimer: number | null = null;

    const hydrateSession = async () => {
      const res = await hydrateFromSupabaseIfSignedIn(stateRef.current);
      if (!active) return;

      if (res.error) {
        setSyncError(`Erro ao carregar dados da nuvem: ${res.error}`);
        if (syncToastTimerRef.current !== null) {
          window.clearTimeout(syncToastTimerRef.current);
        }
        syncToastTimerRef.current = window.setTimeout(() => {
          setSyncError(null);
          syncToastTimerRef.current = null;
        }, 8000);
        if (res.email) {
          setSupabaseEmail(res.email);
        }
        return;
      }

      if (res.skippedDueToPendingSync) {
        if (res.email) {
          setSupabaseEmail(res.email);
        }
        return;
      }

      if (!res.email) return;
      hydratedEmailRef.current = res.email;
      setSupabaseEmail(res.email);
      setState(res.state);
      saveLocalState(res.state);
    };

    void hydrateSession();

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const sessionEmail = session?.user?.email ?? null;

      if (event === 'TOKEN_REFRESHED') {
        if (sessionEmail && hydratedEmailRef.current === sessionEmail) {
          return;
        }
      }

      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        if (event === 'SIGNED_IN' && sessionEmail && hydratedEmailRef.current === sessionEmail) {
          return;
        }
        if (authTimer !== null) {
          window.clearTimeout(authTimer);
        }
        authTimer = window.setTimeout(() => {
          authTimer = null;
          void hydrateSession();
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        if (authTimer !== null) {
          window.clearTimeout(authTimer);
          authTimer = null;
        }
        hydratedEmailRef.current = null;
        clearLocalState();
        clearActivePvpRoomCode();
        clearPendingPvpInviteCode();
        setPendingPvpRoomCode(null);
        const fresh = createStarterState();
        setSyncError(null);
        setSupabaseEmail(undefined);
        setState(fresh);
        setActiveTab('packs');
        setAlbumMode('collection');
        setEditingDeckId(null);
        setShowAdminPanel(false);
        setInBattle(false);
      }
    });

    return () => {
      active = false;
      if (authTimer !== null) {
        window.clearTimeout(authTimer);
        authTimer = null;
      }
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (gamePhase !== 'title') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStartGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gamePhase]);

  useEffect(() => {
    if (gamePhase !== 'playing' || !state.profile.hasChosenStarter) return;
    if (pendingPvpRoomCode) {
      setActiveTab('arena');
      return;
    }
    if (supabaseEmail && loadActivePvpRoomCode()) {
      setActiveTab('arena');
    }
  }, [gamePhase, pendingPvpRoomCode, state.profile.hasChosenStarter, supabaseEmail]);

  const handleClearPvpInvite = () => {
    setPendingPvpRoomCode(null);
    clearPendingPvpInviteCode();
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('sala')) {
        url.searchParams.delete('sala');
        const nextSearch = url.searchParams.toString();
        const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  };

  const handleStartGame = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setGamePhase('playing');
  };

  const catalog = useMemo(() => mergeCatalog(state.customCards), [state.customCards]);
  const dailyAvailable = canClaimDailyPack(state.profile, now);
  const dailyCountdown = formatCountdownHMS(getMsUntilNextDailyPack(now));

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.setMuted(next);
  };

  const devFlags = getEffectiveDevFlags(state);

  const handleOpenPack = (source: 'daily' | 'coins') => {
    const res = applyPackOpening(state, source, new Date(), {
      devInfinitePacks: devFlags.devInfinitePacks,
    });
    if (!res.error) {
      setState(res.nextState);
    }
    return { pulls: res.pulls, error: res.error };
  };

  const handleEvolveCard = (cardId: string) => {
    const res = applyEvolution(state, cardId, {
      devFreeEvolution: devFlags.devFreeEvolution,
    });
    if (res.newStage) {
      setState(res.nextState);
    }
  };

  const handleUpdateDevFlags = (patch: Partial<DevFlags>) => {
    setState((prev) => updateDevFlags(prev, patch));
  };

  const handleDevUnlockAllCards = (includeCreatorPromo: boolean) => {
    setState((prev) => devUnlockAllCards(prev, { includeCreatorPromo }));
  };

  const handleDevMaxEvolutionAll = () => {
    setState((prev) => devMaxEvolutionAll(prev));
  };

  const handleDevAddCoins = (amount: number) => {
    setState((prev) => devAddCoins(prev, amount));
  };

  const handleDevUnlockDailyPack = () => {
    setState((prev) => devUnlockDailyPack(prev));
  };

  const handleDevResetPveFirstClear = () => {
    setState((prev) => devResetPveFirstClear(prev));
  };

  const handleFinishBattle = async (params: {
    mode: BattleMode;
    opponentId: string;
    won: boolean;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
  }) => {
    const res = await applyBattleOutcome(state, params);
    setState(res.nextState);
    return {
      unlockedCreatorSerial: res.unlockedCreatorSerial,
      isFirstClear: res.isFirstClear,
      isTrainingReplay: res.isTrainingReplay,
      gainedCoins: res.gainedCoins,
      gainedXp: res.gainedXp,
    };
  };

  const handleSaveDeck = (
    payload: { id?: string; name: string; cardIds: string[]; accessoryCardId?: string | null },
    setAsActive = false
  ): SavedDeck => {
    const res = saveDeck(state, payload, setAsActive);
    setState(res.nextState);
    return res.savedDeck;
  };

  const handleSelectActiveDeck = (deckId: string) => {
    setState((prev) => selectActiveDeck(prev, deckId));
  };

  const handleDeleteDeck = (deckId: string) => {
    setState((prev) => deleteSavedDeck(prev, deckId));
  };

  const handleOpenMyDecks = (deckIdToEdit?: string) => {
    setActiveTab('album');
    setAlbumMode('decks');
    setEditingDeckId(deckIdToEdit ?? null);
    setShowAdminPanel(false);
  };

  const handleSaveAdminCard = (card: CardDefinition) => {
    setState((prev) => saveAdminCard(prev, card));
  };

  const handleConfirmStarter = (cardId: string) => {
    const res = chooseStarterCard(state, cardId);
    if (!res.error) {
      soundFx.playVictory();
      setState(res.nextState);
      setActiveTab('packs');
      setAlbumMode('collection');
      setEditingDeckId(null);
      setShowAdminPanel(false);
    }
  };

  const handleResetLocal = () => {
    const fresh = createStarterState();
    saveLocalState(fresh);
    setState(fresh);
    setActiveTab('packs');
    setAlbumMode('collection');
    setEditingDeckId(null);
    setShowAdminPanel(false);
    setInBattle(false);
  };

  const openAdminShortcut = () => {
    if (!state.profile.isAdmin) return;
    setActiveTab('deck');
    setShowAdminPanel(true);
  };

  const dismissSyncError = () => {
    setSyncError(null);
    if (syncToastTimerRef.current !== null) {
      window.clearTimeout(syncToastTimerRef.current);
      syncToastTimerRef.current = null;
    }
  };

  const syncErrorBanner = syncError ? (
    <div
      role="alert"
      data-testid="supabase-sync-error-banner"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-lg bg-[#2A0E16]/95 border border-rose-500/60 px-3 py-2 shadow-lg backdrop-blur-sm flex items-start justify-between gap-3 text-xs text-rose-100"
    >
      <p className="leading-snug break-words">{syncError}</p>
      <button
        type="button"
        onClick={dismissSyncError}
        aria-label="Fechar aviso de sincronização"
        className="shrink-0 text-rose-300 hover:text-white font-semibold cursor-pointer px-1"
      >
        ✕
      </button>
    </div>
  ) : null;

  // === TITLE / ARRIVAL SCREEN ===
  if (gamePhase === 'title') {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center px-4 py-8 relative overflow-hidden">
        <OfflineIndicator />
        {syncErrorBanner}

        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#E5C16C]">
              <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                <polygon
                  points="12,2 21,7 21,17 12,22 3,17 3,7"
                  fill="none"
                  stroke="#C89B3C"
                  strokeWidth="2"
                />
                <polygon points="12,6 16,12 12,18 8,12" fill="#38BDF8" />
              </svg>
              <span>Temporada 1 · PalHeimMon</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#F6E2A5] leading-tight text-balance">
              AmigoDex
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md mx-auto lg:mx-0">
              Abra pacotes diários, evolua suas cartas e vença o Desafio do Criador na Arena AmigoDex.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={handleStartGame}
                className="w-full sm:w-auto min-h-[50px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] border border-[#F6E2A5]/60 text-[#070913] font-bold text-sm px-8 py-3 cursor-pointer transition-colors"
              >
                Entrar no AmigoDex
              </button>
              <PWAInstallButton />
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <div className="relative w-60 sm:w-76">
              <div
                className="absolute -inset-6 rounded-full blur-3xl opacity-45 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(circle, rgba(56,189,248,0.35), rgba(200,155,60,0.22), transparent)',
                }}
              />
              <div className="relative aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/80 overflow-hidden shadow-2xl bg-[#0B0F20]">
                <CardCornerOrnaments color="#F6E2A5" size={18} />
                <img
                  src="/assets/booster-pack.webp"
                  alt="Pacote Booster AmigoDex PalHeimMon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute bottom-4 inset-x-4 text-center">
                  <p className="font-display text-sm font-bold text-[#F6E2A5]">
                    {dailyAvailable ? 'Pacote Diário Pronto' : dailyCountdown}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // === FIRST-TIME STARTER PICKER ===
  if (!state.profile.hasChosenStarter) {
    return (
      <>
        <OfflineIndicator />
        {syncErrorBanner}
        <StarterPickerScreen catalog={catalog} onConfirmStarter={handleConfirmStarter} />
      </>
    );
  }

  // === MAIN GAME SHELL ===
  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'packs', label: 'Pacotes', icon: <PackageOpen className="w-5 h-5" /> },
    { id: 'album', label: 'Álbum', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'arena', label: 'Arena', icon: <Swords className="w-5 h-5" /> },
    { id: 'deck', label: 'Perfil', icon: <User className="w-5 h-5" /> },
  ];

  const isPacksTab = activeTab === 'packs';
  const isFullscreenBattle = activeTab === 'arena' && inBattle;

  return (
    <div className={isFullscreenBattle ? 'h-[100dvh] overflow-hidden flex flex-col' : 'min-h-[100dvh] flex flex-col'}>
      <OfflineIndicator />
      {syncErrorBanner}

      {/* Single Compact Top Header (hidden during active 100dvh Arena match) */}
      {!isFullscreenBattle && (
        <header className="sticky top-0 z-40 h-12 sm:h-14 shrink-0 bg-[#070913] border-b border-[#C89B3C]/25">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2 md:gap-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('packs')}
            className="font-display text-sm sm:text-base font-bold tracking-wider text-[#F6E2A5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            AMIGODEX
          </button>

          {/* Desktop Navigation Links */}
          <nav
            aria-label="Navegação Principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'deck') setShowAdminPanel(false);
                  }}
                  className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                    active
                      ? 'text-[#F6E2A5] border-[#C89B3C]'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Compact Utilities: Coins + Admin Gear + Sound */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              data-testid="header-coins-pill"
              className="h-8 sm:h-9 rounded-lg bg-[#10152B] border border-[#C89B3C]/50 px-2.5 flex items-center gap-1.5"
            >
              <Coins className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
              <span className="font-mono-num text-xs font-bold text-[#F6E2A5]">
                {state.profile.coins}
              </span>
            </div>

            {state.profile.isAdmin && (
              <button
                type="button"
                onClick={openAdminShortcut}
                aria-label="Abrir Admin"
                title="Painel Admin"
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  activeTab === 'deck' && showAdminPanel
                    ? 'bg-[#1C254A] border-[#C89B3C] text-[#F6E2A5]'
                    : 'bg-[#10152B] hover:bg-[#192142] border-[#C89B3C]/35 text-slate-300'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ativar som' : 'Silenciar som'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#10152B] hover:bg-[#192142] border border-[#C89B3C]/35 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#E5C16C]" />
              )}
            </button>
          </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <main
        className={
          isFullscreenBattle
            ? 'flex-1 h-[100dvh] overflow-hidden'
            : isPacksTab
            ? 'flex-1 flex flex-col justify-center px-3 sm:px-4 pt-2 pb-[72px] md:pb-6 overflow-hidden'
            : 'flex-1 px-3 sm:px-4 pt-4 pb-24 md:py-6'
        }
      >
        {activeTab === 'packs' && (
          <PackOpener
            profile={state.profile}
            inventory={state.inventory}
            devInfinitePacks={devFlags.devInfinitePacks}
            onOpenPack={handleOpenPack}
            onGoToAlbum={() => setActiveTab('album')}
          />
        )}

        {activeTab === 'album' && (
          <AmigoDexAlbum
            catalog={catalog}
            inventory={state.inventory}
            savedDecks={state.savedDecks}
            activeDeckId={state.activeDeckId}
            albumMode={albumMode}
            editingDeckId={editingDeckId}
            devFreeEvolution={devFlags.devFreeEvolution}
            onChangeAlbumMode={setAlbumMode}
            onStartEditingDeck={setEditingDeckId}
            onSelectActiveDeck={handleSelectActiveDeck}
            onSaveDeck={handleSaveDeck}
            onDeleteDeck={handleDeleteDeck}
            onEvolveCard={handleEvolveCard}
            onGoToPacks={() => setActiveTab('packs')}
          />
        )}

        {activeTab === 'arena' && (
          <BattleArena
            catalog={catalog}
            inventory={state.inventory}
            savedDecks={state.savedDecks}
            activeDeckId={state.activeDeckId}
            clearedPveIds={state.profile.clearedPveIds}
            profile={state.profile}
            isSupabaseSignedIn={Boolean(supabaseEmail)}
            initialPvpRoomCode={pendingPvpRoomCode}
            onClearPvpRoomInvite={handleClearPvpInvite}
            onSelectActiveDeck={handleSelectActiveDeck}
            onEditActiveDeck={(deckId) => handleOpenMyDecks(deckId || undefined)}
            onGoToPacks={() => setActiveTab('packs')}
            onBattleActiveChange={setInBattle}
            onFinishBattle={handleFinishBattle}
          />
        )}

        {activeTab === 'deck' && (
          <ProfileAdminView
            profile={state.profile}
            savedDecks={state.savedDecks}
            activeDeckId={state.activeDeckId}
            supabaseEmail={supabaseEmail}
            showAdmin={showAdminPanel}
            devFlags={devFlags}
            onToggleAdmin={setShowAdminPanel}
            onSelectActiveDeck={handleSelectActiveDeck}
            onOpenMyDecks={(deckId) => handleOpenMyDecks(deckId)}
            onSaveAdminCard={handleSaveAdminCard}
            onUpdateDevFlags={handleUpdateDevFlags}
            onDevUnlockAllCards={handleDevUnlockAllCards}
            onDevMaxEvolutionAll={handleDevMaxEvolutionAll}
            onDevAddCoins={handleDevAddCoins}
            onDevUnlockDailyPack={handleDevUnlockDailyPack}
            onDevResetPveFirstClear={handleDevResetPveFirstClear}
            onResetLocal={handleResetLocal}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Tab Bar */}
      {!isFullscreenBattle && (
        <nav
          aria-label="Navegação Mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-[#080C1B]/95 backdrop-blur-md border-t border-[#C89B3C]/35 grid grid-cols-4 items-center"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'deck') setShowAdminPanel(false);
                }}
                className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[#F6E2A5]' : 'text-slate-400'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
