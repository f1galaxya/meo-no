import * as THREE from 'three';
import { createSeededRandom, GLSL_SCENIC_COMMON } from '../scenicShaderLib.ts';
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
 * Quan Tinh Đài (`envOpenTop`) — Deep celestial night sky, stone star-terrace with
 * carved balustrade rails & brass astrolabe rings, and a giant rotating 3D Armillary
 * Sphere adorned with glowing star-orb nodes and meridian spokes.
 */
export function createStargazingWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-stargazing';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envOpenTop;

  const sky = createEnvSkyDome(tracker, {
    mode: 2,
    zenith: [0.006, 0.01, 0.032],
    mid: [0.022, 0.034, 0.088],
    horizon: [0.075, 0.088, 0.175],
    accent: [1.18, 0.78, 0.25],
    accentHot: [2.25, 1.98, 1.35],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 2,
    baseLow: [0.012, 0.016, 0.04],
    baseHigh: [0.035, 0.044, 0.095],
    glow: [1.85, 1.35, 0.42],
  });
  group.add(ground.mesh, sky.mesh);

  // Giant gilded-brass Armillary Sphere with star-orb nodes & constellation spokes
  const armillary = new THREE.Group();
  armillary.name = 'env-armillary-rings';
  armillary.position.set(0, 3.2, -16.5);
  const brassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.78,
      roughness: 0.24,
      emissive: 0xd97706,
      emissiveIntensity: 0.48,
    }),
  );
  const starMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
    }),
  );

  const ringA = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(6.8, 0.11, 10, 64)),
    brassMat,
  );
  const nodeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, starMat);
    node.position.set(Math.cos(a) * 6.8, Math.sin(a) * 6.8, 0);
    ringA.add(node);
  }

  const ringB = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(5.6, 0.09, 10, 60)),
    brassMat,
  );
  ringB.rotation.set(0.62, 0.4, 0);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const node = new THREE.Mesh(nodeGeo, starMat);
    node.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0);
    ringB.add(node);
  }

  const ringC = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(4.4, 0.075, 10, 56)),
    brassMat,
  );
  ringC.rotation.set(-0.55, -0.3, 0.4);

  const spokeMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    }),
  );
  const spokeGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 10.6, 6));
  const spokeGroup = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.rotation.z = (i / 4) * Math.PI;
    spokeGroup.add(spoke);
  }

  const starCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.68, 1)),
    starMat,
  );
  const coreAura = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(1.18, 16, 12)),
    tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  armillary.add(ringA, ringB, ringC, spokeGroup, starCore, coreAura);

  // Sculpted stone parapet pillars + connecting balustrade rails
  const anchors = generateRingAnchors(14, 10.5, 20.0, 6101);
  const plinthPart = new THREE.BoxGeometry(0.92, 0.38, 0.92);
  plinthPart.translate(0, 0.19, 0);
  const colPart = new THREE.CylinderGeometry(0.26, 0.35, 2.35, 8);
  colPart.translate(0, 1.5, 0);
  const cradlePart = new THREE.CylinderGeometry(0.42, 0.28, 0.26, 8);
  cradlePart.translate(0, 2.75, 0);
  const stoneGeo = tracker.trackGeo(mergeBufferGeometries([plinthPart, colPart, cradlePart]));
  const stoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.76,
      metalness: 0.16,
    }),
  );
  const pillars = new THREE.InstancedMesh(stoneGeo, stoneMat, anchors.length);
  pillars.name = 'env-observatory-pillars';
  setInstancedMatrices(pillars, anchors, (d, a) => {
    d.position.set(a.x, -0.35, a.z);
    d.rotation.y = a.angle;
    d.scale.set(a.scale * 0.9, a.scale, a.scale * 0.9);
  });

  const railsGroup = new THREE.Group();
  railsGroup.name = 'env-observatory-rails';
  const unitRailGeo = tracker.trackGeo(new THREE.BoxGeometry(0.16, 0.16, 1.0));
  for (let i = 0; i < anchors.length; i += 1) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    const p1 = new THREE.Vector3(a.x, -0.35 + 1.85 * a.scale, a.z);
    const p2 = new THREE.Vector3(b.x, -0.35 + 1.85 * b.scale, b.z);
    const dist = p1.distanceTo(p2);
    if (dist > 8.5) continue;
    const mid = p1.clone().lerp(p2, 0.5);
    for (const hOffset of [0, -0.95]) {
      const rail = new THREE.Mesh(unitRailGeo, stoneMat);
      rail.position.set(mid.x, mid.y + hOffset, mid.z);
      rail.scale.set(1, 1, dist);
      rail.lookAt(p2.x, p2.y + hOffset, p2.z);
      railsGroup.add(rail);
    }
  }

  const orbGeo = tracker.trackGeo(new THREE.SphereGeometry(0.24, 10, 8));
  const orbs = new THREE.InstancedMesh(orbGeo, starMat, anchors.length);
  setInstancedMatrices(orbs, anchors, (d, a) => {
    d.position.set(a.x, -0.35 + 3.05 * a.scale, a.z);
    d.scale.setScalar(a.scale);
  });

  const stardust = createEnvParticles(tracker, {
    name: 'env-star-dust',
    counts: { high: 520, medium: 300, low: 130 },
    style: 'starCross',
    colorA: [2.25, 1.85, 0.75],
    colorB: [1.45, 1.9, 2.45],
    size: 11.5,
    seed: 6109,
  });

  group.add(armillary, pillars, railsGroup, orbs, stardust.points);

  return {
    envType: 'envOpenTop',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ringA.rotation.y = t * 0.14;
      ringB.rotation.z = t * 0.21;
      ringC.rotation.x = t * 0.26;
      spokeGroup.rotation.y = -t * 0.12;
      starCore.rotation.y = -t * 0.4;
      stardust.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * Tĩnh Tâm Cốc (`envSilentValley`) — Misty Guilin bell-dome karst peaks in two
 * receding parallax rings, mirror-still jade pond, sculpted 8-petal open lotus blossoms
 * with golden cores, drifting emerald valley mist ribbons, and falling pure petals.
 */
export function createSilentValleyWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-silent-valley';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envSilentValley;

  const sky = createEnvSkyDome(tracker, {
    mode: 3,
    zenith: [0.007, 0.022, 0.02],
    mid: [0.022, 0.062, 0.052],
    horizon: [0.072, 0.148, 0.122],
    accent: [0.28, 1.15, 0.82],
    accentHot: [1.75, 2.25, 1.95],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 3,
    baseLow: [0.008, 0.024, 0.02],
    baseHigh: [0.024, 0.068, 0.056],
    glow: [0.62, 1.55, 1.2],
  });
  group.add(ground.mesh, sky.mesh);

  // Authentic rounded Guilin karst bell-dome mountain clusters across 2 parallax rings
  const innerPeaks = generateRingAnchors(10, 22.0, 31.0, 7201);
  const outerPeaks = generateRingAnchors(10, 34.0, 46.0, 7203);
  const peakAnchors = [...innerPeaks, ...outerPeaks];
  const rand = createSeededRandom(7202);

  const bellProfile = [
    new THREE.Vector2(5.1, -0.4),
    new THREE.Vector2(4.6, 1.4),
    new THREE.Vector2(3.75, 3.6),
    new THREE.Vector2(3.1, 6.2),
    new THREE.Vector2(2.6, 8.6),
    new THREE.Vector2(2.05, 10.6),
    new THREE.Vector2(1.4, 11.75),
    new THREE.Vector2(0.7, 12.15),
    new THREE.Vector2(0.0, 12.25),
  ];
  const mainBell = new THREE.LatheGeometry(bellProfile, 16);
  const shoulderL = new THREE.LatheGeometry(bellProfile, 14);
  shoulderL.scale(0.68, 0.64, 0.68);
  shoulderL.translate(-3.1, -0.2, 0.9);
  const shoulderR = new THREE.LatheGeometry(bellProfile, 14);
  shoulderR.scale(0.58, 0.52, 0.58);
  shoulderR.translate(3.0, -0.2, -0.8);

  const peakGeo = tracker.trackGeo(mergeBufferGeometries([mainBell, shoulderL, shoulderR]));
  const peakMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13382e,
      roughness: 0.9,
      emissive: 0x064e3b,
      emissiveIntensity: 0.28,
    }),
  );
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakAnchors.length);
  peaks.name = 'env-valley-peaks';
  setInstancedMatrices(peaks, peakAnchors, (d, a, idx) => {
    const isOuter = idx >= innerPeaks.length;
    const heightMul = isOuter ? 1.05 + rand() * 0.55 : 0.75 + rand() * 0.52;
    d.position.set(a.x, -0.45, a.z);
    d.rotation.y = rand() * Math.PI * 2;
    d.scale.set(
      a.scale * (isOuter ? 1.15 : 0.92),
      a.scale * heightMul,
      a.scale * (isOuter ? 1.15 : 0.92),
    );
  });

  // Floating notched jade lotus pads + 8-petal open lotus crowns + golden stamen cores
  const lotusAnchors = generateRingAnchors(24, 7.6, 17.5, 7205);
  const padGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.68, 0.68, 0.04, 14, 1, false, 0.25, Math.PI * 1.85),
  );
  const padMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x065f46,
      roughness: 0.62,
      emissive: 0x047857,
      emissiveIntensity: 0.26,
    }),
  );
  const pads = new THREE.InstancedMesh(padGeo, padMat, lotusAnchors.length);
  pads.name = 'env-lotus-valley';
  const lotusRotY = lotusAnchors.map(() => rand() * Math.PI * 2);
  setInstancedMatrices(pads, lotusAnchors, (d, a, idx) => {
    d.position.set(a.x, -0.31, a.z);
    d.rotation.y = lotusRotY[idx];
    d.scale.setScalar(a.scale * 0.88);
  });

  const petalParts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 8; p += 1) {
    const ang = (p / 8) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.145, 7, 5);
    petal.scale(0.68, 1.38, 0.34);
    petal.rotateX(0.62);
    petal.translate(0, 0.08, 0.16);
    petal.rotateY(ang);
    petalParts.push(petal);
  }
  const bloomGeo = tracker.trackGeo(mergeBufferGeometries(petalParts));
  const bloomMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfdf2f8,
      emissive: 0x6ee7b7,
      emissiveIntensity: 1.05,
      roughness: 0.28,
    }),
  );
  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, lotusAnchors.length);
  setInstancedMatrices(blooms, lotusAnchors, (d, a, idx) => {
    d.position.set(a.x, -0.24, a.z);
    d.rotation.y = lotusRotY[idx];
    d.scale.setScalar(a.scale * 0.96);
  });

  const coreGeo = tracker.trackGeo(new THREE.SphereGeometry(0.095, 8, 6));
  const coreMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.85,
      roughness: 0.22,
    }),
  );
  const lotusCores = new THREE.InstancedMesh(coreGeo, coreMat, lotusAnchors.length);
  setInstancedMatrices(lotusCores, lotusAnchors, (d, a, idx) => {
    d.position.set(a.x, -0.18, a.z);
    d.rotation.y = lotusRotY[idx];
    d.scale.setScalar(a.scale * 0.95);
  });

  // Slowly drifting translucent emerald valley mist ribbons over the mirror pond
  const mistGroup = new THREE.Group();
  mistGroup.name = 'env-valley-mist';
  const mistUniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uApplyToneMap: { value: 0 },
  };
  const mistMat = tracker.trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: mistUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uApplyToneMap;
        varying vec2 vUv;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 c = vUv - vec2(0.5);
          float edge = smoothstep(0.5, 0.14, abs(c.x)) * smoothstep(0.5, 0.16, abs(c.y));
          float wisps = fbm(vec2(vUv.x * 4.5 + uTime * 0.04, vUv.y * 2.5));
          vec3 col = mix(vec3(0.16, 0.58, 0.45), vec3(0.62, 0.96, 0.84), wisps);
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, edge * (0.14 + wisps * 0.18));
        }
      `,
    }),
  );
  const mistGeo = tracker.trackGeo(new THREE.PlaneGeometry(16, 4.2));
  const mistData: Array<{ mesh: THREE.Mesh; baseX: number; phase: number }> = [];
  for (const [mx, my, mz, rotY, phase] of [
    [-9.5, 0.8, -16.0, 0.25, 0.0],
    [10.2, 1.25, -18.5, -0.3, 1.7],
    [0.0, 1.85, -23.5, 0.05, 3.1],
    [-14.5, 2.2, -13.0, 0.55, 4.4],
  ] as const) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    m.position.set(mx, my, mz);
    m.rotation.set(-Math.PI / 2 + 0.18, rotY, 0);
    mistGroup.add(m);
    mistData.push({ mesh: m, baseX: mx, phase });
  }

  const petals = createEnvParticles(tracker, {
    name: 'env-lotus-petals',
    counts: { high: 380, medium: 220, low: 100 },
    style: 'lotusPetal',
    colorA: [1.5, 2.25, 1.95],
    colorB: [2.25, 2.35, 2.3],
    size: 10.5,
    seed: 7209,
  });

  group.add(peaks, pads, blooms, lotusCores, mistGroup, petals.points);

  return {
    envType: 'envSilentValley',
    group,
    config,
    update(time, reducedMotion, quality, useComposer = true) {
      const tier = resolveWorldQuality(quality);
      const t = reducedMotion ? 0 : time;
      sky.uniforms.uTime.value = t;
      sky.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      ground.uniforms.uTime.value = t;
      ground.uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      mistUniforms.uTime.value = t;
      mistUniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      if (!reducedMotion) {
        for (const item of mistData) {
          item.mesh.position.x = item.baseX + Math.sin(t * 0.22 + item.phase) * 1.45;
        }
      }
      petals.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}

/**
 * Vô Tận Mê Trận (`envShuffleOnDraw`) — Swirling cosmic teal labyrinth with
 * a giant rotating Bagua formation on the floor, 3 counter-rotating neon rune rings,
 * sculpted bevel spirit steles with glowing cyan rune cores, and orbiting Qi motes.
 */
export function createBaguaLabyrinthWorld(): EnvironmentWorld {
  const group = new THREE.Group();
  group.name = 'env-world-bagua-labyrinth';
  const tracker = createEnvResourceTracker();
  const config = ENVIRONMENT_WORLD_CONFIG.envShuffleOnDraw;

  const sky = createEnvSkyDome(tracker, {
    mode: 6,
    zenith: [0.005, 0.018, 0.024],
    mid: [0.015, 0.056, 0.068],
    horizon: [0.048, 0.145, 0.158],
    accent: [0.22, 1.45, 1.35],
    accentHot: [1.25, 2.35, 2.2],
  });
  const ground = createEnvGroundDisc(tracker, {
    mode: 6,
    baseLow: [0.008, 0.022, 0.028],
    baseHigh: [0.018, 0.058, 0.068],
    glow: [0.38, 1.85, 1.72],
  });
  group.add(ground.mesh, sky.mesh);

  const anchors = generateRingAnchors(16, 9.8, 19.5, 8301);
  const bodyPart = new THREE.BoxGeometry(0.88, 2.8, 0.34);
  const topCap = new THREE.BoxGeometry(0.62, 0.35, 0.28);
  topCap.translate(0, 1.56, 0);
  const botCap = new THREE.BoxGeometry(0.62, 0.35, 0.28);
  botCap.translate(0, -1.56, 0);
  const monoGeo = tracker.trackGeo(mergeBufferGeometries([bodyPart, topCap, botCap]));
  const monoMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f2e32,
      roughness: 0.38,
      metalness: 0.4,
      emissive: 0x0d9488,
      emissiveIntensity: 0.55,
    }),
  );
  const monoliths = new THREE.InstancedMesh(monoGeo, monoMat, anchors.length);
  monoliths.name = 'env-bagua-monoliths';

  // Paired glowing cyan rune core strips inset cleanly into each floating monolith
  const coreGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28, 2.2, 0.42));
  const coreMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      emissive: 0x2dd4bf,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    }),
  );
  const monoCores = new THREE.InstancedMesh(coreGeo, coreMat, anchors.length);
  monoCores.name = 'env-bagua-cores';

  const baseHeights = anchors.map((a, idx) => 1.6 + (idx % 4) * 0.75 * a.scale);

  // Three counter-rotating teal Bagua rune rings (two horizontal + one tilted outer orbital)
  const ringsGroup = new THREE.Group();
  ringsGroup.name = 'env-bagua-rings';
  const ringMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
    }),
  );
  const innerRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(9.6, 0.08, 8, 64)),
    ringMat,
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.35;
  const outerRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(13.8, 0.09, 8, 64)),
    ringMat,
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 2.4;
  const tiltedOrbital = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(16.8, 0.085, 8, 72)),
    ringMat,
  );
  tiltedOrbital.rotation.set(Math.PI / 2 - 0.32, 0.18, 0);
  tiltedOrbital.position.y = 4.2;
  ringsGroup.add(innerRing, outerRing, tiltedOrbital);

  const qiMotes = createEnvParticles(tracker, {
    name: 'env-bagua-qi',
    counts: { high: 460, medium: 260, low: 120 },
    style: 'baguaDiamond',
    colorA: [0.45, 2.15, 1.95],
    colorB: [1.55, 2.45, 2.3],
    size: 11.5,
    seed: 8309,
  });

  group.add(monoliths, monoCores, ringsGroup, qiMotes.points);

  const dummy = new THREE.Object3D();
  const updateMonoliths = (t: number) => {
    anchors.forEach((a, idx) => {
      const bob = Math.sin(t * 1.4 + idx * 0.85) * 0.36;
      dummy.position.set(a.x, baseHeights[idx] + bob, a.z);
      dummy.rotation.set(0, a.angle + Math.PI / 2 + t * 0.12, 0);
      dummy.scale.setScalar(a.scale);
      dummy.updateMatrix();
      monoliths.setMatrixAt(idx, dummy.matrix);
      monoCores.setMatrixAt(idx, dummy.matrix);
    });
    monoliths.instanceMatrix.needsUpdate = true;
    monoCores.instanceMatrix.needsUpdate = true;
  };
  updateMonoliths(0);

  return {
    envType: 'envShuffleOnDraw',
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
        updateMonoliths(t);
        innerRing.rotation.z = t * 0.25;
        outerRing.rotation.z = -t * 0.16;
        tiltedOrbital.rotation.z = t * 0.14;
      }
      qiMotes.update(t, tier, useComposer);
    },
    dispose() {
      tracker.disposeAll(group);
    },
  };
}
