import * as THREE from 'three';
import { formatGateLabel, isCountReducingGate, shootableProgress } from '../logic/gates.ts';
import { t, type Lang } from '../logic/i18n.ts';
import type { GateDef } from '../logic/types.ts';

let gateLang: Lang = 'zh';
let gateColorblind = true;
let gateSnow = false;
let gateNight = false;

export function setGateSnow(on: boolean): void {
  gateSnow = on;
}

export function setGateNight(on: boolean): void {
  gateNight = on;
}

export function setGateLanguage(lang: Lang): void {
  gateLang = lang;
}

export function setGateColorblind(on: boolean): void {
  gateColorblind = on;
}

export interface LabelTexture {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export function createLabel(width = 512, height = 512): LabelTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, canvas, ctx };
}

export function paintKeepBadge(
  label: LabelTexture,
  text: string,
  opts: { bg: string; fg: string; accent?: string },
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = opts.bg;
  roundRect(ctx, 10, 18, w - 20, h - 36, 42);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = opts.accent ?? 'rgba(255,255,255,0.82)';
  roundRect(ctx, 10, 18, w - 20, h - 36, 42);
  ctx.stroke();
  ctx.fillStyle = opts.fg;
  let size = text.length > 8 ? 92 : text.length > 4 ? 108 : 124;
  ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  while (size > 48 && ctx.measureText(text).width > w - 48) {
    size -= 2;
    ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.strokeText(text, w / 2, h / 2);
  ctx.fillText(text, w / 2, h / 2);
  texture.needsUpdate = true;
}

export function paintBadge(
  label: LabelTexture,
  text: string,
  opts: { bg: string; fg: string; accent?: string },
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = opts.bg;
  roundRect(ctx, 28, 64, w - 56, h - 128, 56);
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = opts.accent ?? 'rgba(255,255,255,0.82)';
  roundRect(ctx, 28, 64, w - 56, h - 128, 56);
  ctx.stroke();
  ctx.fillStyle = opts.fg;
  let size = text.length > 3 ? 92 : 120;
  ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  while (size > 42 && ctx.measureText(text).width > w - 96) {
    size -= 4;
    ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.strokeText(text, w / 2, h / 2);
  ctx.fillText(text, w / 2, h / 2);
  texture.needsUpdate = true;
}

export function paintLabel(
  label: LabelTexture,
  text: string,
  opts: { bg: string; fg: string; sub?: string; progress?: number; accent?: string; cue?: 'good' | 'bad' | 'power' | 'gold'; far?: boolean },
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const plate = gateSnow || gateNight;
  ctx.fillStyle = plate ? '#020617' : opts.bg;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.fill();
  if (plate) {
    ctx.fillStyle = opts.bg;
    roundRect(ctx, 28, 28, w - 56, h - 56, 36);
    ctx.fill();
  }
  if (opts.cue === 'bad' && gateColorblind) paintStripes(ctx, w, h);
  ctx.lineWidth = plate ? 28 : 18;
  ctx.strokeStyle = plate ? '#f8fafc' : (opts.accent ?? 'rgba(255,255,255,0.7)');
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.stroke();
  const gloss = ctx.createLinearGradient(0, 24, 0, h * 0.55);
  gloss.addColorStop(0, 'rgba(255,255,255,0.38)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  roundRect(ctx, 28, 28, w - 56, h * 0.38, 36);
  ctx.fill();
  const farContrast = Boolean((gateSnow || gateNight) && opts.far);
  ctx.fillStyle = farContrast || gateNight ? '#fffef6' : opts.fg;
  const shootable = Boolean(opts.sub || opts.progress !== undefined);
  const size = text.length > 5 ? 108 : text.length > 3 ? 142 : shootable ? 156 : 196;
  ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = farContrast || gateNight ? 22 : 16;
  ctx.strokeStyle = farContrast || gateNight ? '#020617' : 'rgba(0,0,0,0.72)';
  const textY = shootable ? h * 0.30 : h * 0.5;
  ctx.strokeText(text, w / 2, textY);
  ctx.fillText(text, w / 2, textY);
  if (opts.progress !== undefined) {
    const barY = h * 0.50;
    const barH = 46;
    const barX = 64;
    const barW = w - 128;
    ctx.fillStyle = 'rgba(12, 16, 24, 0.92)';
    roundRect(ctx, barX - 5, barY - 5, barW + 10, barH + 10, 26);
    ctx.fill();
    ctx.fillStyle = '#fff7d6';
    roundRect(ctx, barX, barY, barW, barH, 22);
    ctx.fill();
    const fill = Math.max(0, Math.min(1, opts.progress));
    if (fill > 0.02) {
      ctx.fillStyle = '#f5c542';
      roundRect(ctx, barX, barY, Math.max(barH, barW * fill), barH, 22);
      ctx.fill();
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    roundRect(ctx, barX, barY, barW, barH, 22);
    ctx.stroke();
  }
  if (opts.sub) {
    let subSize = opts.sub.length > 8 ? 62 : 74;
    ctx.font = `bold ${subSize}px "Noto Sans SC", sans-serif`;
    while (subSize > 40 && ctx.measureText(opts.sub).width > w - 88) {
      subSize -= 2;
      ctx.font = `bold ${subSize}px "Noto Sans SC", sans-serif`;
    }
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.72)';
    ctx.fillStyle = opts.fg;
    ctx.strokeText(opts.sub, w / 2, h * 0.74);
    ctx.fillText(opts.sub, w / 2, h * 0.74);
  }
  if (opts.cue && gateColorblind) paintCue(ctx, opts.cue, w, h, opts.fg, Boolean(opts.far) && !shootable);
  texture.needsUpdate = true;
}

export function gatePalette(gate: GateDef, hits = 0): { bg: string; fg: string; accent: string } {
  if (!gateColorblind) {
    if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) return { bg: 'rgba(245, 190, 55, 0.94)', fg: '#3a2500', accent: '#fff6d0' };
    if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') return { bg: 'rgba(109, 62, 216, 0.94)', fg: '#ffffff', accent: '#efe7ff' };
    if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') return { bg: 'rgba(220, 48, 68, 0.94)', fg: '#ffffff', accent: '#ffd6dc' };
    if (gate.op === 'mul') return { bg: 'rgba(37, 99, 235, 0.94)', fg: '#ffffff', accent: '#dbeafe' };
    return { bg: 'rgba(16, 150, 86, 0.94)', fg: '#ffffff', accent: '#d9ffe9' };
  }
  if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) {
    return { bg: 'rgba(240, 228, 66, 0.96)', fg: '#1c1400', accent: '#fff7bf' };
  }
  if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') {
    return { bg: 'rgba(0, 158, 115, 0.96)', fg: '#ffffff', accent: '#d1fae5' };
  }
  if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') {
    return { bg: 'rgba(213, 94, 0, 0.96)', fg: '#ffffff', accent: '#ffedd5' };
  }
  if (gate.op === 'mul') {
    return { bg: 'rgba(86, 180, 233, 0.96)', fg: '#082033', accent: '#e0f2fe' };
  }
  return { bg: 'rgba(0, 114, 178, 0.96)', fg: '#ffffff', accent: '#dbeafe' };
}

