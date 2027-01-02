import type { TierId } from './types.ts';

/** Shoulder-to-shoulder width of one displayed unit at scale 1. */
export const FORMATION_FOOT: Record<TierId, number> = {
  basic: 1.12,
  heavy: 1.32,
  mech: 1.62,
  giant: 2.18,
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
  return unitFootprint(member) * 0.5;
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
    const rowDepth = Math.max(opts.rowGap ?? 0.92, ...membersInRow.map((member) => unitFootprint(member) * 0.86));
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
  separateSlots(members, slots);
  return slots;
}

/**
 * Compact army block that stays inside the road.
 * Heavies and basics lead, mechs follow, giants stand in the back rank with extra depth.
 */
export function layoutArmy(
  members: FormationMember[],
  originX: number,
  originZ: number,
  opts: { maxWidth: number; depthDir?: 1 | -1; maxDepth?: number; heroX?: number; heroZ?: number },
): FormationSlot[] {
  const slots: FormationSlot[] = members.map(() => ({ x: originX, z: originZ }));
  if (members.length === 0) return slots;
  const dir = opts.depthDir ?? -1;
  const groups: Record<TierId, number[]> = { basic: [], heavy: [], mech: [], giant: [] };
  members.forEach((member, index) => groups[member.tier].push(index));
  const width = Math.min(opts.maxWidth, 7.6);

  let depth = 0;
  depth = placeBand(members, slots, groups.heavy, originX, originZ, dir, depth, width, 0);
  depth = placeBand(members, slots, groups.basic, originX, originZ, dir, depth, width, 0);
  depth = placeBand(members, slots, groups.mech, originX, originZ, dir, depth, width, 0);
  if (groups.giant.length > 0) {
    depth += 0.7;
    placeBand(members, slots, groups.giant, originX, originZ, dir, depth, width, 0);
  }
  separateSlots(members, slots);
  const limit = width * 0.5;
  const clampX = () => {
    for (let i = 0; i < slots.length; i += 1) {
      const radius = unitRadius(members[i]!);
      const lo = originX - limit + radius;
      const hi = originX + limit - radius;
      slots[i]!.x = lo > hi ? originX : Math.min(hi, Math.max(lo, slots[i]!.x));
    }
  };
  clampX();
  separateSlots(members, slots);
  clampX();
  if (opts.heroX !== undefined && opts.heroZ !== undefined) {
    pushOffHero(members, slots, opts.heroX, opts.heroZ);
    clampX();
    separateSlots(members, slots);
    pushOffHero(members, slots, opts.heroX, opts.heroZ);
    clampX();
  }
  const maxDepth = opts.maxDepth ?? (width < 3.2 ? 5.2 : Number.POSITIVE_INFINITY);
  if (Number.isFinite(maxDepth)) {
    let front = slots[0]!.z;
    let back = slots[0]!.z;
    for (const slot of slots) {
      if (dir < 0) {
        front = Math.max(front, slot.z);
        back = Math.min(back, slot.z);
      } else {
        front = Math.min(front, slot.z);
        back = Math.max(back, slot.z);
      }
    }
    const span = Math.abs(front - back);
    if (span > maxDepth) {
      const scale = maxDepth / span;
      const packed = slots.map((slot) => ({ x: slot.x, z: front + (slot.z - front) * scale }));
      if (width < 3.2 || slotsClearOfBodies(members, packed)) {
        for (let i = 0; i < slots.length; i += 1) slots[i]!.z = packed[i]!.z;
      }
    }
  }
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
    const gap = maxWidth < 3.2 ? 0.7 : 1.12;
    const total = row.reduce((sum, index) => sum + unitFootprint(members[index]!), 0) + Math.max(0, row.length - 1) * gap;
    let cursor = -total / 2;
    const rowDepth = Math.max(...row.map((index) => unitRadius(members[index]!) * 3.35));
    for (const index of row) {
      const foot = unitFootprint(members[index]!);
      slots[index] = {
        x: originX + cursor + foot / 2 + stagger,
        z: originZ + dir * depth,
      };
      cursor += foot + gap;
    }
    depth += rowDepth;
    row = [];
    width = 0;
  };
  for (const index of ids) {
    const foot = unitFootprint(members[index]!);
    const gap = maxWidth < 3.2 ? 0.7 : 1.12;
    if (row.length > 0 && width + foot + gap > maxWidth) flush();
    row.push(index);
    width += foot + gap;
  }
  flush();
  return depth;
}

function pushOffHero(members: FormationMember[], slots: FormationSlot[], heroX: number, heroZ: number): void {
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i]!;
    const need = unitRadius(members[i]!) + 0.72;
    let dx = slot.x - heroX;
    let dz = slot.z - heroZ;
    let dist = Math.hypot(dx, dz);
    if (dist >= need) continue;
    if (dist < 0.001) {
      dx = 0.04;
      dz = -0.08;
      dist = Math.hypot(dx, dz);
    }
    const push = need - dist;
    slot.x += (dx / dist) * push;
    slot.z += (dz / dist) * push;
  }
}

function separateSlots(members: FormationMember[], slots: FormationSlot[]): void {
  for (let pass = 0; pass < 18; pass += 1) {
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
