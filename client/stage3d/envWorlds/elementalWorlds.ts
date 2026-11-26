import * as THREE from 'three';
import { createSeededRandom } from '../scenicShaderLib.ts';
import {
  createEnvGroundDisc,
  createEnvParticles,
  createEnvResourceTracker,
  createEnvSkyDome,
  createFresnelCrystalMaterial,
  ENVIRONMENT_WORLD_CONFIG,
  generateRingAnchors,
  mergeBufferGeometries,
  resolveWorldQuality,
  setInstancedMatrices,
  type EnvironmentWorld,
} from './envWorldCommon.ts';

function createZigzagBoltGeometry(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  rand: () => number,
  segments = 7,
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [p1.clone()];
  const dir = p2.clone().sub(p1);
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(dir, up);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();

  for (let s = 1; s < segments; s += 1) {
    const t = s / segments;
    const envelope = Math.sin(t * Math.PI);
    const base = p1.clone().lerp(p2, t);
    base.addScaledVector(side, (rand() - 0.5) * 1.15 * envelope);
    base.y += (rand() - 0.5) * 0.95 * envelope;
    pts.push(base);
  }
  pts.push(p2.clone());

  const parts: THREE.BufferGeometry[] = [];
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (let s = 0; s < pts.length - 1; s += 1) {
    const a = pts[s];
    const b = pts[s + 1];
    const segVec = b.clone().sub(a);
    const len = Math.max(0.05, segVec.length());
    const radius = s === 0 || s === pts.length - 2 ? 0.052 : 0.038;
    const cyl = new THREE.CylinderGeometry(radius, radius * 0.85, len, 5);
    const q = new THREE.Quaternion().setFromUnitVectors(yAxis, segVec.normalize());
    cyl.applyQuaternion(q);
    const mid = a.clone().lerp(b, 0.5);
    cyl.translate(mid.x, mid.y, mid.z);
    parts.push(cyl);
  }
  return mergeBufferGeometries(parts);
}

/**
 * Vạn Kiếp Lôi Trì (`envTripleDraw`) — Sculpted obsidian thunder monoliths with
 * stepped hexagonal plinths, hovering fractured capstones, double glowing rune
 * collars, high 7-segment 3D lightning bolts, and slanted storm rain.
 */
