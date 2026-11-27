import type { CardType } from '../../shared/types.ts';
import type { ArenaSfxKind, SkillCameraShot } from './skills.ts';

export type CardFaction =
  | 'base'
  | 'noDefuse'
  | 'lowHand'
  | 'ritual'
  | 'trap'
  | 'gamble'
  | 'environment'
  | 'dawn'
  | 'dusk';

export type ChoreographyTier = 1 | 2 | 3;

export type CardEffectKind3D =
  | 'bombExplode'
  | 'implodeHole'
  | 'defuseLaser'
  | 'energySlash'
  | 'mirageDash'
  | 'chainSteal'
  | 'deckShuffle'
  | 'cardScan'
  | 'deckSlide'
  | 'crystalShield'
  | 'beastBurst'
  | 'iceAndCurse'
  | 'spiritRevive'
  | 'skyInferno'
  | 'gambleDice'
  | 'gambleCoin'
  | 'rpsClash'
  | 'ritualCast'
  | 'envDomain';

export type ChoreographyCatMotion = 'play' | 'slam' | 'recoil' | 'channel';

export interface CardChoreographySpec {
  cardType: CardType;
  faction: CardFaction;
  tier: ChoreographyTier;
  durationMs: number;
  effectKind: CardEffectKind3D;
  variant: string;
  catMotion: ChoreographyCatMotion;
  cameraShot: SkillCameraShot;
  primaryHex: number;
  secondaryHex: number;
  accentCss: string;
  stampText: string;
  sfx: ArenaSfxKind;
  hitStopSec?: number;
  count?: number;
}

export const FACTION_SIGNATURES: Record<
  CardFaction,
  {
    primaryHex: number;
    secondaryHex: number;
    introDurationSec: number;
    rimPulseIntensity: number;
  }
> = {
  base: { primaryHex: 0x38bdf8, secondaryHex: 0xfacc15, introDurationSec: 0.25, rimPulseIntensity: 0.25 },
  noDefuse: { primaryHex: 0xe11d48, secondaryHex: 0xfb7185, introDurationSec: 0.35, rimPulseIntensity: 0.55 },
  lowHand: { primaryHex: 0x2563eb, secondaryHex: 0x60a5fa, introDurationSec: 0.28, rimPulseIntensity: 0.6 },
  ritual: { primaryHex: 0xe0f2fe, secondaryHex: 0xa5b4fc, introDurationSec: 0.55, rimPulseIntensity: 0.5 },
  trap: { primaryHex: 0xa855f7, secondaryHex: 0x9333ea, introDurationSec: 0.3, rimPulseIntensity: 0.5 },
  gamble: { primaryHex: 0xdc2626, secondaryHex: 0xfacc15, introDurationSec: 0.45, rimPulseIntensity: 0.5 },
  environment: { primaryHex: 0x10b981, secondaryHex: 0x34d399, introDurationSec: 0.65, rimPulseIntensity: 0.45 },
  dawn: { primaryHex: 0xf59e0b, secondaryHex: 0xfef08a, introDurationSec: 0.38, rimPulseIntensity: 0.52 },
  dusk: { primaryHex: 0x818cf8, secondaryHex: 0x4c1d95, introDurationSec: 0.42, rimPulseIntensity: 0.55 },
};

function makeSpec(
  cardType: CardType,
  faction: CardFaction,
  tier: ChoreographyTier,
  durationMs: number,
  effectKind: CardEffectKind3D,
  variant: string,
  catMotion: ChoreographyCatMotion,
  cameraShot: SkillCameraShot,
  primaryHex: number,
  secondaryHex: number,
  accentCss: string,
  stampText: string,
  sfx: ArenaSfxKind,
  extra: { hitStopSec?: number; count?: number } = {},
): CardChoreographySpec {
  return {
    cardType,
    faction,
    tier,
    durationMs,
    effectKind,
    variant,
    catMotion,
    cameraShot,
    primaryHex,
    secondaryHex,
    accentCss,
    stampText,
    sfx,
    ...extra,
  };
}

