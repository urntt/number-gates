import { describe, expect, it } from 'vitest';
import {
  applyCountOp,
  applyGate,
  applyShotToGate,
  compareAddVsMul,
  formatGateLabel,
  isNonNegativeGate,
  shootableProgress,
  shootableValue,
} from './gates.ts';
import type { ArmyStats, GateDef } from './types.ts';

const army = (count: number): ArmyStats => ({
  count,
  damage: 1,
  fireRate: 3,
  weapon: 'rifle',
});

describe('gate math', () => {
  it('matches the +50 vs ×3 table', () => {
    expect(compareAddVsMul(10, 50, 3)).toEqual({ addResult: 60, mulResult: 30, winner: 'add' });
    expect(compareAddVsMul(25, 50, 3)).toEqual({ addResult: 75, mulResult: 75, winner: 'tie' });
    expect(compareAddVsMul(50, 50, 3)).toEqual({ addResult: 100, mulResult: 150, winner: 'mul' });
    expect(compareAddVsMul(100, 50, 3)).toEqual({ addResult: 150, mulResult: 300, winner: 'mul' });
    expect(compareAddVsMul(1000, 50, 3)).toEqual({ addResult: 1050, mulResult: 3000, winner: 'mul' });
  });

  it('applies add, mul, sub, and div examples from 10 soldiers', () => {
    expect(applyCountOp(10, 'add', 10)).toBe(20);
    expect(applyCountOp(10, 'mul', 5)).toBe(50);
    expect(applyCountOp(10, 'sub', 5)).toBe(5);
    expect(applyCountOp(10, 'div', 2)).toBe(5);
  });

  it('floors division and never goes negative', () => {
    expect(applyCountOp(5, 'div', 2)).toBe(2);
    expect(applyCountOp(1, 'div', 2)).toBe(0);
    expect(applyCountOp(3, 'sub', 10)).toBe(0);
    expect(applyCountOp(0, 'add', -4)).toBe(0);
    expect(applyCountOp(-8, 'mul', 3)).toBe(0);
    expect(applyCountOp(9, 'div', 0)).toBe(9);
  });

  it('upgrades shootable gates as they are shot', () => {
    const gate: GateDef = {
      op: 'add',
      value: -10,
      shootable: { stages: [-10, 0, 10, 50, 100], hitsPerStage: 5 },
    };
    expect(shootableValue(gate, 0)).toBe(-10);
    expect(shootableValue(gate, 5)).toBe(0);
    expect(shootableValue(gate, 10)).toBe(10);
    expect(shootableValue(gate, 15)).toBe(50);
    expect(shootableValue(gate, 20)).toBe(100);
    expect(shootableValue(gate, 99)).toBe(100);
    expect(shootableProgress(gate, 0)).toBe(0);
    expect(shootableProgress(gate, 20)).toBe(1);

    const after = applyShotToGate(gate, 4, 1);
    expect(after.value).toBe(0);
    expect(applyGate(army(12), gate, 20).count).toBe(112);
    expect(formatGateLabel(gate, 0)).toBe('-10');
    expect(formatGateLabel(gate, 10)).toBe('+10');
    expect(formatGateLabel({ op: 'atk', value: 1.5 })).toBe('攻+1.5');
    expect(formatGateLabel({ op: 'rate', value: 0.4 })).toBe('速+0.4');
  });

  it('applies firepower gates without changing count', () => {
    const next = applyGate(army(10), { op: 'atk', value: 0.5 });
    expect(next.count).toBe(10);
    expect(next.damage).toBeCloseTo(1.5);
    const faster = applyGate(next, { op: 'rate', value: 0.4 });
    expect(faster.fireRate).toBeCloseTo(3.4);
    const armed = applyGate(faster, { op: 'weapon', value: 0, weapon: 'spread' });
    expect(armed.weapon).toBe('spread');
  });

  it('treats upgraded shootable gates as non-negative once they can flip', () => {
    expect(isNonNegativeGate({ op: 'add', value: 4 })).toBe(true);
    expect(isNonNegativeGate({ op: 'sub', value: 5 })).toBe(false);
    expect(
      isNonNegativeGate({
        op: 'add',
        value: -10,
        shootable: { stages: [-10, 0, 10], hitsPerStage: 4 },
      }),
    ).toBe(true);
  });
});
