import React, { useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Infinity as InfinityIcon,
  Info,
  Loader2,
  LogIn,
  LogOut,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Swords,
  Trophy,
  Unlock,
  Wrench,
} from 'lucide-react';
import { OPPONENT_PRESETS } from '../game/cards';
import type { SavedDeck } from '../game/decks';
import type { DevShopResetMode } from '../game/shopMissions';
import type { PlayerProfile } from '../game/types';
import { isSupabaseConfigured, signInWithGoogle, signOutSupabase } from '../services/supabase';
import { canUseDevCheats, DEFAULT_DEV_FLAGS, type DevFlags } from '../services/repository';

const XP_PER_LEVEL = 150;

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ProfileAdminViewProps {
  profile: PlayerProfile;
  savedDecks: SavedDeck[];
  activeDeckId: string;
  supabaseEmail?: string;
  devFlags?: DevFlags;
  onSelectActiveDeck: (deckId: string) => void;
  onOpenMyDecks: (editDeckId?: string) => void;
  onUpdateDevFlags: (patch: Partial<DevFlags>) => void;
  onDevUnlockAllCards: (includeCreatorPromo: boolean) => void;
  onDevMaxEvolutionAll: () => void;
  onDevAddCoins: (amount: number) => void;
  onDevUnlockDailyPack: () => void;
  onDevResetPveFirstClear: () => void;
  onDevResetDailyShop?: (mode: DevShopResetMode) => Promise<{ ok: boolean; message: string }>;
  onResetLocal: () => void;
}

