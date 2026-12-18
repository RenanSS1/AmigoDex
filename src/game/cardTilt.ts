export interface CardTiltState {
  rx: number;
  ry: number;
  mx: number;
  my: number;
  active: boolean;
}

export const NEUTRAL_CARD_TILT: CardTiltState = {
  rx: 0,
  ry: 0,
  mx: 50,
  my: 50,
  active: false,
};

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes clamped 3D tilt rotation (-18deg to +18deg) and specular glare
 * percentages (0-100) from pointer coordinates relative to a card bounding box.
 */
export function computeCardTilt(
  clientX: number,
  clientY: number,
  rect: RectLike,
  maxDeg = 18
): CardTiltState {
  if (rect.width <= 0 || rect.height <= 0) {
    return NEUTRAL_CARD_TILT;
  }

  const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

  const ry = Number(((px - 0.5) * 2 * maxDeg).toFixed(2));
  const rx = Number(((0.5 - py) * 2 * maxDeg).toFixed(2));

  return {
    rx,
    ry,
    mx: Math.round(px * 100),
    my: Math.round(py * 100),
    active: true,
  };
}
