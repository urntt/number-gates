import * as THREE from 'three';

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

export class ParticleSystem {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Particle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly max: number;
  private readonly smoke: boolean;

  constructor(max: number, smoke = false) {
    this.max = max;
    this.smoke = smoke;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: smoke ? makeSmokeTexture() : makeSparkTexture(),
        color: smoke ? '#f4efe8' : '#ffffff',
        transparent: true,
        opacity: smoke ? 0.42 : 1,
        depthWrite: false,
        blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
        vertexColors: !smoke,
        side: THREE.DoubleSide,
        fog: false,
      }),
      max,
    );
    const colors = new Float32Array(max * 3);
    colors.fill(1);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = smoke ? 2 : 4;
    for (let i = 0; i < max; i += 1) {
      this.pool.push({
        alive: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        color: new THREE.Color('#ffffff'),
      });
    }
  }

  burst(x: number, y: number, z: number, color: string, count: number, speed = 2.4, scale = 1, lifeMul = 1): void {
    let spawned = 0;
    for (const p of this.pool) {
      if (p.alive) continue;
      p.alive = true;
      p.x = x + (Math.random() - 0.5) * 0.35 * scale;
      p.y = y + Math.random() * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.25 * scale;
      p.vx = (Math.random() - 0.5) * speed;
      p.vy = Math.random() * speed * 0.55 + 0.35;
      p.vz = (Math.random() - 0.5) * speed * 0.7;
      p.life = (0.16 + Math.random() * 0.16) * (scale > 1.2 ? 2.1 : 1) * lifeMul;
      p.maxLife = p.life;
      p.scale = (0.16 + Math.random() * 0.22) * scale;
      p.color.set(color);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  puff(x: number, y: number, z: number, color: string, count: number, speed = 0.8, scale = 1, lifeMul = 1): void {
    let spawned = 0;
    for (const p of this.pool) {
      if (p.alive) continue;
      p.alive = true;
      p.x = x + (Math.random() - 0.5) * 0.22 * scale;
      p.y = y + Math.random() * 0.12 * scale;
      p.z = z + (Math.random() - 0.5) * 0.18 * scale;
      p.vx = (Math.random() - 0.5) * speed * 0.45;
      p.vy = 0.35 + Math.random() * speed * 0.4;
      p.vz = -0.4 - Math.random() * speed * 0.35;
      p.life = (0.55 + Math.random() * 0.45) * lifeMul;
      p.maxLife = p.life;
      p.scale = (0.42 + Math.random() * 0.28) * scale;
      p.color.set(color);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.max; i += 1) {
      const p = this.pool[i]!;
      if (!p.alive) {
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -20, 0);
      } else {
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
          this.dummy.scale.setScalar(0);
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= (this.smoke ? 0.15 : 3.2) * dt;
          const t = p.life / p.maxLife;
          this.dummy.position.set(p.x, p.y, p.z);
          const grow = this.smoke ? 1.05 - t * 0.28 : 0.35 + t * 0.65;
          this.dummy.scale.setScalar(p.scale * grow);
          this.dummy.rotation.set(0, 0, 0);
          if (!this.smoke) this.mesh.setColorAt(i, p.color);
        }
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  liveCount(): number {
    let live = 0;
    for (const p of this.pool) if (p.alive) live += 1;
    return live;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    const material = this.mesh.material;
    if (material instanceof THREE.MeshBasicMaterial) {
      material.map?.dispose();
      material.dispose();
    }
  }
}

function makeSparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.premultiplyAlpha = false;
  return tex;
}

function makeSmokeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  const glow = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255,255,255,0.42)');
  glow.addColorStop(0.4, 'rgba(255,255,255,0.18)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.premultiplyAlpha = false;
  return tex;
}
