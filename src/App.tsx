import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Coins, PackageOpen, Swords, User, Volume2, VolumeX } from 'lucide-react';
import { AmigoDexAlbum, type AlbumMode } from './components/AmigoDexAlbum';
import { AuthGateScreen } from './components/AuthGateScreen';
import { BattleArena } from './components/BattleArena';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PackOpener } from './components/PackOpener';
import { ProfileAdminView } from './components/ProfileAdminView';
import { StarterPickerScreen } from './components/StarterPickerScreen';
import { soundFx } from './game/audio';
import type { BattleMode } from './game/types';
import {
  capturePendingRoomFromUrl,
  consumePendingRoomCode,
  resolveHydrationOutcome,
  resolvePostSyncDestination,
  type AuthGateStatus,
} from './services/authGate';
import {
  clearActivePvpRoomCode,
  clearPendingPvpInviteCode,
  loadActivePvpRoomCode,
  savePendingPvpInviteCode,
} from './services/pvp';
import {
  applyBattleOutcome,
  applyEvolution,
  applyPackOpening,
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
  saveDeck,
  saveLocalState,
  selectActiveDeck,
  subscribeSupabaseSyncError,
  updateDevFlags,
  type DevFlags,
  type PersistedAppState,
  type SavedDeck,
} from './services/repository';
import { signInWithGoogle, signOutSupabase, supabase } from './services/supabase';

type AppTab = 'packs' | 'album' | 'arena' | 'deck';

