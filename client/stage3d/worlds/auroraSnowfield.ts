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
  skyZenith: [0.006, 0.012, 0.034],
  skyMid: [0.014, 0.036, 0.076],
  skyEdge: [0.040, 0.088, 0.148],
  mistCool: [0.12, 0.24, 0.42],
  mistWarm: [0.34, 0.68, 0.88],
  accentDeep: [0.18, 1.38, 1.05],
  accentHot: [1.55, 2.02, 2.18],
  groundLow: [0.022, 0.042, 0.080],
  groundHigh: [0.078, 0.128, 0.205],
  particleA: [1.55, 2.15, 2.45],
  particleB: [2.05, 2.25, 2.48],
  bokehLow: [0.22, 0.48, 0.74],
  bokehHigh: [0.62, 0.84, 0.96],
  windMult: 1.25,
  starBoost: 1.35,
  emberUnderGlow: 0.0,
  envBlend: 0.0,
};

const SPIRE_COUNT = { high: 4200, medium: 2400, low: 950 } as const;
const GLINT_COUNT = 1800;
const SNOW_COUNT = 560;

function createIceCrystalAndSnowDriftGeometry(): THREE.BufferGeometry {
  // Multi-faceted crystalline spires emerging from a soft snow mound
  const positions: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const specs: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0, 0.11, 0.48],
    [0.12, 0.06, 0.08, 0.34],
    [-0.10, 0.07, 0.09, 0.36],
  ];
  for (const [ox, oz, rad, h] of specs) {
    const cone = new THREE.ConeGeometry(rad, h, 5, 1);
    cone.translate(ox, h * 0.5, oz);
    const pos = cone.attributes.position;
    const idx = cone.index!;
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      heights.push(Math.min(1, pos.getY(i) / h));
    }
    for (let i = 0; i < idx.count; i += 1) {
      indices.push(vOff + idx.getX(i));
    }
    vOff += pos.count;
    cone.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Đỉnh Tuyết Cực Quang — Polar starlight, vivid lower-horizon emerald-violet Aurora Borealis
 * curtains, alpine snow ridges, dense crystal fields, diamond glints & falling snow.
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

  // 1. Sky Dome: Polar starfield + Vivid Multi-Curtain Aurora Borealis swept right across visible horizon sky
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
          float centerFocus = pow(forwardAlign, 3.6);
          float broadFocus = pow(forwardAlign, 1.5);

          vec2 starUv = vec2(az * 0.55, d.y) * 215.0;
          float sh = hash21(floor(starUv));
          float sd = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.11, sd)) * step(0.974, sh);
          float twinkle = 0.72 + 0.28 * sin(uClock * (1.7 + sh * 2.4) + sh * 43.0);
          col += vec3(1.0, 1.12, 1.28) * uStarBoost * star * twinkle * smoothstep(0.04, 0.20, h);

          // Animated Multi-Curtain Aurora Borealis positioned directly above horizon ridges
          if (h > 0.015) {
            float wave1 = sin(az * 2.8 + uClock * 0.22) * 0.032 + fbm(vec2(az * 2.4 + uClock * 0.035, 1.7)) * 0.055;
            float wave2 = cos(az * 4.2 - uClock * 0.16) * 0.028 + fbm(vec2(az * 3.4 - uClock * 0.028, 4.9)) * 0.055;

            float bottomEdge1 = smoothstep(0.03 + wave1, 0.075 + wave1, h);
            float curtain1 = bottomEdge1 * exp(-max(0.0, h - (0.075 + wave1)) / 0.055);
            float bottomEdge2 = smoothstep(0.07 + wave2, 0.12 + wave2, h);
            float curtain2 = bottomEdge2 * exp(-max(0.0, h - (0.12 + wave2)) / 0.068);

            float rays1 = pow(0.5 + 0.5 * sin(az * 34.0 + wave1 * 24.0 + uClock * 0.45), 2.4);
            float rays2 = pow(0.5 + 0.5 * sin(az * 46.0 - wave2 * 22.0 - uClock * 0.36), 2.2);
            float verticalStreaks = 0.55 + 0.45 * fbm(vec2(az * 16.0, h * 5.0 - uClock * 0.11));

            vec3 emeraldCurtain = mix(uAccentDeep * 1.18, uAccentHot * 0.92, smoothstep(0.05, 0.14, h));
            vec3 violetTop = mix(vec3(0.52, 0.24, 1.12), uAccentHot * 0.72, 0.25);

            float arcMask = smoothstep(-0.15, 0.60, forwardAlign);
            col += emeraldCurtain * curtain1 * (0.45 + 1.05 * rays1) * verticalStreaks * arcMask * 1.42;
            col += violetTop * curtain2 * (0.35 + 0.85 * rays2) * verticalStreaks * arcMask * 0.96;
          }

          float alpine = (0.015 + 0.042 * pow(fbm(vec2(az * 4.2 + 2.1, 3.1)), 1.25)) * (1.0 - 0.45 * centerFocus);
          float alpineMask = 1.0 - smoothstep(alpine - 0.005, alpine + 0.007, h);
          col = mix(col, uSkyMid * 0.82 + vec3(0.016, 0.032, 0.064), alpineMask * 0.86 * smoothstep(-0.04, 0.004, h));

          float band = exp(-pow((h - 0.002) / 0.032, 2.0));
          col += mix(uMistCool, uMistWarm, 0.28 + 0.72 * broadFocus) * band * (0.32 + 0.42 * centerFocus);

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

  // 2. Undulating Snowfield Ground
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

          float drift = fbm(wp * 0.25);
          float crisp = vnoise(wp * 1.9);
          vec3 col = mix(uGroundLow, uGroundHigh, drift * 0.72 + crisp * 0.28);

          float auroraWave = 0.5 + 0.5 * sin(wp.x * 0.16 + uClock * 0.25);
          col += uAccentDeep * auroraWave * 0.055 * smoothstep(4.5, 26.0, dist);

          if (uEmberUnderGlow > 0.01) {
            col += uAccentDeep * smoothstep(0.66, 0.9, crisp) * uEmberUnderGlow * 0.25 * smoothstep(3.1, 4.4, dist);
          }

          float warmSpill = exp(-max(0.0, dist - 2.65) * 0.62);
          col += vec3(0.24, 0.135, 0.06) * warmSpill;

          float align = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.8, 0.25 * pow(align, 1.6) + 0.75 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 54.0, camDist), 1.18));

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

  // 3. Dense Crystalline Ice Spires
  const spireGeo = trackGeo(createIceCrystalAndSnowDriftGeometry());
  const spireMat = trackMat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uGroundLow: uniforms.uGroundLow,
        uMistCool: uniforms.uMistCool,
        uMistWarm: uniforms.uMistWarm,
        uAccentDeep: uniforms.uAccentDeep,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        varying float vHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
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
        varying float vHeight;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        ${GLSL_SCENIC_COMMON}
        void main() {
          float facet = clamp(dot(vNormal, normalize(vec3(0.35, 0.75, -0.55))) * 0.5 + 0.5, 0.0, 1.0);
          vec3 iceBase = mix(uGroundLow * 1.4, uMistWarm * 0.48, 0.25 + 0.55 * vHeight);
          vec3 col = iceBase + uAccentDeep * pow(facet, 2.2) * 0.22 * vHeight;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float align = clamp(-dirXZ.y, 0.0, 1.0);
          vec3 horizonMist = mix(uMistCool, uMistWarm * 0.8, 0.25 * pow(align, 1.6) + 0.75 * pow(align, 4.0));
          col = mix(col, horizonMist, pow(smoothstep(15.0, 52.0, camDist), 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const spires = new THREE.InstancedMesh(spireGeo, spireMat, SPIRE_COUNT.high);
  spires.name = 'aurora-ice-spires';
  spires.frustumCulled = false;

  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < SPIRE_COUNT.high && attempts < SPIRE_COUNT.high * 8) {
    attempts += 1;
    const t = random();
    const radius = Math.sqrt(4.8 * 4.8 + t * (56 * 56 - 4.8 * 4.8));
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z > 2.0 && Math.abs(x) < 4.9) continue;
    if (z < -1.8 && Math.abs(x) < 3.8) continue;

    const sc = (0.55 + random() * 0.78) * (1 + Math.max(0, (radius - 13) / 26));
    dummy.position.set(x, -0.19, z);
    dummy.rotation.set((random() - 0.5) * 0.18, random() * Math.PI * 2, (random() - 0.5) * 0.18);
    dummy.scale.set(sc, sc * (0.7 + random() * 0.65), sc);
    dummy.updateMatrix();
    spires.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  spires.instanceMatrix.needsUpdate = true;
  group.add(spires);

  // 4. Diamond-Ice HDR Glints across Snow
  const glintPos = new Float32Array(GLINT_COUNT * 3);
  const glintSeeds = new Float32Array(GLINT_COUNT);
  for (let i = 0; i < GLINT_COUNT; i += 1) {
    const r = Math.sqrt(3.4 * 3.4 + random() * (52 * 52 - 3.4 * 3.4));
    const a = random() * Math.PI * 2;
    glintPos.set([Math.cos(a) * r, -0.06 + random() * 0.12, Math.sin(a) * r], i * 3);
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
          float s = 0.5 + 0.5 * sin(uClock * (1.3 + aSeed * 2.5) + aSeed * 91.0);
          vTwinkle = pow(s, 2.4);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((21.0 + aSeed * 13.0) / max(3.0, -mvPos.z), 1.8, 5.6);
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
          float core = pow(1.0 - r, 2.4);
          vec3 col = mix(uParticleA, uParticleB, step(0.75, vSeed));
          gl_FragColor = vec4(col, core * vTwinkle * 0.92);
        }
      `,
    }),
  );
  const glints = new THREE.Points(glintGeo, glintMat);
  glints.name = 'aurora-snow-glints';
  group.add(glints);

  // 5. Falling 3D Snowflakes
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
      spires.count = Math.min(placed, SPIRE_COUNT[tier]);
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
