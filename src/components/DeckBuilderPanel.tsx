import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  Layers,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { soundFx } from '../game/audio';
import {
  MAX_DECK_SIZE,
  MAX_SAVED_DECKS,
  computeManaCurve,
  getDeckCoverCard,
  getDefaultNewDeckName,
  getMaxDeckCopiesForCard,
  groupDeckEntries,
  isDeckBattleReady,
  isSingleCopyOnlyCard,
  sanitizeDeckIds,
  type SavedDeck,
} from '../game/decks';
import { ELEMENT_LIST, ELEMENT_META } from '../game/elements';
import type { CardDefinition, ElementType, UserCardState } from '../game/types';
import { CardArtwork } from './CardArtwork';
import { ElementIcon } from './ElementBadge';
import { HextechCard } from './HextechCard';

interface DeckBuilderPanelProps {
  catalog: CardDefinition[];
  inventory: Record<string, UserCardState>;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  editingDeckId: string | null;
  onStartEditingDeck: (deckId: string | null) => void;
  onSelectActiveDeck: (deckId: string) => void;
  onSaveDeck: (
    payload: { id?: string; name: string; cardIds: string[] },
    setAsActive?: boolean
  ) => SavedDeck;
  onDeleteDeck: (deckId: string) => void;
  onInspectCard: (cardId: string) => void;
}

type CostFilter = 'all' | '1' | '2' | '3' | '4' | '5+';

const COST_FILTERS: { id: CostFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: '1', label: '1' },
  { id: '2', label: '2' },
  { id: '3', label: '3' },
  { id: '4', label: '4' },
  { id: '5+', label: '5+' },
];

