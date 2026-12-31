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
  { id: 'grass', titleZh: '草地肃清', titleEn: 'Grass Cleared', hintZh: '通过第 3 关', hintEn: 'Clear level 3' },
  { id: 'desert', titleZh: '沙漠行军', titleEn: 'Desert March', hintZh: '通过第 6 关', hintEn: 'Clear level 6' },
  { id: 'snow', titleZh: '雪原突破', titleEn: 'Snow Break', hintZh: '通过第 9 关', hintEn: 'Clear level 9' },
  { id: 'night', titleZh: '夜战凯旋', titleEn: 'Night Victory', hintZh: '通过第 10 关', hintEn: 'Clear level 10' },
  { id: 'campaign', titleZh: '十二关', titleEn: 'Twelve Gates', hintZh: '通过全部 12 关', hintEn: 'Clear all 12 levels' },
  { id: 'three-star', titleZh: '完美一役', titleEn: 'Perfect Line', hintZh: '任意关卡获得 3 星', hintEn: 'Earn 3 stars on any level' },
  { id: 'stars-12', titleZh: '十二星', titleEn: 'Twelve Stars', hintZh: '累计获得 12 星', hintEn: 'Earn 12 stars' },
  { id: 'stars-36', titleZh: '满天星', titleEn: 'Full Sky', hintZh: '累计获得 36 星', hintEn: 'Earn 36 stars' },
  { id: 'rescue', titleZh: '金色救援', titleEn: 'Golden Rescue', hintZh: '救出黄金队长', hintEn: 'Rescue the gold captain' },
  { id: 'sapper', titleZh: '工兵归队', titleEn: 'Sapper Home', hintZh: '救出拆箱工兵', hintEn: 'Rescue the sapper' },
  { id: 'endless-200', titleZh: '无尽起步', titleEn: 'Endless Start', hintZh: '无尽模式达到 200 分', hintEn: 'Score 200 in endless' },
  { id: 'endless-600', titleZh: '无尽六百', titleEn: 'Endless 600', hintZh: '无尽模式达到 600 分', hintEn: 'Score 600 in endless' },
  { id: 'daily', titleZh: '今日挑战', titleEn: 'Daily Run', hintZh: '完成一次每日挑战', hintEn: 'Finish a daily challenge' },
  { id: 'roster', titleZh: '四人小队', titleEn: 'Four Heroes', hintZh: '收集 4 名角色', hintEn: 'Collect 4 heroes' },
  { id: 'full-roster', titleZh: '全员集结', titleEn: 'Full Roster', hintZh: '收集全部 8 名角色', hintEn: 'Collect all 8 heroes' },
  { id: 'shop-max', titleZh: '满级军需', titleEn: 'Max Supply', hintZh: '任意商店升级达到满级', hintEn: 'Max any shop upgrade' },
  { id: 'ace', titleZh: '王牌入列', titleEn: 'Ace Recruited', hintZh: '解锁王牌射手', hintEn: 'Unlock the ace' },
  { id: 'twin', titleZh: '双持上手', titleEn: 'Twin Guns', hintZh: '装备过双持', hintEn: 'Reach the twin guns' },
  { id: 'rocket', titleZh: '火箭齐射', titleEn: 'Rocket Volley', hintZh: '装备过火箭', hintEn: 'Reach the rocket launcher' },
  { id: 'army-200', titleZh: '两百大军', titleEn: 'Army of 200', hintZh: '单局兵力达到 200', hintEn: 'Reach 200 troops in one run' },
  { id: 'army-1200', titleZh: '千军万马', titleEn: 'Army of 1200', hintZh: '单局兵力达到 1200', hintEn: 'Reach 1200 troops in one run' },
];

function cleared(save: SaveData, id: number): boolean {
  return (save.stars[String(id)] ?? 0) > 0;
}

export function evaluateAchievements(save: SaveData, dailyFinished = false): { save: SaveData; unlocked: string[] } {
  const owned = new Set(save.achievements);
  const unlocked: string[] = [];
  const grant = (id: string, ok: boolean) => {
    if (!ok || owned.has(id)) return;
    owned.add(id);
    unlocked.push(id);
  };
  const stars = starTotal(save);
  grant('first-win', cleared(save, 1));
  grant('grass', cleared(save, 3));
  grant('desert', cleared(save, 6));
  grant('snow', cleared(save, 9));
  grant('night', cleared(save, 10));
  grant('campaign', cleared(save, 12));
  grant('three-star', Object.values(save.stars).some((value) => value >= 3));
  grant('stars-12', stars >= 12);
  grant('stars-36', stars >= 36);
  grant('rescue', save.characters.includes('captain'));
  grant('sapper', save.characters.includes('sapper'));
  grant('endless-200', save.endlessBest >= 200);
  grant('endless-600', save.endlessBest >= 600);
  grant('daily', dailyFinished || save.dailyBest > 0);
  grant('roster', save.characters.length >= 4);
  grant('full-roster', save.characters.length >= 8);
  grant('shop-max', save.upgrades.startCount >= 8 || save.upgrades.damage >= 8 || save.upgrades.fireRate >= 8);
  grant('ace', save.characters.includes('ace'));
  grant('twin', save.bestWeapon === 'spread' || save.bestWeapon === 'mg' || save.bestWeapon === 'pierce' || save.bestWeapon === 'blast');
  grant('rocket', save.bestWeapon === 'blast');
  grant('army-200', save.peakArmy >= 200);
  grant('army-1200', save.peakArmy >= 1200);
  if (unlocked.length === 0) return { save, unlocked };
  return { save: { ...save, achievements: [...owned] }, unlocked };
}
