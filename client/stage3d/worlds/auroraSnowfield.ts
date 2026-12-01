import * as THREE from 'three';
import {
  createForegroundBokehGroup,
  createScenicMoodUniforms,
  createSeededRandom,
  ENV_MOOD_OVERRIDES,
  GLSL_SCENIC_COMMON,
  isBehindScenicCamera,
  resolveQualityTier,
  stepScenicMoodUniforms,
  type ScenicMoodState,
  type ScenicWorld,
} from '../scenicShaderLib.ts';

const AURORA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.004, 0.008, 0.024],
  skyMid: [0.009, 0.022, 0.052],
  skyEdge: [0.022, 0.052, 0.102],
  mistCool: [0.08, 0.16, 0.32],
  mistWarm: [0.16, 0.34, 0.54],
  accentDeep: [0.12, 1.48, 0.90],
  accentHot: [1.35, 1.95, 2.15],
  groundLow: [0.014, 0.028, 0.064],
  groundHigh: [0.072, 0.118, 0.195],
  particleA: [1.55, 2.25, 2.48],
  particleB: [2.05, 2.28, 2.48],
  bokehLow: [0.18, 0.42, 0.68],
  bokehHigh: [0.56, 0.80, 0.94],
  windMult: 1.25,
  starBoost: 1.45,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const PINE_COUNT = { high: 220, medium: 140, low: 60 } as const;
const PINE_FOLIAGE_COUNT = { high: 11000, medium: 6000, low: 2600 } as const;
const CRYSTAL_COUNT = { high: 5200, medium: 3000, low: 1400 } as const;
const GLINT_COUNT = 2600;
const SNOW_COUNT = 720;

interface PineAnchor {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

function appendGeometry(
  geom: THREE.BufferGeometry,
  positions: number[],
  normals: number[],
  indices: number[],
  vOff: number,
  heights?: { list: number[]; maxH: number },
): number {
  geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const idx = geom.index;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    positions.push(pos.getX(i), y, pos.getZ(i));
    normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
    if (heights) heights.list.push(Math.min(1, Math.max(0, y / heights.maxH)));
  }
  if (idx) {
    for (let i = 0; i < idx.count; i += 1) indices.push(vOff + idx.getX(i));
  } else {
    for (let i = 0; i < pos.count; i += 1) indices.push(vOff + i);
  }
  const next = vOff + pos.count;
  geom.dispose();
  return next;
}

