import * as THREE from 'three';
import { CHARACTER_SKINS, heroGeometry } from './characters.ts';
import { animatedSoldierMaterial, bindHeroPose, setPoseScale } from './pose.ts';

const cache = new Map<string, string>();
let renderer: THREE.WebGLRenderer | null = null;

function getRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(192, 192, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

function makeScene(characterId: string): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; hero: THREE.Mesh } {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  camera.position.set(0.72, 1.18, -2.55);
  camera.lookAt(0, 0.88, 0);
  scene.add(new THREE.HemisphereLight('#fff7e8', '#334155', 1.2));
  const sun = new THREE.DirectionalLight('#fff4d2', 1.4);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const hero = new THREE.Mesh(
    heroGeometry(characterId),
    animatedSoldierMaterial({ golden: characterId === 'captain' }),
  );
  setPoseScale(hero.material as THREE.Material, 1.18 * 1.22);
  bindHeroPose(hero);
  hero.rotation.y = Math.PI;
  scene.add(hero);
  const ring = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({ color: CHARACTER_SKINS[characterId]?.body ?? '#93c5fd', transparent: true, opacity: 0.35 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);
  return { scene, camera, hero };
}

export function portraitUrl(characterId: string): string {
  const hit = cache.get(characterId);
  if (hit) return hit;
  const gl = getRenderer();
  const { scene, camera } = makeScene(characterId);
  gl.render(scene, camera);
  const url = gl.domElement.toDataURL('image/png');
  cache.set(characterId, url);
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material?.dispose();
  });
  return url;
}

export class PortraitPreview {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private hero: THREE.Mesh | null = null;
  private characterId = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 280;
    this.canvas.height = 220;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setSize(280, 220, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
  }

  setCharacter(characterId: string): void {
    if (this.characterId === characterId && this.hero) return;
    this.clearScene();
    this.characterId = characterId;
    const built = makeScene(characterId);
    this.scene = built.scene;
    this.camera = built.camera;
    this.hero = built.hero;
    this.camera.aspect = 280 / 220;
    this.camera.updateProjectionMatrix();
  }

  tick(time: number): void {
    if (!this.scene || !this.camera || !this.hero) return;
    const spin = document.body.classList.contains('reduced-motion') ? 0 : Math.sin(time * 0.55) * 0.22;
    this.hero.rotation.y = Math.PI + spin;
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.clearScene();
    this.renderer.dispose();
  }

  private clearScene(): void {
    if (!this.scene) return;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material?.dispose();
    });
    this.scene = null;
    this.camera = null;
    this.hero = null;
  }
}
