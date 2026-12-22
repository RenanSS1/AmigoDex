import React, { useId } from 'react';

interface HextechCardBackProps {
  /** Slightly dimmer tone for cards stacked beneath the active top card */
  depthMuted?: boolean;
  /** Optional className override for container sizing */
  className?: string;
}

/**
 * Ornate inline SVG card back in the AmigoDex Hextech-TCG palette:
 * deep navy background, diagonal geometric weave, double gold/copper
 * beveled frame, worked corner plates, and a custom AmigoDex hex-crystal crest.
 * Zero external assets; all SVG defs are scoped per instance via useId().
 */
export const HextechCardBack: React.FC<HextechCardBackProps> = ({
  depthMuted = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `${uid}-bg`;
  const centerGlowId = `${uid}-glow`;
  const goldGradId = `${uid}-gold`;
  const copperGradId = `${uid}-copper`;
  const crystalMainId = `${uid}-crystal`;
  const crystalFacetId = `${uid}-facet`;
  const bannerGradId = `${uid}-banner`;
  const patternId = `${uid}-weave`;

  return (
    <div
      className={`relative w-full h-full rounded-xl overflow-hidden select-none ${
        depthMuted ? 'brightness-[0.82] saturate-[0.88]' : ''
      } ${className}`}
      style={{
        boxShadow: depthMuted
          ? '0 10px 22px -8px rgba(0, 0, 0, 0.78)'
          : '0 20px 44px -12px rgba(0, 0, 0, 0.9), 0 0 24px -8px rgba(200, 155, 60, 0.35)',
      }}
    >
      <svg
        viewBox="0 0 300 425"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="block w-full h-full"
      >
        <defs>
          {/* Deep navy metallic base */}
          <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0E1A3A" />
            <stop offset="48%" stopColor="#080F26" />
            <stop offset="100%" stopColor="#050816" />
          </linearGradient>

          {/* Subtle arcane center glow */}
          <radialGradient id={centerGlowId} cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
            <stop offset="42%" stopColor="#1E3A8A" stopOpacity="0.16" />
            <stop offset="78%" stopColor="#0A122B" stopOpacity="0" />
          </radialGradient>

          {/* Brushed Hextech gold */}
          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF2C2" />
            <stop offset="28%" stopColor="#E5C16C" />
            <stop offset="56%" stopColor="#C89B3C" />
            <stop offset="82%" stopColor="#8F6323" />
            <stop offset="100%" stopColor="#E3BC68" />
          </linearGradient>

          {/* Aged copper inner trim */}
          <linearGradient id={copperGradId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D79A5B" />
            <stop offset="50%" stopColor="#9A612E" />
            <stop offset="100%" stopColor="#5C3618" />
          </linearGradient>

          {/* Arcane core crystal */}
          <linearGradient id={crystalMainId} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="38%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
          <linearGradient id={crystalFacetId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.1" />
          </linearGradient>

          {/* Brand cartouche plate */}
          <linearGradient id={bannerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#172449" />
            <stop offset="50%" stopColor="#0B132C" />
            <stop offset="100%" stopColor="#060A18" />
          </linearGradient>

          {/* Subtle diagonal diamond/Hextech lattice pattern */}
          <pattern
            id={patternId}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="28" height="28" fill="none" />
            <path
              d="M0 14 H28 M14 0 V28"
              stroke="#C89B3C"
              strokeOpacity="0.085"
              strokeWidth="0.7"
            />
            <rect
              x="11"
              y="11"
              width="6"
              height="6"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.08"
              strokeWidth="0.6"
            />
            <circle cx="14" cy="14" r="1" fill="#E5C16C" fillOpacity="0.12" />
          </pattern>
        </defs>

        {/* Base navy background + radial glow + diagonal lattice */}
        <rect width="300" height="425" rx="14" fill={`url(#${bgGradId})`} />
        <rect width="300" height="425" rx="14" fill={`url(#${patternId})`} />
        <rect width="300" height="425" rx="14" fill={`url(#${centerGlowId})`} />

        {/* Subtle beveled edge border */}
        <rect
          x="3"
          y="3"
          width="294"
          height="419"
          rx="12"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="4.5"
        />

        {/* Outer ornate double frame (chamfered corners) */}
        <path
          d="M28 13 H272 L287 28 V397 L272 412 H28 L13 397 V28 Z"
          fill="none"
          stroke={`url(#${goldGradId})`}
          strokeWidth="2.2"
        />
        <path
          d="M32 20 H268 L280 32 V393 L268 405 H32 L20 393 V32 Z"
          fill="none"
          stroke={`url(#${copperGradId})`}
          strokeWidth="1.4"
          strokeOpacity="0.92"
        />

        {/* Fine inner compass line */}
        <path
          d="M39 27 H261 L273 39 V386 L261 398 H39 L27 386 V39 Z"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="0.7"
          strokeOpacity="0.28"
        />

        {/* Worked Hextech corner plates (4 symmetrical corners) */}
        {[
          'translate(0, 0)',
          'translate(300, 0) scale(-1, 1)',
          'translate(0, 425) scale(1, -1)',
          'translate(300, 425) scale(-1, -1)',
        ].map((tf, idx) => (
          <g key={idx} transform={tf}>
            {/* Corner bracket */}
            <path
              d="M11 46 V26 L26 11 H46"
              fill="none"
              stroke={`url(#${goldGradId})`}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Engraved inner corner plate */}
            <polygon
              points="14,34 14,24 24,14 34,14 27,27"
              fill="#111C3C"
              stroke={`url(#${copperGradId})`}
              strokeWidth="1.1"
            />
            {/* Small brass rivet + cyan pin */}
            <circle cx="22" cy="22" r="2.7" fill={`url(#${goldGradId})`} />
            <circle cx="22" cy="22" r="1.1" fill="#7DD3FC" fillOpacity="0.9" />
            {/* Filigree step ticks */}
            <path
              d="M52 16 L60 16 M16 52 L16 60"
              stroke="#C89B3C"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeOpacity="0.75"
            />
          </g>
        ))}

        {/* Side midpoint mechanical clasps */}
        <g>
          <polygon points="10,212.5 22,202 28,212.5 22,223" fill={`url(#${copperGradId})`} stroke="#F6E2A5" strokeWidth="0.9" />
          <polygon points="290,212.5 278,202 272,212.5 278,223" fill={`url(#${copperGradId})`} stroke="#F6E2A5" strokeWidth="0.9" />
          <circle cx="20" cy="212.5" r="1.8" fill="#7DD3FC" />
          <circle cx="280" cy="212.5" r="1.8" fill="#7DD3FC" />
        </g>

        {/* Top & bottom decorative crest arcs */}
        <g opacity="0.88">
          <path
            d="M84 48 H216 M108 55 H192"
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <polygon points="150,35 159,48 150,61 141,48" fill="#0B132B" stroke={`url(#${goldGradId})`} strokeWidth="1.4" />
          <polygon points="150,41 154,48 150,55 146,48" fill="#38BDF8" fillOpacity="0.85" />

          <path
            d="M84 377 H216 M108 370 H192"
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <polygon points="150,364 159,377 150,390 141,377" fill="#0B132B" stroke={`url(#${goldGradId})`} strokeWidth="1.4" />
          <polygon points="150,370 154,377 150,384 146,377" fill="#C89B3C" />
        </g>

        {/* Diagonal astrolabe guide lines radiating from center */}
        <g stroke="#C89B3C" strokeOpacity="0.18" strokeWidth="0.8">
          <line x1="150" y1="74" x2="150" y2="306" />
          <line x1="46" y1="186" x2="254" y2="186" />
          <line x1="80" y1="116" x2="220" y2="256" />
          <line x1="220" y1="116" x2="80" y2="256" />
        </g>

        {/* === CENTRAL AMIGODEX HEXTECH CREST === */}
        <g transform="translate(150, 186)">
          {/* Outer astrolabe ring */}
          <circle
            r="84"
            fill="none"
            stroke={`url(#${copperGradId})`}
            strokeWidth="2.2"
            strokeOpacity="0.72"
          />
          <circle
            r="77"
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth="1"
            strokeDasharray="6 6"
            strokeOpacity="0.78"
          />

          {/* 8 compass/gear ticks around outer ring */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg})`}>
              <path
                d="M0 -88 L3.5 -80 L-3.5 -80 Z"
                fill={deg % 90 === 0 ? '#F6E2A5' : '#9A612E'}
              />
            </g>
          ))}

          {/* Outer chamfered hexagon medallion */}
          <polygon
            points="0,-72 62,-36 62,36 0,72 -62,36 -62,-36"
            fill="#0A1229"
            stroke={`url(#${goldGradId})`}
            strokeWidth="3.2"
          />
          {/* Inner copper hexagon */}
          <polygon
            points="0,-60 52,-30 52,30 0,60 -52,30 -52,-30"
            fill="#0F1C40"
            stroke={`url(#${copperGradId})`}
            strokeWidth="1.6"
          />

          {/* Subtle arcane ring inside hex */}
          <circle
            r="41"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.35"
            strokeWidth="1.1"
          />

          {/* Steampunk twin wings / geometric chevrons flanking crystal */}
          <path
            d="M-46 -6 L-27 -18 L-23 -8 L-38 0 L-23 8 L-27 18 L-46 6 Z"
            fill={`url(#${copperGradId})`}
            stroke="#F6E2A5"
            strokeWidth="0.9"
          />
          <path
            d="M46 -6 L27 -18 L23 -8 L38 0 L23 8 L27 18 L46 6 Z"
            fill={`url(#${copperGradId})`}
            stroke="#F6E2A5"
            strokeWidth="0.9"
          />

          {/* Iconic AmigoDex Hex-Crystal Diamond (custom vector emblem) */}
          <polygon
            points="0,-46 27,0 0,46 -27,0"
            fill="#071028"
            stroke={`url(#${goldGradId})`}
            strokeWidth="2.4"
          />
          <polygon
            points="0,-39 21,0 0,39 -21,0"
            fill={`url(#${crystalMainId})`}
          />
          {/* Top-left bright facet */}
          <polygon points="0,-39 0,0 -21,0" fill={`url(#${crystalFacetId})`} />
          {/* Right prism highlight */}
          <polygon points="0,-39 21,0 0,-6" fill="#E0F2FE" fillOpacity="0.45" />
          {/* Lower deep facet */}
          <polygon points="0,39 21,0 0,6" fill="#0C4A6E" fillOpacity="0.58" />
          {/* Core inner gold diamond */}
          <polygon
            points="0,-14 9,0 0,14 -9,0"
            fill="none"
            stroke="#FFF2C2"
            strokeWidth="1.4"
            strokeOpacity="0.92"
          />
          <circle cx="0" cy="0" r="3" fill="#FFFDF2" />

          {/* Small corner star-dots inside hex */}
          <circle cx="0" cy="-53" r="1.9" fill="#F6E2A5" />
          <circle cx="0" cy="53" r="1.9" fill="#F6E2A5" />
        </g>

        {/* === INTEGRATED METALLIC BRAND CARTOUCHE === */}
        <g transform="translate(150, 314)">
          <path
            d="M-96 -16 H96 L108 0 L96 16 H-96 L-108 0 Z"
            fill={`url(#${bannerGradId})`}
            stroke={`url(#${goldGradId})`}
            strokeWidth="2"
          />
          <path
            d="M-91 -12 H91 L101 0 L91 12 H-91 L-101 0 Z"
            fill="none"
            stroke={`url(#${copperGradId})`}
            strokeWidth="0.9"
            strokeOpacity="0.7"
          />
          <circle cx="-97" cy="0" r="2.2" fill="#E5C16C" />
          <circle cx="97" cy="0" r="2.2" fill="#E5C16C" />

          <text
            x="0"
            y="5.5"
            textAnchor="middle"
            fill="#F6E2A5"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="16"
            fontWeight="700"
            letterSpacing="4.2"
          >
            AMIGODEX
          </text>

          {/* Subtle edition subtitle tucked neatly beneath cartouche */}
          <text
            x="0"
            y="34"
            textAnchor="middle"
            fill="#94A3B8"
            fillOpacity="0.88"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="7.6"
            fontWeight="600"
            letterSpacing="3.4"
          >
            PALHEIMMON · T1
          </text>
        </g>

        {/* Subtle top-left diagonal foil sheen */}
        <polygon
          points="0,0 138,0 0,185"
          fill="#FFFFFF"
          fillOpacity="0.032"
        />
      </svg>
    </div>
  );
};
