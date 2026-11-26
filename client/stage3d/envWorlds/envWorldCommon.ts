import * as THREE from 'three';
import type { EnvironmentType } from '../../../shared/types.ts';
import {
  createSeededRandom,
  GLSL_SCENIC_COMMON,
  isBehindScenicCamera,
  resolveQualityTier,
  type RgbTuple,
  type ScenicQualityTier,
} from '../scenicShaderLib.ts';
import type { TeaTablePalette } from '../teaTable.ts';

export type { ScenicQualityTier };

export interface EnvironmentWorldLighting {
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  keyColorHex: number;
  rimColorHex: number;
  rimPosition: readonly [number, number, number];
  accentHex: number;
  exposure: number;
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
  teaTablePalette: TeaTablePalette;
}

export interface EnvironmentWorld {
  envType: EnvironmentType;
  group: THREE.Group;
  config: EnvironmentWorldLighting;
  update(
    time: number,
    reducedMotion: boolean,
    quality: ScenicQualityTier | boolean,
    useComposer?: boolean,
  ): void;
  dispose(): void;
}

export const ENVIRONMENT_WORLD_CONFIG: Record<EnvironmentType, EnvironmentWorldLighting> = {
  envTripleDraw: {
    bgHex: 0x110724,
    fogHex: 0x160b2e,
    fogDensity: 0.022,
    hemiSkyHex: 0x8b5cf6,
    keyColorHex: 0xd8d0ff,
    rimColorHex: 0xc084fc,
    rimPosition: [0, 4.2, -18],
    accentHex: 0xa855f7,
    exposure: 0.96,
    bloomThreshold: 1.0,
    bloomStrength: 0.48,
    bloomRadius: 0.54,
    teaTablePalette: {
      woodTint: 0x9e94b8,
      edgeColor: 0x201538,
      inlayColor: 0xa78bfa,
      ceramicColor: 0x7c74a4,
      paperColor: 0xe9d5ff,
      paperEmissive: 0xa855f7,
      lanternLight: 0xc084fc,
      haloColor: 0xc084fc,
      steamColor: 0xe9d5ff,
    },
  },
  envBottomDraw: {
    bgHex: 0x041d29,
    fogHex: 0x05212c,
    fogDensity: 0.02,
    hemiSkyHex: 0x38bdf8,
    keyColorHex: 0xb8f3ff,
    rimColorHex: 0x22d3ee,
    rimPosition: [0, 5.2, -16],
    accentHex: 0x22d3ee,
    exposure: 0.96,
    bloomThreshold: 1.02,
    bloomStrength: 0.42,
    bloomRadius: 0.52,
    teaTablePalette: {
      woodTint: 0x9ac5cb,
      edgeColor: 0x0f2f38,
      inlayColor: 0x38bdf8,
      ceramicColor: 0x67c3d4,
      paperColor: 0xcffafe,
      paperEmissive: 0x22d3ee,
      lanternLight: 0x67e8f9,
      haloColor: 0x38bdf8,
      steamColor: 0xd9f9ff,
    },
  },
  envOpenTop: {
    bgHex: 0x080d26,
    fogHex: 0x0b102c,
    fogDensity: 0.017,
    hemiSkyHex: 0x6e85d8,
    keyColorHex: 0xffe6ba,
    rimColorHex: 0xfbbf24,
    rimPosition: [0, 4.4, -18],
    accentHex: 0xfbbf24,
    exposure: 0.96,
    bloomThreshold: 1.0,
    bloomStrength: 0.44,
    bloomRadius: 0.52,
    teaTablePalette: {
      woodTint: 0xc6b79f,
      edgeColor: 0x20223d,
      inlayColor: 0xf59e0b,
      ceramicColor: 0xb0bed4,
      paperColor: 0xfef3c7,
      paperEmissive: 0xfbbf24,
      lanternLight: 0xfde047,
      haloColor: 0xfbbf24,
      steamColor: 0xfef3c7,
    },
  },
  envSilentValley: {
    bgHex: 0x071d18,
    fogHex: 0x0a211b,
    fogDensity: 0.02,
    hemiSkyHex: 0x5eead4,
    keyColorHex: 0xe6fff6,
    rimColorHex: 0x34d399,
    rimPosition: [-1.2, 3.8, -18],
    accentHex: 0x34d399,
    exposure: 0.95,
    bloomThreshold: 1.02,
    bloomStrength: 0.4,
    bloomRadius: 0.5,
    teaTablePalette: {
      woodTint: 0xb7cbbf,
      edgeColor: 0x162f26,
      inlayColor: 0x6ee7b7,
      ceramicColor: 0x99d5be,
      paperColor: 0xd1fae5,
      paperEmissive: 0x34d399,
      lanternLight: 0x6ee7b7,
      haloColor: 0x6ee7b7,
      steamColor: 0xecfdf5,
    },
  },
  envFrozenSanctum: {
    bgHex: 0x091930,
    fogHex: 0x091c34,
    fogDensity: 0.021,
    hemiSkyHex: 0x7dd3fc,
    keyColorHex: 0xeef8ff,
    rimColorHex: 0x7dd3fc,
    rimPosition: [0, 4.0, -18],
    accentHex: 0x7dd3fc,
    exposure: 0.92,
    bloomThreshold: 1.04,
    bloomStrength: 0.36,
    bloomRadius: 0.48,
    teaTablePalette: {
      woodTint: 0xc2d2e4,
      edgeColor: 0x1f3047,
      inlayColor: 0x7dd3fc,
      ceramicColor: 0xa5d8f3,
      paperColor: 0xe0f2fe,
      paperEmissive: 0x38bdf8,
      lanternLight: 0x93c5fd,
      haloColor: 0x7dd3fc,
      steamColor: 0xf0f9ff,
    },
  },
  envHandLimit: {
    bgHex: 0x201305,
    fogHex: 0x211406,
    fogDensity: 0.019,
    hemiSkyHex: 0xfbbf24,
    keyColorHex: 0xfff0c8,
    rimColorHex: 0xf59e0b,
    rimPosition: [0, 5.0, -18],
    accentHex: 0xf59e0b,
    exposure: 0.93,
    bloomThreshold: 1.03,
    bloomStrength: 0.42,
    bloomRadius: 0.5,
    teaTablePalette: {
      woodTint: 0xe4c798,
      edgeColor: 0x452809,
      inlayColor: 0xfacc15,
      ceramicColor: 0xf4e3c1,
      paperColor: 0xfef08a,
      paperEmissive: 0xf59e0b,
      lanternLight: 0xfbbf24,
      haloColor: 0xfbbf24,
      steamColor: 0xfef3c7,
    },
  },
  envShuffleOnDraw: {
    bgHex: 0x071d20,
    fogHex: 0x082022,
    fogDensity: 0.02,
    hemiSkyHex: 0x2dd4bf,
    keyColorHex: 0xdffef9,
    rimColorHex: 0x2dd4bf,
    rimPosition: [0, 4.0, -18],
    accentHex: 0x2dd4bf,
    exposure: 0.95,
    bloomThreshold: 1.01,
    bloomStrength: 0.45,
    bloomRadius: 0.52,
    teaTablePalette: {
      woodTint: 0xa8cbc7,
      edgeColor: 0x133336,
      inlayColor: 0x2dd4bf,
      ceramicColor: 0x7ec8c0,
      paperColor: 0xccfbf1,
      paperEmissive: 0x14b8a6,
      lanternLight: 0x5eead4,
      haloColor: 0x2dd4bf,
      steamColor: 0xe6fffa,
    },
  },
  envDiscardTax: {
    bgHex: 0x1c0609,
    fogHex: 0x25080b,
    fogDensity: 0.021,
    hemiSkyHex: 0xc84858,
    keyColorHex: 0xffd2cf,
    rimColorHex: 0xef4444,
    rimPosition: [0, 3.6, -18],
    accentHex: 0xef4444,
    exposure: 0.95,
    bloomThreshold: 1.0,
    bloomStrength: 0.46,
    bloomRadius: 0.52,
    teaTablePalette: {
      woodTint: 0xc8a4a2,
      edgeColor: 0x3b1116,
      inlayColor: 0xf87171,
      ceramicColor: 0xc29394,
      paperColor: 0xfecaca,
      paperEmissive: 0xef4444,
      lanternLight: 0xf87171,
      haloColor: 0xef4444,
      steamColor: 0xffe4e6,
    },
  },
  envEndlessDungeon: {
    bgHex: 0x150805,
    fogHex: 0x1a0c08,
    fogDensity: 0.023,
    hemiSkyHex: 0xd96828,
    keyColorHex: 0xffd6b0,
    rimColorHex: 0xf97316,
    rimPosition: [0, 3.4, -18],
    accentHex: 0xf59e0b,
    exposure: 0.94,
    bloomThreshold: 1.0,
    bloomStrength: 0.48,
    bloomRadius: 0.54,
    teaTablePalette: {
      woodTint: 0xb3988c,
      edgeColor: 0x29130c,
      inlayColor: 0xf59e0b,
      ceramicColor: 0x8f746b,
      paperColor: 0xfed7aa,
      paperEmissive: 0xf97316,
      lanternLight: 0xfb923c,
      haloColor: 0xf59e0b,
      steamColor: 0xffedd5,
    },
  },
};