export default function App() {
  const [pendingPvpRoomCode, setPendingPvpRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return capturePendingRoomFromUrl(window.location.search);
  });

  const [authGateStatus, setAuthGateStatus] = useState<AuthGateStatus>(() =>
    supabase ? 'checking' : 'unauthenticated'
  );
  const [gateSyncError, setGateSyncError] = useState<string | null>(null);

  const [state, setState] = useState<PersistedAppState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<AppTab>('packs');
  const [albumMode, setAlbumMode] = useState<AlbumMode>('collection');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [inBattle, setInBattle] = useState(false);
  const [muted, setMuted] = useState(false);
  const [supabaseEmail, setSupabaseEmail] = useState<string | undefined>();
  const [syncError, setSyncError] = useState<string | null>(null);
  const stateRef = useRef(state);
  const authGateStatusRef = useRef(authGateStatus);
  const hydratedEmailRef = useRef<string | null>(null);
  const hydrationRunIdRef = useRef(0);
  const syncToastTimerRef = useRef<number | null>(null);
  const runHydrationRef = useRef<((options?: { showLoading?: boolean }) => Promise<void>) | null>(
    null
  );
  const resetOnSignOutRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    authGateStatusRef.current = authGateStatus;
  }, [authGateStatus]);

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
    document.body.dataset.state = authGateStatus === 'ready' ? 'playing' : 'auth';
  }, [authGateStatus]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    let authTimer: number | null = null;

    const resetOnSignOut = () => {
      if (authTimer !== null) {
        window.clearTimeout(authTimer);
        authTimer = null;
      }
      hydrationRunIdRef.current += 1;
      hydratedEmailRef.current = null;
      clearLocalState();
      clearActivePvpRoomCode();
      clearPendingPvpInviteCode();
      setPendingPvpRoomCode(null);
      const fresh = createStarterState();
      setSyncError(null);
      setGateSyncError(null);
      setSupabaseEmail(undefined);
      setState(fresh);
      setActiveTab('packs');
      setAlbumMode('collection');
      setEditingDeckId(null);
      setInBattle(false);
      setAuthGateStatus('unauthenticated');
    };

    const hydrateSession = async (options?: { showLoading?: boolean }) => {
      if (!supabase) {
        if (!active) return;
        setAuthGateStatus('unauthenticated');
        return;
      }

      const runId = ++hydrationRunIdRef.current;
      const wasAlreadyReady = authGateStatusRef.current === 'ready';

      if (options?.showLoading || !wasAlreadyReady) {
        setGateSyncError(null);
        if (authGateStatusRef.current !== 'checking' || options?.showLoading) {
          setAuthGateStatus('syncing');
        }
      }

      const res = await hydrateFromSupabaseIfSignedIn(stateRef.current);
      if (!active || runId !== hydrationRunIdRef.current) return;

      const outcome = resolveHydrationOutcome(res, wasAlreadyReady);

      if (outcome.nextStatus === 'sync_error') {
        if (outcome.email) {
          setSupabaseEmail(outcome.email);
        }
        setGateSyncError(outcome.errorMessage);
        setAuthGateStatus('sync_error');
        return;
      }

      if (outcome.nextStatus === 'unauthenticated') {
        hydratedEmailRef.current = null;
        setSupabaseEmail(undefined);
        setGateSyncError(null);
        setAuthGateStatus('unauthenticated');
        return;
      }

      if (outcome.shouldApplyState && outcome.email) {
        hydratedEmailRef.current = outcome.email;
        setSupabaseEmail(outcome.email);
        setState(res.state);
        saveLocalState(res.state);
      } else if (outcome.email) {
        setSupabaseEmail(outcome.email);
      }

      setGateSyncError(null);
      setAuthGateStatus('ready');
    };

    runHydrationRef.current = hydrateSession;
    resetOnSignOutRef.current = resetOnSignOut;

    void hydrateSession();

    if (!supabase) {
      return () => {
        active = false;
        runHydrationRef.current = null;
        resetOnSignOutRef.current = null;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const sessionEmail = session?.user?.email ?? null;

      if (event === 'TOKEN_REFRESHED') {
        if (
          authGateStatusRef.current === 'ready' &&
          sessionEmail &&
          hydratedEmailRef.current === sessionEmail
        ) {
          return;
        }
      }

      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        if (
          authGateStatusRef.current === 'ready' &&
          sessionEmail &&
          hydratedEmailRef.current === sessionEmail
        ) {
          return;
        }
        if (authTimer !== null) {
          window.clearTimeout(authTimer);
        }
        authTimer = window.setTimeout(() => {
          authTimer = null;
          void hydrateSession({ showLoading: true });
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        resetOnSignOut();
      }
    });

    return () => {
      active = false;
      runHydrationRef.current = null;
      resetOnSignOutRef.current = null;
      if (authTimer !== null) {
        window.clearTimeout(authTimer);
        authTimer = null;
      }
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authGateStatus !== 'ready' || !state.profile.hasChosenStarter) return;

    const destination = resolvePostSyncDestination(
      state.profile.hasChosenStarter,
      pendingPvpRoomCode
    );

    if (destination === 'arena_pvp') {
      const consumedCode = consumePendingRoomCode(pendingPvpRoomCode);
      if (consumedCode && consumedCode !== pendingPvpRoomCode) {
        setPendingPvpRoomCode(consumedCode);
      }
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (url.searchParams.has('sala')) {
          url.searchParams.delete('sala');
          const nextSearch = url.searchParams.toString();
          const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
      setActiveTab('arena');
      return;
    }

    if (supabaseEmail && loadActivePvpRoomCode()) {
      setActiveTab('arena');
    }
  }, [authGateStatus, pendingPvpRoomCode, state.profile.hasChosenStarter, supabaseEmail]);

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

  const handleGoogleSignIn = async () => {
    if (typeof window !== 'undefined') {
      const captured = capturePendingRoomFromUrl(window.location.search);
      const codeToPreserve = captured ?? pendingPvpRoomCode;
      if (codeToPreserve) {
        savePendingPvpInviteCode(codeToPreserve);
        setPendingPvpRoomCode(codeToPreserve);
      }
    }
    await signInWithGoogle();
  };

  const handleRetrySync = () => {
    void runHydrationRef.current?.({ showLoading: true });
  };

  const handleGateSignOut = async () => {
    try {
      await signOutSupabase();
    } catch {
      try {
        await supabase?.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore local signOut fallback error
      }
    } finally {
      resetOnSignOutRef.current?.();
    }
  };

  const catalog = useMemo(() => mergeCatalog(state.customCards), [state.customCards]);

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
      unlockedCreatorCard: res.unlockedCreatorCard,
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
  };

  const handleConfirmStarter = (cardId: string) => {
    const res = chooseStarterCard(state, cardId);
    if (!res.error) {
      soundFx.playVictory();
      setState(res.nextState);
      setActiveTab('packs');
      setAlbumMode('collection');
      setEditingDeckId(null);
    }
  };

  const handleResetLocal = () => {
    const fresh = createStarterState();
    saveLocalState(fresh);
    setState(fresh);
    setActiveTab('packs');
    setAlbumMode('collection');
    setEditingDeckId(null);
    setInBattle(false);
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

  // === MANDATORY AUTH + SUPABASE SYNC GATE ===
  if (authGateStatus !== 'ready') {
    return (
      <AuthGateScreen
        status={authGateStatus}
        pendingPvpRoomCode={pendingPvpRoomCode}
        supabaseEmail={supabaseEmail}
        syncErrorMessage={gateSyncError}
        onGoogleSignIn={handleGoogleSignIn}
        onRetrySync={handleRetrySync}
        onSignOut={handleGateSignOut}
      />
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
                  onClick={() => setActiveTab(item.id)}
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

          {/* Right Compact Utilities: Coins + Sound */}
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
            devFlags={devFlags}
            onSelectActiveDeck={handleSelectActiveDeck}
            onOpenMyDecks={(deckId) => handleOpenMyDecks(deckId)}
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
                onClick={() => setActiveTab(item.id)}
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
