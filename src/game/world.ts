import * as THREE from 'three';
import { bulletHitsBoss } from '../logic/aim.ts';
import { clashRate, clashTick } from '../logic/clash.ts';
import { applyArmyDamage, bossStrikeDamage, resolveBossHit, shotDamage, volleySize, weaponShotCount } from '../logic/combat.ts';
import { ENDLESS_LOOKAHEAD, generateEndlessSegment } from '../logic/endless.ts';
import { applyGate, resolvedGate } from '../logic/gates.ts';
import { layoutArmy, layoutCrowd } from '../logic/formation.ts';
import { enemyDisplayCount, enemyShowsElite, visualComposition } from '../logic/merge.ts';
import { chooseGateIndex } from '../logic/pick.ts';
import { applySteer, sweptOverlap } from '../logic/steer.ts';
import type { ArmyStats, GateDef, LevelDef, Reward, TierId, WeaponId, WorldEvent } from '../logic/types.ts';
import { CHARACTER_SKINS, soldierGeometry, tierScale } from './characters.ts';
import {
  ARMY_SPEED,
  BULLET_SPEED,
  ENEMY_BULLET_SPEED,
  MAX_BULLETS,
  MAX_ENEMIES,
  MAX_GIANTS,
  MAX_HEAVIES,
  MAX_MECHS,
  MAX_PARTICLES,
  MAX_SOLDIERS,
  ROAD_HALF,
} from './config.ts';
import { createLabel, gateFrameColor, paintBadge, paintGate, type LabelTexture } from './labels.ts';
import { ParticleSystem } from './particles.ts';
import { animatedSoldierMaterial, bindPoseAttributes, markPoseDirty, setPose, setPoseTime } from './pose.ts';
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
  x: number;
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
  bossIntro: number;
  bossZ: number | null;
  levelLength: number;
  clashing: boolean;
}

interface LiveGate {
  id: number;
  row: number;
  z: number;
  x: number;
  width: number;
  gate: GateDef;
  hits: number;
  used: boolean;
  mesh: THREE.Group;
  panel: THREE.MeshBasicMaterial;
  label: LabelTexture;
}

interface LiveFoe {
  id: number;
  z: number;
  x: number;
  count: number;
  ranged: boolean;
  damage: number;
  cooldown: number;
  clashing: boolean;
  clashCarry: number;
  label: THREE.Sprite;
  tag: LabelTexture;
}

interface LiveCrate {
  id: number;
  z: number;
  x: number;
  hp: number;
  reward: Reward;
  mesh: THREE.Group;
  tag: LabelTexture;
  sprite: THREE.Sprite;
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
  tag: LabelTexture;
  sprite: THREE.Sprite;
}

interface LiveBoss {
  z: number;
  hp: number;
  maxHp: number;
  name: string;
  cooldown: number;
  telegraph: number;
  style: number;
  introduced: boolean;
  mesh: THREE.Group;
  tag: LabelTexture;
  sprite: THREE.Sprite;
  dead: boolean;
}

interface DyingUnit {
  x: number;
  z: number;
  vx: number;
  age: number;
  life: number;
  scale: number;
  enemy: boolean;
  phase: number;
}

interface LiveBullet {
  x: number;
  z: number;
  prevZ: number;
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
  walls: THREE.Mesh[];
}

let nextId = 1;

