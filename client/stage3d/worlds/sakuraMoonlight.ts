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

const SAKURA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.012, 0.008, 0.032],
  skyMid: [0.044, 0.022, 0.076],
  skyEdge: [0.145, 0.070, 0.132],
  mistCool: [0.18, 0.12, 0.26],
  mistWarm: [0.88, 0.48, 0.64],
  accentDeep: [1.05, 0.58, 0.76],
  accentHot: [2.05, 1.82, 1.88],
  groundLow: [0.006, 0.008, 0.026],
  groundHigh: [0.024, 0.016, 0.056],
  particleA: [2.25, 1.15, 1.58],
  particleB: [2.35, 1.75, 1.48],
  bokehLow: [0.58, 0.24, 0.44],
  bokehHigh: [0.94, 0.62, 0.76],
  windMult: 0.9,
  starBoost: 1.1,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const TREE_COUNT = { high: 18, medium: 12, low: 6 } as const;
const TREE_BLOSSOM_COUNT = { high: 14000, medium: 8000, low: 3200 } as const;
const POND_PETAL_COUNT = { high: 24000, medium: 14000, low: 5500 } as const;
const LANTERN_COUNT = { high: 150, medium: 95, low: 45 } as const;
const WATER_GLINT_COUNT = 1200;
const FALLING_PETAL_COUNT = 720;

interface TreeAnchor {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

/** 4 crossed 5-petal micro-blossom quads per instance (matches lavenderSky bud cluster philosophy). */
function createMicroBlossomGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const buds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.0, 0.0, 0.0, 0.14, 0.0],
    [0.11, 0.06, 0.07, 0.12, 0.28],
    [-0.10, -0.04, 0.08, 0.125, 0.56],
    [0.02, 0.08, -0.10, 0.115, 0.84],
  ];

  for (const [bx, by, bz, halfS, seed] of buds) {
    for (let plane = 0; plane < 2; plane += 1) {
      const yaw = plane * (Math.PI * 0.5) + seed * 2.1;
      const ca = Math.cos(yaw);
      const sa = Math.sin(yaw);
      positions.push(
        bx - halfS * ca, by - halfS, bz - halfS * sa,
        bx + halfS * ca, by - halfS, bz + halfS * sa,
        bx - halfS * ca, by + halfS, bz - halfS * sa,
        bx + halfS * ca, by + halfS, bz + halfS * sa,
      );
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      budIds.push(seed, seed, seed, seed);
      indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
      vOff += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aBud', new THREE.Float32BufferAttribute(budIds, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function appendIndexedOrNonIndexed(
  geom: THREE.BufferGeometry,
  positions: number[],
  normals: number[],
  indices: number[],
  vOff: number,
  extraAttr?: { list: number[]; valueFn: (y: number) => number },
): number {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const idx = geom.index;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    positions.push(pos.getX(i), y, pos.getZ(i));
    normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
    if (extraAttr) extraAttr.list.push(extraAttr.valueFn(y));
  }
  if (idx) {
    for (let i = 0; i < idx.count; i += 1) {
      indices.push(vOff + idx.getX(i));
    }
  } else {
    for (let i = 0; i < pos.count; i += 1) {
      indices.push(vOff + i);
    }
  }
  const nextOff = vOff + pos.count;
  geom.dispose();
  return nextOff;
}

