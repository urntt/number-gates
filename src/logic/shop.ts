import type { SaveData } from './types.ts';

export type UpgradeId = 'startCount' | 'damage' | 'fireRate';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  maxLevel: number;
  baseCost: number;
  growth: number;
  describe: (level: number) => string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'startCount',
    name: '初始兵力',
    maxLevel: 8,
    baseCost: 40,
    growth: 1.55,
    describe: (level) => `开局士兵 +${level}`,
  },
  {
    id: 'damage',
    name: '基础伤害',
    maxLevel: 8,
    baseCost: 45,
    growth: 1.5,
    describe: (level) => `伤害 +${level * 10}%`,
  },
  {
    id: 'fireRate',
    name: '基础射速',
    maxLevel: 8,
    baseCost: 45,
    growth: 1.5,
    describe: (level) => `射速 +${level * 8}%`,
  },
];

export interface CharacterDef {
  id: string;
  name: string;
  cost: number;
  unlock: 'default' | 'shop' | 'rescue';
  startBonus: number;
  damageBonus: number;
  fireRateBonus: number;
  coinBonus: number;
  shield: number;
  blurb: string;
  effect: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'recruit',
    name: '新兵',
    cost: 0,
    unlock: 'default',
    startBonus: 0,
    damageBonus: 0,
    fireRateBonus: 0,
    coinBonus: 0,
    shield: 0,
    blurb: '最初的一名士兵。',
    effect: '无额外效果',
  },
  {
    id: 'ranger',
    name: '游骑兵',
    cost: 180,
    unlock: 'shop',
    startBonus: 2,
    damageBonus: 0.18,
    fireRateBonus: 0,
    coinBonus: 0,
    shield: 0,
    blurb: '更高的单发伤害。',
    effect: '开局兵力 +2，伤害 +18%',
  },
  {
    id: 'gunner',
    name: '机枪手',
    cost: 220,
    unlock: 'shop',
    startBonus: 0,
    damageBonus: 0,
    fireRateBonus: 0.22,
    coinBonus: 0,
    shield: 0,
    blurb: '更快的射击节奏。',
    effect: '射速光环 +22%',
  },
  {
    id: 'captain',
    name: '黄金队长',
    cost: 0,
    unlock: 'rescue',
    startBonus: 4,
    damageBonus: 0.08,
    fireRateBonus: 0,
    coinBonus: 0.25,
    shield: 1,
    blurb: '在关卡中救出的金色人形。',
    effect: '开局 +4，护盾挡住第一次受伤，金币 +25%',
  },
];

export function upgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round(def.baseCost * def.growth ** currentLevel);
}

export function canBuyUpgrade(save: SaveData, id: UpgradeId): boolean {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  const level = save.upgrades[id];
  if (level >= def.maxLevel) return false;
  return save.coins >= upgradeCost(def, level);
}

export function buyUpgrade(save: SaveData, id: UpgradeId): SaveData {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def || !canBuyUpgrade(save, id)) return save;
  const cost = upgradeCost(def, save.upgrades[id]);
  return {
    ...save,
    coins: save.coins - cost,
    upgrades: { ...save.upgrades, [id]: save.upgrades[id] + 1 },
  };
}

export function canBuyCharacter(save: SaveData, id: string): boolean {
  const def = CHARACTERS.find((c) => c.id === id);
  if (!def || def.unlock !== 'shop') return false;
  if (save.characters.includes(id)) return false;
  return save.coins >= def.cost;
}

export function buyCharacter(save: SaveData, id: string): SaveData {
  if (!canBuyCharacter(save, id)) return save;
  const def = CHARACTERS.find((c) => c.id === id);
  if (!def) return save;
  return {
    ...save,
    coins: save.coins - def.cost,
    characters: [...save.characters, id],
    selectedCharacter: id,
  };
}

export function unlockCharacter(save: SaveData, id: string): SaveData {
  if (save.characters.includes(id)) return save;
  return { ...save, characters: [...save.characters, id] };
}

export function startingArmy(save: SaveData, levelStart: number): {
  count: number;
  damage: number;
  fireRate: number;
} {
  const character = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
  const count = Math.max(1, levelStart + save.upgrades.startCount + character.startBonus);
  const damage = 1 * (1 + save.upgrades.damage * 0.1) * (1 + character.damageBonus);
  const fireRate = 3.2 * (1 + save.upgrades.fireRate * 0.08) * (1 + character.fireRateBonus);
  return { count, damage, fireRate };
}
