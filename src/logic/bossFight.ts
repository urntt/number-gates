import { armyDps, bossStrikeDamage } from './combat.ts';
import type { ArmyStats } from './types.ts';

export interface BossFightResult {
  win: boolean;
  remaining: number;
  seconds: number;
}

/** Headless castle fight using opening DPS and periodic strike damage. */
export function simulateBossFight(army: ArmyStats, bossHp: number, strikeEvery = 2): BossFightResult {
  const count = Math.max(0, Math.floor(army.count));
  const dps = armyDps({ ...army, count });
  if (count <= 0 || dps <= 0) return { win: false, remaining: 0, seconds: 0 };
  const seconds = Math.max(0, bossHp) / dps;
  const strikes = Math.max(0, Math.floor(seconds / Math.max(0.4, strikeEvery)));
  const remaining = Math.max(0, count - strikes * bossStrikeDamage(bossHp));
  return { win: remaining > 0 && bossHp > 0, remaining, seconds };
}
