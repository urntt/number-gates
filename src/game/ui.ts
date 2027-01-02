import { ACHIEVEMENTS } from '../logic/achievements.ts';
import { dailyBestFor } from '../logic/save.ts';
import { CHARACTERS, UPGRADES, starTotal, upgradeCost } from '../logic/shop.ts';
import { portraitUrl } from './portraits.ts';
import { LEVELS } from '../logic/levels.ts';
import { armyDps } from '../logic/combat.ts';
import { weaponLabel } from '../logic/gates.ts';
import { achievementCopy, effectParts, heroCopy, t, upgradeCopy, type Lang } from '../logic/i18n.ts';
import type { QualityId, SaveData } from '../logic/types.ts';
import type { WorldSnapshot } from './world.ts';

interface CoinFlight {
  el: HTMLDivElement;
  delay: number;
  age: number;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  trailAt: number;
}

interface CoinTrail {
  el: HTMLDivElement;
  age: number;
}

export class GameUI {
  readonly root: HTMLElement;
  private floatLayer: HTMLElement | null = null;
  private lang: Lang = 'zh';
  private reducedMotion = false;
  private flights: CoinFlight[] = [];
  private trails: CoinTrail[] = [];
  private bumpAge = 1;
  private bossIn = 1;
  private bossLive = false;
  private resultIn = 1;
  private floats: { el: HTMLDivElement; age: number; fly?: boolean }[] = [];
  private bannerQueue: { x: number; y: number; text: string; color: string }[] = [];
  private starAge = 1;
  private starNodes: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
  }

  clear(): void {
    this.root.innerHTML = '';
    this.floatLayer = null;
    this.flights = [];
    this.trails = [];
    this.floats = [];
    this.bannerQueue = [];
    this.starNodes = [];
    this.starAge = 1;
    this.bossLive = false;
    this.bossIn = 1;
    this.resultIn = 1;
    document.body.classList.remove('result-open');
  }

  tick(dt: number): void {
    const step = Math.max(0, dt);
    if (this.bossLive && this.bossIn < 1) {
      this.bossIn = Math.min(1, this.bossIn + step / 0.3);
      this.paintBoss();
    }
    if (this.resultIn < 1) {
      this.resultIn = Math.min(1, this.resultIn + step / 0.7);
      this.paintResult();
    }
    if (this.bumpAge < 1) {
      this.bumpAge = Math.min(1, this.bumpAge + step / 0.42);
      this.paintBump();
    }
    if (this.starNodes.length > 0 && this.starAge < 1) {
      this.starAge = Math.min(1, this.starAge + step / 0.7);
      this.starNodes.forEach((node, index) => {
        if (this.starAge >= (0.16 + index * 0.18) / 0.7) node.classList.add('show');
      });
    }
    const keepFloats: { el: HTMLDivElement; age: number; fly?: boolean }[] = [];
    for (const item of this.floats) {
      item.age += step;
      const fade = item.age <= 0.78 ? 0 : Math.min(1, (item.age - 0.78) / 0.28);
      item.el.style.opacity = `${1 - fade}`;
      if (item.fly) {
        const hud = document.getElementById('hud-count');
        const rect = hud?.getBoundingClientRect();
        const layer = this.floatLayer?.getBoundingClientRect();
        const k = Math.min(1, item.age / 0.58);
        const ease = 1 - (1 - k) * (1 - k);
        if (rect && layer) {
          const tx = rect.left + rect.width / 2 - layer.left;
          const ty = rect.top + rect.height / 2 - layer.top;
          const sx = Number.parseFloat(item.el.dataset.sx ?? '0');
          const sy = Number.parseFloat(item.el.dataset.sy ?? '0');
          item.el.style.left = `${sx + (tx - sx) * ease}px`;
          item.el.style.top = `${sy + (ty - sy) * ease}px`;
        }
        const flyFade = k < 0.72 ? 1 : Math.max(0, 1 - (k - 0.72) / 0.28);
        item.el.style.opacity = `${flyFade}`;
        item.el.style.transform = `translate(-50%, -50%) scale(${1.12 - ease * 0.78})`;
        if (item.age >= 0.62) {
          item.el.remove();
          continue;
        }
      } else {
        item.el.style.transform = `translate(-50%, ${-50 - fade * 70}%)`;
      }
      if (item.age < 1.06) keepFloats.push(item);
      else item.el.remove();
    }
    this.floats = keepFloats;
    if (this.bannerQueue.length > 0 && !this.floats.some((item) => item.el.classList.contains('banner'))) {
      const next = this.bannerQueue.shift();
      if (next) this.placeFloater(next.x, next.y, next.text, next.color);
    }
    for (const trail of this.trails) {
      trail.age += step;
      const fade = Math.max(0, 1 - trail.age / 0.52);
      trail.el.style.opacity = `${fade}`;
      trail.el.style.transform = `scale(${0.45 + fade * 0.8})`;
    }
    this.trails = this.trails.filter((trail) => {
      if (trail.age < 0.52) return true;
      trail.el.remove();
      return false;
    });
    const keep: CoinFlight[] = [];
    for (const flight of this.flights) {
      flight.age += step;
      if (flight.age < flight.delay) {
        flight.el.style.opacity = '0';
        keep.push(flight);
        continue;
      }
      const t = Math.min(1, (flight.age - flight.delay) / 0.64);
      const u = 1 - t;
      const px = u * u * flight.sx + 2 * u * t * flight.cx + t * t * flight.tx;
      const py = u * u * flight.sy + 2 * u * t * flight.cy + t * t * flight.ty;
      flight.el.style.opacity = `${1 - t * 0.12}`;
      flight.el.style.left = `${px}px`;
      flight.el.style.top = `${py}px`;
      flight.el.style.transform = `scale(${1.05 - t * 0.18}) rotateY(${t * 540}deg) rotateZ(${t * 40}deg)`;
      if (flight.age - flight.trailAt > 0.02) {
        flight.trailAt = flight.age;
        const trail = document.createElement('div');
        trail.className = 'coin-trail';
        trail.style.left = `${px}px`;
        trail.style.top = `${py}px`;
        trail.style.opacity = '1';
        this.root.appendChild(trail);
        this.trails.push({ el: trail, age: 0 });
      }
      if (t < 1) keep.push(flight);
      else {
        flight.el.remove();
        this.bumpCoins();
      }
    }
    this.flights = keep;
  }

  menu(
    save: SaveData,
    handlers: { campaign: () => void; endless: () => void; daily: () => void; shop: () => void; chars: () => void; awards: () => void; settings: () => void },
    installReady = false,
  ): void {
    this.clear();
    const lang = this.lang;
    const assist = save.settings.colorblind ? ' assist' : '';
    const mark = lang === 'en' ? 'NG' : '门';
    this.root.innerHTML = `
      <div class="screen menu interactive">
        <div class="menu-stage" aria-hidden="true">
          <div class="menu-gate left${assist}"><span class="cue">▲</span>×3</div>
          <div class="menu-gate right${assist}"><span class="cue">▲</span>+50</div>
        </div>
        <div class="menu-hero">
          <div class="logo-mark"><span>${mark}</span></div>
          <h1 class="title">${t(lang, 'title')}</h1>
          <p class="subtitle">${t(lang, 'subtitle')}</p>
          <p class="menu-en">NUMBER GATES</p>
          <div class="stat-row">
            <div class="pill">${t(lang, 'coins')} <b>${save.coins}</b></div>
            <div class="pill">${t(lang, 'endlessBest')} <b>${save.endlessBest}</b></div>
            <div class="pill">${t(lang, 'dailyBest')} <b>${dailyBestFor(save)}</b></div>
          </div>
        </div>
        <div class="menu-army">${[0, 1, 2, 3, 4, 5, 6].map(() => `<img alt="" src="${portraitUrl('recruit')}">`).join('')}</div>
        <div class="menu-card">
          <div class="stack">
            <button data-act="campaign">${t(lang, 'campaign')}</button>
            <button data-act="endless">${t(lang, 'endless')}</button>
            <button class="secondary" data-act="daily">${t(lang, 'daily')}</button>
            <div class="row">
              <button class="secondary" data-act="shop">${t(lang, 'shop')}</button>
              <button class="secondary" data-act="chars">${t(lang, 'chars')}</button>
              <button class="secondary" data-act="awards">${t(lang, 'awards')}</button>
              <button class="secondary" data-act="settings">${t(lang, 'settings')}</button>
            </div>
          </div>
          <p class="hint">${t(lang, 'hint')}</p>
          ${installReady ? `<p class="install-hint">${t(lang, 'installHint')}</p>` : ''}
        </div>
      </div>`;
    this.bind(handlers);
  }

  levels(save: SaveData, onPick: (id: number) => void, onBack: () => void, unlockLevel = 0): void {
    this.clear();
    const lang = this.lang;
    const biomes = [
      { title: t(lang, 'grass'), ids: [1, 2, 3], tone: 'grass' },
      { title: t(lang, 'desert'), ids: [4, 5, 6], tone: 'desert' },
      { title: t(lang, 'snow'), ids: [7, 8, 9], tone: 'snow' },
      { title: t(lang, 'night'), ids: [10, 11, 12], tone: 'night' },
    ];
    const sections = biomes.map((biome) => {
      const cards = biome.ids.map((id, index) => {
        const level = LEVELS.find((item) => item.id === id)!;
        const locked = level.id > save.unlockedLevel;
        const current = level.id === save.unlockedLevel;
        const stars = save.stars[String(level.id)] ?? 0;
        const side = index % 2 === 0 ? 'left' : 'right';
        const top = 18 + index * 32;
        const title = lang === 'en' ? level.nameEn : level.name;
        const sub = locked ? t(lang, 'lockHint') : current ? t(lang, 'current') : lang === 'en' ? level.name : level.nameEn;
        return `<button class="map-stop side-${side} ${locked ? 'locked' : ''} ${current ? 'current' : ''} ${unlockLevel === level.id ? 'unlocking' : ''}" style="top:${top}%;left:${side === 'left' ? 18 : 82}%" data-level="${level.id}" ${locked ? 'disabled' : ''}>
          <span class="node-id">${locked ? t(lang, 'locked') : level.id}</span>
          <span class="node-caption"><b>${title}</b><small>${sub}</small><span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></span>
        </button>`;
      }).join('');
      const path = 'M 18 18 C 82 28, 82 40, 82 50 C 82 60, 18 70, 18 82';
      return `<section class="biome-card ${biome.tone}">${biomeArt(biome.tone)}<h3>${biome.title}</h3><div class="path-lane"><svg class="path-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>${cards}</div></section>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'map')}</h2><span class="pill">${t(lang, 'coins')} ${save.coins}</span></header>
        <div class="map-list path-map">${sections}</div>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => onPick(Number(btn.dataset.level)));
    });
    this.bind({ back: onBack });
  }

  shop(save: SaveData, onBuy: (id: 'startCount' | 'damage' | 'fireRate') => void, onBack: () => void): void {
    this.clear();
    const lang = this.lang;
    const icons: Record<string, string> = { startCount: t(lang, 'armyShort'), damage: t(lang, 'powerShort'), fireRate: t(lang, 'rateShort') };
    const rows = UPGRADES.map((up) => {
      const level = save.upgrades[up.id];
      const maxed = level >= up.maxLevel;
      const cost = upgradeCost(up, level);
      const poor = !maxed && save.coins < cost;
      const pct = Math.round((level / up.maxLevel) * 100);
      const copy = upgradeCopy(lang, up.id, level);
      return `<div class="card shop-card ${poor ? 'poor' : ''} ${maxed ? 'maxed' : ''}" data-shop="${up.id}">
        <div class="avatar">${icons[up.id]}</div>
        <div class="card-copy"><b>${copy.name}</b><small>${t(lang, 'level')} ${level} / ${up.maxLevel} · ${copy.describe}</small><div class="meter"><span style="width:${pct}%"></span></div></div>
        <button data-up="${up.id}" ${maxed || poor ? 'disabled' : ''}>${maxed ? t(lang, 'maxed') : poor ? `${cost} ${t(lang, 'shortCoins')}` : `${cost} ${t(lang, 'coins')}`}</button>
      </div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'shopTitle')}</h2><span class="pill">${t(lang, 'coins')} ${save.coins}</span></header>
        <p class="lead">${t(lang, 'shopLead')}</p>
        <div class="bonus-strip">
          <div><small>${t(lang, 'startArmy')}</small><b>+${save.upgrades.startCount}</b></div>
          <div><small>${t(lang, 'damage')}</small><b>+${save.upgrades.damage * 10}%</b></div>
          <div><small>${t(lang, 'fireRate')}</small><b>+${save.upgrades.fireRate * 8}%</b></div>
        </div>
        <div class="shop-list">${rows}</div>
        <p class="screen-foot">${t(lang, 'shopFoot')}</p>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.dataset.up as 'startCount' | 'damage' | 'fireRate'));
    });
    this.bind({ back: onBack });
  }

  chars(save: SaveData, onSelect: (id: string) => void, onBuy: (id: string) => void, onBack: () => void): HTMLElement | null {
    this.clear();
    const lang = this.lang;
    const selected = CHARACTERS.find((ch) => ch.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const selectedCopy = heroCopy(lang, selected.id);
    const rows = CHARACTERS.map((ch) => {
      const owned = save.characters.includes(ch.id);
      const active = save.selectedCharacter === ch.id;
      const copy = heroCopy(lang, ch.id);
      const action = owned
        ? `<button data-sel="${ch.id}" ${active ? 'disabled' : ''}>${active ? t(lang, 'using') : t(lang, 'select')}</button>`
        : ch.unlock === 'shop'
          ? `<button data-buy="${ch.id}" ${save.coins < ch.cost ? 'disabled' : ''}>${ch.cost} ${t(lang, 'coins')}</button>`
          : `<button disabled>${copy.hint}</button>`;
      const effect = effectParts(lang, copy.effect).map((part) => `<span>${part}</span>`).join('');
      return `<div class="card char-card ${active ? 'selected' : ''} ${owned ? '' : 'locked'}"><img class="portrait" alt="" src="${portraitUrl(ch.id)}"><div class="card-copy"><b>${copy.name}</b><small class="effect-line">${effect}</small><div class="stat-bars"><span>${t(lang, 'armyShort')}</span><i style="width:${Math.min(100, 28 + ch.startBonus * 14)}%"></i><span>${t(lang, 'powerShort')}</span><i style="width:${Math.min(100, 24 + ch.damageBonus * 280)}%"></i><span>${t(lang, 'rateShort')}</span><i style="width:${Math.min(100, 24 + ch.fireRateBonus * 280)}%"></i></div></div>${action}</div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'charsTitle')}</h2><span class="pill">${t(lang, 'coins')} ${save.coins}</span></header>
        <div class="char-hero">
          <div class="char-preview" id="char-preview"></div>
          <div class="char-hero-copy">
            <b>${selectedCopy.name}</b>
            <small class="effect-line">${effectParts(lang, selectedCopy.effect).map((part) => `<span>${part}</span>`).join('')}</small>
            <small>${t(lang, 'collected')} ${save.characters.length} / ${CHARACTERS.length} · ${t(lang, 'stars')} ${starTotal(save)}</small>
          </div>
        </div>
        <div class="char-list">${rows}</div>
        <p class="screen-foot">${t(lang, 'charsFoot')}</p>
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
    onToggle: (key: 'sfx' | 'music' | 'vibration' | 'reducedMotion' | 'colorblind') => void,
    onQuality: (quality: QualityId) => void,
    onLang: (lang: Lang) => void,
    onReset: () => void,
    onCredits: () => void,
    onBack: () => void,
  ): void {
    this.clear();
    const lang = this.lang;
    const q = save.settings.quality;
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'settingsTitle')}</h2><span></span></header>
        <div class="shop-list">
          <div class="card">
            <div class="card-copy"><b>${t(lang, 'controls')}</b><small>${t(lang, 'controlsHint')}</small></div>
          </div>
          ${toggleRow(t(lang, 'sfx'), t(lang, 'sfxHint'), save.settings.sfx, 'sfx', lang)}
          ${toggleRow(t(lang, 'music'), t(lang, 'musicHint'), save.settings.music, 'music', lang)}
          ${toggleRow(t(lang, 'vibration'), t(lang, 'vibrationHint'), save.settings.vibration, 'vibration', lang)}
          ${toggleRow(t(lang, 'motion'), t(lang, 'motionHint'), save.settings.reducedMotion, 'reducedMotion', lang)}
          ${toggleRow(t(lang, 'colorblind'), t(lang, 'colorblindHint'), save.settings.colorblind, 'colorblind', lang)}
          <div class="card">
            <div class="card-copy"><b>${t(lang, 'language')}</b><small>${t(lang, 'languageHint')}</small></div>
            <div class="row quality-row">
              <button class="${lang === 'zh' ? '' : 'secondary'}" data-lang="zh">${t(lang, 'langZh')}</button>
              <button class="${lang === 'en' ? '' : 'secondary'}" data-lang="en">${t(lang, 'langEn')}</button>
            </div>
          </div>
          <div class="card">
            <div class="card-copy"><b>${t(lang, 'quality')}</b><small>${t(lang, 'qualityHint')}</small></div>
            <div class="row quality-row">
              <button class="${q === 'low' ? '' : 'secondary'}" data-q="low">${t(lang, 'qualityLow')}</button>
              <button class="${q === 'medium' ? '' : 'secondary'}" data-q="medium">${t(lang, 'qualityMid')}</button>
              <button class="${q === 'high' ? '' : 'secondary'}" data-q="high">${t(lang, 'qualityHigh')}</button>
            </div>
          </div>
          <div class="card">
            <div class="card-copy"><b>${t(lang, 'reset')}</b><small>${t(lang, 'resetHint')}</small></div>
            <button class="secondary" data-act="reset">${t(lang, 'reset')}</button>
          </div>
          <div class="card">
            <div class="card-copy"><b>${t(lang, 'credits')}</b><small>${t(lang, 'creditsBody')}</small></div>
            <button class="secondary" data-act="credits">${t(lang, 'credits')}</button>
          </div>
        </div>
        <p class="screen-foot">${t(lang, 'qualityFoot')}</p>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => onToggle(btn.dataset.toggle as 'sfx' | 'music' | 'vibration' | 'reducedMotion' | 'colorblind'));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => onQuality(btn.dataset.q as QualityId));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => onLang(btn.dataset.lang === 'en' ? 'en' : 'zh'));
    });
    this.bind({ back: onBack, reset: onReset, credits: onCredits });
  }

  confirmReset(onYes: () => void, onNo: () => void): void {
    const lang = this.lang;
    const sheet = document.createElement('div');
    sheet.className = 'screen solid overlay interactive';
    sheet.id = 'reset-sheet';
    sheet.innerHTML = `
      <div class="sheet meta-sheet">
        <h2>${t(lang, 'reset')}</h2>
        <p class="subtitle">${t(lang, 'resetConfirm')}</p>
        <div class="stack">
          <button data-act="yes">${t(lang, 'resetYes')}</button>
          <button class="secondary" data-act="no">${t(lang, 'resetNo')}</button>
        </div>
      </div>`;
    this.root.appendChild(sheet);
    sheet.querySelector('[data-act="yes"]')?.addEventListener('click', onYes);
    sheet.querySelector('[data-act="no"]')?.addEventListener('click', onNo);
  }

  credits(onBack: () => void): void {
    this.clear();
    const lang = this.lang;
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'creditsTitle')}</h2><span></span></header>
        <div class="shop-list">
          <div class="card"><div class="card-copy"><b>${t(lang, 'title')}</b><small>${t(lang, 'creditsBody')}</small></div></div>
          <div class="card"><div class="card-copy"><b>Noto Sans SC</b><small>${t(lang, 'fontCredit')}</small></div></div>
          <div class="card"><div class="card-copy"><b>Three.js</b><small>${t(lang, 'threeCredit')}</small></div></div>
          <div class="card"><div class="card-copy"><b>Vite</b><small>${t(lang, 'viteCredit')}</small></div></div>
          <div class="card"><div class="card-copy"><b>${t(lang, 'privacyTitle')}</b><small>${t(lang, 'privacy')}</small></div></div>
        </div>
      </div>`;
    this.bind({ back: onBack });
  }

  daily(save: SaveData, dateKey: string, seed: number, onStart: () => void, onBack: () => void): void {
    this.clear();
    const lang = this.lang;
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'dailyTitle')}</h2><span></span></header>
        <div class="card daily-card">
          <div class="card-copy">
            <b>${t(lang, 'dailyDate')} ${dateKey}</b>
            <small>${t(lang, 'dailyLead')}</small>
          </div>
        </div>
        <div class="daily-board">
          <div class="daily-stat"><span>${t(lang, 'dailySeed')}</span><b>${seed}</b></div>
          <div class="daily-stat"><span>${t(lang, 'dailyBestLine')}</span><b>${dailyBestFor(save)}</b></div>
          <div class="daily-stat"><span>${t(lang, 'dailyRuleRoad')}</span><b>${t(lang, 'dailyRuleSame')}</b></div>
          <div class="daily-stat"><span>${t(lang, 'dailyRuleScore')}</span><b>${t(lang, 'dailyRuleKeep')}</b></div>
          <div class="card"><div class="card-copy"><b>${t(lang, 'dailyHow')}</b><small>${t(lang, 'dailyHowBody')}</small></div></div>
        </div>
        <div class="daily-steps">
          <div class="daily-step"><b>1</b><span>${t(lang, 'dailyStepRoad')}</span></div>
          <div class="daily-step"><b>2</b><span>${t(lang, 'dailyStepScore')}</span></div>
          <div class="daily-step"><b>3</b><span>${t(lang, 'dailyStepBest')}</span></div>
        </div>
        <div class="stack" style="margin-top:16px">
          <button data-act="start">${t(lang, 'dailyStart')}</button>
        </div>
        <p class="screen-foot">${t(lang, 'privacy')}</p>
      </div>`;
    this.bind({ back: onBack, start: onStart });
  }

  awards(save: SaveData, onBack: () => void): void {
    this.clear();
    const lang = this.lang;
    const rows = ACHIEVEMENTS.map((item) => {
      const copy = achievementCopy(lang, item.id);
      const owned = save.achievements.includes(item.id);
      return `<div class="card ${owned ? '' : 'locked'}"><div class="card-copy"><b>${copy.title}</b><small>${copy.hint}</small></div><span class="pill">${owned ? t(lang, 'unlocked') : t(lang, 'lockedAward')}</span></div>`;
    }).join('');
    this.root.innerHTML = `
      <div class="screen solid interactive screen-in">
        <header class="topbar"><button class="icon-btn" data-act="back">‹</button><h2>${t(lang, 'awardsTitle')}</h2><span class="pill">${save.achievements.length} / ${ACHIEVEMENTS.length}</span></header>
        <div class="shop-list">${rows}</div>
        <p class="screen-foot">${t(lang, 'awardsFoot')}</p>
      </div>`;
    this.bind({ back: onBack });
  }

  private toastQueue: string[] = [];

  toast(text: string): void {
    this.toastQueue.push(text);
    this.pumpToasts();
  }

  flyCoin(x: number, y: number, delay = 0, slot = 0): void {
    if (this.reducedMotion) {
      this.bumpCoins();
      return;
    }
    const chip = document.getElementById('hud-coins-chip');
    const coin = document.createElement('div');
    coin.className = 'coin-fly';
    coin.innerHTML = '<i></i>';
    this.root.appendChild(coin);
    const rect = chip?.getBoundingClientRect();
    const hostRect = this.root.getBoundingClientRect();
    const lane = slot % 6;
    const sx = x + (lane - 2.5) * 28 + (Math.random() - 0.5) * 12;
    const sy = y - 28 - lane * 10 - Math.random() * 16;
    const tx = rect ? rect.left + rect.width / 2 - hostRect.left : sx;
    const ty = rect ? rect.top + rect.height / 2 - hostRect.top : sy - 80;
    const cx = (sx + tx) / 2 + (tx >= sx ? 78 : -78) + (Math.random() - 0.5) * 40;
    const cy = Math.min(sy, ty) - 120 - Math.random() * 50;
    coin.style.left = `${sx}px`;
    coin.style.top = `${sy}px`;
    coin.style.opacity = delay > 0 ? '0' : '1';
    this.flights.push({
      el: coin,
      delay: delay / 1000,
      age: 0,
      sx,
      sy,
      cx,
      cy,
      tx,
      ty,
      trailAt: 0,
    });
  }

  private bumpCoins(): void {
    this.bumpAge = 0;
    this.paintBump();
  }

  private paintBump(): void {
    const chip = document.getElementById('hud-coins-chip');
    if (!chip) return;
    const t = this.bumpAge;
    const punch = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
    const scale = 1 + Math.max(0, punch) * 0.28;
    chip.style.transform = `scale(${scale})`;
    chip.style.boxShadow = punch > 0.05 ? `0 0 0 3px rgba(245, 197, 66, ${0.9 * punch}), 0 0 22px rgba(245, 197, 66, ${0.75 * punch})` : 'none';
  }

  private paintBoss(): void {
    const bossWrap = document.getElementById('boss-wrap');
    if (!bossWrap) return;
    const t = this.bossIn;
    bossWrap.style.opacity = `${t}`;
    bossWrap.style.transform = `translateY(${(1 - t) * -22}px)`;
    const bossBar = document.getElementById('boss-bar');
    if (bossBar) bossBar.style.opacity = `${t}`;
  }

  private paintResult(): void {
    const overlay = this.root.querySelector<HTMLElement>('.screen.overlay.result');
    const sheet = this.root.querySelector<HTMLElement>('.result-sheet');
    const t = this.resultIn;
    if (overlay) overlay.style.background = `rgba(6, 12, 24, ${0.04 + t * 0.12})`;
    if (sheet) {
      sheet.style.opacity = `${Math.min(1, t * 1.35)}`;
      sheet.style.transform = `translateY(${(1 - t) * 18}px) scale(${0.98 + t * 0.02})`;
    }
  }

  private pumpToasts(): void {
    let layer = this.root.querySelector('.toasts');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'toasts';
      this.root.appendChild(layer);
    }
    while (this.toastQueue.length > 0 && layer.childElementCount < 3) {
      const text = this.toastQueue.shift();
      if (!text) break;
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = text;
      layer.appendChild(el);
      window.setTimeout(() => {
        el.remove();
        this.pumpToasts();
      }, 3200);
    }
  }

  coach(step: string, onSkip: () => void): void {
    let panel = this.root.querySelector<HTMLElement>('#coach');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'coach';
      panel.className = 'coach interactive';
      panel.innerHTML = `<p id="coach-copy"></p><button data-act="skip">${t(this.lang, 'skip')}</button>`;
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
    const lang = this.lang;
    this.root.innerHTML = `
      <div class="hud">
        <div class="hud-stack">
          <div class="hud-top">
            <div class="chip chip-troops"><i aria-hidden="true"></i><span>${t(lang, 'troops')}</span><b id="hud-count">1</b></div>
            <div class="chip chip-damage"><i aria-hidden="true"></i><span id="hud-dmg-label">${t(lang, 'damage')} 1.0</span><b id="hud-power-label">${t(lang, 'power')} 32</b></div>
            <div class="chip chip-rate"><i aria-hidden="true"></i><span>${t(lang, 'fireRate')}</span><b id="hud-rate">3.2</b></div>
            <div class="chip chip-weapon"><i aria-hidden="true"></i><span>${t(lang, 'weapon')}</span><b id="hud-wep">${weaponLabel('rifle', lang)}</b></div>
            <button class="hud-btn" data-act="pause" aria-label="${t(lang, 'pause')}">II</button>
          </div>
          <div class="boss-wrap hidden" id="boss-wrap">
            <div class="boss-name" id="boss-name">${t(lang, 'castle')}</div>
            <div class="progress boss"><span id="boss-bar"></span></div>
          </div>
        </div>
        <div class="hud-bottom">
          <div class="hud-coins" id="hud-coins-chip"><span>${t(lang, 'coins')}</span><b id="hud-coins">0</b></div>
          <div class="progress"><span id="hud-bar"></span></div>
          <p class="hint" id="hud-extra">${t(lang, 'moving')}</p>
        </div>
      </div>
      <div class="floaters" id="floaters"></div>`;
    this.floatLayer = this.root.querySelector('#floaters');
    this.bind({ pause: onPause });
  }

  pause(onResume: () => void, onRestart: () => void, onQuit: () => void): void {
    const lang = this.lang;
    const sheet = document.createElement('div');
    sheet.className = 'screen solid overlay interactive';
    sheet.id = 'pause-sheet';
    sheet.innerHTML = `
      <div class="sheet meta-sheet">
        <div class="logo-mark small"><span>${this.lang === 'en' ? 'NG' : '门'}</span></div>
        <h2>${t(lang, 'pause')}</h2>
        <p class="subtitle">${t(lang, 'paused')}</p>
        <div class="stack">
          <button data-act="resume">${t(lang, 'resume')}</button>
          <button class="secondary" data-act="restart">${t(lang, 'restart')}</button>
          <button class="ghost" data-act="quit">${t(lang, 'menu')}</button>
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
    const lang = this.lang;
    setText('hud-count', formatCount(snap.army.count));
    setText('hud-dmg-label', `${t(lang, 'damage')} ${snap.army.damage.toFixed(1)}`);
    setText('hud-rate', snap.army.fireRate.toFixed(1));
    setText('hud-wep', weaponLabel(snap.army.weapon, lang));
    setText('hud-power-label', `${t(lang, 'power')} ${formatPower(armyDps(snap.army))}`);
    setText('hud-coins', String(snap.coins));
    fitHudText();
    const bar = document.getElementById('hud-bar');
    if (bar) {
      const pct = snap.mode === 'campaign' ? snap.progress * 100 : Math.min(100, (snap.z % 200) / 2);
      bar.style.width = `${pct}%`;
    }
    const bossWrap = document.getElementById('boss-wrap');
    if (bossWrap) {
      if (snap.bossHp !== null && snap.bossMax) {
        if (!this.bossLive) {
          this.bossLive = true;
          this.bossIn = this.reducedMotion ? 1 : 0;
        }
        bossWrap.classList.remove('hidden');
        this.paintBoss();
        if (this.floatLayer) {
          for (const banner of this.floatLayer.querySelectorAll<HTMLElement>('.floater.banner')) {
            const top = Number.parseFloat(banner.style.top);
            if (Number.isFinite(top) && top < 168) banner.style.top = '168px';
          }
        }
        const bossBar = document.getElementById('boss-bar');
        if (bossBar) bossBar.style.width = `${Math.max(0, (snap.bossHp / snap.bossMax) * 100)}%`;
        setText('boss-name', `${t(lang, 'castle')} ${Math.ceil(snap.bossHp)} / ${Math.ceil(snap.bossMax)}`);
      } else {
        this.bossLive = false;
        this.bossIn = 1;
        bossWrap.classList.add('hidden');
        bossWrap.style.opacity = '';
        bossWrap.style.transform = '';
      }
    }
    const extra =
      snap.mode === 'endless'
        ? `${t(lang, 'distance')} ${Math.floor(snap.z)} · ${t(lang, 'kills')} ${snap.kills} · ${t(lang, 'score')} ${Math.floor(snap.z) + snap.kills}`
        : snap.clashing
          ? t(lang, 'clashing')
          : `${t(lang, 'progress')} ${Math.floor((snap.mode === 'campaign' ? snap.progress : 0) * 100)}%`;
    setText('hud-extra', extra);
  }

  floater(x: number, y: number, text: string, color: string): void {
    const banner = /[\u4e00-\u9fff]/.test(text) && text.length >= 3;
    if (banner && this.floats.some((item) => item.el.classList.contains('banner'))) {
      this.bannerQueue.push({ x, y, text, color });
      return;
    }
    this.placeFloater(x, y, text, color);
  }

  private placeFloater(x: number, y: number, text: string, color: string): void {
    if (!this.floatLayer) return;
    const el = document.createElement('div');
    const banner = /[\u4e00-\u9fff]/.test(text) && text.length >= 3;
    const gatePop = /^[+×xX÷-]/.test(text) || text.includes('→');
    el.className = banner ? 'floater banner' : gatePop ? 'floater gate-pop' : 'floater';
    el.textContent = text;
    const height = this.floatLayer.clientHeight || 1;
    const width = this.floatLayer.clientWidth || 1;
    let left = x;
    let top = y;
    const bossWrap = document.getElementById('boss-wrap');
    const bossLive = Boolean(bossWrap && !bossWrap.classList.contains('hidden') && Number(bossWrap.style.opacity || '1') > 0.05);
    const laneTop = bossLive ? 168 : 118;
    const laneBottom = Math.min(height * 0.42, height - 176);
    if (banner) {
      left = width * 0.5;
      top = Math.min(laneBottom, Math.max(laneTop, top));
    } else {
      const signTop = height * 0.2;
      const signBottom = height * 0.5;
      if (top > signTop && top < signBottom) {
        top = signTop - 28;
        left = Math.min(width - 40, Math.max(40, left + (left < width / 2 ? -34 : 34)));
      }
      for (const other of this.floatLayer.querySelectorAll<HTMLElement>('.floater')) {
        const ox = Number.parseFloat(other.style.left);
        const oy = Number.parseFloat(other.style.top);
        if (Math.abs(ox - left) < 84 && Math.abs(oy - top) < 32) top -= 34;
      }
      if (top > height - 156) top = height - 156;
      if (top < laneTop) top = laneTop;
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.dataset.sx = `${left}`;
    el.dataset.sy = `${top}`;
    el.style.color = '#fffef6';
    el.style.opacity = '1';
    el.dataset.tone = color;
    this.floatLayer.appendChild(el);
    this.floats.push({ el, age: 0, fly: gatePop });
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
    const lang = this.lang;
    const stars = opts.stars
      ? `<div class="result-stars">${[1, 2, 3].map((n) => `<span class="${n <= (opts.stars ?? 0) ? 'on' : ''}">★</span>`).join('')}</div>`
      : '';
    document.body.classList.add('result-open');
    this.resultIn = this.reducedMotion ? 1 : 0;
    this.root.innerHTML = `
      <div class="screen solid overlay interactive result ${opts.win ? 'win' : 'lose'}">
        <div class="sheet result-sheet meta-sheet">
          <div class="result-head">
            <div class="result-badge">${opts.win ? t(lang, 'win') : t(lang, 'lose')}</div>
            <h1 class="title">${opts.title}</h1>
            ${stars}
          </div>
          <div class="result-flourish" aria-hidden="true">${(opts.win ? [0, 1, 2, 3] : [0, 1, 2]).map(() => `<img alt="" src="${portraitUrl('recruit')}">`).join('')}</div>
          <div class="result-burst" aria-hidden="true">${opts.win ? '<b></b><b></b><b></b><b></b><b></b>' : ''}</div>
          <p class="subtitle">${opts.win ? t(lang, 'winSub') : t(lang, 'loseSub')}</p>
          <div class="result-lines">${opts.lines.map((line) => `<p>${line}</p>`).join('')}</div>
          <div class="stack">
            <button data-act="primary">${opts.primary}</button>
            <button class="secondary" data-act="menu">${t(lang, 'menu')}</button>
          </div>
        </div>
      </div>`;
    this.bind({ primary: opts.onPrimary, menu: opts.onMenu });
    this.paintResult();
    this.animateResult(opts.lines);
  }

  private animateResult(lines: string[]): void {
    const lang = this.lang;
    const starNodes = [...this.root.querySelectorAll<HTMLElement>('.result-stars span.on')];
    this.starNodes = starNodes;
    this.starAge = this.reducedMotion ? 1 : 0;
    starNodes.forEach((node) => {
      node.classList.remove('show');
      if (this.reducedMotion) node.classList.add('show');
    });
    const coinWord = t(lang, 'gained');
    const coinLine = [...this.root.querySelectorAll('.result-lines p')].find((node) => node.textContent?.includes(coinWord) || node.textContent?.includes('金币') || node.textContent?.includes('Coins'));
    const coinMatch = lines.join(' ').match(/(\d+)\s*$/);
    if (!coinLine || !coinMatch || !lines.some((line) => line.startsWith(coinWord))) return;
    const target = Number(coinMatch[1]);
    const start = performance.now();
    const tick = (now: number) => {
      const tNow = Math.min(1, (now - start) / 700);
      coinLine.textContent = `${coinWord} ${Math.round(target * tNow)}`;
      if (tNow < 1) requestAnimationFrame(tick);
    };
    coinLine.textContent = `${coinWord} 0`;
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

function toggleRow(label: string, hint: string, on: boolean, key: string, lang: Lang): string {
  return `<div class="card"><div class="card-copy"><b>${label}</b><small>${hint}</small></div><button class="${on ? '' : 'secondary'}" data-toggle="${key}">${on ? t(lang, 'on') : t(lang, 'off')}</button></div>`;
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
