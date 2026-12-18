import React from 'react';
import { ELEMENT_META } from '../game/elements';
import type { ElementType } from '../game/types';

export const ElementIcon: React.FC<{ type: ElementType; className?: string }> = ({
  type,
  className = 'w-3.5 h-3.5',
}) => {
  const color = ELEMENT_META[type].accentHex;
  switch (type) {
    case 'caos':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2L15.5 8.5L21 7L17 13.5L20 20L12 16.5L4 20L7 13.5L3 7L8.5 8.5L12 2Z"
            fill={color}
            fillOpacity="0.28"
            stroke={color}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'grind':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L19 7V17L12 21L5 17V7L12 3Z"
            fill={color}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="1.8"
          />
          <path d="M12 7V17M8 12H16" stroke={color} strokeWidth="1.8" strokeLinecap="square" />
        </svg>
      );
    case 'chill':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 10C6 6 9 14 12 10C15 6 18 14 21 10M3 16C6 12 9 20 12 16C15 12 18 20 21 16"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="square"
          />
        </svg>
      );
    case 'tanque':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L20 6V12C20 16.8 16.5 20.2 12 21.5C7.5 20.2 4 16.8 4 12V6L12 3Z"
            fill={color}
            fillOpacity="0.25"
            stroke={color}
            strokeWidth="1.8"
          />
        </svg>
      );
    case 'hype':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M13 2L5 14H12L11 22L19 10H12L13 2Z"
            fill={color}
            fillOpacity="0.3"
            stroke={color}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'mente':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon
            points="12,3 21,12 12,21 3,12"
            fill={color}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="2.5" fill={color} />
        </svg>
      );
    case 'sombra':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M15 4C10.5 4 7 7.6 7 12C7 16.4 10.5 20 15 20C12.5 18 11.5 15.2 11.5 12C11.5 8.8 12.5 6 15 4Z"
            fill={color}
            fillOpacity="0.32"
            stroke={color}
            strokeWidth="1.8"
          />
          <circle cx="16.5" cy="12" r="1.5" fill={color} />
        </svg>
      );
    case 'clerigo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
            fill={color}
            fillOpacity="0.32"
            stroke={color}
            strokeWidth="1.7"
          />
        </svg>
      );
  }
};

export const ElementCrest: React.FC<{
  type: ElementType;
  compact?: boolean;
}> = ({ type, compact = false }) => {
  const meta = ELEMENT_META[type];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0"
      style={{
        backgroundColor: meta.bgTint,
        border: `1px solid ${meta.borderTint}`,
        color: '#F1ECE1',
      }}
    >
      <ElementIcon type={type} className="w-3 h-3 shrink-0" />
      {!compact && <span>{meta.label}</span>}
    </span>
  );
};
