export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface SteerInput {
  x: number;
  dt: number;
  pointerNx: number;
  pointerActive: boolean;
  keyAxis: number;
  roadHalf: number;
  keySpeed?: number;
  lerp?: number;
}

/** Pointer sets a target while dragging; keyboard always nudges and is never pulled back to center. */
export function applySteer(input: SteerInput): number {
  const keySpeed = input.keySpeed ?? 8.4;
  const lerp = input.lerp ?? 12;
  let x = input.x;
  if (input.keyAxis !== 0) {
    x += input.keyAxis * keySpeed * input.dt;
  }
  if (input.pointerActive) {
    const target = clamp(input.pointerNx, -1, 1) * input.roadHalf;
    x += (target - x) * Math.min(1, lerp * input.dt);
  }
  return clamp(x, -input.roadHalf, input.roadHalf);
}

export function sweptOverlap(prev: number, next: number, target: number, radius: number): boolean {
  const min = Math.min(prev, next) - radius;
  const max = Math.max(prev, next) + radius;
  return target >= min && target <= max;
}
