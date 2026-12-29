import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Heart,
  Layers,
  Shield,
  Sparkles,
  Sword,
  Trophy,
  Zap,
} from 'lucide-react';
import { ELEMENT_META } from '../game/elements';
import {
  countActiveTowerBuffs,
  formatStackedTowerBuffLabel,
  summarizeActiveTowerBuffs,
  type TowerBuff,
  type TowerRunState,
} from '../game/towerMode';
import { ArenaChamferPlate } from './ArenaHudPrimitives';
import { ElementIcon } from './ElementBadge';

export interface TowerBuffModalProps {
  run: TowerRunState;
  onConfirmBuff: (buff: TowerBuff) => void;
  onSaveAndExit: () => void;
}

function getBuffCategoryBadge(buff: TowerBuff): {
  label: string;
  className: string;
} {
  if (buff.isRare) {
    return {
      label: 'Raro · Global',
      className: 'bg-[#F6E2A5]/20 border-[#F6E2A5]/80 text-[#FFF3C4]',
    };
  }
  switch (buff.kind) {
    case 'heal':
      return {
        label: 'Cura',
        className: 'bg-emerald-500/18 border-emerald-400/55 text-emerald-200',
      };
    case 'type_stat':
      return {
        label: buff.element ? `Tipo · ${ELEMENT_META[buff.element].label}` : 'Tipo',
        className: 'bg-sky-500/18 border-sky-400/55 text-sky-200',
      };
    case 'rhythm':
      return {
        label: 'Ritmo',
        className: 'bg-cyan-500/18 border-cyan-300/55 text-cyan-100',
      };
    case 'robustness':
      return {
        label: 'Robustez',
        className: 'bg-amber-500/18 border-amber-400/55 text-amber-200',
      };
    case 'global_stat':
      return {
        label: 'Global',
        className: 'bg-violet-500/18 border-violet-400/55 text-violet-200',
      };
  }
}

function renderBuffIcon(buff: TowerBuff) {
  if (buff.kind === 'type_stat' && buff.element) {
    return <ElementIcon type={buff.element} className="w-5 h-5" />;
  }
  switch (buff.kind) {
    case 'heal':
      return <Heart className="w-5 h-5 text-emerald-300" aria-hidden="true" />;
    case 'rhythm':
      return <Zap className="w-5 h-5 text-sky-300" aria-hidden="true" />;
    case 'robustness':
      return <Shield className="w-5 h-5 text-amber-300" aria-hidden="true" />;
    case 'global_stat':
      return buff.stat === 'atk' ? (
        <Sword className="w-5 h-5 text-[#FDE68A]" aria-hidden="true" />
      ) : (
        <Sparkles className="w-5 h-5 text-violet-200" aria-hidden="true" />
      );
    default:
      return <Sparkles className="w-5 h-5 text-[#F6E2A5]" aria-hidden="true" />;
  }
}

