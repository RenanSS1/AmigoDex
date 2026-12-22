import React, { useState } from 'react';
import {
  Check,
  Coins,
  Database,
  Infinity as InfinityIcon,
  Info,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  PackageOpen,
  Pencil,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Swords,
  Unlock,
  Wrench,
} from 'lucide-react';
import { OPPONENT_PRESETS, SEASON_1_ID } from '../game/cards';
import {
  PASSIVE_TIER_LABELS,
  calculateCardCost,
  type PassiveTier,
} from '../game/cardCost';
import { MAX_DECK_SIZE, MAX_SAVED_DECKS, isDeckBattleReady, type SavedDeck } from '../game/decks';
import { ELEMENT_LIST, ELEMENT_META } from '../game/elements';
import type {
  CardDefinition,
  ElementType,
  PlayerProfile,
  Rarity,
} from '../game/types';
import { isSupabaseConfigured, signInWithGoogle, signOutSupabase } from '../services/supabase';
import { DEFAULT_DEV_FLAGS, type DevFlags } from '../services/repository';

interface ProfileAdminViewProps {
  profile: PlayerProfile;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  supabaseEmail?: string;
  showAdmin: boolean;
  devFlags?: DevFlags;
  onToggleAdmin: (open: boolean) => void;
  onSelectActiveDeck: (deckId: string) => void;
  onOpenMyDecks: (editDeckId?: string) => void;
  onSaveAdminCard: (card: CardDefinition) => void;
  onUpdateDevFlags: (patch: Partial<DevFlags>) => void;
  onDevUnlockAllCards: (includeCreatorPromo: boolean) => void;
  onDevMaxEvolutionAll: () => void;
  onDevAddCoins: (amount: number) => void;
  onDevUnlockDailyPack: () => void;
  onDevResetPveFirstClear: () => void;
  onResetLocal: () => void;
}

