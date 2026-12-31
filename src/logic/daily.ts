/** Local calendar date, so the daily challenge follows the player's own day. */
export function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Stable seed for one local date. Same date always builds the same endless road. */
export function dailySeed(dateKey: string): number {
  let hash = 2166136261;
  const text = `number-gates-daily:${dateKey}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}
