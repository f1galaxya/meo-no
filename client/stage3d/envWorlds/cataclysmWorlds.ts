import * as THREE from 'three';
import { createSeededRandom } from '../scenicShaderLib.ts';
import {
  createEnvGroundDisc,
  createEnvParticles,
  createEnvResourceTracker,
  createEnvSkyDome,
  ENVIRONMENT_WORLD_CONFIG,
  generateRingAnchors,
  mergeBufferGeometries,
  resolveWorldQuality,
  setInstancedMatrices,
  type EnvironmentWorld,
} from './envWorldCommon.ts';

/**
 * Cửu Trọng Thiên Áp (`envHandLimit`) — Sculpted imperial white-jade columns with
 * stepped plinths & lotus capitals, rotating gilded celestial halos, golden pressure
 * shafts beaming down from sunlit clouds, and heavy gold dust.
 */
export function createHeavenPressureWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-heaven-pressure';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envHandLimit;

  const sky = createEnvSkyDome(tracker, {
    mode: 5,
    zenith: [0.028, 0.015, 0.006],
    mid: [0.095, 0.055, 0.02],
    horizon: [0.235, 0.145, 0.052],
    accent: [1.55, 0.92, 0.2],
    accentHot: [2.4, 2.08, 1.35],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 5,
    baseLow: [0.032, 0.018, 0.008],
    baseHigh: [0.105, 0.068, 0.026],
    glow: [1.85, 1.35, 0.35],
  });
  group.add(ground.mesh, sky.mesh);

  const anchors = generateRingAnchors(12, 11.5, 22.0, 9101);
  const plinthA = new THREE.CylinderGeometry(1.05, 1.18, 0.55, 8);
  plinthA.translate(0, 0.28, 0);
  const plinthB = new THREE.CylinderGeometry(0.84, 0.98, 0.45, 8);
  plinthB.translate(0, 0.72, 0);
  const shaft = new THREE.CylinderGeometry(0.52, 0.7, 11.6, 12);
  shaft.translate(0, 6.7, 0);
  const lotusCap = new THREE.CylinderGeometry(1.12, 0.54, 0.92, 10);
  lotusCap.translate(0, 12.85, 0);
  const crownRing = new THREE.CylinderGeometry(1.24, 1.14, 0.32, 10);
  crownRing.translate(0, 13.45, 0);

  const colGeo = tracker.trackGeo(
    mergeBufferGeometries([plinthA, plinthB, shaft, lotusCap, crownRing]),
  );
  const colMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeadcc0,
      roughness: 0.38,
      metalness: 0.22,
      emissive: 0x78350f,
      emissiveIntensity: 0.28,
    }),
  );
  const columns = new THREE.InstancedMesh(colGeo, colMat, anchors.length);
  columns.name = 'env-heaven-pillars';
  setInstancedMatrices(columns, anchors, (d, a) => {
    d.position.set(a.x, -0.35, a.z);
    d.rotation.y = a.angle;
    d.scale.set(a.scale, a.scale, a.scale);
  });

  // Glowing golden celestial halo rings encircling the upper columns
  const haloGeo = tracker.trackGeo(new THREE.TorusGeometry(1.18, 0.075, 8, 32));
  haloGeo.rotateX(Math.PI / 2);
  const haloMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      metalness: 0.55,
      roughness: 0.22,
    }),
  );
  const halos = new THREE.InstancedMesh(haloGeo, haloMat, anchors.length);
  halos.name = 'env-heaven-halos';
  const haloDummy = new THREE.Object3D();
  const updateHalos = (t: number) => {
    anchors.forEach((a, idx) => {
      const bob = Math.sin(t * 1.15 + idx * 0.7) * 0.22;
      haloDummy.position.set(a.x, (7.6 + (idx % 3) * 1.1) * a.scale + bob, a.z);
      haloDummy.rotation.set(Math.sin(t * 0.6 + idx) * 0.08, t * 0.35 + a.angle, 0.08);
      haloDummy.scale.setScalar(a.scale);
      haloDummy.updateMatrix();
      halos.setMatrixAt(idx, haloDummy.matrix);
    });
    halos.instanceMatrix.needsUpdate = true;
  };
  updateHalos(0);

  // Translucent imperial golden light shafts descending from heaven
  const beamGroup = new THREE.Group();
  beamGroup.name = 'env-heaven-beams';
  const beamGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.52, 1.35, 20, 12, 1, true));
  const beamMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfcd34d,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  anchors.slice(0, 7).forEach((a) => {
    const shaftBeam = new THREE.Mesh(beamGeo, beamMat);
    shaftBeam.position.set(a.x * 0.78, 9.2, a.z * 0.78);
    beamGroup.add(shaftBeam);
  });

  const goldMotes = createEnvParticles(tracker, {
    name: 'env-heaven-motes',
    counts: { high: 440, medium: 260, low: 110 },
    style: 'heavenGlyph',
    colorA: [2.35, 1.85, 0.72],
    colorB: [2.45, 2.25, 1.4],
    size: 12.0,
    seed: 9109,
  });

  group.add(columns, halos, beamGroup, goldMotes.points);

  return {
    envType: 'envHandLimit',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      beamMat.opacity = 0.1 + Math.sin(t * 1.1) * 0.03;
      if (!reducedMotion) {
        updateHalos(t);
      }
      goldMotes.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * Huyết Lệ Đoạn Nhai (`envDiscardTax`) — Giant crimson Blood Moon above, sculpted
 * multi-tiered fractured canyon crags framing left & right flanks, gnarled forked
 * crimson peach trees, and rising embers.
 */
export function createBloodCliffWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-blood-cliff';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envDiscardTax;

  const sky = createEnvSkyDome(tracker, {
    mode: 7,
    zenith: [0.026, 0.004, 0.01],
    mid: [0.095, 0.012, 0.022],
    horizon: [0.225, 0.032, 0.042],
    accent: [1.35, 0.14, 0.22],
    accentHot: [2.45, 0.85, 0.72],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 7,
    baseLow: [0.028, 0.005, 0.01],
    baseHigh: [0.095, 0.018, 0.025],
    glow: [1.85, 0.28, 0.35],
  });
  group.add(ground.mesh, sky.mesh);

  const rand = createSeededRandom(9201);
  // Sculpted multi-tiered jagged canyon crags leaving the center Blood Moon horizon open
  const cliffAnchors = generateRingAnchors(18, 12.5, 27.0, 9202).filter(
    (a) => !(a.z < -7 && Math.abs(a.x) < 6.5),
  );
  const mainPinnacle = new THREE.CylinderGeometry(0.45, 1.95, 8.8, 6);
  mainPinnacle.translate(0, 4.3, 0);
  const shoulderCragA = new THREE.CylinderGeometry(0.32, 1.45, 5.8, 5);
  shoulderCragA.translate(0, 2.8, 0);
  shoulderCragA.rotateZ(-0.18);
  shoulderCragA.translate(1.45, 0, 0.45);
  const shoulderCragB = new THREE.CylinderGeometry(0.28, 1.28, 4.6, 5);
  shoulderCragB.translate(0, 2.2, 0);
  shoulderCragB.rotateZ(0.22);
  shoulderCragB.translate(-1.25, 0, -0.35);

  const cliffGeo = tracker.trackGeo(
    mergeBufferGeometries([mainPinnacle, shoulderCragA, shoulderCragB]),
  );
  const cliffMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e0b0f,
      roughness: 0.88,
      emissive: 0x450a0a,
      emissiveIntensity: 0.38,
    }),
  );
  const cliffs = new THREE.InstancedMesh(cliffGeo, cliffMat, cliffAnchors.length);
  cliffs.name = 'env-blood-cliffs';
  setInstancedMatrices(cliffs, cliffAnchors, (d, a) => {
    d.position.set(a.x, -0.4, a.z);
    d.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    d.scale.set(a.scale * (0.9 + rand() * 0.45), a.scale * (0.75 + rand() * 0.78), a.scale);
  });

  // Gnarled forked cliff peach trees silhouetted at medium radius
  const treeAnchors = generateRingAnchors(8, 10.2, 16.5, 9205);
  const trunkBase = new THREE.CylinderGeometry(0.16, 0.32, 2.3, 6);
  trunkBase.translate(0, 1.15, 0);
  const limbL = new THREE.CylinderGeometry(0.08, 0.15, 1.8, 6);
  limbL.translate(0, 0.85, 0);
  limbL.rotateZ(0.55);
  limbL.translate(-0.08, 2.05, 0.12);
  const limbR = new THREE.CylinderGeometry(0.07, 0.14, 1.65, 6);
  limbR.translate(0, 0.8, 0);
  limbR.rotateZ(-0.48);
  limbR.translate(0.08, 1.95, -0.1);
  const trunkGeo = tracker.trackGeo(mergeBufferGeometries([trunkBase, limbL, limbR]));
  const trunkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18090c, roughness: 0.9 }),
  );
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeAnchors.length);
  setInstancedMatrices(trunks, treeAnchors, (d, a) => {
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(0, rand() * Math.PI * 2, (a.x > 0 ? -1 : 1) * 0.16);
    d.scale.setScalar(a.scale);
  });

  // Multi-cluster layered crimson blossom canopy matching the forked limbs
  const capTop = new THREE.IcosahedronGeometry(1.12, 1);
  capTop.scale(1.35, 0.58, 1.25);
  capTop.translate(0, 3.65, 0);
  const capLeft = new THREE.IcosahedronGeometry(0.95, 1);
  capLeft.scale(1.3, 0.55, 1.2);
  capLeft.translate(-1.05, 3.3, 0.25);
  const capRight = new THREE.IcosahedronGeometry(0.88, 1);
  capRight.scale(1.25, 0.52, 1.15);
  capRight.translate(0.95, 3.18, -0.2);

  const canopyGeo = tracker.trackGeo(mergeBufferGeometries([capTop, capLeft, capRight]));
  const canopyMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.92,
      roughness: 0.58,
    }),
  );
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeAnchors.length);
  canopies.name = 'env-blood-trees';
  setInstancedMatrices(canopies, treeAnchors, (d, a) => {
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(0, rand() * Math.PI, (a.x > 0 ? -1 : 1) * 0.14);
    d.scale.setScalar(a.scale);
  });

  const embers = createEnvParticles(tracker, {
    name: 'env-blood-embers',
    counts: { high: 480, medium: 280, low: 120 },
    style: 'crimsonLeaf',
    colorA: [2.35, 0.38, 0.38],
    colorB: [2.45, 1.35, 0.48],
    size: 11.0,
    seed: 9209,
  });

  group.add(cliffs, trunks, canopies, embers.points);

  return {
    envType: 'envDiscardTax',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      embers.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * U Minh Thâm Ngục (`envEndlessDungeon`) — Fiery underworld magma rift, sculpted
 * stepped volcanic prison spires with glowing molten fissure collars, gently swaying
 * forged-iron hanging chains with ember shackles, and rising hellfire embers.
 */
export function createUnderworldAbyssWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-underworld-abyss';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envEndlessDungeon;

  const sky = createEnvSkyDome(tracker, {
    mode: 8,
    zenith: [0.018, 0.005, 0.003],
    mid: [0.068, 0.018, 0.008],
    horizon: [0.195, 0.065, 0.018],
    accent: [1.65, 0.48, 0.08],
    accentHot: [2.45, 1.45, 0.38],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 8,
    baseLow: [0.025, 0.01, 0.006],
    baseHigh: [0.065, 0.024, 0.012],
    glow: [2.35, 0.85, 0.14],
  });
  group.add(ground.mesh, sky.mesh);

  const rand = createSeededRandom(9301);
  const spikeAnchors = generateRingAnchors(14, 11.0, 24.0, 9302);
  const baseRock = new THREE.CylinderGeometry(1.1, 1.55, 1.4, 6);
  baseRock.translate(0, 0.7, 0);
  const spireShaft = new THREE.CylinderGeometry(0.18, 0.92, 6.2, 5);
  spireShaft.translate(0, 4.1, 0);
  const fangL = new THREE.ConeGeometry(0.44, 3.1, 4);
  fangL.translate(0, 1.5, 0);
  fangL.rotateZ(0.28);
  fangL.translate(-0.78, 1.1, 0.2);
  const fangR = new THREE.ConeGeometry(0.38, 2.7, 4);
  fangR.translate(0, 1.3, 0);
  fangR.rotateZ(-0.26);
  fangR.translate(0.75, 1.4, -0.2);

  const spikeGeo = tracker.trackGeo(mergeBufferGeometries([baseRock, spireShaft, fangL, fangR]));
  const spikeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1210,
      roughness: 0.72,
      metalness: 0.28,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.42,
    }),
  );
  const obelisks = new THREE.InstancedMesh(spikeGeo, spikeMat, spikeAnchors.length);
  obelisks.name = 'env-abyss-obelisks';

  const veinLower = new THREE.TorusGeometry(0.84, 0.075, 6, 10);
  veinLower.rotateX(Math.PI / 2);
  veinLower.translate(0, 2.2, 0);
  const veinUpper = new THREE.TorusGeometry(0.58, 0.065, 6, 10);
  veinUpper.rotateX(Math.PI / 2);
  veinUpper.translate(0, 4.4, 0);
  const veinGeo = tracker.trackGeo(mergeBufferGeometries([veinLower, veinUpper]));
  const veinMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xf97316,
      emissiveIntensity: 2.25,
      roughness: 0.2,
    }),
  );
  const magmaVeins = new THREE.InstancedMesh(veinGeo, veinMat, spikeAnchors.length);
  magmaVeins.name = 'env-abyss-magma-veins';

  const spireTransforms = spikeAnchors.map((a) => ({
    rotX: (rand() - 0.5) * 0.22,
    rotY: rand() * Math.PI,
    rotZ: (rand() - 0.5) * 0.22,
    scaleY: a.scale * (0.82 + rand() * 0.58),
  }));

  setInstancedMatrices(obelisks, spikeAnchors, (d, a, idx) => {
    const tr = spireTransforms[idx];
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(tr.rotX, tr.rotY, tr.rotZ);
    d.scale.set(a.scale, tr.scaleY, a.scale);
  });
  setInstancedMatrices(magmaVeins, spikeAnchors, (d, a, idx) => {
    const tr = spireTransforms[idx];
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(tr.rotX, tr.rotY, tr.rotZ);
    d.scale.set(a.scale, tr.scaleY, a.scale);
  });

  // Massive forged-iron hanging chains with swaying pendulum motion & glowing ember shackles
  const chainAnchors = generateRingAnchors(10, 9.8, 18.0, 9305);
  const linkGeo = tracker.trackGeo(new THREE.TorusGeometry(0.32, 0.095, 7, 14));
  const linkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.45,
      metalness: 0.82,
      emissive: 0x9a3412,
      emissiveIntensity: 0.28,
    }),
  );
  const linksPerChain = 12;
  const chains = new THREE.InstancedMesh(linkGeo, linkMat, chainAnchors.length * linksPerChain);
  chains.name = 'env-abyss-chains';

  const shackleGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.42, 0));
  shackleGeo.scale(1.0, 1.35, 1.0);
  const shackleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfed7aa,
      emissive: 0xf97316,
      emissiveIntensity: 1.95,
      roughness: 0.28,
    }),
  );
  const shackles = new THREE.InstancedMesh(shackleGeo, shackleMat, chainAnchors.length);

  const chainTilts = chainAnchors.map(() => ({
    baseX: (rand() - 0.5) * 0.1,
    baseZ: (rand() - 0.5) * 0.1,
    phase: rand() * Math.PI * 2,
  }));
  const dummy = new THREE.Object3D();
  const updateChains = (t: number) => {
    const ceilingY = 9.8;
    chainAnchors.forEach((a, cIdx) => {
      const ct = chainTilts[cIdx];
      const swayX = ct.baseX + Math.sin(t * 0.85 + ct.phase) * 0.065;
      const swayZ = ct.baseZ + Math.cos(t * 0.72 + ct.phase) * 0.055;
      for (let l = 0; l < linksPerChain; l += 1) {
        const y = 0.65 + l * 0.78;
        const drop = ceilingY - y;
        dummy.position.set(a.x + swayX * drop, y, a.z + swayZ * drop);
        dummy.rotation.set(swayZ, (l % 2 === 0 ? 0 : Math.PI / 2) + a.angle, -swayX);
        dummy.scale.setScalar(a.scale * 0.95);
        dummy.updateMatrix();
        chains.setMatrixAt(cIdx * linksPerChain + l, dummy.matrix);
      }
      const shackleDrop = ceilingY - 0.45;
      dummy.position.set(a.x + swayX * shackleDrop, 0.45, a.z + swayZ * shackleDrop);
      dummy.rotation.set(swayZ, a.angle + t * 0.3, -swayX);
      dummy.scale.setScalar(a.scale * 0.95);
      dummy.updateMatrix();
      shackles.setMatrixAt(cIdx, dummy.matrix);
    });
    chains.instanceMatrix.needsUpdate = true;
    shackles.instanceMatrix.needsUpdate = true;
  };
  updateChains(0);

  const embers = createEnvParticles(tracker, {
    name: 'env-abyss-embers',
    counts: { high: 580, medium: 330, low: 140 },
    style: 'hellCinder',
    colorA: [2.45, 0.82, 0.14],
    colorB: [2.5, 1.75, 0.45],
    size: 11.5,
    seed: 9309,
  });

  group.add(obelisks, magmaVeins, chains, shackles, embers.points);

  return {
    envType: 'envEndlessDungeon',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      if (!reducedMotion) {
        updateChains(t);
        veinMat.emissiveIntensity = 1.9 + Math.sin(t * 2.6) * 0.45;
      }
      embers.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}
