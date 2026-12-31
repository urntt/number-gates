import { describe, expect, it } from 'vitest';
import { collectGateRows, getLevel } from './levels.ts';
import { simulateLateLevel } from './lateSim.ts';

const LATE = [8, 10, 11, 12];

describe('late campaign multiply tax', () => {
  it('keeps a roadside crowd on the multiply side of late paired gates', () => {
    for (const id of LATE) {
      const level = getLevel(id)!;
      const rows = collectGateRows(level.events);
      const mulRow = rows.find((row) => row.gates.some((gate) => gate.gate.op === 'mul') && row.gates.some((gate) => gate.gate.op === 'add'));
      expect(mulRow, `level ${id} needs an add vs mul choice`).toBeTruthy();
      const mulGate = mulRow!.gates.find((gate) => gate.gate.op === 'mul')!;
      const tax = level.events.some((event) => event.kind === 'crowd' && Math.abs(event.x - mulGate.x) < 1.2 && event.z > mulRow!.z && event.z < mulRow!.z + 16);
      expect(tax, `level ${id} should tax the multiply lane`).toBe(true);
    }
  });

  it('fails a fresh always-multiply run on levels 8, 10, 11, and 12', () => {
    for (const id of LATE) {
      const sim = simulateLateLevel(id, 'mul', false);
      expect(sim.win, `fresh mul level ${id} ended at ${sim.count}`).toBe(false);
    }
  });

  it('lets a maxed shop save clear late multiply routes', () => {
    for (const id of LATE) {
      const sim = simulateLateLevel(id, 'mul', true);
      expect(sim.win, `maxed mul level ${id} ended at ${sim.count}`).toBe(true);
    }
  });

  it('keeps fresh optimal finishes on levels 11 and 12 near the recorded margins', () => {
    const eleven = simulateLateLevel(11, 'optimal', false);
    const twelve = simulateLateLevel(12, 'optimal', false);
    expect(eleven.win).toBe(true);
    expect(twelve.win).toBe(true);
    expect(eleven.count).toBeGreaterThanOrEqual(48);
    expect(eleven.count).toBeLessThanOrEqual(74);
    expect(twelve.count).toBeGreaterThanOrEqual(78);
    expect(twelve.count).toBeLessThanOrEqual(118);
  });
});
