import { describe, expect, it } from 'vitest';
import { collectGateRows, getLevel, LEVELS, levelLength, parseLevel } from './levels.ts';
import { compareAddVsMul } from './gates.ts';

describe('campaign levels', () => {
  it('ships at least 10 data-driven levels with rising length or bosses', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(10);
    expect(LEVELS.map((l) => l.id)).toEqual(LEVELS.map((_, i) => i + 1));
    for (const level of LEVELS) {
      expect(level.events.some((e) => e.kind === 'boss')).toBe(true);
      expect(level.events.some((e) => e.kind === 'finish')).toBe(true);
      expect(levelLength(level)).toBeGreaterThan(80);
    }
  });

  it('regularly presents +50 vs ×3 style math choices', () => {
    const level2 = getLevel(2);
    expect(level2).toBeTruthy();
    const rows = collectGateRows(level2!.events);
    const math = rows.find((row) => row.gates.some((g) => g.gate.op === 'add' && g.gate.value === 50));
    expect(math).toBeTruthy();
    expect(math!.gates.some((g) => g.gate.op === 'mul' && g.gate.value === 3)).toBe(true);
    expect(compareAddVsMul(10, 50, 3).winner).toBe('add');
    expect(compareAddVsMul(50, 50, 3).winner).toBe('mul');
  });

  it('includes a three-lane risk/reward fork and a shootable gate', () => {
    const level4 = getLevel(4)!;
    const fork = level4.events.find((e) => e.kind === 'fork');
    expect(fork && fork.kind === 'fork' && fork.lanes.length).toBe(3);
    const level3 = getLevel(3)!;
    const shootable = collectGateRows(level3.events).some((row) => row.gates.some((g) => g.gate.shootable));
    expect(shootable).toBe(true);
  });

  it('parses valid level objects and rejects broken ones', () => {
    const parsed = parseLevel(LEVELS[0]);
    expect(parsed.id).toBe(1);
    expect(() => parseLevel(null)).toThrow();
    expect(() => parseLevel({ id: 1, events: [] })).toThrow();
  });
});
