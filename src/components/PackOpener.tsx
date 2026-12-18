import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Clock,
  HelpCircle,
  Layers,
  RotateCcw,
  Share2,
  Sparkles,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { RARITY_META } from '../game/cards';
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
import type { PackPullItem, PlayerProfile, Rarity } from '../game/types';
import { HextechCard } from './HextechCard';
import { HextechCornerOrnaments } from './HextechCornerOrnaments';

interface PackOpenerProps {
  profile: PlayerProfile;
  devInfinitePacks?: boolean;
  onOpenPack: (source: 'daily' | 'coins') => { pulls: PackPullItem[]; error?: string };
  onGoToAlbum: () => void;
}

type PackPhase = 'carousel' | 'focus' | 'ripping' | 'stack' | 'summary';

function getRarityAuraStyle(rarity: Rarity) {
  if (rarity === 'mitica' || rarity === 'epica') {
    return {
      glow: 'radial-gradient(circle, rgba(246,226,165,0.62) 0%, rgba(245,158,11,0.28) 45%, transparent 74%)',
      particles: true,
    };
  }
  if (rarity === 'rara') {
    return {
      glow: 'radial-gradient(circle, rgba(168,85,247,0.52) 0%, rgba(56,189,248,0.22) 48%, transparent 74%)',
      particles: false,
    };
  }
  if (rarity === 'incomum') {
    return {
      glow: 'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(14,165,233,0.16) 48%, transparent 74%)',
      particles: false,
    };
  }
  return {
    glow: 'radial-gradient(circle, rgba(148,163,184,0.28) 0%, transparent 68%)',
    particles: false,
  };
}

function getEvolutionIndicatorText(item: PackPullItem): string {
  if (item.newStage > item.previousStage) {
    return `Evolui p/ E${item.newStage}!`;
  }
  const info = getNextStageInfo(item.newStage, item.newCopies);
  if (!info.nextStage || !info.requiredCopies) {
    return `E4 Máximo (${item.newCopies}x)`;
  }
  const prefix = item.isNew ? 'NOVA!' : '+1 cópia';
  return `${prefix} • ${item.newCopies}/${info.requiredCopies} p/ E${info.nextStage}`;
}

