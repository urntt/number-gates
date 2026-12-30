import { clampCount } from './gates.ts';

export interface ClashTick {
  army: number;
  enemies: number;
  armyLost: number;
  enemiesLost: number;
  carry: number;
  done: boolean;
}

/** Trade units gradually so a clash can be animated instead of deleted in one frame. */
export function clashTick(army: number, enemies: number, rate: number, dt: number, carry = 0): ClashTick {
  const a = clampCount(army);
  const e = clampCount(enemies);
  if (a <= 0 || e <= 0) {
    return { army: a, enemies: e, armyLost: 0, enemiesLost: 0, carry: 0, done: true };
  }
  const total = Math.max(0, carry) + Math.max(0, rate) * Math.max(0, dt);
  const step = Math.floor(total + 1e-6);
  const nextCarry = total - step;
  if (step <= 0) {
    return { army: a, enemies: e, armyLost: 0, enemiesLost: 0, carry: nextCarry, done: false };
  }
  const traded = Math.min(a, e, step);
  const nextArmy = a - traded;
  const nextEnemies = e - traded;
  return {
    army: nextArmy,
    enemies: nextEnemies,
    armyLost: traded,
    enemiesLost: traded,
    carry: nextArmy <= 0 || nextEnemies <= 0 ? 0 : nextCarry,
    done: nextArmy <= 0 || nextEnemies <= 0,
  };
}

/** Units traded per second. Slow enough that both crowds stay on screen. */
export function clashRate(army: number, enemies: number): number {
  return 2.1 + Math.min(4.2, Math.sqrt(Math.max(1, army) * Math.max(1, enemies)) * 0.16);
}
