import type { GateDef, LevelDef, WorldEvent } from './types.ts';

const add = (value: number, golden = false): GateDef => ({ op: 'add', value, golden });
const mul = (value: number, golden = false): GateDef => ({ op: 'mul', value, golden });
const sub = (value: number): GateDef => ({ op: 'sub', value });
const div = (value: number): GateDef => ({ op: 'div', value });
const atk = (value: number): GateDef => ({ op: 'atk', value });
const rate = (value: number): GateDef => ({ op: 'rate', value });
const weapon = (id: GateDef['weapon']): GateDef => ({ op: 'weapon', value: 0, weapon: id });

function pair(z: number, left: GateDef, right: GateDef): WorldEvent {
  return {
    kind: 'gateRow',
    z,
    gates: [
      { x: -2.075, width: 4.15, gate: left },
      { x: 2.075, width: 4.15, gate: right },
    ],
  };
}

/** Full road half-width used by steering. Single gates must cover this span. */
export const ROAD_HALF = 4.15;
export const ROAD_GATE_WIDTH = 8.6;
export const LANE_GATE_WIDTH = 2.34;

function single(z: number, gate: GateDef, x = 0, width = ROAD_GATE_WIDTH): WorldEvent {
  return { kind: 'gateRow', z, gates: [{ x, width, gate }] };
}

/** Two gates that tile one fork lane instead of spilling onto the main road. */
function lanePair(z: number, laneX: number, left: GateDef, right: GateDef, laneWidth = 2.3): WorldEvent {
  const half = laneWidth / 2;
  const gateW = half + 0.06;
  return {
    kind: 'gateRow',
    z,
    gates: [
      { x: laneX - half / 2, width: gateW, gate: left },
      { x: laneX + half / 2, width: gateW, gate: right },
    ],
  };
}

function shootable(z: number, stages: number[], hitsPerStage = 7): WorldEvent {
  return single(z, {
    op: 'add',
    value: stages[0] ?? 0,
    shootable: { stages, hitsPerStage },
  }, 0, ROAD_GATE_WIDTH);
}

/** A shootable gate beside a safe alternative, so focusing fire is a choice. */
function shootChoice(z: number, stages: number[], alt: GateDef, hitsPerStage = 7): WorldEvent {
  return pair(z, {
    op: 'add',
    value: stages[0] ?? 0,
    shootable: { stages, hitsPerStage },
  }, alt);
}

