import { isNonNegativeGate } from './gates.ts';
import { chance, mulberry32, pick, randInt } from './rng.ts';
import type { EndlessSegment, GateDef, WeaponId, WorldEvent } from './types.ts';

export const ENDLESS_SEGMENT_LENGTH = 32;
export const ENDLESS_LOOKAHEAD = 8;

const WEAPONS: WeaponId[] = ['spread', 'pierce', 'blast'];

export function endlessDifficulty(index: number): number {
  const i = Math.max(0, Math.floor(index));
  return 1 + i * 0.14;
}

export function expectedArmy(index: number): number {
  const d = endlessDifficulty(index);
  return Math.round(8 + d * 7);
}

export function scaledMathPair(index: number, rng: () => number): { add: GateDef; mul: GateDef } {
  const army = expectedArmy(index);
  const mulValue = index < 4 ? 2 : index < 16 && index % 8 === 0 ? 3 : 2;
  const addValue = Math.max(6, Math.round(army * (mulValue - 1) * (0.85 + rng() * 0.3)));
  return {
    add: { op: 'add', value: addValue },
    mul: { op: 'mul', value: mulValue, golden: mulValue >= 3 },
  };
}

function pairRow(z: number, left: GateDef, right: GateDef): WorldEvent {
  return {
    kind: 'gateRow',
    z,
    gates: [
      { x: -2.075, width: 4.15, gate: left },
      { x: 2.075, width: 4.15, gate: right },
    ],
  };
}

function singleGate(z: number, gate: GateDef, x = 0, width = 8.6): WorldEvent {
  return { kind: 'gateRow', z, gates: [{ x, width, gate }] };
}

function shootableStages(index: number): number[] {
  const army = expectedArmy(index);
  const step = Math.max(6, Math.round(army * 0.35));
  return [-step, 0, step, step * 3, step * 6];
}

function crowdCount(index: number): number {
  const late = Math.max(0, index - 8);
  return Math.max(4, Math.round(expectedArmy(index) * (1.08 + index * 0.035) + index * 1.8 + late * late * 1.6));
}

function crateHp(index: number): number {
  return Math.round(18 + endlessDifficulty(index) * 18 + index * 2);
}

function bossHp(index: number): number {
  const late = Math.max(0, index - 7);
  return Math.round(360 + expectedArmy(index) * 42 + index * 90 + late * late * 36);
}

function rangedDamage(index: number): number {
  return Math.max(1, Math.round(1 + endlessDifficulty(index) * 0.35));
}

