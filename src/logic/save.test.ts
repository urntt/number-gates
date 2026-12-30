import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, recordCampaignWin, recordEndlessRun } from './save.ts';
import { buyUpgrade, canBuyUpgrade, grantMilestoneCharacters, startingArmy } from './shop.ts';
import { campaignStars, endlessScore } from './score.ts';

describe('save, shop, and score', () => {
  it('parses corrupt saves back to defaults', () => {
    expect(parseSave(null).unlockedLevel).toBe(1);
    expect(parseSave('{nope').coins).toBe(0);
    expect(parseSave(JSON.stringify({ coins: 12, endlessBest: 90 })).endlessBest).toBe(90);
    expect(parseSave(JSON.stringify({ muted: true })).settings.sfx).toBe(false);
    expect(parseSave(JSON.stringify({ settings: { quality: 'low', music: false } })).settings.quality).toBe('low');
  });

  it('records campaign unlocks and endless best scores', () => {
    const save = defaultSave();
    const won = recordCampaignWin(save, 1, 3, 20, 12);
    expect(won.unlockedLevel).toBe(2);
    expect(won.stars['1']).toBe(3);
    expect(won.coins).toBe(20);
    const endless = recordEndlessRun(won, 140, 9);
    expect(endless.endlessBest).toBe(140);
    expect(recordEndlessRun(endless, 80, 1).endlessBest).toBe(140);
  });

  it('buys upgrades only when affordable', () => {
    const poor = defaultSave();
    expect(canBuyUpgrade(poor, 'damage')).toBe(false);
    const rich = { ...poor, coins: 500 };
    const next = buyUpgrade(rich, 'startCount');
    expect(next.upgrades.startCount).toBe(1);
    expect(next.coins).toBeLessThan(500);
    expect(startingArmy(next, 1).count).toBe(2);
  });

  it('unlocks milestone characters from stars and endless score', () => {
    const starred = grantMilestoneCharacters({
      ...defaultSave(),
      stars: { 1: 3, 2: 3, 3: 3, 4: 3 },
    });
    expect(starred.characters).toContain('medic');
    expect(starred.characters).not.toContain('ace');
    const endless = grantMilestoneCharacters({ ...defaultSave(), endlessBest: 600 });
    expect(endless.characters).toContain('scout');
    expect(startingArmy({ ...defaultSave(), selectedCharacter: 'ranger', characters: ['recruit', 'ranger'] }, 4).count).toBe(6);
  });

  it('scores endless runs as distance plus kills', () => {
    expect(endlessScore(120.8, 15)).toBe(135);
    expect(campaignStars(80, 100)).toBe(3);
    expect(campaignStars(40, 100)).toBe(2);
    expect(campaignStars(10, 100)).toBe(1);
  });
});
