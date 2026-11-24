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
  skyZenith: [0.020, 0.014, 0.044],
  skyMid: [0.088, 0.042, 0.082],
  skyEdge: [0.225, 0.110, 0.078],
  mistCool: [0.26, 0.18, 0.34],
  mistWarm: [1.08, 0.68, 0.42],
  accentDeep: [1.55, 0.62, 0.16],
  accentHot: [2.25, 1.68, 0.86],
  groundLow: [0.115, 0.075, 0.118],
  groundHigh: [0.420, 0.285, 0.225],
  particleA: [2.25, 1.65, 0.82],
  particleB: [2.35, 1.98, 1.38],
  bokehLow: [0.58, 0.32, 0.26],
  bokehHigh: [0.96, 0.72, 0.44],
  windMult: 0.85,
  starBoost: 0.65,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const PEAK_COUNT = { high: 16, medium: 10, low: 6 } as const;
const CLOUD_BANK_COUNT = { high: 6200, medium: 3500, low: 1400 } as const;
const QI_MOTE_COUNT = 1200;

/** Sculpted craggy xianxia karst mountain peak with rocky facets rising through the clouds. */
function createXianxiaPeakGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const spires: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.0, 0.0, 2.2, 7.6],
    [-1.4, 0.5, 1.6, 5.1],
    [1.3, -0.4, 1.5, 4.6],
  ];
  for (const [ox, oz, rad, h] of spires) {
    const cone = new THREE.ConeGeometry(rad, h, 7, 3);
    cone.translate(ox, h * 0.5 - 1.2, oz);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const py = pos.getY(i);
      const frac = Math.min(1, Math.max(0, (py + 1.2) / h));
      const crag = Math.sin(pos.getX(i) * 2.1 + py * 0.9) * 0.24 * (1 - frac * 0.5);
      pos.setX(i, pos.getX(i) + crag);
      pos.setZ(i, pos.getZ(i) + Math.cos(pos.getZ(i) * 2.3 + py) * 0.22 * (1 - frac * 0.5));
    }
    cone.computeVertexNormals();
    const norm = cone.attributes.normal;
    const idx = cone.index;
    for (let i = 0; i < pos.count; i += 1) {
      const py = pos.getY(i);
      positions.push(pos.getX(i), py, pos.getZ(i));
      normals.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
      heights.push(Math.min(1, Math.max(0, (py + 1.2) / 7.6)));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) indices.push(vOff + idx.getX(i));
    } else {
      for (let i = 0; i < pos.count; i += 1) indices.push(vOff + i);
    }
    vOff += pos.count;
    cone.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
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
    for (let i = 0; i < idx.count; i += 1) {
      indices.push(vOff + idx.getX(i));
    }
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
 * Biển Mây Bồng Lai — Warm sunrise cleanly below the HUD, radial crepuscular god-rays,
 * 3D sculpted Xianxia mountain spires piercing an undulating two-tier golden cloud sea,
 * and 1,200 ascending golden qi motes.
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

  // 1. Sky Dome: Golden-amber dawn + Rising Sun below HUD + Diagonal Crepuscular God-Rays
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
          float centerFocus = pow(forwardAlign, 4.2);
          float broadFocus = pow(forwardAlign, 1.7);

          vec2 starUv = vec2(az * 0.55, d.y) * 195.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.982, sh);
          col += vec3(1.1, 1.0, 0.9) * uStarBoost * star * smoothstep(0.18, 0.44, h);

          if (d.z < -0.15) {
            vec3 sunDir = normalize(vec3(0.0, 0.064, -1.0));
            vec3 right = vec3(1.0, 0.0, 0.0);
            vec3 up = normalize(cross(right, sunDir));
            float denom = max(0.25, dot(d, sunDir));
            vec2 sp = vec2(dot(d, right), dot(d, up)) / denom;
            float sr = length(sp);
            float sa = atan(sp.y, sp.x);

            float sunDisc = 1.0 - smoothstep(0.052, 0.060, sr);
            float corona = exp(-sr * 11.5);
            float broadGlow = exp(-sr * 2.9);
            float rays1 = pow(0.5 + 0.5 * sin(sa * 12.0 + uClock * 0.08), 2.5);
            float rays2 = pow(0.5 + 0.5 * cos(sa * 7.0 - uClock * 0.05), 2.0);
            float godRays = (0.35 + 0.65 * (rays1 * 0.65 + rays2 * 0.35)) * exp(-sr * 1.45);

            col += uAccentDeep * broadGlow * 0.42 * smoothstep(-0.08, 0.03, h);
            col += uAccentHot * godRays * 0.42 * smoothstep(-0.02, 0.08, h);
            col += uAccentHot * corona * 0.68 * smoothstep(-0.08, 0.02, h);
            vec3 solarDisc = mix(uAccentDeep * 1.4, uAccentHot, smoothstep(0.058, 0.012, sr));
            col = mix(col, solarDisc, sunDisc * smoothstep(-0.06, -0.01, h));
          }

          float spires = (0.012 + 0.046 * pow(fbm(vec2(az * 4.6 + 3.2, 2.7)), 1.45)) * (1.0 - 0.58 * centerFocus);
          float spireMask = 1.0 - smoothstep(spires - 0.006, spires + 0.008, h);
          col = mix(col, uMistCool * 0.46 + uAccentDeep * 0.12, spireMask * 0.72 * smoothstep(-0.04, 0.005, h));

          float horizonBand = exp(-pow((h - 0.001) / 0.036, 2.0));
          col += mix(uMistCool, uMistWarm, 0.24 + 0.76 * broadFocus) * horizonBand * (0.30 + 0.46 * centerFocus);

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

  // 2. Sculpted Undulating Cloud-Sea Underlayer (sunlit peach-cream tops so no flat dark floor shows!)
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
          float crest = smoothstep(0.20, 0.76, billows * 0.65 + wisps * 0.35);
          float rim = clamp(dot(vNormal, normalize(vec3(0.0, 0.45, -1.0))) * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uGroundLow, uGroundHigh, crest * 0.72 + rim * 0.28);

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.65, 0.9, wisps) * uEmberUnderGlow * 0.25 * smoothstep(3.2, 5.0, dist);
          }

          float sunSpill = exp(-pow(wp.x / (3.2 + dist * 0.18), 2.0)) * smoothstep(4.0, 22.0, -wp.y);
          col += uAccentDeep * sunSpill * 0.18 * (0.4 + 0.6 * crest);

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

  // 3. 3D Sculpted Xianxia Mountain Spires piercing through the cloud sea flanks
  const peakGeo = trackGeo(createXianxiaPeakGeometry());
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
          float sunSide = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.35, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 2.2);
          float sideEdge = pow(1.0 - abs(vNormal.y), 1.6) * sunSide;
          vec3 darkRock = mix(vec3(0.026, 0.016, 0.042), uGroundLow, 0.55);
          vec3 col = darkRock + mix(uAccentDeep, uAccentHot * 0.72, 0.3) * sideEdge * (0.18 + 0.34 * vHeight);

          // Blend lower base softly into the sea of clouds
          float cloudBaseMist = 1.0 - smoothstep(0.0, 0.34, vHeight);
          col = mix(col, uMistWarm * 0.52, cloudBaseMist * 0.72);

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(18.0, 56.0, camDist), 1.25));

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
  for (let i = 0; i < PEAK_COUNT.high; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const band = Math.floor(i / 2);
    const x = side * (9.5 + (band % 4) * 5.8 + random() * 3.5);
    const z = -15.0 - band * 4.2 + (random() - 0.5) * 3.0;
    const sc = 0.82 + random() * 0.75;
    dummy.position.set(x, -0.45, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + random() * 0.5), sc);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  group.add(peaks);

  // 4. 6,200 Dense Overlapping Soft-Feathered 3D Cloud Sea Banks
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
          pos.x += sin(uClock * 0.22 * uWindMult + seed * 14.0) * 0.30;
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
          float baseFade = smoothstep(0.06, 0.48, vHeight);

          vec3 shadowCol = mix(uGroundLow, uMistCool * 0.56, 0.45);
          vec3 litCol = mix(uGroundHigh * 1.15, uMistWarm * 0.48, topRim * 0.58);
          vec3 col = mix(shadowCol, litCol, smoothstep(0.14, 0.92, vHeight * 0.65 + topRim * 0.35));
          col += uAccentDeep * backLit * 0.18;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          float distFade = pow(smoothstep(14.0, 52.0, camDist), 1.18);
          col = mix(col, horizonMist, distFade);

          float alpha = baseFade * edgeSoft * (1.0 - 0.55 * distFade) * 0.84;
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

  for (let i = 0; i < CLOUD_BANK_COUNT.high; i += 1) {
    const t = random();
    const isNear = i % 3 !== 0;
    const r0 = isNear ? 3.55 : 10.0;
    const r1 = isNear ? 24.0 : 58.0;
    const radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
    const angle = random() * Math.PI * 2;
    const sc = (0.98 + random() * 1.15) * (1 + Math.max(0, (radius - 11) / 22));
    dummy.position.set(
      Math.cos(angle) * radius,
      -0.56 + random() * 0.32,
      Math.sin(angle) * radius,
    );
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.4, sc * (0.58 + random() * 0.36), sc * 1.1);
    dummy.updateMatrix();
    cloudBanks.setMatrixAt(i, dummy.matrix);
  }
  cloudBanks.instanceMatrix.needsUpdate = true;
  group.add(cloudBanks);

  // 5. 1,200 Rising Golden Qi & Sunlit Dust Motes
  const moteBase = new Float32Array(QI_MOTE_COUNT * 3);
  const motePos = new Float32Array(QI_MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(QI_MOTE_COUNT);
  for (let i = 0; i < QI_MOTE_COUNT; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.4 + random() * 26.0;
    moteBase.set([Math.cos(a) * r, -0.2 + random() * 5.0, Math.sin(a) * r], i * 3);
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
      peaks.count = PEAK_COUNT[tier];
      cloudBanks.count = CLOUD_BANK_COUNT[tier];
      motes.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (motes.visible) {
        for (let i = 0; i < QI_MOTE_COUNT; i += 1) {
          const o = i * 3;
          const seed = moteSeeds[i];
          const rise = (moteBase[o + 1] + clock * (0.18 + seed * 0.16)) % 5.0;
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
