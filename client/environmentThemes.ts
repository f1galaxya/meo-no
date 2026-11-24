import { CARD_NAMES } from '../shared/cards.ts';
import type { CardType, EnvironmentType } from '../shared/types.ts';

export type EnvironmentEffectKind =
  | 'lightning'
  | 'bubbles'
  | 'stars'
  | 'mist'
  | 'snow'
  | 'gravity'
  | 'bagua'
  | 'embers'
  | 'chains';

export interface EnvironmentThemeMeta {
  type: EnvironmentType;
  label: string;
  imageUrl: string;
  effectKind: EnvironmentEffectKind;
  accentHex: number;
  accentCss: string;
  fogHex: number;
  fxDescription: string;
}

export const ENVIRONMENT_THEMES: Record<EnvironmentType, EnvironmentThemeMeta> = {
  envTripleDraw: {
    type: 'envTripleDraw',
    label: CARD_NAMES.envTripleDraw,
    imageUrl: '/environments/envTripleDraw.png',
    effectKind: 'lightning',
    accentHex: 0xa855f7,
    accentCss: '#c084fc',
    fogHex: 0x160b2e,
    fxDescription: 'Sét đánh liên tục + bão mưa xiên + chớp sáng lôi trì',
  },
  envBottomDraw: {
    type: 'envBottomDraw',
    label: CARD_NAMES.envBottomDraw,
    imageUrl: '/environments/envBottomDraw.png',
    effectKind: 'bubbles',
    accentHex: 0x22d3ee,
    accentCss: '#38bdf8',
    fogHex: 0x05212c,
    fxDescription: 'Tia sáng đáy biển + bọt linh khí & trân châu trôi ngược',
  },
  envOpenTop: {
    type: 'envOpenTop',
    label: CARD_NAMES.envOpenTop,
    imageUrl: '/environments/envOpenTop.png',
    effectKind: 'stars',
    accentHex: 0xfbbf24,
    accentCss: '#fcd34d',
    fogHex: 0x0b102c,
    fxDescription: 'Vòng thiên văn xoay chậm + chòm sao nhấp nháy + bụi sao',
  },
  envSilentValley: {
    type: 'envSilentValley',
    label: CARD_NAMES.envSilentValley,
    imageUrl: '/environments/envSilentValley.png',
    effectKind: 'mist',
    accentHex: 0x34d399,
    accentCss: '#6ee7b7',
    fogHex: 0x0a211b,
    fxDescription: 'Sương ngọc bảng lảng + cánh sen trắng rơi tĩnh lặng',
  },
  envFrozenSanctum: {
    type: 'envFrozenSanctum',
    label: CARD_NAMES.envFrozenSanctum,
    imageUrl: '/environments/envFrozenSanctum.png',
    effectKind: 'snow',
    accentHex: 0x7dd3fc,
    accentCss: '#7dd3fc',
    fogHex: 0x091c34,
    fxDescription: 'Tuyết rơi dày + tinh thể băng trôi + viền hàn khí',
  },
  envHandLimit: {
    type: 'envHandLimit',
    label: CARD_NAMES.envHandLimit,
    imageUrl: '/environments/envHandLimit.png',
    effectKind: 'gravity',
    accentHex: 0xf59e0b,
    accentCss: '#fbbf24',
    fogHex: 0x211406,
    fxDescription: 'Thiên uy áp đỉnh + cột sáng vàng đè xuống + bụi kim sa',
  },
  envShuffleOnDraw: {
    type: 'envShuffleOnDraw',
    label: CARD_NAMES.envShuffleOnDraw,
    imageUrl: '/environments/envShuffleOnDraw.png',
    effectKind: 'bagua',
    accentHex: 0x2dd4bf,
    accentCss: '#5eead4',
    fogHex: 0x082022,
    fxDescription: 'Trận đồ Bát Quái xoay vòng + tia linh lực xoáy tụ',
  },
  envDiscardTax: {
    type: 'envDiscardTax',
    label: CARD_NAMES.envDiscardTax,
    imageUrl: '/environments/envDiscardTax.png',
    effectKind: 'embers',
    accentHex: 0xef4444,
    accentCss: '#f87171',
    fogHex: 0x25080b,
    fxDescription: 'Tàn tro huyết hỏa bay lên + cánh đào đỏ + ánh trăng máu',
  },
  envEndlessDungeon: {
    type: 'envEndlessDungeon',
    label: CARD_NAMES.envEndlessDungeon,
    imageUrl: '/environments/envEndlessDungeon.png',
    effectKind: 'chains',
    accentHex: 0xf59e0b,
    accentCss: '#f59e0b',
    fogHex: 0x1a0c08,
    fxDescription: 'Xiềng xích u minh giáng xuống + tàn lửa địa ngục + phong ấn xúc xắc 4–6',
  },
};

export const ALL_ENVIRONMENT_TYPES = Object.keys(ENVIRONMENT_THEMES) as EnvironmentType[];

export function isEnvironmentType(type: CardType | string | null | undefined): type is EnvironmentType {
  return Boolean(type && type in ENVIRONMENT_THEMES);
}

export function getEnvironmentTheme(
  type: CardType | string | null | undefined,
): EnvironmentThemeMeta | null {
  return isEnvironmentType(type) ? ENVIRONMENT_THEMES[type] : null;
}
