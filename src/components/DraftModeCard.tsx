import React from 'react';
import { Shuffle, Sparkles } from 'lucide-react';

export interface DraftModeCardProps {
  onStartDraft: () => void;
}

export const DraftModeCard: React.FC<DraftModeCardProps> = ({ onStartDraft }) => {
  return (
    <article
      aria-label="Modo Draft Aleatório"
      data-testid="draft-mode-card"
      className="w-full min-w-0 overflow-hidden rounded-xl bg-gradient-to-r from-[#141D3D] via-[#0F1733] to-[#0B1024] border border-[#E5C16C]/70 shadow-[0_10px_26px_-14px_rgba(200,155,60,0.42)]"
    >
      <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 space-y-1.5">
        {/* Top row: Badge + Format pill */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#C89B3C]/22 border border-[#F6E2A5]/60 px-2 py-[2px] text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFF2C2] whitespace-nowrap">
            <Shuffle className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
            <span>Draft Aleatório</span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-md bg-[#080B18]/85 border border-[#C89B3C]/35 px-2 py-[2px] text-[10px] font-mono-num font-semibold text-[#F6E2A5] whitespace-nowrap">
            8 escolhas · 1 de 3
          </span>
        </div>

        {/* Middle content + CTA */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 min-w-0">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#FFF2C2] leading-tight">
                Draft Aleatório
              </h3>
              <p className="text-xs text-slate-200 leading-snug mt-0.5">
                Monte 8 cartas na hora e enfrente um bot aleatório
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#080B18]/85 border border-sky-400/40 px-2 py-0.5 text-[10.5px] font-semibold text-sky-100 whitespace-nowrap">
                <Sparkles className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
                <span>Todas as cartas base</span>
              </span>

              <span className="font-mono-num text-[10px] font-semibold text-sky-200/90 whitespace-nowrap">
                0 moedas · Conta Missões
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="draft-start-btn"
            onClick={onStartDraft}
            className="w-full sm:w-auto shrink-0 min-h-[34px] px-3.5 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] text-[#070913] font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Iniciar Draft</span>
          </button>
        </div>
      </div>
    </article>
  );
};
