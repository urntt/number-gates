import * as THREE from 'three';
import { QUALITY, type QualityProfile } from './config.ts';
import type { QualityId } from '../logic/types.ts';

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  night = false;
  snow = false;
  shadowsOn = true;
  shake = 0;
  reducedMotion = false;
  private hemi: THREE.HemisphereLight;
  private fill: THREE.DirectionalLight;
  private lampLights: THREE.PointLight[] = [];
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
  private cacti: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;
  private fences: THREE.InstancedMesh;
  private barrels: THREE.InstancedMesh;
  private signs: THREE.InstancedMesh;
  private bridges: THREE.Group;
  private theme: 'grass' | 'desert' | 'snow' | 'night' = 'grass';
  private camX = 0;
  private camY = 7.8;
  private camZ = -12;
  private lookZ = 10;
  private camClock = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene.background = new THREE.Color('#8ec8f5');
    this.scene.fog = new THREE.Fog('#c5ddf2', 36, 150);

    this.camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 220);

    this.hemi = new THREE.HemisphereLight('#fff1d6', '#5b8a4a', 0.34);
    this.sun = new THREE.DirectionalLight('#ffd19a', 3.9);
    this.sun.position.set(16, 11.5, -8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.intensity = 1;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 64;
    this.sun.shadow.camera.left = -16;
    this.sun.shadow.camera.right = 16;
    this.sun.shadow.camera.top = 22;
    this.sun.shadow.camera.bottom = -16;
    this.sun.shadow.bias = -0.00022;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 1.4;
    this.fill = new THREE.DirectionalLight('#8eb7ff', 0.5);
    this.fill.position.set(-10, 7, 6);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill);
    for (let i = 0; i < 4; i += 1) {
      const lamp = new THREE.PointLight('#ffd7a1', 0, 16, 1.6);
      this.lampLights.push(lamp);
      this.scene.add(lamp);
    }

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

    this.roadTex = makeRoadTexture('grass');
    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 520),
      new THREE.MeshStandardMaterial({ map: this.roadTex, color: '#ffffff', roughness: 0.62, metalness: 0.04 }),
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
      new THREE.CylinderGeometry(0.07, 0.09, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.7 }),
      16,
    );
    this.cacti = new THREE.InstancedMesh(
      makeCactusGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      28,
    );
    this.lamps = new THREE.InstancedMesh(
      makeLampGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, emissive: '#fbbf24', emissiveIntensity: 0.15 }),
      12,
    );
    this.pools = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1.15, 20),
      new THREE.MeshBasicMaterial({
        map: makePoolTexture(),
        color: '#ffd089',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      12,
    );
    this.fences = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.7, 2.4),
      new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.7 }),
      16,
    );
    this.barrels = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.62, 8),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.55 }),
      10,
    );
    this.signs = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.7, 0.46, 0.08),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, emissive: '#e2e8f0', emissiveIntensity: 0.08 }),
      8,
    );
    this.bridges = new THREE.Group();
    for (let i = 0; i < 2; i += 1) this.bridges.add(makeBridge());
    this.scene.add(this.bridges);
    for (const mesh of [this.trees, this.bushes, this.rocks, this.hills, this.mountains, this.keeps, this.clouds, this.props, this.cacti, this.lamps, this.pools, this.fences, this.barrels, this.signs]) {
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    this.pools.rotation.x = 0;
    for (let i = 0; i < 12; i += 1) {
      this.dummy.rotation.set(-Math.PI / 2, 0, 0);
      this.dummy.position.set(0, -20, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.pools.setMatrixAt(i, this.dummy.matrix);
    }
    this.trees.castShadow = true;
    this.trees.receiveShadow = true;
    this.bushes.castShadow = true;
    this.rocks.castShadow = true;
    this.lamps.castShadow = true;
    this.fences.castShadow = true;
    this.barrels.castShadow = true;
    this.signs.castShadow = true;
    this.props.castShadow = true;
    this.cacti.castShadow = true;
    this.trees.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(56 * 3).fill(1), 3);
    this.bushes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(40 * 3).fill(1), 3);
  }

  setTheme(levelId: number): void {
    const theme = levelId <= 3 ? 'grass' : levelId <= 6 ? 'desert' : levelId <= 9 ? 'snow' : 'night';
    this.theme = theme;
    this.night = theme === 'night';
    this.snow = theme === 'snow';
    const ground = theme === 'desert' ? '#c2a36b' : theme === 'snow' ? '#dbe7f2' : theme === 'night' ? '#1c1917' : '#5f9a52';
    const shoulder = theme === 'desert' ? '#e7c98a' : theme === 'snow' ? '#f8fafc' : theme === 'night' ? '#3f2a28' : '#c3c48a';
    const sky = theme === 'desert' ? '#f0c27a' : theme === 'snow' ? '#d6e6f5' : theme === 'night' ? '#070b16' : '#8ec8f5';
    (this.ground.material as THREE.MeshStandardMaterial).color.set(theme === 'night' ? '#2a2422' : ground);
    (this.road.material as THREE.MeshStandardMaterial).color.set(theme === 'night' ? '#f0e2d0' : '#ffffff');
    this.roadTex.dispose();
    this.roadTex = makeRoadTexture(theme);
    (this.road.material as THREE.MeshStandardMaterial).map = this.roadTex;
    (this.road.material as THREE.MeshStandardMaterial).needsUpdate = true;
    (this.shoulderL.material as THREE.MeshStandardMaterial).color.set(shoulder);
    this.scene.background = new THREE.Color(sky);
    this.trees.visible = theme === 'grass' || theme === 'snow' || theme === 'night';
    this.bushes.visible = theme === 'grass' || theme === 'snow';
    this.cacti.visible = theme === 'desert';
    this.trees.geometry = theme === 'snow' ? makeSnowTreeGeometry() : theme === 'night' ? makeNightTreeGeometry() : makeTreeGeometry();
    this.bushes.geometry = theme === 'snow' ? makeSnowBushGeometry() : makeBushGeometry();
    (this.hills.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#c4a46a' : theme === 'snow' ? '#e8eef5' : theme === 'night' ? '#1e1b2e' : '#6f8f78');
    (this.mountains.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#d6b27a' : theme === 'snow' ? '#f8fafc' : theme === 'night' ? '#12101c' : '#7f93a8');
    (this.sky.material as THREE.MeshBasicMaterial).color.set(theme === 'desert' ? '#ffd7a1' : theme === 'snow' ? '#e8f2fb' : theme === 'night' ? '#141a2c' : '#ffffff');
    const cloudMat = this.clouds.material as THREE.MeshBasicMaterial;
    cloudMat.color.set(theme === 'desert' ? '#ffe4bc' : theme === 'snow' ? '#f4f8ff' : theme === 'night' ? '#4b5568' : '#fffaf0');
    cloudMat.opacity = theme === 'night' ? 0.42 : 0.72;
    (this.props.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#a16207' : theme === 'snow' ? '#94a3b8' : theme === 'night' ? '#44403c' : '#78716c');
    (this.fences.material as THREE.MeshStandardMaterial).color.set(theme === 'desert' ? '#a16207' : theme === 'snow' ? '#cbd5e1' : theme === 'night' ? '#57534e' : '#d6d3d1');
    (this.barrels.material as THREE.MeshStandardMaterial).color.set(theme === 'night' ? '#7f1d1d' : theme === 'desert' ? '#92400e' : '#b45309');
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(theme === 'night' ? '#1a2236' : theme === 'desert' ? '#f3d7a1' : theme === 'snow' ? '#e2eef8' : '#c5ddf2');
      this.scene.fog.near = theme === 'night' ? 28 : theme === 'desert' ? 32 : 30;
      this.scene.fog.far = theme === 'night' ? 148 : theme === 'desert' ? 168 : 156;
    }
    if (this.night) {
      this.hemi.color.set('#d7e4ff');
      this.hemi.groundColor.set('#5a524c');
      this.hemi.intensity = 0.68;
      this.sun.color.set('#ffe7c2');
      this.sun.intensity = 4.05;
      this.fill.color.set('#9bb6ff');
      this.fill.intensity = 0.62;
      this.sun.shadow.intensity = 1;
      this.renderer.toneMappingExposure = 1.32;
      (this.lamps.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4;
      (this.pools.material as THREE.MeshBasicMaterial).opacity = 0.85;
      (this.signs.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.1;
    } else {
      this.hemi.color.set('#fff1d6');
      this.hemi.groundColor.set(theme === 'desert' ? '#c2a36b' : theme === 'snow' ? '#dbe7f2' : '#5b8a4a');
      this.hemi.intensity = this.snow ? 0.42 : 0.34;
      this.sun.color.set('#ffd19a');
      this.sun.intensity = this.snow ? 3.55 : 3.9;
      this.fill.color.set('#8eb7ff');
      this.fill.intensity = 0.5;
      this.renderer.toneMappingExposure = this.snow ? 1.16 : 1.12;
      (this.lamps.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.12;
      (this.pools.material as THREE.MeshBasicMaterial).opacity = 0;
      (this.signs.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.08;
      this.sun.shadow.intensity = 1;
    }
    for (const lamp of this.lampLights) lamp.intensity = this.night ? 2.4 : 0;
  }

  setQuality(quality: QualityId): void {
    this.profile = QUALITY[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.profile.pixelRatio));
    this.renderer.shadowMap.enabled = this.profile.shadows;
    this.sun.castShadow = this.profile.shadows;
    this.shadowsOn = this.profile.shadows;
    this.sun.shadow.mapSize.set(this.profile.shadows && quality !== 'medium' ? 2048 : 1024, this.profile.shadows && quality !== 'medium' ? 2048 : 1024);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  follow(x: number, z: number, dt: number, armyCount: number, focusZ = z + 10, intro = 0, celebrating = false, collapsing = false, narrow = false): void {
    this.camClock += Math.max(0, dt);
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const shake = this.reducedMotion ? 0 : this.shake;
    const jx = (Math.random() - 0.5) * shake * 0.22;
    const jy = (Math.random() - 0.5) * shake * 0.14;
    const pull = Math.min(12.6, Math.log2(Math.max(1, armyCount)) * 1.28) + (narrow ? 2.4 : 0);
    const fov = (celebrating ? 42 : collapsing ? 54 : 50) + Math.min(8, pull * 0.5);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const beat = Math.max(0, Math.min(1, intro));
    const targetX = x * 0.3;
    const drift = celebrating && !this.reducedMotion ? Math.sin(this.camClock * 0.42) * 1.15 : 0;
    const orbit = celebrating && !this.reducedMotion ? Math.cos(this.camClock * 0.42) * 0.85 : 0;
    const targetY = 4.7 + pull * 0.18 + beat * 0.6 - (celebrating ? 0.35 : 0) + (collapsing ? 2.1 : 0) + (narrow ? 1.0 : 0);
    const targetZ = z - 12.2 - pull * 0.82 - beat * 0.6 + (celebrating ? 2.6 : 0) - (collapsing ? 7.2 : 0) - (narrow ? 2.2 : 0);
    const jump = Math.abs(targetZ - this.camZ) > 28 || Math.abs(focusZ - this.lookZ) > 28;
    const k = jump ? 1 : 1 - Math.exp(-dt * (beat > 0 ? 3.2 : 5.2));
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;
    this.camZ += (targetZ - this.camZ) * k;
    this.lookZ += (focusZ - this.lookZ) * k;
    this.camera.position.set(this.camX + jx + drift, this.camY + jy + orbit * 0.12, this.camZ + orbit * 0.35);
    this.camera.lookAt(x * 0.45 + drift * 0.45, 0.42 + beat * 0.82, this.lookZ);

    this.sky.position.set(0, 0, z + 20);
    this.ground.position.z = z + 140;
    this.road.position.z = z + 140;
    this.shoulderL.position.z = z + 140;
    this.shoulderR.position.z = z + 140;
    this.roadTex.offset.y = -z * 0.085;
    this.sun.position.set(x + (this.night ? -14 : 16), this.night ? 12.2 : 11.5, z - 8);
    this.sun.target.position.set(x, 0.4, z + 6);
    this.fill.position.set(x - 10, 7, z + 5);
    this.sun.target.updateMatrixWorld();
    this.placeScenery(z, x);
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

  private placeScenery(z: number, x = 0): void {
    const treeCount = this.profile.scenery;
    for (let i = 0; i < 56; i += 1) {
      if (i >= treeCount) {
        this.dummy.scale.setScalar(0);
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = 6.6 + (i % 6) * 0.62;
        const zz = z - 18 + ((i * 6.7 + z * 0.12) % 96);
        this.dummy.position.set(side * lane, 0, zz);
        this.dummy.scale.setScalar(0.68 + (i % 7) * 0.14);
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
      this.dummy.position.set(side * (26 + (i % 3) * 8), -3.2, z + 78 + i * 11);
      this.dummy.scale.set(22 + (i % 4) * 6, 10 + (i % 5) * 1.4, 16);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.hills.setMatrixAt(i, this.dummy.matrix);
    }
    this.hills.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 9; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (14 + (i % 4) * 8), 3.2, z + 128 + (i % 3) * 10);
      this.dummy.scale.set(18 + (i % 3) * 4, 20 + (i % 4) * 3, 16);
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

    for (let i = 0; i < 16; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * 5.55, 1.2, z - 8 + ((i * 7.1) % 90));
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.props.setMatrixAt(i, this.dummy.matrix);
    }
    this.props.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 28; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * (6.4 + (i % 4) * 0.5), 0, z - 14 + ((i * 6.2) % 92));
      this.dummy.scale.setScalar(this.theme === 'desert' ? 0.9 + (i % 3) * 0.12 : 0);
      this.dummy.rotation.set(0, i * 0.5, 0);
      this.dummy.updateMatrix();
      this.cacti.setMatrixAt(i, this.dummy.matrix);
    }
    this.cacti.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 16; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * 6.15, 0.42, z - 6 + ((i * 8.4) % 88));
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.fences.setMatrixAt(i, this.dummy.matrix);
    }
    this.fences.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 10; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * 5.7, 0.31, z - 4 + ((i * 11.3) % 80));
      this.dummy.scale.setScalar(1);
      this.dummy.rotation.set(0, i, 0);
      this.dummy.updateMatrix();
      this.barrels.setMatrixAt(i, this.dummy.matrix);
    }
    this.barrels.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 8; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      this.dummy.position.set(side * 5.85, 1.15, z + 4 + ((i * 13.5) % 84));
      this.dummy.scale.setScalar(1);
      this.dummy.rotation.set(0, side > 0 ? -0.4 : 0.4, 0);
      this.dummy.updateMatrix();
      this.signs.setMatrixAt(i, this.dummy.matrix);
    }
    this.signs.instanceMatrix.needsUpdate = true;

    const lampZs: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const zz = z - 10 + ((i * 9.2) % 96);
      lampZs.push(zz);
      this.dummy.position.set(side * 5.35, 0, zz);
      this.dummy.scale.setScalar(1);
      this.dummy.rotation.set(0, side > 0 ? Math.PI : 0, 0);
      this.dummy.updateMatrix();
      this.lamps.setMatrixAt(i, this.dummy.matrix);
      this.dummy.rotation.set(-Math.PI / 2, 0, 0);
      this.dummy.position.set(side * 4.15, 0.04, zz);
      this.dummy.scale.setScalar(this.night ? 0.62 : 0);
      this.dummy.updateMatrix();
      this.pools.setMatrixAt(i, this.dummy.matrix);
    }
    this.lamps.instanceMatrix.needsUpdate = true;
    this.pools.instanceMatrix.needsUpdate = true;

    const ranked = lampZs
      .map((zz, i) => ({ zz, i, d: Math.abs(zz - z) }))
      .sort((a, b) => a.d - b.d);
    for (let i = 0; i < this.lampLights.length; i += 1) {
      const pick = ranked[i];
      const light = this.lampLights[i]!;
      if (!pick || !this.night) {
        light.intensity = 0;
        continue;
      }
      const side = pick.i % 2 === 0 ? -1 : 1;
      light.position.set(side * 4.6, 2.5, pick.zz);
      light.intensity = 2.6;
    }

    this.bridges.children.forEach((bridge, i) => {
      const span = 78;
      const zz = z + 64 + i * span - ((z * 0.15) % span);
      bridge.position.set(0, 0, zz);
      bridge.visible = true;
    });
    void x;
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

