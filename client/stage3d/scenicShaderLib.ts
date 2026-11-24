import * as THREE from 'three';
import type { EnvironmentType } from '../../shared/types.ts';
import type { ScenicThemeId } from '../themes.ts';

export type ScenicQualityTier = 'high' | 'medium' | 'low';

export interface ScenicWorld {
  id: ScenicThemeId;
  group: THREE.Group;
  update(
    time: number,
    reducedMotion: boolean,
    quality: ScenicQualityTier | boolean,
    useComposer?: boolean,
  ): void;
  setEnvironment(envType: EnvironmentType | null): void;
  setBackdropVisible(visible: boolean): void;
  dispose(): void;
}

export function resolveQualityTier(quality: ScenicQualityTier | boolean): ScenicQualityTier {
  return typeof quality === 'boolean' ? (quality ? 'low' : 'high') : quality;
}

export type RgbTuple = readonly [number, number, number];

export interface ScenicMoodState {
  skyZenith: RgbTuple;
  skyMid: RgbTuple;
  skyEdge: RgbTuple;
  mistCool: RgbTuple;
  mistWarm: RgbTuple;
  accentDeep: RgbTuple;
  accentHot: RgbTuple;
  groundLow: RgbTuple;
  groundHigh: RgbTuple;
  particleA: RgbTuple;
  particleB: RgbTuple;
  bokehLow: RgbTuple;
  bokehHigh: RgbTuple;
  windMult: number;
  starBoost: number;
  emberUnderGlow: number;
  envBlend: number;
}

export const GLSL_SCENIC_COMMON = /* glsl */ `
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
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 linearToSrgbApprox(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}
`;

