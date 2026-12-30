import { CHARACTERS, UPGRADES, upgradeCost } from '../logic/shop.ts';
import { LEVELS } from '../logic/levels.ts';
import { weaponLabel } from '../logic/gates.ts';
import type { SaveData } from '../logic/types.ts';
import type { WorldSnapshot } from './world.ts';

export type UiScreen = 'menu' | 'levels' | 'shop' | 'chars' | 'hud' | 'result';

export class GameUI {
  readonly root: HTMLElement;
  private floatLayer: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  clear(): void {
    this.root.innerHTML = '';
    this.floatLayer = null;
  }

  menu(save: SaveData, handlers: { campaign: () => void; endless: () => void; shop: () => void; chars: () => void; mute: () => void }): void {
    this.clear();
    this.root.innerHTML = `
      <div class="screen solid menu interactive">
        <h1 class="title">数字之门</h1>
        <p class="subtitle">Number Gates · 一指滑动，火力成长</p>
        <p class="hint">金币 ${save.coins} · 无尽最高分 ${save.endlessBest}</p>
        <div class="stack">
          <button data-act="campaign">关卡模式</button>
          <button data-act="endless">无尽模式</button>
          <button class="secondary" data-act="shop">升级商店</button>
          <button class="secondary" data-act="chars">角色</button>
          <button class="ghost" data-act="mute">${save.muted ? '取消静音' : '静音'}</button>
        </div>
        <p class="hint">左右滑动或 A/D 移动，部队自动前进并射击</p>
      </div>`;
    this.bind({
      campaign: handlers.campaign,
      endless: handlers.endless,
      shop: handlers.shop,
      chars: handlers.chars,
      mute: handlers.mute,
    });
  }

  levels(save: SaveData, onPick: (id: number) => void, onBack: () => void): void {
    this.clear();
    const cards = LEVELS.map((level) => {
      const locked = level.id > save.unlockedLevel;
      const stars = save.stars[String(level.id)] ?? 0;
      return `<button class="card" data-level="${level.id}" ${locked ? 'disabled' : ''}>
        <b>${level.id}. ${level.name}</b>
        <small>${locked ? '未解锁' : level.nameEn}</small>
        <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      </button>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive">
        <h1 class="title">选择关卡</h1>
        <div class="level-grid">${cards}</div>
        <div class="stack"><button class="secondary" data-act="back">返回</button></div>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => onPick(Number(btn.dataset.level)));
    });
    this.bind({ back: onBack });
  }

  shop(save: SaveData, onBuy: (id: 'startCount' | 'damage' | 'fireRate') => void, onBack: () => void): void {
    this.clear();
    const rows = UPGRADES.map((up) => {
      const level = save.upgrades[up.id];
      const maxed = level >= up.maxLevel;
      const cost = upgradeCost(up, level);
      return `<div class="card">
        <b>${up.name} Lv.${level}</b>
        <small>${up.describe(level)}</small>
        <button data-up="${up.id}" ${maxed || save.coins < cost ? 'disabled' : ''}>${maxed ? '已满级' : `购买 ${cost}`}</button>
      </div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive">
        <h1 class="title">升级商店</h1>
        <p class="subtitle">金币 ${save.coins}</p>
        <div class="shop-list">${rows}</div>
        <div class="stack"><button class="secondary" data-act="back">返回</button></div>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.dataset.up as 'startCount' | 'damage' | 'fireRate'));
    });
    this.bind({ back: onBack });
  }

  chars(
    save: SaveData,
    onSelect: (id: string) => void,
    onBuy: (id: string) => void,
    onBack: () => void,
  ): void {
    this.clear();
    const rows = CHARACTERS.map((ch) => {
      const owned = save.characters.includes(ch.id);
      const selected = save.selectedCharacter === ch.id;
      const action = owned
        ? `<button data-sel="${ch.id}" ${selected ? 'disabled' : ''}>${selected ? '使用中' : '选用'}</button>`
        : ch.unlock === 'shop'
          ? `<button data-buy="${ch.id}" ${save.coins < ch.cost ? 'disabled' : ''}>购买 ${ch.cost}</button>`
          : `<button disabled>关卡救援解锁</button>`;
      return `<div class="card"><b>${ch.name}</b><small>${ch.blurb}</small>${action}</div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive">
        <h1 class="title">角色</h1>
        <p class="subtitle">金币 ${save.coins}</p>
        <div class="char-list">${rows}</div>
        <div class="stack"><button class="secondary" data-act="back">返回</button></div>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-sel]').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.dataset.sel ?? 'recruit'));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.dataset.buy ?? ''));
    });
    this.bind({ back: onBack });
  }

  hud(muted: boolean, onMute: () => void, onQuit: () => void): void {
    this.clear();
    this.root.innerHTML = `
      <div class="hud">
        <div class="hud-top">
          <div class="chip">兵力<b id="hud-count">1</b></div>
          <div class="chip">伤害<b id="hud-dmg">1.0</b></div>
          <div class="chip">射速<b id="hud-rate">3.2</b></div>
          <div class="chip">武器<b id="hud-wep">步枪</b></div>
          <button class="hud-btn" data-act="mute">${muted ? '🔇' : '🔊'}</button>
          <button class="hud-btn" data-act="quit">✕</button>
        </div>
        <div>
          <div class="progress"><span id="hud-bar"></span></div>
          <p class="hint" id="hud-extra">前进中</p>
        </div>
      </div>
      <div class="floaters" id="floaters"></div>`;
    this.floatLayer = this.root.querySelector('#floaters');
    this.bind({ mute: onMute, quit: onQuit });
  }

  updateHud(snap: WorldSnapshot): void {
    setText('hud-count', String(snap.army.count));
    setText('hud-dmg', snap.army.damage.toFixed(1));
    setText('hud-rate', snap.army.fireRate.toFixed(1));
    setText('hud-wep', weaponLabel(snap.army.weapon));
    const bar = document.getElementById('hud-bar');
    if (bar) {
      const pct = snap.mode === 'campaign' ? snap.progress * 100 : Math.min(100, (snap.z % 200) / 2);
      bar.style.width = `${pct}%`;
    }
    const extra =
      snap.mode === 'endless'
        ? `距离 ${Math.floor(snap.z)} · 击破 ${snap.kills} · 分数 ${Math.floor(snap.z) + snap.kills}`
        : snap.bossHp !== null
          ? `城堡 HP ${Math.ceil(snap.bossHp)}`
          : `进度 ${Math.floor(snap.progress * 100)}%`;
    setText('hud-extra', extra);
  }

  floater(x: number, y: number, text: string, color: string): void {
    if (!this.floatLayer) return;
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.floatLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 800);
  }

  result(opts: {
    win: boolean;
    title: string;
    lines: string[];
    primary: string;
    onPrimary: () => void;
    onMenu: () => void;
  }): void {
    this.clear();
    this.root.innerHTML = `
      <div class="screen solid interactive">
        <h1 class="title">${opts.title}</h1>
        <p class="subtitle">${opts.win ? '战斗胜利' : '部队溃散'}</p>
        ${opts.lines.map((line) => `<p class="hint">${line}</p>`).join('')}
        <div class="stack">
          <button data-act="primary">${opts.primary}</button>
          <button class="secondary" data-act="menu">返回菜单</button>
        </div>
      </div>`;
    this.bind({ primary: opts.onPrimary, menu: opts.onMenu });
  }

  private bind(map: Record<string, () => void>): void {
    this.root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.addEventListener('click', () => map[el.dataset.act ?? '']?.());
    });
  }
}

function setText(id: string, value: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
