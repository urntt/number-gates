import * as THREE from 'three';
import { bulletHitsBoss } from '../logic/aim.ts';
import { clashRate, clashTick } from '../logic/clash.ts';
import { applyArmyDamage, bossStrikeDamage, resolveBossHit, shotDamage, volleySize, weaponFireMultiplier, weaponShotCount } from '../logic/combat.ts';
import { ENDLESS_LOOKAHEAD, generateEndlessSegment } from '../logic/endless.ts';
import { applyGate, resolvedGate, weaponLabel } from '../logic/gates.ts';
import { t, type Lang } from '../logic/i18n.ts';
import { layoutArmy, layoutCrowd } from '../logic/formation.ts';
import { enemyDisplayCount, enemyShowsElite, visualComposition } from '../logic/merge.ts';
import { chooseGateIndex } from '../logic/pick.ts';
import { applySteer, sweptOverlap } from '../logic/steer.ts';
import type { ArmyStats, GateDef, LevelDef, Reward, TierId, WeaponId, WorldEvent } from '../logic/types.ts';
import { TEAM_SKIN, heroGeometry, soldierGeometry, tierScale } from './characters.ts';
import { CHARACTERS } from '../logic/shop.ts';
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
import { createLabel, gateFrameColor, paintBadge, paintGate, paintKeepBadge, type LabelTexture } from './labels.ts';
import { ParticleSystem } from './particles.ts';
import { makeAuraMesh, makeBlobTexture, makeTelegraphMesh } from './rings.ts';
import { animatedSoldierMaterial, bindHeroPose, bindPoseAttributes, markPoseDirty, setHeroCheer, setPose, setPoseScale, setPoseTime, setStrideScale, soldierDepthMaterial } from './pose.ts';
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
  gatesPassed: number;
  shootHits: number;
  shield: number;
  celebrating: boolean;
  coinsEarned: number;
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
  bounce: number;
  farPainted: boolean;
  passAge: number;
}

interface LiveFoe {
  id: number;
  z: number;
  x: number;
  count: number;
  startCount: number;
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
  collapse: number;
  stage: number;
  mesh: THREE.Group;
  tag: LabelTexture;
  sprite: THREE.Sprite;
  dead: boolean;
  warn: THREE.Mesh;
}

interface DebrisBit {
  mesh: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  settled: boolean;
  settleAge: number;
  bounces: number;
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
  private playerCores: THREE.InstancedMesh;
  private beam: THREE.Mesh;
  private beamCore: THREE.Mesh;
  private shotMat: THREE.MeshBasicMaterial;
  private coreMat: THREE.MeshBasicMaterial;
  private enemyShots: THREE.InstancedMesh;
  private blobs: THREE.InstancedMesh;
  private time = 0;
  private recoil = 0;
  private bossIntro = 0;
  private deaths: DyingUnit[] = [];
  private poseMats: THREE.Material[] = [];
  private particles: ParticleSystem;
  private smoke: ParticleSystem;
  private dummy = new THREE.Object3D();
  private root = new THREE.Group();
  private view: GameScene;
  private particleBudget = MAX_PARTICLES;
  private sfx: string[] = [];
  private shield = 0;
  private gatesPassed = 0;
  private shootHits = 0;
  private aura: THREE.Mesh;
  private hero: THREE.Mesh;
  private crateMul = 1;
  private flashes: { mesh: THREE.Mesh; life: number }[] = [];
  private debris: DebrisBit[] = [];
  private rubbleSpots: { x: number; z: number }[] = [];
  private confetti: { mesh: THREE.Object3D; vx: number; vy: number; vz: number; spin: number }[] = [];
  private victoryBeat = 0;
  private holdingVictory = false;
  private cheerHold = 0;
  private coinBursts: { x: number; y: number; z: number }[] = [];
  private reducedMotion = false;

