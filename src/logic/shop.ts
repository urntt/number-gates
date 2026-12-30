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
  unlock: 'default' | 'shop' | 'rescue' | 'stars' | 'endless';
  unlockValue: number;
  startBonus: number;
  damageBonus: number;
  fireRateBonus: number;
  coinBonus: number;
  shield: number;
  crateBonus: number;
  blurb: string;
  effect: string;
  unlockHint: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'recruit',
    name: '新兵',
    cost: 0,
    unlock: 'default',
    unlockValue: 0,
    startBonus: 0,
    damageBonus: 0,
    fireRateBonus: 0,
    coinBonus: 0,
    shield: 0,
    crateBonus: 0,
    blurb: '最初的一名士兵。',
    effect: '无额外效果',
    unlockHint: '初始角色',
  },
  {
    id: 'ranger',
    name: '游骑兵',
    cost: 180,
    unlock: 'shop',
    unlockValue: 180,
    startBonus: 2,
    damageBonus: 0.18,
    fireRateBonus: 0,
    coinBonus: 0,
    shield: 0,
    crateBonus: 0,
    blurb: '更高的单发伤害。',
    effect: '开局兵力 +2，伤害 +18%',
    unlockHint: '180 金币',
  },
  {
    id: 'gunner',
    name: '机枪手',
    cost: 220,
    unlock: 'shop',
    unlockValue: 220,
    startBonus: 0,
    damageBonus: 0,
    fireRateBonus: 0.22,
    coinBonus: 0,
    shield: 0,
    crateBonus: 0,
    blurb: '更快的射击节奏。',
    effect: '射速光环 +22%',
    unlockHint: '220 金币',
  },
  {
    id: 'captain',
    name: '黄金队长',
    cost: 0,
    unlock: 'rescue',
    unlockValue: 6,
    startBonus: 4,
    damageBonus: 0.08,
    fireRateBonus: 0,
    coinBonus: 0.25,
    shield: 1,
    crateBonus: 0,
    blurb: '在关卡中救出的金色人形。',
    effect: '开局 +4，首次受伤免疫，金币 +25%',
    unlockHint: '第 6 关救援',
  },
  {
    id: 'medic',
    name: '战地医护',
    cost: 0,
    unlock: 'stars',
    unlockValue: 12,
    startBonus: 1,
    damageBonus: 0,
    fireRateBonus: 0,
    coinBonus: 0,
    shield: 1,
    crateBonus: 0,
    blurb: '稳住阵线的白衣英雄。',
    effect: '开局 +1，首次受伤免疫',
    unlockHint: '累计 12 星',
  },
  {
    id: 'scout',
    name: '雪原侦察',
    cost: 0,
    unlock: 'endless',
    unlockValue: 600,
    startBonus: 3,
    damageBonus: 0,
    fireRateBonus: 0.12,
    coinBonus: 0,
    shield: 0,
    crateBonus: 0,
    blurb: '跑得快，也看得远。',
    effect: '开局 +3，射速 +12%',
    unlockHint: '无尽最高 600',
  },
  {
    id: 'sapper',
    name: '拆箱工兵',
    cost: 0,
    unlock: 'rescue',
    unlockValue: 9,
    startBonus: 0,
    damageBonus: 0.06,
    fireRateBonus: 0,
    coinBonus: 0.1,
    shield: 0,
    crateBonus: 0.45,
    blurb: '专门对付数字箱。',
    effect: '拆箱 +45%，伤害 +6%，金币 +10%',
    unlockHint: '第 9 关救援',
  },
  {
    id: 'ace',
    name: '王牌射手',
    cost: 0,
    unlock: 'stars',
    unlockValue: 24,
    startBonus: 2,
    damageBonus: 0.15,
    fireRateBonus: 0.08,
    coinBonus: 0,
    shield: 0,
    crateBonus: 0,
    blurb: '后期关卡的火力核心。',
    effect: '开局 +2，伤害 +15%，射速 +8%',
    unlockHint: '累计 24 星',
  },
];

export function starTotal(save: SaveData): number {
  return Object.values(save.stars).reduce((sum, value) => sum + Math.max(0, value), 0);
}

export function grantMilestoneCharacters(save: SaveData): SaveData {
  let next = save;
  const stars = starTotal(save);
  for (const character of CHARACTERS) {
    if (character.unlock === 'stars' && stars >= character.unlockValue) next = unlockCharacter(next, character.id);
    if (character.unlock === 'endless' && save.endlessBest >= character.unlockValue) next = unlockCharacter(next, character.id);
  }
  return next;
}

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
