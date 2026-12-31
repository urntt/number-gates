import { describe, expect, it } from 'vitest';
import { dailySeed, localDateKey } from './daily.ts';
import { evaluateAchievements } from './achievements.ts';
import { dailyBestFor, defaultSave, parseSave, recordDailyRun, resetProgress } from './save.ts';

describe('daily challenge and achievements', () => {
  it('builds the same seed for the same local date', () => {
    expect(localDateKey(new Date(2026, 11, 30))).toBe('2026-12-30');
    expect(dailySeed('2026-12-30')).toBe(dailySeed('2026-12-30'));
    expect(dailySeed('2026-12-30')).not.toBe(dailySeed('2026-12-31'));
  });

  it('keeps the daily best on its own date', () => {
    const save = recordDailyRun(defaultSave(), 120, 4, '2026-12-30');
    expect(dailyBestFor(save, '2026-12-30')).toBe(120);
    expect(dailyBestFor(save, '2026-12-31')).toBe(0);
    expect(recordDailyRun(save, 80, 1, '2026-12-30').dailyBest).toBe(120);
    expect(save.endlessBest).toBe(0);
  });

  it('unlocks achievements from campaign progress and keeps settings on reset', () => {
    const won = evaluateAchievements({ ...defaultSave(), stars: { 1: 3 }, characters: ['recruit', 'captain'] });
    expect(won.unlocked).toContain('first-win');
    expect(won.unlocked).toContain('rescue');
    const reset = resetProgress({ ...won.save, coins: 40, settings: { ...won.save.settings, lang: 'en', reducedMotion: true } });
    expect(reset.coins).toBe(0);
    expect(reset.stars).toEqual({});
    expect(reset.settings.lang).toBe('en');
    expect(reset.settings.reducedMotion).toBe(true);
    expect(parseSave(JSON.stringify({ settings: { lang: 'en' } })).settings.lang).toBe('en');
    expect(parseSave(null).settings.lang).toBe('zh');
  });
});
