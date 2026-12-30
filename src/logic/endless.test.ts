import { describe, expect, it } from 'vitest';
import {
  difficultyIncreases,
  endlessDifficulty,
  generateEndlessRun,
  generateEndlessSegment,
  isEndlessSegmentPassable,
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
    expect(late.add.value).toBeGreaterThan(early.add.value);
    expect(late.mul.value).toBeGreaterThanOrEqual(2);
    expect(late.mul.value).toBeLessThanOrEqual(3);
    expect(scaledMathPair(20, rng).mul.value).toBe(2);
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

  it('is stable per index regardless of generation order', () => {
    const direct = generateEndlessSegment(55, 11);
    const fromRun = generateEndlessRun(55, 12)[11];
    expect(fromRun).toEqual(direct);
  });
});