/** Minimum gap between campaign gate rows so only about two decisions read at once. */
export const GATE_ROW_GAP = 18;

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '新兵报到',
    nameEn: 'First Muster',
    startCount: 4,
    events: [
      single(18, add(6)),
      { kind: 'crowd', z: 38, x: 0, count: 6 },
      pair(60, add(10), mul(2)),
      { kind: 'crate', z: 82, x: 0, hp: 16, reward: { type: 'soldiers', value: 8 } },
      shootChoice(104, [-4, 0, 8, 18], add(8), 6),
      { kind: 'crowd', z: 126, x: -1.2, count: 8 },
      pair(148, add(12), atk(1.2)),
      single(172, weapon('spread')),
      { kind: 'boss', z: 198, hp: 860, name: '前哨木堡' },
      { kind: 'finish', z: 208 },
    ],
  },
  {
    id: 2,
    name: '加法还是乘法',
    nameEn: 'Add or Multiply',
    startCount: 1,
    events: [
      single(18, add(9)),
      { kind: 'crowd', z: 38, x: 0, count: 9 },
      pair(60, add(8), atk(2.0)),
      pair(84, add(50), mul(3)),
      { kind: 'crowd', z: 106, x: 1.4, count: 16 },
      pair(128, add(16), rate(0.5)),
      { kind: 'ranged', z: 146, x: -1.6, count: 3, damage: 2 },
      single(168, weapon('spread')),
      single(192, atk(1.6)),
      { kind: 'boss', z: 218, hp: 3400, name: '石墙哨站' },
      { kind: 'finish', z: 228 },
    ],
  },
  {
    id: 3,
    name: '射击改写命运',
    nameEn: 'Rewrite the Gate',
    startCount: 2,
    events: [
      pair(18, add(6), add(3)),
      shootable(42, [-10, 0, 10, 50, 100], 6),
      { kind: 'crowd', z: 64, x: 0, count: 14 },
      pair(86, sub(5), add(12)),
      { kind: 'crate', z: 108, x: 1.8, hp: 48, reward: { type: 'atk', value: 1.4 } },
      single(130, weapon('mg')),
      single(154, rate(0.3)),
      { kind: 'obstacle', z: 172, x: -1.5, width: 2.2, damage: 4 },
      single(194, atk(1.3)),
      { kind: 'boss', z: 220, hp: 3600, name: '铁皮碉堡' },
      { kind: 'finish', z: 230 },
    ],
  },
  {
    id: 4,
    name: '三岔风险',
    nameEn: 'Three Roads',
    startCount: 4,
    events: [
      pair(18, add(10), mul(2)),
      { kind: 'crowd', z: 38, x: 0, count: 10 },
      {
        kind: 'fork',
        z: 60,
        length: 50,
        lanes: [
          {
            x: -2.7,
            width: 2.3,
            events: [single(78, add(50), -2.7, LANE_GATE_WIDTH)],
          },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 76, x: 0, count: 28 },
              single(98, mul(4, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [
              {
                kind: 'crate',
                z: 80,
                x: 2.7,
                hp: 55,
                reward: { type: 'weapon', weapon: 'spread' },
              },
            ],
          },
        ],
      },
      { kind: 'crowd', z: 128, x: 0, count: 18 },
      pair(150, atk(1.6), add(16)),
      single(174, weapon('mg')),
      single(198, atk(1.2)),
      { kind: 'boss', z: 224, hp: 4800, name: '峡谷关隘' },
      { kind: 'finish', z: 234 },
    ],
  },
  {
    id: 5,
    name: '弹雨走廊',
    nameEn: 'Bullet Hall',
    startCount: 8,
    events: [
      pair(18, rate(0.4), add(12)),
      { kind: 'ranged', z: 40, x: -2, count: 3, damage: 1 },
      { kind: 'ranged', z: 58, x: 2, count: 3, damage: 1 },
      { kind: 'obstacle', z: 74, x: 0, width: 2.4, damage: 4 },
      pair(96, mul(2), div(2)),
      shootChoice(120, [-8, 0, 15, 40], add(12), 6),
      { kind: 'crowd', z: 142, x: 0, count: 22 },
      pair(164, atk(1.8), add(18)),
      single(188, weapon('mg')),
      single(212, atk(1.4)),
      { kind: 'boss', z: 238, hp: 6400, name: '弩炮塔' },
      { kind: 'finish', z: 248 },
    ],
  },
  {
    id: 6,
    name: '金色救援',
    nameEn: 'Golden Rescue',
    startCount: 6,
    events: [
      pair(18, add(14), mul(2)),
      { kind: 'rescue', z: 40, x: 2.2, characterId: 'captain', hp: 40 },
      { kind: 'crowd', z: 60, x: -1, count: 16 },
      pair(82, add(50), mul(3)),
      { kind: 'crate', z: 104, x: -2, hp: 48, reward: { type: 'soldiers', value: 20 } },
      { kind: 'ranged', z: 124, x: 0, count: 5, damage: 3 },
      single(146, atk(1.8)),
      single(170, rate(0.35)),
      single(194, weapon('pierce')),
      { kind: 'boss', z: 220, hp: 9800, name: '金库外堡' },
      { kind: 'finish', z: 230 },
    ],
  },
  {
    id: 7,
    name: '武器库',
    nameEn: 'Armory Run',
    startCount: 8,
    events: [
      pair(18, weapon('pierce'), add(16)),
      { kind: 'crowd', z: 40, x: 0, count: 20 },
      {
        kind: 'crate',
        z: 62,
        x: 0,
        hp: 70,
        reward: { type: 'weapon', weapon: 'blast' },
      },
      pair(84, atk(1.8), rate(0.5)),
      shootChoice(108, [-12, -2, 10, 40, 80], add(18), 7),
      { kind: 'obstacle', z: 130, x: 1.8, width: 2.0, damage: 8 },
      { kind: 'crowd', z: 150, x: -1.4, count: 34 },
      single(172, atk(1.6)),
      { kind: 'boss', z: 198, hp: 5000, name: '装甲仓库' },
      { kind: 'finish', z: 208 },
    ],
  },
  {
    id: 8,
    name: '后期乘法',
    nameEn: 'Late Multipliers',
    startCount: 10,
    events: [
      pair(18, add(50), mul(3)),
      { kind: 'crowd', z: 26, x: 2.15, count: 150 },
      { kind: 'crowd', z: 40, x: 0, count: 24 },
      pair(62, add(40), mul(2)),
      {
        kind: 'fork',
        z: 84,
        length: 46,
        lanes: [
          { x: -2.7, width: 2.3, events: [{ kind: 'crowd', z: 96, x: -2.7, count: 170 }, lanePair(102, -2.7, add(30), mul(2))] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 100, x: 0, count: 52 },
              single(122, mul(3, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 104, x: 2.7, hp: 80, reward: { type: 'rate', value: 0.6 } }],
          },
        ],
      },
      { kind: 'ranged', z: 148, x: 0, count: 8, damage: 4 },
      { kind: 'crowd', z: 166, x: 0, count: 150 },
      single(188, rate(0.4)),
      single(212, atk(2)),
      single(236, weapon('pierce')),
      single(260, atk(1.6)),
      { kind: 'boss', z: 286, hp: 68000, name: '双塔要塞' },
      { kind: 'finish', z: 296 },
    ],
  },
  {
    id: 9,
    name: '混合战线',
    nameEn: 'Mixed Front',
    startCount: 12,
    events: [
      shootChoice(20, [-15, -5, 10, 35, 70], add(16), 6),
      { kind: 'crowd', z: 42, x: -1.5, count: 18 },
      { kind: 'ranged', z: 60, x: 1.8, count: 5, damage: 3 },
      pair(82, add(36), mul(3)),
      { kind: 'obstacle', z: 102, x: -2, width: 2.1, damage: 10 },
      { kind: 'obstacle', z: 102, x: 2, width: 2.1, damage: 10 },
      pair(124, weapon('spread'), mul(3)),
      { kind: 'crate', z: 146, x: 0, hp: 90, reward: { type: 'soldiers', value: 30 } },
      { kind: 'rescue', z: 156, x: 2.3, characterId: 'sapper', hp: 70 },
      { kind: 'crowd', z: 166, x: 0, count: 250 },
      { kind: 'ranged', z: 184, x: -1.4, count: 8, damage: 5 },
      single(206, rate(0.4)),
      single(230, atk(2.2)),
      single(254, weapon('blast')),
      single(278, atk(1.8)),
      { kind: 'boss', z: 304, hp: 40000, name: '夜袭指挥部' },
      { kind: 'finish', z: 314 },
    ],
  },
  {
    id: 10,
    name: '终焉城堡',
    nameEn: 'Final Keep',
    startCount: 14,
    events: [
      pair(18, add(20), mul(2)),
      { kind: 'crowd', z: 26, x: 2.15, count: 140 },
      { kind: 'crowd', z: 40, x: 0, count: 22 },
      pair(62, add(50), mul(2)),
      { kind: 'crowd', z: 70, x: 2.15, count: 180 },
      shootChoice(86, [-20, 0, 20, 50, 80], add(20), 7),
      {
        kind: 'fork',
        z: 108,
        length: 48,
        lanes: [
          { x: -2.7, width: 2.3, events: [single(126, add(50), -2.7, LANE_GATE_WIDTH)] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 122, x: 0, count: 110 },
              single(144, mul(3, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 128, x: 2.7, hp: 100, reward: { type: 'weapon', weapon: 'blast' } }],
          },
        ],
      },
      { kind: 'ranged', z: 172, x: -1.6, count: 6, damage: 4 },
      { kind: 'crowd', z: 190, x: 1.2, count: 300 },
      single(212, rate(0.4)),
      single(236, atk(2.2)),
      single(260, weapon('blast')),
      single(284, atk(1.6)),
      { kind: 'boss', z: 310, hp: 104000, name: '终焉城堡' },
      { kind: 'finish', z: 320 },
    ],
  },
  {
    id: 11,
    name: '余烬走廊',
    nameEn: 'Ash Corridor',
    startCount: 16,
    events: [
      pair(18, add(52), mul(2)),
      { kind: 'crowd', z: 26, x: 2.15, count: 150 },
      shootChoice(42, [-12, -2, 8, 18, 28], add(14), 6),
      { kind: 'ranged', z: 64, x: 0, count: 7, damage: 4 },
      pair(86, add(56), mul(2)),
      { kind: 'crate', z: 108, x: -2.1, hp: 140, reward: { type: 'atk', value: 2 } },
      { kind: 'crowd', z: 128, x: 1.4, count: 260 },
      { kind: 'obstacle', z: 148, x: 0, width: 2.6, damage: 16 },
      { kind: 'ranged', z: 166, x: -1.5, count: 8, damage: 5 },
      pair(188, weapon('pierce'), add(28)),
      single(212, weapon('blast')),
      single(236, atk(2)),
      { kind: 'boss', z: 262, hp: 46000, name: '余烬堡' },
      { kind: 'finish', z: 272 },
    ],
  },
  {
    id: 12,
    name: '无尽前夜',
    nameEn: 'Eve of Endless',
    startCount: 18,
    events: [
      pair(18, add(68), mul(2)),
      { kind: 'crowd', z: 26, x: 2.15, count: 160 },
      { kind: 'crowd', z: 40, x: 0, count: 38 },
      {
        kind: 'fork',
        z: 62,
        length: 52,
        lanes: [
          { x: -2.7, width: 2.3, events: [single(84, mul(3, true), -2.7, LANE_GATE_WIDTH)] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'ranged', z: 80, x: 0, count: 8, damage: 4 },
              single(102, add(40), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 86, x: 2.7, hp: 120, reward: { type: 'weapon', weapon: 'pierce' } }],
          },
        ],
      },
      shootChoice(132, [-25, 0, 25, 60, 100], add(24), 7),
      { kind: 'crowd', z: 154, x: 0, count: 210 },
      pair(176, weapon('pierce'), add(24)),
      single(200, atk(3.2)),
      single(224, weapon('blast')),
      single(248, atk(2.4)),
      { kind: 'boss', z: 274, hp: 128000, name: '无尽前哨' },
      { kind: 'finish', z: 284 },
    ],
  },
];