/** Calligraphic gnarled cherry-tree trunk + 4 arching boughs (no plastic spheres!). */
function createGnarledSakuraTrunkGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const segments: ReadonlyArray<{ rTop: number; rBot: number; len: number; rx: number; rz: number; pos: [number, number, number] }> = [
    { rTop: 0.14, rBot: 0.25, len: 1.75, rx: 0.04, rz: -0.18, pos: [0.10, 0.85, 0.0] },
    { rTop: 0.09, rBot: 0.14, len: 1.55, rx: 0.06, rz: 0.24, pos: [0.05, 2.25, 0.05] },
    { rTop: 0.04, rBot: 0.09, len: 1.90, rx: 0.12, rz: 0.82, pos: [-0.72, 2.75, 0.14] },
    { rTop: 0.035, rBot: 0.08, len: 1.65, rx: -0.18, rz: -0.74, pos: [0.68, 2.65, -0.16] },
    { rTop: 0.03, rBot: 0.065, len: 1.25, rx: 0.48, rz: 0.32, pos: [-0.24, 3.05, 0.42] },
  ];

  for (const s of segments) {
    const cyl = new THREE.CylinderGeometry(s.rTop, s.rBot, s.len, 7, 1);
    cyl.rotateX(s.rx);
    cyl.rotateZ(s.rz);
    cyl.translate(s.pos[0], s.pos[1], s.pos[2]);
    cyl.computeVertexNormals();
    vOff = appendIndexedOrNonIndexed(cyl, positions, normals, indices, vOff, {
      list: heights,
      valueFn: (y) => Math.min(1, Math.max(0, y / 3.8)),
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

/** Flat pond flower/petal cluster: 3 micro petal shapes per instance -> 72,000 floating petals/pads. */
function createPondPetalClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const kinds: number[] = []; // 0 = petal, 1 = notched pad
  const indices: number[] = [];
  let vOff = 0;

  const discs: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0, 0.16, 1],
    [0.14, 0.07, 0.075, 0],
    [-0.12, 0.09, 0.07, 0],
  ];
  for (const [ox, oz, rad, kind] of discs) {
    const hw = rad;
    positions.push(
      ox - hw, 0.008, oz - hw,
      ox + hw, 0.008, oz - hw,
      ox - hw, 0.008, oz + hw,
      ox + hw, 0.008, oz + hw,
    );
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    kinds.push(kind, kind, kind, kind);
    indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Lotus-petaled floating water lantern: dark tray + 8 angled pink lotus petals + glowing flame core. */
function createWaterLanternGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const roles: number[] = []; // 0 = dark base, 1 = translucent pink lotus petal, 2 = warm flame core
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  // Base lily/wood tray
  const base = new THREE.CylinderGeometry(0.19, 0.16, 0.028, 8, 1);
  base.translate(0, 0.014, 0);
  const bPos = base.attributes.position;
  const bIdx = base.index!;
  for (let i = 0; i < bPos.count; i += 1) {
    positions.push(bPos.getX(i), bPos.getY(i), bPos.getZ(i));
    roles.push(0);
    heights.push(0);
  }
  for (let i = 0; i < bIdx.count; i += 1) indices.push(vOff + bIdx.getX(i));
  vOff += bPos.count;
  base.dispose();

  // 8 angled lotus petals cupping the inner glow
  for (let p = 0; p < 8; p += 1) {
    const a = (p / 8) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tx = -sa;
    const tz = ca;
    const r0 = 0.075;
    const r1 = 0.18;
    const w = 0.068;
    const h = p % 2 === 0 ? 0.145 : 0.115;

    positions.push(
      ca * r0 - tx * w * 0.65, 0.024, sa * r0 - tz * w * 0.65,
      ca * r0 + tx * w * 0.65, 0.024, sa * r0 + tz * w * 0.65,
      ca * r1 - tx * w * 0.35, h, sa * r1 - tz * w * 0.35,
      ca * r1 + tx * w * 0.35, h, sa * r1 + tz * w * 0.35,
      ca * (r1 + 0.02), h + 0.035, sa * (r1 + 0.02),
    );
    roles.push(1, 1, 1, 1, 1);
    heights.push(0, 0, 0.78, 0.78, 1);
    indices.push(
      vOff, vOff + 1, vOff + 3,
      vOff, vOff + 3, vOff + 2,
      vOff + 2, vOff + 3, vOff + 4,
    );
    vOff += 5;
  }

  // Warm inner glowing candle core
  const flame = new THREE.ConeGeometry(0.055, 0.13, 6, 1);
  flame.translate(0, 0.095, 0);
  const fPos = flame.attributes.position;
  const fIdx = flame.index!;
  for (let i = 0; i < fPos.count; i += 1) {
    positions.push(fPos.getX(i), fPos.getY(i), fPos.getZ(i));
    roles.push(2);
    heights.push(Math.min(1, fPos.getY(i) / 0.16));
  }
  for (let i = 0; i < fIdx.count; i += 1) indices.push(vOff + fIdx.getX(i));
  flame.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Nguyệt Hạ Anh Đào — Harvest full moon below HUD, calligraphic cherry-blossom trees
 * covered in 56,000 alpha-cutout blossom buds, 72,000 floating lotus/sakura petals,
 * lotus-petaled HDR water lanterns, and shimmering moonlight reflections.
 */
export function createSakuraMoonlightWorld(): ScenicWorld {
  const group = new THREE.Group();
  group.name = 'scenic-sakura-moonlight';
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

  const random = createSeededRandom(91307);
  const uniforms = createScenicMoodUniforms(SAKURA_BASE_MOOD);
  let targetMood: ScenicMoodState = SAKURA_BASE_MOOD;
  let lastTime: number | null = null;

  // 1. Sky Dome: Full Harvest Moon framed cleanly below top HUD bar + lunar maria + ink clouds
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

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.015, 0.16, h));
          col = mix(col, uSkyZenith, smoothstep(0.14, 0.52, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.4);
          float broadFocus = pow(forwardAlign, 1.8);

          vec2 starUv = vec2(az * 0.55, d.y) * 205.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.12, sd)) * step(0.975, sh);
          float twinkle = 0.7 + 0.3 * sin(uClock * (1.6 + sh * 2.5) + sh * 43.0);
          col += vec3(1.15, 1.06, 1.24) * uStarBoost * star * twinkle * smoothstep(0.05, 0.20, h);

          if (d.z < -0.15) {
            vec3 moonDir = normalize(vec3(0.0, 0.072, -1.0));
            vec3 right = vec3(1.0, 0.0, 0.0);
            vec3 up = normalize(cross(right, moonDir));
            float denom = max(0.25, dot(d, moonDir));
            vec2 mp = vec2(dot(d, right), dot(d, up)) / denom;
            float mr = length(mp);
            float moonR = 0.092;

            float haloInner = exp(-mr * 13.0);
            float haloOuter = exp(-mr * 4.2);
            col += uAccentDeep * haloOuter * 0.24 + uAccentHot * haloInner * 0.44;

            float disc = 1.0 - smoothstep(moonR - 0.0018, moonR + 0.0018, mr);
            float maria = fbm(mp * 30.0 + vec2(2.4, -1.3));
            float detail = vnoise(mp * 75.0 - vec2(1.1, 3.2));
            vec3 mariaTone = mix(uAccentDeep * 0.72, uAccentHot * 0.92, smoothstep(0.32, 0.78, maria * 0.75 + detail * 0.25));
            float limb = smoothstep(moonR, moonR * 0.3, mr);
            mariaTone *= (0.76 + 0.26 * limb);
            float aboveFloor = smoothstep(-0.068, -0.025, mp.y);
            col = mix(col, mariaTone, disc * aboveFloor);

            // Thin ink clouds gliding gently across the moon face
            float wisp = fbm(vec2(az * 5.2 + uClock * 0.015, h * 42.0));
            float cloudBelt = exp(-pow((h - 0.052) / 0.028, 2.0)) * smoothstep(0.45, 0.88, wisp);
            col = mix(col, uSkyMid * 1.15 + uMistCool * 0.22, cloudBelt * 0.48 * broadFocus);
          }

          float ridge1 = 0.016 + 0.032 * fbm(vec2(az * 3.4 + 1.4, 2.1)) * (1.0 - 0.54 * centerFocus);
          float ridge2 = 0.005 + 0.020 * fbm(vec2(az * 5.8 - 2.7, 5.2)) * (1.0 - 0.48 * centerFocus);
          float mtn1 = 1.0 - smoothstep(ridge1 - 0.006, ridge1 + 0.008, h);
          float mtn2 = 1.0 - smoothstep(ridge2 - 0.005, ridge2 + 0.007, h);
          col = mix(col, uSkyZenith * 1.2 + vec3(0.012, 0.008, 0.028), mtn1 * 0.72 * smoothstep(-0.04, 0.004, h));
          col = mix(col, vec3(0.008, 0.006, 0.020), mtn2 * 0.82 * smoothstep(-0.04, 0.002, h));

          float upperVeil = exp(-pow((h - 0.012) / 0.075, 2.0));
          float midBand = exp(-pow((h - 0.001) / 0.034, 2.0));
          float thinBand = exp(-pow((h + 0.005) / 0.014, 2.0));
          col += mix(uMistCool, uMistWarm, 0.22 + 0.78 * broadFocus) * upperVeil * (0.12 + 0.22 * centerFocus);
          col += mix(uMistCool * 1.2, uMistWarm, 0.28 + 0.72 * centerFocus) * midBand * (0.22 + 0.50 * centerFocus);
          col += mix(uMistCool * 1.4, uAccentHot * 0.76, 0.28 + 0.72 * centerFocus) * thinBand * (0.28 + 0.56 * centerFocus);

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

  // 2. Moonlit Mirror Pond Ground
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
        uAccentHot: uniforms.uAccentHot,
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
        uniform vec3 uAccentHot;
        uniform float uEmberUnderGlow;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}

        void main() {
          vec2 wp = vWorldPos.xz;
          float dist = length(wp);
          float camDist = length(vWorldPos - cameraPosition);

          float ripple1 = sin(wp.x * 2.1 + uClock * 0.85) * cos(wp.y * 2.4 - uClock * 0.65);
          float ripple2 = vnoise(wp * 1.8 + vec2(uClock * 0.14, -uClock * 0.18));
          vec3 waterCol = mix(uGroundLow, uGroundHigh, 0.45 + 0.35 * ripple2 + 0.2 * ripple1);

          float angleAlign = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          float moonTrack = exp(-pow(wp.x / (1.25 + dist * 0.10), 2.0)) * smoothstep(3.0, 9.0, -wp.y);
          float shimmer = pow(clamp(0.54 + 0.46 * sin(wp.y * 4.8 + ripple2 * 5.6 + uClock * 1.7), 0.0, 1.0), 3.2);
          waterCol += mix(uAccentDeep, uAccentHot, 0.58) * moonTrack * shimmer * (0.28 + 0.40 * angleAlign);

          if (uEmberUnderGlow > 0.01) {
            float seam = smoothstep(0.65, 0.9, ripple2);
            waterCol += uAccentDeep * seam * uEmberUnderGlow * 0.24 * smoothstep(3.0, 4.5, dist);
          }

          float tableSpill = exp(-max(0.0, dist - 2.65) * 0.62);
          waterCol += vec3(0.18, 0.08, 0.08) * tableSpill;

          float centerFocus = pow(angleAlign, 4.0);
          float broadFocus = pow(angleAlign, 1.6);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * broadFocus + 0.82 * centerFocus);
          float fogBlend = smoothstep(15.0, 56.0, camDist);
          vec3 col = mix(waterCol, horizonMist, pow(fogBlend, 1.18));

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
  ground.position.y = -0.18;
  group.add(ground);

  // 3. Calligraphic Sakura Tree Trunks & Forked Boughs framing left & right shores
  const trunkGeo = trackGeo(createGnarledSakuraTrunkGeometry());
  const trunkMat = trackMat(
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
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float rim = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.3, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.4);
          vec3 col = vec3(0.018, 0.010, 0.018) + uAccentDeep * rim * (0.04 + 0.06 * vHeight);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_COUNT.high);
  trunks.name = 'sakura-shoreline-trees';
  trunks.frustumCulled = false;

  const anchors: TreeAnchor[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < TREE_COUNT.high; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const band = Math.floor(i / 2);
    const x = side * (7.2 + (band % 4) * 3.1 + random() * 2.2);
    const z = -22.5 + band * 2.6 + (random() - 0.5) * 1.4;
    const rotY = side * -0.45 + (random() - 0.5) * 0.9;
    const scale = 0.88 + random() * 0.58;
    anchors.push({ x, y: -0.22, z, rotY, scale });
    dummy.position.set(x, -0.22, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  group.add(trunks);

  // 4. 56,000 Alpha-Cutout Micro-Blossom Buds forming airy, painterly cherry tree crowns
  const blossomGeo = trackGeo(createMicroBlossomGeometry());
  const blossomMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uWindMult: uniforms.uWindMult,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uAccentHot: uniforms.uAccentHot,
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aBud;
        uniform float uClock;
        uniform float uWindMult;
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.55, 0.22, 0.36);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz + aBud * 17.3, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 1.05 + origin.x * 0.35 + vSeed * 8.0) * 0.045 * uWindMult;
          pos.y += cos(uClock * 0.85 + origin.z * 0.35 + vSeed * 6.0) * 0.025 * uWindMult;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform vec3 uAccentHot;
        uniform float uEnvBlend;
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          // 5-petal sakura blossom cutout matching lavenderSky's organic micro-petals
          vec2 p = (vUv - 0.5) * 2.05;
          float angle = atan(p.y, p.x);
          float petalLobe = 0.72 + 0.24 * cos(angle * 5.0 + vSeed * 6.2831);
          if (length(p) > petalLobe) discard;

          float grain = vnoise(vUv * 7.5 + vec2(vSeed * 19.0, vSeed * 11.0));
          vec3 blossomCol = vColor * (0.72 + 0.45 * grain);
          blossomCol = mix(blossomCol, uAccentDeep * 0.56, uEnvBlend * 0.72);

          vec3 holeDir = normalize(vec3(0.0, 0.22, -1.0));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rimCatch = pow(clamp(dot(-viewDir, holeDir) * 0.5 + 0.5, 0.0, 1.0), 2.4);
          vec3 col = blossomCol + mix(uAccentDeep, uAccentHot, 0.4) * rimCatch * 0.14;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const blossoms = new THREE.InstancedMesh(blossomGeo, blossomMat, TREE_BLOSSOM_COUNT.high);
  blossoms.name = 'sakura-tree-blossoms';
  blossoms.frustumCulled = false;

  const crownOffsets: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-1.18, 3.08, 0.22, 1.15, 0.62],
    [1.02, 2.94, -0.24, 1.05, 0.56],
    [0.05, 3.45, 0.02, 1.25, 0.64],
    [-0.35, 3.22, 0.64, 0.92, 0.52],
  ];
  const color = new THREE.Color();
  for (let i = 0; i < TREE_BLOSSOM_COUNT.high; i += 1) {
    // Group first 3,200 buds proportionally across the first 6 visible trees so low tier keeps all crowns full
    const treeLimit = i < TREE_BLOSSOM_COUNT.low
      ? TREE_COUNT.low
      : i < TREE_BLOSSOM_COUNT.medium
        ? TREE_COUNT.medium
        : TREE_COUNT.high;
    const anchor = anchors[i % treeLimit];
    const crown = crownOffsets[(i >> 1) % crownOffsets.length];
    const u = random() * Math.PI * 2;
    const v = Math.acos(2 * random() - 1);
    const rr = Math.pow(random(), 0.45);
    const lx = crown[0] + rr * Math.sin(v) * Math.cos(u) * crown[3];
    const ly = crown[1] + rr * Math.cos(v) * crown[4];
    const lz = crown[2] + rr * Math.sin(v) * Math.sin(u) * crown[3] * 0.88;

    const cy = Math.cos(anchor.rotY);
    const sy = Math.sin(anchor.rotY);
    const wx = anchor.x + (lx * cy + lz * sy) * anchor.scale;
    const wy = anchor.y + ly * anchor.scale;
    const wz = anchor.z + (-lx * sy + lz * cy) * anchor.scale;

    dummy.position.set(wx, wy, wz);
    dummy.rotation.set((random() - 0.5) * 0.5, random() * Math.PI * 2, (random() - 0.5) * 0.5);
    const sc = (0.85 + random() * 0.55) * anchor.scale;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    blossoms.setMatrixAt(i, dummy.matrix);

    const shellLight = rr * 0.65 + (ly - 2.4) * 0.25;
    color.setHSL(
      0.925 + random() * 0.04,
      0.48 + (1 - Math.min(1, shellLight)) * 0.28,
      0.24 + Math.min(0.42, Math.max(0, shellLight * 0.34)) + random() * 0.08,
    );
    blossoms.setColorAt(i, color);
  }
  blossoms.instanceMatrix.needsUpdate = true;
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  group.add(blossoms);

  // 5. 72,000 Floating Pond Sakura Petals & Notched Lotus Pads
  const padGeo = trackGeo(createPondPetalClusterGeometry());
  const padMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aKind;
        uniform float uClock;
        varying float vKind;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        void main() {
          vKind = aKind;
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.45, 0.16, 0.28);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.y += sin(uClock * 1.15 + origin.x * 0.6 + origin.z * 0.5) * 0.012;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform float uEnvBlend;
        varying float vKind;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - 0.5) * 2.05;
          float ang = atan(p.y, p.x);
          if (vKind > 0.5) {
            // Notched lotus pad silhouette
            float notch = smoothstep(-0.25, 0.25, cos(ang + vSeed * 6.28));
            if (length(p) > (0.86 - 0.35 * (1.0 - notch) * step(0.25, length(p)))) discard;
          } else {
            // Delicate sakura petal cutout
            vec2 sp = vec2(p.x * 1.15, p.y * 0.9);
            if (length(sp) > 0.85) discard;
          }
          vec3 col = mix(vColor, mix(vColor, uAccentDeep * 0.46, 0.6), uEnvBlend);
          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const pads = new THREE.InstancedMesh(padGeo, padMat, POND_PETAL_COUNT.high);
  pads.name = 'sakura-lotus-pads';
  pads.frustumCulled = false;

  for (let i = 0; i < POND_PETAL_COUNT.high; i += 1) {
    const t = random();
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.3 : 10.0;
    const r1 = isNear ? 22.0 : 54.0;
    const radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
    const angle = random() * Math.PI * 2;
    const sc = (0.58 + random() * 0.52) * (1 + Math.max(0, (radius - 13) / 26));
    dummy.position.set(Math.cos(angle) * radius, -0.175, Math.sin(angle) * radius);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);

    if (random() > 0.28) {
      color.setHSL(0.92 + random() * 0.05, 0.55 + random() * 0.25, 0.22 + random() * 0.20);
    } else {
      color.setHSL(0.43 + random() * 0.06, 0.34 + random() * 0.16, 0.055 + random() * 0.05);
    }
    pads.setColorAt(i, color);
  }
  pads.instanceMatrix.needsUpdate = true;
  if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
  group.add(pads);

  // 6. Lotus-Petaled HDR Water Lanterns (Đèn hoa đăng 3 lớp cánh sen)
  const lanternGeo = trackGeo(createWaterLanternGeometry());
  const lanternMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentHot: uniforms.uAccentHot,
      },
      vertexShader: /* glsl */ `
        attribute float aRole;
        attribute float aHeight;
        uniform float uClock;
        varying float vRole;
        varying float vHeight;
        varying vec3 vWorldPos;
        varying float vSeed;
        void main() {
          vRole = aRole;
          vHeight = aHeight;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float driftA = uClock * 0.04 * mix(0.6, 1.3, vSeed);
          float ca = cos(driftA);
          float sa = sin(driftA);
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          wp.xz = vec2(wp.x * ca - wp.z * sa, wp.x * sa + wp.z * ca);
          wp.y += sin(uClock * 1.4 + vSeed * 19.0) * 0.022;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentHot;
        varying float vRole;
        varying float vHeight;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float flicker = 0.88 + 0.12 * sin(uClock * 3.4 + vSeed * 25.0);
          vec3 col;
          if (vRole < 0.5) {
            col = vec3(0.028, 0.042, 0.032);
          } else if (vRole < 1.5) {
            // Translucent pink-peach lotus petals lit warmly from inside
            col = mix(vec3(1.15, 0.42, 0.62), vec3(0.75, 0.24, 0.46), vHeight) * flicker;
          } else {
            // Bright HDR golden candle core
            col = mix(vec3(2.25, 1.42, 0.55), uAccentHot, 0.32) * flicker;
          }

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(24.0, 56.0, camDist), 1.35));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, LANTERN_COUNT.high);
  lanterns.name = 'sakura-water-lanterns';
  lanterns.frustumCulled = false;
  for (let i = 0; i < LANTERN_COUNT.high; i += 1) {
    const r = 4.4 + Math.sqrt(random()) * 27.0;
    const angle = random() * Math.PI * 2;
    const scale = 0.88 + random() * 0.58;
    dummy.position.set(Math.cos(angle) * r, -0.175, Math.sin(angle) * r);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    lanterns.setMatrixAt(i, dummy.matrix);
  }
  lanterns.instanceMatrix.needsUpdate = true;
  group.add(lanterns);

  // 7. Pinpoint Moonlit Water Sparkles + Falling 3D Sakura Petals
  const glintPos = new Float32Array(WATER_GLINT_COUNT * 3);
  const glintSeeds = new Float32Array(WATER_GLINT_COUNT);
  for (let i = 0; i < WATER_GLINT_COUNT; i += 1) {
    const r = Math.sqrt(3.6 * 3.6 + random() * (48 * 48 - 3.6 * 3.6));
    const a = -Math.PI * 0.85 + random() * Math.PI * 0.7; // concentrated forward moonlit half
    glintPos.set([Math.cos(a) * r, -0.15, Math.sin(a) * r], i * 3);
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
        uAccentHot: uniforms.uAccentHot,
        uParticleA: uniforms.uParticleA,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uClock;
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          float s = 0.5 + 0.5 * sin(uClock * (1.8 + aSeed * 2.8) + aSeed * 91.0);
          vTwinkle = pow(s, 3.2);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((16.0 + aSeed * 10.0) / max(3.0, -mvPos.z), 1.4, 4.4);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccentHot;
        uniform vec3 uParticleA;
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float core = pow(1.0 - r, 2.8);
          vec3 col = mix(uAccentHot, uParticleA, step(0.65, vSeed));
          gl_FragColor = vec4(col, core * vTwinkle * 0.85);
        }
      `,
    }),
  );
  const waterGlints = new THREE.Points(glintGeo, glintMat);
  waterGlints.name = 'sakura-water-glints';
  group.add(waterGlints);

  const petalPositions = new Float32Array(FALLING_PETAL_COUNT * 3);
  const petalBase = new Float32Array(FALLING_PETAL_COUNT * 3);
  const petalSeeds = new Float32Array(FALLING_PETAL_COUNT);
  for (let i = 0; i < FALLING_PETAL_COUNT; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = 2.8 + random() * 22.0;
    petalBase.set([Math.cos(angle) * r, random() * 6.5, Math.sin(angle) * r], i * 3);
    petalSeeds[i] = random();
  }
  petalPositions.set(petalBase);
  const petalGeo = trackGeo(new THREE.BufferGeometry());
  const petalPosAttr = new THREE.BufferAttribute(petalPositions, 3);
  petalPosAttr.setUsage(THREE.DynamicDrawUsage);
  petalGeo.setAttribute('position', petalPosAttr);
  petalGeo.setAttribute('aSeed', new THREE.BufferAttribute(petalSeeds, 1));

  const petalMat = trackMat(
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
        varying float vSeed;
        varying float vAlpha;
        void main() {
          vSeed = aSeed;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vAlpha = 0.62 + 0.38 * sin(uClock * 2.1 + aSeed * 31.0);
          gl_PointSize = clamp((30.0 + aSeed * 18.0) / max(2.2, -mvPos.z), 2.4, 10.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uParticleA;
        uniform vec3 uParticleB;
        varying float vSeed;
        varying float vAlpha;
        void main() {
          vec2 uv = (gl_PointCoord - 0.5) * vec2(2.0, 2.7);
          float r = length(uv);
          if (r > 1.0) discard;
          float soft = pow(1.0 - r, 1.7);
          vec3 col = mix(uParticleA, uParticleB, step(0.65, vSeed));
          gl_FragColor = vec4(col, soft * vAlpha * 0.72);
        }
      `,
    }),
  );
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.name = 'sakura-falling-petals';
  group.add(petals);

  const bokeh = createForegroundBokehGroup('sakura-foreground-bokeh', uniforms, trackGeo, trackMat);
  group.add(bokeh.group);

  return {
    id: 'sakura-moonlight',
    group,
    setEnvironment(envType) {
      targetMood = envType ? ENV_MOOD_OVERRIDES[envType] : SAKURA_BASE_MOOD;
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
      trunks.count = TREE_COUNT[tier];
      blossoms.count = TREE_BLOSSOM_COUNT[tier];
      pads.count = POND_PETAL_COUNT[tier];
      lanterns.count = LANTERN_COUNT[tier];
      waterGlints.visible = tier !== 'low';
      petals.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (petals.visible) {
        const wind = uniforms.uWindMult.value;
        for (let i = 0; i < FALLING_PETAL_COUNT; i += 1) {
          const o = i * 3;
          const seed = petalSeeds[i];
          const fall = (petalBase[o + 1] - clock * (0.28 + seed * 0.25) * Math.max(0.5, wind * 0.7)) % 6.5;
          petalPositions[o] = petalBase[o] + Math.sin(clock * 0.9 + seed * 14.0) * 0.65 * wind;
          petalPositions[o + 1] = (fall < 0 ? fall + 6.5 : fall) - 0.1;
          petalPositions[o + 2] = petalBase[o + 2] + Math.cos(clock * 0.7 + seed * 11.0) * 0.45;
        }
        petalPosAttr.needsUpdate = true;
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
