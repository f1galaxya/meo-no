import * as THREE from 'three';
import type { EnvironmentType } from '../../shared/types.ts';

export type LavenderQualityTier = 'high' | 'medium' | 'low';

export interface LavenderSky {
  group: THREE.Group;
  update(
    time: number,
    reducedMotion: boolean,
    quality: LavenderQualityTier | boolean,
    useComposer?: boolean,
  ): void;
  setEnvironment(envType: EnvironmentType | null): void;
  setBackdropVisible(visible: boolean): void;
  dispose(): void;
}

// Each instance packs 4 offset micro-blossoms -> 24k instances = 96,000 fine flower buds in 1 draw call
const HIGH_CLUSTER_COUNT = 24000;
const MEDIUM_CLUSTER_COUNT = 13000;
const LOW_CLUSTER_COUNT = 5500;
const SPARKLE_COUNT = 1200;

interface LavenderEnvPreset {
  skyZenith: [number, number, number];
  skyMid: [number, number, number];
  skyEdge: [number, number, number];
  mistCool: [number, number, number];
  mistWarm: [number, number, number];
  mistHot: [number, number, number];
  ringDeep: [number, number, number];
  ringWarm: [number, number, number];
  ringHot: [number, number, number];
  groundSoil: [number, number, number];
  groundLow: [number, number, number];
  groundHigh: [number, number, number];
  edgeMist: [number, number, number];
  centerMist: [number, number, number];
  flowerRoot: [number, number, number];
  flowerTint: [number, number, number];
  flowerRimCool: [number, number, number];
  flowerRimWarm: [number, number, number];
  sparkleA: [number, number, number];
  sparkleB: [number, number, number];
  moteColor: [number, number, number];
  bokehLow: [number, number, number];
  bokehHigh: [number, number, number];
  flowerMix: number;
  windMult: number;
  starBoost: number;
  emberUnderGlow: number;
}

