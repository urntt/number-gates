import * as THREE from 'three';
import { applyArmyDamage, resolveBossHit, resolveCrowdClash, shotDamage, volleySize, weaponShotCount } from '../logic/combat.ts';
import { ENDLESS_LOOKAHEAD, generateEndlessSegment } from '../logic/endless.ts';
import { applyGate, resolvedGate } from '../logic/gates.ts';
import { visualComposition } from '../logic/merge.ts';
import type { ArmyStats, GateDef, LevelDef, Reward, WeaponId, WorldEvent } from '../logic/types.ts';
import {
  ARMY_SPEED,
  BULLET_SPEED,
  ENEMY_BULLET_SPEED,
  MAX_BULLETS,
  MAX_ENEMIES,
  MAX_SOLDIERS,
  ROAD_HALF,
  STEER_LERP,
} from './config.ts';
import { gateTexture, makeTextTexture } from './labels.ts';
import type { GameScene } from './scene.ts';

export type RunMode = 'campaign' | 'endless';

export interface Floater {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
}

export interface WorldSnapshot {
  mode: RunMode;
  army: ArmyStats;
  peak: number;
  z: number;
  kills: number;
  coins: number;
  crates: number;
  miniBosses: number;
  progress: number;
  finished: boolean;
  failed: boolean;
  rescued: string[];
  bossHp: number | null;
  bossMax: number | null;
  levelLength: number;
}

interface LiveGate {
  id: number;
  z: number;
  x: number;
  width: number;
  gate: GateDef;
  hits: number;
  used: boolean;
  mesh: THREE.Mesh;
  lastLabel: string;
}

interface LiveFoe {
  id: number;
  z: number;
  x: number;
  count: number;
  max: number;
  ranged: boolean;
  damage: number;
  cooldown: number;
  label: THREE.Sprite;
}

interface LiveCrate {
  id: number;
  z: number;
  x: number;
  hp: number;
  maxHp: number;
  reward: Reward;
  mesh: THREE.Mesh;
  broken: boolean;
}

interface LiveObstacle {
  z: number;
  x: number;
  width: number;
  damage: number;
  hit: boolean;
  mesh: THREE.Mesh;
}

interface LiveRescue {
  z: number;
  x: number;
  hp: number;
  characterId: string;
  freed: boolean;
  mesh: THREE.Mesh;
}

interface LiveBoss {
  z: number;
  hp: number;
  maxHp: number;
  name: string;
  cooldown: number;
  mesh: THREE.Group;
  label: THREE.Sprite;
  dead: boolean;
}

interface LiveBullet {
  x: number;
  z: number;
  vx: number;
  damage: number;
  enemy: boolean;
  pierce: number;
  blast: boolean;
  hitIds: Set<number>;
}

interface LiveFork {
  z: number;
  length: number;
  lanes: { x: number; width: number }[];
}

let nextId = 1;

export class World {
  readonly army: ArmyStats;
  peak: number;
  x = 0;
  z = 0;
  kills = 0;
  coins = 0;
  crates = 0;
  miniBosses = 0;
  finished = false;
  failed = false;
  rescued: string[] = [];
  fireCd = 0;
  hurtCd = 0;
  levelLength = 100;
  mode: RunMode;
  seed = 1;
  spawnedEndless = 0;

  private gates: LiveGate[] = [];
  private foes: LiveFoe[] = [];
  private cratesLive: LiveCrate[] = [];
  private obstacles: LiveObstacle[] = [];
  private rescues: LiveRescue[] = [];
  private bosses: LiveBoss[] = [];
  private bullets: LiveBullet[] = [];
  private forks: LiveFork[] = [];
  private finishZ = 9999;
  private floaters: Floater[] = [];
  private soldierBodies: THREE.InstancedMesh;
  private soldierHeads: THREE.InstancedMesh;
  private enemyBodies: THREE.InstancedMesh;
  private playerShots: THREE.InstancedMesh;
  private enemyShots: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tierBasic = new THREE.Color('#3b82f6');
  private tierHeavy = new THREE.Color('#0f766e');
  private tierMech = new THREE.Color('#94a3b8');
  private tierGold = new THREE.Color('#f5c542');
  private root = new THREE.Group();
  private readonly view: GameScene;

