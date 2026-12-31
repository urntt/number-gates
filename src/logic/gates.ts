import type { ArmyStats, GateDef, GateOp, WeaponId } from './types.ts';

export const WEAPON_ORDER: WeaponId[] = ['rifle', 'spread', 'mg', 'pierce', 'blast'];

export function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.floor(count));
}

export function applyCountOp(count: number, op: GateOp, value: number): number {
  const n = clampCount(count);
  const v = Number.isFinite(value) ? value : 0;

  switch (op) {
    case 'add':
      return clampCount(n + v);
    case 'sub':
      return clampCount(n - v);
    case 'mul':
      return clampCount(n * v);
    case 'div': {
      const d = Math.max(1, Math.floor(Math.abs(v) || 1));
      return clampCount(n / d);
    }
    case 'atk':
    case 'rate':
    case 'weapon':
      return n;
    default:
      return n;
  }
}

export function shootableStageIndex(hits: number, hitsPerStage: number, stageCount: number): number {
  if (stageCount <= 0) return 0;
  const per = Math.max(1, Math.floor(hitsPerStage));
  const stage = Math.floor(Math.max(0, hits) / per);
  return Math.min(stageCount - 1, stage);
}

export function shootableValue(gate: GateDef, hits: number): number {
  if (!gate.shootable || gate.shootable.stages.length === 0) {
    return gate.value;
  }
  const idx = shootableStageIndex(hits, gate.shootable.hitsPerStage, gate.shootable.stages.length);
  return gate.shootable.stages[idx] ?? gate.value;
}

export function shootableProgress(gate: GateDef, hits: number): number {
  if (!gate.shootable || gate.shootable.stages.length <= 1) return 1;
  const per = Math.max(1, gate.shootable.hitsPerStage);
  const maxHits = per * (gate.shootable.stages.length - 1);
  return Math.min(1, Math.max(0, hits) / maxHits);
}

export function applyShotToGate(gate: GateDef, hits: number, shots = 1): { hits: number; value: number } {
  const nextHits = Math.max(0, hits) + Math.max(0, shots);
  return { hits: nextHits, value: shootableValue(gate, nextHits) };
}

export function resolvedGate(gate: GateDef, hits: number): GateDef {
  if (!gate.shootable) return gate;
  return { ...gate, value: shootableValue(gate, hits) };
}

export function applyGate(stats: ArmyStats, gate: GateDef, hits = 0): ArmyStats {
  const live = resolvedGate(gate, hits);
  const next: ArmyStats = { ...stats, count: clampCount(stats.count) };

  switch (live.op) {
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
      next.count = applyCountOp(next.count, live.op, live.value);
      break;
    case 'atk':
      next.damage = Math.max(0.1, next.damage + live.value);
      break;
    case 'rate':
      next.fireRate = Math.max(0.4, next.fireRate + live.value);
      break;
    case 'weapon':
      if (live.weapon) next.weapon = live.weapon;
      break;
    default:
      break;
  }

  next.count = clampCount(next.count);
  return next;
}

export function formatGateLabel(gate: GateDef, hits = 0, lang: 'zh' | 'en' = 'zh'): string {
  const live = resolvedGate(gate, hits);
  switch (live.op) {
    case 'add':
      return live.value >= 0 ? `+${live.value}` : `${live.value}`;
    case 'sub':
      return `-${Math.abs(live.value)}`;
    case 'mul':
      return `×${live.value}`;
    case 'div':
      return `÷${live.value}`;
    case 'atk':
      return `${lang === 'en' ? 'ATK' : '攻'}+${formatStat(live.value)}`;
    case 'rate':
      return `${lang === 'en' ? 'SPD' : '速'}+${formatStat(live.value)}`;
    case 'weapon':
      return weaponLabel(live.weapon ?? 'spread', lang);
    default:
      return '?';
  }
}

function formatStat(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function weaponLabel(weapon: WeaponId, lang: 'zh' | 'en' = 'zh'): string {
  if (lang === 'en') {
    switch (weapon) {
      case 'spread':
        return 'Twin';
      case 'mg':
        return 'MG';
      case 'pierce':
        return 'Laser';
      case 'blast':
        return 'Rocket';
      default:
        return 'Rifle';
    }
  }
  switch (weapon) {
    case 'spread':
      return '双持';
    case 'mg':
      return '机枪';
    case 'pierce':
      return '激光';
    case 'blast':
      return '火箭';
    default:
      return '步枪';
  }
}

export function isNonNegativeGate(gate: GateDef): boolean {
  if (gate.shootable && gate.shootable.stages.length > 0) {
    const best = Math.max(...gate.shootable.stages);
    if (gate.op === 'add' || gate.op === 'sub') return best >= 0;
    if (gate.op === 'mul') return best >= 1;
    if (gate.op === 'div') return best <= 1;
  }
  switch (gate.op) {
    case 'add':
      return gate.value >= 0;
    case 'sub':
      return gate.value <= 0;
    case 'mul':
      return gate.value >= 1;
    case 'div':
      return gate.value <= 1;
    case 'atk':
    case 'rate':
    case 'weapon':
      return true;
    default:
      return false;
  }
}

export function isCountReducingGate(gate: GateDef, hits = 0): boolean {
  const live = resolvedGate(gate, hits);
  if (live.op === 'sub') return live.value > 0;
  if (live.op === 'add') return live.value < 0;
  if (live.op === 'div') return live.value > 1;
  if (live.op === 'mul') return live.value < 1;
  return false;
}

/** Classic +50 vs ×3 comparison used by level design and tests. */
export function compareAddVsMul(count: number, add: number, mul: number): {
  addResult: number;
  mulResult: number;
  winner: 'add' | 'mul' | 'tie';
} {
  const addResult = applyCountOp(count, 'add', add);
  const mulResult = applyCountOp(count, 'mul', mul);
  let winner: 'add' | 'mul' | 'tie' = 'tie';
  if (addResult > mulResult) winner = 'add';
  if (mulResult > addResult) winner = 'mul';
  return { addResult, mulResult, winner };
}
