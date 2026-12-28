import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Clock,
  Coins,
  HelpCircle,
  Layers,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { AMIZADE_CARD_ID, RARITY_META } from '../game/cards';
import {
  WEEKLY_COIN_PACK_COST,
  canBuyWeeklyCoinPack,
  canClaimDailyPack,
  formatCountdownHMS,
  formatWeeklyCooldown,
  getMsUntilNextDailyPack,
  getMsUntilNextWeeklyPack,
} from '../game/economy';
import { getNextStageInfo } from '../game/evolution';
import {
  CAROUSEL_PACK_THEMES,
  clampTearProgress,
  evaluateTearRelease,
  getCarouselSignedOffset,
  wrapCarouselIndex,
} from '../game/packGesture';
import {
  DAILY_SHOP_PURCHASE_LIMIT,
  type ShopAndMissionsState,
} from '../game/shopMissions';
import type { EvolutionStage, PackPullItem, PlayerProfile, Rarity, UserCardState } from '../game/types';
import { AmigoCard } from './AmigoCard';
import { CardCornerOrnaments } from './CardCornerOrnaments';
import { HextechCardBack } from './HextechCardBack';

interface PackOpenerProps {
  profile: PlayerProfile;
  inventory?: Record<string, UserCardState>;
  devInfinitePacks?: boolean;
  shopState?: ShopAndMissionsState | null;
  shopLoading?: boolean;
  onOpenPack: (source: 'daily' | 'coins') => { pulls: PackPullItem[]; error?: string };
  onGoToAlbum: () => void;
  onEnterShop?: () => void;
}

type PackPhase = 'carousel' | 'focus' | 'ripping' | 'stack' | 'summary';

interface RarityAuraConfig {
  glow: string;
  ringColor: string;
  borderGlow: string;
  particleCount: number;
  particleColors: string[];
  doubleRing: boolean;
  spreadX: number;
  spreadY: number;
}

function getRarityAuraStyle(rarity: Rarity): RarityAuraConfig {
  if (rarity === 'mitica') {
    return {
      glow: 'radial-gradient(circle, rgba(255,243,196,0.78) 0%, rgba(245,158,11,0.44) 40%, rgba(56,189,248,0.16) 64%, transparent 78%)',
      ringColor: '#FDE68A',
      borderGlow: '0 0 36px 6px rgba(246,226,165,0.68), 0 0 18px 2px rgba(245,158,11,0.58)',
      particleCount: 20,
      particleColors: ['#FFF8DC', '#F6E2A5', '#F59E0B', '#7DD3FC'],
      doubleRing: true,
      spreadX: 168,
      spreadY: 196,
    };
  }
  if (rarity === 'epica') {
    return {
      glow: 'radial-gradient(circle, rgba(192,132,252,0.72) 0%, rgba(168,85,247,0.38) 44%, rgba(246,226,165,0.12) 64%, transparent 76%)',
      ringColor: '#C084FC',
      borderGlow: '0 0 30px 4px rgba(168,85,247,0.62), 0 0 14px 1px rgba(216,180,254,0.48)',
      particleCount: 14,
      particleColors: ['#E9D5FF', '#C084FC', '#A855F7', '#F6E2A5'],
      doubleRing: true,
      spreadX: 150,
      spreadY: 175,
    };
  }
  if (rarity === 'rara') {
    return {
      glow: 'radial-gradient(circle, rgba(125,211,252,0.66) 0%, rgba(56,189,248,0.32) 46%, rgba(37,99,235,0.14) 66%, transparent 78%)',
      ringColor: '#7DD3FC',
      borderGlow: '0 0 26px 3px rgba(56,189,248,0.58)',
      particleCount: 10,
      particleColors: ['#E0F2FE', '#7DD3FC', '#38BDF8'],
      doubleRing: false,
      spreadX: 138,
      spreadY: 162,
    };
  }
  if (rarity === 'incomum') {
    return {
      glow: 'radial-gradient(circle, rgba(56,189,248,0.46) 0%, rgba(14,165,233,0.2) 48%, transparent 74%)',
      ringColor: '#38BDF8',
      borderGlow: '0 0 20px 2px rgba(56,189,248,0.38)',
      particleCount: 6,
      particleColors: ['#BAE6FD', '#38BDF8'],
      doubleRing: false,
      spreadX: 118,
      spreadY: 138,
    };
  }
  return {
    glow: 'radial-gradient(circle, rgba(148,163,184,0.28) 0%, rgba(100,116,139,0.1) 46%, transparent 70%)',
    ringColor: 'rgba(203,213,225,0.5)',
    borderGlow: '0 0 14px 1px rgba(148,163,184,0.22)',
    particleCount: 0,
    particleColors: ['#CBD5E1'],
    doubleRing: false,
    spreadX: 100,
    spreadY: 120,
  };
}

const RIP_PARTICLES = Array.from({ length: 20 }, (_, i) => {
  const spreadRatio = (i / 19) * 2 - 1; // -1..1
  const fanAngle = -Math.PI / 2 + spreadRatio * (Math.PI * 0.62) + (i % 2 === 0 ? -0.06 : 0.06);
  const dist = 105 + (i % 4) * 34;
  return {
    id: i,
    tx: Math.cos(fanAngle) * dist,
    ty: Math.sin(fanAngle) * (dist * 0.9) + (i % 3 === 0 ? 18 : -10),
    size: i % 3 === 0 ? 9 : 6,
    isGold: i % 2 === 0,
    isDiamond: i % 3 !== 1,
    delay: (i % 4) * 0.025,
    rot: (i % 2 === 0 ? 1 : -1) * (90 + (i % 3) * 45),
  };
});

const STACK_FAN_POSES = [
  { x: -34, y: 122, rotate: -18 },
  { x: -12, y: 132, rotate: -6 },
  { x: 14, y: 132, rotate: 7 },
  { x: 36, y: 122, rotate: 19 },
];

function getSummaryCopyText(item: PackPullItem, currentStage: EvolutionStage): string {
  const info = getNextStageInfo(currentStage, item.newCopies);
  if (!info.nextStage || !info.requiredCopies) {
    return 'Máximo';
  }
  if (item.isNew) {
    return `${item.newCopies}/${info.requiredCopies}`;
  }
  return `+1 cópia · ${item.newCopies}/${info.requiredCopies}`;
}

