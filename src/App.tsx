import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Coins, PackageOpen, Swords, User, Volume2, VolumeX } from 'lucide-react';
import { AmigoDexAlbum, type AlbumMode } from './components/AmigoDexAlbum';
import { AuthGateScreen } from './components/AuthGateScreen';
import { BattleArena } from './components/BattleArena';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PackOpener } from './components/PackOpener';
import { ProfileAdminView } from './components/ProfileAdminView';
import { ShopView } from './components/ShopView';
import { StarterPickerScreen } from './components/StarterPickerScreen';
import { soundFx } from './game/audio';
import {
  DAILY_SHOP_PURCHASE_LIMIT,
  buyLocalDailyShopCard,
  claimLocalMission,
  clearLocalShopMissionsLedger,
  devResetLocalDailyShop,
  ensureLocalShopAndMissionsForDate,
  loadLocalShopMissionsLedger,
  recordLocalBattleForMissions,
  rerollLocalDailyShop,
  saveLocalShopMissionsLedger,
  toShopAndMissionsState,
  type DevShopResetMode,
  type MissionType,
  type ShopAndMissionsState,
} from './game/shopMissions';
import { clearLocalTowerState } from './game/towerMode';
import { clearLocalWeeklyMutatorRecords } from './game/weeklyMutator';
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
  buyDailyShopCardViaSupabase,
  claimMissionViaSupabase,
  devResetDailyShopViaSupabase,
  fetchShopAndMissionsState,
  rerollDailyShopViaSupabase,
} from './services/shopMissions';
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
  hasPendingSupabaseSync,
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
  const [packsSubView, setPacksSubView] = useState<'packs' | 'shop'>('packs');
  const [shopState, setShopState] = useState<ShopAndMissionsState | null>(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [shopBusyAction, setShopBusyAction] = useState<string | null>(null);
  const [shopFeedback, setShopFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [missionFeedback, setMissionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [albumMode, setAlbumMode] = useState<AlbumMode>('collection');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [inBattle, setInBattle] = useState(false);
  const [muted, setMuted] = useState(false);
  const [supabaseEmail, setSupabaseEmail] = useState<string | undefined>();
  const [syncError, setSyncError] = useState<string | null>(null);
  const stateRef = useRef(state);
  const activeTabRef = useRef(activeTab);
  const authGateStatusRef = useRef(authGateStatus);
  const hydratedEmailRef = useRef<string | null>(null);
  const hydrationRunIdRef = useRef(0);
  const syncToastTimerRef = useRef<number | null>(null);
  const shopFeedbackTimerRef = useRef<number | null>(null);
  const missionFeedbackTimerRef = useRef<number | null>(null);
  const shopRefreshSeqRef = useRef(0);
  const runHydrationRef = useRef<((options?: { showLoading?: boolean }) => Promise<void>) | null>(
    null
  );
  const resetOnSignOutRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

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
  }, [activeTab, packsSubView]);

  useEffect(() => {
    return () => {
      if (shopFeedbackTimerRef.current !== null) {
        window.clearTimeout(shopFeedbackTimerRef.current);
      }
      if (missionFeedbackTimerRef.current !== null) {
        window.clearTimeout(missionFeedbackTimerRef.current);
      }
    };
  }, []);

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
      clearLocalShopMissionsLedger();
      clearLocalTowerState();
      clearLocalWeeklyMutatorRecords();
      clearActivePvpRoomCode();
      clearPendingPvpInviteCode();
      setPendingPvpRoomCode(null);
      const fresh = createStarterState();
      setSyncError(null);
      setGateSyncError(null);
      setSupabaseEmail(undefined);
      setState(fresh);
      setActiveTab('packs');
      setPacksSubView('packs');
      setShopState(null);
      setShopFeedback(null);
      setMissionFeedback(null);
      setShopBusyAction(null);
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
  const catalogRef = useRef(catalog);
  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  const showShopFeedback = useCallback((type: 'success' | 'error', message: string) => {
    setShopFeedback({ type, message });
    if (shopFeedbackTimerRef.current !== null) {
      window.clearTimeout(shopFeedbackTimerRef.current);
    }
    shopFeedbackTimerRef.current = window.setTimeout(() => {
      setShopFeedback(null);
      shopFeedbackTimerRef.current = null;
    }, 5500);
  }, []);

  const showMissionFeedback = useCallback((type: 'success' | 'error', message: string) => {
    setMissionFeedback({ type, message });
    if (missionFeedbackTimerRef.current !== null) {
      window.clearTimeout(missionFeedbackTimerRef.current);
    }
    missionFeedbackTimerRef.current = window.setTimeout(() => {
      setMissionFeedback(null);
      missionFeedbackTimerRef.current = null;
    }, 5500);
  }, []);

  const refreshShopAndMissions = useCallback(async () => {
    const seq = ++shopRefreshSeqRef.current;
    setShopLoading(true);
    try {
      if (supabase && supabaseEmail) {
        const remote = await fetchShopAndMissionsState();
        if (seq !== shopRefreshSeqRef.current) return;
        if (remote) {
          setShopState(remote.state);
          if (!hasPendingSupabaseSync()) {
            setState((prev) => {
              if (prev.profile.coins === remote.coins) return prev;
              const next: PersistedAppState = {
                ...prev,
                profile: { ...prev.profile, coins: remote.coins },
              };
              saveLocalState(next);
              return next;
            });
          }
          return;
        }
      }
      const ensured = ensureLocalShopAndMissionsForDate(
        loadLocalShopMissionsLedger(),
        catalogRef.current
      );
      saveLocalShopMissionsLedger(ensured);
      if (seq !== shopRefreshSeqRef.current) return;
      setShopState(toShopAndMissionsState(ensured));
    } catch (err) {
      if (seq !== shopRefreshSeqRef.current) return;
      const msg = err instanceof Error ? err.message : 'Falha ao carregar Loja e Missões.';
      if (activeTabRef.current === 'arena') {
        showMissionFeedback('error', msg);
      } else {
        showShopFeedback('error', msg);
      }
    } finally {
      if (seq === shopRefreshSeqRef.current) {
        setShopLoading(false);
      }
    }
  }, [showMissionFeedback, showShopFeedback, supabaseEmail]);

  useEffect(() => {
    if (authGateStatus !== 'ready' || !state.profile.hasChosenStarter) return;
    if (activeTab === 'packs' || activeTab === 'arena') {
      void refreshShopAndMissions();
    }
  }, [activeTab, authGateStatus, packsSubView, refreshShopAndMissions, state.profile.hasChosenStarter]);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'packs') {
      setPacksSubView('packs');
    } else {
      setPacksSubView('packs');
    }
  };

  const handleClaimMission = async (missionType: MissionType) => {
    if (shopBusyAction !== null) return;
    setShopBusyAction(`claim:${missionType}`);
    setMissionFeedback(null);
    try {
      if (supabase && supabaseEmail) {
        const res = await claimMissionViaSupabase(missionType);
        soundFx.playVictory();
        setState((prev) => {
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.coins },
          };
          saveLocalState(next);
          return next;
        });
        showMissionFeedback(
          'success',
          `Missão resgatada! +${res.rewardCoins} moedas adicionadas.`
        );
        await refreshShopAndMissions();
      } else {
        const ledger = ensureLocalShopAndMissionsForDate(
          loadLocalShopMissionsLedger(),
          catalogRef.current
        );
        const res = claimLocalMission(ledger, stateRef.current.profile.coins, missionType);
        if (res.error) {
          showMissionFeedback('error', res.error);
          return;
        }
        soundFx.playVictory();
        saveLocalShopMissionsLedger(res.nextLedger);
        setShopState(toShopAndMissionsState(res.nextLedger));
        setState((prev) => {
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.nextCoins },
          };
          saveLocalState(next);
          return next;
        });
        showMissionFeedback(
          'success',
          `Missão resgatada! +${res.rewardCoins} moedas adicionadas.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível resgatar a missão.';
      showMissionFeedback('error', msg);
    } finally {
      setShopBusyAction(null);
    }
  };

  const handleBuyShopCard = async (cardId: string) => {
    if (shopBusyAction !== null) return;
    setShopBusyAction(`buy:${cardId}`);
    setShopFeedback(null);
    const cardName = catalog.find((c) => c.id === cardId)?.name ?? 'Carta';
    try {
      const nowIso = new Date().toISOString();
      if (supabase && supabaseEmail) {
        const res = await buyDailyShopCardViaSupabase(cardId);
        soundFx.playCardFlip(true);
        setState((prev) => {
          const existing = prev.inventory[res.cardId];
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.coins },
            inventory: {
              ...prev.inventory,
              [res.cardId]: {
                cardId: res.cardId,
                copies: res.newCopies,
                stage: res.stage,
                serialNumber: existing?.serialNumber,
                unlockedAt: existing?.unlockedAt ?? nowIso,
              },
            },
          };
          saveLocalState(next);
          return next;
        });
        showShopFeedback(
          'success',
          `${cardName} comprada por ${res.priceCoins} moedas! (${res.dailyPurchasesUsed}/${res.dailyPurchasesLimit} hoje)`
        );
        await refreshShopAndMissions();
      } else {
        const ledger = ensureLocalShopAndMissionsForDate(
          loadLocalShopMissionsLedger(),
          catalogRef.current
        );
        const res = buyLocalDailyShopCard(ledger, stateRef.current.profile.coins, cardId);
        if (res.error) {
          showShopFeedback('error', res.error);
          return;
        }
        soundFx.playCardFlip(true);
        saveLocalShopMissionsLedger(res.nextLedger);
        setShopState(toShopAndMissionsState(res.nextLedger));
        setState((prev) => {
          const existing = prev.inventory[cardId];
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.nextCoins },
            inventory: {
              ...prev.inventory,
              [cardId]: existing
                ? { ...existing, copies: existing.copies + 1 }
                : { cardId, copies: 1, stage: 1, unlockedAt: nowIso },
            },
          };
          saveLocalState(next);
          return next;
        });
        showShopFeedback(
          'success',
          `${cardName} comprada por ${res.priceCoins} moedas! (${res.nextLedger.dailyPurchasesUsed}/${DAILY_SHOP_PURCHASE_LIMIT} hoje)`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível comprar esta carta.';
      showShopFeedback('error', msg);
    } finally {
      setShopBusyAction(null);
    }
  };

  const handleRerollShop = async () => {
    if (shopBusyAction !== null) return;
    setShopBusyAction('reroll');
    setShopFeedback(null);
    try {
      if (supabase && supabaseEmail) {
        const res = await rerollDailyShopViaSupabase();
        soundFx.playCardFlip(false);
        setState((prev) => {
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.coins },
          };
          saveLocalState(next);
          return next;
        });
        if (shopState) {
          setShopState((prev) =>
            prev
              ? {
                  ...prev,
                  dayKey: res.dayKey || prev.dayKey,
                  weekKey: res.weekKey || prev.weekKey,
                  offers: res.offers,
                  dailyRerollsUsed: res.dailyRerollsUsed,
                  dailyRerollsLimit: res.dailyRerollsLimit,
                  dailyPurchasesUsed: res.dailyPurchasesUsed,
                  dailyPurchasesLimit: res.dailyPurchasesLimit,
                }
              : prev
          );
        } else {
          await refreshShopAndMissions();
        }
        showShopFeedback(
          'success',
          res.rerollCost === 0
            ? `Vitrine renovada gratuitamente! (${res.dailyRerollsUsed}/${res.dailyRerollsLimit} hoje)`
            : `Vitrine renovada por ${res.rerollCost} moedas! (${res.dailyRerollsUsed}/${res.dailyRerollsLimit} hoje)`
        );
      } else {
        const ledger = ensureLocalShopAndMissionsForDate(
          loadLocalShopMissionsLedger(),
          catalogRef.current
        );
        const res = rerollLocalDailyShop(
          ledger,
          stateRef.current.profile.coins,
          catalogRef.current
        );
        if (res.error) {
          showShopFeedback('error', res.error);
          return;
        }
        soundFx.playCardFlip(false);
        saveLocalShopMissionsLedger(res.nextLedger);
        setShopState(toShopAndMissionsState(res.nextLedger));
        setState((prev) => {
          const next: PersistedAppState = {
            ...prev,
            profile: { ...prev.profile, coins: res.nextCoins },
          };
          saveLocalState(next);
          return next;
        });
        showShopFeedback(
          'success',
          res.rerollCost === 0
            ? `Vitrine renovada gratuitamente! (${res.nextLedger.dailyRerollsUsed}/2 hoje)`
            : `Vitrine renovada por ${res.rerollCost} moedas! (${res.nextLedger.dailyRerollsUsed}/2 hoje)`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível renovar a vitrine.';
      showShopFeedback('error', msg);
    } finally {
      setShopBusyAction(null);
    }
  };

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

  const handleDevResetDailyShop = async (
    mode: DevShopResetMode
  ): Promise<{ ok: boolean; message: string }> => {
    if (!stateRef.current.profile.isTestAccount) {
      return {
        ok: false,
        message: 'Acesso negado: recurso exclusivo para conta de teste.',
      };
    }

    const modeLabels: Record<DevShopResetMode, string> = {
      all: 'Loja Diária resetada (vitrine, compra 0/1 e renovações 0/2).',
      purchase: 'Compra diária liberada (0/1).',
      rerolls: 'Renovações da vitrine zeradas (0/2).',
      showcase: 'Nova vitrine diária sorteada.',
    };

    try {
      if (supabase && supabaseEmail) {
        await devResetDailyShopViaSupabase(mode);
        await refreshShopAndMissions();
      } else {
        const ledger = loadLocalShopMissionsLedger();
        const nextLedger = devResetLocalDailyShop(ledger, catalogRef.current, mode);
        saveLocalShopMissionsLedger(nextLedger);
        setShopState(toShopAndMissionsState(nextLedger));
      }
      setShopFeedback(null);
      return { ok: true, message: modeLabels[mode] };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível resetar a Loja Diária.';
      return { ok: false, message };
    }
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
    if (supabase && supabaseEmail) {
      void refreshShopAndMissions();
    } else {
      const ensured = ensureLocalShopAndMissionsForDate(
        loadLocalShopMissionsLedger(),
        catalogRef.current
      );
      const updated = recordLocalBattleForMissions(ensured, {
        mode: params.mode,
        won: params.won,
      });
      saveLocalShopMissionsLedger(updated);
      setShopState(toShopAndMissionsState(updated));
    }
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
    clearLocalShopMissionsLedger();
    clearLocalTowerState();
    clearLocalWeeklyMutatorRecords();
    saveLocalState(fresh);
    setState(fresh);
    setActiveTab('packs');
    setPacksSubView('packs');
    setShopState(null);
    setShopFeedback(null);
    setMissionFeedback(null);
    setShopBusyAction(null);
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
            onClick={() => handleSelectTab('packs')}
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
                  onClick={() => handleSelectTab(item.id)}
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
            : isPacksTab && packsSubView === 'packs'
            ? 'flex-1 flex flex-col justify-start md:justify-center px-3 sm:px-4 pt-3 pb-24 md:py-6 overflow-x-hidden'
            : 'flex-1 px-3 sm:px-4 pt-4 pb-24 md:py-6'
        }
      >
        {activeTab === 'packs' && packsSubView === 'packs' && (
          <PackOpener
            profile={state.profile}
            inventory={state.inventory}
            devInfinitePacks={devFlags.devInfinitePacks}
            shopState={shopState}
            shopLoading={shopLoading}
            onOpenPack={handleOpenPack}
            onGoToAlbum={() => handleSelectTab('album')}
            onEnterShop={() => {
              setShopFeedback(null);
              setPacksSubView('shop');
            }}
          />
        )}

        {activeTab === 'packs' && packsSubView === 'shop' && (
          <ShopView
            profile={state.profile}
            catalog={catalog}
            inventory={state.inventory}
            shopState={shopState}
            loading={shopLoading}
            busyAction={shopBusyAction}
            feedback={shopFeedback}
            onBack={() => {
              setShopFeedback(null);
              setPacksSubView('packs');
            }}
            onBuyCard={handleBuyShopCard}
            onRerollShop={handleRerollShop}
            onRefresh={() => void refreshShopAndMissions()}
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
            shopState={shopState}
            missionsLoading={shopLoading}
            missionBusyAction={shopBusyAction}
            missionFeedback={missionFeedback}
            onClaimMission={handleClaimMission}
            onRefreshMissions={() => void refreshShopAndMissions()}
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
            onDevResetDailyShop={handleDevResetDailyShop}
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
                onClick={() => handleSelectTab(item.id)}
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
