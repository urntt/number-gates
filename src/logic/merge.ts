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

/** Visible bodies stay inside this budget. Power itself is never capped. */
export const SWARM_BUDGET = 56;

export const VISUAL_CAP: Record<TierId, number> = {
  basic: 56,
  heavy: 10,
  mech: 6,
  giant: 3,
};

/** How many bodies to draw for a given power. Larger armies look larger, up to the swarm budget. */
export function swarmSize(power: number): number {
  const p = clampPower(power);
  if (p <= 0) return 0;
  if (p <= 12) return p;
  if (p <= 50) return Math.round(12 + (p - 12) * 0.55);
  if (p <= 200) return Math.round(33 + (p - 50) * 0.08);
  if (p <= 1200) return Math.round(45 + (p - 200) * 0.008);
  return Math.min(SWARM_BUDGET, Math.round(53 + Math.log2(p / 1200) * 1.2));
}

export function visualComposition(power: number, capPerTier?: number): VisualUnit[] {
  const p = clampPower(power);
  if (p <= 0) return [];
  if (capPerTier !== undefined) {
    const parts = decomposePower(p);
    const units: VisualUnit[] = [];
    const push = (tier: TierId, count: number) => {
      for (let i = 0; i < Math.min(capPerTier, count); i += 1) units.push({ tier, power: TIER_POWER[tier] });
    };
    push('giant', parts.giant);
    push('mech', parts.mech);
    push('heavy', parts.heavy);
    push('basic', parts.basic);
    if (units.length === 0) units.push({ tier: 'basic', power: 1 });
    return units;
  }

  const bodies = swarmSize(p);
  const giants = p >= 1000 ? Math.min(VISUAL_CAP.giant, Math.max(1, Math.floor(p / 4000))) : 0;
  const mechs = p >= 200 ? Math.min(VISUAL_CAP.mech, Math.max(1, Math.floor(p / 400))) : 0;
  const heavies = p >= 30 ? Math.min(VISUAL_CAP.heavy, Math.max(1, Math.floor(p / 80))) : 0;
  const elites = giants + mechs + heavies;
  const basics = Math.max(p < 30 ? bodies : 8, bodies - elites);
  const units: VisualUnit[] = [];
  for (let i = 0; i < giants; i += 1) units.push({ tier: 'giant', power: TIER_POWER.giant });
  for (let i = 0; i < mechs; i += 1) units.push({ tier: 'mech', power: TIER_POWER.mech });
  for (let i = 0; i < heavies; i += 1) units.push({ tier: 'heavy', power: TIER_POWER.heavy });
  for (let i = 0; i < basics; i += 1) units.push({ tier: 'basic', power: 1 });
  return units;
}

/** Enemy badges show the true count. Small crowds render one body per enemy. */
export const ENEMY_DISPLAY_CAP = 16;

export function enemyDisplayCount(count: number, cap = ENEMY_DISPLAY_CAP): number {
  const n = Math.max(0, Math.floor(count));
  if (n <= cap) return n;
  return cap;
}

/** Crowds above the body cap show one larger elite so the badge is not a small squad. */
export function enemyShowsElite(count: number, cap = ENEMY_DISPLAY_CAP): boolean {
  return Math.floor(count) > cap;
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