export const PackOpener: React.FC<PackOpenerProps> = ({
  profile,
  inventory,
  devInfinitePacks = false,
  shopState,
  shopLoading = false,
  onOpenPack,
  onGoToAlbum,
  onEnterShop,
}) => {
  const [phase, setPhase] = useState<PackPhase>('carousel');
  const [activePackIdx, setActivePackIdx] = useState(0);
  const [selectedSource, setSelectedSource] = useState<'daily' | 'coins'>('daily');
  const [pulls, setPulls] = useState<PackPullItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPityHelp, setShowPityHelp] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  const prefersReducedMotion = Boolean(useReducedMotion());

  // Carousel drag tracking
  const carouselDragStartX = useRef<number | null>(null);
  const carouselDragged = useRef(false);

  // Focus tear gesture & anticipation state
  const packSurfaceRef = useRef<HTMLDivElement>(null);
  const tearDragOriginX = useRef<number | null>(null);
  const tearDragMaxDeltaRef = useRef(0);
  const tearingLockRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const chargeRafRef = useRef<number | null>(null);
  const [isTearing, setIsTearing] = useState(false);
  const [isCharging, setIsCharging] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [sparks, setSparks] = useState<{ id: number; xPct: number; dx: number; dy: number }[]>([]);

  // Stack reveal state
  const [stackIdx, setStackIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [fanInActive, setFanInActive] = useState(false);
  const cardDragOriginX = useRef<number | null>(null);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const mq = window.matchMedia('(max-width: 639px)');
    const onMqChange = () => setIsMobile(mq.matches);
    onMqChange();
    mq.addEventListener('change', onMqChange);
    return () => {
      window.clearInterval(timer);
      mq.removeEventListener('change', onMqChange);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
      if (chargeRafRef.current !== null) {
        window.cancelAnimationFrame(chargeRafRef.current);
        chargeRafRef.current = null;
      }
    };
  }, []);

  const dailyAvailable = devInfinitePacks || canClaimDailyPack(profile, now);
  const dailyCountdown = formatCountdownHMS(getMsUntilNextDailyPack(now));
  const weeklyPackAvailable = devInfinitePacks || canBuyWeeklyCoinPack(profile, now);
  const weeklyCooldownMs = getMsUntilNextWeeklyPack(profile, now);
  const weeklyCooldownText = formatWeeklyCooldown(weeklyCooldownMs);
  const canBuyWeekly =
    devInfinitePacks || (weeklyPackAvailable && profile.coins >= WEEKLY_COIN_PACK_COST);
  const hasAnyPackAvailable = dailyAvailable || canBuyWeekly;

  const effectiveSource: 'daily' | 'coins' =
    selectedSource === 'daily' && dailyAvailable
      ? 'daily'
      : canBuyWeekly
      ? 'coins'
      : 'daily';

  const activeTheme = CAROUSEL_PACK_THEMES[activePackIdx];
  const pityDotsFilled = Math.min(5, profile.packsSinceRare + 1);
  const ownsAmizade = (inventory?.[AMIZADE_CARD_ID]?.copies ?? 0) > 0;

  const rotateCarousel = (delta: number) => {
    soundFx.playCarouselTick();
    setActivePackIdx((prev) => wrapCarouselIndex(prev + delta, CAROUSEL_PACK_THEMES.length));
  };

  const enterFocusMode = (sourceOverride?: 'daily' | 'coins') => {
    setErrorMsg(null);
    const chosenSource = sourceOverride ?? (dailyAvailable ? 'daily' : 'coins');
    if (chosenSource === 'daily' && !dailyAvailable) return;
    if (chosenSource === 'coins' && !canBuyWeekly) return;
    setSelectedSource(chosenSource);
    setTearProgress(0);
    setIsTearing(false);
    setIsCharging(false);
    tearingLockRef.current = false;
    setSparks([]);
    setPhase('focus');
  };

  const spawnSpark = (xPct: number) => {
    if (prefersReducedMotion) return;
    const id = Date.now() + Math.floor(Math.random() * 10000);
    const dx = (Math.random() - 0.5) * 38;
    const dy = -14 - Math.random() * 32;
    setSparks((prev) => [...prev.slice(-12), { id, xPct, dx, dy }]);
    scheduleTimer(() => {
      setSparks((prev) => prev.filter((s) => s.id !== id));
    }, 450);
  };

  const completeTear = () => {
    if (tearingLockRef.current) return;
    tearingLockRef.current = true;

    const res = onOpenPack(effectiveSource);
    if (res.error || res.pulls.length === 0) {
      setErrorMsg(res.error ?? 'Erro ao abrir pacote.');
      setTearProgress(0);
      setIsTearing(false);
      setIsCharging(false);
      tearingLockRef.current = false;
      setPhase('carousel');
      return;
    }

    if (!prefersReducedMotion && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(32);
    }
    soundFx.playPackTear();

    setPulls(res.pulls);
    setStackIdx(0);
    setCardFlipped(false);
    setIsTearing(false);
    setIsCharging(false);
    setTearProgress(1);
    setPhase('ripping');

    const ripDurationMs = prefersReducedMotion ? 190 : 680;
    scheduleTimer(() => {
      setFanInActive(!prefersReducedMotion);
      setPhase('stack');
      tearingLockRef.current = false;
      if (!prefersReducedMotion) {
        scheduleTimer(() => setFanInActive(false), 680);
      }
    }, ripDurationMs);
  };

  /**
   * Quick-tap / single-click fallback: runs a tactile ~250ms anticipation sweep
   * (subtle shake + gold/cyan glowing seam) before triggering the tear explosion.
   */
  const startAnticipationTear = () => {
    if (phase !== 'focus' || isCharging || tearingLockRef.current) return;
    if (prefersReducedMotion) {
      setIsCharging(true);
      setTearProgress(1);
      scheduleTimer(() => {
        completeTear();
      }, 110);
      return;
    }

    setIsCharging(true);
    const startTime = performance.now();
    const durationMs = 250;

    const step = (nowMs: number) => {
      const elapsed = nowMs - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-in-out curve for crisp tactile charge
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setTearProgress(eased);
      soundFx.playTearFriction(eased);
      if (t < 0.96 && Math.random() < 0.65) {
        spawnSpark(Math.round(eased * 100));
      }
      if (t < 1) {
        chargeRafRef.current = window.requestAnimationFrame(step);
      } else {
        chargeRafRef.current = null;
        completeTear();
      }
    };

    chargeRafRef.current = window.requestAnimationFrame(step);
  };

  // === CAROUSEL POINTER GESTURES ===
  const handleCarouselPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    carouselDragStartX.current = e.clientX;
    carouselDragged.current = false;
  };

  const handleCarouselPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (carouselDragStartX.current === null) return;
    const dx = e.clientX - carouselDragStartX.current;
    if (Math.abs(dx) > 42) {
      carouselDragged.current = true;
      rotateCarousel(dx < 0 ? 1 : -1);
      carouselDragStartX.current = e.clientX;
    }
  };

  const handleCarouselPointerUp = () => {
    carouselDragStartX.current = null;
  };

  // === FOCUS TEAR POINTER GESTURES ===
  const handleTearPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'focus' || isCharging || tearingLockRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    tearDragOriginX.current = e.clientX;
    tearDragMaxDeltaRef.current = 0;
    setIsTearing(true);
  };

  const handleTearPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTearing || isCharging || tearDragOriginX.current === null || !packSurfaceRef.current) return;
    const rect = packSurfaceRef.current.getBoundingClientRect();
    const travelWidth = Math.max(140, rect.width * 0.72);
    const dx = e.clientX - tearDragOriginX.current;
    tearDragMaxDeltaRef.current = Math.max(tearDragMaxDeltaRef.current, Math.abs(dx));
    const nextProgress = clampTearProgress(dx / travelWidth);
    setTearProgress(nextProgress);

    if (nextProgress > 0.05) {
      soundFx.playTearFriction(nextProgress);
      if (Math.random() < 0.6) {
        spawnSpark(Math.round(nextProgress * 100));
      }
    }

    if (nextProgress >= 0.78) {
      tearDragOriginX.current = null;
      completeTear();
    }
  };

  const handleTearPointerEnd = () => {
    if (!isTearing) return;
    const maxDelta = tearDragMaxDeltaRef.current;
    tearDragOriginX.current = null;
    tearDragMaxDeltaRef.current = 0;
    setIsTearing(false);

    if (tearingLockRef.current || isCharging) return;

    // Quick tap / click fallback -> brief anticipation (~250ms) then tear!
    if (maxDelta < 12 && tearProgress < 0.14) {
      startAnticipationTear();
      return;
    }

    if (evaluateTearRelease(tearProgress) === 'complete') {
      completeTear();
    } else {
      setTearProgress(0);
    }
  };

  const handleTearKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startAnticipationTear();
    }
  };

  // === STACK REVEAL INTERACTIONS ===
  const advanceStack = () => {
    if (pulls.length === 0) return;
    const current = pulls[stackIdx];
    if (!current) return;

    if (!cardFlipped) {
      const isRareOrHigher =
        current.card.rarity === 'rara' ||
        current.card.rarity === 'epica' ||
        current.card.rarity === 'mitica';
      setCardFlipped(true);
      soundFx.playCardFlip(isRareOrHigher);
      scheduleTimer(() => soundFx.playRarityChime(current.card.rarity), 90);
      return;
    }

    if (stackIdx < pulls.length - 1) {
      setCardFlipped(false);
      setStackIdx((prev) => prev + 1);
    } else {
      setPhase('summary');
    }
  };

  const handleStackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    cardDragOriginX.current = e.clientX;
  };

  const handleStackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cardDragOriginX.current === null) return;
    const dx = e.clientX - cardDragOriginX.current;
    cardDragOriginX.current = null;
    if (Math.abs(dx) >= 30 || Math.abs(dx) < 14) {
      advanceStack();
    }
  };

  const PityDots = (
    <div className="relative flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
          Rara+
        </span>
        <div className="flex items-center gap-1.5" aria-label={`Proteção Rara+: ${pityDotsFilled} de 5`}>
          {[1, 2, 3, 4, 5].map((step) => (
            <span
              key={step}
              className={`w-2 h-2 rotate-45 transition-colors ${
                step <= pityDotsFilled
                  ? 'bg-[#E5C16C] shadow-[0_0_6px_rgba(229,193,108,0.65)]'
                  : 'bg-slate-700/70'
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Ajuda sobre proteção Rara+"
          onClick={() => setShowPityHelp((v) => !v)}
          className="text-slate-400 hover:text-[#F6E2A5] cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>
      {showPityHelp && (
        <p className="text-[11px] text-slate-300 bg-[#0D132B]/95 border border-[#C89B3C]/40 rounded-lg px-3 py-1.5 text-center">
          {ownsAmizade ? (
            'Garantia Rara+ a cada 5 pacotes · Extra semanal: 1/sem'
          ) : (
            <>
              5º pacote garante a carta rara <strong className="text-[#F6E2A5]">Amizade</strong> (1x por conta) · Extra semanal: 1/sem
            </>
          )}
        </p>
      )}
    </div>
  );

  return (
    <section aria-label="Pacotes" className="w-full max-w-5xl mx-auto flex flex-col items-center justify-center">
      {errorMsg && (
        <div
          role="alert"
          className="mb-3 rounded-lg bg-rose-950/60 border border-rose-500/50 px-4 py-2 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {/* ============================================================
          STAGE 1: CLEAN POCKET-STYLE PACK HERO + LOJA ENTRY PANEL
         ============================================================ */}
      {phase === 'carousel' && (() => {
        const dailyPurchasesUsed = shopState?.dailyPurchasesUsed ?? 0;
        const dailyPurchasesLimit = shopState?.dailyPurchasesLimit ?? DAILY_SHOP_PURCHASE_LIMIT;

        const stageLayoutClass = onEnterShop
          ? hasAnyPackAvailable
            ? 'w-full flex flex-col items-center justify-center gap-8 md:flex-row md:items-center md:justify-center md:gap-8 lg:gap-12'
            : 'w-full flex flex-col items-center justify-center gap-8 sm:gap-10 md:flex-row md:items-start md:justify-center md:gap-10 lg:gap-14'
          : 'w-full flex flex-col items-center justify-center gap-4';

        return (
          <div className={stageLayoutClass}>
            {/* Pack Column */}
            <div
              className={`relative flex flex-col items-center justify-center gap-4 ${
                onEnterShop && hasAnyPackAvailable ? 'w-full md:flex-1 md:min-w-0' : 'shrink-0'
              }`}
            >
              {hasAnyPackAvailable ? (
                <>
                  {/* Minimal Pack Type Pill */}
                  <div className="flex items-center gap-1.5">
                    <div className="rounded-lg bg-[#0D132B]/85 border border-[#C89B3C]/45 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-sky-300">
                      {devInfinitePacks
                        ? 'Pacotes Infinitos'
                        : dailyAvailable
                        ? 'Pacote Diário'
                        : `Extra Semanal · ${WEEKLY_COIN_PACK_COST}`}
                    </div>
                    {devInfinitePacks && (
                      <span className="rounded-md bg-amber-500/20 border border-amber-400/50 px-2 py-1 text-[10px] font-bold tracking-wider uppercase text-amber-300">
                        DEV
                      </span>
                    )}
                  </div>

                  {/* 3D Floating Carousel — Protagonist Centerpiece */}
                  <div
                    onPointerDown={handleCarouselPointerDown}
                    onPointerMove={handleCarouselPointerMove}
                    onPointerUp={handleCarouselPointerUp}
                    onPointerCancel={handleCarouselPointerUp}
                    className="relative w-full h-[310px] sm:h-[385px] flex items-center justify-center perspective-1000 select-none touch-pan-y"
                  >
                    <button
                      type="button"
                      aria-label="Pacote anterior"
                      onClick={() => rotateCarousel(-1)}
                      className="absolute left-1 sm:left-4 z-40 w-9 h-9 rounded-lg bg-[#0D132B]/85 hover:bg-[#1B254F] border border-[#C89B3C]/45 flex items-center justify-center text-[#F6E2A5] cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Próximo pacote"
                      onClick={() => rotateCarousel(1)}
                      className="absolute right-1 sm:right-4 z-40 w-9 h-9 rounded-lg bg-[#0D132B]/85 hover:bg-[#1B254F] border border-[#C89B3C]/45 flex items-center justify-center text-[#F6E2A5] cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>

                    {CAROUSEL_PACK_THEMES.map((theme, idx) => {
                      const offset = getCarouselSignedOffset(idx, activePackIdx, CAROUSEL_PACK_THEMES.length);
                      const isCenter = offset === 0;
                      const absOffset = Math.abs(offset);
                      const translateX = offset * (isMobile ? 86 : 138);
                      const scale = isCenter ? 1 : absOffset === 1 ? 0.76 : 0.58;
                      const rotateY = offset * -24;
                      const zIndex = isCenter ? 30 : absOffset === 1 ? 20 : 10;
                      const opacity = isCenter ? 1 : absOffset === 1 ? 0.68 : 0.32;
                      const blurPx = isCenter ? 0 : absOffset === 1 ? 0.8 : 1.8;

                      return (
                        <motion.div
                          key={theme.id}
                          style={{ zIndex }}
                          animate={{ x: translateX, scale, rotateY, opacity }}
                          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                          className="absolute"
                        >
                          <motion.button
                            type="button"
                            aria-label={
                              isCenter
                                ? `Abrir pacote selecionado ${theme.label}`
                                : `Selecionar ${theme.label}`
                            }
                            onClick={() => {
                              if (carouselDragged.current) return;
                              if (isCenter) {
                                enterFocusMode(dailyAvailable ? 'daily' : 'coins');
                              } else {
                                soundFx.playCarouselTick();
                                setActivePackIdx(idx);
                              }
                            }}
                            animate={
                              isCenter
                                ? { y: [0, -10, 0], rotateZ: [-0.5, 0.5, -0.5] }
                                : { y: 0, rotateZ: 0 }
                            }
                            transition={
                              isCenter
                                ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
                                : { duration: 0.25 }
                            }
                            whileHover={isCenter ? { scale: 1.04 } : undefined}
                            style={{
                              filter: blurPx > 0 ? `blur(${blurPx}px) brightness(${isCenter ? 1 : 0.68})` : 'none',
                              boxShadow: isCenter
                                ? `0 22px 48px -12px rgba(0,0,0,0.88), 0 0 30px -4px ${theme.glowRgba}`
                                : '0 12px 24px -10px rgba(0,0,0,0.75)',
                            }}
                            className="relative w-48 sm:w-60 aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/85 bg-[#0B0F20] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5]"
                          >
                            <CardCornerOrnaments color={theme.accentHex} size={17} />
                            <img
                              src="/assets/booster-pack.webp"
                              alt={`Pacote PalHeimMon ${theme.label}`}
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-full h-full object-cover pointer-events-none"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />

                            {isCenter && (
                              <motion.div
                                aria-hidden="true"
                                animate={{ x: ['-130%', '220%'] }}
                                transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' }}
                                className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                              />
                            )}

                            <div className="absolute bottom-3 inset-x-3 text-center pointer-events-none">
                              <p className="font-display text-xs sm:text-sm font-bold text-[#F6E2A5]">
                                PALHEIMMON · T1
                              </p>
                            </div>
                          </motion.button>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Clean Minimal Bottom Controls */}
                  <div className="flex flex-col items-center gap-3">
                    <button
                      type="button"
                      data-testid="open-selected-pack-btn"
                      onClick={() => enterFocusMode(dailyAvailable ? 'daily' : 'coins')}
                      className="min-h-[46px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] border border-[#F6E2A5]/65 text-[#070913] font-bold text-sm px-7 py-2.5 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{dailyAvailable ? 'Abrir Pacote' : `Abrir Extra (${WEEKLY_COIN_PACK_COST})`}</span>
                    </button>

                    {PityDots}
                  </div>
                </>
              ) : (
                /* COOLDOWN VIEW: Unobstructed dimmed/pulsing pack + clean translucent timer pill */
                <div className="relative flex flex-col items-center justify-center gap-4">
                  <motion.div
                    animate={{ opacity: [0.68, 0.86, 0.68] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="relative z-10 w-52 sm:w-64 aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/60 bg-[#0B0F20] overflow-hidden shadow-2xl"
                  >
                    <CardCornerOrnaments color="#E5C16C" size={18} />
                    <img
                      src="/assets/booster-pack.webp"
                      alt="Pacote Booster PalHeimMon Temporada 1"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover grayscale-[45%] brightness-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 inset-x-3 text-center">
                      <p className="font-display text-xs sm:text-sm font-bold text-[#F6E2A5]/90">
                        PALHEIMMON · T1
                      </p>
                    </div>
                  </motion.div>

                  {/* Clean Translucent Countdown Pill BELOW the Pack Art */}
                  <div
                    data-testid="daily-pack-countdown-card"
                    className="relative z-10 rounded-lg bg-[#0B1022]/80 backdrop-blur-md border border-sky-400/40 px-4 py-2 flex items-center gap-2.5"
                  >
                    <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="font-mono-num text-lg font-bold tracking-wider text-sky-300">
                      {dailyCountdown}
                    </span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center gap-1.5">
                    {PityDots}
                    {!weeklyPackAvailable && (
                      <p className="text-[11px] font-mono-num text-slate-400">
                        Extra semanal: {weeklyCooldownText}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Twin Vertical Shop Entry Card (same dimensions, frame & art as Pack card) */}
            {onEnterShop && (
              <div className="shrink-0 flex flex-col items-center justify-center gap-4">
                <motion.button
                  type="button"
                  data-testid="shop-entry-card"
                  aria-label="Abrir Loja Diária"
                  onClick={onEnterShop}
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.025 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  className="group relative w-52 sm:w-64 aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/65 hover:border-[#F6E2A5] bg-[#0B0F20] overflow-hidden shadow-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050814] transition-colors"
                >
                  <CardCornerOrnaments color="#E5C16C" size={18} />
                  <img
                    src="/assets/booster-pack.webp"
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover brightness-[0.55] saturate-[0.7] transition-all duration-300 group-hover:scale-[1.03] group-hover:brightness-[0.65] pointer-events-none"
                  />
                  {/* Soft dark vignette overlay to distinguish from pack and ensure high contrast */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(7,11,24,0.38)_0%,rgba(5,8,20,0.82)_100%)] transition-opacity duration-300 group-hover:opacity-85"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/35"
                  />

                  <div className="absolute inset-x-3 bottom-4 flex flex-col items-center text-center gap-1.5 pointer-events-none">
                    <div className="w-9 h-9 rounded-lg bg-[#0B1022]/75 backdrop-blur-sm border border-[#C89B3C]/55 flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-105">
                      <Store className="w-4 h-4 text-[#F6E2A5]" />
                    </div>
                    <p className="font-display text-xs sm:text-sm font-bold tracking-wide text-[#F6E2A5] uppercase">
                      LOJA DIÁRIA
                    </p>
                    <p className="text-[11px] leading-snug text-slate-200/85 max-w-[180px]">
                      Vitrine de 4 cartas · Renova todo dia
                    </p>
                  </div>
                </motion.button>

                {/* Compact Daily Purchase Status Pill aligned with the Pack countdown pill */}
                <div
                  data-testid="shop-daily-status"
                  className="rounded-lg bg-[#0B1022]/80 backdrop-blur-md border border-[#C89B3C]/40 px-4 py-2 flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4 text-[#E5C16C] shrink-0" />
                  <span className="font-mono-num text-lg font-bold tracking-wider text-[#F6E2A5]">
                    Hoje: {dailyPurchasesUsed}/{dailyPurchasesLimit}
                  </span>
                </div>

                {/* Compact Balance & Hint aligned with Rara+ indicator */}
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                  <span className="inline-flex items-center gap-1 font-mono-num text-[#E5C16C]">
                    <Coins className="w-3.5 h-3.5" />
                    {profile.coins}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>{shopLoading ? 'Sincronizando...' : 'Toque para entrar'}</span>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ============================================================
          STAGE 2: ZOOMED FOCUS MODE + HORIZONTAL TEAR WITH TENSION
         ============================================================ */}
      {phase === 'focus' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.24 }}
          className="relative w-full max-w-xl rounded-xl bg-[#050814]/92 border border-[#C89B3C]/45 p-5 sm:p-7 flex flex-col items-center justify-center overflow-hidden"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 46%, ${activeTheme.glowRgba}, transparent 62%)`,
            }}
          />

          <div className="relative z-10 w-full flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={() => {
                if (chargeRafRef.current !== null) {
                  window.cancelAnimationFrame(chargeRafRef.current);
                  chargeRafRef.current = null;
                }
                setIsCharging(false);
                setIsTearing(false);
                setTearProgress(0);
                setPhase('carousel');
              }}
              className="min-h-[38px] rounded-lg bg-[#10152B] hover:bg-[#192244] border border-[#C89B3C]/45 px-3 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#E5C16C]" />
              <span>Voltar</span>
            </button>

            <span className="text-[11px] font-mono-num uppercase tracking-wider text-[#E5C16C]">
              {effectiveSource === 'daily' ? 'Diário' : 'Semanal'}
            </span>
          </div>

          {/* Zoomed Interactive Booster Pack */}
          <motion.div
            ref={packSurfaceRef}
            data-testid="focus-tear-pack"
            role="button"
            tabIndex={0}
            aria-label="Arraste horizontalmente no selo ou toque para abrir o pacote"
            initial={prefersReducedMotion ? { opacity: 0.6, scale: 0.96 } : { scale: 0.88, y: 16 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.16 }
                : { type: 'spring', stiffness: 220, damping: 22 }
            }
            onPointerDown={handleTearPointerDown}
            onPointerMove={handleTearPointerMove}
            onPointerUp={handleTearPointerEnd}
            onPointerCancel={handleTearPointerEnd}
            onKeyDown={handleTearKeyDown}
            className="relative z-20 w-[250px] sm:w-[285px] aspect-[3/4] select-none touch-none cursor-grab active:cursor-grabbing rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5] focus-visible:ring-offset-4 focus-visible:ring-offset-[#050814]"
          >
            {/* Subtle tension shake wrapper active while dragging or charging */}
            <div
              className={`relative w-full h-full rounded-xl border-2 border-[#F6E2A5]/85 bg-[#0B0F20] overflow-visible shadow-2xl ${
                (isTearing && tearProgress > 0.03) || isCharging ? 'pack-tension-shake' : ''
              }`}
              style={{
                boxShadow:
                  tearProgress > 0.04
                    ? `0 24px 48px -12px rgba(0,0,0,0.92), 0 0 ${Math.round(
                        24 + tearProgress * 36
                      )}px rgba(246,226,165,${(0.28 + tearProgress * 0.42).toFixed(2)}), 0 0 ${Math.round(
                        18 + tearProgress * 30
                      )}px rgba(56,189,248,${(0.25 + tearProgress * 0.5).toFixed(2)})`
                    : '0 22px 46px -12px rgba(0,0,0,0.9), 0 0 24px -6px rgba(200,155,60,0.32)',
              }}
            >
              <CardCornerOrnaments color={activeTheme.accentHex} size={18} />

              {/* Inner radiant leak emerging as seam opens */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[15%] left-0 right-0 -translate-y-1/2 h-10 z-[15] blur-md transition-opacity duration-75"
                style={{
                  opacity: tearProgress > 0.02 ? Math.min(1, tearProgress * 1.25) : 0,
                  background:
                    'linear-gradient(90deg, rgba(246,226,165,0.9) 0%, rgba(255,255,255,0.95) 50%, rgba(56,189,248,0.9) 100%)',
                }}
              />

              {/* TOP FOIL CAP */}
              <motion.div
                animate={
                  prefersReducedMotion
                    ? { y: 0, rotateZ: 0 }
                    : {
                        y: -tearProgress * 22,
                        x: tearProgress * 8,
                        rotateZ: -tearProgress * 12,
                        skewX: tearProgress * 6,
                      }
                }
                transition={
                  isTearing || isCharging
                    ? { duration: 0.04 }
                    : { type: 'spring', stiffness: 320, damping: 22 }
                }
                style={{ transformOrigin: 'right bottom' }}
                className="absolute top-0 left-0 right-0 h-[15%] rounded-t-[10px] overflow-hidden z-20"
              >
                <img
                  src="/assets/booster-pack.webp"
                  alt=""
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-[666%] object-cover object-top pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-[#F6E2A5]/15 pointer-events-none" />
              </motion.div>

              {/* LOWER PACK BODY */}
              <div className="absolute top-[15%] left-0 right-0 bottom-0 rounded-b-[10px] overflow-hidden z-10">
                <img
                  src="/assets/booster-pack.webp"
                  alt={`Pacote ${activeTheme.label}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{ objectPosition: 'center 18%' }}
                  className="w-full h-[118%] -translate-y-[15%] object-cover pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25 pointer-events-none" />
                <div className="absolute bottom-3 inset-x-3 text-center pointer-events-none">
                  <p className="font-display text-sm font-bold text-[#F6E2A5]">PALHEIMMON · T1</p>
                </div>
              </div>

              {/* HORIZONTAL HEXTECH TEAR SEAM */}
              <div className="absolute top-[15%] left-0 right-0 -translate-y-1/2 z-30 pointer-events-none">
                {/* Ambient gold/cyan shimmer strip across the seal */}
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] pack-seam-shimmer opacity-60" />

                {/* Perforated zigzag SVG seam */}
                <svg
                  viewBox="0 0 280 12"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="relative w-full h-3 block overflow-visible"
                >
                  <path
                    d="M0 6 L10 3 L20 9 L30 3 L40 9 L50 3 L60 9 L70 3 L80 9 L90 3 L100 9 L110 3 L120 9 L130 3 L140 9 L150 3 L160 9 L170 3 L180 9 L190 3 L200 9 L210 3 L220 9 L230 3 L240 9 L250 3 L260 9 L270 3 L280 6"
                    fill="none"
                    stroke="#F6E2A5"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                  />
                </svg>

                {/* Active glowing tear fissure following drag / charge progress */}
                <div
                  className="absolute top-1/2 left-0 -translate-y-1/2 h-[7px] rounded-r-full bg-gradient-to-r from-[#C89B3C] via-[#FFF8DC] to-[#38BDF8]"
                  style={{
                    width: `${Math.round(tearProgress * 100)}%`,
                    opacity: tearProgress > 0.01 ? 1 : 0,
                    boxShadow:
                      '0 0 18px 4px rgba(56,189,248,0.85), 0 0 10px 2px rgba(246,226,165,0.9)',
                  }}
                />

                {/* Seal pull handle */}
                <motion.div
                  animate={{
                    left: `${Math.min(94, Math.max(6, tearProgress * 92))}%`,
                    scale: isTearing || isCharging ? 1.18 : prefersReducedMotion ? 1 : [1, 1.07, 1],
                  }}
                  transition={
                    isTearing || isCharging
                      ? { duration: 0.05 }
                      : { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-md bg-gradient-to-b from-[#1A254B] to-[#080D1F] border border-[#F6E2A5]/90 px-1.5 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.85),0_0_12px_rgba(56,189,248,0.45)]"
                >
                  <Sparkles className="w-3 h-3 text-[#F6E2A5]" />
                  <ChevronsRight className="w-3.5 h-3.5 text-[#7DD3FC]" />
                </motion.div>

                {sparks.map((sp) => (
                  <motion.span
                    key={sp.id}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    animate={{ x: sp.dx, y: sp.dy, opacity: 0, scale: 0.15 }}
                    transition={{ duration: 0.42, ease: 'easeOut' }}
                    style={{ left: `${sp.xPct}%` }}
                    className="pointer-events-none absolute top-0 w-2 h-2 rotate-45 bg-[#FFF3C4] shadow-[0_0_10px_#38BDF8]"
                  />
                ))}
              </div>
            </div>
          </motion.div>

          {/* Discreet tactile instruction below pack */}
          <p className="relative z-10 mt-5 text-[11px] font-medium tracking-wider uppercase text-sky-200/80 pack-hint-pulse">
            Arraste o selo ou toque para abrir
          </p>
        </motion.div>
      )}

      {/* ============================================================
          STAGE 3 & 4: RIP + RADIAL BURST -> FAN-OUT -> HEXTECH STACK
         ============================================================ */}
      <AnimatePresence mode="wait">
        {phase === 'ripping' && (
          <motion.div
            key="stage-ripping"
            initial={{ opacity: 0.9 }}
            animate={
              prefersReducedMotion
                ? { opacity: [0.9, 1, 0.2], scale: [1, 1.03, 0.98] }
                : {
                    opacity: 1,
                    x: [0, -7, 7, -4, 3, 0],
                    y: [0, 3, -4, 2, 0],
                  }
            }
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: prefersReducedMotion ? 0.19 : 0.42 }}
            className="relative w-full max-w-xl min-h-[430px] flex flex-col items-center justify-center overflow-hidden rounded-xl bg-[#060A18] border border-[#F6E2A5]/70 p-6"
          >
            {/* Radial light flash (pointer-events: none) */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: prefersReducedMotion ? 0.85 : 0.25, opacity: 0.95 }}
              animate={{ scale: prefersReducedMotion ? 1.3 : 4.4, opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.19 : 0.64, ease: 'easeOut' }}
              className="pointer-events-none absolute w-40 h-40 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,255,255,0.96) 0%, rgba(246,226,165,0.82) 26%, rgba(56,189,248,0.52) 52%, transparent 74%)',
              }}
            />

            {/* Hextech shockwave ring */}
            {!prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-40 h-40 rounded-full border-2 border-[#F6E2A5]/90 shadow-[0_0_24px_rgba(56,189,248,0.75)] pack-shockwave-ring"
              />
            )}

            {/* Real pack cap tearing upward & slightly diagonally */}
            <div className="relative w-[220px] sm:w-[250px] aspect-[3/4] pointer-events-none">
              <motion.div
                initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
                animate={
                  prefersReducedMotion
                    ? { y: -24, opacity: 0 }
                    : { y: -215, x: 44, rotate: -20, opacity: 0 }
                }
                transition={{ duration: prefersReducedMotion ? 0.18 : 0.56, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: 'right bottom' }}
                className="absolute top-0 left-0 right-0 h-[15%] rounded-t-[10px] overflow-hidden border-2 border-b-0 border-[#F6E2A5]/85 shadow-[0_0_22px_rgba(246,226,165,0.55)] z-20"
              >
                <img
                  src="/assets/booster-pack.webp"
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-[666%] object-cover object-top"
                />
              </motion.div>

              {/* Horizontal energy slit bursting from the open mouth */}
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0.4, scaleY: 0.4, opacity: 1 }}
                animate={{ scaleX: 2.2, scaleY: prefersReducedMotion ? 1 : 2.6, opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0.18 : 0.46, ease: 'easeOut' }}
                className="pointer-events-none absolute top-[15%] -inset-x-6 -translate-y-1/2 h-4 rounded-full blur-sm z-30"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, #38BDF8 20%, #FFFFFF 50%, #F6E2A5 80%, transparent 100%)',
                }}
              />

              {/* Lower pack body recoiling downward */}
              <motion.div
                initial={{ y: 0, scale: 1, opacity: 1 }}
                animate={
                  prefersReducedMotion
                    ? { scale: 0.96, opacity: 0 }
                    : { y: 120, scale: 0.92, opacity: 0 }
                }
                transition={{ duration: prefersReducedMotion ? 0.18 : 0.54, ease: 'easeIn' }}
                className="absolute top-[15%] left-0 right-0 bottom-0 rounded-b-[10px] overflow-hidden border-2 border-t-0 border-[#C89B3C]/80 bg-[#0B0F20] z-10"
              >
                <img
                  src="/assets/booster-pack.webp"
                  alt=""
                  referrerPolicy="no-referrer"
                  style={{ objectPosition: 'center 18%' }}
                  className="w-full h-[118%] -translate-y-[15%] object-cover opacity-85"
                />
              </motion.div>
            </div>

            {/* Lightweight DOM/CSS particle burst */}
            {!prefersReducedMotion && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                {RIP_PARTICLES.map((pt) => (
                  <motion.span
                    key={pt.id}
                    initial={{ x: 0, y: -38, opacity: 1, scale: 1, rotate: 0 }}
                    animate={{
                      x: pt.tx,
                      y: -38 + pt.ty,
                      opacity: 0,
                      scale: 0.15,
                      rotate: pt.rot,
                    }}
                    transition={{ duration: 0.62, delay: pt.delay, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                      width: pt.size,
                      height: pt.size,
                      backgroundColor: pt.isGold ? '#F6E2A5' : '#7DD3FC',
                      boxShadow: pt.isGold ? '0 0 10px #F59E0B' : '0 0 10px #38BDF8',
                    }}
                    className={`absolute ${pt.isDiamond ? 'rotate-45 rounded-[1px]' : 'rounded-full'}`}
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}

        {phase === 'stack' && pulls[stackIdx] && (() => {
          const activeItem = pulls[stackIdx];
          const aura = getRarityAuraStyle(activeItem.card.rarity);
          const isLastCard = stackIdx === pulls.length - 1;

          return (
            <motion.div
              key="stage-stack"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.15 : 0.24 }}
              data-testid="stack-reveal-stage"
              className="relative w-full max-w-xl rounded-xl bg-[#070A18] border border-[#C89B3C]/45 p-4 sm:p-7 flex flex-col items-center space-y-5 overflow-hidden"
            >
              {/* Clean top bar: counter + Reveal All only */}
              <div className="relative z-20 w-full flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-mono-num text-[#E5C16C]">
                  <Layers className="w-4 h-4 text-sky-300" />
                  <span>
                    {stackIdx + 1} / {pulls.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setPhase('summary')}
                  className="min-h-[36px] rounded-lg bg-[#121936] hover:bg-[#1B254F] border border-[#C89B3C]/45 px-3 text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
                >
                  Revelar Todas
                </button>
              </div>

              {/* Staggered card stack with rarity aura & 3D flip */}
              <div className="relative w-[228px] sm:w-[262px] aspect-[3/4.25] flex items-center justify-center my-1">
                {/* Rarity aura glow behind revealed card */}
                <AnimatePresence>
                  {cardFlipped && (
                    <motion.div
                      key={`aura-${stackIdx}`}
                      aria-hidden="true"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: prefersReducedMotion ? 1.05 : 1.22 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: prefersReducedMotion ? 0.18 : 0.38 }}
                      className="pointer-events-none absolute -inset-12 rounded-full blur-2xl"
                      style={{ background: aura.glow }}
                    />
                  )}
                </AnimatePresence>

                {/* Rarity shockwave ring + micro-burst of particles behind card */}
                {cardFlipped && !prefersReducedMotion && aura.particleCount > 0 && (
                  <div
                    key={`burst-${stackIdx}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
                  >
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0.9 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                      style={{ borderColor: aura.ringColor }}
                      className="absolute w-44 h-60 rounded-2xl border-2"
                    />
                    {aura.doubleRing && (
                      <motion.div
                        initial={{ scale: 0.42, opacity: 0.85 }}
                        animate={{ scale: 1.8, opacity: 0 }}
                        transition={{ duration: 0.85, delay: 0.08, ease: 'easeOut' }}
                        style={{ borderColor: aura.ringColor }}
                        className="absolute w-44 h-60 rounded-2xl border"
                      />
                    )}
                    {Array.from({ length: aura.particleCount }).map((_, i) => {
                      const angle = (i / aura.particleCount) * Math.PI * 2 + 0.15;
                      const color = aura.particleColors[i % aura.particleColors.length];
                      const radiusMod = i % 2 === 0 ? 1 : 0.78;
                      return (
                        <motion.span
                          key={i}
                          initial={{ x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }}
                          animate={{
                            x: Math.cos(angle) * aura.spreadX * radiusMod,
                            y: Math.sin(angle) * aura.spreadY * radiusMod,
                            opacity: 0,
                            scale: 0.18,
                            rotate: i % 2 === 0 ? 110 : -95,
                          }}
                          transition={{
                            duration: activeItem.card.rarity === 'mitica' ? 0.95 : 0.76,
                            delay: (i % 3) * 0.03,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          style={{
                            backgroundColor: color,
                            boxShadow: `0 0 10px ${color}`,
                          }}
                          className={`absolute ${
                            i % 3 === 0 ? 'w-2.5 h-2.5' : 'w-2 h-2'
                          } rotate-45 rounded-[1px]`}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Underlying stacked cards using the ornate Hextech SVG back */}
                {pulls.slice(stackIdx + 1).map((below, relIdx) => {
                  const depth = relIdx + 1;
                  const tiltAngles = [-4.2, 3.4, -2.5];
                  const restX = depth * 6;
                  const restY = depth * 5;
                  const restRot = tiltAngles[relIdx % tiltAngles.length];
                  const fanPose = STACK_FAN_POSES[Math.min(STACK_FAN_POSES.length - 1, stackIdx + depth)];

                  return (
                    <motion.div
                      key={`${below.card.id}-under-${stackIdx + depth}`}
                      initial={
                        fanInActive
                          ? { opacity: 0, x: fanPose.x, y: fanPose.y, scale: 0.48, rotate: fanPose.rotate }
                          : false
                      }
                      animate={{
                        opacity: 1,
                        x: restX,
                        y: restY,
                        scale: 1 - depth * 0.015,
                        rotate: restRot,
                      }}
                      transition={
                        fanInActive
                          ? {
                              type: 'spring',
                              stiffness: 210,
                              damping: 20,
                              delay: (3 - Math.min(3, depth)) * 0.055,
                            }
                          : { type: 'spring', stiffness: 280, damping: 24 }
                      }
                      style={{ zIndex: 10 - depth }}
                      className="absolute inset-0 pointer-events-none"
                    >
                      <HextechCardBack depthMuted />
                    </motion.div>
                  );
                })}

                {/* Active top card with fan-in leap + 3D flip */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`stack-top-${stackIdx}`}
                    initial={
                      fanInActive
                        ? {
                            opacity: 0,
                            x: STACK_FAN_POSES[0].x,
                            y: STACK_FAN_POSES[0].y,
                            scale: 0.46,
                            rotate: STACK_FAN_POSES[0].rotate,
                          }
                        : { opacity: 0.92, scale: 0.96, x: 0, y: 0, rotate: 0 }
                    }
                    animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0, scale: 0.96 }
                        : { opacity: 0, x: 220, rotate: 14 }
                    }
                    transition={
                      fanInActive
                        ? { type: 'spring', stiffness: 220, damping: 19, delay: 0.16 }
                        : { duration: prefersReducedMotion ? 0.16 : 0.26 }
                    }
                    onPointerDown={handleStackPointerDown}
                    onPointerUp={handleStackPointerUp}
                    className="relative z-20 w-full h-full perspective-1000 touch-pan-y cursor-pointer select-none"
                  >
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? { rotateY: 0 }
                          : { rotateY: cardFlipped ? 180 : 0 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.15 }
                          : { duration: 0.52, ease: [0.16, 1, 0.3, 1] }
                      }
                      className="relative w-full h-full preserve-3d"
                    >
                      {/* BACK FACE: Ornate SVG Hextech Card Back */}
                      <button
                        type="button"
                        aria-label={`Revelar carta ${stackIdx + 1} de ${pulls.length}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            advanceStack();
                          }
                        }}
                        className={`w-full h-full rounded-xl p-0 border-0 bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070A18] backface-hidden ${
                          cardFlipped ? 'pointer-events-none' : ''
                        } ${prefersReducedMotion && cardFlipped ? 'opacity-0' : 'opacity-100'}`}
                      >
                        <HextechCardBack />
                      </button>

                      {/* FRONT FACE: Real AmigoCard with rarity border glow */}
                      <div
                        className={`absolute inset-0 flex items-center justify-center backface-hidden ${
                          prefersReducedMotion ? 'transition-opacity duration-150' : ''
                        } ${
                          prefersReducedMotion && !cardFlipped
                            ? 'opacity-0 pointer-events-none'
                            : 'opacity-100'
                        }`}
                        style={{
                          transform: prefersReducedMotion ? undefined : 'rotateY(180deg)',
                        }}
                      >
                        {/* Rarity aura border halo hugged directly to the card */}
                        {cardFlipped && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 inset-y-2 rounded-xl transition-opacity duration-300"
                            style={{ boxShadow: aura.borderGlow }}
                          />
                        )}
                        <div className="relative w-full">
                          <AmigoCard
                            card={activeItem.card}
                            stage={inventory?.[activeItem.card.id]?.stage ?? 1}
                            copies={activeItem.newCopies}
                            canEvolve={getNextStageInfo(
                              inventory?.[activeItem.card.id]?.stage ?? 1,
                              activeItem.newCopies
                            ).canEvolveNow}
                          />
                        </div>
                      </div>
                    </motion.div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Clean bottom pulsing hint — card already displays name, rarity, stats and ArrowUp */}
              <div className="relative z-20 min-h-[28px] flex flex-col items-center justify-center text-center">
                {cardFlipped ? (
                  <p className="text-[10px] tracking-wider uppercase text-slate-400/80 pack-hint-pulse">
                    {isLastCard ? 'Toque ou deslize para ver o resumo' : 'Toque ou deslize para a próxima'}
                  </p>
                ) : (
                  <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#E5C16C]/85 pack-hint-pulse">
                    Toque ou deslize
                  </p>
                )}
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* ============================================================
          STAGE 5: 4-CARD SUMMARY GRID
         ============================================================ */}
      {phase === 'summary' && (
        <div data-testid="pack-summary-grid" className="w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F6E2A5]">
              Resumo ({pulls.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="pack-summary-back-btn"
                onClick={() => setPhase('carousel')}
                className={`min-h-[40px] rounded-lg px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  hasAnyPackAvailable
                    ? 'bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] border-[#F6E2A5]/60'
                    : 'bg-[#121936] hover:bg-[#1B254F] text-slate-200 border-[#C89B3C]/40'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{hasAnyPackAvailable ? 'Próximo Pacote' : 'Voltar'}</span>
              </button>

              <button
                type="button"
                data-testid="pack-summary-album-btn"
                onClick={onGoToAlbum}
                className={`min-h-[40px] rounded-lg px-3.5 text-xs font-bold cursor-pointer border transition-colors ${
                  hasAnyPackAvailable
                    ? 'bg-[#1A2347] hover:bg-[#243264] border-[#C89B3C]/50 text-[#F6E2A5]'
                    : 'bg-[#C89B3C] hover:bg-[#DFB24D] border-[#F6E2A5]/60 text-[#070913]'
                }`}
              >
                Álbum
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {pulls.map((item, idx) => {
              const rarity = RARITY_META[item.card.rarity];
              const currentStage = inventory?.[item.card.id]?.stage ?? 1;
              const canEvolve = getNextStageInfo(currentStage, item.newCopies).canEvolveNow;
              return (
                <motion.div
                  key={`${item.card.id}-${idx}`}
                  initial={{ opacity: 0, y: 18, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: idx * 0.07, duration: 0.3 }}
                  className="flex flex-col gap-1.5"
                >
                  <AmigoCard
                    card={item.card}
                    stage={currentStage}
                    copies={item.newCopies}
                    canEvolve={canEvolve}
                    compact
                  />

                  <div className="rounded-lg bg-[#0D1226] border border-[#C89B3C]/30 px-2 py-1.5 text-center space-y-0.5">
                    <p className="text-[11px] font-bold" style={{ color: rarity.textHex }}>
                      {item.isNew ? 'NOVA!' : `Total ${item.newCopies}x`}
                    </p>
                    <p className="text-[11px] text-slate-300 font-mono-num">
                      {getSummaryCopyText(item, currentStage)}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
