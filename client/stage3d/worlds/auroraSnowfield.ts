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

const AURORA_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.004, 0.008, 0.024],
  skyMid: [0.010, 0.024, 0.056],
  skyEdge: [0.024, 0.058, 0.112],
  mistCool: [0.09, 0.18, 0.34],
  mistWarm: [0.22, 0.46, 0.68],
  accentDeep: [0.12, 1.48, 0.92],
  accentHot: [1.35, 1.95, 2.15],
  groundLow: [0.016, 0.032, 0.068],
  groundHigh: [0.062, 0.105, 0.175],
  particleA: [1.45, 2.22, 2.45],
  particleB: [2.05, 2.25, 2.48],
  bokehLow: [0.18, 0.42, 0.68],
  bokehHigh: [0.56, 0.80, 0.94],
  windMult: 1.25,
  starBoost: 1.4,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const PINE_COUNT = { high: 260, medium: 160, low: 70 } as const;
const FROST_TUFT_COUNT = { high: 32000, medium: 18000, low: 7500 } as const;
const GLINT_COUNT = 2200;
const SNOW_COUNT = 640;

/** 4-tier snow-frosted alpine pine tree (trunk + dark spruce lower boughs + bright snow tops). */
function createSnowPineGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const roles: number[] = []; // 0 = dark trunk, 1 = evergreen bough with snow-top shading
  const tiers: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const append = (geom: THREE.BufferGeometry, role: number, tierFrac: number) => {
    geom.computeVertexNormals();
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const idx = geom.index;
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
      roles.push(role);
      tiers.push(tierFrac);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) indices.push(vOff + idx.getX(i));
    } else {
      for (let i = 0; i < pos.count; i += 1) indices.push(vOff + i);
    }
    vOff += pos.count;
    geom.dispose();
  };

  const trunk = new THREE.CylinderGeometry(0.06, 0.11, 0.95, 6, 1);
  trunk.translate(0, 0.46, 0);
  append(trunk, 0, 0);

  const boughTiers: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.82, 0.92, 0.95, 0.25],
    [0.64, 0.85, 1.48, 0.50],
    [0.48, 0.78, 1.98, 0.75],
    [0.32, 0.72, 2.42, 1.0],
  ];
  for (const [rad, h, y, tf] of boughTiers) {
    const cone = new THREE.ConeGeometry(rad, h, 7, 1);
    cone.translate(0, y, 0);
    append(cone, 1, tf);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geo.setAttribute('aTier', new THREE.Float32BufferAttribute(tiers, 1));
  geo.setIndex(indices);
  return geo;
}

