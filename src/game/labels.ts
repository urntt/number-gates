import * as THREE from 'three';
import { formatGateLabel, shootableProgress } from '../logic/gates.ts';
import type { GateDef } from '../logic/types.ts';

export function makeTextTexture(
  text: string,
  opts: { bg: string; fg: string; sub?: string; progress?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.fillStyle = opts.fg;
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, opts.sub ? 112 : 128);
  if (opts.sub) {
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(opts.sub, 128, 168);
  }
  if (opts.progress !== undefined) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(28, 206, 200, 18);
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(28, 206, 200 * Math.max(0, Math.min(1, opts.progress)), 18);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function gateColors(gate: GateDef): { bg: string; fg: string } {
  if (gate.golden) return { bg: '#c8961a', fg: '#2a1c00' };
  switch (gate.op) {
    case 'mul':
      return { bg: '#2f6dff', fg: '#ffffff' };
    case 'sub':
    case 'div':
      return { bg: '#c43b4a', fg: '#ffffff' };
    case 'atk':
    case 'rate':
    case 'weapon':
      return { bg: '#7a4dff', fg: '#ffffff' };
    default:
      return { bg: gate.value < 0 ? '#c43b4a' : '#1f9d57', fg: '#ffffff' };
  }
}

export function gateTexture(gate: GateDef, hits: number): THREE.CanvasTexture {
  const colors = gateColors(gate);
  const label = formatGateLabel(gate, hits);
  const progress = gate.shootable ? shootableProgress(gate, hits) : undefined;
  return makeTextTexture(label, {
    ...colors,
    sub: gate.shootable ? '射击升级' : gate.golden ? '黄金' : undefined,
    progress,
  });
}