export interface EnvResourceTracker {
  trackGeo<T extends THREE.BufferGeometry>(geo: T): T;
  trackMat<T extends THREE.Material>(mat: T): T;
  disposeAll(group: THREE.Group): void;
}

export function createEnvResourceTracker(): EnvResourceTracker {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  return {
    trackGeo(geo) {
      geometries.push(geo);
      return geo;
    },
    trackMat(mat) {
      materials.push(mat);
      return mat;
    },
    disposeAll(group) {
      group.parent?.remove(group);
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      geometries.length = 0;
      materials.length = 0;
    },
  };
}

export function toVec3(rgb: RgbTuple): THREE.Vector3 {
  return new THREE.Vector3(rgb[0], rgb[1], rgb[2]);
}

export function createEnvSkyDome(
  tracker: EnvResourceTracker,
  opts: {
    mode: number;
    zenith: RgbTuple;
    mid: RgbTuple;
    horizon: RgbTuple;
    accent: RgbTuple;
    accentHot: RgbTuple;
  },
): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uApplyToneMap: { value: 0 },
    uMode: { value: opts.mode },
    uZenith: { value: toVec3(opts.zenith) },
    uMid: { value: toVec3(opts.mid) },
    uHorizon: { value: toVec3(opts.horizon) },
    uAccent: { value: toVec3(opts.accent) },
    uAccentHot: { value: toVec3(opts.accentHot) },
  };

  const geo = tracker.trackGeo(new THREE.SphereGeometry(115, 40, 28));
  const mat = tracker.trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      fog: false,
      toneMapped: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = clipPos.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uApplyToneMap;
        uniform float uMode;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uAccent;
        uniform vec3 uAccentHot;
        varying vec3 vDir;
        ${GLSL_SCENIC_COMMON}

        void main() {
          vec3 d = normalize(vDir);
          float up = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.30, up));
          col = mix(col, uZenith, smoothstep(0.24, 0.80, up));

          // Subtle stars for upper sky
          vec2 starGrid = vec2(atan(d.z, d.x) * 44.0, d.y * 88.0);
          float star = pow(hash21(floor(starGrid)), 24.0) * smoothstep(0.08, 0.56, up);
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + hash21(floor(starGrid)) * 40.0);

          vec3 centerDir = normalize(vec3(0.0, 0.22, -1.0));
          float angDist = length(d - centerDir);
          float az = atan(d.x, -d.z);
          float clouds = fbm(vec2(az * 2.8, up * 5.0) + vec2(uTime * 0.025, 0.0));

          if (uMode < 0.5) {
            // 0: Storm Vortex & lightning flicker (envTripleDraw)
            float swirl = fbm(d.xz * 3.8 + vec2(uTime * 0.07, -uTime * 0.05));
            float flash = pow(max(0.0, sin(uTime * 6.7) * sin(uTime * 11.3)), 8.0);
            col += uAccent * (0.28 * swirl * smoothstep(0.02, 0.55, up) + 0.55 * flash);
            col += uAccentHot * flash * exp(-angDist * 3.2);
          } else if (uMode < 1.5) {
            // 1: Underwater organic fBM caustic ceiling (envBottomDraw)
            vec2 cuv = d.xz * 5.2 + vec2(fbm(d.xz * 3.0 + uTime * 0.14), fbm(d.zx * 3.2 - uTime * 0.11)) * 1.4;
            float c1 = 1.0 - abs(sin(cuv.x * 2.2 + uTime * 0.7) * cos(cuv.y * 2.1 - uTime * 0.55));
            float c2 = 1.0 - abs(sin(cuv.x * 3.6 - cuv.y * 1.8 - uTime * 0.5));
            float caustics = pow(clamp(c1 * c2, 0.0, 1.0), 3.2);
            col += uAccent * caustics * smoothstep(0.08, 0.74, up) * 0.78;
            col += uAccentHot * exp(-abs(d.y - 0.52) * 4.2) * 0.26;
          } else if (uMode < 2.5) {
            // 2: Observatory deep cosmos + Milky Way + meridian rings (envOpenTop)
            float milky = exp(-pow((d.y - 0.26 - d.x * 0.35) * 4.8, 2.0));
            col += uAccent * milky * 0.26 * (0.5 + clouds);
            col += mix(uAccentHot, vec3(0.95, 0.96, 1.0), 0.5) * star * twinkle * 2.4;
            float ring = exp(-abs(angDist - 0.32) * 52.0);
            col += uAccentHot * ring * 0.65;
          } else if (uMode < 3.5) {
            // 3: Silent Valley jade moon + misty clouds (envSilentValley)
            vec3 moonDir = normalize(vec3(-0.16, 0.25, -1.0));
            float md = length(d - moonDir);
            float moonDisc = smoothstep(0.115, 0.10, md);
            col += uAccent * exp(-md * 5.0) * 0.45 + uAccent * clouds * (1.0 - up) * 0.35;
            col = mix(col, uAccentHot, moonDisc * 0.88);
          } else if (uMode < 4.5) {
            // 4: Ice Eclipse & polar shimmer (envFrozenSanctum)
            float core = smoothstep(0.135, 0.12, angDist);
            float corona = exp(-abs(angDist - 0.135) * 32.0);
            float curtain = 0.5 + 0.5 * sin(az * 7.0 + uTime * 0.45 + clouds * 3.0);
            col += uAccent * curtain * smoothstep(0.08, 0.48, up) * 0.42;
            col = mix(col, vec3(0.02, 0.05, 0.12), core * 0.85);
            col += uAccentHot * corona * 1.15;
            col += uAccent * star * twinkle * 0.9;
          } else if (uMode < 5.5) {
            // 5: Imperial golden solar halo + high clouds (envHandLimit)
            float halo = exp(-angDist * 4.2);
            col += uAccent * halo * 0.72 + uAccentHot * smoothstep(0.16, 0.08, angDist) * 0.9;
            col += uAccent * clouds * 0.25 * smoothstep(0.0, 0.45, up);
          } else if (uMode < 6.5) {
            // 6: Bagua swirling cosmic void (envShuffleOnDraw)
            float angle = atan(d.y - 0.22, d.x);
            float spiral = 0.5 + 0.5 * sin(angle * 8.0 + angDist * 14.0 - uTime * 0.8);
            col += uAccent * spiral * exp(-angDist * 2.2) * 0.48;
            col += uAccentHot * star * twinkle * 1.1;
          } else if (uMode < 7.5) {
            // 7: Giant Crimson Blood Moon (envDiscardTax)
            vec3 bmDir = normalize(vec3(0.03, 0.22, -1.0));
            float bd = length(d - bmDir);
            float disc = smoothstep(0.22, 0.198, bd);
            float crater = fbm((d.xy - bmDir.xy) * 14.0);
            vec3 moonCol = mix(uAccent * 0.75, uAccentHot, crater * 0.85 + 0.25);
            col += uAccent * exp(-bd * 3.8) * 0.65;
            col = mix(col, moonCol, disc);
            col += uAccentHot * star * twinkle * 0.7;
          } else {
            // 8: Underworld inferno rift glow (envEndlessDungeon)
            float horizonHeat = exp(-up * 4.2) * (0.7 + 0.5 * clouds);
            col += uAccent * horizonHeat * 0.85 + uAccentHot * exp(-abs(d.x) * 3.0) * exp(-up * 6.0) * 0.6;
          }

          // Horizon mist unification band
          col += uHorizon * exp(-up * 8.5) * 0.35;
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'env-sky-dome';
  mesh.renderOrder = 100;
  return { mesh, uniforms };
}

