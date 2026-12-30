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

  constructor(max: number) {
    this.max = max;
    const geo = new THREE.SphereGeometry(0.24, 6, 6);
    const colors = new Float32Array(geo.getAttribute('position').count * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true }),
      max,
    );
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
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

  burst(x: number, y: number, z: number, color: string, count: number, speed = 2.4): void {
    let spawned = 0;
    for (const p of this.pool) {
      if (p.alive) continue;
      p.alive = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * speed;
      p.vy = Math.random() * speed * 0.8 + 0.6;
      p.vz = (Math.random() - 0.5) * speed;
      p.life = 0.35 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.scale = 1.35 + Math.random() * 1.7;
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
          p.vy -= 4.5 * dt;
          const t = p.life / p.maxLife;
          this.dummy.position.set(p.x, p.y, p.z);
          this.dummy.scale.setScalar(p.scale * t);
          this.mesh.setColorAt(i, p.color);
        }
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
