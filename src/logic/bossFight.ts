import { armyDps, bossStrikeDamage } from './combat.ts';
import type { ArmyStats } from './types.ts';

export interface BossFightResult {
  win: boolean;
  remaining: number;
  seconds: number;
}

/** Headless castle fight that spends DPS as the army shrinks under strikes. */
export function simulateBossFight(army: ArmyStats, bossHp: number, strikeEvery = 2.28): BossFightResult {
  let count = Math.max(0, Math.floor(army.count));
  let hp = Math.max(0, bossHp);
  if (count <= 0 || hp <= 0) return { win: false, remaining: 0, seconds: 0 };
  const step = 0.2;
  const every = Math.max(0.4, strikeEvery);
  let seconds = 0;
  let untilStrike = every;
  while (hp > 0 && count > 0 && seconds < 90) {
    const dps = armyDps({ ...army, count });
    if (dps <= 0) break;
    hp -= dps * step;
    seconds += step;
    untilStrike -= step;
    if (untilStrike <= 0) {
      count = Math.max(0, count - bossStrikeDamage(bossHp));
      untilStrike += every;
    }
  }
  return { win: hp <= 0 && count > 0, remaining: hp <= 0 ? count : 0, seconds };
}
