import * as THREE from 'three';
import {
  createForegroundBokehGroup,
  createScenicMoodUniforms,
  createSeededRandom,
  ENV_MOOD_OVERRIDES,
  GLSL_SCENIC_COMMON,
  resolveQualityTier,
  stepScenicMoodUniforms,
  type ScenicMoodState,
  type ScenicWorld,
} from '../scenicShaderLib.ts';

const CLOUDSEA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.022, 0.015, 0.048],
  skyMid: [0.095, 0.048, 0.088],
  skyEdge: [0.245, 0.122, 0.085],
  mistCool: [0.30, 0.22, 0.36],
  mistWarm: [1.14, 0.76, 0.48],
  accentDeep: [1.45, 0.64, 0.20],
  accentHot: [2.22, 1.65, 0.88],
  groundLow: [0.085, 0.062, 0.105],
  groundHigh: [0.345, 0.245, 0.205],
  particleA: [2.25, 1.65, 0.82],
  particleB: [2.35, 1.98, 1.38],
  bokehLow: [0.58, 0.32, 0.26],
  bokehHigh: [0.96, 0.72, 0.44],
  windMult: 0.85,
  starBoost: 0.65,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const CLOUD_BANK_COUNT = { high: 4800, medium: 2800, low: 1100 } as const;
const QI_MOTE_COUNT = 680;

function createCloudClusterGeometry(): THREE.BufferGeometry {
  // Soft volumetric-look 3-lobe puff with UV height for smooth feathered base blending
  const positions: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const specs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0, 0.14, 0, 1.05, 0.44],
    [-0.58, 0.04, 0.18, 0.78, 0.34],
    [0.56, 0.02, -0.16, 0.82, 0.36],
  ];
  for (const [ox, oy, oz, rx, ry] of specs) {
    const sph = new THREE.SphereGeometry(1, 10, 8);
    sph.scale(rx, ry, rx * 0.88);
    sph.translate(ox, oy, oz);
    const pos = sph.attributes.position;
    const idx = sph.index!;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      positions.push(pos.getX(i), y, pos.getZ(i));
      heights.push(Math.min(1, Math.max(0, (y + 0.32) / 0.85)));
    }
    for (let i = 0; i < idx.count; i += 1) {
      indices.push(vOff + idx.getX(i));
    }
    vOff += pos.count;
    sph.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Biển Mây Bồng Lai — Ethereal sunrise over an infinite sea of golden-lit 3D clouds
 * with feathered cloud-base blending (zero hard floor intersections), xianxia peaks,
 * crepuscular sun rays, and ascending golden qi motes.
 */
