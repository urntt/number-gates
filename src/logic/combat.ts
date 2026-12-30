import { clampCount } from './gates.ts';
import type { ArmyStats, WeaponId } from './types.ts';

export interface ClashResult {
  army: number;
  enemies: number;
  armyLost: number;
  enemiesLost: number;
}

/** Crowd collision trades units 1:1. Counts never go negative. */
export function resolveCrowdClash(army: number, enemies: number): ClashResult {
  const a = clampCount(army);
  const e = clampCount(enemies);
  const traded = Math.min(a, e);
  return {
    army: a - traded,
    enemies: e - traded,
    armyLost: traded,
    enemiesLost: traded,
  };
}

export function applyArmyDamage(army: number, damage: number): number {
  return clampCount(clampCount(army) - Math.max(0, damage));
}

export function weaponShotCount(weapon: WeaponId): number {
  switch (weapon) {
    case 'spread':
      return 3;
    case 'mg':
      return 2;
    case 'pierce':
      return 1;
    case 'blast':
      return 1;
    default:
      return 1;
  }
}

export function weaponFireMultiplier(weapon: WeaponId): number {
  switch (weapon) {
    case 'spread':
      return 1.05;
    case 'mg':
      return 1.55;
    case 'pierce':
      return 1.1;
    case 'blast':
      return 0.9;
    default:
      return 1;
  }
}

export function weaponDamageMultiplier(weapon: WeaponId): number {
  switch (weapon) {
    case 'spread':
      return 1.05;
    case 'mg':
      return 1.2;
    case 'pierce':
      return 1.45;
    case 'blast':
      return 1.8;
    default:
      return 1;
  }
}

export function volleySize(count: number): number {
  const n = clampCount(count);
  if (n <= 0) return 0;
  return Math.min(10, Math.max(1, 1 + Math.floor(Math.log2(n + 1))));
}

export function shotDamage(stats: ArmyStats): number {
  const shots = Math.max(1, volleySize(stats.count) * weaponShotCount(stats.weapon));
  const total = Math.max(0, stats.damage) * clampCount(stats.count) * weaponDamageMultiplier(stats.weapon);
  return total / shots;
}

export function armyDps(stats: ArmyStats): number {
  return Math.max(0, stats.damage) * clampCount(stats.count) * Math.max(0, stats.fireRate) * weaponDamageMultiplier(stats.weapon) * weaponFireMultiplier(stats.weapon);
}

export function crateHitsToBreak(hp: number, stats: ArmyStats): number {
  const dmg = Math.max(0.01, shotDamage(stats) * volleySize(stats.count) * weaponShotCount(stats.weapon));
  return Math.ceil(Math.max(0, hp) / dmg);
}

export function resolveBossHit(bossHp: number, damage: number): number {
  return Math.max(0, bossHp - Math.max(0, damage));
}

/** Castle volleys chip the army. Damage grows slowly so a longer HP bar does not one-shot a healthy crowd. */
export function bossStrikeDamage(maxHp: number): number {
  return Math.max(2, Math.round(3 + Math.sqrt(Math.max(1, maxHp)) * 0.12));
}
