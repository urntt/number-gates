import { describe, expect, it } from 'vitest';
import { BOSS_HIT_HALF, bulletHitsBoss } from './aim.ts';
import { ROAD_HALF } from '../game/config.ts';

describe('boss aim', () => {
  it('lets shots from either edge of the road hit the castle', () => {
    expect(BOSS_HIT_HALF).toBeGreaterThanOrEqual(ROAD_HALF);
    expect(bulletHitsBoss(-ROAD_HALF)).toBe(true);
    expect(bulletHitsBoss(ROAD_HALF)).toBe(true);
    expect(bulletHitsBoss(0)).toBe(true);
  });

  it('still misses shots that leave the road', () => {
    expect(bulletHitsBoss(ROAD_HALF + 0.4)).toBe(false);
  });
});
