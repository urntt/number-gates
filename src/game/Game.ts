import { getLevel, LEVELS } from '../logic/levels.ts';
import { loadSave, recordCampaignWin, recordEndlessRun, withSettings, writeSave } from '../logic/save.ts';
import { campaignCoins, campaignStars, endlessCoins, endlessScore } from '../logic/score.ts';
import { buyCharacter, buyUpgrade, CHARACTERS, grantMilestoneCharacters, startingArmy, unlockCharacter } from '../logic/shop.ts';
import { PortraitPreview } from './portraits.ts';
import type { QualityId, SaveData } from '../logic/types.ts';
import { GameAudio } from './audio.ts';
import { InputController } from './input.ts';
import { GameScene } from './scene.ts';
import { GameUI } from './ui.ts';
import { World, type RunMode } from './world.ts';

export class Game {
  private save: SaveData = loadSave();
  private scene: GameScene;
  private ui: GameUI;
  private input: InputController;
  private audio = new GameAudio();
  private world: World | null = null;
  private mode: RunMode | 'menu' = 'menu';
  private levelId = 1;
  private last = performance.now();
  private paused = false;
  private stage: HTMLElement;
  private autoplay = false;
  private pauseLatch = false;
  private frameMs = 16;
  private slowFrames = 0;
  private runtimeQuality: QualityId | null = null;
  private preview: PortraitPreview | null = null;
  private previewFrame = 0;
  private pendingUnlock = 0;
  private coachHold = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, stage: HTMLElement) {
    this.stage = stage;
    this.scene = new GameScene(canvas);
    this.ui = new GameUI(uiRoot);
    this.input = new InputController(stage);
    this.applySettings();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    window.visualViewport?.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.world && !this.paused) this.pause();
      if (!document.hidden) {
        this.audio.unlock();
        this.last = performance.now();
      }
    });
    this.save = grantMilestoneCharacters(this.save);
    this.showMenu();
    this.loop(this.last);
    this.exposeDebug();
  }

  private applySettings(): void {
    this.audio.setSfx(this.save.settings.sfx);
    this.audio.setMusic(this.save.settings.music);
    const quality = this.runtimeQuality ?? this.save.settings.quality;
    this.scene.setQuality(quality);
    this.world?.setParticleBudget(quality === 'low' ? 60 : quality === 'medium' ? 120 : 220);
  }

  private resize(): void {
    const rect = this.stage.getBoundingClientRect();
    this.scene.resize(rect.width, rect.height);
  }

  private persist(): void {
    writeSave(this.save);
  }

  private showMenu(): void {
    this.stopPreview();
    this.teardownWorld();
    this.paused = false;
    this.mode = 'menu';
    this.input.enabled = false;
    this.audio.startMusic();
    this.audio.setMood('menu');
    this.ui.menu(this.save, {
      campaign: () => {
        this.audio.click();
        const unlock = this.pendingUnlock;
        this.pendingUnlock = 0;
        this.ui.levels(this.save, (id) => this.startCampaign(id), () => this.showMenu(), unlock);
      },
      endless: () => { this.audio.click(); this.startEndless(); },
      shop: () => { this.audio.click(); this.showShop(); },
      chars: () => { this.audio.click(); this.showChars(); },
      settings: () => { this.audio.click(); this.showSettings(); },
    });
  }

  private showShop(): void {
    this.stopPreview();
    this.ui.shop(
      this.save,
      (id) => {
        const before = this.save.coins;
        this.save = buyUpgrade(this.save, id);
        if (this.save.coins === before) return;
        this.persist();
        this.audio.buy();
        this.showShop();
        this.ui.pulseShop(id);
      },
      () => this.showMenu(),
    );
  }

  private showChars(): void {
    this.stopPreview();
    const mount = this.ui.chars(
      this.save,
      (id) => {
        if (this.save.characters.includes(id)) {
          this.audio.click();
          this.save = { ...this.save, selectedCharacter: id };
          this.persist();
        }
        this.showChars();
      },
      (id) => {
        const before = this.save.coins;
        this.save = buyCharacter(this.save, id);
        if (this.save.coins !== before) this.audio.buy();
        this.persist();
        this.showChars();
      },
      () => this.showMenu(),
    );
    if (!mount) return;
    this.preview = new PortraitPreview();
    this.preview.setCharacter(this.save.selectedCharacter);
    mount.appendChild(this.preview.canvas);
    const started = performance.now();
    const tick = (now: number) => {
      if (!this.preview) return;
      this.preview.tick((now - started) / 1000);
      this.previewFrame = requestAnimationFrame(tick);
    };
    this.previewFrame = requestAnimationFrame(tick);
  }

  private stopPreview(): void {
    if (this.previewFrame) cancelAnimationFrame(this.previewFrame);
    this.previewFrame = 0;
    this.preview?.dispose();
    this.preview = null;
  }

  private showSettings(): void {
    this.stopPreview();
    this.ui.settings(
      this.save,
      (key) => {
        this.audio.click();
        this.save = withSettings(this.save, { [key]: !this.save.settings[key] });
        this.persist();
        this.applySettings();
        this.showSettings();
      },
      (quality: QualityId) => {
        this.audio.click();
        this.save = withSettings(this.save, { quality });
        this.persist();
        this.applySettings();
        this.resize();
        this.showSettings();
      },
      () => this.showMenu(),
    );
  }

  private startCampaign(id: number): void {
    const level = getLevel(id);
    if (!level) return;
    this.beginCampaign(id);
    if (!this.save.tutorialDone && id === 1) this.showCoach();
  }

  private beginCampaign(id: number): void {
    const level = getLevel(id);
    if (!level) return;
    this.audio.unlock();
    this.levelId = id;
    this.mode = 'campaign';
    const start = startingArmy(this.save, level.startCount);
    this.scene.setTheme(id);
    this.beginWorld(new World(this.scene, { ...start, weapon: 'rifle' }, 'campaign', level, 1, this.save.selectedCharacter));
  }

  private startEndless(seed = Date.now() >>> 0): void {
    this.audio.unlock();
    this.mode = 'endless';
    const start = startingArmy(this.save, 8);
    this.scene.setTheme(1);
    this.beginWorld(new World(this.scene, { ...start, weapon: 'rifle' }, 'endless', undefined, seed, this.save.selectedCharacter));
  }

  private beginWorld(world: World): void {
    this.teardownWorld();
    this.world = world;
    this.world.autoplay = this.autoplay;
    this.paused = false;
    this.input.enabled = true;
    this.applySettings();
    this.ui.hud(() => this.pause());
    this.audio.setMood('fight');
  }

  private pause(): void {
    if (!this.world || this.paused) return;
    this.paused = true;
    this.input.enabled = false;
    this.ui.pause(
      () => this.resume(),
      () => this.restart(),
      () => this.showMenu(),
    );
  }

  private resume(): void {
    this.paused = false;
    this.input.enabled = true;
    this.ui.hidePause();
    this.last = performance.now();
  }

  private restart(): void {
    if (this.mode === 'campaign') {
      this.beginCampaign(this.levelId);
      if (!this.save.tutorialDone && this.levelId === 1) this.showCoach();
    } else if (this.mode === 'endless') this.startEndless();
  }

  private teardownWorld(): void {
    this.world?.dispose();
    this.world = null;
  }

  private loop = (now: number): void => {
    const frameDt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    const pauseNow = this.input.pausePressed();
    if (pauseNow && !this.pauseLatch && this.world && !this.paused) this.pause();
    this.pauseLatch = pauseNow;
    if (this.world && !this.paused) {
      let remaining = frameDt;
      while (remaining > 0 && this.world && !this.world.finished && !this.world.failed) {
        const dt = Math.min(1 / 60, remaining);
        this.world.update(dt, this.input.pointerNx, this.input.pointerActive, this.input.axis());
        remaining -= dt;
      }
      const dt = frameDt;
      const snap = this.world.snapshot();
      this.ui.updateHud(snap);
      this.tickCoach();
      const rect = this.stage.getBoundingClientRect();
      for (const floater of this.world.takeFloaters()) {
        const p = this.scene.project(floater.x, floater.y, floater.z, rect.width, rect.height);
        this.ui.floater(p.x, p.y, floater.text, floater.color);
      }
      for (const cue of this.world.takeSfx()) this.playCue(cue);
      this.audio.setMood(snap.bossHp !== null ? 'boss' : 'fight');
      this.scene.follow(this.world.x, this.world.z, dt, this.world.army.count, this.world.focusZ(), snap.bossIntro);
      if (snap.failed || snap.finished) this.finishRun(snap.finished && !snap.failed);
    } else if (this.world && this.paused) {
      const snap = this.world.snapshot();
      if (snap.failed || snap.finished) this.finishRun(snap.finished && !snap.failed);
    } else if (!this.world) {
      this.scene.follow(0, 8, frameDt, 1);
    }
    this.scene.render();
    this.noteFrame(frameDt);
    requestAnimationFrame(this.loop);
  };

  private noteFrame(dt: number): void {
    this.frameMs = this.frameMs * 0.9 + dt * 1000 * 0.1;
    if (this.frameMs < 33) {
      this.slowFrames = 0;
      return;
    }
    this.slowFrames += 1;
    if (this.slowFrames < 55) return;
    const current = this.runtimeQuality ?? this.save.settings.quality;
    const next: QualityId | null = current === 'high' ? 'medium' : current === 'medium' ? 'low' : null;
    this.slowFrames = 0;
    if (!next) return;
    this.runtimeQuality = next;
    this.applySettings();
    this.resize();
  }

  private playCue(cue: string): void {
    if (cue === 'shoot') this.audio.shoot(this.world?.army.weapon ?? 'rifle');
    if (cue === 'hit') this.audio.hit();
    if (cue.startsWith('gate:')) this.audio.gate(cue.slice(5));
    if (cue === 'coin') this.audio.coin();
    if (cue === 'merge') this.audio.merge();
    if (cue === 'explode') this.audio.explode();
    if (cue === 'shield') this.audio.shield();
    this.buzz(cue);
  }

  private buzz(cue: string): void {
    if (!this.save.settings.vibration || cue === 'shoot' || !navigator.vibrate) return;
    if (cue === 'hit') navigator.vibrate(8);
    else if (cue === 'shield') navigator.vibrate([12, 30, 12]);
    else if (cue.startsWith('gate:')) navigator.vibrate(14);
    else navigator.vibrate(18);
  }

  private coachStep = 0;

  private showCoach(): void {
    this.coachStep = 0;
    this.coachHold = performance.now();
    this.ui.coach('左右滑动，部队会跟着你移动。', () => this.finishCoach());
  }

  private finishCoach(): void {
    this.save = { ...this.save, tutorialDone: true };
    this.persist();
    this.ui.hideCoach();
  }

  private tickCoach(): void {
    if (this.save.tutorialDone || !this.world || this.levelId !== 1 || this.mode !== 'campaign') return;
    const snap = this.world.snapshot();
    const held = performance.now() - this.coachHold > 1400;
    const before = this.coachStep;
    if (held && this.coachStep === 0 && Math.abs(snap.x) > 0.7) this.coachStep = 1;
    else if (held && this.coachStep === 1 && snap.gatesPassed >= 1) this.coachStep = 2;
    else if (held && this.coachStep === 2 && snap.crates >= 1) this.coachStep = 3;
    else if (held && this.coachStep === 3 && snap.shootHits >= 1) {
      this.finishCoach();
      return;
    }
    if (this.coachStep !== before) this.coachHold = performance.now();
    const lines = [
      '左右滑动，部队会跟着你移动。',
      '穿过绿色加号门或蓝色乘号门。',
      '射击数字箱，救出里面的士兵。',
      '射击带进度条的门，数字会变大；也可以改走旁边的门。',
    ];
    this.ui.coach(lines[this.coachStep] ?? lines[0]!, () => this.finishCoach());
  }

  private finishRun(win: boolean): void {
    if (!this.world) return;
    const snap = this.world.snapshot();
    this.teardownWorld();
    this.input.enabled = false;
    if (this.mode === 'campaign') {
      if (win) {
        const stars = campaignStars(snap.army.count, snap.peak);
        const character = CHARACTERS.find((item) => item.id === this.save.selectedCharacter);
        const coinBonus = character?.coinBonus ?? 0;
        const coins = campaignCoins(snap.kills, snap.crates, stars, this.levelId, coinBonus);
        const beforeUnlock = this.save.unlockedLevel;
        this.save = recordCampaignWin(this.save, this.levelId, stars, coins, LEVELS.length);
        for (const id of snap.rescued) this.save = unlockCharacter(this.save, id);
        this.save = grantMilestoneCharacters(this.save);
        if (this.save.unlockedLevel > beforeUnlock) this.pendingUnlock = this.save.unlockedLevel;
        this.persist();
        this.audio.win();
        this.ui.result({
          win: true,
          title: '关卡完成',
          stars,
          lines: [`剩余兵力 ${snap.army.count}`, `获得金币 ${coins}`],
          primary: this.levelId < LEVELS.length ? '下一关' : '返回关卡',
          onPrimary: () => (this.levelId < LEVELS.length ? this.startCampaign(this.levelId + 1) : this.showMenu()),
          onMenu: () => this.showMenu(),
        });
      } else {
        this.audio.lose();
        this.ui.result({
          win: false,
          title: '任务失败',
          lines: [`击破 ${snap.kills}`, '兵力归零'],
          primary: '重试',
          onPrimary: () => this.startCampaign(this.levelId),
          onMenu: () => this.showMenu(),
        });
      }
      return;
    }

    const score = endlessScore(snap.z, snap.kills);
    const coins = endlessCoins(snap.z, snap.kills, snap.miniBosses);
    this.save = grantMilestoneCharacters(recordEndlessRun(this.save, score, coins));
    this.persist();
    this.audio.lose();
    this.ui.result({
      win: false,
      title: '无尽结束',
      lines: [`分数 ${score}`, `最高分 ${this.save.endlessBest}`, `距离 ${Math.floor(snap.z)} · 击破 ${snap.kills}`, `获得金币 ${coins}`],
      primary: '再来一局',
      onPrimary: () => this.startEndless(),
      onMenu: () => this.showMenu(),
    });
  }

  private exposeDebug(): void {
    const api = {
      startCampaign: (id: number) => {
        this.save = { ...this.save, tutorialDone: true };
        this.beginCampaign(id);
      },
      startEndless: (seed?: number) => this.startEndless(seed),
      getState: () => this.world?.snapshot() ?? { mode: this.mode, paused: this.paused, save: this.save },
      setArmyX: (x: number) => {
        if (this.world) this.world.x = x;
      },
      setAutoplay: (on: boolean) => {
        this.autoplay = on;
        if (this.world) this.world.autoplay = on;
      },
      setStrategy: (strategy: 'optimal' | 'add' | 'mul' | 'random', seed = 1) => {
        if (this.world) this.world.setStrategy(strategy, seed);
      },
      runToEnd: (maxSteps = 24000) => {
        if (!this.world) return null;
        this.paused = true;
        this.world.autoplay = true;
        for (let i = 0; i < maxSteps; i += 1) {
          if (this.world.finished || this.world.failed) break;
          this.world.update(1 / 60, 0, false, 0);
        }
        return this.world.snapshot();
      },
      pause: () => this.pause(),
      resume: () => this.resume(),
      forceWin: () => {
        if (this.world) {
          this.world.finished = true;
          this.world.failed = false;
        }
      },
      forceLose: () => {
        if (this.world) {
          this.world.army.count = 0;
          this.world.failed = true;
        }
      },
      grantPower: (n: number) => {
        if (this.world) {
          this.world.army.count = n;
          this.world.peak = Math.max(this.world.peak, n);
        }
      },
      stats: () => ({
        particles: this.world?.liveParticles() ?? 0,
        paused: this.paused,
        hidden: document.hidden,
      }),
    };
    (window as unknown as { __NG__: typeof api }).__NG__ = api;
  }
}
