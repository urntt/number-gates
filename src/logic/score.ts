export function endlessScore(distance: number, kills: number): number {
  return Math.max(0, Math.floor(distance)) + Math.max(0, Math.floor(kills));
}

export function campaignStars(remaining: number, peak: number): 1 | 2 | 3 {
  const p = Math.max(1, peak);
  const ratio = Math.max(0, remaining) / p;
  if (ratio >= 0.7) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

export function campaignCoins(kills: number, crates: number, stars: number, levelId: number, coinBonus = 0): number {
  const base = Math.max(0, kills) + crates * 6 + stars * 8 + levelId * 4;
  return Math.round(base * (1 + Math.max(0, coinBonus)));
}

export function endlessCoins(distance: number, kills: number, miniBosses: number): number {
  return Math.floor(Math.max(0, distance) / 12) + Math.max(0, kills) + miniBosses * 15;
}
