import React, { useEffect, useState } from 'react';
import {
  Castle,
  ChevronDown,
  Crown,
  Heart,
  Loader2,
  Medal,
  Play,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { countActiveTowerBuffs, type TowerRunState } from '../game/towerMode';
import type { TowerRankingEntry } from '../services/tower';

export interface TowerModeCardProps {
  bestFloor: number;
  activeRun: TowerRunState | null;
  ranking: TowerRankingEntry[];
  rankingLoading: boolean;
  rankingError: string | null;
  currentUserId?: string;
  isTestAccount?: boolean;
  isArenaUnlocked: boolean;
  onStartNewRun: () => void;
  onContinueRun: () => void;
  onAbandonRun: () => void;
}

const TowerPlayerAvatar: React.FC<{
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md';
  ringClassName?: string;
}> = ({ name, avatarUrl, size = 'sm', ringClassName = 'border-[#C89B3C]/55' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initial = (name.trim()[0] || '?').toUpperCase();
  const sizeClass = size === 'md' ? 'w-8 h-8 text-xs' : 'w-6 h-6 text-[10px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border ${ringClassName} bg-[#0B1228] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full border ${ringClassName} bg-gradient-to-br from-[#1B2952] to-[#0B1228] text-[#F6E2A5] font-display font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
};

const PODIUM_STYLES = [
  {
    badgeLabel: '1º · Ouro',
    containerClass:
      'bg-gradient-to-r from-[#2B200B]/95 via-[#1C1714]/95 to-[#101830]/95 border-[#F6E2A5]/75',
    badgeClass: 'bg-[#F6E2A5]/20 border-[#F6E2A5]/75 text-[#FFF3C4]',
    ringClass: 'border-[#F6E2A5]',
    floorTextClass: 'text-[#FFF3C4]',
    icon: Crown,
  },
  {
    badgeLabel: '2º · Prata',
    containerClass:
      'bg-gradient-to-r from-[#1E2534]/95 via-[#151C2E]/95 to-[#0E1528]/95 border-slate-300/65',
    badgeClass: 'bg-slate-300/18 border-slate-300/70 text-slate-100',
    ringClass: 'border-slate-300',
    floorTextClass: 'text-slate-100',
    icon: Medal,
  },
  {
    badgeLabel: '3º · Bronze',
    containerClass:
      'bg-gradient-to-r from-[#2A180D]/95 via-[#1B141A]/95 to-[#0E1528]/95 border-amber-600/70',
    badgeClass: 'bg-amber-600/20 border-amber-500/70 text-amber-200',
    ringClass: 'border-amber-500',
    floorTextClass: 'text-amber-200',
    icon: Medal,
  },
] as const;

export const TowerModeCard: React.FC<TowerModeCardProps> = ({
  bestFloor,
  activeRun,
  ranking,
  rankingLoading,
  rankingError,
  currentUserId,
  isTestAccount = false,
  isArenaUnlocked,
  onStartNewRun,
  onContinueRun,
  onAbandonRun,
}) => {
  const [rankingOpen, setRankingOpen] = useState(false);

  const hasActiveRun = Boolean(activeRun);
  const activeBuffCount = activeRun ? countActiveTowerBuffs(activeRun.buffs) : 0;
  const continueFloor = activeRun
    ? activeRun.phase === 'choose_buff'
      ? activeRun.currentFloor + 1
      : activeRun.currentFloor
    : 1;
  const podium = ranking.slice(0, 3);
  const others = ranking.slice(3);
  const leader = ranking[0] ?? null;
  const rankingPanelId = 'tower-mode-ranking-panel';

  return (
    <article
      aria-label="Modo Torre Infinita"
      data-testid="tower-mode-card"
      className="w-full min-w-0 overflow-hidden rounded-xl bg-gradient-to-r from-[#141D3D] via-[#0F1733] to-[#0B1024] border border-[#E5C16C]/70 shadow-[0_10px_26px_-14px_rgba(200,155,60,0.42)]"
    >
      <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 space-y-1.5">
        {/* Top row: Badge + Personal Best */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#C89B3C]/22 border border-[#F6E2A5]/60 px-2 py-[2px] text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFF2C2] whitespace-nowrap">
            <Castle className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
            <span>Torre Infinita</span>
          </span>

          <span
            data-testid="tower-best-floor-badge"
            className="inline-flex items-center gap-1 rounded-md bg-[#080B18]/85 border border-[#C89B3C]/35 px-2 py-[2px] text-[10px] font-mono-num font-semibold text-[#F6E2A5] whitespace-nowrap"
          >
            <Trophy className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
            <span>{bestFloor > 0 ? `Melhor: Andar ${bestFloor}` : 'Ainda não jogado'}</span>
          </span>
        </div>

        {/* Middle content + Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 min-w-0">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#FFF2C2] leading-tight">
                Sobrevivência na Torre
              </h3>
              <p className="text-xs text-slate-200 leading-snug mt-0.5">
                Batalhas infinitas com dificuldade crescente. A cada vitória, renove suas 8 cartas e escolha 1 buff acumulativo entre 3.
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px]">
              {activeRun && (
                <span
                  data-testid="tower-active-run-summary"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#080B18]/85 border border-sky-400/45 px-2 py-0.5 text-[10.5px] font-semibold text-sky-100"
                >
                  <Heart className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono-num">
                    HP {activeRun.heroHp}/{activeRun.maxHeroHp}
                  </span>
                  <span className="text-slate-500">·</span>
                  <Sparkles className="w-3 h-3 text-[#E5C16C] shrink-0" aria-hidden="true" />
                  <span className="font-mono-num">
                    {activeBuffCount}{' '}
                    {activeBuffCount === 1 ? 'buff ativo' : 'buffs ativos'}
                  </span>
                </span>
              )}

              <span className="font-mono-num text-[10px] font-semibold text-sky-200/90 whitespace-nowrap">
                0 moedas · Conta Missões
              </span>

              {isTestAccount && (
                <span className="inline-flex items-center rounded border border-amber-400/25 bg-amber-950/35 px-1.5 py-[1px] text-[9.5px] font-medium text-amber-300/75 whitespace-nowrap leading-tight">
                  Conta de testes · fora do ranking oficial
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            {hasActiveRun && (
              <button
                type="button"
                data-testid="tower-abandon-run-btn"
                onClick={onAbandonRun}
                title="Abandonar run atual"
                aria-label="Abandonar run atual da Torre"
                className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1324] hover:bg-rose-950/75 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Abandonar</span>
              </button>
            )}

            <button
              type="button"
              data-testid={hasActiveRun ? 'tower-continue-btn' : 'tower-start-btn'}
              disabled={!hasActiveRun && !isArenaUnlocked}
              onClick={hasActiveRun ? onContinueRun : onStartNewRun}
              className="flex-1 sm:flex-initial sm:w-auto shrink-0 min-h-[34px] px-3.5 rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-45 disabled:cursor-not-allowed text-[#070913] font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>
                {hasActiveRun
                  ? `Continuar Andar ${continueFloor}`
                  : isArenaUnlocked
                  ? 'Iniciar Torre'
                  : 'Deck 8/8'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Expandable mini Tower Ranking */}
      <div className="border-t border-[#C89B3C]/25 bg-[#080C1C]/70 px-3 py-1.5 sm:px-3.5 space-y-2">
        <button
          type="button"
          aria-expanded={rankingOpen}
          aria-controls={rankingPanelId}
          data-testid="tower-ranking-toggle"
          onClick={() => setRankingOpen((prev) => !prev)}
          className="w-full min-h-[26px] flex items-center justify-between gap-2 text-[11px] cursor-pointer"
        >
          <span className="min-w-0 flex-1 flex items-center gap-1 overflow-hidden text-left">
            <Crown className="w-3 h-3 text-[#F6E2A5] shrink-0" aria-hidden="true" />
            <span className="font-bold text-[#F6E2A5] shrink-0">Ranking da Torre</span>
            {leader ? (
              <>
                <span className="text-slate-500 shrink-0">·</span>
                <span className="truncate font-semibold text-slate-100">
                  1º: {leader.displayName}
                </span>
                <span className="font-mono-num font-bold text-[#E5C16C] shrink-0">
                  (Andar {leader.bestTowerFloor})
                </span>
              </>
            ) : (
              <span className="text-slate-400 truncate">
                {rankingLoading ? '· Carregando...' : '· Sem recordes ainda'}
              </span>
            )}
          </span>

          <span className="flex items-center gap-1.5 shrink-0">
            {ranking.length > 0 && (
              <span className="font-mono-num text-[10px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded px-1.5 py-[1px] whitespace-nowrap leading-none">
                {ranking.length}
              </span>
            )}
            <ChevronDown
              aria-hidden="true"
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                rankingOpen ? 'rotate-180 text-[#F6E2A5]' : ''
              }`}
            />
          </span>
        </button>

        {rankingOpen && (
          <div id={rankingPanelId} data-testid="tower-ranking-panel" className="pb-1.5 space-y-2">
            {rankingLoading && ranking.length === 0 ? (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C16C]" />
                <span>Carregando ranking da Torre...</span>
              </p>
            ) : rankingError ? (
              <p className="text-[11px] text-amber-300/90 leading-snug py-1">
                Ranking da Torre indisponível no momento.
              </p>
            ) : ranking.length === 0 ? (
              <p data-testid="tower-ranking-empty" className="text-[11px] text-slate-400 py-1">
                Nenhum jogador registrou recorde ainda. Seja o primeiro a escalar a Torre!
              </p>
            ) : (
              <div className="space-y-1.5">
                {/* Pódio 1º / 2º / 3º */}
                <div className="space-y-1.5">
                  {podium.map((entry, idx) => {
                    const style = PODIUM_STYLES[idx];
                    const Icon = style.icon;
                    const isMe = Boolean(currentUserId && entry.id === currentUserId);

                    return (
                      <div
                        key={entry.id}
                        data-testid={`tower-rank-row-${idx + 1}`}
                        className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                          style.containerClass
                        } ${isMe ? 'ring-1 ring-sky-400/75' : ''}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <TowerPlayerAvatar
                            name={entry.displayName}
                            avatarUrl={entry.avatarUrl}
                            size="md"
                            ringClassName={style.ringClass}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${style.badgeClass}`}
                              >
                                <Icon className="w-2.5 h-2.5" aria-hidden="true" />
                                {style.badgeLabel}
                              </span>
                              {isMe && (
                                <span className="rounded-full bg-sky-500/20 border border-sky-400/60 px-1.5 py-[1px] text-[9px] font-bold uppercase text-sky-200">
                                  Você
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-[#F8F3E6] truncate mt-0.5">
                              {entry.displayName}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className={`font-mono-num text-sm font-extrabold leading-none ${style.floorTextClass}`}>
                            Andar {entry.bestTowerFloor}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 4º em diante */}
                {others.length > 0 && (
                  <ol
                    start={4}
                    className="max-h-52 overflow-y-auto divide-y divide-white/8 rounded-lg bg-[#070B18]/80 border border-white/10"
                  >
                    {others.map((entry, idx) => {
                      const position = idx + 4;
                      const isMe = Boolean(currentUserId && entry.id === currentUserId);

                      return (
                        <li
                          key={entry.id}
                          data-testid={`tower-rank-row-${position}`}
                          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                            isMe ? 'bg-sky-500/14 ring-1 ring-inset ring-sky-400/55' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 font-mono-num text-[11px] font-bold text-slate-400 shrink-0">
                              {position}.
                            </span>
                            <TowerPlayerAvatar
                              name={entry.displayName}
                              avatarUrl={entry.avatarUrl}
                              size="sm"
                              ringClassName={isMe ? 'border-sky-400/80' : 'border-slate-600/70'}
                            />
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {entry.displayName}
                            </span>
                            {isMe && (
                              <span className="rounded-full bg-sky-500/20 border border-sky-400/60 px-1.5 py-[1px] text-[9px] font-bold uppercase text-sky-200 shrink-0">
                                Você
                              </span>
                            )}
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-[#F6E2A5] whitespace-nowrap shrink-0">
                            Andar {entry.bestTowerFloor}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
