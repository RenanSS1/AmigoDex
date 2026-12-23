import React, { useId, useRef, useState } from 'react';
import { ArrowUp, Award, Lock, Sword } from 'lucide-react';
import { RARITY_META } from '../game/cards';
import { NEUTRAL_CARD_TILT, computeCardTilt, type CardTiltState } from '../game/cardTilt';
import { ELEMENT_META } from '../game/elements';
import { getScaledStats, toCompactAttack, toCompactHealth } from '../game/evolution';
import type { CardDefinition, EvolutionStage } from '../game/types';
import { CardArtwork } from './CardArtwork';
import { ElementIcon } from './ElementBadge';
import { CardCornerOrnaments } from './CardCornerOrnaments';

interface AmigoCardProps {
  card: CardDefinition;
  stage?: EvolutionStage;
  copies?: number;
  serialNumber?: number;
  hpOverride?: number;
  locked?: boolean;
  compact?: boolean;
  variant?: 'full' | 'showcase';
  dense?: boolean;
  dexNumber?: number;
  canEvolve?: boolean;
  onClick?: () => void;
  interactiveTilt?: boolean;
  touchTilt?: boolean;
  priority?: boolean;
}

export const EvolutionLevelPips: React.FC<{
  stage: EvolutionStage;
  size?: 'xs' | 'sm';
  accentColor?: string;
}> = ({ stage, size = 'xs', accentColor = '#F6E2A5' }) => {
  const dim = size === 'xs' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  return (
    <span
      aria-label={`Nível visual ${stage} de 4`}
      className="inline-flex items-center justify-center gap-1"
    >
      {([1, 2, 3, 4] as EvolutionStage[]).map((lvl) => {
        const filled = lvl <= stage;
        return (
          <span
            key={lvl}
            className={`${dim} rotate-45 rounded-[1px] border transition-colors ${
              filled
                ? stage === 4
                  ? 'bg-[#FFF3C4] border-[#F6E2A5] shadow-[0_0_5px_rgba(246,226,165,0.9)]'
                  : 'border-[#F6E2A5]'
                : 'bg-slate-800/80 border-slate-600/70'
            }`}
            style={
              filled && stage < 4
                ? { backgroundColor: stage === 3 ? accentColor : '#E5C16C' }
                : undefined
            }
          />
        );
      })}
    </span>
  );
};

const RarityCrystalGem: React.FC<{ color: string; size?: 'xs' | 'sm' | 'md' }> = ({
  color,
  size = 'md',
}) => {
  const dim = size === 'xs' ? 'w-2.5 h-2.5' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-4.5 h-4.5';
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-full bg-[#090D1D] p-[2px] border border-[#C89B3C]/80 shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
    >
      <svg viewBox="0 0 24 24" className={dim}>
        <polygon
          points="12,2 21,12 12,22 3,12"
          fill={color}
          stroke="#FFF3C4"
          strokeWidth="1.4"
        />
        <polygon points="12,5 16.5,12 12,19 7.5,12" fill="#FFFFFF" fillOpacity="0.28" />
      </svg>
    </span>
  );
};

const AttackMedallion: React.FC<{ value: number; size?: 'xs' | 'sm' | 'md' }> = ({
  value,
  size = 'md',
}) => {
  const isXs = size === 'xs';
  const isSm = size === 'sm';
  return (
    <div
      aria-label={`Ataque ${value}`}
      className={`relative flex items-center justify-center rounded-full bg-gradient-to-b from-[#E5C16C] via-[#B7882A] to-[#6E4D12] border-2 border-[#FFF0C2] shadow-[0_4px_12px_rgba(0,0,0,0.85)] select-none ${
        isXs ? 'w-5.5 h-5.5 border-[1.5px]' : isSm ? 'w-8 h-8' : 'w-10 h-10 sm:w-11 sm:h-11'
      }`}
    >
      <Sword
        aria-hidden="true"
        className={`absolute -top-1.5 -left-1 text-[#FFF0C2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
          isXs ? 'w-2.5 h-2.5' : isSm ? 'w-3 h-3' : 'w-3.5 h-3.5'
        }`}
      />
      <span
        className={`font-mono-num font-extrabold text-[#FFFDF5] leading-none drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)] ${
          isXs ? 'text-[10px]' : isSm ? 'text-sm' : 'text-base sm:text-lg'
        }`}
      >
        {value}
      </span>
    </div>
  );
};

