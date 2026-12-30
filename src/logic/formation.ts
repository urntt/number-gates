import type { TierId } from './types.ts';

/** Shoulder-to-shoulder width of one displayed unit at scale 1. */
export const FORMATION_FOOT: Record<TierId, number> = {
  basic: 0.7,
  heavy: 0.86,
  mech: 1.12,
  giant: 1.62,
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

/** Body radius used to keep mixed tiers from intersecting. */
export function unitRadius(member: FormationMember): number {
  return unitFootprint(member) * 0.48;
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
  let depth = 0;
  rows.forEach((membersInRow, rowIndex) => {
    const total = membersInRow.reduce((sum, member) => sum + unitFootprint(member), 0);
    let cursor = -total / 2;
    const stagger = rowIndex % 2 === 0 ? 0 : 0.06;
    const rowDepth = Math.max(opts.rowGap ?? 0.64, ...membersInRow.map((member) => unitFootprint(member) * 0.72));
    for (const member of membersInRow) {
      const foot = unitFootprint(member);
      slots.push({
        x: originX + cursor + foot / 2 + stagger,
        z: originZ + opts.depthDir * depth,
      });
      cursor += foot;
    }
    depth += rowDepth;
  });
  return slots;
}

/**
 * Army ranks: heavies in front, basics behind them, mechs on the flanks,
 * giants at the back center. Slots stay in the same order as `members`.
 */
export function layoutArmy(
  members: FormationMember[],
  originX: number,
  originZ: number,
  opts: { maxWidth: number; depthDir?: 1 | -1 },
): FormationSlot[] {
  const slots: FormationSlot[] = members.map(() => ({ x: originX, z: originZ }));
  if (members.length === 0) return slots;
  const dir = opts.depthDir ?? -1;
  const groups: Record<TierId, number[]> = { basic: [], heavy: [], mech: [], giant: [] };
  members.forEach((member, index) => groups[member.tier].push(index));

  let depth = 0;
  depth = placeBand(members, slots, groups.heavy, originX, originZ, dir, depth, opts.maxWidth, 0);
  depth = placeBand(members, slots, groups.basic, originX, originZ, dir, depth, opts.maxWidth, 0);

  const giantIds = groups.giant;
  const mechIds = groups.mech;
  let rearDepth = depth;
  if (giantIds.length > 0) {
    rearDepth = placeBand(members, slots, giantIds, originX, originZ, dir, depth, Math.max(opts.maxWidth - 1.6, 5.7), 0);
  }
  if (mechIds.length > 0) {
    const left = mechIds.filter((_, i) => i % 2 === 0);
    const right = mechIds.filter((_, i) => i % 2 === 1);
    const flankX = opts.maxWidth * 0.5 - 0.15;
    placeBand(members, slots, left, originX - flankX, originZ, dir, rearDepth, 1.3, 0);
    placeBand(members, slots, right, originX + flankX, originZ, dir, rearDepth, 1.3, 0);
  }
  separateSlots(members, slots);
  return slots;
}

function placeBand(
  members: FormationMember[],
  slots: FormationSlot[],
  ids: number[],
  originX: number,
  originZ: number,
  dir: 1 | -1,
  startDepth: number,
  maxWidth: number,
  stagger: number,
): number {
  if (ids.length === 0) return startDepth;
  let depth = startDepth;
  let row: number[] = [];
  let width = 0;
  const flush = () => {
    if (row.length === 0) return;
    const total = row.reduce((sum, index) => sum + unitFootprint(members[index]!), 0);
    let cursor = -total / 2;
    const rowDepth = Math.max(...row.map((index) => unitRadius(members[index]!) * 2.2));
    for (const index of row) {
      const foot = unitFootprint(members[index]!);
      slots[index] = {
        x: originX + cursor + foot / 2 + stagger,
        z: originZ + dir * depth,
      };
      cursor += foot;
    }
    depth += rowDepth;
    row = [];
    width = 0;
  };
  for (const index of ids) {
    const foot = unitFootprint(members[index]!);
    if (row.length > 0 && width + foot > maxWidth) flush();
    row.push(index);
    width += foot;
  }
  flush();
  return depth;
}

function separateSlots(members: FormationMember[], slots: FormationSlot[]): void {
  for (let pass = 0; pass < 10; pass += 1) {
    for (let i = 0; i < slots.length; i += 1) {
      for (let j = i + 1; j < slots.length; j += 1) {
        const a = slots[i]!;
        const b = slots[j]!;
        const need = unitRadius(members[i]!) + unitRadius(members[j]!);
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        if (dist >= need) continue;
        if (dist < 0.001) {
          dx = 0.02;
          dz = 0.02;
          dist = Math.hypot(dx, dz);
        }
        const push = (need - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }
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

export function slotsClearOfBodies(members: FormationMember[], slots: FormationSlot[]): boolean {
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const dx = slots[i]!.x - slots[j]!.x;
      const dz = slots[i]!.z - slots[j]!.z;
      const need = unitRadius(members[i]!) + unitRadius(members[j]!);
      if (Math.hypot(dx, dz) + 0.02 < need) return false;
    }
  }
  return true;
}
