import React, { useId, useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';

export type ArenaSeasonStatus = 'active' | 'upcoming' | 'ended';

export interface ArenaSeasonConfig {
  id: string;
  label: string;
  name: string;
  status: ArenaSeasonStatus;
  badgeLabel: string;
  statusLabel: string;
}

export const SEASONS: readonly ArenaSeasonConfig[] = [
  {
    id: 'season-1-palheimmon',
    label: 'Temporada 1: PalHeimMon',
    name: 'PALHEIMMON',
    status: 'active',
    badgeLabel: 'TEMPORADA ATUAL',
    statusLabel: 'Ativa · Em andamento',
  },
] as const;

export interface ArenaSeasonCardProps {
  seasons?: readonly ArenaSeasonConfig[];
  selectedSeasonId?: string;
  onSelectSeason?: (seasonId: string) => void;
  className?: string;
}

/**
 * Generates an SVG path for a steampunk gear centered at (0, 0).
 */
function buildGearPath(
  outerRadius: number,
  innerRadius: number,
  teeth: number,
  toothWidthRatio = 0.42
): string {
  const step = (Math.PI * 2) / teeth;
  const halfTooth = step * toothWidthRatio * 0.5;
  const parts: string[] = [];

  for (let i = 0; i < teeth; i += 1) {
    const angle = i * step;
    const a1 = angle - halfTooth * 1.25;
    const a2 = angle - halfTooth * 0.8;
    const a3 = angle + halfTooth * 0.8;
    const a4 = angle + halfTooth * 1.25;

    const p1x = (Math.cos(a1) * innerRadius).toFixed(2);
    const p1y = (Math.sin(a1) * innerRadius).toFixed(2);
    const p2x = (Math.cos(a2) * outerRadius).toFixed(2);
    const p2y = (Math.sin(a2) * outerRadius).toFixed(2);
    const p3x = (Math.cos(a3) * outerRadius).toFixed(2);
    const p3y = (Math.sin(a3) * outerRadius).toFixed(2);
    const p4x = (Math.cos(a4) * innerRadius).toFixed(2);
    const p4y = (Math.sin(a4) * innerRadius).toFixed(2);

    parts.push(`${i === 0 ? 'M' : 'L'}${p1x} ${p1y} L${p2x} ${p2y} L${p3x} ${p3y} L${p4x} ${p4y}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

const LEFT_GEAR_PATH = buildGearPath(48, 39, 12);
const LEFT_INNER_GEAR_PATH = buildGearPath(24, 18, 8);
const RIGHT_GEAR_PATH = buildGearPath(42, 34, 10);
const CENTER_RING_GEAR_PATH = buildGearPath(58, 53, 18, 0.34);

/**
 * Custom 100% inline SVG + CSS Season card for the Arena de Batalha lobby.
 * Matches AmigoDex's Hextech palette: deep navy, beveled gold/copper double frame,
 * worked corner plates, subtle slowly rotating gears, and cyan/arcane radial glow.
 */
export const ArenaSeasonCard: React.FC<ArenaSeasonCardProps> = ({
  seasons = SEASONS,
  selectedSeasonId,
  onSelectSeason,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [internalId, setInternalId] = useState<string>(seasons[0]?.id ?? '');

  const currentId = selectedSeasonId ?? internalId;
  const activeSeason = seasons.find((s) => s.id === currentId) ?? seasons[0];

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextId = e.target.value;
    if (selectedSeasonId === undefined) {
      setInternalId(nextId);
    }
    onSelectSeason?.(nextId);
  };

  if (!activeSeason) return null;

  const bgGradId = `${uid}-bg`;
  const glowGradId = `${uid}-glow`;
  const goldGradId = `${uid}-gold`;
  const copperGradId = `${uid}-copper`;
  const latticeId = `${uid}-lattice`;
  const selectId = `${uid}-season-select`;

  return (
    <div
      data-slot="arena-season-selector"
      data-testid="arena-season-card"
      aria-label={`Temporada ativa: ${activeSeason.label}`}
      className={`relative w-full h-full min-w-0 min-h-[118px] rounded-xl overflow-hidden shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9),0_0_24px_-12px_rgba(56,189,248,0.28)] select-none ${className}`}
      style={{
        background:
          'radial-gradient(ellipse 68% 72% at 50% 58%, rgba(56, 189, 248, 0.16) 0%, rgba(14, 26, 58, 0.45) 45%, rgba(5, 8, 22, 0.96) 100%), linear-gradient(155deg, #0E1A3A 0%, #080F26 52%, #050816 100%)',
      }}
    >
      {/* Decorative inline SVG background (zero external assets) */}
      <svg
        viewBox="0 0 360 132"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0E1A3A" stopOpacity="0.95" />
            <stop offset="52%" stopColor="#080F26" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#050816" stopOpacity="0.98" />
          </linearGradient>

          <radialGradient id={glowGradId} cx="50%" cy="58%" r="48%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="48%" stopColor="#1E3A8A" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#050816" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF2C2" />
            <stop offset="28%" stopColor="#E5C16C" />
            <stop offset="56%" stopColor="#C89B3C" />
            <stop offset="82%" stopColor="#8F6323" />
            <stop offset="100%" stopColor="#E3BC68" />
          </linearGradient>

          <linearGradient id={copperGradId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D79A5B" />
            <stop offset="50%" stopColor="#9A612E" />
            <stop offset="100%" stopColor="#5C3618" />
          </linearGradient>

          <pattern
            id={latticeId}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <path
              d="M0 12 H24 M12 0 V24"
              stroke="#C89B3C"
              strokeOpacity="0.065"
              strokeWidth="0.6"
            />
            <circle cx="12" cy="12" r="0.8" fill="#38BDF8" fillOpacity="0.1" />
          </pattern>
        </defs>

        {/* Base navy + lattice + radial arcane glow */}
        <rect width="360" height="132" rx="12" fill={`url(#${bgGradId})`} />
        <rect width="360" height="132" rx="12" fill={`url(#${latticeId})`} />
        <rect width="360" height="132" rx="12" fill={`url(#${glowGradId})`} />

        {/* Subtle beveled outer border */}
        <rect
          x="1.5"
          y="1.5"
          width="357"
          height="129"
          rx="10.5"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="2.2"
          strokeOpacity="0.92"
        />

        {/* Double chamfered frame (gold outer + aged copper inner) */}
        <path
          d="M16 6 H344 L354 16 V116 L344 126 H16 L6 116 V16 Z"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="1.2"
          strokeOpacity="0.82"
        />
        <path
          d="M19 10 H341 L350 19 V113 L341 122 H19 L10 113 V19 Z"
          fill="none"
          stroke={`url(#${copperGradId})`}
          strokeWidth="0.9"
          strokeOpacity="0.72"
        />

        {/* Subtle cyan hairline compass border */}
        <path
          d="M23 14 H337 L346 23 V109 L337 118 H23 L14 109 V23 Z"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="0.5"
          strokeOpacity="0.22"
        />

        {/* 4 worked metallic corner brackets with brass/cyan rivets */}
        {[
          'translate(0, 0)',
          'translate(360, 0) scale(-1, 1)',
          'translate(0, 132) scale(1, -1)',
          'translate(360, 132) scale(-1, -1)',
        ].map((tf, idx) => (
          <g key={idx} transform={tf}>
            <path
              d="M5 26 V14 L14 5 H28"
              fill="none"
              stroke={`url(#${goldGradId})`}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <polygon
              points="7,20 7,13 13,7 20,7 15,15"
              fill="#111C3C"
              stroke={`url(#${copperGradId})`}
              strokeWidth="0.8"
            />
            <circle cx="11.5" cy="11.5" r="1.7" fill={`url(#${goldGradId})`} />
            <circle cx="11.5" cy="11.5" r="0.7" fill="#7DD3FC" fillOpacity="0.9" />
          </g>
        ))}

        {/* Side midpoint mechanical clasps */}
        <polygon
          points="4,66 10,59 13,66 10,73"
          fill={`url(#${copperGradId})`}
          stroke="#F6E2A5"
          strokeWidth="0.6"
        />
        <polygon
          points="356,66 350,59 347,66 350,73"
          fill={`url(#${copperGradId})`}
          stroke="#F6E2A5"
          strokeWidth="0.6"
        />
        <circle cx="9.2" cy="66" r="1" fill="#7DD3FC" fillOpacity="0.85" />
        <circle cx="350.8" cy="66" r="1" fill="#7DD3FC" fillOpacity="0.85" />

        {/* Diagonal top-left foil sheen */}
        <polygon points="0,0 132,0 0,92" fill="#FFFFFF" fillOpacity="0.025" />
      </svg>

      {/* Aspect-preserving SVG layer for circular gears & runic rings (avoids stretching) */}
      <svg
        viewBox="0 0 360 132"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        {/* Subtle horizontal astrolabe axis */}
        <g stroke="#C89B3C" strokeOpacity="0.14" strokeWidth="0.7">
          <line x1="22" y1="76" x2="338" y2="76" />
          <line x1="180" y1="18" x2="180" y2="122" />
        </g>

        {/* Left steampunk gear assembly */}
        <g transform="translate(26, 78)" opacity="0.22">
          <g className="season-gear-spin">
            <path d={LEFT_GEAR_PATH} fill="none" stroke="#C89B3C" strokeWidth="1.4" />
            <circle r="31" fill="none" stroke="#E5C16C" strokeWidth="0.9" strokeDasharray="4 4" />
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <line
                key={deg}
                x1="0"
                y1="-14"
                x2="0"
                y2="-31"
                stroke="#C89B3C"
                strokeWidth="1.6"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle r="13" fill="none" stroke="#9A612E" strokeWidth="1.5" />
            <circle r="4.5" fill="#C89B3C" fillOpacity="0.45" />
          </g>
          <g transform="translate(38, -28)">
            <g className="season-gear-spin-reverse">
              <path d={LEFT_INNER_GEAR_PATH} fill="none" stroke="#38BDF8" strokeWidth="1" />
              <circle r="10" fill="none" stroke="#7DD3FC" strokeWidth="0.8" />
              <circle r="3" fill="#38BDF8" fillOpacity="0.5" />
            </g>
          </g>
        </g>

        {/* Right steampunk gear assembly */}
        <g transform="translate(336, 82)" opacity="0.22">
          <g className="season-gear-spin-reverse">
            <path d={RIGHT_GEAR_PATH} fill="none" stroke="#D79A5B" strokeWidth="1.4" />
            <circle r="26" fill="none" stroke="#F6E2A5" strokeWidth="0.85" strokeDasharray="3 5" />
            {[0, 72, 144, 216, 288].map((deg) => (
              <line
                key={deg}
                x1="0"
                y1="-11"
                x2="0"
                y2="-26"
                stroke="#D79A5B"
                strokeWidth="1.5"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle r="11" fill="none" stroke="#E5C16C" strokeWidth="1.3" />
            <circle r="4" fill="#38BDF8" fillOpacity="0.4" />
          </g>
        </g>

        {/* Center arcane runic rings & delicate arcs */}
        <g transform="translate(180, 78)" opacity="0.26">
          <g className="season-gear-spin">
            <path
              d={CENTER_RING_GEAR_PATH}
              fill="none"
              stroke="#C89B3C"
              strokeWidth="0.7"
              strokeOpacity="0.65"
            />
          </g>
          <circle
            r="46"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="0.9"
            strokeDasharray="10 6 2 6"
            strokeOpacity="0.75"
          />
          <circle
            r="38"
            fill="none"
            stroke="#E5C16C"
            strokeWidth="0.7"
            strokeDasharray="4 4"
            strokeOpacity="0.55"
          />
          {/* Top & bottom compass ticks */}
          {[0, 90, 180, 270].map((deg) => (
            <polygon
              key={deg}
              points="0,-51 2.4,-46 -2.4,-46"
              fill={deg % 180 === 0 ? '#7DD3FC' : '#F6E2A5'}
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      </svg>

      {/* Real interactive UI layer layered above decorative SVG */}
      <div className="relative z-10 w-full h-full px-4 py-2.5 flex flex-col justify-between gap-1.5">
        {/* Top bar: Real Season selector */}
        <div className="relative w-full min-w-0 group">
          <label htmlFor={selectId} className="sr-only">
            Selecionar temporada
          </label>
          <Calendar
            aria-hidden="true"
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#E5C16C] group-hover:text-[#FFF2C2] transition-colors"
          />
          <select
            id={selectId}
            data-testid="arena-season-select"
            value={activeSeason.id}
            onChange={handleChange}
            className="appearance-none w-full h-7 rounded-md bg-[#0e172a]/95 hover:bg-[#16233d] border border-[#d4af37]/65 hover:border-[#F6E2A5]/90 focus-visible:border-[#FFF2C2] ring-1 ring-[#d4af37]/20 focus-visible:ring-2 focus-visible:ring-[#E5C16C]/45 shadow-sm hover:shadow-[0_0_10px_rgba(212,175,55,0.22)] pl-7 pr-8 text-[11px] font-bold text-[#F6E2A5] tracking-wide outline-none truncate cursor-pointer transition-all"
          >
            {seasons.map((season) => (
              <option key={season.id} value={season.id} className="bg-[#0e172a] text-[#F6E2A5]">
                {season.label}
              </option>
            ))}
          </select>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-5 h-5 rounded bg-[#d4af37]/15 group-hover:bg-[#d4af37]/25 border border-[#d4af37]/40 group-hover:border-[#F6E2A5]/65 transition-colors"
          >
            <ChevronDown className="w-3 h-3 text-[#F6E2A5]" />
          </span>
        </div>

        {/* Center hero: Badge + Season Title + Status subtitle */}
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-0.5 py-0.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#C89B3C]/15 border border-[#E5C16C]/55 px-2 py-[1px] text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#F6E2A5] leading-tight">
            {activeSeason.badgeLabel}
          </span>

          <h2
            data-testid="arena-season-title"
            className="font-display text-lg sm:text-xl font-bold uppercase tracking-[0.16em] text-[#FFF2C2] leading-tight truncate max-w-full"
            style={{
              textShadow:
                '0 1px 10px rgba(56, 189, 248, 0.35), 0 2px 6px rgba(0, 0, 0, 0.85)',
            }}
          >
            {activeSeason.name}
          </h2>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-sky-200/85 leading-tight">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.85)] shrink-0"
            />
            <span className="truncate">{activeSeason.statusLabel}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
