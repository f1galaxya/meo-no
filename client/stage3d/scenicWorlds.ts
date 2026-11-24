import type { ScenicThemeId } from '../themes.ts';
import { createLavenderSky } from './lavenderSky.ts';
import type { ScenicWorld } from './scenicShaderLib.ts';
import { DEFAULT_TEA_TABLE_PALETTE, type TeaTablePalette } from './teaTable.ts';
import { createAuroraSnowfieldWorld } from './worlds/auroraSnowfield.ts';
import { createBambooFireflyWorld } from './worlds/bambooFirefly.ts';
import { createGoldenCloudseaWorld } from './worlds/goldenCloudsea.ts';
import { createSakuraMoonlightWorld } from './worlds/sakuraMoonlight.ts';

export type { ScenicQualityTier, ScenicWorld } from './scenicShaderLib.ts';

export interface ScenicWorldConfig {
  bgHex: number;
  hemiSkyHex: number;
  keyColorHex: number;
  rimColorHex: number;
  rimPosition: readonly [number, number, number];
  exposure: number;
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
  teaTablePalette: TeaTablePalette;
}

export const SCENIC_WORLD_CONFIG: Record<ScenicThemeId, ScenicWorldConfig> = {
  'lavender-teahouse': {
    bgHex: 0x221736,
    hemiSkyHex: 0x8e7dd0,
    keyColorHex: 0xffdfb8,
    rimColorHex: 0xffe6ba,
    rimPosition: [0, 3.6, -18],
    exposure: 0.96,
    bloomThreshold: 1.02,
    bloomStrength: 0.42,
    bloomRadius: 0.52,
    teaTablePalette: DEFAULT_TEA_TABLE_PALETTE,
  },
  'sakura-moonlight': {
    bgHex: 0x1b122c,
    hemiSkyHex: 0xa27bc4,
    keyColorHex: 0xffd9e2,
    rimColorHex: 0xf7b8cf,
    rimPosition: [0, 3.8, -18],
    exposure: 0.95,
    bloomThreshold: 1.02,
    bloomStrength: 0.42,
    bloomRadius: 0.52,
    teaTablePalette: {
      woodTint: 0xceb2b4,
      edgeColor: 0x3b1b24,
      inlayColor: 0xd4a49a,
      ceramicColor: 0xefe3e8,
      paperColor: 0xffdce4,
      paperEmissive: 0xff8ea6,
      lanternLight: 0xffb3c1,
      haloColor: 0xffa6bd,
      steamColor: 0xfde2eb,
    },
  },
  'bamboo-firefly': {
    bgHex: 0x0c1e1d,
    hemiSkyHex: 0x62b49c,
    keyColorHex: 0xeaf5d8,
    rimColorHex: 0xb6e9c8,
    rimPosition: [1.5, 4.0, -18],
    exposure: 0.96,
    bloomThreshold: 1.00,
    bloomStrength: 0.44,
    bloomRadius: 0.54,
    teaTablePalette: {
      woodTint: 0xc9be9f,
      edgeColor: 0x2c321f,
      inlayColor: 0xb5a66a,
      ceramicColor: 0x689e86,
      paperColor: 0xfff0be,
      paperEmissive: 0xf4c44e,
      lanternLight: 0xffe28a,
      haloColor: 0xe9cf6e,
      steamColor: 0xdbf5e6,
    },
  },
  'aurora-snowfield': {
    bgHex: 0x0d1b32,
    hemiSkyHex: 0x6aa8d8,
    keyColorHex: 0xfff0dc,
    rimColorHex: 0x7ae2d6,
    rimPosition: [0, 4.0, -18],
    exposure: 0.92,
    bloomThreshold: 1.05,
    bloomStrength: 0.34,
    bloomRadius: 0.48,
    teaTablePalette: {
      woodTint: 0xbec7d4,
      edgeColor: 0x2a3142,
      inlayColor: 0xbac4d4,
      ceramicColor: 0x9ac6dc,
      paperColor: 0xffe0b2,
      paperEmissive: 0xffa94d,
      lanternLight: 0xffba69,
      haloColor: 0xffb45c,
      steamColor: 0xe6f4ff,
    },
  },
  'golden-cloudsea': {
    bgHex: 0x241424,
    hemiSkyHex: 0xc495a8,
    keyColorHex: 0xffe3bd,
    rimColorHex: 0xffcd85,
    rimPosition: [0, 3.4, -18],
    exposure: 0.93,
    bloomThreshold: 1.05,
    bloomStrength: 0.36,
    bloomRadius: 0.50,
    teaTablePalette: {
      woodTint: 0xe0c4a4,
      edgeColor: 0x4b2b1a,
      inlayColor: 0xd9a84e,
      ceramicColor: 0xf2eadc,
      paperColor: 0xffe6b8,
      paperEmissive: 0xffaa44,
      lanternLight: 0xffc066,
      haloColor: 0xffbe64,
      steamColor: 0xfff0db,
    },
  },
};

export function createScenicWorld(themeId: ScenicThemeId): ScenicWorld {
  switch (themeId) {
    case 'sakura-moonlight':
      return createSakuraMoonlightWorld();
    case 'bamboo-firefly':
      return createBambooFireflyWorld();
    case 'aurora-snowfield':
      return createAuroraSnowfieldWorld();
    case 'golden-cloudsea':
      return createGoldenCloudseaWorld();
    case 'lavender-teahouse':
    default: {
      const sky = createLavenderSky();
      return {
        id: 'lavender-teahouse',
        group: sky.group,
        update: (time, reducedMotion, quality, useComposer) =>
          sky.update(time, reducedMotion, quality, useComposer),
        setEnvironment: (envType) => sky.setEnvironment(envType),
        setBackdropVisible: (visible) => sky.setBackdropVisible(visible),
        dispose: () => sky.dispose(),
      };
    }
  }
}
