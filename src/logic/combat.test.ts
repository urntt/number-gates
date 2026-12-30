import { describe, expect, it } from 'vitest';
import { applyArmyDamage, armyDps, bossStrikeDamage, resolveBossHit, resolveCrowdClash, shotDamage } from './combat.ts';

describe('combat resolution', () => {
  it('trades crowd units 1:1 and never goes negative', () => {
    expect(resolveCrowdClash(10, 4)).toEqual({ army: 6, enemies: 0, armyLost: 4, enemiesLost: 4 });
    expect(resolveCrowdClash(3, 10)).toEqual({ army: 0, enemies: 7, armyLost: 3, enemiesLost: 3 });
    expect(resolveCrowdClash(0, 5).army).toBe(0);
    expect(resolveCrowdClash(-2, 5).enemies).toBe(5);
  });

  it('clamps damage and boss HP at zero', () => {
    expect(applyArmyDamage(8, 3)).toBe(5);
    expect(applyArmyDamage(2, 9)).toBe(0);
    expect(resolveBossHit(40, 15)).toBe(25);
    expect(resolveBossHit(10, 99)).toBe(0);
  });

  it('keeps castle strikes from scaling linearly with a longer HP bar', () => {
    expect(bossStrikeDamage(280)).toBeLessThan(8);
    expect(bossStrikeDamage(15000)).toBeLessThan(24);
    expect(bossStrikeDamage(15000)).toBeGreaterThan(bossStrikeDamage(280));
  });

  it('scales shot damage with army count and weapon', () => {
    const rifle = shotDamage({ count: 10, damage: 1, fireRate: 3, weapon: 'rifle' });
    const blast = shotDamage({ count: 10, damage: 1, fireRate: 3, weapon: 'blast' });
    expect(rifle).toBeGreaterThan(0);
    expect(blast).toBeGreaterThan(rifle);
    expect(armyDps({ count: 20, damage: 2, fireRate: 4, weapon: 'rifle' })).toBe(160);
    expect(armyDps({ count: 20, damage: 2, fireRate: 4, weapon: 'blast' })).toBeGreaterThan(armyDps({ count: 20, damage: 2, fireRate: 4, weapon: 'rifle' }) * 1.5);
    expect(armyDps({ count: 20, damage: 8, fireRate: 4, weapon: 'rifle' })).toBeGreaterThan(armyDps({ count: 20, damage: 1, fireRate: 4, weapon: 'rifle' }) * 5);
    expect(shotDamage({ count: 0, damage: 2, fireRate: 4, weapon: 'rifle' })).toBe(0);
  });
});