const HealthMedallion: React.FC<{ value: number; size?: 'xs' | 'sm' | 'md' }> = ({
  value,
  size = 'md',
}) => {
  const isXs = size === 'xs';
  const isSm = size === 'sm';
  const gradId = useId();
  return (
    <div
      aria-label={`Vida ${value}`}
      className={`relative flex items-center justify-center select-none ${
        isXs ? 'w-5.5 h-6.5' : isSm ? 'w-8 h-9' : 'w-10 h-11 sm:w-11 sm:h-12'
      }`}
    >
      <svg
        viewBox="0 0 36 42"
        className="absolute inset-0 w-full h-full drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F87171" />
            <stop offset="45%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </linearGradient>
        </defs>
        <path
          d="M18 2 C18 2, 33 17, 33 26.5 C33 34.8, 26.3 40, 18 40 C9.7 40, 3 34.8, 3 26.5 C3 17, 18 2, 18 2 Z"
          fill={`url(#${gradId})`}
          stroke="#F6E2A5"
          strokeWidth="2.4"
        />
        <path
          d="M12 22 C11 25.5, 11.5 29, 13.5 31"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.35"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`relative z-10 font-mono-num font-extrabold text-white leading-none drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)] ${
          isXs ? 'text-[10px] pt-1' : isSm ? 'text-sm pt-1.5' : 'text-base sm:text-lg pt-1.5'
        }`}
      >
        {value}
      </span>
    </div>
  );
};

const CostCrystalHexagon: React.FC<{
  value: number;
  size?: 'xs' | 'sm' | 'md';
  locked?: boolean;
}> = ({ value, size = 'md', locked = false }) => {
  const isXs = size === 'xs';
  const isSm = size === 'sm';
  const gradId = useId();
  return (
    <div
      aria-label={`Custo ${value}`}
      className={`relative flex items-center justify-center select-none ${
        isXs ? 'w-5 h-6' : isSm ? 'w-7 h-8' : 'w-9 h-10 sm:w-10 sm:h-11'
      } ${locked ? 'opacity-45 grayscale' : ''}`}
    >
      <svg
        viewBox="0 0 36 42"
        className="absolute inset-0 w-full h-full drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="45%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
        <polygon
          points="18,2 33,10.5 33,31.5 18,40 3,31.5 3,10.5"
          fill={`url(#${gradId})`}
          stroke="#BAE6FD"
          strokeWidth="2.3"
        />
        <polygon
          points="18,6 28,12 28,20 18,14 8,20 8,12"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />
      </svg>
      <span
        className={`relative z-10 font-mono-num font-extrabold text-white leading-none drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)] ${
          isXs ? 'text-[10px]' : isSm ? 'text-xs' : 'text-sm sm:text-base'
        }`}
      >
        {value}
      </span>
    </div>
  );
};

