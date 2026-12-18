export interface CarouselPackTheme {
  id: string;
  label: string;
  accentHex: string;
  glowRgba: string;
}

export const CAROUSEL_PACK_THEMES: CarouselPackTheme[] = [
  {
    id: 'quantum',
    label: 'Selo Quântico #01',
    accentHex: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.35)',
  },
  {
    id: 'piltover',
    label: 'Selo Piltover #02',
    accentHex: '#F6E2A5',
    glowRgba: 'rgba(246, 226, 165, 0.35)',
  },
  {
    id: 'zaun',
    label: 'Selo Químico #03',
    accentHex: '#34D399',
    glowRgba: 'rgba(52, 211, 153, 0.32)',
  },
  {
    id: 'arcano',
    label: 'Selo Arcano #04',
    accentHex: '#C084FC',
    glowRgba: 'rgba(192, 132, 252, 0.35)',
  },
  {
    id: 'evosolar',
    label: 'Selo Evosolar #05',
    accentHex: '#FB923C',
    glowRgba: 'rgba(251, 146, 60, 0.35)',
  },
];

export const TEAR_SNAP_BACK_THRESHOLD = 0.65;
export const TEAR_COMPLETE_THRESHOLD = 0.75;

export function wrapCarouselIndex(index: number, count: number = CAROUSEL_PACK_THEMES.length): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

/**
 * Signed circular distance in [-floor(count/2), +floor(count/2)]
 * so 5 carousel packs arrange symmetrically around the centered pack.
 */
export function getCarouselSignedOffset(
  itemIndex: number,
  activeIndex: number,
  count: number = CAROUSEL_PACK_THEMES.length
): number {
  if (count <= 0) return 0;
  let diff = wrapCarouselIndex(itemIndex, count) - wrapCarouselIndex(activeIndex, count);
  const half = count / 2;
  if (diff > half) diff -= count;
  if (diff < -half) diff += count;
  return diff;
}

export function clampTearProgress(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(1, raw));
}

export function evaluateTearRelease(progress01: number): 'complete' | 'snap_back' {
  return clampTearProgress(progress01) >= TEAR_COMPLETE_THRESHOLD ? 'complete' : 'snap_back';
}
