import { getLevel, LEVELS } from '../logic/levels.ts';
import { loadSave, recordCampaignWin, recordEndlessRun, writeSave } from '../logic/save.ts';
import { campaignCoins, campaignStars, endlessCoins, endlessScore } from '../logic/score.ts';
import { buyCharacter, buyUpgrade, startingArmy, unlockCharacter } from '../logic/shop.ts';
import type { SaveData } from '../logic/types.ts';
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
  private running = true;
  private stage: HTMLElement;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, stage: HTMLElement) {
    this.stage = stage;
    this.scene = new GameScene(canvas);
    this.ui = new GameUI(uiRoot);
    this.input = new InputController(stage);
    this.audio.setMuted(this.save.muted);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.showMenu();
    this.loop(this.last);
    this.exposeDebug();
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
    this.mode = 'menu';
    this.ui.menu(this.save, {
      campaign: () => this.ui.levels(this.save, (id) => this.startCampaign(id), () => this.showMenu()),
      endless: () => this.startEndless(),
      shop: () => this.showShop(),
      chars: () => this.showChars(),
      mute: () => this.toggleMute(() => this.showMenu()),
    });
  }

  private showShop(): void {
    this.ui.shop(
      this.save,
      (id) => {
        this.save = buyUpgrade(this.save, id);
        this.persist();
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

  private toggleMute(refresh: () => void): void {
    this.save = { ...this.save, muted: !this.save.muted };
    this.audio.setMuted(this.save.muted);
    this.persist();
    refresh();
  }

  private startCampaign(id: number): void {
    const level = getLevel(id);
    if (!level) return;
    this.audio.unlock();
    this.levelId = id;
    this.mode = 'campaign';
    const start = startingArmy(this.save, level.startCount);
    this.beginWorld(new World(this.scene, { ...start, weapon: 'rifle' }, 'campaign', level));
  }

  private startEndless(seed = Date.now() >>> 0): void {
    this.audio.unlock();
    this.mode = 'endless';
    const start = startingArmy(this.save, 1);
    this.beginWorld(new World(this.scene, { ...start, weapon: 'rifle' }, 'endless', undefined, seed));
  }

  private beginWorld(world: World): void {
    this.teardownWorld();
    this.world = world;
    this.ui.hud(
      this.save.muted,
      () => this.toggleMute(() => this.ui.hud(this.save.muted, () => this.toggleMute(() => undefined), () => this.showMenu())),
      () => this.showMenu(),
    );
  }

  private teardownWorld(): void {
    this.world?.dispose();
    this.world = null;
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    if (this.world) {
      this.world.update(dt, this.input.targetX, this.input.axis());
      const snap = this.world.snapshot();
      this.ui.updateHud(snap);
      const rect = this.stage.getBoundingClientRect();
      for (const floater of this.world.takeFloaters()) {
        const p = this.scene.project(floater.x, floater.y, floater.z, rect.width, rect.height);
        this.ui.floater(p.x, p.y, floater.text, floater.color);
      }
      this.scene.follow(this.world.x, this.world.z, dt);
      if (snap.failed || snap.finished) this.finishRun(snap.finished && !snap.failed);
    } else {
      this.scene.follow(0, 8, dt);
    }
    this.scene.render();
    requestAnimationFrame(this.loop);
  };

  private finishRun(win: boolean): void {
    if (!this.world) return;
    const snap = this.world.snapshot();
    this.teardownWorld();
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
          lines: [`星级 ${'★'.repeat(stars)}`, `剩余兵力 ${snap.army.count}`, `获得金币 ${coins}`],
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
    for (const id of snap.rescued) this.save = unlockCharacter(this.save, id);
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
      startCampaign: (id: number) => this.startCampaign(id),
      startEndless: (seed?: number) => this.startEndless(seed),
      getState: () => this.world?.snapshot() ?? { mode: this.mode, save: this.save },
      setArmyX: (x: number) => {
        if (this.world) this.world.x = x;
      },
      forceWin: () => {
        if (this.world) {
          this.world.finished = true;
          this.world.failed = false;
          this.world.z = this.world.levelLength;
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
