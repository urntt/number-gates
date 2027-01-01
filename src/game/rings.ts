import * as THREE from 'three';

export function makeAuraMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({
      map: makeAuraTexture(),
      transparent: true,
      opacity: 0.92,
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
  ctx.translate(32, 32);
  ctx.scale(1.55, 0.62);
  const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 20);
  glow.addColorStop(0, 'rgba(18, 22, 28, 0.62)');
  glow.addColorStop(0.5, 'rgba(18, 22, 28, 0.28)');
  glow.addColorStop(1, 'rgba(18, 22, 28, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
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
  const glow = ctx.createRadialGradient(128, 128, 18, 128, 128, 118);
  glow.addColorStop(0, 'rgba(236, 254, 255, 0.0)');
  glow.addColorStop(0.42, 'rgba(103, 232, 249, 0.18)');
  glow.addColorStop(0.62, 'rgba(34, 211, 238, 0.72)');
  glow.addColorStop(0.78, 'rgba(165, 243, 252, 0.28)');
  glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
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
