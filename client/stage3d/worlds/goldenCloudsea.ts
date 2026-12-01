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

const CLOUDSEA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.018, 0.012, 0.042],
  skyMid: [0.082, 0.036, 0.076],
  skyEdge: [0.215, 0.098, 0.068],
  mistCool: [0.22, 0.14, 0.30],
  mistWarm: [0.98, 0.60, 0.36],
  accentDeep: [1.62, 0.62, 0.14],
  accentHot: [2.25, 1.68, 0.84],
  groundLow: [0.068, 0.042, 0.095],
  groundHigh: [0.465, 0.300, 0.205],
  particleA: [2.28, 1.65, 0.82],
  particleB: [2.38, 1.98, 1.38],
  bokehLow: [0.58, 0.32, 0.26],
  bokehHigh: [0.96, 0.72, 0.44],
  windMult: 0.85,
  starBoost: 0.65,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const PEAK_COUNT = { high: 16, medium: 10, low: 6 } as const;
const CLIFF_PINE_COUNT = { high: 3200, medium: 1800, low: 800 } as const;
const CLOUD_BANK_COUNT = { high: 3000, medium: 1700, low: 750 } as const;
const QI_MOTE_COUNT = 1400;

const XIANXIA_SUB_PILLARS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0.0, 0.0, 0.92, 2.05, 8.8],
  [-1.45, 0.45, 0.62, 1.48, 6.2],
  [1.38, -0.35, 0.56, 1.36, 5.4],
];

function appendPart(
  geom: THREE.BufferGeometry,
  positions: number[],
  normals: number[],
  heights: number[],
  indices: number[],
  vOff: number,
): number {
  geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const idx = geom.index;
  for (let i = 0; i < pos.count; i += 1) {
    const py = pos.getY(i);
    positions.push(pos.getX(i), py, pos.getZ(i));
    normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
    heights.push(Math.min(1, Math.max(0, (py + 1.2) / 9.8)));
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

/** Sculpted Zhangjiajie/Xianxia sandstone karst cliff pillars with craggy strata & flat plateaus for separate instanced pines. */
function createXianxiaCliffPillarGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  for (const [ox, oz, rTop, rBot, h] of XIANXIA_SUB_PILLARS) {
    const col = new THREE.CylinderGeometry(rTop, rBot, h, 14, 10);
    col.translate(ox, h * 0.5 - 1.2, oz);
    const pos = col.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const frac = Math.min(1, Math.max(0, (py + 1.2) / h));
      const strata = 1.0 + 0.14 * Math.sin(py * 2.2) + 0.16 * Math.sin(Math.atan2(pz - oz, px - ox) * 5.0 + frac * 2.0);
      const nx = ox + (px - ox) * strata;
      const nz = oz + (pz - oz) * strata;
      pos.setXYZ(i, nx, py, nz);
    }
    vOff = appendPart(col, positions, normals, heights, indices, vOff);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

/** Shaggy crossed bonsai-pine needle tuft for perched Xianxia cliff-top pines. */
function createShaggyPineClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const tops: number[] = [];
  const buds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const cards: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0.0, 0.06, 0.0, 0.24, 0.16, 0.0],
    [0.0, 0.06, 0.0, 0.24, 0.16, Math.PI * 0.5],
    [0.08, 0.12, 0.04, 0.19, 0.13, Math.PI * 0.25],
    [-0.08, 0.10, -0.04, 0.19, 0.13, -Math.PI * 0.25],
  ];
  for (let c = 0; c < cards.length; c += 1) {
    const [ox, oy, oz, w, h, rotY] = cards[c];
    const ca = Math.cos(rotY);
    const sa = Math.sin(rotY);
    const hw = w * 0.5;
    const hh = h * 0.5;
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [-hw, -hh, 0, 0],
      [hw, -hh, 1, 0],
      [hw, hh, 1, 1],
      [-hw, hh, 0, 1],
    ];
    for (const [lx, ly, u, v] of corners) {
      positions.push(ox + lx * ca, oy + ly, oz - lx * sa);
      uvs.push(u, v);
      tops.push(v);
      buds.push(c);
    }
    indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aTop', new THREE.Float32BufferAttribute(tops, 1));
  geo.setAttribute('aBud', new THREE.Float32BufferAttribute(buds, 1));
  geo.setIndex(indices);
  return geo;
}

function createCloudClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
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
    sph.computeVertexNormals();
    const pos = sph.attributes.position;
    const norm = sph.attributes.normal;
    const idx = sph.index!;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      positions.push(pos.getX(i), y, pos.getZ(i));
      normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
      heights.push(Math.min(1, Math.max(0, (y + 0.32) / 0.85)));
    }
    for (let i = 0; i < idx.count; i += 1) indices.push(vOff + idx.getX(i));
    vOff += pos.count;
    sph.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Biển Mây Bồng Lai — Sculpted Zhangjiajie sandstone cliff pillars crowned with tiny
 * immortal pines, gilded golden-hour cloud billows with deep amethyst shadow valleys,
 * sunlit cirrus wisps, radial god-rays, and 1,400 ascending golden qi motes.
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
  let lastTier: ReturnType<typeof resolveQualityTier> | null = null;

  // 1. Sky Dome: Golden Sunrise + Diagonal Crepuscular God-Rays + Rose-Gold Cirrus Streaks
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

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.02, 0.22, h));
          col = mix(col, uSkyZenith, smoothstep(0.18, 0.58, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.2);
          float broadFocus = pow(forwardAlign, 1.7);

          vec2 starUv = vec2(az * 0.55, d.y) * 195.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.982, sh);
          col += vec3(1.1, 1.0, 0.9) * uStarBoost * star * smoothstep(0.18, 0.44, h);

          // High-altitude sunlit rose-gold cirrus cloud ribbons across the dawn sky
          float cirrus = fbm(vec2(az * 3.8 + uClock * 0.012, h * 24.0));
          float cirrusBand = exp(-pow((h - 0.14) / 0.085, 2.0)) * smoothstep(0.42, 0.85, cirrus);
          col += mix(uSkyMid * 1.4, uMistWarm * 0.45, broadFocus) * cirrusBand * 0.42;

          if (d.z < -0.15) {
            vec3 sunDir = normalize(vec3(0.0, 0.064, -1.0));
            vec3 right = vec3(1.0, 0.0, 0.0);
            vec3 up = normalize(cross(right, sunDir));
            float denom = max(0.25, dot(d, sunDir));
            vec2 sp = vec2(dot(d, right), dot(d, up)) / denom;
            float sr = length(sp);
            float sa = atan(sp.y, sp.x);

            float sunDisc = 1.0 - smoothstep(0.050, 0.058, sr);
            float corona = exp(-sr * 12.0);
            float broadGlow = exp(-sr * 3.0);
            float rays1 = pow(0.5 + 0.5 * sin(sa * 12.0 + uClock * 0.08), 2.6);
            float rays2 = pow(0.5 + 0.5 * cos(sa * 7.0 - uClock * 0.05), 2.2);
            float godRays = (0.30 + 0.70 * (rays1 * 0.65 + rays2 * 0.35)) * exp(-sr * 1.45);

            col += uAccentDeep * broadGlow * 0.42 * smoothstep(-0.08, 0.03, h);
            col += uAccentHot * godRays * 0.46 * smoothstep(-0.02, 0.08, h);
            col += uAccentHot * corona * 0.68 * smoothstep(-0.08, 0.02, h);
            vec3 solarDisc = mix(uAccentDeep * 1.4, uAccentHot, smoothstep(0.056, 0.012, sr));
            col = mix(col, solarDisc, sunDisc * smoothstep(-0.06, -0.01, h));
          }

          float spires = (0.012 + 0.044 * pow(fbm(vec2(az * 4.6 + 3.2, 2.7)), 1.45)) * (1.0 - 0.58 * centerFocus);
          float spireMask = 1.0 - smoothstep(spires - 0.006, spires + 0.008, h);
          col = mix(col, uMistCool * 0.44 + uAccentDeep * 0.12, spireMask * 0.74 * smoothstep(-0.04, 0.005, h));

          float horizonBand = exp(-pow((h - 0.001) / 0.032, 2.0));
          col += mix(uMistCool, uMistWarm, 0.24 + 0.76 * broadFocus) * horizonBand * (0.28 + 0.44 * centerFocus);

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

  // 2. Sculpted Cloud Sea Underlayer
  const groundGeo = trackGeo(new THREE.CircleGeometry(145, 80));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i += 1) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    const r = Math.hypot(gx, gz);
    const amp = Math.min(1, Math.max(0, (r - 3.6) / 6.0));
    const h = (Math.sin(gx * 0.28 + gz * 0.18) * 0.18 + Math.cos(gx * 0.16 - gz * 0.31) * 0.14) * amp;
    gPos.setY(i, -0.44 + h);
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

          float billows = fbm(wp * 0.24 + vec2(uClock * 0.025, -uClock * 0.014));
          float wisps = fbm(wp * 0.56 - vec2(uClock * 0.018, uClock * 0.022));
          float crest = smoothstep(0.18, 0.76, billows * 0.65 + wisps * 0.35);
          float rim = clamp(dot(vNormal, normalize(vec3(0.0, 0.45, -1.0))) * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uGroundLow, uGroundHigh, crest * 0.72 + rim * 0.28);

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.65, 0.9, wisps) * uEmberUnderGlow * 0.25 * smoothstep(3.2, 5.0, dist);
          }

          float sunSpill = exp(-pow(wp.x / (3.2 + dist * 0.18), 2.0)) * smoothstep(4.0, 22.0, -wp.y);
          col += uAccentDeep * sunSpill * 0.20 * (0.4 + 0.6 * crest);

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 56.0, camDist), 1.18));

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

  // 3. Sculpted Zhangjiajie / Xianxia Karst Cliff Pillars crowned with tiny ancient pines
  const peakGeo = trackGeo(createXianxiaCliffPillarGeometry());
  const peakMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uAccentHot: uniforms.uAccentHot,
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
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform vec3 uAccentHot;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          // Procedural vertical rock fissure & cliff strata grain
          float strata = vnoise(vec2(vWorldPos.x * 1.4 + vWorldPos.z * 1.4, vWorldPos.y * 2.8));
          float sunSide = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.35, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.4);
          float sideEdge = pow(1.0 - abs(vNormal.y), 1.5) * sunSide;

          vec3 col = mix(vec3(0.022, 0.012, 0.036), uGroundLow * 0.85, 0.45 * strata);
          col += mix(uAccentDeep, uAccentHot * 0.72, 0.35) * sideEdge * (0.24 + 0.42 * vHeight);

          float cloudBaseMist = 1.0 - smoothstep(0.0, 0.38, vHeight);
          col = mix(col, uMistWarm * 0.50, cloudBaseMist * 0.78);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(20.0, 58.0, camDist), 1.25));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, PEAK_COUNT.high);
  peaks.name = 'cloudsea-immortal-peaks';
  peaks.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const peakAnchors: Array<{ x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < PEAK_COUNT.high; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const band = Math.floor(i / 2);
    const x = side * (10.5 + (band % 4) * 6.0 + random() * 3.5);
    const z = -15.5 - band * 4.2 + (random() - 0.5) * 3.0;
    const sc = 0.82 + random() * 0.72;
    const sy = sc * (0.88 + random() * 0.45);
    const rotY = random() * Math.PI * 2;
    peakAnchors.push({ x, y: -0.45, z, rotY, sx: sc, sy, sz: sc });
    dummy.position.set(x, -0.45, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sc, sy, sc);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  group.add(peaks);

  // 3b. 4,800 Shaggy Cliff-Top Immortal Bonsai Pine Clusters perched on pillar summits
  const cliffPineGeo = trackGeo(createShaggyPineClusterGeometry());
  const cliffPineMat = trackMat(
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
            vColor = vec3(0.02, 0.055, 0.042);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz + aBud * 13.7, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 1.1 + origin.x * 0.35 + vSeed * 8.0) * 0.025 * uWindMult;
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
        varying float vTop;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - 0.5) * 2.05;
          float ang = atan(p.y, p.x);
          float needles = 0.65 + 0.30 * abs(sin(ang * 8.0 + vSeed * 6.2831));
          if (length(p) > needles) discard;

          float grain = vnoise(vUv * 8.5 + vSeed * 17.0);
          vec3 sunRim = mix(uAccentDeep, uAccentHot * 0.78, 0.42);
          vec3 col = vColor * (0.68 + 0.48 * grain) + sunRim * smoothstep(0.45, 1.0, vTop) * 0.16;
          col = mix(col, uAccentDeep * 0.36, uEnvBlend * 0.58);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(20.0, 58.0, camDist), 1.25));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const cliffPines = new THREE.InstancedMesh(cliffPineGeo, cliffPineMat, CLIFF_PINE_COUNT.high);
  cliffPines.name = 'cloudsea-cliff-pines';
  cliffPines.frustumCulled = false;

  const color = new THREE.Color();
  for (let i = 0; i < CLIFF_PINE_COUNT.high; i += 1) {
    const peakLimit = i < CLIFF_PINE_COUNT.low
      ? PEAK_COUNT.low
      : i < CLIFF_PINE_COUNT.medium
        ? PEAK_COUNT.medium
        : PEAK_COUNT.high;
    const anchor = peakAnchors[i % peakLimit];
    const [ox, oz, rTop, , h] = XIANXIA_SUB_PILLARS[Math.floor(i / peakLimit) % XIANXIA_SUB_PILLARS.length];
    const rad = Math.sqrt(random()) * rTop * 0.88;
    const ang = random() * Math.PI * 2;
    const lx = ox + Math.cos(ang) * rad;
    const lz = oz + Math.sin(ang) * rad;
    const ly = h - 1.18 + random() * 0.52 * (1.0 - rad / Math.max(0.1, rTop * 1.1));

    const cy = Math.cos(anchor.rotY);
    const syRot = Math.sin(anchor.rotY);
    const wx = anchor.x + (lx * cy + lz * syRot) * anchor.sx;
    const wy = anchor.y + ly * anchor.sy;
    const wz = anchor.z + (-lx * syRot + lz * cy) * anchor.sz;

    dummy.position.set(wx, wy, wz);
    dummy.rotation.set((random() - 0.5) * 0.4, random() * Math.PI * 2, (random() - 0.5) * 0.4);
    dummy.scale.setScalar((0.78 + random() * 0.62) * anchor.sx);
    dummy.updateMatrix();
    cliffPines.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.41 + random() * 0.06, 0.36 + random() * 0.18, 0.045 + random() * 0.065);
    cliffPines.setColorAt(i, color);
  }
  cliffPines.instanceMatrix.needsUpdate = true;
  if (cliffPines.instanceColor) cliffPines.instanceColor.needsUpdate = true;
  group.add(cliffPines);

  // 4. 6,800 Soft-Feathered 3D Cloud Sea Banks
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
        uAccentHot: uniforms.uAccentHot,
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
          pos.x += sin(uClock * 0.22 * uWindMult + seed * 14.0) * 0.30;
          pos.y += cos(uClock * 0.35 + seed * 18.0) * 0.045;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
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
        varying float vHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float topRim = clamp(vNormal.y * 0.5 + 0.5, 0.0, 1.0);
          float backLit = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.35, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float edgeSoft = pow(clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0), 1.30);
          float baseFade = smoothstep(0.06, 0.46, vHeight);

          float wispNoise = fbm(vWorldPos.xz * 0.42 + vec2(uClock * 0.05, -uClock * 0.03) + vWorldPos.y * 0.75);
          float erode = smoothstep(0.22, 0.72, wispNoise * 0.68 + vHeight * 0.38);
          vec3 sunDir = normalize(vec3(0.0, 0.24, -1.0));
          float forwardScatter = pow(clamp(dot(viewDir, -sunDir), 0.0, 1.0), 3.0);

          vec3 shadowCol = mix(uGroundLow, uMistCool * 0.56, 0.45);
          vec3 litCol = mix(uGroundHigh * 1.18, uMistWarm * 0.52, topRim * 0.58);
          vec3 col = mix(shadowCol, litCol, smoothstep(0.14, 0.92, vHeight * 0.65 + topRim * 0.35));
          col += mix(uAccentDeep, uAccentHot, 0.62) * (backLit * 0.22 + forwardScatter * (1.0 - edgeSoft * 0.65) * smoothstep(0.32, 0.95, wispNoise) * 0.34);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          float distFade = pow(smoothstep(14.0, 52.0, camDist), 1.18);
          col = mix(col, horizonMist, distFade);

          float alpha = baseFade * edgeSoft * erode * (1.0 - 0.55 * distFade) * 0.86;
          if (alpha < 0.018) discard;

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

  for (let i = 0; i < CLOUD_BANK_COUNT.high; i += 1) {
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.55 : 10.0;
    const r1 = isNear ? 24.0 : 58.0;
    let radius = 0;
    let x = 0;
    let z = 0;
    let tries = 0;
    do {
      const t = random();
      radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
      const angle = random() * Math.PI * 2;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      tries += 1;
    } while (isBehindScenicCamera(x, z) && tries < 8);
    const sc = (0.98 + random() * 1.15) * (1 + Math.max(0, (radius - 11) / 22));
    dummy.position.set(x, -0.56 + random() * 0.32, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.4, sc * (0.58 + random() * 0.36), sc * 1.1);
    dummy.updateMatrix();
    cloudBanks.setMatrixAt(i, dummy.matrix);
  }
  cloudBanks.instanceMatrix.needsUpdate = true;
  group.add(cloudBanks);

  // 5. 1,400 Rising Golden Qi & Sunlit Dust Motes
  const moteBase = new Float32Array(QI_MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(QI_MOTE_COUNT);
  for (let i = 0; i < QI_MOTE_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.4 + random() * 26.0;
    moteBase.set([Math.cos(a) * r, -0.2 + random() * 5.0, Math.sin(a) * r], i * 3);
    moteSeeds[i] = random();
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(moteBase, 3));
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
          vec3 pos = position;
          pos.x += sin(uClock * 0.36 + aSeed * 15.0) * 0.38;
          pos.y = mod(pos.y + 0.2 + uClock * (0.18 + aSeed * 0.16), 5.0) - 0.2;
          pos.z += cos(uClock * 0.28 + aSeed * 11.0) * 0.35;
          vPulse = 0.4 + 0.6 * sin(uClock * 1.4 + aSeed * 53.0);
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = clamp((24.0 + aSeed * 14.0) / max(2.0, -mvPos.z), 2.0, 7.8);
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
          float alpha = pow(1.0 - r, 2.2) * vPulse * 0.82;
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
      if (lastTier !== tier) {
        lastTier = tier;
        peaks.count = PEAK_COUNT[tier];
        cliffPines.count = CLIFF_PINE_COUNT[tier];
        cloudBanks.count = CLOUD_BANK_COUNT[tier];
        motes.visible = tier !== 'low';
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