export function createGoldenCloudseaWorld(): ScenicWorld {
  const group = new THREE.Group();
  group.name = 'scenic-golden-cloudsea';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.add(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.add(m);
    return m;
  };

  const random = createSeededRandom(78421);
  const uniforms = createScenicMoodUniforms(CLOUDSEA_BASE_MOOD);
  let targetMood: ScenicMoodState = CLOUDSEA_BASE_MOOD;
  let lastTime: number | null = null;

  // 1. Sky Dome: Golden-peach dawn + Warm Amber Rising Sun + Crepuscular Rays + Xianxia Peaks
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uSkyZenith: uniforms.uSkyZenith,
        uSkyMid: uniforms.uSkyMid,
        uSkyEdge: uniforms.uSkyEdge,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uAccentHot: uniforms.uAccentHot,
        uStarBoost: uniforms.uStarBoost,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uSkyZenith;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyEdge;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform vec3 uAccentHot;
        uniform float uStarBoost;
        varying vec3 vDir;
        ${GLSL_SCENIC_COMMON}

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float az = atan(d.x, -d.z);

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.02, 0.22, h));
          col = mix(col, uSkyZenith, smoothstep(0.18, 0.58, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.7);

          vec2 starUv = vec2(az * 0.55, d.y) * 195.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.982, sh);
          col += vec3(1.1, 1.0, 0.9) * uStarBoost * star * smoothstep(0.20, 0.45, h);

          if (d.z < -0.15) {
            vec3 sunDir = normalize(vec3(0.0, 0.088, -1.0));
            vec3 right = vec3(1.0, 0.0, 0.0);
            vec3 up = normalize(cross(right, sunDir));
            float denom = max(0.25, dot(d, sunDir));
            vec2 sp = vec2(dot(d, right), dot(d, up)) / denom;
            float sr = length(sp);
            float sa = atan(sp.y, sp.x);

            float sunDisc = 1.0 - smoothstep(0.056, 0.064, sr);
            float corona = exp(-sr * 10.5);
            float broadGlow = exp(-sr * 2.8);
            float rays = 0.45 + 0.55 * sin(sa * 14.0 + uClock * 0.09) * cos(sa * 8.0 - uClock * 0.06);

            col += uAccentDeep * broadGlow * (0.45 + 0.48 * rays) * smoothstep(-0.08, 0.04, h);
            col += uAccentHot * corona * 0.62 * smoothstep(-0.08, 0.02, h);
            vec3 solarDisc = mix(uAccentDeep * 1.35, uAccentHot, smoothstep(0.062, 0.015, sr));
            col = mix(col, solarDisc, sunDisc * smoothstep(-0.06, -0.01, h));
          }

          float spires = (0.016 + 0.056 * pow(fbm(vec2(az * 4.6 + 3.2, 2.7)), 1.45)) * (1.0 - 0.55 * centerFocus);
          float spireMask = 1.0 - smoothstep(spires - 0.006, spires + 0.008, h);
          col = mix(col, uMistCool * 0.50 + uAccentDeep * 0.14, spireMask * 0.72 * smoothstep(-0.04, 0.005, h));

          float horizonBand = exp(-pow((h - 0.002) / 0.042, 2.0));
          col += mix(uMistCool, uMistWarm, 0.28 + 0.72 * broadFocus) * horizonBand * (0.34 + 0.48 * centerFocus);

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const sky = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(115, 48, 32)), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);

  // 2. Seamless Billowy Cloud Sea Underlayer
  const groundMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uGroundHigh: uniforms.uGroundHigh,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uEmberUnderGlow: uniforms.uEmberUnderGlow,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uGroundLow;
        uniform vec3 uGroundHigh;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform float uEmberUnderGlow;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 wp = vWorldPos.xz;
          float dist = length(wp);
          float camDist = length(vWorldPos - cameraPosition);

          float billows = fbm(wp * 0.22 + vec2(uClock * 0.025, -uClock * 0.014));
          float wisps = fbm(wp * 0.52 - vec2(uClock * 0.018, uClock * 0.022));
          float ridge = smoothstep(0.22, 0.78, billows * 0.65 + wisps * 0.35);
          vec3 col = mix(uGroundLow, uGroundHigh, ridge);

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.65, 0.9, wisps) * uEmberUnderGlow * 0.25 * smoothstep(3.2, 5.0, dist);
          }

          float sunSpill = exp(-pow(wp.x / (3.2 + dist * 0.18), 2.0)) * smoothstep(4.0, 22.0, -wp.y);
          col += uAccentDeep * sunSpill * 0.16 * (0.4 + 0.6 * ridge);

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.82, 0.24 * pow(align, 1.6) + 0.76 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 56.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const ground = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(145, 64)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.52;
  group.add(ground);

  // 3. Soft Feathered 3D Cloud Sea Banks (alpha fades cleanly into the cloud floor!)
  const cloudGeo = trackGeo(createCloudClusterGeometry());
  const cloudMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uWindMult: uniforms.uWindMult,
        uGroundLow: uniforms.uGroundLow,
        uGroundHigh: uniforms.uGroundHigh,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        uniform float uClock;
        uniform float uWindMult;
        varying float vHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vHeight = aHeight;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 0.22 * uWindMult + seed * 14.0) * 0.28;
          pos.y += cos(uClock * 0.35 + seed * 18.0) * 0.045;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uGroundLow;
        uniform vec3 uGroundHigh;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        varying float vHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float topRim = clamp(vNormal.y * 0.5 + 0.5, 0.0, 1.0);
          float backLit = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.35, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float edgeSoft = pow(clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0), 1.35);
          float baseFade = smoothstep(0.08, 0.52, vHeight);

          vec3 shadowCol = mix(uGroundLow, uMistCool * 0.52, 0.45);
          vec3 litCol = mix(uGroundHigh * 1.15, uMistWarm * 0.44, topRim * 0.55);
          vec3 col = mix(shadowCol, litCol, smoothstep(0.15, 0.92, vHeight * 0.65 + topRim * 0.35));
          col += uAccentDeep * backLit * 0.16;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.82, 0.24 * pow(align, 1.6) + 0.76 * pow(align, 4.0));
          float distFade = pow(smoothstep(14.0, 50.0, camDist), 1.18);
          col = mix(col, horizonMist, distFade);

          float alpha = baseFade * edgeSoft * (1.0 - 0.55 * distFade) * 0.82;
          if (alpha < 0.02) discard;

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const cloudBanks = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_BANK_COUNT.high);
  cloudBanks.name = 'cloudsea-3d-banks';
  cloudBanks.frustumCulled = false;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < CLOUD_BANK_COUNT.high; i += 1) {
    const t = random();
    const radius = Math.sqrt(3.8 * 3.8 + t * (58 * 58 - 3.8 * 3.8));
    const angle = random() * Math.PI * 2;
    const sc = (0.95 + random() * 1.15) * (1 + Math.max(0, (radius - 11) / 22));
    dummy.position.set(
      Math.cos(angle) * radius,
      -0.62 + random() * 0.28,
      Math.sin(angle) * radius,
    );
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.35, sc * (0.58 + random() * 0.38), sc * 1.05);
    dummy.updateMatrix();
    cloudBanks.setMatrixAt(i, dummy.matrix);
  }
  cloudBanks.instanceMatrix.needsUpdate = true;
  group.add(cloudBanks);

  // 4. Rising Golden Qi / Sunlight Motes
  const moteBase = new Float32Array(QI_MOTE_COUNT * 3);
  const motePos = new Float32Array(QI_MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(QI_MOTE_COUNT);
  for (let i = 0; i < QI_MOTE_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.4 + random() * 24.0;
    moteBase.set([Math.cos(a) * r, -0.2 + random() * 4.8, Math.sin(a) * r], i * 3);
    moteSeeds[i] = random();
  }
  motePos.set(moteBase);
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  const motePosAttr = new THREE.BufferAttribute(motePos, 3);
  motePosAttr.setUsage(THREE.DynamicDrawUsage);
  moteGeo.setAttribute('position', motePosAttr);
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uParticleA: uniforms.uParticleA,
        uParticleB: uniforms.uParticleB,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uClock;
        varying float vPulse;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          vPulse = 0.4 + 0.6 * sin(uClock * 1.4 + aSeed * 53.0);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((22.0 + aSeed * 13.0) / max(2.0, -mvPos.z), 2.0, 7.4);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uParticleA;
        uniform vec3 uParticleB;
        varying float vPulse;
        varying float vSeed;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float alpha = pow(1.0 - r, 2.4) * vPulse * 0.78;
          vec3 col = mix(uParticleA, uParticleB, step(0.65, vSeed));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'cloudsea-qi-motes';
  group.add(motes);

  const bokeh = createForegroundBokehGroup('cloudsea-foreground-bokeh', uniforms, trackGeo, trackMat);
  group.add(bokeh.group);

  return {
    id: 'golden-cloudsea',
    group,
    setEnvironment(envType) {
      targetMood = envType ? ENV_MOOD_OVERRIDES[envType] : CLOUDSEA_BASE_MOOD;
    },
    setBackdropVisible(visible) {
      sky.visible = visible;
      bokeh.group.visible = visible;
    },
    update(time, reducedMotion, quality, useComposer = false) {
      const clock = reducedMotion ? 0 : time;
      const dt = lastTime === null ? 0.016 : Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      stepScenicMoodUniforms(uniforms, targetMood, reducedMotion ? 1.0 : Math.min(1.0, dt * 3.0));

      uniforms.uClock.value = clock;
      uniforms.uApplyToneMap.value = useComposer ? 0.0 : 1.0;

      const tier = resolveQualityTier(quality);
      cloudBanks.count = CLOUD_BANK_COUNT[tier];
      motes.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (motes.visible) {
        for (let i = 0; i < QI_MOTE_COUNT; i += 1) {
          const o = i * 3;
          const seed = moteSeeds[i];
          const rise = (moteBase[o + 1] + clock * (0.18 + seed * 0.16)) % 4.8;
          motePos[o] = moteBase[o] + Math.sin(clock * 0.36 + seed * 15.0) * 0.38;
          motePos[o + 1] = rise - 0.2;
          motePos[o + 2] = moteBase[o + 2] + Math.cos(clock * 0.28 + seed * 11.0) * 0.35;
        }
        motePosAttr.needsUpdate = true;
      }

      if (bokeh.group.visible) {
        bokeh.update(clock);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.removeFromParent();
    },
  };
}