export function createThunderPoolWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-thunder-pool';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envTripleDraw;

  const sky = createEnvSkyDome(tracker, {
    mode: 0,
    zenith: [0.012, 0.005, 0.03],
    mid: [0.048, 0.018, 0.092],
    horizon: [0.135, 0.062, 0.235],
    accent: [0.78, 0.34, 1.45],
    accentHot: [2.05, 1.75, 2.55],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 0,
    baseLow: [0.014, 0.007, 0.036],
    baseHigh: [0.045, 0.022, 0.095],
    glow: [0.85, 0.45, 1.45],
  });
  group.add(ground.mesh, sky.mesh);

  const anchors = generateRingAnchors(16, 13.0, 24.5, 3101);
  const rand = createSeededRandom(3102);

  const plinthPart = new THREE.CylinderGeometry(1.05, 1.25, 0.7, 6);
  plinthPart.translate(0, 0.35, 0);
  const shaftPart = new THREE.CylinderGeometry(0.42, 0.82, 5.6, 6);
  shaftPart.translate(0, 3.4, 0);
  const capPart = new THREE.OctahedronGeometry(0.58, 0);
  capPart.scale(1.0, 1.5, 1.0);
  capPart.translate(0, 6.75, 0);

  const pillarGeo = tracker.trackGeo(mergeBufferGeometries([plinthPart, shaftPart, capPart]));
  const pillarMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a132c,
      roughness: 0.72,
      metalness: 0.28,
      emissive: 0x2e1065,
      emissiveIntensity: 0.36,
    }),
  );
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, anchors.length);
  pillars.name = 'env-thunder-pillars';

  const pillarTransforms = anchors.map((a) => ({
    rotX: (rand() - 0.5) * 0.16,
    rotY: a.angle,
    rotZ: (rand() - 0.5) * 0.16,
    scaleY: a.scale * (0.88 + rand() * 0.48),
  }));

  setInstancedMatrices(pillars, anchors, (d, a, idx) => {
    const tr = pillarTransforms[idx];
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(tr.rotX, tr.rotY, tr.rotZ);
    d.scale.set(a.scale, tr.scaleY, a.scale);
  });

  const lowerCollar = new THREE.TorusGeometry(0.78, 0.068, 8, 24);
  lowerCollar.rotateX(Math.PI / 2);
  lowerCollar.translate(0, 1.85, 0);
  const upperCollar = new THREE.TorusGeometry(0.62, 0.058, 8, 24);
  upperCollar.rotateX(Math.PI / 2);
  upperCollar.translate(0, 4.25, 0);
  const runeGeo = tracker.trackGeo(mergeBufferGeometries([lowerCollar, upperCollar]));
  const runeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: 0xa855f7,
      emissiveIntensity: 2.15,
      roughness: 0.2,
    }),
  );
  const runes = new THREE.InstancedMesh(runeGeo, runeMat, anchors.length);
  runes.name = 'env-thunder-runes';
  setInstancedMatrices(runes, anchors, (d, a, idx) => {
    const tr = pillarTransforms[idx];
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set(tr.rotX, tr.rotY, tr.rotZ);
    d.scale.set(a.scale, tr.scaleY, a.scale);
  });

  // High 7-segment jagged 3D lightning bolts between outer pillars (never crossing foreground)
  const arcMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf3e8ff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const arcGroup = new THREE.Group();
  arcGroup.name = 'env-thunder-arcs';
  for (let i = 0; i < anchors.length; i += 1) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    const yA = 4.6 + pillarTransforms[i].scaleY * 1.45;
    const yB = 4.6 + pillarTransforms[(i + 1) % anchors.length].scaleY * 1.45;
    const p1 = new THREE.Vector3(a.x, yA, a.z);
    const p2 = new THREE.Vector3(b.x, yB, b.z);
    const dist = p1.distanceTo(p2);
    const mid = p1.clone().lerp(p2, 0.5);
    if (dist > 15.0 || Math.hypot(mid.x, mid.z) < 11.5) continue;
    const boltGeo = tracker.trackGeo(createZigzagBoltGeometry(p1, p2, rand, 7));
    const bolt = new THREE.Mesh(boltGeo, arcMat);
    arcGroup.add(bolt);
  }

  const rain = createEnvParticles(tracker, {
    name: 'env-thunder-rain',
    counts: { high: 680, medium: 380, low: 160 },
    style: 'rainStreak',
    colorA: [1.45, 1.15, 2.4],
    colorB: [2.2, 2.15, 2.55],
    size: 13.5,
    seed: 3109,
  });

  group.add(pillars, runes, arcGroup, rain.points);

  return {
    envType: 'envTripleDraw',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;

      const flash = reducedMotion
        ? 0.5
        : Math.pow(Math.max(0, Math.sin(t * 7.2) * Math.cos(t * 4.3)), 4);
      arcMat.opacity = 0.28 + flash * 0.72;
      runeMat.emissiveIntensity = 1.55 + flash * 1.45;
      rain.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * Hải Để Huyền Cảnh (`envBottomDraw`) — Sunlit fBM oceanic caustics, sculpted
 * multi-branch staghorn coral reefs, swaying kelp forest, runic Dragon-Palace arches
 * with pearl lanterns, god-rays, and rising bubbles.
 */
export function createAbyssalSeaWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-abyssal-sea';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envBottomDraw;

  const sky = createEnvSkyDome(tracker, {
    mode: 1,
    zenith: [0.004, 0.032, 0.062],
    mid: [0.012, 0.082, 0.128],
    horizon: [0.035, 0.165, 0.215],
    accent: [0.22, 1.35, 1.55],
    accentHot: [1.15, 2.25, 2.35],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 1,
    baseLow: [0.008, 0.032, 0.052],
    baseHigh: [0.025, 0.095, 0.125],
    glow: [0.35, 1.55, 1.75],
  });
  group.add(ground.mesh, sky.mesh);

  // Sculpted multi-branch staghorn coral clusters
  const coralAnchors = generateRingAnchors(36, 9.2, 23.0, 4201);
  const rand = createSeededRandom(4202);
  const coralParts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.14, 0.34, 2.2, 7);
  mainTrunk.translate(0, 1.1, 0);
  coralParts.push(mainTrunk);
  const mainTip = new THREE.DodecahedronGeometry(0.2, 0);
  mainTip.translate(0, 2.25, 0);
  coralParts.push(mainTip);

  const branchSpecs = [
    { az: 0.4, tilt: 0.56, y: 1.05, len: 1.35 },
    { az: 2.1, tilt: 0.62, y: 1.35, len: 1.2 },
    { az: 3.9, tilt: 0.52, y: 0.9, len: 1.4 },
    { az: 5.2, tilt: 0.65, y: 1.55, len: 1.05 },
  ];
  for (const br of branchSpecs) {
    const bGeo = new THREE.CylinderGeometry(0.08, 0.15, br.len, 6);
    bGeo.translate(0, br.len * 0.5, 0);
    bGeo.rotateZ(br.tilt);
    bGeo.rotateY(br.az);
    bGeo.translate(0, br.y, 0);
    coralParts.push(bGeo);

    const tipOffset = new THREE.Vector3(0, br.len, 0)
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), br.tilt)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), br.az);
    const tip = new THREE.DodecahedronGeometry(0.14, 0);
    tip.translate(tipOffset.x, br.y + tipOffset.y, tipOffset.z);
    coralParts.push(tip);
  }
  const coralGeo = tracker.trackGeo(mergeBufferGeometries(coralParts));
  const coralMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.44,
      emissive: 0x0f766e,
      emissiveIntensity: 0.58,
    }),
  );
  const corals = new THREE.InstancedMesh(coralGeo, coralMat, coralAnchors.length);
  corals.name = 'env-coral-spires';
  const color = new THREE.Color();
  const palette = [0x14b8a6, 0x22d3ee, 0xf472b6, 0x38bdf8, 0xfb7185, 0x2dd4bf];
  setInstancedMatrices(corals, coralAnchors, (d, a, idx) => {
    d.position.set(a.x, -0.35, a.z);
    d.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    d.scale.set(a.scale * 0.9, a.scale * (0.8 + rand() * 0.72), a.scale * 0.9);
    color.setHex(palette[idx % palette.length]);
    corals.setColorAt(idx, color);
  });
  if (corals.instanceColor) corals.instanceColor.needsUpdate = true;

  // Swaying underwater kelp forest ribbons
  const kelpAnchors = generateRingAnchors(30, 9.5, 22.5, 4215);
  const kelpGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.38, 4.4, 1, 7));
  const kelpPos = kelpGeo.getAttribute('position');
  for (let i = 0; i < kelpPos.count; i += 1) {
    const y = kelpPos.getY(i) + 2.2;
    kelpPos.setY(i, y);
    const taper = 1.0 - (y / 4.4) * 0.72;
    kelpPos.setX(i, kelpPos.getX(i) * taper + Math.sin(y * 1.45) * 0.22);
    kelpPos.setZ(i, Math.cos(y * 1.15) * 0.14);
  }
  kelpGeo.computeVertexNormals();
  const kelpMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x065f46,
      emissiveIntensity: 0.48,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
  );
  const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, kelpAnchors.length);
  kelp.name = 'env-kelp-fronds';
  const kelpPhases = kelpAnchors.map(() => rand() * Math.PI * 2);
  const kelpDummy = new THREE.Object3D();
  const updateKelp = (t: number) => {
    kelpAnchors.forEach((a, idx) => {
      const sway = Math.sin(t * 1.25 + kelpPhases[idx]) * 0.14;
      kelpDummy.position.set(a.x, -0.35, a.z);
      kelpDummy.rotation.set(sway * 0.6, a.angle + 0.4, sway);
      kelpDummy.scale.set(a.scale, a.scale * (0.85 + (idx % 3) * 0.22), a.scale);
      kelpDummy.updateMatrix();
      kelp.setMatrixAt(idx, kelpDummy.matrix);
    });
    kelp.instanceMatrix.needsUpdate = true;
  };
  updateKelp(0);

  // Sunken Dragon-Palace arches with plinths, glowing runic trims, and pearl lanterns
  const arches = new THREE.Group();
  arches.name = 'env-sea-arches';
  const archMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x164e63,
      roughness: 0.68,
      emissive: 0x0e7490,
      emissiveIntensity: 0.4,
    }),
  );
  const runeTrimMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.9,
      roughness: 0.22,
    }),
  );
  const pearlMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xcffafe,
    }),
  );
  const spanGeo = tracker.trackGeo(new THREE.TorusGeometry(2.6, 0.34, 8, 24, Math.PI));
  const trimGeo = tracker.trackGeo(new THREE.TorusGeometry(2.6, 0.11, 8, 24, Math.PI));
  const lintelGeo = tracker.trackGeo(new THREE.BoxGeometry(6.0, 0.34, 0.56));
  const colGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.46, 3.6, 8));
  const plinthGeo = tracker.trackGeo(new THREE.BoxGeometry(1.15, 0.55, 1.15));
  const pearlGeo = tracker.trackGeo(new THREE.SphereGeometry(0.28, 12, 10));
  const cordGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6));

  for (const [ax, az, rotY] of [
    [0, -17.5, 0],
    [-13.5, -12.0, 0.55],
    [13.5, -12.0, -0.55],
  ] as const) {
    const unit = new THREE.Group();
    const topArch = new THREE.Mesh(spanGeo, archMat);
    topArch.position.y = 3.35;
    const runeTrim = new THREE.Mesh(trimGeo, runeTrimMat);
    runeTrim.position.set(0, 3.35, 0.24);
    const lintel = new THREE.Mesh(lintelGeo, archMat);
    lintel.position.y = 3.2;
    const leftCol = new THREE.Mesh(colGeo, archMat);
    leftCol.position.set(-2.6, 1.5, 0);
    const rightCol = new THREE.Mesh(colGeo, archMat);
    rightCol.position.set(2.6, 1.5, 0);
    const leftPlinth = new THREE.Mesh(plinthGeo, archMat);
    leftPlinth.position.set(-2.6, 0.25, 0);
    const rightPlinth = new THREE.Mesh(plinthGeo, archMat);
    rightPlinth.position.set(2.6, 0.25, 0);
    const cord = new THREE.Mesh(cordGeo, runeTrimMat);
    cord.position.set(0, 5.45, 0);
    const pearl = new THREE.Mesh(pearlGeo, pearlMat);
    pearl.position.set(0, 4.92, 0);
    unit.add(topArch, runeTrim, lintel, leftCol, rightCol, leftPlinth, rightPlinth, cord, pearl);
    unit.position.set(ax, -0.35, az);
    unit.rotation.y = rotY;
    arches.add(unit);
  }

  // Translucent sunlit god-rays descending through the water
  const raysGroup = new THREE.Group();
  raysGroup.name = 'env-god-rays';
  const rayGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.45, 2.2, 18, 12, 1, true));
  const rayMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 6; i += 1) {
    const beam = new THREE.Mesh(rayGeo, rayMat);
    beam.position.set(-12 + i * 4.8, 7.6, -11 - (i % 2) * 5.0);
    beam.rotation.z = -0.18;
    raysGroup.add(beam);
  }

  const bubbles = createEnvParticles(tracker, {
    name: 'env-sea-bubbles',
    counts: { high: 460, medium: 260, low: 110 },
    style: 'soapBubble',
    colorA: [0.55, 2.05, 2.35],
    colorB: [1.85, 2.4, 2.5],
    size: 11.5,
    seed: 4209,
  });

  group.add(corals, kelp, arches, raysGroup, bubbles.points);

  return {
    envType: 'envBottomDraw',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      rayMat.opacity = 0.09 + Math.sin(t * 0.9) * 0.035;
      if (!reducedMotion) {
        updateKelp(t);
      }
      bubbles.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * Hàn Băng Tuyệt Địa (`envFrozenSanctum`) — Pale ice eclipse, sculpted asymmetric
 * multi-crystal glacier clusters with Fresnel refraction shader, distant glacier
 * mountain silhouettes, and dense drifting snow.
 */
export function createFrozenSanctumWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-frozen-sanctum';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envFrozenSanctum;

  const sky = createEnvSkyDome(tracker, {
    mode: 4,
    zenith: [0.008, 0.02, 0.048],
    mid: [0.028, 0.062, 0.125],
    horizon: [0.095, 0.165, 0.265],
    accent: [0.45, 1.15, 1.75],
    accentHot: [1.75, 2.2, 2.55],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 4,
    baseLow: [0.024, 0.048, 0.088],
    baseHigh: [0.085, 0.145, 0.225],
    glow: [0.55, 1.65, 2.15],
  });
  group.add(ground.mesh, sky.mesh);

  // Sculpted asymmetric multi-crystal glacier clusters
  const spireAnchors = generateRingAnchors(24, 10.6, 24.5, 5301);
  const rand = createSeededRandom(5302);
  const mainCrystal = new THREE.CylinderGeometry(0.05, 0.68, 6.2, 6);
  mainCrystal.translate(0, 3.1, 0);
  const shardA = new THREE.CylinderGeometry(0.04, 0.42, 4.1, 5);
  shardA.translate(0, 2.0, 0);
  shardA.rotateZ(0.32);
  shardA.rotateY(0.5);
  shardA.translate(0.52, 0.05, 0.18);
  const shardB = new THREE.CylinderGeometry(0.04, 0.36, 3.4, 5);
  shardB.translate(0, 1.65, 0);
  shardB.rotateZ(-0.36);
  shardB.rotateY(-0.4);
  shardB.translate(-0.48, 0.05, -0.22);
  const snowBase = new THREE.CylinderGeometry(0.95, 1.48, 0.85, 7);
  snowBase.translate(0, 0.35, 0);

  const spireGeo = tracker.trackGeo(
    mergeBufferGeometries([mainCrystal, shardA, shardB, snowBase]),
  );
  const crystalShader = createFresnelCrystalMaterial(tracker, {
    coreColor: [0.18, 0.52, 0.82],
    rimColor: [1.55, 2.25, 2.55],
    opacity: 0.88,
  });
  const spires = new THREE.InstancedMesh(spireGeo, crystalShader.material, spireAnchors.length);
  spires.name = 'env-ice-spires';
  setInstancedMatrices(spires, spireAnchors, (d, a) => {
    d.position.set(a.x, -0.38, a.z);
    d.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    d.scale.set(a.scale * 0.92, a.scale * (0.78 + rand() * 0.72), a.scale * 0.92);
  });

  // Far outer ring of jagged glacier mountain ridges
  const mtnAnchors = generateRingAnchors(14, 29.0, 45.0, 5311);
  const peakA = new THREE.ConeGeometry(4.4, 14.0, 5);
  peakA.translate(0, 6.8, 0);
  const peakB = new THREE.ConeGeometry(3.2, 9.8, 5);
  peakB.translate(2.6, 4.7, 0.8);
  const mtnGeo = tracker.trackGeo(mergeBufferGeometries([peakA, peakB]));
  const mtnMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.65,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
    }),
  );
  const mountains = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnAnchors.length);
  mountains.name = 'env-ice-mountains';
  setInstancedMatrices(mountains, mtnAnchors, (d, a) => {
    d.position.set(a.x, -0.45, a.z);
    d.rotation.y = rand() * Math.PI * 2;
    d.scale.set(a.scale * (0.95 + rand() * 0.45), a.scale * (0.85 + rand() * 0.55), a.scale);
  });

  const snow = createEnvParticles(tracker, {
    name: 'env-ice-snow',
    counts: { high: 560, medium: 320, low: 140 },
    style: 'snowflake',
    colorA: [1.55, 2.1, 2.55],
    colorB: [2.25, 2.4, 2.55],
    size: 12.0,
    seed: 5309,
  });

  group.add(mountains, spires, snow.points);

  return {
    envType: 'envFrozenSanctum',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      crystalShader.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      snow.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}
