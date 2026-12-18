import { ELEMENT_LIST } from './elements';
import type { ElementType, Rarity } from './types';

export type OwnershipFilter = 'all' | 'owned' | 'missing';

export interface AlbumFilterPreferences {
  search: string;
  typeFilter: 'all' | ElementType;
  rarityFilter: 'all' | Rarity;
  ownershipFilter: OwnershipFilter;
  gridCols: 2 | 3;
}

export const ALBUM_PREFS_STORAGE_KEY = 'amigodex_album_filters_v1';

export const DEFAULT_ALBUM_PREFS: AlbumFilterPreferences = {
  search: '',
  typeFilter: 'all',
  rarityFilter: 'all',
  ownershipFilter: 'all',
  gridCols: 2,
};

const VALID_RARITIES: ReadonlySet<string> = new Set([
  'comum',
  'incomum',
  'rara',
  'epica',
  'mitica',
]);

const VALID_TYPES: ReadonlySet<string> = new Set(ELEMENT_LIST);
const VALID_OWNERSHIP: ReadonlySet<string> = new Set(['all', 'owned', 'missing']);

export function sanitizeAlbumPreferences(raw: unknown): AlbumFilterPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ALBUM_PREFS };
  }
  const obj = raw as Record<string, unknown>;

  const search = typeof obj.search === 'string' ? obj.search : '';
  const typeFilter =
    obj.typeFilter === 'all' || (typeof obj.typeFilter === 'string' && VALID_TYPES.has(obj.typeFilter))
      ? (obj.typeFilter as 'all' | ElementType)
      : 'all';
  const rarityFilter =
    obj.rarityFilter === 'all' ||
    (typeof obj.rarityFilter === 'string' && VALID_RARITIES.has(obj.rarityFilter))
      ? (obj.rarityFilter as 'all' | Rarity)
      : 'all';
  const ownershipFilter =
    typeof obj.ownershipFilter === 'string' && VALID_OWNERSHIP.has(obj.ownershipFilter)
      ? (obj.ownershipFilter as OwnershipFilter)
      : 'all';
  const gridCols = obj.gridCols === 3 ? 3 : 2;

  return {
    search,
    typeFilter,
    rarityFilter,
    ownershipFilter,
    gridCols,
  };
}

export function loadAlbumPreferences(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): AlbumFilterPreferences {
  if (!storage) return { ...DEFAULT_ALBUM_PREFS };
  try {
    const raw = storage.getItem(ALBUM_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ALBUM_PREFS };
    return sanitizeAlbumPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_ALBUM_PREFS };
  }
}

export function saveAlbumPreferences(
  prefs: AlbumFilterPreferences,
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  try {
    storage.setItem(ALBUM_PREFS_STORAGE_KEY, JSON.stringify(sanitizeAlbumPreferences(prefs)));
  } catch {
    // Ignore storage quota warnings
  }
}
