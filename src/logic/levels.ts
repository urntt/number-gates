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

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    name: '新兵报到',
    nameEn: 'First Muster',
    startCount: 4,
    events: [
      single(18, add(6)),
      { kind: 'crowd', z: 36, x: 0, count: 6 },
      pair(54, add(10), mul(2)),
      { kind: 'crate', z: 72, x: 0, hp: 16, reward: { type: 'soldiers', value: 8 } },
      { kind: 'crowd', z: 90, x: -1.2, count: 8 },
      pair(108, add(12), atk(1.2)),
      single(118, atk(1.1)),
      single(124, weapon('spread')),
      { kind: 'boss', z: 136, hp: 720, name: '前哨木堡' },
      { kind: 'finish', z: 144 },
    ],
  },
  {
    id: 2,
    name: '加法还是乘法',
    nameEn: 'Add or Multiply',
    startCount: 1,
    events: [
      single(16, add(9)),
      { kind: 'crowd', z: 32, x: 0, count: 9 },
      pair(44, add(8), atk(2.0)),
      pair(62, add(50), mul(3)),
      { kind: 'crowd', z: 78, x: 1.4, count: 16 },
      pair(96, add(16), rate(0.5)),
      single(108, weapon('spread')),
      single(120, atk(1.6)),
      { kind: 'ranged', z: 112, x: -1.6, count: 3, damage: 2 },
      { kind: 'boss', z: 140, hp: 2800, name: '石墙哨站' },
      { kind: 'finish', z: 148 },
    ],
  },
  {
    id: 3,
    name: '射击改写命运',
    nameEn: 'Rewrite the Gate',
    startCount: 2,
    events: [
      pair(18, add(6), add(3)),
      shootable(40, [-10, 0, 10, 50, 100], 6),
      { kind: 'crowd', z: 62, x: 0, count: 14 },
      pair(80, sub(5), add(12)),
      single(88, weapon('mg')),
      single(94, rate(0.3)),
      { kind: 'crate', z: 98, x: 1.8, hp: 48, reward: { type: 'atk', value: 1.4 } },
      single(106, atk(1.3)),
      { kind: 'obstacle', z: 112, x: -1.5, width: 2.2, damage: 4 },
      { kind: 'boss', z: 140, hp: 2800, name: '铁皮碉堡' },
      { kind: 'finish', z: 148 },
    ],
  },
  {
    id: 4,
    name: '三岔风险',
    nameEn: 'Three Roads',
    startCount: 4,
    events: [
      pair(16, add(10), mul(2)),
      { kind: 'crowd', z: 34, x: 0, count: 10 },
      {
        kind: 'fork',
        z: 52,
        length: 46,
        lanes: [
          {
            x: -2.7,
            width: 2.3,
            events: [single(68, add(50), -2.7, LANE_GATE_WIDTH)],
          },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 66, x: 0, count: 28 },
              single(86, mul(4, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [
              {
                kind: 'crate',
                z: 70,
                x: 2.7,
                hp: 55,
                reward: { type: 'weapon', weapon: 'spread' },
              },
            ],
          },
        ],
      },
      { kind: 'crowd', z: 112, x: 0, count: 18 },
      pair(124, atk(1.6), add(16)),
      single(130, atk(1.2)),
      single(136, weapon('mg')),
      { kind: 'boss', z: 146, hp: 4200, name: '峡谷关隘' },
      { kind: 'finish', z: 154 },
    ],
  },
  {
    id: 5,
    name: '弹雨走廊',
    nameEn: 'Bullet Hall',
    startCount: 8,
    events: [
      pair(16, rate(0.4), add(12)),
      { kind: 'ranged', z: 36, x: -2, count: 3, damage: 1 },
      { kind: 'ranged', z: 52, x: 2, count: 3, damage: 1 },
      { kind: 'obstacle', z: 66, x: 0, width: 2.4, damage: 4 },
      pair(82, mul(2), div(2)),
      shootable(100, [-8, 0, 15, 40], 6),
      { kind: 'crowd', z: 120, x: 0, count: 22 },
      pair(134, atk(1.8), add(18)),
      single(140, atk(1.4)),
      single(146, weapon('mg')),
      { kind: 'boss', z: 154, hp: 5600, name: '弩炮塔' },
      { kind: 'finish', z: 162 },
    ],
  },
  {
    id: 6,
    name: '金色救援',
    nameEn: 'Golden Rescue',
    startCount: 6,
    events: [
      pair(16, add(14), mul(2)),
      { kind: 'rescue', z: 38, x: 2.2, characterId: 'captain', hp: 40 },
      { kind: 'crowd', z: 56, x: -1, count: 16 },
      pair(74, add(50), mul(3)),
      { kind: 'crate', z: 94, x: -2, hp: 48, reward: { type: 'soldiers', value: 20 } },
      { kind: 'ranged', z: 112, x: 0, count: 5, damage: 3 },
      single(120, atk(1.8)),
      single(126, rate(0.35)),
      single(132, atk(1.5)),
      single(138, weapon('pierce')),
      { kind: 'boss', z: 146, hp: 7800, name: '金库外堡' },
      { kind: 'finish', z: 154 },
    ],
  },
  {
    id: 7,
    name: '武器库',
    nameEn: 'Armory Run',
    startCount: 8,
    events: [
      pair(16, weapon('pierce'), add(16)),
      { kind: 'crowd', z: 36, x: 0, count: 20 },
      {
        kind: 'crate',
        z: 54,
        x: 0,
        hp: 70,
        reward: { type: 'weapon', weapon: 'blast' },
      },
      pair(74, atk(1.8), rate(0.5)),
      single(118, atk(1.6)),
      shootable(92, [-12, -2, 10, 40, 80], 7),
      { kind: 'obstacle', z: 110, x: 1.8, width: 2.0, damage: 8 },
      { kind: 'crowd', z: 126, x: -1.4, count: 34 },
      { kind: 'boss', z: 156, hp: 14000, name: '装甲仓库' },
      { kind: 'finish', z: 164 },
    ],
  },
  {
    id: 8,
    name: '后期乘法',
    nameEn: 'Late Multipliers',
    startCount: 10,
    events: [
      pair(16, add(50), mul(3)),
      { kind: 'crowd', z: 36, x: 0, count: 24 },
      pair(54, add(40), mul(2)),
      {
        kind: 'fork',
        z: 72,
        length: 42,
        lanes: [
          { x: -2.7, width: 2.3, events: [lanePair(88, -2.7, add(30), mul(2))] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 86, x: 0, count: 52 },
              single(102, mul(3, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 90, x: 2.7, hp: 80, reward: { type: 'rate', value: 0.6 } }],
          },
        ],
      },
      { kind: 'ranged', z: 128, x: 0, count: 8, damage: 4 },
      { kind: 'crowd', z: 142, x: 0, count: 150 },
      single(146, rate(0.4)),
      single(150, atk(2)),
      single(154, weapon('pierce')),
      single(158, atk(1.6)),
      { kind: 'boss', z: 168, hp: 62000, name: '双塔要塞' },
      { kind: 'finish', z: 176 },
    ],
  },
  {
    id: 9,
    name: '混合战线',
    nameEn: 'Mixed Front',
    startCount: 12,
    events: [
      shootable(18, [-15, -5, 10, 35, 70], 6),
      { kind: 'crowd', z: 38, x: -1.5, count: 18 },
      { kind: 'ranged', z: 54, x: 1.8, count: 5, damage: 3 },
      pair(72, add(36), mul(3)),
      { kind: 'obstacle', z: 88, x: -2, width: 2.1, damage: 10 },
      { kind: 'obstacle', z: 88, x: 2, width: 2.1, damage: 10 },
      pair(106, weapon('spread'), mul(2)),
      { kind: 'crate', z: 124, x: 0, hp: 90, reward: { type: 'soldiers', value: 30 } },
      { kind: 'crowd', z: 142, x: 0, count: 220 },
      { kind: 'ranged', z: 156, x: -1.4, count: 8, damage: 5 },
      single(158, rate(0.4)),
      single(162, atk(2.2)),
      single(166, weapon('blast')),
      single(170, atk(1.8)),
      { kind: 'boss', z: 182, hp: 98000, name: '夜袭指挥部' },
      { kind: 'finish', z: 190 },
    ],
  },
  {
    id: 10,
    name: '终焉城堡',
    nameEn: 'Final Keep',
    startCount: 14,
    events: [
      pair(16, add(20), mul(2)),
      { kind: 'crowd', z: 34, x: 0, count: 22 },
      pair(52, add(50), mul(3)),
      shootable(70, [-20, 0, 20, 50, 80], 7),
      {
        kind: 'fork',
        z: 90,
        length: 44,
        lanes: [
          { x: -2.7, width: 2.3, events: [single(108, add(50), -2.7, LANE_GATE_WIDTH)] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'crowd', z: 104, x: 0, count: 72 },
              single(122, mul(3, true), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 108, x: 2.7, hp: 100, reward: { type: 'weapon', weapon: 'blast' } }],
          },
        ],
      },
      { kind: 'ranged', z: 148, x: -1.6, count: 6, damage: 4 },
      { kind: 'crowd', z: 164, x: 1.2, count: 240 },
      single(172, rate(0.4)),
      single(178, atk(2.2)),
      single(186, weapon('blast')),
      single(190, atk(1.6)),
      { kind: 'boss', z: 200, hp: 110000, name: '终焉城堡' },
      { kind: 'finish', z: 210 },
    ],
  },
  {
    id: 11,
    name: '余烬走廊',
    nameEn: 'Ash Corridor',
    startCount: 16,
    events: [
      pair(16, mul(2), add(24)),
      shootable(36, [-18, -4, 12, 48, 90], 6),
      { kind: 'ranged', z: 56, x: 0, count: 7, damage: 4 },
      pair(74, add(40), mul(3)),
      { kind: 'crate', z: 94, x: -2.1, hp: 140, reward: { type: 'atk', value: 2 } },
      { kind: 'crowd', z: 112, x: 1.4, count: 210 },
      { kind: 'obstacle', z: 128, x: 0, width: 2.6, damage: 16 },
      { kind: 'ranged', z: 142, x: -1.5, count: 8, damage: 5 },
      single(146, rate(0.45)),
      pair(150, weapon('pierce'), add(28)),
      single(156, weapon('blast')),
      single(160, atk(2)),
      { kind: 'boss', z: 168, hp: 72000, name: '余烬堡' },
      { kind: 'finish', z: 176 },
    ],
  },
  {
    id: 12,
    name: '无尽前夜',
    nameEn: 'Eve of Endless',
    startCount: 18,
    events: [
      pair(16, add(50), mul(3)),
      { kind: 'crowd', z: 34, x: 0, count: 38 },
      {
        kind: 'fork',
        z: 52,
        length: 48,
        lanes: [
          { x: -2.7, width: 2.3, events: [single(72, mul(3, true), -2.7, LANE_GATE_WIDTH)] },
          {
            x: 0,
            width: 2.3,
            events: [
              { kind: 'ranged', z: 68, x: 0, count: 8, damage: 4 },
              single(88, add(40), 0, LANE_GATE_WIDTH),
            ],
          },
          {
            x: 2.7,
            width: 2.3,
            events: [{ kind: 'crate', z: 74, x: 2.7, hp: 120, reward: { type: 'weapon', weapon: 'pierce' } }],
          },
        ],
      },
      shootable(114, [-25, 0, 25, 60, 100], 7),
      { kind: 'crowd', z: 136, x: 0, count: 120 },
      pair(148, weapon('pierce'), add(24)),
      single(154, rate(0.4)),
      single(158, weapon('blast')),
      single(164, atk(3.2)),
      single(170, atk(2.4)),
      { kind: 'boss', z: 182, hp: 98000, name: '无尽前哨' },
      { kind: 'finish', z: 192 },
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
