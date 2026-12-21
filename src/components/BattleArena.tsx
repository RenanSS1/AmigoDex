import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Layers,
  PackageOpen,
  Pencil,
  Share2,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { CREATOR_CARD_ID, OPPONENT_PRESETS } from '../game/cards';
import { MAX_DECK_SIZE, isDeckBattleReady, type SavedDeck } from '../game/decks';
import { ELEMENT_META } from '../game/elements';
import { getDeckReadinessGuidance } from '../game/onboarding';
import {
  MAX_BOARD_SIZE,
  chooseNextAiAction,
  createHearthstoneMatch,
  endTurn,
  executeAttack,
  getEffectiveAttack,
  getPassiveAtkBonus,
  getSynergyAtkBonus,
  getValidAttackTargets,
  hasAvailableAction,
  playHandCard,
  type AttackTarget,
  type BoardMinion,
  type DeckCardEntry,
  type HandCard,
  type HearthstoneEvent,
  type HearthstoneMatchState,
} from '../game/hearthstoneEngine';
import type {
  BattleMode,
  CardDefinition,
  ElementType,
  EvolutionStage,
  OpponentPreset,
  UserCardState,
} from '../game/types';
import { CardArtwork } from './CardArtwork';
import { ElementCrest, ElementIcon } from './ElementBadge';
import { EvolutionLevelPips } from './HextechCard';
import { HextechCornerOrnaments } from './HextechCornerOrnaments';

const ArenaEvolutionOverlay: React.FC<{ stage: EvolutionStage }> = ({ stage }) => {
  if (stage <= 1) return null;
  return (
    <>
      {/* Level 2+: Double brass/gold inner border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-[1px] z-10 rounded-[9px] border ${
          stage === 4
            ? 'border-[#FFF3C4]/80'
            : stage === 3
            ? 'border-[#F6E2A5]/70'
            : 'border-[#E5C16C]/55'
        }`}
      />
      {/* Level 2+: Compact Hextech corners */}
      <HextechCornerOrnaments
        color={stage === 4 ? '#FFF3C4' : stage === 3 ? '#F6E2A5' : '#E5C16C'}
        size={stage >= 3 ? 9 : 7}
      />
      {/* Level 3: Lightweight animated diagonal holofoil */}
      {stage === 3 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[9px] evo-l3-diagonal-holo-lite opacity-55"
        />
      )}
      {/* Level 4: Signature Neon mythic holofoil + subtle sparkles */}
      {stage === 4 && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 rounded-[9px] holo-foil-mythic opacity-45"
          />
          <span
            aria-hidden="true"
            className="evo-l4-sparkle pointer-events-none absolute top-1.5 right-1.5 z-20 w-1 h-1 rounded-full bg-[#FFF7D6] shadow-[0_0_5px_#FDE68A]"
          />
          <span
            aria-hidden="true"
            className="evo-l4-sparkle pointer-events-none absolute bottom-5 left-1 z-20 w-1 h-1 rounded-full bg-[#FDE68A] shadow-[0_0_5px_#38BDF8]"
            style={{ animationDelay: '1s' }}
          />
        </>
      )}
    </>
  );
};

interface BattleArenaProps {
  catalog: CardDefinition[];
  inventory: Record<string, UserCardState>;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  clearedPveIds: string[];
  onSelectActiveDeck: (deckId: string) => void;
  onEditActiveDeck: (deckId: string) => void;
  onGoToPacks: () => void;
  onBattleActiveChange?: (active: boolean) => void;
  onFinishBattle: (params: {
    mode: BattleMode;
    opponentId: string;
    won: boolean;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
  }) => Promise<{
    unlockedCreatorSerial?: number;
    isFirstClear: boolean;
    isTrainingReplay: boolean;
    gainedCoins: number;
    gainedXp: number;
  }>;
}

interface PreviewCardData {
  name: string;
  cost: number;
  attack: number;
  hp: number;
  taunt: boolean;
  shield?: boolean;
  charge?: boolean;
  primaryType: HandCard['primaryType'];
  passiveName: string;
  passiveDesc: string;
  isCoin?: boolean;
}

