import * as THREE from 'three';

export function makeAuraMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({
      map: makeAuraTexture(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.045;
  mesh.renderOrder = 2;
  return mesh;
}

export function makeTelegraphMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 7.4),
    new THREE.MeshBasicMaterial({
      map: makeTelegraphTexture(),
      transparent: true,
      opacity: 0.001,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.11;
  mesh.renderOrder = 8;
  mesh.name = 'telegraph';
  mesh.visible = false;
  return mesh;
}

export function makeBlobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  glow.addColorStop(0, 'rgba(18, 22, 28, 0.5)');
  glow.addColorStop(0.45, 'rgba(18, 22, 28, 0.2)');
  glow.addColorStop(1, 'rgba(18, 22, 28, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAuraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.lineWidth = 28;
  roundDiamond(ctx, 86);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
  ctx.lineWidth = 14;
  roundDiamond(ctx, 78);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(236, 254, 255, 0.95)';
  ctx.lineWidth = 6;
  roundDiamond(ctx, 78);
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.premultiplyAlpha = false;
  return tex;
}

function makeTelegraphTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.98)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(128, 128, 98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(254, 242, 242, 0.88)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 98, 0, Math.PI * 2);
  ctx.stroke();
  const fill = ctx.createRadialGradient(128, 128, 62, 128, 128, 118);
  fill.addColorStop(0, 'rgba(239, 68, 68, 0)');
  fill.addColorStop(0.7, 'rgba(239, 68, 68, 0.1)');
  fill.addColorStop(1, 'rgba(239, 68, 68, 0.28)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundDiamond(ctx: CanvasRenderingContext2D, radius: number): void {
  const corner = radius * 0.22;
  ctx.beginPath();
  ctx.moveTo(0, -radius + corner);
  ctx.quadraticCurveTo(0, -radius, corner, -radius + corner);
  ctx.lineTo(radius - corner, -corner);
  ctx.quadraticCurveTo(radius, 0, radius - corner, corner);
  ctx.lineTo(corner, radius - corner);
  ctx.quadraticCurveTo(0, radius, -corner, radius - corner);
  ctx.lineTo(-radius + corner, corner);
  ctx.quadraticCurveTo(-radius, 0, -radius + corner, -corner);
  ctx.lineTo(-corner, -radius + corner);
  ctx.quadraticCurveTo(0, -radius, 0, -radius + corner);
  ctx.closePath();
}
