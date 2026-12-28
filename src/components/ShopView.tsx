import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Loader2,
  Lock,
  RefreshCw,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { formatCountdownHMS, getMsUntilNextDailyPack } from '../game/economy';
import {
  DAILY_SHOP_PURCHASE_LIMIT,
  DAILY_SHOP_REROLL_LIMIT,
  DAILY_SHOP_SECOND_REROLL_COST,
  getShopOfferPurchaseStatus,
  getShopRerollStatus,
  type ShopAndMissionsState,
} from '../game/shopMissions';
import type { CardDefinition, PlayerProfile, UserCardState } from '../game/types';
import { AmigoCard } from './AmigoCard';
import { CardCornerOrnaments } from './CardCornerOrnaments';

interface ShopViewProps {
  profile: PlayerProfile;
  catalog: CardDefinition[];
  inventory: Record<string, UserCardState>;
  shopState: ShopAndMissionsState | null;
  loading: boolean;
  busyAction: string | null;
  feedback: { type: 'success' | 'error'; message: string } | null;
  onBack: () => void;
  onBuyCard: (cardId: string) => Promise<void>;
  onRerollShop: () => Promise<void>;
  onRefresh: () => void;
}

export const ShopView: React.FC<ShopViewProps> = ({
  profile,
  catalog,
  inventory,
  shopState,
  loading,
  busyAction,
  feedback,
  onBack,
  onBuyCard,
  onRerollShop,
  onRefresh,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const catalogById = useMemo(() => {
    const map = new Map<string, CardDefinition>();
    for (const c of catalog) map.set(c.id, c);
    return map;
  }, [catalog]);

  const countdown = formatCountdownHMS(getMsUntilNextDailyPack(now));
  const dailyPurchasesUsed = shopState?.dailyPurchasesUsed ?? 0;
  const dailyPurchasesLimit = shopState?.dailyPurchasesLimit ?? DAILY_SHOP_PURCHASE_LIMIT;
  const dailyLimitReached = dailyPurchasesUsed >= dailyPurchasesLimit;

  const dailyRerollsUsed = shopState?.dailyRerollsUsed ?? 0;
  const dailyRerollsLimit = shopState?.dailyRerollsLimit ?? DAILY_SHOP_REROLL_LIMIT;
  const rerollStatus = getShopRerollStatus({
    dailyRerollsUsed,
    coins: profile.coins,
    dailyRerollsLimit,
  });
  const isRerolling = busyAction === 'reroll';
  const isRerollDisabled =
    loading ||
    busyAction !== null ||
    !shopState ||
    rerollStatus === 'insufficient_coins' ||
    rerollStatus === 'limit_reached';

  const rerollLabel = isRerolling
    ? 'Renovando...'
    : rerollStatus === 'free'
    ? `Renovar (Grátis) · ${dailyRerollsUsed}/${dailyRerollsLimit}`
    : rerollStatus === 'paid_available'
    ? `Renovar (${DAILY_SHOP_SECOND_REROLL_COST} moedas) · ${dailyRerollsUsed}/${dailyRerollsLimit}`
    : rerollStatus === 'insufficient_coins'
    ? `${DAILY_SHOP_SECOND_REROLL_COST} moedas — saldo insuficiente (${dailyRerollsUsed}/${dailyRerollsLimit})`
    : `Renovações esgotadas hoje (${dailyRerollsUsed}/${dailyRerollsLimit})`;

  const resolvedOffers = useMemo(() => {
    if (!shopState) return [];
    return shopState.offers
      .map((offer) => {
        const card = catalogById.get(offer.cardId);
        return card ? { offer, card } : null;
      })
      .filter((item): item is { offer: (typeof shopState.offers)[number]; card: CardDefinition } =>
        Boolean(item)
      );
  }, [shopState, catalogById]);

  return (
    <section
      aria-label="Loja Diária"
      data-testid="shop-view"
      className="w-full max-w-5xl mx-auto space-y-6"
    >
      {/* Top Header */}
      <div className="rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/40 px-3 py-2.5 sm:px-5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            data-testid="shop-back-btn"
            onClick={onBack}
            className="min-h-[36px] rounded-lg bg-[#101631] hover:bg-[#192248] border border-[#C89B3C]/45 px-2.5 sm:px-3 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#E5C16C]" />
            <span>Voltar</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <Store className="w-5 h-5 text-[#E5C16C] shrink-0 hidden sm:block" />
            <h1 className="font-display text-sm sm:text-xl font-bold text-[#F6E2A5] truncate">
              Loja Diária
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Daily purchase counter */}
          <div
            data-testid="shop-daily-counter"
            className={`h-8 sm:h-9 rounded-lg border px-2 sm:px-3 flex items-center gap-1.5 text-[10px] sm:text-xs font-bold whitespace-nowrap ${
              dailyLimitReached
                ? 'bg-amber-950/60 border-amber-400/60 text-amber-300'
                : 'bg-[#101631] border-[#C89B3C]/40 text-slate-100'
            }`}
            title="Compra diária realizada"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
            <span>
              Compra diária{' '}
              <span className="font-mono-num">
                {dailyPurchasesUsed}/{dailyPurchasesLimit}
              </span>
            </span>
          </div>

          {/* Coins balance (desktop only — global header already shows it on mobile) */}
          <div
            data-testid="shop-coins-pill"
            className="hidden sm:flex h-9 rounded-lg bg-[#101631] border border-[#C89B3C]/55 px-3 items-center gap-1.5"
          >
            <Coins className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
            <span className="font-mono-num text-xs font-bold text-[#F6E2A5]">
              {profile.coins}
            </span>
          </div>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          data-testid="shop-feedback-banner"
          className={`rounded-lg border px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/55 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/55 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <Lock className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* === SEÇÃO 1: VITRINE DO DIA (4 CARTAS) === */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F6E2A5]">
              Vitrine do Dia
            </h2>

            <div className="rounded-lg bg-[#0B1024] border border-sky-400/35 px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-mono-num text-sky-300 shrink-0">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Renova em {countdown}</span>
            </div>
          </div>

          <button
            type="button"
            data-testid="shop-reroll-btn"
            aria-label="Renovar Vitrine"
            disabled={isRerollDisabled}
            onClick={() => void onRerollShop()}
            className={`w-full sm:w-auto justify-center min-h-[38px] sm:min-h-[36px] rounded-lg border px-3 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              rerollStatus === 'limit_reached' || rerollStatus === 'insufficient_coins'
                ? 'bg-[#0B1024] border-slate-700/75 text-slate-400 cursor-not-allowed'
                : isRerolling || loading || busyAction !== null || !shopState
                ? 'bg-[#101631] border-[#C89B3C]/40 text-[#E5C16C]/80 opacity-70 cursor-not-allowed'
                : 'bg-[#101631] hover:bg-[#192248] border-[#C89B3C]/55 hover:border-[#E5C16C]/85 text-[#F6E2A5] cursor-pointer'
            }`}
          >
            {isRerolling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C16C] shrink-0" />
            ) : rerollStatus === 'limit_reached' || rerollStatus === 'insufficient_coins' ? (
              <Lock className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
            )}
            <span>{rerollLabel}</span>
          </button>
        </div>

        {loading && resolvedOffers.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[#0B1024] border border-[#C89B3C]/25 p-3 aspect-[3/4.6] flex flex-col items-center justify-center gap-2 text-slate-400"
              >
                <Loader2 className="w-5 h-5 animate-spin text-[#E5C16C]/70" />
                <span className="text-[11px]">Carregando...</span>
              </div>
            ))}
          </div>
        ) : resolvedOffers.length === 0 ? (
          <div className="rounded-xl bg-[#0B1024] border border-[#C89B3C]/30 p-6 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Não foi possível carregar as ofertas de hoje.
            </p>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading || busyAction !== null}
              className="mx-auto min-h-[36px] rounded-lg bg-[#101631] hover:bg-[#192248] disabled:opacity-50 border border-[#C89B3C]/45 px-3.5 text-xs font-semibold text-[#F6E2A5] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#E5C16C] ${loading ? 'animate-spin' : ''}`} />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="shop-offers-grid"
            className={`grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 transition-opacity ${
              isRerolling ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            {resolvedOffers.map(({ offer, card }) => {
              const owned = inventory[card.id];
              const status = getShopOfferPurchaseStatus({
                offer,
                coins: profile.coins,
                dailyPurchasesUsed,
                dailyPurchasesLimit,
              });
              const isBuying = busyAction === `buy:${card.id}`;

              return (
                <div
                  key={offer.cardId}
                  data-testid={`shop-offer-card-${card.id}`}
                  className={`relative rounded-xl bg-[#0A0F22] border p-2.5 sm:p-3 flex flex-col gap-2.5 transition-all ${
                    offer.purchased
                      ? 'border-emerald-500/40'
                      : status === 'available'
                      ? 'border-[#C89B3C]/50 hover:border-[#E5C16C]/85'
                      : 'border-slate-700/70'
                  }`}
                >
                  <CardCornerOrnaments
                    color={offer.purchased ? '#10B981' : '#C89B3C'}
                    size={12}
                  />

                  <div className={offer.purchased ? 'opacity-65 transition-opacity' : ''}>
                    <AmigoCard
                      card={card}
                      stage={owned?.stage ?? 1}
                      copies={owned?.copies ?? 0}
                      compact
                      interactiveTilt={!offer.purchased}
                    />
                  </div>

                  {/* Ownership + Price Badge */}
                  <div className="flex items-center justify-between gap-1.5 px-0.5">
                    <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                      {owned && owned.copies > 0 ? `Na coleção: ${owned.copies}x` : 'Nova!'}
                    </span>

                    <div
                      data-testid={`shop-price-badge-${card.id}`}
                      className="rounded-md bg-[#111936] border border-[#C89B3C]/50 px-2 py-0.5 flex items-center gap-1 shrink-0"
                    >
                      <Coins className="w-3 h-3 text-[#E5C16C]" />
                      <span className="font-mono-num text-[11px] font-bold text-[#F6E2A5]">
                        {offer.priceCoins}
                      </span>
                    </div>
                  </div>

                  {/* Purchase Button (4 clear states) */}
                  {status === 'purchased' ? (
                    <button
                      type="button"
                      disabled
                      data-testid={`shop-buy-btn-${card.id}`}
                      className="w-full min-h-[38px] rounded-lg bg-emerald-950/55 border border-emerald-500/45 text-emerald-300 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Comprada</span>
                    </button>
                  ) : status === 'daily_limit' ? (
                    <button
                      type="button"
                      disabled
                      data-testid={`shop-buy-btn-${card.id}`}
                      className="w-full min-h-[38px] rounded-lg bg-amber-950/45 border border-amber-500/40 text-amber-300/90 text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 px-1.5 cursor-not-allowed text-center leading-tight"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Limite diário {dailyPurchasesLimit}/{dailyPurchasesLimit}
                      </span>
                    </button>
                  ) : status === 'insufficient_coins' ? (
                    <button
                      type="button"
                      disabled
                      data-testid={`shop-buy-btn-${card.id}`}
                      className="w-full min-h-[38px] rounded-lg bg-[#10162D] border border-slate-700/75 text-slate-400 text-[10px] sm:text-[11px] font-semibold flex items-center justify-center px-1.5 cursor-not-allowed text-center leading-tight"
                    >
                      Moedas insuficientes
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBuying || busyAction !== null}
                      data-testid={`shop-buy-btn-${card.id}`}
                      onClick={() => void onBuyCard(card.id)}
                      className="w-full min-h-[38px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-60 border border-[#F6E2A5]/70 text-[#070913] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {isBuying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>Comprar</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* === REGRAS DISCRETAS === */}
      <p className="text-center text-[11px] text-slate-400/90 leading-relaxed pt-1">
        Vitrine renova todo dia · Máximo de 1 compra por dia
      </p>
    </section>
  );
};
