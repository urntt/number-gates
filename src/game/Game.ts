import { getLevel, LEVELS } from '../logic/levels.ts';
import { loadSave, recordCampaignWin, recordEndlessRun, withSettings, writeSave } from '../logic/save.ts';
import { campaignCoins, campaignStars, endlessCoins, endlessScore } from '../logic/score.ts';
import { buyCharacter, buyUpgrade, startingArmy, unlockCharacter } from '../logic/shop.ts';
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
    });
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
    this.teardownWorld();
    this.paused = false;
    this.mode = 'menu';
    this.input.enabled = false;
    this.audio.startMusic();
    this.audio.setMood('menu');
    this.ui.menu(this.save, {
      campaign: () => this.ui.levels(this.save, (id) => this.startCampaign(id), () => this.showMenu()),
      endless: () => this.startEndless(),
      shop: () => this.showShop(),
      chars: () => this.showChars(),
      settings: () => this.showSettings(),
    });
  }

  private showShop(): void {
    this.ui.shop(
      this.save,
      (id) => {
        this.save = buyUpgrade(this.save, id);
        this.persist();
        this.audio.click();
        this.showShop();
      },
      () => this.showMenu(),
    );
  }

  private showChars(): void {
    this.ui.chars(
      this.save,
      (id) => {
        if (this.save.characters.includes(id)) {
          this.save = { ...this.save, selectedCharacter: id };
          this.persist();
        }
        this.showChars();
      },
      (id) => {
        this.save = buyCharacter(this.save, id);
        this.persist();
        this.showChars();
      },
      () => this.showMenu(),
    );
  }

  private showSettings(): void {
    this.ui.settings(
      this.save,
      (key) => {
        this.save = withSettings(this.save, { [key]: !this.save.settings[key] });
        this.persist();
        this.applySettings();
        this.showSettings();
      },
      (quality: QualityId) => {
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
    if (!this.save.tutorialDone) {
      this.ui.tutorial(() => {
        this.save = { ...this.save, tutorialDone: true };
        this.persist();
        this.beginCampaign(id);
      });
      return;
    }
    this.beginCampaign(id);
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
    if (this.mode === 'campaign') this.beginCampaign(this.levelId);
    else if (this.mode === 'endless') this.startEndless();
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
    if (cue === 'gate') this.audio.gate();
    if (cue === 'coin') this.audio.coin();
    if (cue === 'merge') this.audio.merge();
    if (cue === 'explode') this.audio.explode();
    if (this.save.settings.vibration && cue !== 'shoot' && navigator.vibrate) navigator.vibrate(12);
  }

  private finishRun(win: boolean): void {
    if (!this.world) return;
    const snap = this.world.snapshot();
    this.teardownWorld();
    this.input.enabled = false;
    if (this.mode === 'campaign') {
      if (win) {
        const stars = campaignStars(snap.army.count, snap.peak);
        const coins = campaignCoins(snap.kills, snap.crates, stars, this.levelId);
        this.save = recordCampaignWin(this.save, this.levelId, stars, coins, LEVELS.length);
        for (const id of snap.rescued) this.save = unlockCharacter(this.save, id);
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
    this.save = recordEndlessRun(this.save, score, coins);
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
    };
    (window as unknown as { __NG__: typeof api }).__NG__ = api;
  }
}
