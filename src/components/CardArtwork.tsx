import React, { useState } from 'react';
import { ELEMENT_META } from '../game/elements';
import type { CardDefinition } from '../game/types';
import { ElementIcon } from './ElementBadge';

const CustomPortraitSvg: React.FC<{ card: CardDefinition }> = ({ card }) => {
  const primary = ELEMENT_META[card.primaryType];
  const slug = card.artStyleKey;

  return (
    <svg
      viewBox="0 0 300 360"
      className="w-full h-full object-cover select-none"
      aria-label={`Ilustração de ${card.name}`}
    >
      <defs>
        <radialGradient id={`aura-${card.id}`} cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor={primary.accentHex} stopOpacity="0.42" />
          <stop offset="55%" stopColor={primary.accentHex} stopOpacity="0.16" />
          <stop offset="100%" stopColor="#070913" stopOpacity="0.98" />
        </radialGradient>
        <linearGradient id={`brass-${card.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F6E2A5" />
          <stop offset="50%" stopColor="#C89B3C" />
          <stop offset="100%" stopColor="#6E501B" />
        </linearGradient>
      </defs>

      {/* Atmospheric Arcane Backdrop */}
      <rect width="300" height="360" fill="#090D1D" />
      <rect width="300" height="360" fill={`url(#aura-${card.id})`} />

      {/* Arcane Clockwork Rings */}
      <g opacity="0.24" stroke="#C89B3C" fill="none">
        <circle cx="150" cy="148" r="108" strokeWidth="1.2" strokeDasharray="6 6" />
        <circle cx="150" cy="148" r="82" strokeWidth="1.6" />
        <polygon points="150,24 258,86 258,210 150,272 42,210 42,86" strokeWidth="1.2" />
      </g>

      {/* Character-Specific Motif Props */}
      {slug.includes('juka') && (
        <g>
          {/* Alakazam Psychic Spoons & Headphones */}
          <path d="M88 122 C88 68, 212 68, 212 122" stroke="#C89B3C" strokeWidth="6" fill="none" />
          <rect x="74" y="112" width="18" height="36" rx="4" fill="#1C2444" stroke="#38BDF8" strokeWidth="2" />
          <rect x="208" y="112" width="18" height="36" rx="4" fill="#1C2444" stroke="#38BDF8" strokeWidth="2" />
          <polygon points="150,62 174,100 126,100" fill={primary.accentHex} fillOpacity="0.35" stroke="#FACC15" strokeWidth="2" />
          <path d="M110 225 L138 195 M190 225 L162 195" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}

      {slug === 'matheus_jean' && (
        <g>
          {/* Dual Automation Code Screens & Arena 295/2 */}
          <rect x="52" y="84" width="66" height="46" fill="#0F172A" stroke="#22C55E" strokeWidth="2" />
          <line x1="60" y1="96" x2="104" y2="96" stroke="#22C55E" strokeWidth="2" />
          <line x1="60" y1="106" x2="94" y2="106" stroke="#FACC15" strokeWidth="2" />
          <rect x="182" y="84" width="66" height="46" fill="#0F172A" stroke="#FACC15" strokeWidth="2" />
          <path d="M192 118 L206 102 L220 110 L238 92" stroke="#FACC15" strokeWidth="2.5" fill="none" />
        </g>
      )}

      {slug === 'davisao' && (
        <g>
          {/* Embedded Board + Dangerous Water Bottle + Shiny Milotic */}
          <rect x="64" y="218" width="90" height="42" fill="#064E3B" stroke="#22C55E" strokeWidth="2" />
          <circle cx="82" cy="239" r="6" fill="#EC4899" />
          <rect x="98" y="228" width="24" height="22" fill="#1E293B" stroke="#C89B3C" />
          <rect x="196" y="182" width="28" height="68" rx="4" fill="#38BDF8" fillOpacity="0.28" stroke="#38BDF8" strokeWidth="2" />
          <rect x="203" y="172" width="14" height="10" fill="#E2E8F0" />
        </g>
      )}

      {slug.includes('pinto') && (
        <g>
          {/* Medical Caduceus / Barbell & Truco Cards */}
          <rect x="62" y="160" width="32" height="44" transform="rotate(-14 62 160)" fill="#1E293B" stroke="#C89B3C" strokeWidth="2" />
          <rect x="204" y="154" width="32" height="44" transform="rotate(14 204 154)" fill="#1E293B" stroke="#38BDF8" strokeWidth="2" />
          <line x1="70" y1="248" x2="230" y2="248" stroke="#D97706" strokeWidth="6" />
          <rect x="58" y="230" width="16" height="36" fill="#B45309" stroke="#F6E2A5" strokeWidth="1.5" />
          <rect x="226" y="230" width="16" height="36" fill="#B45309" stroke="#F6E2A5" strokeWidth="1.5" />
        </g>
      )}

      {slug === 'maga' && (
        <g>
          {/* VIP Wine Chalice & Dividend Chart */}
          <path d="M84 188 L104 188 L94 214 Z" fill="#BE123C" stroke="#F6E2A5" strokeWidth="2" />
          <line x1="94" y1="214" x2="94" y2="236" stroke="#F6E2A5" strokeWidth="2" />
          <line x1="82" y1="236" x2="106" y2="236" stroke="#F6E2A5" strokeWidth="2" />
          <polyline points="178,224 198,204 216,210 242,174" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <circle cx="242" cy="174" r="4" fill="#F6E2A5" />
        </g>
      )}

      {slug === 'renan_base' && (
        <g>
          {/* Floating Sticker Cards & Regenego Lightning */}
          <path d="M68 92 L94 128 L78 128 L96 164" stroke="#FACC15" strokeWidth="3.5" fill="none" />
          <path d="M232 92 L206 128 L222 128 L204 164" stroke="#A855F7" strokeWidth="3.5" fill="none" />
          <rect x="74" y="182" width="26" height="34" fill="#1E1B4B" stroke="#A855F7" strokeWidth="2" transform="rotate(-12 74 182)" />
          <rect x="200" y="178" width="26" height="34" fill="#1E1B4B" stroke="#FACC15" strokeWidth="2" transform="rotate(12 200 178)" />
        </g>
      )}

      {slug === 'jonathan' && (
        <g>
          {/* Charge Speed Streaks & Spectral Comet */}
          <path d="M52 104 L112 132 L78 138 L128 166" stroke="#4ADE80" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M248 104 L188 132 L222 138 L172 166" stroke="#FACC15" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <circle cx="150" cy="84" r="14" fill="#F59E0B" fillOpacity="0.25" stroke="#4ADE80" strokeWidth="2" />
        </g>
      )}

      {slug === 'vinicius_cintra' && (
        <g>
          {/* Peace Dove Wings & Cleric Halo */}
          <ellipse cx="150" cy="94" rx="34" ry="8" fill="none" stroke="#FDE68A" strokeWidth="2.5" />
          <path d="M56 172 Q96 120 120 184 Q88 198 56 172 Z" fill="#38BDF8" fillOpacity="0.22" stroke="#FDE68A" strokeWidth="2" />
          <path d="M244 172 Q204 120 180 184 Q212 198 244 172 Z" fill="#38BDF8" fillOpacity="0.22" stroke="#FDE68A" strokeWidth="2" />
        </g>
      )}

      {slug === 'rafael_foscolo' && (
        <g>
          {/* Arcane Gauntlet Energy Rings */}
          <rect x="64" y="132" width="34" height="28" rx="6" fill="#14B8A6" fillOpacity="0.28" stroke="#5EEAD4" strokeWidth="2" />
          <rect x="202" y="132" width="34" height="28" rx="6" fill="#14B8A6" fillOpacity="0.28" stroke="#5EEAD4" strokeWidth="2" />
          <circle cx="81" cy="146" r="5" fill="#99F6E4" />
          <circle cx="219" cy="146" r="5" fill="#99F6E4" />
        </g>
      )}

      {slug === 'erick_gordao' && (
        <g>
          {/* Glowing Potion Bubbles */}
          <circle cx="72" cy="146" r="14" fill="#38BDF8" fillOpacity="0.24" stroke="#7DD3FC" strokeWidth="2" />
          <circle cx="228" cy="128" r="18" fill="#38BDF8" fillOpacity="0.2" stroke="#7DD3FC" strokeWidth="2" />
          <circle cx="212" cy="166" r="9" fill="#E0F2FE" fillOpacity="0.3" stroke="#BAE6FD" strokeWidth="1.5" />
          <circle cx="94" cy="118" r="7" fill="#E0F2FE" fillOpacity="0.28" stroke="#BAE6FD" strokeWidth="1.5" />
        </g>
      )}

      {slug === 'daniel_frodo' && (
        <g>
          {/* Discord Headset + Arcane Aegis Ring */}
          <circle cx="150" cy="144" r="62" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="10 6" />
          <rect x="64" y="132" width="16" height="36" rx="5" fill="#312E81" stroke="#38BDF8" strokeWidth="2" />
          <rect x="220" y="132" width="16" height="36" rx="5" fill="#312E81" stroke="#38BDF8" strokeWidth="2" />
        </g>
      )}

      {/* Hero Stylized Bust Silhouette */}
      <g>
        <path
          d="M84 316 C88 232, 114 206, 150 206 C186 206, 212 232, 216 316 Z"
          fill="#121831"
          stroke={`url(#brass-${card.id})`}
          strokeWidth="3"
        />
        <path
          d="M116 212 L150 246 L184 212"
          fill="none"
          stroke={primary.accentHex}
          strokeWidth="2.5"
        />
        <circle
          cx="150"
          cy="144"
          r="38"
          fill="#171E3B"
          stroke={`url(#brass-${card.id})`}
          strokeWidth="3"
        />
        {/* Glowing Arcane Visor / Eyes */}
        <path
          d="M132 142 L144 146 L132 150 Z M168 142 L156 146 L168 150 Z"
          fill={primary.accentHex}
        />
        {/* Core Crystal on Chest */}
        <polygon
          points="150,248 164,268 150,290 136,268"
          fill={primary.accentHex}
          stroke="#F6E2A5"
          strokeWidth="1.8"
        />
      </g>
    </svg>
  );
};

export const CardArtwork: React.FC<{
  card: CardDefinition;
  className?: string;
  priority?: boolean;
}> = ({ card, className = '', priority = false }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const primary = ELEMENT_META[card.primaryType];

  if (card.imageUrl && !imgFailed) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-[#090D1D] ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle at 50% 40%, ${primary.glowRgba}, #070913 80%)`,
        }}
      >
        <img
          src={card.imageUrl}
          alt={`${card.name} — ${card.subtitle}`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : undefined}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover ${
            card.cardKind === 'acessorio' ? 'object-center' : 'object-top'
          } transition-transform duration-300 ${
            card.cropZoom ? 'scale-[1.18] object-[50%_28%]' : ''
          }`}
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#090D1D] ${className}`}>
      <CustomPortraitSvg card={card} />
      <div className="absolute top-2.5 right-2.5 opacity-80">
        <ElementIcon type={card.primaryType} className="w-5 h-5" />
      </div>
    </div>
  );
};
