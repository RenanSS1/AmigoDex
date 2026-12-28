import React from 'react';
import { ChevronDown, Crown, Trophy } from 'lucide-react';
import {
  formatPveClearCountLabel,
  formatPveRoundsCompact,
  formatPveRoundsLabel,
  type PveStageClearSummary,
} from '../services/pveClears';
import { formatRelativeTimePtBr } from '../services/pvp';

export interface PveStageClearsBarProps {
  stageId: string;
  summary?: PveStageClearSummary;
  currentUserId?: string;
  isLoading?: boolean;
  expanded: boolean;
  onToggle: () => void;
}

export interface PveStageClearsPanelProps {
  stageId: string;
  summary: PveStageClearSummary;
  currentUserId?: string;
}

export const PveStageClearsPanel: React.FC<PveStageClearsPanelProps> = ({
  stageId,
  summary,
  currentUserId,
}) => {
  const panelId = `pve-clears-panel-${stageId}`;

  return (
    <div
      id={panelId}
      data-testid={`pve-clears-panel-${stageId}`}
      className="rounded-lg bg-[#070B18]/95 border border-[#C89B3C]/35 p-2 space-y-1.5"
    >
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 px-1">
        <span>Concluíram</span>
        <span>Melhor marca</span>
      </div>

      <ul className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
        {summary.clears.map((entry, idx) => {
          const isFirst = idx === 0;
          const isSelf = Boolean(currentUserId && entry.userId === currentUserId);
          return (
            <li
              key={entry.userId}
              className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[11px] ${
                isFirst
                  ? 'bg-[#221A09]/70 border border-[#F6E2A5]/30'
                  : isSelf
                  ? 'bg-sky-950/40 border border-sky-400/25'
                  : 'bg-white/[0.03] border border-white/5'
              }`}
            >
              <span className="min-w-0 flex items-center gap-1.5">
                {isFirst ? (
                  <span className="bg-[#F6E2A5]/20 border border-[#F6E2A5]/65 text-[#FFF3C4] font-extrabold text-[10px] px-1.5 py-[1px] rounded shrink-0 leading-none">
                    1º
                  </span>
                ) : (
                  <span className="font-mono-num text-[10px] text-slate-400 w-5 text-center shrink-0">
                    {idx + 1}º
                  </span>
                )}
                <span className="truncate text-slate-100 font-medium">
                  {entry.displayName}
                </span>
                {isSelf && (
                  <span className="text-[10px] text-sky-300 font-semibold shrink-0">
                    (Você)
                  </span>
                )}
              </span>

              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  title={formatPveRoundsLabel(entry.rounds)}
                  className="font-mono-num font-bold text-[#E5C16C] shrink-0"
                >
                  {formatPveRoundsCompact(entry.rounds)}
                </span>
                <span className="text-[10px] text-slate-400 hidden min-[375px]:inline shrink-0">
                  {formatRelativeTimePtBr(entry.clearedAt)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const PveStageClearsBar: React.FC<PveStageClearsBarProps> = ({
  stageId,
  summary,
  currentUserId,
  isLoading = false,
  expanded,
  onToggle,
}) => {
  if (!summary || summary.totalClears === 0 || !summary.firstClear) {
    return (
      <div
        data-testid={`pve-clears-empty-${stageId}`}
        className="min-h-[28px] rounded-lg bg-[#080B18]/60 border border-white/10 px-2.5 py-1 text-[11px] text-slate-400 flex items-center gap-1.5"
      >
        <Trophy className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isLoading ? 'Carregando clears...' : 'Sem clears ainda'}
        </span>
      </div>
    );
  }

  const panelId = `pve-clears-panel-${stageId}`;

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        data-testid={`pve-clears-toggle-${stageId}`}
        onClick={onToggle}
        className="w-full min-h-[32px] rounded-lg bg-[#080B18]/80 hover:bg-[#0D1329] border border-[#C89B3C]/25 px-2.5 py-1 flex items-center justify-between gap-2 text-[11px] cursor-pointer transition-colors"
      >
        <span className="min-w-0 flex-1 flex items-center gap-1 overflow-hidden text-left">
          <Crown className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
          <span className="font-bold text-[#F6E2A5] shrink-0">1º:</span>
          <span className="truncate font-semibold text-slate-100">
            {summary.firstClear.displayName}
          </span>
          <span
            title={formatPveRoundsLabel(summary.firstClear.rounds)}
            className="font-mono-num font-bold text-[#E5C16C] shrink-0"
          >
            ({formatPveRoundsCompact(summary.firstClear.rounds)})
          </span>
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-num text-[10px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded px-1.5 py-[1px] whitespace-nowrap">
            {formatPveClearCountLabel(summary.totalClears)}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
              expanded ? 'rotate-180 text-[#F6E2A5]' : ''
            }`}
          />
        </span>
      </button>

      {expanded && (
        <PveStageClearsPanel
          stageId={stageId}
          summary={summary}
          currentUserId={currentUserId}
        />
      )}
    </div>
  );
};
