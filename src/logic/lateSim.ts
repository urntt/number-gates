import { armyDps } from './combat.ts';
import { applyGate } from './gates.ts';
import { getLevel } from './levels.ts';
import { startingArmy } from './shop.ts';
import type { ArmyStats, GateDef, SaveData, WorldEvent } from './types.ts';
import { simulateBossFight } from './bossFight.ts';

export type LateStrategy = 'optimal' | 'mul';

export interface LateSimResult {
  win: boolean;
  count: number;
  damage: number;
}

const ROAD_SPEED = 9.4;

function baseSave(maxed: boolean): SaveData {
  return {
    coins: 0,
    unlockedLevel: 12,
    stars: {},
    upgrades: maxed ? { startCount: 8, damage: 8, fireRate: 8 } : { startCount: 0, damage: 0, fireRate: 0 },
    characters: ['recruit'],
    selectedCharacter: 'recruit',
    endlessBest: 0,
    dailyBest: 0,
    dailyDate: '',
    peakArmy: 0,
    bestWeapon: 'rifle',
    achievements: [],
    muted: false,
    settings: { sfx: false, music: false, vibration: false, quality: 'low', lang: 'zh', reducedMotion: true, colorblind: true },
    tutorialDone: true,
  };
}

function pickGate(gates: GateDef[], army: ArmyStats, strategy: LateStrategy): GateDef {
  if (strategy === 'mul') {
    return gates.find((gate) => gate.op === 'mul') ?? gates.find((gate) => gate.op === 'add') ?? gates[0]!;
  }
  let best = gates[0]!;
  let bestScore = -Infinity;
  for (const gate of gates) {
    const next = applyGate(army, gate, gate.shootable ? 99 : 0);
    const score = next.count * 10 + next.damage * 8 + next.fireRate + (gate.op === 'weapon' ? 12 : 0);
    if (score > bestScore) {
      best = gate;
      bestScore = score;
    }
  }
  return best;
}

function shootCrowd(army: ArmyStats, crowd: number, ranged: boolean): number {
  const reach = ranged ? 12 : crowd <= 16 ? 5.35 : 7.1;
  const seconds = reach / ROAD_SPEED;
  const armor = !ranged && crowd >= 80 ? 0.34 : 1;
  const killed = Math.min(crowd, Math.floor(armyDps(army) * seconds * (ranged ? 0.62 : 0.7) * armor));
  const left = Math.max(0, crowd - killed);
  if (ranged) return Math.max(0, army.count - Math.ceil(left * 0.28));
  const clashLoss = Math.ceil(left * (crowd >= 80 ? 0.82 : 0.74));
  return Math.max(0, army.count - clashLoss);
}

function walk(events: WorldEvent[], army: ArmyStats, strategy: LateStrategy): ArmyStats {
  const ordered = [...events].sort((a, b) => a.z - b.z);
  let stats = { ...army };
  for (const event of ordered) {
    if (stats.count <= 0) break;
    if (event.kind === 'gateRow') {
      const gate = pickGate(
        event.gates.map((item) => item.gate),
        stats,
        strategy,
      );
      stats = applyGate(stats, gate, gate.shootable ? 99 : 0);
    } else if (event.kind === 'crowd' || event.kind === 'ranged') {
      stats = { ...stats, count: shootCrowd(stats, event.count, event.kind === 'ranged') };
    } else if (event.kind === 'crate' && event.reward.type === 'soldiers') {
      stats = { ...stats, count: stats.count + event.reward.value };
    } else if (event.kind === 'crate' && event.reward.type === 'atk') {
      stats = { ...stats, damage: stats.damage + event.reward.value };
    } else if (event.kind === 'crate' && event.reward.type === 'rate') {
      stats = { ...stats, fireRate: stats.fireRate + event.reward.value };
    } else if (event.kind === 'crate' && event.reward.type === 'weapon') {
      stats = { ...stats, weapon: event.reward.weapon };
    } else if (event.kind === 'obstacle') {
      stats = { ...stats, count: Math.max(0, stats.count - event.damage) };
    } else if (event.kind === 'fork') {
      const lanes = event.lanes.map((lane) => ({ lane, end: walk(lane.events, stats, strategy) }));
      if (strategy === 'mul') {
        const mulLane = lanes.find((item) => item.lane.events.some((entry) => entry.kind === 'gateRow' && entry.gates.some((gate) => gate.gate.op === 'mul')));
        stats = (mulLane ?? lanes[0]!).end;
      } else {
        stats = lanes.reduce((best, item) => (item.end.count > best.count ? item.end : best), lanes[0]!.end);
      }
    } else if (event.kind === 'boss') {
      const fight = simulateBossFight(stats, event.hp);
      stats = { ...stats, count: fight.win ? fight.remaining : 0 };
    }
  }
  return stats;
}

export function simulateLateLevel(levelId: number, strategy: LateStrategy, maxed: boolean): LateSimResult {
  const level = getLevel(levelId);
  if (!level) return { win: false, count: 0, damage: 0 };
  const start = startingArmy(baseSave(maxed), level.startCount);
  const end = walk(level.events, { ...start, weapon: 'rifle' }, strategy);
  return { win: end.count > 0, count: end.count, damage: end.damage };
}
