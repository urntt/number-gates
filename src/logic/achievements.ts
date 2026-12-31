import { starTotal } from './shop.ts';
import type { SaveData } from './types.ts';

export interface AchievementDef {
  id: string;
  titleZh: string;
  titleEn: string;
  hintZh: string;
  hintEn: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-win', titleZh: '初战告捷', titleEn: 'First Win', hintZh: '通过第 1 关', hintEn: 'Clear level 1' },
  { id: 'rescue', titleZh: '金色救援', titleEn: 'Golden Rescue', hintZh: '救出黄金队长', hintEn: 'Rescue the gold captain' },
  { id: 'stars-12', titleZh: '十二星', titleEn: 'Twelve Stars', hintZh: '累计获得 12 星', hintEn: 'Earn 12 stars' },
  { id: 'campaign', titleZh: '十二关', titleEn: 'Twelve Gates', hintZh: '通过全部 12 关', hintEn: 'Clear all 12 levels' },
  { id: 'endless-600', titleZh: '无尽六百', titleEn: 'Endless 600', hintZh: '无尽模式达到 600 分', hintEn: 'Score 600 in endless' },
  { id: 'daily', titleZh: '今日挑战', titleEn: 'Daily Run', hintZh: '完成一次每日挑战', hintEn: 'Finish a daily challenge' },
  { id: 'roster', titleZh: '四人小队', titleEn: 'Four Heroes', hintZh: '收集 4 名角色', hintEn: 'Collect 4 heroes' },
  { id: 'full-roster', titleZh: '全员集结', titleEn: 'Full Roster', hintZh: '收集全部 8 名角色', hintEn: 'Collect all 8 heroes' },
];

export function evaluateAchievements(save: SaveData, dailyFinished = false): { save: SaveData; unlocked: string[] } {
  const owned = new Set(save.achievements);
  const unlocked: string[] = [];
  const grant = (id: string, ok: boolean) => {
    if (!ok || owned.has(id)) return;
    owned.add(id);
    unlocked.push(id);
  };
  grant('first-win', (save.stars['1'] ?? 0) > 0);
  grant('rescue', save.characters.includes('captain'));
  grant('stars-12', starTotal(save) >= 12);
  grant('campaign', (save.stars['12'] ?? 0) > 0);
  grant('endless-600', save.endlessBest >= 600);
  grant('daily', dailyFinished || save.dailyBest > 0);
  grant('roster', save.characters.length >= 4);
  grant('full-roster', save.characters.length >= 8);
  if (unlocked.length === 0) return { save, unlocked };
  return { save: { ...save, achievements: [...owned] }, unlocked };
}