function makeRoadTexture(theme: 'grass' | 'desert' | 'snow' | 'night'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const base = theme === 'desert' ? '#8a6a3e' : theme === 'snow' ? '#6b7280' : theme === 'night' ? '#3f3a36' : '#4a524c';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const shade = ((x * 13 + y * 7) % 9) - 4;
      ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.max(0, shade) * 0.012})`;
      ctx.fillRect(x, y, 16, 16);
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.18)';
      ctx.strokeRect(x + 0.5, y + 0.5, 15, 15);
    }
  }
  for (let i = 0; i < 220; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect((i * 37) % 256, (i * 53) % 512, 10 + (i % 5) * 4, 4 + (i % 3) * 3);
  }
  ctx.strokeStyle = theme === 'desert' ? 'rgba(92, 58, 24, 0.45)' : 'rgba(18, 16, 14, 0.42)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    ctx.moveTo(28 + (i * 19) % 190, (i * 47) % 512);
    ctx.lineTo(48 + (i * 23) % 180, ((i * 47) % 512) + 28);
    ctx.stroke();
  }
  ctx.fillStyle = theme === 'desert' ? '#d6b06a' : theme === 'snow' ? '#e2e8f0' : '#c4b8a4';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(234, 0, 22, 512);
  ctx.fillStyle = theme === 'snow' ? '#f8fafc' : '#f7f1e4';
  ctx.fillRect(8, 0, 8, 512);
  ctx.fillRect(240, 0, 8, 512);
  if (theme === 'snow') {
    for (let i = 0; i < 26; i += 1) {
      const side = i % 2 === 0 ? 10 : 214;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(226, 232, 240, 0.78)';
      ctx.beginPath();
      ctx.ellipse(side + (i % 4) * 4, (i * 41) % 512, 16 + (i % 3) * 4, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = theme === 'desert' ? '#f3d27a' : '#f6c445';
  for (let y = 0; y < 512; y += 64) ctx.fillRect(116, y, 24, 40);
  ctx.fillStyle = 'rgba(18, 16, 14, 0.32)';
  for (let i = 0; i < 36; i += 1) ctx.fillRect(30 + (i * 17) % 180, (i * 29) % 512, 34, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSnowTreeGeometry(): THREE.BufferGeometry {
  const trunk = colored(new THREE.CylinderGeometry(0.1, 0.15, 0.7, 6), '#6b5344');
  trunk.translate(0, 0.35, 0);
  const crown = colored(new THREE.ConeGeometry(0.82, 1.4, 7), '#e8f4ff');
  crown.translate(0, 1.3, 0);
  const crown2 = colored(new THREE.ConeGeometry(0.52, 0.9, 7), '#f8fbff');
  crown2.translate(0, 1.9, 0);
  return mergeParts([trunk, crown, crown2]);
}

function makeNightTreeGeometry(): THREE.BufferGeometry {
  const trunk = colored(new THREE.CylinderGeometry(0.1, 0.16, 0.8, 6), '#3f2a22');
  trunk.translate(0, 0.4, 0);
  const crown = colored(new THREE.ConeGeometry(0.7, 1.5, 6), '#3f1d1d');
  crown.translate(0, 1.35, 0);
  const crown2 = colored(new THREE.ConeGeometry(0.46, 0.9, 6), '#7f1d1d');
  crown2.translate(0, 1.95, 0);
  return mergeParts([trunk, crown, crown2]);
}

function makeSnowBushGeometry(): THREE.BufferGeometry {
  const a = colored(new THREE.SphereGeometry(0.3, 7, 6), '#f8fafc');
  a.translate(0, 0.24, 0);
  const b = colored(new THREE.SphereGeometry(0.2, 7, 6), '#e2e8f0');
  b.translate(0.2, 0.2, 0.05);
  return mergeParts([a, b]);
}

function makeCactusGeometry(): THREE.BufferGeometry {
  const body = colored(new THREE.CylinderGeometry(0.16, 0.2, 1.15, 7), '#3f7d4e');
  body.translate(0, 0.58, 0);
  const arm = colored(new THREE.CylinderGeometry(0.08, 0.09, 0.46, 6), '#4d9a5c');
  arm.rotateZ(Math.PI / 2);
  arm.translate(0.28, 0.72, 0);
  const tip = colored(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 6), '#4d9a5c');
  tip.translate(0.48, 0.9, 0);
  return mergeParts([body, arm, tip]);
}

function makeLampGeometry(): THREE.BufferGeometry {
  const pole = colored(new THREE.CylinderGeometry(0.05, 0.07, 2.5, 6), '#44403c');
  pole.translate(0, 1.25, 0);
  const arm = colored(new THREE.BoxGeometry(0.55, 0.06, 0.06), '#44403c');
  arm.translate(0.22, 2.42, 0);
  const bulb = colored(new THREE.SphereGeometry(0.16, 8, 6), '#fde68a');
  bulb.translate(0.46, 2.28, 0);
  return mergeParts([pole, arm, bulb]);
}

function makePoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  glow.addColorStop(0, 'rgba(255, 226, 160, 0.95)');
  glow.addColorStop(0.32, 'rgba(255, 176, 72, 0.42)');
  glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBridge(): THREE.Group {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.78 });
  const deckY = 9.15;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.28, 1.8), stone);
  deck.position.y = deckY;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.12, 0.12), stone);
  rail.position.set(0, deckY + 0.34, 0.82);
  const railB = rail.clone();
  railB.position.z = -0.82;
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(5.2, 0.13, 8, 28, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.7 }),
  );
  arch.scale.set(1, 0.28, 1);
  arch.position.set(0, deckY + 0.18, 0);
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.48, deckY, 0.7), stone);
    pier.position.set(side * 5.35, deckY / 2, 0);
    group.add(pier);
    for (const z of [-0.98, 0.98]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), stone);
      post.position.set(side * 5.2, deckY + 0.28, z);
      group.add(post);
    }
  }
  group.add(deck, rail, railB, arch);
  return group;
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
