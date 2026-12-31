import { describe, expect, it } from 'vitest';
import { collectGateRows, getLevel } from './levels.ts';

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

  it('documents the late multiply rule in level data', () => {
    expect(LATE.every((id) => getLevel(id))).toBe(true);
  });
});