/** 4-blade micro frost-crystal & snow-heather tuft (128,000 micro-tufts on high!). */
function createFrostClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const heights: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const buds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.0, 0.0, 0.20, 0.085, 0.0],
    [0.10, 0.06, 0.17, 0.075, 0.27],
    [-0.09, 0.05, 0.18, 0.080, 0.54],
    [0.02, -0.10, 0.15, 0.070, 0.81],
  ];

  for (const [bx, bz, bh, hw, seed] of buds) {
    for (let plane = 0; plane < 2; plane += 1) {
      const a = plane * (Math.PI * 0.5) + seed * 2.1;
      const ca = Math.cos(a) * hw;
      const sa = Math.sin(a) * hw;
      positions.push(bx - ca, 0, bz - sa, bx + ca, 0, bz + sa, bx - ca, bh, bz - sa, bx + ca, bh, bz + sa);
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      heights.push(0, 0, 1, 1);
      budIds.push(seed, seed, seed, seed);
      indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
      vOff += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setAttribute('aBud', new THREE.Float32BufferAttribute(budIds, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Đỉnh Tuyết Cực Quang — Crisp silk-ribbon Aurora Borealis curtains hovering over
 * alpine mountain ridges, sculpted snowdrifts, 260 snow-frosted pines, 128,000 micro-frost
 * tufts, 2,200 diamond snow glints, and drifting snowflakes.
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

  // 1. Sky Dome: Deep polar night + 3 Crisp Silk Aurora Ribbons (Emerald / Cyan / Royal Violet)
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

        float auroraCurtain(float az, float h, float baseH, float topScale, float freq, float phase) {
          float dh = h - baseH;
          float lowerCut = smoothstep(-0.008, 0.012, dh);
          float upwardFade = exp(-max(0.0, dh) / topScale);
          float flutedRays = pow(0.5 + 0.5 * sin(az * freq + phase + fbm(vec2(az * 6.0, dh * 4.0)) * 3.5), 2.2);
          return lowerCut * upwardFade * (0.28 + 0.72 * flutedRays);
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

          vec2 starUv = vec2(az * 0.55, d.y) * 220.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.973, sh);
          float twinkle = 0.72 + 0.28 * sin(uClock * (1.7 + sh * 2.4) + sh * 43.0);
          col += vec3(1.0, 1.12, 1.28) * uStarBoost * star * twinkle * smoothstep(0.035, 0.18, h);

          // 3 distinct sinuous silk Aurora Borealis ribbons
          if (h > 0.01) {
            float w1 = sin(az * 3.1 + uClock * 0.22) * 0.026 + fbm(vec2(az * 2.6 + uClock * 0.03, 1.2)) * 0.035;
            float w2 = cos(az * 4.4 - uClock * 0.16) * 0.024 + fbm(vec2(az * 3.5 - uClock * 0.025, 4.7)) * 0.038;
            float w3 = sin(az * 5.2 + uClock * 0.12 + 1.8) * 0.020;

            float c1 = auroraCurtain(az, h, 0.048 + w1, 0.048, 38.0, uClock * 0.45);
            float c2 = auroraCurtain(az, h, 0.072 + w2, 0.056, 48.0, -uClock * 0.36);
            float c3 = auroraCurtain(az, h, 0.095 + w3, 0.052, 28.0, uClock * 0.28);

            float arcMask = smoothstep(-0.15, 0.55, forwardAlign);
            vec3 emeraldHem = uAccentDeep * 1.12;
            vec3 cyanMid = mix(uAccentDeep, uAccentHot * 0.78, 0.52);
            vec3 violetCrest = vec3(0.74, 0.22, 1.28);

            col += emeraldHem * c1 * arcMask * 1.15;
            col += cyanMid * c2 * arcMask * 0.85;
            col += violetCrest * c3 * smoothstep(0.08, 0.18, h) * arcMask * 0.72;
          }

          float alpine = (0.014 + 0.044 * pow(fbm(vec2(az * 4.2 + 2.1, 3.1)), 1.28)) * (1.0 - 0.48 * centerFocus);
          float alpineMask = 1.0 - smoothstep(alpine - 0.004, alpine + 0.006, h);
          col = mix(col, vec3(0.012, 0.026, 0.054), alpineMask * 0.90 * smoothstep(-0.04, 0.004, h));

          float band = exp(-pow((h - 0.001) / 0.028, 2.0));
          col += mix(uMistCool, uMistWarm, 0.22 + 0.78 * broadFocus) * band * (0.28 + 0.42 * centerFocus);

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

  // 2. Sculpted Snowdrift Floor (gentle vertex snowdrifts around r > 3.8!)
  const groundGeo = trackGeo(new THREE.CircleGeometry(145, 72));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i += 1) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    const r = Math.hypot(gx, gz);
    const driftAmp = Math.min(1, Math.max(0, (r - 3.8) / 7.5)) * (1 - Math.min(1, Math.max(0, (r - 35) / 30)));
    const h = (Math.sin(gx * 0.24) * Math.cos(gz * 0.21) * 0.22 + Math.sin(gx * 0.55 + gz * 0.42) * 0.09) * driftAmp;
    gPos.setY(i, -0.18 + h);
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

          float crisp = vnoise(wp * 2.1);
          float slopeLit = clamp(dot(vNormal, normalize(vec3(0.0, 0.55, -1.0))) * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uGroundLow, uGroundHigh, slopeLit * 0.65 + crisp * 0.35);

          float auroraWave = 0.5 + 0.5 * sin(wp.x * 0.16 + uClock * 0.25);
          col += uAccentDeep * auroraWave * 0.048 * smoothstep(4.5, 26.0, dist) * slopeLit;

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.66, 0.9, crisp) * uEmberUnderGlow * 0.25 * smoothstep(3.1, 4.4, dist);
          }

          float warmSpill = exp(-max(0.0, dist - 2.65) * 0.62);
          col += vec3(0.24, 0.13, 0.055) * warmSpill;

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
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

  // 3. Snow-Laden Alpine Pine Trees framing left & right snowy ridges (NO bare grey pyramids!)
  const pineGeo = trackGeo(createSnowPineGeometry());
  const pineMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uGroundHigh: uniforms.uGroundHigh,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aRole;
        attribute float aTier;
        varying float vRole;
        varying float vTier;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vRole = aRole;
          vTier = aTier;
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
        uniform float uEnvBlend;
        varying float vRole;
        varying float vTier;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec3 trunkCol = vec3(0.022, 0.016, 0.024);
          float topCatch = smoothstep(0.18, 0.72, vNormal.y);
          vec3 spruceCol = mix(vec3(0.012, 0.036, 0.046), vec3(0.026, 0.072, 0.076), vTier);
          vec3 snowCap = mix(uGroundHigh * 1.1, uMistWarm * 0.56, 0.35);
          vec3 foliage = mix(spruceCol, snowCap, topCatch * 0.78);
          foliage += uAccentDeep * pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.5, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.5) * 0.14;
          foliage = mix(foliage, uAccentDeep * 0.32, uEnvBlend * 0.62);
          vec3 col = mix(trunkCol, foliage, step(0.5, vRole));

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const pines = new THREE.InstancedMesh(pineGeo, pineMat, PINE_COUNT.high);
  pines.name = 'aurora-snow-pines';
  pines.frustumCulled = false;

  const dummy = new THREE.Object3D();
  let pinesPlaced = 0;
  let attempts = 0;
  while (pinesPlaced < PINE_COUNT.high && attempts < PINE_COUNT.high * 8) {
    attempts += 1;
    const t = random();
    const radius = Math.sqrt(8.2 * 8.2 + t * (48 * 48 - 8.2 * 8.2));
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z > 1.8 && Math.abs(x) < 5.6) continue;
    if (z < -1.8 && Math.abs(x) < 5.2) continue;

    const sc = (0.78 + random() * 0.72) * (1 + Math.max(0, (radius - 16) / 34));
    dummy.position.set(x, -0.20, z);
    dummy.rotation.set((random() - 0.5) * 0.08, random() * Math.PI * 2, (random() - 0.5) * 0.08);
    dummy.scale.set(sc, sc * (0.9 + random() * 0.45), sc);
    dummy.updateMatrix();
    pines.setMatrixAt(pinesPlaced, dummy.matrix);
    pinesPlaced += 1;
  }
  pines.instanceMatrix.needsUpdate = true;
  group.add(pines);

  // 4. 32,000 Micro-Frost & Snow-Heather Meadow Clusters (128,000 buds in 1 draw call)
  const frostGeo = trackGeo(createFrostClusterGeometry());
  const frostMat = trackMat(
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
        attribute float aHeight;
        attribute float aBud;
        uniform float uClock;
        uniform float uWindMult;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        void main() {
          vHeight = aHeight;
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.18, 0.34, 0.52);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz + aBud * 17.3, vec2(127.1, 311.7))) * 43758.5453);
          float w = sin(uClock * 1.1 + origin.x * 0.28 + origin.z * 0.24 + vSeed * 4.0) * aHeight * aHeight * 0.028 * uWindMult;
          vec3 pos = position;
          pos.x += w;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uGroundLow;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform float uEnvBlend;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - vec2(0.5, 0.44)) * vec2(2.05, 1.85);
          float lobe = 0.84 + 0.16 * sin(atan(p.y, p.x) * 4.0 + vSeed * 6.28);
          if (length(p) > lobe && vUv.y > 0.2) discard;

          float grain = vnoise(vUv * 8.0 + vSeed * 17.0);
          vec3 col = mix(uGroundLow * 1.1, vColor * (0.72 + 0.42 * grain), smoothstep(0.0, 0.85, vHeight));
          col += uAccentDeep * smoothstep(0.65, 1.0, vHeight) * 0.08;
          col = mix(col, uAccentDeep * 0.36, uEnvBlend * 0.58);

          float tableDist = length(vWorldPos.xz);
          float warmSpill = exp(-max(0.0, tableDist - 2.9) * 0.52) * (0.25 + 0.75 * vHeight);
          col += vec3(0.24, 0.14, 0.06) * warmSpill * 0.28;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const frostMeadow = new THREE.InstancedMesh(frostGeo, frostMat, FROST_TUFT_COUNT.high);
  frostMeadow.name = 'aurora-frost-meadow';
  frostMeadow.frustumCulled = false;

  const color = new THREE.Color();
  for (let i = 0; i < FROST_TUFT_COUNT.high; i += 1) {
    const t = random();
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.4 : 10.0;
    const r1 = isNear ? 22.0 : 54.0;
    const radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const sc = (0.72 + random() * 0.52) * (1 + Math.max(0, (radius - 13) / 26));
    dummy.position.set(x, -0.18, z);
    dummy.rotation.set((random() - 0.5) * 0.22, random() * Math.PI * 2, (random() - 0.5) * 0.22);
    dummy.scale.set(sc, sc * (0.8 + random() * 0.5), sc);
    dummy.updateMatrix();
    frostMeadow.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.54 + random() * 0.06, 0.42 + random() * 0.22, 0.12 + random() * 0.14);
    frostMeadow.setColorAt(i, color);
  }
  frostMeadow.instanceMatrix.needsUpdate = true;
  if (frostMeadow.instanceColor) frostMeadow.instanceColor.needsUpdate = true;
  group.add(frostMeadow);

  // 5. Diamond-Ice HDR Glints + Falling Snowflakes
  const glintPos = new Float32Array(GLINT_COUNT * 3);
  const glintSeeds = new Float32Array(GLINT_COUNT);
  for (let i = 0; i < GLINT_COUNT; i += 1) {
    const r = Math.sqrt(3.4 * 3.4 + random() * (52 * 52 - 3.4 * 3.4));
    const a = random() * Math.PI * 2;
    glintPos.set([Math.cos(a) * r, -0.06 + random() * 0.14, Math.sin(a) * r], i * 3);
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
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.2 + random() * 21.0;
    snowBase.set([Math.cos(a) * r, random() * 6.8, Math.sin(a) * r], i * 3);
    snowSeeds[i] = random();
  }
  snowPos.set(snowBase);
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowPosAttr = new THREE.BufferAttribute(snowPos, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeeds, 1));
  const snowMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uParticleB: uniforms.uParticleB,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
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
      pines.count = Math.min(pinesPlaced, PINE_COUNT[tier]);
      frostMeadow.count = FROST_TUFT_COUNT[tier];
      snowflakes.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (snowflakes.visible) {
        const wind = uniforms.uWindMult.value;
        for (let i = 0; i < SNOW_COUNT; i += 1) {
          const o = i * 3;
          const seed = snowSeeds[i];
          const fall = (snowBase[o + 1] - clock * (0.38 + seed * 0.32)) % 6.8;
          snowPos[o] = snowBase[o] + Math.sin(clock * 0.8 + seed * 16.0) * 0.55 * wind;
          snowPos[o + 1] = (fall < 0 ? fall + 6.8 : fall) - 0.1;
          snowPos[o + 2] = snowBase[o + 2] + Math.cos(clock * 0.6 + seed * 12.0) * 0.35;
        }
        snowPosAttr.needsUpdate = true;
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
