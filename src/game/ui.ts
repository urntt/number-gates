import { CHARACTERS, UPGRADES, starTotal, upgradeCost } from '../logic/shop.ts';
import { portraitUrl } from './portraits.ts';
import { LEVELS } from '../logic/levels.ts';
import { armyDps } from '../logic/combat.ts';
import { weaponLabel } from '../logic/gates.ts';
import type { QualityId, SaveData } from '../logic/types.ts';
import type { WorldSnapshot } from './world.ts';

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

  menu(
    save: SaveData,
    handlers: { campaign: () => void; endless: () => void; shop: () => void; chars: () => void; settings: () => void },
  ): void {
    this.clear();
    this.root.innerHTML = `
      <div class="screen menu interactive">
        <div class="menu-stage" aria-hidden="true">
          <div class="menu-gate left">×3</div>
          <div class="menu-gate right">+50</div>
          <div class="menu-gate mid">+18</div>
          <div class="menu-army">${[0, 1, 2, 3, 4, 5, 6].map(() => `<img alt="" src="${portraitUrl('recruit')}">`).join('')}</div>
        </div>
        <div class="menu-hero">
          <div class="logo-mark"><span>门</span></div>
          <h1 class="title">数字之门</h1>
          <p class="subtitle">滑动集结 · 火力成长 · 割草闯关</p>
          <p class="menu-en">NUMBER GATES</p>
          <div class="stat-row">
            <div class="pill">金币 <b>${save.coins}</b></div>
            <div class="pill">无尽最高 <b>${save.endlessBest}</b></div>
          </div>
        </div>
        <div class="menu-card">
          <div class="stack">
            <button data-act="campaign">关卡模式</button>
            <button data-act="endless">无尽模式</button>
            <div class="row">
              <button class="secondary" data-act="shop">商店</button>
              <button class="secondary" data-act="chars">角色</button>
              <button class="secondary" data-act="settings">设置</button>
            </div>
          </div>
          <p class="hint">左右滑动移动，部队自动前进并射击</p>
        </div>
      </div>`;
    this.bind(handlers);
  }

  levels(save: SaveData, onPick: (id: number) => void, onBack: () => void, unlockLevel = 0): void {
    this.clear();
    const biomes = [
      { title: '草地', ids: [1, 2, 3], tone: 'grass' },
      { title: '沙漠', ids: [4, 5, 6], tone: 'desert' },
      { title: '雪地', ids: [7, 8, 9], tone: 'snow' },
      { title: '夜战', ids: [10, 11, 12], tone: 'night' },
    ];
    const sections = biomes.map((biome) => {
      const cards = biome.ids.map((id, index) => {
        const level = LEVELS.find((item) => item.id === id)!;
        const locked = level.id > save.unlockedLevel;
        const current = level.id === save.unlockedLevel;
        const stars = save.stars[String(level.id)] ?? 0;
        const side = index % 2 === 0 ? 'left' : 'right';
        const top = 16 + index * 34;
        return `<button class="map-stop side-${side} ${locked ? 'locked' : ''} ${current ? 'current' : ''} ${unlockLevel === level.id ? 'unlocking' : ''}" style="top:${top}%;left:${side === 'left' ? 22 : 78}%" data-level="${level.id}" ${locked ? 'disabled' : ''}>
          <span class="node-id">${locked ? '锁' : level.id}</span>
          <span class="node-caption"><b>${level.name}</b><small>${locked ? '通关上一关后解锁' : current ? '当前关卡' : level.nameEn}</small><span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></span>
        </button>`;
      }).join('');
      const path = 'M 22 16 C 78 28, 78 40, 78 50 C 78 62, 22 72, 22 84';
      return `<section class="biome-card ${biome.tone}">${biomeArt(biome.tone)}<h3>${biome.title}</h3><div class="path-lane"><svg class="path-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>${cards}</div></section>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>关卡地图</h2><span class="pill">金币 ${save.coins}</span></header>
        <div class="map-list path-map">${sections}</div>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => onPick(Number(btn.dataset.level)));
    });
    this.bind({ back: onBack });
  }

  shop(save: SaveData, onBuy: (id: 'startCount' | 'damage' | 'fireRate') => void, onBack: () => void): void {
    this.clear();
    const icons: Record<string, string> = { startCount: '兵', damage: '攻', fireRate: '速' };
    const rows = UPGRADES.map((up) => {
      const level = save.upgrades[up.id];
      const maxed = level >= up.maxLevel;
      const cost = upgradeCost(up, level);
      const poor = !maxed && save.coins < cost;
      const pct = Math.round((level / up.maxLevel) * 100);
      return `<div class="card shop-card ${poor ? 'poor' : ''} ${maxed ? 'maxed' : ''}" data-shop="${up.id}">
        <div class="avatar">${icons[up.id]}</div>
        <div class="card-copy"><b>${up.name}</b><small>等级 ${level} / ${up.maxLevel} · ${up.describe(level)}</small><div class="meter"><span style="width:${pct}%"></span></div></div>
        <button data-up="${up.id}" ${maxed || poor ? 'disabled' : ''}>${maxed ? '满级' : poor ? `${cost} 金币 · 不足` : `${cost} 金币`}</button>
      </div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>升级商店</h2><span class="pill">金币 ${save.coins}</span></header>
        <p class="lead">金币来自关卡与无尽模式，升级会立刻作用于下一局。</p>
        <div class="bonus-strip">
          <div><small>开局兵力</small><b>+${save.upgrades.startCount}</b></div>
          <div><small>伤害</small><b>+${save.upgrades.damage * 10}%</b></div>
          <div><small>射速</small><b>+${save.upgrades.fireRate * 8}%</b></div>
        </div>
        <div class="shop-list">${rows}</div>
        <p class="screen-foot">升级立刻作用于下一局，进度保存在本机。</p>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.dataset.up as 'startCount' | 'damage' | 'fireRate'));
    });
    this.bind({ back: onBack });
  }

  chars(save: SaveData, onSelect: (id: string) => void, onBuy: (id: string) => void, onBack: () => void): HTMLElement | null {
    this.clear();
    const selected = CHARACTERS.find((ch) => ch.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const rows = CHARACTERS.map((ch) => {
      const owned = save.characters.includes(ch.id);
      const active = save.selectedCharacter === ch.id;
      const action = owned
        ? `<button data-sel="${ch.id}" ${active ? 'disabled' : ''}>${active ? '使用中' : '选用'}</button>`
        : ch.unlock === 'shop'
          ? `<button data-buy="${ch.id}" ${save.coins < ch.cost ? 'disabled' : ''}>${ch.cost} 金币</button>`
          : `<button disabled>${ch.unlockHint}</button>`;
      const effect = ch.effect.split('，').map((part) => `<span>${part}</span>`).join('');
      return `<div class="card char-card ${active ? 'selected' : ''} ${owned ? '' : 'locked'}"><img class="portrait" alt="" src="${portraitUrl(ch.id)}"><div class="card-copy"><b>${ch.name}</b><small class="effect-line">${effect}</small><div class="stat-bars"><span>兵力</span><i style="width:${Math.min(100, 28 + ch.startBonus * 14)}%"></i><span>伤害</span><i style="width:${Math.min(100, 24 + ch.damageBonus * 280)}%"></i><span>射速</span><i style="width:${Math.min(100, 24 + ch.fireRateBonus * 280)}%"></i></div></div>${action}</div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>角色收藏</h2><span class="pill">金币 ${save.coins}</span></header>
        <div class="char-hero">
          <div class="char-preview" id="char-preview"></div>
          <div class="char-hero-copy">
            <b>${selected.name}</b>
            <small class="effect-line">${selected.effect.split('，').map((part) => `<span>${part}</span>`).join('')}</small>
            <small>已收集 ${save.characters.length} / ${CHARACTERS.length} · 星级 ${starTotal(save)}</small>
          </div>
        </div>
        <div class="char-list">${rows}</div>
        <p class="screen-foot">英雄走在队伍前面。部队保持蓝色，避免和金色奖励门混在一起。</p>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-sel]').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.dataset.sel ?? 'recruit'));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.dataset.buy ?? ''));
    });
    this.bind({ back: onBack });
    return this.root.querySelector('#char-preview');
  }

  settings(
    save: SaveData,
    onToggle: (key: 'sfx' | 'music' | 'vibration') => void,
    onQuality: (quality: QualityId) => void,
    onBack: () => void,
  ): void {
    this.clear();
    const q = save.settings.quality;
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>设置</h2><span></span></header>
        <div class="shop-list">
          <div class="card">
            <div class="card-copy"><b>操作</b><small>左右滑动移动，部队自动前进并射击。电脑可用拖动或方向键。</small></div>
          </div>
          ${toggleRow('音效', '射击、过门与金币反馈', save.settings.sfx, 'sfx')}
          ${toggleRow('音乐', '循环背景旋律', save.settings.music, 'music')}
          ${toggleRow('振动', '过门与受击时的轻触反馈', save.settings.vibration, 'vibration')}
          <div class="card">
            <div class="card-copy"><b>画质</b><small>中端手机建议中或高</small></div>
            <div class="row quality-row">
              <button class="${q === 'low' ? '' : 'secondary'}" data-q="low">低</button>
              <button class="${q === 'medium' ? '' : 'secondary'}" data-q="medium">中</button>
              <button class="${q === 'high' ? '' : 'secondary'}" data-q="high">高</button>
            </div>
          </div>
        </div>
        <p class="screen-foot">低画质会关闭阴影并减少粒子，适合中端手机。</p>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => onToggle(btn.dataset.toggle as 'sfx' | 'music' | 'vibration'));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => onQuality(btn.dataset.q as QualityId));
    });
    this.bind({ back: onBack });
  }

  coach(step: string, onSkip: () => void): void {
    let panel = this.root.querySelector<HTMLElement>('#coach');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'coach';
      panel.className = 'coach interactive';
      panel.innerHTML = `<p id="coach-copy"></p><button data-act="skip">跳过</button>`;
      this.root.appendChild(panel);
      panel.querySelector('[data-act="skip"]')?.addEventListener('click', onSkip);
    }
    const copy = panel.querySelector('#coach-copy');
    if (copy) copy.textContent = step;
  }

  hideCoach(): void {
    this.root.querySelector('#coach')?.remove();
  }

  pulseShop(id?: string): void {
    const card = id ? this.root.querySelector(`[data-shop="${id}"]`) : this.root.querySelector('.shop-card');
    card?.classList.add('bought');
  }

  hud(onPause: () => void): void {
    this.clear();
    this.root.innerHTML = `
      <div class="hud">
        <div class="hud-top">
          <div class="chip"><span>兵力</span><b id="hud-count">1</b></div>
          <div class="chip"><span id="hud-dmg-label">伤害 1.0</span><b id="hud-power-label">火力 32</b></div>
          <div class="chip"><span>射速</span><b id="hud-rate">3.2</b></div>
          <div class="chip"><span>武器</span><b id="hud-wep">步枪</b></div>
          <button class="hud-btn" data-act="pause" aria-label="暂停">❚❚</button>
        </div>
        <div class="boss-wrap hidden" id="boss-wrap">
          <div class="boss-name" id="boss-name">城堡</div>
          <div class="progress boss"><span id="boss-bar"></span></div>
        </div>
        <div class="hud-bottom">
          <div class="progress"><span id="hud-bar"></span></div>
          <p class="hint" id="hud-extra">前进中</p>
        </div>
      </div>
      <div class="floaters" id="floaters"></div>`;
    this.floatLayer = this.root.querySelector('#floaters');
    this.bind({ pause: onPause });
  }

  pause(onResume: () => void, onRestart: () => void, onQuit: () => void): void {
    const sheet = document.createElement('div');
    sheet.className = 'screen solid overlay interactive';
    sheet.id = 'pause-sheet';
    sheet.innerHTML = `
      <div class="sheet meta-sheet">
        <div class="logo-mark small"><span>门</span></div>
        <h2>暂停</h2>
        <p class="subtitle">战斗已暂停</p>
        <div class="stack">
          <button data-act="resume">继续</button>
          <button class="secondary" data-act="restart">重新开始</button>
          <button class="ghost" data-act="quit">返回菜单</button>
        </div>
      </div>`;
    this.root.appendChild(sheet);
    sheet.querySelector('[data-act="resume"]')?.addEventListener('click', onResume);
    sheet.querySelector('[data-act="restart"]')?.addEventListener('click', onRestart);
    sheet.querySelector('[data-act="quit"]')?.addEventListener('click', onQuit);
  }

  hidePause(): void {
    this.root.querySelector('#pause-sheet')?.remove();
  }

  updateHud(snap: WorldSnapshot): void {
    setText('hud-count', formatCount(snap.army.count));
    setText('hud-dmg-label', `伤害 ${snap.army.damage.toFixed(1)}`);
    setText('hud-rate', snap.army.fireRate.toFixed(1));
    setText('hud-wep', weaponLabel(snap.army.weapon));
    setText('hud-power-label', `火力 ${formatPower(armyDps(snap.army))}`);
    fitHudText();
    const bar = document.getElementById('hud-bar');
    if (bar) {
      const pct = snap.mode === 'campaign' ? snap.progress * 100 : Math.min(100, (snap.z % 200) / 2);
      bar.style.width = `${pct}%`;
    }
    const bossWrap = document.getElementById('boss-wrap');
    if (bossWrap) {
      if (snap.bossHp !== null && snap.bossMax) {
        bossWrap.classList.remove('hidden');
        const bossBar = document.getElementById('boss-bar');
        if (bossBar) bossBar.style.width = `${Math.max(0, (snap.bossHp / snap.bossMax) * 100)}%`;
        setText('boss-name', `城堡 ${Math.ceil(snap.bossHp)} / ${Math.ceil(snap.bossMax)}`);
      } else {
        bossWrap.classList.add('hidden');
      }
    }
    const extra =
      snap.mode === 'endless'
        ? `距离 ${Math.floor(snap.z)} · 击破 ${snap.kills} · 分数 ${Math.floor(snap.z) + snap.kills}`
        : snap.clashing
          ? '接战中'
          : `进度 ${Math.floor((snap.mode === 'campaign' ? snap.progress : 0) * 100)}%`;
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
    stars?: number;
    lines: string[];
    primary: string;
    onPrimary: () => void;
    onMenu: () => void;
  }): void {
    this.clear();
    const stars = opts.stars
      ? `<div class="result-stars">${[1, 2, 3].map((n) => `<span class="${n <= (opts.stars ?? 0) ? 'on' : ''}">★</span>`).join('')}</div>`
      : '';
    this.root.innerHTML = `
      <div class="screen solid overlay interactive result ${opts.win ? 'win' : 'lose'}">
        <div class="sheet result-sheet meta-sheet">
          <div class="result-badge">${opts.win ? '胜' : '败'}</div>
          <div class="result-flourish" aria-hidden="true">${(opts.win ? [0, 1, 2, 3] : [0, 1, 2]).map(() => `<img alt="" src="${portraitUrl('recruit')}">`).join('')}</div>
          <div class="result-burst" aria-hidden="true">${opts.win ? '<b></b><b></b><b></b><b></b><b></b>' : ''}</div>
          <h1 class="title">${opts.title}</h1>
          <p class="subtitle">${opts.win ? '战斗胜利' : '部队溃散'}</p>
          ${stars}
          <div class="result-lines">${opts.lines.map((line) => `<p>${line}</p>`).join('')}</div>
          <div class="stack">
            <button data-act="primary">${opts.primary}</button>
            <button class="secondary" data-act="menu">返回菜单</button>
          </div>
        </div>
      </div>`;
    this.bind({ primary: opts.onPrimary, menu: opts.onMenu });
    this.animateResult(opts.lines);
  }

  private animateResult(lines: string[]): void {
    const starNodes = [...this.root.querySelectorAll('.result-stars span.on')];
    starNodes.forEach((node, index) => {
      node.classList.remove('show');
      window.setTimeout(() => node.classList.add('show'), 160 + index * 180);
    });
    const coinLine = [...this.root.querySelectorAll('.result-lines p')].find((node) => node.textContent?.includes('金币'));
    const coinMatch = lines.join(' ').match(/金币\s*(\d+)/);
    if (!coinLine || !coinMatch) return;
    const target = Number(coinMatch[1]);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      coinLine.textContent = `获得金币 ${Math.round(target * t)}`;
      if (t < 1) requestAnimationFrame(tick);
    };
    coinLine.textContent = '获得金币 0';
    requestAnimationFrame(tick);
  }

  private bind(map: Record<string, () => void>): void {
    this.root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.addEventListener('click', () => map[el.dataset.act ?? '']?.());
    });
  }
}

function biomeArt(tone: string): string {
  if (tone === 'desert') {
    return `<svg class="biome-art" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="desert-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c177"/><stop offset="1" stop-color="#c9843a"/></linearGradient></defs><rect width="360" height="300" fill="url(#desert-sky)"/><circle cx="292" cy="48" r="22" fill="#ffe7a3"/><path d="M0 168 C70 132, 130 188, 200 150 C260 120, 310 168, 360 142 L360 300 L0 300 Z" fill="#d97706"/><path d="M0 214 C90 186, 160 236, 250 198 C300 178, 330 214, 360 196 L360 300 L0 300 Z" fill="#b45309"/><g fill="#166534"><rect x="46" y="176" width="10" height="46" rx="4"/><rect x="34" y="190" width="12" height="8" rx="3"/><rect x="54" y="184" width="14" height="8" rx="3"/><rect x="292" y="188" width="9" height="40" rx="4"/><rect x="282" y="200" width="12" height="7" rx="3"/></g></svg>`;
  }
  if (tone === 'snow') {
    return `<svg class="biome-art" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="snow-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dbeafe"/><stop offset="1" stop-color="#93c5fd"/></linearGradient></defs><rect width="360" height="300" fill="url(#snow-sky)"/><path d="M0 150 L70 92 L130 150 Z" fill="#e2e8f0"/><path d="M90 158 L170 78 L250 158 Z" fill="#f8fafc"/><path d="M210 160 L290 100 L360 160 Z" fill="#e2e8f0"/><path d="M0 188 C80 168, 150 208, 230 180 C290 160, 330 190, 360 176 L360 300 L0 300 Z" fill="#f8fafc"/><g fill="#1e3a5f"><path d="M48 214 L62 176 L76 214 Z"/><path d="M286 222 L302 178 L318 222 Z"/></g></svg>`;
  }
  if (tone === 'night') {
    return `<svg class="biome-art" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="night-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#312e81"/></linearGradient></defs><rect width="360" height="300" fill="url(#night-sky)"/><circle cx="286" cy="46" r="16" fill="#fde68a"/><circle cx="48" cy="36" r="1.6" fill="#fff"/><circle cx="92" cy="58" r="1.2" fill="#fff"/><circle cx="140" cy="28" r="1.4" fill="#fff"/><circle cx="188" cy="50" r="1.1" fill="#fff"/><path d="M0 210 L360 210 L360 300 L0 300 Z" fill="#1e1b4b"/><g fill="#0f172a"><rect x="146" y="128" width="68" height="82"/><rect x="132" y="112" width="22" height="98"/><rect x="206" y="112" width="22" height="98"/><path d="M132 112 L143 92 L154 112 Z"/><path d="M206 112 L217 92 L228 112 Z"/><rect x="168" y="168" width="24" height="42" fill="#312e81"/></g></svg>`;
  }
  return `<svg class="biome-art" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="grass-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#bbf7d0"/></linearGradient></defs><rect width="360" height="300" fill="url(#grass-sky)"/><circle cx="300" cy="46" r="20" fill="#fde68a"/><path d="M0 156 C80 118, 140 176, 220 140 C280 114, 320 156, 360 136 L360 300 L0 300 Z" fill="#4ade80"/><path d="M0 206 C90 176, 170 226, 250 190 C300 168, 330 206, 360 188 L360 300 L0 300 Z" fill="#16a34a"/><g fill="#166534"><path d="M42 214 L58 168 L74 214 Z"/><rect x="54" y="210" width="8" height="16"/><path d="M286 222 L304 170 L322 222 Z"/><rect x="300" y="218" width="8" height="16"/></g></svg>`;
}

function toggleRow(label: string, hint: string, on: boolean, key: string): string {
  return `<div class="card"><div class="card-copy"><b>${label}</b><small>${hint}</small></div><button class="${on ? '' : 'secondary'}" data-toggle="${key}">${on ? '开' : '关'}</button></div>`;
}

function setText(id: string, value: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function formatCount(count: number): string {
  if (count < 100000) return String(Math.floor(count));
  if (count < 1000000) return `${(count / 1000).toFixed(0)}k`;
  return `${(count / 1000000).toFixed(1)}m`;
}

function formatPower(dps: number): string {
  if (dps < 10000) return String(Math.round(dps));
  if (dps < 1000000) return `${(dps / 1000).toFixed(1)}k`;
  return `${(dps / 1000000).toFixed(1)}m`;
}

function fitHudText(): void {
  for (const id of ['hud-count', 'hud-rate', 'hud-wep']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.style.fontSize = '';
    let size = Number.parseFloat(getComputedStyle(el).fontSize) || 16;
    while (el.scrollWidth > el.clientWidth && size > 10) {
      size -= 1;
      el.style.fontSize = `${size}px`;
    }
  }
  for (const id of ['hud-dmg-label', 'hud-power-label']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.style.fontSize = '';
    let size = Number.parseFloat(getComputedStyle(el).fontSize) || 11;
    while (el.scrollWidth > el.clientWidth && size > 10) {
      size -= 0.5;
      el.style.fontSize = `${size}px`;
    }
  }
}
