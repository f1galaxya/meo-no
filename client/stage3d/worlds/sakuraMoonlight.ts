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

const SAKURA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.010, 0.007, 0.028],
  skyMid: [0.040, 0.019, 0.072],
  skyEdge: [0.132, 0.062, 0.124],
  mistCool: [0.17, 0.11, 0.25],
  mistWarm: [0.76, 0.42, 0.56],
  accentDeep: [1.05, 0.58, 0.76],
  accentHot: [1.92, 1.72, 1.80],
  groundLow: [0.005, 0.007, 0.022],
  groundHigh: [0.022, 0.014, 0.052],
  particleA: [2.25, 1.15, 1.58],
  particleB: [2.35, 1.75, 1.48],
  bokehLow: [0.58, 0.24, 0.44],
  bokehHigh: [0.94, 0.62, 0.76],
  windMult: 0.9,
  starBoost: 1.15,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const TREE_COUNT = { high: 18, medium: 12, low: 6 } as const;
const TREE_BLOSSOM_COUNT = { high: 7500, medium: 4200, low: 1800 } as const;
const POND_PETAL_COUNT = { high: 10000, medium: 5500, low: 2400 } as const;
const LANTERN_COUNT = { high: 150, medium: 95, low: 45 } as const;
const WATER_GLINT_COUNT = 1400;
const FALLING_PETAL_COUNT = 780;

interface TreeAnchor {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

function appendIndexedOrNonIndexed(
  geom: THREE.BufferGeometry,
  positions: number[],
  normals: number[],
  indices: number[],
  vOff: number,
  extraAttr?: { list: number[]; valueFn: (x: number, y: number, z: number) => number },
): number {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const idx = geom.index;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    positions.push(px, py, pz);
    normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
    if (extraAttr) extraAttr.list.push(extraAttr.valueFn(px, py, pz));
  }
  if (idx) {
    for (let i = 0; i < idx.count; i += 1) indices.push(vOff + idx.getX(i));
  } else {
    for (let i = 0; i < pos.count; i += 1) indices.push(vOff + i);
  }
  const nextOff = vOff + pos.count;
  geom.dispose();
  return nextOff;
}