  constructor(view: GameScene, stats: ArmyStats, mode: RunMode, campaign?: LevelDef, seed = 1, characterId = 'recruit') {
    this.view = view;
    this.army = { ...stats };
    this.peak = stats.count;
    this.mode = mode;
    this.seed = seed;
    const heroDef = CHARACTERS.find((item) => item.id === characterId) ?? CHARACTERS[0]!;
    this.shield = heroDef.shield;
    this.crateMul = 1 + heroDef.crateBonus;
    view.scene.add(this.root);

    const soldierMat = animatedSoldierMaterial({});
    const heroMat = animatedSoldierMaterial({ golden: characterId === 'captain' });
    setPoseScale(heroMat, 1.18 * 1.22);
    const enemyMat = animatedSoldierMaterial({ enemy: true });
    const rangedMat = animatedSoldierMaterial({ enemy: true, ranged: true });
    this.poseMats = [soldierMat, heroMat, enemyMat, rangedMat];
    this.soldierMeshes = {
      basic: this.makeCrowdMesh(soldierGeometry('basic', false, false, TEAM_SKIN), soldierMat, MAX_SOLDIERS),
      heavy: this.makeCrowdMesh(soldierGeometry('heavy', false, false, TEAM_SKIN), soldierMat, MAX_HEAVIES),
      mech: this.makeCrowdMesh(soldierGeometry('mech', false, false, TEAM_SKIN), soldierMat, MAX_MECHS),
      giant: this.makeCrowdMesh(soldierGeometry('giant', false, false, TEAM_SKIN), soldierMat, MAX_GIANTS),
    };
    this.hero = new THREE.Mesh(heroGeometry(characterId), heroMat);
    bindHeroPose(this.hero);
    this.hero.castShadow = true;
    this.hero.receiveShadow = true;
    this.hero.customDepthMaterial = soldierDepthMaterial(heroMat);
    this.root.add(this.hero);
    this.enemyMelee = this.makeCrowdMesh(soldierGeometry('basic', true), enemyMat, MAX_ENEMIES);
    this.enemyRanged = this.makeCrowdMesh(soldierGeometry('heavy', true), rangedMat, 80);
    this.enemyElite = this.makeCrowdMesh(soldierGeometry('heavy', true), enemyMat, 24);
    this.dying = this.makeCrowdMesh(soldierGeometry('basic', true), enemyMat, 36);
    const tracer = new THREE.CylinderGeometry(0.028, 0.01, 0.42, 5);
    tracer.rotateX(Math.PI / 2);
    this.shotMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    this.playerShots = new THREE.InstancedMesh(tracer, this.shotMat, MAX_BULLETS);
    const core = new THREE.CapsuleGeometry(0.07, 0.16, 3, 6);
    core.rotateX(Math.PI / 2);
    this.coreMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    this.playerCores = new THREE.InstancedMesh(core, this.coreMat, MAX_BULLETS);
    this.beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.16, 1),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
    );
    this.beam.visible = false;
    this.beam.renderOrder = 6;
    this.beamCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 1),
      new THREE.MeshBasicMaterial({ color: '#ecfeff', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    this.beamCore.renderOrder = 7;
    this.beamCore.visible = false;
    this.playerShots.renderOrder = 3;
    this.playerCores.renderOrder = 4;
    const enemyTracer = new THREE.CylinderGeometry(0.03, 0.014, 0.48, 6);
    enemyTracer.rotateX(Math.PI / 2);
    this.enemyShots = new THREE.InstancedMesh(
      enemyTracer,
      new THREE.MeshBasicMaterial({ color: '#ff8a8a', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
      80,
    );
    this.blobs = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, opacity: 0.92, depthWrite: false }),
      MAX_SOLDIERS + 80,
    );
    this.playerShots.frustumCulled = false;
    this.playerCores.frustumCulled = false;
    this.enemyShots.frustumCulled = false;
    this.blobs.frustumCulled = false;
    this.blobs.rotation.x = 0;
    this.particles = new ParticleSystem(MAX_PARTICLES);
    this.smoke = new ParticleSystem(140, true);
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
      this.playerCores,
      this.beam,
      this.beamCore,
      this.enemyShots,
      this.blobs,
      this.particles.mesh,
      this.smoke.mesh,
    );
    this.aura = makeAuraMesh();
    this.root.add(this.aura);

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

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    const gait = this.hero.geometry.getAttribute('aGait');
    if (gait) {
      for (let i = 0; i < gait.count; i += 1) gait.setX(i, on ? 0 : 1);
      gait.needsUpdate = true;
    }
  }

  takeCoins(): { x: number; y: number; z: number }[] {
    const out = this.coinBursts;
    this.coinBursts = [];
    return out;
  }

  private burstCoins(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const spread = count > 6 ? 1.7 : 1.05;
      this.coinBursts.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + Math.random() * (count > 6 ? 1.1 : 0.45),
        z: z + (Math.random() - 0.5) * spread * 0.28,
      });
    }
  }

  holdVictory(dt: number): void {
    this.holdingVictory = true;
    this.time += dt;
    const keep = this.bosses[this.bosses.length - 1];
    const limit = (keep?.z ?? this.z) + 16;
    this.cheerHold += dt;
    const slow = Math.max(0, 1 - this.cheerHold / 0.85);
    this.z = Math.min(limit, this.z + ARMY_SPEED * 0.22 * slow * dt);
    this.updateDebris(dt);
    this.tickVictoryConfetti(dt, this.z + 2.4);
    if (!this.reducedMotion && Math.random() < 0.16) this.spawnVictoryFireworks(this.z + 5.4);
    if (!this.reducedMotion && Math.random() < 0.22) this.particles.burst(this.x + (Math.random() - 0.5) * 2.4, 1.6, this.z + 1.2, '#fde68a', 8, 2.4, 1.6, 1.8);
    this.particles.update(dt);
    this.smoke.update(dt);
    this.aura.position.set(this.x, 0.05, this.z + 3.45);
    this.aura.scale.setScalar(1.55 + Math.sin(this.time * 4) * 0.08);
    this.aura.visible = this.army.count > 0;
    this.syncVisuals();
    this.layoutBadges();
  }

  collapsing(): boolean {
    return this.bosses.some((boss) => boss.dead && boss.collapse > 0);
  }

  laneNarrow(): boolean {
    return this.forks.some((item) => this.z >= item.z && this.z <= item.z + item.length);
  }

  focusZ(): number {
    const clash = this.foes.find((f) => f.clashing && f.count > 0);
    if (clash) return this.z + 1.4;
    const collapsing = this.bosses.find((b) => b.dead && b.collapse > 0);
    if (collapsing) return collapsing.z;
    const boss = this.bosses.find((b) => !b.dead && b.z - this.z < 28);
    if (this.victoryBeat > 0) {
      const keep = this.bosses[this.bosses.length - 1];
      return (keep?.z ?? this.z) + 0.8;
    }
    if (boss && this.bossIntro > 0) return boss.z;
    if (boss && boss.z - this.z < 24) return boss.z - 1.5;
    return this.z + 8.5;
  }

  debugKeep(): unknown {
    const boss = this.bosses[this.bosses.length - 1];
    if (!boss) return null;
    const names = ['gate-door', 'gate-door-arch', 'arch-cap', 'arch-tympanum', 'door-back', 'arch-interior', 'arch', 'wall', 'gatehouse', 'tower-l', 'tower-r'];
    const nodes = names.map((name) => {
      const node = boss.mesh.getObjectByName(name);
      if (!node) return { name, missing: true };
      const world = new THREE.Vector3();
      node.getWorldPosition(world);
      return { name, visible: node.visible, world: world.toArray().map((n) => Number(n.toFixed(2))), children: node.children.length };
    });
    return {
      hp: boss.hp,
      stage: boss.stage,
      z: boss.z,
      armyZ: this.z,
      collapse: boss.collapse,
      dead: boss.dead,
      toppled: Boolean(boss.mesh.userData.toppled),
      shattered: Boolean(boss.mesh.userData.shattered),
      debris: this.debris.length,
      nodes,
    };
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
      gatesPassed: this.gatesPassed,
      shootHits: this.shootHits,
      shield: this.shield,
      celebrating: this.victoryBeat > 0,
      coinsEarned: this.coins,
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
    const sidePack = this.foes.find((f) => f.count > 0 && !f.ranged && Math.abs(f.x) >= 1.8 && f.z > this.z && f.z < this.z + 16 && Math.abs(f.x - this.x) < 2.05);
    if (sidePack && (!gate || sidePack.z <= gate.z)) return sidePack.x;
    if (gate) {
      const row = this.gates.filter((g) => g.row === gate.row && !g.used);
      const best = this.chooseGate(row);
      if (best) return best.x;
    }
    const threat = this.foes.find((f) => f.count > 0 && f.ranged && f.z > this.z && f.z < this.z + 14);
    if (threat) return threat.x > 0 ? -2.2 : 2.2;
    if (sidePack) return sidePack.x;
    const pack = this.foes.find((f) => f.count > 0 && !f.ranged && f.z > this.z && f.z < this.z + 12 && Math.abs(f.x) < 1.8);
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
    const sideCrowd = this.foes
      .filter((foe) => foe.count > 0 && !foe.ranged && foe.z > gate.z && foe.z < gate.z + 16 && Math.abs(foe.x - gate.x) < 1.9)
      .reduce((sum, foe) => sum + foe.count, 0);
    return preview.count * 10 + preview.damage * 140 + preview.fireRate * 30 - sideCrowd * 14;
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
    this.updateDebris(dt);
    if (this.victoryBeat > 0) {
      this.victoryBeat = Math.max(0, this.victoryBeat - dt);
      const keep = this.bosses[this.bosses.length - 1];
      const limit = (keep?.z ?? this.z) + 2.6;
      this.cheerHold += dt;
      const slow = Math.max(0, 1 - this.cheerHold / 0.9);
      this.z = Math.min(limit, this.z + ARMY_SPEED * 0.28 * slow * dt);
      this.tickVictoryConfetti(dt, this.z + 2.4);
      if (!this.reducedMotion && Math.random() < 0.16) this.spawnVictoryFireworks((keep?.z ?? this.z) + 1.2);
      if (!this.reducedMotion && Math.random() < 0.2) this.particles.burst(this.x + (Math.random() - 0.5) * 2.2, 1.5, this.z + 1.1, '#67e8f9', 7, 2.2, 1.5, 1.6);
      if (this.victoryBeat <= 0) this.finished = true;
      this.aura.position.set(this.x, 0.05, this.z + 3.45);
      this.aura.scale.setScalar(1.7 + Math.sin(this.time * 4) * 0.06);
      this.aura.visible = this.army.count > 0;
      this.bullets.length = 0;
      this.beam.visible = false;
      this.beamCore.visible = false;
      this.hideRest(this.playerShots, 0);
      this.hideRest(this.playerCores, 0);
      this.particles.update(dt);
      this.smoke.update(dt);
      this.syncVisuals();
      this.layoutBadges();
      return;
    }
    const livingBoss = this.bosses.find((b) => !b.dead);
    const collapsing = this.bosses.find((b) => b.dead && b.collapse > 0);
    const blocked = Boolean(livingBoss && this.z >= livingBoss.z - 2.6);
    if (!collapsing && !blocked) this.z += ARMY_SPEED * dt;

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
      this.fireCd = 1 / Math.max(0.6, this.army.fireRate * weaponFireMultiplier(this.army.weapon));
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
    this.smoke.update(dt);
    this.updateFlashes(dt);

    if (this.mode === 'endless') this.ensureEndless();
    if (this.army.count <= 0) {
      this.army.count = 0;
      this.failed = true;
    }
    const castleDown = this.bosses.length > 0 && this.bosses.every((b) => b.dead) && this.bosses.every((b) => b.collapse <= 0);
    const lastKeep = this.bosses[this.bosses.length - 1];
    if (this.mode === 'campaign' && castleDown && lastKeep && (this.z >= lastKeep.z - 2.8 || this.z >= this.finishZ)) {
      if (this.victoryBeat <= 0 && !this.finished) {
        this.victoryBeat = 4.2;
        this.cheerHold = 0;
        for (const boss of this.bosses) this.leaveFallenKeep(boss);
        this.scatterVictoryRubble(lastKeep.z);
        this.spawnVictoryFireworks(lastKeep.z);
        this.spawnVictoryConfetti(lastKeep.z);
      }
    }
    this.hidePassedProps();
    this.aura.position.set(this.x, 0.05, this.z + 3.45);
    const auraPulse = this.reducedMotion ? 1.62 : 1.62 + Math.sin(this.time * 3.4) * 0.08;
    this.aura.scale.setScalar(auraPulse);
    this.aura.rotation.z = 0;
    this.aura.visible = this.army.count > 0;
    this.syncVisuals();
    this.layoutBadges();
  }

  private hidePassedProps(): void {
    for (const crate of this.cratesLive) {
      if (this.z > crate.z + 0.8) crate.mesh.visible = false;
    }
    for (const obs of this.obstacles) {
      if (this.z > obs.z + 0.8) obs.mesh.visible = false;
    }
  }

  dispose(): void {
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else if (material) material.dispose();
    });
    for (const gate of this.gates) gate.label.texture.dispose();
    for (const foe of this.foes) foe.tag.texture.dispose();
    for (const crate of this.cratesLive) crate.tag.texture.dispose();
    for (const rescue of this.rescues) rescue.tag.texture.dispose();
    for (const boss of this.bosses) boss.tag.texture.dispose();
    for (const flash of this.flashes) {
      flash.mesh.geometry.dispose();
      if (flash.mesh.material instanceof THREE.Material) flash.mesh.material.dispose();
    }
    this.flashes = [];
    for (const bit of this.debris) {
      bit.mesh.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material) obj.material.dispose();
      });
    }
    this.debris = [];
    for (const bit of this.confetti) {
      bit.mesh.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material) obj.material.dispose();
      });
    }
    this.confetti = [];
    this.particles.dispose();
    this.smoke.dispose();
    this.view.scene.remove(this.root);
  }

  liveParticles(): number {
    return this.particles.liveCount() + this.smoke.liveCount();
  }

  private spawnFlash(x: number, z: number): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.55, depthWrite: false, fog: false, toneMapped: false }),
    );
    mesh.position.set(x, 1.35, z);
    this.root.add(mesh);
    this.flashes.push({ mesh, life: 0.32 });
    this.particles.burst(x, 1.2, z, '#fde68a', 48, 7.2, 3.4);
    this.particles.burst(x, 1.6, z, '#fb923c', 32, 6.0, 2.8);
    this.particles.burst(x, 1.8, z, '#fff7ed', 20, 5.0, 2.4);
  }

  private updateFlashes(dt: number): void {
    for (const flash of this.flashes) {
      flash.life -= dt;
      const t = Math.max(0, flash.life / 0.32);
      flash.mesh.scale.setScalar(0.85 + (1 - t) * 1.1);
      const material = flash.mesh.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = t * 0.42;
      if (flash.life <= 0) {
        this.root.remove(flash.mesh);
        flash.mesh.geometry.dispose();
        if (flash.mesh.material instanceof THREE.Material) flash.mesh.material.dispose();
      }
    }
    this.flashes = this.flashes.filter((flash) => flash.life > 0);
  }

  private fitBadge(label: THREE.Sprite, count: number): void {
    const digits = String(Math.max(0, Math.floor(count))).length;
    const badge = Math.max(1.2, Math.min(2.15, 0.92 + digits * 0.18));
    label.scale.set(badge, badge, 1);
  }

  private makeCrowdMesh(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = soldierDepthMaterial(mat);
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
    const label = createLabel(512, gate.shootable ? 768 : 512);
    paintGate(label, gate, 0);
    const panel = new THREE.MeshBasicMaterial({
      map: label.texture,
      transparent: true,
      depthWrite: false,
      opacity: 1,
      side: THREE.DoubleSide,
      fog: false,
    });
    const signW = gate.shootable ? Math.min(3.35, Math.max(2.35, width * 0.8)) : Math.min(3.7, Math.max(2.15, width * 0.86));
    const signH = gate.shootable ? 3.05 : 1.62;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), panel);
    const group = new THREE.Group();
    mesh.position.set(0, gate.shootable ? 5.18 : 5.55, 0);
    mesh.rotation.y = Math.PI;
    group.add(mesh);
    const frame = gateFrameColor(gate);
    const frameMat = new THREE.MeshStandardMaterial({
      color: frame.color,
      roughness: 0.32,
      metalness: 0.28,
      emissive: frame.glow,
      emissiveIntensity: this.view.night ? 1.7 : 0.55,
      fog: false,
    });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.58, 7.05, 0.58), frameMat);
      post.position.set(side * (width / 2), 3.52, 0);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.86), frameMat);
      cap.position.set(side * (width / 2), 7.2, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.92), frameMat);
      base.position.set(side * (width / 2), 0.17, 0);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), frameMat);
      collar.position.set(side * (width / 2), 6.55, 0);
      group.add(post, cap, base, collar);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 0.32, 0.42), frameMat);
    beam.position.set(0, 7.28, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.42, 0.12, 0.28), frameMat);
    lintel.position.set(0, 6.98, 0);
    group.add(beam, lintel);
    group.position.set(x, 0, z);
    this.root.add(group);
    this.gates.push({ id: nextId++, row, z, x, width, gate, hits: 0, used: false, mesh: group, panel, label, bounce: 0, farPainted: false, passAge: 0 });
  }

  private spawnFoe(z: number, x: number, count: number, ranged: boolean, damage: number): void {
    const nearGate = this.gates.find((gate) => Math.abs(gate.z - z) < 2.6);
    const standZ = nearGate ? Math.max(z, nearGate.z + 4.6) : z;
    const tag = createLabel(256, 256);
    paintBadge(tag, String(count), { bg: ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false, fog: false }));
    this.fitBadge(label, count);
    label.position.set(x, 2.28, standZ);
    label.renderOrder = 3;
    this.root.add(label);
    this.foes.push({
      id: nextId++,
      z: standZ,
      x,
      count,
      startCount: count,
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
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false, fog: false }));
    sprite.scale.set(0.92, 0.92, 1);
    sprite.position.set(0, 1.72, 0);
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
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, fog: false }));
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
    const night = this.view.night;
    const stone = new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.58, emissive: palette.stone, emissiveIntensity: night ? 0.48 : 0.1, fog: !night });
    const darkStone = new THREE.MeshStandardMaterial({ color: palette.dark, roughness: 0.55, emissive: palette.pale, emissiveIntensity: night ? 0.36 : 0.08, fog: !night });
    const paleStone = new THREE.MeshStandardMaterial({ color: palette.pale, roughness: 0.48, emissive: palette.pale, emissiveIntensity: night ? 0.62 : 0.08, fog: !night });
    const wall = new THREE.Group();
    wall.name = 'wall';
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(1.82, 2.7, 1.7), stone);
    wallLeft.position.set(-1.99, 1.35, 0.15);
    wallLeft.castShadow = true;
    wallLeft.receiveShadow = true;
    const wallRight = wallLeft.clone();
    wallRight.position.x = 1.99;
    const wallTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 1.7), stone);
    wallTop.position.set(0, 2.39, 0.15);
    wallTop.castShadow = true;
    wall.add(wallLeft, wallRight, wallTop);
    const base = new THREE.Group();
    base.name = 'base';
    const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.38, 2.4), darkStone);
    baseLeft.position.set(-2.06, 0.19, 0);
    baseLeft.receiveShadow = true;
    const baseRight = baseLeft.clone();
    baseRight.position.x = 2.06;
    base.add(baseLeft, baseRight);
    group.add(base, wall);
    for (let i = -3; i <= 3; i += 1) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.46), i % 2 === 0 ? paleStone : stone);
      merlon.position.set(i * 0.78, 2.98, -0.78);
      merlon.castShadow = true;
      merlon.receiveShadow = true;
      merlon.name = `merlon-${i + 3}`;
      group.add(merlon);
    }
    const gatehouse = new THREE.Group();
    gatehouse.name = 'gatehouse';
    const pierGeo = new THREE.BoxGeometry(0.46, 3.28, 1.15);
    const pierX = night ? 1.72 : 1.52;
    const leftPier = new THREE.Mesh(pierGeo, paleStone);
    leftPier.position.set(-pierX, 1.64, -1.15);
    leftPier.castShadow = true;
    const rightPier = new THREE.Mesh(pierGeo, paleStone);
    rightPier.position.set(pierX, 1.64, -1.15);
    rightPier.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(night ? 3.7 : 3.3, 0.28, 1.15), paleStone);
    lintel.position.set(0, 3.22, -1.15);
    lintel.castShadow = true;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 1.15), paleStone);
    sill.position.set(0, 0.06, -1.15);
    sill.receiveShadow = true;
    gatehouse.add(leftPier, rightPier, lintel, sill);
    const doorMat = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.68, emissive: '#7a4a24', emissiveIntensity: night ? 0.62 : 0.08, side: THREE.DoubleSide });
    const opening = new THREE.Mesh(new THREE.BoxGeometry(night ? 3.05 : 2.72, night ? 2.42 : 2.22, 0.28), doorMat);
    opening.position.set(0, night ? 1.12 : 1.06, -1.72);
    opening.castShadow = true;
    opening.name = 'gate-door';
    const archFill = new THREE.Mesh(archPrism(1.08, 0.28), doorMat);
    archFill.position.set(0, 1.86, -1.98);
    archFill.castShadow = true;
    archFill.name = 'gate-door-arch';
    const archCap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.22), doorMat);
    archCap.position.set(0, 1.92, -1.9);
    archCap.name = 'arch-cap';
    group.add(archCap);
    const archStone = new THREE.MeshBasicMaterial({ color: night ? '#cbb79a' : '#d6d3d1', fog: false });
    const tympanum = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.08, 0.2), archStone);
    tympanum.position.set(0, 2.32, -1.48);
    tympanum.name = 'arch-tympanum';
    const doorBack = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.92, 0.18), archStone);
    doorBack.position.set(0, 1.02, -1.5);
    doorBack.name = 'door-back';
    group.add(tympanum, doorBack);
    const plankMat = new THREE.MeshStandardMaterial({ color: '#5c3b22', roughness: 0.74 });
    for (let i = 0; i < 4; i += 1) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.78, 0.1), plankMat);
      plank.position.set(-0.72 + i * 0.48, 1.02, -1.9);
      plank.castShadow = true;
      plank.name = `plank-${i}`;
      group.add(plank);
    }
    const interior = new THREE.Group();
    interior.name = 'arch-interior';
    interior.visible = false;
    const hallStone = new THREE.MeshBasicMaterial({ color: night ? '#6a3d22' : '#5a4638', fog: false, toneMapped: false });
    const hallDark = new THREE.MeshBasicMaterial({ color: night ? '#2a1810' : '#2a221c', fog: false, toneMapped: false });
    const hallFill = new THREE.MeshBasicMaterial({ color: night ? '#3d2618' : '#3a2c24', fog: false, toneMapped: false });
    const hallLite = new THREE.MeshBasicMaterial({ color: night ? '#e2b57a' : '#cbb89a', fog: false, toneMapped: false });
    const hallGlow = new THREE.MeshBasicMaterial({ color: night ? '#ffe7b0' : '#ffd089', fog: false, toneMapped: false });
    const hallW = night ? 2.85 : 2.55;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, 2.9, 0.16), hallFill);
    backWall.position.set(0, 1.42, 3.35);
    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.9, 5.2), hallStone);
    leftJamb.position.set(-hallW * 0.5, 1.42, 0.7);
    const rightJamb = leftJamb.clone();
    rightJamb.position.x = hallW * 0.5;
    const leftReturn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.9), hallDark);
    leftReturn.position.set(-hallW * 0.28, 1.0, 1.35);
    const rightReturn = leftReturn.clone();
    rightReturn.position.x = hallW * 0.28;
    const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.12, 0.08, 5.4), hallLite);
    hallFloor.position.set(0, 0.08, 0.7);
    const hallRunner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 4.8), hallGlow);
    hallRunner.position.set(0, 0.13, 0.65);
    const hallCeil = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.12, 0.12, 5.2), hallDark);
    hallCeil.position.set(0, 2.72, 0.7);
    const hallSoffit = new THREE.Mesh(new THREE.TorusGeometry(night ? 1.48 : 1.32, 0.09, 8, 18, Math.PI), hallStone);
    hallSoffit.position.set(0, 2.05, -1.52);
    hallSoffit.rotation.y = Math.PI;
    const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.62, 0.12), hallStone);
    innerFrame.position.set(0, 0.88, 2.02);
    const innerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.28, 0.06), hallGlow);
    innerGlow.position.set(0, 0.82, 2.1);
    const hallLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#fff6d2', fog: false, toneMapped: false }),
    );
    hallLamp.position.set(0, 2.15, 0.35);
    const hallLight = new THREE.PointLight('#ffd7a1', night ? 4.2 : 2.8, 9, 1.3);
    hallLight.position.set(0, 2.05, 0.4);
    interior.add(backWall, leftJamb, rightJamb, leftReturn, rightReturn, hallFloor, hallRunner, hallCeil, hallSoffit, innerFrame, innerGlow, hallLamp, hallLight);
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 6) * Math.PI;
      const voussoir = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.28), i % 2 === 0 ? hallStone : hallLite);
      voussoir.position.set(Math.cos(angle) * (night ? 1.18 : 1.08), 2.02 + Math.sin(angle) * 0.98, -1.62);
      voussoir.rotation.z = angle - Math.PI / 2;
      interior.add(voussoir);
    }
    for (let i = 0; i < 6; i += 1) {
      const block = new THREE.Mesh(stoneGeometry(i + 3, i === 2 || i === 5), i % 2 === 0 ? hallStone : hallLite);
      block.scale.setScalar(0.7);
      const side = i < 3 ? -1 : 1;
      block.visible = false;
      block.position.set(side * (2.4 + (i % 3) * 0.14), 0.18, 0.4 + (i % 2) * 0.18);
      block.rotation.set(i * 0.4, i * 0.55, i * 0.22);
      interior.add(block);
    }
    group.add(interior);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(night ? 1.52 : 1.36, 0.16, 8, 20, Math.PI),
      new THREE.MeshBasicMaterial({ color: '#fde68a', fog: false }),
    );
    arch.position.set(0, night ? 2.08 : 2.0, -1.86);
    arch.rotation.y = Math.PI;
    arch.name = 'arch';
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#292524', transparent: true, opacity: 0.72 }),
    );
    smoke.name = 'smoke';
    smoke.visible = false;
    smoke.userData.keepHidden = true;
    smoke.position.set(0.4, 3.4, -0.4);
    group.add(smoke);
    const chipStone = new THREE.MeshStandardMaterial({ color: '#b7aea3', roughness: 0.78 });
    const chipWood = new THREE.MeshStandardMaterial({ color: '#7a4e2a', roughness: 0.7 });
    const crackA = new THREE.Mesh(stoneGeometry(1, false), chipStone);
    crackA.position.set(-1.15, 2.15, -1.98);
    crackA.rotation.set(0.3, 0.4, 0.2);
    crackA.name = 'crack-a';
    crackA.visible = false;
    crackA.castShadow = true;
    const crackB = new THREE.Mesh(stoneGeometry(2, false), chipStone);
    crackB.position.set(1.2, 2.1, -1.98);
    crackB.rotation.set(-0.2, 0.6, -0.3);
    crackB.name = 'crack-b';
    crackB.visible = false;
    crackB.castShadow = true;
    const crackC = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.14), chipWood);
    crackC.position.set(-0.72, 2.2, -2.02);
    crackC.rotation.set(0.2, 0.4, 0.7);
    crackC.name = 'crack-c';
    crackC.visible = false;
    crackC.castShadow = true;
    const crackD = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.12), chipWood);
    crackD.position.set(0.78, 2.12, -2.02);
    crackD.rotation.set(-0.15, -0.3, -0.8);
    crackD.name = 'crack-d';
    crackD.visible = false;
    crackD.castShadow = true;
    const crackE = new THREE.Mesh(stoneGeometry(5, false), chipStone);
    crackE.position.set(-1.55, 1.55, -1.98);
    crackE.name = 'crack-e';
    crackE.visible = false;
    crackE.castShadow = true;
    const crackF = new THREE.Mesh(stoneGeometry(6, false), chipStone);
    crackF.position.set(1.58, 1.5, -1.98);
    crackF.name = 'crack-f';
    crackF.visible = false;
    crackF.castShadow = true;
    const hole = new THREE.Group();
    hole.name = 'hole';
    hole.visible = false;
    hole.position.set(-1.72, 1.62, -1.78);
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.92, 0.28),
      new THREE.MeshStandardMaterial({ color: night ? '#6d5a48' : '#8d7762', roughness: 0.84, emissive: night ? '#4a3b2e' : '#6b5644', emissiveIntensity: night ? 0.32 : 0.12 }),
    );
    recess.position.z = 0.08;
    hole.add(recess);
    for (let i = 0; i < 6; i += 1) {
      const chip = new THREE.Mesh(stoneGeometry(i + 14, i < 2), i % 2 === 0 ? paleStone : stone);
      const angle = (i / 6) * Math.PI * 2;
      chip.position.set(Math.cos(angle) * 0.62, Math.sin(angle) * 0.46, -0.08);
      chip.rotation.set(i * 0.5, i * 0.3, i * 0.4);
      chip.castShadow = true;
      hole.add(chip);
    }
    const fire = new THREE.Group();
    fire.name = 'fire';
    fire.visible = false;
    fire.position.set(1.5, 2.15, -1.28);
    const flameMat = new THREE.MeshBasicMaterial({ color: '#fb923c', fog: false });
    const flameCore = new THREE.MeshBasicMaterial({ color: '#fde68a', fog: false });
    for (let i = 0; i < 3; i += 1) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12 - i * 0.02, 0.42 - i * 0.06, 6), i === 1 ? flameCore : flameMat);
      flame.position.set((i - 1) * 0.14, 0.16 + (i % 2) * 0.06, 0);
      fire.add(flame);
    }
    group.add(crackA, crackB, crackC, crackD, crackE, crackF, hole, fire);
    const towerH = 5.4 + (style % 4) * 0.28;
    const capMat = new THREE.MeshStandardMaterial({ color: palette.banner, roughness: 0.34, emissive: palette.banner, emissiveIntensity: night ? 0.85 : 0.2 });
    const makeTower = (side: -1 | 1, name: string): THREE.Group => {
      const rig = new THREE.Group();
      rig.name = name;
      rig.position.set(side * 3.05, 0, 0.35);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, towerH, 10), stone);
      shaft.position.y = towerH / 2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      shaft.name = 'shaft';
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.98, 1.25, 8), capMat);
      cap.position.y = towerH + 0.62;
      cap.castShadow = true;
      cap.name = 'cap';
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.16, 12), paleStone);
      rim.position.y = towerH - 0.04;
      rim.name = 'rim';
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.96, 0.22, 12), paleStone);
      foot.position.y = 0.12;
      foot.name = 'foot';
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.08), paleStone);
      slit.position.set(0, 3.1, -0.9);
      rig.add(shaft, cap, rim, foot, slit);
      return rig;
    };
    const towerL = makeTower(-1, 'tower-l');
    const towerR = makeTower(1, 'tower-r');
    if (style % 4 === 1) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 8), new THREE.MeshStandardMaterial({ color: '#57534e', metalness: 0.4, roughness: 0.35 }));
      cannon.rotation.x = Math.PI / 2.4;
      cannon.position.set(1.55, 3.62, -0.15);
      cannon.name = 'cannon';
      cannon.castShadow = true;
      const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 6, 12), new THREE.MeshStandardMaterial({ color: '#d6d3d1', metalness: 0.35, roughness: 0.4 }));
      muzzle.position.set(0, 0.62, 0);
      muzzle.rotation.x = Math.PI / 2;
      cannon.add(muzzle);
      group.add(cannon);
    }
    const bannerMat = new THREE.MeshStandardMaterial({ color: palette.banner, roughness: 0.42, emissive: palette.banner, emissiveIntensity: night ? 1.05 : 0.28 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#e7e5e4' });
    for (const side of [-1, 1] as const) {
      const rig = side < 0 ? towerL : towerR;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.7, 6), poleMat);
      pole.position.set(0, towerH + 1.55, 0);
      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.82, 0.06), bannerMat);
      banner.position.set(side * -0.7, towerH + 1.85, 0.07);
      banner.name = side < 0 ? 'banner-l' : 'banner-r';
      rig.add(pole, banner);
    }
    const chunkMat = new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.7 });
    for (let i = 0; i < 6; i += 1) {
      const chunk = new THREE.Mesh(stoneGeometry(i + 1, false), chunkMat);
      chunk.name = `chunk-${i}`;
      chunk.visible = false;
      chunk.position.set((i < 3 ? -1 : 1) * (1.55 + (i % 3) * 0.28), 2.4, -1.2);
      group.add(chunk);
    }
    const warn = makeTelegraphMesh();
    group.add(gatehouse, opening, archFill, arch, towerL, towerR);
    group.position.set(0, 0, z);
    group.scale.setScalar(1.28);
    this.root.add(warn);
    const tag = createLabel(512, 256);
    paintKeepBadge(tag, bossLabel(name), { bg: '#4c0519', fg: '#ffe4e6', accent: '#fecdd3' });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag.texture, transparent: true, depthTest: false, fog: false }));
    sprite.scale.set(gateLang() === 'en' ? 6.4 : 3.55, gateLang() === 'en' ? 1.72 : 1.22, 1);
    sprite.position.set(0, 5.72, 0);
    sprite.renderOrder = 2;
    group.add(sprite);
    this.root.add(group);
    this.bosses.push({ z, hp, maxHp: hp, name, cooldown: 1.6, telegraph: 0, style, introduced: false, collapse: 0, stage: 0, mesh: group, tag, sprite, dead: false, warn });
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
    let shotCap = this.z + 16;
    for (const foe of this.foes) {
      if (foe.count > 0 && foe.z > this.z + 0.9) shotCap = Math.min(shotCap, foe.z - 0.35);
    }
    for (const boss of this.bosses) {
      if (!boss.dead && boss.z > this.z + 0.9) shotCap = Math.min(shotCap, boss.z - 0.45);
    }
    for (let i = 0; i < shots; i += 1) {
      if (this.bullets.filter((b) => !b.enemy).length >= MAX_BULLETS) break;
      const spread = this.army.weapon === 'spread' || this.army.weapon === 'mg' ? (i - (shots - 1) / 2) * 0.22 : (i - (shots - 1) / 2) * 0.08;
      const muzzle = this.z + 5.35;
      const shotZ = Math.min(muzzle + i * 0.28, Math.max(muzzle, shotCap));
      this.bullets.push({
        x: this.x + spread,
        z: shotZ,
        prevZ: shotZ,
        vx: this.army.weapon === 'spread' ? spread * 1.4 : 0,
        damage: dmg,
        enemy: false,
        pierce: this.army.weapon === 'pierce' ? 5 : this.army.weapon === 'mg' ? 2 : 1,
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
      if (bullet.blast && !bullet.enemy) {
        this.smoke.puff(bullet.x, 1.15, bullet.z - 0.55, '#f5f5f4', 2, 1.1);
      }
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
        const before = resolvedGate(gate.gate, gate.hits);
        gate.hits += 1;
        this.shootHits += 1;
        bullet.hitIds.add(gate.id);
        bullet.pierce -= 1;
        paintGate(gate.label, gate.gate, gate.hits, gate.farPainted);
        const after = resolvedGate(gate.gate, gate.hits);
        if (after.value !== before.value || after.op !== before.op) {
          gate.bounce = 1;
          this.view.addShake(0.06);
        }
        this.particles.burst(gate.x, 1.6, gate.z, '#ffe08a', 8, 1.8);
        this.particles.burst(gate.x, 4.8, gate.z, '#fff7d6', 6, 1.4);
      }
    }
    for (const crate of this.cratesLive) {
      if (crate.broken || bullet.hitIds.has(crate.id)) continue;
      if (sweptOverlap(bullet.prevZ, bullet.z, crate.z, 0.7) && Math.abs(bullet.x - crate.x) < 0.95) {
        crate.hp -= bullet.damage * this.crateMul;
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
          this.float(rescue.x, 2, rescue.z, t(gateLang(), 'rescued'), '#f5c542');
          this.particles.burst(rescue.x, 1, rescue.z, '#f5c542', 16, 2.6);
        }
      }
    }
  }

  private hitFoes(bullet: LiveBullet): void {
    for (const foe of this.foes) {
      if (foe.count <= 0 || bullet.hitIds.has(foe.id)) continue;
      const meleeReach = !foe.ranged && foe.startCount <= 16 ? 5.35 : foe.ranged ? 12 : 7.1;
      if (foe.z - this.z > meleeReach) continue;
      const radius = bullet.blast ? 2.1 : 1.55;
      if (sweptOverlap(bullet.prevZ, bullet.z, foe.z, 0.7) && Math.abs(bullet.x - foe.x) < radius) {
        const armor = !foe.ranged && foe.startCount >= 80 ? 0.34 : 1;
        const lost = Math.max(1, Math.round(bullet.damage * (foe.ranged ? 1 : 0.38) * armor));
        const before = foe.count;
        foe.count = Math.max(0, foe.count - lost);
        this.kills += before - foe.count;
        bullet.hitIds.add(foe.id);
        bullet.pierce -= 1;
        paintBadge(foe.tag, String(foe.count), { bg: foe.ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
        this.float(foe.x, 2.2, foe.z, `-${before - foe.count}`, '#ffd0d0');
        this.sfx.push('hit');
        this.particles.burst(foe.x, 0.9, foe.z, '#fb7185', 12, 2.6);
        this.particles.burst(bullet.x, 1.05, foe.z, '#fff7d6', 8, 3.0);
        this.smoke.puff(foe.x, 0.7, foe.z, '#fecdd3', 5, 1.3);
        if (lost >= 6) this.spawnFlash(bullet.x, foe.z);
        this.view.addShake(lost >= 8 ? 0.1 : 0.05);
        this.fitBadge(foe.label, foe.count);
        if (!foe.clashing) this.spawnDeath(foe.x, foe.z, true, foe.ranged ? 1.28 : 1.32);
        if (foe.count <= 0) {
          foe.label.visible = false;
          this.coins += 1;
          this.sfx.push('coin');
          this.burstCoins(foe.x, 1.4, foe.z, 4);
          this.particles.burst(foe.x, 0.8, foe.z, '#fecdd3', 22, 3.2);
          this.particles.burst(foe.x, 1.2, foe.z, '#fff7d6', 12, 2.8);
          this.smoke.puff(foe.x, 0.6, foe.z, '#e7e5e4', 10, 1.7);
          this.spawnFlash(foe.x, foe.z);
          this.view.addShake(0.12);
        }
        if (bullet.blast) {
          this.particles.burst(bullet.x, 1.1, foe.z, '#fb923c', 42, 5.6, 3.1);
          this.particles.burst(bullet.x, 1.6, foe.z, '#fff7ed', 22, 4.0, 2.6);
          this.smoke.puff(bullet.x, 1.3, foe.z, '#e7e5e4', 14, 2.2);
          this.sfx.push('explode');
          this.spawnFlash(bullet.x, foe.z);
          this.view.addShake(0.12);
          for (const other of this.foes) {
            if (other === foe || other.count <= 0) continue;
            if (Math.abs(other.z - foe.z) < 2.2 && Math.abs(other.x - foe.x) < 2.2) {
              const splash = Math.max(1, Math.round(bullet.damage * 0.5));
              const prev = other.count;
              other.count = Math.max(0, other.count - splash);
              this.kills += prev - other.count;
              paintBadge(other.tag, String(other.count), { bg: other.ranged ? '#5b21b6' : '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
              this.fitBadge(other.label, other.count);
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
        paintKeepBadge(boss.tag, bossLabel(boss.name), { bg: '#4c0519', fg: '#ffe4e6', accent: '#fecdd3' });
        const impactZ = bullet.blast ? boss.z - 2.05 : boss.z;
        this.particles.burst(bullet.x, 1.6, impactZ, bullet.blast ? '#fb923c' : '#fda4af', bullet.blast ? 36 : 4, bullet.blast ? 5.4 : 1.6, bullet.blast ? 4.0 : 1);
        if (!bullet.blast && boss.stage > 0 && this.debris.length < 16) this.burstDoorDebris(boss, 1);
        if (bullet.blast) this.particles.burst(bullet.x, 1.9, impactZ, '#fff7ed', 18, 4.2, 3.2);
        if (bullet.blast) {
          this.smoke.puff(bullet.x, 1.5, impactZ, '#a8a29e', 8, 1.6);
          this.sfx.push('explode');
          this.spawnFlash(bullet.x, impactZ);
        }
        if (boss.hp <= 0) {
          boss.dead = true;
          boss.collapse = 2.15;
          this.beginCollapse(boss);
          this.kills += 10;
          this.coins += 12;
          this.burstCoins(0, 2.2, boss.z - 1.6, 5);
          if (this.mode === 'endless') this.miniBosses += 1;
          this.float(0, 3, boss.z, t(gateLang(), 'castleDown'), '#fff7d6');
          this.particles.burst(0, 1.8, boss.z, '#f5c542', 28, 3.4);
          this.smoke.puff(0, 1.6, boss.z, '#f4efe8', 10, 1.8);
          this.sfx.push('explode');
          this.view.addShake(0.34);
          this.spawnFlash(0, boss.z);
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
      if (boss.dead) {
        if (boss.collapse > 0) {
          boss.collapse = Math.max(0, boss.collapse - dt);
          const t = 1 - boss.collapse / 2.15;
          this.poseFallenTowers(boss, t);
          for (const name of ['wall', 'gatehouse', 'base', 'arch-interior', 'arch-tympanum', 'door-back', 'gate-door', 'gate-door-arch', 'arch-cap', 'arch', 'smoke', 'hole', 'fire', 'crack-a', 'crack-b', 'crack-c', 'crack-d', 'crack-e', 'crack-f', 'plank-0', 'plank-1', 'plank-2', 'plank-3', 'cannon']) {
            const node = boss.mesh.getObjectByName(name);
            if (node) node.visible = false;
          }
          for (let i = 0; i < 7; i += 1) {
            const merlon = boss.mesh.getObjectByName(`merlon-${i}`);
            if (merlon) merlon.visible = false;
          }
          if (t > 0.4) this.settleFallenTowers(boss);
          boss.mesh.traverse((obj) => {
            if (obj instanceof THREE.Sprite) obj.visible = false;
          });
          boss.mesh.scale.setScalar(1.28);
          boss.mesh.visible = true;
          boss.warn.visible = false;
          if (Math.random() < 0.75) this.particles.burst((Math.random() - 0.5) * 3.6, 1.2 + Math.random(), boss.z, '#a8a29e', 5, 2.4);
          if (Math.random() < 0.7) this.smoke.puff((Math.random() - 0.5) * 3.4, 0.9, boss.z, '#f4efe8', 4, 1.6, 2.4, 1.8);
        } else {
          this.leaveFallenKeep(boss);
        }
        continue;
      }
      const ratio = boss.hp / boss.maxHp;
      const stage = ratio < 0.33 ? 2 : ratio < 0.66 ? 1 : 0;
      if (stage > boss.stage) {
        boss.stage = stage;
        this.particles.burst(0, 2.2, boss.z, '#78716c', 16, 2.6);
        const crack = boss.mesh.getObjectByName(stage === 1 ? 'crack-a' : 'crack-b');
        if (crack) crack.visible = true;
        if (stage === 1) {
          const branch = boss.mesh.getObjectByName('crack-c');
          if (branch) branch.visible = true;
          const branchB = boss.mesh.getObjectByName('crack-d');
          if (branchB) branchB.visible = true;
          const branchC = boss.mesh.getObjectByName('crack-e');
          if (branchC) branchC.visible = true;
        }
        if (stage === 1) {
          const hole = boss.mesh.getObjectByName('hole');
          if (hole) hole.visible = true;
        }
        if (stage === 1) this.burstDoorDebris(boss, 4);
        if (stage === 2) {
          for (const name of ['gate-door', 'gate-door-arch', 'arch-cap', 'arch-tympanum', 'door-back', 'plank-0', 'plank-1', 'plank-2', 'plank-3', 'crack-c', 'crack-d', 'crack-e', 'crack-f', 'hole']) {
            const door = boss.mesh.getObjectByName(name);
            if (door) door.visible = false;
          }
          const interior = boss.mesh.getObjectByName('arch-interior');
          if (interior) interior.visible = true;
          this.burstDoorDebris(boss, 5);
          for (let i = 0; i < 6; i += 1) {
            const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
            if (chunk) chunk.visible = false;
          }
          const fire = boss.mesh.getObjectByName('fire');
          if (fire) fire.visible = true;
          const crackA = boss.mesh.getObjectByName('crack-a');
          if (crackA) crackA.visible = true;
        }
        const merlon = boss.mesh.getObjectByName(stage === 1 ? 'merlon-1' : 'merlon-5');
        if (merlon) merlon.visible = false;
        const merlonB = boss.mesh.getObjectByName(stage === 1 ? 'merlon-2' : 'merlon-4');
        if (merlonB) merlonB.visible = false;
        const smoke = boss.mesh.getObjectByName('smoke');
        if (smoke) smoke.visible = false;
        if (stage === 1) {
          for (let i = 0; i < 3; i += 1) {
            const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
            if (!chunk) continue;
            chunk.visible = true;
            chunk.userData.fall = 1;
          }
        }
      }
      for (let i = 0; i < 6; i += 1) {
        const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
        if (!chunk || !chunk.visible || !chunk.userData.fall) continue;
        chunk.position.y = Math.max(0.2, chunk.position.y - dt * 2.4);
        chunk.position.x += (chunk.position.x >= 0 ? 1 : -1) * dt * 6.4;
        chunk.rotation.x += dt * 3;
        if (chunk.position.y <= 0.22) {
          chunk.userData.fall = 0;
          chunk.position.x = chunk.position.x >= 0 ? Math.max(4.35, chunk.position.x) : Math.min(-4.35, chunk.position.x);
        }
      }
      if (boss.stage > 0 && Math.random() < 0.16) this.particles.burst((Math.random() - 0.5) * 2.2, 2.8, boss.z, '#44403c', 3, 1.2);
      if (boss.stage > 1 && Math.random() < 0.12) this.particles.burst((Math.random() - 0.5) * 1.6, 3.2, boss.z, '#78716c', 2, 0.8);
      if (!boss.introduced && boss.z - this.z < 26 && boss.z > this.z) {
        boss.introduced = true;
        this.bossIntro = 2.8;
        this.view.addShake(0.08);
        this.float(0, 3.4, boss.z, bossLabel(boss.name), '#ffe4e6');
      }
      if (boss.z - this.z >= 10) boss.warn.visible = false;
      if (boss.z - this.z < 10) {
        boss.cooldown -= dt;
        boss.telegraph = boss.cooldown < 0.7 ? 1 : 0;
        if (boss.telegraph) this.bossIntro = Math.max(this.bossIntro, 0.45);
        const pulse = boss.telegraph && !this.reducedMotion ? 1 + Math.sin(this.time * 10) * 0.03 : 1;
        boss.mesh.scale.setScalar(1.28 * pulse);
        const warn = boss.warn;
        if (warn.material instanceof THREE.MeshBasicMaterial) {
          const grow = boss.telegraph ? 1.05 + (this.reducedMotion ? 0 : Math.sin(this.time * 8) * 0.1) : 0.92;
          warn.visible = true;
          warn.material.opacity = boss.telegraph ? 0.94 + (this.reducedMotion ? 0 : Math.abs(Math.sin(this.time * 7)) * 0.06) : 0.68;
          const ahead = this.z + 4.8;
          const beforeDoor = boss.z - 3.8;
          warn.position.set(this.x, 0.18, Math.max(this.z + 2.4, Math.min(ahead, beforeDoor)));
          warn.scale.setScalar(grow * 0.78);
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
    const layers = [...new Set(this.gates.filter((gate) => !gate.used && gate.z > this.z - 0.35 && gate.z < this.z + 18).map((gate) => gate.z))].sort((a, b) => a - b);
    const visible = new Set(layers.slice(0, 2));
    const second = layers[1];
    for (const gate of this.gates) {
      if (gate.used) {
        gate.passAge += 1 / 60;
        const t = gate.passAge;
        gate.mesh.visible = t < 0.72 && gate.z > this.z - 7.5;
        const flash = t < 0.16 ? 1 : Math.max(0, 1 - (t - 0.16) / 0.56);
        gate.panel.opacity = flash;
        gate.panel.color.set(t < 0.18 ? '#fff7d6' : '#ffffff');
        const sign = gate.mesh.children[0];
        if (sign) {
          const pop = t < 0.18 ? 1 + t * 1.4 : Math.max(0.15, 1.25 - (t - 0.18) * 1.8);
          sign.scale.setScalar(pop);
          sign.position.y = (gate.gate.shootable ? 5.18 : 5.55) + t * 1.6;
          sign.rotation.z = t * 0.8;
        }
        gate.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material.transparent = true;
            obj.material.opacity = flash;
            obj.material.emissiveIntensity = 0.55 + (t < 0.18 ? 1.4 : flash);
          }
        });
        continue;
      }
      const dist = gate.z - this.z;
      gate.panel.opacity = 1;
      gate.panel.color.set('#ffffff');
      gate.mesh.visible = dist > -0.28 && visible.has(gate.z);
      gate.bounce = Math.max(0, gate.bounce - 0.08);
      const sign = gate.mesh.children[0];
      if (sign) {
        const far = gate.z === second;
        if (gate.farPainted !== far) {
          paintGate(gate.label, gate.gate, gate.hits, far);
          gate.farPainted = far;
        }
        const pop = 1 + Math.sin(Math.min(1, gate.bounce) * Math.PI) * 0.16;
        const farScale = gate.gate.shootable ? (this.view.night || this.view.snow ? 1.28 : 1.14) : far ? (this.view.night || this.view.snow ? 1.52 : 1.24) : 1;
        sign.scale.setScalar((far ? farScale : 1) * pop);
        const baseY = gate.gate.shootable ? 5.18 : 5.55;
        sign.position.y = far ? baseY + (gate.gate.shootable ? 0.35 : 1.15) : baseY;
      }
    }
  }

  private layoutBadges(): void {
    const blockers = this.gates.filter((gate) => !gate.used && gate.mesh.visible && gate.z > this.z + 0.4);
    const coveredByGate = (z: number, x: number) =>
      blockers.some((gate) => z > gate.z + 1.2 && z < gate.z + 34 && Math.abs(x - gate.x) < gate.width * 0.72);
    const hideIfCovered = (z: number, x: number, sprite: THREE.Sprite) => {
      sprite.visible = !coveredByGate(z, x);
    };
    for (const crate of this.cratesLive) {
      if (crate.broken || !crate.mesh.visible) continue;
      hideIfCovered(crate.z, crate.x, crate.sprite);
    }
    for (const rescue of this.rescues) {
      if (rescue.freed) continue;
      hideIfCovered(rescue.z, rescue.x, rescue.sprite);
    }
    for (const foe of this.foes) {
      if (foe.count <= 0) {
        foe.label.visible = false;
        continue;
      }
      foe.label.visible = !coveredByGate(foe.z, foe.x);
      foe.label.position.set(foe.x, foe.clashing ? 2.55 : 2.28, foe.z);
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
        gate.passAge = 0;
        gate.mesh.visible = true;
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
      const side = chosen.x >= this.x ? -1.7 : 1.7;
      this.float(this.x + side, 2.45, this.z + 0.4, formatGatePass(live, delta), '#ffffff');
      this.particles.burst(chosen.x, 2.4, chosen.z, '#f8fafc', 16, 2.8, 2.2, 2.4);
      this.smoke.puff(chosen.x, 1.8, chosen.z, '#e2e8f0', 8, 1.6);
      this.gatesPassed += 1;
      this.sfx.push(`gate:${live.op}`);
      this.particles.burst(chosen.x, 1.6, chosen.z, chosen.gate.golden ? '#f5c542' : '#86efac', 22, 3.1);
      this.view.addShake(0.12);
      chosen.bounce = 1;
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
      foe.z = this.z + 4.8;
      foe.x += (this.x - foe.x) * Math.min(1, dt * 4);
      const pace = !foe.ranged && foe.startCount >= 80 ? 2.6 : 1;
      const tick = clashTick(this.army.count, foe.count, clashRate(this.army.count, foe.count) * pace, dt, foe.clashCarry);
      foe.clashCarry = tick.carry;
      this.army.count = tick.army;
      foe.count = tick.enemies;
      this.kills += tick.enemiesLost;
      paintBadge(foe.tag, String(foe.count), { bg: '#9f1239', fg: '#ffffff', accent: '#ffe4e6' });
      this.fitBadge(foe.label, foe.count);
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
        this.burstCoins(foe.x, 1.3, foe.z, 4);
        this.smoke.puff(foe.x, 0.6, foe.z, '#e7e5e4', 5, 1.3);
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
    this.burstCoins(crate.x, 1.5, crate.z, 6);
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
      this.float(x, 2, z, `${t(gateLang(), 'powerShort')}+${reward.value.toFixed(1)}`, '#c4b5fd');
    } else if (reward.type === 'rate') {
      this.army.fireRate += reward.value;
      this.float(x, 2, z, `${t(gateLang(), 'rateShort')}+${reward.value.toFixed(1)}`, '#c4b5fd');
    } else if (reward.type === 'coins') {
      this.coins += reward.value;
      this.burstCoins(x, 1.5, z, Math.min(8, Math.max(3, reward.value)));
    } else if (reward.type === 'character') {
      this.rescued.push(reward.id);
    }
    this.peak = Math.max(this.peak, this.army.count);
  }

  private hurt(amount: number): void {
    if (this.hurtCd > 0) return;
    if (this.shield > 0) {
      this.shield -= 1;
      this.hurtCd = 0.38;
      this.float(this.x, 2.2, this.z, t(gateLang(), 'shield'), '#fde68a');
      this.particles.burst(this.x, 1.1, this.z, '#f5c542', 10, 2.2);
      this.sfx.push('shield');
      return;
    }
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
    const stacked = this.floaters.filter((item) => Math.abs(item.z - z) < 2.4 && Math.abs(item.x - x) < 1.6).length;
    this.floaters.push({ x, y: y + stacked * 0.85, z, text, color });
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
    const cheering = this.victoryBeat > 0 || this.holdingVictory;
    const strideScale = 1.18 + Math.min(1.55, Math.log2(Math.max(1, this.army.count)) * 0.18);
    for (const mat of this.poseMats) setStrideScale(mat, strideScale);
    const fork = this.forks.find((item) => this.z >= item.z && this.z <= item.z + item.length);
    const lane = fork?.lanes.find((item) => Math.abs(this.x - item.x) <= item.width / 2 + 0.05);
    const armySlots = layoutArmy(
      units.map((unit) => ({ tier: unit.tier, scale: tierScale(unit.tier) })),
      this.x,
      this.z - 1.85,
      { maxWidth: lane ? Math.max(1.7, lane.width - 0.18) : 7.4, depthDir: -1, maxDepth: lane ? 5.6 : 8.8, heroX: this.x, heroZ: this.z + 3.45 },
    );
    this.hero.visible = this.army.count > 0 && !this.failed;
    const heroStride = this.reducedMotion ? 0 : Math.sin(this.time * 7.2);
    const heroCheer = cheering && !this.reducedMotion;
    const heroHop = heroCheer ? Math.abs(Math.sin(this.time * 6.6)) * 0.42 : 0;
    const heroBob = this.reducedMotion ? 0 : heroCheer ? heroHop : Math.abs(heroStride) * 0.3;
    this.hero.position.set(this.x, heroBob, this.z + 3.45);
    this.hero.rotation.set(this.reducedMotion ? 0 : heroCheer ? -0.04 : -0.14, Math.PI, heroCheer ? Math.sin(this.time * 5.2) * 0.08 : heroStride * 0.1);
    this.hero.scale.setScalar(1.46);
    setHeroCheer(this.hero, heroCheer ? 1 : 0, 0.2, this.time);
    units.forEach((unit, i) => {
      const mesh = this.soldierMeshes[unit.tier];
      const slot = buckets[unit.tier];
      buckets[unit.tier] += 1;
      const place = armySlots[i];
      if (slot >= mesh.count || !place) return;
      const scale = tierScale(unit.tier);
      const stride = Math.sin(this.time * (cheering ? 5.6 : 7.2) + i * 0.91);
      const wobble = Math.sin(this.z * 3.1 + i) * 0.03;
      const sway = Math.sin(this.z * 2.4 + i * 0.7) * 0.04;
      const beat = clashing ? Math.sin(this.z * 11 + i * 0.7) : cheering ? Math.sin(this.time * 8.2 + i * 0.91) : 0;
      const front = place.z > this.z - 0.35;
      const collapse = clashing && front ? this.clashPulse : 0;
      const lunge = clashing ? 0.28 + beat * 0.16 : 0;
      const recoil = clashing && beat < -0.35 ? 0.08 : 0;
      const hop = cheering ? Math.abs(beat) * 0.46 : 0;
      const runBob = this.reducedMotion ? 0 : Math.abs(stride) * (cheering ? 0.12 : 0.4) * strideScale;
      const clear = place.x + sway;
      this.dummy.position.set(clear, wobble + runBob + Math.abs(beat) * 0.05 - collapse * 0.16 + hop, place.z + lunge - recoil - collapse * 0.12);
      this.dummy.scale.setScalar(scale * (clashing || cheering ? 1 + Math.max(0, beat) * 0.06 : 1) * (1 - collapse * 0.12));
      const lean = this.reducedMotion ? 0 : cheering ? -0.1 : -0.12;
      this.dummy.rotation.set(clashing ? -0.22 - beat * 0.08 - collapse * 0.35 : lean - this.recoil * 0.08, Math.PI + sway * 1.2, beat * 0.1 + stride * 0.05 + collapse * 0.2);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(slot, this.dummy.matrix);
      setPose(mesh, slot, i * 0.91, this.reducedMotion ? 0 : clashing ? 0.55 : cheering ? 0 : 1, this.recoil, 0, cheering && !this.reducedMotion ? 1 : 0);
      {
        const lightX = this.view.night ? 1.05 : -1.12;
        const lightZ = this.view.night ? 0.78 : 0.86;
        this.dummy.position.set(clear + lightX * scale, 0.035, place.z + lightZ * scale);
        this.dummy.scale.set(scale * 3.55, scale * 0.72, 1);
        this.dummy.rotation.set(-Math.PI / 2, 0, this.view.night ? -0.78 : 0.78);
        this.dummy.updateMatrix();
        if (blob < this.blobs.count) {
          this.blobs.setMatrixAt(blob, this.dummy.matrix);
          blob += 1;
        }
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
      const slots = layoutCrowd(members, foe.x, foe.z, { maxWidth: 6.1, depthDir: 1, rowGap: foe.clashing ? 0.78 : 0.92 });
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
        const runBob = this.reducedMotion ? 0 : Math.abs(Math.sin(this.time * 7.2 + i * 0.8)) * 0.52 * strideScale;
        this.dummy.position.set(place.x, bob + runBob + Math.abs(beat) * 0.04 - collapse * 0.18, place.z + lunge + collapse * 0.1);
        this.dummy.scale.setScalar(bodyScale * (foe.clashing ? 1 + Math.max(0, -beat) * 0.05 : 1) * (1 - collapse * 0.14));
        this.dummy.rotation.set(foe.clashing ? 0.2 + beat * 0.08 + collapse * 0.4 : 0, Math.PI, -beat * 0.08 - collapse * 0.18);
        this.dummy.updateMatrix();
        if (isElite && elite < this.enemyElite.count) {
          this.enemyElite.setMatrixAt(elite, this.dummy.matrix);
          setPose(this.enemyElite, elite, i * 0.8, 1, 0, 0);
          elite += 1;
        } else if (foe.ranged) {
          if (ranged < this.enemyRanged.count) {
            this.enemyRanged.setMatrixAt(ranged, this.dummy.matrix);
            setPose(this.enemyRanged, ranged, i * 0.8, 1, 0, 0);
            ranged += 1;
          }
        } else if (melee < this.enemyMelee.count) {
          this.enemyMelee.setMatrixAt(melee, this.dummy.matrix);
          setPose(this.enemyMelee, melee, i * 0.8, foe.clashing ? 0.55 : 1, 0, 0);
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

    const palette = weaponShotColor(this.army.weapon);
    this.shotMat.color.set(palette.trail);
    this.coreMat.color.set(palette.core);
    let pi = 0;
    let ei = 0;
    for (const bullet of this.bullets) {
      this.dummy.rotation.set(0, 0, 0);
      if (bullet.enemy) {
        this.dummy.scale.set(1, 1, 1);
        this.dummy.position.set(bullet.x, 0.78, bullet.z);
        this.dummy.updateMatrix();
        if (ei < 80) this.enemyShots.setMatrixAt(ei++, this.dummy.matrix);
        continue;
      }
      if (pi >= MAX_BULLETS) continue;
      if (this.army.weapon === 'pierce' || this.victoryBeat > 0) continue;
      const rocket = this.army.weapon === 'blast';
      const rifle = this.army.weapon === 'rifle';
      const fat = rocket ? 2.55 : this.army.weapon === 'mg' ? 1.22 : this.army.weapon === 'spread' ? 1.28 : rifle ? 1.16 : 1.12;
      const trail = rocket ? 1.62 : this.army.weapon === 'mg' ? 0.92 : rifle ? 0.86 : 0.88;
      this.dummy.scale.set(fat, fat, trail);
      this.dummy.position.set(bullet.x, rocket ? 1.05 : 0.95, bullet.z - 0.16);
      this.dummy.updateMatrix();
      this.playerShots.setMatrixAt(pi, this.dummy.matrix);
      this.dummy.scale.setScalar(rocket ? 1.9 : this.army.weapon === 'mg' ? 1.05 : rifle ? 1 : 0.95);
      this.dummy.position.set(bullet.x, rocket ? 1.05 : 0.95, bullet.z);
      this.dummy.updateMatrix();
      this.playerCores.setMatrixAt(pi, this.dummy.matrix);
      pi += 1;
    }
    this.hideRest(this.playerShots, pi);
    this.hideRest(this.playerCores, pi);
    this.hideRest(this.enemyShots, ei);
    for (const foe of this.foes) {
      if (foe.count <= 0 || blob >= this.blobs.count) continue;
      const lightX = this.view.night ? 1.12 : -1.18;
      this.dummy.position.set(foe.x + lightX, 0.035, foe.z + 0.82);
      this.dummy.scale.set(3.7, 0.78, 1);
      this.dummy.rotation.set(-Math.PI / 2, 0, this.view.night ? -0.78 : 0.78);
      this.dummy.updateMatrix();
      this.blobs.setMatrixAt(blob, this.dummy.matrix);
      blob += 1;
    }
    this.hideRest(this.blobs, blob);
    this.syncBeam();
  }

  private syncBeam(): void {
    const laser = this.army.weapon === 'pierce' && this.army.count > 0 && !this.failed && this.victoryBeat <= 0;
    if (!laser) {
      this.beam.visible = false;
      this.beamCore.visible = false;
      return;
    }
    let targetZ = this.z + 14;
    for (const foe of this.foes) {
      if (foe.count > 0 && foe.z > this.z && foe.z < targetZ) targetZ = foe.z;
    }
    for (const boss of this.bosses) {
      if (!boss.dead && boss.z > this.z && boss.z < targetZ + 2) targetZ = Math.min(targetZ, boss.z);
    }
    const openKeep = this.bosses.some((boss) => !boss.dead && boss.stage >= 2 && boss.z - this.z < 18);
    if (openKeep) {
      this.beam.visible = false;
      this.beamCore.visible = false;
      return;
    }
    const len = Math.max(1.2, targetZ - this.z - 0.6);
    const mid = this.z + 0.6 + len / 2;
    for (const mesh of [this.beam, this.beamCore]) {
      mesh.visible = true;
      mesh.position.set(this.x, 1.05, mid);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(mesh === this.beam ? 0.42 : 0.55, mesh === this.beam ? 0.42 : 0.55, len);
    }
  }

  private burstDoorDebris(boss: LiveBoss, count: number): void {
    const wood = new THREE.MeshStandardMaterial({ color: '#6b3f22', roughness: 0.72 });
    const cut = new THREE.MeshStandardMaterial({ color: '#c4a574', roughness: 0.62 });
    const stone = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.8 });
    const pale = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.74 });
    for (let i = 0; i < count; i += 1) {
      const woodBit = i % 3 !== 2;
      let mesh: THREE.Object3D;
      if (woodBit) {
        const block = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.42), wood);
        const face = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.1), cut);
        face.position.z = 0.24;
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.28), wood);
        chip.position.set(0.16, 0.18, -0.06);
        chip.rotation.z = 0.4;
        body.castShadow = true;
        face.castShadow = true;
        chip.castShadow = true;
        block.add(body, face, chip);
        block.scale.setScalar(0.92 + (i % 3) * 0.08);
        mesh = block;
      } else {
        const rock = new THREE.Mesh(stoneGeometry(i + 20, true), i % 2 === 0 ? stone : pale);
        rock.castShadow = true;
        mesh = rock;
      }
      const side = i % 2 === 0 ? -1 : 1;
      mesh.position.set(side * (4.35 + Math.random() * 0.45), 1.2 + Math.random() * 1.1, boss.z - 2.2);
      mesh.rotation.set(Math.random() * 0.6, Math.random() * 0.8, Math.random() * 0.5);
      mesh.userData.fade = 1;
      this.root.add(mesh);
      this.debris.push({
        mesh,
        vx: side * (2.4 + Math.random() * 1.4),
        vy: 2.6 + Math.random() * 1.8,
        vz: -0.4 - Math.random() * 0.5,
        rx: (Math.random() - 0.5) * 4.2,
        ry: (Math.random() - 0.5) * 3.4,
        rz: (Math.random() - 0.5) * 3.6,
        settled: false,
        settleAge: 0,
        bounces: 0,
      });
    }
  }

  private beginCollapse(boss: LiveBoss): void {
    const stone = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.78 });
    const dark = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.8 });
    const pale = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.72 });
    for (let i = 0; i < 36; i += 1) {
      const large = i < 8;
      const mesh = new THREE.Mesh(stoneGeometry(i, large), i % 3 === 0 ? pale : i % 2 === 0 ? stone : dark);
      mesh.castShadow = true;
      const side = i % 2 === 0 ? -1 : 1;
      mesh.position.set(side * (4.4 + Math.random() * 0.8), 1.2 + Math.random() * 3.1, boss.z + (Math.random() - 0.5) * 1.8);
      this.root.add(mesh);
      this.debris.push({
        mesh,
        vx: side * (2.2 + Math.random() * (large ? 2.4 : 3.2)),
        vy: 3.8 + Math.random() * 4.6,
        vz: (Math.random() - 0.5) * 2.4,
        rx: (Math.random() - 0.5) * 7,
        ry: (Math.random() - 0.5) * 7,
        rz: (Math.random() - 0.5) * 7,
        settled: false,
        settleAge: 0,
        bounces: 0,
      });
    }
    const hideNames = ['wall', 'gatehouse', 'base', 'arch-interior', 'arch-tympanum', 'door-back', 'smoke', 'hole', 'fire', 'crack-a', 'crack-b', 'crack-c', 'crack-d', 'crack-e', 'crack-f', 'cannon', 'gate-door', 'gate-door-arch', 'arch-cap', 'arch', 'plank-0', 'plank-1', 'plank-2', 'plank-3'];
    for (const name of hideNames) {
      const node = boss.mesh.getObjectByName(name);
      if (node) node.visible = false;
    }
    for (let i = 0; i < 7; i += 1) {
      const merlon = boss.mesh.getObjectByName(`merlon-${i}`);
      if (merlon) merlon.visible = false;
    }
    for (let i = 0; i < 6; i += 1) {
      const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
      if (chunk) chunk.visible = false;
    }
    const rubbleMat = new THREE.MeshStandardMaterial({ color: '#8a847c', roughness: 0.86 });
    for (let i = 0; i < 7; i += 1) {
      const rubble = new THREE.Mesh(stoneGeometry(i + 8, i < 3), rubbleMat);
      const side = i % 2 === 0 ? -1 : 1;
      rubble.position.set(side * (3.35 + (i % 3) * 0.28), 0.2, boss.z - 0.4 + (i % 2) * 0.7);
      rubble.rotation.y = (i - 3) * 0.18;
      rubble.castShadow = true;
      this.root.add(rubble);
      this.rubbleSpots.push({ x: rubble.position.x, z: rubble.position.z });
    }
    this.smoke.puff(0, 1.6, boss.z, '#f4efe8', 14, 2.1, 2.8, 2.1);
    this.smoke.puff(-1.8, 1.2, boss.z, '#e7e5e4', 8, 1.7, 2.4, 1.8);
    this.smoke.puff(1.8, 1.2, boss.z, '#e7e5e4', 8, 1.7, 2.4, 1.8);
    this.particles.burst(0, 1.8, boss.z, '#d6d3d1', 28, 3.4);
    boss.sprite.visible = false;
    this.poseFallenTowers(boss, 0.08);
  }

  private scatterVictoryRubble(keepZ: number): void {
    const rubbleMat = new THREE.MeshStandardMaterial({ color: '#8a847c', roughness: 0.86 });
    for (let i = 0; i < 9; i += 1) {
      const rubble = new THREE.Mesh(stoneGeometry(i + 11, i % 3 === 0), rubbleMat);
      const side = i % 2 === 0 ? -1 : 1;
      rubble.position.set(side * (3.42 + (i % 3) * 0.26), 0.18, keepZ - 1.4 + Math.floor(i / 5) * 1.5 + (i % 2) * 0.45);
      rubble.rotation.y = (i - 4) * 0.16;
      rubble.castShadow = true;
      rubble.receiveShadow = true;
      this.root.add(rubble);
      this.rubbleSpots.push({ x: rubble.position.x, z: rubble.position.z });
    }
  }

  private leaveFallenKeep(boss: LiveBoss): void {
    boss.mesh.visible = true;
    for (const name of ['wall', 'gatehouse', 'base', 'gate-door', 'gate-door-arch', 'arch-cap', 'arch-tympanum', 'door-back', 'arch-interior', 'arch', 'smoke', 'hole', 'fire', 'cannon', 'crack-a', 'crack-b', 'crack-c', 'crack-d', 'crack-e', 'crack-f', 'plank-0', 'plank-1', 'plank-2', 'plank-3']) {
      const node = boss.mesh.getObjectByName(name);
      if (node) node.visible = false;
    }
    for (let i = 0; i < 7; i += 1) {
      const merlon = boss.mesh.getObjectByName(`merlon-${i}`);
      if (merlon) merlon.visible = false;
    }
    for (let i = 0; i < 6; i += 1) {
      const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
      if (chunk) chunk.visible = false;
    }
    boss.mesh.traverse((obj) => {
      if (obj instanceof THREE.Sprite) obj.visible = false;
    });
    this.settleFallenTowers(boss);
  }

  private poseFallenTowers(boss: LiveBoss, t: number): void {
    if (boss.mesh.userData.shattered) return;
    const fall = Math.max(0, Math.min(1, t * 1.2));
    const towerL = boss.mesh.getObjectByName('tower-l');
    const towerR = boss.mesh.getObjectByName('tower-r');
    if (towerL) {
      towerL.visible = true;
      towerL.rotation.x = fall * 0.18;
      towerL.rotation.z = fall * 0.72;
      towerL.position.x = -3.05 - fall * 0.7;
      towerL.position.y = fall * 0.92;
      towerL.position.z = 0.35 + fall * 0.4;
    }
    if (towerR) {
      towerR.visible = true;
      towerR.rotation.x = fall * 0.16;
      towerR.rotation.z = -fall * 0.74;
      towerR.position.x = 3.05 + fall * 0.68;
      towerR.position.y = fall * 0.92;
      towerR.position.z = 0.35 + fall * 0.38;
    }
  }

  private settleFallenTowers(boss: LiveBoss): void {
    if (boss.mesh.userData.toppled) return;
    boss.mesh.userData.toppled = true;
    this.poseFallenTowers(boss, 1);
    this.shatterTowers(boss);
    this.smoke.puff(-3.4, 0.8, boss.z, '#f4efe8', 8, 1.5, 2.2, 1.6);
    this.smoke.puff(3.4, 0.8, boss.z, '#f4efe8', 8, 1.5, 2.2, 1.6);
  }

  private shatterTowers(boss: LiveBoss): void {
    if (boss.mesh.userData.shattered) return;
    boss.mesh.userData.shattered = true;
    const stone = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.78 });
    const pale = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.7 });
    for (const name of ['tower-l', 'tower-r'] as const) {
      const tower = boss.mesh.getObjectByName(name);
      if (!tower) continue;
      const origin = new THREE.Vector3();
      tower.getWorldPosition(origin);
      tower.visible = false;
      const side = name === 'tower-l' ? -1 : 1;
      for (let i = 0; i < 12; i += 1) {
        const mesh = new THREE.Mesh(stoneGeometry(i + 30, i < 5), i % 2 === 0 ? stone : pale);
        mesh.castShadow = true;
        mesh.scale.setScalar(2.4 + (i % 4) * 0.28);
        mesh.position.set(side * (4.5 + (i % 4) * 0.28), 1.6 + (i % 5) * 0.55, origin.z + (i % 3) * 0.22);
        mesh.rotation.set(i * 0.4, i * 0.3, i * 0.2);
        mesh.userData.fade = 1;
        this.root.add(mesh);
        this.debris.push({
          mesh,
          vx: side * (1.8 + Math.random() * 2.1) + (Math.random() - 0.5) * 0.7,
          vy: 6.2 + Math.random() * 3.2,
          vz: (Math.random() - 0.5) * 1.4,
          rx: (Math.random() - 0.5) * 12,
          ry: (Math.random() - 0.5) * 12,
          rz: (Math.random() - 0.5) * 12,
          settled: false,
          settleAge: 0,
          bounces: 0,
        });
      }
    }
    this.particles.burst(-3.3, 1.1, boss.z, '#d6d3d1', 16, 3.2);
    this.particles.burst(3.3, 1.1, boss.z, '#d6d3d1', 16, 3.2);
  }

  private spawnVictoryFireworks(z: number): void {
    if (this.reducedMotion) return;
    const palette = ['#f5c542', '#67e8f9', '#fb7185', '#fde68a', '#ffffff'];
    for (let i = 0; i < 3; i += 1) {
      const color = palette[Math.floor(Math.random() * palette.length)]!;
      this.particles.burst((Math.random() - 0.5) * 3.4, 4.6 + Math.random() * 1.4, z + 1.4 + Math.random(), color, 14, 3.6, 2.6, 3.2);
    }
  }

  private spawnVictoryConfetti(z: number): void {
    if (this.reducedMotion) return;
    const palette = ['#f5c542', '#67e8f9', '#fb7185', '#fde68a', '#ffffff', '#86efac'];
    for (let i = 0; i < 64; i += 1) {
      const spark = i % 3 === 0;
      const color = palette[i % palette.length]!;
      let mesh: THREE.Object3D;
      if (spark) {
        const glint = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.055, 0),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.15, fog: false }),
        );
        mesh = glint;
      } else {
        const paper = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.02, 0.26),
          new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.28, metalness: 0.42, emissive: color, emissiveIntensity: 0.35, transparent: true }),
        );
        paper.castShadow = true;
        mesh = paper;
      }
      mesh.position.set((Math.random() - 0.5) * 6.6, 3.6 + Math.random() * 3.4, Math.max(z, this.z + 5.2) + Math.random() * 5.4);
      mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
      this.root.add(mesh);
      this.confetti.push({
        mesh,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 0.5 + Math.random() * 1.3,
        vz: (Math.random() - 0.5) * 0.9,
        spin: (Math.random() - 0.5) * 10,
      });
    }
    this.particles.burst((Math.random() - 0.5) * 2.2, 4.2, z + 0.8, '#fff7d6', 18, 3.4, 2.2, 2.4);
  }

  private tickVictoryConfetti(dt: number, z: number): void {
    if (this.reducedMotion) return;
    if (this.confetti.length < 46) this.spawnVictoryConfetti(z);
    for (const bit of this.confetti) {
      bit.vy -= 2.4 * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y += bit.vy * dt;
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.rotation.z += bit.spin * dt;
      bit.mesh.rotation.x += bit.spin * 1.4 * dt;
      bit.mesh.rotation.y += bit.spin * 1.8 * dt;
      const paper = bit.mesh as THREE.Mesh;
      if (paper.material instanceof THREE.MeshStandardMaterial) {
        paper.material.emissiveIntensity = 0.18 + Math.abs(Math.sin(this.time * 9 + bit.spin)) * 0.85;
        const ahead = bit.mesh.position.z - this.z;
        paper.material.opacity = ahead < 2.4 ? Math.max(0, (ahead - 1.2) / 1.2) : 1;
      }
      if (bit.mesh.position.y < 0.2 || bit.mesh.position.z < this.z + 1.8) {
        bit.mesh.position.set((Math.random() - 0.5) * 6.4, 5.2 + Math.random() * 1.4, this.z + 5.4 + Math.random() * 4.6);
        bit.vy = 0.3 + Math.random();
        bit.vz = Math.abs(bit.vz) * 0.4;
      }
    }
  }

  private updateDebris(dt: number): void {
    for (const boss of this.bosses) {
      for (let i = 0; i < 6; i += 1) {
        const chunk = boss.mesh.getObjectByName(`chunk-${i}`);
        if (!chunk || !chunk.visible) continue;
        if (chunk.position.y <= 0.28 || !chunk.userData.fall) chunk.visible = false;
      }
    }
    for (const bit of this.debris) {
      if (Math.abs(bit.mesh.position.x) < 4.2) {
        bit.mesh.position.x += (bit.mesh.position.x >= 0 ? 1 : -1) * dt * 10;
        bit.vx += (bit.mesh.position.x >= 0 ? 1 : -1) * dt * 8;
      }
      if (bit.settled) {
        bit.settleAge += dt;
        const fadeStart = 0.38;
        const fade = bit.settleAge <= fadeStart ? 1 : Math.max(0, 1 - (bit.settleAge - fadeStart) / 0.72);
        bit.mesh.scale.setScalar(Math.max(0.08, fade));
        bit.mesh.position.y = 0.16 - (1 - fade) * 0.12;
        bit.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material.transparent = true;
            obj.material.opacity = fade;
          }
        });
        if (fade <= 0.02) bit.mesh.visible = false;
        if (Math.abs(bit.mesh.position.x) < 4.2) bit.mesh.position.x = bit.mesh.position.x >= 0 ? 4.75 : -4.75;
        continue;
      }
      bit.vy -= 12.5 * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y += bit.vy * dt;
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.rotation.x += bit.rx * dt;
      bit.mesh.rotation.y += bit.ry * dt;
      bit.mesh.rotation.z += bit.rz * dt;
      if (bit.mesh.position.y <= 0.16) {
        bit.mesh.position.y = 0.16;
        bit.bounces += 1;
        bit.vy = Math.abs(bit.vy) * (bit.bounces < 3 ? 0.42 : 0);
        bit.vx *= 0.7;
        bit.vz *= 0.7;
        bit.rx *= 0.55;
        bit.ry *= 0.55;
        bit.rz *= 0.55;
        if (bit.bounces >= 3 || Math.abs(bit.vy) < 0.7) {
          bit.settled = true;
          bit.settleAge = 0;
          bit.vy = 0;
          bit.mesh.rotation.x = 0.12;
          bit.mesh.rotation.z = (bit.mesh.position.x >= 0 ? 1 : -1) * 0.18;
          if (Math.abs(bit.mesh.position.x) < 4.2) bit.mesh.position.x = bit.mesh.position.x >= 0 ? 4.75 : -4.75;
        }
      }
    }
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
  if (gate.op === 'atk') return t(gateLang(), 'atkUp');
  if (gate.op === 'rate') return t(gateLang(), 'rateUp');
  return t(gateLang(), 'weaponUp');
}

