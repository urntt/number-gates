import * as THREE from 'three';
import { CAMERA_BACK, CAMERA_HEIGHT } from './config.ts';

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly road: THREE.Mesh;
  shake = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#87b7e8');
    this.scene.fog = new THREE.Fog('#87b7e8', 28, 78);

    this.camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 160);

    const hemi = new THREE.HemisphereLight('#fff4d8', '#3d5a3a', 1.15);
    const sun = new THREE.DirectionalLight('#fff1cc', 1.05);
    sun.position.set(6, 14, -4);
    this.scene.add(hemi, sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 220),
      new THREE.MeshLambertMaterial({ color: '#4f8a45' }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = 80;
    ground.name = 'ground';
    this.scene.add(ground);

    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 220),
      new THREE.MeshLambertMaterial({ color: '#6b7280' }),
    );
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, 0.01, 80);
    this.scene.add(this.road);

    const stripeMat = new THREE.MeshLambertMaterial({ color: '#d6d3c9' });
    for (let i = 0; i < 40; i += 1) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.2), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.02, i * 8);
      this.scene.add(stripe);
    }
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  follow(x: number, z: number, dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 4);
    const jx = (Math.random() - 0.5) * this.shake;
    const jy = (Math.random() - 0.5) * this.shake;
    this.camera.position.set(x * 0.35 + jx, CAMERA_HEIGHT + jy, z - CAMERA_BACK);
    this.camera.lookAt(x * 0.45, 1.1, z + 10);
    const ground = this.scene.getObjectByName('ground');
    if (ground) ground.position.z = z + 40;
    this.road.position.z = z + 40;
  }

  addShake(amount: number): void {
    this.shake = Math.min(0.55, this.shake + amount);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  project(x: number, y: number, z: number, width: number, height: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height };
  }
}