export const AmigoCard: React.FC<AmigoCardProps> = ({
  card,
  stage = 1,
  copies = 0,
  serialNumber,
  hpOverride,
  locked = false,
  compact = false,
  variant = 'full',
  dense = false,
  dexNumber,
  canEvolve = false,
  onClick,
  interactiveTilt = true,
  touchTilt = false,
  priority = false,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const draggingPointerIdRef = useRef<number | null>(null);
  const [tilt, setTilt] = useState<CardTiltState>(NEUTRAL_CARD_TILT);

  const isShowcase = variant === 'showcase';
  const isAccessory = card.cardKind === 'acessorio';
  const isHolo =
    !locked &&
    (card.rarity === 'rara' ||
      card.rarity === 'epica' ||
      card.rarity === 'mitica' ||
      stage >= 3);
  const canTiltSurface = interactiveTilt && !locked && (touchTilt || isHolo || stage >= 2);

  const primaryMeta = ELEMENT_META[card.primaryType];
  const rarityMeta = RARITY_META[card.rarity];
  const stats = getScaledStats(card, stage);

  const compactAtk = toCompactAttack(stats.atk);
  const compactHp =
    typeof hpOverride === 'number'
      ? hpOverride <= 0
        ? 0
        : hpOverride <= 15
        ? Math.max(1, Math.min(7, Math.round(hpOverride)))
        : toCompactHealth(hpOverride)
      : toCompactHealth(stats.hp);

  const updateTiltFromPointer = (clientX: number, clientY: number) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setTilt(computeCardTilt(clientX, clientY, rect, 18));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!touchTilt || !canTiltSurface) return;
    draggingPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event lacks pointer capture support
    }
    updateTiltFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canTiltSurface || !cardRef.current) return;
    if (touchTilt) {
      if (e.pointerType !== 'mouse' && draggingPointerIdRef.current !== e.pointerId) return;
    } else if (e.pointerType !== 'mouse') {
      return;
    }
    updateTiltFromPointer(e.clientX, e.clientY);
  };

  const endDragAndReset = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      draggingPointerIdRef.current = null;
    }
    setTilt(NEUTRAL_CARD_TILT);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current !== null && e.pointerType !== 'mouse') return;
    draggingPointerIdRef.current = null;
    setTilt(NEUTRAL_CARD_TILT);
  };

  const isLevel2 = !locked && stage === 2;
  const isLevel3 = !locked && stage === 3;
  const isGoldenStage = !locked && stage === 4;
  const frameBorderColor = isGoldenStage
    ? '#F6E2A5'
    : isLevel3
    ? '#E5C16C'
    : isLevel2
    ? '#C89B3C'
    : card.rarity === 'mitica'
    ? '#E5C16C'
    : card.rarity === 'epica'
    ? '#A855F7'
    : card.rarity === 'rara'
    ? '#38BDF8'
    : '#8E6F32';

  const stageShadow = locked
    ? 'none'
    : isGoldenStage
    ? tilt.active
      ? `0 22px 42px -10px rgba(0,0,0,0.94), 0 0 28px -2px rgba(246,226,165,0.68), 0 0 18px -4px ${primaryMeta.borderTint}`
      : `0 12px 26px -10px rgba(0,0,0,0.88), 0 0 22px -4px rgba(246,226,165,0.52), 0 0 12px -5px ${primaryMeta.borderTint}`
    : isLevel3
    ? tilt.active
      ? `0 22px 38px -12px rgba(0,0,0,0.92), 0 0 26px -3px ${primaryMeta.borderTint}`
      : `0 10px 24px -10px rgba(0,0,0,0.86), 0 0 18px -4px ${primaryMeta.borderTint}`
    : tilt.active
    ? `0 22px 38px -12px rgba(0,0,0,0.92), 0 0 26px -4px ${rarityMeta.glowHex}`
    : `0 10px 24px -10px rgba(0,0,0,0.85), 0 0 18px -6px ${rarityMeta.glowHex}`;

  const formattedDex =
    typeof dexNumber === 'number' ? `#${String(dexNumber).padStart(2, '0')}` : undefined;

  const Tag = onClick ? 'button' : 'div';
  const medallionSize = dense ? 'xs' : isShowcase || compact ? 'sm' : 'md';
  const medallionDepth = canTiltSurface ? (isShowcase || compact ? 'translateZ(16px)' : 'translateZ(26px)') : undefined;

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={`${card.name} — ${card.subtitle}${locked ? ' (Não obtida)' : ''}`}
      className={`group relative isolate block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] rounded-xl ${
        dense ? 'pt-1.5 pb-1.5' : 'pt-2 pb-2'
      } ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div
        ref={cardRef}
        data-testid={touchTilt ? 'floating-interactive-card' : undefined}
        data-tilt-active={tilt.active ? 'true' : 'false'}
        data-tilt-rx={tilt.rx}
        data-tilt-ry={tilt.ry}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDragAndReset}
        onPointerCancel={endDragAndReset}
        onPointerLeave={handlePointerLeave}
        style={
          {
            '--mx': `${tilt.mx}%`,
            '--my': `${tilt.my}%`,
            touchAction: touchTilt ? 'none' : undefined,
            userSelect: touchTilt ? 'none' : undefined,
            transformStyle: 'preserve-3d',
            transform: tilt.active
              ? `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale3d(1.03,1.03,1.03)`
              : 'perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)',
            transition: tilt.active
              ? 'transform 45ms linear'
              : 'transform 420ms cubic-bezier(0.22, 1.4, 0.36, 1)',
            boxShadow: stageShadow,
          } as React.CSSProperties
        }
        className={`relative w-full rounded-xl ${
          stage >= 3 && !locked ? 'p-[2.5px]' : stage === 2 && !locked ? 'p-[2px]' : 'p-[1.5px]'
        } ${isShowcase ? 'aspect-[2/3]' : 'aspect-[3/4.25]'} ${
          touchTilt ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Outer Continuous Brass / Evolution Frame */}
        <div
          className="absolute inset-0 rounded-xl"
          style={{
            background: locked
              ? 'linear-gradient(145deg, rgba(148,163,184,0.22), rgba(30,41,59,0.5))'
              : isGoldenStage
              ? 'linear-gradient(135deg, #FFF3C4 0%, #C89B3C 48%, #F6E2A5 100%)'
              : isLevel3
              ? 'linear-gradient(135deg, #F6E2A5 0%, #8E6418 32%, #FFF0C2 55%, #6F4E14 82%, #F6E2A5 100%)'
              : isLevel2
              ? 'linear-gradient(145deg, #F0D78C 0%, #6F521C 45%, #E5C16C 100%)'
              : `linear-gradient(145deg, ${frameBorderColor}D8 0%, #2C2214 50%, ${frameBorderColor}B8 100%)`,
          }}
        />

        {/* Level 2+: Double polished brass inner frame */}
        {!locked && stage >= 2 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[2px] rounded-[10.5px] border"
            style={{
              borderColor: isGoldenStage
                ? 'rgba(255, 243, 196, 0.78)'
                : isLevel3
                ? 'rgba(246, 226, 165, 0.68)'
                : 'rgba(229, 193, 108, 0.55)',
            }}
          />
        )}

        {/* Level 3+: Fine filigree border ticks */}
        {!locked && stage >= 3 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-[9px] border border-dashed z-20"
            style={{
              borderColor: isGoldenStage
                ? 'rgba(255, 243, 196, 0.5)'
                : 'rgba(246, 226, 165, 0.4)',
            }}
          />
        )}

        {/* Level 2+: Ornamental corner brackets (Level 1 stays clean) */}
        {!locked && stage >= 2 && (
          <CardCornerOrnaments
            color={isGoldenStage ? '#FFF3C4' : isLevel3 ? '#F6E2A5' : '#E5C16C'}
            size={isShowcase || compact ? (stage >= 3 ? 12 : 10) : stage >= 3 ? 16 : 13}
          />
        )}

        {/* Level 4 (Máximo): Subtle sparkling particles around the border */}
        {isGoldenStage && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30">
            <span
              className="evo-l4-sparkle absolute top-2 right-3 w-1.5 h-1.5 rounded-full bg-[#FFF7D6] shadow-[0_0_8px_#FDE68A]"
              style={{ animationDelay: '0s' }}
            />
            <span
              className="evo-l4-sparkle absolute top-1/3 -left-0.5 w-1.5 h-1.5 rounded-full bg-[#FDE68A] shadow-[0_0_8px_#FDE68A]"
              style={{ animationDelay: '0.7s' }}
            />
            <span
              className="evo-l4-sparkle absolute top-2/3 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#FFF7D6] shadow-[0_0_8px_#38BDF8]"
              style={{ animationDelay: '1.3s' }}
            />
            <span
              className="evo-l4-sparkle absolute bottom-6 left-4 w-1 h-1 rounded-full bg-white shadow-[0_0_6px_#FDE68A]"
              style={{ animationDelay: '1.8s' }}
            />
          </div>
        )}

        {/* Inner Obsidian Card Frame (Clipped clean inside rounded-xl) */}
        <div className="relative h-full w-full rounded-[10.5px] bg-[#080B18] overflow-hidden flex flex-col">
          {/* Slim Top Strip OUTSIDE the Main Illustration (padded left for Cost crystal) */}
          <div
            className={`relative z-10 flex items-center justify-between gap-1 bg-[#0A0E20] border-b border-[#C89B3C]/25 ${
              dense
                ? 'pl-4.5 pr-1 py-1'
                : isShowcase || compact
                ? 'pl-7 pr-2.5 py-1.5'
                : 'pl-9 pr-2.5 py-1.5'
            }`}
          >
            {locked ? (
              <span className={`font-mono-num font-semibold text-slate-500 truncate ${dense ? 'text-[8px]' : 'text-[10px]'}`}>
                {formattedDex ?? rarityMeta.label.toUpperCase()}
              </span>
            ) : (
              <span
                className={`font-bold tracking-wider uppercase truncate ${
                  dense ? 'text-[7px] tracking-normal' : isShowcase ? 'text-[9px]' : 'text-[10px]'
                }`}
                style={{ color: rarityMeta.textHex }}
              >
                {rarityMeta.label}
              </span>
            )}

            <div className="flex items-center gap-1 shrink-0">
              <span
                title={primaryMeta.label}
                aria-label={`Tipo ${primaryMeta.label}`}
                className={`rounded-md flex items-center justify-center border ${
                  dense ? 'w-3.5 h-3.5' : isShowcase ? 'w-4.5 h-4.5' : 'w-5 h-5'
                } ${locked ? 'opacity-35 grayscale' : ''}`}
                style={{
                  backgroundColor: 'rgba(7, 9, 19, 0.85)',
                  borderColor: primaryMeta.borderTint,
                }}
              >
                <ElementIcon type={card.primaryType} className={dense ? 'w-2 h-2' : 'w-2.5 h-2.5'} />
              </span>
            </div>
          </div>

          {/* Center Illustration */}
          <div className="relative flex-1 overflow-hidden">
            <div
              className={`h-full w-full transition-all duration-300 ${
                locked ? 'grayscale brightness-[0.22] contrast-125 blur-[3px] scale-105' : ''
              }`}
            >
              <CardArtwork card={card} priority={priority} />
            </div>

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060913]/85 via-transparent to-transparent" />

            {/* Upgrade Indicator (shown only when card can evolve) */}
            {canEvolve && !locked && (
              <span
                aria-label="Evolução disponível"
                title="Evolução disponível"
                className="pointer-events-none absolute top-2 right-2 z-20 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#090D1D]/90 border border-[#F6E2A5] text-[#F6E2A5] shadow-[0_2px_8px_rgba(0,0,0,0.85),0_0_8px_rgba(246,226,165,0.45)]"
              >
                <ArrowUp className="w-3 h-3 stroke-[2.75]" />
              </span>
            )}

            {/* Creator Exclusive Ribbon (Unlocked Promo Only) */}
            {card.isPromo && !locked && !isShowcase && (
              <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1 z-20 pointer-events-none">
                <div className="rounded-md bg-[#1A140A]/92 border border-[#F6E2A5]/75 px-1.5 py-0.5 flex items-center gap-1 min-w-0">
                  <Award className="w-3 h-3 text-[#F6E2A5] shrink-0" />
                  <span className="text-[8px] font-bold tracking-wider text-[#F6E2A5] uppercase truncate">
                    EDIÇÃO DO CRIADOR • T1
                  </span>
                </div>
                {typeof serialNumber === 'number' && Number.isFinite(serialNumber) && serialNumber > 0 && (
                  <span className="font-mono-num text-[9px] font-bold text-[#F6E2A5] bg-black/85 rounded px-1.5 py-0.5 border border-[#C89B3C]/65 shrink-0">
                    #{String(Math.floor(serialNumber)).padStart(3, '0')}
                  </span>
                )}
              </div>
            )}

            {/* Discreet Accessory Seal (keeps top strip strictly for rarity) */}
            {isAccessory && (
              <div className="pointer-events-none absolute bottom-1.5 inset-x-0 flex justify-center z-20">
                <span
                  data-testid="accessory-badge"
                  className={`rounded-full px-2 py-0.5 font-bold tracking-widest uppercase border shadow-md backdrop-blur-xs ${
                    isShowcase || compact ? 'text-[8px]' : 'text-[9px]'
                  } ${
                    locked
                      ? 'bg-[#090D1D]/85 border-slate-600/70 text-slate-400'
                      : 'bg-[#081226]/92 border-sky-300/70 text-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.35)]'
                  }`}
                >
                  ACESSÓRIO
                </span>
              </div>
            )}

            {/* Locked Center Silhouette Lock */}
            {locked && (
              <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                <div className="w-9 h-9 rounded-full bg-[#0D1224]/75 border border-slate-600/45 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            )}
          </div>

          {/* Central Arena-style Name Banner */}
          <div
            className={`relative z-10 border-t border-[#C89B3C]/55 bg-gradient-to-b from-[#131932] to-[#080B18] ${
              dense ? 'px-3.5 py-1' : isShowcase ? 'px-6 py-2' : 'px-8 pt-2 pb-3'
            }`}
          >
            {locked ? (
              <p
                className={`font-display font-semibold text-slate-400 truncate text-center ${
                  dense ? 'text-[9px]' : 'text-xs sm:text-sm'
                }`}
              >
                {formattedDex ? `${formattedDex} · ${card.name}` : card.name}
              </p>
            ) : (
              <>
                <h3
                  className={`font-display font-bold text-[#F6E2A5] truncate text-center ${
                    dense ? 'text-[9.5px]' : isShowcase ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                  }`}
                >
                  {card.name}
                </h3>
                {!isShowcase && !compact && (
                  <p className="text-[10px] sm:text-[11px] text-slate-300/85 truncate text-center mt-0.5">
                    {card.subtitle}
                  </p>
                )}
                {stage >= 2 && !dense && (
                  <div className="flex justify-center mt-1">
                    <EvolutionLevelPips
                      stage={stage}
                      size={isShowcase || compact ? 'xs' : 'sm'}
                      accentColor={primaryMeta.borderTint}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Reactive Holofoil + Level 3 Smooth Foil + Dynamic Specular Glare */}
          {isLevel3 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 evo-l3-diagonal-holo opacity-40 group-hover:opacity-65 transition-opacity duration-200"
            />
          )}

          {isHolo && (
            <div
              className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-200 ${
                card.rarity === 'mitica' || isGoldenStage
                  ? 'holo-foil-mythic opacity-40 group-hover:opacity-70'
                  : card.rarity === 'epica'
                  ? 'holo-foil-epic opacity-35 group-hover:opacity-65'
                  : 'holo-foil-rare opacity-45 group-hover:opacity-80'
              }`}
              style={{
                opacity: tilt.active ? 0.78 : undefined,
              }}
            />
          )}

          {canTiltSurface && (
            <div
              className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
              style={{
                background: `radial-gradient(circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,${
                  stage === 2 ? '0.24' : '0.28'
                }) 0%, rgba(255,244,200,0.09) 28%, transparent 60%)`,
                opacity: tilt.active ? 0.95 : isHolo ? 0.22 : 0,
              }}
            />
          )}
        </div>

        {/* Top-Left Blue Power Cost Hexagon Crystal */}
        <div
          className="pointer-events-none absolute -top-2 -left-1.5 z-30"
          style={{ transform: medallionDepth }}
        >
          <CostCrystalHexagon
            value={card.cost}
            size={medallionSize}
            locked={locked}
          />
        </div>

        {/* Centered Rarity Crystal Gem with 3D depth relief */}
        {!locked && (
          <div
            className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-30"
            style={{ transform: medallionDepth }}
          >
            <RarityCrystalGem
              color={rarityMeta.borderHex}
              size={dense ? 'xs' : isShowcase || compact ? 'sm' : 'md'}
            />
          </div>
        )}

        {/* Bottom-Left Attack Medallion & Bottom-Right Life Medallion with 3D depth relief (hidden for accessories) */}
        {!locked && !isAccessory && (
          <>
            <div
              className="pointer-events-none absolute -bottom-2 -left-1.5 z-30"
              style={{ transform: medallionDepth }}
            >
              <AttackMedallion value={compactAtk} size={medallionSize} />
            </div>
            <div
              className="pointer-events-none absolute -bottom-2 -right-1.5 z-30"
              style={{ transform: medallionDepth }}
            >
              <HealthMedallion value={compactHp} size={medallionSize} />
            </div>
          </>
        )}
      </div>
    </Tag>
  );
};
