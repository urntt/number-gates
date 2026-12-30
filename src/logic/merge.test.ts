import { describe, expect, it } from 'vitest';
import { applyPowerDamage, composePower, decomposePower, enemyDisplayCount, enemyShowsElite, visualComposition } from './merge.ts';

describe('soldier merge and breakdown', () => {
  it('merges 10 basic into 1 heavy and preserves power', () => {
    expect(decomposePower(10)).toEqual({ giant: 0, mech: 0, heavy: 1, basic: 0, power: 10 });
    expect(decomposePower(23)).toEqual({ giant: 0, mech: 0, heavy: 2, basic: 3, power: 23 });
    expect(decomposePower(100)).toEqual({ giant: 0, mech: 1, heavy: 0, basic: 0, power: 100 });
    expect(decomposePower(1000)).toEqual({ giant: 1, mech: 0, heavy: 0, basic: 0, power: 1000 });
    expect(composePower(decomposePower(1234))).toBe(1234);
  });

  it('breaks tiers down when damage reduces power', () => {
    expect(applyPowerDamage(10, 1)).toBe(9);
    expect(decomposePower(9)).toEqual({ giant: 0, mech: 0, heavy: 0, basic: 9, power: 9 });
    expect(applyPowerDamage(100, 1)).toBe(99);
    expect(decomposePower(99)).toEqual({ giant: 0, mech: 0, heavy: 9, basic: 9, power: 99 });
    expect(applyPowerDamage(5, 99)).toBe(0);
  });

  it('caps visual units so the screen never floods', () => {
    const units = visualComposition(9999, 8);
    expect(units.length).toBeLessThanOrEqual(32);
    expect(units.some((u) => u.tier === 'giant')).toBe(true);
    expect(visualComposition(0)).toEqual([]);
    expect(visualComposition(1)[0]?.tier).toBe('basic');
  });

  it('draws only the units produced by the merge rule, within the display cap', () => {
    const tiers = (power: number) => {
      const units = visualComposition(power);
      return {
        giant: units.filter((unit) => unit.tier === 'giant').length,
        mech: units.filter((unit) => unit.tier === 'mech').length,
        heavy: units.filter((unit) => unit.tier === 'heavy').length,
        basic: units.filter((unit) => unit.tier === 'basic').length,
      };
    };
    expect(tiers(9)).toEqual({ giant: 0, mech: 0, heavy: 0, basic: 9 });
    expect(tiers(10)).toEqual({ giant: 0, mech: 0, heavy: 1, basic: 0 });
    expect(tiers(154)).toEqual({ giant: 0, mech: 1, heavy: 5, basic: 4 });
    expect(tiers(1200)).toEqual({ giant: 1, mech: 2, heavy: 0, basic: 0 });
    expect(tiers(15000)).toEqual({ giant: 4, mech: 0, heavy: 0, basic: 0 });
  });

  it('renders one enemy body per unit until the display cap', () => {
    expect(enemyDisplayCount(0)).toBe(0);
    expect(enemyDisplayCount(1)).toBe(1);
    expect(enemyDisplayCount(5)).toBe(5);
    expect(enemyDisplayCount(16)).toBe(16);
    expect(enemyDisplayCount(17)).toBe(16);
    expect(enemyDisplayCount(220)).toBe(16);
    expect(enemyShowsElite(16)).toBe(false);
    expect(enemyShowsElite(17)).toBe(true);
    expect(enemyShowsElite(210)).toBe(true);
  });
});
