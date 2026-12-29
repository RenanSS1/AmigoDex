import React, { useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Shield,
  ShieldCheck,
  Shuffle,
  Swords,
  Zap,
} from 'lucide-react';
import { computeManaCurve } from '../game/decks';
import {
  isDraftComplete,
  isDraftLowCostRound,
  type DraftSessionState,
} from '../game/draftMode';
import { ELEMENT_META } from '../game/elements';
import { AmigoCard } from './AmigoCard';
import { ElementIcon } from './ElementBadge';

export interface DraftSelectionViewProps {
  session: DraftSessionState;
  onPickCard: (cardId: string) => void;
  onStartBattle: () => void;
  onCancel: () => void;
}

export const DraftSelectionView: React.FC<DraftSelectionViewProps> = ({
  session,
  onPickCard,
  onStartBattle,
  onCancel,
}) => {
  const complete = isDraftComplete(session);
  const lowCostRound = !complete && isDraftLowCostRound(session.roundIndex);

  const manaCurve = useMemo(
    () => computeManaCurve(session.pickedCards.map((c) => c.id)),
    [session.pickedCards]
  );

  const progressLabel = complete
    ? `Deck Pronto · ${session.totalRounds} / ${session.totalRounds}`
    : `Escolha ${session.roundIndex + 1} / ${session.totalRounds}`;

  return (
    <section
      aria-label="Seleção do Draft Aleatório"
      data-testid="draft-selection-view"
      className="w-full max-w-4xl mx-auto space-y-3"
    >
      {/* Top Progress Header */}
      <div className="rounded-xl bg-gradient-to-r from-[#141D3D] via-[#0F1733] to-[#0B1024] border border-[#E5C16C]/70 p-3 sm:p-4 space-y-2.5 shadow-[0_10px_26px_-14px_rgba(200,155,60,0.4)]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#C89B3C]/22 border border-[#F6E2A5]/60 px-2 py-[2px] text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFF2C2] whitespace-nowrap">
              <Shuffle className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
              <span>Draft Aleatório</span>
            </span>

            <h1
              data-testid="draft-progress-label"
              className="font-display text-base sm:text-xl font-bold text-[#F6E2A5] leading-tight whitespace-nowrap"
            >
              {progressLabel}
            </h1>
          </div>

          <button
            type="button"
            data-testid="draft-cancel-btn"
            onClick={onCancel}
            className="min-h-[32px] px-2.5 rounded-lg bg-[#0B1228] hover:bg-[#172144] border border-slate-600/75 text-slate-200 hover:text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cancelar / Voltar</span>
          </button>
        </div>

        {/* 8-segment progress bar */}
        <div
          aria-hidden="true"
          className="grid grid-cols-8 gap-1"
        >
          {Array.from({ length: session.totalRounds }).map((_, idx) => {
            const filled = idx < session.pickedCards.length;
            const current = !complete && idx === session.roundIndex;
            return (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  filled
                    ? 'bg-[#E5C16C] shadow-[0_0_6px_rgba(229,193,108,0.65)]'
                    : current
                    ? 'bg-sky-400/80 animate-pulse'
                    : 'bg-slate-800 border border-slate-700/70'
                }`}
              />
            );
          })}
        </div>

        {lowCostRound && (
          <p className="inline-flex items-center gap-1 rounded-md bg-sky-950/75 border border-sky-400/45 px-2 py-0.5 text-[10px] font-bold text-sky-200">
            <span>Curva inicial garantida · Custo 1–2</span>
          </p>
        )}

        {/* Compact preview of already picked cards */}
        <div
          data-testid="draft-picked-preview"
          className="rounded-lg bg-[#080C1C]/85 border border-[#C89B3C]/25 px-2.5 py-2"
        >
          {session.pickedCards.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              Toque em 1 das 3 cartas abaixo para começar seu deck temporário.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {session.pickedCards.map((card, idx) => {
                const meta = ELEMENT_META[card.primaryType];
                return (
                  <span
                    key={`${card.id}-${idx}`}
                    className="inline-flex items-center gap-1 max-w-full rounded-md bg-[#101833] border px-1.5 py-0.5 text-[10px] font-semibold text-slate-100"
                    style={{ borderColor: meta.borderTint }}
                  >
                    <span className="w-4 h-4 rounded bg-gradient-to-b from-sky-400 to-blue-800 border border-sky-200/80 font-mono-num text-[9.5px] font-extrabold text-white flex items-center justify-center shrink-0">
                      {card.cost}
                    </span>
                    <ElementIcon type={card.primaryType} className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate max-w-[92px] sm:max-w-[130px]">{card.name}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Round Selection: 3 cards side-by-side without horizontal scroll on mobile */}
      {!complete ? (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 w-full min-w-0 items-stretch">
          {session.currentOptions.map((card) => {
            const meta = ELEMENT_META[card.primaryType];
            const keywords: string[] = [];
            if (card.hasTaunt || card.primaryType === 'tanque') keywords.push('Provocar');
            if (card.hasShield) keywords.push('Escudo');
            if (card.hasCharge) keywords.push('Investida');

            return (
              <button
                key={`${session.roundIndex}-${card.id}`}
                type="button"
                data-testid={`draft-option-${card.id}`}
                onClick={() => onPickCard(card.id)}
                className="group min-w-0 rounded-xl bg-[#0D142B]/95 hover:bg-[#141F42] border border-[#C89B3C]/45 hover:border-[#F6E2A5] p-1.5 sm:p-2.5 flex flex-col justify-between gap-1.5 sm:gap-2 text-left cursor-pointer transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6E2A5]"
              >
                <div className="space-y-1.5 w-full min-w-0">
                  {/* Reuse project visual card component without nested button */}
                  <div className="pointer-events-none w-full min-w-0 px-0.5 sm:px-1">
                    <AmigoCard
                      card={card}
                      stage={1}
                      variant="showcase"
                      dense
                      interactiveTilt={false}
                      priority
                    />
                  </div>

                  {/* Type + Keyword badges */}
                  <div className="flex items-center flex-wrap gap-1 px-0.5">
                    <span
                      className="inline-flex items-center gap-0.5 rounded px-1 py-[1px] text-[8.5px] sm:text-[10px] font-bold border leading-tight"
                      style={{
                        backgroundColor: meta.bgTint,
                        borderColor: meta.borderTint,
                        color: '#F6E2A5',
                      }}
                    >
                      <ElementIcon type={card.primaryType} className="w-2.5 h-2.5 shrink-0" />
                      <span>{meta.label}</span>
                    </span>

                    {keywords.includes('Provocar') && (
                      <span
                        title="Provocar"
                        className="inline-flex items-center gap-0.5 rounded bg-[#1D1508] border border-[#F6E2A5]/55 px-1 py-[1px] text-[8px] sm:text-[9px] font-bold text-[#F6E2A5] leading-tight"
                      >
                        <Shield className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Provocar</span>
                      </span>
                    )}
                    {keywords.includes('Escudo') && (
                      <span
                        title="Escudo"
                        className="inline-flex items-center gap-0.5 rounded bg-cyan-950/80 border border-cyan-300/65 px-1 py-[1px] text-[8px] sm:text-[9px] font-bold text-cyan-200 leading-tight"
                      >
                        <ShieldCheck className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Escudo</span>
                      </span>
                    )}
                    {keywords.includes('Investida') && (
                      <span
                        title="Investida"
                        className="inline-flex items-center gap-0.5 rounded bg-emerald-950/80 border border-emerald-400/65 px-1 py-[1px] text-[8px] sm:text-[9px] font-bold text-emerald-300 leading-tight"
                      >
                        <Zap className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Investida</span>
                      </span>
                    )}
                  </div>

                  {/* Passive text */}
                  <div className="rounded-lg bg-[#080C1B] border border-slate-800/90 px-1.5 py-1.5 sm:px-2 sm:py-2 min-w-0">
                    <p className="text-[9px] sm:text-[10.5px] font-bold text-[#E5C16C] leading-tight break-words">
                      {card.passiveName}
                    </p>
                    <p className="text-[9.5px] sm:text-xs leading-snug text-slate-200 mt-0.5 break-words">
                      {card.passiveDesc}
                    </p>
                  </div>
                </div>

                {/* Pick footer */}
                <div className="w-full rounded-md bg-[#C89B3C]/18 group-hover:bg-[#C89B3C] border border-[#C89B3C]/65 py-1 text-center text-[10px] sm:text-xs font-extrabold text-[#F6E2A5] group-hover:text-[#070913] transition-colors">
                  Escolher
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* Completed Draft Summary + Go to Battle */
        <div
          data-testid="draft-complete-summary"
          className="rounded-xl bg-[#0D142B]/95 border border-[#E5C16C]/65 p-3.5 sm:p-5 space-y-4 shadow-[0_12px_30px_-14px_rgba(200,155,60,0.45)]"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#F6E2A5] leading-tight">
                  Seu deck temporário está pronto!
                </h2>
                <p className="text-[11px] text-slate-300">
                  8 cartas selecionadas · 0 moedas extras · Conta para Missões
                </p>
              </div>
            </div>

            {/* Compact mana curve */}
            <div
              aria-label="Curva de custo do deck Draft"
              className="flex items-end gap-1.5 rounded-lg bg-[#080C1C] border border-slate-700/75 px-2.5 py-1.5"
            >
              {manaCurve.map((bucket) => (
                <div key={bucket.cost} className="flex flex-col items-center gap-0.5 min-w-[16px]">
                  <span className="font-mono-num text-[9.5px] font-bold text-sky-200 leading-none">
                    {bucket.count}
                  </span>
                  <div className="w-2.5 h-6 rounded-sm bg-slate-900 border border-slate-800 flex items-end overflow-hidden">
                    <span
                      className="w-full bg-sky-400/85 rounded-t-[1px] transition-all"
                      style={{
                        height: `${Math.min(100, bucket.count * 28)}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-[9px] text-slate-400 leading-none">
                    {bucket.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {session.pickedCards.map((card, idx) => {
              const meta = ELEMENT_META[card.primaryType];
              return (
                <div
                  key={`${card.id}-${idx}`}
                  className="rounded-lg bg-[#080C1C] border px-2 py-2 flex flex-col gap-1 min-w-0"
                  style={{ borderColor: meta.borderTint }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="w-5 h-5 rounded bg-gradient-to-b from-sky-400 to-blue-800 border border-sky-200/85 font-mono-num text-[10.5px] font-extrabold text-white flex items-center justify-center shrink-0">
                      {card.cost}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 truncate">
                      <ElementIcon type={card.primaryType} className="w-3 h-3 shrink-0" />
                      <span className="truncate">{meta.label}</span>
                    </span>
                  </div>
                  <p className="font-display text-xs font-bold text-[#F6E2A5] truncate">
                    {card.name}
                  </p>
                  <div className="flex items-center justify-between font-mono-num text-[10.5px] font-bold">
                    <span className="text-amber-300">ATQ {card.baseAtk}</span>
                    <span className="text-rose-300">VIDA {card.baseHp}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] px-4 rounded-lg bg-[#161E3D] hover:bg-[#222E5A] border border-slate-600/80 text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
            >
              Cancelar / Voltar
            </button>
            <button
              type="button"
              data-testid="draft-go-battle-btn"
              onClick={onStartBattle}
              className="min-h-[44px] px-6 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[0_6px_18px_rgba(200,155,60,0.32)]"
            >
              <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ir para Batalha</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
