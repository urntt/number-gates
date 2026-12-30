import { describe, expect, it } from 'vitest';
import { hashSeed, mulberry32, randInt } from './rng.ts';

describe('seedable rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = [a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b()];
    expect(seqA).toEqual(seqB);
    expect(mulberry32(43)()).not.toBe(seqA[0]);
  });

  it('hashes strings stably and keeps randInt in range', () => {
    expect(hashSeed('gates')).toBe(hashSeed('gates'));
    const rng = mulberry32(1);
    for (let i = 0; i < 40; i += 1) {
      const n = randInt(rng, 2, 5);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(5);
    }
  });
});