export const ENV_MOOD_OVERRIDES: Record<EnvironmentType, ScenicMoodState> = {
  envTripleDraw: {
    skyZenith: [0.016, 0.008, 0.036],
    skyMid: [0.056, 0.024, 0.102],
    skyEdge: [0.135, 0.068, 0.215],
    mistCool: [0.28, 0.16, 0.44],
    mistWarm: [1.05, 0.62, 1.38],
    accentDeep: [0.85, 0.28, 1.45],
    accentHot: [1.95, 1.48, 2.35],
    groundLow: [0.014, 0.006, 0.042],
    groundHigh: [0.048, 0.018, 0.108],
    particleA: [2.1, 1.45, 2.45],
    particleB: [1.45, 1.85, 2.35],
    bokehLow: [0.46, 0.24, 0.68],
    bokehHigh: [0.82, 0.62, 0.96],
    windMult: 2.3,
    starBoost: 0.75,
    emberUnderGlow: 0.0,
    envBlend: 0.82,
  },
  envBottomDraw: {
    skyZenith: [0.004, 0.018, 0.032],
    skyMid: [0.012, 0.056, 0.088],
    skyEdge: [0.036, 0.135, 0.185],
    mistCool: [0.08, 0.30, 0.42],
    mistWarm: [0.42, 1.18, 1.38],
    accentDeep: [0.12, 0.88, 1.18],
    accentHot: [1.32, 2.05, 2.22],
    groundLow: [0.004, 0.018, 0.036],
    groundHigh: [0.014, 0.054, 0.092],
    particleA: [1.1, 2.15, 2.35],
    particleB: [1.75, 2.25, 2.05],
    bokehLow: [0.16, 0.48, 0.62],
    bokehHigh: [0.56, 0.88, 0.94],
    windMult: 0.65,
    starBoost: 1.25,
    emberUnderGlow: 0.0,
    envBlend: 0.84,
  },
  envOpenTop: {
    skyZenith: [0.008, 0.012, 0.034],
    skyMid: [0.026, 0.036, 0.086],
    skyEdge: [0.082, 0.095, 0.175],
    mistCool: [0.18, 0.20, 0.36],
    mistWarm: [1.22, 0.98, 0.56],
    accentDeep: [1.22, 0.74, 0.22],
    accentHot: [2.15, 1.9, 1.28],
    groundLow: [0.008, 0.011, 0.034],
    groundHigh: [0.026, 0.034, 0.092],
    particleA: [2.35, 2.0, 1.1],
    particleB: [1.85, 2.05, 2.35],
    bokehLow: [0.28, 0.32, 0.58],
    bokehHigh: [0.78, 0.72, 0.62],
    windMult: 0.95,
    starBoost: 2.1,
    emberUnderGlow: 0.0,
    envBlend: 0.76,
  },
  envSilentValley: {
    skyZenith: [0.008, 0.020, 0.018],
    skyMid: [0.022, 0.058, 0.050],
    skyEdge: [0.068, 0.132, 0.112],
    mistCool: [0.14, 0.30, 0.26],
    mistWarm: [0.68, 1.22, 0.98],
    accentDeep: [0.26, 0.95, 0.66],
    accentHot: [1.58, 2.08, 1.78],
    groundLow: [0.008, 0.022, 0.018],
    groundHigh: [0.024, 0.064, 0.052],
    particleA: [1.4, 2.2, 1.8],
    particleB: [1.95, 2.15, 1.95],
    bokehLow: [0.24, 0.52, 0.44],
    bokehHigh: [0.66, 0.88, 0.78],
    windMult: 0.4,
    starBoost: 1.1,
    emberUnderGlow: 0.0,
    envBlend: 0.78,
  },
  envFrozenSanctum: {
    skyZenith: [0.008, 0.018, 0.042],
    skyMid: [0.026, 0.056, 0.112],
    skyEdge: [0.088, 0.148, 0.235],
    mistCool: [0.24, 0.38, 0.58],
    mistWarm: [0.84, 1.18, 1.48],
    accentDeep: [0.42, 0.98, 1.48],
    accentHot: [1.8, 2.12, 2.38],
    groundLow: [0.018, 0.034, 0.068],
    groundHigh: [0.072, 0.118, 0.188],
    particleA: [1.65, 2.15, 2.45],
    particleB: [2.05, 2.25, 2.42],
    bokehLow: [0.38, 0.56, 0.82],
    bokehHigh: [0.82, 0.92, 1.02],
    windMult: 1.45,
    starBoost: 1.35,
    emberUnderGlow: 0.0,
    envBlend: 0.82,
  },
  envHandLimit: {
    skyZenith: [0.024, 0.014, 0.008],
    skyMid: [0.078, 0.046, 0.020],
    skyEdge: [0.185, 0.115, 0.048],
    mistCool: [0.34, 0.22, 0.10],
    mistWarm: [1.38, 0.98, 0.42],
    accentDeep: [1.35, 0.70, 0.16],
    accentHot: [2.25, 1.92, 1.24],
    groundLow: [0.024, 0.013, 0.005],
    groundHigh: [0.088, 0.048, 0.014],
    particleA: [2.35, 1.9, 1.0],
    particleB: [2.15, 1.98, 1.5],
    bokehLow: [0.62, 0.40, 0.16],
    bokehHigh: [0.94, 0.78, 0.48],
    windMult: 1.15,
    starBoost: 0.9,
    emberUnderGlow: 0.18,
    envBlend: 0.84,
  },
  envShuffleOnDraw: {
    skyZenith: [0.006, 0.022, 0.026],
    skyMid: [0.018, 0.068, 0.072],
    skyEdge: [0.056, 0.148, 0.148],
    mistCool: [0.14, 0.34, 0.34],
    mistWarm: [0.58, 1.28, 1.14],
    accentDeep: [0.18, 1.08, 0.94],
    accentHot: [1.5, 2.15, 2.02],
    groundLow: [0.006, 0.022, 0.026],
    groundHigh: [0.020, 0.066, 0.070],
    particleA: [1.25, 2.25, 2.05],
    particleB: [1.85, 2.25, 2.15],
    bokehLow: [0.20, 0.56, 0.54],
    bokehHigh: [0.62, 0.92, 0.88],
    windMult: 1.8,
    starBoost: 1.15,
    emberUnderGlow: 0.0,
    envBlend: 0.8,
  },
  envDiscardTax: {
    skyZenith: [0.022, 0.005, 0.009],
    skyMid: [0.068, 0.013, 0.022],
    skyEdge: [0.175, 0.032, 0.044],
    mistCool: [0.32, 0.07, 0.10],
    mistWarm: [1.24, 0.32, 0.24],
    accentDeep: [1.4, 0.2, 0.16],
    accentHot: [2.25, 1.32, 0.96],
    groundLow: [0.022, 0.005, 0.009],
    groundHigh: [0.078, 0.013, 0.022],
    particleA: [2.35, 1.1, 0.74],
    particleB: [2.1, 1.55, 1.28],
    bokehLow: [0.58, 0.14, 0.22],
    bokehHigh: [0.92, 0.48, 0.46],
    windMult: 1.35,
    starBoost: 0.7,
    emberUnderGlow: 0.42,
    envBlend: 0.86,
  },
  envEndlessDungeon: {
    skyZenith: [0.010, 0.006, 0.006],
    skyMid: [0.036, 0.018, 0.011],
    skyEdge: [0.105, 0.046, 0.018],
    mistCool: [0.18, 0.08, 0.04],
    mistWarm: [1.18, 0.56, 0.16],
    accentDeep: [1.44, 0.50, 0.10],
    accentHot: [2.35, 1.76, 0.82],
    groundLow: [0.015, 0.007, 0.005],
    groundHigh: [0.052, 0.020, 0.009],
    particleA: [2.42, 1.4, 0.46],
    particleB: [2.2, 1.78, 0.9],
    bokehLow: [0.36, 0.14, 0.06],
    bokehHigh: [0.82, 0.46, 0.18],
    windMult: 0.7,
    starBoost: 0.55,
    emberUnderGlow: 0.95,
    envBlend: 0.88,
  },
};

