import * as THREE from 'three';

export type LavenderQualityTier = 'high' | 'medium' | 'low';

export interface LavenderSky {
  group: THREE.Group;
  update(
    time: number,
    reducedMotion: boolean,
    quality: LavenderQualityTier | boolean,
    useComposer?: boolean,
  ): void;
  setBackdropVisible(visible: boolean): void;
  dispose(): void;
}

const HIGH_TUFT_COUNT = 42000;
const MEDIUM_TUFT_COUNT = 26000;
const LOW_TUFT_COUNT = 10000;

/**
 * Builds a low, full 3-plane crossed floral cluster (12 triangles) designed to
 * read as soft rounded violet blossom cushions from an elevated card-table camera.
 */
function createLavenderTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (let plane = 0; plane < 3; plane += 1) {
    const angle = (plane / 3) * Math.PI;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const offset = (plane - 1) * 0.04;

    // Wide rounded cushion profile instead of tall sharp spikes
    const rows: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 0.24, 0.0],
      [0.24, 0.30, 0.55],
      [0.44, 0.21, 1.0],
    ];

    for (const [y, halfW, hVal] of rows) {
      positions.push(
        -halfW * ca + offset * sa, y, -halfW * sa - offset * ca,
        halfW * ca + offset * sa, y, halfW * sa - offset * ca,
      );
      uvs.push(0, hVal, 1, hVal);
      heights.push(hVal, hVal);
    }

    indices.push(
      vertexOffset + 0, vertexOffset + 1, vertexOffset + 3,
      vertexOffset + 0, vertexOffset + 3, vertexOffset + 2,
      vertexOffset + 2, vertexOffset + 3, vertexOffset + 5,
      vertexOffset + 2, vertexOffset + 5, vertexOffset + 4,
    );
    vertexOffset += 6;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const GLSL_NOISE_AND_TONEMAP = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    value += amp * vnoise(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    amp *= 0.5;
  }
  return value;
}

