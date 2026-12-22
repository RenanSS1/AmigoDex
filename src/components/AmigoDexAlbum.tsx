import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Grid2x2,
  Grid3x3,
  Layers,
  PackageOpen,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  loadAlbumPreferences,
  saveAlbumPreferences,
  type OwnershipFilter,
} from '../game/albumPrefs';
import { soundFx } from '../game/audio';
import type { SavedDeck } from '../game/decks';
import { getDeckReadinessGuidance } from '../game/onboarding';
import { ELEMENT_LIST, ELEMENT_META } from '../game/elements';
import { EVOLUTION_LABELS, getNextStageInfo } from '../game/evolution';
import type { CardDefinition, ElementType, Rarity, UserCardState } from '../game/types';
import { DeckBuilderPanel } from './DeckBuilderPanel';
import { ElementCrest, ElementIcon } from './ElementBadge';
import { EvolutionLevelPips, AmigoCard } from './AmigoCard';

export type AlbumMode = 'collection' | 'decks';

interface AmigoDexAlbumProps {
  catalog: CardDefinition[];
  inventory: Record<string, UserCardState>;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  albumMode: AlbumMode;
  editingDeckId: string | null;
  devFreeEvolution?: boolean;
  onChangeAlbumMode: (mode: AlbumMode) => void;
  onStartEditingDeck: (deckId: string | null) => void;
  onSelectActiveDeck: (deckId: string) => void;
  onSaveDeck: (
    payload: { id?: string; name: string; cardIds: string[]; accessoryCardId?: string | null },
    setAsActive?: boolean
  ) => SavedDeck;
  onDeleteDeck: (deckId: string) => void;
  onEvolveCard: (cardId: string) => void;
  onGoToPacks: () => void;
}

const RARITY_FILTERS: { id: 'all' | Rarity; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'comum', label: 'Comum' },
  { id: 'incomum', label: 'Incomum' },
  { id: 'rara', label: 'Rara' },
  { id: 'epica', label: 'Épica' },
  { id: 'mitica', label: 'Mítica' },
];

const OWNERSHIP_FILTERS: { id: OwnershipFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'owned', label: 'Apenas obtidas' },
  { id: 'missing', label: 'Faltantes' },
];

