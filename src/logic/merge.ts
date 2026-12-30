import type { TierBreakdown, TierId, VisualUnit } from './types.ts';

export const TIER_POWER: Record<TierId, number> = {
  basic: 1,
  heavy: 10,
  mech: 100,
  giant: 1000,
};

export const TIER_ORDER: TierId[] = ['giant', 'mech', 'heavy', 'basic'];

export function clampPower(power: number): number {
  if (!Number.isFinite(power)) return 0;
  return Math.max(0, Math.floor(power));
}

/** Merge soldiers so 10 lower-tier units become 1 higher-tier unit. Power is preserved. */
export function decomposePower(power: number): TierBreakdown {
  let rest = clampPower(power);
  const giant = Math.floor(rest / TIER_POWER.giant);
  rest -= giant * TIER_POWER.giant;
  const mech = Math.floor(rest / TIER_POWER.mech);
  rest -= mech * TIER_POWER.mech;
  const heavy = Math.floor(rest / TIER_POWER.heavy);
  rest -= heavy * TIER_POWER.heavy;
  return { giant, mech, heavy, basic: rest, power: clampPower(power) };
}

export function composePower(parts: Omit<TierBreakdown, 'power'>): number {
  return (
    parts.giant * TIER_POWER.giant +
    parts.mech * TIER_POWER.mech +
    parts.heavy * TIER_POWER.heavy +
    parts.basic * TIER_POWER.basic
  );
}

export function applyPowerDamage(power: number, damage: number): number {
  return clampPower(clampPower(power) - Math.max(0, damage));
}

/**
 * Visual instances are capped per tier so the screen never floods.
 * Leftover power stays in the HUD number; displayed units still represent mixed tiers.
 */
export const VISUAL_CAP: Record<TierId, number> = {
  basic: 28,
  heavy: 14,
  mech: 8,
  giant: 4,
};

export function visualComposition(power: number, capPerTier?: number): VisualUnit[] {
  const parts = decomposePower(power);
  const units: VisualUnit[] = [];
  const push = (tier: TierId, count: number) => {
    const cap = capPerTier ?? VISUAL_CAP[tier];
    const shown = Math.min(cap, count);
    for (let i = 0; i < shown; i += 1) {
      units.push({ tier, power: TIER_POWER[tier] });
    }
  };
  push('giant', parts.giant);
  push('mech', parts.mech);
  push('heavy', parts.heavy);
  push('basic', parts.basic);
  if (units.length === 0 && clampPower(power) > 0) {
    units.push({ tier: 'basic', power: 1 });
  }
  // Merges collapse the true unit count. Escort soldiers keep a readable crowd
  // while the HUD remains the authoritative power.
  if (capPerTier === undefined && clampPower(power) > 0) {
    const target = Math.min(36, Math.max(units.length, Math.min(clampPower(power), Math.round(3 + Math.sqrt(power) * 2.2))));
    while (units.length < target) units.push({ tier: 'basic', power: 1 });
  }
  return units;
}

/** Enemy badges show the true count. Small crowds render one body per enemy. */
export const ENEMY_DISPLAY_CAP = 16;

export function enemyDisplayCount(count: number, cap = ENEMY_DISPLAY_CAP): number {
  const n = Math.max(0, Math.floor(count));
  if (n <= cap) return n;
  return cap;
}

export function tierLabel(tier: TierId): string {
  switch (tier) {
    case 'heavy':
      return '重装';
    case 'mech':
      return '机甲';
    case 'giant':
      return '巨型';
    default:
      return '士兵';
  }
}