const TIER_LIST: TierId[] = ['basic', 'heavy', 'mech', 'giant'];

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
  autoplay = false;
  strategy: 'optimal' | 'add' | 'mul' | 'random' = 'optimal';
  private strategyRng = 1;
  private laneChoice = new Map<number, number>();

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
  private rowSeq = 1;
  private lastTier = '';
  private clashPulse = 0;
  private soldierMeshes: Record<TierId, THREE.InstancedMesh>;
  private enemyMelee: THREE.InstancedMesh;
  private enemyRanged: THREE.InstancedMesh;
  private enemyElite: THREE.InstancedMesh;
  private dying: THREE.InstancedMesh;
  private playerShots: THREE.InstancedMesh;
  private shotMat: THREE.MeshBasicMaterial;
  private enemyShots: THREE.InstancedMesh;
  private blobs: THREE.InstancedMesh;
  private time = 0;
  private recoil = 0;
  private bossIntro = 0;
  private deaths: DyingUnit[] = [];
  private poseMats: THREE.Material[] = [];
  private particles: ParticleSystem;
  private dummy = new THREE.Object3D();
  private root = new THREE.Group();
  private view: GameScene;
  private particleBudget = MAX_PARTICLES;
  private sfx: string[] = [];

  constructor(view: GameScene, stats: ArmyStats, mode: RunMode, campaign?: LevelDef, seed = 1, characterId = 'recruit') {
    this.view = view;
    this.army = { ...stats };
    this.peak = stats.count;
    this.mode = mode;
    this.seed = seed;
    view.scene.add(this.root);

    const skin = CHARACTER_SKINS[characterId] ?? CHARACTER_SKINS.recruit;
    const golden = characterId === 'captain';
    const soldierMat = animatedSoldierMaterial({ golden });
    const enemyMat = animatedSoldierMaterial({ enemy: true });
    const rangedMat = animatedSoldierMaterial({ enemy: true, ranged: true });
    this.poseMats = [soldierMat, enemyMat, rangedMat];
    this.soldierMeshes = {
      basic: this.makeCrowdMesh(soldierGeometry('basic', false, golden, skin), soldierMat, MAX_SOLDIERS),
      heavy: this.makeCrowdMesh(soldierGeometry('heavy', false, golden, skin), soldierMat, MAX_HEAVIES),
      mech: this.makeCrowdMesh(soldierGeometry('mech', false, golden, skin), soldierMat, MAX_MECHS),
      giant: this.makeCrowdMesh(soldierGeometry('giant', false, golden, skin), soldierMat, MAX_GIANTS),
    };
    this.enemyMelee = this.makeCrowdMesh(soldierGeometry('basic', true), enemyMat, MAX_ENEMIES);
    this.enemyRanged = this.makeCrowdMesh(soldierGeometry('heavy', true), rangedMat, 80);
    this.enemyElite = this.makeCrowdMesh(soldierGeometry('heavy', true), enemyMat, 24);
    this.dying = this.makeCrowdMesh(soldierGeometry('basic', true), enemyMat, 36);
    const tracer = new THREE.CylinderGeometry(0.018, 0.008, 0.85, 6);
    tracer.rotateX(Math.PI / 2);
    this.shotMat = new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.playerShots = new THREE.InstancedMesh(tracer, this.shotMat, MAX_BULLETS);
    const enemyTracer = new THREE.CylinderGeometry(0.03, 0.014, 0.48, 6);
    enemyTracer.rotateX(Math.PI / 2);
    this.enemyShots = new THREE.InstancedMesh(
      enemyTracer,
      new THREE.MeshBasicMaterial({ color: '#ff8a8a', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
      80,
    );
    this.blobs = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.28, 10),
      new THREE.MeshBasicMaterial({ color: '#1f2933', transparent: true, opacity: 0.28 }),
      MAX_SOLDIERS + 40,
    );
    this.playerShots.frustumCulled = false;
    this.enemyShots.frustumCulled = false;
    this.blobs.frustumCulled = false;
    this.blobs.rotation.x = 0;
    this.particles = new ParticleSystem(MAX_PARTICLES);
    this.root.add(
      this.soldierMeshes.basic,
      this.soldierMeshes.heavy,
      this.soldierMeshes.mech,
      this.soldierMeshes.giant,
      this.enemyMelee,
      this.enemyRanged,
      this.enemyElite,
      this.dying,
      this.playerShots,
      this.enemyShots,
      this.blobs,
      this.particles.mesh,
    );

    if (mode === 'campaign' && campaign) {
      this.spawnEvents(campaign.events);
      this.levelLength = Math.max(...campaign.events.map((e) => (e.kind === 'fork' ? e.z + e.length : e.z)), 80);
    } else {
      this.ensureEndless();
    }
  }

  setParticleBudget(count: number): void {
    this.particleBudget = count;
  }

  focusZ(): number {
    const clash = this.foes.find((f) => f.clashing && f.count > 0);
    if (clash) return this.z + 1.4;
    const boss = this.bosses.find((b) => !b.dead && b.z - this.z < 28);
    if (boss && this.bossIntro > 0) return boss.z;
    if (boss && boss.z - this.z < 24) return boss.z - 1.5;
    return this.z + 8.5;
  }

  snapshot(): WorldSnapshot {
    const boss = this.bosses.find((b) => !b.dead && b.z - this.z < 28);
    const introBoss = this.bosses.find((b) => !b.dead && b.introduced);
    return {
      mode: this.mode,
      army: { ...this.army },
      peak: this.peak,
      z: this.z,
      x: this.x,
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
      bossIntro: this.bossIntro,
      bossZ: introBoss ? introBoss.z : boss ? boss.z : null,
      levelLength: this.levelLength,
      clashing: this.foes.some((f) => f.clashing && f.count > 0),
    };
  }

  takeFloaters(): Floater[] {
    const out = this.floaters;
    this.floaters = [];
    return out;
  }

  takeSfx(): string[] {
    const out = this.sfx;
    this.sfx = [];
    return out;
  }

  setStrategy(strategy: 'optimal' | 'add' | 'mul' | 'random', seed = 1): void {
    this.strategy = strategy;
    this.strategyRng = seed >>> 0 || 1;
  }

  private nextRand(): number {
    this.strategyRng = (Math.imul(this.strategyRng, 1664525) + 1013904223) >>> 0;
    return this.strategyRng / 4294967296;
  }

  suggestX(): number {
    const fork = this.forks.find((item) => this.z < item.z + item.length && item.z - this.z < 16);
    if (fork) {
      const lane = this.pickLane(fork);
      if (lane) return lane.x;
    }
    const gate = this.gates
      .filter((g) => !g.used && g.z > this.z && g.z < this.z + 18)
      .sort((a, b) => a.z - b.z)[0];
    if (gate) {
      const row = this.gates.filter((g) => g.row === gate.row && !g.used);
      const best = this.chooseGate(row);
      if (best) return best.x;
    }
    const threat = this.foes.find((f) => f.count > 0 && f.ranged && f.z > this.z && f.z < this.z + 14);
    if (threat) return threat.x > 0 ? -2.2 : 2.2;
    const pack = this.foes.find((f) => f.count > 0 && !f.ranged && f.z > this.z && f.z < this.z + 12);
    if (pack) return pack.x;
    const boss = this.bosses.find((b) => !b.dead && b.z - this.z < 22);
    if (boss) return 0;
    const crate = this.cratesLive.find((c) => !c.broken && c.z > this.z && c.z < this.z + 16);
    if (crate) return crate.x;
    const obstacle = this.obstacles.find((o) => !o.hit && o.z > this.z && o.z < this.z + 10);
    if (obstacle) return obstacle.x > 0 ? -2.4 : 2.4;
    return this.x;
  }

  private chooseGate(row: LiveGate[]): LiveGate | undefined {
    if (row.length === 0) return undefined;
    if (this.strategy === 'random') return row[Math.floor(this.nextRand() * row.length)];
    const ranked = [...row].sort((a, b) => this.gateScore(b) - this.gateScore(a));
    return ranked[0];
  }

  private gateScore(gate: LiveGate): number {
    const preview = applyGate(this.army, gate.gate, gate.hits);
    const live = resolvedGate(gate.gate, gate.hits);
    const addLike = live.op === 'add' || live.op === 'atk' || live.op === 'rate' || live.op === 'weapon';
    if (this.strategy === 'add') return (addLike ? 100000 : 0) + preview.count;
    if (this.strategy === 'mul') return (live.op === 'mul' ? 100000 : 0) + preview.count;
    const bossSoon = this.bosses.some((boss) => !boss.dead && boss.z >= this.z && boss.z - this.z < 48);
    if (bossSoon && (live.op === 'atk' || live.op === 'rate' || live.op === 'weapon')) {
      return 80000 + preview.damage * 100 + preview.count;
    }
    return preview.count * 10 + preview.damage * 140 + preview.fireRate * 30;
  }

  private pickLane(fork: LiveFork): { x: number; width: number } | undefined {
    if (fork.lanes.length === 0) return undefined;
    const cached = this.laneChoice.get(fork.z);
    if (cached !== undefined) return fork.lanes[cached];
    let index = 0;
    if (this.strategy === 'random') index = Math.floor(this.nextRand() * fork.lanes.length);
    else if (this.strategy === 'mul') index = this.mulLaneIndex(fork);
    else if (this.strategy === 'add') index = this.addLaneIndex(fork);
    else if (this.strategy === 'optimal') index = this.bestLaneIndex(fork);
    this.laneChoice.set(fork.z, index);
    return fork.lanes[index];
  }

  private laneGates(fork: LiveFork, lane: { x: number; width: number }): LiveGate[] {
    return this.gates.filter((gate) => !gate.used && gate.z >= fork.z && gate.z <= fork.z + fork.length && Math.abs(gate.x - lane.x) < lane.width + 0.2);
  }

  private addLaneIndex(fork: LiveFork): number {
    let best = 0;
    let bestScore = -Infinity;
    fork.lanes.forEach((lane, index) => {
      const gates = this.laneGates(fork, lane);
      const addish = gates.some((gate) => {
        const live = resolvedGate(gate.gate, gate.hits);
        return live.op === 'add' || live.op === 'atk' || live.op === 'rate' || live.op === 'weapon';
      });
      const score = (addish ? 1000 : 0) - index * 0.01;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    return best;
  }

  private mulLaneIndex(fork: LiveFork): number {
    const found = fork.lanes.findIndex((lane) => this.laneGates(fork, lane).some((gate) => resolvedGate(gate.gate, gate.hits).op === 'mul'));
    return found >= 0 ? found : Math.min(1, fork.lanes.length - 1);
  }

  private bestLaneIndex(fork: LiveFork): number {
    let best = 0;
    let bestScore = -Infinity;
    fork.lanes.forEach((lane, index) => {
      const crowd = this.foes
        .filter((foe) => foe.count > 0 && foe.z >= fork.z && foe.z <= fork.z + fork.length && Math.abs(foe.x - lane.x) < lane.width)
        .reduce((sum, foe) => sum + foe.count, 0);
      const gates = this.gates.filter((gate) => !gate.used && gate.z >= fork.z && gate.z <= fork.z + fork.length && Math.abs(gate.x - lane.x) < lane.width + 0.2);
      let count = Math.max(0, this.army.count - Math.ceil(crowd * 0.45));
      for (const gate of gates) count = applyGate({ ...this.army, count }, gate.gate, gate.hits).count;
      const score = count - (crowd > this.army.count * 1.4 ? 500 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    return best;
  }

  update(dt: number, pointerNx: number, pointerActive: boolean, keyAxis: number): void {
    if (this.finished || this.failed) return;
    this.time += dt;
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.bossIntro = Math.max(0, this.bossIntro - dt);
    for (const corpse of this.deaths) corpse.age += dt;
    this.deaths = this.deaths.filter((corpse) => corpse.age < corpse.life);
    const livingBoss = this.bosses.find((b) => !b.dead);
    const blocked = Boolean(livingBoss && this.z >= livingBoss.z - 2.6);
    if (!blocked) this.z += ARMY_SPEED * dt;

    let targetNx = pointerNx;
    let active = pointerActive;
    if (this.autoplay) {
      targetNx = this.suggestX() / ROAD_HALF;
      active = true;
    }
    this.x = applySteer({
      x: this.x,
      dt,
      pointerNx: targetNx,
      pointerActive: active,
      keyAxis,
      roadHalf: ROAD_HALF,
    });
    this.constrainFork();

    this.fireCd -= dt;
    this.hurtCd -= dt;
    this.clashPulse = Math.max(0, this.clashPulse - dt * 2.4);
    if (this.fireCd <= 0 && this.army.count > 0) {
      this.fire();
      this.fireCd = 1 / Math.max(0.6, this.army.fireRate);
    }

    this.updateBullets(dt);
    this.updateFoes(dt);
    this.updateBosses(dt);
    this.fadeGates();
    this.hidePassedForks();
    this.checkGates();
    this.checkPassedProps();
    this.checkObstacles();
    this.checkCrowdClash(dt);
    this.particles.update(dt);

    if (this.mode === 'endless') this.ensureEndless();
    if (this.army.count <= 0) {
      this.army.count = 0;
      this.failed = true;
    }
    if (this.mode === 'campaign' && this.z >= this.finishZ && this.bosses.every((b) => b.dead)) {
      this.finished = true;
    }
    this.syncVisuals();
  }

  dispose(): void {
    this.view.scene.remove(this.root);
  }

  private makeCrowdMesh(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bindPoseAttributes(mesh);
    return mesh;
  }

  private spawnEvents(events: WorldEvent[]): void {
    for (const event of events) this.spawnEvent(event);
  }

  private spawnEvent(event: WorldEvent): void {
    switch (event.kind) {
      case 'gateRow': {
        const row = this.rowSeq++;
        for (const spawn of event.gates) this.spawnGate(row, event.z, spawn.x, spawn.width, spawn.gate);
        break;
      }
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
        this.forks.push({
          z: event.z,
          length: event.length,
          lanes: event.lanes.map((l) => ({ x: l.x, width: l.width })),
          walls: this.spawnForkWalls(event.z, event.length),
        });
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

  private spawnGate(row: number, z: number, x: number, width: number, gate: GateDef): void {
    const label = createLabel();
    paintGate(label, gate, 0);
    const panel = new THREE.MeshBasicMaterial({
      map: label.texture,
      transparent: true,
      depthWrite: false,
      opacity: 1,
      side: THREE.DoubleSide,
    });
    const signW = gate.shootable ? Math.min(3.15, width * 0.38) : Math.min(3.35, width * 0.62);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(signW, 0.7), panel);
    const group = new THREE.Group();
    mesh.position.set(0, 7.15, 0);
    mesh.rotation.y = Math.PI;
    group.add(mesh);
    const frame = gateFrameColor(gate);
    const frameMat = new THREE.MeshStandardMaterial({
      color: frame.color,
      roughness: 0.32,
      metalness: 0.28,
      emissive: frame.glow,
      emissiveIntensity: 0.42,
    });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.15, 0.22), frameMat);
      post.position.set(side * (width / 2), 3.58, 0);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.36), frameMat);
      cap.position.set(side * (width / 2), 7.22, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.38), frameMat);
      base.position.set(side * (width / 2), 0.08, 0);
      group.add(post, cap, base);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.16, 0.2), frameMat);
    beam.position.set(0, 7.32, 0);
    group.add(beam);
    group.position.set(x, 0, z);
    this.root.add(group);
    this.gates.push({ id: nextId++, row, z, x, width, gate, hits: 0, used: false, mesh: group, panel, label });
  }

  private spawnFoe(z: number, x: number, count: number, ranged: boolean, damage: number): void {
    const nearGate = this.gates.find((gate) => Math.abs(gate.z - z) < 2.6);
    const standZ = nearGate ? Math.max(z, nearGate.z + 4.6) : z;
    const tag = createLabel(256, 256);
    paintBadge(tag, String(count), { bg: ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false }));
    label.scale.set(1.05, 1.05, 1);
    label.position.set(x, 2.28, standZ);
    label.renderOrder = 3;
    this.root.add(label);
    this.foes.push({
      id: nextId++,
      z: standZ,
      x,
      count,
      ranged,
      damage,
      cooldown: 0.8,
      clashing: false,
      clashCarry: 0,
      label,
      tag,
    });
  }

  private spawnCrate(z: number, x: number, hp: number, reward: Reward): void {
    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 1.28, 1.28),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.48, metalness: 0.08 }),
    );
    box.position.y = 0.64;
    box.castShadow = true;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.18, 1.36),
      new THREE.MeshStandardMaterial({ color: '#fde68a', metalness: 0.45, roughness: 0.28 }),
    );
    band.position.y = 0.64;
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.34, 0.12, 1.34),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.5 }),
    );
    lid.position.y = 1.28;
    const tag = createLabel(256, 256);
    paintBadge(tag, String(hp), { bg: '#7c2d12', fg: '#fff7ed', accent: '#fde68a' });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false }));
    sprite.scale.set(1.05, 1.05, 1);
    sprite.position.set(0, 2.15, 0);
    sprite.renderOrder = 3;
    const braceMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.55 });
    for (const sx of [-0.58, 0.58]) {
      for (const sz of [-0.58, 0.58]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 0.12), braceMat);
        brace.position.set(sx, 0.66, sz);
        group.add(brace);
      }
    }
    group.add(box, band, lid, sprite);
    group.position.set(x, 0, z);
    this.root.add(group);
    this.cratesLive.push({ id: nextId++, z, x, hp, reward, mesh: group, tag, sprite, broken: false });
  }

  private spawnObstacle(z: number, x: number, width: number, damage: number): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 1.05, 0.7),
      new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.8 }),
    );
    mesh.position.set(x, 0.52, z);
    mesh.castShadow = true;
    this.root.add(mesh);
    this.obstacles.push({ z, x, width, damage, hit: false, mesh });
  }

  private spawnRescue(z: number, x: number, hp: number, characterId: string): void {
    const mesh = new THREE.Mesh(
      soldierGeometry('basic', false, true),
      new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#f59e0b', emissiveIntensity: 0.45, roughness: 0.3 }),
    );
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    const tag = createLabel(256, 256);
    paintBadge(tag, String(hp), { bg: '#854d0e', fg: '#fffbeb', accent: '#fde68a' });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true }));
    sprite.scale.set(1.15, 1.15, 1);
    sprite.position.set(0, 1.5, 0);
    mesh.add(sprite);
    this.root.add(mesh);
    this.rescues.push({ z, x, hp, characterId, freed: false, mesh, tag, sprite });
  }

  private spawnBoss(z: number, hp: number, name: string): void {
    const style = bossStyle(name);
    const group = new THREE.Group();
    const palette = BOSS_STONE[style % BOSS_STONE.length]!;
    const stone = new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.58, emissive: palette.stone, emissiveIntensity: 0.08 });
    const darkStone = new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.55, emissive: palette.pale, emissiveIntensity: 0.16 });
    const paleStone = new THREE.MeshStandardMaterial({ color: palette.pale, roughness: 0.52, emissive: palette.pale, emissiveIntensity: 0.05 });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.3, 2.8), stone);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.42, 3.2), darkStone);
    base.position.y = 0.21;
    group.add(base);
    keep.position.y = 1.55;
    keep.castShadow = true;
    const roofMat = new THREE.MeshStandardMaterial({ color: palette.banner, roughness: 0.45, emissive: palette.dark, emissiveIntensity: 0.12 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(style % 3 === 0 ? 3.15 : 2.9, style % 2 === 0 ? 1.9 : 1.55, style % 3 === 1 ? 6 : 4), roofMat);
    roof.position.y = 4.15;
    roof.rotation.y = Math.PI / 4;
    const gatehouse = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.45, 0.85), paleStone);
    gatehouse.position.set(0, 1.28, 1.62);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.75, 0.22), new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.7, emissive: '#292524', emissiveIntensity: 0.08 }));
    arch.position.set(0, 0.9, 2.08);
    const towerH = 5.1 + (style % 4) * 0.35;
    const towerL = new THREE.Mesh(
      style % 2 === 0 ? new THREE.CylinderGeometry(0.62, 0.74, towerH, 10) : new THREE.BoxGeometry(1.15, towerH, 1.15),
      darkStone,
    );
    towerL.position.set(-2.85, towerH / 2, 0.2);
    towerL.castShadow = true;
    const towerR = towerL.clone();
    towerR.position.x = 2.85;
    const capL = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.95, 8), new THREE.MeshStandardMaterial({ color: '#f5c542', roughness: 0.32, emissive: '#f59e0b', emissiveIntensity: 0.18 }));
    capL.position.set(-2.85, towerH + 0.55, 0.2);
    const capR = capL.clone();
    capR.position.set(2.85, towerH + 0.55, 0.2);
    if (style % 4 === 1) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 8), new THREE.MeshStandardMaterial({ color: '#44403c', metalness: 0.4, roughness: 0.35 }));
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(0, 2.4, 1.7);
      cannon.name = 'cannon';
      group.add(cannon);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 1.15, 0.05),
      new THREE.MeshStandardMaterial({ color: palette.banner, roughness: 0.48, emissive: palette.banner, emissiveIntensity: 0.12 }),
    );
    banner.position.set(0, 2.55, 2.12);
    group.add(banner);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.45, 0.12),
      new THREE.MeshStandardMaterial({ color: '#3f1d12', roughness: 0.7 }),
    );
    door.position.set(0, 0.82, 1.34);
    const windowMat = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.55 });
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.08), windowMat);
    winL.position.set(-1.2, 2.05, 1.34);
    const winR = winL.clone();
    winR.position.x = 1.2;
    const slitMat = new THREE.MeshStandardMaterial({ color: '#431407', roughness: 0.6 });
    const slitL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), slitMat);
    slitL.position.set(-2.85, 2.6, 0.9);
    const slitR = slitL.clone();
    slitR.position.x = 2.35;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.16, 2.95), darkStone);
    trim.position.y = 3.12;
    for (let i = -2; i <= 2; i += 1) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), i % 2 === 0 ? paleStone : stone);
      merlon.position.set(i * 0.72, 3.25, 1.1);
      group.add(merlon);
    }
    for (let row = 0; row < 3; row += 1) {
      for (let col = -2; col <= 2; col += 1) {
        if ((row + col) % 2 === 0) continue;
        const brick = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.08), paleStone);
        brick.position.set(col * 0.78, 0.7 + row * 0.7, 1.42);
        group.add(brick);
      }
    }
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
    flagPole.position.set(0, 4.85, 0);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.38, 0.04), new THREE.MeshStandardMaterial({ color: '#f43f5e' }));
    flag.position.set(0.38, 5.2, 0);
    const warn = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.15, 24),
      new THREE.MeshBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    warn.rotation.x = -Math.PI / 2;
    warn.position.y = 0.06;
    warn.name = 'telegraph';
    group.add(keep, roof, gatehouse, arch, towerL, towerR, capL, capR, door, winL, winR, slitL, slitR, trim, flagPole, flag, warn);
    group.position.set(0, 0, z);
    const tag = createLabel(512, 256);
    paintBadge(tag, name, { bg: '#4c0519', fg: '#ffe4e6', accent: '#fecdd3' });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false }));
    sprite.scale.set(2.2, 0.7, 1);
    sprite.position.set(0, 5.55, 0);
    sprite.renderOrder = 2;
    group.add(sprite);
    this.root.add(group);
    this.bosses.push({ z, hp, maxHp: hp, name, cooldown: 1.6, telegraph: 0, style, introduced: false, mesh: group, tag, sprite, dead: false });
    this.levelLength = Math.max(this.levelLength, z + 8);
  }

  private spawnForkWalls(z: number, length: number): THREE.Mesh[] {
    const mat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 });
    const walls: THREE.Mesh[] = [];
    for (const x of [-1.35, 1.35]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.15, length), mat);
      wall.position.set(x, 0.58, z + length / 2);
      wall.castShadow = true;
      this.root.add(wall);
      walls.push(wall);
    }
    return walls;
  }

  private fire(): void {
    const shots = volleySize(this.army.count) * weaponShotCount(this.army.weapon);
    const dmg = shotDamage(this.army);
    this.sfx.push('shoot');
    this.recoil = 1;
    this.particles.burst(this.x, 0.95, this.z + 0.85, '#fde68a', Math.min(8, Math.max(3, this.particleBudget / 28)), 2.4);
    for (let i = 0; i < shots; i += 1) {
      if (this.bullets.filter((b) => !b.enemy).length >= MAX_BULLETS) break;
      const spread = this.army.weapon === 'spread' ? (i - (shots - 1) / 2) * 0.28 : (i - (shots - 1) / 2) * 0.08;
      this.bullets.push({
        x: this.x + spread,
        z: this.z + 0.8,
        prevZ: this.z + 0.8,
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
      bullet.prevZ = bullet.z;
      bullet.z += (bullet.enemy ? -ENEMY_BULLET_SPEED : BULLET_SPEED) * dt;
      bullet.x += bullet.vx * dt;
    }

    for (const bullet of this.bullets) {
      if (bullet.enemy) {
        const hitHalf = Math.min(2.15, 0.7 + Math.sqrt(Math.max(1, this.army.count)) * 0.07);
        if (
          sweptOverlap(bullet.prevZ, bullet.z, this.z, 0.55) &&
          Math.abs(bullet.x - this.x) < hitHalf &&
          this.hurtCd <= 0
        ) {
          this.hurt(bullet.damage);
          bullet.pierce = 0;
        }
        continue;
      }
      this.hitShootables(bullet);
      this.hitFoes(bullet);
      this.hitBosses(bullet);
    }

    this.bullets = this.bullets.filter((b) => b.z > this.z - 4 && b.z < this.z + 18 && b.pierce > 0);
  }

  private hitShootables(bullet: LiveBullet): void {
    for (const gate of this.gates) {
      if (gate.used || !gate.gate.shootable || bullet.hitIds.has(gate.id)) continue;
      if (sweptOverlap(bullet.prevZ, bullet.z, gate.z, 0.4) && Math.abs(bullet.x - gate.x) < gate.width / 2) {
        gate.hits += 1;
        bullet.hitIds.add(gate.id);
        bullet.pierce -= 1;
        paintGate(gate.label, gate.gate, gate.hits);
        this.particles.burst(gate.x, 1.6, gate.z, '#ffe08a', 4, 1.4);
      }
    }
    for (const crate of this.cratesLive) {
      if (crate.broken || bullet.hitIds.has(crate.id)) continue;
      if (sweptOverlap(bullet.prevZ, bullet.z, crate.z, 0.7) && Math.abs(bullet.x - crate.x) < 0.95) {
        crate.hp -= bullet.damage;
        bullet.hitIds.add(crate.id);
        bullet.pierce -= 1;
        paintBadge(crate.tag, String(Math.max(0, Math.ceil(crate.hp))), { bg: '#7c2d12', fg: '#fff7ed', accent: '#fde68a' });
        this.particles.burst(crate.x, 0.8, crate.z, '#fdba74', 5, 1.8);
        if (crate.hp <= 0) this.breakCrate(crate);
      }
    }
    for (const rescue of this.rescues) {
      if (rescue.freed || bullet.hitIds.has(rescue.mesh.id)) continue;
      if (sweptOverlap(bullet.prevZ, bullet.z, rescue.z, 0.7) && Math.abs(bullet.x - rescue.x) < 0.75) {
        rescue.hp -= bullet.damage;
        bullet.hitIds.add(rescue.mesh.id);
        bullet.pierce -= 1;
        paintBadge(rescue.tag, String(Math.max(0, Math.ceil(rescue.hp))), { bg: '#854d0e', fg: '#fffbeb', accent: '#fde68a' });
        if (rescue.hp <= 0) {
          rescue.freed = true;
          rescue.mesh.visible = false;
          this.rescued.push(rescue.characterId);
          this.army.count += 4;
          this.peak = Math.max(this.peak, this.army.count);
          this.float(rescue.x, 2, rescue.z, '救援成功', '#f5c542');
          this.particles.burst(rescue.x, 1, rescue.z, '#f5c542', 16, 2.6);
        }
      }
    }
  }

  private hitFoes(bullet: LiveBullet): void {
    for (const foe of this.foes) {
      if (foe.count <= 0 || bullet.hitIds.has(foe.id)) continue;
      if (foe.z - this.z > (foe.ranged ? 12 : 7.1)) continue;
      const radius = bullet.blast ? 2.1 : 1.55;
      if (sweptOverlap(bullet.prevZ, bullet.z, foe.z, 0.7) && Math.abs(bullet.x - foe.x) < radius) {
        const lost = Math.max(1, Math.round(bullet.damage * (foe.ranged ? 1 : 0.38)));
        const before = foe.count;
        foe.count = Math.max(0, foe.count - lost);
        this.kills += before - foe.count;
        bullet.hitIds.add(foe.id);
        bullet.pierce -= 1;
        paintBadge(foe.tag, String(foe.count), { bg: foe.ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
        this.float(foe.x, 2.2, foe.z, `-${before - foe.count}`, '#ffd0d0');
        this.sfx.push('hit');
        this.particles.burst(foe.x, 0.9, foe.z, '#fb7185', 6, 2);
        if (!foe.clashing) this.spawnDeath(foe.x, foe.z, true, foe.ranged ? 1.28 : 1.32);
        if (foe.count <= 0) {
          foe.label.visible = false;
          this.coins += 1;
          this.sfx.push('coin');
          this.particles.burst(foe.x, 0.8, foe.z, '#fecdd3', 12, 2.4);
        }
        if (bullet.blast) {
          for (const other of this.foes) {
            if (other === foe || other.count <= 0) continue;
            if (Math.abs(other.z - foe.z) < 2.2 && Math.abs(other.x - foe.x) < 2.2) {
              const splash = Math.max(1, Math.round(bullet.damage * 0.5));
              const prev = other.count;
              other.count = Math.max(0, other.count - splash);
              this.kills += prev - other.count;
              paintBadge(other.tag, String(other.count), { bg: other.ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
            }
          }
        }
      }
    }
  }

  private hitBosses(bullet: LiveBullet): void {
    for (const boss of this.bosses) {
      if (boss.dead || bullet.hitIds.has(boss.mesh.id)) continue;
      if (sweptOverlap(bullet.prevZ, bullet.z, boss.z, 1.35) && bulletHitsBoss(bullet.x)) {
        boss.hp = resolveBossHit(boss.hp, bullet.damage);
        bullet.hitIds.add(boss.mesh.id);
        bullet.pierce -= 1;
        paintBadge(boss.tag, boss.name, { bg: '#4c0519', fg: '#ffe4e6', accent: '#fecdd3' });
        this.particles.burst(bullet.x, 1.6, boss.z, '#fda4af', 4, 1.6);
        if (boss.hp <= 0) {
          boss.dead = true;
          boss.mesh.visible = false;
          this.kills += 10;
          this.coins += 12;
          if (this.mode === 'endless') this.miniBosses += 1;
          this.float(0, 3, boss.z, '城堡击破', '#f5c542');
          this.particles.burst(0, 1.8, boss.z, '#f5c542', 24, 3.2);
          this.sfx.push('explode');
          this.view.addShake(0.28);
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
            prevZ: foe.z - 0.4,
            vx: (this.x - foe.x) * 0.12,
            damage: foe.damage,
            enemy: true,
            pierce: 1,
            blast: false,
            hitIds: new Set(),
          });
          foe.cooldown = 1.35;
        }
      } else if (!foe.clashing && foe.z > this.z + 0.35 && foe.z - this.z < 16) {
        // Hold distant packs in place so a lookahead crowd cannot march into a castle fight.
        foe.z -= 3.2 * dt;
      }
      const gate = this.gates.find((item) => !item.used && foe.z > item.z && foe.z < item.z + 2.5);
      if (gate && !foe.clashing) foe.z = gate.z + 4.6;
      foe.label.position.set(foe.x, foe.clashing ? 2.55 : 2.28, foe.z);
    }
  }

  private updateBosses(dt: number): void {
    for (const boss of this.bosses) {
      if (boss.dead) continue;
      if (!boss.introduced && boss.z - this.z < 26 && boss.z > this.z) {
        boss.introduced = true;
        this.bossIntro = 1.35;
        this.view.addShake(0.08);
        this.float(0, 3.4, boss.z, boss.name, '#ffe4e6');
      }
      if (boss.z - this.z < 10) {
        boss.cooldown -= dt;
        boss.telegraph = boss.cooldown < 0.7 ? 1 : 0;
        const pulse = boss.telegraph ? 1 + Math.sin(this.time * 14) * 0.04 : 1;
        boss.mesh.scale.setScalar(pulse);
        const warn = boss.mesh.getObjectByName('telegraph');
        if (warn instanceof THREE.Mesh && warn.material instanceof THREE.MeshBasicMaterial) {
          warn.material.opacity = boss.telegraph ? 0.45 + Math.abs(Math.sin(this.time * 10)) * 0.45 : 0.08;
          warn.material.color.set(boss.style % 3 === 0 ? '#fb7185' : boss.style % 3 === 1 ? '#fbbf24' : '#c4b5fd');
          warn.position.set(this.x, 0.06, this.z - boss.z + 1.6);
        }
        const cannon = boss.mesh.getObjectByName('cannon');
        if (cannon) cannon.rotation.z = boss.telegraph ? Math.sin(this.time * 16) * 0.2 : 0;
        if (boss.cooldown <= 0) {
          this.hurt(bossStrikeDamage(boss.maxHp));
          boss.cooldown = boss.style % 2 === 0 ? 1.9 : 2.15;
          this.particles.burst(boss.style % 2 === 0 ? 0 : this.x, 0.4, this.z, '#fb7185', 10, 2.2);
        }
      }
    }
  }

  private hidePassedForks(): void {
    for (const fork of this.forks) {
      if (this.z <= fork.z + fork.length + 1) continue;
      for (const wall of fork.walls) wall.visible = false;
    }
  }

  private fadeGates(): void {
    for (const gate of this.gates) {
      if (gate.used) continue;
      const dist = gate.z - this.z;
      gate.panel.opacity = 1;
      gate.mesh.visible = dist > 0.2;
    }
  }

  private checkGates(): void {
    const rows = new Map<number, LiveGate[]>();
    for (const gate of this.gates) {
      if (gate.used || this.z < gate.z - 0.15) continue;
      const list = rows.get(gate.row) ?? [];
      list.push(gate);
      rows.set(gate.row, list);
    }
    for (const row of rows.values()) {
      const index = chooseGateIndex(
        this.x,
        row.map((g) => ({ x: g.x, width: g.width })),
      );
      for (const gate of row) {
        gate.used = true;
        gate.mesh.visible = false;
      }
      const chosen = index >= 0 ? row[index] : undefined;
      if (!chosen) continue;
      const before = this.army.count;
      const next = applyGate(this.army, chosen.gate, chosen.hits);
      this.army.count = next.count;
      this.army.damage = next.damage;
      this.army.fireRate = next.fireRate;
      this.army.weapon = next.weapon;
      this.peak = Math.max(this.peak, this.army.count);
      const live = resolvedGate(chosen.gate, chosen.hits);
      const delta = this.army.count - before;
      this.float(chosen.x, 2.4, chosen.z, formatGatePass(live, delta), '#ffffff');
      this.sfx.push('gate');
      this.particles.burst(chosen.x, 1.6, chosen.z, chosen.gate.golden ? '#f5c542' : '#86efac', 22, 3.1);
      this.view.addShake(0.12);
    }
  }

  private checkPassedProps(): void {
    for (const crate of this.cratesLive) {
      if (!crate.broken && this.z > crate.z + 1.3) {
        crate.broken = true;
        crate.mesh.visible = false;
      }
    }
    for (const obs of this.obstacles) {
      if (this.z > obs.z + 1.4) {
        obs.hit = true;
        obs.mesh.visible = false;
      }
    }
  }

  private checkObstacles(): void {
    for (const obs of this.obstacles) {
      if (obs.hit) continue;
      if (Math.abs(this.z - obs.z) < 0.65 && Math.abs(this.x - obs.x) < obs.width / 2 + 0.28) {
        obs.hit = true;
        obs.mesh.visible = false;
        this.hurt(obs.damage);
      }
    }
  }

  private checkCrowdClash(dt: number): void {
    for (const foe of this.foes) {
      if (foe.count <= 0 || foe.ranged) continue;
      const close = foe.z - this.z < 5.0 && foe.z > this.z - 0.3 && Math.abs(foe.x - this.x) < 1.85;
      if (!close && !foe.clashing) continue;
      foe.clashing = true;
      foe.z = this.z + 3.5;
      foe.x += (this.x - foe.x) * Math.min(1, dt * 4);
      const tick = clashTick(this.army.count, foe.count, clashRate(this.army.count, foe.count), dt, foe.clashCarry);
      foe.clashCarry = tick.carry;
      this.army.count = tick.army;
      foe.count = tick.enemies;
      this.kills += tick.enemiesLost;
      paintBadge(foe.tag, String(foe.count), { bg: '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
      if (tick.armyLost > 0 || tick.enemiesLost > 0) {
        this.clashPulse = 1;
        if (tick.armyLost > 0) this.float(this.x, 2.1, this.z + 0.8, `-${tick.armyLost}`, '#ff8a8a');
        const burst = Math.min(26, 6 + Math.round(Math.sqrt(this.army.count + foe.count) * 1.6));
        this.particles.burst((this.x + foe.x) / 2, 0.85, this.z + 1.05, '#fb7185', burst, 2.8);
        this.particles.burst(foe.x, 0.7, foe.z, '#fecdd3', Math.max(4, Math.round(burst * 0.6)), 2.4);
        this.view.addShake(0.1);
      }
      if (foe.count <= 0) {
        foe.label.visible = false;
        foe.clashing = false;
        this.coins += 1;
      }
      if (this.army.count <= 0) break;
    }
  }

  private breakCrate(crate: LiveCrate): void {
    crate.broken = true;
    crate.mesh.visible = false;
    this.crates += 1;
    this.coins += 6;
    this.applyReward(crate.reward, crate.x, crate.z);
    this.particles.burst(crate.x, 0.9, crate.z, '#fbbf24', 16, 2.8);
    this.view.addShake(0.16);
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

  private hurt(amount: number): void {
    if (this.hurtCd > 0) return;
    this.army.count = applyArmyDamage(this.army.count, amount);
    this.hurtCd = 0.38;
    this.view.addShake(0.22);
    this.float(this.x, 2, this.z, `-${amount}`, '#ff8a8a');
    this.particles.burst(this.x, 0.9, this.z, '#fb7185', 8, 2);
    this.spawnDeath(this.x, this.z, false, 1);
  }

  private spawnDeath(x: number, z: number, enemy: boolean, scale: number): void {
    if (this.deaths.length >= 28) this.deaths.shift();
    this.deaths.push({
      x: x + (Math.random() - 0.5) * 0.6,
      z,
      vx: (Math.random() - 0.5) * 1.4,
      age: 0,
      life: 0.42,
      scale,
      enemy,
      phase: Math.random() * 6,
    });
  }

  private constrainFork(): void {
    const fork = this.forks.find((f) => this.z >= f.z && this.z <= f.z + f.length);
    if (!fork) return;
    let best = fork.lanes[0];
    for (const lane of fork.lanes) {
      if (!best || Math.abs(this.x - lane.x) < Math.abs(this.x - best.x)) best = lane;
    }
    if (best) this.x = THREE.MathUtils.clamp(this.x, best.x - best.width / 2, best.x + best.width / 2);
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

  private float(x: number, y: number, z: number, text: string, color: string): void {
    this.floaters.push({ x, y, z, text, color });
  }

  private syncVisuals(): void {
    const units = visualComposition(this.army.count);
    const signature = units.filter((unit) => unit.tier !== 'basic').map((unit) => unit.tier).join(',') || 'basic';
    if (this.lastTier && signature !== this.lastTier && signature !== 'basic') {
      this.sfx.push('merge');
      this.particles.burst(this.x, 1, this.z, '#fde68a', 12, 2.2);
    }
    this.lastTier = signature;

    const buckets: Record<TierId, number> = { basic: 0, heavy: 0, mech: 0, giant: 0 };
    let blob = 0;
    const clashing = this.foes.some((foe) => foe.clashing && foe.count > 0);
    const armySlots = layoutArmy(
      units.map((unit) => ({ tier: unit.tier, scale: tierScale(unit.tier) })),
      this.x,
      this.z - 0.15,
      { maxWidth: 5.2, depthDir: -1 },
    );
    units.forEach((unit, i) => {
      const mesh = this.soldierMeshes[unit.tier];
      const slot = buckets[unit.tier];
      buckets[unit.tier] += 1;
      const place = armySlots[i];
      if (slot >= mesh.count || !place) return;
      const scale = tierScale(unit.tier);
      const wobble = Math.sin(this.z * 3.1 + i) * 0.03;
      const sway = Math.sin(this.z * 2.4 + i * 0.7) * 0.03;
      const beat = clashing ? Math.sin(this.z * 11 + i * 0.7) : 0;
      const front = place.z > this.z - 0.35;
      const collapse = clashing && front ? this.clashPulse : 0;
      const lunge = clashing ? 0.28 + beat * 0.16 : 0;
      const recoil = clashing && beat < -0.35 ? 0.08 : 0;
      this.dummy.position.set(place.x + sway, wobble + Math.abs(beat) * 0.05 - collapse * 0.16, place.z + lunge - recoil - collapse * 0.12);
      this.dummy.scale.setScalar(scale * (clashing ? 1 + Math.max(0, beat) * 0.06 : 1) * (1 - collapse * 0.12));
      this.dummy.rotation.set(clashing ? -0.22 - beat * 0.08 - collapse * 0.35 : -this.recoil * 0.08, Math.PI + sway * 1.2, beat * 0.08 + collapse * 0.2);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(slot, this.dummy.matrix);
      setPose(mesh, slot, i * 0.73, clashing ? 0.35 : 1, this.recoil, 0);
      this.dummy.position.y = 0.03;
      this.dummy.scale.setScalar(scale * 0.9);
      this.dummy.rotation.x = -Math.PI / 2;
      this.dummy.updateMatrix();
      if (blob < this.blobs.count) {
        this.blobs.setMatrixAt(blob, this.dummy.matrix);
        blob += 1;
      }
    });
    for (const tier of TIER_LIST) {
      const mesh = this.soldierMeshes[tier];
      for (let i = buckets[tier]; i < mesh.count; i += 1) {
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -20, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      markPoseDirty(mesh);
    }

    let melee = 0;
    let ranged = 0;
    let elite = 0;
    for (const foe of this.foes) {
      if (foe.count <= 0) continue;
      const shown = enemyDisplayCount(foe.count);
      const eliteCrowd = enemyShowsElite(foe.count);
      const scale = foe.clashing ? 1.38 : foe.ranged ? 1.28 : 1.32;
      const tier: TierId = foe.ranged || eliteCrowd ? 'heavy' : 'basic';
      const members = Array.from({ length: shown }, (_, i) => ({
        tier: eliteCrowd && i === 0 ? ('heavy' as const) : tier,
        scale: eliteCrowd && i === 0 ? scale * 1.45 : scale,
      }));
      const slots = layoutCrowd(members, foe.x, foe.z, { maxWidth: 5.6, depthDir: 1, rowGap: foe.clashing ? 0.58 : 0.66 });
      for (let i = 0; i < shown; i += 1) {
        const place = slots[i];
        if (!place) continue;
        const isElite = eliteCrowd && i === 0;
        const bodyScale = members[i]!.scale;
        const bob = Math.sin(this.z * 3 + i) * 0.03;
        const beat = foe.clashing ? Math.sin(this.z * 11 + i * 0.8) : 0;
        const front = place.z < foe.z + 0.35;
        const collapse = foe.clashing && front ? this.clashPulse : 0;
        const lunge = foe.clashing ? -0.26 - beat * 0.14 : 0;
        this.dummy.position.set(place.x, bob + Math.abs(beat) * 0.04 - collapse * 0.18, place.z + lunge + collapse * 0.1);
        this.dummy.scale.setScalar(bodyScale * (foe.clashing ? 1 + Math.max(0, -beat) * 0.05 : 1) * (1 - collapse * 0.14));
        this.dummy.rotation.set(foe.clashing ? 0.2 + beat * 0.08 + collapse * 0.4 : 0, Math.PI, -beat * 0.08 - collapse * 0.18);
        this.dummy.updateMatrix();
        if (isElite && elite < this.enemyElite.count) {
          this.enemyElite.setMatrixAt(elite, this.dummy.matrix);
          setPose(this.enemyElite, elite, i * 0.8, 0.7, 0, 0);
          elite += 1;
        } else if (foe.ranged) {
          if (ranged < this.enemyRanged.count) {
            this.enemyRanged.setMatrixAt(ranged, this.dummy.matrix);
            setPose(this.enemyRanged, ranged, i * 0.8, 0.55, 0, 0);
            ranged += 1;
          }
        } else if (melee < this.enemyMelee.count) {
          this.enemyMelee.setMatrixAt(melee, this.dummy.matrix);
          setPose(this.enemyMelee, melee, i * 0.8, foe.clashing ? 0.4 : 0.85, 0, 0);
          melee += 1;
        }
      }
    }
    this.hideRest(this.enemyMelee, melee);
    this.hideRest(this.enemyRanged, ranged);
    this.hideRest(this.enemyElite, elite);
    markPoseDirty(this.enemyMelee);
    markPoseDirty(this.enemyRanged);
    markPoseDirty(this.enemyElite);

    let dying = 0;
    for (const corpse of this.deaths) {
      if (dying >= this.dying.count) break;
      const t = corpse.age / corpse.life;
      this.dummy.position.set(corpse.x + corpse.vx * corpse.age, 0.05, corpse.z - corpse.age * (corpse.enemy ? 1.6 : -1.2));
      this.dummy.scale.setScalar(corpse.scale * (1 - t * 0.35));
      this.dummy.rotation.set(0, corpse.enemy ? Math.PI : 0, 0);
      this.dummy.updateMatrix();
      this.dying.setMatrixAt(dying, this.dummy.matrix);
      setPose(this.dying, dying, corpse.phase, 0, 0, Math.min(1, t * 1.15));
      dying += 1;
    }
    this.hideRest(this.dying, dying);
    markPoseDirty(this.dying);
    for (const mat of this.poseMats) setPoseTime(mat, this.time);

    const shotColor = this.army.weapon === 'spread' ? '#86efac' : this.army.weapon === 'pierce' ? '#7dd3fc' : this.army.weapon === 'blast' ? '#fb923c' : '#ffe08a';
    this.shotMat.color.set(shotColor);
    let pi = 0;
    let ei = 0;
    for (const bullet of this.bullets) {
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.position.set(bullet.x, 0.78, bullet.z);
      this.dummy.updateMatrix();
      if (bullet.enemy) {
        if (ei < 80) this.enemyShots.setMatrixAt(ei++, this.dummy.matrix);
      } else if (pi < MAX_BULLETS) {
        this.playerShots.setMatrixAt(pi++, this.dummy.matrix);
      }
    }
    this.hideRest(this.playerShots, pi);
    this.hideRest(this.enemyShots, ei);
    this.hideRest(this.blobs, blob);
  }

  private hideRest(mesh: THREE.InstancedMesh, used: number): void {
    for (let i = used; i < mesh.count; i += 1) {
      this.dummy.scale.setScalar(0);
      this.dummy.position.set(0, -20, 0);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}

const BOSS_STONE = [
  { stone: '#c2410c', dark: '#9a3412', pale: '#fdba74', banner: '#f43f5e' },
  { stone: '#a8a29e', dark: '#78716c', pale: '#f5f5f4', banner: '#38bdf8' },
  { stone: '#a8a29e', dark: '#57534e', pale: '#e7e5e4', banner: '#f97316' },
  { stone: '#d97706', dark: '#b45309', pale: '#fde68a', banner: '#facc15' },
  { stone: '#be123c', dark: '#9f1239', pale: '#fda4af', banner: '#fecdd3' },
  { stone: '#64748b', dark: '#475569', pale: '#cbd5e1', banner: '#c4b5fd' },
];

function bossStyle(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash + name.charCodeAt(i) * (i + 3)) % 12;
  return hash;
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
