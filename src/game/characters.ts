import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TierId } from '../logic/types.ts';

export interface SoldierSkin {
  body: string;
  dark: string;
}

export const CHARACTER_SKINS: Record<string, SoldierSkin> = {
  recruit: { body: '#3b82f6', dark: '#1d4ed8' },
  ranger: { body: '#14b8a6', dark: '#0f766e' },
  gunner: { body: '#8b5cf6', dark: '#5b21b6' },
  captain: { body: '#f5c542', dark: '#b45309' },
  medic: { body: '#f8fafc', dark: '#e11d48' },
  scout: { body: '#38bdf8', dark: '#0c4a6e' },
  sapper: { body: '#fb923c', dark: '#9a3412' },
  ace: { body: '#fb7185', dark: '#9f1239' },
};

export const TEAM_SKIN: SoldierSkin = CHARACTER_SKINS.recruit!;

/** 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 weapon. */
export const PART_BODY = 0;
export const PART_LLEG = 1;
export const PART_RLEG = 2;
export const PART_LARM = 3;
export const PART_RARM = 4;
export const PART_GUN = 5;

function colored(geo: THREE.BufferGeometry, color: string, part = PART_BODY): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const parts = new Float32Array(count);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    parts[i] = part;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('part', new THREE.BufferAttribute(parts, 1));
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('Failed to merge character geometry');
  merged.computeVertexNormals();
  return merged;
}

function limb(w: number, h: number, d: number, color: string, x: number, y: number, z: number, part = PART_BODY): THREE.BufferGeometry {
  const geo = colored(new THREE.BoxGeometry(w, h, d), color, part);
  geo.translate(x, y, z);
  return geo;
}

function ball(r: number, color: string, x: number, y: number, z: number, seg = 12, part = PART_BODY): THREE.BufferGeometry {
  const geo = colored(new THREE.SphereGeometry(r, seg, seg), color, part);
  geo.translate(x, y, z);
  return geo;
}

function capsule(r: number, len: number, color: string, x: number, y: number, z: number, part = PART_BODY): THREE.BufferGeometry {
  const geo = colored(new THREE.CapsuleGeometry(r, len, 4, 10), color, part);
  geo.translate(x, y, z);
  return geo;
}

