import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EffectFrame, EffectStage } from './engine3d.ts';
import { animateMaterial, effectMaterial, type EffectShader } from './shaders.ts';
import { seededRandom } from './VfxTimeline.ts';
import { createDebrisChunkGeometry, createShardGeometry, sculptRibbon } from './VfxGeometry.ts';
import { smokeMaterial } from './VfxShaders.ts';

export type Coordinates = readonly [number, number, number];
const position = (p: Coordinates) => new T.Vector3(...p);
const TAU = Math.PI * 2;

export function heroSurface(stage: EffectStage, shape: T.BufferGeometry, kind: EffectShader,
  primary = stage.primary, secondary = stage.secondary, priority = 32) {
  const mesh = new T.Mesh(shape, effectMaterial(kind, primary, secondary));
  mesh.userData.vfxPriority = priority;
  stage.world.add(mesh);
  return mesh;
}

export function layer(mesh: T.Mesh<T.BufferGeometry,T.ShaderMaterial>, frame: EffectFrame, opacity: number, reveal?: number) {
  mesh.visible = opacity * frame.fade > .004;
  animateMaterial(mesh.material, frame.seconds, opacity * frame.fade, reveal);
}

export function sweptRibbon(stage: EffectStage, guides: readonly Coordinates[], width: number, bank: number) {
  const route = new T.CatmullRomCurve3(guides.map(position));
  return heroSurface(stage, sculptRibbon(route, width, bank), 'slash');
}

/** Merge one material's sculpted ribs into one draw. */
export function mergeVfxPieces(pieces: T.BufferGeometry[]) {
  const flat = pieces.map(piece => {
    if (!piece.index) return piece;
    const geometry = piece.toNonIndexed();
    piece.dispose();
    return geometry;
  });
  const shape = mergeGeometries(flat);
  flat.forEach(geometry => geometry.dispose());
  return shape;
}

export function chiseledMesh(stage: EffectStage, geometry: T.BufferGeometry, tint: T.Color) {
  const material = new T.MeshStandardMaterial({
    color: tint, emissive: tint, emissiveIntensity: .31, roughness: .33, metalness: .57,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.userData.vfxPriority = 30;
  stage.world.add(mesh);
  return mesh;
}

export function sparksAndFragments(stage: EffectStage, seed: number, count: number, origin: Coordinates, spread: Coordinates, rock = false) {
  const geometry = rock ? createDebrisChunkGeometry() : createShardGeometry();
  const material = new T.MeshStandardMaterial({
    color: stage.primary.clone().multiplyScalar(.48), emissive: stage.secondary, emissiveIntensity: .85,
    roughness: .39, metalness: .43, flatShading: true,
  });
  const shards = new T.InstancedMesh(geometry, material, count);
  shards.userData.vfxPriority = 23;
  shards.frustumCulled = false;
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stage.world.add(shards);
  const random = seededRandom(seed);
  const seeds = Array.from({ length: count }, () => ({
    a: random() * TAU, drift: random() * 1.2 + .35, lift: .55 + random(), z: random() * .8 + .14,
    delay: random() * .11, size: .13 + random() * .35, spin: 2 + random() * 9,
  }));
  const dummy = new T.Object3D();
  return (f: EffectFrame, age: number, strength: number) => {
    shards.visible = age > 0 && strength * f.fade > .006;
    if (!shards.visible) return;
    for (let j = 0; j < count; j++) {
      const s = seeds[j], t = Math.max(0, age - s.delay), speed = Math.sqrt(t) * s.drift;
      dummy.position.set(origin[0] + Math.cos(s.a) * speed * spread[0],
        origin[1] + Math.sin(s.a) * speed * spread[1] + t * s.lift - t * t * 2.25,
        origin[2] + t * s.z * spread[2]);
      dummy.rotation.set(s.a + t * s.spin, t * s.spin * 1.6, j + t * 6);
      dummy.scale.setScalar(t > 0 ? s.size * strength * f.fade * (1 - Math.min(1, t) * .73) : .0001);
      dummy.updateMatrix();
      shards.setMatrixAt(j, dummy.matrix);
    }
    material.emissiveIntensity = .24 + f.impact * .95 + strength * .28;
    shards.instanceMatrix.needsUpdate = true;
  };
}

export function rollingSmoke(stage: EffectStage, seed: number, count: number, warm: T.Color, cool: T.Color) {
  const material = smokeMaterial(warm, cool);
  const puffs = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, count);
  puffs.frustumCulled = false;
  puffs.userData.vfxPriority = 22;
  puffs.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stage.world.add(puffs);
  const random = seededRandom(seed);
  const seeds = Array.from({ length: count }, (_, i) => ({
    a: i / count * TAU + random() * .45, r: .65 + random() * 1.15,
    lift: .55 + random() * 1.09, spin: (random() - .5) * 2.8, size: .62 + random() * .88,
  }));
  const dummy = new T.Object3D();
  return (f: EffectFrame, age: number, strength: number, x: number, y: number, z: number, spread: number) => {
    puffs.visible = strength * f.fade > .006;
    if (!puffs.visible) return;
    for (let i = 0; i < count; i++) {
      const s = seeds[i], a = s.a + age * .8;
      const radius = (.24 + age * spread) * s.r;
      dummy.position.set(x + Math.cos(a)*radius, y + age * s.lift + Math.sin(a * 2) * .33,
        z + Math.sin(a) * radius * .57);
      dummy.rotation.set(.18 * Math.cos(a), .41 * Math.sin(a), s.a + age * s.spin);
      const size = s.size * (.42 + age * 1.51);
      dummy.scale.set(size * 1.21, size, 1);
      dummy.updateMatrix();
      puffs.setMatrixAt(i, dummy.matrix);
    }
    material.uniforms.uTime.value = f.seconds;
    material.uniforms.uCooling.value = f.cooling;
    material.uniforms.uStrength.value = strength * f.fade;
    puffs.instanceMatrix.needsUpdate = true;
  };
}
