import React from 'react';

export type ArenaPlateShape = 'sm' | 'md' | 'leftWing' | 'rightDock' | 'leftDock';
export type ArenaPlateTone = 'default' | 'subtle' | 'gold' | 'rose' | 'emerald' | 'cyan';
export type ArenaPlateSurface = 'default' | 'deep' | 'gold' | 'rose' | 'emerald' | 'cyan';

const SHAPE_CLASS: Record<ArenaPlateShape, string> = {
  sm: 'arena-clip-chamfer-sm',
  md: 'arena-clip-chamfer-md',
  leftWing: 'arena-clip-left-wing',
  rightDock: 'arena-clip-right-dock',
  leftDock: 'arena-clip-left-dock',
};

const FRAME_TONE_CLASS: Record<ArenaPlateTone, string> = {
  default: 'arena-plate-frame',
  subtle: 'arena-plate-frame-subtle',
  gold: 'arena-plate-frame-gold',
  rose: 'arena-plate-frame-rose',
  emerald: 'arena-plate-frame-emerald',
  cyan: 'arena-plate-frame-cyan',
};

const SURFACE_CLASS: Record<ArenaPlateSurface, string> = {
  default: 'arena-plate-surface',
  deep: 'arena-plate-surface-deep',
  gold: 'arena-plate-surface-gold',
  rose: 'arena-plate-surface-rose',
  emerald: 'arena-plate-surface-emerald',
  cyan: 'arena-plate-surface-cyan',
};