export function generateEndlessSegment(seed: number, index: number): EndlessSegment {
  const i = Math.max(0, Math.floor(index));
  const rng = mulberry32((seed >>> 0) ^ Math.imul(i + 1, 0x9e3779b9));
  const zStart = i * ENDLESS_SEGMENT_LENGTH;
  const difficulty = endlessDifficulty(i);
  const events: WorldEvent[] = [];
  const cycle = i % 8;

  let kind: string;

  if (i > 0 && cycle === 7) {
    kind = 'miniboss';
    events.push(pairRow(zStart + 8, scaledMathPair(i, rng).add, { op: 'atk', value: 0.3 + difficulty * 0.04 }));
    events.push({
      kind: 'boss',
      z: zStart + 22,
      hp: bossHp(i),
      name: `迷你首领 ${Math.floor(i / 8) + 1}`,
    });
  } else if (cycle === 0 || cycle === 5) {
    kind = 'gates';
    const math = scaledMathPair(i, rng);
    const flip = chance(rng, 0.5);
    const offerMul = i < 3 || i % 8 === 0;
    const right = offerMul ? math.mul : { op: 'add' as const, value: Math.max(8, Math.round(math.add.value * 0.55)) };
    events.push(pairRow(zStart + 14, flip ? math.add : right, flip ? right : math.add));
    if (chance(rng, 0.45)) {
      events.push({ kind: 'crowd', z: zStart + 24, x: randInt(rng, -1, 1) * 1.2, count: crowdCount(i) });
    }
  } else if (cycle === 1) {
    kind = 'crowd';
    events.push(singleGate(zStart + 8, { op: 'add', value: Math.max(4, Math.round(expectedArmy(i) * 0.25)) }));
    events.push({ kind: 'crowd', z: zStart + 20, x: pick(rng, [-1.6, 0, 1.6]), count: crowdCount(i) + 2 });
  } else if (cycle === 2) {
    kind = 'shootable';
    events.push({
      kind: 'gateRow',
      z: zStart + 16,
      gates: [
        {
          x: 0,
          width: 8.6,
          gate: {
            op: 'add',
            value: shootableStages(i)[0] ?? 0,
            shootable: { stages: shootableStages(i), hitsPerStage: 6 },
          },
        },
      ],
    });
    events.push({ kind: 'crowd', z: zStart + 26, x: 0, count: Math.max(3, crowdCount(i) - 2) });
  } else if (cycle === 3) {
    kind = 'crate';
    const rewardRoll = rng();
    const reward =
      rewardRoll < 0.34
        ? ({ type: 'soldiers', value: Math.max(8, Math.round(expectedArmy(i) * 0.4)) } as const)
        : rewardRoll < 0.67
          ? ({ type: 'weapon', weapon: pick(rng, WEAPONS) } as const)
          : ({ type: 'atk', value: 0.35 + difficulty * 0.03 } as const);
    events.push({
      kind: 'crate',
      z: zStart + 16,
      x: pick(rng, [-1.8, 0, 1.8]),
      hp: crateHp(i),
      reward,
    });
    events.push(pairRow(zStart + 26, { op: 'add', value: Math.max(5, Math.round(expectedArmy(i) * 0.2)) }, { op: 'rate', value: 0.25 }));
  } else if (cycle === 4) {
    kind = 'fork';
    const math = scaledMathPair(i, rng);
    events.push({
      kind: 'fork',
      z: zStart + 4,
      length: 24,
      lanes: [
        {
          x: -2.7,
          width: 2.3,
          events: [singleGate(zStart + 16, { op: 'add', value: Math.max(10, Math.round(expectedArmy(i) * 0.7)) }, -2.7, 2.34)],
        },
        {
          x: 0,
          width: 2.3,
          events: [
            { kind: 'crowd', z: zStart + 14, x: 0, count: crowdCount(i) + 8 },
            i % 2 === 0
              ? singleGate(zStart + 24, { op: 'mul', value: Math.max(2, math.mul.value), golden: true }, 0, 2.34)
              : singleGate(zStart + 24, { op: 'add', value: Math.max(16, Math.round(expectedArmy(i) * 1.1)) }, 0, 2.34),
          ],
        },
        {
          x: 2.7,
          width: 2.3,
          events: [
            {
              kind: 'crate',
              z: zStart + 16,
              x: 2.7,
              hp: crateHp(i) + 8,
              reward: { type: 'weapon', weapon: pick(rng, WEAPONS) },
            },
          ],
        },
      ],
    });
  } else {
    kind = 'ranged';
    events.push({
      kind: 'ranged',
      z: zStart + 16,
      x: pick(rng, [-1.8, 1.8]),
      count: Math.max(2, Math.round(2 + difficulty)),
      damage: rangedDamage(i),
    });
    events.push(pairRow(zStart + 26, { op: 'add', value: Math.max(6, Math.round(expectedArmy(i) * 0.3)) }, { op: 'rate', value: 0.2 }));
  }

  if (i > 2 && chance(rng, 0.22) && kind !== 'fork' && kind !== 'miniboss') {
    events.push({
      kind: 'obstacle',
      z: zStart + 28,
      x: pick(rng, [-2, 2]),
      width: 1.8,
      damage: Math.max(2, Math.round(difficulty * 1.4)),
    });
  }

  return {
    index: i,
    zStart,
    length: ENDLESS_SEGMENT_LENGTH,
    difficulty,
    kind,
    events,
  };
}

export function generateEndlessRun(seed: number, segmentCount: number): EndlessSegment[] {
  const n = Math.max(0, Math.floor(segmentCount));
  const segments: EndlessSegment[] = [];
  for (let i = 0; i < n; i += 1) {
    segments.push(generateEndlessSegment(seed, i));
  }
  return segments;
}

export function flattenEndlessEvents(segments: EndlessSegment[]): WorldEvent[] {
  return segments.flatMap((segment) => segment.events);
}

function gateRowsOf(events: WorldEvent[]): Extract<WorldEvent, { kind: 'gateRow' }>[] {
  const rows: Extract<WorldEvent, { kind: 'gateRow' }>[] = [];
  for (const event of events) {
    if (event.kind === 'gateRow') rows.push(event);
    if (event.kind === 'fork') {
      for (const lane of event.lanes) rows.push(...gateRowsOf(lane.events));
    }
  }
  return rows;
}

export function segmentHasSafeGateChoice(segment: EndlessSegment): boolean {
  const rows = gateRowsOf(segment.events);
  if (rows.length === 0) {
    // Combat / crate / boss segments are passable if the player can shoot or dodge.
    return segment.events.length > 0;
  }
  return rows.some((row) => row.gates.some((spawn) => isNonNegativeGate(spawn.gate)));
}

export function isEndlessSegmentPassable(segment: EndlessSegment): boolean {
  if (segment.length <= 0 || segment.events.length === 0) return false;
  if (!segmentHasSafeGateChoice(segment)) return false;
  if (segment.kind === 'fork') {
    const fork = segment.events.find((event) => event.kind === 'fork');
    if (!fork || fork.kind !== 'fork' || fork.lanes.length < 2) return false;
    const safeLane = fork.lanes.some((lane) => {
      const rows = gateRowsOf(lane.events);
      if (rows.length === 0) return true;
      return rows.some((row) => row.gates.some((spawn) => isNonNegativeGate(spawn.gate)));
    });
    if (!safeLane) return false;
  }
  return true;
}

export function difficultyIncreases(segments: EndlessSegment[]): boolean {
  for (let i = 1; i < segments.length; i += 1) {
    const prev = segments[i - 1];
    const cur = segments[i];
    if (!prev || !cur) return false;
    if (!(cur.difficulty > prev.difficulty)) return false;
  }
  return segments.length > 0;
}