export function gateFrameColor(gate: GateDef, hits = 0): { color: string; glow: string } {
  if (!gateColorblind) {
    if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) return { color: '#f5c542', glow: '#f59e0b' };
    if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') return { color: '#c4b5fd', glow: '#7c3aed' };
    if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') return { color: '#fb7185', glow: '#e11d48' };
    if (gate.op === 'mul') return { color: '#93c5fd', glow: '#2563eb' };
    return { color: '#86efac', glow: '#16a34a' };
  }
  if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) return { color: '#f0e442', glow: '#eab308' };
  if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') return { color: '#5eead4', glow: '#009e73' };
  if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') return { color: '#fdba74', glow: '#d55e00' };
  if (gate.op === 'mul') return { color: '#7dd3fc', glow: '#0284c7' };
  return { color: '#93c5fd', glow: '#0072b2' };
}

export function gateCue(gate: GateDef, hits = 0): 'good' | 'bad' | 'power' | 'gold' {
  if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) return 'gold';
  if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') return 'power';
  if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') return 'bad';
  return 'good';
}

export function paintGate(label: LabelTexture, gate: GateDef, hits: number, far = false): void {
  const colors = gatePalette(gate, hits);
  const cue = gateCue(gate, hits);
  if (gate.op === 'weapon') {
    paintWeaponLabel(label, formatGateLabel(gate, hits, gateLang), gate.weapon ?? 'spread', colors, cue, far);
    return;
  }
  paintLabel(label, formatGateLabel(gate, hits, gateLang), {
    ...colors,
    cue,
    far,
    sub: gate.shootable ? t(gateLang, 'shootUp') : gate.golden ? t(gateLang, 'goldGate') : undefined,
    progress: gate.shootable ? shootableProgress(gate, hits) : undefined,
  });
}