/** Complete 108-card in-stage 3D choreography registry mapped 1:1 to CardType mechanics. */
export const CARD_CHOREOGRAPHY: Record<CardType, CardChoreographySpec> = {
  // === BẢN GỐC (13) ===
  exploding: makeSpec('exploding', 'base', 3, 2350, 'bombExplode', 'standard', 'recoil', 'cauldron', 0xef4444, 0xfbbf24, '#f87171', 'BÙM!', 'boom', { hitStopSec: 0.1 }),
  defuse: makeSpec('defuse', 'base', 3, 2150, 'defuseLaser', 'standard', 'play', 'actor', 0x22c55e, 0x34d399, '#4ade80', 'ĐÃ GỠ BOM', 'zither'),
  attack: makeSpec('attack', 'base', 2, 1650, 'energySlash', 'doubleArc', 'slam', 'duel', 0xf97316, 0xfacc15, '#fb923c', '+2 LƯỢT', 'swordRing', { count: 2 }),
  skip: makeSpec('skip', 'base', 1, 1250, 'mirageDash', 'afterimage', 'play', 'actor', 0x38bdf8, 0xe0f2fe, '#7dd3fc', 'BỎ LƯỢT', 'flute'),
  favor: makeSpec('favor', 'base', 2, 1550, 'chainSteal', 'pullOne', 'play', 'duel', 0xe879f9, 0xfacc15, '#f0abfc', 'XIN BÀI', 'zither'),
  shuffle: makeSpec('shuffle', 'base', 1, 1350, 'deckShuffle', 'riffle', 'play', 'cauldron', 0xa78bfa, 0xfbbf24, '#c4b5fd', 'XÁO BÀI', 'cardRiffle'),
  future: makeSpec('future', 'base', 1, 1350, 'cardScan', 'scan3', 'play', 'cauldron', 0x818cf8, 0x38bdf8, '#a5b4fc', 'SOI x3', 'flute', { count: 3 }),
  nope: makeSpec('nope', 'base', 1, 1350, 'crystalShield', 'nopeX', 'slam', 'wide', 0xeab308, 0xfef08a, '#facc15', 'KHÔNG!', 'glassShatter'),

  // === IMPLODING KITTENS (5) ===
  imploding: makeSpec('imploding', 'base', 3, 2350, 'implodeHole', 'singularity', 'recoil', 'cauldron', 0xc084fc, 0xf43f5e, '#d8b4fe', 'SẬP NGUỒN!', 'gong', { hitStopSec: 0.12 }),
  reverse: makeSpec('reverse', 'base', 1, 1300, 'mirageDash', 'reverseRing', 'play', 'wide', 0x2dd4bf, 0xfacc15, '#5eead4', 'ĐẢO CHIỀU', 'zither'),
  drawBottom: makeSpec('drawBottom', 'base', 1, 1250, 'deckSlide', 'bottomLift', 'play', 'cauldron', 0x38bdf8, 0x0ea5e9, '#7dd3fc', 'RÚT ĐÁY', 'flute'),
  targetedAttack: makeSpec('targetedAttack', 'base', 2, 1650, 'energySlash', 'sniperLance', 'slam', 'target', 0xf43f5e, 0xfacc15, '#fb7185', 'CHỈ ĐỊNH +2', 'swordRing', { count: 2 }),
  alterFuture: makeSpec('alterFuture', 'base', 1, 1350, 'cardScan', 'swap3', 'play', 'cauldron', 0x6366f1, 0x38bdf8, '#818cf8', 'SỬA ĐỈNH x3', 'zither', { count: 3 }),

  // === STREAKING KITTENS (9) ===
  streaking: makeSpec('streaking', 'base', 1, 1250, 'crystalShield', 'amberShell', 'play', 'actor', 0xfacc15, 0xf97316, '#fde047', 'ÔM BOM', 'flute'),
  superSkip: makeSpec('superSkip', 'base', 2, 1550, 'mirageDash', 'lightningBreak', 'slam', 'actor', 0x0ea5e9, 0xe0f2fe, '#38bdf8', 'SIÊU BỎ LƯỢT', 'swordRing'),
  seeFuture5: makeSpec('seeFuture5', 'base', 1, 1350, 'cardScan', 'scan5', 'play', 'cauldron', 0xa5b4fc, 0xfde047, '#c7d2fe', 'SOI x5', 'flute', { count: 5 }),
  alterFuture5: makeSpec('alterFuture5', 'base', 2, 1550, 'cardScan', 'swap5', 'play', 'cauldron', 0x818cf8, 0xc084fc, '#a5b4fc', 'SỬA ĐỈNH x5', 'zither', { count: 5 }),
  swapTopBottom: makeSpec('swapTopBottom', 'base', 1, 1300, 'deckSlide', 'figureEight', 'play', 'cauldron', 0x38bdf8, 0xf59e0b, '#7dd3fc', 'TRÁO ĐỈNH ĐÁY', 'flute'),
  catomicBomb: makeSpec('catomicBomb', 'base', 3, 2200, 'skyInferno', 'catomicRise', 'slam', 'cauldron', 0xef4444, 0xfacc15, '#fca5a5', 'GOM BOM!', 'gong', { hitStopSec: 0.08 }),
  curseCatButt: makeSpec('curseCatButt', 'base', 2, 1600, 'iceAndCurse', 'blindfold', 'play', 'target', 0xd946ef, 0xf43f5e, '#f0abfc', 'GÂY MÙ!', 'slap'),
  garbageCollection: makeSpec('garbageCollection', 'base', 2, 1650, 'deckShuffle', 'tableVortex', 'play', 'wide', 0x84cc16, 0x38bdf8, '#bef264', 'THU GOM BÀI', 'swordRing'),
  mark: makeSpec('mark', 'base', 1, 1250, 'iceAndCurse', 'markPin', 'play', 'target', 0xfbbf24, 0xef4444, '#fde047', 'ĐÁNH DẤU', 'swordRing'),

  // === BARKING KITTENS (6) ===
  towerOfPower: makeSpec('towerOfPower', 'base', 2, 1650, 'crystalShield', 'goldenCrown', 'channel', 'actor', 0xeab308, 0xfef08a, '#facc15', 'THÁP QUYỀN LỰC', 'gong'),
  potluck: makeSpec('potluck', 'base', 2, 1600, 'deckShuffle', 'potluckArcs', 'play', 'wide', 0x14b8a6, 0xfbbf24, '#5eead4', 'GÓP BÀI CHUNG', 'zither'),
  illTakeThat: makeSpec('illTakeThat', 'base', 2, 1550, 'chainSteal', 'shadowThread', 'play', 'target', 0xec4899, 0xa855f7, '#f9a8d4', 'LÁ ĐÓ CỦA TỚ', 'slap'),
  shareFuture: makeSpec('shareFuture', 'base', 1, 1350, 'cardScan', 'shareBridge', 'play', 'duel', 0x38bdf8, 0x818cf8, '#7dd3fc', 'CHIA SẺ x3', 'flute', { count: 3 }),
  bury: makeSpec('bury', 'base', 1, 1250, 'deckSlide', 'petalBury', 'play', 'cauldron', 0xd97706, 0xfb7185, '#fbbf24', 'CHÔN LÁ', 'flute'),
  personalAttack: makeSpec('personalAttack', 'base', 2, 1600, 'energySlash', 'selfBeats3', 'slam', 'actor', 0xfb7185, 0xf59e0b, '#fda4af', 'TỰ VẢ +3', 'warDrum', { count: 3 }),

  // === ZOMBIE KITTENS (7) ===
  zombieKitten: makeSpec('zombieKitten', 'base', 3, 2200, 'spiritRevive', 'zombieSingle', 'channel', 'actor', 0x84cc16, 0x2dd4bf, '#bef264', 'XÁC SỐNG!', 'zither'),
  feedTheDead: makeSpec('feedTheDead', 'base', 2, 1650, 'spiritRevive', 'feedStreams', 'play', 'target', 0xa3e635, 0x38bdf8, '#d9f99d', 'NUÔI XÁC', 'flute'),
  clone: makeSpec('clone', 'base', 1, 1300, 'beastBurst', 'aquaClone', 'play', 'actor', 0x06b6d4, 0xe0f2fe, '#22d3ee', 'NHÂN BẢN', 'zither'),
  digDeeper: makeSpec('digDeeper', 'base', 1, 1250, 'deckSlide', 'digLift2', 'play', 'cauldron', 0x0ea5e9, 0xfbbf24, '#38bdf8', 'ĐÀO SÂU', 'flute'),
  graveRobber: makeSpec('graveRobber', 'base', 2, 1650, 'spiritRevive', 'graveCrack', 'play', 'wide', 0x94a3b8, 0x4ade80, '#cbd5e1', 'ĐÀO MỘ', 'gong'),
  attackDead: makeSpec('attackDead', 'base', 2, 1650, 'spiritRevive', 'ghostClaw', 'slam', 'duel', 0x4ade80, 0xc084fc, '#86efac', 'ĐÒN XÁC', 'warDrum'),
  clairvoyance: makeSpec('clairvoyance', 'base', 1, 1300, 'cardScan', 'xrayDeck', 'play', 'cauldron', 0xc084fc, 0xfacc15, '#d8b4fe', 'SOI BOM', 'flute'),

  // === CUSTOM CHUNG & ĐẤU TRƯỜNG (27) ===
  heavenlyInferno: makeSpec('heavenlyInferno', 'base', 3, 2150, 'skyInferno', 'burnDeck50', 'slam', 'cauldron', 0xf97316, 0xfef08a, '#fb923c', 'ĐỐT 50% CHỒNG', 'gong'),
  megaBomb: makeSpec('megaBomb', 'base', 3, 2350, 'bombExplode', 'megaWave', 'recoil', 'wide', 0xdc2626, 0xfef08a, '#fca5a5', 'SIÊU BOM!', 'boom', { hitStopSec: 0.12 }),
  discardTwoRandom: makeSpec('discardTwoRandom', 'base', 2, 1550, 'energySlash', 'shatter2', 'slam', 'target', 0xef4444, 0xf97316, '#fca5a5', 'HỦY 2 LÁ', 'slap', { count: 2 }),
  drawToFive: makeSpec('drawToFive', 'base', 2, 1600, 'deckSlide', 'drawStream5', 'play', 'actor', 0x22c55e, 0xfacc15, '#4ade80', 'RÚT ĐỦ 5', 'zither', { count: 5 }),
  drawThreePutOneBottom: makeSpec('drawThreePutOneBottom', 'base', 2, 1650, 'deckSlide', 'draw3Put1', 'play', 'cauldron', 0xf472b6, 0xfde047, '#f9a8d4', 'RÚT 3 GIẤU 1', 'flute'),
  luckyDefuse: makeSpec('luckyDefuse', 'base', 3, 2150, 'defuseLaser', 'luckyClover', 'play', 'duel', 0x10b981, 0xfde047, '#34d399', 'GỠ MAY MẮN', 'zither'),
  greedyTrade: makeSpec('greedyTrade', 'base', 2, 1650, 'chainSteal', 'trade1For2', 'play', 'duel', 0xeab308, 0xf97316, '#facc15', 'ĐỔI 1 LẤY 2', 'warDrum'),
  divinePower: makeSpec('divinePower', 'base', 2, 1650, 'beastBurst', 'fourEmblems', 'channel', 'wide', 0xa855f7, 0xfacc15, '#c084fc', 'VẠN NĂNG 4v1', 'gong'),
  countdown: makeSpec('countdown', 'base', 3, 2150, 'skyInferno', 'hourglassPulse', 'channel', 'wide', 0xf97316, 0xfacc15, '#fb923c', 'ĐẾM NGƯỢC!', 'warDrum'),
  randomSteal: makeSpec('randomSteal', 'base', 1, 1250, 'chainSteal', 'quickSnatch', 'play', 'duel', 0xec4899, 0xf472b6, '#f9a8d4', 'MÓC TÚI', 'slap'),
  counterNope: makeSpec('counterNope', 'base', 2, 1600, 'crystalShield', 'shatterNope', 'slam', 'wide', 0xef4444, 0xfacc15, '#f87171', 'KHÔNG ĐÂU NHA!', 'glassShatter', { hitStopSec: 0.08 }),
  instantDraw: makeSpec('instantDraw', 'base', 1, 1150, 'mirageDash', 'zapDraw', 'play', 'cauldron', 0x38bdf8, 0x67e8f9, '#7dd3fc', 'RÚT NHANH', 'flute'),
  mulliganSelf: makeSpec('mulliganSelf', 'base', 2, 1600, 'deckShuffle', 'selfCyclone', 'play', 'actor', 0x2dd4bf, 0x38bdf8, '#5eead4', 'ĐỔI TAY', 'cardRiffle'),
  reflect: makeSpec('reflect', 'base', 2, 1600, 'crystalShield', 'hexMirror', 'slam', 'duel', 0x06b6d4, 0xe0f2fe, '#22d3ee', 'PHẢN CHIẾU!', 'glassShatter', { hitStopSec: 0.08 }),
  lootCorpse: makeSpec('lootCorpse', 'base', 2, 1600, 'chainSteal', 'corpseClaws', 'play', 'target', 0xa855f7, 0xf43f5e, '#c084fc', 'CƯỚP XÁC +2', 'slap'),
  freeze: makeSpec('freeze', 'base', 2, 1650, 'iceAndCurse', 'icePrison', 'play', 'target', 0x38bdf8, 0xe0f2fe, '#67e8f9', 'ĐÓNG BĂNG!', 'iceFreeze'),
  halveRandomHand: makeSpec('halveRandomHand', 'base', 2, 1650, 'energySlash', 'halveBlade', 'slam', 'wide', 0x818cf8, 0xf43f5e, '#a5b4fc', 'CHÉM NỬA TAY', 'swordRing'),
  sacrificeDefuse: makeSpec('sacrificeDefuse', 'base', 3, 2150, 'defuseLaser', 'sacrificeBurn', 'slam', 'actor', 0xe11d48, 0xfacc15, '#fb7185', 'HY SINH GỠ', 'gong'),
  mulliganAll: makeSpec('mulliganAll', 'base', 3, 2150, 'deckShuffle', 'globalCyclone', 'channel', 'wide', 0x6366f1, 0xfacc15, '#a5b4fc', 'ĐỔI CẢ BÀN', 'cardRiffle'),
  buryAllDefuses: makeSpec('buryAllDefuses', 'base', 3, 2150, 'deckShuffle', 'defuseRecall', 'slam', 'wide', 0xf43f5e, 0x22c55e, '#fb7185', 'NO DEFUSE!', 'gong'),
  inspectHand: makeSpec('inspectHand', 'base', 1, 1300, 'cardScan', 'inspectTarget', 'play', 'target', 0xc084fc, 0x38bdf8, '#d8b4fe', 'SOI TAY', 'flute'),
  counterSteal: makeSpec('counterSteal', 'base', 2, 1600, 'chainSteal', 'counterSnap', 'slam', 'duel', 0xf59e0b, 0xfacc15, '#fcd34d', 'BẮT QUẢ TANG +2', 'trapSnap'),
  guardedSteal: makeSpec('guardedSteal', 'base', 2, 1600, 'chainSteal', 'bypassShield', 'play', 'duel', 0xec4899, 0xfde047, '#f9a8d4', 'CƯỚP CÓ TÂM', 'slap'),
  massRevive: makeSpec('massRevive', 'base', 3, 2250, 'spiritRevive', 'massAll', 'channel', 'wide', 0x22c55e, 0xfacc15, '#4ade80', 'PHỤC SINH TOÀN BÀN', 'zither'),
  randomAttack: makeSpec('randomAttack', 'base', 2, 1650, 'energySlash', 'skyHoming', 'slam', 'duel', 0xf97316, 0xef4444, '#fb923c', 'ĐÁNH BỪA +2', 'swordRing'),
  birthdayGift: makeSpec('birthdayGift', 'base', 2, 1650, 'chainSteal', 'giftReveal', 'play', 'cauldron', 0xfbbf24, 0xec4899, '#fde047', 'QUÀ SINH NHẬT', 'zither'),
  rpsAllIn: makeSpec('rpsAllIn', 'base', 3, 2250, 'rpsClash', 'duel', 'slam', 'duel', 0xf43f5e, 0xfacc15, '#fb7185', 'OẲN TÙ TÌ!', 'warDrum', { hitStopSec: 0.1 }),

  // === HỆ BẪY RÚT — TRAP (5) ===
  qiDispersion: makeSpec('qiDispersion', 'trap', 2, 1650, 'iceAndCurse', 'toxicCloud', 'recoil', 'actor', 0xa855f7, 0x84cc16, '#c084fc', 'BẪY PHÁ BÀI -2', 'sizzle'),
  exposedHand: makeSpec('exposedHand', 'trap', 2, 1600, 'iceAndCurse', 'spotlightReveal', 'recoil', 'actor', 0x9333ea, 0xfacc15, '#c084fc', 'BẪY LỘ THIÊN', 'flute'),
  choiceTrap: makeSpec('choiceTrap', 'trap', 2, 1650, 'iceAndCurse', 'metalJaws', 'recoil', 'actor', 0xa855f7, 0xf43f5e, '#d8b4fe', 'BẪY SINH TỬ', 'trapSnap'),
  trapSwapPoorest: makeSpec('trapSwapPoorest', 'trap', 2, 1700, 'iceAndCurse', 'portalSwap', 'recoil', 'duel', 0x9333ea, 0xef4444, '#c084fc', 'BẪY ĐỔI TAY', 'trapSnap'),
  trapMutualWipe: makeSpec('trapMutualWipe', 'trap', 2, 1750, 'iceAndCurse', 'twinFuseWipe', 'recoil', 'duel', 0xa855f7, 0xef4444, '#f0abfc', 'SONG SÁT!', 'gong', { hitStopSec: 0.08 }),

  // === HỆ TUYỆT CẢNH — NO DEFUSE (5) ===
  noDefuseNope: makeSpec('noDefuseNope', 'noDefuse', 2, 1650, 'crystalShield', 'fireWallNope', 'slam', 'wide', 0xe11d48, 0xfb7185, '#fb7185', 'TỪ CHỐI!', 'glassShatter', { hitStopSec: 0.08 }),
  noDefuseSteal: makeSpec('noDefuseSteal', 'noDefuse', 2, 1600, 'chainSteal', 'crimsonClaws2', 'slam', 'duel', 0xe11d48, 0xf43f5e, '#fb7185', 'CƯỚP LIỀU x2', 'slap'),
  noDefuseAttack: makeSpec('noDefuseAttack', 'noDefuse', 2, 1600, 'deckSlide', 'crimsonRush', 'slam', 'actor', 0xf43f5e, 0xf97316, '#fda4af', 'LIỀU MẠNG', 'warDrum', { count: 4 }),
  noDefuseFuture: makeSpec('noDefuseFuture', 'noDefuse', 2, 1650, 'cardScan', 'burnFuture5', 'play', 'cauldron', 0xe11d48, 0xa855f7, '#fb7185', 'SOI & ĐỐT', 'flute', { count: 5 }),
  noDefuseRescue: makeSpec('noDefuseRescue', 'noDefuse', 3, 2150, 'defuseLaser', 'crimsonRescue', 'recoil', 'duel', 0xe11d48, 0x22c55e, '#fb7185', 'CẦU CỨU GỠ BOM', 'zither'),

  // === HỆ TÀN THỦ — LOW HAND (5) ===
  lowHandNope: makeSpec('lowHandNope', 'lowHand', 3, 2100, 'crystalShield', 'empCrush', 'slam', 'wide', 0x2563eb, 0xc084fc, '#60a5fa', 'TUYỆT MỆNH!', 'glassShatter', { hitStopSec: 0.14 }),
  lowHandAttack: makeSpec('lowHandAttack', 'lowHand', 2, 1650, 'deckSlide', 'overdriveDraw', 'slam', 'actor', 0x2563eb, 0x38bdf8, '#60a5fa', 'BỨT TỐC', 'warDrum', { count: 5 }),
  lowHandFuture: makeSpec('lowHandFuture', 'lowHand', 2, 1600, 'cardScan', 'xrayLaser', 'play', 'cauldron', 0x3b82f6, 0x60a5fa, '#93c5fd', 'THIÊN LÝ NHÃN', 'flute', { count: 3 }),
  lowHandSkip: makeSpec('lowHandSkip', 'lowHand', 2, 1600, 'mirageDash', 'burnEvade', 'play', 'actor', 0x2563eb, 0x2dd4bf, '#60a5fa', 'BƯỚC ĐƯỜNG CÙNG', 'flute'),
  lowHandDefuse: makeSpec('lowHandDefuse', 'lowHand', 3, 2200, 'defuseLaser', 'phoenix4Draw', 'channel', 'actor', 0x2563eb, 0xf97316, '#60a5fa', 'CƠ HỘI THỨ 2', 'gong'),

  // === HỆ NGHI THỨC — RITUAL (10) ===
  ritualSupremeOrder: makeSpec('ritualSupremeOrder', 'ritual', 3, 2250, 'ritualCast', 'supremeOrder', 'channel', 'actor', 0xe0f2fe, 0xfacc15, '#bae6fd', 'NGHI THỨC: KIÊN ĐỊNH', 'ritualChime'),
  ritualEqualizeCurse: makeSpec('ritualEqualizeCurse', 'ritual', 3, 2250, 'ritualCast', 'equalizeScales', 'channel', 'wide', 0xe0f2fe, 0xe11d48, '#fca5a5', 'NGHI THỨC: TÀN PHÁ', 'ritualChime'),
  ritualForbiddenSeal: makeSpec('ritualForbiddenSeal', 'ritual', 3, 2250, 'ritualCast', 'forbiddenSeal', 'channel', 'wide', 0xe0f2fe, 0xef4444, '#fecaca', 'NGHI THỨC: CÂM LẶNG', 'ritualChime'),
  ritualTribute: makeSpec('ritualTribute', 'ritual', 3, 2250, 'ritualCast', 'tributeBeams', 'channel', 'duel', 0xe0f2fe, 0xfbbf24, '#fef08a', 'NGHI THỨC: KHAI NHÃN', 'ritualChime'),
  ritualSoulPurge: makeSpec('ritualSoulPurge', 'ritual', 3, 2250, 'ritualCast', 'soulPurge', 'channel', 'wide', 0xe0f2fe, 0xa855f7, '#e9d5ff', 'NGHI THỨC: THANH TẨY', 'ritualChime'),
  ritualUndeadShield: makeSpec('ritualUndeadShield', 'ritual', 3, 2300, 'ritualCast', 'undeadPact', 'channel', 'duel', 0xe0f2fe, 0x84cc16, '#d9f99d', 'NGHI THỨC: TÀ THUẬT', 'ritualChime'),
  ritualDecay: makeSpec('ritualDecay', 'ritual', 3, 2250, 'ritualCast', 'decayArrows', 'slam', 'duel', 0xe0f2fe, 0xbe123c, '#fda4af', 'NGHI THỨC: SUY VONG', 'ritualChime'),
  ritualAscension: makeSpec('ritualAscension', 'ritual', 3, 2300, 'ritualCast', 'ascension', 'channel', 'actor', 0xe0f2fe, 0xf97316, '#fed7aa', 'NGHI THỨC: THĂNG HOA', 'ritualChime'),
  ritualSoulLink: makeSpec('ritualSoulLink', 'ritual', 3, 2300, 'ritualCast', 'soulLink', 'channel', 'wide', 0xe0f2fe, 0x8b5cf6, '#ddd6fe', 'NGHI THỨC: TRÓI HỒN', 'ritualChime'),
  ritualUltimate: makeSpec('ritualUltimate', 'ritual', 3, 2400, 'ritualCast', 'ultimateRecall', 'channel', 'cauldron', 0xe0f2fe, 0xfacc15, '#fef08a', 'NGHI THỨC: TỐI THƯỢNG', 'ritualChime'),
  ritualSecretArt: makeSpec('ritualSecretArt', 'ritual', 3, 2300, 'ritualCast', 'secretArtSwap', 'channel', 'duel', 0xe0f2fe, 0xa855f7, '#e9d5ff', 'NGHI THỨC: TUYỆT HỌC', 'ritualChime'),

  // === HỆ HỬNG ĐÔNG — DAWN (7) ===
  dawnMorning: makeSpec('dawnMorning', 'dawn', 2, 1750, 'cardScan', 'dawnSunScan', 'play', 'cauldron', 0xfbbf24, 0xfef08a, '#fde047', 'THỰ QUANG SƠ HIỆN', 'flute', { count: 5 }),
  dawnClarity: makeSpec('dawnClarity', 'dawn', 2, 1850, 'chainSteal', 'dawnTribute', 'channel', 'wide', 0xf59e0b, 0xfef08a, '#fcd34d', 'QUANG MINH PHỔ CHIẾU', 'gong'),
  dawnSunbathe: makeSpec('dawnSunbathe', 'dawn', 2, 1650, 'spiritRevive', 'dawnRecall', 'channel', 'cauldron', 0xfbbf24, 0xfb923c, '#fed7aa', 'TRIỀU DƯƠNG HẤP KHÍ', 'zither'),
  dawnSolarPower: makeSpec('dawnSolarPower', 'dawn', 2, 1750, 'deckSlide', 'solarDraw10', 'channel', 'cauldron', 0xf59e0b, 0xfef08a, '#fde047', 'THÁI DƯƠNG CHÂN KHÍ', 'gong', { count: 5 }),
  dawnShiningLight: makeSpec('dawnShiningLight', 'dawn', 2, 1800, 'spiritRevive', 'dawnTwinPull', 'channel', 'cauldron', 0xfacc15, 0xfb923c, '#fef08a', 'NHẬT QUANG DẪN LỘ', 'zither'),
  dawnScorchedEarth: makeSpec('dawnScorchedEarth', 'dawn', 2, 1850, 'skyInferno', 'scorchEnv', 'slam', 'cauldron', 0xf97316, 0xfde047, '#fb923c', 'LIỆT NHẬT PHẦN ĐỊA', 'warDrum'),
  dawnSolarShield: makeSpec('dawnSolarShield', 'dawn', 3, 2050, 'crystalShield', 'solarHalo', 'channel', 'actor', 0xf59e0b, 0xfef08a, '#fde047', 'THÁI DƯƠNG KIM GIÁP', 'ritualChime'),

  // === HỆ CHẠNG VẠNG — DUSK (7) ===
  duskBloodMoon: makeSpec('duskBloodMoon', 'dusk', 3, 2100, 'iceAndCurse', 'bloodMoonPulse', 'slam', 'wide', 0xef4444, 0x9333ea, '#f87171', 'HUYẾT NGUYỆT TÀN SÁT', 'gong', { hitStopSec: 0.1 }),
  duskMoonfall: makeSpec('duskMoonfall', 'dusk', 3, 2050, 'skyInferno', 'moonfallDrop', 'slam', 'wide', 0x818cf8, 0xc084fc, '#a5b4fc', 'LẠC NGUYỆT KINH THIÊN', 'warDrum', { hitStopSec: 0.08 }),
  duskEclipseBlind: makeSpec('duskEclipseBlind', 'dusk', 2, 1850, 'iceAndCurse', 'eclipseAllBlind', 'slam', 'wide', 0x6366f1, 0x09090b, '#818cf8', 'HẮC NGUYỆT MÊ TUNG', 'trapSnap'),
  duskHazyMoon: makeSpec('duskHazyMoon', 'dusk', 3, 2150, 'cardScan', 'hazyDraft5', 'channel', 'wide', 0x818cf8, 0xe0e7ff, '#c7d2fe', 'MÔNG LUNG TÀN NGUYỆT', 'flute', { count: 5 }),
  duskMoonlightGuide: makeSpec('duskMoonlightGuide', 'dusk', 2, 1850, 'chainSteal', 'moonDistribute', 'channel', 'duel', 0xa78bfa, 0x818cf8, '#c4b5fd', 'NGUYỆT HOA DẪN LỘ', 'zither'),
  duskWaterMoon: makeSpec('duskWaterMoon', 'dusk', 2, 1850, 'chainSteal', 'waterMoonAllSteal', 'channel', 'wide', 0x38bdf8, 0x818cf8, '#a5b4fc', 'THỦY TRUNG LAO NGUYỆT', 'zither'),
  duskLunarRecall: makeSpec('duskLunarRecall', 'dusk', 2, 1700, 'spiritRevive', 'lunarRecall', 'channel', 'cauldron', 0x818cf8, 0xe9d5ff, '#c4b5fd', 'NGUYỆT THỰC HỒI QUANG', 'zither'),

  // === HỆ ĐỎ ĐEN — GAMBLE (5) ===
  gambleBronzeAllIn: makeSpec('gambleBronzeAllIn', 'gamble', 2, 1750, 'gambleDice', 'bronze', 'play', 'cauldron', 0xd97706, 0xfbbf24, '#fbbf24', 'TẤT TAY ĐỒNG', 'diceRoll'),
  gambleSilverAllIn: makeSpec('gambleSilverAllIn', 'gamble', 2, 1750, 'gambleDice', 'silver', 'play', 'cauldron', 0xe2e8f0, 0xfacc15, '#f8fafc', 'TẤT TAY BẠC', 'diceRoll'),
  gambleMagicDice: makeSpec('gambleMagicDice', 'gamble', 2, 1750, 'gambleDice', 'magic', 'play', 'duel', 0xdc2626, 0xfacc15, '#f87171', 'XÚC XẮC MA PHÁP', 'diceRoll'),
  gambleDefuseCoin: makeSpec('gambleDefuseCoin', 'gamble', 3, 2250, 'gambleCoin', 'defuseCoin', 'recoil', 'cauldron', 0xfacc15, 0xef4444, '#fde047', 'THẬP TỬ NHẤT SINH', 'coinFlip', { hitStopSec: 0.1 }),
  gambleDiceDuel: makeSpec('gambleDiceDuel', 'gamble', 2, 1750, 'gambleDice', 'duelDice', 'play', 'duel', 0xef4444, 0xfbbf24, '#fca5a5', 'CƯỢC HOÀNG KIM', 'diceRoll'),

  // === HỆ MÔI TRƯỜNG — TRẬN PHÁP (9) ===
  envBottomDraw: makeSpec('envBottomDraw', 'environment', 3, 2100, 'envDomain', 'bottomDraw', 'channel', 'wide', 0x0ea5e9, 0x38bdf8, '#7dd3fc', 'HẢI ĐỂ HUYỀN CẢNH', 'flute'),
  envOpenTop: makeSpec('envOpenTop', 'environment', 3, 2100, 'envDomain', 'openTop', 'channel', 'wide', 0xa855f7, 0xfacc15, '#d8b4fe', 'QUAN TINH ĐÀI', 'zither'),
  envSilentValley: makeSpec('envSilentValley', 'environment', 3, 2100, 'envDomain', 'silentValley', 'channel', 'wide', 0x10b981, 0x6ee7b7, '#6ee7b7', 'TĨNH TÂM CỐC', 'flute'),
  envFrozenSanctum: makeSpec('envFrozenSanctum', 'environment', 3, 2100, 'envDomain', 'frozenSanctum', 'channel', 'wide', 0x38bdf8, 0xe0f2fe, '#bae6fd', 'HÀN BĂNG TUYỆT ĐỊA', 'iceFreeze'),
  envHandLimit: makeSpec('envHandLimit', 'environment', 3, 2100, 'envDomain', 'handLimit', 'channel', 'wide', 0xf59e0b, 0xfde047, '#fcd34d', 'CỬU TRỌNG THIÊN ÁP', 'gong'),
  envShuffleOnDraw: makeSpec('envShuffleOnDraw', 'environment', 3, 2100, 'envDomain', 'shuffleOnDraw', 'channel', 'wide', 0x8b5cf6, 0xc4b5fd, '#c4b5fd', 'VÔ TẬN MÊ TRẬN', 'warDrum'),
  envDiscardTax: makeSpec('envDiscardTax', 'environment', 3, 2100, 'envDomain', 'discardTax', 'channel', 'wide', 0xe11d48, 0xfb7185, '#fda4af', 'HUYẾT LỆ ĐOẠN NHAI', 'warDrum'),
  envTripleDraw: makeSpec('envTripleDraw', 'environment', 3, 2100, 'envDomain', 'tripleDraw', 'channel', 'wide', 0xfacc15, 0x38bdf8, '#fef08a', 'VẠN KIẾP LÔI TRÌ', 'gong'),
  envEndlessDungeon: makeSpec('envEndlessDungeon', 'environment', 3, 2150, 'envDomain', 'endlessDungeon', 'channel', 'wide', 0xf97316, 0xef4444, '#fb923c', 'NGỤC TỐI VÔ TẬN', 'gong'),
};

export function getCardChoreography(cardType: CardType): CardChoreographySpec {
  return CARD_CHOREOGRAPHY[cardType];
}

export function resolveCardChoreography(cardType: string | undefined): CardChoreographySpec | null {
  if (!cardType) return null;
  return (CARD_CHOREOGRAPHY as Partial<Record<string, CardChoreographySpec>>)[cardType] ?? null;
}