/** Gnarled spruce trunk + angled wooden limbs (foliage is rendered by shaggy instanced pine clusters). */
function createSpruceSkeletonGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const trunk = new THREE.CylinderGeometry(0.032, 0.115, 2.85, 7, 1);
  trunk.translate(0, 1.42, 0);
  vOff = appendGeometry(trunk, positions, normals, indices, vOff, { list: heights, maxH: 2.9 });

  const branchLevels = [0.85, 1.35, 1.85, 2.28];
  branchLevels.forEach((by, lvl) => {
    const rad = 0.72 - lvl * 0.14;
    for (let k = 0; k < 3; k += 1) {
      const a = lvl * 1.1 + (k * Math.PI * 2) / 3;
      const b = new THREE.CylinderGeometry(0.012, 0.032, rad, 5, 1);
      b.rotateZ(Math.PI * 0.42);
      b.rotateY(a);
      b.translate(Math.cos(a) * rad * 0.42, by, Math.sin(a) * rad * 0.42);
      vOff = appendGeometry(b, positions, normals, indices, vOff, { list: heights, maxH: 2.9 });
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

/** Multi-quad shaggy frosted spruce-needle & heavy snow bough micro-cluster. */
function createShaggyPineFoliageGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const localYs: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const tufts: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.0, 0.0, 0.0, 0.22, 0.0],
    [0.14, 0.04, 0.10, 0.18, 0.31],
    [-0.13, 0.02, 0.09, 0.19, 0.62],
    [0.03, -0.04, -0.13, 0.17, 0.89],
  ];
  for (const [bx, by, bz, halfS, seed] of tufts) {
    for (let plane = 0; plane < 2; plane += 1) {
      const a = plane * (Math.PI * 0.5) + seed * 2.1;
      const ca = Math.cos(a) * halfS;
      const sa = Math.sin(a) * halfS;
      positions.push(
        bx - ca, by - halfS * 0.65, bz - sa,
        bx + ca, by - halfS * 0.65, bz + sa,
        bx - ca, by + halfS * 0.65, bz - sa,
        bx + ca, by + halfS * 0.65, bz + sa,
      );
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      localYs.push(0, 0, 1, 1);
      budIds.push(seed, seed, seed, seed);
      indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
      vOff += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aTop', new THREE.Float32BufferAttribute(localYs, 1));
  geo.setAttribute('aBud', new THREE.Float32BufferAttribute(budIds, 1));
  geo.setIndex(indices);
  return geo;
}

/** Faceted glacial ice-crystal outcrop cluster (NOT bushy blue shrubs!). */
function createGlacialCrystalOutcropGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const crystals: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0.0, 0.0, 0.095, 0.42, 0.14, 0.08],
    [0.11, 0.04, 0.068, 0.28, -0.28, -0.22],
    [-0.10, 0.05, 0.072, 0.30, 0.24, 0.26],
    [0.02, -0.09, 0.055, 0.22, -0.32, 0.12],
  ];
  for (const [ox, oz, rad, h, rx, rz] of crystals) {
    const prism = new THREE.ConeGeometry(rad, h, 5, 1);
    prism.translate(0, h * 0.45, 0);
    prism.rotateX(rx);
    prism.rotateZ(rz);
    prism.translate(ox, 0, oz);
    vOff = appendGeometry(prism, positions, normals, indices, vOff, { list: heights, maxH: 0.46 });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

function snowDriftHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const fadeIn = Math.min(1, Math.max(0, (r - 3.7) / 6.5));
  const fadeOut = 1 - Math.min(1, Math.max(0, (r - 38) / 28));
  const drift =
    Math.sin(x * 0.22 + z * 0.14) * 0.24 +
    Math.cos(x * 0.13 - z * 0.24) * 0.18 +
    Math.sin(x * 0.48 + z * 0.38) * 0.07;
  return drift * fadeIn * fadeOut;
}

/**
 * Đỉnh Tuyết Cực Quang — 3 silk-fold Aurora Borealis curtains over alpine peaks,
 * wind-carved sastrugi snowdrifts, 220 organic shaggy snow-frosted spruce pines,
 * clustered translucent glacial ice-crystal outcrops, and 2,600 diamond ice glints.
 */
