import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  Grid2x2,
  Grid3x3,
  Heart,
  Layers,
  LayoutGrid,
  Minus,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  Sparkles,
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
  isDeckBattleReady,
  isSingleCopyOnlyCard,
  sanitizeAccessoryId,
  sanitizeDeckIds,
  type SavedDeck,
} from '../game/decks';
import { ELEMENT_LIST, ELEMENT_META } from '../game/elements';
import type { CardDefinition, ElementType, UserCardState } from '../game/types';
import { CardArtwork } from './CardArtwork';
import { ElementIcon } from './ElementBadge';
import { AmigoCard } from './AmigoCard';

interface DeckBuilderPanelProps {
  catalog: CardDefinition[];
  inventory: Record<string, UserCardState>;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  editingDeckId: string | null;
  onStartEditingDeck: (deckId: string | null) => void;
  onSelectActiveDeck: (deckId: string) => void;
  onSaveDeck: (
    payload: { id?: string; name: string; cardIds: string[]; accessoryCardId?: string | null },
    setAsActive?: boolean
  ) => SavedDeck;
  onDeleteDeck: (deckId: string) => void;
  onInspectCard: (cardId: string) => void;
}

type CostFilter = 'all' | '1' | '2' | '3' | '4' | '5+';
type DeckGridCols = 2 | 3 | 4;

const DECK_GRID_COLS_STORAGE_KEY = 'amigodex_deck_grid_cols_v1';

