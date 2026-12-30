export interface GateHitbox {
  x: number;
  width: number;
}

/** Half-open tiling so paired gates meet at the midline and never both claim the same x, except the exact seam. */
export function gateContains(armyX: number, gate: GateHitbox, seamEpsilon = 0.001): boolean {
  const half = gate.width / 2;
  const left = gate.x - half;
  const right = gate.x + half;
  return armyX >= left - seamEpsilon && armyX <= right + seamEpsilon;
}

/**
 * Choose at most one gate in a row.
 * Passing the seam picks the nearer center; a true miss returns -1.
 */
export function chooseGateIndex(armyX: number, gates: readonly GateHitbox[]): number {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < gates.length; i += 1) {
    const gate = gates[i];
    if (!gate || !gateContains(armyX, gate)) continue;
    const dist = Math.abs(armyX - gate.x);
    if (dist < bestDist - 1e-6) {
      best = i;
      bestDist = dist;
    } else if (Math.abs(dist - bestDist) <= 1e-6 && armyX >= 0) {
      best = i;
    }
  }
  return best;
}

export function pairedGateLayout(roadHalf = 4.15): { leftX: number; rightX: number; width: number } {
  const width = roadHalf;
  return { leftX: -roadHalf / 2, rightX: roadHalf / 2, width };
}

/** True when every x in [minX, maxX] lands in exactly one gate of the row. */
export function gateRowCovers(
  gates: readonly GateHitbox[],
  minX: number,
  maxX: number,
  step = 0.05,
): boolean {
  if (gates.length === 0 || maxX < minX) return false;
  for (let x = minX; x <= maxX + 1e-6; x += step) {
    if (chooseGateIndex(x, gates) < 0) return false;
  }
  return chooseGateIndex(maxX, gates) >= 0;
}