export const DeckBuilderPanel: React.FC<DeckBuilderPanelProps> = ({
  catalog,
  inventory,
  savedDecks,
  activeDeckId,
  editingDeckId,
  onStartEditingDeck,
  onSelectActiveDeck,
  onSaveDeck,
  onDeleteDeck,
  onInspectCard,
}) => {
  const editingDeck = useMemo(
    () =>
      editingDeckId && editingDeckId !== '__new__'
        ? savedDecks.find((d) => d.id === editingDeckId) ?? null
        : null,
    [editingDeckId, savedDecks]
  );

  const [isCreating, setIsCreating] = useState(editingDeckId === '__new__');
  const [draftName, setDraftName] = useState(() =>
    editingDeckId === '__new__' ? getDefaultNewDeckName(savedDecks) : ''
  );
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [costFilter, setCostFilter] = useState<CostFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ElementType>('all');
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  // Sync draft when editingDeckId opens from external shortcut (e.g., Arena "Editar" / "Montar Deck")
  const loadedEditIdRef = useRef<string | null>(
    editingDeckId === '__new__' ? '__new__' : null
  );
  if (editingDeckId === '__new__' && loadedEditIdRef.current !== '__new__') {
    loadedEditIdRef.current = '__new__';
    setIsCreating(true);
    setDraftName(getDefaultNewDeckName(savedDecks));
    setDraftIds([]);
    setCostFilter('all');
    setTypeFilter('all');
  } else if (editingDeck && loadedEditIdRef.current !== editingDeck.id && !isCreating) {
    loadedEditIdRef.current = editingDeck.id;
    setDraftName(editingDeck.name);
    setDraftIds(editingDeck.cardIds);
    setCostFilter('all');
    setTypeFilter('all');
  } else if (!editingDeck && editingDeckId !== '__new__' && loadedEditIdRef.current !== null) {
    loadedEditIdRef.current = null;
  }

  const isEditorOpen = Boolean(editingDeck) || isCreating;

  const openEditorForDeck = (deck: SavedDeck) => {
    setIsCreating(false);
    loadedEditIdRef.current = deck.id;
    setDraftName(deck.name);
    setDraftIds(deck.cardIds);
    setCostFilter('all');
    setTypeFilter('all');
    onStartEditingDeck(deck.id);
  };

  const openNewDeckEditor = () => {
    if (savedDecks.length >= MAX_SAVED_DECKS) return;
    loadedEditIdRef.current = null;
    setIsCreating(true);
    setDraftName(getDefaultNewDeckName(savedDecks));
    setDraftIds([]);
    setCostFilter('all');
    setTypeFilter('all');
    onStartEditingDeck(null);
  };

  const closeEditor = () => {
    setIsCreating(false);
    loadedEditIdRef.current = null;
    onStartEditingDeck(null);
  };

  const handleSave = () => {
    const cleanIds = sanitizeDeckIds(draftIds, inventory, catalog);
    soundFx.playVictory();
    onSaveDeck(
      {
        id: editingDeck?.id,
        name: draftName.trim() || getDefaultNewDeckName(savedDecks),
        cardIds: cleanIds,
      },
      isCreating || editingDeck?.id === activeDeckId
    );
    closeEditor();
  };

  const countInDraft = (cardId: string) => draftIds.filter((id) => id === cardId).length;

  const handleAddCard = (card: CardDefinition) => {
    const owned = inventory[card.id]?.copies ?? 0;
    const maxAllowed = getMaxDeckCopiesForCard(card, owned);
    const inDeck = countInDraft(card.id);
    if (owned <= 0 || inDeck >= maxAllowed || draftIds.length >= MAX_DECK_SIZE) {
      return;
    }
    soundFx.playCardFlip();
    setLastAddedId(card.id);
    window.setTimeout(() => {
      setLastAddedId((curr) => (curr === card.id ? null : curr));
    }, 220);
    setDraftIds((prev) => [...prev, card.id]);
  };

  const handleRemoveOneCopy = (cardId: string) => {
    const idx = draftIds.lastIndexOf(cardId);
    if (idx === -1) return;
    soundFx.playClick();
    setDraftIds((prev) => {
      const next = [...prev];
      next.splice(idx, 1);
      return next;
    });
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPress = (cardId: string) => {
    clearLongPress();
    longPressFiredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      onInspectCard(cardId);
    }, 380);
  };

  const groupedDraft = useMemo(
    () => groupDeckEntries(draftIds, catalog, inventory),
    [catalog, draftIds, inventory]
  );

  const manaCurve = useMemo(() => computeManaCurve(draftIds, catalog), [catalog, draftIds]);
  const maxCurveCount = Math.max(3, ...manaCurve.map((b) => b.count));

  const filteredCatalog = useMemo(() => {
    return catalog.filter((card) => {
      if (costFilter === '5+' && card.cost < 5) return false;
      if (costFilter !== 'all' && costFilter !== '5+' && card.cost !== Number(costFilter)) {
        return false;
      }
      if (
        typeFilter !== 'all' &&
        card.primaryType !== typeFilter &&
        card.secondaryType !== typeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [catalog, costFilter, typeFilter]);

  const missingCount = Math.max(0, MAX_DECK_SIZE - draftIds.length);
  const draftReady = isDeckBattleReady(draftIds);

  // === SAVED DECKS LIST VIEW ===
  if (!isEditorOpen) {
    return (
      <div data-testid="my-decks-list" className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F6E2A5]">
              Meus Decks ({savedDecks.length}/{MAX_SAVED_DECKS})
            </h2>
            <p className="text-xs text-slate-400">
              Monte decks de {MAX_DECK_SIZE} cartas para a Arena
            </p>
          </div>

          <button
            type="button"
            data-testid="new-deck-button"
            disabled={savedDecks.length >= MAX_SAVED_DECKS}
            onClick={openNewDeckEditor}
            className="min-h-[40px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-40 text-[#070913] font-bold text-xs px-3.5 flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Deck</span>
          </button>
        </div>

        {savedDecks.length === 0 ? (
          <div
            data-testid="my-decks-empty"
            className="rounded-xl bg-[#0C1124] border border-[#C89B3C]/35 p-6 text-center space-y-3"
          >
            <p className="font-display text-sm sm:text-base font-bold text-[#F6E2A5]">
              Nenhum deck montado ainda
            </p>
            <p className="text-xs text-slate-400">
              Escolha {MAX_DECK_SIZE} cartas da sua coleção para entrar na Arena.
            </p>
            <button
              type="button"
              onClick={openNewDeckEditor}
              className="min-h-[42px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-xs px-4 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Montar Primeiro Deck</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedDecks.map((deck) => {
            const isActive = deck.id === activeDeckId;
            const ready = isDeckBattleReady(deck.cardIds);
            const missing = MAX_DECK_SIZE - deck.cardIds.length;
            const coverCard = getDeckCoverCard(deck.cardIds, catalog);

            return (
              <div
                key={deck.id}
                data-testid={`saved-deck-card-${deck.id}`}
                className={`rounded-xl p-3.5 border flex items-center gap-3 transition-colors ${
                  isActive
                    ? 'bg-[#121A36] border-[#C89B3C] shadow-[0_0_20px_rgba(200,155,60,0.16)]'
                    : 'bg-[#0C1124] border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Cover Card Miniature */}
                <div className="relative w-14 h-18 rounded-lg overflow-hidden border border-[#C89B3C]/50 bg-[#080B18] shrink-0">
                  {coverCard ? (
                    <CardArtwork card={coverCard} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Layers className="w-5 h-5" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute bottom-1 inset-x-1 text-center font-mono-num text-[10px] font-bold text-[#F6E2A5]">
                    {deck.cardIds.length}/{MAX_DECK_SIZE}
                  </span>
                </div>

                {/* Info & Actions */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-[#F6E2A5] truncate">
                        {deck.name}
                      </p>
                      <p className="text-[11px] font-mono-num flex items-center gap-1.5 mt-0.5">
                        <span className={ready ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                          {ready ? 'Pronto para Batalha' : `Faltam ${missing} cartas`}
                        </span>
                        {isActive && (
                          <>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="text-[#E5C16C] font-semibold">Ativo</span>
                          </>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Excluir deck ${deck.name}`}
                      disabled={savedDecks.length <= 1}
                      onClick={() => {
                        soundFx.playClick();
                        onDeleteDeck(deck.id);
                      }}
                      className="w-8 h-8 rounded-lg bg-[#080B18] hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-200 disabled:opacity-30 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onSelectActiveDeck(deck.id);
                      }}
                      disabled={isActive}
                      className={`min-h-[36px] flex-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                        isActive
                          ? 'bg-[#1D274D] border-[#C89B3C]/60 text-[#F6E2A5] cursor-default'
                          : 'bg-[#080B18] hover:bg-[#172042] border-slate-700 text-slate-200 cursor-pointer'
                      }`}
                    >
                      {isActive && <Check className="w-3.5 h-3.5" />}
                      <span>{isActive ? 'Em uso' : 'Usar'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditorForDeck(deck)}
                      className="min-h-[36px] flex-1 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        )}
      </div>
    );
  }

  // === VISUAL HEARTHSTONE DECK BUILDER ===
  return (
    <div data-testid="visual-deck-builder" className="space-y-3">
      {/* Sticky Top Builder Bar (Compact Mobile-First) */}
      <div
        data-testid="deck-builder-sticky-bar"
        className="sticky top-12 md:top-14 z-20 -mx-3 sm:mx-0 px-3 sm:px-4 py-2 bg-[#080C1C]/95 backdrop-blur-md border-b sm:border sm:rounded-xl border-[#C89B3C]/45 shadow-[0_12px_28px_rgba(0,0,0,0.75)] space-y-2"
      >
        {/* Row 1: Back, Editable Deck Name, Counter/Status, Save */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={closeEditor}
            aria-label="Voltar para Meus Decks"
            className="h-9 px-2.5 rounded-lg bg-[#121833] hover:bg-[#1C254A] border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Voltar</span>
          </button>

          <label htmlFor="deck-name-input" className="sr-only">
            Nome do deck
          </label>
          <input
            id="deck-name-input"
            type="text"
            maxLength={28}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Nome do deck..."
            className="h-9 flex-1 min-w-0 rounded-lg bg-[#0C1226] border border-slate-700 focus:border-[#C89B3C] px-2.5 text-xs sm:text-sm font-bold text-[#F6E2A5] placeholder:text-slate-500 outline-none"
          />

          <div
            data-testid="deck-count-status"
            className="text-right shrink-0 leading-tight px-1"
          >
            <p
              className={`font-mono-num text-xs font-extrabold ${
                draftReady ? 'text-emerald-300' : 'text-[#F6E2A5]'
              }`}
            >
              {draftIds.length} / {MAX_DECK_SIZE}
            </p>
            <p
              className={`text-[10px] font-semibold whitespace-nowrap ${
                draftReady ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {draftReady ? 'Pronto para Batalha' : `Faltam ${missingCount} cartas`}
            </p>
          </div>

          <button
            type="button"
            data-testid="save-deck-button"
            onClick={handleSave}
            className="h-9 px-3 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar</span>
          </button>
        </div>

        {/* Row 2: Mini Mana Curve (1..6) + Horizontal Scrollable Chosen Card Chips */}
        <div className="flex items-center gap-2.5">
          {/* Mini Hearthstone Power Curve */}
          <div
            data-testid="deck-mana-curve"
            aria-label="Curva de Poder do Deck"
            className="flex items-end gap-1 shrink-0 rounded-lg bg-[#0C1226] border border-sky-500/25 px-2 py-1"
          >
            {manaCurve.map((bucket) => {
              const heightPct =
                bucket.count === 0 ? 12 : Math.round((bucket.count / maxCurveCount) * 100);
              return (
                <div
                  key={bucket.cost}
                  title={`Custo ${bucket.label}: ${bucket.count}`}
                  className="flex flex-col items-center gap-0.5 w-2.5"
                >
                  <div className="w-2 h-5 rounded-xs bg-[#070A16] flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-xs transition-all duration-200 ${
                        bucket.count > 0
                          ? 'bg-gradient-to-t from-[#0284C7] to-[#7DD3FC]'
                          : 'bg-slate-800/60'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[8px] font-bold text-slate-400 leading-none">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Chosen Cards Horizontal Chip Strip (Tap chip to remove 1 copy) */}
          <div
            data-testid="deck-chosen-chips"
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
          >
            {groupedDraft.length === 0 ? (
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                Toque nas cartas abaixo para montar seu deck
              </span>
            ) : (
              groupedDraft.map(({ card, count }) => {
                const meta = ELEMENT_META[card.primaryType];
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={`deck-chip-${card.id}`}
                    aria-label={`Remover 1 cópia de ${card.name}`}
                    onClick={() => handleRemoveOneCopy(card.id)}
                    className="h-8 rounded-lg bg-[#111936] hover:bg-[#1B264F] border border-[#C89B3C]/50 pl-1.5 pr-2 flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <span className="w-4 h-4 rounded bg-sky-500/20 border border-sky-400/60 font-mono-num text-[10px] font-extrabold text-sky-200 flex items-center justify-center">
                      {card.cost}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <span className="text-[11px] font-semibold text-[#F6E2A5] max-w-[74px] truncate">
                      {card.name}
                    </span>
                    {count > 1 && (
                      <span className="font-mono-num text-[10px] font-extrabold text-cyan-300">
                        ×{count}
                      </span>
                    )}
                    <X className="w-3 h-3 text-slate-400 shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Quick Cost & Type Filter Strip Above Card Grid */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {COST_FILTERS.map((cf) => {
            const active = costFilter === cf.id;
            return (
              <button
                key={cf.id}
                type="button"
                onClick={() => setCostFilter(cf.id)}
                className={`h-8 px-2.5 rounded-lg font-mono-num text-xs font-bold border shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cf.id === 'all' ? 'Todos Custos' : `Custo ${cf.label}`}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold border shrink-0 cursor-pointer transition-colors ${
              typeFilter === 'all'
                ? 'bg-[#1D274D] border-[#C89B3C] text-[#F6E2A5]'
                : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            Todos Tipos
          </button>
          {ELEMENT_LIST.map((el) => {
            const meta = ELEMENT_META[el];
            const active = typeFilter === el;
            return (
              <button
                key={el}
                type="button"
                onClick={() => setTypeFilter(el)}
                style={{
                  borderColor: active ? meta.accentHex : undefined,
                  backgroundColor: active ? meta.bgTint : undefined,
                }}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  active ? 'text-white' : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ElementIcon type={el} className="w-3.5 h-3.5" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual Card Grid (All Catalog Cards Always Visible) */}
      <div
        data-testid="deck-builder-card-grid"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4"
      >
        {filteredCatalog.map((card, idx) => {
          const userCard = inventory[card.id];
          const ownedCopies = userCard?.copies ?? 0;
          const locked = ownedCopies <= 0;
          const maxAllowed = getMaxDeckCopiesForCard(card, ownedCopies);
          const inDeck = countInDraft(card.id);
          const isMaxed = !locked && (inDeck >= maxAllowed || draftIds.length >= MAX_DECK_SIZE);
          const isSelectedInDeck = inDeck > 0;
          const justAdded = lastAddedId === card.id;
          const isSingleOnly = isSingleCopyOnlyCard(card);

          return (
            <motion.div
              key={card.id}
              data-testid={`deck-grid-card-${card.id}`}
              data-in-deck={inDeck}
              animate={justAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
              whileTap={!locked && !isMaxed ? { scale: 0.96 } : undefined}
              transition={{ duration: 0.16 }}
              className={`relative rounded-xl transition-opacity ${
                locked
                  ? 'opacity-45'
                  : isMaxed && !isSelectedInDeck
                  ? 'opacity-45'
                  : isMaxed
                  ? 'opacity-80'
                  : 'opacity-100'
              }`}
            >
              {/* Glowing Border Highlight for Cards Added to Deck */}
              {isSelectedInDeck && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-0.5 rounded-xl ring-2 ring-[#38BDF8] shadow-[0_0_20px_rgba(56,189,248,0.42)] z-10"
                />
              )}

              {/* Primary Tap Target: Adds +1 Copy (Long-Press Opens Preview) */}
              <button
                type="button"
                aria-label={
                  locked
                    ? `${card.name} (Não obtida)`
                    : isMaxed
                    ? `${card.name} (${inDeck}/${maxAllowed} no deck)`
                    : `Adicionar ${card.name} ao deck (${inDeck}/${maxAllowed})`
                }
                onClick={() => {
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  if (locked) {
                    onInspectCard(card.id);
                    return;
                  }
                  handleAddCard(card);
                }}
                onPointerDown={() => startLongPress(card.id)}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerMove={clearLongPress}
                className="w-full text-left block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] rounded-xl cursor-pointer"
              >
                <HextechCard
                  variant="showcase"
                  card={card}
                  dexNumber={idx + 1}
                  stage={userCard?.stage ?? 1}
                  copies={ownedCopies}
                  serialNumber={userCard?.serialNumber}
                  locked={locked}
                  interactiveTilt={false}
                />
              </button>

              {/* Corner Copy Count Badge (e.g., 1/2, 2/2, 1/1) */}
              {!locked && (
                <span
                  data-testid={`deck-copy-badge-${card.id}`}
                  className={`pointer-events-none absolute top-9 left-2 z-30 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold border shadow-md ${
                    isSelectedInDeck
                      ? 'bg-[#091C36]/95 border-[#38BDF8] text-[#BAE6FD]'
                      : 'bg-[#080B18]/85 border-slate-700/80 text-slate-300'
                  }`}
                >
                  {inDeck}/{maxAllowed}
                  {isSingleOnly ? ' ★' : ''}
                </span>
              )}

              {/* Sibling Eye / Info Button (Opens Full Passive Preview Without Leaving Editor) */}
              <button
                type="button"
                data-testid={`deck-inspect-${card.id}`}
                aria-label={`Ver passiva de ${card.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectCard(card.id);
                }}
                className="absolute top-9 right-2 z-30 w-8 h-8 rounded-lg bg-[#080B18]/90 hover:bg-[#172042] border border-[#C89B3C]/60 text-[#F6E2A5] flex items-center justify-center shadow-md cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </div>

      {draftReady && (
        <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/45 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-200">
          <span className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Deck completo ({MAX_DECK_SIZE}/{MAX_DECK_SIZE}) e pronto para a Arena!</span>
          </span>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#070913] font-bold px-3 py-1.5 shrink-0 cursor-pointer"
          >
            Salvar Deck
          </button>
        </div>
      )}
    </div>
  );
};