export function soldierGeometry(tier: TierId, enemy = false, golden = false, skin?: SoldierSkin): THREE.BufferGeometry {
  const palette = skin ?? CHARACTER_SKINS.recruit!;
  const body = golden ? '#f6c945' : enemy ? '#e11d48' : palette.body;
  const dark = golden ? '#c99212' : enemy ? '#881337' : palette.dark;
  const skinTone = golden ? '#ffe7a3' : '#f6d3b0';
  const boot = golden ? '#8a5a12' : enemy ? '#6b1212' : '#1e293b';
  const parts: THREE.BufferGeometry[] = [];

  if (tier === 'mech' && !enemy) {
    parts.push(
      capsule(0.09, 0.22, dark, -0.16, 0.22, 0, PART_LLEG),
      capsule(0.09, 0.22, dark, 0.16, 0.22, 0, PART_RLEG),
      limb(0.22, 0.1, 0.3, boot, -0.16, 0.05, 0.05, PART_LLEG),
      limb(0.22, 0.1, 0.3, boot, 0.16, 0.05, 0.05, PART_RLEG),
      limb(0.62, 0.42, 0.4, body, 0, 0.58, 0),
      ball(0.2, '#e2e8f0', 0, 0.96, 0.02),
      limb(0.3, 0.08, 0.08, '#38bdf8', 0, 0.98, 0.16),
      capsule(0.08, 0.28, dark, -0.42, 0.56, 0.02, PART_LARM),
      capsule(0.08, 0.28, dark, 0.42, 0.56, 0.02, PART_RARM),
      limb(0.16, 0.16, 0.38, '#f97316', 0.46, 0.42, 0.18, PART_GUN),
      limb(0.34, 0.32, 0.18, '#fb923c', 0, 0.6, -0.28),
      limb(0.05, 0.28, 0.05, '#fdba74', 0.1, 1.22, -0.02),
      ball(0.055, '#fde68a', 0.1, 1.4, -0.02, 8),
    );
  } else if (tier === 'giant' && !enemy) {
    parts.push(
      capsule(0.11, 0.26, dark, -0.18, 0.24, 0, PART_LLEG),
      capsule(0.11, 0.26, dark, 0.18, 0.24, 0, PART_RLEG),
      limb(0.28, 0.1, 0.32, boot, -0.18, 0.05, 0.04, PART_LLEG),
      limb(0.28, 0.1, 0.32, boot, 0.18, 0.05, 0.04, PART_RLEG),
      capsule(0.28, 0.28, body, 0, 0.68, 0),
      ball(0.22, skinTone, 0, 1.12, 0.02),
      ball(0.24, dark, 0, 1.18, -0.03, 12),
      limb(0.3, 0.16, 0.28, dark, -0.44, 0.86, 0, PART_LARM),
      limb(0.3, 0.16, 0.28, dark, 0.44, 0.86, 0, PART_RARM),
      capsule(0.09, 0.32, body, -0.48, 0.54, 0.02, PART_LARM),
      capsule(0.09, 0.32, body, 0.48, 0.54, 0.02, PART_RARM),
      limb(0.1, 0.1, 0.5, '#f8fafc', 0.52, 0.42, 0.24, PART_GUN),
      limb(0.52, 0.08, 0.1, '#fde68a', 0, 1.38, 0),
      limb(0.28, 0.22, 0.16, '#f59e0b', 0, 0.7, -0.28),
    );
  } else {
    const wide = tier !== 'basic' || enemy ? 1.18 : 1;
    parts.push(
      capsule(0.07 * wide, 0.18, dark, -0.1 * wide, 0.2, 0, PART_LLEG),
      capsule(0.07 * wide, 0.18, dark, 0.1 * wide, 0.2, 0, PART_RLEG),
      limb(0.16 * wide, 0.08, 0.24, boot, -0.1 * wide, 0.04, 0.04, PART_LLEG),
      limb(0.16 * wide, 0.08, 0.24, boot, 0.1 * wide, 0.04, 0.04, PART_RLEG),
      capsule(0.18 * wide, 0.16, body, 0, 0.5, 0),
      ball(0.17, skinTone, 0, 0.82, 0.03),
      ball(0.2, dark, 0, 0.92, -0.02, 12),
      limb(0.34, 0.06, 0.22, dark, 0, 0.78, 0.08),
      ball(0.04, '#1e293b', -0.055, 0.83, 0.16, 6),
      ball(0.04, '#1e293b', 0.055, 0.83, 0.16, 6),
      capsule(0.055, 0.2, body, -0.28 * wide, 0.5, 0.02, PART_LARM),
      capsule(0.055, 0.2, body, 0.28 * wide, 0.5, 0.02, PART_RARM),
      limb(0.08, 0.08, 0.46, enemy ? '#fecaca' : '#f8fafc', 0.32 * wide, 0.4, 0.26, PART_GUN),
      limb(0.22, 0.2, 0.12, dark, 0, 0.52, -0.2),
    );
    if (tier === 'heavy' || enemy) {
      parts.push(
        ball(0.1, dark, -0.3 * wide, 0.66, 0, 8),
        ball(0.1, dark, 0.3 * wide, 0.66, 0, 8),
      );
    }
    if (enemy && tier === 'heavy') {
      parts.push(limb(0.04, 0.28, 0.04, '#f0abfc', 0.08, 1.12, -0.02));
    }
    if (tier === 'heavy' && !enemy) {
      parts.push(limb(0.42, 0.05, 0.24, golden ? '#fff3bf' : '#fde68a', 0, 0.62, 0.04));
    }
    if (golden) {
      parts.push(limb(0.4, 0.06, 0.26, '#fff3bf', 0, 0.68, 0.02));
    }
  }

  const geo = merge(parts);
  geo.scale(1.18, 1.18, 1.18);
  return geo;
}

export function heroGeometry(characterId: string): THREE.BufferGeometry {
  const skin = CHARACTER_SKINS[characterId] ?? TEAM_SKIN;
  const golden = characterId === 'captain';
  const base = soldierGeometry('heavy', false, golden, skin);
  const extras: THREE.BufferGeometry[] = [base];
  if (characterId === 'captain') {
    extras.push(limb(0.08, 0.34, 0.08, '#fff3bf', 0, 1.28, -0.02), ball(0.07, '#fde68a', 0, 1.48, -0.02, 8));
  } else if (characterId === 'medic') {
    extras.push(limb(0.22, 0.06, 0.04, '#e11d48', 0, 0.62, 0.2), limb(0.06, 0.22, 0.04, '#e11d48', 0, 0.62, 0.2));
  } else if (characterId === 'scout') {
    extras.push(limb(0.42, 0.08, 0.28, '#0c4a6e', 0, 1.08, -0.02));
  } else if (characterId === 'sapper') {
    extras.push(limb(0.36, 0.16, 0.18, '#fdba74', 0, 0.58, -0.24));
  } else if (characterId === 'ace') {
    extras.push(limb(0.08, 0.42, 0.28, '#9f1239', -0.22, 0.62, -0.16));
  } else if (characterId === 'gunner') {
    extras.push(limb(0.12, 0.12, 0.55, '#ddd6fe', 0.34, 0.42, 0.28, PART_GUN));
  } else if (characterId === 'ranger') {
    extras.push(limb(0.08, 0.08, 0.62, '#ccfbf1', 0.34, 0.42, 0.3, PART_GUN));
  }
  const geo = extras.length === 1 ? base : merge(extras);
  geo.scale(1.22, 1.22, 1.22);
  return geo;
}

export function tierScale(tier: TierId): number {
  if (tier === 'giant') return 1.72;
  if (tier === 'mech') return 1.38;
  if (tier === 'heavy') return 1.16;
  return 1;
}
