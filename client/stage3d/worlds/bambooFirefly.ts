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

const BAMBOO_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.004, 0.012, 0.016],
  skyMid: [0.010, 0.032, 0.036],
  skyEdge: [0.026, 0.064, 0.060],
  mistCool: [0.07, 0.15, 0.14],
  mistWarm: [0.18, 0.38, 0.32],
  accentDeep: [0.36, 0.94, 0.72],
  accentHot: [1.85, 2.22, 1.96],
  groundLow: [0.004, 0.012, 0.009],
  groundHigh: [0.015, 0.042, 0.026],
  particleA: [2.62, 2.75, 0.82],
  particleB: [1.55, 2.65, 1.15],
  bokehLow: [0.14, 0.42, 0.32],
  bokehHigh: [0.46, 0.82, 0.66],
  windMult: 1.0,
  starBoost: 1.15,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const BAMBOO_COUNT = { high: 520, medium: 320, low: 160 } as const;
const LEAF_FAN_COUNT = { high: 10000, medium: 5500, low: 2400 } as const;
const FERN_COUNT = { high: 14000, medium: 7500, low: 3200 } as const;
const HERO_FIREFLY_COUNT = { high: 320, medium: 200, low: 90 } as const;
const GROUND_MIST_COUNT = { high: 90, medium: 55, low: 24 } as const;
const AMBIENT_FIREFLY_COUNT = 1400;

interface StalkTransform {
  x: number;
  z: number;
  rotX: number;
  rotZ: number;
  scaleY: number;
}

function createBambooCulmGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.046, 0.074, 5.5, 7, 8);
  geo.translate(0, 2.75, 0);
  const pos = geo.attributes.position;
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    heights[i] = Math.min(1, Math.max(0, pos.getY(i) / 5.5));
  }
  geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
  return geo;
}

function createBambooLeafFanGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  for (let p = 0; p < 2; p += 1) {
    const yaw = p * 1.15 - 0.55;
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    const len = 0.72;
    const halfH = 0.24;
    positions.push(
      0, -halfH * 0.55, 0,
      ca * len, -halfH, sa * len,
      0, halfH * 0.65, 0,
      ca * len, halfH * 0.55, sa * len,
    );
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Outward-arching curved fern & woodland grass frond clusters (ZERO spiky vertical triangles!). */
function createArchingFernClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const heights: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const fronds: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0.0, 0.0, 0.19, 0.082, 0.11, 0.0],
    [0.10, 0.07, 0.16, 0.074, 0.10, 0.27],
    [-0.09, 0.06, 0.17, 0.078, 0.10, 0.54],
    [0.02, -0.10, 0.15, 0.070, 0.09, 0.81],
  ];

  for (const [bx, bz, bh, hw, archOut, seed] of fronds) {
    for (let plane = 0; plane < 2; plane += 1) {
      const a = plane * (Math.PI * 0.5) + seed * 2.1;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Bend tip gently outward perpendicular to blade plane for natural drooping fern silhouette
      const outX = -sa * archOut;
      const outZ = ca * archOut;
      const midY = bh * 0.58;
      positions.push(
        bx - hw * ca, 0, bz - hw * sa,
        bx + hw * ca, 0, bz + hw * sa,
        bx - hw * 0.72 * ca + outX * 0.45, midY, bz - hw * 0.72 * sa + outZ * 0.45,
        bx + hw * 0.72 * ca + outX * 0.45, midY, bz + hw * 0.72 * sa + outZ * 0.45,
        bx - hw * 0.28 * ca + outX, bh, bz - hw * 0.28 * sa + outZ,
        bx + hw * 0.28 * ca + outX, bh, bz + hw * 0.28 * sa + outZ,
      );
      uvs.push(0, 0, 1, 0, 0, 0.55, 1, 0.55, 0, 1, 1, 1);
      heights.push(0, 0, 0.55, 0.55, 1, 1);
      budIds.push(seed, seed, seed, seed, seed, seed);
      indices.push(
        vOff, vOff + 1, vOff + 3,
        vOff, vOff + 3, vOff + 2,
        vOff + 2, vOff + 3, vOff + 5,
        vOff + 2, vOff + 5, vOff + 4,
      );
      vOff += 6;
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
 * Trúc Lâm Đom Đóm — Ink-wash Guilin karst mountain ridges with silver-jade mist,
 * diagonal moonbeam shafts, clumped swaying bamboo groves with 20,000 leaf sprays,
 * 176,000 soft arching velvet fern blades, and luminous dual-layer HDR fireflies.
 */
export function createBambooFireflyWorld(): ScenicWorld {
  const group = new THREE.Group();
  group.name = 'scenic-bamboo-firefly';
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

  const random = createSeededRandom(55129);
  const uniforms = createScenicMoodUniforms(BAMBOO_BASE_MOOD);
  let targetMood: ScenicMoodState = BAMBOO_BASE_MOOD;
  let lastTime: number | null = null;
  let lastTier: ReturnType<typeof resolveQualityTier> | null = null;

  // 1. Sky Dome: Crescent Moon + Crisp Karst Peaks + Diagonal Moonbeams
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
          col = mix(col, uSkyZenith, smoothstep(0.14, 0.54, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.2);
          float broadFocus = pow(forwardAlign, 1.8);

          vec2 starUv = vec2(az * 0.55, d.y) * 200.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.12, sd)) * step(0.976, sh);
          float twinkle = 0.7 + 0.3 * sin(uClock * (1.4 + sh * 2.4) + sh * 33.0);
          col += vec3(1.05, 1.2, 1.12) * uStarBoost * star * twinkle * smoothstep(0.05, 0.20, h);

          if (d.z < -0.15) {
            vec3 moonDir = normalize(vec3(0.035, 0.076, -1.0));
            vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
            vec3 up = normalize(cross(moonDir, right));
            float denom = max(0.25, dot(d, moonDir));
            vec2 mp = vec2(dot(d, right), dot(d, up)) / denom;

            float outerDisc = 1.0 - smoothstep(0.054, 0.058, length(mp));
            float cutDisc = 1.0 - smoothstep(0.048, 0.052, length(mp - vec2(0.021, 0.015)));
            float crescent = clamp(outerDisc - cutDisc, 0.0, 1.0);
            float halo = exp(-length(mp) * 12.5);
            col += uAccentDeep * halo * 0.30;
            col = mix(col, uAccentHot * 1.15, crescent * smoothstep(-0.06, -0.02, mp.y));

            // Diagonal moonbeam light shafts streaming softly through the misty forest sky
            float rayCoord = az * 11.0 - h * 6.5;
            float shafts = pow(0.5 + 0.5 * sin(rayCoord + sin(uClock * 0.08 + az * 3.0) * 0.4), 3.0);
            col += mix(uMistCool, uAccentDeep, 0.35) * shafts * exp(-h * 5.0) * broadFocus * 0.12;
          }

          float valleyDip = 1.0 - 0.58 * centerFocus;
          float peakFar = (0.044 + 0.098 * pow(fbm(vec2(az * 2.5 + 0.8, 1.3)), 1.35)) * valleyDip;
          float peakMid = (0.018 + 0.065 * pow(fbm(vec2(az * 4.1 - 1.9, 3.8)), 1.3)) * valleyDip;
          float peakNear = (0.004 + 0.036 * fbm(vec2(az * 5.8 + 4.1, 6.4))) * (1.0 - 0.68 * centerFocus);

          float mFar = 1.0 - smoothstep(peakFar - 0.005, peakFar + 0.007, h);
          float mMid = 1.0 - smoothstep(peakMid - 0.004, peakMid + 0.006, h);
          float mNear = 1.0 - smoothstep(peakNear - 0.003, peakNear + 0.005, h);

          col = mix(col, uSkyMid * 0.85 + uMistCool * 0.12, mFar * 0.82 * smoothstep(-0.04, 0.006, h));
          col += uMistCool * exp(-pow((h - peakMid) / 0.016, 2.0)) * 0.22;
          col = mix(col, uSkyZenith * 1.1 + vec3(0.005, 0.016, 0.014), mMid * 0.88 * smoothstep(-0.04, 0.004, h));
          col = mix(col, vec3(0.004, 0.012, 0.010), mNear * 0.94 * smoothstep(-0.04, 0.002, h));

          float valleyMist = exp(-pow((h - 0.001) / 0.024, 2.0));
          col += mix(uMistCool, uMistWarm, 0.22 + 0.78 * broadFocus) * valleyMist * (0.20 + 0.36 * centerFocus);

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

  // 2. Mossy Woodland Glade Ground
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

          float n1 = fbm(wp * 0.38);
          float n2 = vnoise(wp * 2.4);
          vec3 col = mix(uGroundLow, uGroundHigh, n1 * 0.65 + n2 * 0.35);

          float gladeBeam = exp(-pow(wp.x / (2.2 + dist * 0.11), 2.0)) * smoothstep(3.0, 12.0, -wp.y);
          col += uMistCool * gladeBeam * 0.08;

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.65, 0.9, n2) * uEmberUnderGlow * 0.24 * smoothstep(3.1, 4.4, dist);
          }

          float spill = exp(-max(0.0, dist - 2.6) * 0.68);
          col += vec3(0.14, 0.095, 0.04) * spill;

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 54.0, camDist), 1.18));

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

  // 3. Natural Clumped Bamboo Groves
  const bambooGeo = trackGeo(createBambooCulmGeometry());
  const bambooMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: uniforms.uClock,
        uApplyToneMap: uniforms.uApplyToneMap,
        uWindMult: uniforms.uWindMult,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        uniform float uClock;
        uniform float uWindMult;
        varying float vHeight;
        varying float vLocalY;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vHeight = aHeight;
          vLocalY = position.y;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = fract(sin(dot(origin.xz, vec2(127.1, 311.7))) * 43758.5453);
          float wave = sin(uClock * 0.95 + origin.x * 0.24 + origin.z * 0.18 + seed * 5.0);
          float bend = aHeight * aHeight * uWindMult * 0.18;
          vec3 pos = position;
          pos.x += wave * bend;
          pos.z += cos(uClock * 0.72 + origin.z * 0.28) * bend * 0.65;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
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
        uniform float uEnvBlend;
        varying float vHeight;
        varying float vLocalY;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float nodeBand = smoothstep(0.93, 1.0, abs(sin(vLocalY * 4.2)));
          float rim = pow(clamp(dot(vNormal, normalize(vec3(0.05, 0.3, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          vec3 culmCol = mix(vec3(0.015, 0.048, 0.032), vec3(0.055, 0.132, 0.078), vHeight);
          culmCol += uAccentDeep * rim * 0.06 * vHeight;
          culmCol *= (1.0 - nodeBand * 0.54);
          culmCol = mix(culmCol, uAccentDeep * 0.24, uEnvBlend * 0.65);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          vec3 col = mix(culmCol, horizonMist, pow(smoothstep(14.0, 52.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, BAMBOO_COUNT.high);
  bamboo.name = 'bamboo-grove';
  bamboo.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const stalks: StalkTransform[] = [];
  let clumpAttempts = 0;
  // Build organic bamboo clumps of 3-5 culms each for realistic grove spacing
  while (stalks.length < BAMBOO_COUNT.high && clumpAttempts < 1200) {
    clumpAttempts += 1;
    const t = random();
    const radius = Math.sqrt(6.8 * 6.8 + t * (46 * 46 - 6.8 * 6.8));
    const angle = random() * Math.PI * 2;
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    if (cz > 1.8 && Math.abs(cx) < 5.6) continue;
    if (cz < -1.5 && Math.abs(cx) < 4.6) continue;

    const clusterSize = 3 + Math.floor(random() * 3);
    for (let k = 0; k < clusterSize && stalks.length < BAMBOO_COUNT.high; k += 1) {
      const x = cx + (random() - 0.5) * 0.72;
      const z = cz + (random() - 0.5) * 0.72;
      const rotX = (random() - 0.5) * 0.14;
      const rotZ = (random() - 0.5) * 0.14;
      const sc = 0.78 + random() * 0.56;
      const scaleY = sc * (0.94 + random() * 0.44);
      stalks.push({ x, z, rotX, rotZ, scaleY });

      dummy.position.set(x, -0.18, z);
      dummy.rotation.set(rotX, random() * Math.PI * 2, rotZ);
      dummy.scale.set(sc * (0.82 + random() * 0.32), scaleY, sc * (0.82 + random() * 0.32));
      dummy.updateMatrix();
      bamboo.setMatrixAt(stalks.length - 1, dummy.matrix);
    }
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // 4. 20,000 Drooping Bamboo Leaf Fans
  const leafGeo = trackGeo(createBambooLeafFanGeometry());
  const leafMat = trackMat(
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
        uEnvBlend: uniforms.uEnvBlend,
      },
      vertexShader: /* glsl */ `
        uniform float uClock;
        uniform float uWindMult;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.05, 0.18, 0.09);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 1.45 + origin.x * 0.3 + vSeed * 12.0) * uv.x * 0.09 * uWindMult;
          pos.y -= uv.x * uv.x * 0.16;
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
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vSeed;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float v = vUv.y - 0.5;
          float droop = -vUv.x * vUv.x * 0.14;
          float b1 = abs(v - (0.28 * vUv.x + droop));
          float b2 = abs(v - (0.08 * vUv.x + droop));
          float b3 = abs(v - (-0.10 * vUv.x + droop));
          float b4 = abs(v - (-0.28 * vUv.x + droop));
          float widthEnv = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159) * 0.068;
          float minDist = min(min(b1, b2), min(b3, b4));
          if (minDist > widthEnv) discard;

          float camDist = length(vWorldPos - cameraPosition);
          float leafShade = mix(0.46, 1.02, pow(clamp(vUv.x, 0.0, 1.0), 0.72));
          float nearCalm = mix(0.62, 1.0, smoothstep(5.5, 14.0, camDist));
          float edgeRim = smoothstep(widthEnv * 0.45, widthEnv * 0.98, minDist) * clamp(vUv.x, 0.0, 1.0);

          vec3 col = vColor * leafShade * nearCalm;
          col += mix(uAccentDeep, vec3(0.75, 0.92, 0.88), 0.52) * edgeRim * 0.16;
          col = mix(col, uAccentDeep * 0.28, uEnvBlend * 0.65);

          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 52.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_FAN_COUNT.high);
  leaves.name = 'bamboo-canopy-leaves';
  leaves.frustumCulled = false;

  const color = new THREE.Color();
  if (stalks.length > 0) {
    for (let i = 0; i < LEAF_FAN_COUNT.high; i += 1) {
      const stalkLimit = i < LEAF_FAN_COUNT.low
        ? Math.min(stalks.length, BAMBOO_COUNT.low)
        : i < LEAF_FAN_COUNT.medium
          ? Math.min(stalks.length, BAMBOO_COUNT.medium)
          : stalks.length;
      const st = stalks[i % stalkLimit];
      const hFrac = 0.46 + random() * 0.50;
      const ly = -0.18 + hFrac * 5.5 * st.scaleY;
      const lx = st.x + Math.sin(st.rotZ) * (-ly * 0.42);
      const lz = st.z + Math.sin(st.rotX) * (ly * 0.42);
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set((random() - 0.5) * 0.35, random() * Math.PI * 2, -0.18 + (random() - 0.5) * 0.25);
      dummy.scale.setScalar(0.74 + random() * 0.62);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.36 + random() * 0.07, 0.46 + random() * 0.20, 0.06 + hFrac * 0.065 + random() * 0.04);
      leaves.setColorAt(i, color);
    }
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  }
  group.add(leaves);

  // 5. 44,000 Arching Velvet Fern & Woodland Meadow Clusters (176,000 curved blades)
  const fernGeo = trackGeo(createArchingFernClusterGeometry());
  const fernMat = trackMat(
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
            vColor = vec3(0.03, 0.11, 0.06);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz + aBud * 17.3, vec2(127.1, 311.7))) * 43758.5453);
          float w = sin(uClock * 1.15 + origin.x * 0.3 + origin.z * 0.25 + vSeed * 4.0) * aHeight * aHeight * 0.032 * uWindMult;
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
          // Soft fern frond lobes instead of straight hard triangle
          float fernSerration = 0.85 + 0.15 * sin(vHeight * 18.0 + vSeed * 6.28);
          float halfWidth = mix(0.46, 0.14, pow(vHeight, 1.35)) * fernSerration;
          if (abs(vUv.x - 0.5) > halfWidth) discard;
          float grain = vnoise(vUv * 8.0 + vSeed * 19.0);
          vec3 tipCol = vColor * (0.72 + 0.45 * grain);
          vec3 col = mix(uGroundLow * 0.85, tipCol, smoothstep(0.0, 0.88, vHeight));
          col = mix(col, uAccentDeep * 0.32, uEnvBlend * 0.62);

          float tableDist = length(vWorldPos.xz);
          float lanternWarm = exp(-max(0.0, tableDist - 2.9) * 0.52) * (0.25 + 0.75 * vHeight);
          col += vec3(0.24, 0.15, 0.06) * lanternWarm * 0.28;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.18 * pow(align, 1.6) + 0.82 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 52.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, FERN_COUNT.high);
  ferns.name = 'bamboo-forest-ferns';
  ferns.frustumCulled = false;
  for (let i = 0; i < FERN_COUNT.high; i += 1) {
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.2 : 10.0;
    const r1 = isNear ? 21.0 : 52.0;
    let r = 0;
    let x = 0;
    let z = 0;
    let tries = 0;
    do {
      const t = random();
      r = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
      const a = random() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      tries += 1;
    } while (isBehindScenicCamera(x, z) && tries < 8);
    const sc = (0.72 + random() * 0.52) * (1 + Math.max(0, (r - 12) / 26));
    dummy.position.set(x, -0.18, z);
    dummy.rotation.set((random() - 0.5) * 0.22, random() * Math.PI * 2, (random() - 0.5) * 0.22);
    dummy.scale.set(sc, sc * (0.85 + random() * 0.48), sc);
    dummy.updateMatrix();
    ferns.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.35 + random() * 0.08, 0.42 + random() * 0.24, 0.065 + random() * 0.08);
    ferns.setColorAt(i, color);
  }
  ferns.instanceMatrix.needsUpdate = true;
  if (ferns.instanceColor) ferns.instanceColor.needsUpdate = true;
  group.add(ferns);

  // 6. Dual-Layer HDR Fireflies
  const heroGeo = trackGeo(new THREE.PlaneGeometry(0.30, 0.30));
  const heroSeeds = new Float32Array(HERO_FIREFLY_COUNT.high);
  const heroBase = new Float32Array(HERO_FIREFLY_COUNT.high * 3);
  for (let i = 0; i < HERO_FIREFLY_COUNT.high; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.6 + Math.sqrt(random()) * 17.0;
    heroBase.set([Math.cos(a) * r, 0.20 + random() * 2.9, Math.sin(a) * r], i * 3);
    heroSeeds[i] = random();
  }
  heroGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(heroSeeds, 1));
  const heroMat = trackMat(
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
        varying vec2 vUv;
        varying float vPulse;
        varying float vSeed;
        void main() {
          vUv = uv;
          vec3 center = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(center.xz, vec2(127.1, 311.7))) * 43758.5453);
          center.x += sin(uClock * 0.48 + aSeed * 19.0) * 0.55;
          center.y += cos(uClock * 0.72 + aSeed * 23.0) * 0.34;
          center.z += sin(uClock * 0.39 + aSeed * 13.0) * 0.48;
          float s = 0.5 + 0.5 * sin(uClock * (1.2 + vSeed * 2.0) + vSeed * 67.0);
          vPulse = 0.38 + 0.62 * pow(s, 1.5);
          float sc = (0.72 + 0.68 * vSeed) * (0.78 + 0.44 * vPulse);
          vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
          mvCenter.xy += position.xy * sc;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uParticleA;
        uniform vec3 uParticleB;
        varying vec2 vUv;
        varying float vPulse;
        varying float vSeed;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r > 1.0) discard;
          float halo = pow(1.0 - r, 2.1);
          float core = exp(-r * r * 14.0);
          vec3 baseCol = mix(uParticleA, uParticleB, step(0.68, vSeed));
          vec3 col = mix(baseCol * 0.85, baseCol * 1.48, core);
          gl_FragColor = vec4(col, (halo * 0.58 + core * 0.88) * vPulse);
        }
      `,
    }),
  );
  const heroFireflies = new THREE.InstancedMesh(heroGeo, heroMat, HERO_FIREFLY_COUNT.high);
  heroFireflies.name = 'bamboo-hero-fireflies';
  heroFireflies.frustumCulled = false;
  for (let i = 0; i < HERO_FIREFLY_COUNT.high; i += 1) {
    dummy.position.set(heroBase[i * 3], heroBase[i * 3 + 1], heroBase[i * 3 + 2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    heroFireflies.setMatrixAt(i, dummy.matrix);
  }
  heroFireflies.instanceMatrix.needsUpdate = true;
  group.add(heroFireflies);

  const ffBase = new Float32Array(AMBIENT_FIREFLY_COUNT * 3);
  const ffSeeds = new Float32Array(AMBIENT_FIREFLY_COUNT);
  for (let i = 0; i < AMBIENT_FIREFLY_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 4.2 + random() * 28.0;
    ffBase.set([Math.cos(a) * r, 0.20 + random() * 3.9, Math.sin(a) * r], i * 3);
    ffSeeds[i] = random();
  }
  const ffGeo = trackGeo(new THREE.BufferGeometry());
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffBase, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeeds, 1));
  const ffMat = trackMat(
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
          pos.x += sin(uClock * 0.55 + aSeed * 19.0) * 0.45;
          pos.y += cos(uClock * 0.78 + aSeed * 23.0) * 0.28;
          pos.z += sin(uClock * 0.44 + aSeed * 13.0) * 0.42;
          float s = 0.5 + 0.5 * sin(uClock * (1.3 + aSeed * 2.2) + aSeed * 89.0);
          vPulse = 0.34 + 0.66 * pow(s, 1.5);
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = clamp((40.0 + aSeed * 24.0) / max(2.2, -mvPos.z), 3.8, 12.0);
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
          float core = pow(1.0 - r, 1.5);
          vec3 col = mix(uParticleA, uParticleB, step(0.65, vSeed));
          gl_FragColor = vec4(col, core * vPulse * 0.94);
        }
      `,
    }),
  );
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.name = 'bamboo-fireflies';
  group.add(fireflies);

  const bokeh = createForegroundBokehGroup('bamboo-foreground-bokeh', uniforms, trackGeo, trackMat);
  group.add(bokeh.group);

  // 7. Drifting Low-Lying Woodland Mist Ribbons among bamboo stalks
  const mistGeo = trackGeo(new THREE.PlaneGeometry(4.2, 1.45));
  const mistMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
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
      },
      vertexShader: /* glsl */ `
        uniform float uClock;
        uniform float uWindMult;
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 0.24 * uWindMult + vSeed * 16.0) * 0.42;
          pos.y += cos(uClock * 0.32 + vSeed * 11.0) * 0.05;
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        varying vec2 vUv;
        varying float vSeed;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float ellipse = smoothstep(1.0, 0.18, length(vec2(p.x * 0.92, p.y * 1.15)));
          float wisp = fbm(vUv * vec2(3.4, 2.2) + vec2(uClock * 0.05 + vSeed * 11.0, uClock * 0.025));
          float alphaMask = ellipse * smoothstep(0.22, 0.78, wisp);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 col = mix(uMistCool * 1.05, uMistWarm * 0.78, 0.3 + 0.5 * pow(align, 2.0));
          col += uAccentDeep * smoothstep(0.5, 0.9, wisp) * 0.06;

          float nearFade = smoothstep(5.0, 8.5, length(vWorldPos.xz));
          float farFade = 1.0 - smoothstep(18.0, 48.0, camDist);
          float alpha = alphaMask * nearFade * farFade * 0.26;
          if (alpha < 0.01) discard;

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const groundMist = new THREE.InstancedMesh(mistGeo, mistMat, GROUND_MIST_COUNT.high);
  groundMist.name = 'bamboo-ground-mist';
  groundMist.renderOrder = 2;
  groundMist.frustumCulled = false;
  for (let i = 0; i < GROUND_MIST_COUNT.high; i += 1) {
    const r = 5.8 + Math.sqrt(random()) * 36.0;
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    dummy.position.set(x, 0.06 + random() * 0.46, z);
    dummy.rotation.set(-Math.PI * 0.44 + (random() - 0.5) * 0.14, random() * Math.PI * 2, 0);
    const sc = 0.85 + random() * 0.85;
    dummy.scale.set(sc * (1.0 + r * 0.025), sc, 1);
    dummy.updateMatrix();
    groundMist.setMatrixAt(i, dummy.matrix);
  }
  groundMist.instanceMatrix.needsUpdate = true;
  group.add(groundMist);

  return {
    id: 'bamboo-firefly',
    group,
    setEnvironment(envType) {
      targetMood = envType ? ENV_MOOD_OVERRIDES[envType] : BAMBOO_BASE_MOOD;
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
        bamboo.count = Math.min(stalks.length, BAMBOO_COUNT[tier]);
        leaves.count = stalks.length > 0 ? LEAF_FAN_COUNT[tier] : 0;
        ferns.count = FERN_COUNT[tier];
        heroFireflies.count = HERO_FIREFLY_COUNT[tier];
        groundMist.count = GROUND_MIST_COUNT[tier];
        fireflies.visible = tier !== 'low';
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
