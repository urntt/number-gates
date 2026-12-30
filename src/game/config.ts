import type { QualityId } from '../logic/types.ts';

export { ROAD_HALF } from '../logic/levels.ts';
export const ARMY_SPEED = 9.4;
export const BULLET_SPEED = 32;
export const ENEMY_BULLET_SPEED = 12;
export const MAX_SOLDIERS = 72;
export const MAX_HEAVIES = 28;
export const MAX_MECHS = 16;
export const MAX_GIANTS = 8;
export const MAX_ENEMIES = 180;
export const MAX_BULLETS = 240;
export const MAX_PARTICLES = 220;

export interface QualityProfile {
  pixelRatio: number;
  shadows: boolean;
  particles: number;
  scenery: number;
  antialias: boolean;
}

export const QUALITY: Record<QualityId, QualityProfile> = {
  low: { pixelRatio: 1, shadows: false, particles: 60, scenery: 18, antialias: false },
  medium: { pixelRatio: 1.35, shadows: true, particles: 120, scenery: 28, antialias: true },
  high: { pixelRatio: 2, shadows: true, particles: 220, scenery: 40, antialias: true },
};
