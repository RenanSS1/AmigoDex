import React, { useId } from 'react';

interface HeroHpGemProps {
  hp: number;
  maxHp?: number;
  isTargetable?: boolean;
  isDefeated?: boolean;
  onClick?: () => void;
  testId?: string;
  label: string;
}

// Calibrated to the asymmetric pointed gem cavity (y: 6.8 .. 45.2 inside viewBox 0 0 46 52)
const CAVITY_TOP_Y = 6.8;
const CAVITY_HEIGHT = 38.4;

// Asymmetric pointed shield-gem silhouette (elongated top tip, wider lower shoulders, firm pointed base)
const OUTER_SHADOW_POINTS = '23,2.4 40.8,17.8 41.8,35.2 23,49.8 4.2,35.2 5.2,17.8';
const OUTER_FRAME_POINTS = '23,2.0 40.8,17.5 41.8,35.0 23,49.4 4.2,35.0 5.2,17.5';
const INNER_BEVEL_POINTS = '23,4.6 38.8,18.4 39.7,34.4 23,47.2 6.3,34.4 7.2,18.4';
const CAVITY_POINTS = '23,6.8 37.0,19.2 38.0,34.0 23,45.2 8.0,34.0 9.0,19.2';
const INNER_TABLE_POINTS = '23,14.0 31.8,21.5 32.6,32.2 23,39.2 13.4,32.2 14.2,21.5';

// Lower metallic claw / prong accents hugging the lower corners and base tip
const LEFT_CLAW_PATH =
  'M4.6 28.8 L1.4 34.0 L3.9 37.9 L11.8 43.7 L10.9 40.7 L6.5 37.5 L5.6 34.7 L6.2 30.8 Z';
const RIGHT_CLAW_PATH =
  'M41.4 28.8 L44.6 34.0 L42.1 37.9 L34.2 43.7 L35.1 40.7 L39.5 37.5 L40.4 34.7 L39.8 30.8 Z';
const BASE_FINIAL_PATH =
  'M17.0 44.0 L23 51.4 L29.0 44.0 L26.2 44.5 L23 48.2 L19.8 44.5 Z';

