import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Castle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coins,
  Crown,
  Heart,
  HelpCircle,
  Layers,
  Loader2,
  PackageOpen,
  Pencil,
  Shield,
  ShieldCheck,
  Shuffle,
  Skull,
  Smile,
  Sparkles,
  Sword,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import { CREATOR_CARD_ID, OPPONENT_PRESETS } from '../game/cards';
import {
  MAX_DECK_SIZE,
  isDeckBattleReady,
  resolveActiveDeck,
  sanitizeAccessoryId,
  type SavedDeck,
} from '../game/decks';
import { ELEMENT_META } from '../game/elements';
import {
  hasSeenBattleTutorial,
  markBattleTutorialSeen,
} from '../game/battleTutorial';
import { getDeckReadinessGuidance } from '../game/onboarding';
import {
  MAX_BOARD_SIZE,
  canPlayHandCard,
  chooseNextAiAction,
  createArenaMatch,
  createTowerFloorMatch,
  endTurn,
  executeAttack,
  getCardBaseCompactStats,
  getEffectiveAttack,
  getPassiveAtkBonus,
  getSynergyAtkBonus,
  getValidAttackTargets,
  hasAvailableAction,
  isHandCardAccessory,
  playHandCard,
  type AttackTarget,
  type BoardMinion,
  type DeckCardEntry,
  type HandCard,
  type ArenaEndReason,
  type ArenaEvent,
  type ArenaMatchState,
} from '../game/arenaEngine';
import {
  PASSIVE_ANIM_TIMINGS,
  buildPassiveAnimationSteps,
  computeProjectileArc,
  getEffectivePassiveTimings,
  type PassiveAnimationStep,
  type PassiveEffectType,
  type Point2D,
  type ProjectileArcGeometry,
} from '../game/passiveAnimation';
import type {
  BattleMode,
  CardDefinition,
  ElementType,
  EvolutionStage,
  OpponentPreset,
  PlayerProfile,
  UserCardState,
} from '../game/types';
import {
  PVP_EMOTES,
  PVP_EMOTE_COOLDOWN_MS,
  PVP_EMOTE_DISPLAY_MS,
  PVP_MAX_CONSECUTIVE_TIMEOUTS,
  PVP_TURN_DURATION_SECONDS,
  buildPvpDeckSnapshot,
  canSendPvpEmote,
  clearActivePvpRoomCode,
  createPvpRematchRoom,
  fetchPvpActions,
  fetchPvpRoom,
  finishPvpRoom,
  getPvpEmoteById,
  loadActivePvpRoomCode,
  reconstructPvpMatchState,
  reducePvpRematchState,
  saveActivePvpRoomCode,
  sendPvpAction,
  sendPvpEmote,
  sendPvpRematchDeclined,
  sendPvpRematchRequest,
  sendPvpRematchStart,
  subscribeToPvpRoom,
  unsubscribeFromPvpRoom,
  type PvpActionPayload,
  type PvpActionRow,
  type PvpEmoteDefinition,
  type PvpEmoteId,
  type PvpRematchStatus,
  type PvpRoomRow,
} from '../services/pvp';
import { isSupabaseConfigured } from '../services/supabase';
import {
  fetchPveStageClearsSummary,
  formatPveClearCountLabel,
  formatPveRoundsCompact,
  formatPveRoundsLabel,
  mergeLocalPveStageClear,
  normalizePveRounds,
  type PveStageClearSummary,
} from '../services/pveClears';
import { getEffectiveCardSerialNumber, waitForPendingSupabaseSync } from '../services/repository';
import {
  hasClaimableMission,
  type MissionType,
  type ShopAndMissionsState,
} from '../game/shopMissions';
import { PvpHubPanel, PvpPlayerSummaryCard } from './PvpHubPanel';
import { PveMissionsWidget } from './PveMissionsWidget';
import { ArenaSeasonCard } from './ArenaSeasonCard';
import { PveStageClearsPanel } from './PveStageClearsBar';
import { DraftModeCard } from './DraftModeCard';
import { DraftSelectionView } from './DraftSelectionView';
import { TowerBuffModal } from './TowerBuffModal';
import { TowerModeCard } from './TowerModeCard';
import { WeeklyMutatorCard } from './WeeklyMutatorCard';
import {
  createDraftSession,
  isDraftComplete,
  isDraftStageId,
  pickDraftCard,
  toDraftDeckEntries,
  type DraftSessionState,
} from '../game/draftMode';
import {
  advanceTowerRunWithBuff,
  clearActiveTowerRun,
  completeTowerFloorVictory,
  countActiveTowerBuffs,
  createTowerRun,
  formatStackedTowerBuffLabel,
  isTowerStageId,
  loadActiveTowerRun,
  loadLocalTowerBestFloor,
  saveActiveTowerRun,
  saveLocalTowerBestFloor,
  summarizeActiveTowerBuffs,
  type TowerBuff,
  type TowerEnemyScaling,
  type TowerRunState,
} from '../game/towerMode';
import {
  fetchTowerRanking,
  recordTowerFloor,
  type TowerRankingEntry,
} from '../services/tower';
import {
  getWeeklyMutatorById,
  getWeeklyMutatorChallenge,
  getWeeklyMutatorWeekInfo,
  isWeeklyMutatorStageId,
  loadLocalWeeklyMutatorRecord,
  saveLocalWeeklyMutatorRecord,
  type WeeklyMutatorId,
  type WeeklyMutatorLocalRecord,
} from '../game/weeklyMutator';
import { BattleTutorialModal } from './BattleTutorialModal';
import { CardArtwork } from './CardArtwork';
import { ElementCrest, ElementIcon } from './ElementBadge';
import { EvolutionLevelPips } from './AmigoCard';
import { CardCornerOrnaments } from './CardCornerOrnaments';
import { HeroHpGem } from './HeroHpGem';
import {
  ArenaCenterRail,
  ArenaChamferPlate,
  ArenaFieldCorners,
  ArenaHorizontalFillet,
  type ArenaPlateSurface,
  type ArenaPlateTone,
} from './ArenaHudPrimitives';
import {
  ACCESSORY_OVERLAY_DURATION_MS,
  ACCESSORY_OVERLAY_REDUCED_MS,
  AccessoryActivationOverlay,
  type AccessoryActivationData,
} from './AccessoryActivationOverlay';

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
      {/* Level 2+: Compact corner ornaments */}
      <CardCornerOrnaments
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
  profile?: Pick<PlayerProfile, 'id' | 'displayName' | 'avatarUrl' | 'level' | 'winsPvp' | 'bestTowerFloor' | 'isTestAccount'>;
  isSupabaseSignedIn?: boolean;
  initialPvpRoomCode?: string | null;
  onClearPvpRoomInvite?: () => void;
  onSelectActiveDeck: (deckId: string) => void;
  onEditActiveDeck: (deckId: string) => void;
  onGoToPacks: () => void;
  onBattleActiveChange?: (active: boolean) => void;
  shopState?: ShopAndMissionsState | null;
  missionsLoading?: boolean;
  missionBusyAction?: string | null;
  missionFeedback?: { type: 'success' | 'error'; message: string } | null;
  onClaimMission?: (missionType: MissionType) => Promise<void>;
  onRefreshMissions?: () => void;
  onFinishBattle: (params: {
    mode: BattleMode;
    opponentId: string;
    won: boolean;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
  }) => Promise<{
    unlockedCreatorSerial?: number;
    unlockedCreatorCard?: boolean;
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
  baseAttack?: number;
  baseHp?: number;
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
  event: ArenaEvent;
  className?: string;
  inline?: boolean;
  variant?: 'default' | 'chamfer';
}> = ({
  event,
  className = '-top-4 left-1/2 -translate-x-1/2',
  inline = false,
  variant = 'default',
}) => {
  if (variant === 'chamfer') {
    const plateTone: ArenaPlateTone =
      event.tone === 'damage'
        ? 'rose'
        : event.tone === 'shield'
        ? 'cyan'
        : event.tone === 'heal'
        ? 'emerald'
        : 'gold';
    const plateSurface: ArenaPlateSurface =
      event.tone === 'damage'
        ? 'rose'
        : event.tone === 'shield'
        ? 'cyan'
        : event.tone === 'heal'
        ? 'emerald'
        : 'deep';
    const textTone =
      event.tone === 'damage'
        ? 'text-rose-100'
        : event.tone === 'shield'
        ? 'text-cyan-100'
        : event.tone === 'heal'
        ? 'text-emerald-100'
        : 'text-[#FDE68A]';

    return (
      <motion.span
        key={event.id}
        data-testid="floating-combat-event"
        initial={{ opacity: 0, y: 4, scale: 0.85 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className={`pointer-events-none ${
          inline ? 'relative inline-block' : 'absolute'
        } z-30 ${className}`}
      >
        <ArenaChamferPlate
          shape="sm"
          tone={plateTone}
          surface={plateSurface}
          shadow={false}
          innerClassName="px-1.5 py-[2px] flex items-center justify-center"
        >
          <span
            className={`whitespace-nowrap font-mono-num text-[9.5px] leading-none font-extrabold ${textTone}`}
          >
            {event.text}
          </span>
        </ArenaChamferPlate>
      </motion.span>
    );
  }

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

interface ProjectileVisual {
  id: number;
  arc: ProjectileArcGeometry;
  effectType: PassiveEffectType;
  travelMs: number;
}

interface SelfChannelVisual {
  id: number;
  point: Point2D;
  effectType: PassiveEffectType;
}

interface ImpactVisual {
  id: number;
  targetUid: string;
  point: Point2D;
  tone: ArenaEvent['tone'];
  effectType?: PassiveEffectType;
  shieldBroken?: boolean;
  killed?: boolean;
}

interface PassivePopupVisual {
  id: number;
  point: Point2D;
  text: string;
  tone: ArenaEvent['tone'];
  effectType: PassiveEffectType;
}

interface PassiveHighlight {
  sourceUid: string;
  pillLabel: string;
  effectType: PassiveEffectType;
  phase: 'activation' | 'travel' | 'impact';
}

interface AttackMotion {
  attackerUid: string;
  phase: 'windup' | 'lunge' | 'recover';
  dx: number;
  dy: number;
}

interface PassiveEffectStyle {
  coreHex: string;
  primaryHex: string;
  secondaryHex: string;
  trailHex: string;
  cardHighlightClass: string;
  auraStyle: React.CSSProperties;
  pillClass: string;
}

const PASSIVE_EFFECT_STYLES: Record<PassiveEffectType, PassiveEffectStyle> = {
  damage: {
    coreHex: '#FFF7ED',
    primaryHex: '#F97316',
    secondaryHex: '#FB7185',
    trailHex: '#FB923C',
    cardHighlightClass:
      'border-orange-400 ring-2 ring-rose-500/90 shadow-[0_0_24px_rgba(249,115,22,0.85),0_0_12px_rgba(244,63,94,0.75)]',
    auraStyle: {
      borderColor: '#FB923C',
      boxShadow:
        '0 0 18px rgba(249,115,22,0.78), inset 0 0 12px rgba(244,63,94,0.34)',
    },
    pillClass:
      'bg-gradient-to-r from-rose-950/95 to-orange-950/95 border-orange-400 text-orange-100 shadow-[0_0_12px_rgba(249,115,22,0.72)]',
  },
  heal: {
    coreHex: '#ECFDF5',
    primaryHex: '#34D399',
    secondaryHex: '#FDE68A',
    trailHex: '#6EE7B7',
    cardHighlightClass:
      'border-emerald-300 ring-2 ring-amber-300/80 shadow-[0_0_24px_rgba(52,211,153,0.85),0_0_12px_rgba(253,230,138,0.65)]',
    auraStyle: {
      borderColor: '#6EE7B7',
      boxShadow:
        '0 0 18px rgba(52,211,153,0.8), inset 0 0 12px rgba(253,230,138,0.3)',
    },
    pillClass:
      'bg-gradient-to-r from-emerald-950/95 to-teal-950/95 border-emerald-300 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.68)]',
  },
  buff_atk: {
    coreHex: '#FFFBEB',
    primaryHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    trailHex: '#FBBF24',
    cardHighlightClass:
      'border-[#FDE68A] ring-2 ring-amber-400/90 shadow-[0_0_24px_rgba(245,158,11,0.85),0_0_12px_rgba(253,230,138,0.7)]',
    auraStyle: {
      borderColor: '#FDE68A',
      boxShadow:
        '0 0 18px rgba(245,158,11,0.8), inset 0 0 12px rgba(253,230,138,0.35)',
    },
    pillClass:
      'bg-gradient-to-r from-[#261704]/95 to-[#3A2206]/95 border-[#FDE68A] text-[#FEF3C7] shadow-[0_0_12px_rgba(245,158,11,0.72)]',
  },
  shield: {
    coreHex: '#F0F9FF',
    primaryHex: '#38BDF8',
    secondaryHex: '#67E8F9',
    trailHex: '#7DD3FC',
    cardHighlightClass:
      'border-cyan-300 ring-2 ring-sky-400/90 shadow-[0_0_24px_rgba(56,189,248,0.88),0_0_12px_rgba(103,232,249,0.7)]',
    auraStyle: {
      borderColor: '#67E8F9',
      boxShadow:
        '0 0 18px rgba(56,189,248,0.82), inset 0 0 12px rgba(103,232,249,0.35)',
    },
    pillClass:
      'bg-gradient-to-r from-sky-950/95 to-cyan-950/95 border-cyan-300 text-cyan-100 shadow-[0_0_12px_rgba(56,189,248,0.74)]',
  },
};

function measureUnitCenter(container: HTMLElement | null, uid: string): Point2D | null {
  if (!container) return null;
  const el = container.querySelector<HTMLElement>(`[data-anim-uid="${uid}"]`);
  if (!el) return null;
  const cRect = container.getBoundingClientRect();
  const eRect = el.getBoundingClientRect();
  if (eRect.width === 0 && eRect.height === 0) return null;
  return {
    x: eRect.left - cRect.left + eRect.width / 2,
    y: eRect.top - cRect.top + eRect.height / 2,
  };
}

function snapshotUnitCenters(container: HTMLElement | null): Map<string, Point2D> {
  const map = new Map<string, Point2D>();
  if (!container) return map;
  const cRect = container.getBoundingClientRect();
  const nodes = container.querySelectorAll<HTMLElement>('[data-anim-uid]');
  nodes.forEach((el) => {
    const uid = el.dataset.animUid;
    if (!uid) return;
    const eRect = el.getBoundingClientRect();
    if (eRect.width === 0 && eRect.height === 0) return;
    map.set(uid, {
      x: eRect.left - cRect.left + eRect.width / 2,
      y: eRect.top - cRect.top + eRect.height / 2,
    });
  });
  return map;
}

function clampPopupPoint(container: HTMLElement | null, point: Point2D): Point2D {
  if (!container) return point;
  const rect = container.getBoundingClientRect();
  const padX = 48;
  const padY = 28;
  return {
    x: Math.max(padX, Math.min(Math.max(padX, rect.width - padX), point.x)),
    y: Math.max(padY, Math.min(Math.max(padY, rect.height - padY), point.y - 26)),
  };
}

function getToneGlowHex(tone: ArenaEvent['tone'], effectType?: PassiveEffectType): string {
  if (effectType) {
    return PASSIVE_EFFECT_STYLES[effectType].primaryHex;
  }
  switch (tone) {
    case 'heal':
      return '#34D399';
    case 'damage':
      return '#F97316';
    case 'shield':
      return '#38BDF8';
    case 'synergy':
      return '#FB7185';
    default:
      return '#F59E0B';
  }
}

function detectPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Monta um estado intermediário após baixar a carta da mão:
 * a carta já entra em campo (mão e Poder atualizados), mas os alvos
 * (aliados, inimigos e Heróis) ainda preservam HP/Escudo pré-passiva até a Batida 3 (Impacto).
 */
function buildPrePassivePlayState(
  currentMatch: ArenaMatchState,
  nextMatch: ArenaMatchState,
  handUid: string,
  steps: readonly PassiveAnimationStep[]
): ArenaMatchState {
  const side = currentMatch.activeSide;
  const oppSide = side === 'player' ? 'enemy' : 'player';
  const playedHandCard = currentMatch[side].hand.find((c) => c.uid === handUid);
  const summonedMinion = nextMatch[side].board.find((m) => m.uid === handUid);
  if (!playedHandCard || !summonedMinion) {
    return nextMatch;
  }

  const hasSelfShieldStep = steps.some((s) => s.grantsSelfShield && s.sourceUid === handUid);
  const interimSummoned: BoardMinion = {
    ...summonedMinion,
    attack: playedHandCard.attack,
    hp: playedHandCard.hp,
    maxHp: playedHandCard.hp,
    shield: hasSelfShieldStep ? false : summonedMinion.shield,
  };

  const interimSideState = {
    ...currentMatch[side],
    mana: nextMatch[side].mana,
    hand: nextMatch[side].hand,
    board: [...currentMatch[side].board, interimSummoned],
  };

  return {
    ...currentMatch,
    [side]: interimSideState,
    [oppSide]: currentMatch[oppSide],
    winner: null,
    recentEvents: currentMatch.recentEvents,
  };
}

const PassiveActivationBadge: React.FC<{
  badge: string;
  effectType: PassiveEffectType;
}> = ({ badge, effectType }) => {
  const style = PASSIVE_EFFECT_STYLES[effectType];

  return (
    <motion.span
      data-testid="passive-activation-badge"
      initial={{ opacity: 0, y: 6, scale: 0.8 }}
      animate={{ opacity: 1, y: -3, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.9 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 z-40 whitespace-nowrap rounded-full border px-2 py-[2px] text-[9px] font-extrabold uppercase tracking-wider ${style.pillClass}`}
    >
      {badge}
    </motion.span>
  );
};

const ArenaProjectileLayer: React.FC<{ projectiles: ProjectileVisual[] }> = ({ projectiles }) => {
  if (projectiles.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 overflow-visible"
    >
      {/* Feixes luminosos SVG acompanhando a trajetória (reta ou leque AoE) */}
      <svg className="pointer-events-none absolute inset-0 w-full h-full overflow-visible">
        {projectiles.map((proj) => {
          const style = PASSIVE_EFFECT_STYLES[proj.effectType];
          const durationSec = Math.max(0.12, proj.travelMs / 1000);
          const strokeWidth =
            proj.effectType === 'heal' ? 5 : proj.effectType === 'shield' ? 5.5 : 4.5;

          return (
            <g key={`beam-${proj.id}`}>
              {/* Halo externo difuso */}
              <motion.path
                d={proj.arc.pathD}
                fill="none"
                stroke={style.primaryHex}
                strokeWidth={strokeWidth * 2.1}
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.25 }}
                animate={{ pathLength: 1, opacity: [0.35, 0.65, 0.18] }}
                exit={{ opacity: 0 }}
                transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
                style={{ filter: `drop-shadow(0 0 8px ${style.primaryHex})` }}
              />
              {/* Núcleo luminoso do feixe */}
              <motion.path
                d={proj.arc.pathD}
                fill="none"
                stroke={style.coreHex}
                strokeWidth={Math.max(2, strokeWidth * 0.55)}
                strokeLinecap="round"
                strokeDasharray={proj.effectType === 'heal' ? '7 5' : undefined}
                initial={{ pathLength: 0, opacity: 0.9 }}
                animate={{ pathLength: 1, opacity: [0.95, 1, 0.3] }}
                exit={{ opacity: 0 }}
                transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
              />
            </g>
          );
        })}
      </svg>

      {/* Cabeça/Orbe de cada projétil voando sincronizada com a curva */}
      {projectiles.map((proj) => {
        const style = PASSIVE_EFFECT_STYLES[proj.effectType];
        const durationSec = Math.max(0.12, proj.travelMs / 1000);
        const radius = proj.effectType === 'heal' ? 12 : proj.effectType === 'shield' ? 12 : 11;

        return (
          <motion.div
            key={proj.id}
            data-testid="arena-projectile"
            data-effect-type={proj.effectType}
            initial={{
              x: proj.arc.from.x - radius,
              y: proj.arc.from.y - radius,
              scale: 0.65,
              opacity: 0.95,
            }}
            animate={{
              x: [
                proj.arc.from.x - radius,
                proj.arc.mid.x - radius,
                proj.arc.to.x - radius,
              ],
              y: [
                proj.arc.from.y - radius,
                proj.arc.mid.y - radius,
                proj.arc.to.y - radius,
              ],
              scale: proj.effectType === 'heal' ? [0.75, 1.25, 1.0] : [0.75, 1.18, 1.12],
              opacity: [0.95, 1, 0.92],
            }}
            exit={{ opacity: 0, scale: 0.45 }}
            transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
            style={{
              width: radius * 2,
              height: radius * 2,
              rotate: proj.arc.angleDeg,
              background:
                proj.effectType === 'shield'
                  ? `radial-gradient(circle, ${style.coreHex} 0%, ${style.secondaryHex} 48%, ${style.primaryHex}CC 74%, transparent 100%)`
                  : `radial-gradient(circle, ${style.coreHex} 0%, ${style.primaryHex} 48%, ${style.secondaryHex}AA 75%, transparent 100%)`,
              boxShadow: `0 0 20px ${style.primaryHex}, 0 0 8px ${style.coreHex}`,
            }}
            className={`pointer-events-none absolute top-0 left-0 ${
              proj.effectType === 'buff_atk' ? 'rounded-md' : 'rounded-full'
            }`}
          >
            {/* Cauda luminosa direcional */}
            <span
              aria-hidden="true"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${style.trailHex}DD 100%)`,
              }}
              className="block absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-2 rounded-full opacity-90"
            />
            {proj.effectType === 'heal' && (
              <span
                aria-hidden="true"
                style={{ borderColor: style.secondaryHex }}
                className="block absolute -inset-1 rounded-full border opacity-85"
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
};

const ArenaSelfChannelOverlay: React.FC<{ channel: SelfChannelVisual }> = ({ channel }) => {
  const style = PASSIVE_EFFECT_STYLES[channel.effectType];
  return (
    <div
      aria-hidden="true"
      data-testid="arena-self-channel"
      data-effect-type={channel.effectType}
      style={{
        left: channel.point.x,
        top: channel.point.y,
        transform: 'translate3d(-50%, -50%, 0)',
      }}
      className="pointer-events-none absolute z-40"
    >
      <span
        style={{
          borderColor: style.secondaryHex,
          boxShadow: `0 0 22px ${style.primaryHex}, inset 0 0 14px ${style.primaryHex}66`,
          background: `radial-gradient(circle, ${style.primaryHex}30 0%, transparent 72%)`,
        }}
        className="arena-self-channel block w-20 h-20 rounded-full border-2"
      />
    </div>
  );
};

const ArenaImpactOverlay: React.FC<{ impact: ImpactVisual }> = ({ impact }) => {
  const color = impact.shieldBroken
    ? '#38BDF8'
    : getToneGlowHex(impact.tone, impact.effectType);
  return (
    <div
      aria-hidden="true"
      data-testid={
        impact.shieldBroken
          ? 'arena-shield-break'
          : impact.killed
          ? 'arena-kill-burst'
          : 'arena-impact-burst'
      }
      style={{
        left: impact.point.x,
        top: impact.point.y,
        transform: 'translate3d(-50%, -50%, 0)',
      }}
      className="pointer-events-none absolute z-40"
    >
      {/* Core Impact Flash */}
      <span
        style={{
          background: `radial-gradient(circle, #FFFFFF 0%, ${color}CC 44%, transparent 76%)`,
        }}
        className="arena-card-flash block w-16 h-16 rounded-full"
      />
      {/* Shield Break Shockwave Ring */}
      {impact.shieldBroken && (
        <span
          style={{
            borderColor: '#BAE6FD',
            boxShadow: '0 0 20px rgba(56,189,248,0.9), inset 0 0 10px rgba(186,230,253,0.65)',
          }}
          className="arena-shield-break absolute -inset-1 rounded-full border-2"
        />
      )}
      {/* Destruction Shockwave Ring */}
      {impact.killed && !impact.shieldBroken && (
        <span
          style={{
            borderColor: '#FDA4AF',
            boxShadow: '0 0 22px rgba(244,63,94,0.85), 0 0 10px rgba(249,115,22,0.75)',
          }}
          className="arena-kill-burst absolute -inset-1 rounded-full border-2"
        />
      )}
    </div>
  );
};

const PassiveFloatingNumberOverlay: React.FC<{ popup: PassivePopupVisual }> = ({ popup }) => {
  const toneClasses =
    popup.tone === 'damage' || popup.effectType === 'damage'
      ? popup.tone === 'shield'
        ? 'text-cyan-100 border-cyan-300/90 bg-sky-950/95 shadow-[0_0_14px_rgba(56,189,248,0.7)]'
        : 'text-rose-100 border-orange-400/90 bg-rose-950/95 shadow-[0_0_14px_rgba(249,115,22,0.7)]'
      : popup.tone === 'shield' || popup.effectType === 'shield'
      ? 'text-cyan-100 border-cyan-300/90 bg-[#0F1B36]/95 shadow-[0_0_14px_rgba(56,189,248,0.7)]'
      : popup.tone === 'heal' || popup.effectType === 'heal'
      ? 'text-emerald-100 border-emerald-300/90 bg-emerald-950/95 shadow-[0_0_14px_rgba(52,211,153,0.65)]'
      : 'text-[#FEF3C7] border-[#FDE68A]/90 bg-[#221606]/95 shadow-[0_0_14px_rgba(245,158,11,0.65)]';

  return (
    <div
      style={{
        left: popup.point.x,
        top: popup.point.y,
        transform: 'translate3d(-50%, -50%, 0)',
      }}
      className="pointer-events-none absolute z-50"
    >
      <motion.span
        data-testid="floating-combat-event"
        initial={{ opacity: 0, y: 8, scale: 0.72 }}
        animate={{ opacity: 1, y: -10, scale: 1.06 }}
        exit={{ opacity: 0, y: -20, scale: 0.92 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className={`inline-block whitespace-nowrap font-mono-num text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${toneClasses}`}
      >
        {popup.text}
      </motion.span>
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
        className={`font-mono-num font-bold text-sky-200 leading-none whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)] ${
          isCompact ? 'text-[10.5px]' : 'text-[11.5px]'
        }`}
        data-testid={testId}
      >
        {mana}/{maxMana}
        {showPowerLabel ? (
          <span className="ml-1 text-[10px] font-semibold uppercase tracking-wider text-[#E5C16C]/90">
            Poder
          </span>
        ) : (
          ''
        )}
      </span>
      <div
        className={`flex items-center flex-wrap max-w-full ${
          isCompact ? 'gap-[2px] mt-1' : 'gap-[3px] mt-1'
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
                  : 'w-2 h-2.5 min-[390px]:w-[9px] min-[390px]:h-[11px]'
              } ${
                lit
                  ? isCompact
                    ? 'bg-sky-400 border-sky-200 shadow-[0_0_4px_#38BDF8]'
                    : 'bg-sky-400 border-sky-200 shadow-[0_0_6px_#38BDF8]'
                  : 'bg-[#080E22] border-slate-700/90'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

const END_BATTLE_CAUSE_DURATION_MS = 800;

function getEndReasonSubtitle(reason: ArenaEndReason, won: boolean): string {
  switch (reason) {
    case 'hp_zero':
      return won ? 'Vida do oponente zerada' : 'Sua vida chegou a 0';
    case 'no_cards':
      return won
        ? 'Oponente ficou sem cartas disponíveis'
        : 'Você ficou sem cartas disponíveis';
    case 'concede':
      return won ? 'Oponente desistiu da partida' : 'Você desistiu da partida';
  }
}

function getEffectiveEndReason(match: ArenaMatchState): ArenaEndReason {
  if (match.endReason) return match.endReason;
  const loserSide = match.winner === 'player' ? 'enemy' : 'player';
  return match[loserSide].heroHp <= 0 ? 'hp_zero' : 'no_cards';
}

const DeckCountBadge: React.FC<{
  count: number;
  testId?: string;
  isHighlighted?: boolean;
}> = ({
  count,
  testId = 'player-deck-counter',
  isHighlighted = false,
}) => {
  const label =
    count === 1 ? '1 carta restante no deck' : `${count} cartas restantes no deck`;
  return (
    <ArenaChamferPlate
      testId={testId}
      title={label}
      ariaLabel={label}
      shape="md"
      tone={isHighlighted ? 'rose' : 'default'}
      surface={isHighlighted ? 'rose' : 'deep'}
      shadow
      className={`inline-flex shrink-0 select-none ${
        isHighlighted ? 'arena-no-cards-pulse scale-110 transition-transform' : ''
      }`}
      innerClassName="flex items-center gap-1.5 px-2.5 py-1"
    >
      <Layers
        className={`${isHighlighted ? 'text-rose-200' : 'text-[#E5C16C]'} shrink-0 w-3.5 h-3.5`}
        aria-hidden="true"
      />
      <span
        className={`font-mono-num tabular-nums font-extrabold leading-none text-xs ${
          isHighlighted ? 'text-rose-100' : 'text-[#F6E2A5]'
        }`}
      >
        {count}
      </span>
    </ArenaChamferPlate>
  );
};

export const BattleArena: React.FC<BattleArenaProps> = ({
  catalog,
  inventory,
  savedDecks,
  activeDeckId,
  clearedPveIds,
  profile,
  isSupabaseSignedIn = false,
  initialPvpRoomCode = null,
  onClearPvpRoomInvite,
  onSelectActiveDeck,
  onEditActiveDeck,
  onGoToPacks,
  onBattleActiveChange,
  shopState,
  missionsLoading,
  missionBusyAction,
  missionFeedback,
  onClaimMission,
  onRefreshMissions,
  onFinishBattle,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<OpponentPreset | null>(null);
  const [activeMutatorId, setActiveMutatorId] = useState<WeeklyMutatorId | null>(null);
  const [mutatorTooltipOpen, setMutatorTooltipOpen] = useState(false);
  const [activeTowerRun, setActiveTowerRun] = useState<TowerRunState | null>(null);
  const [towerInSession, setTowerInSession] = useState(false);
  const [towerFloorScaling, setTowerFloorScaling] = useState<TowerEnemyScaling | null>(null);
  const [towerBuffModalRun, setTowerBuffModalRun] = useState<TowerRunState | null>(null);
  const [towerTooltipOpen, setTowerTooltipOpen] = useState(false);
  const [towerExitConfirmOpen, setTowerExitConfirmOpen] = useState(false);
  const [towerRanking, setTowerRanking] = useState<TowerRankingEntry[]>([]);
  const [towerRankingLoading, setTowerRankingLoading] = useState(false);
  const [towerRankingError, setTowerRankingError] = useState<string | null>(null);
  const [towerRankingRefreshKey, setTowerRankingRefreshKey] = useState(0);
  const [localTowerBestFloor, setLocalTowerBestFloor] = useState(0);
  const [draftSession, setDraftSession] = useState<DraftSessionState | null>(null);
  const [draftInSession, setDraftInSession] = useState(false);
  const [draftTooltipOpen, setDraftTooltipOpen] = useState(false);
  const [weeklyNowMs, setWeeklyNowMs] = useState<number>(() => Date.now());
  const [weeklyLocalRecord, setWeeklyLocalRecord] = useState<WeeklyMutatorLocalRecord | null>(null);
  const [pvpRoom, setPvpRoom] = useState<PvpRoomRow | null>(null);
  const [arenaTab, setArenaTab] = useState<'pvp' | 'pve' | 'challenges'>('pvp');
  const [pvpHubRefreshKey, setPvpHubRefreshKey] = useState(0);
  const [openPvpRoomsCount, setOpenPvpRoomsCount] = useState(0);
  const [pvpPlayerSummary, setPvpPlayerSummary] = useState<{ rank: number | null; winsPvp: number }>({
    rank: null,
    winsPvp: profile?.winsPvp ?? 0,
  });
  const [pveClearsByStage, setPveClearsByStage] = useState<Record<string, PveStageClearSummary>>({});
  const [pveClearsLoading, setPveClearsLoading] = useState(false);
  const [pveClearsLoadedOnce, setPveClearsLoadedOnce] = useState(false);
  const [pveClearsError, setPveClearsError] = useState<string | null>(null);
  const [pveClearsRefreshKey, setPveClearsRefreshKey] = useState(0);
  const [expandedPveStageId, setExpandedPveStageId] = useState<string | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasSeenBattleTutorial());
  const handleCloseTutorial = () => {
    markBattleTutorialSeen();
    setTutorialOpen(false);
  };
  const [pvpTurnSecondsLeft, setPvpTurnSecondsLeft] = useState(PVP_TURN_DURATION_SECONDS);
  const [pvpStatusNotice, setPvpStatusNotice] = useState<string | null>(null);
  const [pvpConcedeConfirmOpen, setPvpConcedeConfirmOpen] = useState(false);
  const [pvpReconnecting, setPvpReconnecting] = useState(false);
  const [pvpReconnectRoom, setPvpReconnectRoom] = useState<PvpRoomRow | null>(null);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [playerEmote, setPlayerEmote] = useState<{ id: number; emote: PvpEmoteDefinition } | null>(null);
  const [enemyEmote, setEnemyEmote] = useState<{ id: number; emote: PvpEmoteDefinition } | null>(null);
  const [emoteCooldownSeconds, setEmoteCooldownSeconds] = useState(0);
  const [rematchStatus, setRematchStatus] = useState<PvpRematchStatus>('idle');
  const [rematchError, setRematchError] = useState<string | null>(null);
  const [match, setMatch] = useState<ArenaMatchState | null>(null);
  const [selectedHandUid, setSelectedHandUid] = useState<string | null>(null);
  const [hoveredHandUid, setHoveredHandUid] = useState<string | null>(null);
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [attackMotion, setAttackMotion] = useState<AttackMotion | null>(null);
  const [shakingMap, setShakingMap] = useState<Record<string, 'hard' | 'soft'>>({});
  const [arenaShaking, setArenaShaking] = useState(false);
  const [passiveHighlight, setPassiveHighlight] = useState<PassiveHighlight | null>(null);
  const [activeProjectiles, setActiveProjectiles] = useState<ProjectileVisual[]>([]);
  const [activeSelfChannels, setActiveSelfChannels] = useState<SelfChannelVisual[]>([]);
  const [activeImpacts, setActiveImpacts] = useState<ImpactVisual[]>([]);
  const [passivePopups, setPassivePopups] = useState<PassivePopupVisual[]>([]);
  const [accessoryActivation, setAccessoryActivation] = useState<AccessoryActivationData | null>(null);
  const [suppressedEventIds, setSuppressedEventIds] = useState<Set<number>>(() => new Set());
  const [previewCard, setPreviewCard] = useState<PreviewCardData | null>(null);
  const [activeSynergyTooltip, setActiveSynergyTooltip] = useState<string | null>(null);
  const [coinTossPhase, setCoinTossPhase] = useState<'flipping' | 'result' | 'done'>('done');
  const [deckValidationError, setDeckValidationError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{
    won: boolean;
    reason: ArenaEndReason;
    turns: number;
    rewardCoins: number;
    rewardXp: number;
    isFirstClear: boolean;
    isTrainingReplay: boolean;
    unlockedCreatorSerial?: number;
    unlockedCreatorCard?: boolean;
    isPvp?: boolean;
    isWeeklyMutator?: boolean;
    isTower?: boolean;
    isDraft?: boolean;
    towerFloor?: number;
    towerFloorsCleared?: number;
    towerBestFloor?: number;
    mutatorName?: string;
    opponentName?: string;
  } | null>(null);
  const [endingPhase, setEndingPhase] = useState<'idle' | 'cause' | 'modal'>('idle');

  const battlefieldRef = useRef<HTMLElement | null>(null);
  const outcomeSubmittedRef = useRef(false);
  const endingSequenceStartedRef = useRef(false);
  const endBattleTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const dragHandRef = useRef<{ uid: string; startY: number } | null>(null);
  const coinTimersRef = useRef<number[]>([]);
  const animTimersRef = useRef<number[]>([]);
  const animWaitersRef = useRef<Array<{ id: number; cancel: () => void }>>([]);
  const animSeqRef = useRef(1);
  const activeRunIdRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const lastEventIdRef = useRef(0);
  const matchRef = useRef<ArenaMatchState | null>(null);
  const pvpRoomRef = useRef<PvpRoomRow | null>(null);
  const pvpActionsRef = useRef<PvpActionRow[]>([]);
  const pvpChannelRef = useRef<RealtimeChannel | null>(null);
  const pvpSendingRef = useRef(false);
  const pvpSyncingRef = useRef(false);
  const pvpActionQueueRef = useRef<PvpActionRow[]>([]);
  const pvpConsecutiveTimeoutsRef = useRef(0);
  const pvpTurnTimeoutKeyRef = useRef<string | null>(null);
  const pvpNoticeTimerRef = useRef<number | null>(null);
  const pvpReconnectAttemptedRef = useRef(false);
  const myUserIdRef = useRef<string>('');
  const catalogRef = useRef(catalog);
  const towerLastPresetIdRef = useRef<string | undefined>(undefined);
  const activeTowerRunRef = useRef<TowerRunState | null>(null);
  const towerInSessionRef = useRef(false);

  const syncActiveTowerRun = (next: TowerRunState | null) => {
    activeTowerRunRef.current = next;
    setActiveTowerRun(next);
  };

  const syncTowerInSession = (active: boolean) => {
    towerInSessionRef.current = active;
    setTowerInSession(active);
  };
  const emoteSeqRef = useRef(1);
  const playerEmoteTimerRef = useRef<number | null>(null);
  const enemyEmoteTimerRef = useRef<number | null>(null);
  const emoteCooldownTimerRef = useRef<number | null>(null);
  const lastLocalEmoteAtRef = useRef<number | null>(null);
  const lastRemoteEmoteAtRef = useRef<number | null>(null);
  const rematchStatusRef = useRef<PvpRematchStatus>('idle');
  const rematchLaunchingRef = useRef(false);
  const rematchStartTimeoutRef = useRef<number | null>(null);
  const rematchHandledRoomRef = useRef<string | null>(null);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    pvpRoomRef.current = pvpRoom;
  }, [pvpRoom]);

  useEffect(() => {
    myUserIdRef.current = profile?.id ?? '';
  }, [profile?.id]);

  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  const setAnimatingLock = (locked: boolean) => {
    isAnimatingRef.current = locked;
    setIsAnimating(locked);
  };

  const clearCoinTimers = () => {
    for (const id of coinTimersRef.current) {
      window.clearTimeout(id);
    }
    coinTimersRef.current = [];
  };

  const clearEndBattleTimer = () => {
    if (endBattleTimerRef.current !== null) {
      window.clearTimeout(endBattleTimerRef.current);
      endBattleTimerRef.current = null;
    }
  };

  const clearAnimTimers = () => {
    for (const id of animTimersRef.current) {
      window.clearTimeout(id);
    }
    animTimersRef.current = [];
    const pending = animWaitersRef.current;
    animWaitersRef.current = [];
    for (const waiter of pending) {
      window.clearTimeout(waiter.id);
      waiter.cancel();
    }
  };

  const resetAnimVisuals = () => {
    activeRunIdRef.current += 1;
    clearAnimTimers();
    setAnimatingLock(false);
    setAttackMotion(null);
    setShakingMap({});
    setArenaShaking(false);
    setPassiveHighlight(null);
    setActiveProjectiles([]);
    setActiveSelfChannels([]);
    setActiveImpacts([]);
    setPassivePopups([]);
    setAccessoryActivation(null);
    setSuppressedEventIds(new Set());
  };

  const scheduleAnim = (fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      animTimersRef.current = animTimersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    animTimersRef.current.push(id);
    return id;
  };

  const waitAnim = (ms: number, runId: number): Promise<boolean> => {
    if (activeRunIdRef.current !== runId) {
      return Promise.resolve(false);
    }
    if (ms <= 0) {
      return Promise.resolve(activeRunIdRef.current === runId);
    }
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      const id = window.setTimeout(() => {
        animWaitersRef.current = animWaitersRef.current.filter((w) => w.id !== id);
        finish(activeRunIdRef.current === runId);
      }, ms);
      animWaitersRef.current.push({
        id,
        cancel: () => finish(false),
      });
    });
  };

  const registerSuppressedEvents = (ids: readonly number[]) => {
    if (ids.length === 0) return;
    setSuppressedEventIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  };

  const spawnImpact = (
    targetUid: string,
    tone: ArenaEvent['tone'],
    opts?: {
      point?: Point2D | null;
      effectType?: PassiveEffectType;
      shieldBroken?: boolean;
      killed?: boolean;
      durationMs?: number;
    }
  ) => {
    const point = opts?.point ?? measureUnitCenter(battlefieldRef.current, targetUid);
    if (!point) return;
    const id = animSeqRef.current++;
    setActiveImpacts((prev) => [
      ...prev.slice(-8),
      {
        id,
        targetUid,
        point,
        tone,
        effectType: opts?.effectType,
        shieldBroken: opts?.shieldBroken,
        killed: opts?.killed,
      },
    ]);
    scheduleAnim(() => {
      setActiveImpacts((prev) => prev.filter((item) => item.id !== id));
    }, opts?.durationMs ?? 380);
  };

  const runPassiveSteps = async (
    steps: PassiveAnimationStep[],
    options: {
      finalMatch?: ArenaMatchState;
      preSnapshot?: Map<string, Point2D>;
      onStepImpact?: (step: PassiveAnimationStep, stepIdx: number) => void;
      commitFinalOnLastImpact?: boolean;
      runId?: number;
    } = {}
  ) => {
    const runId = options.runId ?? ++activeRunIdRef.current;

    if (steps.length === 0) {
      if (options.finalMatch && activeRunIdRef.current === runId) {
        setMatch(options.finalMatch);
      }
      if (activeRunIdRef.current === runId) {
        setAnimatingLock(false);
      }
      return;
    }

    setAnimatingLock(true);
    const prefersReducedMotion = detectPrefersReducedMotion();
    const { activationMs, travelMs, impactMs } =
      getEffectivePassiveTimings(prefersReducedMotion);
    let finalCommitted = false;

    try {
      for (let i = 0; i < steps.length; i += 1) {
        if (activeRunIdRef.current !== runId) return;
        const step = steps[i];
        const isLastStep = i === steps.length - 1;

        // === BATIDA 1: ATIVAÇÃO (450ms; 120ms em reduced-motion) ===
        // Origem faz scale-up + aura pulsante + pílula. Alvos permanecem intactos (sem flash/shake/número).
        setActiveProjectiles([]);
        setActiveSelfChannels([]);
        setShakingMap({});
        setArenaShaking(false);
        setPassivePopups([]);
        setPassiveHighlight({
          sourceUid: step.sourceUid,
          pillLabel: step.pillLabel,
          effectType: step.effectType,
          phase: 'activation',
        });

        const okAfterActivation = await waitAnim(activationMs, runId);
        if (!okAfterActivation) return;

        // === BATIDA 2: VIAGEM DO GOLPE / EFEITO (350ms; 0ms em reduced-motion) ===
        const liveBeforeTravel = snapshotUnitCenters(battlefieldRef.current);
        const resolvePoint = (uid: string): Point2D | null =>
          liveBeforeTravel.get(uid) ?? options.preSnapshot?.get(uid) ?? null;

        const fromPt = resolvePoint(step.sourceUid);
        if (travelMs > 0) {
          setPassiveHighlight({
            sourceUid: step.sourceUid,
            pillLabel: step.pillLabel,
            effectType: step.effectType,
            phase: 'travel',
          });

          let hasTravelVisual = false;

          if (step.isSelfTarget) {
            if (fromPt) {
              hasTravelVisual = true;
              const chanId = animSeqRef.current++;
              setActiveSelfChannels([
                { id: chanId, point: fromPt, effectType: step.effectType },
              ]);
            }
          } else if (fromPt) {
            const validTargets = step.targets
              .map((target) => ({ target, toPt: resolvePoint(target.targetUid) }))
              .filter(
                (entry): entry is { target: PassiveAnimationStep['targets'][number]; toPt: Point2D } =>
                  Boolean(entry.toPt)
              );

            if (validTargets.length > 0) {
              hasTravelVisual = true;
              const fanProjectiles: ProjectileVisual[] = validTargets.map(
                ({ toPt }, fanIdx) => ({
                  id: animSeqRef.current++,
                  arc: computeProjectileArc(fromPt, toPt, fanIdx, validTargets.length),
                  effectType: step.effectType,
                  travelMs,
                })
              );
              // Para AoE, todos os projéteis disparam simultaneamente em leque
              setActiveProjectiles(fanProjectiles);
            }
          }

          if (hasTravelVisual) {
            const okAfterTravel = await waitAnim(travelMs, runId);
            if (!okAfterTravel) return;
          }
          setActiveProjectiles([]);
          setActiveSelfChannels([]);
        }

        // === BATIDA 3: IMPACTO (400ms; 180ms em reduced-motion) ===
        // Mede os centros dos alvos antes de aplicar a atualização (garante VFX mesmo se o alvo morrer!)
        const liveBeforeImpact = snapshotUnitCenters(battlefieldRef.current);
        const resolveImpactPoint = (uid: string): Point2D | null =>
          liveBeforeImpact.get(uid) ??
          liveBeforeTravel.get(uid) ??
          options.preSnapshot?.get(uid) ??
          null;

        const targetPoints = new Map<string, Point2D>();
        for (const t of step.targets) {
          const pt = resolveImpactPoint(t.targetUid);
          if (pt) targetPoints.set(t.targetUid, pt);
        }

        setPassiveHighlight({
          sourceUid: step.sourceUid,
          pillLabel: step.pillLabel,
          effectType: step.effectType,
          phase: 'impact',
        });

        // Aplica atualização visual/estado exatamente no impacto
        if (isLastStep && options.commitFinalOnLastImpact && options.finalMatch) {
          setMatch(options.finalMatch);
          finalCommitted = true;
        } else if (options.onStepImpact) {
          options.onStepImpact(step, i);
        }

        // Som contextual leve no impacto
        if (step.effectType === 'damage') {
          soundFx.playAttackHit(step.pillLabel.includes('SINERGIA'));
        } else if (step.effectType === 'heal') {
          soundFx.playHeal();
        } else {
          soundFx.playCardFlip(step.effectType === 'shield');
        }

        // Flash, shake, quebra de escudo/destruição e número flutuante nos alvos
        const nextShakes: Record<string, 'hard' | 'soft'> = {};
        const nextPopups: PassivePopupVisual[] = [];
        let shouldShakeArena = false;

        for (const t of step.targets) {
          const pt = targetPoints.get(t.targetUid) ?? null;
          if (pt) {
            spawnImpact(t.targetUid, t.tone, {
              point: pt,
              effectType: t.shieldBroken ? 'shield' : step.effectType,
              shieldBroken: t.shieldBroken,
              killed: t.killed,
              durationMs: impactMs,
            });
            nextPopups.push({
              id: animSeqRef.current++,
              point: clampPopupPoint(battlefieldRef.current, pt),
              text: t.text,
              tone: t.tone,
              effectType: step.effectType,
            });
          }
          if (!prefersReducedMotion) {
            const isHardHit = step.effectType === 'damage' || t.shieldBroken || t.killed;
            nextShakes[t.targetUid] = isHardHit ? 'hard' : 'soft';
            if (step.effectType === 'damage' && (step.isAoe || t.killed)) {
              shouldShakeArena = true;
            }
          }
        }

        setShakingMap(nextShakes);
        if (shouldShakeArena) {
          setArenaShaking(true);
        }
        setPassivePopups(nextPopups);

        const okAfterImpact = await waitAnim(impactMs, runId);
        if (!okAfterImpact) return;

        setShakingMap({});
        setArenaShaking(false);
        setPassivePopups([]);
      }

      if (activeRunIdRef.current === runId && options.finalMatch && !finalCommitted) {
        setMatch(options.finalMatch);
        finalCommitted = true;
      }
    } finally {
      if (activeRunIdRef.current === runId) {
        if (options.finalMatch && !finalCommitted) {
          setMatch(options.finalMatch);
        }
        setPassiveHighlight(null);
        setActiveProjectiles([]);
        setActiveSelfChannels([]);
        setActiveImpacts([]);
        setPassivePopups([]);
        setShakingMap({});
        setArenaShaking(false);
        setAnimatingLock(false);
      }
    }
  };

  const runAttackSequence = (
    currentMatch: ArenaMatchState,
    attackerUid: string,
    target: AttackTarget,
    side: 'player' | 'enemy',
    precomputedNextMatch?: ArenaMatchState
  ) => {
    if (isAnimatingRef.current) return;
    const runId = ++activeRunIdRef.current;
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

    setAnimatingLock(true);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);

    // 1. Anticipation (slight pullback away from target)
    setAttackMotion({ attackerUid, phase: 'windup', dx: -dx * 0.14, dy: -dy * 0.14 });

    scheduleAnim(() => {
      if (activeRunIdRef.current !== runId) return;
      // 2. Lunge rapidly toward target
      setAttackMotion({ attackerUid, phase: 'lunge', dx, dy });

      scheduleAnim(() => {
        if (activeRunIdRef.current !== runId) return;
        // 3. Impact: commit engine state right on contact (zero HP/shield/death desync!)
        const nextMatch = precomputedNextMatch ?? executeAttack(currentMatch, attackerUid, target);
        const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
        if (nextMatch.recentEvents.length > 0) {
          lastEventIdRef.current = Math.max(
            lastEventIdRef.current,
            nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
          );
        }

        const defEvent = newEvents.find((ev) => ev.targetUid === targetUid);
        const atkEvent = newEvents.find((ev) => ev.targetUid === attackerUid && ev.kind !== 'passive');
        const killPassives = newEvents.filter((ev) => ev.kind === 'passive');
        const killSteps = buildPassiveAnimationSteps(killPassives);

        if (killSteps.length > 0) {
          registerSuppressedEvents(killSteps.flatMap((s) => s.eventIds));
        }

        // Se houve passiva de abate (ex.: Erick Gordão +1 ATQ), mantém o ATQ pré-buff até a Batida 3 da passiva
        const contactMatch: ArenaMatchState =
          killSteps.length > 0
            ? {
                ...nextMatch,
                player: {
                  ...nextMatch.player,
                  board: nextMatch.player.board.map((m) =>
                    killSteps.some((s) => s.sourceUid === m.uid)
                      ? { ...m, attack: Math.max(0, m.attack - 1) }
                      : m
                  ),
                },
                enemy: {
                  ...nextMatch.enemy,
                  board: nextMatch.enemy.board.map((m) =>
                    killSteps.some((s) => s.sourceUid === m.uid)
                      ? { ...m, attack: Math.max(0, m.attack - 1) }
                      : m
                  ),
                },
              }
            : nextMatch;

        soundFx.playAttackHit(hasSynergyAtk);
        setMatch(contactMatch);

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

        if (!detectPrefersReducedMotion()) {
          setShakingMap({ [targetUid]: 'hard' });
          setArenaShaking(true);
        }
        setAttackMotion({ attackerUid, phase: 'recover', dx: 0, dy: 0 });

        scheduleAnim(() => {
          if (activeRunIdRef.current !== runId) return;
          setShakingMap({});
          setArenaShaking(false);
          setAttackMotion(null);

          if (killSteps.length > 0) {
            void runPassiveSteps(killSteps, {
              finalMatch: nextMatch,
              commitFinalOnLastImpact: true,
              runId,
            });
          } else {
            setAnimatingLock(false);
          }
        }, 210);
      }, 145);
    }, 105);
  };

  const applyPlayHandCardWithAnim = (
    currentMatch: ArenaMatchState,
    handUid: string,
    precomputedNextMatch?: ArenaMatchState
  ) => {
    if (isAnimatingRef.current) return;
    const playedHandCard = currentMatch[currentMatch.activeSide].hand.find(
      (c) => c.uid === handUid
    );
    const nextMatch = precomputedNextMatch ?? playHandCard(currentMatch, handUid);
    if (nextMatch === currentMatch) return;

    const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
    if (nextMatch.recentEvents.length > 0) {
      lastEventIdRef.current = Math.max(
        lastEventIdRef.current,
        nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
      );
    }

    const accessoryEvents = newEvents.filter((ev) => ev.kind === 'accessory');
    if (accessoryEvents.length > 0) {
      const runId = ++activeRunIdRef.current;
      const isSynergy = accessoryEvents.some((ev) => ev.tone === 'synergy');
      const prefersReducedMotion = detectPrefersReducedMotion();
      const totalDurationMs = prefersReducedMotion
        ? ACCESSORY_OVERLAY_REDUCED_MS
        : ACCESSORY_OVERLAY_DURATION_MS;
      const commitDelayMs = prefersReducedMotion ? 100 : 340;
      const side = currentMatch.activeSide;

      setAnimatingLock(true);
      setSelectedHandUid(null);
      setSelectedAttackerUid(null);
      if (isSynergy) {
        soundFx.playVictory();
      } else {
        soundFx.playRarityChime('rara');
      }

      // Immediately reflect card leaving hand & mana spent while dramatic overlay opens
      setMatch({
        ...currentMatch,
        [side]: {
          ...currentMatch[side],
          mana: nextMatch[side].mana,
          hand: nextMatch[side].hand,
        },
      });

      setAccessoryActivation({
        id: animSeqRef.current++,
        cardName: playedHandCard?.name ?? 'Amizade',
        passiveName: playedHandCard?.passiveName ?? 'Em nome da AMIZAAAAAAAADE!',
        imageUrl: playedHandCard?.card?.imageUrl ?? '/cards/amizade.webp',
        isSynergy,
        side,
        summaryText: isSynergy
          ? 'Yago & Victor: +2/+2 e Escudo!'
          : '+1/+1 em todos os aliados!',
      });

      scheduleAnim(() => {
        if (activeRunIdRef.current !== runId) return;
        setMatch(nextMatch);
        if (!prefersReducedMotion) {
          const shakes: Record<string, 'hard' | 'soft'> = {};
          for (const ev of accessoryEvents) {
            shakes[ev.targetUid] = 'soft';
          }
          setShakingMap(shakes);
        }
      }, commitDelayMs);

      scheduleAnim(() => {
        if (activeRunIdRef.current !== runId) return;
        setShakingMap({});
        setAccessoryActivation(null);
        setAnimatingLock(false);
      }, totalDurationMs);
      return;
    }

    soundFx.playCardFlip();

    const steps = buildPassiveAnimationSteps(newEvents);
    if (steps.length === 0) {
      setMatch(nextMatch);
      return;
    }

    const runId = ++activeRunIdRef.current;
    setAnimatingLock(true);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    registerSuppressedEvents(steps.flatMap((s) => s.eventIds));

    // Captura rects dos alvos antes da atualização para suportar abates por passiva (ex.: AoE)
    const preSnapshot = snapshotUnitCenters(battlefieldRef.current);
    const interimState = buildPrePassivePlayState(currentMatch, nextMatch, handUid, steps);
    setMatch(interimState);

    // Aguarda um respiro curto para a carta recém-baixada montar no DOM antes de medir seu centro
    scheduleAnim(() => {
      if (activeRunIdRef.current !== runId) return;
      void runPassiveSteps(steps, {
        finalMatch: nextMatch,
        preSnapshot,
        commitFinalOnLastImpact: true,
        runId,
        onStepImpact: (step) => {
          // Ex.: Renan Criador ganha Escudo no Passo 1 antes do leque AoE no Passo 2
          if (step.grantsSelfShield) {
            setMatch((prev) => {
              if (!prev) return prev;
              const side = currentMatch.activeSide;
              return {
                ...prev,
                [side]: {
                  ...prev[side],
                  board: prev[side].board.map((m) =>
                    m.uid === step.sourceUid ? { ...m, shield: true } : m
                  ),
                },
              };
            });
          }
        },
      });
    }, PASSIVE_ANIM_TIMINGS.MOUNT_SETTLE_MS);
  };

  const applyEndTurnWithAnim = (
    currentMatch: ArenaMatchState,
    precomputedNextMatch?: ArenaMatchState
  ) => {
    if (isAnimatingRef.current) return;
    const nextMatch = precomputedNextMatch ?? endTurn(currentMatch);
    const newEvents = nextMatch.recentEvents.filter((ev) => ev.id > lastEventIdRef.current);
    if (nextMatch.recentEvents.length > 0) {
      lastEventIdRef.current = Math.max(
        lastEventIdRef.current,
        nextMatch.recentEvents[nextMatch.recentEvents.length - 1].id
      );
    }

    const steps = buildPassiveAnimationSteps(newEvents);
    if (steps.length === 0) {
      setMatch(nextMatch);
      return;
    }

    const runId = ++activeRunIdRef.current;
    const endingSide = currentMatch.activeSide;
    setAnimatingLock(true);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    registerSuppressedEvents(steps.flatMap((s) => s.eventIds));
    const preSnapshot = snapshotUnitCenters(battlefieldRef.current);

    // Mantém o turno atual visível durante as passivas de fim de turno e aplica a cura visual no impacto;
    // somente ao terminar o último impacto confirma nextMatch (troca de turno, mana e compra).
    void runPassiveSteps(steps, {
      finalMatch: nextMatch,
      preSnapshot,
      commitFinalOnLastImpact: false,
      runId,
      onStepImpact: (step) => {
        if (step.effectType !== 'heal') return;
        setMatch((prev) => {
          if (!prev) return prev;
          let nextSideState = prev[endingSide];
          for (const t of step.targets) {
            if (t.targetUid === `${endingSide}_hero`) {
              nextSideState = {
                ...nextSideState,
                heroHp: Math.min(nextSideState.maxHeroHp, nextSideState.heroHp + 1),
              };
            } else {
              nextSideState = {
                ...nextSideState,
                board: nextSideState.board.map((m) =>
                  m.uid === t.targetUid ? { ...m, hp: Math.min(m.maxHp, m.hp + 1) } : m
                ),
              };
            }
          }
          return {
            ...prev,
            [endingSide]: nextSideState,
          };
        });
      },
    });
  };

  useEffect(() => {
    onBattleActiveChange?.(Boolean((selectedPreset || pvpRoom) && match));
    return () => {
      onBattleActiveChange?.(false);
    };
  }, [match, onBattleActiveChange, pvpRoom, selectedPreset]);

  useEffect(() => () => {
    activeRunIdRef.current += 1;
    clearCoinTimers();
    clearEndBattleTimer();
    clearAnimTimers();
    if (pvpNoticeTimerRef.current !== null) {
      window.clearTimeout(pvpNoticeTimerRef.current);
      pvpNoticeTimerRef.current = null;
    }
    if (playerEmoteTimerRef.current !== null) {
      window.clearTimeout(playerEmoteTimerRef.current);
      playerEmoteTimerRef.current = null;
    }
    if (enemyEmoteTimerRef.current !== null) {
      window.clearTimeout(enemyEmoteTimerRef.current);
      enemyEmoteTimerRef.current = null;
    }
    if (emoteCooldownTimerRef.current !== null) {
      window.clearInterval(emoteCooldownTimerRef.current);
      emoteCooldownTimerRef.current = null;
    }
    if (rematchStartTimeoutRef.current !== null) {
      window.clearTimeout(rematchStartTimeoutRef.current);
      rematchStartTimeoutRef.current = null;
    }
    const ch = pvpChannelRef.current;
    pvpChannelRef.current = null;
    if (ch) {
      void unsubscribeFromPvpRoom(ch);
    }
  }, []);

  const activeDeck = useMemo(
    () => resolveActiveDeck(savedDecks, activeDeckId),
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
    return catalog
      .filter((c) => c.cardKind !== 'acessorio')
      .slice(0, 3)
      .map((card) => ({ card, stage: 1 }));
  }, [activeDeckIds, catalog, inventory]);

  const playerAccessoryEntry = useMemo<DeckCardEntry | null>(() => {
    const validAccessoryId = sanitizeAccessoryId(
      activeDeck?.accessoryCardId ?? null,
      inventory,
      catalog
    );
    if (!validAccessoryId) return null;
    const card = catalog.find((c) => c.id === validAccessoryId);
    if (!card) return null;
    return { card, stage: inventory[validAccessoryId]?.stage ?? 1 };
  }, [activeDeck?.accessoryCardId, catalog, inventory]);

  const pvpDeckSnapshot = useMemo(
    () =>
      buildPvpDeckSnapshot(
        activeDeck ?? { cardIds: [], accessoryCardId: null },
        inventory,
        catalog
      ),
    [activeDeck, catalog, inventory]
  );

  const showPvpNotice = (message: string, durationMs = 4200) => {
    setPvpStatusNotice(message);
    if (pvpNoticeTimerRef.current !== null) {
      window.clearTimeout(pvpNoticeTimerRef.current);
    }
    pvpNoticeTimerRef.current = window.setTimeout(() => {
      setPvpStatusNotice(null);
      pvpNoticeTimerRef.current = null;
    }, durationMs);
  };

  const updateRematchStatus = (next: PvpRematchStatus) => {
    rematchStatusRef.current = next;
    setRematchStatus(next);
  };

  const clearPvpSocialState = () => {
    if (playerEmoteTimerRef.current !== null) {
      window.clearTimeout(playerEmoteTimerRef.current);
      playerEmoteTimerRef.current = null;
    }
    if (enemyEmoteTimerRef.current !== null) {
      window.clearTimeout(enemyEmoteTimerRef.current);
      enemyEmoteTimerRef.current = null;
    }
    if (emoteCooldownTimerRef.current !== null) {
      window.clearInterval(emoteCooldownTimerRef.current);
      emoteCooldownTimerRef.current = null;
    }
    if (rematchStartTimeoutRef.current !== null) {
      window.clearTimeout(rematchStartTimeoutRef.current);
      rematchStartTimeoutRef.current = null;
    }
    lastLocalEmoteAtRef.current = null;
    lastRemoteEmoteAtRef.current = null;
    rematchLaunchingRef.current = false;
    rematchHandledRoomRef.current = null;
    setEmoteMenuOpen(false);
    setPlayerEmote(null);
    setEnemyEmote(null);
    setEmoteCooldownSeconds(0);
    setRematchError(null);
    updateRematchStatus('idle');
  };

  const showEmoteBubble = (side: 'player' | 'enemy', emote: PvpEmoteDefinition) => {
    const id = ++emoteSeqRef.current;
    if (side === 'player') {
      if (playerEmoteTimerRef.current !== null) {
        window.clearTimeout(playerEmoteTimerRef.current);
      }
      setPlayerEmote({ id, emote });
      playerEmoteTimerRef.current = window.setTimeout(() => {
        playerEmoteTimerRef.current = null;
        setPlayerEmote((curr) => (curr?.id === id ? null : curr));
      }, PVP_EMOTE_DISPLAY_MS);
      return;
    }

    if (enemyEmoteTimerRef.current !== null) {
      window.clearTimeout(enemyEmoteTimerRef.current);
    }
    setEnemyEmote({ id, emote });
    enemyEmoteTimerRef.current = window.setTimeout(() => {
      enemyEmoteTimerRef.current = null;
      setEnemyEmote((curr) => (curr?.id === id ? null : curr));
    }, PVP_EMOTE_DISPLAY_MS);
  };

  const startLocalEmoteCooldown = (sentAtMs: number) => {
    if (emoteCooldownTimerRef.current !== null) {
      window.clearInterval(emoteCooldownTimerRef.current);
    }
    setEmoteCooldownSeconds(Math.ceil(PVP_EMOTE_COOLDOWN_MS / 1000));
    emoteCooldownTimerRef.current = window.setInterval(() => {
      const check = canSendPvpEmote(sentAtMs, Date.now());
      if (check.allowed) {
        if (emoteCooldownTimerRef.current !== null) {
          window.clearInterval(emoteCooldownTimerRef.current);
          emoteCooldownTimerRef.current = null;
        }
        setEmoteCooldownSeconds(0);
      } else {
        setEmoteCooldownSeconds(Math.max(1, Math.ceil(check.remainingMs / 1000)));
      }
    }, 250);
  };

  const handleSendEmote = (emoteId: PvpEmoteId) => {
    const channel = pvpChannelRef.current;
    const room = pvpRoomRef.current;
    const myId = myUserIdRef.current;
    const emote = getPvpEmoteById(emoteId);
    if (!channel || !room || !myId || !emote) return;

    const now = Date.now();
    if (!canSendPvpEmote(lastLocalEmoteAtRef.current, now).allowed) return;

    lastLocalEmoteAtRef.current = now;
    setEmoteMenuOpen(false);
    soundFx.playClick();
    showEmoteBubble('player', emote);
    startLocalEmoteCooldown(now);
    void sendPvpEmote(channel, emoteId, myId);
  };

  const armGuestRematchTimeout = () => {
    if (rematchStartTimeoutRef.current !== null) {
      window.clearTimeout(rematchStartTimeoutRef.current);
    }
    rematchStartTimeoutRef.current = window.setTimeout(() => {
      rematchStartTimeoutRef.current = null;
      if (rematchStatusRef.current === 'starting') {
        updateRematchStatus('idle');
        setRematchError(
          'Não foi possível iniciar a revanche automaticamente. Tente novamente ou clique em OK.'
        );
      }
    }, 12000);
  };

  const launchHostRematch = async (currentRoom: PvpRoomRow) => {
    if (rematchLaunchingRef.current) return;
    const oldChannel = pvpChannelRef.current;
    const myId = myUserIdRef.current;
    if (!oldChannel || !myId || myId !== currentRoom.host_id) return;

    rematchLaunchingRef.current = true;
    setRematchError(null);
    try {
      const nextRoom = await createPvpRematchRoom(currentRoom);
      await sendPvpRematchStart(oldChannel, nextRoom.code, myId);
      await startPvpMatch(nextRoom, []);
    } catch (err) {
      rematchLaunchingRef.current = false;
      updateRematchStatus('idle');
      setRematchError(
        err instanceof Error ? err.message : 'Erro ao iniciar a revanche.'
      );
    }
  };

  const joinRematchRoomByCode = async (roomCode: string) => {
    if (rematchHandledRoomRef.current === roomCode) return;
    rematchHandledRoomRef.current = roomCode;
    if (rematchStartTimeoutRef.current !== null) {
      window.clearTimeout(rematchStartTimeoutRef.current);
      rematchStartTimeoutRef.current = null;
    }
    setRematchError(null);
    updateRematchStatus('starting');

    try {
      let nextRoom = await fetchPvpRoom(roomCode);
      if (!nextRoom) {
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        nextRoom = await fetchPvpRoom(roomCode);
      }
      if (!nextRoom) {
        throw new Error('Sala de revanche não encontrada.');
      }
      await startPvpMatch(nextRoom, []);
    } catch (err) {
      rematchHandledRoomRef.current = null;
      updateRematchStatus('idle');
      setRematchError(
        err instanceof Error ? err.message : 'Não foi possível entrar na revanche.'
      );
    }
  };

  const handleRequestOrAcceptRematch = () => {
    const room = pvpRoomRef.current;
    const channel = pvpChannelRef.current;
    const myId = myUserIdRef.current;
    if (!room || !channel || !myId) return;

    const current = rematchStatusRef.current;
    if (current !== 'idle' && current !== 'opponent_requested') return;

    const next = reducePvpRematchState(current, 'local_request');
    setRematchError(null);
    updateRematchStatus(next);
    soundFx.playClick();
    void sendPvpRematchRequest(channel, myId);

    if (next === 'starting') {
      if (myId === room.host_id) {
        void launchHostRematch(room);
      } else {
        armGuestRematchTimeout();
      }
    }
  };

  const cleanupPvpChannel = async () => {
    const ch = pvpChannelRef.current;
    pvpChannelRef.current = null;
    if (ch) {
      try {
        await unsubscribeFromPvpRoom(ch);
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  const mergeSortedActions = (
    existing: readonly PvpActionRow[],
    incoming: readonly PvpActionRow[]
  ): PvpActionRow[] => {
    const bySeq = new Map<number, PvpActionRow>();
    for (const row of existing) bySeq.set(row.seq, row);
    for (const row of incoming) bySeq.set(row.seq, row);
    return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
  };

  const getMaxKnownSeq = (): number => {
    let maxSeq = 0;
    for (const row of pvpActionsRef.current) {
      if (row.seq > maxSeq) maxSeq = row.seq;
    }
    for (const row of pvpActionQueueRef.current) {
      if (row.seq > maxSeq) maxSeq = row.seq;
    }
    return maxSeq;
  };

  const getPvpOpponentInfo = (room: PvpRoomRow) => {
    const isHost = myUserIdRef.current === room.host_id;
    return {
      isHost,
      opponentId: (isHost ? room.guest_id : room.host_id) ?? 'pvp_opponent',
      opponentName: (isHost ? room.guest_name : room.host_name) ?? 'Oponente',
    };
  };

  const syncPvpFromServer = async (code: string) => {
    if (pvpSyncingRef.current) return;
    pvpSyncingRef.current = true;
    try {
      const [latestRoom, latestActions] = await Promise.all([
        fetchPvpRoom(code),
        fetchPvpActions(code),
      ]);
      if (!latestRoom || pvpRoomRef.current?.code !== code) return;

      pvpRoomRef.current = latestRoom;
      setPvpRoom(latestRoom);

      const merged = mergeSortedActions(pvpActionsRef.current, latestActions);
      pvpActionsRef.current = merged;
      pvpActionQueueRef.current = [];

      const rebuilt = reconstructPvpMatchState(
        latestRoom,
        merged,
        myUserIdRef.current,
        catalogRef.current
      );
      if (rebuilt) {
        if (rebuilt.recentEvents.length > 0) {
          lastEventIdRef.current = Math.max(
            lastEventIdRef.current,
            rebuilt.recentEvents[rebuilt.recentEvents.length - 1].id
          );
        }
        setMatch(rebuilt);
      }

      if (pvpStatusNotice?.includes('reconectando')) {
        setPvpStatusNotice(null);
      }
    } catch {
      // Mantém estado atual até próxima tentativa
    } finally {
      pvpSyncingRef.current = false;
    }
  };

  const attachPvpChannel = (code: string) => {
    const ch = subscribeToPvpRoom(code, {
      onRoomUpdate: (updatedRoom) => {
        if (pvpRoomRef.current?.code !== code) return;
        pvpRoomRef.current = updatedRoom;
        setPvpRoom(updatedRoom);
        if (
          (updatedRoom.status === 'finished' || updatedRoom.status === 'abandoned') &&
          !matchRef.current?.winner
        ) {
          void syncPvpFromServer(code);
        }
      },
      onAction: (actionRow) => {
        if (pvpRoomRef.current?.code !== code) return;
        if (
          pvpActionsRef.current.some((a) => a.seq === actionRow.seq) ||
          pvpActionQueueRef.current.some((a) => a.seq === actionRow.seq)
        ) {
          return;
        }
        const maxKnown = getMaxKnownSeq();
        if (actionRow.seq > maxKnown + 1) {
          void syncPvpFromServer(code);
          return;
        }
        pvpActionQueueRef.current = mergeSortedActions(pvpActionQueueRef.current, [actionRow]);
        drainPvpActionQueue();
      },
      onEmote: (payload) => {
        if (pvpRoomRef.current?.code !== code) return;
        if (payload.senderId === myUserIdRef.current) return;
        const emote = getPvpEmoteById(payload.emoteId);
        if (!emote) return;
        const now = Date.now();
        if (!canSendPvpEmote(lastRemoteEmoteAtRef.current, now).allowed) return;
        lastRemoteEmoteAtRef.current = now;
        showEmoteBubble('enemy', emote);
      },
      onRematchRequest: (payload) => {
        const room = pvpRoomRef.current;
        if (!room || room.code !== code) return;
        if (payload.senderId === myUserIdRef.current) return;
        const next = reducePvpRematchState(rematchStatusRef.current, 'remote_request');
        if (next !== rematchStatusRef.current) {
          setRematchError(null);
          updateRematchStatus(next);
          if (next === 'starting') {
            if (myUserIdRef.current === room.host_id) {
              void launchHostRematch(room);
            } else {
              armGuestRematchTimeout();
            }
          }
        }
      },
      onRematchStart: (payload) => {
        const room = pvpRoomRef.current;
        if (!room || room.code !== code) return;
        if (payload.senderId === myUserIdRef.current) return;
        void joinRematchRoomByCode(payload.roomCode);
      },
      onRematchDeclined: (payload) => {
        if (pvpRoomRef.current?.code !== code) return;
        if (payload.senderId === myUserIdRef.current) return;
        if (rematchStartTimeoutRef.current !== null) {
          window.clearTimeout(rematchStartTimeoutRef.current);
          rematchStartTimeoutRef.current = null;
        }
        const next = reducePvpRematchState(rematchStatusRef.current, 'remote_declined');
        updateRematchStatus(next);
      },
      onDisconnect: () => {
        if (pvpRoomRef.current?.code !== code || matchRef.current?.winner) return;
        showPvpNotice('Conexão instável — reconectando...', 6000);
        void syncPvpFromServer(code);
      },
    });
    pvpChannelRef.current = ch;
    return ch;
  };

  const applyPvpActionAnimated = (
    currentMatch: ArenaMatchState,
    actionRow: PvpActionRow,
    nextMatch: ArenaMatchState
  ) => {
    const action = actionRow.action;
    if (action.type === 'play_card') {
      applyPlayHandCardWithAnim(currentMatch, action.handUid, nextMatch);
    } else if (action.type === 'attack') {
      runAttackSequence(
        currentMatch,
        action.attackerUid,
        action.target,
        currentMatch.activeSide,
        nextMatch
      );
    } else if (action.type === 'end_turn') {
      applyEndTurnWithAnim(currentMatch, nextMatch);
    } else if (action.type === 'concede') {
      setMatch(nextMatch);
    }
  };

  const drainPvpActionQueue = () => {
    const room = pvpRoomRef.current;
    const currentMatch = matchRef.current;
    if (
      !room ||
      !currentMatch ||
      currentMatch.winner ||
      isAnimatingRef.current ||
      coinTossPhase !== 'done' ||
      pvpActionQueueRef.current.length === 0
    ) {
      return;
    }

    const [nextRow, ...rest] = pvpActionQueueRef.current;
    pvpActionQueueRef.current = rest;

    if (pvpActionsRef.current.some((a) => a.seq === nextRow.seq)) {
      drainPvpActionQueue();
      return;
    }

    const updatedActions = mergeSortedActions(pvpActionsRef.current, [nextRow]);
    pvpActionsRef.current = updatedActions;

    const rebuilt = reconstructPvpMatchState(
      room,
      updatedActions,
      myUserIdRef.current,
      catalogRef.current
    );
    if (!rebuilt) return;

    applyPvpActionAnimated(currentMatch, nextRow, rebuilt);
  };

  const dispatchLocalPvpAction = async (
    payload: PvpActionPayload,
    options?: { isAutoTimeout?: boolean }
  ) => {
    const room = pvpRoomRef.current;
    const channel = pvpChannelRef.current;
    const currentMatch = matchRef.current;
    if (!room || !channel || !currentMatch || pvpSendingRef.current) return;
    if (payload.type !== 'concede' && (isAnimatingRef.current || currentMatch.activeSide !== 'player')) {
      return;
    }

    if (!options?.isAutoTimeout) {
      pvpConsecutiveTimeoutsRef.current = 0;
    }

    const nextSeq = getMaxKnownSeq() + 1;
    pvpSendingRef.current = true;
    try {
      const savedRow = await sendPvpAction(room.code, nextSeq, payload, channel);
      const updatedActions = mergeSortedActions(pvpActionsRef.current, [savedRow]);
      pvpActionsRef.current = updatedActions;

      const rebuilt = reconstructPvpMatchState(
        room,
        updatedActions,
        myUserIdRef.current,
        catalogRef.current
      );
      if (rebuilt) {
        applyPvpActionAnimated(currentMatch, savedRow, rebuilt);
      }
    } catch (err) {
      showPvpNotice(
        err instanceof Error
          ? `Falha ao enviar ação: ${err.message}`
          : 'Falha ao enviar ação. Ressincronizando...'
      );
      await syncPvpFromServer(room.code);
    } finally {
      pvpSendingRef.current = false;
    }
  };

  const startPvpMatch = async (room: PvpRoomRow, providedActions?: PvpActionRow[]) => {
    const userId = profile?.id ?? '';
    if (!userId) return;

    clearCoinTimers();
    clearEndBattleTimer();
    resetAnimVisuals();
    clearPvpSocialState();
    await cleanupPvpChannel();

    setPvpReconnecting(true);
    try {
      const actions = providedActions ?? (await fetchPvpActions(room.code));
      const initialState = reconstructPvpMatchState(room, actions, userId, catalog);
      if (!initialState) {
        showPvpNotice('Não foi possível reconstruir a partida PvP.');
        clearActivePvpRoomCode();
        return;
      }

      const sorted = mergeSortedActions([], actions);
      pvpActionsRef.current = sorted;
      pvpActionQueueRef.current = [];
      pvpConsecutiveTimeoutsRef.current = 0;
      pvpTurnTimeoutKeyRef.current = null;
      pvpSendingRef.current = false;
      outcomeSubmittedRef.current = false;
      endingSequenceStartedRef.current = false;
      lastEventIdRef.current =
        initialState.recentEvents.length > 0
          ? initialState.recentEvents[initialState.recentEvents.length - 1].id
          : 0;

      saveActivePvpRoomCode(room.code);
      setDeckValidationError(null);
      setEndingPhase('idle');
      setOutcome(null);
      setSelectedPreset(null);
      setActiveMutatorId(null);
      setMutatorTooltipOpen(false);
      setDraftInSession(false);
      setDraftTooltipOpen(false);
      setDraftSession(null);
      setSelectedHandUid(null);
      setSelectedAttackerUid(null);
      setPreviewCard(null);
      setActiveSynergyTooltip(null);
      setPvpConcedeConfirmOpen(false);
      setPvpReconnectRoom(null);
      setPvpTurnSecondsLeft(PVP_TURN_DURATION_SECONDS);
      pvpRoomRef.current = room;
      setPvpRoom(room);
      setMatch(initialState);

      attachPvpChannel(room.code);

      if (sorted.length === 0) {
        setCoinTossPhase('flipping');
        soundFx.playCardFlip();
        const t1 = window.setTimeout(() => {
          setCoinTossPhase('result');
          soundFx.playCardFlip();
        }, 850);
        const t2 = window.setTimeout(() => {
          setCoinTossPhase('done');
        }, 2650);
        coinTimersRef.current = [t1, t2];
      } else {
        setCoinTossPhase('done');
        showPvpNotice('Reconectado à partida PvP!', 2500);
      }
    } catch (err) {
      showPvpNotice(err instanceof Error ? err.message : 'Erro ao conectar à sala PvP.');
    } finally {
      setPvpReconnecting(false);
    }
  };

  // Ativa automaticamente a aba PvP quando usuário chega por link ?sala=CODIGO
  useEffect(() => {
    if (initialPvpRoomCode && !pvpRoom && !selectedPreset) {
      setArenaTab('pvp');
    }
  }, [initialPvpRoomCode, pvpRoom, selectedPreset]);

  // Auto-reconexão segura ao recarregar/reabrir o PWA durante uma partida PvP ativa
  useEffect(() => {
    if (pvpReconnectAttemptedRef.current) return;
    if (!isSupabaseSignedIn || !profile?.id || pvpRoom || selectedPreset) return;

    const savedCode = loadActivePvpRoomCode();
    if (!savedCode) return;

    pvpReconnectAttemptedRef.current = true;
    let active = true;
    setPvpReconnecting(true);

    void fetchPvpRoom(savedCode)
      .then((room) => {
        if (!active) return;
        if (
          room &&
          room.status === 'playing' &&
          (room.host_id === profile.id || room.guest_id === profile.id)
        ) {
          setPvpReconnectRoom(room);
          void startPvpMatch(room);
        } else if (room && room.status === 'waiting' && room.host_id === profile.id) {
          // Mantém o código salvo para que o PvpHubPanel restaure o gerenciamento da sala aberta
        } else {
          clearActivePvpRoomCode();
        }
      })
      .catch(() => {
        if (active) {
          showPvpNotice('Não foi possível reconectar automaticamente à sala anterior.');
        }
      })
      .finally(() => {
        if (active) setPvpReconnecting(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabaseSignedIn, profile?.id, pvpRoom, selectedPreset]);

  // Drena fila de ações remotas assim que animações / coin toss concluem
  useEffect(() => {
    if (!pvpRoom || !match || isAnimating || coinTossPhase !== 'done') return;
    drainPvpActionQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinTossPhase, isAnimating, match, pvpRoom]);

  // Sincroniza ao voltar de background (PWA minimizado) ou recuperar conexão
  useEffect(() => {
    if (!pvpRoom || match?.winner) return;
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void syncPvpFromServer(pvpRoom.code);
      }
    };
    const handleOnline = () => {
      void syncPvpFromServer(pvpRoom.code);
      if (!pvpChannelRef.current) {
        attachPvpChannel(pvpRoom.code);
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.winner, pvpRoom?.code]);

  // Reset e contagem do timer de 60s por turno no modo PvP
  useEffect(() => {
    if (!pvpRoom || !match || match.winner || coinTossPhase !== 'done') return;
    setPvpTurnSecondsLeft(PVP_TURN_DURATION_SECONDS);
    const interval = window.setInterval(() => {
      setPvpTurnSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [coinTossPhase, match?.activeSide, match?.turnNumber, match?.winner, pvpRoom?.code]);

  // Timeout automático no MEU turno: 1º timeout passa turno, 2º seguido encerra por W.O.
  useEffect(() => {
    if (
      !pvpRoom ||
      !match ||
      match.winner ||
      coinTossPhase !== 'done' ||
      match.activeSide !== 'player' ||
      pvpTurnSecondsLeft > 0 ||
      isAnimating
    ) {
      return;
    }

    const turnKey = `${pvpRoom.code}:${match.turnNumber}:${match.activeSide}`;
    if (pvpTurnTimeoutKeyRef.current === turnKey) return;
    pvpTurnTimeoutKeyRef.current = turnKey;

    pvpConsecutiveTimeoutsRef.current += 1;
    if (pvpConsecutiveTimeoutsRef.current >= PVP_MAX_CONSECUTIVE_TIMEOUTS) {
      const { opponentId } = getPvpOpponentInfo(pvpRoom);
      showPvpNotice('2 timeouts seguidos — derrota por W.O.');
      void dispatchLocalPvpAction({ type: 'concede' }, { isAutoTimeout: true });
      void finishPvpRoom(pvpRoom.code, opponentId, 'abandoned').catch(() => {
        // Ignora erro caso já finalizada
      });
    } else {
      showPvpNotice(
        `Tempo esgotado! Turno passado automaticamente (${pvpConsecutiveTimeoutsRef.current}/${PVP_MAX_CONSECUTIVE_TIMEOUTS}).`
      );
      void dispatchLocalPvpAction({ type: 'end_turn' }, { isAutoTimeout: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinTossPhase, isAnimating, match, pvpRoom, pvpTurnSecondsLeft]);

  // Load collective PvE stage clears when viewing the PvE or Desafios tab
  useEffect(() => {
    if (
      match ||
      (arenaTab !== 'pve' && arenaTab !== 'challenges') ||
      !isSupabaseConfigured ||
      !isSupabaseSignedIn
    ) {
      return;
    }

    let cancelled = false;
    setPveClearsLoading(true);
    setPveClearsError(null);

    fetchPveStageClearsSummary()
      .then((summaryMap) => {
        if (cancelled) return;
        setPveClearsByStage(summaryMap);
        setPveClearsLoadedOnce(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setPveClearsError(
          err instanceof Error ? err.message : 'Não foi possível carregar os clears PvE.'
        );
        setPveClearsLoadedOnce(true);
      })
      .finally(() => {
        if (!cancelled) {
          setPveClearsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [arenaTab, isSupabaseSignedIn, match, pveClearsRefreshKey]);

  const weeklyChallenge = useMemo(
    () => getWeeklyMutatorChallenge(new Date(weeklyNowMs)),
    [weeklyNowMs]
  );
  const weeklyMsRemaining = getWeeklyMutatorWeekInfo(
    new Date(weeklyNowMs)
  ).msUntilNextRotation;

  useEffect(() => {
    if (match || arenaTab !== 'challenges') return;
    setWeeklyNowMs(Date.now());
    const id = window.setInterval(() => {
      setWeeklyNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [arenaTab, match]);

  useEffect(() => {
    const userId = profile?.id ?? 'local';
    setWeeklyLocalRecord(
      loadLocalWeeklyMutatorRecord(userId, weeklyChallenge.weekKey)
    );
  }, [profile?.id, weeklyChallenge.weekKey]);

  // Load saved Tower run & personal best floor per user
  useEffect(() => {
    const userId = profile?.id ?? 'local';
    syncActiveTowerRun(loadActiveTowerRun(userId));
    setLocalTowerBestFloor(loadLocalTowerBestFloor(userId));
  }, [profile?.id]);

  // Load Tower ranking when viewing the Desafios tab
  useEffect(() => {
    if (match || arenaTab !== 'challenges' || !isSupabaseConfigured || !isSupabaseSignedIn) {
      return;
    }

    let cancelled = false;
    setTowerRankingLoading(true);
    setTowerRankingError(null);

    fetchTowerRanking()
      .then((entries) => {
        if (cancelled) return;
        setTowerRanking(entries);
      })
      .catch((err) => {
        if (cancelled) return;
        setTowerRankingError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o ranking da Torre.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setTowerRankingLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [arenaTab, isSupabaseSignedIn, match, towerRankingRefreshKey]);

  const effectiveTowerBestFloor = useMemo(() => {
    const remoteProfileBest = profile?.bestTowerFloor ?? 0;
    const rankBest = profile?.id
      ? towerRanking.find((entry) => entry.id === profile.id)?.bestTowerFloor ?? 0
      : 0;
    return Math.max(localTowerBestFloor, remoteProfileBest, rankBest);
  }, [localTowerBestFloor, profile?.bestTowerFloor, profile?.id, towerRanking]);

  const weeklyCollectiveSummary = pveClearsByStage[weeklyChallenge.stageId];
  const weeklyRemoteBestRounds = useMemo(() => {
    if (!profile?.id || !weeklyCollectiveSummary) return null;
    const found = weeklyCollectiveSummary.clears.find(
      (entry) => entry.userId === profile.id
    );
    return found ? found.rounds : null;
  }, [profile?.id, weeklyCollectiveSummary]);

  const weeklyBestRounds = useMemo(() => {
    const localRounds = weeklyLocalRecord?.bestRounds ?? null;
    if (localRounds !== null && weeklyRemoteBestRounds !== null) {
      return Math.min(localRounds, weeklyRemoteBestRounds);
    }
    return localRounds ?? weeklyRemoteBestRounds;
  }, [weeklyLocalRecord, weeklyRemoteBestRounds]);

  // Trigger 2-phase win/loss choreography when match.winner appears (after pending impact animations finish)
  useEffect(() => {
    if (!match?.winner || (!selectedPreset && !pvpRoom) || isAnimating) return;

    const won = match.winner === 'player';
    const reason = getEffectiveEndReason(match);

    if (!outcomeSubmittedRef.current) {
      outcomeSubmittedRef.current = true;
      if (won) soundFx.playVictory();

      if (pvpRoom) {
        const { opponentId, opponentName } = getPvpOpponentInfo(pvpRoom);
        const winnerId = won ? profile?.id ?? null : opponentId === 'pvp_opponent' ? null : opponentId;
        const roomStatus =
          pvpConsecutiveTimeoutsRef.current >= PVP_MAX_CONSECUTIVE_TIMEOUTS
            ? 'abandoned'
            : 'finished';

        clearActivePvpRoomCode();
        onClearPvpRoomInvite?.();
        void finishPvpRoom(pvpRoom.code, winnerId, roomStatus).catch(() => {
          // Idempotente caso o outro jogador já tenha encerrado a sala
        });

        onFinishBattle({
          mode: 'pvp',
          opponentId,
          won,
          turns: match.turnNumber,
          rewardCoins: 0,
          rewardXp: 0,
        }).then(() => {
          setOutcome({
            won,
            reason,
            turns: match.turnNumber,
            rewardCoins: 0,
            rewardXp: 0,
            isFirstClear: false,
            isTrainingReplay: false,
            isPvp: true,
            opponentName,
          });
        });
      } else if (selectedPreset) {
        const safeTurns = normalizePveRounds(match.turnNumber);
        const currentTowerRun = activeTowerRunRef.current;
        const isTower = isTowerStageId(selectedPreset.id) && towerInSessionRef.current;
        const isDraft = isDraftStageId(selectedPreset.id) && draftInSession;
        const isWeeklyMutator = isWeeklyMutatorStageId(selectedPreset.id);
        const mutatorDef = isWeeklyMutator
          ? getWeeklyMutatorById(activeMutatorId ?? weeklyChallenge.mutator.id)
          : undefined;
        const userId = profile?.id ?? 'local';
        let nextTowerBest = effectiveTowerBestFloor;
        let towerFloorForOutcome = currentTowerRun?.currentFloor;
        let towerFloorsClearedForOutcome = currentTowerRun?.floorsCleared;

        if (isTower && currentTowerRun) {
          if (won) {
            nextTowerBest = saveLocalTowerBestFloor(userId, currentTowerRun.currentFloor);
            setLocalTowerBestFloor(nextTowerBest);
            if (!profile?.isTestAccount && isSupabaseConfigured && isSupabaseSignedIn) {
              void recordTowerFloor(currentTowerRun.currentFloor)
                .then((serverBest) => {
                  if (serverBest > 0) {
                    setLocalTowerBestFloor((prev) => Math.max(prev, serverBest));
                  }
                  setTowerRankingRefreshKey((k) => k + 1);
                })
                .catch(() => {
                  // Recorde local já salvo; evita bloquear fluxo de escolha de buff
                });
            }
            const nextRun = completeTowerFloorVictory(currentTowerRun, match.player.heroHp, {
              lastPresetId: towerLastPresetIdRef.current,
            });
            towerFloorForOutcome = nextRun.currentFloor;
            towerFloorsClearedForOutcome = nextRun.floorsCleared;
            saveActiveTowerRun(userId, nextRun);
            syncActiveTowerRun(nextRun);
            setTowerBuffModalRun(nextRun);
          } else {
            clearActiveTowerRun(userId);
            syncActiveTowerRun(null);
            setTowerBuffModalRun(null);
          }
        } else if (won && isWeeklyMutator) {
          const savedRecord = saveLocalWeeklyMutatorRecord(userId, {
            weekKey: weeklyChallenge.weekKey,
            bestRounds: safeTurns,
            clearedAt: new Date().toISOString(),
            mutatorId: mutatorDef?.id ?? weeklyChallenge.mutator.id,
            basePresetId: weeklyChallenge.basePreset.id,
          });
          setWeeklyLocalRecord(savedRecord);
        }
        if (won && !isTower && !isDraft && !profile?.isTestAccount) {
          const optimisticEntry = {
            stageId: selectedPreset.id,
            userId: profile?.id ?? 'local-player',
            displayName: profile?.displayName ?? 'Você',
            rounds: safeTurns,
            clearedAt: new Date().toISOString(),
          };
          setPveClearsByStage((prev) => mergeLocalPveStageClear(prev, optimisticEntry));
        }

        onFinishBattle({
          mode: selectedPreset.mode,
          opponentId: selectedPreset.id,
          won,
          turns: safeTurns,
          rewardCoins: isTower || isDraft ? 0 : selectedPreset.rewardCoins,
          rewardXp: isTower || isDraft ? 0 : selectedPreset.rewardXp,
        }).then((res) => {
          setOutcome({
            won,
            reason,
            turns: safeTurns,
            rewardCoins: res.gainedCoins,
            rewardXp: res.gainedXp,
            isFirstClear: res.isFirstClear,
            isTrainingReplay: res.isTrainingReplay,
            unlockedCreatorSerial: res.unlockedCreatorSerial,
            unlockedCreatorCard: res.unlockedCreatorCard,
            isPvp: false,
            isWeeklyMutator,
            isTower,
            isDraft,
            towerFloor: isTower ? towerFloorForOutcome : undefined,
            towerFloorsCleared: isTower ? towerFloorsClearedForOutcome : undefined,
            towerBestFloor: isTower ? nextTowerBest : undefined,
            mutatorName: mutatorDef?.name,
            opponentName: selectedPreset.name,
          });
        });
      }
    }

    if (!endingSequenceStartedRef.current) {
      endingSequenceStartedRef.current = true;
      const prefersReducedMotion = detectPrefersReducedMotion();
      if (reason === 'concede' || prefersReducedMotion) {
        setEndingPhase('modal');
        return;
      }

      setEndingPhase('cause');
      clearEndBattleTimer();
      endBattleTimerRef.current = window.setTimeout(() => {
        endBattleTimerRef.current = null;
        setEndingPhase('modal');
      }, END_BATTLE_CAUSE_DURATION_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnimating, match, onFinishBattle, pvpRoom, selectedPreset]);

  // Clear pending end-of-battle timer on unmount or when match resets
  useEffect(() => {
    if (!match?.winner) {
      clearEndBattleTimer();
    }
    return () => {
      if (!match?.winner) {
        clearEndBattleTimer();
      }
    };
  }, [match?.winner]);

  // Step-by-step PvE AI loop (waits for coin toss and active animations; disabled completely in PvP)
  useEffect(() => {
    if (
      pvpRoom ||
      !selectedPreset ||
      !match ||
      match.winner ||
      match.activeSide !== 'enemy' ||
      coinTossPhase !== 'done' ||
      isAnimating
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isAnimatingRef.current) return;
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
  }, [coinTossPhase, isAnimating, match, pvpRoom, selectedPreset]);

  const startBattle = (preset: OpponentPreset, mutator?: WeeklyMutatorId) => {
    if (!isDeckReady) {
      soundFx.playClick();
      setDeckValidationError(
        `Deck "${activeDeck?.name ?? 'Atual'}" incompleto (${activeDeckIds.length}/${MAX_DECK_SIZE}). Complete ${MAX_DECK_SIZE}/${MAX_DECK_SIZE} cartas em Meus Decks antes de batalhar.`
      );
      return;
    }

    setDeckValidationError(null);
    setExpandedPveStageId(null);
    clearCoinTimers();
    clearEndBattleTimer();
    resetAnimVisuals();
    clearPvpSocialState();
    lastEventIdRef.current = 0;
    outcomeSubmittedRef.current = false;
    endingSequenceStartedRef.current = false;
    setEndingPhase('idle');
    setSelectedPreset(preset);
    setActiveMutatorId(mutator ?? null);
    setMutatorTooltipOpen(false);
    syncTowerInSession(false);
    setTowerFloorScaling(null);
    setTowerBuffModalRun(null);
    setTowerTooltipOpen(false);
    setTowerExitConfirmOpen(false);
    setDraftInSession(false);
    setDraftTooltipOpen(false);
    setDraftSession(null);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);

    const enemyCards = buildEnemyDeck(preset, catalog);
    const created = createArenaMatch({
      playerCards: playerDeckEntries,
      playerAccessory: playerAccessoryEntry,
      enemyCards,
      ...(mutator ? { mutator } : {}),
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

  const resolveTowerDeckEntries = (run: TowerRunState): {
    cards: DeckCardEntry[];
    accessory: DeckCardEntry | null;
  } => {
    const resolved = run.deckCardIds
      .map((id) => {
        const card = catalog.find((c) => c.id === id);
        if (!card) return null;
        return { card, stage: inventory[id]?.stage ?? 1 } satisfies DeckCardEntry;
      })
      .filter((entry): entry is DeckCardEntry => Boolean(entry));

    const cards = resolved.length > 0 ? resolved : playerDeckEntries;

    const validAccessoryId = run.deckAccessoryCardId
      ? sanitizeAccessoryId(run.deckAccessoryCardId, inventory, catalog)
      : null;
    const accessoryCard = validAccessoryId
      ? catalog.find((c) => c.id === validAccessoryId)
      : undefined;
    const accessory: DeckCardEntry | null = accessoryCard
      ? { card: accessoryCard, stage: inventory[validAccessoryId!]?.stage ?? 1 }
      : null;

    return { cards, accessory };
  };

  const launchTowerFloorBattle = (run: TowerRunState) => {
    const { cards, accessory } = resolveTowerDeckEntries(run);
    const { match: created, encounter } = createTowerFloorMatch({
      run,
      playerCards: cards,
      playerAccessory: accessory,
      catalog,
    });

    towerLastPresetIdRef.current = encounter.basePreset.id;
    setDeckValidationError(null);
    setExpandedPveStageId(null);
    clearCoinTimers();
    clearEndBattleTimer();
    resetAnimVisuals();
    clearPvpSocialState();
    lastEventIdRef.current = 0;
    outcomeSubmittedRef.current = false;
    endingSequenceStartedRef.current = false;
    setEndingPhase('idle');
    setSelectedPreset(encounter.battlePreset);
    setActiveMutatorId(null);
    setMutatorTooltipOpen(false);
    syncTowerInSession(true);
    setTowerFloorScaling(encounter.scaling);
    setTowerBuffModalRun(null);
    setTowerTooltipOpen(false);
    setTowerExitConfirmOpen(false);
    setDraftInSession(false);
    setDraftTooltipOpen(false);
    setDraftSession(null);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);
    setMatch(created);
    setCoinTossPhase('flipping');
    soundFx.playCardFlip();

    const t1 = window.setTimeout(() => {
      setCoinTossPhase('result');
      soundFx.playCardFlip();
    }, 850);
    coinTimersRef.current = [t1];
  };

  const startNewTowerRun = () => {
    if (!isDeckReady) {
      soundFx.playClick();
      setDeckValidationError(
        `Deck "${activeDeck?.name ?? 'Atual'}" incompleto (${activeDeckIds.length}/${MAX_DECK_SIZE}). Complete ${MAX_DECK_SIZE}/${MAX_DECK_SIZE} cartas em Meus Decks antes de entrar na Torre.`
      );
      return;
    }

    const userId = profile?.id ?? 'local';
    const newRun = createTowerRun({
      deckId: activeDeck?.id ?? 'active',
      deckCardIds: activeDeckIds,
      deckAccessoryCardId: playerAccessoryEntry?.card.id ?? null,
    });
    saveActiveTowerRun(userId, newRun);
    syncActiveTowerRun(newRun);
    launchTowerFloorBattle(newRun);
  };

  const continueSavedTowerRun = () => {
    const userId = profile?.id ?? 'local';
    const savedRun = activeTowerRunRef.current ?? loadActiveTowerRun(userId);
    if (!savedRun) {
      startNewTowerRun();
      return;
    }
    syncActiveTowerRun(savedRun);
    if (savedRun.phase === 'choose_buff') {
      soundFx.playClick();
      setTowerBuffModalRun(savedRun);
      return;
    }
    launchTowerFloorBattle(savedRun);
  };

  const handleConfirmTowerBuff = (buff: TowerBuff) => {
    const sourceRun = towerBuffModalRun ?? activeTowerRunRef.current;
    if (!sourceRun || sourceRun.phase !== 'choose_buff') return;
    const userId = profile?.id ?? 'local';
    const nextRun = advanceTowerRunWithBuff(sourceRun, buff);
    saveActiveTowerRun(userId, nextRun);
    syncActiveTowerRun(nextRun);
    setTowerBuffModalRun(null);
    soundFx.playClick();
    launchTowerFloorBattle(nextRun);
  };

  const handleSaveTowerBuffAndExit = () => {
    setTowerBuffModalRun(null);
    exitBattle();
  };

  const handleAbandonTowerRun = () => {
    const userId = profile?.id ?? 'local';
    clearActiveTowerRun(userId);
    syncActiveTowerRun(null);
    setTowerBuffModalRun(null);
    setTowerExitConfirmOpen(false);
    if (towerInSessionRef.current) {
      exitBattle();
    }
  };

  const handleStartDraft = () => {
    soundFx.playClick();
    setDeckValidationError(null);
    setExpandedPveStageId(null);
    setDraftSession(createDraftSession({ catalog }));
    setDraftInSession(false);
    setDraftTooltipOpen(false);
  };

  const handlePickDraftCard = (cardId: string) => {
    soundFx.playCardFlip();
    setDraftSession((prev) => (prev ? pickDraftCard(prev, cardId, catalog) : prev));
  };

  const handleCancelDraft = () => {
    soundFx.playClick();
    setDraftSession(null);
    setDraftInSession(false);
    setDraftTooltipOpen(false);
  };

  const handleLaunchDraftBattle = () => {
    if (!draftSession || !isDraftComplete(draftSession)) return;

    setDeckValidationError(null);
    setExpandedPveStageId(null);
    clearCoinTimers();
    clearEndBattleTimer();
    resetAnimVisuals();
    clearPvpSocialState();
    lastEventIdRef.current = 0;
    outcomeSubmittedRef.current = false;
    endingSequenceStartedRef.current = false;
    setEndingPhase('idle');
    setSelectedPreset(draftSession.battlePreset);
    setActiveMutatorId(null);
    setMutatorTooltipOpen(false);
    syncTowerInSession(false);
    setTowerFloorScaling(null);
    setTowerBuffModalRun(null);
    setTowerTooltipOpen(false);
    setTowerExitConfirmOpen(false);
    setDraftInSession(true);
    setDraftTooltipOpen(false);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);

    const created = createArenaMatch({
      playerCards: toDraftDeckEntries(draftSession.pickedCards),
      enemyCards: toDraftDeckEntries(draftSession.botDeck),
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

  const handleStartNewDraftAfterMatch = () => {
    exitBattle();
    setDraftSession(createDraftSession({ catalog }));
  };

  const confirmCoinToss = () => {
    if (coinTossPhase !== 'result') return;
    clearCoinTimers();
    soundFx.playClick();
    setCoinTossPhase('done');
  };

  const exitBattle = () => {
    const wasPvp = Boolean(pvpRoomRef.current);
    const wasPve = !wasPvp && Boolean(selectedPreset);
    clearCoinTimers();
    clearEndBattleTimer();
    resetAnimVisuals();
    clearPvpSocialState();
    void cleanupPvpChannel();
    if (wasPvp) {
      clearActivePvpRoomCode();
      onClearPvpRoomInvite?.();
      setArenaTab('pvp');
      setPvpHubRefreshKey((k) => k + 1);
    }
    if (wasPve) {
      void waitForPendingSupabaseSync().finally(() => {
        setPveClearsRefreshKey((k) => k + 1);
      });
    }
    pvpRoomRef.current = null;
    pvpActionsRef.current = [];
    pvpActionQueueRef.current = [];
    pvpConsecutiveTimeoutsRef.current = 0;
    pvpTurnTimeoutKeyRef.current = null;
    pvpSendingRef.current = false;
    lastEventIdRef.current = 0;
    outcomeSubmittedRef.current = false;
    endingSequenceStartedRef.current = false;
    setEndingPhase('idle');
    setCoinTossPhase('done');
    setSelectedPreset(null);
    setActiveMutatorId(null);
    setMutatorTooltipOpen(false);
    syncTowerInSession(false);
    setTowerFloorScaling(null);
    setTowerBuffModalRun(null);
    setTowerTooltipOpen(false);
    setTowerExitConfirmOpen(false);
    setDraftInSession(false);
    setDraftTooltipOpen(false);
    setDraftSession(null);
    setPvpRoom(null);
    setPvpConcedeConfirmOpen(false);
    setPvpStatusNotice(null);
    setMatch(null);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
    setActiveSynergyTooltip(null);
  };

  const handleExitPvpModal = () => {
    const ch = pvpChannelRef.current;
    const myId = myUserIdRef.current;
    if (
      pvpRoomRef.current &&
      ch &&
      myId &&
      rematchStatusRef.current !== 'starting' &&
      rematchStatusRef.current !== 'declined'
    ) {
      pvpChannelRef.current = null;
      void sendPvpRematchDeclined(ch, myId).finally(() => {
        void unsubscribeFromPvpRoom(ch);
      });
    }
    exitBattle();
  };

  const handleConfirmPvpConcede = () => {
    setPvpConcedeConfirmOpen(false);
    const room = pvpRoomRef.current;
    if (!room) {
      exitBattle();
      return;
    }
    const { opponentId } = getPvpOpponentInfo(room);
    void dispatchLocalPvpAction({ type: 'concede' });
    void finishPvpRoom(room.code, opponentId === 'pvp_opponent' ? null : opponentId, 'finished').catch(() => {
      // Idempotente
    });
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
  if ((!selectedPreset && !pvpRoom) || !match) {
    if (draftSession) {
      return (
        <DraftSelectionView
          session={draftSession}
          onPickCard={handlePickDraftCard}
          onStartBattle={handleLaunchDraftBattle}
          onCancel={handleCancelDraft}
        />
      );
    }

    return (
      <section aria-label="Arena de Batalha" className="w-full max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F6E2A5]">
            Arena de Batalha
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="arena-tutorial-open-btn"
              onClick={() => setTutorialOpen(true)}
              aria-label="Abrir tutorial da Arena"
              title="Tutorial rápido da Arena"
              className="arena-clip-chamfer-sm arena-plate-frame-cyan w-7 h-7 shrink-0 cursor-pointer transition-transform active:scale-95 group"
            >
              <span className="arena-clip-chamfer-sm w-full h-full bg-[#0F1E3F] group-hover:bg-[#193060] text-sky-300 flex items-center justify-center transition-colors">
                <HelpCircle className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </div>

        {/* Faixa de controles em 3 colunas iguais no desktop (mesmo grid/gap/max-w dos cards PvE) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Coluna 1: seletor PvP | PvE + Deck ativo logo abaixo */}
          <div className="flex flex-col gap-2 w-full min-w-0">
            <ArenaChamferPlate
              shape="sm"
              tone="default"
              surface="deep"
              shadow={false}
              className="w-full shrink-0"
              innerClassName="p-1"
            >
              <div
                role="tablist"
                aria-label="Modo da Arena"
                className="grid grid-cols-3 gap-1 w-full"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={arenaTab === 'pvp'}
                  data-testid="arena-tab-pvp"
                  onClick={() => {
                    soundFx.playClick();
                    setExpandedPveStageId(null);
                    setArenaTab('pvp');
                  }}
                  className={`arena-clip-chamfer-sm min-h-[38px] min-w-0 px-2 sm:px-3 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    arenaTab === 'pvp'
                      ? 'bg-sky-400 text-[#070913]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>PvP</span>
                  {openPvpRoomsCount > 0 && (
                    <span
                      data-testid="arena-tab-pvp-badge"
                      className={`font-mono-num text-[10px] font-extrabold px-1.5 py-[1px] rounded-full leading-none ${
                        arenaTab === 'pvp'
                          ? 'bg-[#070913]/20 text-[#070913]'
                          : 'bg-sky-500/25 border border-sky-400/55 text-sky-200'
                      }`}
                    >
                      {openPvpRoomsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={arenaTab === 'pve'}
                  data-testid="arena-tab-pve"
                  onClick={() => {
                    soundFx.playClick();
                    setArenaTab('pve');
                  }}
                  className={`arena-clip-chamfer-sm min-h-[38px] min-w-0 px-2 sm:px-3 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    arenaTab === 'pve'
                      ? 'bg-[#C89B3C] text-[#070913]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" />
                  <span>PvE</span>
                  <span
                    className={`font-mono-num text-[10px] font-bold leading-none ${
                      arenaTab === 'pve' ? 'text-[#070913]/80' : 'text-slate-400'
                    }`}
                  >
                    {clearedPveIds.length}/{OPPONENT_PRESETS.length}
                  </span>
                  {arenaTab === 'pvp' && hasClaimableMission(shopState) && (
                    <span
                      aria-label="Missão pronta para resgatar"
                      className="w-1.5 h-1.5 rounded-full bg-[#F6E2A5] animate-pulse shrink-0"
                    />
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={arenaTab === 'challenges'}
                  data-testid="arena-tab-challenges"
                  onClick={() => {
                    soundFx.playClick();
                    setExpandedPveStageId(null);
                    setArenaTab('challenges');
                  }}
                  className={`arena-clip-chamfer-sm min-h-[38px] min-w-0 px-2 sm:px-3 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    arenaTab === 'challenges'
                      ? 'bg-[#E5C16C] text-[#070913]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Desafios</span>
                </button>
              </div>
            </ArenaChamferPlate>

            {/* Active Deck Selector aligned to Column 1 width */}
            {savedDecks.length > 0 && (
              <div
                data-testid="arena-deck-selector-bar"
                className="w-full flex-1 rounded-xl bg-[#0D1328] border border-[#C89B3C]/40 px-3 py-2 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
                    <label
                      htmlFor="arena-active-deck"
                      className="text-[11px] font-bold uppercase tracking-wider text-slate-300 whitespace-nowrap"
                    >
                      Deck ativo
                    </label>
                  </div>
                  <span
                    className={`font-mono-num text-[11px] font-bold whitespace-nowrap shrink-0 ${
                      isDeckReady ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {isDeckReady ? 'Pronto' : `Faltam ${MAX_DECK_SIZE - activeDeckIds.length}`}
                  </span>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <select
                    id="arena-active-deck"
                    data-testid="arena-active-deck-select"
                    value={activeDeck?.id ?? ''}
                    onChange={(e) => {
                      soundFx.playClick();
                      setDeckValidationError(null);
                      onSelectActiveDeck(e.target.value);
                    }}
                    className="h-8 min-w-0 flex-1 rounded-lg bg-[#080B18] border border-slate-700 focus:border-[#C89B3C] px-2 text-xs font-bold text-[#F6E2A5] outline-none truncate cursor-pointer"
                  >
                    {savedDecks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name} · {deck.cardIds.length}/{MAX_DECK_SIZE}
                        {deck.accessoryCardId ? ' + Acessório' : ''}
                      </option>
                    ))}
                  </select>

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
              </div>
            )}
          </div>

          {arenaTab === 'pvp' ? (
            /* No PvP: dados da conta ocupam as colunas 2 e 3 (sem seção de Temporada) */
            <div className="w-full min-w-0 lg:col-span-2 flex flex-col">
              <PvpPlayerSummaryCard
                profile={profile}
                rank={pvpPlayerSummary.rank}
                winsPvp={pvpPlayerSummary.winsPvp}
                pvpReconnectRoom={pvpReconnectRoom}
                pvpReconnecting={pvpReconnecting}
                onReconnectMatch={(room) => {
                  void startPvpMatch(room);
                }}
                className="w-full h-full"
              />
            </div>
          ) : arenaTab === 'challenges' ? (
            /* Na aba Desafios: cabeçalho enxuto com Missões (sem banner da Temporada 1) */
            <div className="w-full min-w-0 lg:col-span-2 flex flex-col">
              {onClaimMission && (
                <PveMissionsWidget
                  shopState={shopState ?? null}
                  loading={Boolean(missionsLoading)}
                  busyAction={missionBusyAction ?? null}
                  feedback={missionFeedback ?? null}
                  onClaimMission={onClaimMission}
                  onRefresh={onRefreshMissions}
                />
              )}
            </div>
          ) : (
            <>
              {/* Coluna 2 (centro): card de Temporada (SVG inline + CSS) com seletor real */}
              <div className="w-full min-w-0 flex flex-col">
                <ArenaSeasonCard />
              </div>

              {/* Coluna 3 (direita): widget compacto de Missões no PvE */}
              <div className="w-full min-w-0 flex flex-col">
                {onClaimMission && (
                  <PveMissionsWidget
                    shopState={shopState ?? null}
                    loading={Boolean(missionsLoading)}
                    busyAction={missionBusyAction ?? null}
                    feedback={missionFeedback ?? null}
                    onClaimMission={onClaimMission}
                    onRefresh={onRefreshMissions}
                  />
                )}
              </div>
            </>
          )}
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

        {arenaTab === 'pvp' ? (
          <PvpHubPanel
            profile={profile}
            isAuthenticated={isSupabaseSignedIn}
            isSupabaseAvailable={isSupabaseConfigured}
            isDeckReady={isDeckReady}
            activeDeckName={activeDeck?.name ?? 'Deck Atual'}
            activeDeckCount={activeDeckIds.length}
            deckSnapshot={pvpDeckSnapshot}
            initialJoinCode={initialPvpRoomCode}
            pvpReconnectRoom={pvpReconnectRoom}
            pvpReconnecting={pvpReconnecting}
            refreshTrigger={pvpHubRefreshKey}
            onReconnectMatch={(room) => {
              void startPvpMatch(room);
            }}
            onEditDeck={() => onEditActiveDeck(activeDeck?.id ?? '')}
            onMatchReady={(room) => {
              void startPvpMatch(room);
            }}
            onClearInvite={onClearPvpRoomInvite}
            onOpenRoomsCountChange={setOpenPvpRoomsCount}
            hidePlayerSummary
            onPlayerSummaryChange={setPvpPlayerSummary}
          />
        ) : arenaTab === 'challenges' ? (
          /* Aba Desafios: exclusivamente Mutador da Semana, Torre Infinita e Draft Aleatório */
          <div className="space-y-2.5" data-testid="arena-challenges-panel">
            {pveClearsError && (
              <div
                role="alert"
                data-testid="pve-clears-error-banner"
                className="rounded-lg bg-rose-950/45 border border-rose-500/40 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-rose-100"
              >
                <span className="truncate">Erro ao carregar clears: {pveClearsError}</span>
                <button
                  type="button"
                  onClick={() => setPveClearsRefreshKey((k) => k + 1)}
                  className="shrink-0 font-bold text-rose-200 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            <WeeklyMutatorCard
              challenge={weeklyChallenge}
              msUntilNextRotation={weeklyMsRemaining}
              playerBestRounds={weeklyBestRounds}
              clearsSummary={weeklyCollectiveSummary}
              currentUserId={profile?.id}
              isArenaUnlocked={isArenaUnlocked}
              onChallenge={() =>
                startBattle(weeklyChallenge.battlePreset, weeklyChallenge.mutator.id)
              }
            />

            <TowerModeCard
              bestFloor={effectiveTowerBestFloor}
              activeRun={activeTowerRun}
              ranking={towerRanking}
              rankingLoading={towerRankingLoading}
              rankingError={towerRankingError}
              currentUserId={profile?.id}
              isTestAccount={profile?.isTestAccount}
              isArenaUnlocked={isArenaUnlocked}
              onStartNewRun={startNewTowerRun}
              onContinueRun={continueSavedTowerRun}
              onAbandonRun={handleAbandonTowerRun}
            />

            <DraftModeCard onStartDraft={handleStartDraft} />
          </div>
        ) : (
          /* Opponents Grid (PvE — somente fases da Temporada) */
          <div className="space-y-3">
            {pveClearsError && (
              <div
                role="alert"
                data-testid="pve-clears-error-banner"
                className="rounded-lg bg-rose-950/45 border border-rose-500/40 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-rose-100"
              >
                <span className="truncate">Erro ao carregar clears: {pveClearsError}</span>
                <button
                  type="button"
                  onClick={() => setPveClearsRefreshKey((k) => k + 1)}
                  className="shrink-0 font-bold text-rose-200 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
          {OPPONENT_PRESETS.map((preset) => {
            const isCreator = preset.id === 'creator_challenge';
            const creatorOwned = Boolean(inventory[CREATOR_CARD_ID]);
            const isCleared = clearedPveIds.includes(preset.id);
            const isExpanded = expandedPveStageId === preset.id;
            const summary = pveClearsByStage[preset.id];
            const hasClears = Boolean(summary && summary.totalClears > 0 && summary.firstClear);
            const detailsId = `pve-stage-details-${preset.id}`;

            const difficultyBadgeClass = (() => {
              switch (preset.difficultyLabel) {
                case 'Fácil':
                  return 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300';
                case 'Médio':
                  return 'bg-sky-500/15 border-sky-400/40 text-sky-300';
                case 'Difícil':
                  return 'bg-amber-500/15 border-amber-400/45 text-amber-300';
                case 'Chefe':
                  return 'bg-rose-500/15 border-rose-400/45 text-rose-300';
                case 'Extremo':
                  return 'bg-[#F6E2A5]/15 border-[#F6E2A5]/55 text-[#FFF2C2]';
                default:
                  return 'bg-amber-500/15 border-amber-400/40 text-amber-300';
              }
            })();

            const creatorPromoBadge = (() => {
              if (!isCreator || !creatorOwned) return null;
              const effectiveSerial = getEffectiveCardSerialNumber(
                inventory[CREATOR_CARD_ID]?.serialNumber,
                profile?.isTestAccount
              );
              if (effectiveSerial) {
                return (
                  <span className="inline-flex items-center rounded border border-emerald-400/40 bg-emerald-950/55 px-1.5 py-[1px] text-[10px] font-semibold font-mono-num text-emerald-300 leading-tight whitespace-nowrap">
                    Promo #{String(effectiveSerial).padStart(3, '0')}
                  </span>
                );
              }
              if (profile?.isTestAccount) {
                return (
                  <span className="inline-flex items-center rounded border border-amber-400/40 bg-amber-950/45 px-1.5 py-[1px] text-[10px] font-semibold text-amber-300/95 leading-tight max-w-full truncate">
                    Promo (Conta de testes · fora da série oficial)
                  </span>
                );
              }
              return (
                <span className="inline-flex items-center rounded border border-emerald-400/40 bg-emerald-950/55 px-1.5 py-[1px] text-[10px] font-semibold text-emerald-300 leading-tight whitespace-nowrap">
                  Promo Mítica
                </span>
              );
            })();

            return (
              <div
                key={preset.id}
                data-testid={`pve-stage-row-${preset.id}`}
                className={`rounded-xl border transition-colors ${
                  isCreator
                    ? 'bg-gradient-to-r from-[#1D1433] via-[#12122A] to-[#0B0F20] border-[#F6E2A5]/65'
                    : 'bg-[#10152B]/95 border-[#C89B3C]/30 hover:border-[#C89B3C]/50'
                }`}
              >
                {/* Compact main horizontal strip (1 line desktop, 2 compact lines mobile) */}
                <div className="px-3 py-2.5 sm:px-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-4 min-w-0">
                  {/* Left: Difficulty badge + Title + Cleared / Promo micro-badges */}
                  <div className="min-w-0 flex-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-[1px] text-[10px] font-bold font-mono-num uppercase tracking-wide shrink-0 leading-tight ${difficultyBadgeClass}`}
                    >
                      {preset.difficultyLabel}
                    </span>

                    <h3 className="font-display text-sm sm:text-[15px] font-bold text-[#F6E2A5] flex items-center gap-1.5 min-w-0 leading-tight">
                      {isCreator ? (
                        <Award className="w-4 h-4 text-[#F6E2A5] shrink-0" />
                      ) : (
                        <Swords className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                      )}
                      <span className="truncate">{preset.name}</span>
                    </h3>

                    {isCleared && (
                      <span
                        data-testid={`pve-stage-cleared-${preset.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-950/70 border border-emerald-500/45 px-1.5 py-[1px] text-[10px] font-semibold text-emerald-300 leading-tight shrink-0"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Concluída</span>
                      </span>
                    )}

                    {creatorPromoBadge}
                  </div>

                  {/* Mobile bottom row / Desktop center + right */}
                  <div className="flex items-center justify-between gap-2.5 lg:contents">
                    {/* Center: Compact reward + expandable social scoreboard toggle */}
                    <div className="min-w-0 flex-1 lg:flex-initial lg:w-[340px] xl:w-[390px] flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5">
                      {/* Reward 1-line summary */}
                      <div className="shrink-0 flex items-center gap-1 text-[11px] font-mono-num leading-none whitespace-nowrap">
                        {isCleared ? (
                          <span className="text-slate-400 font-semibold">Treino</span>
                        ) : (
                          <>
                            <Coins className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
                            <span className="text-[#E5C16C] font-bold">+{preset.rewardCoins}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-300 font-semibold">+{preset.rewardXp} XP</span>
                          </>
                        )}
                      </div>

                      {/* Expandable social scoreboard / enemy drawer toggle */}
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        data-testid={`pve-clears-toggle-${preset.id}`}
                        onClick={() => {
                          soundFx.playClick();
                          setExpandedPveStageId((prev) => (prev === preset.id ? null : preset.id));
                        }}
                        className={`min-w-0 flex-1 min-h-[28px] rounded-md border px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] cursor-pointer transition-colors ${
                          hasClears
                            ? 'bg-[#080B18]/85 hover:bg-[#0D1329] border-[#C89B3C]/25'
                            : 'bg-[#080B18]/55 hover:bg-[#0D1329] border-white/10 text-slate-400'
                        }`}
                      >
                        {hasClears && summary?.firstClear ? (
                          <>
                            <span className="min-w-0 flex-1 flex items-center gap-1 overflow-hidden text-left">
                              <Crown className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
                              <span className="font-bold text-[#F6E2A5] shrink-0">1º:</span>
                              <span className="truncate font-semibold text-slate-100">
                                {summary.firstClear.displayName}
                              </span>
                              <span
                                title={formatPveRoundsLabel(summary.firstClear.rounds)}
                                className="font-mono-num font-bold text-[#E5C16C] shrink-0"
                              >
                                ({formatPveRoundsCompact(summary.firstClear.rounds)})
                              </span>
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              <span className="hidden sm:inline font-mono-num text-[10px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded px-1 py-[1px] whitespace-nowrap leading-none">
                                {formatPveClearCountLabel(summary.totalClears)}
                              </span>
                              <ChevronDown
                                aria-hidden="true"
                                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                                  isExpanded ? 'rotate-180 text-[#F6E2A5]' : ''
                                }`}
                              />
                            </span>
                          </>
                        ) : (
                          <>
                            <span
                              data-testid={`pve-clears-empty-${preset.id}`}
                              className="min-w-0 flex items-center gap-1 truncate text-left"
                            >
                              <Trophy className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {pveClearsLoading && !pveClearsLoadedOnce
                                  ? 'Carregando clears...'
                                  : 'Sem clears ainda'}
                              </span>
                            </span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                                isExpanded ? 'rotate-180 text-[#F6E2A5]' : ''
                              }`}
                            />
                          </>
                        )}
                      </button>
                    </div>

                    {/* Right: Compact Action Button */}
                    <button
                      type="button"
                      data-testid={`arena-battle-btn-${preset.id}`}
                      disabled={!isArenaUnlocked}
                      onClick={() => startBattle(preset)}
                      className={`w-auto shrink-0 min-h-[36px] px-3.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        isCleared
                          ? 'bg-[#171F3E] hover:bg-[#212D57] text-[#F6E2A5] border border-[#C89B3C]/50'
                          : isCreator
                          ? 'bg-[#F6E2A5] hover:bg-[#FFF0C2] text-[#070913]'
                          : 'bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913]'
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {!isArenaUnlocked
                          ? 'Deck 8/8'
                          : isCleared
                          ? 'Modo Treino'
                          : 'Batalhar'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Expandable Details Drawer (hidden by default) */}
                {isExpanded && (
                  <div
                    id={detailsId}
                    data-testid={`pve-stage-details-${preset.id}`}
                    className="border-t border-white/10 px-3 py-2.5 sm:px-3.5 space-y-2.5 bg-[#080C1C]/70 rounded-b-xl"
                  >
                    {/* Enemy pills */}
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                        Inimigos:
                      </span>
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

                    {/* Full ranking/clears panel */}
                    {hasClears && summary ? (
                      <PveStageClearsPanel
                        stageId={preset.id}
                        summary={summary}
                        currentUserId={profile?.id}
                      />
                    ) : (
                      <div className="rounded-lg bg-[#070B18]/80 border border-white/10 px-2.5 py-2 text-[11px] text-slate-400 flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                        <span>Sem clears ainda. Seja o primeiro a concluir esta fase!</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
            </div>
          </div>
        )}

        <BattleTutorialModal open={tutorialOpen} onClose={handleCloseTutorial} />

        {towerBuffModalRun && (
          <TowerBuffModal
            run={towerBuffModalRun}
            onConfirmBuff={handleConfirmTowerBuff}
            onSaveAndExit={handleSaveTowerBuffAndExit}
          />
        )}
      </section>
    );
  }

  // === ACTIVE 100dvh VERTICAL ARENA BATTLEFIELD ===
  const isPvpMatch = Boolean(pvpRoom);
  const isTowerMatch = towerInSession && Boolean(activeTowerRun);
  const isDraftMatch =
    draftInSession && Boolean(selectedPreset && isDraftStageId(selectedPreset.id));
  const activeTowerBuffSummary =
    isTowerMatch && activeTowerRun
      ? summarizeActiveTowerBuffs(activeTowerRun.buffs)
      : [];
  const activeTowerBuffCount =
    isTowerMatch && activeTowerRun
      ? countActiveTowerBuffs(activeTowerRun.buffs)
      : 0;
  const activeMutatorDef = match.mutator ? getWeeklyMutatorById(match.mutator) : undefined;
  const opponentDisplayName = pvpRoom
    ? getPvpOpponentInfo(pvpRoom).opponentName
    : selectedPreset?.name ?? 'Oponente';
  const isCoinTossing = coinTossPhase !== 'done';
  const endReason: ArenaEndReason | null = match.winner ? getEffectiveEndReason(match) : null;
  const loserSide: 'player' | 'enemy' | null = match.winner
    ? match.winner === 'player'
      ? 'enemy'
      : 'player'
    : null;
  const isCausePhase = endingPhase === 'cause' && Boolean(match.winner);
  const isHpZeroCause = isCausePhase && endReason === 'hp_zero';
  const isNoCardsCause = isCausePhase && endReason === 'no_cards';
  const isInputBlocked = isCoinTossing || isAnimating || Boolean(match.winner) || endingPhase !== 'idle';

  const isPlayerTurn =
    !isInputBlocked && match.activeSide === 'player';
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
    selectedHandCard && isPlayerTurn && canPlayHandCard(match.player, selectedHandCard)
  );

  const tryPlayHandCard = (handCard: HandCard) => {
    if (!isPlayerTurn || isAnimatingRef.current) return;
    if (!canPlayHandCard(match.player, handCard)) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    if (pvpRoom) {
      void dispatchLocalPvpAction({ type: 'play_card', handUid: handCard.uid });
      return;
    }
    applyPlayHandCardWithAnim(match, handCard.uid);
  };

  const handleBoardDropTap = () => {
    if (isAnimatingRef.current) return;
    if (!selectedHandCard) return;
    if (!canPlaySelectedHandCard) {
      setSelectedHandUid(null);
      return;
    }
    tryPlayHandCard(selectedHandCard);
  };

  const handleSelectAttacker = (minion: BoardMinion) => {
    if (!isPlayerTurn || isAnimatingRef.current || minion.sleeping || minion.hasAttackedThisTurn) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid((curr) => (curr === minion.uid ? null : minion.uid));
  };

  const handleExecutePlayerAttack = (target: AttackTarget) => {
    if (!isPlayerTurn || isAnimatingRef.current || !selectedAttacker) return;
    if (pvpRoom) {
      void dispatchLocalPvpAction({
        type: 'attack',
        attackerUid: selectedAttacker.uid,
        target,
      });
      return;
    }
    runAttackSequence(match, selectedAttacker.uid, target, 'player');
  };

  const handleEndTurn = () => {
    if (!isPlayerTurn || isAnimatingRef.current) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    if (pvpRoom) {
      void dispatchLocalPvpAction({ type: 'end_turn' });
      return;
    }
    applyEndTurnWithAnim(match);
  };

  const latestHeroEvent = (side: 'player' | 'enemy') =>
    [...match.recentEvents]
      .reverse()
      .find((ev) => ev.targetUid === `${side}_hero` && !suppressedEventIds.has(ev.id));

  const latestUnitEvent = (uid: string) =>
    [...match.recentEvents]
      .reverse()
      .find((ev) => ev.targetUid === uid && !suppressedEventIds.has(ev.id));

  const getShakeClass = (uid: string) => {
    const mode = shakingMap[uid];
    if (mode === 'hard') return 'arena-hit-shake';
    if (mode === 'soft') return 'arena-soft-shake';
    return '';
  };

  const enemyHeroEvent = latestHeroEvent('enemy');
  const playerHeroEvent = latestHeroEvent('player');

  return (
    <section
      ref={battlefieldRef}
      aria-label="Campo de Batalha"
      data-testid="arena-battlefield"
      onClick={() => {
        if (selectedHandUid) setSelectedHandUid(null);
        if (selectedAttackerUid) setSelectedAttackerUid(null);
        if (activeSynergyTooltip) setActiveSynergyTooltip(null);
        if (mutatorTooltipOpen) setMutatorTooltipOpen(false);
        if (towerTooltipOpen) setTowerTooltipOpen(false);
        if (draftTooltipOpen) setDraftTooltipOpen(false);
        if (emoteMenuOpen) setEmoteMenuOpen(false);
      }}
      className={`h-[100dvh] w-full max-w-md mx-auto flex flex-col justify-between overflow-hidden select-none px-2.5 pt-2 pb-3 arena-board-bg relative ${
        arenaShaking ? 'arena-hit-shake' : ''
      }`}
    >
      {/* Decorative Arena Board Layer (lightweight SVG runes + central emblem + vignette) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        <svg
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-90"
        >
          {/* Subtle outer Arena frame */}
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
        <div className="absolute inset-0 arena-board-vignette" />
      </div>

      {/* 1. FAIXA TOPO: Placa esquerda chanfrada + Filete metálico + Placa direita acoplada ao Cristal de Vida */}
      <header
        data-testid="arena-band-opponent"
        className="h-[54px] shrink-0 flex items-center justify-between gap-2 relative z-20"
      >
        {/* Filete horizontal metálico dourado/cobre unindo lateral esquerda à direita */}
        <ArenaHorizontalFillet
          className="absolute inset-x-8 top-1/2 -translate-y-1/2 z-0"
          showCenterDiamond
        />

        {/* Placa esquerda chanfrada: botão voltar, nome do oponente, mão e deck */}
        <ArenaChamferPlate
          shape="leftWing"
          tone="default"
          surface="default"
          className="relative z-10 flex-1 min-w-0 max-w-[244px] h-[48px]"
          innerClassName="px-2 py-0.5 flex items-center gap-2 min-w-0 overflow-hidden"
        >
          {/* Brilho superior interno */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F6E2A5]/55 to-transparent"
          />

          <button
            type="button"
            aria-label={
              isPvpMatch && !match.winner
                ? 'Desistir da partida PvP'
                : isTowerMatch && !match.winner
                ? 'Sair ou abandonar a Torre Infinita'
                : 'Recuar da batalha'
            }
            onClick={() => {
              if (isPvpMatch && !match.winner) {
                setPvpConcedeConfirmOpen(true);
              } else if (isTowerMatch && !match.winner) {
                setTowerExitConfirmOpen(true);
              } else {
                exitBattle();
              }
            }}
            className="arena-clip-chamfer-sm arena-plate-frame-subtle w-[30px] h-[30px] shrink-0 cursor-pointer transition-transform active:scale-95 group"
          >
            <span className="arena-clip-chamfer-sm w-full h-full bg-[#142044] group-hover:bg-[#1E2E5E] text-[#F6E2A5] flex items-center justify-center transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            data-testid="arena-battle-tutorial-btn"
            aria-label="Abrir tutorial da Arena"
            title="Tutorial rápido"
            onClick={() => setTutorialOpen(true)}
            className="arena-clip-chamfer-sm arena-plate-frame-subtle w-[26px] h-[26px] shrink-0 cursor-pointer transition-transform active:scale-95 group"
          >
            <span className="arena-clip-chamfer-sm w-full h-full bg-[#101C3B] group-hover:bg-[#192D5C] text-sky-300 flex items-center justify-center transition-colors font-mono-num text-[12px] font-bold">
              ?
            </span>
          </button>

          <div className="min-w-0 flex-1 pr-1 flex flex-col justify-center">
            <p className="font-display text-[11.5px] leading-[13px] font-bold text-[#F6E2A5] truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
              {opponentDisplayName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
              {/* Enemy Hand Card-Back Icons */}
              <div
                className="flex items-center gap-[2px] shrink-0"
                aria-label={`${match.enemy.hand.length} cartas na mão inimiga`}
              >
                {match.enemy.hand.slice(0, 7).map((hc) => (
                  <span
                    key={hc.uid}
                    className="w-[7px] h-[11px] rounded-[1.5px] bg-gradient-to-b from-[#2A3566] to-[#131831] border border-[#C89B3C]/75 shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                  />
                ))}
              </div>
              <DeckCountBadge
                count={match.enemy.deck.length}
                testId="enemy-deck-counter"
                isHighlighted={isNoCardsCause && loserSide === 'enemy'}
              />
            </div>
          </div>
        </ArenaChamferPlate>

        {/* Bloco direito unificado: placa chanfrada de Poder encaixada diretamente no Cristal de Vida */}
        <div className="relative z-10 flex items-center shrink-0">
          <ArenaChamferPlate
            shape="rightDock"
            tone="default"
            surface="deep"
            className="relative z-10 -mr-3.5"
            innerClassName="pl-2.5 pr-4 py-1 flex items-center justify-end min-w-[68px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F6E2A5]/45 to-transparent"
            />
            <PowerCrystalsHud
              mana={match.enemy.mana}
              maxMana={match.enemy.maxMana}
              size="compact"
              align="end"
              showPowerLabel={false}
              testId="enemy-mana-counter"
              ariaLabel="Cristais de Poder do Oponente"
            />
          </ArenaChamferPlate>

          <div
            data-anim-uid="enemy_hero"
            className={`relative z-20 shrink-0 ${getShakeClass('enemy_hero')}`}
          >
            <HeroHpGem
              hp={match.enemy.heroHp}
              maxHp={match.enemy.maxHeroHp}
              isTargetable={validTargets.canHitHero}
              isDefeated={isHpZeroCause && loserSide === 'enemy'}
              onClick={
                validTargets.canHitHero
                  ? () => handleExecutePlayerAttack({ type: 'hero' })
                  : undefined
              }
              testId="enemy-hero-target"
              label="Herói Inimigo"
            />
            {enemyHeroEvent && (
              <div className="pointer-events-none absolute -bottom-3.5 left-1/2 -translate-x-1/2 z-30 tabular-nums">
                <FloatingCombatBadge event={enemyHeroEvent} inline variant="chamfer" className="" />
              </div>
            )}
          </div>
        </div>

        {/* Balão de reação rápida do oponente (PvP Realtime) */}
        <AnimatePresence>
          {isPvpMatch && enemyEmote && (
            <motion.div
              key={enemyEmote.id}
              data-testid="pvp-enemy-emote-bubble"
              initial={
                detectPrefersReducedMotion()
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4, scale: 0.92 }
              }
              animate={
                detectPrefersReducedMotion()
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              exit={{ opacity: 0 }}
              transition={{ duration: detectPrefersReducedMotion() ? 0.14 : 0.2 }}
              className="pointer-events-none absolute top-full left-1 mt-1 z-40"
            >
              <ArenaChamferPlate
                shape="sm"
                tone="cyan"
                surface="deep"
                shadow
                innerClassName="px-2.5 py-1 flex items-center gap-1.5"
              >
                <span className="text-sm leading-none" aria-hidden="true">
                  {enemyEmote.emote.emoji}
                </span>
                <span className="text-[11px] font-bold text-sky-100 whitespace-nowrap">
                  {enemyEmote.emote.label}
                </span>
              </ArenaChamferPlate>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Pílula discreta do Mutador da Semana ou Torre Infinita ativa */}
      {isTowerMatch && activeTowerRun && (
        <div className="relative z-30 shrink-0 flex justify-center pt-0.5 pb-0.5">
          <button
            type="button"
            data-testid="arena-active-tower-pill"
            aria-expanded={towerTooltipOpen}
            onClick={(e) => {
              e.stopPropagation();
              setTowerTooltipOpen((prev) => !prev);
            }}
            className="h-[22px] max-w-full rounded-full bg-[#131C3A]/95 hover:bg-[#1B2750] border border-[#E5C16C]/70 px-2.5 flex items-center gap-1.5 text-[10px] font-bold text-[#FFF2C2] shadow-md backdrop-blur-xs cursor-pointer transition-colors"
          >
            <Castle className="w-2.5 h-2.5 text-[#E5C16C] shrink-0" aria-hidden="true" />
            <span className="font-mono-num whitespace-nowrap">
              Andar {activeTowerRun.currentFloor}
            </span>
            {activeTowerBuffCount > 0 && (
              <>
                <span className="text-slate-500">·</span>
                <Sparkles className="w-2.5 h-2.5 text-sky-300 shrink-0" aria-hidden="true" />
                <span className="font-mono-num text-sky-200 whitespace-nowrap">
                  {activeTowerBuffCount}{' '}
                  {activeTowerBuffCount === 1 ? 'buff ativo' : 'buffs ativos'}
                </span>
              </>
            )}
          </button>

          {towerTooltipOpen && (
            <div
              role="tooltip"
              data-testid="arena-active-tower-tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full mt-1 left-1/2 -translate-x-1/2 z-40 w-[264px] max-w-[92vw] rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/75 px-3 py-2.5 shadow-2xl backdrop-blur-md text-left space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F6E2A5]">
                  Torre Infinita · Andar {activeTowerRun.currentFloor}
                </p>
                <span className="text-[10px] font-mono-num text-rose-200">
                  HP {match.player.heroHp}/{match.player.maxHeroHp}
                </span>
              </div>

              {towerFloorScaling &&
                (towerFloorScaling.bonusHeroHp > 0 ||
                  towerFloorScaling.bonusMinionAtk > 0 ||
                  towerFloorScaling.bonusMinionHp > 0) && (
                  <p className="text-[10px] text-amber-200/95 leading-snug">
                    Escalonamento inimigo:{' '}
                    {[
                      towerFloorScaling.bonusHeroHp > 0
                        ? `+${towerFloorScaling.bonusHeroHp} HP Herói`
                        : null,
                      towerFloorScaling.bonusMinionAtk > 0
                        ? `+${towerFloorScaling.bonusMinionAtk} ATQ`
                        : null,
                      towerFloorScaling.bonusMinionHp > 0
                        ? `+${towerFloorScaling.bonusMinionHp} Vida`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

              {activeTowerBuffSummary.length > 0 ? (
                <div className="space-y-1 pt-0.5">
                  <p className="text-[9.5px] font-bold uppercase tracking-wider text-sky-200/90">
                    Buffs ativos ({activeTowerBuffCount})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {activeTowerBuffSummary.map(({ buff, count }) => (
                      <span
                        key={buff.id}
                        className="rounded-md bg-[#121D3D] border border-[#E5C16C]/45 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFF2C2]"
                      >
                        {formatStackedTowerBuffLabel(buff, count)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[10px] text-slate-300">
                  Nenhum buff permanente ativo ainda.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {!isTowerMatch && activeMutatorDef && (
        <div className="relative z-30 shrink-0 flex justify-center pt-0.5 pb-0.5">
          <button
            type="button"
            data-testid="arena-active-mutator-pill"
            aria-expanded={mutatorTooltipOpen}
            onClick={(e) => {
              e.stopPropagation();
              setMutatorTooltipOpen((prev) => !prev);
            }}
            className="h-[22px] max-w-full rounded-full bg-[#131C3A]/95 hover:bg-[#1B2750] border border-[#E5C16C]/70 px-2.5 flex items-center gap-1 text-[10px] font-bold text-[#FFF2C2] shadow-md backdrop-blur-xs cursor-pointer transition-colors"
          >
            <Sparkles className="w-2.5 h-2.5 text-[#E5C16C] shrink-0" aria-hidden="true" />
            <span className="truncate">Mutador: {activeMutatorDef.name}</span>
          </button>

          {mutatorTooltipOpen && (
            <div
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full mt-1 left-1/2 -translate-x-1/2 z-40 w-[260px] max-w-[90vw] rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/75 px-3 py-2 shadow-2xl backdrop-blur-md text-center"
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F6E2A5]">
                {activeMutatorDef.name}
              </p>
              <p className="text-[11px] text-slate-200 leading-snug mt-0.5">
                {activeMutatorDef.shortDesc}
              </p>
            </div>
          )}
        </div>
      )}

      {!isTowerMatch && !activeMutatorDef && isDraftMatch && (
        <div className="relative z-30 shrink-0 flex justify-center pt-0.5 pb-0.5">
          <button
            type="button"
            data-testid="arena-active-draft-pill"
            aria-expanded={draftTooltipOpen}
            onClick={(e) => {
              e.stopPropagation();
              setDraftTooltipOpen((prev) => !prev);
            }}
            className="h-[22px] max-w-full rounded-full bg-[#131C3A]/95 hover:bg-[#1B2750] border border-[#E5C16C]/70 px-2.5 flex items-center gap-1 text-[10px] font-bold text-[#FFF2C2] shadow-md backdrop-blur-xs cursor-pointer transition-colors"
          >
            <Shuffle className="w-2.5 h-2.5 text-[#E5C16C] shrink-0" aria-hidden="true" />
            <span className="truncate">Draft Aleatório</span>
          </button>

          {draftTooltipOpen && (
            <div
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full mt-1 left-1/2 -translate-x-1/2 z-40 w-[260px] max-w-[90vw] rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/75 px-3 py-2 shadow-2xl backdrop-blur-md text-center"
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F6E2A5]">
                Draft Aleatório
              </p>
              <p className="text-[11px] text-slate-200 leading-snug mt-0.5">
                Deck temporário de 8 cartas vs. Bot aleatório · 0 moedas extras · Conta para Missões.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 2. FAIXA CAMPO INIMIGO: Moldura sutil + Até 4 cartas em miniatura (clicável para ataque direto quando válido) */}
      <div
        data-testid="arena-band-enemy-board"
        data-direct-target={validTargets.canHitHero ? 'true' : 'false'}
        role={validTargets.canHitHero ? 'button' : undefined}
        tabIndex={validTargets.canHitHero ? 0 : undefined}
        aria-label={validTargets.canHitHero ? 'Atacar campo inimigo diretamente' : undefined}
        onClick={(e) => {
          if (!validTargets.canHitHero) return;
          e.stopPropagation();
          handleExecutePlayerAttack({ type: 'hero' });
        }}
        onKeyDown={(e) => {
          if (!validTargets.canHitHero) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            handleExecutePlayerAttack({ type: 'hero' });
          }
        }}
        className={`flex-1 min-h-0 my-0.5 rounded-xl flex items-center justify-center py-1 transition-all relative z-10 ${
          isNoCardsCause && loserSide === 'enemy'
            ? 'bg-rose-950/25 border-2 border-rose-400/80 arena-no-cards-pulse'
            : validTargets.canHitHero
            ? 'bg-amber-500/10 border border-[#F6E2A5]/90 cursor-pointer arena-direct-target-gold-pulse'
            : 'arena-field-frame'
        }`}
      >
        <ArenaFieldCorners accent={validTargets.canHitHero ? 'gold' : 'subtle'} />
        <BoardSynergyIndicator
          side="enemy"
          synergies={match.enemy.activeSynergies}
          activeTooltipKey={activeSynergyTooltip}
          onToggleTooltip={setActiveSynergyTooltip}
          className="absolute left-1.5 top-1 z-20 flex items-center gap-1 flex-wrap max-w-[92%]"
        />
        {match.enemy.board.length === 0 ? (
          validTargets.canHitHero ? (
            <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center gap-1 text-center px-3">
              <ArenaChamferPlate
                shape="md"
                tone="gold"
                surface="deep"
                innerClassName="px-3 py-1 flex items-center gap-1.5"
              >
                <Swords className="w-3.5 h-3.5 text-[#F6E2A5]" aria-hidden="true" />
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-[#FFF3C4] whitespace-nowrap">
                  Atacar Campo Inimigo
                </span>
              </ArenaChamferPlate>
            </div>
          ) : (
            <p className="relative z-10 text-[10.5px] uppercase tracking-[0.14em] text-slate-400/70 font-medium">
              Campo inimigo vazio
            </p>
          )
        ) : (
          <>
            {validTargets.canHitHero && (
              <div className="pointer-events-none absolute top-1 inset-x-0 flex justify-center z-20">
                <ArenaChamferPlate
                  shape="sm"
                  tone="gold"
                  surface="deep"
                  shadow={false}
                  innerClassName="px-2.5 py-0.5 flex items-center gap-1"
                >
                  <Swords className="w-3 h-3 text-[#F6E2A5]" aria-hidden="true" />
                  <span className="text-[9.5px] font-extrabold uppercase tracking-widest text-[#FFF3C4]">
                    Atacar
                  </span>
                </ArenaChamferPlate>
              </div>
            )}
            <div className="relative z-10 flex items-center justify-center gap-2 w-full">
            <AnimatePresence>
              {match.enemy.board.map((minion) => {
                const isTarget = validTargets.minionUids.includes(minion.uid);
                const effAtk = getEffectiveAttack(minion);
                const baseStats = getCardBaseCompactStats(minion.card, minion.stage);
                const hasAtkBonus = getPassiveAtkBonus(minion) > 0;
                const unitEvent = latestUnitEvent(minion.uid);
                const isPassiveActive = passiveHighlight?.sourceUid === minion.uid;
                const passiveStyle =
                  isPassiveActive && passiveHighlight
                    ? PASSIVE_EFFECT_STYLES[passiveHighlight.effectType]
                    : null;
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
                        ? passiveHighlight?.phase === 'activation'
                          ? 1.1
                          : 1.05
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
                        baseAttack: baseStats.attack,
                        baseHp: baseStats.hp,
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
                        baseAttack: baseStats.attack,
                        baseHp: baseStats.hp,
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
                      getShakeClass(minion.uid)
                    } ${
                      isPassiveActive && passiveStyle
                        ? passiveStyle.cardHighlightClass
                        : isTarget
                        ? 'border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.85)] cursor-pointer'
                        : minion.shield
                        ? 'border-[#F6E2A5] ring-2 ring-cyan-300/80 shadow-[0_0_16px_rgba(56,189,248,0.55),0_0_8px_rgba(246,226,165,0.45)]'
                        : minion.taunt
                        ? 'border-[#E5C16C] shadow-[0_0_12px_rgba(229,193,108,0.45)]'
                        : 'border-slate-600/80'
                    }`}
                  >
                    {isPassiveActive && passiveHighlight && passiveStyle && (
                      <>
                        <div
                          aria-hidden="true"
                          style={passiveStyle.auraStyle}
                          className="arena-passive-aura pointer-events-none absolute -inset-1.5 z-10 rounded-[14px] border-2"
                        />
                        <PassiveActivationBadge
                          badge={passiveHighlight.pillLabel}
                          effectType={passiveHighlight.effectType}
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
                      {minion.appliedAccessories?.includes('amizade_rara') && (
                        <>
                          <img
                            src="/cards/amizade.webp"
                            alt=""
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-center mix-blend-screen ${
                              minion.appliedAccessorySynergy ? 'opacity-30' : 'opacity-25'
                            }`}
                          />
                          <span
                            title={
                              minion.appliedAccessorySynergy
                                ? 'Amizade · Sinergia Yago + Victor'
                                : 'Acessório Amizade ativo'
                            }
                            aria-label="Acessório Amizade ativo"
                            data-testid={`minion-accessory-badge-${minion.uid}`}
                            className={`pointer-events-none absolute bottom-1 right-1 z-10 w-4 h-4 rounded-full flex items-center justify-center border shadow ${
                              minion.appliedAccessorySynergy
                                ? 'bg-amber-950/90 border-[#FDE68A] text-[#FDE68A] shadow-[0_0_6px_rgba(253,230,138,0.85)]'
                                : 'bg-sky-950/90 border-sky-300/80 text-sky-200'
                            }`}
                          >
                            <Heart className="w-2.5 h-2.5 fill-current" />
                          </span>
                        </>
                      )}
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
          </>
        )}
      </div>

      {/* 3. FAIXA CENTRAL: Trilho metálico horizontal + Placa de Turno + Botão metálico ENCERRAR TURNO */}
      <div
        data-testid="arena-band-center"
        className="h-[40px] shrink-0 flex items-center justify-between gap-2 relative z-20 px-0.5"
      >
        <ArenaCenterRail isPlayerTurn={match.activeSide === 'player'} />

        <ArenaChamferPlate
          shape="md"
          tone={match.activeSide === 'player' ? 'default' : 'rose'}
          surface="deep"
          className="relative z-10 h-[30px] ml-2"
          innerClassName="px-2.5 flex items-center gap-1.5"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              match.activeSide === 'player'
                ? isAnimating
                  ? 'bg-amber-300 animate-pulse shadow-[0_0_8px_#FBBF24]'
                  : 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]'
                : 'bg-rose-400 animate-pulse shadow-[0_0_8px_#FB7185]'
            }`}
          />
          <span className="text-[10.5px] font-bold tracking-wider uppercase text-[#F6E2A5] whitespace-nowrap">
            {match.activeSide === 'player'
              ? 'SEU TURNO'
              : isPvpMatch
              ? 'TURNO DO OPONENTE'
              : 'TURNO INIMIGO'}
          </span>
          {isPvpMatch && (
            <span
              data-testid="pvp-turn-timer"
              className={`font-mono-num text-[10px] font-extrabold leading-none flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                pvpTurnSecondsLeft <= 10
                  ? 'text-rose-200 border-rose-400/80 bg-rose-950/80 animate-pulse'
                  : pvpTurnSecondsLeft <= 15
                  ? 'text-amber-200 border-amber-400/70 bg-amber-950/70'
                  : 'text-sky-200 border-sky-400/50 bg-[#0A142C]/80'
              }`}
            >
              <Clock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              {pvpTurnSecondsLeft}s
            </span>
          )}
          <span className="font-mono-num text-[9.5px] text-slate-400 leading-none">
            T{match.turnNumber}
          </span>
        </ArenaChamferPlate>

        <button
          type="button"
          data-testid="end-turn-button"
          disabled={!isPlayerTurn}
          onClick={(e) => {
            e.stopPropagation();
            handleEndTurn();
          }}
          className={`relative z-10 mr-2 h-[32px] cursor-pointer transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed ${
            isPlayerTurn && !hasActionsLeft
              ? 'drop-shadow-[0_0_12px_rgba(246,226,165,0.72)]'
              : 'arena-plate-shadow'
          }`}
        >
          <span
            className={`arena-clip-chamfer-md block w-full h-full ${
              isPlayerTurn && !hasActionsLeft
                ? 'arena-plate-frame-gold'
                : 'arena-plate-frame'
            }`}
          >
            <span
              className={`arena-clip-chamfer-md flex items-center justify-center w-full h-full px-3.5 font-bold text-[10.5px] uppercase tracking-wider whitespace-nowrap transition-colors ${
                isPlayerTurn && !hasActionsLeft
                  ? 'arena-plate-surface-gold text-[#070913]'
                  : 'arena-plate-surface text-[#F6E2A5] hover:brightness-125'
              }`}
            >
              Encerrar Turno
            </span>
          </span>
        </button>
      </div>

      {/* 4. FAIXA CAMPO ALIADO: Moldura sutil + Até 4 cartas + dropzone 2º toque */}
      <div
        data-testid="arena-band-player-board"
        onClick={(e) => {
          if (selectedHandCard) {
            e.stopPropagation();
            handleBoardDropTap();
          }
        }}
        className={`flex-1 min-h-0 my-0.5 rounded-xl flex flex-col items-center justify-center py-1 transition-all relative z-10 ${
          isNoCardsCause && loserSide === 'player'
            ? 'bg-rose-950/25 border-2 border-rose-400/80 arena-no-cards-pulse'
            : canPlaySelectedHandCard
            ? 'bg-sky-500/12 border border-sky-400/80 shadow-[inset_0_0_24px_rgba(56,189,248,0.18)] cursor-pointer'
            : 'arena-field-frame'
        }`}
      >
        <ArenaFieldCorners accent={canPlaySelectedHandCard ? 'cyan' : 'subtle'} />
        <BoardSynergyIndicator
          side="player"
          synergies={match.player.activeSynergies}
          activeTooltipKey={activeSynergyTooltip}
          onToggleTooltip={setActiveSynergyTooltip}
          className="absolute left-1.5 bottom-1 z-20 flex items-center gap-1 flex-wrap max-w-[92%]"
        />
        {canPlaySelectedHandCard && (
          <div className="pointer-events-none absolute top-1.5 inset-x-0 flex justify-center z-20">
            <ArenaChamferPlate
              shape="sm"
              tone="cyan"
              surface="cyan"
              shadow={false}
              innerClassName="px-3 py-0.5 flex items-center justify-center"
            >
              <span className="text-[10.5px] font-bold text-sky-100 whitespace-nowrap">
                {selectedHandCard?.isCoin || (selectedHandCard && isHandCardAccessory(selectedHandCard))
                  ? 'Toque no campo para ativar'
                  : 'Toque no campo para baixar'}
              </span>
            </ArenaChamferPlate>
          </div>
        )}

        {match.player.board.length === 0 ? (
          <p className="pointer-events-none relative z-10 text-[10.5px] uppercase tracking-[0.14em] text-slate-400/70 font-medium text-center px-4">
            {canPlaySelectedHandCard ? '' : 'Seu campo está vazio'}
          </p>
        ) : (
          <div className="relative z-10 flex items-center justify-center gap-2 w-full">
            <AnimatePresence>
              {match.player.board.map((minion) => {
                const isReady = isPlayerTurn && !minion.sleeping && !minion.hasAttackedThisTurn;
                const effAtk = getEffectiveAttack(minion, {
                  board: match.player.board,
                  isAttacking: isReady,
                });
                const baseStats = getCardBaseCompactStats(minion.card, minion.stage);
                const hasAtkBonus = effAtk > baseStats.attack;
                const isHpDamaged = minion.hp < minion.maxHp;
                const hasHpBonus = !isHpDamaged && minion.hp > baseStats.hp;
                const isSelected = selectedAttackerUid === minion.uid;
                const unitEvent = latestUnitEvent(minion.uid);
                const isPassiveActive = passiveHighlight?.sourceUid === minion.uid;
                const passiveStyle =
                  isPassiveActive && passiveHighlight
                    ? PASSIVE_EFFECT_STYLES[passiveHighlight.effectType]
                    : null;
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
                        ? passiveHighlight?.phase === 'activation'
                          ? 1.1
                          : 1.05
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
                        baseAttack: baseStats.attack,
                        baseHp: baseStats.hp,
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
                        baseAttack: baseStats.attack,
                        baseHp: baseStats.hp,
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
                      getShakeClass(minion.uid)
                    } ${
                      isPassiveActive && passiveStyle
                        ? passiveStyle.cardHighlightClass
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
                    {isPassiveActive && passiveHighlight && passiveStyle && (
                      <>
                        <div
                          aria-hidden="true"
                          style={passiveStyle.auraStyle}
                          className="arena-passive-aura pointer-events-none absolute -inset-1.5 z-10 rounded-[14px] border-2"
                        />
                        <PassiveActivationBadge
                          badge={passiveHighlight.pillLabel}
                          effectType={passiveHighlight.effectType}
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
                      {minion.appliedAccessories?.includes('amizade_rara') && (
                        <>
                          <img
                            src="/cards/amizade.webp"
                            alt=""
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-center mix-blend-screen ${
                              minion.appliedAccessorySynergy ? 'opacity-30' : 'opacity-25'
                            }`}
                          />
                          <span
                            title={
                              minion.appliedAccessorySynergy
                                ? 'Amizade · Sinergia Yago + Victor'
                                : 'Acessório Amizade ativo'
                            }
                            aria-label="Acessório Amizade ativo"
                            data-testid={`minion-accessory-badge-${minion.uid}`}
                            className={`pointer-events-none absolute bottom-1 right-1 z-10 w-4 h-4 rounded-full flex items-center justify-center border shadow ${
                              minion.appliedAccessorySynergy
                                ? 'bg-amber-950/90 border-[#FDE68A] text-[#FDE68A] shadow-[0_0_6px_rgba(253,230,138,0.85)]'
                                : 'bg-sky-950/90 border-sky-300/80 text-sky-200'
                            }`}
                          >
                            <Heart className="w-2.5 h-2.5 fill-current" />
                          </span>
                        </>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>

                    <div className="px-2 pt-0.5 pb-2.5 bg-[#0D1328] rounded-b-[9px] text-center">
                      <p className="font-display text-[9.5px] leading-tight font-bold text-[#F6E2A5] truncate">
                        {minion.name}
                      </p>
                    </div>

                    {/* Attack & Life Medallions */}
                    <span
                      data-buffed={hasAtkBonus ? 'true' : 'false'}
                      className={`absolute -bottom-2.5 -left-1.5 w-[22px] h-[22px] rounded-full border flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow ${
                        hasAtkBonus
                          ? 'bg-gradient-to-b from-emerald-500 to-emerald-800 border-[#FDE68A] text-[#ECFDF5] ring-1 ring-emerald-300/80 shadow-[0_0_10px_rgba(52,211,153,0.7)]'
                          : 'bg-gradient-to-b from-[#E5C16C] to-[#785313] border-[#FFF0C2] text-white'
                      }`}
                    >
                      {effAtk}
                    </span>
                    <span
                      data-buffed={hasHpBonus ? 'true' : 'false'}
                      className={`absolute -bottom-2.5 -right-1.5 w-[22px] h-[22px] rounded-full border flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow ${
                        isHpDamaged
                          ? 'bg-rose-700 border-[#F6E2A5] text-white'
                          : hasHpBonus
                          ? 'bg-gradient-to-b from-emerald-500 to-teal-800 border-[#FDE68A] text-[#ECFDF5] ring-1 ring-emerald-300/80 shadow-[0_0_10px_rgba(52,211,153,0.7)]'
                          : 'bg-red-600 border-[#F6E2A5] text-white'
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

      {/* 5. FAIXA BASE: Placa chanfrada ancorada ao Cristal de Vida + Contador de Deck + Mão em Leque */}
      <footer
        data-testid="arena-band-player"
        className="min-h-[184px] shrink-0 flex flex-col justify-end gap-0.5 pt-0.5 relative z-10 overflow-visible"
      >
        {/* Linha HUD do jogador: Bloco Cristal+Poder (esquerda) + Filete metálico + Micro-placa Deck (direita) */}
        <div className="relative flex items-start justify-between gap-2 px-0.5 shrink-0 overflow-visible">
          {/* Filete metálico discreto ligando a placa de Poder à micro-placa de Deck */}
          <ArenaHorizontalFillet
            className="absolute inset-x-10 top-[24px] z-0 opacity-75"
            showCenterDiamond={false}
          />

          {/* Bloco visual único à esquerda: Cristal de Vida encaixado na ponta da placa chanfrada de Poder */}
          <div className="relative z-10 flex items-start min-w-0">
            {/* Ponta esquerda: Cristal de Vida facetado + micro-etiqueta chanfrada de delta (-N / +N) */}
            <div className="relative z-20 shrink-0 flex flex-col items-center">
              <div
                data-anim-uid="player_hero"
                className={`relative shrink-0 ${getShakeClass('player_hero')}`}
              >
                <HeroHpGem
                  hp={match.player.heroHp}
                  maxHp={match.player.maxHeroHp}
                  isDefeated={isHpZeroCause && loserSide === 'player'}
                  testId="player-hero-hp"
                  label="Seu Herói"
                />
              </div>
              <div className="h-[16px] mt-0.5 flex items-center justify-center pointer-events-none tabular-nums">
                {playerHeroEvent && (
                  <FloatingCombatBadge
                    event={playerHeroEvent}
                    inline
                    variant="chamfer"
                    className=""
                  />
                )}
              </div>
            </div>

            {/* Placa angular estendendo-se para a direita a partir do Cristal */}
            <ArenaChamferPlate
              shape="leftDock"
              tone="default"
              surface="default"
              className="relative z-10 -ml-3.5 mt-[4px] min-w-[144px] max-w-[238px]"
              innerClassName="pl-5 pr-3 py-1.5 flex items-center min-w-0"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F6E2A5]/50 to-transparent"
              />
              <PowerCrystalsHud
                mana={match.player.mana}
                maxMana={match.player.maxMana}
                testId="player-mana-counter"
                ariaLabel="Cristais de Poder"
              />
            </ArenaChamferPlate>
          </div>

          {/* Balão de reação rápida do jogador (PvP Realtime) */}
          <AnimatePresence>
            {isPvpMatch && playerEmote && (
              <motion.div
                key={playerEmote.id}
                data-testid="pvp-player-emote-bubble"
                initial={
                  detectPrefersReducedMotion()
                    ? { opacity: 0 }
                    : { opacity: 0, y: 4, scale: 0.92 }
                }
                animate={
                  detectPrefersReducedMotion()
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0, scale: 1 }
                }
                exit={{ opacity: 0 }}
                transition={{ duration: detectPrefersReducedMotion() ? 0.14 : 0.2 }}
                className="pointer-events-none absolute bottom-full left-1 mb-1 z-40"
              >
                <ArenaChamferPlate
                  shape="sm"
                  tone="gold"
                  surface="deep"
                  shadow
                  innerClassName="px-2.5 py-1 flex items-center gap-1.5"
                >
                  <span className="text-sm leading-none" aria-hidden="true">
                    {playerEmote.emote.emoji}
                  </span>
                  <span className="text-[11px] font-bold text-[#F6E2A5] whitespace-nowrap">
                    {playerEmote.emote.label}
                  </span>
                </ArenaChamferPlate>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Ações direitas do HUD: Botão discreto de Emote (apenas PvP) + Micro-placa de Deck */}
          <div className="relative z-20 flex items-center gap-1.5 shrink-0 mt-[8px]">
            {isPvpMatch && !match.winner && (
              <div className="relative">
                <button
                  type="button"
                  data-testid="pvp-emote-trigger-btn"
                  aria-label={
                    emoteCooldownSeconds > 0
                      ? `Reações em recarga (${emoteCooldownSeconds}s)`
                      : 'Enviar reação rápida'
                  }
                  aria-expanded={emoteMenuOpen}
                  onClick={(e) => {
                    e.stopPropagation();
                    soundFx.playClick();
                    setEmoteMenuOpen((prev) => !prev);
                  }}
                  className="arena-clip-chamfer-sm arena-plate-frame-cyan w-[32px] h-[28px] shrink-0 cursor-pointer transition-transform active:scale-95"
                >
                  <span
                    className={`arena-clip-chamfer-sm w-full h-full flex items-center justify-center transition-colors ${
                      emoteMenuOpen
                        ? 'bg-sky-400 text-[#070913]'
                        : emoteCooldownSeconds > 0
                        ? 'bg-[#0E1833] text-slate-400'
                        : 'bg-[#0F1E3F] hover:bg-[#193060] text-sky-300'
                    }`}
                  >
                    {emoteCooldownSeconds > 0 ? (
                      <span className="font-mono-num text-[11px] font-extrabold leading-none">
                        {emoteCooldownSeconds}
                      </span>
                    ) : (
                      <Smile className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </span>
                </button>

                <AnimatePresence>
                  {emoteMenuOpen && (
                    <motion.div
                      data-testid="pvp-emote-popover"
                      role="menu"
                      aria-label="Reações rápidas PvP"
                      initial={
                        detectPrefersReducedMotion()
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6, scale: 0.94 }
                      }
                      animate={
                        detectPrefersReducedMotion()
                          ? { opacity: 1 }
                          : { opacity: 1, y: 0, scale: 1 }
                      }
                      exit={{ opacity: 0 }}
                      transition={{ duration: detectPrefersReducedMotion() ? 0.12 : 0.16 }}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-full right-0 mb-1.5 z-50 w-[236px]"
                    >
                      <ArenaChamferPlate
                        shape="sm"
                        tone="cyan"
                        surface="deep"
                        shadow
                        innerClassName="p-1.5 grid grid-cols-2 gap-1.5"
                      >
                        {PVP_EMOTES.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            data-testid={`pvp-emote-option-${item.id}`}
                            disabled={emoteCooldownSeconds > 0}
                            onClick={() => handleSendEmote(item.id)}
                            className="rounded-md bg-[#121D3D] hover:bg-[#1C2E5E] border border-sky-400/35 px-2 py-1.5 flex items-center gap-1.5 text-left text-[11px] font-bold text-slate-100 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <span className="text-sm leading-none shrink-0" aria-hidden="true">
                              {item.emoji}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </button>
                        ))}
                      </ArenaChamferPlate>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <DeckCountBadge
              count={match.player.deck.length}
              isHighlighted={isNoCardsCause && loserSide === 'player'}
            />
          </div>
        </div>

        {/* Hand Fan (internal badges, no bleed/clipping, 2-tap play preserved) */}
        <div
          data-testid="player-hand-fan"
          className="min-h-[134px] w-full flex items-end justify-center relative pt-5 pb-2 px-2.5 overflow-visible"
        >
          {match.player.hand.map((hc, idx) => {
            const len = match.player.hand.length;
            const isAccessory = isHandCardAccessory(hc);
            const handBaseStats =
              !hc.isCoin && !isAccessory && hc.card
                ? getCardBaseCompactStats(hc.card, hc.stage)
                : null;
            const isHandAtkBuffed = Boolean(
              handBaseStats && hc.attack > handBaseStats.attack
            );
            const isHandHpBuffed = Boolean(
              handBaseStats && hc.hp > handBaseStats.hp
            );
            const playable = isPlayerTurn && canPlayHandCard(match.player, hc);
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
                  if (isCoinTossing || isAnimating) return;
                  dragHandRef.current = { uid: hc.uid, startY: e.clientY };
                }}
                onPointerMove={(e) => {
                  if (isAnimating) {
                    dragHandRef.current = null;
                    return;
                  }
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
                  if (isCoinTossing || isAnimating) return;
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

                    {/* Internal Bottom Stat Badges (ATK / HP) or Accessory Seal */}
                    {isAccessory ? (
                      <div className="px-[3px] pb-[3px] pt-[1px] bg-[#0A1328] flex items-center justify-center relative z-10 shrink-0">
                        <span className="w-full text-center rounded-full bg-sky-950/90 border border-sky-300/70 px-1 py-[1px] text-[7.5px] font-extrabold uppercase tracking-wider text-sky-200 leading-tight truncate">
                          Acessório
                        </span>
                      </div>
                    ) : (
                      <div className="px-[3px] pb-[3px] pt-[1px] bg-[#0A0F20] flex items-center justify-between relative z-10 shrink-0">
                        <span
                          data-buffed={isHandAtkBuffed ? 'true' : 'false'}
                          aria-label={`Ataque ${hc.attack}`}
                          className={`min-w-[18px] h-[16px] px-1 rounded-full border flex items-center justify-center font-mono-num text-[9.5px] font-extrabold leading-none shadow-sm ${
                            isHandAtkBuffed
                              ? 'bg-gradient-to-b from-emerald-500 to-emerald-800 border-[#FDE68A] text-[#ECFDF5] ring-1 ring-emerald-300/80 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                              : 'bg-gradient-to-b from-[#E5C16C] to-[#785313] border-[#FFF0C2] text-white'
                          }`}
                        >
                          {hc.attack}
                        </span>
                        <span
                          data-buffed={isHandHpBuffed ? 'true' : 'false'}
                          aria-label={`Vida ${hc.hp}`}
                          className={`min-w-[18px] h-[16px] px-1 rounded-full border flex items-center justify-center font-mono-num text-[9.5px] font-extrabold leading-none shadow-sm ${
                            isHandHpBuffed
                              ? 'bg-gradient-to-b from-emerald-500 to-teal-800 border-[#FDE68A] text-[#ECFDF5] ring-1 ring-emerald-300/80 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                              : 'bg-red-600 border-[#F6E2A5] text-white'
                          }`}
                        >
                          {hc.hp}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </footer>

      {/* Active Combat & Passive FX Layer (SVG + GPU transform/opacity, pointer-events: none) */}
      <AnimatePresence>
        {activeProjectiles.length > 0 && (
          <ArenaProjectileLayer
            key={`proj-batch-${activeProjectiles[0].id}`}
            projectiles={activeProjectiles}
          />
        )}
      </AnimatePresence>
      {activeSelfChannels.map((chan) => (
        <ArenaSelfChannelOverlay key={chan.id} channel={chan} />
      ))}
      {activeImpacts.map((imp) => (
        <ArenaImpactOverlay key={imp.id} impact={imp} />
      ))}
      <AnimatePresence>
        {passivePopups.map((popup) => (
          <PassiveFloatingNumberOverlay key={popup.id} popup={popup} />
        ))}
      </AnimatePresence>
      <AccessoryActivationOverlay activation={accessoryActivation} />

      {/* 1º Toque na Mão -> Preview Flutuante Compacto acima da mão */}
      <AnimatePresence>
        {selectedHandCard && !previewCard && !isCoinTossing && !isAnimating && (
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
                    {isHandCardAccessory(selectedHandCard) && (
                      <span className="rounded bg-sky-950/90 border border-sky-300/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-200">
                        Acessório
                      </span>
                    )}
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
                {!selectedHandCard.isCoin && !isHandCardAccessory(selectedHandCard) && (() => {
                  const selBase = selectedHandCard.card
                    ? getCardBaseCompactStats(selectedHandCard.card, selectedHandCard.stage)
                    : null;
                  const atkDelta = selBase ? selectedHandCard.attack - selBase.attack : 0;
                  const hpDelta = selBase ? selectedHandCard.hp - selBase.hp : 0;
                  return (
                    <div className="flex items-center gap-1 font-mono-num text-xs font-extrabold">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 ${
                          atkDelta > 0
                            ? 'bg-emerald-950/90 border-emerald-400/85 text-emerald-200'
                            : 'bg-amber-950/90 border-[#E5C16C]/70 text-[#FDE68A]'
                        }`}
                      >
                        <Sword className="w-3 h-3" />
                        {selectedHandCard.attack}
                        {atkDelta > 0 && (
                          <span className="text-[10px] text-[#FDE68A]">(+{atkDelta})</span>
                        )}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 ${
                          hpDelta > 0
                            ? 'bg-emerald-950/90 border-emerald-400/85 text-emerald-200'
                            : 'bg-rose-950/90 border-rose-400/70 text-rose-200'
                        }`}
                      >
                        ♥ {selectedHandCard.hp}
                        {hpDelta > 0 && (
                          <span className="text-[10px] text-[#FDE68A]">(+{hpDelta})</span>
                        )}
                      </span>
                    </div>
                  );
                })()}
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
                  : isHandCardAccessory(selectedHandCard)
                  ? '2º toque no campo aliado para ativar este acessório'
                  : '2º toque no campo aliado para baixar esta carta'
                : !isPlayerTurn
                ? 'Aguarde seu turno para jogar'
                : isHandCardAccessory(selectedHandCard) && match.player.board.length < 1
                ? 'Exige ao menos 1 aliado em campo para ativar'
                : !selectedHandCard.isCoin &&
                  !isHandCardAccessory(selectedHandCard) &&
                  match.player.board.length >= MAX_BOARD_SIZE
                ? 'Campo cheio (máximo de 4 cartas em mesa)'
                : `Poder insuficiente (precisa de ${selectedHandCard.cost} Poder)`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Coin Toss Overlay (Cara ou Coroa no início da partida — travado até confirmação) */}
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
                    ? 'Cara ou Coroa...'
                    : match.firstSide === 'player'
                    ? 'Você começa em 1º!'
                    : 'Inimigo começa em 1º!'}
                </p>
                <p className="text-xs text-slate-200 leading-snug">
                  {coinTossPhase === 'flipping'
                    ? 'Decidindo a ordem de turno (50/50)'
                    : match.firstSide === 'player'
                    ? `3 cartas iniciais · ${match.player.mana}/${match.player.maxMana} Poder`
                    : match.player.maxMana > 0
                    ? `Você recebeu 4 cartas + Cristal de Poder (+${match.player.maxMana} Poder inicial)`
                    : 'Você recebeu 4 cartas + Cristal de Poder (+1 Poder)'}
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

              {!previewCard.isCoin && (() => {
                const atkDelta =
                  typeof previewCard.baseAttack === 'number'
                    ? previewCard.attack - previewCard.baseAttack
                    : 0;
                const hpDelta =
                  typeof previewCard.baseHp === 'number'
                    ? previewCard.hp - previewCard.baseHp
                    : 0;
                return (
                  <div className="flex items-center gap-3 font-mono-num text-xs text-slate-200">
                    <span className="text-sky-300 font-bold">Poder {previewCard.cost}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        atkDelta > 0 ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      <Sword className="w-3.5 h-3.5" /> {previewCard.attack}
                      {atkDelta > 0 && (
                        <span className="text-[11px] text-[#FDE68A]">(+{atkDelta})</span>
                      )}
                    </span>
                    <span
                      className={`font-bold ${
                        hpDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      HP {previewCard.hp}
                      {hpDelta > 0 && (
                        <span className="ml-1 text-[11px] text-[#FDE68A]">(+{hpDelta})</span>
                      )}
                    </span>
                  </div>
                );
              })()}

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

      {/* Tempo 1 — Banner da Causa (SEM CARTAS DISPONÍVEIS) sobre a mesa */}
      <AnimatePresence>
        {isNoCardsCause && (
          <motion.div
            key="end-cause-no-cards"
            data-testid="end-cause-no-cards-pill"
            initial={{ opacity: 0, scale: 0.9, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 z-40 flex justify-center px-4"
          >
            <ArenaChamferPlate
              shape="md"
              tone="rose"
              surface="rose"
              shadow
              innerClassName="px-4 py-2 flex items-center gap-2"
            >
              <Layers className="w-4 h-4 text-rose-200 shrink-0" aria-hidden="true" />
              <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.12em] text-rose-100 whitespace-nowrap">
                Sem cartas disponíveis
              </span>
            </ArenaChamferPlate>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bloqueio de input durante Tempo 1 (mantém a mesa visível) */}
      {isCausePhase && (
        <div
          aria-hidden="true"
          data-testid="end-cause-input-blocker"
          className="fixed inset-0 z-30 bg-black/15"
        />
      )}

      {/* Aviso de status PvP (reconexão / timeout) */}
      <AnimatePresence>
        {pvpStatusNotice && (
          <motion.div
            key="pvp-status-notice"
            data-testid="pvp-status-notice"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] rounded-full bg-[#0C142B]/95 border border-sky-400/65 px-3.5 py-1.5 text-[11px] font-bold text-sky-100 shadow-lg backdrop-blur-xs whitespace-nowrap"
          >
            {pvpStatusNotice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmação de desistência PvP */}
      {pvpConcedeConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar desistência PvP"
          data-testid="pvp-concede-dialog"
          className="fixed inset-0 z-50 bg-[#040712]/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xs rounded-2xl bg-[#0C1226] border border-rose-500/65 p-5 space-y-4 text-center shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#F6E2A5]">
              Desistir da partida?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Seu oponente vencerá o duelo imediatamente. Partidas PvP concedem 0 moedas e 0 XP.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPvpConcedeConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 text-xs font-bold border border-slate-600/80 cursor-pointer"
              >
                Continuar
              </button>
              <button
                type="button"
                data-testid="pvp-confirm-concede-btn"
                onClick={handleConfirmPvpConcede}
                className="min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Desistir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação de saída/desistência na Torre Infinita */}
      {towerExitConfirmOpen && isTowerMatch && activeTowerRun && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Opções de saída da Torre Infinita"
          data-testid="tower-exit-dialog"
          className="fixed inset-0 z-50 bg-[#040712]/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xs rounded-2xl bg-[#0C1226] border border-[#C89B3C]/65 p-5 space-y-3.5 text-center shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#F6E2A5]">
              Andar {activeTowerRun.currentFloor} da Torre
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Você pode pausar e continuar depois (com o progresso salvo) ou desistir desta run.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setTowerExitConfirmOpen(false)}
                className="min-h-[40px] rounded-xl bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-extrabold cursor-pointer transition-colors"
              >
                Continuar batalhando
              </button>
              <button
                type="button"
                data-testid="tower-pause-exit-btn"
                onClick={exitBattle}
                className="min-h-[40px] rounded-xl bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 text-xs font-bold border border-slate-600/80 cursor-pointer transition-colors"
              >
                Salvar e voltar ao lobby
              </button>
              <button
                type="button"
                data-testid="tower-confirm-abandon-btn"
                onClick={handleAbandonTowerRun}
                className="min-h-[38px] rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer transition-colors"
              >
                Desistir da run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tempo 2 — Modal de Escolha de Buff da Torre (ao vencer um andar) */}
      {endingPhase === 'modal' && outcome?.isTower && outcome.won && towerBuffModalRun && (
        <TowerBuffModal
          run={towerBuffModalRun}
          onConfirmBuff={handleConfirmTowerBuff}
          onSaveAndExit={handleSaveTowerBuffAndExit}
        />
      )}

      {/* Tempo 2 — Modal Final (Vitória / Derrota) */}
      {endingPhase === 'modal' && outcome && !(outcome.isTower && outcome.won && towerBuffModalRun) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resultado da Batalha"
          data-testid="end-battle-modal"
          className="fixed inset-0 z-50 bg-[#040712]/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <ArenaChamferPlate
            shape="md"
            tone={outcome.won ? 'gold' : 'rose'}
            surface="deep"
            shadow
            className="w-full max-w-[340px] max-h-[calc(100dvh-2rem)]"
            innerClassName="p-5 space-y-4 text-center overflow-y-auto max-h-[calc(100dvh-2rem-3px)]"
          >
            <div
              className={`w-12 h-12 mx-auto rounded-xl border flex items-center justify-center ${
                outcome.won
                  ? 'bg-[#1C180A] border-[#F6E2A5] text-[#F6E2A5] shadow-[0_0_18px_rgba(246,226,165,0.28)]'
                  : 'bg-[#2B0E18] border-rose-400/90 text-rose-300 shadow-[0_0_18px_rgba(244,63,94,0.28)]'
              }`}
            >
              {outcome.won ? (
                <Trophy className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Skull className="w-6 h-6" aria-hidden="true" />
              )}
            </div>

            <div className="space-y-1">
              <h2
                data-testid="end-battle-title"
                className={`font-display text-2xl font-extrabold tracking-wide ${
                  outcome.won ? 'text-[#F6E2A5]' : 'text-rose-200'
                }`}
              >
                {outcome.won ? 'VITÓRIA!' : 'DERROTA'}
              </h2>
              <p
                data-testid="end-battle-reason"
                className="text-sm font-semibold text-slate-100 leading-snug"
              >
                {getEndReasonSubtitle(outcome.reason, outcome.won)}
              </p>
              <p className="text-[11px] text-slate-400 font-mono-num">
                {outcome.opponentName ?? opponentDisplayName} · {outcome.turns} turnos
              </p>
            </div>

            {(outcome.unlockedCreatorCard || outcome.unlockedCreatorSerial) && (
              <div className="rounded-lg bg-[#1D1508] border border-[#F6E2A5] p-3 text-left space-y-1">
                <p className="text-xs font-bold text-[#F6E2A5] flex items-center gap-1.5">
                  <Award className="w-4 h-4 shrink-0" />
                  EDIÇÃO DO CRIADOR • T1 DESBLOQUEADA!
                </p>
                <p className="text-xs text-slate-200">
                  {outcome.unlockedCreatorSerial
                    ? `Promo Mítica #${String(outcome.unlockedCreatorSerial).padStart(3, '0')} adicionada à coleção!`
                    : profile?.isTestAccount
                    ? 'Promo Mítica adicionada (conta de testes — sem número oficial de série).'
                    : 'Promo Mítica adicionada à coleção!'}
                </p>
              </div>
            )}

            {outcome.won && outcome.isTrainingReplay && (
              <div className="rounded-lg bg-emerald-950/50 border border-emerald-500/45 p-2 text-[11px] text-emerald-200 flex items-center justify-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Recompensa já resgatada — Modo Treino</span>
              </div>
            )}

            {outcome.isPvp ? (
              <div
                data-testid="pvp-friendly-reward-label"
                className="rounded-lg bg-[#070B18] border border-sky-400/45 p-3 text-xs font-bold text-sky-200"
              >
                0 moedas · 0 XP (Duelo Amistoso)
              </div>
            ) : outcome.isDraft ? (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="end-battle-replay-btn"
                  onClick={handleStartNewDraftAfterMatch}
                  className="min-h-[44px] rounded-lg font-bold text-xs px-3 bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] cursor-pointer transition-colors"
                >
                  Novo Draft
                </button>
                <button
                  type="button"
                  data-testid="end-battle-ok-btn"
                  onClick={exitBattle}
                  className="min-h-[44px] rounded-lg bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 font-semibold text-xs px-3 border border-slate-600/80 cursor-pointer transition-colors"
                >
                  OK
                </button>
              </div>
            ) : outcome.isTower ? (
              <div
                data-testid="tower-end-reward-label"
                className="rounded-lg bg-[#070B18] border border-[#E5C16C]/50 p-3 space-y-1 text-center"
              >
                <p className="text-xs font-bold text-[#F6E2A5]">
                  Torre Infinita · Andar {outcome.towerFloor ?? 1}
                </p>
                <p className="text-[11px] font-semibold text-slate-200">
                  Andares vencidos: {outcome.towerFloorsCleared ?? 0}
                  {outcome.towerBestFloor && outcome.towerBestFloor > 0
                    ? ` · Melhor: Andar ${outcome.towerBestFloor}`
                    : ''}
                </p>
                <p className="text-[11px] font-semibold text-sky-200">
                  0 moedas extras · Conta para Missões
                </p>
              </div>
            ) : outcome.isDraft ? (
              <div
                data-testid="draft-end-reward-label"
                className="rounded-lg bg-[#070B18] border border-[#E5C16C]/50 p-3 space-y-1 text-center"
              >
                <p className="text-xs font-bold text-[#F6E2A5]">Draft Aleatório</p>
                <p className="text-[11px] font-semibold text-sky-200">
                  0 moedas extras · Conta para Missões
                </p>
              </div>
            ) : outcome.isWeeklyMutator ? (
              <div
                data-testid="weekly-mutator-reward-label"
                className="rounded-lg bg-[#070B18] border border-[#E5C16C]/50 p-3 space-y-1 text-center"
              >
                {outcome.mutatorName && (
                  <p className="text-xs font-bold text-[#F6E2A5]">
                    Mutador: {outcome.mutatorName}
                  </p>
                )}
                <p className="text-[11px] font-semibold text-sky-200">
                  0 moedas extras · Conta para Missões
                </p>
                {outcome.won && (
                  <p className="text-[11px] font-mono-num text-emerald-300">
                    Concluído em {formatPveRoundsLabel(outcome.turns)}
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 font-mono-num">
                <div className="rounded-lg bg-[#070B18] border border-slate-700/80 p-2">
                  <p className="text-[10px] text-slate-400">Moedas</p>
                  <p className="text-sm font-bold text-[#E5C16C]">+{outcome.rewardCoins}</p>
                </div>
                <div className="rounded-lg bg-[#070B18] border border-slate-700/80 p-2">
                  <p className="text-[10px] text-slate-400">XP</p>
                  <p className="text-sm font-bold text-sky-300">+{outcome.rewardXp}</p>
                </div>
              </div>
            )}

            {outcome.isPvp ? (
              <div className="space-y-2.5 pt-1">
                {rematchStatus === 'opponent_requested' && (
                  <div
                    data-testid="pvp-rematch-request-banner"
                    className="rounded-lg bg-emerald-950/60 border border-emerald-400/65 px-3 py-2 text-xs font-bold text-emerald-200"
                  >
                    Oponente pediu revanche!
                  </div>
                )}

                {rematchStatus === 'declined' && (
                  <div
                    data-testid="pvp-rematch-declined-banner"
                    className="rounded-lg bg-slate-900/80 border border-slate-600/80 px-3 py-2 text-xs font-semibold text-slate-300"
                  >
                    Oponente saiu da sala.
                  </div>
                )}

                {rematchError && (
                  <p
                    role="alert"
                    data-testid="pvp-rematch-error"
                    className="text-[11px] font-semibold text-rose-200 leading-snug"
                  >
                    {rematchError}
                  </p>
                )}

                {rematchStatus === 'declined' ? (
                  <button
                    type="button"
                    data-testid="end-battle-ok-btn"
                    onClick={handleExitPvpModal}
                    className="w-full min-h-[44px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-sm px-3 cursor-pointer transition-colors"
                  >
                    OK
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="pvp-rematch-btn"
                      disabled={
                        rematchStatus === 'waiting_opponent' ||
                        rematchStatus === 'starting'
                      }
                      onClick={handleRequestOrAcceptRematch}
                      className={`min-h-[44px] rounded-lg font-bold text-xs px-2.5 flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-75 disabled:cursor-not-allowed ${
                        rematchStatus === 'opponent_requested'
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-[#070913]'
                          : 'bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913]'
                      }`}
                    >
                      {rematchStatus === 'waiting_opponent' ||
                      rematchStatus === 'starting' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : null}
                      <span className="leading-tight">
                        {rematchStatus === 'waiting_opponent'
                          ? 'Aguardando oponente...'
                          : rematchStatus === 'opponent_requested'
                          ? 'Aceitar Revanche'
                          : rematchStatus === 'starting'
                          ? 'Iniciando...'
                          : 'Pedir Revanche'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="end-battle-ok-btn"
                      onClick={handleExitPvpModal}
                      className="min-h-[44px] rounded-lg bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 font-semibold text-xs px-3 border border-slate-600/80 cursor-pointer transition-colors"
                    >
                      OK
                    </button>
                  </div>
                )}
              </div>
            ) : outcome.isDraft ? (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="end-battle-replay-btn"
                  onClick={handleStartNewDraftAfterMatch}
                  className="min-h-[44px] rounded-lg font-bold text-xs px-3 bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] cursor-pointer transition-colors"
                >
                  Novo Draft
                </button>
                <button
                  type="button"
                  data-testid="end-battle-ok-btn"
                  onClick={exitBattle}
                  className="min-h-[44px] rounded-lg bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 font-semibold text-xs px-3 border border-slate-600/80 cursor-pointer transition-colors"
                >
                  OK
                </button>
              </div>
            ) : outcome.isTower ? (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="end-battle-replay-btn"
                  onClick={startNewTowerRun}
                  className="min-h-[44px] rounded-lg font-bold text-xs px-3 bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] cursor-pointer transition-colors"
                >
                  Nova Torre
                </button>
                <button
                  type="button"
                  data-testid="end-battle-ok-btn"
                  onClick={exitBattle}
                  className="min-h-[44px] rounded-lg bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 font-semibold text-xs px-3 border border-slate-600/80 cursor-pointer transition-colors"
                >
                  OK
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="end-battle-replay-btn"
                  onClick={() =>
                    selectedPreset &&
                    startBattle(selectedPreset, activeMutatorId ?? undefined)
                  }
                  className={`min-h-[44px] rounded-lg font-bold text-xs px-3 cursor-pointer transition-colors ${
                    outcome.won
                      ? 'bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913]'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  Jogar novamente
                </button>
                <button
                  type="button"
                  data-testid="end-battle-ok-btn"
                  onClick={exitBattle}
                  className="min-h-[44px] rounded-lg bg-[#161E3D] hover:bg-[#222E5A] text-slate-100 font-semibold text-xs px-3 border border-slate-600/80 cursor-pointer transition-colors"
                >
                  OK
                </button>
              </div>
            )}
          </ArenaChamferPlate>
        </div>
      )}
      <BattleTutorialModal open={tutorialOpen} onClose={handleCloseTutorial} />
    </section>
  );
};