  constructor(
    view: GameScene,
    stats: ArmyStats,
    mode: RunMode,
    campaign?: LevelDef,
    seed = 1,
  ) {
    this.view = view;
    this.army = { ...stats };
    this.peak = stats.count;
    this.mode = mode;
    this.seed = seed;
    view.scene.add(this.root);

    const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.28, 3, 6);
    const headGeo = new THREE.SphereGeometry(0.13, 8, 8);
    this.soldierBodies = new THREE.InstancedMesh(
      bodyGeo,
      new THREE.MeshLambertMaterial({ color: '#ffffff' }),
      MAX_SOLDIERS,
    );
    this.soldierHeads = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: '#f1d2b0' }), MAX_SOLDIERS);
    this.enemyBodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: '#c24141' }), MAX_ENEMIES);
    this.soldierBodies.frustumCulled = false;
    this.soldierHeads.frustumCulled = false;
    this.enemyBodies.frustumCulled = false;
    this.soldierBodies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIERS * 3), 3);
    this.playerShots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.08, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe08a' }),
      MAX_BULLETS,
    );
    this.enemyShots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.1, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#ff6b6b' }),
      80,
    );
    this.playerShots.frustumCulled = false;
    this.enemyShots.frustumCulled = false;
    this.root.add(this.soldierBodies, this.soldierHeads, this.enemyBodies, this.playerShots, this.enemyShots);

    if (mode === 'campaign' && campaign) {
      this.spawnEvents(campaign.events);
      this.levelLength = Math.max(...campaign.events.map((e) => (e.kind === 'fork' ? e.z + e.length : e.z)), 80);
    } else {
      this.ensureEndless();
    }
  }

  snapshot(): WorldSnapshot {
    const boss = this.bosses.find((b) => !b.dead && b.z - this.z < 22);
    return {
      mode: this.mode,
      army: { ...this.army },
      peak: this.peak,
      z: this.z,
      kills: this.kills,
      coins: this.coins,
      crates: this.crates,
      miniBosses: this.miniBosses,
      progress: this.mode === 'campaign' ? Math.min(1, this.z / this.levelLength) : this.z,
      finished: this.finished,
      failed: this.failed,
      rescued: [...this.rescued],
      bossHp: boss ? boss.hp : null,
      bossMax: boss ? boss.maxHp : null,
      levelLength: this.levelLength,
    };
  }

  takeFloaters(): Floater[] {
    const out = this.floaters;
    this.floaters = [];
    return out;
  }

  update(dt: number, targetNx: number, keyAxis: number): void {
    if (this.finished || this.failed) return;
    this.z += ARMY_SPEED * dt;
    const desired = THREE.MathUtils.clamp(targetNx * ROAD_HALF + keyAxis * 3.2 * dt * 8, -ROAD_HALF, ROAD_HALF);
    const keyNudge = keyAxis * 7.5 * dt;
    this.x = THREE.MathUtils.clamp(this.x + (desired - this.x) * Math.min(1, STEER_LERP * dt) + keyNudge, -ROAD_HALF, ROAD_HALF);
    this.constrainFork();

    this.fireCd -= dt;
    this.hurtCd -= dt;
    if (this.fireCd <= 0 && this.army.count > 0) {
      this.fire();
      this.fireCd = 1 / Math.max(0.6, this.army.fireRate);
    }

    this.updateBullets(dt);
    this.updateFoes(dt);
    this.updateBosses(dt);
    this.checkGates();
    this.checkCratesAndRescue();
    this.checkObstacles();
    this.checkCrowdClash();

    if (this.mode === 'endless') this.ensureEndless();
    if (this.army.count <= 0) {
      this.army.count = 0;
      this.failed = true;
    }
    const livingBoss = this.bosses.find((b) => !b.dead);
    if (livingBoss && this.z > livingBoss.z - 2.4) {
      this.z = livingBoss.z - 2.4;
    }
    if (this.mode === 'campaign' && this.z >= this.finishZ && this.bosses.every((b) => b.dead)) {
      this.finished = true;
    }

    this.syncVisuals();
  }

  dispose(): void {
    this.view.scene.remove(this.root);
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
  }

  private spawnEvents(events: WorldEvent[]): void {
    for (const event of events) this.spawnEvent(event);
  }

  private spawnEvent(event: WorldEvent): void {
    switch (event.kind) {
      case 'gateRow':
        for (const spawn of event.gates) this.spawnGate(event.z, spawn.x, spawn.width, spawn.gate);
        break;
      case 'crowd':
        this.spawnFoe(event.z, event.x, event.count, false, 0);
        break;
      case 'ranged':
        this.spawnFoe(event.z, event.x, event.count, true, event.damage);
        break;
      case 'crate':
        this.spawnCrate(event.z, event.x, event.hp, event.reward);
        break;
      case 'obstacle':
        this.spawnObstacle(event.z, event.x, event.width, event.damage);
        break;
      case 'rescue':
        this.spawnRescue(event.z, event.x, event.hp, event.characterId);
        break;
      case 'boss':
        this.spawnBoss(event.z, event.hp, event.name);
        break;
      case 'fork':
        this.forks.push({ z: event.z, length: event.length, lanes: event.lanes.map((l) => ({ x: l.x, width: l.width })) });
        this.spawnForkWalls(event.z, event.length);
        for (const lane of event.lanes) this.spawnEvents(lane.events);
        break;
      case 'finish':
        this.finishZ = event.z;
        this.levelLength = Math.max(this.levelLength, event.z);
        break;
      default:
        break;
    }
  }

  private spawnGate(z: number, x: number, width: number, gate: GateDef): void {
    const tex = gateTexture(gate, 0);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 2.4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
    );
    mesh.position.set(x, 1.3, z);
    mesh.rotation.y = Math.PI;
    this.root.add(mesh);
    const postMat = new THREE.MeshLambertMaterial({ color: gate.golden ? '#f5c542' : '#e5e7eb' });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), postMat);
      post.position.set(x + side * (width / 2), 1.3, z);
      this.root.add(post);
    }
    this.gates.push({ id: nextId++, z, x, width, gate, hits: 0, used: false, mesh, lastLabel: '' });
  }

  private spawnFoe(z: number, x: number, count: number, ranged: boolean, damage: number): void {
    const label = this.makeSprite(String(count), ranged ? '#7f1d1d' : '#9f1239');
    label.position.set(x, 2.1, z);
    this.root.add(label);
    this.foes.push({
      id: nextId++,
      z,
      x,
      count,
      max: count,
      ranged,
      damage,
      cooldown: 0.6,
      label,
    });
  }

  private spawnCrate(z: number, x: number, hp: number, reward: Reward): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.3, 1.3),
      new THREE.MeshLambertMaterial({ color: '#b45309' }),
    );
    mesh.position.set(x, 0.65, z);
    const tag = this.makeSprite(String(hp), '#7c2d12');
    tag.position.set(0, 1.1, 0);
    mesh.add(tag);
    this.root.add(mesh);
    this.cratesLive.push({ id: nextId++, z, x, hp, maxHp: hp, reward, mesh, broken: false });
  }

  private spawnObstacle(z: number, x: number, width: number, damage: number): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 1.1, 0.7),
      new THREE.MeshLambertMaterial({ color: '#44403c' }),
    );
    mesh.position.set(x, 0.55, z);
    this.root.add(mesh);
    this.obstacles.push({ z, x, width, damage, hit: false, mesh });
  }

  private spawnRescue(z: number, x: number, hp: number, characterId: string): void {
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, 0.5, 4, 8),
      new THREE.MeshLambertMaterial({ color: '#f5c542' }),
    );
    mesh.position.set(x, 0.7, z);
    const tag = this.makeSprite(String(hp), '#854d0e');
    tag.position.set(0, 1.1, 0);
    mesh.add(tag);
    this.root.add(mesh);
    this.rescues.push({ z, x, hp, characterId, freed: false, mesh });
  }

  private spawnBoss(z: number, hp: number, name: string): void {
    const group = new THREE.Group();
    const keep = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 2.2), new THREE.MeshLambertMaterial({ color: '#7f1d1d' }));
    keep.position.y = 1.3;
    const towerL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.4, 0.8), new THREE.MeshLambertMaterial({ color: '#991b1b' }));
    towerL.position.set(-1.5, 1.7, 0);
    const towerR = towerL.clone();
    towerR.position.x = 1.5;
    group.add(keep, towerL, towerR);
    group.position.set(0, 0, z);
    const label = this.makeSprite(`${name} ${hp}`, '#450a0a');
    label.position.set(0, 3.6, 0);
    group.add(label);
    this.root.add(group);
    this.bosses.push({ z, hp, maxHp: hp, name, cooldown: 1.4, mesh: group, label, dead: false });
    this.levelLength = Math.max(this.levelLength, z + 8);
  }

  private spawnForkWalls(z: number, length: number): void {
    const mat = new THREE.MeshLambertMaterial({ color: '#334155' });
    for (const x of [-1.35, 1.35]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, length), mat);
      wall.position.set(x, 0.6, z + length / 2);
      this.root.add(wall);
    }
  }

  private makeSprite(text: string, bg: string): THREE.Sprite {
    const tex = makeTextTexture(text, { bg, fg: '#ffffff' });
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.6, 1.6, 1);
    return sprite;
  }

  private refreshSprite(sprite: THREE.Sprite, text: string, bg: string): void {
    const mat = sprite.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = makeTextTexture(text, { bg, fg: '#ffffff' });
    mat.needsUpdate = true;
  }

  private fire(): void {
    const shots = volleySize(this.army.count) * weaponShotCount(this.army.weapon);
    const dmg = shotDamage(this.army);
    for (let i = 0; i < shots; i += 1) {
      if (this.bullets.filter((b) => !b.enemy).length >= MAX_BULLETS) break;
      const spread = this.army.weapon === 'spread' ? (i - (shots - 1) / 2) * 0.28 : (i - (shots - 1) / 2) * 0.08;
      this.bullets.push({
        x: this.x + spread,
        z: this.z + 0.8,
        vx: this.army.weapon === 'spread' ? spread * 1.4 : 0,
        damage: dmg,
        enemy: false,
        pierce: this.army.weapon === 'pierce' ? 4 : 1,
        blast: this.army.weapon === 'blast',
        hitIds: new Set(),
      });
    }
  }

  private updateBullets(dt: number): void {
    for (const bullet of this.bullets) {
      bullet.z += (bullet.enemy ? -ENEMY_BULLET_SPEED : BULLET_SPEED) * dt;
      bullet.x += bullet.vx * dt;
    }

    for (const bullet of this.bullets) {
      if (bullet.enemy) {
        if (Math.abs(bullet.z - this.z) < 0.55 && Math.abs(bullet.x - this.x) < 0.7 && this.hurtCd <= 0) {
          this.hurt(bullet.damage, '敌军火力');
          bullet.z = -999;
        }
        continue;
      }
      this.hitShootables(bullet);
      this.hitFoes(bullet);
      this.hitBosses(bullet);
    }

    this.bullets = this.bullets.filter((b) => b.z > this.z - 4 && b.z < this.z + 46 && b.pierce > 0);
  }

  private hitShootables(bullet: LiveBullet): void {
    for (const gate of this.gates) {
      if (gate.used || !gate.gate.shootable || bullet.hitIds.has(gate.id)) continue;
      if (Math.abs(bullet.z - gate.z) < 0.45 && Math.abs(bullet.x - gate.x) < gate.width / 2) {
        gate.hits += 1;
        bullet.hitIds.add(gate.id);
        bullet.pierce -= 1;
        this.refreshGate(gate);
        this.float(gate.x, 2.2, gate.z, formatHit(gate), '#ffe08a');
      }
    }
    for (const crate of this.cratesLive) {
      if (crate.broken || bullet.hitIds.has(crate.id)) continue;
      if (Math.abs(bullet.z - crate.z) < 0.7 && Math.abs(bullet.x - crate.x) < 0.9) {
        crate.hp -= bullet.damage;
        bullet.hitIds.add(crate.id);
        bullet.pierce -= 1;
        this.refreshSprite(crate.mesh.children[0] as THREE.Sprite, String(Math.max(0, Math.ceil(crate.hp))), '#7c2d12');
        if (crate.hp <= 0) this.breakCrate(crate);
      }
    }
    for (const rescue of this.rescues) {
      if (rescue.freed) continue;
      if (Math.abs(bullet.z - rescue.z) < 0.7 && Math.abs(bullet.x - rescue.x) < 0.7) {
        rescue.hp -= bullet.damage;
        bullet.pierce -= 1;
        this.refreshSprite(rescue.mesh.children[0] as THREE.Sprite, String(Math.max(0, Math.ceil(rescue.hp))), '#854d0e');
        if (rescue.hp <= 0) {
          rescue.freed = true;
          rescue.mesh.visible = false;
          this.rescued.push(rescue.characterId);
          this.army.count += 4;
          this.peak = Math.max(this.peak, this.army.count);
          this.float(rescue.x, 2, rescue.z, '救援成功', '#f5c542');
        }
      }
    }
  }

  private hitFoes(bullet: LiveBullet): void {
    for (const foe of this.foes) {
      if (foe.count <= 0 || bullet.hitIds.has(foe.id)) continue;
      const radius = bullet.blast ? 1.8 : 1.15;
      if (Math.abs(bullet.z - foe.z) < 0.7 && Math.abs(bullet.x - foe.x) < radius) {
        const lost = Math.max(1, Math.round(bullet.damage));
        foe.count = Math.max(0, foe.count - lost);
        this.kills += lost;
        bullet.hitIds.add(foe.id);
        bullet.pierce -= 1;
        this.refreshSprite(foe.label, String(foe.count), foe.ranged ? '#7f1d1d' : '#9f1239');
        this.float(foe.x, 2.2, foe.z, `-${lost}`, '#ffd0d0');
        if (foe.count <= 0) {
          foe.label.visible = false;
          this.coins += 1;
        }
        if (bullet.blast) {
          for (const other of this.foes) {
            if (other === foe || other.count <= 0) continue;
            if (Math.abs(other.z - foe.z) < 2.2 && Math.abs(other.x - foe.x) < 2.2) {
              other.count = Math.max(0, other.count - Math.max(1, Math.round(bullet.damage * 0.5)));
              this.refreshSprite(other.label, String(other.count), other.ranged ? '#7f1d1d' : '#9f1239');
            }
          }
        }
      }
    }
  }

  private hitBosses(bullet: LiveBullet): void {
    for (const boss of this.bosses) {
      if (boss.dead) continue;
      if (Math.abs(bullet.z - boss.z) < 1.3 && Math.abs(bullet.x) < 2.2) {
        boss.hp = resolveBossHit(boss.hp, bullet.damage);
        bullet.pierce -= 1;
        this.refreshSprite(boss.label, `${boss.name} ${Math.ceil(boss.hp)}`, '#450a0a');
        if (boss.hp <= 0) {
          boss.dead = true;
          boss.mesh.visible = false;
          this.kills += 10;
          this.coins += 12;
          if (this.mode === 'endless') this.miniBosses += 1;
          this.float(0, 3, boss.z, '城堡击破', '#f5c542');
        }
      }
    }
  }

  private updateFoes(dt: number): void {
    for (const foe of this.foes) {
      if (foe.count <= 0) continue;
      if (foe.ranged) {
        foe.cooldown -= dt;
        if (foe.z - this.z < 18 && foe.z > this.z + 3 && foe.cooldown <= 0) {
          this.bullets.push({
            x: foe.x,
            z: foe.z - 0.4,
            vx: (this.x - foe.x) * 0.15,
            damage: foe.damage,
            enemy: true,
            pierce: 1,
            blast: false,
            hitIds: new Set(),
          });
          foe.cooldown = 1.25;
        }
      } else if (foe.z > this.z) {
        foe.z -= 3.4 * dt;
        foe.label.position.z = foe.z;
      }
    }
  }

  private updateBosses(dt: number): void {
    for (const boss of this.bosses) {
      if (boss.dead) continue;
      if (boss.z - this.z < 10) {
        boss.cooldown -= dt;
        if (boss.cooldown <= 0) {
          this.hurt(Math.max(2, Math.round(boss.maxHp / 80)), '城堡炮击');
          boss.cooldown = 1.8;
        }
      }
    }
  }

  private checkGates(): void {
    for (const gate of this.gates) {
      if (gate.used) continue;
      if (this.z >= gate.z - 0.2) {
        gate.used = true;
        gate.mesh.visible = false;
        if (Math.abs(this.x - gate.x) <= gate.width / 2 + 0.15) {
          const before = this.army.count;
          const next = applyGate(this.army, gate.gate, gate.hits);
          this.army.count = next.count;
          this.army.damage = next.damage;
          this.army.fireRate = next.fireRate;
          this.army.weapon = next.weapon;
          this.peak = Math.max(this.peak, this.army.count);
          const live = resolvedGate(gate.gate, gate.hits);
          this.float(gate.x, 2.4, gate.z, formatGatePass(live, this.army.count - before), '#ffffff');
        }
      }
    }
  }

  private checkCratesAndRescue(): void {
    for (const crate of this.cratesLive) {
      if (!crate.broken && this.z > crate.z + 1.2) {
        crate.broken = true;
        crate.mesh.visible = false;
      }
    }
  }

  private checkObstacles(): void {
    for (const obs of this.obstacles) {
      if (obs.hit) continue;
      if (Math.abs(this.z - obs.z) < 0.6 && Math.abs(this.x - obs.x) < obs.width / 2 + 0.3) {
        obs.hit = true;
        this.hurt(obs.damage, '障碍');
      }
    }
  }

  private checkCrowdClash(): void {
    for (const foe of this.foes) {
      if (foe.count <= 0 || foe.ranged) continue;
      if (Math.abs(foe.z - this.z) < 0.85 && Math.abs(foe.x - this.x) < 1.5) {
        const result = resolveCrowdClash(this.army.count, foe.count);
        this.kills += result.enemiesLost;
        this.army.count = result.army;
        foe.count = result.enemies;
        this.refreshSprite(foe.label, String(foe.count), '#9f1239');
        if (foe.count <= 0) foe.label.visible = false;
        this.float(this.x, 2, this.z, `-${result.armyLost}`, '#ff8a8a');
        this.view.addShake(0.25);
      }
    }
  }

  private breakCrate(crate: LiveCrate): void {
    crate.broken = true;
    crate.mesh.visible = false;
    this.crates += 1;
    this.coins += 6;
    this.applyReward(crate.reward, crate.x, crate.z);
    this.view.addShake(0.2);
  }

  private applyReward(reward: Reward, x: number, z: number): void {
    if (reward.type === 'soldiers') {
      this.army.count += reward.value;
      this.float(x, 2, z, `+${reward.value}`, '#3ddc84');
    } else if (reward.type === 'weapon') {
      this.army.weapon = reward.weapon;
      this.float(x, 2, z, weaponName(reward.weapon), '#c4b5fd');
    } else if (reward.type === 'atk') {
      this.army.damage += reward.value;
      this.float(x, 2, z, `攻击+${reward.value.toFixed(1)}`, '#c4b5fd');
    } else if (reward.type === 'rate') {
      this.army.fireRate += reward.value;
      this.float(x, 2, z, `射速+${reward.value.toFixed(1)}`, '#c4b5fd');
    } else if (reward.type === 'coins') {
      this.coins += reward.value;
    } else if (reward.type === 'character') {
      this.rescued.push(reward.id);
    }
    this.peak = Math.max(this.peak, this.army.count);
  }

  private hurt(amount: number, _reason: string): void {
    if (this.hurtCd > 0) return;
    this.army.count = applyArmyDamage(this.army.count, amount);
    this.hurtCd = 0.35;
    this.view.addShake(0.3);
    this.float(this.x, 2, this.z, `-${amount}`, '#ff8a8a');
  }

  private constrainFork(): void {
    const fork = this.forks.find((f) => this.z >= f.z && this.z <= f.z + f.length);
    if (!fork) return;
    let best = fork.lanes[0];
    for (const lane of fork.lanes) {
      if (!best || Math.abs(this.x - lane.x) < Math.abs(this.x - best.x)) best = lane;
    }
    if (best) {
      this.x = THREE.MathUtils.clamp(this.x, best.x - best.width / 2, best.x + best.width / 2);
    }
  }

  private ensureEndless(): void {
    const need = Math.floor(this.z / 32) + ENDLESS_LOOKAHEAD;
    while (this.spawnedEndless <= need) {
      const segment = generateEndlessSegment(this.seed, this.spawnedEndless);
      this.spawnEvents(segment.events);
      this.spawnedEndless += 1;
      this.levelLength = segment.zStart + segment.length;
    }
  }

  private refreshGate(gate: LiveGate): void {
    const mat = gate.mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.map = gateTexture(gate.gate, gate.hits);
    mat.needsUpdate = true;
  }

  private float(x: number, y: number, z: number, text: string, color: string): void {
    this.floaters.push({ x, y, z, text, color });
  }

  private syncVisuals(): void {
    const units = visualComposition(this.army.count, 8).slice(0, MAX_SOLDIERS);
    for (let i = 0; i < MAX_SOLDIERS; i += 1) {
      const unit = units[i];
      if (!unit) {
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -10, 0);
      } else {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const scale = unit.tier === 'giant' ? 2.5 : unit.tier === 'mech' ? 1.9 : unit.tier === 'heavy' ? 1.45 : 1;
        const color =
          unit.tier === 'giant' ? this.tierGold : unit.tier === 'mech' ? this.tierMech : unit.tier === 'heavy' ? this.tierHeavy : this.tierBasic;
        this.soldierBodies.setColorAt(i, color);
        this.dummy.position.set(this.x + (col - 2.5) * 0.38 * scale, 0.38 * scale, this.z - row * 0.42);
        this.dummy.scale.setScalar(scale);
      }
      this.dummy.updateMatrix();
      this.soldierBodies.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.y += 0.38 * (this.dummy.scale.x || 1);
      this.dummy.updateMatrix();
      this.soldierHeads.setMatrixAt(i, this.dummy.matrix);
    }
    this.soldierBodies.instanceMatrix.needsUpdate = true;
    if (this.soldierBodies.instanceColor) this.soldierBodies.instanceColor.needsUpdate = true;
    this.soldierHeads.instanceMatrix.needsUpdate = true;

    let ei = 0;
    for (const foe of this.foes) {
      if (foe.count <= 0) continue;
      const shown = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(foe.count))));
      for (let i = 0; i < shown && ei < MAX_ENEMIES; i += 1) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        this.dummy.position.set(foe.x + (col - 1.5) * 0.4, 0.46, foe.z + row * 0.4);
        this.dummy.scale.setScalar(1.25);
        this.dummy.updateMatrix();
        this.enemyBodies.setMatrixAt(ei, this.dummy.matrix);
        ei += 1;
      }
      foe.label.position.set(foe.x, 2.1, foe.z);
    }
    for (; ei < MAX_ENEMIES; ei += 1) {
      this.dummy.scale.setScalar(0);
      this.dummy.position.set(0, -10, 0);
      this.dummy.updateMatrix();
      this.enemyBodies.setMatrixAt(ei, this.dummy.matrix);
    }
    this.enemyBodies.instanceMatrix.needsUpdate = true;

    let pi = 0;
    let eiB = 0;
    for (const bullet of this.bullets) {
      this.dummy.scale.setScalar(1);
      this.dummy.position.set(bullet.x, 0.7, bullet.z);
      this.dummy.updateMatrix();
      if (bullet.enemy) {
        if (eiB < 80) this.enemyShots.setMatrixAt(eiB++, this.dummy.matrix);
      } else if (pi < MAX_BULLETS) {
        this.playerShots.setMatrixAt(pi++, this.dummy.matrix);
      }
    }
    for (; pi < MAX_BULLETS; pi += 1) {
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.playerShots.setMatrixAt(pi, this.dummy.matrix);
    }
    for (; eiB < 80; eiB += 1) {
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.enemyShots.setMatrixAt(eiB, this.dummy.matrix);
    }
    this.playerShots.instanceMatrix.needsUpdate = true;
    this.enemyShots.instanceMatrix.needsUpdate = true;
  }
}

function formatHit(gate: LiveGate): string {
  return resolvedGate(gate.gate, gate.hits).value >= 0
    ? `+${resolvedGate(gate.gate, gate.hits).value}`
    : `${resolvedGate(gate.gate, gate.hits).value}`;
}

function formatGatePass(gate: GateDef, delta: number): string {
  if (gate.op === 'add' || gate.op === 'sub' || gate.op === 'mul' || gate.op === 'div') {
    return delta >= 0 ? `+${delta}` : `${delta}`;
  }
  if (gate.op === 'atk') return '攻击提升';
  if (gate.op === 'rate') return '射速提升';
  return '武器升级';
}

function weaponName(weapon: WeaponId): string {
  if (weapon === 'spread') return '散射';
  if (weapon === 'pierce') return '穿透';
  if (weapon === 'blast') return '爆破';
  return '步枪';
}