export const TowerBuffModal: React.FC<TowerBuffModalProps> = ({
  run,
  onConfirmBuff,
  onSaveAndExit,
}) => {
  const [selectedBuffId, setSelectedBuffId] = useState<string | null>(
    run.pendingBuffChoices[0]?.id ?? null
  );

  useEffect(() => {
    setSelectedBuffId(run.pendingBuffChoices[0]?.id ?? null);
  }, [run.runId, run.currentFloor, run.pendingBuffChoices]);

  const selectedBuff =
    run.pendingBuffChoices.find((b) => b.id === selectedBuffId) ?? null;

  const previewHp = (() => {
    if (!selectedBuff) return { hp: run.heroHp, maxHp: run.maxHeroHp, changed: false };
    if (selectedBuff.kind === 'heal') {
      const hp = Math.min(run.maxHeroHp, run.heroHp + (selectedBuff.healAmount ?? 5));
      return { hp, maxHp: run.maxHeroHp, changed: hp !== run.heroHp };
    }
    if (selectedBuff.kind === 'robustness') {
      const maxHp = run.maxHeroHp + (selectedBuff.maxHpBonus ?? 2);
      const hp = Math.min(maxHp, run.heroHp + (selectedBuff.healAmount ?? 2));
      return { hp, maxHp, changed: true };
    }
    return { hp: run.heroHp, maxHp: run.maxHeroHp, changed: false };
  })();

  const nextFloor = run.currentFloor + 1;
  const activeBuffSummary = summarizeActiveTowerBuffs(run.buffs);
  const activeBuffCount = countActiveTowerBuffs(run.buffs);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Andar ${run.currentFloor} vencido — Escolha um Buff`}
      data-testid="tower-buff-modal"
      className="fixed inset-0 z-50 bg-[#040712]/88 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <ArenaChamferPlate
        shape="md"
        tone="gold"
        surface="deep"
        shadow
        className="w-full max-w-[540px] max-h-[calc(100dvh-1.5rem)]"
        innerClassName="p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[calc(100dvh-1.5rem-3px)]"
      >
        {/* Header */}
        <div className="text-center space-y-1.5">
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#1C180A] border border-[#F6E2A5] text-[#F6E2A5] flex items-center justify-center shadow-[0_0_18px_rgba(246,226,165,0.28)]">
            <Trophy className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2
            data-testid="tower-buff-modal-title"
            className="font-display text-xl sm:text-2xl font-extrabold text-[#F6E2A5]"
          >
            Andar {run.currentFloor} vencido!
          </h2>
          <div className="flex items-center justify-center flex-wrap gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0A1124] border border-rose-400/45 px-2.5 py-0.5 font-mono-num font-bold text-rose-100">
              <Heart className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />
              <span>
                HP {run.heroHp}/{run.maxHeroHp}
                {previewHp.changed ? (
                  <span className="text-emerald-300">
                    {' '}
                    → {previewHp.hp}/{previewHp.maxHp}
                  </span>
                ) : null}
              </span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#0A1124] border border-emerald-400/40 px-2.5 py-0.5 font-semibold text-emerald-200">
              <Layers className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Deck de 8 cartas renovado</span>
            </span>

            {activeBuffCount > 0 && (
              <span
                data-testid="tower-buff-modal-active-count"
                className="inline-flex items-center gap-1 rounded-full bg-[#0A1124] border border-[#E5C16C]/50 px-2.5 py-0.5 font-mono-num font-bold text-[#F6E2A5]"
              >
                <Sparkles className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
                <span>
                  {activeBuffCount}{' '}
                  {activeBuffCount === 1 ? 'buff ativo' : 'buffs ativos'}
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300">
            Escolha 1 buff fixo e acumulativo (permanece ativo em todos os próximos andares):
          </p>
        </div>

        {activeBuffSummary.length > 0 && (
          <div
            data-testid="tower-buff-modal-active-summary"
            className="rounded-xl bg-[#090F22]/90 border border-[#C89B3C]/40 px-3 py-2 space-y-1.5"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6E2A5]">
              Buffs acumulados na run ({activeBuffCount}):
            </p>
            <div className="flex flex-wrap gap-1">
              {activeBuffSummary.map(({ buff, count }) => (
                <span
                  key={buff.id}
                  className="rounded-md bg-[#121D3D] border border-[#E5C16C]/45 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFF2C2]"
                >
                  {formatStackedTowerBuffLabel(buff, count)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 3 Buff Cards */}
        <div
          role="radiogroup"
          aria-label="Opções de buff da Torre"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          {run.pendingBuffChoices.map((buff) => {
            const isSelected = buff.id === selectedBuffId;
            const badge = getBuffCategoryBadge(buff);

            return (
              <button
                key={buff.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`tower-buff-option-${buff.id}`}
                onClick={() => setSelectedBuffId(buff.id)}
                className={`relative rounded-xl border p-3 text-left flex sm:flex-col items-start gap-2.5 transition-all cursor-pointer ${
                  isSelected
                    ? buff.isRare
                      ? 'bg-gradient-to-b from-[#2B200B] to-[#131830] border-[#FFF3C4] ring-1 ring-[#F6E2A5] shadow-[0_0_20px_rgba(246,226,165,0.28)]'
                      : 'bg-gradient-to-b from-[#1A264F] to-[#0D142B] border-[#E5C16C] ring-1 ring-[#E5C16C]/80 shadow-[0_0_16px_rgba(229,193,108,0.2)]'
                    : 'bg-[#090F22] hover:bg-[#101936] border-slate-700/80'
                }`}
              >
                <div className="flex items-center justify-between sm:w-full gap-2 shrink-0">
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                      buff.isRare
                        ? 'bg-[#2B1F09] border-[#F6E2A5]/70'
                        : 'bg-[#111B3A] border-slate-600/80'
                    }`}
                  >
                    {renderBuffIcon(buff)}
                  </div>
                  <span
                    className={`hidden sm:inline-flex items-center rounded-full border px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap sm:hidden">
                    <span
                      className={`inline-flex items-center rounded-full border px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold text-[#F6E2A5] leading-tight">
                    {buff.title}
                  </p>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    {buff.description}
                  </p>
                </div>

                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#C89B3C] text-[#070913] flex items-center justify-center sm:hidden"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
          <button
            type="button"
            data-testid="tower-buff-save-exit-btn"
            onClick={onSaveAndExit}
            className="sm:w-auto min-h-[42px] px-4 rounded-lg bg-[#161E3D] hover:bg-[#222E5A] border border-slate-600/80 text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
          >
            Salvar e voltar ao lobby
          </button>
          <button
            type="button"
            data-testid="tower-buff-confirm-btn"
            disabled={!selectedBuff}
            onClick={() => selectedBuff && onConfirmBuff(selectedBuff)}
            className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-45 disabled:cursor-not-allowed text-[#070913] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Ir para o Andar {nextFloor}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </ArenaChamferPlate>
    </div>
  );
};
