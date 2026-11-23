import {
  DEFAULT_SKILL,
  SKILLS_BY_TYPE,
  type AnimPresetId,
  type ArenaSfxKind,
  type SkillCameraShot,
  type SkillSpec,
  type TargetReactionKind,
} from './skills.ts';

export type {
  AnimPresetId,
  ArenaSfxKind,
  SkillCameraShot,
  SkillSpec,
  TargetReactionKind,
};

export interface CardAnimSpec {
  preset: AnimPresetId;
  durationMs: number;
  color: number;
  label: string;
  stampText?: string;
  cameraShot?: SkillCameraShot;
  targetReaction?: TargetReactionKind;
  zoom?: boolean;
  slowMo?: boolean;
  sfx?: ArenaSfxKind;
}

function toAnimSpec(skill: SkillSpec): CardAnimSpec {
  return {
    preset: skill.kieu,
    durationMs: skill.thoiLuong,
    color: skill.color,
    label: `${skill.tenChieu.toUpperCase()}!`,
    stampText: skill.stampText,
    cameraShot: skill.cameraShot,
    targetReaction: skill.phanUngMucTieu,
    zoom: skill.zoom,
    slowMo: skill.slowMo,
    sfx: skill.amThanh,
  };
}

export const DEFAULT_CARD_ANIM: CardAnimSpec = {
  preset: DEFAULT_SKILL.kieu,
  durationMs: DEFAULT_SKILL.thoiLuong,
  color: DEFAULT_SKILL.color,
  label: 'XUẤT CHIÊU!',
  stampText: DEFAULT_SKILL.stampText,
  cameraShot: DEFAULT_SKILL.cameraShot,
  targetReaction: DEFAULT_SKILL.phanUngMucTieu,
  sfx: 'none',
};

const officialEntries = Object.fromEntries(
  Object.entries(SKILLS_BY_TYPE).map(([k, v]) => [k, toAnimSpec(v)]),
);

/** Config table: derived from skills.ts (CARD_NAMES) plus legacy showcase aliases. */
export const CARD_ANIMATION_MAP: Record<string, CardAnimSpec> = {
  ...officialEntries,
  ngoi_no: { preset: 'fuse', durationMs: 1650, color: 0xf97316, label: 'NGÒI NỔ!', zoom: true, sfx: 'sizzle' },
  khoai_nong: { preset: 'hotPotato', durationMs: 1500, color: 0xef4444, label: 'KHOAI NÓNG!', sfx: 'sizzle' },
  hoan_doi_so_phan: { preset: 'fateSwap', durationMs: 1350, color: 0xa855f7, label: 'HOÁN ĐỔI SỐ PHẬN!', sfx: 'powerup' },
  cuoc_sinh_tu: { preset: 'deathBet', durationMs: 1600, color: 0xf97316, label: 'CƯỢC SINH TỬ!', zoom: true, sfx: 'meow' },
  guong_phan_chieu: { preset: 'mirrorReflect', durationMs: 1200, color: 0x22d3ee, label: 'GƯƠNG PHẢN CHIẾU!', sfx: 'clang' },
  dong_ho_cat: { preset: 'hourglass', durationMs: 1850, color: 0xfacc15, label: 'ĐỒNG HỒ CÁT!', sfx: 'tick' },
  cat_day: { preset: 'cutWire', durationMs: 1450, color: 0x10b981, label: 'CẮT DÂY!', zoom: true, slowMo: true, sfx: 'sizzle' },
  don_cuoi: { preset: 'lastStand', durationMs: 1450, color: 0xfde047, label: 'ĐÒN CUỐI!', zoom: true, sfx: 'powerup' },
  meo_no_kep: { preset: 'doubleKitten', durationMs: 1750, color: 0xe11d48, label: 'MÈO NỔ KÉP!', zoom: true, sfx: 'meow' },
  bom_lep: { preset: 'dudBomb', durationMs: 1400, color: 0x34d399, label: 'BOM LÉP!', sfx: 'put' },
};

export function getCardAnimationSpec(cardType: string): CardAnimSpec {
  return CARD_ANIMATION_MAP[cardType] ?? DEFAULT_CARD_ANIM;
}
