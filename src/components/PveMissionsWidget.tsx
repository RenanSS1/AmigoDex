import React from 'react';
import { CheckCircle2, Coins, Loader2, RefreshCw, Target } from 'lucide-react';
import {
  WEEKLY_MISSION_COIN_CAP,
  type MissionItemState,
  type MissionType,
  type ShopAndMissionsState,
} from '../game/shopMissions';

export interface PveMissionsWidgetProps {
  shopState: ShopAndMissionsState | null;
  loading: boolean;
  busyAction: string | null;
  feedback: { type: 'success' | 'error'; message: string } | null;
  onClaimMission: (missionType: MissionType) => Promise<void>;
  onRefresh?: () => void;
}

const MISSION_COPY: Record<MissionType, { label: string; goal: string; labelClass: string }> = {
  daily: {
    label: 'Diária',
    goal: '1 partida PvE',
    labelClass: 'text-sky-300',
  },
  weekly: {
    label: 'Semanal',
    goal: '3 vitórias',
    labelClass: 'text-[#F6E2A5]',
  },
};

const MissionRow: React.FC<{
  mission: MissionItemState;
  busy: boolean;
  disableClaim: boolean;
  onClaim: (type: MissionType) => Promise<void>;
}> = ({ mission, busy, disableClaim, onClaim }) => {
  const copy = MISSION_COPY[mission.type];
  const canClaim = mission.completed && !mission.claimed;
  const shownProgress = Math.min(mission.progress, mission.target);

  return (
    <div
      data-testid={`pve-mission-row-${mission.type}`}
      className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0 transition-colors ${
        canClaim
          ? 'bg-gradient-to-r from-[#172042] to-[#111834] border-[#E5C16C]/70'
          : mission.claimed
          ? 'bg-[#080E20]/80 border-emerald-500/30'
          : 'bg-[#070B19]/85 border-[#C89B3C]/20'
      }`}
    >
      {/* Left: label + short goal */}
      <div className="min-w-0 flex-1 flex flex-col leading-tight">
        <span className={`text-[10px] font-bold uppercase tracking-wider ${copy.labelClass}`}>
          {copy.label}
        </span>
        <span className="text-[11px] font-medium text-slate-200 truncate">{copy.goal}</span>
      </div>

      {/* Right: progress + reward + claim/claimed */}
      <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
        <span
          className={`font-mono-num text-[11px] font-bold tabular-nums ${
            mission.completed ? 'text-emerald-300' : 'text-slate-300'
          }`}
        >
          {shownProgress}/{mission.target}
        </span>

        <span className="rounded-md bg-[#0B1024] border border-[#C89B3C]/40 px-1.5 py-0.5 flex items-center gap-1">
          <Coins className="w-3 h-3 text-[#E5C16C] shrink-0" />
          <span className="font-mono-num text-[11px] font-bold text-[#F6E2A5] tabular-nums">
            +{mission.rewardCoins}
          </span>
        </span>

        {canClaim && (
          <button
            type="button"
            disabled={disableClaim}
            data-testid={`pve-mission-claim-btn-${mission.type}`}
            onClick={() => void onClaim(mission.type)}
            className="min-h-[28px] px-2.5 rounded-md bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-60 border border-[#F6E2A5]/70 text-[#070913] text-[11px] font-extrabold cursor-pointer transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            {busy && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
            <span>Resgatar</span>
          </button>
        )}

        {mission.claimed && (
          <span
            data-testid={`pve-mission-claimed-${mission.type}`}
            className="flex items-center gap-1 text-[10px] font-semibold text-emerald-300/90 whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Resgatada</span>
          </span>
        )}
      </div>
    </div>
  );
};

export const PveMissionsWidget: React.FC<PveMissionsWidgetProps> = ({
  shopState,
  loading,
  busyAction,
  feedback,
  onClaimMission,
  onRefresh,
}) => {
  const weeklyCoinsEarned = shopState?.weeklyMissionCoinsEarned ?? 0;
  const weeklyCoinsCap = shopState?.weeklyMissionCoinsCap ?? WEEKLY_MISSION_COIN_CAP;

  return (
    <aside
      aria-label="Missões PvE"
      data-testid="pve-missions-widget"
      className="w-full h-full rounded-xl bg-[#0B1024]/95 border border-[#C89B3C]/45 px-3 py-2.5 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.85)] flex flex-col justify-between gap-2"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Target className="w-3.5 h-3.5 text-[#E5C16C] shrink-0" />
          <h2 className="font-display text-xs font-bold text-[#F6E2A5] uppercase tracking-wider truncate">
            Missões
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-num text-[10px] text-slate-400 tabular-nums">
            {weeklyCoinsEarned}/{weeklyCoinsCap} sem.
          </span>
          {loading ? (
            <Loader2 className="w-3 h-3 text-[#E5C16C]/70 animate-spin" />
          ) : (
            !shopState &&
            onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Atualizar missões"
                className="p-0.5 text-slate-400 hover:text-[#F6E2A5] cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Mission Rows */}
      {!shopState && loading ? (
        <div className="space-y-1.5" aria-busy="true">
          <div className="h-9 rounded-lg bg-[#070B19]/75 border border-[#C89B3C]/15 animate-pulse" />
          <div className="h-9 rounded-lg bg-[#070B19]/75 border border-[#C89B3C]/15 animate-pulse" />
        </div>
      ) : !shopState ? (
        <div className="rounded-lg bg-[#070B19]/80 border border-slate-700/60 px-2.5 py-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">Missões indisponíveis</span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="text-[11px] font-bold text-[#E5C16C] hover:text-[#F6E2A5] underline underline-offset-2 cursor-pointer"
            >
              Atualizar
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <MissionRow
            mission={shopState.missions.daily}
            busy={busyAction === 'claim:daily'}
            disableClaim={busyAction !== null}
            onClaim={onClaimMission}
          />
          <MissionRow
            mission={shopState.missions.weekly}
            busy={busyAction === 'claim:weekly'}
            disableClaim={busyAction !== null}
            onClaim={onClaimMission}
          />
        </div>
      )}

      {/* Inline Compact Feedback */}
      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          data-testid="pve-missions-feedback"
          className={`text-[11px] font-semibold leading-snug px-2 py-1 rounded-md border ${
            feedback.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/55 border-rose-500/45 text-rose-200'
          }`}
        >
          {feedback.message}
        </p>
      )}
    </aside>
  );
};
