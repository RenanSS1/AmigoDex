export const BATTLE_TUTORIAL_STORAGE_KEY = 'amigodex_battle_tutorial_seen';

export function hasSeenBattleTutorial(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(BATTLE_TUTORIAL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markBattleTutorialSeen(
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  if (!storage) return;
  try {
    storage.setItem(BATTLE_TUTORIAL_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota or restricted context errors
  }
}
