import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Gem,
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
import { getDeckReadinessGuidance } from '../game/onboarding';
import {
  MAX_BOARD_SIZE,
  chooseNextAiAction,
  createHearthstoneMatch,
  endTurn,
  executeAttack,
  getEffectiveAttack,
  getElementalBonus,
  getPassiveAtkBonus,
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
import type { BattleMode, CardDefinition, EvolutionStage, OpponentPreset, UserCardState } from '../game/types';
import { CardArtwork } from './CardArtwork';
import { ElementCrest } from './ElementBadge';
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
  secondaryType?: CardDefinition['secondaryType'];
  passiveName: string;
  passiveDesc: string;
  isCoin?: boolean;
}

const FloatingCombatBadge: React.FC<{
  event: HearthstoneEvent;
  className?: string;
}> = ({ event, className = '-top-4 left-1/2 -translate-x-1/2' }) => {
  const toneClasses =
    event.tone === 'damage' || event.tone === 'fatigue'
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
      className={`pointer-events-none absolute whitespace-nowrap font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded border shadow-lg z-30 ${toneClasses} ${className}`}
    >
      {event.text}
    </motion.span>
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
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [lungingUid, setLungingUid] = useState<string | null>(null);
  const [previewCard, setPreviewCard] = useState<PreviewCardData | null>(null);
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

  const outcomeSubmittedRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const dragHandRef = useRef<{ uid: string; startY: number } | null>(null);
  const coinTimersRef = useRef<number[]>([]);

  const clearCoinTimers = () => {
    for (const id of coinTimersRef.current) {
      window.clearTimeout(id);
    }
    coinTimersRef.current = [];
  };

  useEffect(() => {
    onBattleActiveChange?.(Boolean(selectedPreset && match));
    return () => {
      onBattleActiveChange?.(false);
    };
  }, [match, onBattleActiveChange, selectedPreset]);

  useEffect(() => () => clearCoinTimers(), []);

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

  // Step-by-step PvE AI loop with 560ms intervals (waits for coin toss completion)
  useEffect(() => {
    if (!match || match.winner || match.activeSide !== 'enemy' || coinTossPhase !== 'done') {
      return;
    }

    const timer = window.setTimeout(() => {
      const action = chooseNextAiAction(match);
      if (action.type === 'play_card') {
        soundFx.playCardFlip();
        setMatch((prev) => (prev ? playHandCard(prev, action.handUid) : prev));
      } else if (action.type === 'attack') {
        setLungingUid(action.attackerUid);
        soundFx.playAttackHit(false);
        setTimeout(() => setLungingUid(null), 260);
        setMatch((prev) =>
          prev ? executeAttack(prev, action.attackerUid, action.target) : prev
        );
      } else {
        setMatch((prev) => (prev ? endTurn(prev) : prev));
      }
    }, 560);

    return () => window.clearTimeout(timer);
  }, [coinTossPhase, match]);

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
    outcomeSubmittedRef.current = false;
    setSelectedPreset(preset);
    setOutcome(null);
    setShareCopied(false);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);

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
    const t2 = window.setTimeout(() => {
      setCoinTossPhase('done');
    }, 1750);
    coinTimersRef.current = [t1, t2];
  };

  const skipCoinToss = () => {
    clearCoinTimers();
    setCoinTossPhase('done');
  };

  const exitBattle = () => {
    clearCoinTimers();
    setCoinTossPhase('done');
    setSelectedPreset(null);
    setMatch(null);
    setOutcome(null);
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setPreviewCard(null);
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
  const isPlayerTurn = !isCoinTossing && match.activeSide === 'player' && !match.winner;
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
    soundFx.playCardFlip();
    setMatch((prev) => (prev ? playHandCard(prev, handCard.uid) : prev));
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
    setLungingUid(selectedAttacker.uid);
    soundFx.playAttackHit(
      target.type === 'minion' &&
        getElementalBonus(
          selectedAttacker.primaryType,
          match.enemy.board.find((m) => m.uid === target.uid)?.primaryType ?? 'caos'
        ) > 0
    );
    setTimeout(() => setLungingUid(null), 260);
    setMatch((prev) => (prev ? executeAttack(prev, selectedAttacker.uid, target) : prev));
    setSelectedAttackerUid(null);
  };

  const handleEndTurn = () => {
    if (!isPlayerTurn) return;
    setSelectedHandUid(null);
    setSelectedAttackerUid(null);
    setMatch((prev) => (prev ? endTurn(prev) : prev));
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
    [...match.recentEvents].reverse().find((ev) => ev.targetUid === `${side}_hero`);

  const latestUnitEvent = (uid: string) =>
    [...match.recentEvents].reverse().find((ev) => ev.targetUid === uid);

  const enemyHeroEvent = latestHeroEvent('enemy');
  const playerHeroEvent = latestHeroEvent('player');

  return (
    <section
      aria-label="Campo de Batalha"
      data-testid="hearthstone-battlefield"
      onClick={() => {
        if (selectedHandUid) setSelectedHandUid(null);
        if (selectedAttackerUid) setSelectedAttackerUid(null);
      }}
      className="h-[100dvh] w-full max-w-md mx-auto flex flex-col justify-between overflow-hidden select-none px-2.5 pt-2 pb-3 bg-[#070913] relative"
    >
      {/* 1. FAIXA TOPO: Oponente, HP Clicável, Poder e Cartas na Mão */}
      <header
        data-testid="arena-band-opponent"
        className="h-[56px] shrink-0 rounded-xl bg-[#0D1225]/95 border border-rose-500/30 px-2.5 flex items-center justify-between gap-2 relative"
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

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 rounded-md bg-[#080C1C] border border-sky-500/40 px-2 py-1">
            <Gem className="w-3 h-3 text-sky-400" />
            <span className="font-mono-num text-xs font-bold text-sky-200">
              {match.enemy.mana}/{match.enemy.maxMana}
            </span>
          </div>

          <div className="relative">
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
        className="flex-1 min-h-0 flex items-center justify-center py-1"
      >
        {match.enemy.board.length === 0 ? (
          <p className="text-[11px] text-slate-500/80 tracking-wide">Campo inimigo vazio</p>
        ) : (
          <div className="flex items-center justify-center gap-1.5 w-full">
            <AnimatePresence>
              {match.enemy.board.map((minion) => {
                const isTarget = validTargets.minionUids.includes(minion.uid);
                const effAtk = getEffectiveAttack(minion);
                const hasAtkBonus = getPassiveAtkBonus(minion) > 0;
                const elemBonus =
                  selectedAttacker && isTarget
                    ? getElementalBonus(selectedAttacker.primaryType, minion.primaryType)
                    : 0;
                const unitEvent = latestUnitEvent(minion.uid);

                return (
                  <motion.div
                    key={minion.uid}
                    layout
                    initial={{ opacity: 0, scale: 0.8, y: -12 }}
                    animate={{
                      opacity: 1,
                      scale: isTarget ? 1.04 : 1,
                      y: lungingUid === minion.uid ? 18 : 0,
                    }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.22 }}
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
                        secondaryType: minion.secondaryType,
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
                        secondaryType: minion.secondaryType,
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
                    className={`relative w-[82px] aspect-[3/3.9] rounded-xl bg-[#0B1024] border-2 flex flex-col overflow-visible transition-shadow ${
                      isTarget
                        ? 'border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.85)] cursor-pointer'
                        : minion.shield
                        ? 'border-[#F6E2A5] ring-2 ring-cyan-300/80 shadow-[0_0_16px_rgba(56,189,248,0.55),0_0_8px_rgba(246,226,165,0.45)]'
                        : minion.taunt
                        ? 'border-[#E5C16C] shadow-[0_0_12px_rgba(229,193,108,0.45)]'
                        : 'border-slate-600/80'
                    }`}
                  >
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

                    {/* +1 Elemental indicator when targeted */}
                    {isTarget && elemBonus > 0 && (
                      <span className="absolute -top-2 left-1 z-20 rounded bg-amber-400 text-[#070913] px-1 font-mono-num text-[9px] font-extrabold shadow">
                        +1 Elem
                      </span>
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
                      <CardArtwork card={minion.card} />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>

                    <div className="px-1 py-0.5 bg-[#0D1328] rounded-b-[9px] text-center">
                      <p className="font-display text-[10px] font-bold text-[#F6E2A5] truncate">
                        {minion.name}
                      </p>
                    </div>

                    {/* Attack & Life Medallions */}
                    <span
                      className={`absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border flex items-center justify-center font-mono-num text-xs font-extrabold shadow ${
                        hasAtkBonus
                          ? 'border-emerald-300 text-emerald-100 ring-1 ring-emerald-400/80'
                          : 'border-[#FFF0C2] text-white'
                      }`}
                    >
                      {effAtk}
                    </span>
                    <span
                      className={`absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full border border-[#F6E2A5] flex items-center justify-center font-mono-num text-xs font-extrabold text-white shadow ${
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
        className="h-[42px] shrink-0 flex items-center justify-between gap-2 relative px-1"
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
        className={`flex-1 min-h-0 rounded-xl flex flex-col items-center justify-center py-1 transition-all relative ${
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
          <div className="flex items-center justify-center gap-1.5 w-full">
            <AnimatePresence>
              {match.player.board.map((minion) => {
                const effAtk = getEffectiveAttack(minion);
                const hasAtkBonus = getPassiveAtkBonus(minion) > 0;
                const isReady = isPlayerTurn && !minion.sleeping && !minion.hasAttackedThisTurn;
                const isSelected = selectedAttackerUid === minion.uid;
                const unitEvent = latestUnitEvent(minion.uid);

                return (
                  <motion.div
                    key={minion.uid}
                    layout
                    initial={{ opacity: 0, scale: 0.8, y: 14 }}
                    animate={{
                      opacity: minion.sleeping ? 0.72 : 1,
                      scale: isSelected ? 1.07 : 1,
                      y: lungingUid === minion.uid ? -18 : isSelected ? -4 : 0,
                    }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.22 }}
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
                        secondaryType: minion.secondaryType,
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
                        secondaryType: minion.secondaryType,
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
                    className={`relative w-[82px] aspect-[3/3.9] rounded-xl bg-[#0B1024] border-2 flex flex-col overflow-visible transition-shadow ${
                      isSelected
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
                      <CardArtwork card={minion.card} />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>

                    <div className="px-1 py-0.5 bg-[#0D1328] rounded-b-[9px] text-center">
                      <p className="font-display text-[10px] font-bold text-[#F6E2A5] truncate">
                        {minion.name}
                      </p>
                    </div>

                    {/* Attack & Life Medallions */}
                    <span
                      className={`absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border flex items-center justify-center font-mono-num text-xs font-extrabold shadow ${
                        hasAtkBonus
                          ? 'border-emerald-300 text-emerald-100 ring-1 ring-emerald-400/80'
                          : 'border-[#FFF0C2] text-white'
                      }`}
                    >
                      {effAtk}
                    </span>
                    <span
                      className={`absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full border border-[#F6E2A5] flex items-center justify-center font-mono-num text-xs font-extrabold text-white shadow ${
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
        className="h-[178px] shrink-0 flex flex-col justify-end gap-1 pt-1"
      >
        {/* Player HP + Blue Mana Crystals Row */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 relative">
            <HeroHpDrop
              hp={match.player.heroHp}
              testId="player-hero-hp"
              label="Seu Herói"
            />
            {playerHeroEvent && (
              <FloatingCombatBadge
                event={playerHeroEvent}
                className="-top-3 left-6"
              />
            )}
            <div className="flex flex-col">
              <span className="font-mono-num text-xs font-bold text-sky-200" data-testid="player-mana-counter">
                {match.player.mana}/{match.player.maxMana} Poder
              </span>
              {/* Blue Hextech Mana Crystals */}
              <div className="flex items-center gap-0.5 mt-0.5" aria-label="Cristais de Poder">
                {Array.from({ length: Math.max(1, match.player.maxMana) }).map((_, i) => {
                  const lit = i < match.player.mana;
                  return (
                    <span
                      key={i}
                      className={`w-2.5 h-3 inline-block rounded-[2px] border transition-colors ${
                        lit
                          ? 'bg-sky-400 border-sky-200 shadow-[0_0_6px_#38BDF8]'
                          : 'bg-[#0C1329] border-slate-700'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <span className="font-mono-num text-[11px] text-slate-400 bg-[#0D1326] border border-slate-800 rounded-md px-2 py-0.5">
            Deck {match.player.deck.length}
          </span>
        </div>

        {/* Hand Fan */}
        <div
          data-testid="player-hand-fan"
          className="h-[120px] flex items-end justify-center relative pb-2.5"
        >
          {match.player.hand.map((hc, idx) => {
            const len = match.player.hand.length;
            const playable =
              isPlayerTurn &&
              match.player.mana >= hc.cost &&
              (hc.isCoin || match.player.board.length < MAX_BOARD_SIZE);
            const isSelected = selectedHandUid === hc.uid;
            const tiltDeg = (idx - (len - 1) / 2) * (len > 4 ? 3 : 4);
            const overlapMargin = len >= 6 ? '-mx-2.5' : len >= 4 ? '-mx-1.5' : 'mx-0.5';

            return (
              <div
                key={hc.uid}
                style={{
                  transform: isSelected
                    ? 'translateY(-14px) scale(1.08)'
                    : `rotate(${tiltDeg}deg)`,
                  touchAction: 'none',
                  zIndex: isSelected ? 40 : 10 + idx,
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
                onClick={(e) => {
                  e.stopPropagation();
                  if (isCoinTossing) return;
                  setSelectedAttackerUid(null);
                  setSelectedHandUid((curr) => (curr === hc.uid ? null : hc.uid));
                }}
                data-testid={`hand-card-${hc.uid}`}
                data-playable={playable ? 'true' : 'false'}
                className={`relative w-[68px] h-[100px] rounded-xl bg-[#0B1024] border-2 flex flex-col cursor-pointer transition-all shrink-0 ${overlapMargin} ${
                  isSelected
                    ? 'border-[#F6E2A5] shadow-[0_0_20px_rgba(246,226,165,0.85)]'
                    : playable
                    ? 'border-sky-400 shadow-[0_0_14px_rgba(56,189,248,0.65)]'
                    : 'border-slate-700/80 opacity-70'
                }`}
              >
                {/* Blue Hextech Cost Crystal (Top Left) */}
                <span
                  aria-label={`Custo ${hc.cost}`}
                  className="absolute -top-2 -left-1.5 z-20 w-6 h-6 rounded-md bg-gradient-to-b from-sky-400 to-blue-800 border border-sky-200 flex items-center justify-center font-mono-num text-[11px] font-extrabold text-white shadow"
                >
                  {hc.cost}
                </span>

                {/* Keyword indicators on hand card top-right */}
                <div className="absolute -top-1.5 right-0.5 z-20 flex items-center gap-0.5">
                  {hc.charge && (
                    <span className="rounded-full bg-[#092116] border border-emerald-400/85 p-0.5 text-emerald-400">
                      <Zap className="w-2.5 h-2.5 fill-emerald-400" />
                    </span>
                  )}
                  {hc.shield && (
                    <span className="rounded-full bg-gradient-to-br from-amber-300 to-sky-400 p-0.5 text-[#061022] border border-white/75">
                      <ShieldCheck className="w-2.5 h-2.5" />
                    </span>
                  )}
                  {hc.taunt && (
                    <span className="rounded-full bg-[#1C1408] border border-[#F6E2A5] p-0.5 text-[#F6E2A5]">
                      <Shield className="w-2.5 h-2.5 fill-[#C89B3C]/35" />
                    </span>
                  )}
                </div>

                {hc.isCoin ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-1 bg-gradient-to-b from-sky-950/80 to-[#080B18] rounded-[9px] text-center">
                    <Sparkles className="w-5 h-5 text-sky-300 mb-1" />
                    <p className="font-display text-[9px] font-bold text-[#F6E2A5] leading-tight">
                      Cristal
                    </p>
                    <p className="font-mono-num text-[9px] font-bold text-sky-300">+1 Poder</p>
                  </div>
                ) : (
                  <>
                    <ArenaEvolutionOverlay stage={hc.stage} />
                    <div className="flex-1 rounded-t-[9px] overflow-hidden relative">
                      {hc.card && <CardArtwork card={hc.card} />}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                    </div>
                    <div className="px-1 py-0.5 bg-[#0D1328] rounded-b-[9px] text-center relative z-10">
                      <p className="font-display text-[9px] font-bold text-[#F6E2A5] truncate">
                        {hc.name}
                      </p>
                      {hc.stage >= 2 && (
                        <div className="flex justify-center mt-0.5">
                          <EvolutionLevelPips stage={hc.stage} size="xs" />
                        </div>
                      )}
                    </div>
                    <span className="absolute -bottom-1.5 -left-1 w-5 h-5 rounded-full bg-gradient-to-b from-[#E5C16C] to-[#785313] border border-[#FFF0C2] flex items-center justify-center font-mono-num text-[10px] font-extrabold text-white shadow">
                      {hc.attack}
                    </span>
                    <span className="absolute -bottom-1.5 -right-1 w-5 h-5 rounded-full bg-red-600 border border-[#F6E2A5] flex items-center justify-center font-mono-num text-[10px] font-extrabold text-white shadow">
                      {hc.hp}
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </footer>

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
            className="absolute inset-x-3 bottom-[184px] z-30 rounded-2xl bg-[#0C1226]/95 border border-[#C89B3C]/80 p-3 shadow-[0_14px_32px_rgba(0,0,0,0.9)] backdrop-blur-sm space-y-1.5"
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
                    <ElementCrest type={selectedHandCard.primaryType} compact />
                    {selectedHandCard.card?.secondaryType && (
                      <ElementCrest type={selectedHandCard.card.secondaryType} compact />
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

      {/* Coin Toss Overlay (Cara ou Coroa Hextech no início da partida) */}
      <AnimatePresence>
        {isCoinTossing && (
          <motion.div
            data-testid="coin-toss-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              skipCoinToss();
            }}
            className="fixed inset-0 z-50 bg-[#050814]/82 backdrop-blur-xs flex items-center justify-center p-6 cursor-pointer"
          >
            <div className="flex flex-col items-center text-center gap-3 max-w-xs">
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

              <div className="space-y-1">
                <p className="font-display text-lg font-bold text-[#F6E2A5]">
                  {coinTossPhase === 'flipping'
                    ? 'Cara ou Coroa Hextech...'
                    : match.firstSide === 'player'
                    ? 'Você começa em 1º!'
                    : 'Inimigo começa em 1º!'}
                </p>
                <p className="text-xs text-slate-300">
                  {coinTossPhase === 'flipping'
                    ? 'Decidindo a ordem de turno (50/50)'
                    : match.firstSide === 'player'
                    ? '3 cartas iniciais · 1/1 Poder'
                    : 'Você recebeu 4 cartas + Cristal Hextech (+1 Poder)'}
                </p>
                <p className="text-[10px] text-slate-400 pt-1">Toque para continuar</p>
              </div>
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
                    <ElementCrest type={previewCard.primaryType} compact />
                    {previewCard.secondaryType && (
                      <ElementCrest type={previewCard.secondaryType} compact />
                    )}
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
