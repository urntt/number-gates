import * as THREE from 'three';
import { formatGateLabel, isCountReducingGate, shootableProgress } from '../logic/gates.ts';
import type { GateDef } from '../logic/types.ts';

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
  ctx.font = `bold ${text.length > 3 ? 92 : 120}px "Noto Sans SC", sans-serif`;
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
  opts: { bg: string; fg: string; sub?: string; progress?: number; accent?: string },
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = opts.bg;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.fill();
  ctx.lineWidth = 18;
  ctx.strokeStyle = opts.accent ?? 'rgba(255,255,255,0.7)';
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.stroke();
  const gloss = ctx.createLinearGradient(0, 24, 0, h * 0.55);
  gloss.addColorStop(0, 'rgba(255,255,255,0.38)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  roundRect(ctx, 28, 28, w - 56, h * 0.38, 36);
  ctx.fill();
  ctx.fillStyle = opts.fg;
  const size = text.length > 5 ? 118 : text.length > 3 ? 156 : 196;
  ctx.font = `bold ${size}px "Noto Sans SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(0,0,0,0.72)';
  ctx.strokeText(text, w / 2, opts.sub ? h * 0.42 : h * 0.5);
  ctx.fillText(text, w / 2, opts.sub ? h * 0.42 : h * 0.5);
  if (opts.sub) {
    ctx.font = 'bold 48px "Noto Sans SC", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeText(opts.sub, w / 2, h * 0.68);
    ctx.fillText(opts.sub, w / 2, h * 0.68);
  }
  if (opts.progress !== undefined) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, 70, h - 92, w - 140, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#fff4c2';
    roundRect(ctx, 70, h - 92, (w - 140) * Math.max(0, Math.min(1, opts.progress)), 28, 14);
    ctx.fill();
  }
  texture.needsUpdate = true;
}

export function gatePalette(gate: GateDef, hits = 0): { bg: string; fg: string; accent: string } {
  if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) {
    return { bg: 'rgba(245, 190, 55, 0.94)', fg: '#3a2500', accent: '#fff6d0' };
  }
  if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') {
    return { bg: 'rgba(109, 62, 216, 0.94)', fg: '#ffffff', accent: '#efe7ff' };
  }
  if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') {
    return { bg: 'rgba(220, 48, 68, 0.94)', fg: '#ffffff', accent: '#ffd6dc' };
  }
  if (gate.op === 'mul') {
    return { bg: 'rgba(37, 99, 235, 0.94)', fg: '#ffffff', accent: '#dbeafe' };
  }
  return { bg: 'rgba(16, 150, 86, 0.94)', fg: '#ffffff', accent: '#d9ffe9' };
}

export function gateFrameColor(gate: GateDef, hits = 0): { color: string; glow: string } {
  if (gate.golden || (gate.op === 'mul' && gate.value >= 4)) return { color: '#f5c542', glow: '#f59e0b' };
  if (gate.op === 'atk' || gate.op === 'rate' || gate.op === 'weapon') return { color: '#c4b5fd', glow: '#7c3aed' };
  if (isCountReducingGate(gate, hits) || gate.op === 'sub' || gate.op === 'div') return { color: '#fb7185', glow: '#e11d48' };
  if (gate.op === 'mul') return { color: '#93c5fd', glow: '#2563eb' };
  return { color: '#86efac', glow: '#16a34a' };
}

export function paintGate(label: LabelTexture, gate: GateDef, hits: number): void {
  const colors = gatePalette(gate, hits);
  if (gate.op === 'weapon') {
    paintWeaponLabel(label, formatGateLabel(gate, hits), colors);
    return;
  }
  paintLabel(label, formatGateLabel(gate, hits), {
    ...colors,
    sub: gate.shootable ? '射击升级' : gate.golden ? '黄金增益' : undefined,
    progress: gate.shootable ? shootableProgress(gate, hits) : undefined,
  });
}

function paintWeaponLabel(
  label: LabelTexture,
  name: string,
  colors: { bg: string; fg: string; accent: string },
): void {
  const { ctx, canvas, texture } = label;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = colors.bg;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.fill();
  ctx.lineWidth = 18;
  ctx.strokeStyle = colors.accent;
  roundRect(ctx, 16, 16, w - 32, h - 32, 48);
  ctx.stroke();
  ctx.fillStyle = colors.fg;
  ctx.fillRect(w * 0.22, h * 0.28, w * 0.4, h * 0.1);
  ctx.fillRect(w * 0.58, h * 0.24, w * 0.16, h * 0.18);
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h * 0.38);
  ctx.lineTo(w * 0.4, h * 0.54);
  ctx.lineTo(w * 0.24, h * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 168px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(0,0,0,0.72)';
  ctx.strokeText(name, w / 2, h * 0.74);
  ctx.fillText(name, w / 2, h * 0.74);
  texture.needsUpdate = true;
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
