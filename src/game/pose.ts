import * as THREE from 'three';

export interface PoseUniforms {
  uTime: { value: number };
}

export function animatedSoldierMaterial(opts: {
  golden?: boolean;
  enemy?: boolean;
  ranged?: boolean;
}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.enemy ? 0.4 : 0.34,
    metalness: opts.golden ? 0.28 : opts.enemy ? 0.08 : 0.12,
    emissive: opts.golden ? '#f59e0b' : opts.ranged ? '#6d28d9' : '#000000',
    emissiveIntensity: opts.golden ? 0.22 : opts.ranged ? 0.18 : 0,
  });
  const uniforms: PoseUniforms = { uTime: { value: 0 } };
  mat.userData.pose = uniforms;
  mat.customProgramCacheKey = () => 'ng-soldier-pose';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part;
        attribute float aPhase;
        attribute float aGait;
        attribute float aRecoil;
        attribute float aDeath;
        uniform float uTime;
        vec3 swingAround(vec3 p, vec3 pivot, float angle) {
          vec3 q = p - pivot;
          float c = cos(angle);
          float s = sin(angle);
          return pivot + vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float gait = aGait * (1.0 - aDeath);
        float stride = sin(uTime * 6.4 + aPhase) * gait;
        float bob = abs(sin(uTime * 6.4 + aPhase)) * 0.28 * gait;
        bob += sin(uTime * 2.1 + aPhase) * 0.02 * (1.0 - gait);
        transformed.y += bob;
        transformed.x += stride * 0.12 * gait;
        transformed = swingAround(transformed, vec3(0.0, 0.18, 0.0), gait * 0.46);
        if (part > 0.5 && part < 1.5) {
          transformed = swingAround(transformed, vec3(-0.12, 0.38, 0.0), stride * 1.95);
          transformed.y += max(stride, 0.0) * 0.96;
          transformed.x -= 0.16 + max(stride, 0.0) * 1.02;
          transformed.z += stride * 0.46;
        }
        if (part > 1.5 && part < 2.5) {
          transformed = swingAround(transformed, vec3(0.12, 0.38, 0.0), -stride * 1.95);
          transformed.y += max(-stride, 0.0) * 0.96;
          transformed.x += 0.16 + max(-stride, 0.0) * 1.02;
          transformed.z -= stride * 0.46;
        }
        if (part > 2.5 && part < 3.5) {
          transformed = swingAround(transformed, vec3(-0.28, 0.62, 0.0), -stride * 1.55);
          transformed.x -= 0.14 + max(-stride, 0.0) * 0.9;
          transformed.y += abs(stride) * 0.2;
          transformed.z -= stride * 0.28;
        }
        if (part > 3.5 && part < 4.5) {
          transformed = swingAround(transformed, vec3(0.28, 0.62, 0.0), stride * 1.45 - aRecoil * 0.7);
          transformed.x += 0.14 + max(stride, 0.0) * 0.9;
          transformed.y += abs(stride) * 0.2;
          transformed.z += stride * 0.28;
        }
        if (part > 4.5) transformed = swingAround(transformed, vec3(0.28, 0.5, 0.08), -aRecoil * 0.95);
        transformed.z -= aRecoil * 0.16;
        transformed.z += gait * 0.06;
        if (aDeath > 0.001) {
          float fall = aDeath * 1.35;
          transformed = swingAround(transformed, vec3(0.0, 0.08, 0.0), fall);
          transformed.y -= aDeath * 0.22;
          transformed.z -= aDeath * 0.35;
        }`,
      );
  };
  return mat;
}

export function bindHeroPose(mesh: THREE.Mesh): void {
  const count = mesh.geometry.getAttribute('position').count;
  const gait = new Float32Array(count).fill(1);
  mesh.geometry.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(count), 1));
  mesh.geometry.setAttribute('aGait', new THREE.BufferAttribute(gait, 1));
  mesh.geometry.setAttribute('aRecoil', new THREE.BufferAttribute(new Float32Array(count), 1));
  mesh.geometry.setAttribute('aDeath', new THREE.BufferAttribute(new Float32Array(count), 1));
}

export function bindPoseAttributes(mesh: THREE.InstancedMesh): void {
  const count = mesh.count;
  mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  mesh.geometry.setAttribute('aGait', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  mesh.geometry.setAttribute('aRecoil', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  mesh.geometry.setAttribute('aDeath', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
}

export function setPose(
  mesh: THREE.InstancedMesh,
  index: number,
  phase: number,
  gait: number,
  recoil: number,
  death: number,
): void {
  (mesh.geometry.getAttribute('aPhase') as THREE.InstancedBufferAttribute).setX(index, phase);
  (mesh.geometry.getAttribute('aGait') as THREE.InstancedBufferAttribute).setX(index, gait);
  (mesh.geometry.getAttribute('aRecoil') as THREE.InstancedBufferAttribute).setX(index, recoil);
  (mesh.geometry.getAttribute('aDeath') as THREE.InstancedBufferAttribute).setX(index, death);
}

export function markPoseDirty(mesh: THREE.InstancedMesh): void {
  for (const name of ['aPhase', 'aGait', 'aRecoil', 'aDeath']) {
    const attr = mesh.geometry.getAttribute(name);
    if (attr) attr.needsUpdate = true;
  }
}

export function setPoseTime(mat: THREE.Material, time: number): void {
  const pose = mat.userData.pose as PoseUniforms | undefined;
  if (pose) pose.uTime.value = time;
}
