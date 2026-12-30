import { describe, expect, it } from 'vitest';
import { chooseGateIndex, gateRowCovers, pairedGateLayout } from './pick.ts';
import { applySteer, sweptOverlap } from './steer.ts';
import { clashRate, clashTick } from './clash.ts';

describe('gate picking', () => {
  const layout = pairedGateLayout();
  const gates = [
    { x: layout.leftX, width: layout.width },
    { x: layout.rightX, width: layout.width },
  ];

  it('picks exactly one gate on each side and never both', () => {
    expect(chooseGateIndex(-2.2, gates)).toBe(0);
    expect(chooseGateIndex(2.2, gates)).toBe(1);
    expect(chooseGateIndex(-0.2, gates)).toBe(0);
    expect(chooseGateIndex(0.2, gates)).toBe(1);
  });

  it('resolves the exact seam to a single gate', () => {
    const picked = chooseGateIndex(0, gates);
    expect(picked === 0 || picked === 1).toBe(true);
    expect(chooseGateIndex(0, gates)).toBe(picked);
  });

  it('returns -1 when the army misses every gate', () => {
    expect(chooseGateIndex(0, [{ x: 3.2, width: 1.2 }])).toBe(-1);
  });

  it('requires a full-road gate to cover both shoulders', () => {
    expect(gateRowCovers([{ x: 0, width: 7.6 }], -4.15, 4.15)).toBe(false);
    expect(gateRowCovers([{ x: 0, width: 8.6 }], -4.15, 4.15)).toBe(true);
    expect(gateRowCovers(gates, -4.15, 4.15)).toBe(true);
  });
});

describe('steer and sweep', () => {
  it('lets keyboard move without snapping back to center', () => {
    const next = applySteer({
      x: 0,
      dt: 0.1,
      pointerNx: 0,
      pointerActive: false,
      keyAxis: 1,
      roadHalf: 4,
    });
    expect(next).toBeGreaterThan(0.5);
  });

  it('detects fast bullets that skip past a thin target', () => {
    expect(sweptOverlap(10, 12, 11, 0.2)).toBe(true);
    expect(sweptOverlap(10, 10.1, 12, 0.2)).toBe(false);
  });
});

describe('animated clash', () => {
  it('trades gradually and never goes negative', () => {
    const first = clashTick(10, 4, clashRate(10, 4), 0.05);
    expect(first.army).toBe(10);
    expect(first.enemies).toBe(4);
    expect(first.carry).toBeGreaterThan(0);
    let army = 10;
    let enemies = 4;
    let carry = 0;
    for (let i = 0; i < 80; i += 1) {
      const tick = clashTick(army, enemies, 20, 0.1, carry);
      army = tick.army;
      enemies = tick.enemies;
      carry = tick.carry;
      expect(army).toBeGreaterThanOrEqual(0);
      expect(enemies).toBeGreaterThanOrEqual(0);
      if (tick.done) break;
    }
    expect(army).toBe(6);
    expect(enemies).toBe(0);
  });

  it('does not delete a unit on every simulation substep', () => {
    let army = 12;
    let enemies = 8;
    let carry = 0;
    for (let i = 0; i < 10; i += 1) {
      const tick = clashTick(army, enemies, clashRate(12, 8), 1 / 60, carry);
      army = tick.army;
      enemies = tick.enemies;
      carry = tick.carry;
    }
    expect(army).toBe(12);
    expect(enemies).toBe(8);
  });
});