export function getLevel(id: number): LevelDef | undefined {
  return LEVELS.find((level) => level.id === id);
}

export function levelLength(level: LevelDef): number {
  let maxZ = 0;
  const walk = (events: WorldEvent[]) => {
    for (const event of events) {
      if (event.kind === 'fork') {
        maxZ = Math.max(maxZ, event.z + event.length);
        for (const lane of event.lanes) walk(lane.events);
      } else {
        maxZ = Math.max(maxZ, event.z);
      }
    }
  };
  walk(level.events);
  return maxZ;
}

export function parseLevel(raw: unknown): LevelDef {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Level must be an object');
  }
  const data = raw as Partial<LevelDef>;
  if (!Number.isInteger(data.id) || (data.id ?? 0) < 1) {
    throw new Error('Level id must be a positive integer');
  }
  if (!Array.isArray(data.events) || data.events.length === 0) {
    throw new Error('Level events must be a non-empty array');
  }
  return {
    id: data.id as number,
    name: String(data.name ?? `Level ${data.id}`),
    nameEn: String(data.nameEn ?? `Level ${data.id}`),
    startCount: Math.max(1, Math.floor(Number(data.startCount) || 1)),
    events: data.events as WorldEvent[],
  };
}

export function collectGateRows(events: WorldEvent[]): Extract<WorldEvent, { kind: 'gateRow' }>[] {
  const rows: Extract<WorldEvent, { kind: 'gateRow' }>[] = [];
  const walk = (list: WorldEvent[]) => {
    for (const event of list) {
      if (event.kind === 'gateRow') rows.push(event);
      if (event.kind === 'fork') {
        for (const lane of event.lanes) walk(lane.events);
      }
    }
  };
  walk(events);
  return rows;
}