export function createAuroraSnowfieldWorld(): ScenicWorld {
  const group = new THREE.Group();
  group.name = 'scenic-aurora-snowfield';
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

  const random = createSeededRandom(31847);
  const uniforms = createScenicMoodUniforms(AURORA_BASE_MOOD);
  let targetMood: ScenicMoodState = AURORA_BASE_MOOD;
  let lastTime: number | null = null;
  let lastTier: ReturnType<typeof resolveQualityTier> | null = null;

  // 1. Sky Dome: Deep polar night + 3 Vivid Silk-Fold Aurora Curtains
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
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
          vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = clipPos.xyww;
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

        float auroraRibbon(float az, float h, float baseH, float topScale, float freq, float phase, float foldWarp) {
          float dh = h - baseH;
          float lowerCut = smoothstep(-0.006, 0.010, dh);
          float upwardFade = exp(-max(0.0, dh) / topScale);
          float fold = fbm(vec2(az * 5.2 + foldWarp, dh * 3.8 - uClock * 0.05));
          float fluted = pow(0.5 + 0.5 * sin(az * freq + phase + fold * 4.5), 2.3);
          return lowerCut * upwardFade * (0.24 + 0.76 * fluted);
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float az = atan(d.x, -d.z);

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.015, 0.16, h));
          col = mix(col, uSkyZenith, smoothstep(0.14, 0.54, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.6);

          vec2 starUv = vec2(az * 0.55, d.y) * 225.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.972, sh);
          float twinkle = 0.72 + 0.28 * sin(uClock * (1.7 + sh * 2.4) + sh * 43.0);
          col += vec3(1.0, 1.12, 1.28) * uStarBoost * star * twinkle * smoothstep(0.035, 0.18, h);

          if (h > 0.01) {
            float w1 = sin(az * 3.0 + uClock * 0.20) * 0.025 + fbm(vec2(az * 2.4 + uClock * 0.03, 1.2)) * 0.036;
            float w2 = cos(az * 4.3 - uClock * 0.15) * 0.022 + fbm(vec2(az * 3.5 - uClock * 0.025, 4.7)) * 0.038;
            float w3 = sin(az * 5.6 + uClock * 0.12 + 1.8) * 0.020;

            float c1 = auroraRibbon(az, h, 0.048 + w1, 0.046, 36.0, uClock * 0.42, 0.0);
            float c2 = auroraRibbon(az, h, 0.072 + w2, 0.056, 46.0, -uClock * 0.35, 2.4);
            float c3 = auroraRibbon(az, h, 0.098 + w3, 0.050, 26.0, uClock * 0.26, 5.1);

            float arcMask = smoothstep(-0.15, 0.55, forwardAlign);
            vec3 emeraldHem = uAccentDeep * 1.15;
            vec3 cyanMid = mix(uAccentDeep, uAccentHot * 0.76, 0.55);
            vec3 violetCrest = vec3(0.82, 0.22, 1.32);

            col += emeraldHem * c1 * arcMask * 1.12;
            col += cyanMid * c2 * arcMask * 0.86;
            col += violetCrest * c3 * smoothstep(0.075, 0.175, h) * arcMask * 0.76;
          }

          float alpine = (0.014 + 0.046 * pow(fbm(vec2(az * 4.4 + 2.1, 3.1)), 1.28)) * (1.0 - 0.50 * centerFocus);
          float alpineMask = 1.0 - smoothstep(alpine - 0.004, alpine + 0.006, h);
          col = mix(col, vec3(0.010, 0.022, 0.048), alpineMask * 0.92 * smoothstep(-0.04, 0.004, h));

          float band = exp(-pow((h - 0.001) / 0.024, 2.0));
          col += mix(uMistCool, uMistWarm, 0.22 + 0.78 * broadFocus) * band * (0.24 + 0.38 * centerFocus);

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const sky = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(115, 48, 32)), skyMat);
  sky.renderOrder = 100;
  sky.frustumCulled = false;
  group.add(sky);

  // 2. Sculpted Wind-Carved Sastrugi Snowfield Ground
  const groundGeo = trackGeo(new THREE.CircleGeometry(145, 76));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i += 1) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    gPos.setY(i, -0.18 + snowDriftHeight(gx, gz));
  }
  groundGeo.computeVertexNormals();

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
        varying vec3 vNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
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
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 wp = vWorldPos.xz;
          float dist = length(wp);
          float camDist = length(vWorldPos - cameraPosition);

          // Wind-carved sastrugi ripple highlights
          float sastrugi = fbm(vec2(wp.x * 0.9 + wp.y * 0.25, wp.y * 2.4));
          float crisp = vnoise(wp * 3.8);
          float slopeLit = clamp(dot(vNormal, normalize(vec3(0.1, 0.62, -1.0))) * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uGroundLow, uGroundHigh, clamp(slopeLit * 0.55 + sastrugi * 0.35 + crisp * 0.15, 0.0, 1.0));

          // Aurora green-cyan specular bounce across sculpted snow crests
          float auroraWave = 0.5 + 0.5 * sin(wp.x * 0.16 + uClock * 0.25);
          col += uAccentDeep * auroraWave * 0.055 * smoothstep(3.8, 22.0, dist) * pow(slopeLit, 1.6);

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.66, 0.9, crisp) * uEmberUnderGlow * 0.25 * smoothstep(3.1, 4.4, dist);
          }

          float warmSpill = exp(-max(0.0, dist - 2.65) * 0.62);
          col += vec3(0.25, 0.14, 0.058) * warmSpill;

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.20 * pow(align, 1.6) + 0.80 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  group.add(ground);

  // 3. Organic Shaggy Snow-Laden Spruce Trees (Skeleton + 22,000 Alpha-Cutout Frosted Bough Buds!)
  const pineGeo = trackGeo(createSpruceSkeletonGeometry());
  const pineMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        varying float vHeight;
        varying vec3 vWorldPos;
        void main() {
          vHeight = aHeight;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        varying float vHeight;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec3 col = vec3(0.022, 0.018, 0.028) + uAccentDeep * 0.018 * vHeight;
          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.20 * pow(align, 1.6) + 0.80 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));
          if (uApplyToneMap > 0.5) col = linearToSrgbApprox(acesApprox(col));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const pines = new THREE.InstancedMesh(pineGeo, pineMat, PINE_COUNT.high);
  pines.name = 'aurora-snow-pines';
  pines.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const pineAnchors: PineAnchor[] = [];
  let attempts = 0;
  while (pineAnchors.length < PINE_COUNT.high && attempts < PINE_COUNT.high * 10) {
    attempts += 1;
    const t = random();
    const radius = Math.sqrt(7.8 * 7.8 + t * (48 * 48 - 7.8 * 7.8));
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z > 1.8 && Math.abs(x) < 5.6) continue;
    if (z < -1.8 && Math.abs(x) < 5.2) continue;

    const sc = (0.82 + random() * 0.72) * (1 + Math.max(0, (radius - 16) / 34));
    const y = -0.20 + snowDriftHeight(x, z);
    const rotY = random() * Math.PI * 2;
    pineAnchors.push({ x, y, z, rotY, scale: sc });
    dummy.position.set(x, y, z);
    dummy.rotation.set((random() - 0.5) * 0.07, rotY, (random() - 0.5) * 0.07);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pines.setMatrixAt(pineAnchors.length - 1, dummy.matrix);
  }
  pines.instanceMatrix.needsUpdate = true;
  group.add(pines);

  const foliageGeo = trackGeo(createShaggyPineFoliageGeometry());
  const foliageMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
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
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aTop;
        attribute float aBud;
        uniform float uClock;
        uniform float uWindMult;
        varying float vTop;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        void main() {
          vTop = aTop;
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.08, 0.16, 0.22);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz + aBud * 17.3, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 0.9 + origin.x * 0.3 + vSeed * 6.0) * 0.03 * uWindMult;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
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
        uniform float uEnvBlend;
        varying float vTop;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          // Organic jagged pine-needle & snow-bough tuft silhouette
          vec2 p = (vUv - 0.5) * 2.05;
          float ang = atan(p.y, p.x);
          float needles = 0.68 + 0.28 * abs(sin(ang * 7.0 + vSeed * 6.28));
          if (length(p) > needles) discard;

          float grain = vnoise(vUv * 9.0 + vSeed * 19.0);
          vec3 spruceBase = vec3(0.012, 0.034, 0.044);
          vec3 frostedTop = mix(vColor, uGroundHigh * 1.35, 0.45 + 0.3 * grain);
          vec3 col = mix(spruceBase, frostedTop, smoothstep(0.28, 0.85, vTop));
          col += uAccentDeep * smoothstep(0.6, 1.0, vTop) * 0.08;
          col = mix(col, uAccentDeep * 0.34, uEnvBlend * 0.62);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.20 * pow(align, 1.6) + 0.80 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) col = linearToSrgbApprox(acesApprox(col));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const pineFoliage = new THREE.InstancedMesh(foliageGeo, foliageMat, PINE_FOLIAGE_COUNT.high);
  pineFoliage.name = 'aurora-pine-foliage';
  pineFoliage.frustumCulled = false;

  const color = new THREE.Color();
  if (pineAnchors.length > 0) {
    for (let i = 0; i < PINE_FOLIAGE_COUNT.high; i += 1) {
      const pineLimit = i < PINE_FOLIAGE_COUNT.low
        ? Math.min(pineAnchors.length, PINE_COUNT.low)
        : i < PINE_FOLIAGE_COUNT.medium
          ? Math.min(pineAnchors.length, PINE_COUNT.medium)
          : pineAnchors.length;
      const anchor = pineAnchors[i % pineLimit];
      const hFrac = random();
      const maxR = (1 - hFrac * 0.78) * 0.92;
      const rad = Math.sqrt(random()) * maxR;
      const ang = random() * Math.PI * 2;
      const lx = Math.cos(ang) * rad;
      const ly = 0.65 + hFrac * 2.35;
      const lz = Math.sin(ang) * rad;
      const cy = Math.cos(anchor.rotY);
      const sy = Math.sin(anchor.rotY);
      dummy.position.set(
        anchor.x + (lx * cy + lz * sy) * anchor.scale,
        anchor.y + ly * anchor.scale,
        anchor.z + (-lx * sy + lz * cy) * anchor.scale,
      );
      dummy.rotation.set((random() - 0.5) * 0.5, random() * Math.PI * 2, (random() - 0.5) * 0.5);
      dummy.scale.setScalar((0.75 + random() * 0.55) * anchor.scale);
      dummy.updateMatrix();
      pineFoliage.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.55 + random() * 0.05, 0.32 + random() * 0.18, 0.14 + hFrac * 0.18 + random() * 0.08);
      pineFoliage.setColorAt(i, color);
    }
    pineFoliage.instanceMatrix.needsUpdate = true;
    if (pineFoliage.instanceColor) pineFoliage.instanceColor.needsUpdate = true;
  }
  group.add(pineFoliage);

  // 4. Translucent Refractive Glacial Ice-Crystal Outcrops (glassy sapphire prisms catching aurora light)
  const crystalGeo = trackGeo(createGlacialCrystalOutcropGeometry());
  const crystalMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uGroundHigh: uniforms.uGroundHigh,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uAccentHot: uniforms.uAccentHot,
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vHeight = aHeight;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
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
        uniform vec3 uAccentHot;
        uniform float uEnvBlend;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0), 2.35);
          float innerPrism = pow(clamp(dot(reflect(-viewDir, vNormal), normalize(vec3(0.15, 0.82, -0.55))) * 0.5 + 0.5, 0.0, 1.0), 3.6);
          vec3 iceCore = mix(vec3(0.015, 0.075, 0.145), mix(uGroundHigh * 1.25, vec3(0.08, 0.30, 0.44), 0.55), vHeight * 0.78);
          vec3 col = iceCore
            + mix(uAccentDeep, uAccentHot, 0.58) * (fresnel * 0.46 + innerPrism * 0.54 * vHeight)
            + vec3(0.48, 0.80, 0.96) * pow(fresnel, 3.8) * 0.36;
          col = mix(col, uAccentDeep * 0.36, uEnvBlend * 0.58);

          float tableDist = length(vWorldPos.xz);
          float warmSpill = exp(-max(0.0, tableDist - 3.2) * 0.55) * (0.25 + 0.75 * vHeight);
          col += vec3(0.22, 0.13, 0.06) * warmSpill * 0.24;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.20 * pow(align, 1.6) + 0.80 * pow(align, 4.0));
          float distFade = pow(smoothstep(15.0, 54.0, camDist), 1.18);
          col = mix(col, horizonMist, distFade);

          float snowSeat = smoothstep(0.04, 0.34, vHeight);
          float alpha = snowSeat * clamp(0.28 + fresnel * 0.56 + innerPrism * 0.26, 0.26, 0.92) * (1.0 - 0.55 * distFade);
          if (alpha < 0.02) discard;

          if (uApplyToneMap > 0.5) col = linearToSrgbApprox(acesApprox(col));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const frostMeadow = new THREE.InstancedMesh(crystalGeo, crystalMat, CRYSTAL_COUNT.high);
  frostMeadow.name = 'aurora-frost-meadow';
  frostMeadow.renderOrder = 1;
  frostMeadow.frustumCulled = false;

  // Place clusters around 72 glacial vein patches while keeping nearest foreground shards delicate
  const veinCenters: Array<{ x: number; z: number }> = [];
  for (let v = 0; v < 72; v += 1) {
    let x = 0;
    let z = 0;
    let tries = 0;
    do {
      const r = 4.8 + Math.sqrt(random()) * 42.0;
      const a = random() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      tries += 1;
    } while (isBehindScenicCamera(x, z) && tries < 8);
    veinCenters.push({ x, z });
  }
  for (let i = 0; i < CRYSTAL_COUNT.high; i += 1) {
    const center = veinCenters[i % veinCenters.length];
    const spread = Math.pow(random(), 0.7) * 2.4;
    const ang = random() * Math.PI * 2;
    const x = center.x + Math.cos(ang) * spread;
    const z = center.z + Math.sin(ang) * spread;
    const r = Math.hypot(x, z);
    const nearRefine = Math.min(1.0, 0.68 + Math.max(0, r - 4.8) / 8.0);
    const sc = (0.44 + random() * 0.58) * nearRefine * (1 + Math.max(0, (r - 14) / 28));
    dummy.position.set(x, -0.20 + snowDriftHeight(x, z), z);
    dummy.rotation.set((random() - 0.5) * 0.25, random() * Math.PI * 2, (random() - 0.5) * 0.25);
    dummy.scale.set(sc, sc * (0.72 + random() * 0.68), sc);
    dummy.updateMatrix();
    frostMeadow.setMatrixAt(i, dummy.matrix);
  }
  frostMeadow.instanceMatrix.needsUpdate = true;
  group.add(frostMeadow);

  // 5. Diamond-Ice HDR Glints + Falling Snowflakes
  const glintPos = new Float32Array(GLINT_COUNT * 3);
  const glintSeeds = new Float32Array(GLINT_COUNT);
  for (let i = 0; i < GLINT_COUNT; i += 1) {
    const r = Math.sqrt(3.4 * 3.4 + random() * (52 * 52 - 3.4 * 3.4));
    const a = random() * Math.PI * 2;
    const gx = Math.cos(a) * r;
    const gz = Math.sin(a) * r;
    glintPos.set([gx, -0.06 + snowDriftHeight(gx, gz) + random() * 0.12, gz], i * 3);
    glintSeeds[i] = random();
  }
  const glintGeo = trackGeo(new THREE.BufferGeometry());
  glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
  glintGeo.setAttribute('aSeed', new THREE.BufferAttribute(glintSeeds, 1));
  const glintMat = trackMat(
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
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          float s = 0.5 + 0.5 * sin(uClock * (1.4 + aSeed * 2.5) + aSeed * 91.0);
          vTwinkle = pow(s, 2.3);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((22.0 + aSeed * 14.0) / max(3.0, -mvPos.z), 1.8, 5.8);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uParticleA;
        uniform vec3 uParticleB;
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float core = pow(1.0 - r, 2.3);
          vec3 col = mix(uParticleA, uParticleB, step(0.75, vSeed));
          gl_FragColor = vec4(col, core * vTwinkle * 0.94);
        }
      `,
    }),
  );
  const glints = new THREE.Points(glintGeo, glintMat);
  glints.name = 'aurora-snow-glints';
  group.add(glints);

  const snowBase = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.2 + random() * 21.0;
    snowBase.set([Math.cos(a) * r, random() * 6.8, Math.sin(a) * r], i * 3);
    snowSeeds[i] = random();
  }
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowBase, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeeds, 1));
  const snowMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uWindMult: uniforms.uWindMult,
        uParticleB: uniforms.uParticleB,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uClock;
        uniform float uWindMult;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          vec3 pos = position;
          pos.x += sin(uClock * 0.8 + aSeed * 16.0) * 0.55 * uWindMult;
          pos.y = mod(pos.y - uClock * (0.38 + aSeed * 0.32), 6.8) - 0.1;
          pos.z += cos(uClock * 0.6 + aSeed * 12.0) * 0.35;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = clamp((19.0 + aSeed * 12.0) / max(2.2, -mvPos.z), 1.8, 6.4);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uParticleB;
        varying float vSeed;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float alpha = pow(1.0 - r, 2.0) * (0.35 + 0.35 * vSeed);
          gl_FragColor = vec4(uParticleB * 0.72, alpha);
        }
      `,
    }),
  );
  const snowflakes = new THREE.Points(snowGeo, snowMat);
  snowflakes.name = 'aurora-snowflakes';
  group.add(snowflakes);

  const bokeh = createForegroundBokehGroup('aurora-foreground-bokeh', uniforms, trackGeo, trackMat);
  group.add(bokeh.group);

  return {
    id: 'aurora-snowfield',
    group,
    setEnvironment(envType) {
      targetMood = envType ? ENV_MOOD_OVERRIDES[envType] : AURORA_BASE_MOOD;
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
      if (lastTier !== tier) {
        lastTier = tier;
        pines.count = Math.min(pineAnchors.length, PINE_COUNT[tier]);
        pineFoliage.count = pineAnchors.length > 0 ? PINE_FOLIAGE_COUNT[tier] : 0;
        frostMeadow.count = CRYSTAL_COUNT[tier];
        snowflakes.visible = tier !== 'low';
      }
      bokeh.group.visible = sky.visible && tier !== 'low';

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
