/** Castle blocks the road, so any shot still on the road can hit it. */
export const BOSS_HIT_HALF = 4.15;

export function bulletHitsBoss(bulletX: number, bossX = 0, halfWidth = BOSS_HIT_HALF): boolean {
  return Math.abs(bulletX - bossX) <= halfWidth;
}

export function bulletHitsTarget(bulletX: number, targetX: number, halfWidth: number): boolean {
  return Math.abs(bulletX - targetX) <= halfWidth;
}