export function rgbColor(rgb: RgbTuple): THREE.Color {
  return new THREE.Color(rgb[0], rgb[1], rgb[2]);
}

export function lerpRgbUniform(
  uniform: { value: THREE.Color },
  target: RgbTuple,
  alpha: number,
): void {
  uniform.value.r += (target[0] - uniform.value.r) * alpha;
  uniform.value.g += (target[1] - uniform.value.g) * alpha;
  uniform.value.b += (target[2] - uniform.value.b) * alpha;
}

export function createSeededRandom(initialSeed: number): () => number {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export interface ScenicMoodUniforms {
  uClock: { value: number };
  uApplyToneMap: { value: number };
  uSkyZenith: { value: THREE.Color };
  uSkyMid: { value: THREE.Color };
  uSkyEdge: { value: THREE.Color };
  uMistCool: { value: THREE.Color };
  uMistWarm: { value: THREE.Color };
  uAccentDeep: { value: THREE.Color };
  uAccentHot: { value: THREE.Color };
  uGroundLow: { value: THREE.Color };
  uGroundHigh: { value: THREE.Color };
  uParticleA: { value: THREE.Color };
  uParticleB: { value: THREE.Color };
  uBokehLow: { value: THREE.Color };
  uBokehHigh: { value: THREE.Color };
  uWindMult: { value: number };
  uStarBoost: { value: number };
  uEmberUnderGlow: { value: number };
  uEnvBlend: { value: number };
}

export function createScenicMoodUniforms(base: ScenicMoodState): ScenicMoodUniforms {
  return {
    uClock: { value: 0 },
    uApplyToneMap: { value: 0 },
    uSkyZenith: { value: rgbColor(base.skyZenith) },
    uSkyMid: { value: rgbColor(base.skyMid) },
    uSkyEdge: { value: rgbColor(base.skyEdge) },
    uMistCool: { value: rgbColor(base.mistCool) },
    uMistWarm: { value: rgbColor(base.mistWarm) },
    uAccentDeep: { value: rgbColor(base.accentDeep) },
    uAccentHot: { value: rgbColor(base.accentHot) },
    uGroundLow: { value: rgbColor(base.groundLow) },
    uGroundHigh: { value: rgbColor(base.groundHigh) },
    uParticleA: { value: rgbColor(base.particleA) },
    uParticleB: { value: rgbColor(base.particleB) },
    uBokehLow: { value: rgbColor(base.bokehLow) },
    uBokehHigh: { value: rgbColor(base.bokehHigh) },
    uWindMult: { value: base.windMult },
    uStarBoost: { value: base.starBoost },
    uEmberUnderGlow: { value: base.emberUnderGlow },
    uEnvBlend: { value: base.envBlend },
  };
}

export function stepScenicMoodUniforms(
  uniforms: ScenicMoodUniforms,
  target: ScenicMoodState,
  alpha: number,
): void {
  lerpRgbUniform(uniforms.uSkyZenith, target.skyZenith, alpha);
  lerpRgbUniform(uniforms.uSkyMid, target.skyMid, alpha);
  lerpRgbUniform(uniforms.uSkyEdge, target.skyEdge, alpha);
  lerpRgbUniform(uniforms.uMistCool, target.mistCool, alpha);
  lerpRgbUniform(uniforms.uMistWarm, target.mistWarm, alpha);
  lerpRgbUniform(uniforms.uAccentDeep, target.accentDeep, alpha);
  lerpRgbUniform(uniforms.uAccentHot, target.accentHot, alpha);
  lerpRgbUniform(uniforms.uGroundLow, target.groundLow, alpha);
  lerpRgbUniform(uniforms.uGroundHigh, target.groundHigh, alpha);
  lerpRgbUniform(uniforms.uParticleA, target.particleA, alpha);
  lerpRgbUniform(uniforms.uParticleB, target.particleB, alpha);
  lerpRgbUniform(uniforms.uBokehLow, target.bokehLow, alpha);
  lerpRgbUniform(uniforms.uBokehHigh, target.bokehHigh, alpha);
  uniforms.uWindMult.value += (target.windMult - uniforms.uWindMult.value) * alpha;
  uniforms.uStarBoost.value += (target.starBoost - uniforms.uStarBoost.value) * alpha;
  uniforms.uEmberUnderGlow.value += (target.emberUnderGlow - uniforms.uEmberUnderGlow.value) * alpha;
  uniforms.uEnvBlend.value += (target.envBlend - uniforms.uEnvBlend.value) * alpha;
}

export interface ForegroundBokehController {
  group: THREE.Group;
  update(clock: number): void;
}

/** Soft out-of-focus foreground accents framing the extreme lower-left & lower-right corners. */
export function createForegroundBokehGroup(
  name: string,
  uniforms: Pick<ScenicMoodUniforms, 'uApplyToneMap' | 'uBokehLow' | 'uBokehHigh'>,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): ForegroundBokehController {
  const group = new THREE.Group();
  group.name = name;
  const geo = trackGeo(new THREE.PlaneGeometry(1.15, 1.35));
  const mat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: uniforms.uApplyToneMap,
        uBokehLow: uniforms.uBokehLow,
        uBokehHigh: uniforms.uBokehHigh,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uBokehLow;
        uniform vec3 uBokehHigh;
        varying vec2 vUv;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 p = (vUv - vec2(0.5, 0.5)) * vec2(2.0, 1.8);
          float b1 = exp(-dot(p - vec2(0.0, 0.14), p - vec2(0.0, 0.14)) * 3.8);
          float b2 = exp(-dot(p - vec2(-0.32, -0.18), p - vec2(-0.32, -0.18)) * 4.4);
          float b3 = exp(-dot(p - vec2(0.30, -0.14), p - vec2(0.30, -0.14)) * 4.4);
          float alpha = clamp((b1 + b2 * 0.75 + b3 * 0.75) * 0.36, 0.0, 0.42);
          vec3 col = mix(uBokehLow, uBokehHigh, smoothstep(0.15, 0.85, vUv.y));
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const specs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-4.35, 1.38, 7.65, 1.15, -0.28],
    [-3.75, 1.02, 8.15, 0.88, 0.18],
    [4.45, 1.42, 7.6, 1.22, 0.24],
    [3.88, 1.04, 8.1, 0.92, -0.22],
  ];
  const items: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }> = [];
  specs.forEach(([x, y, z, scale, rotZ], idx) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.rotation.z = rotZ;
    mesh.renderOrder = 12;
    group.add(mesh);
    items.push({ mesh, baseX: x, baseY: y, phase: idx * 1.65 });
  });

  return {
    group,
    update(clock) {
      for (const item of items) {
        item.mesh.position.x = item.baseX + Math.sin(clock * 0.45 + item.phase) * 0.08;
        item.mesh.position.y = item.baseY + Math.cos(clock * 0.38 + item.phase) * 0.05;
      }
    },
  };
}

/** Returns true when a world-space XZ point lies strictly behind all gameplay/cutscene camera views. */
export function isBehindScenicCamera(x: number, z: number): boolean {
  return z > 14.5 + Math.abs(x) * 0.35;
}