function paintWeaponLabel(
  label: LabelTexture,
  name: string,
  weapon: string,
  colors: { bg: string; fg: string; accent: string },
  cue: 'good' | 'bad' | 'power' | 'gold',
  far = false,
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const plate = gateSnow || gateNight;
  ctx.fillStyle = plate ? '#020617' : colors.bg;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.fill();
  if (plate) {
    ctx.fillStyle = colors.bg;
    roundRect(ctx, 28, 28, w - 56, h - 56, 36);
    ctx.fill();
  }
  ctx.lineWidth = plate ? 28 : 18;
  ctx.strokeStyle = plate ? '#f8fafc' : colors.accent;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.stroke();
  ctx.save();
  roundRect(ctx, 28, 28, w - 56, h - 56, 36);
  ctx.clip();
  ctx.fillStyle = colors.fg;
  if (gateColorblind && cue === 'power') {
    const cueW = far ? 26 : 20;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.2);
    ctx.lineTo(w * 0.5 + cueW, h * 0.245);
    ctx.lineTo(w * 0.5, h * 0.29);
    ctx.lineTo(w * 0.5 - cueW, h * 0.245);
    ctx.closePath();
    ctx.fill();
  }
  paintWeaponIcon(ctx, weapon, w, h * 0.42);
  let nameSize = name.length > 4 ? 78 : 96;
  ctx.font = `bold ${nameSize}px "Noto Sans SC", sans-serif`;
  while (nameSize > 48 && ctx.measureText(name).width > w - 120) {
    nameSize -= 2;
    ctx.font = `bold ${nameSize}px "Noto Sans SC", sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.72)';
  ctx.strokeText(name, w / 2, h * 0.68);
  ctx.fillText(name, w / 2, h * 0.68);
  ctx.restore();
  texture.needsUpdate = true;
}

function paintWeaponIcon(ctx: CanvasRenderingContext2D, weapon: string, w: number, iconY: number): void {
  const gun = (x: number, scale: number) => {
    ctx.fillRect(x, iconY - 7 * scale, 78 * scale, 14 * scale);
    ctx.fillRect(x + 70 * scale, iconY - 12 * scale, 22 * scale, 24 * scale);
    ctx.beginPath();
    ctx.moveTo(x + 16 * scale, iconY + 7 * scale);
    ctx.lineTo(x + 34 * scale, iconY + 26 * scale);
    ctx.lineTo(x + 4 * scale, iconY + 26 * scale);
    ctx.closePath();
    ctx.fill();
  };
  if (weapon === 'spread') {
    gun(w * 0.22, 0.72);
    gun(w * 0.5, 0.72);
    return;
  }
  if (weapon === 'pierce') {
    ctx.fillRect(w * 0.28, iconY - 6, w * 0.34, 12);
    ctx.beginPath();
    ctx.moveTo(w * 0.62, iconY - 16);
    ctx.lineTo(w * 0.74, iconY);
    ctx.lineTo(w * 0.62, iconY + 16);
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (weapon === 'blast') {
    ctx.fillRect(w * 0.26, iconY - 10, w * 0.36, 20);
    ctx.beginPath();
    ctx.arc(w * 0.66, iconY, 16, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  gun(w * 0.32, 1);
}

function paintStripes(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 16;
  for (let x = -h; x < w + h; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function paintCue(ctx: CanvasRenderingContext2D, cue: 'good' | 'bad' | 'power' | 'gold', w: number, h: number, color: string, far: boolean): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = far ? 12 : 8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const s = far ? 2.15 : 1;
  if (cue === 'bad') {
    ctx.fillRect(w * 0.16, h * 0.12, w * 0.2 * s, 22 * s);
    ctx.strokeRect(w * 0.16, h * 0.12, w * 0.2 * s, 22 * s);
  } else if (cue === 'power') {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.14);
    ctx.lineTo(w * 0.5 + 0.08 * w * s, h * 0.22);
    ctx.lineTo(w * 0.5, h * 0.22 + 0.08 * h * s);
    ctx.lineTo(w * 0.5 - 0.08 * w * s, h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(w * 0.18, h * 0.26);
    ctx.lineTo(w * 0.28, h * 0.1);
    ctx.lineTo(w * 0.38, h * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(w * 0.25, h * 0.22, w * 0.06 * s, h * 0.12 * s);
    ctx.fillRect(w * 0.2, h * 0.25, w * 0.16 * s, 18 * s);
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