export const HeroHpGem: React.FC<HeroHpGemProps> = ({
  hp,
  maxHp = 20,
  isTargetable = false,
  isDefeated = false,
  onClick,
  testId,
  label,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const uid = `${(testId ?? 'hero').replace(/[^a-zA-Z0-9_-]/g, '')}-${reactId}`;
  const clipId = `hp-gem-clip-${uid}`;
  const frameGradId = `hp-gem-frame-${uid}`;
  const copperGradId = `hp-gem-copper-${uid}`;
  const clawGradId = `hp-gem-claw-${uid}`;
  const cavityGradId = `hp-gem-cavity-${uid}`;
  const liquidFrontGradId = `hp-gem-liquid-front-${uid}`;
  const liquidBackGradId = `hp-gem-liquid-back-${uid}`;
  const glossGradId = `hp-gem-gloss-${uid}`;

  const safeMax = Math.max(1, maxHp);
  const displayHp = isDefeated ? 0 : hp;
  const ratio = isDefeated ? 0 : Math.max(0, Math.min(1, displayHp / safeMax));

  // Offset the liquid vertically inside the gem clipPath so transitions animate smoothly on HP change.
  // At 100% HP, lift the wave trough above CAVITY_TOP_Y so the elongated upper tip fills completely.
  // At 0% HP, drop the wave crest below the bottom vertex so the gem reads completely empty.
  const translateY =
    ratio <= 0
      ? CAVITY_HEIGHT + 4.6
      : ratio >= 1
      ? -6.0
      : (1 - ratio) * CAVITY_HEIGHT - 1.0;

  const Tag = onClick ? 'button' : 'div';
  const showMeniscus = ratio > 0.02 && ratio < 0.99;

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      data-testid={testId}
      data-hp-ratio={ratio.toFixed(2)}
      data-defeated={isDefeated ? 'true' : 'false'}
      aria-label={`${label}: ${displayHp} HP`}
      onClick={onClick}
      className={`relative w-11 h-12 flex items-center justify-center shrink-0 select-none transition-transform duration-200 ${
        isDefeated
          ? 'hero-hp-gem-defeated scale-110 drop-shadow-[0_0_18px_rgba(244,63,94,0.95)]'
          : isTargetable
          ? 'scale-105 cursor-pointer drop-shadow-[0_0_12px_rgba(244,63,94,0.92)] arena-direct-target-pulse'
          : onClick
          ? 'cursor-default'
          : ''
      }`}
    >
      <svg
        viewBox="0 0 46 52"
        className="absolute inset-0 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          {/* Outer brushed gold/copper metallic bezel */}
          <linearGradient id={frameGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDefeated ? '#FDA4AF' : isTargetable ? '#FECDD3' : '#FFF3C4'} />
            <stop offset="32%" stopColor={isDefeated ? '#9F1239' : isTargetable ? '#FB7185' : '#D9A74A'} />
            <stop offset="68%" stopColor={isDefeated ? '#3F1D28' : isTargetable ? '#BE123C' : '#8A5A19'} />
            <stop offset="100%" stopColor={isDefeated ? '#64748B' : isTargetable ? '#FDA4AF' : '#E7C16C'} />
          </linearGradient>

          {/* Copper/bronze inner bevel */}
          <linearGradient id={copperGradId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#C4833A" />
            <stop offset="50%" stopColor="#5C3714" />
            <stop offset="100%" stopColor="#D9A052" />
          </linearGradient>

          {/* Metallic gradient for lower angular claws & base finial */}
          <linearGradient id={clawGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isTargetable ? '#FFE4E6' : '#FFF1C2'} />
            <stop offset="45%" stopColor={isTargetable ? '#F43F5E' : '#C89B3C'} />
            <stop offset="100%" stopColor={isTargetable ? '#881337' : '#784815'} />
          </linearGradient>

          {/* Dark smoked-glass cavity behind the liquid */}
          <linearGradient id={cavityGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#090D1C" />
            <stop offset="55%" stopColor="#190A14" />
            <stop offset="100%" stopColor="#260A13" />
          </linearGradient>

          {/* Back liquid wave (deeper crimson) */}
          <linearGradient id={liquidBackGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#BE123C" />
            <stop offset="55%" stopColor="#881337" />
            <stop offset="100%" stopColor="#4C0519" />
          </linearGradient>

          {/* Front liquid wave (vivid ruby) */}
          <linearGradient id={liquidFrontGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="28%" stopColor="#E11D48" />
            <stop offset="72%" stopColor="#9F1239" />
            <stop offset="100%" stopColor="#5E0B22" />
          </linearGradient>

          {/* Upper-left glass specular reflection */}
          <linearGradient id={glossGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.54" />
            <stop offset="55%" stopColor="#FFE4E6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
          </linearGradient>

          {/* Pointed asymmetric gem interior clip path */}
          <clipPath id={clipId}>
            <polygon points={CAVITY_POINTS} />
          </clipPath>
        </defs>

        {/* Subtle outer contact shadow */}
        <polygon
          points={OUTER_SHADOW_POINTS}
          fill="rgba(3, 5, 14, 0.62)"
          transform="translate(0, 1.3)"
        />

        {/* Pointed outer gold/copper metallic frame */}
        <polygon
          points={OUTER_FRAME_POINTS}
          fill={`url(#${frameGradId})`}
          stroke={isTargetable ? '#FFE4E6' : '#3B260C'}
          strokeWidth={isTargetable ? '1.25' : '0.9'}
          strokeLinejoin="miter"
        />

        {/* Frame corner miter lines for crisp metallic bevel */}
        <path
          d="M23 2.0 L23 4.6 M40.8 17.5 L38.8 18.4 M41.8 35.0 L39.7 34.4 M23 49.4 L23 47.2 M4.2 35.0 L6.3 34.4 M5.2 17.5 L7.2 18.4"
          fill="none"
          stroke={isTargetable ? '#FFF1F2' : '#4A2F0D'}
          strokeOpacity="0.55"
          strokeWidth="0.65"
        />

        {/* Inner copper/bronze metallic bevel */}
        <polygon
          points={INNER_BEVEL_POINTS}
          fill={`url(#${copperGradId})`}
          stroke="#2A1907"
          strokeOpacity="0.65"
          strokeWidth="0.6"
        />

        {/* Clipped gem interior + animated ruby liquid waves */}
        <g clipPath={`url(#${clipId})`}>
          {/* Empty smoked-glass crystal background */}
          <rect
            x="6"
            y={CAVITY_TOP_Y - 2}
            width="34"
            height={CAVITY_HEIGHT + 8}
            fill={`url(#${cavityGradId})`}
          />

          {/* Liquid level wrapper (smoothly transitions Y on HP loss/gain) */}
          <g
            className="hero-hp-liquid-level"
            style={{
              transform: `translateY(${translateY}px)`,
            }}
          >
            {/* Back wave layer (44px period matches CSS hero-hp-wave-drift) */}
            <path
              className="hero-hp-wave-back"
              d="M-44 6.5 Q-33 3.6 -22 6.5 T0 6.5 T22 6.5 T44 6.5 T66 6.5 T88 6.5 L88 60 L-44 60 Z"
              fill={`url(#${liquidBackGradId})`}
              opacity="0.9"
            />
            {/* Front wave layer */}
            <path
              className="hero-hp-wave-front"
              d="M-44 7.8 Q-33 10.6 -22 7.8 T0 7.8 T22 7.8 T44 7.8 T66 7.8 T88 7.8 L88 60 L-44 60 Z"
              fill={`url(#${liquidFrontGradId})`}
            />
            {/* Bright liquid meniscus highlight */}
            {showMeniscus && (
              <path
                className="hero-hp-wave-front"
                d="M-44 7.8 Q-33 10.6 -22 7.8 T0 7.8 T22 7.8 T44 7.8 T66 7.8 T88 7.8"
                fill="none"
                stroke="#FECDD3"
                strokeOpacity="0.68"
                strokeWidth="1.2"
              />
            )}
          </g>

          {/* Translucent lapidary glass facets aligned to the asymmetric pointed gem */}
          {/* Upper-left glass highlight */}
          <polygon
            points="23,6.8 9.0,19.2 14.2,21.5 23,14.0"
            fill={`url(#${glossGradId})`}
          />
          {/* Left flank subtle catch-light */}
          <polygon
            points="9.0,19.2 8.0,34.0 13.4,32.2 14.2,21.5"
            fill="#FFFFFF"
            fillOpacity="0.13"
          />
          {/* Upper-right soft reflection */}
          <polygon
            points="23,6.8 37.0,19.2 31.8,21.5 23,14.0"
            fill="#FFE4E6"
            fillOpacity="0.07"
          />
          {/* Right flank subtle shadow */}
          <polygon
            points="37.0,19.2 38.0,34.0 32.6,32.2 31.8,21.5"
            fill="#09050F"
            fillOpacity="0.18"
          />
          {/* Lower-right deeper facet shadow */}
          <polygon
            points="38.0,34.0 23,45.2 23,39.2 32.6,32.2"
            fill="#09050F"
            fillOpacity="0.26"
          />
          {/* Lower-left moderate shadow */}
          <polygon
            points="8.0,34.0 23,45.2 23,39.2 13.4,32.2"
            fill="#09050F"
            fillOpacity="0.13"
          />

          {/* Central flat table facet */}
          <polygon
            points={INNER_TABLE_POINTS}
            fill="#FFFFFF"
            fillOpacity="0.05"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="0.65"
          />

          {/* Internal lapidary cut lines connecting outer vertices to table */}
          <path
            d="M23 6.8 L23 14.0 M37.0 19.2 L31.8 21.5 M38.0 34.0 L32.6 32.2 M23 45.2 L23 39.2 M8.0 34.0 L13.4 32.2 M9.0 19.2 L14.2 21.5"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.24"
            strokeWidth="0.65"
          />

          {/* Diagonal upper-left glass sheen streak */}
          <polygon
            points="10.8,19.4 20.6,10.2 22.6,11.3 12.6,21.4"
            fill="#FFFFFF"
            fillOpacity="0.36"
          />
          {/* Crisp specular glint dot */}
          <circle cx="14.2" cy="21.0" r="1.15" fill="#FFFFFF" fillOpacity="0.74" />

          {/* Lower facet edge rim highlight */}
          <polyline
            points="12.2,37.4 23,44.5 33.8,37.4"
            fill="none"
            stroke="#FFF1F2"
            strokeOpacity="0.24"
            strokeWidth="0.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Cracked / extinguished fracture lines when defeated */}
          {isDefeated && (
            <g aria-hidden="true">
              <rect
                x="6"
                y={CAVITY_TOP_Y - 2}
                width="34"
                height={CAVITY_HEIGHT + 8}
                fill="rgba(15, 23, 42, 0.45)"
              />
              <path
                d="M19 8 L23 18 L18 27 L25 35 L21 44 M23 18 L31 22 L35 20 M18 27 L11 31"
                fill="none"
                stroke="#FFE4E6"
                strokeOpacity="0.9"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M19 8 L23 18 L18 27 L25 35 L21 44 M23 18 L31 22 L35 20 M18 27 L11 31"
                fill="none"
                stroke="#F43F5E"
                strokeOpacity="0.65"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="blur(0.4px)"
              />
            </g>
          )}
        </g>

        {/* Crisp inner crystal outline */}
        <polygon
          points={CAVITY_POINTS}
          fill="none"
          stroke={isTargetable ? '#FECDD3' : '#F6E2A5'}
          strokeOpacity="0.48"
          strokeWidth="0.7"
        />

        {/* Lower-left angular metallic claw hugging the corner */}
        <path
          d={LEFT_CLAW_PATH}
          fill={`url(#${clawGradId})`}
          stroke="#3B240B"
          strokeWidth="0.75"
          strokeLinejoin="miter"
        />
        <polyline
          points="4.3,29.8 2.2,34.0 4.3,37.2"
          fill="none"
          stroke={isTargetable ? '#FFF1F2' : '#FFF3C4'}
          strokeOpacity="0.7"
          strokeWidth="0.65"
        />

        {/* Lower-right angular metallic claw hugging the corner */}
        <path
          d={RIGHT_CLAW_PATH}
          fill={`url(#${clawGradId})`}
          stroke="#3B240B"
          strokeWidth="0.75"
          strokeLinejoin="miter"
        />
        <polyline
          points="41.7,29.8 43.8,34.0 41.7,37.2"
          fill="none"
          stroke={isTargetable ? '#FFF1F2' : '#FFF3C4'}
          strokeOpacity="0.55"
          strokeWidth="0.65"
        />

        {/* Base angular metallic finial + rivet */}
        <path
          d={BASE_FINIAL_PATH}
          fill={`url(#${clawGradId})`}
          stroke="#3B240B"
          strokeWidth="0.75"
          strokeLinejoin="miter"
        />
        <polygon
          points="23,47.2 24.4,49.0 23,50.6 21.6,49.0"
          fill={isTargetable ? '#FECDD3' : '#FFF3C4'}
          stroke="#5C3714"
          strokeWidth="0.5"
        />

        {/* Top crown diamond accent rivet */}
        <polygon
          points="23,0.6 25.0,3.1 23,5.3 21.0,3.1"
          fill={isTargetable ? '#FECDD3' : '#FFF3C4'}
          stroke="#5C3714"
          strokeWidth="0.55"
        />
      </svg>

      {/* Short red/white flash overlay when defeated */}
      {isDefeated && (
        <span
          aria-hidden="true"
          className="hero-hp-gem-flash pointer-events-none absolute -inset-2 z-20 rounded-full"
        />
      )}

      {/* HP numeric readout centered on the wider lower-mid gem body */}
      <span
        data-testid={testId ? `${testId}-value` : undefined}
        className={`relative z-10 mt-[2px] font-mono-num tabular-nums text-[15px] font-extrabold leading-none drop-shadow-[0_1.5px_3px_rgba(0,0,0,0.98)] ${
          isDefeated ? 'text-rose-200' : hp <= 5 ? 'text-rose-100' : 'text-white'
        }`}
      >
        {displayHp}
      </span>

      {/* Quick 0 HP seal during end-of-battle cause animation */}
      {isDefeated && (
        <span
          data-testid={testId ? `${testId}-defeated-badge` : undefined}
          className="pointer-events-none absolute -bottom-3.5 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded border border-rose-300/95 bg-rose-950/95 px-1.5 py-[2px] font-mono-num text-[9.5px] font-extrabold leading-none text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.85)]"
        >
          0 HP
        </span>
      )}
    </Tag>
  );
};
