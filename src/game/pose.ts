import * as THREE from 'three';

export interface PoseUniforms {
  uTime: { value: number };
  uStride: { value: number };
  uPoseScale: { value: number };
}

const POSE_PARS = `#include <common>
        attribute float part;
        attribute float aPhase;
        attribute float aGait;
        attribute float aRecoil;
        attribute float aDeath;
        uniform float uTime;
        uniform float uStride;
        uniform float uPoseScale;
        vec3 swingAround(vec3 p, vec3 pivot, float angle) {
          vec3 q = p - pivot;
          float c = cos(angle);
          float s = sin(angle);
          return pivot + vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
        }`;

const POSE_VERTEX = `#include <begin_vertex>
        float gait = aGait * (1.0 - aDeath);
        float amp = uStride;
        float stride = sin(uTime * 7.2 + aPhase) * gait;
        float bob = abs(sin(uTime * 7.2 + aPhase)) * 0.28 * gait * amp;
        bob += sin(uTime * 2.1 + aPhase) * 0.03 * (1.0 - gait);
        transformed.y += bob;
        float ps = uPoseScale;
        transformed = swingAround(transformed, vec3(0.0, 0.2, 0.0) * ps, gait * 0.14);
        if (part > 0.5 && part < 1.5) {
          transformed = swingAround(transformed, vec3(-0.15, 0.58, 0.0) * ps, stride * 1.05 * amp);
          transformed.y += max(stride, 0.0) * 0.16 * amp;
          transformed.x -= max(stride, 0.0) * 0.08 * amp;
        }
        if (part > 1.5 && part < 2.5) {
          transformed = swingAround(transformed, vec3(0.15, 0.58, 0.0) * ps, -stride * 1.05 * amp);
          transformed.y += max(-stride, 0.0) * 0.16 * amp;
          transformed.x += max(-stride, 0.0) * 0.08 * amp;
        }
        if (part > 2.5 && part < 3.5) {
          transformed = swingAround(transformed, vec3(-0.3, 0.86, 0.0) * ps, -stride * 0.95 * amp);
          transformed.x -= (0.04 + abs(stride) * 0.1) * amp * gait;
        }
        if (part > 3.5 && part < 4.5) {
          transformed = swingAround(transformed, vec3(0.3, 0.86, 0.0) * ps, stride * 0.92 * amp - aRecoil * 0.7);
          transformed.x += (0.04 + abs(stride) * 0.1) * amp * gait;
        }
        if (part > 4.5) transformed = swingAround(transformed, vec3(0.28, 0.5, 0.08) * ps, -aRecoil * 0.95);
        transformed.z -= aRecoil * 0.16;
        transformed.z += gait * 0.08;
        if (aDeath > 0.001) {
          float fall = aDeath * 1.35;
          transformed = swingAround(transformed, vec3(0.0, 0.08, 0.0), fall);
          transformed.y -= aDeath * 0.22;
          transformed.z -= aDeath * 0.35;
        }`;

function attachPose(shader: { uniforms: Record<string, unknown>; vertexShader: string }, uniforms: PoseUniforms): void {
  shader.uniforms.uTime = uniforms.uTime;
  shader.uniforms.uStride = uniforms.uStride;
  shader.uniforms.uPoseScale = uniforms.uPoseScale;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', POSE_PARS).replace('#include <begin_vertex>', POSE_VERTEX);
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
  const uniforms: PoseUniforms = { uTime: { value: 0 }, uStride: { value: 1 }, uPoseScale: { value: 1.18 } };
  mat.userData.pose = uniforms;
  mat.customProgramCacheKey = () => 'ng-soldier-pose';
  mat.onBeforeCompile = (shader) => attachPose(shader, uniforms);
  return mat;
}

export function soldierDepthMaterial(source: THREE.Material): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const uniforms = source.userData.pose as PoseUniforms;
  mat.userData.pose = uniforms;
  mat.customProgramCacheKey = () => 'ng-soldier-depth';
  mat.onBeforeCompile = (shader) => attachPose(shader, uniforms);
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

export function setStrideScale(mat: THREE.Material, scale: number): void {
  const pose = mat.userData.pose as PoseUniforms | undefined;
  if (pose) pose.uStride.value = scale;
}

export function setPoseScale(mat: THREE.Material, scale: number): void {
  const pose = mat.userData.pose as PoseUniforms | undefined;
  if (pose) pose.uPoseScale.value = scale;
}