vec3 acesApprox(vec3 x) {
  x *= 1.02;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 linearToSrgbApprox(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}
`;

/**
 * Viola-inspired cinematic cosmic lavender horizon:
 * deep slate-violet sky + monumental dark black hole with HDR golden-cream Einstein ring
 * + seamless 360° luminous horizon mist shelf + velvety dark-violet sparkling flower sea.
 */
export function createLavenderSky(): LavenderSky {
  const group = new THREE.Group();
  group.name = 'lavender-cosmic-garden';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  const geo = <T extends THREE.BufferGeometry>(value: T): T => {
    geometries.add(value);
    return value;
  };
  const mat = <T extends THREE.Material>(value: T): T => {
    materials.add(value);
    return value;
  };

  let seed = 47219;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const sharedUniforms = {
    uClock: { value: 0 },
    uApplyToneMap: { value: 0 },
  };

  // 1. Unified HDR Sky Dome + Monumental Gravitational-Lensing Black Hole + Horizon Mist Shelf
  const skyMaterial = mat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uApplyToneMap: sharedUniforms.uApplyToneMap,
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
        varying vec3 vDir;
        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;

          // Deep dusty cosmic slate-violet sky (preserves strong contrast behind the golden arch)
          vec3 zenithCol = vec3(0.016, 0.015, 0.036);
          vec3 midSkyCol = vec3(0.048, 0.044, 0.082);
          vec3 lowSkyCol = vec3(0.115, 0.102, 0.165);
          vec3 col = mix(lowSkyCol, midSkyCol, smoothstep(0.02, 0.18, h));
          col = mix(col, zenithCol, smoothstep(0.16, 0.56, h));

          // Azimuth alignment toward the black hole along -Z
          vec3 bhCenter = normalize(vec3(0.0, 0.052, -1.0));
          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float azimuthGlow = pow(forwardAlign, 2.2);

          // Crisp luminous horizon mist shelf kept tight at the horizon so upper sky stays deep & rich
          float cloudSweep = 0.88 + 0.12 * fbm(vec2(atan(d.x, -d.z) * 5.0 + uClock * 0.015, h * 34.0));
          float shelfCore = exp(-pow((h + 0.005) / 0.022, 2.0));
          float shelfGlow = exp(-pow((h - 0.002) / 0.050, 2.0));

          vec3 mistCool = vec3(0.24, 0.21, 0.36);
          vec3 mistCream = vec3(1.22, 1.06, 0.84);
          vec3 horizonShelf = mix(mistCool, mistCream, 0.45 + 0.55 * azimuthGlow);

          col += horizonShelf * shelfGlow * (0.26 + 0.30 * azimuthGlow) * cloudSweep;
          col += mix(vec3(0.54, 0.48, 0.64), vec3(1.52, 1.32, 0.98), azimuthGlow)
            * shelfCore * (0.58 + 0.68 * azimuthGlow) * cloudSweep;

          // Subtle stars in the upper twilight sky
          vec2 starUv = vec2(atan(d.x, -d.z) * 0.55, d.y) * 195.0;
          vec2 cell = floor(starUv);
          float sh = hash21(cell);
          float starDist = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.13, starDist)) * step(0.974, sh);
          float twinkle = 0.72 + 0.28 * sin(uClock * (1.7 + sh * 2.8) + sh * 45.0);
          col += vec3(1.25, 1.18, 1.35) * star * twinkle * smoothstep(0.06, 0.22, h);

          // Monumental Gravitational-Lensing Black Hole rising cleanly below the top HUD
          if (d.z < -0.15) {
            vec3 bhRight = vec3(1.0, 0.0, 0.0);
            vec3 bhUp = normalize(cross(bhRight, bhCenter));
            float denom = max(0.25, dot(d, bhCenter));
            vec2 p = vec2(dot(d, bhRight), dot(d, bhUp)) / denom;

            // Core radius ~5.1°; golden Einstein arch crowns clearly below the top log ticker
            float coreR = 0.088;
            float r = length(p);
            float theta = atan(p.y, p.x);

            // Animated flowing plasma filaments
            float swirl = fbm(vec2(theta * 3.2 + uClock * 0.06, r * 28.0 - uClock * 0.09));
            float streaks = 0.78 + 0.22 * sin(theta * 18.0 + swirl * 6.0 - uClock * 0.32);

            // Razor-crisp dark event horizon silhouette
            float shadowMask = 1.0 - smoothstep(coreR - 0.0022, coreR + 0.0022, r);
            float aboveShelf = smoothstep(-0.072, -0.032, p.y);
            col = mix(col, vec3(0.005, 0.004, 0.011), shadowMask * aboveShelf);

            // Lensed golden-amber Einstein arch & crisp cream-hot photon ring
            float archR = length(vec2(p.x * 0.99, p.y * 0.96));
            float outerSide = smoothstep(coreR - 0.002, coreR + 0.0035, r);
            float aboveHorizon = smoothstep(-0.068, -0.012, p.y);

            float photonRing = exp(-pow((archR - (coreR + 0.0035)) / 0.0055, 2.0));
            float innerArch = exp(-pow((archR - (coreR + 0.015)) / 0.020, 2.0));
            float outerAura = exp(-pow((archR - (coreR + 0.026)) / 0.052, 2.0));

            vec3 richGold = vec3(1.42, 0.86, 0.36);
            vec3 creamHot = vec3(2.35, 1.98, 1.42);

            float ringEnergy =
              photonRing * 2.25 +
              innerArch * (1.32 * streaks) +
              outerAura * 0.36;

            vec3 ringCol = mix(richGold, creamHot, clamp(photonRing * 0.95 + innerArch * 0.45, 0.0, 1.0));
            col += ringCol * ringEnergy * outerSide * aboveHorizon;

            // Horizontal luminous accretion shelf flaring from the base of the black hole
            float beltY = p.y + 0.056;
            float beltWidth = 0.014 + 0.016 * exp(-p.x * p.x * 12.0);
            float beltCore = exp(-pow(beltY / beltWidth, 2.0)) * exp(-abs(p.x) * 1.1);
            float beltFlow = 0.84 + 0.16 * fbm(vec2(p.x * 12.0 - uClock * 0.16, beltY * 42.0));
            float beltOverlay = mix(outerSide, 1.0, smoothstep(-0.036, -0.072, p.y));
            col += mix(richGold, creamHot, 0.65) * beltCore * (1.32 * beltFlow) * beltOverlay;
          }

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const sky = new THREE.Mesh(geo(new THREE.SphereGeometry(110, 48, 32)), skyMaterial);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);

  // 2. Custom Unfogged Ground Plane that seamlessly matches the luminous horizon shelf
  const groundMaterial = mat(
    new THREE.ShaderMaterial({
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: sharedUniforms.uApplyToneMap,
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
        varying vec3 vWorldPos;
        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          vec2 wp = vWorldPos.xz;
          float dist = length(wp);
          float camDist = length(vWorldPos - cameraPosition);

          float n1 = vnoise(wp * 0.42);
          float n2 = vnoise(wp * 2.2 + vec2(4.1, 2.7));

          // Deep indigo-violet shadowed bed beneath the flowers + warm dark soil under table
          vec3 underTable = vec3(0.020, 0.014, 0.036);
          vec3 flowerBed = mix(
            vec3(0.022, 0.012, 0.048),
            vec3(0.068, 0.040, 0.138),
            n1 * 0.65 + n2 * 0.35
          );
          vec3 col = mix(underTable, flowerBed, smoothstep(2.95, 3.65, dist));

          // Warm spill from table lanterns onto the nearby dark soil
          float lanternSpill = exp(-max(0.0, dist - 2.6) * 0.65);
          col += vec3(0.14, 0.08, 0.04) * lanternSpill;

          // Seamless transition into the EXACT luminous horizon shelf of the sky dome
          float towardHole = clamp(-normalize(wp + vec2(0.0001)).y, 0.0, 1.0);
          float azimuthGlow = pow(towardHole, 2.0);
          vec3 horizonMist = mix(vec3(0.46, 0.40, 0.58), vec3(1.48, 1.30, 1.02), azimuthGlow);

          float fogBlend = smoothstep(16.0, 60.0, camDist);
          col = mix(col, horizonMist, pow(fogBlend, 1.2));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const ground = new THREE.Mesh(geo(new THREE.CircleGeometry(140, 64)), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.18;
  group.add(ground);

  // 3. Velvety Deep-Violet Flower Sea with Pinpoint HDR Sparkles (1 InstancedMesh draw call)
  const tuftGeo = geo(createLavenderTuftGeometry());
  const flowerSeaMat = mat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uApplyToneMap: sharedUniforms.uApplyToneMap,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        uniform float uClock;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        varying float vSeed;

        void main() {
          vHeight = aHeight;
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.24, 0.14, 0.48);
          #endif

          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(instOrigin.xz, vec2(127.1, 311.7))) * 43758.5453);

          // Gentle rolling breeze across the violet carpet
          float wave = sin(uClock * 1.05 + instOrigin.x * 0.25 + instOrigin.z * 0.20 + vSeed * 3.1);
          float gust = cos(uClock * 0.65 - instOrigin.x * 0.12 + instOrigin.z * 0.30);
          vec3 transformed = position;
          float bend = aHeight * aHeight;
          transformed.x += (wave * 0.05 + gust * 0.025) * bend;
          transformed.z += (gust * 0.035 - wave * 0.02) * bend;

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        varying float vSeed;

        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          // Soft multi-floret rounded bush silhouette (no sharp triangular spikes!)
          vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
          float dome = sqrt(max(0.0, 1.0 - p.x * p.x));
          float floretBumps = 0.80 + 0.20 * sin(vUv.x * 16.0 + vSeed * 6.28) * sin(vUv.y * 12.0 + vSeed * 4.0);
          if (p.y > dome * floretBumps) discard;

          // Internal petal texture variation so each cushion reads as tiny clustered blossoms
          float microBud = vnoise(vUv * vec2(7.0, 6.0) + vec2(vSeed * 19.0, vSeed * 7.0));

          // Rich dark Viola palette: deep shadow indigo base -> royal blue-violet petals -> soft crest
          vec3 rootCol = vec3(0.011, 0.008, 0.030);
          vec3 midCol = vColor * (0.36 + 0.26 * microBud);
          vec3 tipCol = vColor * (0.74 + 0.28 * microBud) + vec3(0.02, 0.012, 0.055);

          vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.44, vHeight));
          col = mix(col, tipCol, smoothstep(0.40, 1.0, vHeight));

          // Delicate backlit rim highlight along the top petals toward the horizon
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 holeDir = normalize(vec3(0.0, 0.20, -1.0));
          float backScatter = pow(clamp(dot(-viewDir, holeDir) * 0.5 + 0.5, 0.0, 1.0), 2.5);
          float crestMask = smoothstep(0.60, 1.0, vHeight) * smoothstep(0.38, 0.92, microBud);

          vec3 rimTint = mix(vec3(0.24, 0.18, 0.48), vec3(0.78, 0.66, 0.52), backScatter);
          col += rimTint * crestMask * (0.12 + 0.20 * backScatter);

          // Warm lantern spill on petals hugging the walnut table
          float tableDist = length(vWorldPos.xz);
          float lanternWarm = exp(-max(0.0, tableDist - 3.0) * 0.45) * (0.25 + 0.75 * vHeight);
          col += vec3(0.32, 0.19, 0.09) * lanternWarm * 0.35;

          // Pinpoint golden-white HDR glints (exact Viola twinkling starlight field!)
          float sparkleGate = step(0.905, vSeed);
          float sx = 0.32 + fract(vSeed * 37.3) * 0.36;
          float sparklePos = 1.0 - smoothstep(0.0, 0.13, length(vUv - vec2(sx, 0.76)));
          float sparklePulse = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uClock * (1.2 + vSeed * 2.4) + vSeed * 83.1), 3.0);
          col += vec3(2.8, 2.35, 1.62) * sparkleGate * sparklePos * sparklePulse;

          // Seamless atmospheric mist matching the ground & luminous sky shelf (zero hard horizon line!)
          float camDist = length(vWorldPos - cameraPosition);
          float towardHole = clamp(-normalize(vWorldPos.xz + vec2(0.0001)).y, 0.0, 1.0);
          float azimuthGlow = pow(towardHole, 2.0);
          vec3 horizonMist = mix(vec3(0.46, 0.40, 0.58), vec3(1.48, 1.30, 1.02), azimuthGlow);

          float fogBlend = smoothstep(16.0, 58.0, camDist);
          col = mix(col, horizonMist, pow(fogBlend, 1.2));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const flowerSea = new THREE.InstancedMesh(tuftGeo, flowerSeaMat, HIGH_TUFT_COUNT);
  flowerSea.name = 'lavender-flower-sea';
  flowerSea.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const minR = 3.25;
  const maxR = 68.0;

  for (let i = 0; i < HIGH_TUFT_COUNT; i += 1) {
    const t = random();
    const isNearBand = i % 3 !== 0;
    const r0 = isNearBand ? minR : 12.0;
    const r1 = isNearBand ? 24.0 : maxR;
    const radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
    const angle = random() * Math.PI * 2;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Larger cushions further out to form an unbroken velvety horizon carpet
    const distScale = 1.0 + Math.min(1.4, Math.max(0, (radius - 14.0) / 30.0));
    const sx = (0.72 + random() * 0.58) * distScale;
    const sy = (0.58 + random() * 0.56) * (0.92 + distScale * 0.16);

    dummy.position.set(x, -0.18, z);
    dummy.rotation.set(
      (random() - 0.5) * 0.16,
      random() * Math.PI * 2,
      (random() - 0.5) * 0.16,
    );
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    flowerSea.setMatrixAt(i, dummy.matrix);

    // Deep saturated Viola blue-violet petals + rare soft white-lavender accent blooms
    const accentRoll = random();
    if (accentRoll > 0.988) {
      tint.setHSL(0.73 + random() * 0.04, 0.20 + random() * 0.12, 0.52 + random() * 0.10);
    } else {
      tint.setHSL(0.695 + random() * 0.06, 0.56 + random() * 0.22, 0.14 + random() * 0.16);
    }
    flowerSea.setColorAt(i, tint);
  }
  flowerSea.instanceMatrix.needsUpdate = true;
  if (flowerSea.instanceColor) flowerSea.instanceColor.needsUpdate = true;
  group.add(flowerSea);

  // 4. Floating Golden-Ivory Cosmic Motes over the flower sea (subtle HDR points)
  const moteCount = 140;
  const moteBase = new Float32Array(moteCount * 3);
  const motePositions = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.8 + random() * 20.0;
    moteBase.set([Math.cos(a) * r, 0.22 + random() * 3.1, Math.sin(a) * r], i * 3);
    motePhases[i] = random() * Math.PI * 2;
  }
  motePositions.set(moteBase);

  const moteGeo = geo(new THREE.BufferGeometry());
  const moteAttribute = new THREE.BufferAttribute(motePositions, 3);
  moteAttribute.setUsage(THREE.DynamicDrawUsage);
  moteGeo.setAttribute('position', moteAttribute);
  moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhases, 1));

  const moteMat = mat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uClock;
        varying float vPulse;
        void main() {
          vPulse = 0.4 + 0.6 * sin(uClock * 1.3 + aPhase);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(22.0 / max(1.5, -mvPos.z), 2.0, 8.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vPulse;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float alpha = pow(1.0 - r, 2.4) * vPulse * 0.8;
          gl_FragColor = vec4(1.9, 1.65, 1.25, alpha);
        }
      `,
    }),
  );

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'lavender-horizon-motes';
  group.add(motes);

  return {
    group,
    setBackdropVisible(visible) {
      sky.visible = visible;
    },
    update(time, reducedMotion, quality, useComposer = false) {
      const clock = reducedMotion ? 0 : time;
      sharedUniforms.uClock.value = clock;
      sharedUniforms.uApplyToneMap.value = useComposer ? 0.0 : 1.0;

      const tier: LavenderQualityTier =
        typeof quality === 'boolean' ? (quality ? 'low' : 'high') : quality;
      flowerSea.count =
        tier === 'high'
          ? HIGH_TUFT_COUNT
          : tier === 'medium'
            ? MEDIUM_TUFT_COUNT
            : LOW_TUFT_COUNT;
      motes.visible = tier !== 'low';

      if (motes.visible) {
        for (let i = 0; i < moteCount; i += 1) {
          const offset = i * 3;
          motePositions[offset] = moteBase[offset] + Math.sin(clock * 0.24 + i) * 0.35;
          motePositions[offset + 1] = moteBase[offset + 1] + Math.sin(clock * 0.42 + i * 1.7) * 0.22;
          motePositions[offset + 2] = moteBase[offset + 2] + Math.cos(clock * 0.19 + i) * 0.35;
        }
        moteAttribute.needsUpdate = true;
      }
    },
    dispose() {
      geometries.forEach((item) => item.dispose());
      materials.forEach((item) => item.dispose());
      group.removeFromParent();
    },
  };
}
