import type { TierId } from './types.ts';

/** Shoulder-to-shoulder width of one displayed unit at scale 1. */
export const FORMATION_FOOT: Record<TierId, number> = {
  basic: 0.7,
  heavy: 0.82,
  mech: 0.98,
  giant: 1.22,
};

export interface FormationMember {
  tier: TierId;
  scale: number;
}

export interface FormationSlot {
  x: number;
  z: number;
}

export function unitFootprint(member: FormationMember): number {
  return FORMATION_FOOT[member.tier] * Math.max(0.6, member.scale);
}

/**
 * Pack a crowd into centered rows so bodies stay readable.
 * `depthDir` is -1 when later rows sit behind the leader, +1 when they sit ahead.
 */
export function layoutCrowd(
  members: FormationMember[],
  originX: number,
  originZ: number,
  opts: { maxWidth: number; depthDir: 1 | -1; rowGap?: number },
): FormationSlot[] {
  if (members.length === 0) return [];
  const rowGap = opts.rowGap ?? 0.64;
  const rows: FormationMember[][] = [];
  let row: FormationMember[] = [];
  let width = 0;
  for (const member of members) {
    const foot = unitFootprint(member);
    if (row.length > 0 && width + foot > opts.maxWidth) {
      rows.push(row);
      row = [];
      width = 0;
    }
    row.push(member);
    width += foot;
  }
  if (row.length > 0) rows.push(row);

  const slots: FormationSlot[] = [];
  rows.forEach((membersInRow, rowIndex) => {
    const total = membersInRow.reduce((sum, member) => sum + unitFootprint(member), 0);
    let cursor = -total / 2;
    const stagger = rowIndex % 2 === 0 ? 0 : 0.08;
    for (const member of membersInRow) {
      const foot = unitFootprint(member);
      slots.push({
        x: originX + cursor + foot / 2 + stagger,
        z: originZ + opts.depthDir * rowIndex * rowGap,
      });
      cursor += foot;
    }
  });
  return slots;
}

export function minSlotSeparation(slots: FormationSlot[]): number {
  let min = Infinity;
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const dx = slots[i]!.x - slots[j]!.x;
      const dz = slots[i]!.z - slots[j]!.z;
      min = Math.min(min, Math.hypot(dx, dz));
    }
  }
  return slots.length < 2 ? Infinity : min;
}
