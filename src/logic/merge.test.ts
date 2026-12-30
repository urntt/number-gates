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

  it('keeps a growing swarm and only merges once the body budget is full', () => {
    const size = (power: number) => visualComposition(power).length;
    expect(size(10)).toBe(10);
    expect(size(50)).toBeGreaterThan(size(10));
    expect(size(200)).toBeGreaterThan(size(50));
    expect(size(1200)).toBeGreaterThan(size(200));
    expect(size(15000)).toBeGreaterThan(size(1200));
    expect(size(15000)).toBeLessThanOrEqual(60);
    expect(visualComposition(10).every((unit) => unit.tier === 'basic')).toBe(true);
    expect(visualComposition(50).some((unit) => unit.tier === 'heavy')).toBe(true);
    expect(visualComposition(200).some((unit) => unit.tier === 'mech')).toBe(true);
    expect(visualComposition(1200).some((unit) => unit.tier === 'giant')).toBe(true);
    expect(visualComposition(1200).filter((unit) => unit.tier === 'basic').length).toBeGreaterThan(20);
    expect(visualComposition(15000).some((unit) => unit.tier === 'giant')).toBe(true);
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