export function createEnvGroundDisc(
  tracker: EnvResourceTracker,
  opts: {
    mode: number;
    baseLow: RgbTuple;
    baseHigh: RgbTuple;
    glow: RgbTuple;
  },
): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uApplyToneMap: { value: 0 },
    uSurfaceMode: { value: opts.mode },
    uLow: { value: toVec3(opts.baseLow) },
    uHigh: { value: toVec3(opts.baseHigh) },
    uGlow: { value: toVec3(opts.glow) },
  };

  const geo = tracker.trackGeo(new THREE.CircleGeometry(68, 64));
  const mat = tracker.trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      fog: false,
      toneMapped: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uApplyToneMap;
        uniform float uSurfaceMode;
        uniform vec3 uLow;
        uniform vec3 uHigh;
        uniform vec3 uGlow;
        varying vec3 vWorldPos;
        ${GLSL_SCENIC_COMMON}

        void main() {
          vec2 p = vWorldPos.xz;
          float r = length(p);
          float edgeAlpha = 1.0 - smoothstep(42.0, 66.0, r);
          if (edgeAlpha <= 0.005) discard;

          float n = fbm(p * 0.16);
          vec3 col = mix(uLow, uHigh, n);
          float angle = atan(p.y, p.x);

          if (uSurfaceMode < 0.5) {
            // Storm water + electric rings
            float ripple = 0.5 + 0.5 * sin(r * 2.1 - uTime * 3.4 + n * 4.0);
            col += uGlow * pow(ripple, 6.0) * 0.35 * smoothstep(38.0, 6.0, r);
          } else if (uSurfaceMode < 1.5) {
            // Seabed organic dual-octave fBM caustic filaments
            vec2 gp = p * 0.28;
            vec2 warp = vec2(
              fbm(gp + vec2(uTime * 0.08, -uTime * 0.06)),
              fbm(gp * 1.3 + vec2(-uTime * 0.07, uTime * 0.09))
            );
            float ridgeA = 1.0 - abs(fbm(gp * 2.1 + warp * 1.35) * 2.0 - 1.0);
            float ridgeB = 1.0 - abs(fbm(gp * 3.4 - warp * 1.15) * 2.0 - 1.0);
            float caustic = pow(clamp(ridgeA, 0.0, 1.0), 4.0) * 0.75 + pow(clamp(ridgeB, 0.0, 1.0), 5.0) * 0.55;
            col += uGlow * caustic * 0.72;
          } else if (uSurfaceMode < 2.5) {
            // Observatory inlaid golden circles
            float ringA = exp(-abs(r - 9.5) * 4.5);
            float ringB = exp(-abs(r - 16.0) * 4.0);
            float tick = smoothstep(0.92, 0.99, cos(angle * 24.0)) * exp(-abs(r - 12.8) * 1.8);
            col += uGlow * (ringA + ringB + tick) * 0.72;
          } else if (uSurfaceMode < 3.5) {
            // Silent Valley jade mirror pond
            float mirror = exp(-pow(p.x * 0.14, 2.0)) * smoothstep(3.0, 28.0, -p.y);
            float pondRipple = 0.72 + 0.28 * sin(r * 1.8 - uTime * 1.15 + n * 3.0);
            col += uGlow * (mirror * 0.38 * pondRipple + smoothstep(6.0, 18.0, r) * (1.0 - smoothstep(18.0, 32.0, r)) * pow(pondRipple, 3.0) * 0.12);
          } else if (uSurfaceMode < 4.5) {
            // Glacier ice veins
            float crack = exp(-abs(sin(p.x * 0.55 + n * 5.0) * cos(p.y * 0.45 - n * 4.0)) * 22.0);
            col += uGlow * crack * 0.55;
          } else if (uSurfaceMode < 5.5) {
            // Golden marble terrace veins
            float vein = exp(-abs(n - 0.5) * 18.0);
            col += uGlow * vein * 0.48;
          } else if (uSurfaceMode < 6.5) {
            // Giant rotating Bagua octagonal rune pattern
            float spinAng = angle + uTime * 0.18;
            float oct = exp(-abs(r - (11.5 + 0.5 * cos(spinAng * 8.0))) * 3.5);
            float inner = exp(-abs(r - 6.8) * 4.0);
            float ray = smoothstep(0.96, 0.995, cos(spinAng * 8.0)) * smoothstep(5.0, 12.0, r) * smoothstep(22.0, 11.0, r);
            col += uGlow * (oct + inner * 0.7 + ray) * 0.88;
          } else if (uSurfaceMode < 7.5) {
            // Blood moon crimson water/rock path
            float streak = exp(-pow(p.x * 0.16, 2.0)) * smoothstep(2.0, 32.0, -p.y);
            col += uGlow * streak * 0.45 * (0.65 + 0.35 * n);
          } else {
            // Underworld pulsing lava cracks with incandescent core
            float crackRaw = fbm(p * 0.42 + vec2(0.0, uTime * 0.04));
            float crack = smoothstep(0.54, 0.70, crackRaw);
            float hotCore = smoothstep(0.64, 0.76, crackRaw);
            float pulse = 0.8 + 0.2 * sin(uTime * 2.6 + n * 6.0);
            col += uGlow * crack * pulse * 1.15 + vec3(2.4, 1.85, 0.65) * hotCore * pulse * 0.75;
          }

          // Keep central table footprint calm for card readability
          col *= mix(0.45, 1.0, smoothstep(2.2, 7.5, r));

          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, edgeAlpha);
        }
      `,
    }),
  );

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'env-ground-disc';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.34;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

export type ParticleMotionMode = 'rise' | 'fall' | 'orbit' | 'slantRain';

export function createEnvParticles(
  tracker: EnvResourceTracker,
  opts: {
    name: string;
    counts: { high: number; medium: number; low: number };
    mode: ParticleMotionMode;
    colorA: RgbTuple;
    colorB: RgbTuple;
    size: number;
    seed?: number;
  },
): {
  points: THREE.Points;
  update: (time: number, quality: ScenicQualityTier, useComposer: boolean) => void;
} {
  const rand = createSeededRandom(opts.seed ?? 918273);
  const maxCount = opts.counts.high;
  const positions = new Float32Array(maxCount * 3);
  const seeds = new Float32Array(maxCount * 3);

  for (let i = 0; i < maxCount; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = 3.5 + Math.sqrt(rand()) * 28;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = rand() * 14.0;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    seeds[i * 3] = rand();
    seeds[i * 3 + 1] = 0.6 + rand() * 1.1;
    seeds[i * 3 + 2] = rand() * Math.PI * 2;
  }

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const modeIndex =
    opts.mode === 'rise' ? 0 : opts.mode === 'fall' ? 1 : opts.mode === 'orbit' ? 2 : 3;

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uMode: { value: modeIndex },
    uSize: { value: opts.size },
    uApplyToneMap: { value: 0 },
    uColorA: { value: toVec3(opts.colorA) },
    uColorB: { value: toVec3(opts.colorB) },
  };

  const mat = tracker.trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uMode;
        uniform float uSize;
        varying float vMix;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float t = uTime * aSeed.y;
          if (uMode < 0.5) {
            // rise
            p.y = mod(p.y + t * 1.4, 14.0) - 0.2;
            p.x += sin(t * 1.2 + aSeed.z) * 0.45;
          } else if (uMode < 1.5) {
            // fall
            p.y = 13.5 - mod(13.5 - p.y + t * 1.35, 13.8);
            p.x += sin(t * 0.9 + aSeed.z) * 0.55;
          } else if (uMode < 2.5) {
            // orbit
            float a = aSeed.z + t * 0.24;
            float rad = length(p.xz);
            p.x = cos(a) * rad;
            p.z = sin(a) * rad;
            p.y += sin(t * 0.8 + aSeed.x * 6.28) * 0.45;
          } else {
            // slantRain
            p.y = 14.0 - mod(14.0 - p.y + t * 8.5, 14.5);
            p.x -= mod(t * 2.4, 4.0) - 2.0;
          }
          vMix = aSeed.x;
          float fadeTop = smoothstep(14.0, 10.5, p.y) * smoothstep(-0.4, 0.8, p.y);
          vAlpha = 0.72 * fadeTop;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (190.0 / max(1.0, -mv.z)), 2.0, 20.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vMix;
        varying float vAlpha;
        ${GLSL_SCENIC_COMMON}
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float alpha = pow(1.0 - d * 2.0, 1.7) * vAlpha;
          vec3 col = mix(uColorA, uColorB, vMix);
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  const points = new THREE.Points(geo, mat);
  points.name = opts.name;
  points.frustumCulled = false;

  return {
    points,
    update(time, quality, useComposer) {
      uniforms.uTime.value = time;
      uniforms.uApplyToneMap.value = useComposer ? 0 : 1;
      geo.setDrawRange(0, opts.counts[quality]);
    },
  };
}

export interface RingAnchor {
  x: number;
  z: number;
  angle: number;
  radius: number;
  scale: number;
}

export function generateRingAnchors(
  count: number,
  minRadius: number,
  maxRadius: number,
  seed: number,
): RingAnchor[] {
  const rand = createSeededRandom(seed);
  const anchors: RingAnchor[] = [];
  for (let i = 0; i < count * 2 && anchors.length < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const radius = minRadius + rand() * (maxRadius - minRadius);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isBehindScenicCamera(x, z)) continue;
    if (z > 4.5 && Math.abs(x) < 5.5) continue;
    anchors.push({
      x,
      z,
      angle,
      radius,
      scale: 0.72 + rand() * 0.65,
    });
  }
  return anchors;
}

export function setInstancedMatrices(
  mesh: THREE.InstancedMesh,
  anchors: readonly RingAnchor[],
  setupDummy: (dummy: THREE.Object3D, anchor: RingAnchor, idx: number) => void,
): void {
  const dummy = new THREE.Object3D();
  anchors.forEach((anchor, idx) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    setupDummy(dummy, anchor, idx);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

export function resolveWorldQuality(
  quality: ScenicQualityTier | boolean,
): ScenicQualityTier {
  return resolveQualityTier(quality);
}

/**
 * Normalizes and merges an array of BufferGeometries (position + normal)
 * into a single non-indexed BufferGeometry and disposes the input parts.
 */
export function mergeBufferGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const g = part.index ? part.toNonIndexed() : part;
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (pos) {
      totalVerts += pos.count;
      normalized.push(g);
    }
    if (g !== part) {
      part.dispose();
    }
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of normalized) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i += 1) {
      const idx = (offset + i) * 3;
      positions[idx] = pos.getX(i);
      positions[idx + 1] = pos.getY(i);
      positions[idx + 2] = pos.getZ(i);
      if (norm) {
        normals[idx] = norm.getX(i);
        normals[idx + 1] = norm.getY(i);
        normals[idx + 2] = norm.getZ(i);
      } else {
        normals[idx + 1] = 1;
      }
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Shared Fresnel refractive crystal ShaderMaterial supporting both Mesh and InstancedMesh.
 */
export function createFresnelCrystalMaterial(
  tracker: EnvResourceTracker,
  opts: {
    coreColor: RgbTuple;
    rimColor: RgbTuple;
    opacity?: number;
  },
): { material: THREE.ShaderMaterial; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uApplyToneMap: { value: 0 },
    uCore: { value: toVec3(opts.coreColor) },
    uRim: { value: toVec3(opts.rimColor) },
    uOpacity: { value: opts.opacity ?? 0.88 },
  };

  const material = tracker.trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      fog: false,
      toneMapped: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vWorldY;
        void main() {
          vec4 localPos = vec4(position, 1.0);
          vec3 localNormal = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNormal = mat3(instanceMatrix) * localNormal;
          #endif
          vec4 wp = modelMatrix * localPos;
          vWorldY = wp.y;
          vec4 mvPos = viewMatrix * wp;
          vViewDir = normalize(-mvPos.xyz);
          vNormal = normalize(normalMatrix * localNormal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uApplyToneMap;
        uniform vec3 uCore;
        uniform vec3 uRim;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vWorldY;
        ${GLSL_SCENIC_COMMON}

        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vViewDir);
          float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 2.3);
          float facet = smoothstep(0.25, 0.95, 0.5 + 0.5 * dot(n, normalize(vec3(0.45, 0.82, 0.35))));
          float tipGlow = smoothstep(-0.2, 5.5, vWorldY);
          vec3 col = mix(uCore * (0.65 + 0.55 * facet), uRim, clamp(fresnel * 0.92 + tipGlow * 0.18, 0.0, 1.0));
          col += uRim * fresnel * 1.15;
          if (uApplyToneMap > 0.5) {
            col = linearToSrgbApprox(acesApprox(col));
          }
          float alpha = clamp(uOpacity * (0.76 + fresnel * 0.28), 0.45, 0.98);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  return { material, uniforms };
}