export const AmigoDexAlbum: React.FC<AmigoDexAlbumProps> = ({
  catalog,
  inventory,
  savedDecks,
  activeDeckId,
  albumMode,
  editingDeckId,
  devFreeEvolution = false,
  onChangeAlbumMode,
  onStartEditingDeck,
  onSelectActiveDeck,
  onSaveDeck,
  onDeleteDeck,
  onEvolveCard,
  onGoToPacks,
}) => {
  const [initialPrefs] = useState(() => loadAlbumPreferences());
  const [search, setSearch] = useState(initialPrefs.search);
  const [typeFilter, setTypeFilter] = useState<'all' | ElementType>(initialPrefs.typeFilter);
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>(initialPrefs.rarityFilter);
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>(
    initialPrefs.ownershipFilter
  );
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [gridCols, setGridCols] = useState<2 | 3>(initialPrefs.gridCols);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [evolvingCardId, setEvolvingCardId] = useState<string | null>(null);
  const [evoBurstKey, setEvoBurstKey] = useState(0);

  const handleTriggerEvolve = (cardId: string) => {
    if (evolvingCardId) return;
    soundFx.playVictory();
    setEvolvingCardId(cardId);
    setEvoBurstKey((k) => k + 1);
    window.setTimeout(() => {
      onEvolveCard(cardId);
    }, 360);
    window.setTimeout(() => {
      setEvolvingCardId((curr) => (curr === cardId ? null : curr));
    }, 1050);
  };

  useEffect(() => {
    saveAlbumPreferences({
      search,
      typeFilter,
      rarityFilter,
      ownershipFilter,
      gridCols,
    });
  }, [search, typeFilter, rarityFilter, ownershipFilter, gridCols]);

  const catalogIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    catalog.forEach((c, idx) => map.set(c.id, idx + 1));
    return map;
  }, [catalog]);

  const unlockedCount = useMemo(
    () => catalog.filter((c) => Boolean(inventory[c.id])).length,
    [catalog, inventory]
  );
  const completionPct = Math.round((unlockedCount / Math.max(1, catalog.length)) * 100);

  const activeFiltersCount =
    (rarityFilter !== 'all' ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (ownershipFilter !== 'all' ? 1 : 0);

  const clearFilters = () => {
    setRarityFilter('all');
    setTypeFilter('all');
    setOwnershipFilter('all');
  };

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((card) => {
      const owned = Boolean(inventory[card.id]);
      if (ownershipFilter === 'owned' && !owned) return false;
      if (ownershipFilter === 'missing' && owned) return false;
      if (rarityFilter !== 'all' && card.rarity !== rarityFilter) return false;
      if (typeFilter !== 'all' && card.primaryType !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = `${card.name} ${card.subtitle} ${card.lore}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, inventory, ownershipFilter, rarityFilter, search, typeFilter]);

  const guidance = useMemo(
    () => getDeckReadinessGuidance(catalog, inventory, savedDecks),
    [catalog, inventory, savedDecks]
  );

  const shouldPulseDecksTab = guidance.status === 'need_deck' && albumMode !== 'decks';
  const isEditingInDecks = albumMode === 'decks' && Boolean(editingDeckId);

  const handleBuildFirstDeck = () => {
    soundFx.playClick();
    onChangeAlbumMode('decks');
    onStartEditingDeck(savedDecks[0]?.id ?? '__new__');
  };

  const selectedCard = selectedCardId
    ? catalog.find((c) => c.id === selectedCardId) ?? null
    : null;
  const selectedState = selectedCard ? inventory[selectedCard.id] : undefined;

  return (
    <section aria-label="Álbum AmigoDex" className="w-full max-w-6xl mx-auto space-y-3.5">
      {/* Segmented Control: Coleção | Meus Decks */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Modo do Álbum"
          className="inline-grid grid-cols-2 p-1 rounded-xl bg-[#0B1022] border border-[#C89B3C]/35 w-full sm:w-auto sm:min-w-[260px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={albumMode === 'collection'}
            data-testid="album-mode-collection"
            onClick={() => {
              onStartEditingDeck(null);
              onChangeAlbumMode('collection');
            }}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              albumMode === 'collection'
                ? 'bg-[#C89B3C] text-[#070913] shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Coleção
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={albumMode === 'decks'}
            data-testid="album-mode-decks"
            data-pulse={shouldPulseDecksTab ? 'true' : 'false'}
            onClick={() => onChangeAlbumMode('decks')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              albumMode === 'decks'
                ? 'bg-[#C89B3C] text-[#070913] shadow-sm'
                : shouldPulseDecksTab
                ? 'text-[#F6E2A5] bg-[#162044] ring-1 ring-[#C89B3C]/75 shadow-[0_0_14px_rgba(200,155,60,0.35)] animate-pulse'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Meus Decks ({savedDecks.length})
          </button>
        </div>

        <span className="hidden sm:inline font-mono-num text-xs text-slate-400">
          {unlockedCount}/{catalog.length} cartas obtidas
        </span>
      </div>

      {/* Contextual Day-1 Onboarding Banner */}
      {!isEditingInDecks && guidance.status === 'need_cards' && (
        <div
          data-testid="album-guidance-need-cards"
          className="rounded-xl bg-[#0E152D] border border-sky-400/45 px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PackageOpen className="w-4 h-4 text-sky-300 shrink-0" />
            <p className="text-xs font-semibold text-slate-100 leading-snug">
              Você tem <span className="font-mono-num text-sky-300 font-bold">{guidance.cardCount}/{guidance.targetCount}</span> cartas para montar seu deck. Abra seus pacotes!
            </p>
          </div>
          <button
            type="button"
            data-testid="album-go-to-packs-btn"
            onClick={onGoToPacks}
            className="min-h-[36px] px-3 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#070913] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Ir para Pacotes
          </button>
        </div>
      )}

      {!isEditingInDecks && guidance.status === 'need_deck' && (
        <div
          data-testid="album-guidance-need-deck"
          className="rounded-xl bg-gradient-to-r from-[#1A1508]/95 to-[#121A36] border border-[#C89B3C]/70 px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-[0_8px_22px_rgba(200,155,60,0.16)]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="w-4 h-4 text-[#F6E2A5] shrink-0" />
            <p className="text-xs font-bold text-[#F6E2A5] leading-snug">
              Agora monte seu primeiro deck ({guidance.targetCount} cartas)!
            </p>
          </div>
          <button
            type="button"
            data-testid="album-build-deck-btn"
            onClick={handleBuildFirstDeck}
            className="min-h-[36px] px-3 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Montar Deck
          </button>
        </div>
      )}

      {albumMode === 'decks' ? (
        <DeckBuilderPanel
          catalog={catalog}
          inventory={inventory}
          savedDecks={savedDecks}
          activeDeckId={activeDeckId}
          editingDeckId={editingDeckId}
          onStartEditingDeck={onStartEditingDeck}
          onSelectActiveDeck={onSelectActiveDeck}
          onSaveDeck={onSaveDeck}
          onDeleteDeck={onDeleteDeck}
          onInspectCard={(id) => setSelectedCardId(id)}
        />
      ) : (
        <>
          {/* 1. Compact 1-Line Progress Strip */}
          <div className="flex items-center gap-3 px-0.5">
            <span className="font-mono-num text-xs font-bold text-[#F6E2A5] whitespace-nowrap shrink-0">
              T1 • {unlockedCount}/{catalog.length}
            </span>

            <div className="h-1.5 flex-1 rounded-full bg-[#0D1326] border border-[#C89B3C]/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C89B3C] to-[#38BDF8] transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>

            <span className="font-mono-num text-xs font-bold text-[#E5C16C] whitespace-nowrap shrink-0">
              {completionPct}%
            </span>
          </div>

          {/* 2. Unified 1-Line Search + Grid Toggle + Filter Sheet Trigger */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="album-search" className="sr-only">
                Buscar carta
              </label>
              <input
                id="album-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="w-full h-10 rounded-lg bg-[#0D1226] border border-slate-700/80 focus:border-[#C89B3C] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={() => setGridCols((c) => (c === 2 ? 3 : 2))}
              aria-label={gridCols === 2 ? 'Mudar para 3 colunas' : 'Mudar para 2 colunas'}
              title={gridCols === 2 ? '3 colunas' : '2 colunas'}
              className="w-10 h-10 rounded-lg bg-[#0D1226] hover:bg-[#161E3C] border border-slate-700/80 flex items-center justify-center text-slate-300 hover:text-[#F6E2A5] shrink-0 cursor-pointer transition-colors"
            >
              {gridCols === 2 ? <Grid3x3 className="w-4 h-4" /> : <Grid2x2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              data-testid="album-filter-button"
              onClick={() => setFilterSheetOpen(true)}
              aria-label="Abrir filtros"
              className={`relative w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                activeFiltersCount > 0
                  ? 'bg-[#1A2447] border-[#C89B3C] text-[#F6E2A5]'
                  : 'bg-[#0D1226] hover:bg-[#161E3C] border-slate-700/80 text-slate-300 hover:text-[#F6E2A5]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFiltersCount > 0 && (
                <span
                  data-testid="album-filter-dot"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]"
                />
              )}
            </button>
          </div>

          {/* 3. Clean Showcase Cards Grid */}
          {filteredCards.length === 0 ? (
            <div className="rounded-xl bg-[#0D1226] border border-slate-800 p-8 text-center space-y-2.5">
              <p className="font-display text-base text-[#F6E2A5]">Nenhuma carta encontrada</p>
              {(activeFiltersCount > 0 || search.trim().length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    clearFilters();
                  }}
                  className="rounded-lg bg-[#182143] border border-[#C89B3C]/50 px-3.5 py-2 text-xs font-semibold text-[#F6E2A5] cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            <div
              data-testid="album-showcase-grid"
              className={
                gridCols === 2
                  ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
                  : 'grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5'
              }
            >
              {filteredCards.map((card) => {
                const userCard = inventory[card.id];
                const locked = !userCard;
                const stage = userCard?.stage ?? 1;
                const nextInfo = userCard ? getNextStageInfo(stage, userCard.copies) : null;
                const canEvolveNow =
                  Boolean(userCard) &&
                  (nextInfo?.canEvolveNow || (devFreeEvolution && !card.isPromo && stage < 4));

                return (
                  <AmigoCard
                    key={card.id}
                    variant="showcase"
                    card={card}
                    dexNumber={catalogIndexMap.get(card.id)}
                    stage={stage}
                    copies={userCard?.copies ?? 0}
                    serialNumber={userCard?.serialNumber}
                    locked={locked}
                    canEvolve={canEvolveNow}
                    onClick={() => setSelectedCardId(card.id)}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Filter Bottom-Sheet */}
      <AnimatePresence>
        {filterSheetOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Filtros do Álbum"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setFilterSheetOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#0B1022] border-t sm:border border-[#C89B3C]/50 p-5 space-y-5 max-h-[85dvh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#F6E2A5]">Filtros</h2>
                <button
                  type="button"
                  aria-label="Fechar filtros"
                  onClick={() => setFilterSheetOpen(false)}
                  className="w-9 h-9 rounded-lg bg-[#141B36] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Coleção */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Coleção
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {OWNERSHIP_FILTERS.map((of) => {
                    const active = ownershipFilter === of.id;
                    return (
                      <button
                        key={of.id}
                        type="button"
                        onClick={() => setOwnershipFilter(of.id)}
                        className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#C89B3C] text-[#070913] border-[#F6E2A5]'
                            : 'bg-[#080B18] text-slate-300 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {of.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Raridade */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Raridade
                </p>
                <div className="flex flex-wrap gap-2">
                  {RARITY_FILTERS.map((rf) => {
                    const active = rarityFilter === rf.id;
                    return (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => setRarityFilter(rf.id)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1D274D] text-[#F6E2A5] border-[#C89B3C]'
                            : 'bg-[#080B18] text-slate-300 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {rf.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tipo */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Tipo
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTypeFilter('all')}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold border cursor-pointer transition-colors ${
                      typeFilter === 'all'
                        ? 'bg-[#1D274D] text-sky-200 border-sky-400/75'
                        : 'bg-[#080B18] text-slate-300 border-slate-800 hover:border-slate-600'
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
                        className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'text-white'
                            : 'bg-[#080B18] text-slate-300 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <ElementIcon type={el} className="w-3.5 h-3.5" />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sheet Actions */}
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-[42px] rounded-lg bg-[#141B36] hover:bg-[#1C264A] text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(false)}
                  className="min-h-[42px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-bold cursor-pointer"
                >
                  Ver ({filteredCards.length})
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Card Inspection Overlay */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes de ${selectedCard.name}`}
            data-testid="card-detail-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedCardId(null);
            }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto no-scrollbar"
          >
            {/* Minimalist Translucent Close Button in Top-Right Screen Corner */}
            <button
              type="button"
              data-testid="card-detail-close"
              aria-label="Fechar detalhes da carta"
              onClick={() => setSelectedCardId(null)}
              className="fixed top-4 right-4 z-[60] w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pointer-events-none w-full max-w-sm flex flex-col items-center gap-4 my-auto pt-6 pb-2">
              {/* Floating Interactive 3D Card (No outer frame/modal box) */}
              <motion.div
                data-testid="card-detail-card-wrap"
                initial={{ opacity: 0, scale: 0.9, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 12 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto relative w-full max-w-[252px] sm:max-w-[272px] mx-auto drop-shadow-[0_28px_48px_rgba(0,0,0,0.92)]"
              >
                {/* Evolution Shockwave & Radial Particle Burst */}
                {evolvingCardId === selectedCard.id && (
                  <div
                    key={evoBurstKey}
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-6 z-40 flex items-center justify-center"
                  >
                    <span
                      className="evo-shockwave-ring absolute inset-4 rounded-2xl border-2"
                      style={{
                        borderColor: '#FFF3C4',
                        boxShadow: `0 0 36px ${ELEMENT_META[selectedCard.primaryType].borderTint}, inset 0 0 24px rgba(246,226,165,0.65)`,
                      }}
                    />
                    <span
                      className="evo-flash-overlay absolute inset-6 rounded-xl"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(255,247,214,0.92) 0%, rgba(200,155,60,0.45) 45%, transparent 75%)',
                      }}
                    />
                    {Array.from({ length: 8 }).map((_, i) => {
                      const angle = (i * Math.PI * 2) / 8;
                      const tx = Math.round(Math.cos(angle) * 118);
                      const ty = Math.round(Math.sin(angle) * 145);
                      return (
                        <motion.span
                          key={i}
                          initial={{ x: 0, y: 0, opacity: 1, scale: 1.15 }}
                          animate={{ x: tx, y: ty, opacity: 0, scale: 0.25 }}
                          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute w-2.5 h-2.5 rotate-45 rounded-[1px]"
                          style={{
                            backgroundColor:
                              i % 2 === 0
                                ? '#FFF3C4'
                                : ELEMENT_META[selectedCard.primaryType].borderTint,
                            boxShadow: '0 0 10px rgba(255,243,196,0.9)',
                          }}
                        />
                      );
                    })}
                  </div>
                )}

                <motion.div
                  animate={evolvingCardId === selectedCard.id ? { y: 0 } : { y: [0, -7, 0] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                  className={evolvingCardId === selectedCard.id ? 'evo-pulse-anim' : undefined}
                >
                  <AmigoCard
                    card={selectedCard}
                    stage={selectedState?.stage ?? 1}
                    copies={selectedState?.copies ?? 0}
                    serialNumber={selectedState?.serialNumber}
                    locked={!selectedState}
                    interactiveTilt
                    touchTilt
                    priority
                  />
                </motion.div>
              </motion.div>

              {/* Compact Translucent Glassmorphism Info Block ONLY */}
              <motion.div
                data-testid="card-detail-info-panel"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2, delay: 0.04 }}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full rounded-2xl bg-[#0B1022]/80 backdrop-blur-md border border-[#C89B3C]/45 p-3.5 sm:p-4 space-y-3 shadow-[0_18px_40px_rgba(0,0,0,0.75)]"
              >
                {/* Type Badge */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <ElementCrest type={selectedCard.primaryType} />
                  {selectedCard.cardKind === 'acessorio' && (
                    <span className="rounded-md bg-[#0A1830]/90 border border-sky-400/65 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                      Acessório
                    </span>
                  )}
                  {selectedCard.isPromo && selectedState && (
                    <span className="rounded-md bg-[#1A140A]/90 border border-[#F6E2A5]/60 px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#F6E2A5] inline-flex items-center gap-1">
                      <Award className="w-3 h-3" />
                      <span>
                        EDIÇÃO DO CRIADOR
                        {selectedState.serialNumber
                          ? ` • #${String(selectedState.serialNumber).padStart(3, '0')}`
                          : ''}
                      </span>
                    </span>
                  )}
                </div>

                {/* Single Short Effect Box */}
                <div className="rounded-xl bg-[#101730]/85 border border-[#C89B3C]/35 px-3.5 py-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C16C]">
                    Efeito · {selectedCard.passiveName}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-200 leading-snug mt-1 line-clamp-3">
                    {selectedCard.passiveDesc}
                  </p>
                </div>

                {/* Short Italic Flavor Text */}
                {selectedCard.lore && (
                  <p className="text-xs italic text-slate-300/85 text-center leading-relaxed px-1">
                    “{selectedCard.lore}”
                  </p>
                )}

                {/* Compact Evolution Row (Unlocked Non-Promo Only) */}
                {!selectedCard.isPromo && selectedState && (() => {
                  const next = getNextStageInfo(selectedState.stage, selectedState.copies);
                  const canEvolveFree = devFreeEvolution && selectedState.stage < 4;
                  const canEvolve = next.canEvolveNow || canEvolveFree;
                  return (
                    <div className="rounded-xl bg-[#080B18]/80 border border-slate-700/70 px-3.5 py-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-300 flex items-center gap-2 min-w-0">
                          <EvolutionLevelPips
                            stage={selectedState.stage}
                            size="sm"
                            accentColor={ELEMENT_META[selectedCard.primaryType].borderTint}
                          />
                          <span className="truncate">{EVOLUTION_LABELS[selectedState.stage]}</span>
                          {canEvolveFree && !next.canEvolveNow && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[9px] font-bold tracking-wider text-amber-300 shrink-0">
                              DEV
                            </span>
                          )}
                        </span>
                        <span className="font-mono-num text-slate-300 shrink-0">
                          {selectedState.copies}
                          {next.requiredCopies ? ` / ${next.requiredCopies}` : ''}
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-[#121831] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#C89B3C] to-[#F6E2A5] transition-all duration-300"
                          style={{ width: `${canEvolveFree ? 100 : next.progressPct}%` }}
                        />
                      </div>

                      {canEvolve ? (
                        <button
                          type="button"
                          disabled={evolvingCardId === selectedCard.id}
                          onClick={() => handleTriggerEvolve(selectedCard.id)}
                          className="w-full min-h-[40px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-70 text-[#070913] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            {evolvingCardId === selectedCard.id
                              ? 'Evoluindo...'
                              : canEvolveFree && !next.canEvolveNow
                              ? 'Evoluir Grátis (DEV)'
                              : 'Evoluir Carta'}
                          </span>
                        </button>
                      ) : selectedState.stage === 4 ? (
                        <p className="text-[11px] font-semibold text-[#F6E2A5] flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Visual Máximo Liberado</span>
                        </p>
                      ) : null}
                    </div>
                  );
                })()}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