function loadDeckGridCols(): DeckGridCols {
  if (typeof localStorage === 'undefined') return 3;
  try {
    const raw = localStorage.getItem(DECK_GRID_COLS_STORAGE_KEY);
    if (raw === '2' || raw === '3' || raw === '4') return Number(raw) as DeckGridCols;
  } catch {
    // Ignore storage errors
  }
  return 3;
}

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
  const [draftAccessoryId, setDraftAccessoryId] = useState<string | null>(null);
  const [costFilter, setCostFilter] = useState<CostFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ElementType>('all');
  const [onlyInDeck, setOnlyInDeck] = useState(false);
  const [extraFiltersOpen, setExtraFiltersOpen] = useState(false);
  const [gridCols, setGridCols] = useState<DeckGridCols>(() => loadDeckGridCols());
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  const cycleGridCols = () => {
    setGridCols((prev) => {
      const next: DeckGridCols = prev === 2 ? 3 : prev === 3 ? 4 : 2;
      try {
        localStorage.setItem(DECK_GRID_COLS_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const accessorySectionRef = useRef<HTMLDivElement | null>(null);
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
    setDraftAccessoryId(null);
    setCostFilter('all');
    setTypeFilter('all');
    setOnlyInDeck(false);
    setExtraFiltersOpen(false);
  } else if (editingDeck && loadedEditIdRef.current !== editingDeck.id && !isCreating) {
    loadedEditIdRef.current = editingDeck.id;
    setDraftName(editingDeck.name);
    setDraftIds(editingDeck.cardIds);
    setDraftAccessoryId(sanitizeAccessoryId(editingDeck.accessoryCardId ?? null, inventory, catalog));
    setCostFilter('all');
    setTypeFilter('all');
    setOnlyInDeck(false);
    setExtraFiltersOpen(false);
  } else if (!editingDeck && editingDeckId !== '__new__' && loadedEditIdRef.current !== null) {
    loadedEditIdRef.current = null;
  }

  const isEditorOpen = Boolean(editingDeck) || isCreating;

  const openEditorForDeck = (deck: SavedDeck) => {
    setIsCreating(false);
    loadedEditIdRef.current = deck.id;
    setDraftName(deck.name);
    setDraftIds(deck.cardIds);
    setDraftAccessoryId(sanitizeAccessoryId(deck.accessoryCardId ?? null, inventory, catalog));
    setCostFilter('all');
    setTypeFilter('all');
    setOnlyInDeck(false);
    setExtraFiltersOpen(false);
    onStartEditingDeck(deck.id);
  };

  const openNewDeckEditor = () => {
    if (savedDecks.length >= MAX_SAVED_DECKS) return;
    loadedEditIdRef.current = null;
    setIsCreating(true);
    setDraftName(getDefaultNewDeckName(savedDecks));
    setDraftIds([]);
    setDraftAccessoryId(null);
    setCostFilter('all');
    setTypeFilter('all');
    setOnlyInDeck(false);
    setExtraFiltersOpen(false);
    onStartEditingDeck(null);
  };

  const closeEditor = () => {
    setIsCreating(false);
    loadedEditIdRef.current = null;
    onStartEditingDeck(null);
  };

  const handleSave = () => {
    const cleanIds = sanitizeDeckIds(draftIds, inventory, catalog);
    const cleanAccessoryId = sanitizeAccessoryId(draftAccessoryId, inventory, catalog);
    soundFx.playVictory();
    onSaveDeck(
      {
        id: editingDeck?.id,
        name: draftName.trim() || getDefaultNewDeckName(savedDecks),
        cardIds: cleanIds,
        accessoryCardId: cleanAccessoryId,
      },
      isCreating || editingDeck?.id === activeDeckId
    );
    closeEditor();
  };

  const handleToggleAccessory = (card: CardDefinition) => {
    const owned = inventory[card.id]?.copies ?? 0;
    if (owned <= 0) {
      onInspectCard(card.id);
      return;
    }
    if (draftAccessoryId === card.id) {
      soundFx.playClick();
      setDraftAccessoryId(null);
      return;
    }
    soundFx.playCardFlip(true);
    setLastAddedId(card.id);
    window.setTimeout(() => {
      setLastAddedId((curr) => (curr === card.id ? null : curr));
    }, 220);
    setDraftAccessoryId(card.id);
  };

  const handleRemoveAccessory = () => {
    if (!draftAccessoryId) return;
    soundFx.playClick();
    setDraftAccessoryId(null);
  };

  const scrollToAccessorySection = () => {
    soundFx.playClick();
    accessorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  const accessoryCatalog = useMemo(
    () => catalog.filter((card) => card.cardKind === 'acessorio'),
    [catalog]
  );

  const selectedAccessoryCard = useMemo(
    () =>
      draftAccessoryId
        ? accessoryCatalog.find((c) => c.id === draftAccessoryId) ?? null
        : null,
    [accessoryCatalog, draftAccessoryId]
  );

  const manaCurve = useMemo(
    () => computeManaCurve(draftAccessoryId ? [...draftIds, draftAccessoryId] : draftIds, catalog),
    [catalog, draftAccessoryId, draftIds]
  );
  const maxCurveCount = Math.max(3, ...manaCurve.map((b) => b.count));

  const filteredCatalog = useMemo(() => {
    return catalog.filter((card) => {
      if (card.cardKind === 'acessorio') return false;
      if (onlyInDeck && !draftIds.includes(card.id)) return false;
      if (costFilter === '5+' && card.cost < 5) return false;
      if (costFilter !== 'all' && costFilter !== '5+' && card.cost !== Number(costFilter)) {
        return false;
      }
      if (typeFilter !== 'all' && card.primaryType !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [catalog, costFilter, draftIds, onlyInDeck, typeFilter]);

  const activeExtraFiltersCount = (costFilter !== 'all' ? 1 : 0) + (onlyInDeck ? 1 : 0);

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
            const deckAccessory = deck.accessoryCardId
              ? catalog.find(
                  (c) => c.id === deck.accessoryCardId && c.cardKind === 'acessorio'
                ) ?? null
              : null;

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
                        {deckAccessory && (
                          <>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="text-sky-300 font-semibold truncate">
                              + {deckAccessory.name}
                            </span>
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

  // === VISUAL ARENA DECK BUILDER ===
  return (
    <div data-testid="visual-deck-builder" className="space-y-3">
      {/* Sticky Top Builder Bar + Compact 1-Line Filter Bar (Opaque Surface, Strict z-30) */}
      <div
        data-testid="deck-builder-sticky-bar"
        className="sticky top-12 sm:top-14 z-30 -mx-3 sm:mx-0 px-3 sm:px-4 py-2 bg-[#080C1C] border-b sm:border sm:rounded-xl border-[#C89B3C]/45 shadow-[0_12px_28px_rgba(0,0,0,0.85)] space-y-2"
      >
        {/* Row 1: Back, Editable Deck Name, Save */}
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

        {/* Row 2: Compact Count Status + Mini Mana Curve + Optional Accessory Slot */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-testid="deck-count-status"
              className="shrink-0 leading-tight px-2 py-1 rounded-lg bg-[#0C1226] border border-slate-800"
            >
              <p
                className={`font-mono-num text-xs font-extrabold leading-none ${
                  draftReady ? 'text-emerald-300' : 'text-[#F6E2A5]'
                }`}
              >
                {draftIds.length} / {MAX_DECK_SIZE}
              </p>
              <p
                className={`text-[9px] font-semibold whitespace-nowrap leading-none mt-0.5 ${
                  draftReady ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {draftReady ? 'Pronto' : `Faltam ${missingCount}`}
              </p>
            </div>

            {/* Mini Arena Power Curve */}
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
                    <div className="w-2 h-4 rounded-xs bg-[#070A16] flex items-end overflow-hidden">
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
          </div>

          {/* 9º Slot Visual Separado: Acessório (opcional) */}
          <div
            data-testid="deck-accessory-slot"
            className="shrink-0 flex items-center gap-1.5"
          >
            {selectedAccessoryCard ? (
              <div className="h-8 rounded-lg bg-gradient-to-r from-[#0F2142] to-[#1A2952] border border-sky-400/80 pl-1 pr-1 flex items-center gap-1.5 shadow-[0_0_12px_rgba(56,189,248,0.22)]">
                <button
                  type="button"
                  onClick={scrollToAccessorySection}
                  title={`Trocar acessório (${selectedAccessoryCard.name})`}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-5 h-6 rounded overflow-hidden border border-sky-300/60 shrink-0 bg-[#080B18]">
                    <CardArtwork card={selectedAccessoryCard} />
                  </div>
                  <span className="text-[10px] font-bold text-[#F6E2A5] max-w-[72px] truncate">
                    {selectedAccessoryCard.name}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="deck-accessory-remove"
                  aria-label={`Remover acessório ${selectedAccessoryCard.name}`}
                  onClick={handleRemoveAccessory}
                  className="w-5 h-5 rounded bg-black/35 hover:bg-rose-950/80 text-slate-300 hover:text-rose-200 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="deck-accessory-empty-slot"
                onClick={scrollToAccessorySection}
                className="h-8 rounded-lg bg-[#0A1328] hover:bg-[#122042] border border-dashed border-sky-400/55 px-2 flex items-center gap-1 text-[10px] font-semibold text-sky-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3 text-sky-300 shrink-0" />
                <span>Acessório</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Compact 1-Line Filter Bar (Type Chips + Grid Cols Toggle + Extra Filters Trigger) */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors ${
                typeFilter === 'all'
                  ? 'bg-[#1D274D] border-[#C89B3C] text-[#F6E2A5]'
                  : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Todos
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
                  className={`h-8 px-2 rounded-lg text-[11px] font-semibold border flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                    active ? 'text-white' : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ElementIcon type={el} className="w-3 h-3" />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="deck-grid-cols-toggle"
            onClick={cycleGridCols}
            aria-label={`Grade: ${gridCols} colunas. Toque para alterar.`}
            title={`${gridCols} colunas`}
            className="h-8 px-2 rounded-lg bg-[#0D1226] hover:bg-[#161E3C] border border-slate-700/80 flex items-center gap-1 text-slate-200 hover:text-[#F6E2A5] shrink-0 cursor-pointer transition-colors"
          >
            {gridCols === 2 ? (
              <Grid2x2 className="w-3.5 h-3.5" />
            ) : gridCols === 3 ? (
              <Grid3x3 className="w-3.5 h-3.5" />
            ) : (
              <LayoutGrid className="w-3.5 h-3.5" />
            )}
            <span className="font-mono-num text-[11px] font-bold">{gridCols}</span>
          </button>

          <button
            type="button"
            data-testid="deck-extra-filters-toggle"
            onClick={() => setExtraFiltersOpen((v) => !v)}
            aria-expanded={extraFiltersOpen}
            aria-label="Filtros de custo e cartas no deck"
            className={`relative h-8 px-2 rounded-lg border flex items-center gap-1 text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
              extraFiltersOpen || activeExtraFiltersCount > 0
                ? 'bg-[#1A2447] border-[#C89B3C] text-[#F6E2A5]'
                : 'bg-[#0D1226] hover:bg-[#161E3C] border-slate-700/80 text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Filtros</span>
            {activeExtraFiltersCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]" />
            )}
          </button>
        </div>

        {/* Collapsible Extra Filters Row (Cost + Only In Deck) */}
        {extraFiltersOpen && (
          <div
            data-testid="deck-extra-filters-panel"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-800/80"
          >
            <button
              type="button"
              data-testid="deck-filter-in-deck"
              onClick={() => setOnlyInDeck((v) => !v)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                onlyInDeck
                  ? 'bg-[#0C2744] border-[#38BDF8] text-[#BAE6FD]'
                  : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              No deck ({draftIds.length})
            </button>

            <span aria-hidden="true" className="h-4 w-px bg-slate-800 shrink-0" />

            {COST_FILTERS.map((cf) => {
              const active = costFilter === cf.id;
              return (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => setCostFilter(cf.id)}
                  className={`h-7 px-2 rounded-lg font-mono-num text-[11px] font-bold border shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-[#0D1226] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cf.id === 'all' ? 'Todos' : cf.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Optional Accessory Slot Picker (9th Slot) */}
      {accessoryCatalog.length > 0 && (
        <div
          ref={accessorySectionRef}
          data-testid="deck-accessory-section"
          className="relative z-0 isolate rounded-xl bg-gradient-to-r from-[#0B152E] to-[#101834] border border-sky-400/40 p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-sky-500/20 border border-sky-400/55 flex items-center justify-center text-sky-300 shrink-0">
                <Heart className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-bold text-[#F6E2A5] leading-tight">
                  Acessório (opcional) · 9º Slot
                </p>
                <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                  Embaralhado no deck (até 1 carta). Não ocupa os {MAX_DECK_SIZE} slots de personagens.
                </p>
              </div>
            </div>

            {selectedAccessoryCard && (
              <button
                type="button"
                onClick={handleRemoveAccessory}
                className="h-7 px-2.5 rounded-lg bg-[#080C1B] hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/50 text-[11px] font-semibold text-slate-300 hover:text-rose-200 flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3 h-3" />
                <span>Remover</span>
              </button>
            )}
          </div>

          <div
            className={
              gridCols === 2
                ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
                : gridCols === 3
                ? 'grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3.5'
                : 'grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-1.5 sm:gap-3'
            }
          >
            {accessoryCatalog.map((card) => {
              const userCard = inventory[card.id];
              const ownedCopies = userCard?.copies ?? 0;
              const locked = ownedCopies <= 0;
              const isEquipped = draftAccessoryId === card.id;
              const justAdded = lastAddedId === card.id;
              const isDense = gridCols === 4;

              return (
                <motion.div
                  key={card.id}
                  data-testid={`deck-accessory-card-${card.id}`}
                  data-equipped={isEquipped ? 'true' : 'false'}
                  animate={justAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                  whileTap={!locked ? { scale: 0.96 } : undefined}
                  transition={{ duration: 0.16 }}
                  className={`relative z-0 isolate rounded-xl transition-opacity ${
                    locked ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  {isEquipped && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-0.5 rounded-xl ring-2 ring-[#38BDF8] shadow-[0_0_22px_rgba(56,189,248,0.5)] z-10"
                    />
                  )}

                  <button
                    type="button"
                    aria-label={
                      locked
                        ? `${card.name} (Não obtida)`
                        : isEquipped
                        ? `Remover acessório ${card.name} do 9º slot`
                        : `Equipar acessório ${card.name} no 9º slot`
                    }
                    onClick={() => {
                      if (longPressFiredRef.current) {
                        longPressFiredRef.current = false;
                        return;
                      }
                      handleToggleAccessory(card);
                    }}
                    onPointerDown={() => startLongPress(card.id)}
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onPointerMove={clearLongPress}
                    className="w-full text-left block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-xl cursor-pointer"
                  >
                    <AmigoCard
                      variant="showcase"
                      dense={isDense}
                      card={card}
                      stage={userCard?.stage ?? 1}
                      copies={ownedCopies}
                      locked={locked}
                      interactiveTilt={false}
                    />
                  </button>

                  {!locked && (
                    <span
                      className={`pointer-events-none absolute left-1 z-20 rounded-md px-1 py-0.5 font-mono-num font-extrabold border shadow-md ${
                        isDense ? 'top-6 text-[8px]' : 'top-8 text-[9px] sm:text-[10px]'
                      } ${
                        isEquipped
                          ? 'bg-[#091C36]/95 border-[#38BDF8] text-[#BAE6FD]'
                          : 'bg-[#080B18]/85 border-slate-700/80 text-slate-300'
                      }`}
                    >
                      {isEquipped ? (isDense ? 'EQ' : 'EQUIPADO') : '0/1'}
                    </span>
                  )}

                  <button
                    type="button"
                    data-testid={`deck-inspect-${card.id}`}
                    aria-label={`Ver efeito de ${card.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectCard(card.id);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute right-1 z-20 rounded-lg bg-[#080B18]/90 hover:bg-[#172042] border border-[#C89B3C]/60 text-[#F6E2A5] flex items-center justify-center shadow-md cursor-pointer transition-colors ${
                      isDense ? 'top-6 w-5.5 h-5.5' : 'top-8 w-7 h-7 sm:w-8 sm:h-8'
                    }`}
                  >
                    <Eye className={isDense ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                  </button>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Visual Card Grid (Isolated Stacking Context + Bottom Safe Padding) */}
      <div
        data-testid="deck-builder-card-grid"
        className={
          gridCols === 2
            ? 'relative z-0 isolate grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pb-24 sm:pb-6'
            : gridCols === 3
            ? 'relative z-0 isolate grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3.5 pb-24 sm:pb-6'
            : 'relative z-0 isolate grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-1.5 sm:gap-3 pb-24 sm:pb-6'
        }
      >
        {filteredCatalog.length === 0 && (
          <div className="col-span-full rounded-xl bg-[#0D1226] border border-slate-800 p-6 text-center space-y-2">
            <p className="font-display text-sm text-[#F6E2A5]">Nenhuma carta encontrada</p>
            <button
              type="button"
              onClick={() => {
                setCostFilter('all');
                setTypeFilter('all');
                setOnlyInDeck(false);
              }}
              className="rounded-lg bg-[#182143] border border-[#C89B3C]/50 px-3 py-1.5 text-xs font-semibold text-[#F6E2A5] cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        )}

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
          const isDense = gridCols === 4;

          return (
            <motion.div
              key={card.id}
              data-testid={`deck-grid-card-${card.id}`}
              data-in-deck={inDeck}
              animate={justAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
              whileTap={!locked && !isMaxed ? { scale: 0.96 } : undefined}
              transition={{ duration: 0.16 }}
              className={`relative z-0 isolate rounded-xl transition-opacity ${
                locked
                  ? 'opacity-45'
                  : isMaxed && !isSelectedInDeck
                  ? 'opacity-45'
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
                <AmigoCard
                  variant="showcase"
                  dense={isDense}
                  card={card}
                  dexNumber={idx + 1}
                  stage={userCard?.stage ?? 1}
                  copies={ownedCopies}
                  serialNumber={userCard?.serialNumber}
                  locked={locked}
                  interactiveTilt={false}
                />
              </button>

              {/* Corner Copy Count Badge for cards with 0 copies in deck */}
              {!locked && !isSelectedInDeck && (
                <span
                  data-testid={`deck-copy-badge-${card.id}`}
                  className={`pointer-events-none absolute left-1 z-20 rounded-md px-1 py-0.5 font-mono-num font-extrabold border shadow-md bg-[#080B18]/85 border-slate-700/80 text-slate-300 ${
                    isDense ? 'top-6 text-[8px]' : 'top-8 text-[9px] sm:text-[10px]'
                  }`}
                >
                  {inDeck}/{maxAllowed}
                  {isSingleOnly ? ' ★' : ''}
                </span>
              )}

              {/* Direct On-Card Stepper Pill (- X/max +) for cards with >= 1 copy in deck */}
              {!locked && isSelectedInDeck && (
                <div
                  data-testid={`deck-stepper-${card.id}`}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute left-1/2 -translate-x-1/2 z-20 flex items-center rounded-full bg-[#071326]/95 border border-[#38BDF8] shadow-[0_4px_14px_rgba(0,0,0,0.85),0_0_12px_rgba(56,189,248,0.35)] ${
                    isDense
                      ? 'bottom-[30px] gap-0.5 p-0.5'
                      : 'bottom-[44px] sm:bottom-[48px] gap-1 p-0.5'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`deck-stepper-dec-${card.id}`}
                    aria-label={`Remover 1 cópia de ${card.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveOneCopy(card.id);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`rounded-full bg-[#13294B] hover:bg-rose-950/90 text-[#F6E2A5] hover:text-rose-200 flex items-center justify-center cursor-pointer transition-colors ${
                      isDense ? 'w-5 h-5' : 'w-6 h-6 sm:w-7 sm:h-7'
                    }`}
                  >
                    <Minus className={isDense ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />
                  </button>

                  <span
                    data-testid={`deck-copy-badge-${card.id}`}
                    className={`font-mono-num font-extrabold text-[#BAE6FD] whitespace-nowrap select-none text-center ${
                      isDense ? 'text-[8.5px] min-w-[18px]' : 'text-[10px] sm:text-[11px] min-w-[24px]'
                    }`}
                  >
                    {inDeck}/{maxAllowed}
                  </span>

                  <button
                    type="button"
                    data-testid={`deck-stepper-inc-${card.id}`}
                    aria-label={`Adicionar 1 cópia de ${card.name}`}
                    disabled={isMaxed}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddCard(card);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`rounded-full flex items-center justify-center transition-colors ${
                      isDense ? 'w-5 h-5' : 'w-6 h-6 sm:w-7 sm:h-7'
                    } ${
                      isMaxed
                        ? 'bg-slate-800/80 text-slate-500 cursor-not-allowed opacity-50'
                        : 'bg-[#0284C7] hover:bg-[#38BDF8] text-[#070913] cursor-pointer'
                    }`}
                  >
                    <Plus className={isDense ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />
                  </button>
                </div>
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
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute right-1 z-20 rounded-lg bg-[#080B18]/90 hover:bg-[#172042] border border-[#C89B3C]/60 text-[#F6E2A5] flex items-center justify-center shadow-md cursor-pointer transition-colors ${
                  isDense ? 'top-6 w-5.5 h-5.5' : 'top-8 w-7 h-7 sm:w-8 sm:h-8'
                }`}
              >
                <Eye className={isDense ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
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
