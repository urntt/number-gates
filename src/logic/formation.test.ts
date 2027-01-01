import { describe, expect, it } from 'vitest';
import { layoutArmy, layoutCrowd, minSlotSeparation, slotsClearOfBodies, unitFootprint } from './formation.ts';
import { visualComposition } from './merge.ts';

const SCALE = { basic: 1, heavy: 1.16, mech: 1.38, giant: 1.72 } as const;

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

describe('army formation', () => {
  it('puts heavies in front, giants at the back, and keeps bodies apart', () => {
    const units = visualComposition(1200);
    const members = units.map((unit) => ({ tier: unit.tier, scale: SCALE[unit.tier] }));
    const slots = layoutArmy(members, 0, 10, { maxWidth: 7.0, depthDir: -1, maxDepth: 8.6 });
    expect(slots).toHaveLength(members.length);
    expect(slotsClearOfBodies(members, slots)).toBe(true);
    const zs = slots.map((slot) => slot.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(4);

    const heavyZ = members.flatMap((member, i) => (member.tier === 'heavy' ? [slots[i]!.z] : []));
    const giantZ = members.flatMap((member, i) => (member.tier === 'giant' ? [slots[i]!.z] : []));
    const mechX = members.flatMap((member, i) => (member.tier === 'mech' ? [Math.abs(slots[i]!.x)] : []));
    expect(heavyZ.length).toBeGreaterThan(0);
    expect(giantZ.length).toBeGreaterThan(0);
    expect(Math.min(...heavyZ)).toBeGreaterThan(Math.max(...giantZ));
    expect(Math.max(...mechX)).toBeLessThan(3.7);
    for (const slot of slots) expect(Math.abs(slot.x)).toBeLessThan(4.05);
  });

  it('keeps a fork-lane army inside the lane', () => {
    const units = visualComposition(200);
    const members = units.map((unit) => ({ tier: unit.tier, scale: SCALE[unit.tier] }));
    const slots = layoutArmy(members, 2.7, 10, { maxWidth: 2.15, depthDir: -1 });
    for (const slot of slots) {
      expect(slot.x).toBeGreaterThanOrEqual(2.7 - 1.08);
      expect(slot.x).toBeLessThanOrEqual(2.7 + 1.08);
    }
  });

  it('leaves more room between late open-road rows than inside a fork lane', () => {
    const units = visualComposition(200);
    const members = units.map((unit) => ({ tier: unit.tier, scale: SCALE[unit.tier] }));
    const open = layoutArmy(members, 0, 10, { maxWidth: 7.0, depthDir: -1, maxDepth: 8.6 });
    const lane = layoutArmy(members, 0, 10, { maxWidth: 2.15, depthDir: -1 });
    const openSpan = Math.max(...open.map((slot) => slot.z)) - Math.min(...open.map((slot) => slot.z));
    const laneSpan = Math.max(...lane.map((slot) => slot.z)) - Math.min(...lane.map((slot) => slot.z));
    expect(minSlotSeparation(open)).toBeGreaterThan(0.9);
    expect(openSpan).toBeGreaterThan(laneSpan);
  });

  it('keeps a crowded fork-lane army short enough to stay above the HUD', () => {
    for (const power of [200, 720, 1200, 15000]) {
      const units = visualComposition(power);
      const members = units.map((unit) => ({ tier: unit.tier, scale: SCALE[unit.tier] }));
      const slots = layoutArmy(members, 0, 10, { maxWidth: 2.12, depthDir: -1 });
      const zs = slots.map((slot) => slot.z);
      expect(Math.max(...zs) - Math.min(...zs)).toBeLessThanOrEqual(5.25);
      for (const slot of slots) expect(Math.abs(slot.x)).toBeLessThan(1.2);
    }
  });
});
