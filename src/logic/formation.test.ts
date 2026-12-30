import { describe, expect, it } from 'vitest';
import { layoutCrowd, minSlotSeparation, unitFootprint } from './formation.ts';

describe('crowd formation', () => {
  it('keeps neighboring soldiers from occupying the same spot', () => {
    const members = Array.from({ length: 16 }, () => ({ tier: 'basic' as const, scale: 1 }));
    const slots = layoutCrowd(members, 0, 0, { maxWidth: 6.2, depthDir: -1 });
    expect(slots).toHaveLength(16);
    expect(minSlotSeparation(slots)).toBeGreaterThan(0.62);
  });

  it('gives larger tiers more room than basic soldiers', () => {
    expect(unitFootprint({ tier: 'giant', scale: 1.72 })).toBeGreaterThan(unitFootprint({ tier: 'basic', scale: 1 }));
    const giants = layoutCrowd(
      [
        { tier: 'giant', scale: 1.72 },
        { tier: 'giant', scale: 1.72 },
      ],
      1.5,
      4,
      { maxWidth: 6.2, depthDir: -1 },
    );
    const basics = layoutCrowd(
      [
        { tier: 'basic', scale: 1 },
        { tier: 'basic', scale: 1 },
      ],
      1.5,
      4,
      { maxWidth: 6.2, depthDir: -1 },
    );
    expect(minSlotSeparation(giants)).toBeGreaterThan(minSlotSeparation(basics));
    const packed = layoutCrowd(
      Array.from({ length: 8 }, () => ({ tier: 'giant' as const, scale: 1.72 })),
      0,
      4,
      { maxWidth: 6.2, depthDir: -1 },
    );
    expect(packed[0]!.z).toBeGreaterThan(packed[packed.length - 1]!.z);
  });

  it('returns no slots for an empty crowd', () => {
    expect(layoutCrowd([], 0, 0, { maxWidth: 6, depthDir: 1 })).toEqual([]);
  });
});
