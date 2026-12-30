import { describe, expect, it } from 'vitest';
import { collectGateRows, GATE_ROW_GAP, getLevel, LANE_GATE_WIDTH, LEVELS, levelLength, parseLevel, ROAD_HALF } from './levels.ts';
import { compareAddVsMul } from './gates.ts';
import { gateRowCovers } from './pick.ts';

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

  it('lets a single main-road gate catch the army at either road edge', () => {
    for (const level of LEVELS) {
      for (const event of level.events) {
        if (event.kind !== 'gateRow' || event.gates.length !== 1) continue;
        const gate = event.gates[0]!;
        if (Math.abs(gate.x) > 0.2) continue;
        expect(gateRowCovers(event.gates, -ROAD_HALF, ROAD_HALF)).toBe(true);
      }
    }
  });

  it('raises late-campaign boss HP so a snowball army still has a fight', () => {
    const hp = (id: number) => {
      const boss = getLevel(id)!.events.find((event) => event.kind === 'boss');
      return boss && boss.kind === 'boss' ? boss.hp : 0;
    };
    expect(hp(12)).toBeGreaterThan(hp(8));
    expect(hp(8)).toBeGreaterThan(hp(4));
    expect(hp(10)).toBeGreaterThan(18000);
  });

  it('gives level 2 an early attack choice and a later attack gate', () => {
    const rows = collectGateRows(getLevel(2)!.events);
    const early = rows.find((row) => row.z < 70 && row.gates.some((gate) => gate.gate.op === 'atk') && row.gates.some((gate) => gate.gate.op === 'add'));
    expect(early).toBeTruthy();
    const later = rows.filter((row) => row.z > 100 && row.gates.some((gate) => gate.gate.op === 'atk'));
    expect(later.length).toBeGreaterThan(0);
  });

  it('keeps risk-lane multipliers rewarding without exploding the late army', () => {
    const muls: number[] = [];
    for (const level of LEVELS) {
      for (const row of collectGateRows(level.events)) {
        for (const gate of row.gates) {
          if (gate.gate.op === 'mul') muls.push(gate.gate.value);
        }
      }
    }
    expect(Math.max(...muls)).toBeLessThanOrEqual(4);
  });

  it('keeps every fork-lane gate inside its lane', () => {
    for (const level of LEVELS) {
      for (const event of level.events) {
        if (event.kind !== 'fork') continue;
        for (const lane of event.lanes) {
          for (const row of collectGateRows(lane.events)) {
            for (const gate of row.gates) {
              expect(gate.x - gate.width / 2).toBeGreaterThanOrEqual(lane.x - lane.width / 2 - 0.06);
              expect(gate.x + gate.width / 2).toBeLessThanOrEqual(lane.x + lane.width / 2 + 0.06);
            }
            expect(gateRowCovers(row.gates, lane.x - lane.width / 2, lane.x + lane.width / 2)).toBe(true);
          }
        }
      }
    }
    expect(LANE_GATE_WIDTH).toBeGreaterThan(2.3);
  });

  it('spaces gate rows so only about two decisions read at once', () => {
    for (const level of LEVELS) {
      const zs = [...new Set(collectGateRows(level.events).map((row) => row.z))].sort((a, b) => a - b);
      for (let i = 1; i < zs.length; i += 1) {
        expect(zs[i]! - zs[i - 1]!).toBeGreaterThanOrEqual(GATE_ROW_GAP);
      }
    }
  });

  it('puts most shootable gates beside an alternative choice', () => {
    let shootRows = 0;
    let paired = 0;
    for (const level of LEVELS) {
      for (const row of collectGateRows(level.events)) {
        if (!row.gates.some((gate) => gate.gate.shootable)) continue;
        shootRows += 1;
        if (row.gates.length > 1) paired += 1;
      }
    }
    expect(shootRows).toBeGreaterThan(3);
    expect(paired).toBeGreaterThan(shootRows / 2);
    const level3 = collectGateRows(getLevel(3)!.events).find((row) => row.gates.some((gate) => gate.gate.shootable));
    expect(level3?.gates).toHaveLength(1);
  });

  it('parses valid level objects and rejects broken ones', () => {
    const parsed = parseLevel(LEVELS[0]);
    expect(parsed.id).toBe(1);
    expect(() => parseLevel(null)).toThrow();
    expect(() => parseLevel({ id: 1, events: [] })).toThrow();
  });
});