export const PackOpener: React.FC<PackOpenerProps> = ({
  profile,
  devInfinitePacks = false,
  onOpenPack,
  onGoToAlbum,
}) => {
  const [phase, setPhase] = useState<PackPhase>('carousel');
  const [activePackIdx, setActivePackIdx] = useState(0);
  const [selectedSource, setSelectedSource] = useState<'daily' | 'coins'>('daily');
  const [pulls, setPulls] = useState<PackPullItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPityHelp, setShowPityHelp] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  // Carousel drag tracking
  const carouselDragStartX = useRef<number | null>(null);
  const carouselDragged = useRef(false);

  // Focus tear gesture state
  const packSurfaceRef = useRef<HTMLDivElement>(null);
  const tearDragOriginX = useRef<number | null>(null);
  const [isTearing, setIsTearing] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [sparks, setSparks] = useState<{ id: number; xPct: number; dx: number; dy: number }[]>([]);

  // Stack reveal state
  const [stackIdx, setStackIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const cardDragOriginX = useRef<number | null>(null);

  // Summary share confirmation
  const [shareCopied, setShareCopied] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const mq = window.matchMedia('(max-width: 639px)');
    const onMqChange = () => setIsMobile(mq.matches);
    onMqChange();
    mq.addEventListener('change', onMqChange);
    return () => {
      window.clearInterval(timer);
      mq.removeEventListener('change', onMqChange);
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
    setSparks([]);
    setPhase('focus');
  };

  const spawnSpark = (xPct: number) => {
    const id = Date.now() + Math.floor(Math.random() * 10000);
    const dx = (Math.random() - 0.5) * 34;
    const dy = -12 - Math.random() * 28;
    setSparks((prev) => [...prev.slice(-10), { id, xPct, dx, dy }]);
    setTimeout(() => {
      setSparks((prev) => prev.filter((s) => s.id !== id));
    }, 450);
  };

  const completeTear = () => {
    const res = onOpenPack(effectiveSource);
    if (res.error || res.pulls.length === 0) {
      setErrorMsg(res.error ?? 'Erro ao abrir pacote.');
      setTearProgress(0);
      setIsTearing(false);
      setPhase('carousel');
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(30);
    }
    soundFx.playPackTear();

    setPulls(res.pulls);
    setStackIdx(0);
    setCardFlipped(false);
    setShareCopied(false);
    setIsTearing(false);
    setTearProgress(1);
    setPhase('ripping');

    setTimeout(() => {
      setPhase('stack');
    }, 860);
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
    if (phase !== 'focus') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    tearDragOriginX.current = e.clientX;
    setIsTearing(true);
  };

  const handleTearPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTearing || tearDragOriginX.current === null || !packSurfaceRef.current) return;
    const rect = packSurfaceRef.current.getBoundingClientRect();
    const travelWidth = Math.max(140, rect.width * 0.72);
    const dx = e.clientX - tearDragOriginX.current;
    const nextProgress = clampTearProgress(dx / travelWidth);
    setTearProgress(nextProgress);

    if (nextProgress > 0.06) {
      soundFx.playTearFriction(nextProgress);
      if (Math.random() < 0.55) {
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
    tearDragOriginX.current = null;
    setIsTearing(false);
    if (evaluateTearRelease(tearProgress) === 'complete') {
      completeTear();
    } else {
      setTearProgress(0);
    }
  };

  // === STACK REVEAL INTERACTIONS ===
  const advanceStack = () => {
    if (pulls.length === 0) return;
    const current = pulls[stackIdx];
    if (!current) return;

    if (!cardFlipped) {
      setCardFlipped(true);
      soundFx.playRarityChime(current.card.rarity);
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
    if (Math.abs(dx) >= 35 || Math.abs(dx) < 12) {
      advanceStack();
    }
  };

  const handleSharePullsZap = async () => {
    const lines = pulls.map((p) => {
      const r = RARITY_META[p.card.rarity].label;
      return `• ${p.card.name} (${r}) — ${getEvolutionIndicatorText(p)}`;
    });
    const msg = `✨ Abri um Pacote Hextech no AmigoDex (T1)!\n${lines.join('\n')}`;

    try {
      await navigator.clipboard.writeText(msg);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 3000);
    } catch {
      // Ignore clipboard errors
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: 'Saque no AmigoDex', text: msg }).catch(() => {});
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
          Garantia Rara+ a cada 5 pacotes · Extra semanal: 1/sem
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
          STAGE 1: CLEAN POCKET-STYLE PACK HERO (CAROUSEL OR COOLDOWN)
         ============================================================ */}
      {phase === 'carousel' && (
        <div className="w-full flex flex-col items-center justify-center gap-4">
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
                className="relative w-full h-[330px] sm:h-[400px] flex items-center justify-center perspective-1000 select-none touch-pan-y"
              >
                <button
                  type="button"
                  aria-label="Pacote anterior"
                  onClick={() => rotateCarousel(-1)}
                  className="absolute left-1 sm:left-8 z-40 w-9 h-9 rounded-lg bg-[#0D132B]/85 hover:bg-[#1B254F] border border-[#C89B3C]/45 flex items-center justify-center text-[#F6E2A5] cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  aria-label="Próximo pacote"
                  onClick={() => rotateCarousel(1)}
                  className="absolute right-1 sm:right-8 z-40 w-9 h-9 rounded-lg bg-[#0D132B]/85 hover:bg-[#1B254F] border border-[#C89B3C]/45 flex items-center justify-center text-[#F6E2A5] cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                {CAROUSEL_PACK_THEMES.map((theme, idx) => {
                  const offset = getCarouselSignedOffset(idx, activePackIdx, CAROUSEL_PACK_THEMES.length);
                  const isCenter = offset === 0;
                  const absOffset = Math.abs(offset);
                  const translateX = offset * (isMobile ? 92 : 155);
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
                        className="relative w-52 sm:w-64 aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/85 bg-[#0B0F20] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5]"
                      >
                        <HextechCornerOrnaments color={theme.accentHex} size={17} />
                        <img
                          src="/src/assets/images/hextech_booster_pack_1797537621796.jpg"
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
            /* COOLDOWN VIEW: Unobstructed dimmed/pulsing pack + clean translucent timer pill BELOW */
            <div className="flex flex-col items-center justify-center gap-4">
              <motion.div
                animate={{ opacity: [0.68, 0.86, 0.68] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                className="relative w-56 sm:w-68 aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/60 bg-[#0B0F20] overflow-hidden shadow-2xl"
              >
                <HextechCornerOrnaments color="#E5C16C" size={18} />
                <img
                  src="/src/assets/images/hextech_booster_pack_1797537621796.jpg"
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
                className="rounded-lg bg-[#0B1022]/80 backdrop-blur-md border border-sky-400/40 px-4 py-2 flex items-center gap-2.5"
              >
                <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                <span className="font-mono-num text-lg font-bold tracking-wider text-sky-300">
                  {dailyCountdown}
                </span>
              </div>

              {PityDots}

              {!weeklyPackAvailable && (
                <p className="text-[11px] font-mono-num text-slate-400">
                  Extra semanal: {weeklyCooldownText}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          STAGE 2: ZOOMED FOCUS MODE + TOP-SEAM TEAR GESTURE
         ============================================================ */}
      {phase === 'focus' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="relative w-full max-w-xl rounded-xl bg-[#050814]/92 border border-[#C89B3C]/45 p-5 sm:p-7 flex flex-col items-center justify-center overflow-hidden"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 45%, ${activeTheme.glowRgba}, transparent 62%)`,
            }}
          />

          <div className="relative z-10 w-full flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setPhase('carousel')}
              className="min-h-[38px] rounded-lg bg-[#10152B] hover:bg-[#192244] border border-[#C89B3C]/45 px-3 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#E5C16C]" />
              <span>Voltar</span>
            </button>

            <span className="text-[11px] font-mono-num uppercase text-[#E5C16C]">
              {effectiveSource === 'daily' ? 'Diário' : 'Semanal'}
            </span>
          </div>

          <p className="relative z-10 text-xs text-sky-200 font-medium mb-4 text-center">
            Deslize na aba superior para rasgar
          </p>

          {/* Zoomed Interactive Booster Pack */}
          <motion.div
            ref={packSurfaceRef}
            data-testid="focus-tear-pack"
            initial={{ scale: 0.86, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 22 }}
            onPointerDown={handleTearPointerDown}
            onPointerMove={handleTearPointerMove}
            onPointerUp={handleTearPointerEnd}
            onPointerCancel={handleTearPointerEnd}
            className="relative z-20 w-[250px] sm:w-[285px] aspect-[3/4] select-none touch-none cursor-grab active:cursor-grabbing"
          >
            <div className="relative w-full h-full rounded-xl border-2 border-[#F6E2A5]/85 bg-[#0B0F20] overflow-visible shadow-2xl">
              <HextechCornerOrnaments color={activeTheme.accentHex} size={18} />

              {/* TOP FOIL CAP */}
              <motion.div
                animate={{
                  y: -tearProgress * 18,
                  rotateZ: -tearProgress * 11,
                  skewX: tearProgress * 6,
                }}
                transition={isTearing ? { duration: 0.04 } : { type: 'spring', stiffness: 320, damping: 22 }}
                style={{ transformOrigin: 'right bottom' }}
                className="absolute top-0 left-0 right-0 h-[15%] rounded-t-[10px] overflow-hidden z-20"
              >
                <img
                  src="/src/assets/images/hextech_booster_pack_1797537621796.jpg"
                  alt=""
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-[666%] object-cover object-top pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-black/15 pointer-events-none" />
              </motion.div>

              {/* LOWER PACK BODY */}
              <div className="absolute top-[15%] left-0 right-0 bottom-0 rounded-b-[10px] overflow-hidden z-10">
                <img
                  src="/src/assets/images/hextech_booster_pack_1797537621796.jpg"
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

              {/* TOP SEAM */}
              <div className="absolute top-[15%] left-0 right-0 -translate-y-1/2 z-30 pointer-events-none">
                <div className="w-full border-t-2 border-dashed border-[#7DD3FC]/80 shadow-[0_0_10px_rgba(56,189,248,0.65)]" />

                <div
                  className="absolute top-1/2 left-0 -translate-y-1/2 h-2 rounded-r-full bg-gradient-to-r from-[#38BDF8] via-[#FFF3C4] to-[#7DD3FC]"
                  style={{
                    width: `${Math.round(tearProgress * 100)}%`,
                    opacity: tearProgress > 0.02 ? 0.95 : 0,
                    boxShadow: '0 0 18px 4px rgba(125,211,252,0.8)',
                  }}
                />

                <motion.div
                  animate={{
                    left: `${Math.min(92, Math.max(4, tearProgress * 92))}%`,
                    scale: isTearing ? 1.15 : [1, 1.08, 1],
                  }}
                  transition={isTearing ? { duration: 0.05 } : { duration: 1.6, repeat: Infinity }}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-lg bg-[#090E20]/90 border border-[#7DD3FC]/80 px-1.5 py-1 shadow-lg"
                >
                  <Sparkles className="w-3 h-3 text-[#F6E2A5]" />
                  <ChevronsRight className="w-3.5 h-3.5 text-[#38BDF8]" />
                </motion.div>

                {sparks.map((sp) => (
                  <motion.span
                    key={sp.id}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    animate={{ x: sp.dx, y: sp.dy, opacity: 0, scale: 0.2 }}
                    transition={{ duration: 0.42, ease: 'easeOut' }}
                    style={{ left: `${sp.xPct}%` }}
                    className="absolute top-0 w-2 h-2 rounded-full bg-[#F6E2A5] shadow-[0_0_8px_#38BDF8]"
                  />
                ))}
              </div>
            </div>
          </motion.div>

          <button
            type="button"
            onClick={completeTear}
            className="relative z-10 mt-4 text-[11px] text-slate-400 hover:text-[#F6E2A5] underline underline-offset-4 cursor-pointer"
          >
            Rasgar com 1 toque
          </button>
        </motion.div>
      )}

      {/* ============================================================
          STAGE 3 & 4: RIPPING EXPLOSION -> STACK REVEAL
         ============================================================ */}
      <AnimatePresence mode="wait">
        {phase === 'ripping' && (
          <motion.div
            key="stage-ripping"
            initial={{ opacity: 0.85 }}
            animate={{
              opacity: 1,
              x: [0, -8, 8, -5, 4, 0],
              y: [0, 4, -5, 3, 0],
            }}
            exit={{ opacity: 0, transition: { duration: 0.14 } }}
            transition={{ duration: 0.45 }}
            className="relative w-full max-w-xl min-h-[430px] flex flex-col items-center justify-center overflow-hidden rounded-xl bg-[#070B1A] border border-[#F6E2A5]/70 p-6"
          >
            <motion.div
              initial={{ y: -20, rotate: -10, opacity: 1 }}
              animate={{ y: -210, rotate: -34, opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
              className="w-52 h-12 rounded-t-xl bg-gradient-to-r from-[#C89B3C] via-[#F6E2A5] to-[#38BDF8] border border-[#F6E2A5]"
            />

            <motion.div
              initial={{ scale: 0.3, opacity: 1 }}
              animate={{ scale: 4.2, opacity: 0 }}
              transition={{ duration: 0.82, ease: 'easeOut' }}
              className="w-36 h-36 rounded-full bg-radial from-[#FFFFFF] via-[#7DD3FC]/75 to-transparent pointer-events-none"
            />

            <motion.div
              initial={{ y: 0, opacity: 1 }}
              animate={{ y: 240, opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeIn' }}
              className="w-52 h-52 rounded-b-xl border-2 border-[#C89B3C]/70 bg-[#0B0F20] overflow-hidden"
            >
              <img
                src="/src/assets/images/hextech_booster_pack_1797537621796.jpg"
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-70"
              />
            </motion.div>

            {Array.from({ length: 18 }).map((_, i) => {
              const angle = (i / 18) * Math.PI * 2;
              return (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{
                    x: Math.cos(angle) * 190,
                    y: Math.sin(angle) * 155,
                    opacity: 0,
                    scale: 0.15,
                  }}
                  transition={{ duration: 0.78, ease: 'easeOut' }}
                  className="absolute w-2.5 h-2.5 bg-[#F6E2A5] rotate-45 shadow-[0_0_10px_#38BDF8]"
                />
              );
            })}
          </motion.div>
        )}

        {phase === 'stack' && pulls[stackIdx] && (
          <motion.div
            key="stage-stack"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            data-testid="stack-reveal-stage"
            className="relative w-full max-w-xl rounded-xl bg-[#070A18] border border-[#C89B3C]/45 p-4 sm:p-7 flex flex-col items-center space-y-4 overflow-hidden"
          >
            <div className="w-full flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono-num text-[#E5C16C]">
                <Layers className="w-4 h-4 text-sky-300" />
                <span>
                  {stackIdx + 1} / {pulls.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPhase('summary')}
                className="min-h-[36px] rounded-lg bg-[#121936] hover:bg-[#1B254F] border border-[#C89B3C]/45 px-3 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Revelar Todas
              </button>
            </div>

            <div className="relative w-[225px] sm:w-[260px] aspect-[3/4.25] flex items-center justify-center">
              {cardFlipped && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1.18 }}
                  transition={{ duration: 0.35 }}
                  className="pointer-events-none absolute -inset-10 rounded-full blur-2xl"
                  style={{ background: getRarityAuraStyle(pulls[stackIdx].card.rarity).glow }}
                />
              )}

              {cardFlipped && getRarityAuraStyle(pulls[stackIdx].card.rarity).particles && (
                <div className="pointer-events-none absolute inset-0 z-30">
                  {Array.from({ length: 12 }).map((_, i) => {
                    const angle = (i / 12) * Math.PI * 2;
                    return (
                      <motion.span
                        key={i}
                        initial={{ x: 112, y: 145, opacity: 1, scale: 1 }}
                        animate={{
                          x: 112 + Math.cos(angle) * 140,
                          y: 145 + Math.sin(angle) * 160,
                          opacity: 0,
                          scale: 0.2,
                        }}
                        transition={{ duration: 0.85, ease: 'easeOut' }}
                        className="absolute w-2.5 h-2.5 bg-[#F6E2A5] rotate-45"
                      />
                    );
                  })}
                </div>
              )}

              {pulls.slice(stackIdx + 1).map((below, relIdx) => {
                const depth = relIdx + 1;
                const tiltAngles = [-3.5, 2.8, -2.2];
                return (
                  <div
                    key={`${below.card.id}-under-${depth}`}
                    style={{
                      transform: `translate(${depth * 5}px, ${depth * 6}px) rotate(${tiltAngles[relIdx % tiltAngles.length]}deg)`,
                      zIndex: 10 - depth,
                    }}
                    className="absolute inset-0 rounded-xl bg-[#0D132B] border-2 border-[#C89B3C]/55 shadow-xl pointer-events-none"
                  >
                    <HextechCornerOrnaments color="#8E6F32" size={14} />
                  </div>
                );
              })}

              <AnimatePresence mode="wait">
                <motion.div
                  key={`stack-top-${stackIdx}`}
                  initial={{ opacity: 0.9, scale: 0.96, x: 0 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  exit={{ opacity: 0, x: 220, rotate: 14 }}
                  transition={{ duration: 0.28 }}
                  onPointerDown={handleStackPointerDown}
                  onPointerUp={handleStackPointerUp}
                  className="relative z-20 w-full h-full perspective-1000 touch-pan-y cursor-pointer select-none"
                >
                  <motion.div
                    animate={{ rotateY: cardFlipped ? 180 : 0 }}
                    transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="relative w-full h-full preserve-3d"
                  >
                    <button
                      type="button"
                      aria-label={`Revelar carta ${stackIdx + 1} de ${pulls.length}`}
                      className={`w-full h-full rounded-xl backface-hidden bg-[#0D132B] border-2 border-[#C89B3C]/85 flex flex-col items-center justify-center p-5 shadow-2xl ${
                        cardFlipped ? 'pointer-events-none' : ''
                      }`}
                    >
                      <HextechCornerOrnaments color="#F6E2A5" size={18} />
                      <div className="w-16 h-16 rounded-xl border border-[#C89B3C]/65 bg-[#080B19] flex items-center justify-center mb-3">
                        <Sparkles className="w-8 h-8 text-[#38BDF8]" />
                      </div>
                      <span className="font-display text-sm font-bold text-[#F6E2A5]">
                        PALHEIMMON
                      </span>
                      <span className="text-[11px] text-slate-400 mt-1">Toque ou deslize</span>
                    </button>

                    <div
                      className="absolute inset-0 backface-hidden"
                      style={{ transform: 'rotateY(180deg)' }}
                    >
                      <HextechCard
                        card={pulls[stackIdx].card}
                        stage={pulls[stackIdx].newStage}
                        copies={pulls[stackIdx].newCopies}
                      />
                    </div>
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="min-h-[42px] flex flex-col items-center justify-center text-center">
              {cardFlipped ? (
                <>
                  <p
                    className="text-sm font-bold"
                    style={{ color: RARITY_META[pulls[stackIdx].card.rarity].textHex }}
                  >
                    {RARITY_META[pulls[stackIdx].card.rarity].label} · {pulls[stackIdx].card.name}
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {getEvolutionIndicatorText(pulls[stackIdx])}
                  </p>
                </>
              ) : (
                <button
                  type="button"
                  onClick={advanceStack}
                  className="min-h-[38px] rounded-lg bg-[#161F3E] hover:bg-[#1E2A52] border border-[#C89B3C]/50 px-4 text-xs font-bold text-[#F6E2A5] cursor-pointer"
                >
                  Revelar ({stackIdx + 1}/{pulls.length})
                </button>
              )}
            </div>
          </motion.div>
        )}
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
                onClick={handleSharePullsZap}
                className="min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {shareCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{shareCopied ? 'Copiado!' : 'Zap'}</span>
              </button>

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
              return (
                <motion.div
                  key={`${item.card.id}-${idx}`}
                  initial={{ opacity: 0, y: 18, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: idx * 0.07, duration: 0.3 }}
                  className="flex flex-col gap-1.5"
                >
                  <HextechCard
                    card={item.card}
                    stage={item.newStage}
                    copies={item.newCopies}
                    compact
                  />

                  <div className="rounded-lg bg-[#0D1226] border border-[#C89B3C]/30 px-2 py-1.5 text-center space-y-0.5">
                    <p className="text-[11px] font-bold" style={{ color: rarity.textHex }}>
                      {item.isNew ? 'NOVA!' : `Total ${item.newCopies}x`}
                    </p>
                    <p className="text-[11px] text-slate-300 font-mono-num">
                      {getEvolutionIndicatorText(item)}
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
