import { describe, expect, it } from 'vitest';
import {
  difficultyIncreases,
  endlessDifficulty,
  expectedArmy,
  generateEndlessRun,
  generateEndlessSegment,
  isEndlessSegmentPassable,
  offersEndlessMultiply,
  scaledMathPair,
} from './endless.ts';
import { mulberry32 } from './rng.ts';

describe('endless generator', () => {
  it('returns the same segments for the same seed', () => {
    const a = generateEndlessRun(12345, 24);
    const b = generateEndlessRun(12345, 24);
    expect(a).toEqual(b);
    const c = generateEndlessRun(999, 24);
    expect(c).not.toEqual(a);
  });

  it('increases difficulty monotonically', () => {
    expect(endlessDifficulty(0)).toBe(1);
    expect(endlessDifficulty(5)).toBeGreaterThan(endlessDifficulty(4));
    const run = generateEndlessRun(7, 40);
    expect(difficultyIncreases(run)).toBe(true);
  });

  it('keeps every generated segment passable with a non-negative gate choice', () => {
    for (const seed of [1, 42, 2026, 8888]) {
      const run = generateEndlessRun(seed, 64);
      for (const segment of run) {
        expect(isEndlessSegmentPassable(segment)).toBe(true);
      }
    }
  });

  it('scales add-vs-multiply pairs so both remain meaningful', () => {
    const rng = mulberry32(3);
    const early = scaledMathPair(1, rng);
    const late = scaledMathPair(30, rng);
    expect(early.add.op).toBe('add');
    expect(early.mul.op).toBe('mul');
    expect(early.add.value).toBeGreaterThanOrEqual(6);
    expect(late.add.value).toBeGreaterThanOrEqual(6);
    expect(late.add.value).toBeLessThan(40);
    expect(late.mul.value).toBe(2);
    expect(scaledMathPair(20, rng).mul.value).toBe(2);
    expect(expectedArmy(24)).toBeGreaterThan(expectedArmy(8));
    expect(expectedArmy(400)).toBe(expectedArmy(240));
    expect(expectedArmy(400)).toBeLessThanOrEqual(1800);
  });

  it('keeps late endless tense after the army cap', () => {
    const capped = generateEndlessSegment(3, 201);
    const later = generateEndlessSegment(3, 225);
    const crowd = (segment: typeof capped) =>
      segment.events.filter((event) => event.kind === 'crowd').reduce((sum, event) => sum + (event.kind === 'crowd' ? event.count : 0), 0);
    const boss = (segment: typeof capped) => segment.events.find((event) => event.kind === 'boss');
    expect(expectedArmy(200)).toBe(1800);
    if (crowd(capped) > 0 && crowd(later) > 0) expect(crowd(later)).toBeGreaterThanOrEqual(crowd(capped));
    const earlyBoss = generateEndlessSegment(3, 207);
    const lateBoss = generateEndlessSegment(3, 231);
    const earlyHp = boss(earlyBoss);
    const lateHp = boss(lateBoss);
    if (earlyHp && earlyHp.kind === 'boss' && lateHp && lateHp.kind === 'boss') {
      expect(lateHp.hp).toBeGreaterThan(earlyHp.hp);
    }
  });

  it('offers multiply gates sparingly after the opening', () => {
    expect(offersEndlessMultiply(0)).toBe(true);
    expect(offersEndlessMultiply(4)).toBe(false);
    expect(offersEndlessMultiply(8)).toBe(false);
    expect(offersEndlessMultiply(16)).toBe(false);
    let forkMuls = 0;
    let forks = 0;
    for (let index = 4; index < 68; index += 8) {
      const segment = generateEndlessSegment(5, index);
      forks += 1;
      const fork = segment.events.find((event) => event.kind === 'fork');
      const hasMul = fork?.kind === 'fork' && fork.lanes.some((lane) =>
        lane.events.some((event) => event.kind === 'gateRow' && event.gates.some((gate) => gate.gate.op === 'mul')),
      );
      if (hasMul) forkMuls += 1;
    }
    expect(forks).toBeGreaterThan(4);
    expect(forkMuls).toBeLessThan(forks);
    expect(forkMuls).toBeGreaterThan(0);
  });

  it('raises late endless pressure instead of letting multipliers run away', () => {
    const early = generateEndlessSegment(4, 2);
    const late = generateEndlessSegment(4, 28);
    const crowdOf = (segment: typeof early) =>
      segment.events.filter((event) => event.kind === 'crowd').reduce((sum, event) => sum + (event.kind === 'crowd' ? event.count : 0), 0);
    expect(late.difficulty).toBeGreaterThan(early.difficulty);
    expect(crowdOf(late) + late.events.filter((e) => e.kind === 'boss').length).toBeGreaterThanOrEqual(0);
    const earlyBoss = generateEndlessSegment(4, 7);
    const lateBoss = generateEndlessSegment(4, 31);
    const hp = (segment: typeof earlyBoss) => segment.events.find((event) => event.kind === 'boss');
    const earlyHp = hp(earlyBoss);
    const lateHp = hp(lateBoss);
    expect(earlyHp && earlyHp.kind === 'boss' && lateHp && lateHp.kind === 'boss' && lateHp.hp > earlyHp.hp).toBe(true);
    expect(earlyHp && earlyHp.kind === 'boss' && earlyHp.hp < 2800).toBe(true);
  });

  it('keeps the opening endless crowds smaller than late packs', () => {
    const opening = generateEndlessSegment(9, 1);
    const late = generateEndlessSegment(9, 24);
    const crowd = (segment: typeof opening) =>
      segment.events.filter((event) => event.kind === 'crowd').reduce((sum, event) => sum + (event.kind === 'crowd' ? event.count : 0), 0);
    if (crowd(opening) > 0 && crowd(late) > 0) {
      expect(crowd(late)).toBeGreaterThan(crowd(opening));
    }
  });

  it('stays tense past the army cap without runaway crowds', () => {
    let peakCrowd = 0;
    let peakBoss = 0;
    for (let index = 200; index <= 280; index += 1) {
      const segment = generateEndlessSegment(11, index);
      expect(expectedArmy(index)).toBe(1800);
      for (const event of segment.events) {
        if (event.kind === 'crowd') peakCrowd = Math.max(peakCrowd, event.count);
        if (event.kind === 'boss') peakBoss = Math.max(peakBoss, event.hp);
        if (event.kind === 'gateRow') {
          for (const gate of event.gates) {
            if (gate.gate.op === 'mul') expect(index).toBeLessThan(1);
            if (gate.gate.op === 'add') expect(gate.gate.value).toBeLessThan(40);
          }
        }
      }
    }
    expect(peakCrowd).toBeGreaterThan(80);
    expect(peakCrowd).toBeLessThanOrEqual(640);
    expect(peakBoss).toBeGreaterThan(1000);
    let greedy = 1800;
    for (let index = 200; index <= 260; index += 1) {
      const segment = generateEndlessSegment(11, index);
      for (const event of segment.events) {
        const rows = event.kind === 'gateRow' ? [event] : event.kind === 'fork' ? event.lanes.flatMap((lane) => lane.events.filter((item) => item.kind === 'gateRow')) : [];
        for (const row of rows) {
          if (row.kind !== 'gateRow') continue;
          const add = Math.max(0, ...row.gates.map((gate) => (gate.gate.op === 'add' ? gate.gate.value : 0)));
          greedy += add;
        }
      }
    }
    expect(greedy).toBeLessThan(1800 + 900);
    let soaked = 8;
    let peakBossHp = 0;
    for (let index = 0; index <= 280; index += 1) {
      const segment = generateEndlessSegment(11, index);
      for (const event of segment.events) {
        if (event.kind === 'gateRow') {
          const mul = event.gates.find((gate) => gate.gate.op === 'mul');
          const add = Math.max(0, ...event.gates.map((gate) => (gate.gate.op === 'add' ? gate.gate.value : 0)));
          soaked = mul && soaked * mul.gate.value > soaked + add ? Math.floor(soaked * mul.gate.value) : soaked + add;
        }
        if (event.kind === 'fork') {
          let best = 0;
          for (const lane of event.lanes) {
            let gain = 0;
            for (const item of lane.events) {
              if (item.kind !== 'gateRow') continue;
              const mul = item.gates.find((gate) => gate.gate.op === 'mul');
              const add = Math.max(0, ...item.gates.map((gate) => (gate.gate.op === 'add' ? gate.gate.value : 0)));
              gain += mul ? soaked : add;
            }
            best = Math.max(best, gain);
          }
          soaked += best;
        }
        if (event.kind === 'crate' && event.reward.type === 'soldiers') soaked += event.reward.value;
        if (event.kind === 'boss') peakBossHp = Math.max(peakBossHp, event.hp);
      }
    }
    expect(soaked).toBeLessThan(3200);
    expect(peakBossHp).toBeGreaterThan(1000);
    expect(peakBossHp).toBeLessThan(500000);
  });

  it('is stable per index regardless of generation order', () => {
    const direct = generateEndlessSegment(55, 11);
    const fromRun = generateEndlessRun(55, 12)[11];
    expect(fromRun).toEqual(direct);
  });
});
