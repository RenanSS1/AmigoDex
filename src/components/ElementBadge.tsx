import React from 'react';
import { ELEMENT_META } from '../game/elements';
import type { ElementType } from '../game/types';

export const ElementIcon: React.FC<{ type: ElementType; className?: string }> = ({
  type,
  className = 'w-3.5 h-3.5',
}) => {
  const color = ELEMENT_META[type].accentHex;
  switch (type) {
    case 'tanque':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L20 6V12C20 16.8 16.5 20.2 12 21.5C7.5 20.2 4 16.8 4 12V6L12 3Z"
            fill={color}
            fillOpacity="0.26"
            stroke={color}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M12 7.5V16.5M8.5 11.5H15.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'fisico':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14.5 3.5L20.5 3.5L20.5 9.5L11 19L5 13L14.5 3.5Z"
            fill={color}
            fillOpacity="0.26"
            stroke={color}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M5 13L3.5 14.5L9.5 20.5L11 19M4.5 19.5L7.5 16.5"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'suporte':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M9.5 4H14.5V9.5H20V14.5H14.5V20H9.5V14.5H4V9.5H9.5V4Z"
            fill={color}
            fillOpacity="0.26"
            stroke={color}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'magia':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"
            fill={color}
            fillOpacity="0.3"
            stroke={color}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.2" fill={color} />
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
      title={`${meta.label} — ${meta.synergyShort}`}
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