interface ArenaChamferPlateProps {
  shape?: ArenaPlateShape;
  tone?: ArenaPlateTone;
  surface?: ArenaPlateSurface;
  shadow?: boolean;
  className?: string;
  frameClassName?: string;
  innerClassName?: string;
  testId?: string;
  title?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Moldura metálica chanfrada reutilizável (clip-path angular + filete dourado/cobre
 * no wrapper + miolo azul-marinho profundo translúcido).
 */
export const ArenaChamferPlate: React.FC<ArenaChamferPlateProps> = ({
  shape = 'md',
  tone = 'default',
  surface = 'default',
  shadow = true,
  className = '',
  frameClassName = '',
  innerClassName = '',
  testId,
  title,
  ariaLabel,
  children,
}) => {
  const clipClass = SHAPE_CLASS[shape];
  const frameToneClass = FRAME_TONE_CLASS[tone];
  const surfaceClass = SURFACE_CLASS[surface];

  return (
    <div
      data-testid={testId}
      title={title}
      aria-label={ariaLabel}
      className={`${shadow ? 'arena-plate-shadow' : ''} ${className}`}
    >
      <div className={`${clipClass} ${frameToneClass} flex w-full h-full ${frameClassName}`}>
        <div
          className={`${clipClass} ${surfaceClass} relative w-full h-full ${innerClassName}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

interface ArenaHorizontalFilletProps {
  className?: string;
  showCenterDiamond?: boolean;
}

/**
 * Filete metálico horizontal dourado/cobre para unir visualmente placas laterais do HUD.
 */
export const ArenaHorizontalFillet: React.FC<ArenaHorizontalFilletProps> = ({
  className = '',
  showCenterDiamond = true,
}) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none flex items-center ${className}`}
  >
    <span className="block flex-1 h-[1.5px] arena-metallic-rail" />
    {showCenterDiamond && (
      <svg
        width="10"
        height="8"
        viewBox="0 0 10 8"
        className="shrink-0 -mx-0.5"
        aria-hidden="true"
      >
        <polygon
          points="5,0.5 9.5,4 5,7.5 0.5,4"
          fill="#0C142B"
          stroke="#E5C16C"
          strokeWidth="1"
        />
        <polygon points="5,2.2 6.8,4 5,5.8 3.2,4" fill="#F6E2A5" />
      </svg>
    )}
    <span className="block flex-1 h-[1.5px] arena-metallic-rail" />
  </div>
);

/**
 * Trilho metálico horizontal da faixa central com acabamento dourado/cobre
 * e detalhes geométricos chanfrados nas extremidades e no centro.
 */
export const ArenaCenterRail: React.FC<{ isPlayerTurn: boolean }> = ({ isPlayerTurn }) => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center z-0"
  >
    {/* Ponteira geométrica esquerda */}
    <svg
      width="10"
      height="12"
      viewBox="0 0 10 12"
      className="shrink-0"
      aria-hidden="true"
    >
      <polygon
        points="0.5,6 5,1.5 9.5,4.2 9.5,7.8 5,10.5"
        fill="#0D1631"
        stroke={isPlayerTurn ? '#E5C16C' : '#C4833A'}
        strokeWidth="1"
      />
      <polygon points="3.5,6 5.5,4.2 7.2,6 5.5,7.8" fill="#F6E2A5" />
    </svg>

    {/* Barra metálica horizontal fina (trilho duplo com núcleo azul-marinho) */}
    <div className="relative flex-1 h-[6px] -mx-[1px] arena-center-track flex items-center justify-center">
      {/* Brilho central suave */}
      <span
        className={`block w-24 h-[1px] ${
          isPlayerTurn
            ? 'bg-gradient-to-r from-transparent via-[#F6E2A5]/70 to-transparent'
            : 'bg-gradient-to-r from-transparent via-[#C4833A]/55 to-transparent'
        }`}
      />
      {/* Emblema geométrico no centro do trilho */}
      <svg
        width="16"
        height="10"
        viewBox="0 0 16 10"
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        aria-hidden="true"
      >
        <polygon
          points="8,0.6 15,5 8,9.4 1,5"
          fill="#0B132B"
          stroke={isPlayerTurn ? '#F6E2A5' : '#C89B3C'}
          strokeWidth="1"
        />
        <polygon
          points="8,2.6 11.2,5 8,7.4 4.8,5"
          fill={isPlayerTurn ? '#E5C16C' : '#9A6326'}
        />
      </svg>
    </div>

    {/* Ponteira geométrica direita */}
    <svg
      width="10"
      height="12"
      viewBox="0 0 10 12"
      className="shrink-0"
      aria-hidden="true"
    >
      <polygon
        points="9.5,6 5,1.5 0.5,4.2 0.5,7.8 5,10.5"
        fill="#0D1631"
        stroke={isPlayerTurn ? '#E5C16C' : '#C4833A'}
        strokeWidth="1"
      />
      <polygon points="6.5,6 4.5,4.2 2.8,6 4.5,7.8" fill="#F6E2A5" />
    </svg>
  </div>
);

/**
 * Cantoneiras geométricas sutis para delimitar visualmente o campo inimigo e aliado.
 */
export const ArenaFieldCorners: React.FC<{
  accent?: 'subtle' | 'gold' | 'cyan';
}> = ({ accent = 'subtle' }) => {
  const stroke =
    accent === 'gold'
      ? '#F6E2A5'
      : accent === 'cyan'
      ? '#7DD3FC'
      : '#C89B3C';
  const opacity = accent === 'subtle' ? 'opacity-45' : 'opacity-95';

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 z-0 ${opacity}`}>
      {/* Top-Left */}
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute top-[2px] left-[2px]"
      >
        <path d="M1 8.5V3.5L3.5 1H8.5" stroke={stroke} strokeWidth="1.2" />
      </svg>
      {/* Top-Right */}
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute top-[2px] right-[2px]"
      >
        <path d="M3.5 1H8.5L11 3.5V8.5" stroke={stroke} strokeWidth="1.2" />
      </svg>
      {/* Bottom-Left */}
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute bottom-[2px] left-[2px]"
      >
        <path d="M1 3.5V8.5L3.5 11H8.5" stroke={stroke} strokeWidth="1.2" />
      </svg>
      {/* Bottom-Right */}
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute bottom-[2px] right-[2px]"
      >
        <path d="M3.5 11H8.5L11 8.5V3.5" stroke={stroke} strokeWidth="1.2" />
      </svg>
    </div>
  );
};
