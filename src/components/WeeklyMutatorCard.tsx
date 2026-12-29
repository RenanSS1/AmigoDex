import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  formatWeeklyMutatorCountdown,
  type WeeklyMutatorChallenge,
} from '../game/weeklyMutator';
import {
  formatPveClearCountLabel,
  formatPveRoundsCompact,
  formatPveRoundsLabel,
  type PveStageClearSummary,
} from '../services/pveClears';
import { PveStageClearsPanel } from './PveStageClearsBar';

export interface WeeklyMutatorCardProps {
  challenge: WeeklyMutatorChallenge;
  msUntilNextRotation: number;
  playerBestRounds: number | null;
  clearsSummary?: PveStageClearSummary;
  currentUserId?: string;
  isArenaUnlocked: boolean;
  onChallenge: () => void;
}

function getDifficultyBadgeClass(difficultyLabel: string): string {
  switch (difficultyLabel) {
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
}

export const WeeklyMutatorCard: React.FC<WeeklyMutatorCardProps> = ({
  challenge,
  msUntilNextRotation,
  playerBestRounds,
  clearsSummary,
  currentUserId,
  isArenaUnlocked,
  onChallenge,
}) => {
  const [scoreboardOpen, setScoreboardOpen] = useState(false);

  const isCleared = playerBestRounds !== null;
  const hasCollectiveClears = Boolean(
    clearsSummary && clearsSummary.totalClears > 0 && clearsSummary.firstClear
  );
  const scoreboardId = `weekly-mutator-clears-${challenge.weekKey}`;

  return (
    <article
      aria-label={`Mutador da Semana: ${challenge.mutator.name}`}
      data-testid="weekly-mutator-card"
      className="w-full min-w-0 overflow-hidden rounded-xl bg-gradient-to-r from-[#141D3D] via-[#0F1733] to-[#0B1024] border border-[#E5C16C]/70 shadow-[0_10px_26px_-14px_rgba(200,155,60,0.4)]"
    >
      <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 space-y-1.5">
        {/* Top row: Weekly badge + Countdown */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#C89B3C]/20 border border-[#F6E2A5]/55 px-2 py-[2px] text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFF2C2] whitespace-nowrap">
            <Sparkles className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
            <span>Mutador da Semana</span>
          </span>

          <span
            data-testid="weekly-mutator-countdown"
            className="inline-flex items-center gap-1 rounded-md bg-[#080B18]/85 border border-[#C89B3C]/30 px-2 py-[2px] text-[10px] font-mono-num font-semibold text-slate-200 whitespace-nowrap"
          >
            <Clock className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
            <span>Troca em {formatWeeklyMutatorCountdown(msUntilNextRotation)}</span>
          </span>
        </div>

        {/* Middle content + CTA */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 min-w-0">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#FFF2C2] leading-tight truncate">
                {challenge.mutator.name}
              </h3>
              <p className="text-xs text-slate-200 leading-snug mt-0.5">
                {challenge.mutator.shortDesc}
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#080B18]/80 border border-slate-700/80 px-2 py-0.5 text-slate-200 min-w-0 max-w-full">
                <span className="text-slate-400 shrink-0">Oponente:</span>
                <span className="font-semibold text-[#F6E2A5] truncate">
                  {challenge.basePreset.name}
                </span>
                <span
                  className={`inline-flex items-center rounded border px-1 py-[1px] text-[9.5px] font-bold uppercase tracking-wide shrink-0 leading-none ${getDifficultyBadgeClass(
                    challenge.basePreset.difficultyLabel
                  )}`}
                >
                  {challenge.basePreset.difficultyLabel}
                </span>
              </span>

              <span
                data-testid="weekly-mutator-status"
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                  isCleared
                    ? 'bg-emerald-950/70 border-emerald-500/45 text-emerald-300'
                    : 'bg-[#080B18]/75 border-slate-600/70 text-slate-300'
                }`}
              >
                {isCleared && (
                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isCleared
                    ? `Vencido em ${formatPveRoundsLabel(playerBestRounds)}`
                    : 'Não vencido'}
                </span>
              </span>

              <span className="font-mono-num text-[10px] font-semibold text-sky-200/90 whitespace-nowrap">
                0 moedas · Conta Missões
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="weekly-mutator-challenge-btn"
            disabled={!isArenaUnlocked}
            onClick={onChallenge}
            className="w-full sm:w-auto lg:w-auto shrink-0 min-h-[34px] px-3.5 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-45 disabled:cursor-not-allowed text-[#070913] font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isArenaUnlocked ? 'Desafiar' : 'Deck 8/8'}</span>
          </button>
        </div>
      </div>

      {/* Optional compact collective scoreboard (shown only when there are clears) */}
      {hasCollectiveClears && clearsSummary?.firstClear && (
        <div className="border-t border-[#C89B3C]/25 bg-[#080C1C]/70 px-3 py-1.5 sm:px-3.5 space-y-2">
          <button
            type="button"
            aria-expanded={scoreboardOpen}
            aria-controls={scoreboardId}
            data-testid="weekly-mutator-clears-toggle"
            onClick={() => setScoreboardOpen((prev) => !prev)}
            className="w-full min-h-[26px] flex items-center justify-between gap-2 text-[11px] cursor-pointer"
          >
            <span className="min-w-0 flex-1 flex items-center gap-1 overflow-hidden text-left">
              <Crown className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
              <span className="font-bold text-[#F6E2A5] shrink-0">1º:</span>
              <span className="truncate font-semibold text-slate-100">
                {clearsSummary.firstClear.displayName}
              </span>
              <span
                title={formatPveRoundsLabel(clearsSummary.firstClear.rounds)}
                className="font-mono-num font-bold text-[#E5C16C] shrink-0"
              >
                ({formatPveRoundsCompact(clearsSummary.firstClear.rounds)})
              </span>
            </span>

            <span className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-num text-[10px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded px-1.5 py-[1px] whitespace-nowrap leading-none">
                {formatPveClearCountLabel(clearsSummary.totalClears)}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                  scoreboardOpen ? 'rotate-180 text-[#F6E2A5]' : ''
                }`}
              />
            </span>
          </button>

          {scoreboardOpen && (
            <div id={scoreboardId}>
              <PveStageClearsPanel
                stageId={challenge.stageId}
                summary={clearsSummary}
                currentUserId={currentUserId}
              />
            </div>
          )}
        </div>
      )}
    </article>
  );
};
