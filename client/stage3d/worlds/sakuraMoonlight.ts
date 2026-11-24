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
  skyZenith: [0.014, 0.010, 0.036],
  skyMid: [0.052, 0.028, 0.088],
  skyEdge: [0.165, 0.082, 0.145],
  mistCool: [0.22, 0.14, 0.30],
  mistWarm: [0.92, 0.52, 0.68],
  accentDeep: [1.05, 0.62, 0.78],
  accentHot: [2.05, 1.82, 1.90],
  groundLow: [0.008, 0.010, 0.030],
  groundHigh: [0.030, 0.020, 0.064],
  particleA: [2.15, 1.15, 1.55],
  particleB: [2.35, 1.72, 1.48],
  bokehLow: [0.58, 0.24, 0.44],
  bokehHigh: [0.94, 0.62, 0.76],
  windMult: 0.9,
  starBoost: 1.05,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const PAD_COUNT = { high: 6500, medium: 3800, low: 1500 } as const;
const LANTERN_COUNT = { high: 140, medium: 90, low: 40 } as const;
const SAKURA_TREE_COUNT = { high: 22, medium: 14, low: 8 } as const;
const PETAL_COUNT = 680;

function createLotusPetalClusterGeometry(): THREE.BufferGeometry {
  // Multi-petal cluster sitting flat just above water so lotus flowers & floating sakura petals read cleanly
  const positions: number[] = [];
  const uvs: number[] = [];
  const radii: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const petals: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0, 0.22, 0.0],
    [0.14, 0.06, 0.11, 0.7],
    [-0.12, 0.08, 0.10, 1.9],
    [0.05, -0.13, 0.09, 3.1],
  ];
  for (const [ox, oz, rad, rot] of petals) {
    const segs = 8;
    const centerIdx = vOff;
    positions.push(ox, 0.015, oz);
    uvs.push(0.5, 0.5);
    radii.push(0);
    vOff += 1;
    for (let s = 0; s <= segs; s += 1) {
      const a = rot + (s / segs) * Math.PI * 2;
      positions.push(ox + Math.cos(a) * rad, 0.008, oz + Math.sin(a) * rad);
      uvs.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
      radii.push(1);
    }
    for (let s = 0; s < segs; s += 1) {
      indices.push(centerIdx, centerIdx + 1 + s, centerIdx + 2 + s);
    }
    vOff += segs + 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(radii, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWaterLanternGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const roles: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const pushBox = (hw: number, hh: number, y0: number, role: number) => {
    const y1 = y0 + hh;
    const corners: ReadonlyArray<readonly [number, number, number]> = [
      [-hw, y0, -hw], [hw, y0, -hw], [hw, y0, hw], [-hw, y0, hw],
      [-hw, y1, -hw], [hw, y1, -hw], [hw, y1, hw], [-hw, y1, hw],
    ];
    const faces = [
      [0, 1, 2, 3], [4, 5, 6, 7],
      [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    ];
    for (const f of faces) {
      for (const idx of f) {
        const c = corners[idx];
        positions.push(c[0], c[1], c[2]);
        roles.push(role);
        heights.push(idx >= 4 ? 1 : 0);
      }
      indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset, vOffset + 2, vOffset + 3);
      vOffset += 4;
    }
  };

  pushBox(0.18, 0.036, 0.0, 0);
  pushBox(0.13, 0.22, 0.036, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSakuraTreeGeometry(): THREE.BufferGeometry {
  // Curved bonsai/shoreline trunk + layered pink blossom canopy puffs framing the distant lake banks
  const positions: number[] = [];
  const roles: number[] = []; // 0 = dark trunk/branch, 1 = pink blossom canopy
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const appendPart = (geom: THREE.BufferGeometry, role: number, maxH: number) => {
    const pos = geom.attributes.position;
    const idx = geom.index;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      positions.push(pos.getX(i), y, pos.getZ(i));
      roles.push(role);
      heights.push(Math.min(1, Math.max(0, y / maxH)));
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
    vOff += pos.count;
    geom.dispose();
  };

  const trunk = new THREE.CylinderGeometry(0.11, 0.21, 2.7, 7, 1);
  trunk.rotateZ(-0.14);
  trunk.translate(0.15, 1.32, 0);
  appendPart(trunk, 0, 3.6);

  const branch = new THREE.CylinderGeometry(0.06, 0.11, 1.6, 6, 1);
  branch.rotateZ(0.68);
  branch.translate(-0.42, 2.25, 0.08);
  appendPart(branch, 0, 3.6);

  const puffs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.25, 2.85, 0.0, 1.15, 0.58],
    [-0.78, 2.62, 0.14, 0.92, 0.48],
    [0.88, 2.42, -0.18, 0.85, 0.44],
    [0.05, 3.25, -0.12, 0.82, 0.45],
  ];
  for (const [cx, cy, cz, rx, ry] of puffs) {
    const puff = new THREE.SphereGeometry(1, 7, 5);
    puff.scale(rx, ry, rx * 0.9);
    puff.translate(cx, cy, cz);
    appendPart(puff, 1, 3.6);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Nguyệt Hạ Anh Đào — Moonlit lotus pond, shoreline blooming sakura trees,
 * floating HDR water lanterns, harvest full moon, and falling cherry blossoms.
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

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.01, 0.18, h));
          col = mix(col, uSkyZenith, smoothstep(0.15, 0.56, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.8);

          vec2 starUv = vec2(az * 0.55, d.y) * 195.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.976, sh);
          float twinkle = 0.68 + 0.32 * sin(uClock * (1.5 + sh * 2.5) + sh * 41.0);
          col += vec3(1.12, 1.06, 1.25) * uStarBoost * star * twinkle * smoothstep(0.06, 0.22, h);

          if (d.z < -0.15) {
            vec3 moonDir = normalize(vec3(0.0, 0.118, -1.0));
            vec3 right = vec3(1.0, 0.0, 0.0);
            vec3 up = normalize(cross(right, moonDir));
            float denom = max(0.25, dot(d, moonDir));
            vec2 mp = vec2(dot(d, right), dot(d, up)) / denom;
            float mr = length(mp);
            float moonR = 0.095;

            float haloInner = exp(-mr * 11.5);
            float haloOuter = exp(-mr * 3.8);
            col += uAccentDeep * haloOuter * 0.28 + uAccentHot * haloInner * 0.52;

            float disc = 1.0 - smoothstep(moonR - 0.002, moonR + 0.002, mr);
            float maria = fbm(mp * 28.0 + vec2(2.4, -1.3));
            vec3 moonFace = mix(uAccentDeep * 1.15, uAccentHot * 0.96, 0.55 + 0.45 * maria);
            float limb = smoothstep(moonR, moonR * 0.35, mr);
            moonFace *= (0.78 + 0.24 * limb);
            col = mix(col, moonFace, disc * smoothstep(-0.08, -0.02, h));

            float wisp = fbm(vec2(az * 4.5 + uClock * 0.015, h * 34.0));
            float cloudRibbon = exp(-pow((h - 0.09) / 0.055, 2.0)) * smoothstep(0.42, 0.85, wisp);
            col = mix(col, uSkyMid * 1.35 + uMistCool * 0.32, cloudRibbon * 0.42 * broadFocus);
          }

          float ridge1 = 0.018 + 0.036 * fbm(vec2(az * 3.2 + 1.4, 2.1)) * (1.0 - 0.52 * centerFocus);
          float ridge2 = 0.006 + 0.022 * fbm(vec2(az * 5.8 - 2.7, 5.2)) * (1.0 - 0.45 * centerFocus);
          float mtn1 = 1.0 - smoothstep(ridge1 - 0.006, ridge1 + 0.008, h);
          float mtn2 = 1.0 - smoothstep(ridge2 - 0.005, ridge2 + 0.007, h);
          col = mix(col, uSkyZenith * 1.35 + vec3(0.015, 0.010, 0.032), mtn1 * 0.65 * smoothstep(-0.04, 0.005, h));
          col = mix(col, uSkyZenith * 0.95 + vec3(0.010, 0.008, 0.024), mtn2 * 0.78 * smoothstep(-0.04, 0.002, h));

          float band = exp(-pow((h - 0.002) / 0.038, 2.0));
          float thin = exp(-pow((h + 0.004) / 0.014, 2.0));
          col += mix(uMistCool, uMistWarm, 0.24 + 0.76 * centerFocus) * band * (0.28 + 0.56 * centerFocus);
          col += mix(uMistCool * 1.3, uAccentHot * 0.85, 0.25 + 0.75 * centerFocus) * thin * (0.34 + 0.62 * centerFocus);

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

          float ripple1 = sin(wp.x * 1.9 + uClock * 0.85) * cos(wp.y * 2.2 - uClock * 0.65);
          float ripple2 = vnoise(wp * 1.6 + vec2(uClock * 0.14, -uClock * 0.18));
          vec3 waterCol = mix(uGroundLow, uGroundHigh, 0.45 + 0.35 * ripple2 + 0.2 * ripple1);

          float angleAlign = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          float moonTrack = exp(-pow(wp.x / (1.35 + dist * 0.11), 2.0)) * smoothstep(3.2, 10.0, -wp.y);
          float shimmer = pow(clamp(0.55 + 0.45 * sin(wp.y * 4.5 + ripple2 * 5.2 + uClock * 1.7), 0.0, 1.0), 3.0);
          waterCol += mix(uAccentDeep, uAccentHot, 0.55) * moonTrack * shimmer * (0.28 + 0.36 * angleAlign);

          if (uEmberUnderGlow > 0.01) {
            float seam = smoothstep(0.65, 0.9, ripple2);
            waterCol += uAccentDeep * seam * uEmberUnderGlow * 0.22 * smoothstep(3.0, 4.5, dist);
          }

          float tableSpill = exp(-max(0.0, dist - 2.7) * 0.58);
          waterCol += vec3(0.20, 0.09, 0.085) * tableSpill;

          float centerFocus = pow(angleAlign, 4.0);
          float broadFocus = pow(angleAlign, 1.6);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * broadFocus + 0.78 * centerFocus);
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

  // 3. Instanced Floating Lotus & Dense Sakura Petal Rafts
  const padGeo = trackGeo(createLotusPetalClusterGeometry());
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
        attribute float aEdge;
        uniform float uClock;
        varying float vEdge;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        void main() {
          vEdge = aEdge;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.35, 0.14, 0.24);
          #endif
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vec3 pos = position;
          pos.y += sin(uClock * 1.15 + origin.x * 0.6 + origin.z * 0.5) * 0.015;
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
        varying float vEdge;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec3 col = mix(vColor * 0.72, vColor * 1.25 + uAccentDeep * 0.12, vEdge);
          col = mix(col, mix(col, uAccentDeep * 0.42, 0.6), uEnvBlend);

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

  const pads = new THREE.InstancedMesh(padGeo, padMat, PAD_COUNT.high);
  pads.name = 'sakura-lotus-pads';
  pads.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < PAD_COUNT.high; i += 1) {
    const t = random();
    const radius = Math.sqrt(3.4 * 3.4 + t * (54 * 54 - 3.4 * 3.4));
    const angle = random() * Math.PI * 2;
    const sc = (0.65 + random() * 0.75) * (1 + Math.max(0, (radius - 13) / 26));
    dummy.position.set(Math.cos(angle) * radius, -0.175, Math.sin(angle) * radius);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);

    if (random() > 0.36) {
      // Rich pink & magenta-rose cherry blossom petals scattered across the dark pond
      color.setHSL(0.91 + random() * 0.055, 0.62 + random() * 0.22, 0.26 + random() * 0.22);
    } else {
      // Deep moonlit lotus pad
      color.setHSL(0.44 + random() * 0.06, 0.34 + random() * 0.16, 0.06 + random() * 0.06);
    }
    pads.setColorAt(i, color);
  }
  pads.instanceMatrix.needsUpdate = true;
  if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
  group.add(pads);

  // 4. Instanced Shoreline Blooming Sakura Trees framing left & right banks
  const treeGeo = trackGeo(createSakuraTreeGeometry());
  const treeMat = trackMat(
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
        attribute float aRole;
        attribute float aHeight;
        uniform float uClock;
        uniform float uWindMult;
        varying float vRole;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vRole = aRole;
          vHeight = aHeight;
          vec3 origin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = fract(sin(dot(origin.xz, vec2(127.1, 311.7))) * 43758.5453);
          vec3 pos = position;
          pos.x += sin(uClock * 0.8 + seed * 10.0) * aHeight * aHeight * 0.08 * uWindMult;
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
        varying float vRole;
        varying float vHeight;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float moonLit = pow(clamp(dot(vNormal, normalize(vec3(0.0, 0.55, -1.0))) * 0.5 + 0.5, 0.0, 1.0), 1.6);
          vec3 woodCol = vec3(0.032, 0.018, 0.024);
          vec3 sakuraCol = mix(vec3(0.28, 0.085, 0.165), vec3(0.76, 0.36, 0.52), moonLit * 0.68 + vHeight * 0.32);
          sakuraCol = mix(sakuraCol, uAccentDeep * 0.55, uEnvBlend * 0.65);
          vec3 col = mix(woodCol, sakuraCol, step(0.5, vRole));

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(16.0, 54.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const trees = new THREE.InstancedMesh(treeGeo, treeMat, SAKURA_TREE_COUNT.high);
  trees.name = 'sakura-shoreline-trees';
  trees.frustumCulled = false;
  let treePlaced = 0;
  let treeAttempts = 0;
  while (treePlaced < SAKURA_TREE_COUNT.high && treeAttempts < 300) {
    treeAttempts += 1;
    const side = treePlaced % 2 === 0 ? -1 : 1;
    const x = side * (7.2 + random() * 14.5);
    const z = -22.0 + random() * 24.0;
    if (z > 1.0 && Math.abs(x) < 7.8) continue;
    const sc = 0.85 + random() * 0.65;
    dummy.position.set(x, -0.22, z);
    dummy.rotation.set(0, side * -0.5 + (random() - 0.5) * 0.8, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trees.setMatrixAt(treePlaced, dummy.matrix);
    treePlaced += 1;
  }
  trees.instanceMatrix.needsUpdate = true;
  group.add(trees);

  // 5. Instanced Floating Water Lanterns (HDR Đèn hoa đăng)
  const lanternGeo = trackGeo(createWaterLanternGeometry());
  const lanternMat = trackMat(
    new THREE.ShaderMaterial({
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
          float driftA = uClock * 0.042 * mix(0.6, 1.3, vSeed);
          float ca = cos(driftA);
          float sa = sin(driftA);
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec2 rotated = vec2(wp.x * ca - wp.z * sa, wp.x * sa + wp.z * ca);
          wp.x = rotated.x;
          wp.z = rotated.y;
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
          float flicker = 0.88 + 0.12 * sin(uClock * 3.1 + vSeed * 25.0);
          vec3 baseWood = vec3(0.045, 0.024, 0.020);
          vec3 paperGlow = mix(vec3(1.85, 0.92, 0.48), uAccentHot, 0.25)
            * (1.15 - 0.28 * vHeight) * flicker;
          vec3 col = mix(baseWood, paperGlow, step(0.5, vRole));

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.85, 0.22 * pow(align, 1.6) + 0.78 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(22.0, 56.0, camDist), 1.3));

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
    const r = 4.5 + Math.sqrt(random()) * 27.0;
    const angle = random() * Math.PI * 2;
    const scale = 0.85 + random() * 0.55;
    dummy.position.set(Math.cos(angle) * r, -0.175, Math.sin(angle) * r);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    lanterns.setMatrixAt(i, dummy.matrix);
  }
  lanterns.instanceMatrix.needsUpdate = true;
  group.add(lanterns);

  // 6. Drifting 3D Sakura Petals
  const petalPositions = new Float32Array(PETAL_COUNT * 3);
  const petalBase = new Float32Array(PETAL_COUNT * 3);
  const petalSeeds = new Float32Array(PETAL_COUNT);
  for (let i = 0; i < PETAL_COUNT; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = 2.8 + random() * 22.0;
    const y = random() * 6.5;
    petalBase.set([Math.cos(angle) * r, y, Math.sin(angle) * r], i * 3);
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
          vAlpha = 0.58 + 0.42 * sin(uClock * 2.1 + aSeed * 31.0);
          gl_PointSize = clamp((30.0 + aSeed * 18.0) / max(2.2, -mvPos.z), 2.4, 10.5);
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
      pads.count = PAD_COUNT[tier];
      lanterns.count = LANTERN_COUNT[tier];
      trees.count = Math.min(treePlaced, SAKURA_TREE_COUNT[tier]);
      petals.visible = tier !== 'low';
      bokeh.group.visible = sky.visible && tier !== 'low';

      if (petals.visible) {
        const wind = uniforms.uWindMult.value;
        for (let i = 0; i < PETAL_COUNT; i += 1) {
          const o = i * 3;
          const seed = petalSeeds[i];
          const fall = (petalBase[o + 1] - clock * (0.28 + seed * 0.25) * Math.max(0.5, wind * 0.7)) % 6.5;
          const y = fall < 0 ? fall + 6.5 : fall;
          petalPositions[o] = petalBase[o] + Math.sin(clock * 0.9 + seed * 14.0) * 0.65 * wind;
          petalPositions[o + 1] = y - 0.1;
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