export const ProfileAdminView: React.FC<ProfileAdminViewProps> = ({
  profile,
  savedDecks,
  activeDeckId,
  supabaseEmail,
  showAdmin,
  devFlags = DEFAULT_DEV_FLAGS,
  onToggleAdmin,
  onSelectActiveDeck,
  onOpenMyDecks,
  onSaveAdminCard,
  onUpdateDevFlags,
  onDevUnlockAllCards,
  onDevMaxEvolutionAll,
  onDevAddCoins,
  onDevUnlockDailyPack,
  onDevResetPveFirstClear,
  onResetLocal,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [rarity, setRarity] = useState<Rarity>('rara');
  const [primaryType, setPrimaryType] = useState<ElementType>('fisico');
  const [baseHp, setBaseHp] = useState(3);
  const [baseAtk, setBaseAtk] = useState(2);
  const [passiveTier, setPassiveTier] = useState<PassiveTier>('light');
  const [cost, setCost] = useState(() => calculateCardCost(2, 3, 'light'));
  const [passiveName, setPassiveName] = useState('');
  const [passiveDesc, setPassiveDesc] = useState('');
  const [adminSavedMsg, setAdminSavedMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<'signin' | 'signout' | null>(null);
  const [includeCreatorPromo, setIncludeCreatorPromo] = useState(false);
  const [devFeedback, setDevFeedback] = useState<string | null>(null);

  const canShowDevPanel = Boolean(import.meta.env.DEV) || Boolean(devFlags.devModeEnabled);

  const triggerDevFeedback = (msg: string) => {
    setDevFeedback(msg);
    setTimeout(() => setDevFeedback(null), 3000);
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading('signin');
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('Não foi possível iniciar o login com Google. Tente novamente em instantes.');
      setAuthLoading(null);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setAuthLoading('signout');
    try {
      await signOutSupabase();
    } catch {
      setAuthError('Não foi possível sair da conta agora. Tente novamente.');
    } finally {
      setAuthLoading(null);
    }
  };

  const handleStatsChange = (nextAtk: number, nextHp: number, nextTier: PassiveTier) => {
    const clampedAtk = Math.min(6, Math.max(1, nextAtk || 1));
    const clampedHp = Math.min(7, Math.max(1, nextHp || 1));
    setBaseAtk(clampedAtk);
    setBaseHp(clampedHp);
    setPassiveTier(nextTier);
    setCost(calculateCardCost(clampedAtk, clampedHp, nextTier));
  };

  const handleAdminCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subtitle.trim()) return;
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');

    const newCard: CardDefinition = {
      id: `${slug}_${Date.now().toString().slice(-4)}`,
      seasonId: SEASON_1_ID,
      characterSlug: slug,
      name: name.trim(),
      subtitle: subtitle.trim(),
      rarity,
      isPromo: false,
      isTier1Base: false,
      primaryType,
      baseHp: Math.min(7, Math.max(1, baseHp)),
      baseAtk: Math.min(6, Math.max(1, baseAtk)),
      baseDef: 76,
      baseSpd: 78,
      passiveTier,
      cost: Math.min(6, Math.max(1, cost)),
      hasTaunt: primaryType === 'tanque',
      passiveName: passiveName.trim() || 'Vontade da Arena',
      passiveDesc: passiveDesc.trim() || 'Habilidade customizada cadastrada via painel /admin.',
      moves: [
        {
          id: `${slug}_m1`,
          name: 'Golpe Padrão',
          type: primaryType,
          description: 'Ataque direto da carta.',
        },
        {
          id: `${slug}_m2`,
          name: 'Pulso Tático',
          type: primaryType,
          description: 'Ataque tático de pressão.',
        },
        {
          id: `${slug}_m3`,
          name: 'Golpe Supremo',
          type: primaryType,
          description: 'Finalizador da Temporada 1.',
        },
      ],
      artStyleKey: 'renan_base',
      lore: `Carta adicionada via Painel Admin (${subtitle.trim()}).`,
    };

    onSaveAdminCard(newCard);
    setName('');
    setSubtitle('');
    setPassiveName('');
    setPassiveDesc('');
    setAdminSavedMsg(`Carta "${newCard.name}" adicionada ao catálogo da Temporada 1!`);
    setTimeout(() => setAdminSavedMsg(null), 4000);
  };

  return (
    <section aria-label="Perfil e Conta" className="w-full max-w-5xl mx-auto space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Saved Decks Summary (Links to Album > Meus Decks Visual Builder) */}
        <div className="lg:col-span-7 rounded-xl bg-[#10152B] border border-[#C89B3C]/40 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#F6E2A5]">
                Decks Salvos ({savedDecks.length}/{MAX_SAVED_DECKS})
              </h1>
              <p className="text-[11px] text-slate-400">
                Gerencie e monte seus decks visuais em Álbum › Meus Decks
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenMyDecks()}
                className="min-h-[36px] rounded-lg px-3 text-xs font-bold bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Meus Decks</span>
              </button>
              {profile.isAdmin && (
                <button
                  type="button"
                  onClick={() => onToggleAdmin(!showAdmin)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showAdmin
                      ? 'bg-[#C89B3C] text-[#070913] border-[#F6E2A5]'
                      : 'bg-[#080B18] text-slate-300 border-slate-700 hover:border-[#C89B3C]/60'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {savedDecks.length === 0 ? (
              <div className="rounded-lg bg-[#080B18] border border-slate-800 px-3.5 py-4 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  Nenhum deck salvo ainda.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenMyDecks('__new__')}
                  className="h-8 px-3 rounded-md bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-xs font-bold cursor-pointer"
                >
                  Montar Primeiro Deck
                </button>
              </div>
            ) : (
              savedDecks.map((deck) => {
                const isActive = deck.id === activeDeckId;
                const ready = isDeckBattleReady(deck.cardIds);
                return (
                  <div
                    key={deck.id}
                    className={`min-h-[52px] rounded-lg px-3 py-2 border flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-[#1D274D] border-[#C89B3C] text-[#F6E2A5]'
                        : 'bg-[#080B18] border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{deck.name}</p>
                      <p className="text-[10px] font-mono-num text-slate-400">
                        <span className={ready ? 'text-emerald-300' : 'text-amber-300'}>
                          {deck.cardIds.length}/{MAX_DECK_SIZE} cartas
                        </span>
                        {isActive && ' · Em uso'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => onSelectActiveDeck(deck.id)}
                        className={`h-8 px-2.5 rounded-md text-[11px] font-bold border flex items-center gap-1 ${
                          isActive
                            ? 'bg-[#0F1733] border-[#C89B3C]/50 text-[#F6E2A5] cursor-default'
                            : 'bg-[#0A0F22] hover:bg-[#161F42] border-slate-700 text-slate-200 cursor-pointer'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3" />}
                        <span>{isActive ? 'Ativo' : 'Usar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMyDecks(deck.id)}
                        className="h-8 px-2.5 rounded-md bg-[#161E3C] hover:bg-[#212D58] border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Compact Profile & Persistence */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl bg-[#10152B] border border-[#C89B3C]/40 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#F6E2A5] truncate">
                {profile.displayName}
              </h2>
              <span className="font-mono-num text-xs font-bold text-[#E5C16C] shrink-0">
                Nv. {profile.level}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
              <div className="rounded-lg bg-[#080B18] border border-slate-800 p-2">
                <p className="text-[10px] text-slate-400">XP</p>
                <p className="text-sm font-bold text-sky-300">{profile.xp}</p>
              </div>
              <div className="rounded-lg bg-[#080B18] border border-slate-800 p-2">
                <p className="text-[10px] text-slate-400">PvE</p>
                <p className="text-sm font-bold text-emerald-300">
                  {profile.clearedPveIds.length}/{OPPONENT_PRESETS.length}
                </p>
              </div>
              <div className="rounded-lg bg-[#080B18] border border-slate-800 p-2">
                <p className="text-[10px] text-slate-400">Pacotes</p>
                <p className="text-sm font-bold text-[#E5C16C]">{profile.packsOpenedCount}</p>
              </div>
            </div>

            <div className="rounded-lg bg-[#080B18] border border-slate-800 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-sky-300 shrink-0">
                  <Database className="w-3.5 h-3.5" />
                  <span>{isSupabaseConfigured ? 'Conta Google' : 'Local'}</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {supabaseEmail ? 'Sincronizado' : isSupabaseConfigured ? 'Desconectado' : 'localStorage'}
                </span>
              </div>

              {supabaseEmail && (
                <div
                  data-testid="authenticated-account-info"
                  className="rounded-md bg-[#0E1630] border border-sky-500/25 px-2.5 py-2 space-y-0.5"
                >
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {profile.displayName}
                  </p>
                  <p className="font-mono-num text-[11px] text-sky-200 break-all">
                    {supabaseEmail}
                  </p>
                </div>
              )}

              {isSupabaseConfigured && !supabaseEmail && (
                <p
                  data-testid="local-progress-warning"
                  className="rounded-md bg-amber-950/35 border border-amber-500/30 px-2.5 py-2 text-[11px] leading-snug text-amber-200 flex items-start gap-1.5"
                >
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
                  <span>Seu progresso atual está salvo apenas neste aparelho até entrar com Google.</span>
                </p>
              )}

              {authError && (
                <p role="alert" className="text-xs text-rose-300">
                  {authError}
                </p>
              )}

              {isSupabaseConfigured && (
                supabaseEmail ? (
                  <button
                    type="button"
                    disabled={authLoading !== null}
                    onClick={handleSignOut}
                    className="w-full min-h-[40px] rounded-lg bg-[#161D3A] hover:bg-[#222D56] disabled:opacity-60 disabled:cursor-not-allowed text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {authLoading === 'signout' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saindo...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-4 h-4" />
                        <span>Sair</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading !== null}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[40px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-70 disabled:cursor-not-allowed text-[#070913] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {authLoading === 'signin' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Conectando...</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>Entrar com Google</span>
                      </>
                    )}
                  </button>
                )
              )}
            </div>

            {!canShowDevPanel && (
              <button
                type="button"
                data-testid="reset-local-button"
                onClick={onResetLocal}
                className="w-full min-h-[40px] rounded-lg bg-[#0B0F20] hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Resetar Local</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Discreet Dev / Testing Panel (only in DEV or when devModeEnabled flag is active) */}
      {canShowDevPanel && (
        <div
          data-testid="dev-mode-panel"
          className="rounded-xl bg-[#0C1124] border border-amber-500/35 p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-bold text-[#F6E2A5] truncate">
                Modo Dev / Testes
              </h2>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold tracking-wider uppercase text-amber-300 shrink-0">
                DEV
              </span>
            </div>
            <span className="text-[10px] font-mono-num text-slate-400 hidden sm:inline">
              localStorage · sem Supabase
            </span>
          </div>

          {devFeedback && (
            <div
              role="status"
              className="rounded-lg bg-amber-950/40 border border-amber-500/40 px-3 py-2 text-[11px] font-medium text-amber-200"
            >
              {devFeedback}
            </div>
          )}

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={devFlags.devInfinitePacks}
              data-testid="dev-toggle-infinite-packs"
              onClick={() => {
                const next = !devFlags.devInfinitePacks;
                onUpdateDevFlags({ devInfinitePacks: next });
                triggerDevFeedback(
                  next ? 'Pacotes infinitos ativado.' : 'Pacotes infinitos desativado.'
                );
              }}
              className={`min-h-[48px] rounded-lg px-3 py-2 border flex items-center justify-between gap-3 cursor-pointer transition-colors text-left ${
                devFlags.devInfinitePacks
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                  : 'bg-[#080B18] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <InfinityIcon className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Pacotes infinitos</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    Sem cooldown e sem gastar moedas
                  </p>
                </div>
              </div>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  devFlags.devInfinitePacks ? 'bg-amber-400 justify-end' : 'bg-slate-700 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#070913]" />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={devFlags.devFreeEvolution}
              data-testid="dev-toggle-free-evolution"
              onClick={() => {
                const next = !devFlags.devFreeEvolution;
                onUpdateDevFlags({ devFreeEvolution: next });
                triggerDevFeedback(
                  next ? 'Evoluções livres ativado.' : 'Evoluções livres desativado.'
                );
              }}
              className={`min-h-[48px] rounded-lg px-3 py-2 border flex items-center justify-between gap-3 cursor-pointer transition-colors text-left ${
                devFlags.devFreeEvolution
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                  : 'bg-[#080B18] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Evoluções livres</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    Evoluir qualquer carta liberada até E4
                  </p>
                </div>
              </div>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  devFlags.devFreeEvolution ? 'bg-amber-400 justify-end' : 'bg-slate-700 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#070913]" />
              </span>
            </button>
          </div>

          {/* Unlock all cards with Creator Mythic option */}
          <div className="rounded-lg bg-[#080B18] border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCreatorPromo}
                onChange={(e) => setIncludeCreatorPromo(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-400 cursor-pointer"
              />
              <span>Incluir Mítica &ldquo;Criador do AmigoDex&rdquo;</span>
            </label>
            <button
              type="button"
              data-testid="dev-unlock-all-cards"
              onClick={() => {
                onDevUnlockAllCards(includeCreatorPromo);
                triggerDevFeedback(
                  includeCreatorPromo
                    ? 'Todas as cartas liberadas (incluindo Criador do AmigoDex).'
                    : 'Todas as cartas padrão liberadas (sem a Mítica exclusiva).'
                );
              }}
              className="min-h-[40px] rounded-lg px-3.5 bg-[#192142] hover:bg-[#24305E] border border-amber-400/45 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              <Unlock className="w-3.5 h-3.5 text-amber-300" />
              <span>Liberar todas as cartas</span>
            </button>
          </div>

          {/* Quick Actions Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="dev-unlock-daily-pack"
              onClick={() => {
                onDevUnlockDailyPack();
                triggerDevFeedback('Pacote diário e extra semanal liberados localmente.');
              }}
              className="min-h-[42px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] border border-slate-700 hover:border-sky-400/50 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <PackageOpen className="w-3.5 h-3.5 text-sky-300" />
              <span>Liberar pacote diário</span>
            </button>

            <button
              type="button"
              data-testid="dev-reset-pve-first-clear"
              onClick={() => {
                onDevResetPveFirstClear();
                triggerDevFeedback('First Clear PvE e Desafio do Criador resetados (álbum mantido).');
              }}
              className="min-h-[42px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] border border-slate-700 hover:border-emerald-400/50 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Swords className="w-3.5 h-3.5 text-emerald-300" />
              <span>Resetar First Clear PvE</span>
            </button>

            <button
              type="button"
              data-testid="dev-max-evolution"
              onClick={() => {
                onDevMaxEvolutionAll();
                triggerDevFeedback('Evolução máxima (E4 / 12 cópias) aplicada às cartas liberadas.');
              }}
              className="min-h-[42px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] border border-slate-700 hover:border-amber-400/50 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Liberar evolução máxima</span>
            </button>

            <button
              type="button"
              data-testid="dev-add-coins"
              onClick={() => {
                onDevAddCoins(1000);
                triggerDevFeedback('+1000 moedas adicionadas localmente.');
              }}
              className="min-h-[42px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] border border-slate-700 hover:border-[#C89B3C]/60 text-[#F6E2A5] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Coins className="w-3.5 h-3.5 text-[#E5C16C]" />
              <span>+1000 Moedas</span>
            </button>

            <button
              type="button"
              data-testid="reset-local-button"
              onClick={onResetLocal}
              className="min-h-[42px] rounded-lg px-3 bg-[#0B0F20] hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors sm:col-span-2 lg:col-span-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetar local</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Painel /admin */}
      {profile.isAdmin && showAdmin && (
        <div className="rounded-xl bg-[#10152B] border border-[#C89B3C]/40 p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#F6E2A5] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#E5C16C]" />
              <span>Admin · Nova Carta</span>
            </h2>
          </div>

          {adminSavedMsg && (
            <div
              role="status"
              className="rounded-lg bg-emerald-950/70 border border-emerald-500/60 px-4 py-2.5 text-xs text-emerald-200"
            >
              {adminSavedMsg}
            </div>
          )}

          <form onSubmit={handleAdminCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-name" className="block text-xs text-slate-300 mb-1">
                  Nome da Carta
                </label>
                <input
                  id="adm-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Enrico"
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="adm-sub" className="block text-xs text-slate-300 mb-1">
                  Subtítulo / Edição
                </label>
                <input
                  id="adm-sub"
                  required
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Ex.: Mercador do Gengar"
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-rarity" className="block text-xs text-slate-300 mb-1">
                  Raridade
                </label>
                <select
                  id="adm-rarity"
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value as Rarity)}
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                >
                  <option value="comum">Comum</option>
                  <option value="incomum">Incomum</option>
                  <option value="rara">Rara</option>
                  <option value="epica">Épica</option>
                  <option value="mitica">Mítica</option>
                </select>
              </div>
              <div>
                <label htmlFor="adm-t1" className="block text-xs text-slate-300 mb-1">
                  Tipo
                </label>
                <select
                  id="adm-t1"
                  value={primaryType}
                  onChange={(e) => setPrimaryType(e.target.value as ElementType)}
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                >
                  {ELEMENT_LIST.map((el) => (
                    <option key={el} value={el}>
                      {ELEMENT_META[el].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div>
                <label htmlFor="adm-atk" className="block text-xs text-slate-300 mb-1">
                  ATQ (1–6)
                </label>
                <input
                  id="adm-atk"
                  type="number"
                  min={1}
                  max={6}
                  value={baseAtk}
                  onChange={(e) => handleStatsChange(Number(e.target.value), baseHp, passiveTier)}
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm font-mono-num text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="adm-hp" className="block text-xs text-slate-300 mb-1">
                  Vida (1–7)
                </label>
                <input
                  id="adm-hp"
                  type="number"
                  min={1}
                  max={7}
                  value={baseHp}
                  onChange={(e) => handleStatsChange(baseAtk, Number(e.target.value), passiveTier)}
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm font-mono-num text-slate-100"
                />
              </div>
              <div className="col-span-2 sm:col-span-2">
                <label htmlFor="adm-tier" className="block text-xs text-slate-300 mb-1">
                  Passiva (Peso)
                </label>
                <select
                  id="adm-tier"
                  value={passiveTier}
                  onChange={(e) =>
                    handleStatsChange(baseAtk, baseHp, e.target.value as PassiveTier)
                  }
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                >
                  {(Object.keys(PASSIVE_TIER_LABELS) as PassiveTier[]).map((tier) => (
                    <option key={tier} value={tier}>
                      {PASSIVE_TIER_LABELS[tier]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adm-cost" className="block text-xs text-slate-300 mb-1">
                  Custo Auto (1–6)
                </label>
                <input
                  id="adm-cost"
                  type="number"
                  min={1}
                  max={6}
                  value={cost}
                  onChange={(e) => setCost(Math.min(6, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-sky-500/50 px-3 text-sm font-mono-num font-bold text-sky-300"
                />
              </div>
              <div>
                <label htmlFor="adm-passive" className="block text-xs text-slate-300 mb-1">
                  Nome da Passiva
                </label>
                <input
                  id="adm-passive"
                  value={passiveName}
                  onChange={(e) => setPassiveName(e.target.value)}
                  placeholder="Ex.: Olho de Mercado"
                  className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="adm-pdesc" className="block text-xs text-slate-300 mb-1">
                Descrição da Passiva
              </label>
              <input
                id="adm-pdesc"
                value={passiveDesc}
                onChange={(e) => setPassiveDesc(e.target.value)}
                placeholder="Efeito tático da carta na arena..."
                className="w-full min-h-[44px] rounded-lg bg-[#080B18] border border-slate-700 px-3 text-sm text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-bold text-sm px-5 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Carta</span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
