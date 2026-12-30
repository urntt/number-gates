import * as THREE from 'three';
import { QUALITY, type QualityProfile } from './config.ts';
import type { QualityId } from '../logic/types.ts';

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  shake = 0;
  private road: THREE.Mesh;
  private shoulderL: THREE.Mesh;
  private shoulderR: THREE.Mesh;
  private ground: THREE.Mesh;
  private sky: THREE.Mesh;
  private roadTex: THREE.CanvasTexture;
  private trees: THREE.InstancedMesh;
  private bushes: THREE.InstancedMesh;
  private rocks: THREE.InstancedMesh;
  private hills: THREE.InstancedMesh;
  private mountains: THREE.InstancedMesh;
  private keeps: THREE.InstancedMesh;
  private clouds: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private profile: QualityProfile = QUALITY.high;
  private props: THREE.InstancedMesh;
  private camX = 0;
  private camY = 7.8;
  private camZ = -12;
  private lookZ = 10;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene.background = new THREE.Color('#8ec8f5');
    this.scene.fog = new THREE.Fog('#c5ddf2', 36, 150);

    this.camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 220);

    const hemi = new THREE.HemisphereLight('#fff7e8', '#6aa35a', 1.05);
    this.sun = new THREE.DirectionalLight('#fff4d2', 1.35);
    this.sun.position.set(8, 18, -6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 56;
    this.sun.shadow.camera.left = -18;
    this.sun.shadow.camera.right = 18;
    this.sun.shadow.camera.top = 18;
    this.sun.shadow.camera.bottom = -18;
    this.sun.shadow.bias = -0.0008;
    const fill = new THREE.DirectionalLight('#9ecbff', 0.32);
    fill.position.set(-8, 8, 4);
    this.scene.add(hemi, this.sun, this.sun.target, fill);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(150, 28, 18),
      new THREE.MeshBasicMaterial({ map: makeSky(), side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.scene.add(this.sky);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 520),
      new THREE.MeshStandardMaterial({ color: '#5f9a52', roughness: 0.96 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.roadTex = makeRoadTexture();
    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 520),
      new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.62, metalness: 0.04 }),
    );
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.y = 0.02;
    this.road.receiveShadow = true;

    const shoulderMat = new THREE.MeshStandardMaterial({ color: '#c3c48a', roughness: 0.92 });
    this.shoulderL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 520), shoulderMat);
    this.shoulderR = this.shoulderL.clone();
    this.shoulderL.rotation.x = -Math.PI / 2;
    this.shoulderR.rotation.x = -Math.PI / 2;
    this.shoulderL.position.set(-5.15, 0.012, 0);
    this.shoulderR.position.set(5.15, 0.012, 0);
    this.shoulderL.receiveShadow = true;
    this.shoulderR.receiveShadow = true;
    this.scene.add(this.road, this.shoulderL, this.shoulderR);

    const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    this.trees = new THREE.InstancedMesh(makeTreeGeometry(), foliage, 56);
    this.bushes = new THREE.InstancedMesh(makeBushGeometry(), foliage, 40);
    this.rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({ color: '#9a948c', roughness: 0.88 }),
      28,
    );
    this.hills = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#6f8f78', roughness: 1 }),
      12,
    );
    this.mountains = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: '#7f93a8', roughness: 1 }),
      9,
    );
    this.keeps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1.4, 1),
      new THREE.MeshStandardMaterial({ color: '#8d6a62', roughness: 0.86 }),
      6,
    );
    this.clouds = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.72, depthWrite: false, fog: false }),
      18,
    );
    this.props = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 1.1, 0.28),
      new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.7 }),
      24,
    );
    for (const mesh of [this.trees, this.bushes, this.rocks, this.hills, this.mountains, this.keeps, this.clouds, this.props]) {
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    this.trees.castShadow = true;
    this.bushes.castShadow = true;
    this.trees.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(56 * 3).fill(1), 3);
    this.bushes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(40 * 3).fill(1), 3);
  }

  setTheme(levelId: number): void {
    const theme = levelId <= 3 ? 'grass' : levelId <= 6 ? 'desert' : levelId <= 9 ? 'snow' : 'night';
    const ground = theme === 'desert' ? '#c2a36b' : theme === 'snow' ? '#dbe7f2' : theme === 'night' ? '#3f2a28' : '#5f9a52';
    const shoulder = theme === 'desert' ? '#e7c98a' : theme === 'snow' ? '#f8fafc' : theme === 'night' ? '#7c2d12' : '#c3c48a';
    const sky = theme === 'desert' ? '#f0c27a' : theme === 'snow' ? '#d6e6f5' : theme === 'night' ? '#1e1b2e' : '#8ec8f5';
    (this.ground.material as THREE.MeshStandardMaterial).color.set(ground);
    (this.shoulderL.material as THREE.MeshStandardMaterial).color.set(shoulder);
    this.scene.background = new THREE.Color(sky);
    const foliage = theme === 'desert' ? '#e7c27a' : theme === 'snow' ? '#f8fbff' : theme === 'night' ? '#7f1d1d' : '#ffffff';
    this.trees.visible = theme !== 'desert';
    this.bushes.visible = theme !== 'desert';
    const tint = new THREE.Color(foliage);
    for (let i = 0; i < 56; i += 1) this.trees.setColorAt(i, tint);
    for (let i = 0; i < 40; i += 1) this.bushes.setColorAt(i, tint);
    if (this.trees.instanceColor) this.trees.instanceColor.needsUpdate = true;
    if (this.bushes.instanceColor) this.bushes.instanceColor.needsUpdate = true;
    (this.hills.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#c4a46a' : theme === 'snow' ? '#e8eef5' : theme === 'night' ? '#3f2a32' : '#6f8f78');
    (this.mountains.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#d6b27a' : theme === 'snow' ? '#f8fafc' : theme === 'night' ? '#2a2238' : '#7f93a8');
    (this.sky.material as THREE.MeshBasicMaterial).color.set(theme === 'desert' ? '#ffd7a1' : theme === 'snow' ? '#e8f2fb' : theme === 'night' ? '#6d5a78' : '#ffffff');
    (this.props.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#a16207' : theme === 'snow' ? '#94a3b8' : theme === 'night' ? '#7c2d12' : '#78716c');
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(theme === 'night' ? '#2a2238' : theme === 'desert' ? '#f3d7a1' : theme === 'snow' ? '#e2eef8' : '#c5ddf2');
  }

  setQuality(quality: QualityId): void {
    this.profile = QUALITY[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.profile.pixelRatio));
    this.renderer.shadowMap.enabled = this.profile.shadows;
    this.sun.castShadow = this.profile.shadows;
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  follow(x: number, z: number, dt: number, armyCount: number, focusZ = z + 10, intro = 0): void {
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const jx = (Math.random() - 0.5) * this.shake * 0.22;
    const jy = (Math.random() - 0.5) * this.shake * 0.14;
    const pull = Math.min(16.5, Math.log2(Math.max(1, armyCount)) * 1.35);
    const fov = 50 + Math.min(8, pull * 0.5);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const beat = Math.max(0, Math.min(1, intro));
    const targetX = x * 0.3;
    const targetY = 8.8 + pull * 0.4 + beat * 0.7;
    const targetZ = z - 12.6 - pull * 1.05 - beat * 0.6;
    const k = 1 - Math.exp(-dt * (beat > 0 ? 3.2 : 5.2));
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;
    this.camZ += (targetZ - this.camZ) * k;
    this.lookZ += (focusZ - this.lookZ) * k;
    this.camera.position.set(this.camX + jx, this.camY + jy, this.camZ);
    this.camera.lookAt(x * 0.45, 1.25 + beat * 0.9, this.lookZ);

    this.sky.position.set(0, 0, z + 20);
    this.ground.position.z = z + 140;
    this.road.position.z = z + 140;
    this.shoulderL.position.z = z + 140;
    this.shoulderR.position.z = z + 140;
    this.roadTex.offset.y = -z * 0.085;
    this.sun.position.set(x + 9, 18, z - 5);
    this.sun.target.position.set(x, 0, z + 8);
    this.sun.target.updateMatrixWorld();
    this.placeScenery(z);
  }

  addShake(amount: number): void {
    this.shake = Math.min(0.32, this.shake + amount);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  project(x: number, y: number, z: number, width: number, height: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height };
  }

  private placeScenery(z: number): void {
    const treeCount = this.profile.scenery;
    for (let i = 0; i < 56; i += 1) {
      if (i >= treeCount) {
        this.dummy.scale.setScalar(0);
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = 6.6 + (i % 6) * 0.62;
        const zz = z - 18 + ((i * 6.7 + z * 0.12) % 96);
        this.dummy.position.set(side * lane, 0, zz);
        this.dummy.scale.setScalar(0.9 + (i % 5) * 0.1);
        this.dummy.rotation.set(0, i * 0.7, 0);
      }
      this.dummy.updateMatrix();
      this.trees.setMatrixAt(i, this.dummy.matrix);
    }
    this.trees.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 40; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (5.7 + (i % 4) * 0.35), 0, z - 12 + ((i * 5.4) % 84));
      this.dummy.scale.setScalar(0.7 + (i % 3) * 0.18);
      this.dummy.rotation.set(0, i, 0);
      this.dummy.updateMatrix();
      this.bushes.setMatrixAt(i, this.dummy.matrix);
    }
    this.bushes.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 28; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (5.5 + (i % 3) * 0.45), 0.2, z - 10 + ((i * 8.3) % 78));
      this.dummy.scale.setScalar(0.65 + (i % 3) * 0.18);
      this.dummy.rotation.set(0.2, i, 0.1);
      this.dummy.updateMatrix();
      this.rocks.setMatrixAt(i, this.dummy.matrix);
    }
    this.rocks.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 12; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (22 + (i % 3) * 6), -2.4, z + 70 + i * 9);
      this.dummy.scale.set(18 + (i % 3) * 5, 8 + (i % 4), 12);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.hills.setMatrixAt(i, this.dummy.matrix);
    }
    this.hills.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 9; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (10 + (i % 4) * 7), 4.5, z + 118 + (i % 3) * 8);
      this.dummy.scale.set(14 + (i % 3) * 3, 16 + (i % 4) * 2, 12);
      this.dummy.rotation.set(0, i * 0.4, 0);
      this.dummy.updateMatrix();
      this.mountains.setMatrixAt(i, this.dummy.matrix);
    }
    this.mountains.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 6; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (16 + (i % 3) * 5), 1.6, z + 96 + i * 7);
      this.dummy.scale.set(2.2 + (i % 2), 2.4 + (i % 3) * 0.4, 2.2);
      this.dummy.rotation.set(0, 0.2 * i, 0);
      this.dummy.updateMatrix();
      this.keeps.setMatrixAt(i, this.dummy.matrix);
    }
    this.keeps.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 18; i += 1) {
      const cluster = Math.floor(i / 3);
      const puff = i % 3;
      this.dummy.position.set(
        ((cluster % 4) - 1.5) * 11 + (puff - 1) * 1.3,
        18 + (cluster % 2) * 1.4 + puff * 0.25,
        z + 42 + cluster * 10,
      );
      this.dummy.scale.set(1.5 + puff * 0.25, 0.7, 1.05);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.clouds.setMatrixAt(i, this.dummy.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 24; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const kind = i % 4;
      this.dummy.position.set(side * (5.6 + (i % 3) * 0.25), kind === 3 ? 1.3 : 0.45, z - 8 + ((i * 7.1) % 90));
      this.dummy.scale.set(kind === 1 ? 0.7 : 1, kind === 3 ? 2.2 : kind === 2 ? 0.8 : 1, kind === 0 ? 2.4 : 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.props.setMatrixAt(i, this.dummy.matrix);
    }
    this.props.instanceMatrix.needsUpdate = true;
  }
}