export const ProfileAdminView: React.FC<ProfileAdminViewProps> = ({
  profile,
  supabaseEmail,
  devFlags = DEFAULT_DEV_FLAGS,
  onUpdateDevFlags,
  onDevUnlockAllCards,
  onDevMaxEvolutionAll,
  onDevAddCoins,
  onDevUnlockDailyPack,
  onDevResetPveFirstClear,
  onDevResetDailyShop,
  onResetLocal,
}) => {
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<'signin' | 'signout' | null>(null);
  const [includeCreatorPromo, setIncludeCreatorPromo] = useState(false);
  const [devFeedback, setDevFeedback] = useState<string | null>(null);
  const [shopResetBusyMode, setShopResetBusyMode] = useState<DevShopResetMode | null>(null);
  const [shopResetFeedback, setShopResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [confirmingResetLocal, setConfirmingResetLocal] = useState(false);

  const canShowDevPanel =
    canUseDevCheats(profile) &&
    (Boolean(import.meta.env.DEV) || Boolean(devFlags.devModeEnabled));

  // Matches repository.ts formula: level = Math.floor(totalXp / 150) + 1
  const levelBaseXp = Math.max(0, (profile.level - 1) * XP_PER_LEVEL);
  const rawXpInLevel = profile.xp - levelBaseXp;
  const xpInLevel =
    rawXpInLevel >= 0 && rawXpInLevel <= XP_PER_LEVEL
      ? rawXpInLevel
      : Math.max(0, profile.xp % XP_PER_LEVEL);
  const xpProgressPct = Math.max(0, Math.min(100, Math.round((xpInLevel / XP_PER_LEVEL) * 100)));

  const showAvatarImage = Boolean(profile.avatarUrl) && !avatarFailed;
  const initials = getInitials(profile.displayName);

  const achievementBadges = [
    {
      id: 'coins',
      label: 'Moedas',
      value: profile.coins.toLocaleString('pt-BR'),
      icon: Coins,
      iconClass: 'text-[#F6E2A5]',
      iconBgClass: 'bg-[#C89B3C]/15 border-[#C89B3C]/40',
      valueClass: 'text-[#F6E2A5]',
    },
    {
      id: 'wins-pvp',
      label: 'Vitórias PvP',
      value: profile.winsPvp.toLocaleString('pt-BR'),
      icon: Trophy,
      iconClass: 'text-sky-300',
      iconBgClass: 'bg-sky-500/15 border-sky-400/35',
      valueClass: 'text-sky-200',
    },
    {
      id: 'packs',
      label: 'Pacotes Abertos',
      value: profile.packsOpenedCount.toLocaleString('pt-BR'),
      icon: PackageOpen,
      iconClass: 'text-amber-300',
      iconBgClass: 'bg-amber-500/15 border-amber-400/35',
      valueClass: 'text-amber-100',
    },
    {
      id: 'pve',
      label: 'Fases PvE',
      value: `${profile.clearedPveIds.length}/${OPPONENT_PRESETS.length}`,
      icon: Swords,
      iconClass: 'text-emerald-300',
      iconBgClass: 'bg-emerald-500/15 border-emerald-400/35',
      valueClass: 'text-emerald-200',
    },
  ];

  const triggerDevFeedback = (msg: string) => {
    setDevFeedback(msg);
    setTimeout(() => setDevFeedback(null), 3000);
  };

  const handleTriggerShopReset = async (mode: DevShopResetMode) => {
    if (!onDevResetDailyShop || !profile.isTestAccount || shopResetBusyMode !== null) return;
    setShopResetBusyMode(mode);
    setShopResetFeedback(null);
    try {
      const res = await onDevResetDailyShop(mode);
      setShopResetFeedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
    } catch (err) {
      setShopResetFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao resetar a Loja Diária.',
      });
    } finally {
      setShopResetBusyMode(null);
    }
  };

  const canShowTestAccountShopReset =
    Boolean(profile.isTestAccount) && Boolean(onDevResetDailyShop);

  const devDailyShopSection = canShowTestAccountShopReset ? (
    <div
      data-testid="dev-daily-shop-section"
      className="pt-3.5 border-t border-amber-500/25 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Store className="w-4 h-4 text-amber-300 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200 truncate">
            Loja Diária (Dev)
          </h3>
        </div>
        <span className="text-[10px] font-mono-num text-amber-300/80 shrink-0">
          is_test_account
        </span>
      </div>

      {shopResetFeedback && (
        <div
          role={shopResetFeedback.type === 'error' ? 'alert' : 'status'}
          data-testid="dev-daily-shop-feedback"
          className={`rounded-lg border px-3 py-2 text-[11px] font-medium ${
            shopResetFeedback.type === 'success'
              ? 'bg-emerald-950/45 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/50 border-rose-500/50 text-rose-200'
          }`}
        >
          {shopResetFeedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="dev-shop-reset-all"
          disabled={shopResetBusyMode !== null}
          onClick={() => void handleTriggerShopReset('all')}
          className="min-h-[40px] rounded-lg px-3 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 disabled:cursor-not-allowed border border-amber-400/55 text-[#F6E2A5] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {shopResetBusyMode === 'all' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300 shrink-0" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          <span>Resetar Loja (Tudo)</span>
        </button>

        <button
          type="button"
          data-testid="dev-shop-reset-purchase"
          disabled={shopResetBusyMode !== null}
          onClick={() => void handleTriggerShopReset('purchase')}
          className="min-h-[40px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700 hover:border-emerald-400/50 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {shopResetBusyMode === 'purchase' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300 shrink-0" />
          ) : (
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          )}
          <span>Liberar Compra (0/1)</span>
        </button>

        <button
          type="button"
          data-testid="dev-shop-reset-rerolls"
          disabled={shopResetBusyMode !== null}
          onClick={() => void handleTriggerShopReset('rerolls')}
          className="min-h-[40px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700 hover:border-sky-400/50 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {shopResetBusyMode === 'rerolls' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300 shrink-0" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          )}
          <span>Zerar Renovações (0/2)</span>
        </button>

        <button
          type="button"
          data-testid="dev-shop-reset-showcase"
          disabled={shopResetBusyMode !== null}
          onClick={() => void handleTriggerShopReset('showcase')}
          className="min-h-[40px] rounded-lg px-3 bg-[#101833] hover:bg-[#19244A] disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700 hover:border-[#C89B3C]/60 text-[#F6E2A5] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {shopResetBusyMode === 'showcase' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C16C] shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
          )}
          <span>Nova Vitrine</span>
        </button>
      </div>
    </div>
  ) : null;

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

  const handleConfirmResetLocal = () => {
    setConfirmingResetLocal(false);
    onResetLocal();
  };

  const resetLocalSection = (
    <div className="pt-3.5 border-t border-slate-800 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300">
            Manutenção Local
          </h3>
          <p className="text-[11px] text-slate-400">
            Reinicia os dados salvos neste navegador para o estado inicial.
          </p>
        </div>

        {!confirmingResetLocal && (
          <button
            type="button"
            data-testid="reset-local-button"
            onClick={() => setConfirmingResetLocal(true)}
            className="min-h-[40px] px-4 rounded-lg bg-[#0B0F20] hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/60 text-slate-200 hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetar local</span>
          </button>
        )}
      </div>

      {confirmingResetLocal && (
        <div
          role="alertdialog"
          aria-label="Confirmar reset local"
          className="rounded-lg bg-rose-950/45 border border-rose-500/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2 text-xs text-rose-100">
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>
              Tem certeza que deseja resetar o estado local? Essa ação limpa os dados salvos
              neste aparelho.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingResetLocal(false)}
              className="min-h-[36px] px-3 rounded-lg bg-[#0B0F20] hover:bg-[#161E3C] border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="confirm-reset-local-button"
              onClick={handleConfirmResetLocal}
              className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Confirmar reset
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <section aria-label="Perfil e Conta" className="w-full max-w-2xl mx-auto space-y-5">
      {/* Cartão / Crachá de Treinador AmigoDex (Opção A) */}
      <div className="relative rounded-2xl p-[1.5px] bg-gradient-to-br from-[#F6E2A5] via-[#C89B3C] to-[#7A4E1D] shadow-[0_18px_42px_-16px_rgba(2,5,14,0.9)]">
        <div className="relative overflow-hidden rounded-[15px] bg-gradient-to-b from-[#131D3D] via-[#0D142B] to-[#080C1C] p-5 sm:p-6 space-y-5">
          {/* Detalhe de luz sutil no topo do crachá */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#C89B3C]/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 w-56 h-56 rounded-full bg-[#38BDF8]/8 blur-3xl"
          />

          {/* Topo do crachá */}
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-block w-2 h-2 rounded-full bg-[#E5C16C] shadow-[0_0_8px_rgba(229,193,108,0.85)]" />
              <span className="font-display text-[11px] sm:text-xs font-bold tracking-[0.18em] uppercase text-[#E5C16C] truncate">
                Crachá de Treinador
              </span>
            </div>
          </div>

          {/* Identidade Principal: Avatar + Medalhão LVL + Nome/Email */}
          <div className="relative flex items-center gap-4 sm:gap-5">
            {/* Avatar com moldura metálica e medalhão de nível */}
            <div className="relative shrink-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl p-[2.5px] bg-gradient-to-br from-[#F6E2A5] via-[#C89B3C] to-[#8A5620] shadow-[0_8px_22px_-8px_rgba(200,155,60,0.45)]">
                <div className="w-full h-full rounded-[13.5px] overflow-hidden bg-[#0A1024] flex items-center justify-center">
                  {showAvatarImage ? (
                    <img
                      src={profile.avatarUrl}
                      alt={`Avatar de ${profile.displayName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl sm:text-3xl font-bold text-[#F6E2A5] select-none">
                      {initials}
                    </span>
                  )}
                </div>
              </div>

              {/* Medalhão LVL sobreposto */}
              <div
                data-testid="trainer-level-medallion"
                className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-gradient-to-b from-[#FFF1C2] via-[#E5C16C] to-[#B78228] border-2 border-[#0D142B] shadow-[0_4px_12px_rgba(2,5,14,0.75)] flex items-baseline gap-0.5"
              >
                <span className="text-[9px] font-extrabold tracking-wider text-[#261805]">
                  LVL
                </span>
                <span className="font-mono-num text-xs sm:text-sm font-black leading-none text-[#0B0E1A]">
                  {profile.level}
                </span>
              </div>
            </div>

            {/* Nome, badge ADMIN e e-mail */}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F6E2A5] leading-tight truncate">
                  {profile.displayName}
                </h1>
                {profile.isAdmin && (
                  <span
                    data-testid="trainer-admin-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#C89B3C]/25 to-[#F6E2A5]/15 border border-[#E5C16C]/60 text-[10px] font-bold tracking-wider uppercase text-[#F6E2A5] shrink-0"
                  >
                    <ShieldCheck className="w-3 h-3 text-[#E5C16C]" />
                    <span>ADMIN</span>
                  </span>
                )}
                {profile.isTestAccount && (
                  <span
                    data-testid="trainer-test-account-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/50 text-[10px] font-bold tracking-wider uppercase text-amber-200 shrink-0"
                  >
                    <Wrench className="w-3 h-3 text-amber-300" />
                    <span>CONTA DE TESTE</span>
                  </span>
                )}
              </div>

              {supabaseEmail ? (
                <p
                  data-testid="authenticated-account-info"
                  className="text-xs sm:text-[13px] text-slate-400 truncate"
                >
                  {supabaseEmail}
                </p>
              ) : (
                <p className="text-xs text-slate-400">
                  {isSupabaseConfigured ? 'Conta não conectada' : 'Modo local'}
                </p>
              )}
            </div>
          </div>

          {/* Barra de Progresso de XP */}
          <div className="relative rounded-xl bg-[#070B18]/85 border border-[#C89B3C]/25 px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold tracking-wide text-[#F6E2A5]">
                LVL {profile.level}
              </span>
              <span className="font-mono-num text-[11px] font-semibold text-sky-200 tabular-nums">
                {xpInLevel} / {XP_PER_LEVEL} XP
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={`Progresso de XP do nível ${profile.level}`}
              aria-valuemin={0}
              aria-valuemax={XP_PER_LEVEL}
              aria-valuenow={xpInLevel}
              className="w-full h-3 rounded-full bg-[#111936] border border-slate-700/80 overflow-hidden p-[2px]"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#7DD3FC] to-[#F6E2A5] shadow-[0_0_10px_rgba(56,189,248,0.45)] transition-all duration-500 ease-out"
                style={{ width: `${xpProgressPct}%` }}
              />
            </div>
          </div>

          {/* Grade 2x2 de Mini-Cards / Selos de Conquista */}
          <div className="relative grid grid-cols-2 gap-2.5 sm:gap-3">
            {achievementBadges.map((badge) => {
              const Icon = badge.icon;
              return (
                <div
                  key={badge.id}
                  data-testid={`profile-stat-${badge.id}`}
                  className="rounded-xl bg-[#080D1F]/90 border border-[#C89B3C]/25 px-3.5 py-3 flex items-center gap-3 shadow-[inset_0_1px_0_rgba(246,226,165,0.08)]"
                >
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${badge.iconBgClass}`}
                  >
                    <Icon className={`w-4 h-4 ${badge.iconClass}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                      {badge.label}
                    </p>
                    <p
                      className={`font-mono-num text-base sm:text-lg font-bold leading-tight tabular-nums ${badge.valueClass}`}
                    >
                      {badge.value}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Aviso de progresso local quando não autenticado */}
          {isSupabaseConfigured && !supabaseEmail && (
            <p
              data-testid="local-progress-warning"
              className="relative rounded-lg bg-amber-950/35 border border-amber-500/30 px-3 py-2 text-[11px] leading-snug text-amber-200 flex items-start gap-2"
            >
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
              <span>
                Seu progresso atual está salvo apenas neste aparelho até entrar com Google.
              </span>
            </p>
          )}

          {authError && (
            <p role="alert" className="relative text-xs text-rose-300">
              {authError}
            </p>
          )}

          {/* Rodapé: Ações da Conta */}
          {isSupabaseConfigured && (
            <>
              <div
                aria-hidden="true"
                className="relative h-px bg-gradient-to-r from-transparent via-[#C89B3C]/35 to-transparent"
              />

              <div className="relative flex justify-end">
                {supabaseEmail ? (
                  <button
                    type="button"
                    data-testid="sign-out-button"
                    disabled={authLoading !== null}
                    onClick={handleSignOut}
                    className="w-full sm:w-auto min-h-[40px] px-4 rounded-lg bg-[#111936]/90 hover:bg-[#1A254B] disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700/90 hover:border-slate-500 text-slate-300 hover:text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {authLoading === 'signout' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saindo...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sair da conta</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading !== null}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[42px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-70 disabled:cursor-not-allowed text-[#070913] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
                )}
              </div>
            </>
          )}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
          </div>

          {devDailyShopSection}

          {resetLocalSection}
        </div>
      )}

      {/* Dedicated Loja Diária (Dev) card when account is is_test_account but full Dev panel is hidden */}
      {!canShowDevPanel && canShowTestAccountShopReset && (
        <div
          data-testid="dev-shop-only-panel"
          className="rounded-xl bg-[#0C1124] border border-amber-500/35 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold text-[#F6E2A5]">
              Painel de Dev
            </h2>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold tracking-wider uppercase text-amber-300 shrink-0">
              CONTA DE TESTE
            </span>
          </div>

          {devDailyShopSection}
        </div>
      )}

      {/* Fallback Admin local maintenance when Dev panel is hidden */}
      {!canShowDevPanel && profile.isAdmin && (
        <div
          data-testid="admin-panel"
          className="rounded-xl bg-[#10152B] border border-[#C89B3C]/40 p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#F6E2A5] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#E5C16C]" />
              <span>Admin</span>
            </h2>
          </div>

          {devDailyShopSection}

          {resetLocalSection}
        </div>
      )}

      {/* Dedicated Loja Diária (Dev) card when account is is_test_account but full Dev panel is hidden */}
      {!canShowDevPanel && canShowTestAccountShopReset && (
        <div
          data-testid="dev-shop-only-panel"
          className="rounded-xl bg-[#0C1124] border border-amber-500/35 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold text-[#F6E2A5]">
              Painel de Dev
            </h2>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold tracking-wider uppercase text-amber-300 shrink-0">
              CONTA DE TESTE
            </span>
          </div>

          {devDailyShopSection}
        </div>
      )}
    </section>
  );
};