function weaponShotColor(weapon: WeaponId): { core: string; trail: string } {
  if (weapon === 'spread') return { core: '#67e8f9', trail: '#06b6d4' };
  if (weapon === 'mg') return { core: '#fb923c', trail: '#f97316' };
  if (weapon === 'pierce') return { core: '#a5f3fc', trail: '#22d3ee' };
  if (weapon === 'blast') return { core: '#fb923c', trail: '#c2410c' };
  return { core: '#f59e0b', trail: '#d97706' };
}

let activeLang: Lang = 'zh';

export function setWorldLanguage(lang: Lang): void {
  activeLang = lang;
}

function gateLang(): Lang {
  return activeLang;
}

const BOSS_EN: Record<string, string> = {
  前哨木堡: 'Outpost Keep',
  石墙哨站: 'Stone Post',
  铁皮碉堡: 'Iron Bunker',
  峡谷关隘: 'Canyon Gate',
  弩炮塔: 'Ballista Tower',
  金库外堡: 'Vault Keep',
  装甲仓库: 'Armor Depot',
  双塔要塞: 'Twin Towers',
  夜袭指挥部: 'Night HQ',
  终焉城堡: 'Final Keep',
  余烬堡: 'Ash Keep',
  无尽前哨: 'Endless Post',
};

function stoneGeometry(seed: number, large: boolean): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(large ? 0.46 : 0.26, 0);
  geo.scale(0.85 + (seed % 3) * 0.16, 0.62 + (seed % 2) * 0.18, 0.78 + (seed % 4) * 0.1);
  return geo;
}

function archPrism(radius: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-radius, 0);
  shape.absarc(0, 0, radius, Math.PI, 0, true);
  shape.lineTo(-radius, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 18 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function bossLabel(name: string): string {
  if (gateLang() !== 'en') return name;
  if (BOSS_EN[name]) return BOSS_EN[name]!;
  const mini = name.match(/^迷你首领\s+(\d+)$/);
  return mini ? `${t('en', 'miniBoss')} ${mini[1]}` : name;
}

function weaponName(weapon: WeaponId): string {
  return weaponLabel(weapon, activeLang);
}