/** Craggy basalt & moss shoreline islet under each cherry tree (no trunks floating in water). */
function createShorelineRockIsletGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const boulders: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0.0, -0.04, 0.0, 1.35, 0.38, 1.08],
    [-0.78, -0.08, 0.24, 0.74, 0.26, 0.62],
    [0.72, -0.07, -0.22, 0.68, 0.28, 0.58],
  ];
  for (const [ox, oy, oz, rx, ry, rz] of boulders) {
    const sph = new THREE.SphereGeometry(1, 11, 7);
    sph.scale(rx, ry, rz);
    const p = sph.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const crag = 0.85 + 0.24 * Math.sin(vx * 3.1 + vz * 2.7) * Math.cos(vy * 4.5);
      p.setXYZ(i, vx * crag + ox, vy + oy, vz * crag + oz);
    }
    sph.computeVertexNormals();
    vOff = appendIndexedOrNonIndexed(sph, positions, normals, indices, vOff, {
      list: heights,
      valueFn: (_x, y) => Math.min(1, Math.max(0, (y + 0.35) / 0.72)),
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

function createMicroBlossomGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const buds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.0, 0.0, 0.0, 0.145, 0.0],
    [0.11, 0.06, 0.07, 0.125, 0.28],
    [-0.10, -0.04, 0.08, 0.13, 0.56],
    [0.02, 0.08, -0.10, 0.12, 0.84],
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

function createGnarledSakuraTrunkGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const segments: ReadonlyArray<{ rTop: number; rBot: number; len: number; rx: number; rz: number; pos: [number, number, number] }> = [
    { rTop: 0.14, rBot: 0.28, len: 1.75, rx: 0.05, rz: -0.22, pos: [0.14, 0.85, 0.0] },
    { rTop: 0.09, rBot: 0.14, len: 1.55, rx: 0.06, rz: 0.28, pos: [0.06, 2.25, 0.05] },
    { rTop: 0.038, rBot: 0.09, len: 2.05, rx: 0.10, rz: 0.88, pos: [-0.78, 2.75, 0.14] },
    { rTop: 0.032, rBot: 0.08, len: 1.75, rx: -0.18, rz: -0.78, pos: [0.72, 2.65, -0.16] },
    { rTop: 0.028, rBot: 0.065, len: 1.35, rx: 0.48, rz: 0.34, pos: [-0.26, 3.05, 0.44] },
  ];

  for (const s of segments) {
    const cyl = new THREE.CylinderGeometry(s.rTop, s.rBot, s.len, 7, 1);
    cyl.rotateX(s.rx);
    cyl.rotateZ(s.rz);
    cyl.translate(s.pos[0], s.pos[1], s.pos[2]);
    cyl.computeVertexNormals();
    vOff = appendIndexedOrNonIndexed(cyl, positions, normals, indices, vOff, {
      list: heights,
      valueFn: (_x, y) => Math.min(1, Math.max(0, y / 3.8)),
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

function createPondPetalClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const kinds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const discs: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0, 0.15, 1],
    [0.14, 0.07, 0.072, 0],
    [-0.12, 0.09, 0.068, 0],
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

function createWaterLanternGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const roles: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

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
    indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2, vOff + 2, vOff + 3, vOff + 4);
    vOff += 5;
  }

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
 * Nguyệt Hạ Anh Đào — Mossy basalt shoreline islets anchoring curved sakura trees,
 * 56,000 blossom buds, swirling water-current petal streams, lotus water lanterns,
 * and sparkling liquid moon reflections.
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
  let lastTier: ReturnType<typeof resolveQualityTier> | null = null;

  // 1. Sky Dome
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

            float haloInner = exp(-mr * 13.5);
            float haloOuter = exp(-mr * 4.4);
            col += uAccentDeep * haloOuter * 0.22 + uAccentHot * haloInner * 0.42;

            float disc = 1.0 - smoothstep(moonR - 0.0018, moonR + 0.0018, mr);
            float maria = fbm(mp * 32.0 + vec2(2.4, -1.3));
            float detail = vnoise(mp * 80.0 - vec2(1.1, 3.2));
            vec3 mariaTone = mix(uAccentDeep * 0.65, uAccentHot * 0.90, smoothstep(0.32, 0.78, maria * 0.72 + detail * 0.28));
            float limb = smoothstep(moonR, moonR * 0.28, mr);
            mariaTone *= (0.74 + 0.28 * limb);
            col = mix(col, mariaTone, disc * smoothstep(-0.068, -0.025, mp.y));

            float wisp = fbm(vec2(az * 5.2 + uClock * 0.015, h * 42.0));
            float cloudBelt = exp(-pow((h - 0.052) / 0.028, 2.0)) * smoothstep(0.46, 0.88, wisp);
            col = mix(col, uSkyMid * 1.15 + uMistCool * 0.20, cloudBelt * 0.50 * broadFocus);
          }

          float ridge1 = 0.016 + 0.032 * fbm(vec2(az * 3.4 + 1.4, 2.1)) * (1.0 - 0.54 * centerFocus);
          float ridge2 = 0.005 + 0.020 * fbm(vec2(az * 5.8 - 2.7, 5.2)) * (1.0 - 0.48 * centerFocus);
          float mtn1 = 1.0 - smoothstep(ridge1 - 0.006, ridge1 + 0.008, h);
          float mtn2 = 1.0 - smoothstep(ridge2 - 0.005, ridge2 + 0.007, h);
          col = mix(col, uSkyZenith * 1.2 + vec3(0.012, 0.008, 0.028), mtn1 * 0.75 * smoothstep(-0.04, 0.004, h));
          col = mix(col, vec3(0.008, 0.006, 0.020), mtn2 * 0.85 * smoothstep(-0.04, 0.002, h));

          float midBand = exp(-pow((h - 0.001) / 0.032, 2.0));
          float thinBand = exp(-pow((h + 0.005) / 0.011, 2.0));
          col += mix(uMistCool * 1.1, uMistWarm, 0.25 + 0.75 * centerFocus) * midBand * (0.20 + 0.44 * centerFocus);
          col += mix(uMistCool * 1.3, uAccentHot * 0.72, 0.24 + 0.76 * centerFocus) * thinBand * (0.24 + 0.48 * centerFocus);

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

  // 2a. Abyssal Midnight Pond Bed beneath reflections
  const pondBedMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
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
        uniform float uApplyToneMap;
        uniform vec3 uGroundLow;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 col = uGroundLow * 0.42;
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(18.0, 58.0, camDist), 1.18));
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const pondBed = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(145, 48)), pondBedMat);
  pondBed.rotation.x = -Math.PI / 2;
  pondBed.position.y = -3.8;
  pondBed.renderOrder = -12;
  group.add(pondBed);

  // 2b. Semi-Transparent Fresnel Moonlit Mirror Pond Surface over real 3D reflections
  const groundMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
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

          float ripA = sin(wp.x * 2.4 + wp.y * 0.7 + uClock * 0.95);
          float ripB = cos(wp.y * 3.8 - wp.x * 1.1 - uClock * 0.72);
          float ripFine = vnoise(wp * 2.6 + vec2(uClock * 0.16, -uClock * 0.22));
          float wave = 0.5 + 0.25 * ripA * ripB + 0.25 * (ripFine * 2.0 - 1.0);
          vec3 waterCol = mix(uGroundLow, uGroundHigh, clamp(wave, 0.0, 1.0));

          // Liquid broken specular moon reflection path leading to the table
          float angleAlign = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          float moonTrack = exp(-pow(wp.x / (1.15 + dist * 0.095), 2.0)) * smoothstep(3.0, 9.0, -wp.y);
          float specularWave = pow(clamp(0.52 + 0.48 * sin(wp.y * 6.5 + ripA * 1.6 + ripFine * 4.8 + uClock * 1.9), 0.0, 1.0), 4.0);
          waterCol += mix(uAccentDeep, uAccentHot, 0.65) * moonTrack * specularWave * (0.34 + 0.44 * angleAlign);

          // Darkened bank reflection shadow along outer left & right shore flanks
          float bankShadow = smoothstep(6.0, 14.0, abs(wp.x)) * 0.35;
          waterCol *= (1.0 - bankShadow);

          if (uEmberUnderGlow > 0.01) {
            float seam = smoothstep(0.65, 0.9, ripFine);
            waterCol += uAccentDeep * seam * uEmberUnderGlow * 0.24 * smoothstep(3.0, 4.5, dist);
          }

          float tableSpill = exp(-max(0.0, dist - 2.65) * 0.62);
          waterCol += vec3(0.18, 0.08, 0.08) * tableSpill;

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 1.65);

          float centerFocus = pow(angleAlign, 4.0);
          float broadFocus = pow(angleAlign, 1.6);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * broadFocus + 0.82 * centerFocus);
          float fogBlend = smoothstep(15.0, 56.0, camDist);
          vec3 col = mix(waterCol, horizonMist, pow(fogBlend, 1.18));
          float waterAlpha = clamp(mix(0.30, 0.68, fresnel) + pow(fogBlend, 1.18) * 0.52, 0.30, 0.98);

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, waterAlpha);
        }
      `,
    }),
  );
  const ground = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(145, 64)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.18;
  ground.renderOrder = -1;
  group.add(ground);

  // 3. Mossy Basalt Shoreline Islets under every cherry tree
  const rockGeo = trackGeo(createShorelineRockIsletGeometry());
  const rockMat = trackMat(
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
          float moss = smoothstep(0.45, 0.85, vNormal.y) * smoothstep(0.35, 0.78, vHeight);
          vec3 basalt = vec3(0.016, 0.014, 0.024);
          vec3 mossCol = vec3(0.024, 0.056, 0.038);
          vec3 col = mix(basalt, mossCol, moss);
          float wetRim = (1.0 - smoothstep(0.0, 0.32, vHeight));
          col += uAccentDeep * wetRim * 0.06;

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

  const shoreRocks = new THREE.InstancedMesh(rockGeo, rockMat, TREE_COUNT.high);
  shoreRocks.name = 'sakura-shore-rocks';
  shoreRocks.frustumCulled = false;

  // 4. Calligraphic Sakura Tree Trunks anchored on the mossy basalt islets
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
    const rotY = side * -0.48 + (random() - 0.5) * 0.85;
    const scale = 0.86 + random() * 0.58;
    anchors.push({ x, y: -0.14, z, rotY, scale });

    dummy.position.set(x, -0.14, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, -0.16, z);
    dummy.rotation.set(0, rotY + (random() - 0.5) * 0.6, 0);
    dummy.scale.setScalar(scale * (0.95 + random() * 0.35));
    dummy.updateMatrix();
    shoreRocks.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  shoreRocks.instanceMatrix.needsUpdate = true;
  group.add(shoreRocks);
  group.add(trunks);

  // 5. 56,000 Micro-Blossom Buds forming airy painterly crowns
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
          vec2 p = (vUv - 0.5) * 2.05;
          float angle = atan(p.y, p.x);
          float petalLobe = 0.72 + 0.24 * cos(angle * 5.0 + vSeed * 6.2831);
          if (length(p) > petalLobe) discard;

          float grain = vnoise(vUv * 7.5 + vec2(vSeed * 19.0, vSeed * 11.0));
          vec3 blossomCol = vColor * (0.68 + 0.48 * grain);
          blossomCol = mix(blossomCol, uAccentDeep * 0.56, uEnvBlend * 0.72);

          vec3 holeDir = normalize(vec3(0.0, 0.22, -1.0));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rimCatch = pow(clamp(dot(-viewDir, holeDir) * 0.5 + 0.5, 0.0, 1.0), 2.4);
          vec3 col = blossomCol + mix(uAccentDeep, uAccentHot, 0.45) * rimCatch * 0.16;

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
    [-1.24, 3.08, 0.22, 1.22, 0.62],
    [1.06, 2.94, -0.24, 1.08, 0.56],
    [0.05, 3.48, 0.02, 1.28, 0.64],
    [-0.36, 3.22, 0.64, 0.96, 0.52],
  ];
  const color = new THREE.Color();
  for (let i = 0; i < TREE_BLOSSOM_COUNT.high; i += 1) {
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
    dummy.scale.setScalar((0.85 + random() * 0.55) * anchor.scale);
    dummy.updateMatrix();
    blossoms.setMatrixAt(i, dummy.matrix);

    const shellLight = rr * 0.72 + (ly - 2.4) * 0.25;
    color.setHSL(
      0.92 + random() * 0.045,
      0.44 + (1 - Math.min(1, shellLight)) * 0.34,
      0.16 + Math.min(0.48, Math.max(0, shellLight * 0.42)) + random() * 0.08,
    );
    blossoms.setColorAt(i, color);
  }
  blossoms.instanceMatrix.needsUpdate = true;
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  group.add(blossoms);

  // 6. 84,000 Water-Current Sakura Petals & Bankside Lotus Pads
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
            float notch = smoothstep(-0.25, 0.25, cos(ang + vSeed * 6.28));
            if (length(p) > (0.86 - 0.35 * (1.0 - notch) * step(0.25, length(p)))) discard;
          } else {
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
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.3 : 10.0;
    const r1 = isNear ? 22.0 : 54.0;
    let radius = 0;
    let x = 0;
    let z = 0;
    let tries = 0;
    do {
      const t = random();
      radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
      // Bias angles into graceful drifting current ribbons while keeping natural scatter
      const streamBias = Math.sin(radius * 0.35 + (i % 4) * 1.57) * 0.38;
      const angle = random() * Math.PI * 2 + streamBias;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      tries += 1;
    } while (isBehindScenicCamera(x, z) && tries < 8);
    const sc = (0.48 + random() * 0.58) * (1 + Math.max(0, (radius - 13) / 26));
    dummy.position.set(x, -0.175, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);

    const nearBank = Math.abs(x) > 5.8;
    if (nearBank && random() > 0.52) {
      color.setHSL(0.43 + random() * 0.06, 0.36 + random() * 0.16, 0.055 + random() * 0.05);
    } else {
      color.setHSL(0.92 + random() * 0.05, 0.55 + random() * 0.25, 0.20 + random() * 0.22);
    }
    pads.setColorAt(i, color);
  }
  pads.instanceMatrix.needsUpdate = true;
  if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
  group.add(pads);

  // 7. Lotus-Petaled HDR Water Lanterns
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
            col = mix(vec3(1.15, 0.42, 0.62), vec3(0.75, 0.24, 0.46), vHeight) * flicker;
          } else {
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
  const lanternTransforms: Array<{ x: number; z: number; scale: number }> = [];
  for (let i = 0; i < LANTERN_COUNT.high; i += 1) {
    const r = 4.4 + Math.sqrt(random()) * 27.0;
    const angle = random() * Math.PI * 2;
    const scale = 0.88 + random() * 0.58;
    const lx = Math.cos(angle) * r;
    const lz = Math.sin(angle) * r;
    lanternTransforms.push({ x: lx, z: lz, scale });
    dummy.position.set(lx, -0.175, lz);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    lanterns.setMatrixAt(i, dummy.matrix);
  }
  lanterns.instanceMatrix.needsUpdate = true;
  group.add(lanterns);

  // 7b. Real Mirrored 3D Underwater Reflections (sakura trunks, pink blossom crowns & lantern plumes)
  const REFLECT_COUNTS = {
    low: TREE_COUNT.low * 5 + LANTERN_COUNT.low,
    medium: TREE_COUNT.medium * 5 + LANTERN_COUNT.medium,
    high: TREE_COUNT.high * 5 + LANTERN_COUNT.high,
  } as const;
  const reflGeo = trackGeo(new THREE.SphereGeometry(1, 10, 8));
  const reflMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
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
        uniform float uClock;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.45, 0.16, 0.28);
          #endif
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float subDepth = max(0.0, -0.18 - wp.y);
          // Rippling liquid lateral shimmer proportional to water depth below surface
          wp.x += sin(wp.z * 2.6 + wp.y * 4.2 + uClock * 2.1) * (0.04 + subDepth * 0.085);
          wp.z += cos(wp.x * 2.2 - wp.y * 3.4 - uClock * 1.6) * (0.03 + subDepth * 0.055);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform float uEnvBlend;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float subDepth = max(0.0, -0.18 - vWorldPos.y);
          float rippleBreak = vnoise(vec2(vWorldPos.x * 2.4 + uClock * 0.22, vWorldPos.z * 4.8 - uClock * 0.36));
          float bandShimmer = 0.62 + 0.38 * sin(vWorldPos.z * 7.5 + rippleBreak * 4.2 + uClock * 2.3);

          vec3 col = mix(vColor, uAccentDeep * 0.65, uEnvBlend * 0.62) * (0.95 + 0.45 * rippleBreak);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float softSilhouette = pow(clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0), 1.15);
          float depthAtten = smoothstep(0.0, 0.10, subDepth) * exp(-subDepth * 0.26);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          float distFade = pow(smoothstep(22.0, 56.0, camDist), 1.2);
          col = mix(col, horizonMist, distFade);

          float alpha = softSilhouette * depthAtten * bandShimmer * (1.0 - 0.78 * distFade) * 0.86;
          if (alpha < 0.015) discard;

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const reflections = new THREE.InstancedMesh(reflGeo, reflMat, REFLECT_COUNTS.high);
  reflections.name = 'sakura-water-reflections';
  reflections.renderOrder = -6;
  reflections.frustumCulled = false;

  const populateReflectionTier = (
    idxStart: number,
    tStart: number,
    tEnd: number,
    lStart: number,
    lEnd: number,
  ): number => {
    let idx = idxStart;
    for (let t = tStart; t < tEnd; t += 1) {
      const a = anchors[t];
      // Mirrored trunk column below surface y = -0.18
      dummy.position.set(a.x, -0.18 - 1.15 * a.scale, a.z);
      dummy.rotation.set(0, a.rotY, 0);
      dummy.scale.set(0.32 * a.scale, 1.25 * a.scale, 0.32 * a.scale);
      dummy.updateMatrix();
      reflections.setMatrixAt(idx, dummy.matrix);
      color.setRGB(0.024, 0.012, 0.026);
      reflections.setColorAt(idx, color);
      idx += 1;

      // 4 mirrored blossom crowns reflected upside down under y = -0.18
      for (const crown of crownOffsets) {
        const cy = Math.cos(a.rotY);
        const sy = Math.sin(a.rotY);
        const wx = a.x + (crown[0] * cy + crown[2] * sy) * a.scale;
        const wy = -0.18 - crown[1] * 0.72 * a.scale;
        const wz = a.z + (-crown[0] * sy + crown[2] * cy) * a.scale;
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, a.rotY, 0);
        dummy.scale.set(crown[3] * 0.95 * a.scale, crown[4] * 1.15 * a.scale, crown[3] * 0.85 * a.scale);
        dummy.updateMatrix();
        reflections.setMatrixAt(idx, dummy.matrix);
        color.setRGB(0.76, 0.24, 0.44);
        reflections.setColorAt(idx, color);
        idx += 1;
      }
    }
    for (let l = lStart; l < lEnd; l += 1) {
      const lt = lanternTransforms[l];
      dummy.position.set(lt.x, -0.18 - 0.38 * lt.scale, lt.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.16 * lt.scale, 0.44 * lt.scale, 0.16 * lt.scale);
      dummy.updateMatrix();
      reflections.setMatrixAt(idx, dummy.matrix);
      color.setRGB(1.45, 0.72, 0.38);
      reflections.setColorAt(idx, color);
      idx += 1;
    }
    return idx;
  };
  let rIdx = populateReflectionTier(0, 0, TREE_COUNT.low, 0, LANTERN_COUNT.low);
  rIdx = populateReflectionTier(rIdx, TREE_COUNT.low, TREE_COUNT.medium, LANTERN_COUNT.low, LANTERN_COUNT.medium);
  populateReflectionTier(rIdx, TREE_COUNT.medium, TREE_COUNT.high, LANTERN_COUNT.medium, LANTERN_COUNT.high);
  reflections.instanceMatrix.needsUpdate = true;
  if (reflections.instanceColor) reflections.instanceColor.needsUpdate = true;
  group.add(reflections);

  // 8. Moonlit Water Sparkles + Falling 3D Sakura Petals
  const glintPos = new Float32Array(WATER_GLINT_COUNT * 3);
  const glintSeeds = new Float32Array(WATER_GLINT_COUNT);
  for (let i = 0; i < WATER_GLINT_COUNT; i += 1) {
    const r = Math.sqrt(3.6 * 3.6 + random() * (48 * 48 - 3.6 * 3.6));
    const a = -Math.PI * 0.85 + random() * Math.PI * 0.7;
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

  const petalBase = new Float32Array(FALLING_PETAL_COUNT * 3);
  const petalSeeds = new Float32Array(FALLING_PETAL_COUNT);
  for (let i = 0; i < FALLING_PETAL_COUNT; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = 2.8 + random() * 22.0;
    petalBase.set([Math.cos(angle) * r, random() * 6.5, Math.sin(angle) * r], i * 3);
    petalSeeds[i] = random();
  }
  const petalGeo = trackGeo(new THREE.BufferGeometry());
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalBase, 3));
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
        uWindMult: uniforms.uWindMult,
        uParticleA: uniforms.uParticleA,
        uParticleB: uniforms.uParticleB,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uClock;
        uniform float uWindMult;
        varying float vSeed;
        varying float vAlpha;
        void main() {
          vSeed = aSeed;
          vec3 pos = position;
          float fallRate = (0.28 + aSeed * 0.25) * max(0.5, uWindMult * 0.7);
          pos.x += sin(uClock * 0.9 + aSeed * 14.0) * 0.65 * uWindMult;
          pos.y = mod(pos.y - uClock * fallRate, 6.5) - 0.1;
          pos.z += cos(uClock * 0.7 + aSeed * 11.0) * 0.45;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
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
      if (lastTier !== tier) {
        lastTier = tier;
        shoreRocks.count = TREE_COUNT[tier];
        trunks.count = TREE_COUNT[tier];
        blossoms.count = TREE_BLOSSOM_COUNT[tier];
        pads.count = POND_PETAL_COUNT[tier];
        lanterns.count = LANTERN_COUNT[tier];
        reflections.count = REFLECT_COUNTS[tier];
        waterGlints.visible = tier !== 'low';
        petals.visible = tier !== 'low';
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