const BoardSynergyIndicator: React.FC<{
  side: 'player' | 'enemy';
  synergies: ElementType[];
  activeTooltipKey: string | null;
  onToggleTooltip: (key: string | null) => void;
  className?: string;
}> = ({ side, synergies, activeTooltipKey, onToggleTooltip, className }) => {
  if (synergies.length === 0) return null;
  const isEnemy = side === 'enemy';

  return (
    <div
      data-testid={`${side}-synergies`}
      aria-label={`Sinergias ativas ${isEnemy ? 'do oponente' : 'suas'}`}
      className={
        className ??
        `absolute left-1 z-20 flex items-center gap-1 flex-wrap max-w-[92%] ${
          isEnemy ? 'top-0.5' : 'bottom-0.5'
        }`
      }
    >
      {synergies.map((type) => {
        const meta = ELEMENT_META[type];
        const key = `${side}:${type}`;
        const isOpen = activeTooltipKey === key;

        return (
          <div key={type} className="relative max-w-full min-w-0">
            <button
              type="button"
              data-testid={`synergy-pill-${side}-${type}`}
              title={`${meta.synergyLabel} — ${meta.synergyDesc}`}
              aria-label={`${meta.synergyLabel}: ${meta.synergyShort}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTooltip(isOpen ? null : key);
              }}
              style={{
                backgroundColor: meta.bgTint,
                borderColor: meta.borderTint,
              }}
              className="h-5 max-w-full min-w-0 rounded-full border px-1.5 flex items-center gap-1 text-[9px] font-bold text-[#F6E2A5] shadow-md backdrop-blur-xs cursor-pointer transition-transform active:scale-95"
            >
              <ElementIcon type={type} className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate leading-none">2+ {meta.label}</span>
            </button>

            {isOpen && (
              <div
                role="tooltip"
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-0 z-40 w-52 rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/70 px-2.5 py-2 shadow-2xl backdrop-blur-md text-left ${
                  isEnemy ? 'top-6' : 'bottom-6'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6E2A5] flex items-center gap-1">
                  <ElementIcon type={type} className="w-3 h-3 shrink-0" />
                  <span>{meta.synergyLabel}</span>
                </p>
                <p className="text-[10px] text-slate-200 leading-snug mt-0.5">
                  {meta.synergyDesc}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const FloatingCombatBadge: React.FC<{
  event: HearthstoneEvent;
  className?: string;
  inline?: boolean;
}> = ({ event, className = '-top-4 left-1/2 -translate-x-1/2', inline = false }) => {
  const toneClasses =
    event.tone === 'damage'
      ? 'text-rose-200 border-rose-500/80 bg-rose-950/92'
      : event.tone === 'shield'
      ? 'text-cyan-100 border-amber-300/85 bg-[#0F1B36]/95 shadow-[0_0_12px_rgba(56,189,248,0.6)]'
      : event.tone === 'heal'
      ? 'text-emerald-200 border-emerald-400/80 bg-emerald-950/92'
      : 'text-[#FDE68A] border-[#E5C16C]/85 bg-[#1B1306]/95';

  return (
    <motion.span
      key={event.id}
      data-testid="floating-combat-event"
      initial={{ opacity: 0, y: 6, scale: 0.82 }}
      animate={{ opacity: 1, y: -3, scale: 1 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className={`pointer-events-none ${
        inline ? 'relative inline-block' : 'absolute'
      } whitespace-nowrap font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded border shadow-lg z-30 ${toneClasses} ${className}`}
    >
      {event.text}
    </motion.span>
  );
};

interface Point {
  x: number;
  y: number;
}

interface ProjectileVisual {
  id: number;
  from: Point;
  to: Point;
  tone: HearthstoneEvent['tone'];
}

interface ImpactVisual {
  id: number;
  targetUid: string;
  point: Point;
  tone: HearthstoneEvent['tone'];
  shieldBroken?: boolean;
  killed?: boolean;
}

interface PassiveHighlight {
  sourceUid: string;
  badge: string;
  tone: HearthstoneEvent['tone'];
}

interface AttackMotion {
  attackerUid: string;
  phase: 'windup' | 'lunge' | 'recover';
  dx: number;
  dy: number;
}

function measureUnitCenter(container: HTMLElement | null, uid: string): Point | null {
  if (!container) return null;
  const el = container.querySelector<HTMLElement>(`[data-anim-uid="${uid}"]`);
  if (!el) return null;
  const cRect = container.getBoundingClientRect();
  const eRect = el.getBoundingClientRect();
  return {
    x: eRect.left - cRect.left + eRect.width / 2,
    y: eRect.top - cRect.top + eRect.height / 2,
  };
}

function getToneGlowHex(tone: HearthstoneEvent['tone']): string {
  switch (tone) {
    case 'heal':
      return '#34D399';
    case 'damage':
      return '#FB7185';
    case 'shield':
      return '#38BDF8';
    case 'synergy':
      return '#C084FC';
    default:
      return '#F6E2A5';
  }
}

const PassiveActivationBadge: React.FC<{
  badge: string;
  tone: HearthstoneEvent['tone'];
}> = ({ badge, tone }) => {
  const toneClass =
    tone === 'heal'
      ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200'
      : tone === 'shield'
      ? 'bg-sky-950/95 border-cyan-300 text-cyan-100'
      : tone === 'synergy'
      ? 'bg-purple-950/95 border-purple-300 text-purple-100'
      : tone === 'damage'
      ? 'bg-rose-950/95 border-rose-400 text-rose-100'
      : 'bg-[#1D1508]/95 border-[#F6E2A5] text-[#FDE68A]';

  return (
    <motion.span
      data-testid="passive-activation-badge"
      initial={{ opacity: 0, y: 4, scale: 0.85 }}
      animate={{ opacity: 1, y: -2, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.9 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={`pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 z-40 whitespace-nowrap rounded-full border px-1.5 py-[1px] text-[8.5px] font-extrabold uppercase tracking-wider shadow-lg ${toneClass}`}
    >
      {badge}
    </motion.span>
  );
};

const ArenaProjectileOverlay: React.FC<{ projectile: ProjectileVisual }> = ({ projectile }) => {
  const color = getToneGlowHex(projectile.tone);
  const angleDeg =
    (Math.atan2(projectile.to.y - projectile.from.y, projectile.to.x - projectile.from.x) * 180) /
    Math.PI;

  return (
    <motion.div
      key={projectile.id}
      data-testid="arena-projectile"
      aria-hidden="true"
      initial={{
        x: projectile.from.x - 10,
        y: projectile.from.y - 10,
        scale: 0.7,
        opacity: 0.95,
      }}
      animate={{
        x: projectile.to.x - 10,
        y: projectile.to.y - 10,
        scale: 1.15,
        opacity: [0.95, 1, 0.85],
      }}
      exit={{ opacity: 0, scale: 0.5 }}
      transition={{ duration: 0.21, ease: [0.22, 1, 0.36, 1] }}
      style={{
        rotate: angleDeg,
        background: `radial-gradient(circle, #FFFFFF 0%, ${color} 45%, transparent 78%)`,
        boxShadow: `0 0 18px ${color}`,
      }}
      className="pointer-events-none absolute top-0 left-0 w-5 h-5 rounded-full z-40"
    >
      <span
        aria-hidden="true"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${color}CC 100%)`,
        }}
        className="block absolute right-2 top-1/2 -translate-y-1/2 w-10 h-1.5 rounded-full opacity-80"
      />
    </motion.div>
  );
};

const ArenaImpactOverlay: React.FC<{ impact: ImpactVisual }> = ({ impact }) => {
  const color = impact.shieldBroken ? '#38BDF8' : getToneGlowHex(impact.tone);
  return (
    <div
      key={impact.id}
      aria-hidden="true"
      data-testid={impact.shieldBroken ? 'arena-shield-break' : 'arena-impact-burst'}
      style={{
        transform: `translate3d(${impact.point.x}px, ${impact.point.y}px, 0)`,
      }}
      className="pointer-events-none absolute top-0 left-0 z-40 -translate-x-1/2 -translate-y-1/2"
    >
      {/* Core Impact Flash */}
      <span
        style={{
          background: `radial-gradient(circle, #FFFFFF 0%, ${color}BB 42%, transparent 74%)`,
        }}
        className="arena-card-flash block w-16 h-16 rounded-full"
      />
      {/* Shield Break or Destruction Shockwave Ring */}
      {(impact.shieldBroken || impact.killed) && (
        <span
          style={{
            borderColor: impact.shieldBroken ? '#BAE6FD' : '#FDA4AF',
            boxShadow: impact.shieldBroken
              ? '0 0 16px rgba(56,189,248,0.85)'
              : '0 0 16px rgba(244,63,94,0.75)',
          }}
          className="arena-shield-break absolute inset-0 rounded-full border-2"
        />
      )}
    </div>
  );
};

function buildEnemyDeck(preset: OpponentPreset, catalog: CardDefinition[]): DeckCardEntry[] {
  const deck: DeckCardEntry[] = [];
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

const PowerCrystalsHud: React.FC<{
  mana: number;
  maxMana: number;
  size?: 'compact' | 'default';
  align?: 'start' | 'end';
  testId?: string;
  showPowerLabel?: boolean;
  ariaLabel?: string;
}> = ({
  mana,
  maxMana,
  size = 'default',
  align = 'start',
  testId,
  showPowerLabel = true,
  ariaLabel = 'Cristais de Poder',
}) => {
  const isCompact = size === 'compact';
  const totalSlots = Math.max(1, maxMana);

  return (
    <div
      className={`flex flex-col min-w-0 max-w-full ${
        align === 'end' ? 'items-end' : 'items-start'
      }`}
    >
      <span
        className={`font-mono-num font-bold text-sky-200 leading-none whitespace-nowrap ${
          isCompact ? 'text-[11px]' : 'text-xs'
        }`}
        data-testid={testId}
      >
        {mana}/{maxMana}
        {showPowerLabel ? ' Poder' : ''}
      </span>
      <div
        className={`flex items-center flex-wrap max-w-full ${
          isCompact ? 'gap-[2px] mt-1' : 'gap-0.5 mt-0.5'
        }`}
        aria-label={ariaLabel}
      >
        {Array.from({ length: totalSlots }).map((_, i) => {
          const lit = i < mana;
          return (
            <span
              key={i}
              className={`inline-block rounded-[2px] border transition-colors ${
                isCompact
                  ? 'w-[5px] h-[9px]'
                  : 'w-2 h-2.5 min-[390px]:w-2.5 min-[390px]:h-3'
              } ${
                lit
                  ? isCompact
                    ? 'bg-sky-400 border-sky-200 shadow-[0_0_4px_#38BDF8]'
                    : 'bg-sky-400 border-sky-200 shadow-[0_0_6px_#38BDF8]'
                  : 'bg-[#0C1329] border-slate-700'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

const DeckCountBadge: React.FC<{ count: number; testId?: string }> = ({
  count,
  testId = 'player-deck-counter',
}) => {
  const label =
    count === 1 ? '1 carta restante no deck' : `${count} cartas restantes no deck`;
  return (
    <div
      data-testid={testId}
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0C1226]/95 border border-[#C89B3C]/55 px-2.5 py-1 shadow-md shrink-0 select-none"
    >
      <Layers className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" aria-hidden="true" />
      <span className="font-mono-num text-xs font-extrabold text-[#F6E2A5] leading-none">
        {count}
      </span>
    </div>
  );
};

const HeroHpDrop: React.FC<{
  hp: number;
  isTargetable?: boolean;
  onClick?: () => void;
  testId?: string;
  label: string;
}> = ({ hp, isTargetable = false, onClick, testId, label }) => {
  const Tag = onClick ? 'button' : 'div';
  const gradId = `hero-hp-${(testId ?? 'unit').replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      data-testid={testId}
      aria-label={`${label}: ${hp} HP`}
      onClick={onClick}
      className={`relative w-11 h-12 flex items-center justify-center shrink-0 select-none transition-transform ${
        isTargetable
          ? 'scale-110 cursor-pointer ring-2 ring-rose-400/80 rounded-full drop-shadow-[0_0_12px_rgba(244,63,94,0.95)]'
          : onClick
          ? 'cursor-default'
          : ''
      }`}
    >
      <svg viewBox="0 0 36 42" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="48%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        <path
          d="M18 2 C18 2, 33 17, 33 26.5 C33 34.8, 26.3 40, 18 40 C9.7 40, 3 34.8, 3 26.5 C3 17, 18 2, 18 2 Z"
          fill={`url(#${gradId})`}
          stroke={isTargetable ? '#FDA4AF' : '#F6E2A5'}
          strokeWidth={isTargetable ? '3' : '2.2'}
        />
      </svg>
      <span className="relative z-10 font-mono-num text-base font-extrabold text-white pt-1.5 drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)]">
        {hp}
      </span>
    </Tag>
  );
};

export const BattleArena: React.FC<BattleArenaProps> = ({
  catalog,
  inventory,
  savedDecks,
  activeDeckId,
  clearedPveIds,
  onSelectActiveDeck,
  onEditActiveDeck,
  onGoToPacks,
  onBattleActiveChange,
  onFinishBattle,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<OpponentPreset | null>(null);
  const [match, setMatch] = useState<HearthstoneMatchState | null>(null);
  const [selectedHandUid, setSelectedHandUid] = useState<string | null>(null);
  const [hoveredHandUid, setHoveredHandUid] = useState<string | null>(null);
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [attackMotion, setAttackMotion] = useState<AttackMotion | null>(null);
  const [shakingUid, setShakingUid] = useState<string | null>(null);
  const [arenaShaking, setArenaShaking] = useState(false);
  const [passiveHighlight, setPassiveHighlight] = useState<PassiveHighlight | null>(null);
  const [activeProjectile, setActiveProjectile] = useState<ProjectileVisual | null>(null);
  const [activeImpacts, setActiveImpacts] = useState<ImpactVisual[]>([]);
  const [previewCard, setPreviewCard] = useState<PreviewCardData | null>(null);
  const [activeSynergyTooltip, setActiveSynergyTooltip] = useState<string | null>(null);
  const [coinTossPhase, setCoinTossPhase] = useState<'flipping' | 'result' | 'done'>('done');
  const [deckValidationError, setDeckValidationError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{
    won: boolean;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
    isFirstClear: boolean;
    isTrainingReplay: boolean;
    unlockedCreatorSerial?: number;
  } | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const battlefieldRef = useRef<HTMLElement | null>(null);
  const outcomeSubmittedRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const dragHandRef = useRef<{ uid: string; startY: number } | null>(null);
  const coinTimersRef = useRef<number[]>([]);
  const animTimersRef = useRef<number[]>([]);
  const animSeqRef = useRef(1);
  const lastEventIdRef = useRef(0);

  const clearCoinTimers = () => {
    for (const id of coinTimersRef.current) {
      window.clearTimeout(id);
    }
    coinTimersRef.current = [];
  };

  const clearAnimTimers = () => {
    for (const id of animTimersRef.current) {
      window.clearTimeout(id);
    }
    animTimersRef.current = [];
  };

  const resetAnimVisuals = () => {
    clearAnimTimers();
    setIsAnimating(false);
    setAttackMotion(null);
    setShakingUid(null);
    setArenaShaking(false);
    setPassiveHighlight(null);
    setActiveProjectile(null);
    setActiveImpacts([]);
  };

  const scheduleAnim = (fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    animTimersRef.current.push(id);
    return id;
  };

  const spawnImpact = (
    targetUid: string,
    tone: HearthstoneEvent['tone'],
    opts?: { point?: Point | null; shieldBroken?: boolean; killed?: boolean }
  ) => {
    const point = opts?.point ?? measureUnitCenter(battlefieldRef.current, targetUid);
    if (!point) return;
    const id = animSeqRef.current++;
    setActiveImpacts((prev) => [
      ...prev.slice(-6),
      {
        id,
        targetUid,
        point,
        tone,
        shieldBroken: opts?.shieldBroken,
        killed: opts?.killed,
      },
    ]);
    scheduleAnim(() => {
      setActiveImpacts((prev) => prev.filter((item) => item.id !== id));
    }, 340);
  };

  const runPassiveQueue = (
    events: HearthstoneEvent[],
    onComplete?: () => void
  ) => {
    // Filter actionable passive/synergy/shield events and cap queue to keep mobile pacing snappy
    const queue = events
      .filter(
        (ev) =>
          ev.kind === 'passive' ||
          ev.kind === 'synergy' ||
          ev.kind === 'shield' ||
          ev.kind === 'shield_break' ||
          ev.kind === 'keyword'
      )
      .slice(0, 3);

    if (queue.length === 0) {
      onComplete?.();
      return;
    }

    setIsAnimating(true);

    const step = (idx: number) => {
      if (idx >= queue.length) {
        setPassiveHighlight(null);
        setActiveProjectile(null);
        setIsAnimating(false);
        onComplete?.();
        return;
      }

      const ev = queue[idx];
      const sourceUid = ev.sourceUid ?? ev.targetUid;
      const badge =
        ev.badge ??
        (ev.kind === 'synergy'
          ? 'SINERGIA'
          : ev.kind === 'shield' || ev.kind === 'shield_break'
          ? 'ESCUDO'
          : ev.kind === 'keyword'
          ? 'INVESTIDA'
          : 'PASSIVA');

      // Phase A: Source card highlight + short badge (~190ms)
      setPassiveHighlight({ sourceUid, badge, tone: ev.tone });

      const fromPt =
        sourceUid !== ev.targetUid ? measureUnitCenter(battlefieldRef.current, sourceUid) : null;
      const toPt =
        sourceUid !== ev.targetUid ? measureUnitCenter(battlefieldRef.current, ev.targetUid) : null;

      if (fromPt && toPt) {
        // Phase B: Directional projectile/beam before impact (~210ms)
        scheduleAnim(() => {
          const projId = animSeqRef.current++;
          setActiveProjectile({ id: projId, from: fromPt, to: toPt, tone: ev.tone });
          scheduleAnim(() => {
            setActiveProjectile((curr) => (curr?.id === projId ? null : curr));
            spawnImpact(ev.targetUid, ev.tone, {
              point: toPt,
              shieldBroken: ev.shieldBroken,
              killed: ev.killed,
            });
            if (ev.tone === 'damage' || ev.shieldBroken) {
              setShakingUid(ev.targetUid);
              scheduleAnim(() => setShakingUid(null), 220);
            }
            scheduleAnim(() => step(idx + 1), 170);
          }, 210);
        }, 180);
      } else {
        // Self/aura passive: brief pulse + impact glow
        scheduleAnim(() => {
          spawnImpact(ev.targetUid, ev.tone, {
            shieldBroken: ev.shieldBroken,
            killed: ev.killed,
          });
          scheduleAnim(() => step(idx + 1), 180);
        }, 180);
      }
    };

    step(0);
  };

  const runAttackSequence = (
    currentMatch: HearthstoneMatchState,
    attackerUid: string,
    target: AttackTarget,
    side: 'player' | 'enemy'
  ) => {
    const oppSide = side === 'player' ? 'enemy' : 'player';
    const targetUid = target.type === 'hero' ? `${oppSide}_hero` : target.uid;
    const fromPt = measureUnitCenter(battlefieldRef.current, attackerUid);
    const toPt = measureUnitCenter(battlefieldRef.current, targetUid);

    let dx = 0;
    let dy = side === 'player' ? -64 : 64;
    if (fromPt && toPt) {
      dx = (toPt.x - fromPt.x) * 0.72;
      dy = (toPt.y - fromPt.y) * 0.72;
    }

    const attackerObj = currentMatch[side].board.find((m) => m.uid === attackerUid);
    const hasSynergyAtk = attackerObj
      ? getSynergyAtkBonus(attackerObj, currentMatch[side].board, true) > 0
      : false;

    setIsAnimating(true);
    setSelectedAttackerUid(null);

    // 1. Anticipation (slight pullback away from target)
    setAttackMotion({ attackerUid, phase: 'windup', dx: -dx * 0.14, dy: -dy * 0.14 });

    scheduleAnim(() => {
      // 2. Lunge rapidly toward target
      setAttackMotion({ attackerUid, phase: 'lunge', dx, dy });

      scheduleAnim(() => {
        // 3. Impact: commit engine state right on contact (zero HP/shield/death desync!)
        const nextMatch = executeAttack(currentMatch, attackerUid, target);
        const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
        if (nextMatch.recentEvents.length > 0) {
          lastEventIdRef.current = Math.max(
            lastEventIdRef.current,
            nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
          );
        }

        soundFx.playAttackHit(hasSynergyAtk);
        setMatch(nextMatch);

        const defEvent = newEvents.find((ev) => ev.targetUid === targetUid);
        const atkEvent = newEvents.find((ev) => ev.targetUid === attackerUid && ev.kind !== 'passive');
        const killPassives = newEvents.filter((ev) => ev.kind === 'passive');

        if (toPt) {
          spawnImpact(targetUid, defEvent?.tone ?? 'damage', {
            point: toPt,
            shieldBroken: defEvent?.shieldBroken,
            killed: defEvent?.killed,
          });
        }
        if (atkEvent && fromPt) {
          spawnImpact(attackerUid, atkEvent.tone, {
            point: fromPt,
            shieldBroken: atkEvent.shieldBroken,
            killed: atkEvent.killed,
          });
        }

        setShakingUid(targetUid);
        setArenaShaking(true);
        setAttackMotion({ attackerUid, phase: 'recover', dx: 0, dy: 0 });

        scheduleAnim(() => {
          setShakingUid(null);
          setArenaShaking(false);
          setAttackMotion(null);

          if (killPassives.length > 0) {
            runPassiveQueue(killPassives);
          } else {
            setIsAnimating(false);
          }
        }, 210);
      }, 145);
    }, 105);
  };

  const applyPlayHandCardWithAnim = (currentMatch: HearthstoneMatchState, handUid: string) => {
    soundFx.playCardFlip();
    const nextMatch = playHandCard(currentMatch, handUid);
    const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
    if (nextMatch.recentEvents.length > 0) {
      lastEventIdRef.current = Math.max(
        lastEventIdRef.current,
        nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
      );
    }
    setMatch(nextMatch);
    if (newEvents.length > 0) {
      // Wait 1 brief frame so the newly summoned card is mounted before measuring its rect
      scheduleAnim(() => runPassiveQueue(newEvents), 45);
    }
  };

  const applyEndTurnWithAnim = (currentMatch: HearthstoneMatchState) => {
    const nextMatch = endTurn(currentMatch);
    const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
    if (nextMatch.recentEvents.length > 0) {
      lastEventIdRef.current = Math.max(
        lastEventIdRef.current,
        nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
      );
    }
    setMatch(nextMatch);
    if (newEvents.length > 0) {
      runPassiveQueue(newEvents);
    }
  };

  useEffect(() => {
    onBattleActiveChange?.(Boolean(selectedPreset && match));
    return () => {
      onBattleActiveChange?.(false);
    };
  }, [match, onBattleActiveChange, selectedPreset]);

  useEffect(() => () => {
    clearCoinTimers();
    clearAnimTimers();
  }, []);

  const activeDeck = useMemo(
    () => savedDecks.find((d) => d.id === activeDeckId) ?? savedDecks[0],
    [activeDeckId, savedDecks]
  );

  const activeDeckIds = activeDeck?.cardIds ?? [];
  const isDeckReady = isDeckBattleReady(activeDeckIds);
  const guidance = useMemo(
    () => getDeckReadinessGuidance(catalog, inventory, savedDecks),
    [catalog, inventory, savedDecks]
  );
  const isArenaUnlocked = guidance.status === 'ready';

  const playerDeckEntries = useMemo<DeckCardEntry[]>(() => {
    const entries = activeDeckIds
      .map((id) => {
        const card = catalog.find((c) => c.id === id);
        if (!card) return null;
        const stage = inventory[id]?.stage ?? 1;
        return { card, stage };
      })
      .filter((e): e is DeckCardEntry => Boolean(e));

    if (entries.length > 0) return entries;
    return catalog.slice(0, 3).map((card) => ({ card, stage: 1 }));
  }, [activeDeckIds, catalog, inventory]);

  // Trigger win/loss resolution when match.winner appears
  useEffect(() => {
    if (!match?.winner || !selectedPreset || outcomeSubmittedRef.current) return;
    outcomeSubmittedRef.current = true;
    const won = match.winner === 'player';
    if (won) soundFx.playVictory();
    onFinishBattle({
      mode: selectedPreset.mode,
      opponentId: selectedPreset.id,
      won,
      turns: match.turnNumber,
      rewardCoins: selectedPreset.rewardCoins,
      rewardXp: selectedPreset.rewardXp,
    }).then((res) => {
      setOutcome({
        won,
        turns: match.turnNumber,
        rewardCoins: res.gainedCoins,
        rewardXp: res.gainedXp,
        isFirstClear: res.isFirstClear,
        isTrainingReplay: res.isTrainingReplay,
        unlockedCreatorSerial: res.unlockedCreatorSerial,
      });
    });
  }, [match?.turnNumber, match?.winner, onFinishBattle, selectedPreset]);

  // Step-by-step PvE AI loop (waits for coin toss and active animations)
  useEffect(() => {
    if (
      !match ||
      match.winner ||
      match.activeSide !== 'enemy' ||
      coinTossPhase !== 'done' ||
      isAnimating
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const action = chooseNextAiAction(match);
      if (action.type === 'play_card') {
        applyPlayHandCardWithAnim(match, action.handUid);
      } else if (action.type === 'attack') {
        runAttackSequence(match, action.attackerUid, action.target, 'enemy');
      } else {
        applyEndTurnWithAnim(match);
      }
    }, 440);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinTossPhase, isAnimating, match]);

  const startBattle = (preset: OpponentPreset) => {
    if (!isDeckReady) {
      soundFx.playClick();
      setDeckValidationError(
        `Deck "${activeDeck?.name ?? 'Atual'}" incompleto (${activeDeckIds.length}/${MAX_DECK_SIZE}). Complete ${MAX_DECK_SIZE}/${MAX_DECK_SIZE} cartas em Meus Decks antes de batalhar.`
      );
      return;
    }

    setDeckValidationError(null);
    clearCoinTimers();
    resetAnimVisuals();
    lastEventIdRef.current = 0;
    outcomeSubmittedRef.current = false;
    setSelectedPreset(preset);
    setOutcome(null);
    setShareCopied(false);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);

    const enemyCards = buildEnemyDeck(preset, catalog);
    const created = createHearthstoneMatch({
      playerCards: playerDeckEntries,
      enemyCards,
    });
    setMatch(created);
    setCoinTossPhase('flipping');
    soundFx.playCardFlip();

    const t1 = window.setTimeout(() => {
      setCoinTossPhase('result');
      soundFx.playCardFlip();
    }, 850);
    coinTimersRef.current = [t1];
  };

  const confirmCoinToss = () => {
    if (coinTossPhase !== 'result') return;
    clearCoinTimers();
    soundFx.playClick();
    setCoinTossPhase('done');
  };

  const exitBattle = () => {
    clearCoinTimers();
    resetAnimVisuals();
    lastEventIdRef.current = 0;
    setCoinTossPhase('done');
    setSelectedPreset(null);
    setMatch(null);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPressPreview = (data: PreviewCardData) => {
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      setPreviewCard(data);
    }, 380);
  };

  // === LOBBY SCREEN ===
  if (!selectedPreset || !match) {
    return (
      <section aria-label="Arena Hearthstone" className="w-full max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F6E2A5]">
            Arena Hearthstone
          </h1>
          <span className="font-mono-num text-xs text-slate-400">
            PvE {clearedPveIds.length}/{OPPONENT_PRESETS.length} · 20 HP
          </span>
        </div>

        {/* Contextual Day-1 Onboarding Guidance */}
        {guidance.status === 'need_cards' && (
          <div
            data-testid="arena-guidance-need-cards"
            className="rounded-xl bg-[#0E152D] border border-sky-400/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <PackageOpen className="w-4 h-4 text-sky-300 shrink-0" />
              <p className="text-xs sm:text-sm font-semibold text-slate-100">
                Você tem <span className="font-mono-num text-sky-300 font-bold">{guidance.cardCount}/{guidance.targetCount}</span> cartas para montar seu deck. Abra seus pacotes!
              </p>
            </div>
            <button
              type="button"
              data-testid="arena-go-to-packs-btn"
              onClick={onGoToPacks}
              className="min-h-[40px] px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#070913] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors self-start sm:self-auto"
            >
              Ir para Pacotes
            </button>
          </div>
        )}

        {guidance.status === 'need_deck' && (
          <div
            data-testid="arena-guidance-need-deck"
            className="rounded-xl bg-gradient-to-r from-[#1A1508]/95 to-[#121A36] border border-[#C89B3C]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_22px_rgba(200,155,60,0.16)]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Layers className="w-4 h-4 text-[#F6E2A5] shrink-0" />
              <p className="text-xs sm:text-sm font-bold text-[#F6E2A5]">
                Monte seu deck de {guidance.targetCount} cartas para entrar na Arena
              </p>
            </div>
            <button
              type="button"
              data-testid="arena-build-deck-btn"
              onClick={() => onEditActiveDeck(savedDecks[0]?.id ?? '__new__')}
              className="min-h-[40px] px-4 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors self-start sm:self-auto"
            >
              Montar Deck
            </button>
          </div>
        )}

        {/* Compact 1-Line Active Deck Selector + Edit Shortcut */}
        {savedDecks.length > 0 && (
          <div
            data-testid="arena-deck-selector-bar"
            className="rounded-xl bg-[#0D1328] border border-[#C89B3C]/40 px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Layers className="w-4 h-4 text-[#E5C16C] shrink-0" />
              <label htmlFor="arena-active-deck" className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                Deck ativo:
              </label>
              <select
                id="arena-active-deck"
                data-testid="arena-active-deck-select"
                value={activeDeck?.id ?? ''}
                onChange={(e) => {
                  soundFx.playClick();
                  setDeckValidationError(null);
                  onSelectActiveDeck(e.target.value);
                }}
                className="h-8 min-w-0 flex-1 sm:flex-initial sm:min-w-[200px] rounded-lg bg-[#080B18] border border-slate-700 focus:border-[#C89B3C] px-2 text-xs font-bold text-[#F6E2A5] outline-none truncate cursor-pointer"
              >
                {savedDecks.map((deck) => (
                  <option key={deck.id} value={deck.id}>
                    {deck.name} · {deck.cardIds.length}/{MAX_DECK_SIZE}
                  </option>
                ))}
              </select>
              <span
                className={`hidden sm:inline font-mono-num text-[11px] font-bold whitespace-nowrap ${
                  isDeckReady ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {isDeckReady ? 'Pronto' : `Faltam ${MAX_DECK_SIZE - activeDeckIds.length}`}
              </span>
            </div>

            <button
              type="button"
              data-testid="arena-edit-deck-button"
              onClick={() => onEditActiveDeck(activeDeck?.id ?? '')}
              className="h-8 px-3 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          </div>
        )}

        {/* 8/8 Validation Feedback */}
        {deckValidationError && (
          <div
            role="alert"
            data-testid="arena-deck-validation-alert"
            className="rounded-xl bg-amber-950/55 border border-amber-400/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-100"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{deckValidationError}</span>
            </span>
            <button
              type="button"
              onClick={() => onEditActiveDeck(activeDeck?.id ?? '')}
              className="rounded-lg bg-amber-400 hover:bg-amber-300 text-[#070913] font-bold px-3 py-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
            >
              Montar em Meus Decks
            </button>
          </div>
        )}

        {/* Opponents Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {OPPONENT_PRESETS.map((preset) => {
            const isCreator = preset.id === 'creator_challenge';
            const creatorOwned = Boolean(inventory[CREATOR_CARD_ID]);
            const isCleared = clearedPveIds.includes(preset.id);

            return (
              <div
                key={preset.id}
                className={`rounded-xl p-5 flex flex-col justify-between gap-4 border ${
                  isCreator
                    ? 'bg-gradient-to-b from-[#1D1433] to-[#0B0F20] border-[#F6E2A5]/70'
                    : 'bg-[#10152B] border-[#C89B3C]/35'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        isCreator ? 'text-[#F6E2A5]' : 'text-sky-300'
                      }`}
                    >
                      {preset.subtitle}
                    </span>
                    <span className="font-mono-num text-amber-300">{preset.difficultyLabel}</span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-[#F6E2A5] flex items-center gap-2">
                    {isCreator ? (
                      <Award className="w-5 h-5 text-[#F6E2A5]" />
                    ) : (
                      <Swords className="w-4 h-4 text-[#C89B3C]" />
                    )}
                    <span>{preset.name}</span>
                  </h3>

                  {isCleared && (
                    <div className="rounded-lg bg-emerald-950/55 border border-emerald-500/45 px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Recompensa já resgatada — Modo Treino</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {preset.team.map((slot, idx) => {
                      const c = catalog.find((card) => card.id === slot.cardId);
                      if (!c) return null;
                      return (
                        <span
                          key={`${slot.cardId}-${idx}`}
                          className="rounded-md text-[11px] text-slate-200 bg-[#080B18] border border-slate-700 px-2 py-0.5 font-mono-num"
                        >
                          {c.name}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  {isCleared ? (
                    <div className="flex items-center justify-between text-xs font-mono-num text-slate-400">
                      <span>Concluído</span>
                      <span>+0 (Treino)</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs font-mono-num text-slate-300">
                      <span className="flex items-center gap-1 text-[#E5C16C]">
                        <Coins className="w-3.5 h-3.5" />+{preset.rewardCoins}
                      </span>
                      <span>+{preset.rewardXp} XP</span>
                    </div>
                  )}

                  {isCreator && creatorOwned && (
                    <p className="text-[11px] text-emerald-300 font-semibold font-mono-num">
                      Promo #{String(inventory[CREATOR_CARD_ID]?.serialNumber ?? 1).padStart(3, '0')}
                    </p>
                  )}

                  <button
                    type="button"
                    data-testid={`arena-battle-btn-${preset.id}`}
                    disabled={!isArenaUnlocked}
                    onClick={() => startBattle(preset)}
                    className={`w-full min-h-[44px] rounded-lg font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      isCleared
                        ? 'bg-[#171F3E] hover:bg-[#212D57] text-[#F6E2A5] border border-[#C89B3C]/50'
                        : isCreator
                        ? 'bg-[#F6E2A5] hover:bg-[#FFF0C2] text-[#070913]'
                        : 'bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913]'
                    }`}
                  >
                    <Swords className="w-4 h-4" />
                    <span>
                      {!isArenaUnlocked
                        ? 'Deck 8/8 Necessário'
                        : isCleared
                        ? 'Modo Treino'
                        : isCreator
                        ? 'Desafiar Criador'
                        : 'Batalhar'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // === ACTIVE 100dvh VERTICAL HEARTHSTONE BATTLEFIELD ===
  const isCoinTossing = coinTossPhase !== 'done';
  const isPlayerTurn =
    !isCoinTossing && !isAnimating && match.activeSide === 'player' && !match.winner;
  const hasActionsLeft = isPlayerTurn && hasAvailableAction(match, 'player');
  const selectedAttacker =
    isPlayerTurn && selectedAttackerUid
      ? match.player.board.find((m) => m.uid === selectedAttackerUid) ?? null
      : null;
  const validTargets = selectedAttacker
    ? getValidAttackTargets(match, selectedAttacker.uid)
    : { minionUids: [], canHitHero: false };
  const selectedHandCard = selectedHandUid
    ? match.player.hand.find((c) => c.uid === selectedHandUid) ?? null
    : null;
  const canPlaySelectedHandCard = Boolean(
    selectedHandCard &&
      isPlayerTurn &&
      match.player.mana >= selectedHandCard.cost &&
      (selectedHandCard.isCoin || match.player.board.length < MAX_BOARD_SIZE)
  );

  const tryPlayHandCard = (handCard: HandCard) => {
    if (!isPlayerTurn) return;
    if (match.player.mana < handCard.cost) return;
    if (!handCard.isCoin && match.player.board.length >= MAX_BOARD_SIZE) return;
    applyPlayHandCardWithAnim(match, handCard.uid);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
  };

  const handleBoardDropTap = () => {
    if (!selectedHandCard) return;
    if (!canPlaySelectedHandCard) {
      setSelectedHandUid(null);
      return;
    }
    tryPlayHandCard(selectedHandCard);
  };

  const handleSelectAttacker = (minion: BoardMinion) => {
    if (!isPlayerTurn || minion.sleeping || minion.hasAttackedThisTurn) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid((curr) => (curr === minion.uid ? null : minion.uid));
  };

  const handleExecutePlayerAttack = (target: AttackTarget) => {
    if (!isPlayerTurn || !selectedAttacker) return;
    runAttackSequence(match, selectedAttacker.uid, target, 'player');
  };

  const handleEndTurn = () => {
    if (!isPlayerTurn) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    applyEndTurnWithAnim(match);
  };

  const handleShareWhatsApp = async () => {
    if (!selectedPreset || !outcome) return;
    const statusEmoji = outcome.won ? '🏆 VITÓRIA' : '💀 DERROTA';
    const serialText = outcome.unlockedCreatorSerial
      ? `\n🎖️ Desbloqueei a Carta Promo Mítica "Renan Sousa — Criador do AmigoDex" (#${String(
          outcome.unlockedCreatorSerial
        ).padStart(3, '0')})!`
      : '';
    const rewardText =
      outcome.rewardCoins > 0
        ? `🪙 Recompensa (1ª Vitória): +${outcome.rewardCoins} moedas`
        : outcome.won
        ? '🛡️ Modo Treino (Recompensa já resgatada)'
        : '⚔️ Sem recompensas na derrota';
    const msg = `${statusEmoji} no AmigoDex — Arena Hearthstone!\n⚔️ Oponente: ${selectedPreset.name}\n⏱️ Turnos: ${outcome.turns}\n${rewardText}${serialText}`;

    try {
      await navigator.clipboard.writeText(msg);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 3000);
    } catch {
      // ignore
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: 'AmigoDex — Arena', text: msg }).catch(() => {});
    }
  };

  const latestHeroEvent = (side: 'player' | 'enemy') =>
    [...match.recentEvents]
      .reverse()
      .find((ev) => ev.targetUid === `${side}_hero`);

  const latestUnitEvent = (uid: string) =>
    [...match.recentEvents].reverse().find((ev) => ev.targetUid === uid);

  const enemyHeroEvent = latestHeroEvent('enemy');
  const playerHeroEvent = latestHeroEvent('player');

  return (
    <section
      ref={battlefieldRef}
      aria-label="Campo de Batalha"
      data-testid="hearthstone-battlefield"
      onClick={() => {
        if (selectedHandUid) setSelectedHandUid(null);
        if (selectedAttackerUid) setSelectedAttackerUid(null);
        if (activeSynergyTooltip) setActiveSynergyTooltip(null);
      }}
      className={`h-[100dvh] w-full max-w-md mx-auto flex flex-col justify-between overflow-hidden select-none px-2.5 pt-2 pb-3 arena-hextech-bg relative ${
        arenaShaking ? 'arena-hit-shake' : ''
      }`}
    >
      {/* Decorative Hextech Board Layer (lightweight SVG runes + central emblem + vignette) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        <svg
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-90"
        >
          {/* Subtle outer Hextech frame */}
          <rect
            x="10"
            y="64"
            width="340"
            height="412"
            rx="18"
            fill="none"
            stroke="#C89B3C"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
          {/* Corner rune accents */}
          <path d="M18 82 L32 82 M18 82 L18 96" stroke="#C89B3C" strokeOpacity="0.24" strokeWidth="1.2" fill="none" />
          <path d="M342 82 L328 82 M342 82 L342 96" stroke="#C89B3C" strokeOpacity="0.24" strokeWidth="1.2" fill="none" />
          <path d="M18 458 L32 458 M18 458 L18 444" stroke="#C89B3C" strokeOpacity="0.24" strokeWidth="1.2" fill="none" />
          <path d="M342 458 L328 458 M342 458 L342 444" stroke="#C89B3C" strokeOpacity="0.24" strokeWidth="1.2" fill="none" />
          {/* Central arcane compass / ring */}
          <circle cx="180" cy="270" r="88" fill="none" stroke="#C89B3C" strokeOpacity="0.12" strokeWidth="1" />
          <circle cx="180" cy="270" r="74" fill="none" stroke="#38BDF8" strokeOpacity="0.09" strokeWidth="0.9" strokeDasharray="6 6" />
          <polygon
            points="180,192 248,231 248,309 180,348 112,309 112,231"
            fill="none"
            stroke="#C89B3C"
            strokeOpacity="0.08"
            strokeWidth="0.9"
          />
          {/* Subtle central divider axis */}
          <line x1="16" y1="270" x2="96" y2="270" stroke="#C89B3C" strokeOpacity="0.18" strokeWidth="0.9" />
          <line x1="264" y1="270" x2="344" y2="270" stroke="#C89B3C" strokeOpacity="0.18" strokeWidth="0.9" />
        </svg>
        <div className="absolute inset-0 arena-hextech-vignette" />
      </div>

      {/* 1. FAIXA TOPO: Oponente, HP Clicável, Poder e Cartas na Mão */}
      <header
        data-testid="arena-band-opponent"
        className="h-[56px] shrink-0 rounded-xl bg-[#0D1225]/92 border border-rose-500/35 px-2 flex items-center justify-between gap-2 relative z-10 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label="Recuar da batalha"
            onClick={exitBattle}
            className="w-8 h-8 rounded-lg bg-[#161D3A] hover:bg-[#222D56] border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <p className="font-display text-xs font-bold text-[#F6E2A5] truncate">
              {selectedPreset.name}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              {/* Enemy Hand Card-Back Icons */}
              <div className="flex items-center gap-0.5" aria-label={`${match.enemy.hand.length} cartas na mão inimiga`}>
                {match.enemy.hand.slice(0, 7).map((hc) => (
                  <span
                    key={hc.uid}
                    className="w-2.5 h-3.5 rounded-[2px] bg-gradient-to-b from-[#2A3566] to-[#131831] border border-[#C89B3C]/65"
                  />
                ))}
              </div>
              <span className="font-mono-num text-[10px] text-slate-400">
                ({match.enemy.deck.length})
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="rounded-lg bg-[#080C1C]/90 border border-sky-500/40 px-2 py-1">
            <PowerCrystalsHud
              mana={match.enemy.mana}
              maxMana={match.enemy.maxMana}
              size="compact"
              align="end"
              showPowerLabel={false}
              testId="enemy-mana-counter"
              ariaLabel="Cristais de Poder do Oponente"
            />
          </div>

          <div
            data-anim-uid="enemy_hero"
            className={`relative ${shakingUid === 'enemy_hero' ? 'arena-hit-shake' : ''}`}
          >
            <HeroHpDrop
              hp={match.enemy.heroHp}
              isTargetable={validTargets.canHitHero}
              onClick={
                validTargets.canHitHero
                  ? () => handleExecutePlayerAttack({ type: 'hero' })
                  : undefined
              }
              testId="enemy-hero-target"
              label="Herói Inimigo"
            />
            {enemyHeroEvent && (
              <FloatingCombatBadge
                event={enemyHeroEvent}
                className="-bottom-3 left-1/2 -translate-x-1/2"
              />
            )}
          </div>
        </div>
      </header>

      {/* 2. FAIXA CAMPO INIMIGO: Até 4 cartas em miniatura */}
      <div
        data-testid="arena-band-enemy-board"
        className="flex-1 min-h-0 flex items-center justify-center py-1 relative z-10"
      >
        <BoardSynergyIndicator
          side="enemy"
          synergies={match.enemy.activeSynergies}
          activeTooltipKey={activeSynergyTooltip}
          onToggleTooltip={setActiveSynergyTooltip}
        />
        {match.enemy.board.length === 0 ? (
          <p className="text-[11px] text-slate-400/80 tracking-wide">Campo inimigo vazio</p>
        ) : (
          <div className="flex items-center justify-center gap-2 w-full">
            <AnimatePresence>
              {match.enemy.board.map((minion) => {
                const isTarget = validTargets.minionUids.includes(minion.uid);
                const effAtk = getEffectiveAttack(minion);
                const hasAtkBonus = getPassiveAtkBonus(minion) > 0;
                const unitEvent = latestUnitEvent(minion.uid);
                const isPassiveActive = passiveHighlight?.sourceUid === minion.uid;
                const motionState =
                  attackMotion?.attackerUid === minion.uid ? attackMotion : null;

                return (
                  <motion.div
                    key={minion.uid}
                    data-anim-uid={minion.uid}
                    layout
                    initial={{ opacity: 0, scale: 0.8, y: -12 }}
                    animate={{
                      opacity: 1,
                      scale: motionState
                        ? motionState.phase === 'windup'
                          ? 0.94
                          : motionState.phase === 'lunge'
                          ? 1.1
                          : 1
                        : isPassiveActive
                        ? 1.08
                        : isTarget
                        ? 1.04
                        : 1,
                      x: motionState ? motionState.dx : 0,
                      y: motionState ? motionState.dy : 0,
                    }}
                    exit={{ opacity: 0, scale: 0.55 }}
                    transition={{
                      duration: motionState
                        ? motionState.phase === 'windup'
                          ? 0.1
                          : motionState.phase === 'lunge'
                          ? 0.14
                          : 0.18
                        : 0.2,
                      ease: 'easeOut',
                    }}
                    style={motionState || isPassiveActive ? { zIndex: 35 } : undefined}
                    onClick={(e) => {
                      if (isTarget) {
                        e.stopPropagation();
                        handleExecutePlayerAttack({ type: 'minion', uid: minion.uid });
                      }
                    }}
                    onDoubleClick={() =>
                      setPreviewCard({
                        name: minion.name,
                        cost: minion.cost,
                        attack: effAtk,
                        hp: minion.hp,
                        taunt: minion.taunt,
                        shield: minion.shield,
                        charge: minion.charge,
                        primaryType: minion.primaryType,
                        passiveName: minion.passiveName,
                        passiveDesc: minion.passiveDesc,
                      })
                    }
                    onPointerDown={() =>
                      startLongPressPreview({
                        name: minion.name,
                        cost: minion.cost,
                        attack: effAtk,
                        hp: minion.hp,
                        taunt: minion.taunt,
                        shield: minion.shield,
                        charge: minion.charge,
                        primaryType: minion.primaryType,
                        passiveName: minion.passiveName,
                        passiveDesc: minion.passiveDesc,
                      })
                    }
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onPointerLeave={clearLongPress}
                    data-testid={`enemy-minion-${minion.uid}`}
                    data-shield={minion.shield ? 'true' : 'false'}
                    data-taunt={minion.taunt ? 'true' : 'false'}
                    data-charge={minion.charge ? 'true' : 'false'}
                    className={`relative w-[78px] min-[390px]:w-[82px] aspect-[3/3.9] rounded-xl bg-[#0B1024] border-2 flex flex-col overflow-visible transition-shadow ${
                      shakingUid === minion.uid ? 'arena-hit-shake' : ''
                    } ${
                      isPassiveActive
                        ? 'border-[#F6E2A5] ring-2 ring-amber-300/85 shadow-[0_0_20px_rgba(246,226,165,0.75)]'
                        : isTarget
                        ? 'border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.85)] cursor-pointer'
                        : minion.shield
                        ? 'border-[#F6E2A5] ring-2 ring-cyan-300/80 shadow-[0_0_16px_rgba(56,189,248,0.55),0_0_8px_rgba(246,226,165,0.45)]'
                        : minion.taunt
                        ? 'border-[#E5C16C] shadow-[0_0_12px_rgba(229,193,108,0.45)]'
                        : 'border-slate-600/80'
                    }`}
                  >
                    {isPassiveActive && passiveHighlight && (
                      <>
                        <div
                          aria-hidden="true"
                          className="arena-passive-aura pointer-events-none absolute -inset-1 z-10 rounded-[13px] border border-[#F6E2A5]/90"
                        />
                        <PassiveActivationBadge
                          badge={passiveHighlight.badge}
                          tone={passiveHighlight.tone}
                        />
                      </>
                    )}
                    {/* Golden/Cyan Divine Shield Sheen Overlay */}
                    {minion.shield && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-10 rounded-[10px] bg-gradient-to-br from-cyan-300/20 via-transparent to-amber-300/20 border border-cyan-200/45"
                      />
                    )}
                    <ArenaEvolutionOverlay stage={minion.stage} />

                    {/* Keyword Icons Top Right: Provocar + Investida */}
                    <div className="absolute -top-2 right-1 z-20 flex items-center gap-0.5">
                      {minion.charge && (
                        <span
                          title="Investida"
                          aria-label="Investida"
                          className="rounded-full bg-[#092116] border border-emerald-400/85 p-0.5 text-emerald-400 shadow"
                        >
                          <Zap className="w-2.5 h-2.5 fill-emerald-400" />
                        </span>
                      )}
                      {minion.taunt && (
                        <span
                          title="Provocar"
                          aria-label="Provocar"
                          className="rounded-full bg-[#1C1408] border border-[#F6E2A5] p-0.5 text-[#F6E2A5] shadow"
                        >
                          <Shield className="w-3 h-3 fill-[#C89B3C]/35" />
                        </span>
                      )}
                    </div>

                    {minion.shield && (
                      <span
                        title="Escudo ativo"
                        aria-label="Escudo ativo"
                        className="absolute -top-2 left-1 z-20 rounded-full bg-gradient-to-br from-amber-300 via-cyan-300 to-sky-500 p-0.5 text-[#061022] border border-white/80 shadow-[0_0_10px_rgba(56,189,248,0.8)]"
                      >
                        <ShieldCheck className="w-3 h-3" />
                      </span>
                    )}

                    <div className="flex-1 rounded-t-[9px] overflow-hidden relative">
                      <CardArtwork card={minion.card} priority />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>

                    <div className="px-2 pt-0.5 pb-2.5 bg-[#0D1328] rounded-b-[9px] text-center">
                      <p className="font-display text-[9.5px] leading-tight font-bold text-[#F6E2A5] truncate">
                        {minion.name}
                      </p>
                    </div>

                    {/* Attack & Life Medallions */}
                    <span
                      className={`absolute -bottom-2.5 -left-1.5 w-[22px] h-[22px] rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow ${
                        hasAtkBonus
                          ? 'border-emerald-300 text-emerald-100 ring-1 ring-emerald-400/80'
                          : 'border-[#FFF0C2] text-white'
                      }`}
                    >
                      {effAtk}
                    </span>
                    <span
                      className={`absolute -bottom-2.5 -right-1.5 w-[22px] h-[22px] rounded-full border border-[#F6E2A5] flex items-center justify-center font-mono-num text-[11px] font-extrabold text-white shadow ${
                        minion.hp < minion.maxHp ? 'bg-rose-700' : 'bg-red-600'
                      }`}
                    >
                      {minion.hp}
                    </span>

                    {unitEvent && <FloatingCombatBadge event={unitEvent} />}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* 3. FAIXA CENTRAL: Divisor Hextech + Indicador de Turno + ENCERRAR TURNO */}
      <div
        data-testid="arena-band-center"
        className="h-[42px] shrink-0 flex items-center justify-between gap-2 relative z-10 px-1"
      >
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-gradient-to-r from-transparent via-[#C89B3C]/55 to-transparent" />

        <div className="relative z-10 flex items-center gap-1.5 rounded-full bg-[#0C1226] border border-[#C89B3C]/45 px-2.5 py-1">
          <span
            className={`w-2 h-2 rounded-full ${
              isPlayerTurn ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-rose-400 animate-pulse'
            }`}
          />
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#F6E2A5]">
            {isPlayerTurn ? 'SEU TURNO' : 'TURNO INIMIGO'}
          </span>
          <span className="font-mono-num text-[10px] text-slate-400">T{match.turnNumber}</span>
        </div>

        <button
          type="button"
          data-testid="end-turn-button"
          disabled={!isPlayerTurn}
          onClick={(e) => {
            e.stopPropagation();
            handleEndTurn();
          }}
          className={`relative z-10 h-8 rounded-lg px-3 font-bold text-[11px] uppercase tracking-wider cursor-pointer transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
            isPlayerTurn && !hasActionsLeft
              ? 'bg-[#F6E2A5] text-[#070913] border border-[#FFF5D6] ring-2 ring-[#F6E2A5]/60 shadow-[0_0_18px_rgba(246,226,165,0.85)]'
              : 'bg-[#172142] hover:bg-[#22305C] text-[#F6E2A5] border border-[#C89B3C]/70'
          }`}
        >
          Encerrar Turno
        </button>
      </div>

      {/* 4. FAIXA CAMPO ALIADO: Até 4 cartas + dropzone 2º toque */}
      <div
        data-testid="arena-band-player-board"
        onClick={(e) => {
          if (selectedHandCard) {
            e.stopPropagation();
            handleBoardDropTap();
          }
        }}
        className={`flex-1 min-h-0 rounded-xl flex flex-col items-center justify-center py-1 transition-all relative z-10 ${
          canPlaySelectedHandCard
            ? 'bg-sky-500/12 border-2 border-dashed border-sky-400/80 shadow-[inset_0_0_24px_rgba(56,189,248,0.18)] cursor-pointer'
            : ''
        }`}
      >
        {canPlaySelectedHandCard && (
          <div className="pointer-events-none absolute top-1.5 inset-x-0 flex justify-center z-20">
            <span className="rounded-full bg-sky-500/20 border border-sky-300/70 px-3 py-0.5 text-[11px] font-bold text-sky-100 shadow">
              {selectedHandCard?.isCoin ? 'Toque no campo para ativar' : 'Toque no campo para baixar'}
            </span>
          </div>
        )}

        {match.player.board.length === 0 ? (
          <p className="pointer-events-none text-[11px] text-slate-400/85 text-center px-4">
            {canPlaySelectedHandCard ? '' : 'Seu campo está vazio'}
          </p>
        ) : (
          <div className="flex items-center justify-center gap-2 w-full">
            <AnimatePresence>
              {match.player.board.map((minion) => {
                const isReady = isPlayerTurn && !minion.sleeping && !minion.hasAttackedThisTurn;
                const effAtk = getEffectiveAttack(minion, {
                  board: match.player.board,
                  isAttacking: isReady,
                });
                const hasAtkBonus =
                  getPassiveAtkBonus(minion) +
                    getSynergyAtkBonus(minion, match.player.board, isReady) >
                  0;
                const isSelected = selectedAttackerUid === minion.uid;
                const unitEvent = latestUnitEvent(minion.uid);
                const isPassiveActive = passiveHighlight?.sourceUid === minion.uid;
                const motionState =
                  attackMotion?.attackerUid === minion.uid ? attackMotion : null;

                return (
                  <motion.div
                    key={minion.uid}
                    data-anim-uid={minion.uid}
                    layout
                    initial={{ opacity: 0, scale: 0.8, y: 14 }}
                    animate={{
                      opacity: minion.sleeping && !isPassiveActive ? 0.72 : 1,
                      scale: motionState
                        ? motionState.phase === 'windup'
                          ? 0.94
                          : motionState.phase === 'lunge'
                          ? 1.1
                          : 1
                        : isPassiveActive
                        ? 1.08
                        : isSelected
                        ? 1.07
                        : 1,
                      x: motionState ? motionState.dx : 0,
                      y: motionState ? motionState.dy : isSelected ? -4 : 0,
                    }}
                    exit={{ opacity: 0, scale: 0.55 }}
                    transition={{
                      duration: motionState
                        ? motionState.phase === 'windup'
                          ? 0.1
                          : motionState.phase === 'lunge'
                          ? 0.14
                          : 0.18
                        : 0.2,
                      ease: 'easeOut',
                    }}
                    style={motionState || isPassiveActive ? { zIndex: 35 } : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedHandCard) {
                        handleBoardDropTap();
                      } else {
                        handleSelectAttacker(minion);
                      }
                    }}
                    onDoubleClick={() =>
                      setPreviewCard({
                        name: minion.name,
                        cost: minion.cost,
                        attack: effAtk,
                        hp: minion.hp,
                        taunt: minion.taunt,
                        shield: minion.shield,
                        charge: minion.charge,
                        primaryType: minion.primaryType,
                        passiveName: minion.passiveName,
                        passiveDesc: minion.passiveDesc,
                      })
                    }
                    onPointerDown={() =>
                      startLongPressPreview({
                        name: minion.name,
                        cost: minion.cost,
                        attack: effAtk,
                        hp: minion.hp,
                        taunt: minion.taunt,
                        shield: minion.shield,
                        charge: minion.charge,
                        primaryType: minion.primaryType,
                        passiveName: minion.passiveName,
                        passiveDesc: minion.passiveDesc,
                      })
                    }
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onPointerLeave={clearLongPress}
                    data-testid={`player-minion-${minion.uid}`}
                    data-ready={isReady ? 'true' : 'false'}
                    data-shield={minion.shield ? 'true' : 'false'}
                    data-taunt={minion.taunt ? 'true' : 'false'}
                    data-charge={minion.charge ? 'true' : 'false'}
                    className={`relative w-[78px] min-[390px]:w-[82px] aspect-[3/3.9] rounded-xl bg-[#0B1024] border-2 flex flex-col overflow-visible transition-shadow ${
                      shakingUid === minion.uid ? 'arena-hit-shake' : ''
                    } ${
                      isPassiveActive
                        ? 'border-[#F6E2A5] ring-2 ring-amber-300/85 shadow-[0_0_20px_rgba(246,226,165,0.75)]'
                        : isSelected
                        ? 'border-amber-300 shadow-[0_0_18px_rgba(252,211,77,0.85)] cursor-pointer'
                        : minion.shield
                        ? 'border-[#F6E2A5] ring-2 ring-cyan-300/85 shadow-[0_0_16px_rgba(56,189,248,0.6),0_0_8px_rgba(246,226,165,0.45)] cursor-pointer'
                        : isReady
                        ? 'border-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.6)] cursor-pointer'
                        : minion.taunt
                        ? 'border-[#C89B3C]/80'
                        : 'border-slate-700/80'
                    }`}
                  >
                    {isPassiveActive && passiveHighlight && (
                      <>
                        <div
                          aria-hidden="true"
                          className="arena-passive-aura pointer-events-none absolute -inset-1 z-10 rounded-[13px] border border-[#F6E2A5]/90"
                        />
                        <PassiveActivationBadge
                          badge={passiveHighlight.badge}
                          tone={passiveHighlight.tone}
                        />
                      </>
                    )}
                    {/* Golden/Cyan Divine Shield Sheen Overlay */}
                    {minion.shield && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-10 rounded-[10px] bg-gradient-to-br from-cyan-300/20 via-transparent to-amber-300/20 border border-cyan-200/45"
                      />
                    )}
                    <ArenaEvolutionOverlay stage={minion.stage} />

                    {/* Zzz Summoning Sickness or Keyword Badges (Top Right) */}
                    {minion.sleeping ? (
                      <span
                        aria-label="Enjoo de invocação"
                        className="absolute -top-2 right-1 z-20 rounded bg-[#0E1428] border border-slate-500/70 px-1 font-mono-num text-[9px] font-bold text-sky-200"
                      >
                        Zzz
                      </span>
                    ) : (
                      <div className="absolute -top-2 right-1 z-20 flex items-center gap-0.5">
                        {minion.charge && (
                          <span
                            title="Investida"
                            aria-label="Investida"
                            className="rounded-full bg-[#092116] border border-emerald-400/85 p-0.5 text-emerald-400 shadow"
                          >
                            <Zap className="w-2.5 h-2.5 fill-emerald-400" />
                          </span>
                        )}
                        {minion.taunt && (
                          <span
                            title="Provocar"
                            aria-label="Provocar"
                            className="rounded-full bg-[#1C1408] border border-[#F6E2A5] p-0.5 text-[#F6E2A5] shadow"
                          >
                            <Shield className="w-3 h-3 fill-[#C89B3C]/35" />
                          </span>
                        )}
                      </div>
                    )}

                    {minion.shield && (
                      <span
                        title="Escudo ativo"
                        aria-label="Escudo ativo"
                        className="absolute -top-2 left-1 z-20 rounded-full bg-gradient-to-br from-amber-300 via-cyan-300 to-sky-500 p-0.5 text-[#061022] border border-white/80 shadow-[0_0_10px_rgba(56,189,248,0.8)]"
                      >
                        <ShieldCheck className="w-3 h-3" />
                      </span>
                    )}

                    <div className="flex-1 rounded-t-[9px] overflow-hidden relative">
                      <CardArtwork card={minion.card} priority />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>

                    <div className="px-2 pt-0.5 pb-2.5 bg-[#0D1328] rounded-b-[9px] text-center">
                      <p className="font-display text-[9.5px] leading-tight font-bold text-[#F6E2A5] truncate">
                        {minion.name}
                      </p>
                    </div>

                    {/* Attack & Life Medallions */}
                    <span
                      className={`absolute -bottom-2.5 -left-1.5 w-[22px] h-[22px] rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow ${
                        hasAtkBonus
                          ? 'border-emerald-300 text-emerald-100 ring-1 ring-emerald-400/80'
                          : 'border-[#FFF0C2] text-white'
                      }`}
                    >
                      {effAtk}
                    </span>
                    <span
                      className={`absolute -bottom-2.5 -right-1.5 w-[22px] h-[22px] rounded-full border border-[#F6E2A5] flex items-center justify-center font-mono-num text-[11px] font-extrabold text-white shadow ${
                        minion.hp < minion.maxHp ? 'bg-rose-700' : 'bg-red-600'
                      }`}
                    >
                      {minion.hp}
                    </span>

                    {unitEvent && <FloatingCombatBadge event={unitEvent} />}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* 5. FAIXA BASE: Seu HP (20), Barra de Poder em Cristais Azuis e Mão em Leque */}
      <footer
        data-testid="arena-band-player"
        className="min-h-[184px] shrink-0 flex flex-col justify-end gap-1 pt-1 relative z-10 overflow-visible"
      >
        {/* Player HP + Active Synergy + Power Crystals + Compact Deck Counter Row (above card rail) */}
        <div className="flex items-start justify-between gap-2 px-1 shrink-0 overflow-visible">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            {/* Coluna esquerda: gota de Vida + delta em fluxo normal */}
            <div className="shrink-0 flex flex-col items-center gap-1">
              <div
                data-anim-uid="player_hero"
                className={`relative shrink-0 ${
                  shakingUid === 'player_hero' ? 'arena-hit-shake' : ''
                }`}
              >
                <HeroHpDrop
                  hp={match.player.heroHp}
                  testId="player-hero-hp"
                  label="Seu Herói"
                />
              </div>
              {playerHeroEvent && (
                <div className="pointer-events-none tabular-nums">
                  <FloatingCombatBadge event={playerHeroEvent} inline className="" />
                </div>
              )}
            </div>

            {/* Coluna direita: badge de sinergia ativo + linha de Poder */}
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <BoardSynergyIndicator
                side="player"
                synergies={match.player.activeSynergies}
                activeTooltipKey={activeSynergyTooltip}
                onToggleTooltip={setActiveSynergyTooltip}
                className="flex items-center gap-1 flex-wrap max-w-full min-w-0 relative z-20"
              />
              <PowerCrystalsHud
                mana={match.player.mana}
                maxMana={match.player.maxMana}
                testId="player-mana-counter"
                ariaLabel="Cristais de Poder"
              />
            </div>
          </div>

          <div className="shrink-0 pt-0.5">
            <DeckCountBadge count={match.player.deck.length} />
          </div>
        </div>

        {/* Hand Fan (internal badges, no bleed/clipping, 2-tap play preserved) */}
        <div
          data-testid="player-hand-fan"
          className="min-h-[134px] w-full flex items-end justify-center relative pt-5 pb-2 px-2.5 overflow-visible"
        >
          {match.player.hand.map((hc, idx) => {
            const len = match.player.hand.length;
            const playable =
              isPlayerTurn &&
              match.player.mana >= hc.cost &&
              (hc.isCoin || match.player.board.length < MAX_BOARD_SIZE);
            const isSelected = selectedHandUid === hc.uid;
            const isHovered = hoveredHandUid === hc.uid;
            const isElevated = isSelected || isHovered;
            const tiltDeg = (idx - (len - 1) / 2) * (len >= 6 ? 1.8 : len >= 4 ? 2.4 : 3);
            const spacingClass =
              len >= 7
                ? '-mx-2 min-[390px]:-mx-1.5'
                : len === 6
                ? '-mx-1.5 min-[390px]:-mx-1'
                : len === 5
                ? '-mx-0.5 min-[390px]:mx-0'
                : 'mx-0.5 min-[390px]:mx-1';

            return (
              <div
                key={hc.uid}
                style={{
                  transform: isElevated
                    ? 'translateY(-14px) scale(1.08)'
                    : `rotate(${tiltDeg}deg)`,
                  touchAction: 'none',
                  zIndex: isSelected ? 45 : isHovered ? 40 : 10 + idx,
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoveredHandUid(hc.uid);
                }}
                onPointerDown={(e) => {
                  dragHandRef.current = { uid: hc.uid, startY: e.clientY };
                }}
                onPointerMove={(e) => {
                  if (dragHandRef.current?.uid === hc.uid) {
                    const dy = e.clientY - dragHandRef.current.startY;
                    if (dy < -48 && playable) {
                      dragHandRef.current = null;
                      tryPlayHandCard(hc);
                    }
                  }
                }}
                onPointerUp={() => {
                  dragHandRef.current = null;
                }}
                onPointerCancel={() => {
                  dragHandRef.current = null;
                }}
                onPointerLeave={() => {
                  setHoveredHandUid((curr) => (curr === hc.uid ? null : curr));
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isCoinTossing) return;
                  setSelectedAttackerUid(null);
                  setSelectedHandUid((curr) => (curr === hc.uid ? null : hc.uid));
                }}
                data-testid={`hand-card-${hc.uid}`}
                data-playable={playable ? 'true' : 'false'}
                className={`relative w-[62px] min-[390px]:w-[66px] h-[106px] rounded-xl bg-[#0B1024] border-2 flex flex-col overflow-hidden cursor-pointer transition-[transform,box-shadow,border-color,opacity] duration-150 ease-out shrink-0 ${spacingClass} ${
                  isSelected
                    ? 'border-[#F6E2A5] shadow-[0_10px_24px_rgba(0,0,0,0.75),0_0_18px_rgba(246,226,165,0.85)]'
                    : isHovered
                    ? 'border-[#E5C16C]/90 shadow-[0_8px_20px_rgba(0,0,0,0.7),0_0_14px_rgba(229,193,108,0.5)]'
                    : playable
                    ? 'border-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.58)]'
                    : 'border-slate-700/85 opacity-75'
                }`}
              >
                {/* Internal Top HUD: Cost Crystal (Left) + Status Icons (Right) */}
                <div className="pointer-events-none absolute inset-x-[3px] top-[3px] z-20 flex items-center justify-between gap-0.5">
                  <span
                    aria-label={`Custo ${hc.cost}`}
                    className="w-[18px] h-[18px] rounded-[4px] bg-gradient-to-b from-sky-400 to-blue-800 border border-sky-200/95 flex items-center justify-center font-mono-num text-[10px] font-extrabold text-white leading-none shadow-sm shrink-0"
                  >
                    {hc.cost}
                  </span>

                  <div className="flex items-center gap-[2px]">
                    {hc.charge && (
                      <span
                        title="Investida"
                        aria-label="Investida"
                        className="w-[15px] h-[15px] rounded-full bg-[#092116]/95 border border-emerald-400/90 flex items-center justify-center text-emerald-400 shadow-sm"
                      >
                        <Zap className="w-2.5 h-2.5 fill-emerald-400" />
                      </span>
                    )}
                    {hc.shield && (
                      <span
                        title="Escudo"
                        aria-label="Escudo"
                        className="w-[15px] h-[15px] rounded-full bg-gradient-to-br from-amber-300 to-sky-400 border border-white/85 flex items-center justify-center text-[#061022] shadow-sm"
                      >
                        <ShieldCheck className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {hc.taunt && (
                      <span
                        title="Provocar"
                        aria-label="Provocar"
                        className="w-[15px] h-[15px] rounded-full bg-[#1C1408]/95 border border-[#F6E2A5] flex items-center justify-center text-[#F6E2A5] shadow-sm"
                      >
                        <Shield className="w-2.5 h-2.5 fill-[#C89B3C]/35" />
                      </span>
                    )}
                  </div>
                </div>

                {hc.isCoin ? (
                  <div className="flex-1 flex flex-col items-center justify-center pt-4 px-1 pb-1 bg-gradient-to-b from-sky-950/85 to-[#080B18] text-center">
                    <Sparkles className="w-5 h-5 text-sky-300 mb-1" />
                    <p className="font-display text-[9px] font-bold text-[#F6E2A5] leading-tight">
                      Cristal
                    </p>
                    <p className="font-mono-num text-[9px] font-bold text-sky-300 mt-0.5">
                      +1 Poder
                    </p>
                  </div>
                ) : (
                  <>
                    <ArenaEvolutionOverlay stage={hc.stage} />
                    {/* Artwork */}
                    <div className="flex-1 min-h-0 overflow-hidden relative">
                      {hc.card && <CardArtwork card={hc.card} priority />}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080C1B] via-transparent to-black/25" />
                    </div>

                    {/* Unobstructed Name Strip */}
                    <div className="px-1 pt-[2px] pb-[2px] bg-[#0D1328] text-center relative z-10 shrink-0 border-t border-white/10">
                      <p className="font-display text-[8.5px] leading-[11px] font-bold text-[#F6E2A5] truncate">
                        {hc.name}
                      </p>
                      {hc.stage >= 2 && (
                        <div className="flex justify-center mt-[1px]">
                          <EvolutionLevelPips stage={hc.stage} size="xs" />
                        </div>
                      )}
                    </div>

                    {/* Internal Bottom Stat Badges (ATK / HP) */}
                    <div className="px-[3px] pb-[3px] pt-[1px] bg-[#0A0F20] flex items-center justify-between relative z-10 shrink-0">
                      <span
                        aria-label={`Ataque ${hc.attack}`}
                        className="min-w-[18px] h-[16px] px-1 rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border border-[#FFF0C2] flex items-center justify-center font-mono-num text-[9.5px] font-extrabold text-white leading-none shadow-sm"
                      >
                        {hc.attack}
                      </span>
                      <span
                        aria-label={`Vida ${hc.hp}`}
                        className="min-w-[18px] h-[16px] px-1 rounded-full bg-red-600 border border-[#F6E2A5] flex items-center justify-center font-mono-num text-[9.5px] font-extrabold text-white leading-none shadow-sm"
                      >
                        {hc.hp}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </footer>

      {/* Active Combat & Passive FX Layer (GPU transform/opacity only) */}
      <AnimatePresence>
        {activeProjectile && <ArenaProjectileOverlay projectile={activeProjectile} />}
      </AnimatePresence>
      {activeImpacts.map((imp) => (
        <ArenaImpactOverlay key={imp.id} impact={imp} />
      ))}

      {/* 1º Toque na Mão -> Preview Flutuante Compacto acima da mão */}
      <AnimatePresence>
        {selectedHandCard && !previewCard && !isCoinTossing && (
          <motion.div
            key={selectedHandCard.uid}
            data-testid="hand-card-preview"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-3 bottom-[190px] z-30 rounded-2xl bg-[#0C1226]/95 border border-[#C89B3C]/80 p-3 shadow-[0_14px_32px_rgba(0,0,0,0.9)] backdrop-blur-sm space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-md bg-gradient-to-b from-sky-400 to-blue-800 border border-sky-200 flex items-center justify-center font-mono-num text-xs font-extrabold text-white shrink-0">
                  {selectedHandCard.cost}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#F6E2A5] truncate">
                    {selectedHandCard.name}
                  </p>
                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                    <ElementCrest type={selectedHandCard.primaryType} />
                    {selectedHandCard.taunt && (
                      <span className="rounded bg-[#1D1508] border border-[#F6E2A5]/60 px-1.5 py-0.5 text-[9px] font-bold text-[#F6E2A5]">
                        Provocar
                      </span>
                    )}
                    {selectedHandCard.shield && (
                      <span className="rounded bg-cyan-950/80 border border-cyan-300/70 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                        Escudo
                      </span>
                    )}
                    {selectedHandCard.charge && (
                      <span className="rounded bg-emerald-950/80 border border-emerald-400/70 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                        Investida
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!selectedHandCard.isCoin && (
                  <div className="flex items-center gap-1 font-mono-num text-xs font-extrabold">
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-950/90 border border-[#E5C16C]/70 px-1.5 py-0.5 text-[#FDE68A]">
                      <Sword className="w-3 h-3" />
                      {selectedHandCard.attack}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-rose-950/90 border border-rose-400/70 px-1.5 py-0.5 text-rose-200">
                      ♥ {selectedHandCard.hp}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  aria-label="Fechar preview da mão"
                  onClick={() => setSelectedHandUid(null)}
                  className="w-6 h-6 rounded-full bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-[#080C1B] border border-slate-800 px-2.5 py-1.5">
              <p className="text-[11px] leading-snug text-slate-200">
                <span className="font-bold text-[#E5C16C]">{selectedHandCard.passiveName}: </span>
                {selectedHandCard.passiveDesc}
              </p>
            </div>

            <p
              className={`text-[10px] font-semibold text-center ${
                canPlaySelectedHandCard ? 'text-sky-300' : 'text-amber-300/90'
              }`}
            >
              {canPlaySelectedHandCard
                ? selectedHandCard.isCoin
                  ? '2º toque no campo aliado para usar (+1 Poder)'
                  : '2º toque no campo aliado para baixar esta carta'
                : !isPlayerTurn
                ? 'Aguarde seu turno para jogar'
                : !selectedHandCard.isCoin && match.player.board.length >= MAX_BOARD_SIZE
                ? 'Campo cheio (máximo de 4 cartas em mesa)'
                : `Poder insuficiente (precisa de ${selectedHandCard.cost} Poder)`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Coin Toss Overlay (Cara ou Coroa Hextech no início da partida — travado até confirmação) */}
      <AnimatePresence>
        {isCoinTossing && (
          <motion.div
            data-testid="coin-toss-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Sorteio de Cara ou Coroa"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="fixed inset-0 z-50 bg-[#050814]/88 backdrop-blur-xs flex items-center justify-center p-6"
          >
            <div className="flex flex-col items-center text-center gap-4 max-w-xs w-full rounded-2xl bg-[#0B1024]/95 border border-[#C89B3C]/65 px-5 py-6 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
              <motion.div
                key={coinTossPhase}
                initial={{ rotateY: 0, scale: 0.85 }}
                animate={
                  coinTossPhase === 'flipping'
                    ? { rotateY: [0, 540, 1080], scale: [0.9, 1.15, 1] }
                    : { rotateY: 0, scale: 1 }
                }
                transition={{ duration: coinTossPhase === 'flipping' ? 0.8 : 0.25, ease: 'easeOut' }}
                className={`w-24 h-24 rounded-full border-4 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(200,155,60,0.6)] ${
                  coinTossPhase === 'flipping' || match.firstSide === 'player'
                    ? 'bg-gradient-to-b from-[#F6E2A5] via-[#C89B3C] to-[#785313] border-[#FFF5D6] text-[#070913]'
                    : 'bg-gradient-to-b from-rose-500 via-rose-700 to-rose-950 border-rose-200 text-white'
                }`}
              >
                <Coins className="w-8 h-8" />
                <span className="font-display text-[11px] font-extrabold uppercase tracking-wider mt-0.5">
                  {coinTossPhase === 'flipping'
                    ? 'Sorteio'
                    : match.firstSide === 'player'
                    ? 'Cara'
                    : 'Coroa'}
                </span>
              </motion.div>

              <div className="space-y-1.5">
                <p className="font-display text-lg font-bold text-[#F6E2A5]">
                  {coinTossPhase === 'flipping'
                    ? 'Cara ou Coroa Hextech...'
                    : match.firstSide === 'player'
                    ? 'Você começa em 1º!'
                    : 'Inimigo começa em 1º!'}
                </p>
                <p className="text-xs text-slate-200 leading-snug">
                  {coinTossPhase === 'flipping'
                    ? 'Decidindo a ordem de turno (50/50)'
                    : match.firstSide === 'player'
                    ? '3 cartas iniciais · 1/1 Poder'
                    : 'Você recebeu 4 cartas + Cristal Hextech (+1 Poder)'}
                </p>
              </div>

              <button
                type="button"
                data-testid="coin-toss-confirm-button"
                disabled={coinTossPhase === 'flipping'}
                onClick={(e) => {
                  e.stopPropagation();
                  confirmCoinToss();
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#C89B3C] hover:bg-[#DFB24D] active:scale-[0.98] text-[#070913] font-display font-bold text-sm uppercase tracking-wider transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-200 shadow-[0_6px_18px_rgba(200,155,60,0.35)]"
              >
                {coinTossPhase === 'flipping' ? 'Sorteando...' : 'Começar'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Passive Preview Popover (Board minion Long-press / Double-tap) */}
      <AnimatePresence>
        {previewCard && (
          <motion.div
            data-testid="card-passive-preview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewCard(null)}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ scale: 0.92, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-2xl bg-[#0C1226]/95 border border-[#C89B3C]/70 p-4 space-y-2.5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#F6E2A5]">
                    {previewCard.name}
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <ElementCrest type={previewCard.primaryType} />
                    {previewCard.taunt && (
                      <span className="rounded bg-[#1D1508] border border-[#F6E2A5]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#F6E2A5]">
                        Provocar
                      </span>
                    )}
                    {previewCard.shield && (
                      <span className="rounded bg-cyan-950/80 border border-cyan-300/70 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        Escudo
                      </span>
                    )}
                    {previewCard.charge && (
                      <span className="rounded bg-emerald-950/80 border border-emerald-400/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Investida
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Fechar preview"
                  onClick={() => setPreviewCard(null)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!previewCard.isCoin && (
                <div className="flex items-center gap-3 font-mono-num text-xs text-slate-200">
                  <span className="text-sky-300 font-bold">Poder {previewCard.cost}</span>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                    <Sword className="w-3.5 h-3.5" /> {previewCard.attack}
                  </span>
                  <span className="text-rose-300 font-bold">HP {previewCard.hp}</span>
                </div>
              )}

              <div className="rounded-xl bg-[#101730] border border-[#C89B3C]/35 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C16C]">
                  Passiva · {previewCard.passiveName}
                </p>
                <p className="text-xs text-slate-200 mt-1 leading-snug">
                  {previewCard.passiveDesc}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Victory / Defeat Outcome Modal */}
      {outcome && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resultado da Batalha"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0D1226] border-2 border-[#C89B3C]/80 p-5 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#161E3D] border border-[#C89B3C] flex items-center justify-center">
              {outcome.won ? (
                <Trophy className="w-6 h-6 text-[#F6E2A5]" />
              ) : (
                <Skull className="w-6 h-6 text-rose-400" />
              )}
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-[#F6E2A5]">
                {outcome.won ? 'Vitória na Arena!' : 'Derrota na Arena'}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {selectedPreset.name} · {outcome.turns} turnos
              </p>
            </div>

            {outcome.unlockedCreatorSerial && (
              <div className="rounded-lg bg-[#1D1508] border border-[#F6E2A5] p-3 text-left space-y-1">
                <p className="text-xs font-bold text-[#F6E2A5] flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  EDIÇÃO DO CRIADOR • T1 DESBLOQUEADA!
                </p>
                <p className="text-xs text-slate-200">
                  Promo Mítica #
                  {String(outcome.unlockedCreatorSerial).padStart(3, '0')} adicionada à coleção!
                </p>
              </div>
            )}

            {outcome.won && outcome.isTrainingReplay && (
              <div className="rounded-lg bg-emerald-950/50 border border-emerald-500/45 p-2.5 text-xs text-emerald-200 flex items-center justify-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Recompensa já resgatada — Modo Treino</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 font-mono-num">
              <div className="rounded-lg bg-[#080B18] border border-slate-800 p-2.5">
                <p className="text-[10px] text-slate-400">Moedas</p>
                <p className="text-base font-bold text-[#E5C16C]">+{outcome.rewardCoins}</p>
              </div>
              <div className="rounded-lg bg-[#080B18] border border-slate-800 p-2.5">
                <p className="text-[10px] text-slate-400">XP</p>
                <p className="text-base font-bold text-sky-300">+{outcome.rewardXp}</p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full min-h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {shareCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{shareCopied ? 'Resumo Copiado!' : 'Compartilhar no Zap'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startBattle(selectedPreset)}
                  className="min-h-[40px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-xs cursor-pointer"
                >
                  Jogar Novamente
                </button>
                <button
                  type="button"
                  onClick={exitBattle}
                  className="min-h-[40px] rounded-lg bg-[#161D3A] hover:bg-[#222D56] text-slate-200 font-semibold text-xs border border-slate-700 cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
