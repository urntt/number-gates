import { grantMilestoneCharacters } from './shop.ts';
import type { GameSettings, QualityId, SaveData } from './types.ts';

export const SAVE_KEY = 'number-gates-save-v2';
export const LEGACY_SAVE_KEY = 'number-gates-save-v1';

export function defaultSettings(): GameSettings {
  return { sfx: true, music: true, vibration: true, quality: 'high' };
}

export function defaultSave(): SaveData {
  return {
    coins: 0,
    unlockedLevel: 1,
    stars: {},
    upgrades: { startCount: 0, damage: 0, fireRate: 0 },
    characters: ['recruit'],
    selectedCharacter: 'recruit',
    endlessBest: 0,
    muted: false,
    settings: defaultSettings(),
    tutorialDone: false,
  };
}

function asQuality(value: unknown): QualityId {
  return value === 'low' || value === 'medium' || value === 'high' ? value : 'high';
}

export function parseSave(raw: string | null): SaveData {
  const base = defaultSave();
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<SaveData> & { muted?: boolean };
    const settings: GameSettings = {
      sfx: data.settings?.sfx ?? (data.muted ? false : true),
      music: data.settings?.music ?? (data.muted ? false : true),
      vibration: data.settings?.vibration ?? true,
      quality: asQuality(data.settings?.quality),
    };
    return {
      coins: Math.max(0, Math.floor(Number(data.coins) || 0)),
      unlockedLevel: Math.max(1, Math.floor(Number(data.unlockedLevel) || 1)),
      stars: data.stars && typeof data.stars === 'object' ? data.stars : {},
      upgrades: {
        startCount: Math.max(0, Math.floor(Number(data.upgrades?.startCount) || 0)),
        damage: Math.max(0, Math.floor(Number(data.upgrades?.damage) || 0)),
        fireRate: Math.max(0, Math.floor(Number(data.upgrades?.fireRate) || 0)),
      },
      characters: Array.isArray(data.characters) && data.characters.length > 0 ? data.characters : ['recruit'],
      selectedCharacter: typeof data.selectedCharacter === 'string' ? data.selectedCharacter : 'recruit',
      endlessBest: Math.max(0, Math.floor(Number(data.endlessBest) || 0)),
      muted: !settings.sfx && !settings.music,
      settings,
      tutorialDone: Boolean(data.tutorialDone),
    };
  } catch {
    return base;
  }
}

export function loadSave(
  storage: Pick<Storage, 'getItem'> | null = globalThis.localStorage,
): SaveData {
  try {
    const current = storage?.getItem(SAVE_KEY);
    if (current) return grantMilestoneCharacters(parseSave(current));
    const legacy = storage?.getItem(LEGACY_SAVE_KEY) ?? null;
    return grantMilestoneCharacters(parseSave(legacy));
  } catch {
    return defaultSave();
  }
}

export function writeSave(save: SaveData, storage: Pick<Storage, 'setItem'> | null = globalThis.localStorage): void {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private mode / quota — keep playing without persistence.
  }
}

export function recordCampaignWin(save: SaveData, levelId: number, stars: number, coins: number, maxLevel: number): SaveData {
  const prev = save.stars[String(levelId)] ?? 0;
  return {
    ...save,
    coins: save.coins + Math.max(0, coins),
    unlockedLevel: Math.min(maxLevel, Math.max(save.unlockedLevel, levelId + 1)),
    stars: { ...save.stars, [String(levelId)]: Math.max(prev, stars) },
  };
}

export function recordEndlessRun(save: SaveData, score: number, coins: number): SaveData {
  return {
    ...save,
    coins: save.coins + Math.max(0, coins),
    endlessBest: Math.max(save.endlessBest, Math.max(0, Math.floor(score))),
  };
}

export function withSettings(save: SaveData, patch: Partial<GameSettings>): SaveData {
  const settings = { ...save.settings, ...patch };
  return { ...save, settings, muted: !settings.sfx && !settings.music };
}