const ENV_SKY_PRESETS: Record<'default' | EnvironmentType, LavenderEnvPreset> = {
  // Default Round 4 Viola cosmic lavender horizon
  default: {
    skyZenith: [0.014, 0.013, 0.028],
    skyMid: [0.044, 0.040, 0.068],
    skyEdge: [0.110, 0.098, 0.155],
    mistCool: [0.20, 0.16, 0.30],
    mistWarm: [0.88, 0.72, 0.56],
    mistHot: [1.08, 0.88, 0.70],
    ringDeep: [1.18, 0.68, 0.28],
    ringWarm: [1.52, 1.06, 0.56],
    ringHot: [2.15, 1.92, 1.48],
    groundSoil: [0.014, 0.010, 0.026],
    groundLow: [0.014, 0.009, 0.036],
    groundHigh: [0.046, 0.028, 0.105],
    edgeMist: [0.20, 0.16, 0.30],
    centerMist: [0.90, 0.74, 0.60],
    flowerRoot: [0.009, 0.006, 0.024],
    flowerTint: [0.16, 0.10, 0.38],
    flowerRimCool: [0.20, 0.16, 0.42],
    flowerRimWarm: [0.72, 0.58, 0.44],
    sparkleA: [2.4, 2.02, 1.38],
    sparkleB: [1.85, 1.72, 2.25],
    moteColor: [1.9, 1.65, 1.22],
    bokehLow: [0.42, 0.34, 0.62],
    bokehHigh: [0.76, 0.70, 0.84],
    flowerMix: 0.0,
    windMult: 1.0,
    starBoost: 1.0,
    emberUnderGlow: 0.0,
  },
  // Vạn Kiếp Lôi Trì — Stormy violet-indigo sky + electric magenta-violet lightning ring
  envTripleDraw: {
    skyZenith: [0.016, 0.008, 0.036],
    skyMid: [0.056, 0.024, 0.102],
    skyEdge: [0.135, 0.068, 0.215],
    mistCool: [0.28, 0.16, 0.44],
    mistWarm: [1.05, 0.62, 1.38],
    mistHot: [1.48, 1.05, 1.85],
    ringDeep: [0.85, 0.28, 1.45],
    ringWarm: [1.28, 0.64, 1.75],
    ringHot: [2.10, 1.62, 2.45],
    groundSoil: [0.012, 0.006, 0.026],
    groundLow: [0.014, 0.006, 0.042],
    groundHigh: [0.048, 0.018, 0.108],
    edgeMist: [0.30, 0.18, 0.46],
    centerMist: [1.18, 0.80, 1.44],
    flowerRoot: [0.007, 0.003, 0.018],
    flowerTint: [0.072, 0.022, 0.165],
    flowerRimCool: [0.28, 0.12, 0.54],
    flowerRimWarm: [0.68, 0.38, 0.92],
    sparkleA: [2.15, 1.55, 2.55],
    sparkleB: [1.55, 1.95, 2.45],
    moteColor: [1.75, 1.25, 2.25],
    bokehLow: [0.46, 0.24, 0.68],
    bokehHigh: [0.82, 0.62, 0.96],
    flowerMix: 0.78,
    windMult: 2.5,
    starBoost: 0.75,
    emberUnderGlow: 0.0,
  },
  // Hải Để Huyền Cảnh — Deep abyssal ocean teal-navy + bioluminescent cyan vortex
  envBottomDraw: {
    skyZenith: [0.004, 0.018, 0.032],
    skyMid: [0.012, 0.056, 0.088],
    skyEdge: [0.036, 0.135, 0.185],
    mistCool: [0.08, 0.30, 0.42],
    mistWarm: [0.42, 1.18, 1.38],
    mistHot: [0.95, 1.68, 1.85],
    ringDeep: [0.12, 0.88, 1.18],
    ringWarm: [0.38, 1.38, 1.62],
    ringHot: [1.45, 2.22, 2.38],
    groundSoil: [0.004, 0.012, 0.022],
    groundLow: [0.004, 0.018, 0.036],
    groundHigh: [0.014, 0.054, 0.092],
    edgeMist: [0.12, 0.32, 0.44],
    centerMist: [0.66, 1.28, 1.44],
    flowerRoot: [0.002, 0.009, 0.020],
    flowerTint: [0.012, 0.082, 0.135],
    flowerRimCool: [0.06, 0.30, 0.46],
    flowerRimWarm: [0.28, 0.76, 0.88],
    sparkleA: [1.15, 2.25, 2.45],
    sparkleB: [1.85, 2.35, 2.15],
    moteColor: [0.92, 2.05, 2.22],
    bokehLow: [0.16, 0.48, 0.62],
    bokehHigh: [0.56, 0.88, 0.94],
    flowerMix: 0.84,
    windMult: 0.65,
    starBoost: 1.25,
    emberUnderGlow: 0.0,
  },
  // Thiên Cơ Quan Tượng Đài — Astral midnight indigo + golden astrolabe eclipse & rich stars
  envOpenTop: {
    skyZenith: [0.008, 0.012, 0.034],
    skyMid: [0.026, 0.036, 0.086],
    skyEdge: [0.082, 0.095, 0.175],
    mistCool: [0.18, 0.20, 0.36],
    mistWarm: [1.28, 1.04, 0.58],
    mistHot: [1.75, 1.48, 0.96],
    ringDeep: [1.28, 0.78, 0.22],
    ringWarm: [1.72, 1.26, 0.48],
    ringHot: [2.35, 2.08, 1.35],
    groundSoil: [0.007, 0.009, 0.024],
    groundLow: [0.008, 0.011, 0.034],
    groundHigh: [0.026, 0.034, 0.092],
    edgeMist: [0.20, 0.22, 0.38],
    centerMist: [1.38, 1.18, 0.78],
    flowerRoot: [0.005, 0.006, 0.020],
    flowerTint: [0.034, 0.042, 0.132],
    flowerRimCool: [0.18, 0.22, 0.48],
    flowerRimWarm: [0.88, 0.68, 0.32],
    sparkleA: [2.55, 2.18, 1.15],
    sparkleB: [1.95, 2.15, 2.45],
    moteColor: [2.15, 1.85, 1.08],
    bokehLow: [0.28, 0.32, 0.58],
    bokehHigh: [0.78, 0.72, 0.62],
    flowerMix: 0.72,
    windMult: 0.95,
    starBoost: 2.2,
    emberUnderGlow: 0.0,
  },
  // Tĩnh Tâm Cốc — Tranquil jade-emerald valley + serene moonlit jade ring
  envSilentValley: {
    skyZenith: [0.008, 0.020, 0.018],
    skyMid: [0.022, 0.058, 0.050],
    skyEdge: [0.068, 0.132, 0.112],
    mistCool: [0.14, 0.30, 0.26],
    mistWarm: [0.68, 1.26, 1.02],
    mistHot: [1.18, 1.66, 1.42],
    ringDeep: [0.26, 0.95, 0.66],
    ringWarm: [0.58, 1.42, 1.08],
    ringHot: [1.68, 2.18, 1.88],
    groundSoil: [0.007, 0.015, 0.012],
    groundLow: [0.008, 0.022, 0.018],
    groundHigh: [0.024, 0.064, 0.052],
    edgeMist: [0.16, 0.32, 0.28],
    centerMist: [0.84, 1.32, 1.12],
    flowerRoot: [0.004, 0.012, 0.011],
    flowerTint: [0.022, 0.088, 0.068],
    flowerRimCool: [0.12, 0.36, 0.30],
    flowerRimWarm: [0.46, 0.82, 0.66],
    sparkleA: [1.45, 2.35, 1.88],
    sparkleB: [2.05, 2.25, 2.08],
    moteColor: [1.28, 2.05, 1.72],
    bokehLow: [0.24, 0.52, 0.44],
    bokehHigh: [0.66, 0.88, 0.78],
    flowerMix: 0.80,
    windMult: 0.35,
    starBoost: 1.1,
    emberUnderGlow: 0.0,
  },
  // Hàn Băng Tuyệt Địa — Glacial aurora frost-blue sky + icy white-blue eclipse + frost-kissed petals
  envFrozenSanctum: {
    skyZenith: [0.008, 0.018, 0.042],
    skyMid: [0.026, 0.056, 0.112],
    skyEdge: [0.088, 0.148, 0.235],
    mistCool: [0.24, 0.38, 0.58],
    mistWarm: [0.86, 1.24, 1.56],
    mistHot: [1.48, 1.78, 2.05],
    ringDeep: [0.42, 0.98, 1.48],
    ringWarm: [0.88, 1.48, 1.88],
    ringHot: [1.92, 2.25, 2.48],
    groundSoil: [0.012, 0.022, 0.042],
    groundLow: [0.018, 0.034, 0.068],
    groundHigh: [0.072, 0.118, 0.188],
    edgeMist: [0.26, 0.40, 0.58],
    centerMist: [1.08, 1.38, 1.65],
    flowerRoot: [0.010, 0.018, 0.040],
    flowerTint: [0.16, 0.27, 0.45],
    flowerRimCool: [0.36, 0.58, 0.85],
    flowerRimWarm: [0.78, 0.94, 1.12],
    sparkleA: [1.75, 2.25, 2.55],
    sparkleB: [2.20, 2.38, 2.55],
    moteColor: [1.55, 2.05, 2.38],
    bokehLow: [0.38, 0.56, 0.82],
    bokehHigh: [0.82, 0.92, 1.02],
    flowerMix: 0.84,
    windMult: 1.45,
    starBoost: 1.35,
    emberUnderGlow: 0.0,
  },
  // Cửu Trọng Thiên Áp — Aurum-inspired amber-gold cosmos + molten gold black hole + burnished gold meadow
  envHandLimit: {
    skyZenith: [0.024, 0.014, 0.008],
    skyMid: [0.078, 0.046, 0.020],
    skyEdge: [0.185, 0.115, 0.048],
    mistCool: [0.34, 0.22, 0.10],
    mistWarm: [1.45, 1.02, 0.44],
    mistHot: [1.92, 1.54, 0.88],
    ringDeep: [1.42, 0.72, 0.16],
    ringWarm: [1.85, 1.24, 0.42],
    ringHot: [2.42, 2.08, 1.32],
    groundSoil: [0.018, 0.010, 0.004],
    groundLow: [0.024, 0.013, 0.005],
    groundHigh: [0.088, 0.048, 0.014],
    edgeMist: [0.34, 0.22, 0.11],
    centerMist: [1.48, 1.12, 0.58],
    flowerRoot: [0.014, 0.008, 0.003],
    flowerTint: [0.145, 0.078, 0.016],
    flowerRimCool: [0.42, 0.24, 0.07],
    flowerRimWarm: [1.05, 0.76, 0.30],
    sparkleA: [2.55, 2.05, 1.05],
    sparkleB: [2.35, 2.15, 1.65],
    moteColor: [2.25, 1.75, 0.88],
    bokehLow: [0.62, 0.40, 0.16],
    bokehHigh: [0.94, 0.78, 0.48],
    flowerMix: 0.88,
    windMult: 1.15,
    starBoost: 0.9,
    emberUnderGlow: 0.18,
  },
  // Vô Tận Bát Quái Trận — Mystical teal-jade cosmos + turquoise Bagua ring + swirling field
  envShuffleOnDraw: {
    skyZenith: [0.006, 0.022, 0.026],
    skyMid: [0.018, 0.068, 0.072],
    skyEdge: [0.056, 0.148, 0.148],
    mistCool: [0.14, 0.34, 0.34],
    mistWarm: [0.58, 1.32, 1.18],
    mistHot: [1.12, 1.78, 1.62],
    ringDeep: [0.18, 1.08, 0.94],
    ringWarm: [0.52, 1.52, 1.38],
    ringHot: [1.58, 2.28, 2.15],
    groundSoil: [0.005, 0.014, 0.016],
    groundLow: [0.006, 0.022, 0.026],
    groundHigh: [0.020, 0.066, 0.070],
    edgeMist: [0.16, 0.34, 0.34],
    centerMist: [0.76, 1.36, 1.24],
    flowerRoot: [0.004, 0.012, 0.016],
    flowerTint: [0.018, 0.092, 0.096],
    flowerRimCool: [0.10, 0.42, 0.42],
    flowerRimWarm: [0.42, 0.88, 0.80],
    sparkleA: [1.28, 2.38, 2.18],
    sparkleB: [1.95, 2.40, 2.32],
    moteColor: [1.15, 2.12, 1.98],
    bokehLow: [0.20, 0.56, 0.54],
    bokehHigh: [0.62, 0.92, 0.88],
    flowerMix: 0.80,
    windMult: 1.85,
    starBoost: 1.15,
    emberUnderGlow: 0.0,
  },
  // Huyết Lệ Đoạn Nhai — Crimson Blood Moon sky + deep crimson blossom sea + rising embers
  envDiscardTax: {
    skyZenith: [0.022, 0.005, 0.009],
    skyMid: [0.068, 0.013, 0.022],
    skyEdge: [0.175, 0.032, 0.044],
    mistCool: [0.32, 0.07, 0.10],
    mistWarm: [1.28, 0.32, 0.24],
    mistHot: [1.75, 0.72, 0.52],
    ringDeep: [1.45, 0.20, 0.16],
    ringWarm: [1.82, 0.48, 0.32],
    ringHot: [2.38, 1.38, 1.02],
    groundSoil: [0.016, 0.004, 0.006],
    groundLow: [0.022, 0.005, 0.009],
    groundHigh: [0.078, 0.013, 0.022],
    edgeMist: [0.34, 0.08, 0.11],
    centerMist: [1.34, 0.48, 0.38],
    flowerRoot: [0.012, 0.003, 0.005],
    flowerTint: [0.115, 0.014, 0.024],
    flowerRimCool: [0.38, 0.07, 0.12],
    flowerRimWarm: [0.95, 0.32, 0.24],
    sparkleA: [2.52, 1.15, 0.78],
    sparkleB: [2.25, 1.65, 1.38],
    moteColor: [2.20, 0.95, 0.62],
    bokehLow: [0.58, 0.14, 0.22],
    bokehHigh: [0.92, 0.48, 0.46],
    flowerMix: 0.88,
    windMult: 1.35,
    starBoost: 0.7,
    emberUnderGlow: 0.42,
  },
  // U Minh Thâm Ngục (Ngục Tối Vô Tận) — Obsidian abyss sky + blazing molten-amber sealing ring + charred obsidian-ember field
  envEndlessDungeon: {
    skyZenith: [0.010, 0.006, 0.006],
    skyMid: [0.036, 0.018, 0.011],
    skyEdge: [0.105, 0.046, 0.018],
    mistCool: [0.18, 0.08, 0.04],
    mistWarm: [1.22, 0.58, 0.16],
    mistHot: [1.75, 1.08, 0.42],
    ringDeep: [1.48, 0.52, 0.10],
    ringWarm: [1.88, 0.98, 0.24],
    ringHot: [2.48, 1.85, 0.88],
    groundSoil: [0.012, 0.006, 0.004],
    groundLow: [0.015, 0.007, 0.005],
    groundHigh: [0.052, 0.020, 0.009],
    edgeMist: [0.20, 0.09, 0.04],
    centerMist: [1.28, 0.68, 0.24],
    flowerRoot: [0.008, 0.004, 0.003],
    flowerTint: [0.038, 0.016, 0.012],
    flowerRimCool: [0.22, 0.09, 0.04],
    flowerRimWarm: [0.98, 0.48, 0.14],
    sparkleA: [2.58, 1.48, 0.48],
    sparkleB: [2.35, 1.88, 0.95],
    moteColor: [2.35, 1.32, 0.42],
    bokehLow: [0.36, 0.14, 0.06],
    bokehHigh: [0.82, 0.46, 0.18],
    flowerMix: 0.92,
    windMult: 0.7,
    starBoost: 0.55,
    emberUnderGlow: 1.05,
  },
};

function createMicroLavenderClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const heights: number[] = [];
  const budIds: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  const buds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.0, 0.0, 0.24, 0.088, 0.0],
    [0.11, 0.07, 0.20, 0.078, 0.27],
    [-0.10, 0.06, 0.22, 0.082, 0.54],
    [0.02, -0.11, 0.18, 0.074, 0.81],
  ];

  for (const [bx, bz, budH, halfW, budSeed] of buds) {
    for (let plane = 0; plane < 2; plane += 1) {
      const angle = plane * (Math.PI * 0.5) + budSeed * 2.1;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      positions.push(
        bx - halfW * ca, 0.0, bz - halfW * sa,
        bx + halfW * ca, 0.0, bz + halfW * sa,
        bx - halfW * ca, budH, bz - halfW * sa,
        bx + halfW * ca, budH, bz + halfW * sa,
      );
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      heights.push(0, 0, 1, 1);
      budIds.push(budSeed, budSeed, budSeed, budSeed);

      indices.push(
        vertexOffset + 0, vertexOffset + 1, vertexOffset + 3,
        vertexOffset + 0, vertexOffset + 3, vertexOffset + 2,
      );
      vertexOffset += 4;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geometry.setAttribute('aBud', new THREE.Float32BufferAttribute(budIds, 1));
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
  x *= 1.0;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 linearToSrgbApprox(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}
`;

function c3(rgb: readonly [number, number, number]): THREE.Color {
  return new THREE.Color(rgb[0], rgb[1], rgb[2]);
}

function lerpRgbUniform(
  uniform: { value: THREE.Color },
  target: readonly [number, number, number],
  alpha: number,
): void {
  uniform.value.r += (target[0] - uniform.value.r) * alpha;
  uniform.value.g += (target[1] - uniform.value.g) * alpha;
  uniform.value.b += (target[2] - uniform.value.b) * alpha;
}

function lavenderHillHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const fadeIn = Math.min(1, Math.max(0, (r - 3.6) / 6.5));
  const fadeOut = 1 - Math.min(1, Math.max(0, (r - 38) / 28));
  const wave =
    Math.sin(x * 0.17 + z * 0.11) * 0.26 +
    Math.cos(x * 0.11 - z * 0.22) * 0.18 +
    Math.sin(x * 0.39 + z * 0.31) * 0.08;
  return wave * fadeIn * fadeOut;
}

/**
 * Viola-inspired cinematic cosmic lavender horizon with smooth 1.1s 3D world
 * morphing across all 9 Environment (Trận Pháp) cards.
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

  const base = ENV_SKY_PRESETS.default;
  let targetPreset: LavenderEnvPreset = base;
  let lastUpdateTime: number | null = null;
  let lastTier: LavenderQualityTier | null = null;

  const sharedUniforms = {
    uClock: { value: 0 },
    uApplyToneMap: { value: 0 },
    uSkyZenith: { value: c3(base.skyZenith) },
    uSkyMid: { value: c3(base.skyMid) },
    uSkyEdge: { value: c3(base.skyEdge) },
    uMistCool: { value: c3(base.mistCool) },
    uMistWarm: { value: c3(base.mistWarm) },
    uMistHot: { value: c3(base.mistHot) },
    uRingDeep: { value: c3(base.ringDeep) },
    uRingWarm: { value: c3(base.ringWarm) },
    uRingHot: { value: c3(base.ringHot) },
    uGroundSoil: { value: c3(base.groundSoil) },
    uGroundLow: { value: c3(base.groundLow) },
    uGroundHigh: { value: c3(base.groundHigh) },
    uEdgeMist: { value: c3(base.edgeMist) },
    uCenterMist: { value: c3(base.centerMist) },
    uFlowerRoot: { value: c3(base.flowerRoot) },
    uFlowerTint: { value: c3(base.flowerTint) },
    uFlowerRimCool: { value: c3(base.flowerRimCool) },
    uFlowerRimWarm: { value: c3(base.flowerRimWarm) },
    uSparkleA: { value: c3(base.sparkleA) },
    uSparkleB: { value: c3(base.sparkleB) },
    uMoteColor: { value: c3(base.moteColor) },
    uBokehLow: { value: c3(base.bokehLow) },
    uBokehHigh: { value: c3(base.bokehHigh) },
    uFlowerMix: { value: base.flowerMix },
    uWindMult: { value: base.windMult },
    uStarBoost: { value: base.starBoost },
    uEmberUnderGlow: { value: base.emberUnderGlow },
  };

  // 1. Unified HDR Sky Dome + Crisp Interstellar-Style Black Hole + Focused Layered Horizon Mist
  const skyMaterial = mat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uApplyToneMap: sharedUniforms.uApplyToneMap,
        uSkyZenith: sharedUniforms.uSkyZenith,
        uSkyMid: sharedUniforms.uSkyMid,
        uSkyEdge: sharedUniforms.uSkyEdge,
        uMistCool: sharedUniforms.uMistCool,
        uMistWarm: sharedUniforms.uMistWarm,
        uMistHot: sharedUniforms.uMistHot,
        uRingDeep: sharedUniforms.uRingDeep,
        uRingWarm: sharedUniforms.uRingWarm,
        uRingHot: sharedUniforms.uRingHot,
        uStarBoost: sharedUniforms.uStarBoost,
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
        uniform vec3 uMistHot;
        uniform vec3 uRingDeep;
        uniform vec3 uRingWarm;
        uniform vec3 uRingHot;
        uniform float uStarBoost;
        varying vec3 vDir;
        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float az = atan(d.x, -d.z);

          vec3 col = mix(uSkyEdge, uSkyMid, smoothstep(0.015, 0.16, h));
          col = mix(col, uSkyZenith, smoothstep(0.14, 0.52, h));

          float forwardAlign = clamp(dot(normalize(vec2(d.x, d.z)), vec2(0.0, -1.0)), 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.5);
          float broadFocus = pow(forwardAlign, 1.8);

          float cloudLayer1 = fbm(vec2(az * 5.2 + uClock * 0.012, h * 46.0));
          float cloudLayer2 = fbm(vec2(az * 9.5 - uClock * 0.018 + 3.7, h * 78.0));
          float wisps = 0.72 + 0.28 * (cloudLayer1 * 0.65 + cloudLayer2 * 0.35);

          float thinBand = exp(-pow((h + 0.002) / 0.018, 2.0));
          float midMist = exp(-pow((h - 0.002) / 0.038, 2.0));
          float upperVeil = exp(-pow((h - 0.018) / 0.085, 2.0));

          col += mix(uMistCool, uMistWarm, 0.20 + 0.80 * broadFocus)
            * upperVeil * (0.14 + 0.24 * centerFocus) * wisps;
          col += mix(uMistCool * 1.25, uMistWarm, 0.28 + 0.72 * broadFocus)
            * midMist * (0.24 + 0.46 * centerFocus) * wisps;
          col += mix(uMistCool * 1.35, uMistHot, 0.24 + 0.76 * centerFocus)
            * thinBand * (0.30 + 0.56 * centerFocus) * (0.82 + 0.18 * cloudLayer2);

          // Subtle cosmic violet-magenta nebula dust ribbons across upper sky
          float nebulaBand = smoothstep(0.10, 0.42, h) * (1.0 - smoothstep(0.45, 0.82, h));
          float neb1 = fbm(vec2(az * 2.4 + 1.3 + uClock * 0.006, h * 11.0));
          float neb2 = fbm(vec2(az * 4.8 - 2.1 - uClock * 0.008, h * 19.0));
          float nebula = smoothstep(0.42, 0.82, neb1 * 0.65 + neb2 * 0.35) * nebulaBand;
          col += mix(uSkyEdge * 0.75, uMistCool * 0.42, neb2) * nebula * 0.65;

          vec2 starUv = vec2(az * 0.55, d.y) * 205.0;
          vec2 cell = floor(starUv);
          float sh = hash21(cell);
          float starDist = length(fract(starUv) - 0.5);
          float star = (1.0 - smoothstep(0.02, 0.12, starDist)) * step(0.975, sh);
          float twinkle = 0.7 + 0.3 * sin(uClock * (1.6 + sh * 2.6) + sh * 45.0);
          col += vec3(1.15, 1.1, 1.28) * uStarBoost * star * twinkle * smoothstep(0.045, 0.18, h);

          if (d.z < -0.15) {
            vec3 bhCenter = normalize(vec3(0.0, 0.056, -1.0));
            vec3 bhRight = vec3(1.0, 0.0, 0.0);
            vec3 bhUp = normalize(cross(bhRight, bhCenter));
            float denom = max(0.25, dot(d, bhCenter));
            vec2 p = vec2(dot(d, bhRight), dot(d, bhUp)) / denom;

            float coreR = 0.088;
            float r = length(p);
            float theta = atan(p.y, p.x);

            float swirl1 = fbm(vec2(theta * 3.5 + uClock * 0.055, r * 42.0 - uClock * 0.08));
            float swirl2 = sin(theta * 22.0 + swirl1 * 6.5 - uClock * 0.28);
            float filaments = 0.72 + 0.28 * (0.5 + 0.5 * swirl2);

            float shadowMask = 1.0 - smoothstep(coreR - 0.0018, coreR + 0.0018, r);
            float aboveMistFloor = smoothstep(-0.068, -0.036, p.y);
            col = mix(col, vec3(0.004, 0.003, 0.008), shadowMask * aboveMistFloor);

            float archR = length(vec2(p.x * 0.995, p.y * 0.975));
            float outsideCore = smoothstep(coreR - 0.0015, coreR + 0.0025, r);
            float archGate = smoothstep(-0.064, -0.022, p.y);

            float photonRing = exp(-pow((archR - (coreR + 0.0028)) / 0.0034, 2.0));
            float plasmaArc = exp(-pow((archR - (coreR + 0.0115)) / 0.0090, 2.0));
            float tightRim = exp(-pow((archR - (coreR + 0.020)) / 0.019, 2.0));

            col += uRingHot * photonRing * 2.0 * outsideCore * archGate;
            col += mix(uRingDeep, uRingWarm, filaments) * plasmaArc * (1.26 * filaments) * outsideCore * archGate;
            col += uRingDeep * tightRim * 0.24 * outsideCore * archGate;

            float beltY = p.y + 0.056;
            float flare = 1.0 + 1.35 * smoothstep(coreR * 0.85, coreR * 1.9, abs(p.x));
            float beltThick = (0.0072 + 0.0062 * exp(-p.x * p.x * 16.0)) * flare;
            float beltCore = exp(-pow(beltY / beltThick, 2.0)) * exp(-abs(p.x) * 1.45);
            float beltRibbon = exp(-pow((beltY - 0.0075) / (beltThick * 1.7), 2.0)) * exp(-abs(p.x) * 1.1);
            float beltStreaks = 0.74 + 0.26 * fbm(vec2(p.x * 20.0 - uClock * 0.16, beltY * 72.0));

            float beltMask = mix(outsideCore, 1.0, smoothstep(-0.044, -0.068, p.y));
            col += mix(uRingWarm, uRingHot, 0.78) * beltCore * (1.42 * beltStreaks) * beltMask;
            col += mix(uRingDeep, uRingWarm, 0.58) * beltRibbon * (0.54 * beltStreaks) * beltMask;
          }

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const sky = new THREE.Mesh(geo(new THREE.SphereGeometry(115, 48, 32)), skyMaterial);
  sky.renderOrder = 100;
  sky.frustumCulled = false;
  group.add(sky);

  // 2. Seamless Ground Bed dissolving invisibly into focused horizon mist
  const groundMaterial = mat(
    new THREE.ShaderMaterial({
      transparent: true,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uApplyToneMap: sharedUniforms.uApplyToneMap,
        uGroundSoil: sharedUniforms.uGroundSoil,
        uGroundLow: sharedUniforms.uGroundLow,
        uGroundHigh: sharedUniforms.uGroundHigh,
        uEdgeMist: sharedUniforms.uEdgeMist,
        uCenterMist: sharedUniforms.uCenterMist,
        uEmberUnderGlow: sharedUniforms.uEmberUnderGlow,
        uRingDeep: sharedUniforms.uRingDeep,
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
        uniform vec3 uGroundSoil;
        uniform vec3 uGroundLow;
        uniform vec3 uGroundHigh;
        uniform vec3 uEdgeMist;
        uniform vec3 uCenterMist;
        uniform float uEmberUnderGlow;
        uniform vec3 uRingDeep;
        varying vec3 vWorldPos;
        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          vec2 wp = vWorldPos.xz;
          float dist = length(wp);
          float camDist = length(vWorldPos - cameraPosition);

          float n1 = vnoise(wp * 0.48);
          float n2 = vnoise(wp * 2.8 + vec2(4.1, 2.7));

          vec3 flowerBed = mix(uGroundLow, uGroundHigh, n1 * 0.65 + n2 * 0.35);
          vec3 col = mix(uGroundSoil, flowerBed, smoothstep(2.90, 3.55, dist));

          if (uEmberUnderGlow > 0.01) {
            float seam = smoothstep(0.68, 0.90, fbm(wp * 0.65 + vec2(0.0, uClock * 0.04)));
            col += uRingDeep * seam * uEmberUnderGlow * 0.28 * smoothstep(3.1, 4.2, dist);
          }

          float lanternSpill = exp(-max(0.0, dist - 2.6) * 0.72);
          col += vec3(0.11, 0.062, 0.03) * lanternSpill;

          vec2 dirXZ = normalize(wp + vec2(0.0001));
          float forwardAlign = clamp(-dirXZ.y, 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.6);
          vec3 horizonMist = mix(uEdgeMist, uCenterMist, 0.18 * broadFocus + 0.82 * centerFocus);

          float fogBlend = smoothstep(15.0, 52.0, camDist);
          col = mix(col, horizonMist, pow(fogBlend, 1.18));
          float edgeAlpha = 1.0 - smoothstep(42.0, 66.0, camDist);
          if (edgeAlpha < 0.002) discard;

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, edgeAlpha);
        }
      `,
    }),
  );

  const groundGeo = geo(new THREE.CircleGeometry(145, 72));
  groundGeo.rotateX(-Math.PI / 2);
  const groundPosAttr = groundGeo.attributes.position;
  for (let i = 0; i < groundPosAttr.count; i += 1) {
    const gx = groundPosAttr.getX(i);
    const gz = groundPosAttr.getZ(i);
    groundPosAttr.setY(i, -0.18 + lavenderHillHeight(gx, gz));
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, groundMaterial);
  ground.renderOrder = -10;
  group.add(ground);

  // 3. Micro-Fine Velvet Flower Sea (48k clusters x 4 buds = 192,000 tiny buds in 1 draw call)
  const clusterGeo = geo(createMicroLavenderClusterGeometry());
  const flowerSeaMat = mat(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uApplyToneMap: sharedUniforms.uApplyToneMap,
        uFlowerRoot: sharedUniforms.uFlowerRoot,
        uFlowerTint: sharedUniforms.uFlowerTint,
        uFlowerMix: sharedUniforms.uFlowerMix,
        uFlowerRimCool: sharedUniforms.uFlowerRimCool,
        uFlowerRimWarm: sharedUniforms.uFlowerRimWarm,
        uEdgeMist: sharedUniforms.uEdgeMist,
        uCenterMist: sharedUniforms.uCenterMist,
        uWindMult: sharedUniforms.uWindMult,
        uEmberUnderGlow: sharedUniforms.uEmberUnderGlow,
        uRingDeep: sharedUniforms.uRingDeep,
      },
      vertexShader: /* glsl */ `
        attribute float aHeight;
        attribute float aBud;
        uniform float uClock;
        uniform float uWindMult;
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
            vColor = vec3(0.16, 0.10, 0.38);
          #endif

          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vSeed = fract(sin(dot(instOrigin.xz + aBud * 17.3, vec2(127.1, 311.7))) * 43758.5453);

          float windT = uClock * mix(0.75, 1.35, clamp((uWindMult - 0.5) * 0.5, 0.0, 1.0));
          float wave = sin(windT * 1.1 + instOrigin.x * 0.28 + instOrigin.z * 0.22 + vSeed * 4.0);
          float gust = cos(windT * 0.68 - instOrigin.x * 0.14 + instOrigin.z * 0.30);
          vec3 transformed = position;
          float bend = aHeight * aHeight * uWindMult;
          transformed.x += (wave * 0.032 + gust * 0.016) * bend;
          transformed.z += (gust * 0.022 - wave * 0.014) * bend;

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uClock;
        uniform float uApplyToneMap;
        uniform vec3 uFlowerRoot;
        uniform vec3 uFlowerTint;
        uniform float uFlowerMix;
        uniform vec3 uFlowerRimCool;
        uniform vec3 uFlowerRimWarm;
        uniform vec3 uEdgeMist;
        uniform vec3 uCenterMist;
        uniform float uEmberUnderGlow;
        uniform vec3 uRingDeep;
        varying float vHeight;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        varying float vSeed;

        ${GLSL_NOISE_AND_TONEMAP}

        void main() {
          vec2 p = (vUv - vec2(0.5, 0.44)) * vec2(2.05, 1.85);
          float petalLobe = 0.86 + 0.14 * sin(atan(p.y, p.x) * 5.0 + vSeed * 6.2831);
          if (length(p) > petalLobe && vUv.y > 0.22) discard;
          if (abs(vUv.x - 0.5) > 0.44 && vUv.y <= 0.22) discard;

          float microGrain = vnoise(vUv * 8.0 + vec2(vSeed * 23.0, vSeed * 11.0));

          float lum = dot(vColor, vec3(0.299, 0.587, 0.114));
          vec3 morphedBase = uFlowerTint * mix(0.68, 1.48, clamp(lum * 3.2, 0.0, 1.0));
          vec3 petalCol = mix(vColor, morphedBase, uFlowerMix);

          vec3 midCol = petalCol * (0.42 + 0.26 * microGrain);
          vec3 tipCol = petalCol * (0.84 + 0.34 * microGrain) + uFlowerRimCool * 0.09;

          vec3 col = mix(uFlowerRoot, midCol, smoothstep(0.0, 0.45, vHeight));
          col = mix(col, tipCol, smoothstep(0.40, 1.0, vHeight));

          if (uEmberUnderGlow > 0.01) {
            float pulse = 0.72 + 0.28 * sin(uClock * 1.4 + vSeed * 18.0);
            col += uRingDeep * uEmberUnderGlow * (1.0 - vHeight) * 0.26 * pulse;
          }

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 holeDir = normalize(vec3(0.0, 0.18, -1.0));
          float backScatter = pow(clamp(dot(-viewDir, holeDir) * 0.5 + 0.5, 0.0, 1.0), 2.8);
          float tipCatch = smoothstep(0.62, 1.0, vHeight) * smoothstep(0.38, 0.9, microGrain);

          vec3 rimTint = mix(uFlowerRimCool, uFlowerRimWarm, backScatter);
          col += rimTint * tipCatch * (0.10 + 0.18 * backScatter);

          float tableDist = length(vWorldPos.xz);
          float lanternWarm = exp(-max(0.0, tableDist - 3.0) * 0.48) * (0.25 + 0.75 * vHeight);
          col += vec3(0.28, 0.16, 0.075) * lanternWarm * 0.32;

          float camDist = length(vWorldPos - cameraPosition);
          vec2 dirXZ = normalize(vWorldPos.xz + vec2(0.0001));
          float forwardAlign = clamp(-dirXZ.y, 0.0, 1.0);
          float centerFocus = pow(forwardAlign, 4.0);
          float broadFocus = pow(forwardAlign, 1.6);
          vec3 horizonMist = mix(uEdgeMist, uCenterMist, 0.18 * broadFocus + 0.82 * centerFocus);

          float fogBlend = smoothstep(15.0, 54.0, camDist);
          col = mix(col, horizonMist, pow(fogBlend, 1.18));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const flowerSea = new THREE.InstancedMesh(clusterGeo, flowerSeaMat, HIGH_CLUSTER_COUNT);
  flowerSea.name = 'lavender-flower-sea';
  flowerSea.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const minR = 3.2;
  const maxR = 66.0;

  for (let i = 0; i < HIGH_CLUSTER_COUNT; i += 1) {
    const t = random();
    const isNearBand = i % 3 !== 0;
    const r0 = isNearBand ? minR : 11.0;
    const r1 = isNearBand ? 22.0 : maxR;
    const radius = Math.sqrt(r0 * r0 + t * (r1 * r1 - r0 * r0));
    const angle = random() * Math.PI * 2;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const distScale = 1.0 + Math.min(1.6, Math.max(0, (radius - 13.0) / 26.0));
    const sx = (0.78 + random() * 0.50) * distScale;
    const sy = (0.82 + random() * 0.62) * (0.94 + distScale * 0.18);

    dummy.position.set(x, -0.18 + lavenderHillHeight(x, z), z);
    dummy.rotation.set(
      (random() - 0.5) * 0.18,
      random() * Math.PI * 2,
      (random() - 0.5) * 0.18,
    );
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    flowerSea.setMatrixAt(i, dummy.matrix);

    const accentRoll = random();
    if (accentRoll > 0.991) {
      tint.setHSL(0.71 + random() * 0.04, 0.18 + random() * 0.12, 0.46 + random() * 0.12);
    } else {
      tint.setHSL(0.685 + random() * 0.055, 0.52 + random() * 0.22, 0.10 + random() * 0.14);
    }
    flowerSea.setColorAt(i, tint);
  }
  flowerSea.instanceMatrix.needsUpdate = true;
  if (flowerSea.instanceColor) flowerSea.instanceColor.needsUpdate = true;
  group.add(flowerSea);

  // 4. Dedicated Starry Flower-Field Sparkles (1,500 pinpoint HDR glints across the meadow)
  const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleSeeds = new Float32Array(SPARKLE_COUNT);
  for (let i = 0; i < SPARKLE_COUNT; i += 1) {
    const t = random();
    const radius = Math.sqrt(3.6 * 3.6 + t * (54.0 * 54.0 - 3.6 * 3.6));
    const angle = random() * Math.PI * 2;
    const sx = Math.cos(angle) * radius;
    const sz = Math.sin(angle) * radius;
    sparklePositions.set(
      [sx, 0.04 + lavenderHillHeight(sx, sz) + random() * 0.19, sz],
      i * 3,
    );
    sparkleSeeds[i] = random();
  }
  const sparkleGeo = geo(new THREE.BufferGeometry());
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
  sparkleGeo.setAttribute('aSeed', new THREE.BufferAttribute(sparkleSeeds, 1));

  const sparkleMat = mat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uSparkleA: sharedUniforms.uSparkleA,
        uSparkleB: sharedUniforms.uSparkleB,
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uClock;
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          float wave = 0.5 + 0.5 * sin(uClock * (1.2 + aSeed * 2.6) + aSeed * 97.3);
          vTwinkle = pow(wave, 2.6);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float distFade = 1.0 - smoothstep(26.0, 58.0, -mvPos.z);
          vTwinkle *= (0.35 + 0.65 * distFade);
          gl_PointSize = clamp((19.0 + aSeed * 12.0) / max(3.0, -mvPos.z), 1.6, 5.2);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSparkleA;
        uniform vec3 uSparkleB;
        varying float vTwinkle;
        varying float vSeed;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float core = pow(1.0 - r, 2.8);
          vec3 col = mix(uSparkleA, uSparkleB, step(0.78, vSeed));
          gl_FragColor = vec4(col, core * vTwinkle * 0.92);
        }
      `,
    }),
  );

  const sparkles = new THREE.Points(sparkleGeo, sparkleMat);
  sparkles.name = 'lavender-field-sparkles';
  group.add(sparkles);

  // 5. Floating Cosmic Motes drifting above the flower sea
  const moteCount = 120;
  const moteBase = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  const moteIndices = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    const a = random() * Math.PI * 2;
    const r = 3.8 + random() * 18.0;
    moteBase.set([Math.cos(a) * r, 0.28 + random() * 2.9, Math.sin(a) * r], i * 3);
    motePhases[i] = random() * Math.PI * 2;
    moteIndices[i] = i;
  }

  const moteGeo = geo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(moteBase, 3));
  moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhases, 1));
  moteGeo.setAttribute('aIndex', new THREE.BufferAttribute(moteIndices, 1));

  const moteMat = mat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms: {
        uClock: sharedUniforms.uClock,
        uMoteColor: sharedUniforms.uMoteColor,
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aIndex;
        uniform float uClock;
        varying float vPulse;
        void main() {
          vPulse = 0.38 + 0.62 * sin(uClock * 1.25 + aPhase);
          vec3 pos = position;
          pos.x += sin(uClock * 0.24 + aIndex) * 0.35;
          pos.y += sin(uClock * 0.42 + aIndex * 1.7) * 0.22;
          pos.z += cos(uClock * 0.19 + aIndex) * 0.35;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = clamp(20.0 / max(1.8, -mvPos.z), 1.8, 7.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uMoteColor;
        varying float vPulse;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float alpha = pow(1.0 - r, 2.5) * vPulse * 0.72;
          gl_FragColor = vec4(uMoteColor, alpha);
        }
      `,
    }),
  );

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'lavender-horizon-motes';
  group.add(motes);

  // 6. Soft Out-of-Focus Foreground Bokeh Petals framing extreme lower-left & lower-right margins
  const bokehGroup = new THREE.Group();
  bokehGroup.name = 'lavender-foreground-bokeh';
  const bokehGeo = geo(new THREE.PlaneGeometry(1.15, 1.35));
  const bokehMat = mat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uApplyToneMap: sharedUniforms.uApplyToneMap,
        uBokehLow: sharedUniforms.uBokehLow,
        uBokehHigh: sharedUniforms.uBokehHigh,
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
        ${GLSL_NOISE_AND_TONEMAP}
        void main() {
          vec2 p = (vUv - vec2(0.5, 0.5)) * vec2(2.0, 1.8);
          float petal1 = exp(-dot(p - vec2(0.0, 0.14), p - vec2(0.0, 0.14)) * 3.8);
          float petal2 = exp(-dot(p - vec2(-0.32, -0.18), p - vec2(-0.32, -0.18)) * 4.4);
          float petal3 = exp(-dot(p - vec2(0.30, -0.14), p - vec2(0.30, -0.14)) * 4.4);
          float alpha = clamp((petal1 + petal2 * 0.75 + petal3 * 0.75) * 0.42, 0.0, 0.46);
          vec3 col = mix(uBokehLow, uBokehHigh, smoothstep(0.15, 0.85, vUv.y));
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const bokehSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-4.35, 1.38, 7.65, 1.15, -0.28],
    [-3.75, 1.02, 8.15, 0.88, 0.18],
    [4.45, 1.42, 7.6, 1.22, 0.24],
    [3.88, 1.04, 8.1, 0.92, -0.22],
  ];
  const bokehMeshes: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }> = [];
  bokehSpecs.forEach(([x, y, z, scale, rotZ], idx) => {
    const mesh = new THREE.Mesh(bokehGeo, bokehMat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.rotation.z = rotZ;
    mesh.renderOrder = 12;
    bokehGroup.add(mesh);
    bokehMeshes.push({ mesh, baseX: x, baseY: y, phase: idx * 1.65 });
  });
  group.add(bokehGroup);

  const stepEnvInterpolation = (alpha: number): void => {
    lerpRgbUniform(sharedUniforms.uSkyZenith, targetPreset.skyZenith, alpha);
    lerpRgbUniform(sharedUniforms.uSkyMid, targetPreset.skyMid, alpha);
    lerpRgbUniform(sharedUniforms.uSkyEdge, targetPreset.skyEdge, alpha);
    lerpRgbUniform(sharedUniforms.uMistCool, targetPreset.mistCool, alpha);
    lerpRgbUniform(sharedUniforms.uMistWarm, targetPreset.mistWarm, alpha);
    lerpRgbUniform(sharedUniforms.uMistHot, targetPreset.mistHot, alpha);
    lerpRgbUniform(sharedUniforms.uRingDeep, targetPreset.ringDeep, alpha);
    lerpRgbUniform(sharedUniforms.uRingWarm, targetPreset.ringWarm, alpha);
    lerpRgbUniform(sharedUniforms.uRingHot, targetPreset.ringHot, alpha);
    lerpRgbUniform(sharedUniforms.uGroundSoil, targetPreset.groundSoil, alpha);
    lerpRgbUniform(sharedUniforms.uGroundLow, targetPreset.groundLow, alpha);
    lerpRgbUniform(sharedUniforms.uGroundHigh, targetPreset.groundHigh, alpha);
    lerpRgbUniform(sharedUniforms.uEdgeMist, targetPreset.edgeMist, alpha);
    lerpRgbUniform(sharedUniforms.uCenterMist, targetPreset.centerMist, alpha);
    lerpRgbUniform(sharedUniforms.uFlowerRoot, targetPreset.flowerRoot, alpha);
    lerpRgbUniform(sharedUniforms.uFlowerTint, targetPreset.flowerTint, alpha);
    lerpRgbUniform(sharedUniforms.uFlowerRimCool, targetPreset.flowerRimCool, alpha);
    lerpRgbUniform(sharedUniforms.uFlowerRimWarm, targetPreset.flowerRimWarm, alpha);
    lerpRgbUniform(sharedUniforms.uSparkleA, targetPreset.sparkleA, alpha);
    lerpRgbUniform(sharedUniforms.uSparkleB, targetPreset.sparkleB, alpha);
    lerpRgbUniform(sharedUniforms.uMoteColor, targetPreset.moteColor, alpha);
    lerpRgbUniform(sharedUniforms.uBokehLow, targetPreset.bokehLow, alpha);
    lerpRgbUniform(sharedUniforms.uBokehHigh, targetPreset.bokehHigh, alpha);

    sharedUniforms.uFlowerMix.value +=
      (targetPreset.flowerMix - sharedUniforms.uFlowerMix.value) * alpha;
    sharedUniforms.uWindMult.value +=
      (targetPreset.windMult - sharedUniforms.uWindMult.value) * alpha;
    sharedUniforms.uStarBoost.value +=
      (targetPreset.starBoost - sharedUniforms.uStarBoost.value) * alpha;
    sharedUniforms.uEmberUnderGlow.value +=
      (targetPreset.emberUnderGlow - sharedUniforms.uEmberUnderGlow.value) * alpha;
  };

  return {
    group,
    setEnvironment(envType) {
      targetPreset = envType ? ENV_SKY_PRESETS[envType] : ENV_SKY_PRESETS.default;
    },
    setBackdropVisible(visible) {
      sky.visible = visible;
      bokehGroup.visible = visible;
    },
    update(time, reducedMotion, quality, useComposer = false) {
      const clock = reducedMotion ? 0 : time;
      const dt =
        lastUpdateTime === null ? 0.016 : Math.min(0.1, Math.max(0.0, time - lastUpdateTime));
      lastUpdateTime = time;
      const morphAlpha = reducedMotion ? 1.0 : Math.min(1.0, dt * 3.0);
      stepEnvInterpolation(morphAlpha);

      sharedUniforms.uClock.value = clock;
      sharedUniforms.uApplyToneMap.value = useComposer ? 0.0 : 1.0;

      const tier: LavenderQualityTier =
        typeof quality === 'boolean' ? (quality ? 'low' : 'high') : quality;
      if (lastTier !== tier) {
        lastTier = tier;
        flowerSea.count =
          tier === 'high'
            ? HIGH_CLUSTER_COUNT
            : tier === 'medium'
              ? MEDIUM_CLUSTER_COUNT
              : LOW_CLUSTER_COUNT;
        motes.visible = tier !== 'low';
        sparkles.visible = true;
      }
      bokehGroup.visible = sky.visible && tier !== 'low';

      if (bokehGroup.visible) {
        for (const item of bokehMeshes) {
          item.mesh.position.x = item.baseX + Math.sin(clock * 0.45 + item.phase) * 0.08;
          item.mesh.position.y = item.baseY + Math.cos(clock * 0.38 + item.phase) * 0.05;
        }
      }
    },
    dispose() {
      geometries.forEach((item) => item.dispose());
      materials.forEach((item) => item.dispose());
      group.removeFromParent();
    },
  };
}
