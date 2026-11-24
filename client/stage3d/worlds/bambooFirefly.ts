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

const BAMBOO_BASE_MOOD: ScenicMoodState = {
  skyZenith: [0.005, 0.016, 0.018],
  skyMid: [0.014, 0.048, 0.046],
  skyEdge: [0.046, 0.105, 0.092],
  mistCool: [0.10, 0.24, 0.22],
  mistWarm: [0.34, 0.66, 0.56],
  accentDeep: [0.36, 0.94, 0.72],
  accentHot: [1.75, 2.15, 1.92],
  groundLow: [0.006, 0.018, 0.014],
  groundHigh: [0.020, 0.052, 0.036],
  particleA: [2.45, 2.65, 0.75],
  particleB: [1.45, 2.55, 1.15],
  bokehLow: [0.14, 0.42, 0.32],
  bokehHigh: [0.46, 0.82, 0.66],
  windMult: 1.0,
  starBoost: 1.1,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const BAMBOO_COUNT = { high: 950, medium: 560, low: 250 } as const;
const FERN_COUNT = { high: 16000, medium: 9500, low: 4000 } as const;
const FIREFLY_COUNT = 1100;

function createSegmentedBambooGeometry(): THREE.BufferGeometry {
  // Tall segmented culm + rich multi-layered crossed bamboo leaf sprays
  const positions: number[] = [];
  const heights: number[] = [];
  const kinds: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const culm = new THREE.CylinderGeometry(0.052, 0.078, 5.4, 7, 6);
  culm.translate(0, 2.7, 0);
  const cPos = culm.attributes.position;
  const cIdx = culm.index!;
  for (let i = 0; i < cPos.count; i += 1) {
    const y = cPos.getY(i);
    positions.push(cPos.getX(i), y, cPos.getZ(i));
    heights.push(Math.min(1, y / 5.4));
    kinds.push(0);
  }
  for (let i = 0; i < cIdx.count; i += 1) {
    indices.push(vOff + cIdx.getX(i));
  }
  vOff += cPos.count;
  culm.dispose();

  const leafSprays: ReadonlyArray<readonly [number, number, number, number]> = [
    [2.3, 0.2, 0.85, 0.22],
    [2.7, 2.4, 0.82, 0.22],
    [3.2, 4.3, 0.90, 0.24],
    [3.7, 1.1, 0.88, 0.24],
    [4.2, 3.5, 0.95, 0.26],
    [4.6, 5.4, 0.86, 0.22],
    [5.0, 2.0, 0.78, 0.20],
  ];
  for (const [ly, yaw, len, w] of leafSprays) {
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const px = -dz * w;
    const pz = dx * w;
    positions.push(
      -px, ly, -pz,
      px, ly, pz,
      dx * len + px * 0.35, ly + 0.22, dz * len + pz * 0.35,
      dx * len - px * 0.35, ly + 0.22, dz * len - pz * 0.35,
    );
    heights.push(ly / 5.4, ly / 5.4, Math.min(1, (ly + 0.22) / 5.4), Math.min(1, (ly + 0.22) / 5.4));
    kinds.push(1, 1, 1, 1);
    indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFernClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  for (let plane = 0; plane < 3; plane += 1) {
    const a = plane * (Math.PI / 3);
    const hw = 0.14;
    const h = 0.26;
    const ca = Math.cos(a) * hw;
    const sa = Math.sin(a) * hw;
    positions.push(-ca, 0, -sa, ca, 0, sa, -ca, h, -sa, ca, h, sa);
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    heights.push(0, 0, 1, 1);
    indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
    vOff += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Trúc Lâm Đom Đóm — Ink-wash jade mountain twilight, crescent moon, swaying
 * leafy bamboo grove framing the open clearing, mossy ferns, and vibrant HDR fireflies.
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

  // 1. Sky Dome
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

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.015, 0.18, h));
          col = mix(col, uSkyZenith, smoothstep(0.16, 0.56, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.7);

          vec2 starUv = vec2(az * 0.55, d.y) * 195.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.12, sd)) * step(0.977, sh);
          float twinkle = 0.7 + 0.3 * sin(uClock * (1.4 + sh * 2.4) + sh * 33.0);
          col += vec3(1.05, 1.2, 1.12) * uStarBoost * star * twinkle * smoothstep(0.05, 0.22, h);

          if (d.z < -0.15) {
            vec3 moonDir = normalize(vec3(0.09, 0.155, -1.0));
            vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
            vec3 up = normalize(cross(moonDir, right));
            float denom = max(0.25, dot(d, moonDir));
            vec2 mp = vec2(dot(d, right), dot(d, up)) / denom;

            float outerDisc = 1.0 - smoothstep(0.058, 0.062, length(mp));
            float cutDisc = 1.0 - smoothstep(0.052, 0.056, length(mp - vec2(0.024, 0.016)));
            float crescent = clamp(outerDisc - cutDisc, 0.0, 1.0);
            float halo = exp(-length(mp) * 11.0);
            col += uAccentDeep * halo * 0.36;
            col = mix(col, uAccentHot * 1.15, crescent);
          }

          float valleyDip = 1.0 - 0.55 * centerFocus;
          float peakFar = (0.045 + 0.085 * pow(fbm(vec2(az * 2.4 + 0.8, 1.3)), 1.35)) * valleyDip;
          float peakMid = (0.020 + 0.055 * pow(fbm(vec2(az * 3.9 - 1.9, 3.8)), 1.3)) * valleyDip;
          float peakNear = (0.004 + 0.032 * fbm(vec2(az * 5.6 + 4.1, 6.4))) * (1.0 - 0.68 * centerFocus);

          float mFar = 1.0 - smoothstep(peakFar - 0.008, peakFar + 0.010, h);
          float mMid = 1.0 - smoothstep(peakMid - 0.006, peakMid + 0.008, h);
          float mNear = 1.0 - smoothstep(peakNear - 0.005, peakNear + 0.006, h);

          col = mix(col, uSkyMid * 0.82 + uMistCool * 0.16, mFar * 0.72 * smoothstep(-0.04, 0.01, h));
          col += uMistCool * exp(-pow((h - peakMid) / 0.022, 2.0)) * 0.28;
          col = mix(col, uSkyZenith * 1.1 + vec3(0.006, 0.018, 0.016), mMid * 0.82 * smoothstep(-0.04, 0.01, h));
          col = mix(col, vec3(0.005, 0.014, 0.012), mNear * 0.88 * smoothstep(-0.04, 0.005, h));

          float valleyMist = exp(-pow((h - 0.002) / 0.034, 2.0));
          col += mix(uMistCool, uMistWarm, 0.25 + 0.75 * broadFocus) * valleyMist * (0.28 + 0.45 * centerFocus);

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

  // 2. Mossy Jade Forest Floor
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

          float n1 = fbm(wp * 0.35);
          float n2 = vnoise(wp * 2.2);
          vec3 col = mix(uGroundLow, uGroundHigh, n1 * 0.65 + n2 * 0.35);

          float gladeBeam = exp(-pow(wp.x / (2.5 + dist * 0.14), 2.0)) * smoothstep(3.0, 12.0, -wp.y);
          col += uMistCool * gladeBeam * 0.12;

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.65, 0.9, n2) * uEmberUnderGlow * 0.24 * smoothstep(3.1, 4.4, dist);
          }

          float spill = exp(-max(0.0, dist - 2.6) * 0.65);
          col += vec3(0.14, 0.095, 0.04) * spill;

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.2 * pow(align, 1.6) + 0.8 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 52.0, camDist), 1.15));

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

  // 3. Leafy Swaying Segmented Bamboo Grove
  const bambooGeo = trackGeo(createSegmentedBambooGeometry());
  const bambooMat = trackMat(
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
        attribute float aHeight;
        attribute float aKind;
        uniform float uClock;
        uniform float uWindMult;
        varying float vHeight;
        varying float vKind;
        varying float vLocalY;
        varying vec3 vWorldPos;
        void main() {
          vHeight = aHeight;
          vKind = aKind;
          vLocalY = position.y;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = fract(sin(dot(origin.xz, vec2(127.1, 311.7))) * 43758.5453);
          float wave = sin(uClock * 0.95 + origin.x * 0.24 + origin.z * 0.18 + seed * 5.0);
          float bend = aHeight * aHeight * uWindMult * 0.16;
          vec3 pos = position;
          pos.x += wave * bend;
          pos.z += cos(uClock * 0.72 + origin.z * 0.28) * bend * 0.65;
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
        varying float vHeight;
        varying float vKind;
        varying float vLocalY;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float nodeBand = smoothstep(0.92, 1.0, abs(sin(vLocalY * 3.8)));
          vec3 culmCol = mix(vec3(0.022, 0.068, 0.044), vec3(0.068, 0.148, 0.088), vHeight);
          culmCol *= (1.0 - nodeBand * 0.48 * (1.0 - vKind));
          vec3 leafCol = vec3(0.042, 0.145, 0.072);
          vec3 col = mix(culmCol, leafCol, vKind);
          col = mix(col, uAccentDeep * 0.26, uEnvBlend * 0.65);

          float dist = length(vWorldPos.xz);
          float warmSpill = exp(-max(0.0, dist - 5.5) * 0.35) * (1.0 - vHeight * 0.6);
          col += vec3(0.14, 0.09, 0.04) * warmSpill;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.2 * pow(align, 1.6) + 0.8 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 52.0, camDist), 1.15));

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
  let placed = 0;
  let attempts = 0;
  while (placed < BAMBOO_COUNT.high && attempts < BAMBOO_COUNT.high * 8) {
    attempts += 1;
    const t = random();
    const radius = Math.sqrt(6.6 * 6.6 + t * (46 * 46 - 6.6 * 6.6));
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    if (z > 1.8 && Math.abs(x) < 5.6) continue;
    if (z < -1.5 && Math.abs(x) < 4.8) continue;

    const sc = 0.82 + random() * 0.65;
    dummy.position.set(x, -0.18, z);
    dummy.rotation.set((random() - 0.5) * 0.09, random() * Math.PI * 2, (random() - 0.5) * 0.09);
    dummy.scale.set(sc * (0.85 + random() * 0.3), sc * (0.92 + random() * 0.42), sc * (0.85 + random() * 0.3));
    dummy.updateMatrix();
    bamboo.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // 4. Dense Forest Floor Ferns
  const fernGeo = trackGeo(createFernClusterGeometry());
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
        uniform float uClock;
        uniform float uWindMult;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vHeight = aHeight;
          vUv = uv;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float w = sin(uClock * 1.2 + origin.x * 0.4 + origin.z * 0.3) * aHeight * aHeight * 0.03 * uWindMult;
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
        uniform vec3 uGroundHigh;
        uniform vec3 uMistCool;
        uniform vec3 uMistWarm;
        uniform vec3 uAccentDeep;
        uniform float uEnvBlend;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - vec2(0.5, 0.2)) * vec2(2.1, 1.5);
          if (length(p) > 0.95 && vUv.y > 0.25) discard;
          vec3 col = mix(uGroundLow * 1.1, uGroundHigh * 1.9, vHeight);
          col = mix(col, uAccentDeep * 0.28, uEnvBlend * 0.55);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.2 * pow(align, 1.6) + 0.8 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(14.0, 50.0, camDist), 1.15));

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
    const r = Math.sqrt(3.4 * 3.4 + random() * (48 * 48 - 3.4 * 3.4));
    const a = random() * Math.PI * 2;
    const sc = (0.75 + random() * 0.75) * (1 + Math.max(0, (r - 12) / 28));
    dummy.position.set(Math.cos(a) * r, -0.18, Math.sin(a) * r);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.8 + random() * 0.5), sc);
    dummy.updateMatrix();
    ferns.setMatrixAt(i, dummy.matrix);
  }
  ferns.instanceMatrix.needsUpdate = true;
  group.add(ferns);

  // 5. Vibrant Pulsing HDR Fireflies (Đom đóm)
  const ffBase = new Float32Array(FIREFLY_COUNT * 3);
  const ffPositions = new Float32Array(FIREFLY_COUNT * 3);
  const ffSeeds = new Float32Array(FIREFLY_COUNT);
  for (let i = 0; i < FIREFLY_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.6 + random() * 24.0;
    ffBase.set([Math.cos(a) * r, 0.18 + random() * 3.6, Math.sin(a) * r], i * 3);
    ffSeeds[i] = random();
  }
  ffPositions.set(ffBase);
  const ffGeo = trackGeo(new THREE.BufferGeometry());
  const ffPosAttr = new THREE.BufferAttribute(ffPositions, 3);
  ffPosAttr.setUsage(THREE.DynamicDrawUsage);
  ffGeo.setAttribute('position', ffPosAttr);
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
          float s = 0.5 + 0.5 * sin(uClock * (1.3 + aSeed * 2.2) + aSeed * 89.0);
          vPulse = pow(s, 1.5);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((36.0 + aSeed * 22.0) / max(2.2, -mvPos.z), 2.8, 10.5);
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
          float core = pow(1.0 - r, 2.0);
          vec3 col = mix(uParticleA, uParticleB, step(0.65, vSeed));
          gl_FragColor = vec4(col, core * (0.28 + 0.72 * vPulse));
        }
      `,
    }),
  );
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.name = 'bamboo-fireflies';
  group.add(fireflies);

  const bokeh = createForegroundBokehGroup('bamboo-foreground-bokeh', uniforms, trackGeo, trackMat);
  group.add(bokeh.group);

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
      bamboo.count = Math.min(placed, BAMBOO_COUNT[tier]);
      ferns.count = FERN_COUNT[tier];
      fireflies.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (fireflies.visible) {
        for (let i = 0; i < FIREFLY_COUNT; i += 1) {
          const o = i * 3;
          const seed = ffSeeds[i];
          ffPositions[o] = ffBase[o] + Math.sin(clock * 0.55 + seed * 19.0) * 0.45;
          ffPositions[o + 1] = ffBase[o + 1] + Math.cos(clock * 0.78 + seed * 23.0) * 0.28;
          ffPositions[o + 2] = ffBase[o + 2] + Math.sin(clock * 0.44 + seed * 13.0) * 0.42;
        }
        ffPosAttr.needsUpdate = true;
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