function makeSky(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3d93f5');
  g.addColorStop(0.46, '#86cbff');
  g.addColorStop(0.72, '#c5e4fb');
  g.addColorStop(1, '#d7ebf8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const sun = ctx.createRadialGradient(390, 78, 4, 390, 78, 36);
  sun.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
  sun.addColorStop(0.45, 'rgba(255, 226, 150, 0.45)');
  sun.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(390, 78, 36, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

function makeRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8b919a';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 90; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect((i * 37) % 256, (i * 53) % 512, 18, 10);
  }
  ctx.fillStyle = '#f7f1e4';
  ctx.fillRect(8, 0, 12, 512);
  ctx.fillRect(236, 0, 12, 512);
  ctx.fillStyle = '#f6d36b';
  for (let y = 0; y < 512; y += 64) ctx.fillRect(120, y, 16, 36);
  ctx.fillStyle = 'rgba(40, 36, 32, 0.18)';
  for (let i = 0; i < 18; i += 1) ctx.fillRect(30 + (i * 17) % 180, (i * 29) % 512, 22, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTreeGeometry(): THREE.BufferGeometry {
  const trunk = colored(new THREE.CylinderGeometry(0.11, 0.16, 0.72, 6), '#8a5a32');
  trunk.translate(0, 0.36, 0);
  const crown = colored(new THREE.ConeGeometry(0.78, 1.35, 7), '#2f9e57');
  crown.translate(0, 1.28, 0);
  const crown2 = colored(new THREE.ConeGeometry(0.55, 0.95, 7), '#3cb56a');
  crown2.translate(0, 1.85, 0);
  return mergeParts([trunk, crown, crown2]);
}

function makeBushGeometry(): THREE.BufferGeometry {
  const a = colored(new THREE.SphereGeometry(0.32, 7, 6), '#3f9d4e');
  a.translate(0, 0.28, 0);
  const b = colored(new THREE.SphereGeometry(0.22, 7, 6), '#57b35f');
  b.translate(0.22, 0.24, 0.06);
  return mergeParts([a, b]);
}

function colored(geo: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  for (const part of parts) {
    const p = part.getAttribute('position');
    const n = part.getAttribute('normal');
    const c = part.getAttribute('color');
    for (let i = 0; i < p.count; i += 1) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      colors.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}
