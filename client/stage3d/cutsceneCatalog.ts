import type { CardType, PlayerView } from '../../shared/types.ts';
import type { CutsceneSfxCategory } from '../sound.ts';

export type BackdropMotif =
  | 'lightningStorm'
  | 'meteorInferno'
  | 'bladeBarrage'
  | 'sakuraWind'
  | 'mysticEye'
  | 'timeWarp'
  | 'taiChiBarrier'
  | 'soulNecro'
  | 'crimsonChain'
  | 'dragonTempest'
  | 'phoenixSolar'
  | 'tigerGale'
  | 'tortoiseQuake'
  | 'sonicRoar';

export type CutsceneHeroPose =
  | 'lowLeap'
  | 'sniperDash'
  | 'cauldronBlast'
  | 'lotusMeditate'
  | 'deflectGuard'
  | 'tripleStrike'
  | 'beastSummon'
  | 'spiritRise'
  | 'stealthDive'
  | 'divineEye'
  | 'mirrorSplit'
  | 'royalStand';

export type CutsceneCameraStyle =
  | 'lowAngleLeap'
  | 'sniperZoom'
  | 'topDownOrbit'
  | 'cauldronFocus'
  | 'centerClose'
  | 'dramaticTilt';

export type CutscenePropKind =
  | 'explodingCauldron'
  | 'defuseScroll'
  | 'attackLightningSword'
  | 'skipMirageTrail'
  | 'favorMagnetVortex'
  | 'shuffleBaguaWheel'
  | 'futureThreeCards'
  | 'nopeYinYangShield'
  | 'cat1LotusFlower'
  | 'cat2AzureDragon'
  | 'cat3PhoenixWings'
  | 'cat4TigerClaws'
  | 'cat5TortoiseShell'
  | 'implodingSingularity'
  | 'reverseCompassRing'
  | 'drawBottomAbyssCard'
  | 'feralMorphPrism'
  | 'targetedSniperLance'
  | 'alterFutureArcSwap'
  | 'streakingCicadaShell'
  | 'superSkipWarpTunnel'
  | 'seeFuture5Pentagram'
  | 'alterFuture5Pillar'
  | 'swapTopBottomLoop'
  | 'catomicSkyLaser'
  | 'curseBlindfoldRibbon'
  | 'garbageSwordFunnel'
  | 'markCrimsonSeal'
  | 'barkingLionRoar'
  | 'towerGoldenBell'
  | 'potluckLanternRing'
  | 'illTakeThatShadowPaw'
  | 'shareFutureBridge'
  | 'buryPlumPetals'
  | 'personalThreeBeats'
  | 'zombieSoulLantern'
  | 'feedDeadQiStream'
  | 'cloneAquaMirrors'
  | 'digDeeperStrataDrill'
  | 'graveRobberTombPillars'
  | 'attackDeadGhostClaw'
  | 'clairvoyanceXrayHalo';

export interface FullScreenCutsceneSpec {
  cardType: CardType;
  propKind: CutscenePropKind;
  backdropMotif: BackdropMotif;
  heroPose: CutsceneHeroPose;
  cameraStyle: CutsceneCameraStyle;
  sfxCategory: CutsceneSfxCategory;
  durationSec: number;
  eyebrow: string;
  stampText: string;
  primaryHex: number;
  secondaryHex: number;
  primaryCss: string;
  secondaryCss: string;
  bgGradientCss: string;
}

export type CutscenePhaseName = 'ascent' | 'charge' | 'unleash' | 'outro';

export interface CutscenePhaseProgress {
  phase: CutscenePhaseName;
  phaseProgress: number;
  overallProgress: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Map elapsed seconds across any cutscene duration into normalized 4-beat choreography. */
export function getCutscenePhase(elapsedSec: number, durationSec: number): CutscenePhaseProgress {
  const safeDur = Math.max(0.4, durationSec || 2.0);
  const clamped = Math.max(0, Math.min(safeDur, elapsedSec || 0));
  const overallProgress = clamp01(clamped / safeDur);

  // Ratios preserve exact 0.65 / 1.30 / 2.10 / 2.45 timing proportions across every card duration
  const p1 = 0.65 / 2.45;
  const p2 = 1.3 / 2.45;
  const p3 = 2.1 / 2.45;

  if (overallProgress < p1) {
    return { phase: 'ascent', phaseProgress: clamp01(overallProgress / p1), overallProgress };
  }
  if (overallProgress < p2) {
    return { phase: 'charge', phaseProgress: clamp01((overallProgress - p1) / (p2 - p1)), overallProgress };
  }
  if (overallProgress < p3) {
    return { phase: 'unleash', phaseProgress: clamp01((overallProgress - p2) / (p3 - p2)), overallProgress };
  }
  return { phase: 'outro', phaseProgress: clamp01((overallProgress - p3) / (1 - p3)), overallProgress };
}

function spec(
  cardType: CardType,
  propKind: CutscenePropKind,
  backdropMotif: BackdropMotif,
  heroPose: CutsceneHeroPose,
  cameraStyle: CutsceneCameraStyle,
  sfxCategory: CutsceneSfxCategory,
  durationSec: number,
  eyebrow: string,
  stampText: string,
  primaryHex: number,
  secondaryHex: number,
  primaryCss: string,
  secondaryCss: string,
  bgStopA: string,
  bgStopB: string,
): FullScreenCutsceneSpec {
  return {
    cardType,
    propKind,
    backdropMotif,
    heroPose,
    cameraStyle,
    sfxCategory,
    durationSec,
    eyebrow,
    stampText,
    primaryHex,
    secondaryHex,
    primaryCss,
    secondaryCss,
    bgGradientCss: `radial-gradient(circle at 50% 45%, ${bgStopA}, ${bgStopB} 84%)`,
  };
}

export const CUTSCENE_SPECS: Record<CardType, FullScreenCutsceneSpec> = {
  // === BẢN GỐC (13) ===
  exploding: spec(
    'exploding', 'explodingCauldron', 'meteorInferno', 'cauldronBlast', 'cauldronFocus', 'explosion', 2.4,
    '🔥 ĐAN LÔ ĐẠI BẠO · TẨU HỎA', 'TẨU HỎA!',
    0xef4444, 0xfbbf24, '#f87171', '#fde047', 'rgba(127, 29, 29, 0.45)', 'rgba(12, 4, 4, 0.92)',
  ),
  defuse: spec(
    'defuse', 'defuseScroll', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'mystic', 2.25,
    '📜 CHÂN KINH HỘ THỂ · HÓA GIẢI', 'HÓA GIẢI!',
    0x22c55e, 0xfacc15, '#4ade80', '#fde047', 'rgba(20, 83, 45, 0.44)', 'rgba(3, 18, 12, 0.9)',
  ),
  attack: spec(
    'attack', 'attackLightningSword', 'lightningStorm', 'lowLeap', 'lowAngleLeap', 'thunder', 2.45,
    '⚡ TUYỆT KỸ VÕ LÂM · LÔI ĐÌNH CHIẾU', '+2 LƯỢT!',
    0x38bdf8, 0xfacc15, '#67e8f9', '#fef08a', 'rgba(12, 24, 52, 0.44)', 'rgba(4, 9, 22, 0.9)',
  ),
  skip: spec(
    'skip', 'skipMirageTrail', 'sakuraWind', 'sniperDash', 'dramaticTilt', 'wind', 1.75,
    '💨 KHINH CÔNG TUYỆT ĐỈNH · THOÁT THÂN', 'THOÁT LƯỢT!',
    0x38bdf8, 0xe0f2fe, '#7dd3fc', '#f0f9ff', 'rgba(12, 74, 110, 0.4)', 'rgba(4, 15, 28, 0.88)',
  ),
  favor: spec(
    'favor', 'favorMagnetVortex', 'crimsonChain', 'stealthDive', 'centerClose', 'mystic', 1.9,
    '🌀 HẤP TINH ĐẠI PHÁP · THU BÀI', 'ĐOẠT BÀI!',
    0xe879f9, 0xf472b6, '#f0abfc', '#fbcfe8', 'rgba(88, 28, 135, 0.44)', 'rgba(18, 4, 30, 0.9)',
  ),
  shuffle: spec(
    'shuffle', 'shuffleBaguaWheel', 'timeWarp', 'royalStand', 'topDownOrbit', 'wind', 1.95,
    '☯️ BÁT QUÁI MÊ TRẬN · ĐẢO THIÊN', 'LOẠN TRẬN!',
    0xa78bfa, 0xfbbf24, '#c4b5fd', '#fde68a', 'rgba(49, 46, 129, 0.44)', 'rgba(9, 8, 28, 0.9)',
  ),
  future: spec(
    'future', 'futureThreeCards', 'mysticEye', 'divineEye', 'centerClose', 'mystic', 1.9,
    '👁️ THIÊN NHÃN KHAI MỞ · SOI TAM ĐẠO', 'THẤU THỊ x3',
    0x818cf8, 0x38bdf8, '#a5b4fc', '#67e8f9', 'rgba(30, 27, 75, 0.44)', 'rgba(5, 6, 24, 0.9)',
  ),
  nope: spec(
    'nope', 'nopeYinYangShield', 'taiChiBarrier', 'deflectGuard', 'centerClose', 'barrier', 1.95,
    '🛑 ÂM DƯƠNG PHẢN CHẤN · PHONG SÁT', 'KHÔNG!',
    0xeab308, 0xfef08a, '#facc15', '#fef9c3', 'rgba(113, 63, 18, 0.46)', 'rgba(18, 10, 3, 0.92)',
  ),
  cat1: spec(
    'cat1', 'cat1LotusFlower', 'bladeBarrage', 'beastSummon', 'dramaticTilt', 'blade', 1.75,
    '🪷 LIÊN HOA KIẾM PHÁI · HOA VŨ', 'LIÊN HOA',
    0xf472b6, 0xfde047, '#f9a8d4', '#fef08a', 'rgba(131, 24, 67, 0.42)', 'rgba(24, 5, 16, 0.89)',
  ),
  cat2: spec(
    'cat2', 'cat2AzureDragon', 'dragonTempest', 'beastSummon', 'lowAngleLeap', 'blade', 1.8,
    '🐉 THANH LONG ĐAO TÔNG · LONG NGÂM', 'THANH LONG',
    0x34d399, 0x67e8f9, '#6ee7b7', '#a5f3fc', 'rgba(6, 78, 59, 0.44)', 'rgba(3, 20, 16, 0.9)',
  ),
  cat3: spec(
    'cat3', 'cat3PhoenixWings', 'phoenixSolar', 'beastSummon', 'lowAngleLeap', 'roar', 1.85,
    '🔥 PHƯỢNG HOÀNG CỬU THIÊN · NIẾT BÀN', 'PHƯỢNG VŨ',
    0xf97316, 0xfef08a, '#fb923c', '#fef08a', 'rgba(124, 45, 18, 0.46)', 'rgba(26, 7, 3, 0.9)',
  ),
  cat4: spec(
    'cat4', 'cat4TigerClaws', 'tigerGale', 'sniperDash', 'dramaticTilt', 'blade', 1.8,
    '🐯 BẠCH HỔ TRẢO CÔNG · XÉ GIÓ', 'BẠCH HỔ',
    0xe2e8f0, 0x38bdf8, '#f8fafc', '#7dd3fc', 'rgba(30, 41, 59, 0.46)', 'rgba(6, 10, 18, 0.9)',
  ),
  cat5: spec(
    'cat5', 'cat5TortoiseShell', 'tortoiseQuake', 'deflectGuard', 'cauldronFocus', 'barrier', 1.8,
    '🐢 HUYỀN VŨ THẦN CHƯỞNG · TRẤN SƠN', 'HUYỀN VŨ',
    0xa855f7, 0x2dd4bf, '#c084fc', '#5eead4', 'rgba(59, 7, 100, 0.44)', 'rgba(12, 4, 24, 0.9)',
  ),

  // === IMPLODING KITTENS (6) ===
  imploding: spec(
    'imploding', 'implodingSingularity', 'meteorInferno', 'cauldronBlast', 'cauldronFocus', 'explosion', 2.4,
    '🌑 HẮC ÁM MA HỎA · HỦY DIỆT', 'HẮC HỎA!',
    0xc084fc, 0xf43f5e, '#d8b4fe', '#fda4af', 'rgba(76, 29, 149, 0.5)', 'rgba(9, 2, 20, 0.94)',
  ),
  reverse: spec(
    'reverse', 'reverseCompassRing', 'sakuraWind', 'royalStand', 'topDownOrbit', 'wind', 1.85,
    '🔄 THÁI CỰC NGHỊCH CHUYỂN · NGHỊCH CHUYỂN', 'ĐẢO CHIỀU!',
    0x2dd4bf, 0xfacc15, '#5eead4', '#fde047', 'rgba(17, 94, 89, 0.44)', 'rgba(4, 20, 20, 0.9)',
  ),
  drawBottom: spec(
    'drawBottom', 'drawBottomAbyssCard', 'dragonTempest', 'stealthDive', 'cauldronFocus', 'wind', 1.75,
    '🌊 HẢI ĐỂ LAO NGUYỆT · THỦY ĐÁY', 'RÚT ĐÁY!',
    0x38bdf8, 0x94a3b8, '#7dd3fc', '#cbd5e1', 'rgba(15, 23, 42, 0.5)', 'rgba(2, 8, 20, 0.92)',
  ),
  feral: spec(
    'feral', 'feralMorphPrism', 'sonicRoar', 'mirrorSplit', 'dramaticTilt', 'blade', 1.75,
    '🌀 VÔ CHIÊU BIẾN HÓA · BIẾN ẢO', 'VÔ CHIÊU',
    0x14b8a6, 0xf472b6, '#2dd4bf', '#f9a8d4', 'rgba(19, 78, 74, 0.44)', 'rgba(6, 15, 22, 0.9)',
  ),
  targetedAttack: spec(
    'targetedAttack', 'targetedSniperLance', 'bladeBarrage', 'sniperDash', 'sniperZoom', 'blade', 2.2,
    '🎯 ĐỘC CÔ CỬU KIẾM · TRUY SÁT', '+2 LƯỢT!',
    0xf43f5e, 0xfacc15, '#fb7185', '#fde047', 'rgba(136, 19, 55, 0.46)', 'rgba(20, 4, 10, 0.92)',
  ),
  alterFuture: spec(
    'alterFuture', 'alterFutureArcSwap', 'timeWarp', 'divineEye', 'topDownOrbit', 'mystic', 2.0,
    '⏳ NGHỊCH CHUYỂN THIÊN CƠ · TÁI SẮP', 'ĐẢO THIÊN CƠ',
    0x6366f1, 0x38bdf8, '#818cf8', '#7dd3fc', 'rgba(49, 46, 129, 0.45)', 'rgba(6, 6, 26, 0.9)',
  ),

  // === STREAKING KITTENS (9) ===
  streaking: spec(
    'streaking', 'streakingCicadaShell', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'barrier', 1.9,
    '🪲 KIM THIỀN THOÁT XÁC · HỘ TÂM', 'THOÁT XÁC!',
    0xfacc15, 0xf97316, '#fde047', '#fb923c', 'rgba(113, 63, 18, 0.46)', 'rgba(18, 9, 2, 0.91)',
  ),
  superSkip: spec(
    'superSkip', 'superSkipWarpTunnel', 'lightningStorm', 'sniperDash', 'sniperZoom', 'thunder', 2.0,
    '⚡ THẦN HÀNH BÁCH BIẾN · THUẤN DI', 'XÓA MỌI LƯỢT!',
    0x0ea5e9, 0xe0f2fe, '#38bdf8', '#f0f9ff', 'rgba(7, 89, 133, 0.48)', 'rgba(2, 12, 28, 0.92)',
  ),
  seeFuture5: spec(
    'seeFuture5', 'seeFuture5Pentagram', 'mysticEye', 'divineEye', 'topDownOrbit', 'mystic', 2.05,
    '✨ NGŨ NHÃN THIÊN CƠ · SOI NGŨ ĐẠO', 'THẤU THỊ x5',
    0xa5b4fc, 0xfde047, '#c7d2fe', '#fef08a', 'rgba(55, 48, 163, 0.45)', 'rgba(7, 6, 28, 0.91)',
  ),
  alterFuture5: spec(
    'alterFuture5', 'alterFuture5Pillar', 'timeWarp', 'royalStand', 'topDownOrbit', 'mystic', 2.15,
    '🧭 KỲ MÔN ĐỘN GIÁP · NGŨ HÀNH ĐẢO', 'ĐỘN GIÁP x5',
    0x818cf8, 0xc084fc, '#a5b4fc', '#e9d5ff', 'rgba(67, 56, 202, 0.45)', 'rgba(9, 6, 30, 0.92)',
  ),
  swapTopBottom: spec(
    'swapTopBottom', 'swapTopBottomLoop', 'timeWarp', 'royalStand', 'dramaticTilt', 'wind', 1.9,
    '🌿 DI HOA TIẾP MỘC · ĐỈNH ĐÁY HOÁN', 'HOÁN ĐỈNH ĐÁY!',
    0x38bdf8, 0xf59e0b, '#7dd3fc', '#fcd34d', 'rgba(14, 116, 144, 0.44)', 'rgba(5, 16, 28, 0.9)',
  ),
  catomicBomb: spec(
    'catomicBomb', 'catomicSkyLaser', 'meteorInferno', 'lowLeap', 'cauldronFocus', 'thunder', 2.35,
    '🌩️ THIÊN LÔI PHÁ TRẬN · HỎA LÔI', 'THIÊN LÔI!',
    0xef4444, 0xfacc15, '#fca5a5', '#fef08a', 'rgba(153, 27, 27, 0.5)', 'rgba(16, 4, 4, 0.94)',
  ),
  curseCatButt: spec(
    'curseCatButt', 'curseBlindfoldRibbon', 'crimsonChain', 'stealthDive', 'dramaticTilt', 'mystic', 1.95,
    '🕶️ ĐIỂM HUYỆT BẾ NHÃN · PHONG MỤC', 'BẾ NHÃN!',
    0xd946ef, 0xf43f5e, '#f0abfc', '#fda4af', 'rgba(112, 26, 117, 0.46)', 'rgba(20, 4, 24, 0.92)',
  ),
  garbageCollection: spec(
    'garbageCollection', 'garbageSwordFunnel', 'bladeBarrage', 'royalStand', 'topDownOrbit', 'blade', 2.05,
    '⚔️ VẠN KIẾM QUY TÔNG · THU TỤ', 'VẠN KIẾM!',
    0x84cc16, 0x38bdf8, '#bef264', '#7dd3fc', 'rgba(54, 83, 20, 0.44)', 'rgba(8, 18, 4, 0.91)',
  ),
  mark: spec(
    'mark', 'markCrimsonSeal', 'crimsonChain', 'sniperDash', 'sniperZoom', 'barrier', 1.85,
    '🔖 THIÊN LÝ TRUY TUNG · KHẮC ẤN', 'TRUY TUNG!',
    0xfbbf24, 0xef4444, '#fde047', '#f87171', 'rgba(120, 53, 15, 0.45)', 'rgba(22, 7, 4, 0.91)',
  ),

  // === BARKING KITTENS (7) ===
  barking: spec(
    'barking', 'barkingLionRoar', 'sonicRoar', 'lowLeap', 'centerClose', 'roar', 2.2,
    '🦁 SƯ TỬ HỐNG · CHẤN ĐỘNG CỬU CHÂU', 'SƯ TỬ HỐNG!',
    0xf59e0b, 0xef4444, '#fcd34d', '#f87171', 'rgba(146, 64, 14, 0.48)', 'rgba(24, 8, 2, 0.92)',
  ),
  towerOfPower: spec(
    'towerOfPower', 'towerGoldenBell', 'taiChiBarrier', 'royalStand', 'centerClose', 'barrier', 2.1,
    '🔔 KIM CHUNG TRẠO · BẤT HOẠI THÂN', 'KIM CHUNG!',
    0xeab308, 0xfef08a, '#facc15', '#fef9c3', 'rgba(133, 77, 14, 0.48)', 'rgba(22, 12, 2, 0.92)',
  ),
  potluck: spec(
    'potluck', 'potluckLanternRing', 'sonicRoar', 'royalStand', 'topDownOrbit', 'mystic', 1.95,
    '🏮 ANH HÙNG TỤ NGHĨA · GÓP ĐAN', 'TỤ NGHĨA!',
    0x14b8a6, 0xfbbf24, '#5eead4', '#fde047', 'rgba(17, 94, 89, 0.44)', 'rgba(4, 18, 18, 0.9)',
  ),
  illTakeThat: spec(
    'illTakeThat', 'illTakeThatShadowPaw', 'crimsonChain', 'stealthDive', 'dramaticTilt', 'blade', 1.85,
    '🖐️ DIỆU THỦ KHÔNG KHÔNG · ÁM TƠ', 'CƯỚP LÁ RÚT!',
    0xec4899, 0xa855f7, '#f9a8d4', '#d8b4fe', 'rgba(131, 24, 67, 0.45)', 'rgba(22, 4, 22, 0.91)',
  ),
  shareFuture: spec(
    'shareFuture', 'shareFutureBridge', 'timeWarp', 'divineEye', 'dramaticTilt', 'mystic', 1.95,
    '🎶 TRUYỀN ÂM NHẬP MẬT · ĐỒNG TÂM', 'TRUYỀN ÂM!',
    0x38bdf8, 0x818cf8, '#7dd3fc', '#c7d2fe', 'rgba(30, 58, 138, 0.44)', 'rgba(5, 10, 28, 0.9)',
  ),
  bury: spec(
    'bury', 'buryPlumPetals', 'sakuraWind', 'stealthDive', 'cauldronFocus', 'wind', 1.85,
    '🌺 MAI HOA ẨN TÍCH · TÀNG BÍ', 'ẨN TÍCH!',
    0xd97706, 0xfb7185, '#fbbf24', '#fda4af', 'rgba(120, 53, 15, 0.45)', 'rgba(22, 9, 4, 0.9)',
  ),
  personalAttack: spec(
    'personalAttack', 'personalThreeBeats', 'tortoiseQuake', 'tripleStrike', 'centerClose', 'roar', 2.05,
    '🥊 THẤT THƯƠNG QUYỀN · TAM KÍCH TỰ THÂN', '+3 LƯỢT!',
    0xfb7185, 0xf59e0b, '#fda4af', '#fcd34d', 'rgba(136, 19, 55, 0.46)', 'rgba(24, 5, 10, 0.92)',
  ),

  // === ZOMBIE KITTENS (7) ===
  zombieKitten: spec(
    'zombieKitten', 'zombieSoulLantern', 'soulNecro', 'spiritRise', 'lowAngleLeap', 'necro', 2.25,
    '🧟 CỬU CHUYỂN HOÀN HỒN · TỤ HỒN', 'HOÀN HỒN!',
    0x84cc16, 0x2dd4bf, '#bef264', '#5eead4', 'rgba(54, 83, 20, 0.46)', 'rgba(4, 16, 8, 0.92)',
  ),
  feedTheDead: spec(
    'feedTheDead', 'feedDeadQiStream', 'soulNecro', 'spiritRise', 'topDownOrbit', 'necro', 1.95,
    '💚 TRUYỀN CÔNG TỤC MỆNH · HỢP LỰC', 'TRUYỀN CÔNG!',
    0xa3e635, 0x38bdf8, '#d9f99d', '#7dd3fc', 'rgba(63, 98, 18, 0.44)', 'rgba(6, 18, 10, 0.91)',
  ),
  clone: spec(
    'clone', 'cloneAquaMirrors', 'sonicRoar', 'mirrorSplit', 'centerClose', 'mystic', 1.9,
    '🪞 BẮC MINH ĐOẠT ẢNH · THỦY KÍNH', 'ĐOẠT ẢNH!',
    0x06b6d4, 0xe0f2fe, '#22d3ee', '#f0f9ff', 'rgba(21, 94, 117, 0.45)', 'rgba(3, 18, 24, 0.91)',
  ),
  digDeeper: spec(
    'digDeeper', 'digDeeperStrataDrill', 'dragonTempest', 'stealthDive', 'cauldronFocus', 'wind', 1.85,
    '⛏️ THÁM NANG THỦ VẬT · THĂM TẦNG', 'THÁM NANG!',
    0x0ea5e9, 0xfbbf24, '#38bdf8', '#fde68a', 'rgba(12, 74, 110, 0.44)', 'rgba(4, 12, 24, 0.9)',
  ),
  graveRobber: spec(
    'graveRobber', 'graveRobberTombPillars', 'soulNecro', 'spiritRise', 'cauldronFocus', 'necro', 2.1,
    '🪦 ĐOẠT BẢO CỔ MỘ · KHAI BIA', 'ĐOẠT CỔ MỘ!',
    0x94a3b8, 0x4ade80, '#cbd5e1', '#86efac', 'rgba(30, 41, 59, 0.5)', 'rgba(6, 12, 12, 0.93)',
  ),
  attackDead: spec(
    'attackDead', 'attackDeadGhostClaw', 'soulNecro', 'lowLeap', 'lowAngleLeap', 'necro', 2.25,
    '👻 U MINH QUỶ TRẢO · ÂM PHONG SÁT', 'QUỶ TRẢO!',
    0x4ade80, 0xc084fc, '#86efac', '#d8b4fe', 'rgba(20, 83, 45, 0.48)', 'rgba(5, 10, 16, 0.93)',
  ),
  clairvoyance: spec(
    'clairvoyance', 'clairvoyanceXrayHalo', 'mysticEye', 'divineEye', 'cauldronFocus', 'mystic', 1.9,
    '🔮 TUỆ NHÃN QUÁN ÂM · THẤU ĐAN LÔ', 'TUỆ NHÃN!',
    0xc084fc, 0xfacc15, '#d8b4fe', '#fde047', 'rgba(88, 28, 135, 0.45)', 'rgba(12, 4, 24, 0.91)',
  ),

  // === VÕ LÂM CUSTOM CHUNG (26) ===
  heavenlyInferno: spec(
    'heavenlyInferno', 'catomicSkyLaser', 'meteorInferno', 'lowLeap', 'cauldronFocus', 'explosion', 2.3,
    '🔥 LIỆT HỎA PHẦN THIÊN · THIÊU HỦY 50%', 'PHẦN THIÊN!',
    0xf97316, 0xfef08a, '#fb923c', '#fef08a', 'rgba(154, 52, 18, 0.5)', 'rgba(22, 5, 2, 0.94)',
  ),
  megaBomb: spec(
    'megaBomb', 'explodingCauldron', 'meteorInferno', 'cauldronBlast', 'cauldronFocus', 'explosion', 2.45,
    '☄️ THIÊN KIẾP MA HỎA · BOM+ CẢ BÀN', 'THIÊN KIẾP!',
    0xdc2626, 0xfacc15, '#ef4444', '#fde047', 'rgba(153, 27, 27, 0.54)', 'rgba(18, 2, 2, 0.95)',
  ),
  qiDispersion: spec(
    'qiDispersion', 'curseBlindfoldRibbon', 'soulNecro', 'stealthDive', 'dramaticTilt', 'necro', 1.95,
    '☠️ BẪY RÚT · TÁN CÔNG ĐỘC', 'TÁN CÔNG -2!',
    0x84cc16, 0x22c55e, '#a3e635', '#4ade80', 'rgba(54, 83, 20, 0.48)', 'rgba(5, 16, 4, 0.92)',
  ),
  exposedHand: spec(
    'exposedHand', 'clairvoyanceXrayHalo', 'mysticEye', 'divineEye', 'centerClose', 'mystic', 1.9,
    '👁️ BẪY RÚT · THIÊN CƠ BẠI LỘ', 'LỘ TOÀN BỘ!',
    0xf59e0b, 0xfef08a, '#fbbf24', '#fef08a', 'rgba(120, 53, 15, 0.46)', 'rgba(20, 10, 2, 0.91)',
  ),
  choiceTrap: spec(
    'choiceTrap', 'markCrimsonSeal', 'crimsonChain', 'stealthDive', 'cauldronFocus', 'barrier', 1.95,
    '🕸️ BẪY RÚT · TUYỆT MỆNH CƠ QUAN', 'CƠ QUAN!',
    0x94a3b8, 0xef4444, '#cbd5e1', '#f87171', 'rgba(30, 41, 59, 0.5)', 'rgba(8, 10, 18, 0.93)',
  ),
  discardTwoRandom: spec(
    'discardTwoRandom', 'targetedSniperLance', 'bladeBarrage', 'sniperDash', 'sniperZoom', 'blade', 1.9,
    '💥 PHÁ KHÍ CHỈ · TÁN BÀI ĐỊCH', 'HỦY 2 LÁ!',
    0xef4444, 0xfb923c, '#f87171', '#fdba74', 'rgba(127, 29, 29, 0.46)', 'rgba(18, 4, 6, 0.91)',
  ),
  drawToFive: spec(
    'drawToFive', 'feedDeadQiStream', 'sakuraWind', 'lotusMeditate', 'centerClose', 'wind', 1.85,
    '🌿 TỤ KHÍ QUY NGUYÊN · HỒI ĐỦ 5 LÁ', 'ĐỦ 5 LÁ!',
    0x22c55e, 0x6ee7b7, '#4ade80', '#a7f3d0', 'rgba(20, 83, 45, 0.45)', 'rgba(4, 18, 10, 0.9)',
  ),
  drawThreePutOneBottom: spec(
    'drawThreePutOneBottom', 'cat1LotusFlower', 'sakuraWind', 'divineEye', 'topDownOrbit', 'mystic', 1.9,
    '🪷 TAM HOA TỤ ĐỈNH · RÚT 3 GIẤU 1', 'TAM HOA!',
    0xf472b6, 0xfde047, '#f9a8d4', '#fef08a', 'rgba(131, 24, 67, 0.44)', 'rgba(20, 4, 14, 0.9)',
  ),
  luckyDefuse: spec(
    'luckyDefuse', 'defuseScroll', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'mystic', 2.15,
    '🍀 PHÚC DUYÊN CHÂN KINH · HÓA GIẢI', 'PHÚC DUYÊN!',
    0x10b981, 0xfacc15, '#34d399', '#fde047', 'rgba(6, 78, 59, 0.46)', 'rgba(3, 18, 12, 0.91)',
  ),
  greedyTrade: spec(
    'greedyTrade', 'favorMagnetVortex', 'crimsonChain', 'stealthDive', 'dramaticTilt', 'roar', 1.95,
    '💰 DỤC HỎA THAM LANG · ĐỔI 1 LẤY 2', 'ĐỔI 1 LẤY 2!',
    0xeab308, 0xf97316, '#facc15', '#fb923c', 'rgba(113, 63, 18, 0.46)', 'rgba(20, 9, 2, 0.91)',
  ),
  divinePower: spec(
    'divinePower', 'seeFuture5Pentagram', 'lightningStorm', 'royalStand', 'lowAngleLeap', 'thunder', 2.25,
    '✨ TỨ TƯỢNG THẦN THÔNG · 4 TRONG 1', 'TỨ TƯỢNG!',
    0xa855f7, 0x38bdf8, '#c084fc', '#67e8f9', 'rgba(88, 28, 135, 0.48)', 'rgba(8, 4, 24, 0.92)',
  ),
  countdown: spec(
    'countdown', 'alterFuture5Pillar', 'timeWarp', 'royalStand', 'topDownOrbit', 'roar', 2.25,
    '⏳ VÔ THƯỜNG THÔI MỆNH · BỐC TỚI BOM', 'THÔI MỆNH!',
    0xf97316, 0xef4444, '#fb923c', '#f87171', 'rgba(124, 45, 18, 0.48)', 'rgba(22, 6, 3, 0.93)',
  ),
  randomSteal: spec(
    'randomSteal', 'illTakeThatShadowPaw', 'crimsonChain', 'sniperDash', 'dramaticTilt', 'blade', 1.75,
    '🫳 TIỆN THỦ KHIÊN DƯƠNG · CƯỚP BÀI', 'CƯỚP 1 LÁ!',
    0xec4899, 0xf472b6, '#f472b6', '#fbcfe8', 'rgba(131, 24, 67, 0.44)', 'rgba(20, 4, 16, 0.9)',
  ),
  counterNope: spec(
    'counterNope', 'nopeYinYangShield', 'lightningStorm', 'deflectGuard', 'centerClose', 'barrier', 2.0,
    '🚫 TUYỆT CHUYỂN TINH DI · KHẮC KHÔNG!', 'PHÁ KHÔNG!',
    0xef4444, 0xfacc15, '#f87171', '#fde047', 'rgba(127, 29, 29, 0.48)', 'rgba(20, 4, 4, 0.92)',
  ),
  instantDraw: spec(
    'instantDraw', 'skipMirageTrail', 'sakuraWind', 'sniperDash', 'sniperZoom', 'wind', 1.65,
    '⚡ TỐC THỦ THÁM NANG · RÚT NGAY', 'TỐC THỦ!',
    0x38bdf8, 0xe0f2fe, '#7dd3fc', '#f0f9ff', 'rgba(12, 74, 110, 0.44)', 'rgba(4, 14, 28, 0.9)',
  ),
  mulliganSelf: spec(
    'mulliganSelf', 'shuffleBaguaWheel', 'timeWarp', 'royalStand', 'topDownOrbit', 'wind', 1.9,
    '🔄 TẨY TỦY DỊCH CÂN · ĐỔI SẠCH TAY', 'DỊCH CÂN!',
    0x2dd4bf, 0x38bdf8, '#5eead4', '#7dd3fc', 'rgba(17, 94, 89, 0.44)', 'rgba(4, 18, 20, 0.9)',
  ),
  reflect: spec(
    'reflect', 'cloneAquaMirrors', 'taiChiBarrier', 'deflectGuard', 'centerClose', 'barrier', 2.1,
    '🪞 CÀN KHÔN ĐẠI NA DI · PHẢN ĐÒN', 'PHẢN ĐÒN!',
    0x06b6d4, 0xfacc15, '#22d3ee', '#fde047', 'rgba(21, 94, 117, 0.48)', 'rgba(4, 16, 24, 0.92)',
  ),
  lootCorpse: spec(
    'lootCorpse', 'attackDeadGhostClaw', 'soulNecro', 'sniperDash', 'dramaticTilt', 'necro', 1.9,
    '🦅 THỪA HỎA ĐẢ KIẾP · CƯỚP XÁC +2', 'ĐẢ KIẾP +2!',
    0xa855f7, 0xf97316, '#c084fc', '#fb923c', 'rgba(88, 28, 135, 0.48)', 'rgba(14, 4, 22, 0.92)',
  ),
  freeze: spec(
    'freeze', 'cat5TortoiseShell', 'dragonTempest', 'deflectGuard', 'centerClose', 'wind', 1.95,
    '❄️ HÀN BĂNG CHƯỞNG · ĐÓNG BĂNG', 'ĐÓNG BĂNG!',
    0x38bdf8, 0xe0f2fe, '#7dd3fc', '#f0f9ff', 'rgba(12, 74, 110, 0.5)', 'rgba(4, 14, 28, 0.92)',
  ),
  halveRandomHand: spec(
    'halveRandomHand', 'garbageSwordFunnel', 'tigerGale', 'lowLeap', 'dramaticTilt', 'wind', 1.95,
    '🌪️ VÔ ẢNH PHÁ CÔNG · HỦY NỬA TAY', 'PHÁ NỬA TAY!',
    0x818cf8, 0xc084fc, '#a5b4fc', '#e9d5ff', 'rgba(49, 46, 129, 0.46)', 'rgba(8, 6, 26, 0.92)',
  ),
  sacrificeDefuse: spec(
    'sacrificeDefuse', 'personalThreeBeats', 'meteorInferno', 'tripleStrike', 'centerClose', 'roar', 2.15,
    '🩸 HUYẾT TẾ HOÁN MỆNH · TẾ 2 LÁ GỠ BOM', 'HUYẾT TẾ!',
    0xe11d48, 0xfbbf24, '#fb7185', '#fde68a', 'rgba(136, 19, 55, 0.5)', 'rgba(22, 4, 8, 0.93)',
  ),
  mulliganAll: spec(
    'mulliganAll', 'reverseCompassRing', 'timeWarp', 'royalStand', 'topDownOrbit', 'mystic', 2.15,
    '🌀 THIÊN ĐỊA TÁI TẠO · CẢ BÀN ĐỔI TAY', 'TÁI TẠO!',
    0x6366f1, 0x38bdf8, '#818cf8', '#7dd3fc', 'rgba(49, 46, 129, 0.48)', 'rgba(6, 8, 28, 0.92)',
  ),
  buryAllDefuses: spec(
    'buryAllDefuses', 'graveRobberTombPillars', 'soulNecro', 'spiritRise', 'cauldronFocus', 'necro', 2.2,
    '📉 PHẾ CÔNG TÁN KINH · THU SẠCH GỠ BOM', 'TÁN KINH!',
    0xf43f5e, 0x94a3b8, '#fb7185', '#cbd5e1', 'rgba(136, 19, 55, 0.48)', 'rgba(18, 4, 10, 0.93)',
  ),
  inspectHand: spec(
    'inspectHand', 'futureThreeCards', 'mysticEye', 'divineEye', 'centerClose', 'mystic', 1.85,
    '👁️‍🗨️ THA TÂM THÔNG · THẤU TÂM ĐỊCH', 'THA TÂM!',
    0xc084fc, 0x38bdf8, '#d8b4fe', '#7dd3fc', 'rgba(88, 28, 135, 0.45)', 'rgba(12, 4, 24, 0.91)',
  ),
  counterSteal: spec(
    'counterSteal', 'cat4TigerClaws', 'tigerGale', 'sniperDash', 'dramaticTilt', 'blade', 1.95,
    '🪤 TƯƠNG KẾ TỰU KẾ · CƯỚP NGƯỢC +2', 'TRỘM LẠI +2!',
    0xf59e0b, 0xef4444, '#fbbf24', '#f87171', 'rgba(120, 53, 15, 0.46)', 'rgba(20, 6, 4, 0.92)',
  ),
  guardedSteal: spec(
    'guardedSteal', 'illTakeThatShadowPaw', 'crimsonChain', 'stealthDive', 'dramaticTilt', 'blade', 1.95,
    '🥷 MINH TU SẠN ĐẠO · VƯỢT KHIÊN CƯỚP 2', 'SẠN ĐẠO!',
    0xec4899, 0x8b5cf6, '#f472b6', '#c4b5fd', 'rgba(131, 24, 67, 0.46)', 'rgba(20, 4, 20, 0.91)',
  ),

  // === HỆ TUYỆT CẢNH (5) ===
  noDefuseNope: spec(
    'noDefuseNope', 'towerGoldenBell', 'taiChiBarrier', 'deflectGuard', 'centerClose', 'barrier', 2.15,
    '🔱 TUYỆT CẢNH · BẤT ĐỘNG MINH VƯƠNG', 'NOPE+!',
    0xeab308, 0xfef08a, '#facc15', '#fef9c3', 'rgba(133, 77, 14, 0.5)', 'rgba(20, 10, 2, 0.93)',
  ),
  noDefuseSteal: spec(
    'noDefuseSteal', 'cat4TigerClaws', 'crimsonChain', 'sniperDash', 'sniperZoom', 'blade', 1.95,
    '🦅 TUYỆT CẢNH · SONG THỦ ĐOẠT HỒN', 'ĐOẠT HỒN +2!',
    0xf43f5e, 0xfacc15, '#fb7185', '#fde047', 'rgba(136, 19, 55, 0.48)', 'rgba(20, 4, 10, 0.92)',
  ),
  noDefuseAttack: spec(
    'noDefuseAttack', 'cat2AzureDragon', 'dragonTempest', 'beastSummon', 'lowAngleLeap', 'roar', 2.05,
    '🐉 TUYỆT CẢNH · NGHỊCH LÂN TỤ LỰC', 'NGHỊCH LÂN!',
    0xf97316, 0xfde047, '#fb923c', '#fef08a', 'rgba(124, 45, 18, 0.48)', 'rgba(22, 6, 3, 0.92)',
  ),
  noDefuseFuture: spec(
    'noDefuseFuture', 'seeFuture5Pentagram', 'mysticEye', 'divineEye', 'topDownOrbit', 'mystic', 2.0,
    '🧿 TUYỆT CẢNH · PHÁ VỌNG THIÊN NHÃN', 'PHÁ VỌNG!',
    0x6366f1, 0x38bdf8, '#818cf8', '#7dd3fc', 'rgba(49, 46, 129, 0.48)', 'rgba(6, 6, 26, 0.92)',
  ),
  noDefuseRescue: spec(
    'noDefuseRescue', 'zombieSoulLantern', 'taiChiBarrier', 'spiritRise', 'centerClose', 'mystic', 2.15,
    '🤝 TUYỆT CẢNH · CỨU VIỆN GIANG HỒ', 'CỨU VIỆN!',
    0x22c55e, 0xfacc15, '#4ade80', '#fde047', 'rgba(20, 83, 45, 0.48)', 'rgba(4, 18, 10, 0.92)',
  ),

  // === HỆ TÀN THỦ (5) ===
  lowHandNope: spec(
    'lowHandNope', 'implodingSingularity', 'lightningStorm', 'deflectGuard', 'centerClose', 'thunder', 2.35,
    '🌌 TÀN THỦ · DIỆT THẾ ĐẨU CHUYỂN', 'NOPE++!',
    0xc084fc, 0x38bdf8, '#d8b4fe', '#67e8f9', 'rgba(76, 29, 149, 0.54)', 'rgba(6, 2, 20, 0.95)',
  ),
  lowHandAttack: spec(
    'lowHandAttack', 'superSkipWarpTunnel', 'dragonTempest', 'lowLeap', 'lowAngleLeap', 'wind', 2.15,
    '🌪️ TÀN THỦ · HẤP KHÍ QUY NHẤT', 'QUY NHẤT!',
    0x38bdf8, 0xfde047, '#7dd3fc', '#fef08a', 'rgba(12, 74, 110, 0.5)', 'rgba(3, 12, 26, 0.93)',
  ),
  lowHandFuture: spec(
    'lowHandFuture', 'clairvoyanceXrayHalo', 'mysticEye', 'divineEye', 'cauldronFocus', 'mystic', 2.05,
    '🔮 TÀN THỦ · THIÊN CƠ ĐỘC CHIẾU', 'ĐỘC CHIẾU!',
    0x818cf8, 0xf43f5e, '#a5b4fc', '#fb7185', 'rgba(49, 46, 129, 0.5)', 'rgba(6, 6, 28, 0.93)',
  ),
  lowHandSkip: spec(
    'lowHandSkip', 'skipMirageTrail', 'sakuraWind', 'sniperDash', 'dramaticTilt', 'wind', 1.95,
    '💨 TÀN THỦ · ĐẠP TUYẾT VÔ NGÂN', 'VÔ NGÂN!',
    0x2dd4bf, 0xe0f2fe, '#5eead4', '#f0f9ff', 'rgba(17, 94, 89, 0.46)', 'rgba(4, 18, 22, 0.91)',
  ),
  lowHandDefuse: spec(
    'lowHandDefuse', 'cat3PhoenixWings', 'phoenixSolar', 'beastSummon', 'lowAngleLeap', 'roar', 2.3,
    '🐦‍🔥 TÀN THỦ · PHƯỢNG HOÀNG NIẾT BÀN', 'NIẾT BÀN +4!',
    0xf97316, 0xfef08a, '#fb923c', '#fef08a', 'rgba(154, 52, 18, 0.52)', 'rgba(24, 6, 2, 0.94)',
  ),

  // === HỆ MÔI TRƯỜNG — TRẬN PHÁP (8) ===
  envBottomDraw: spec(
    'envBottomDraw', 'drawBottomAbyssCard', 'dragonTempest', 'royalStand', 'topDownOrbit', 'wind', 2.1,
    '🌊 TRẬN PHÁP · HẢI ĐỂ HUYỀN CẢNH', 'TRẬN: RÚT ĐÁY!',
    0x0ea5e9, 0x2dd4bf, '#38bdf8', '#5eead4', 'rgba(12, 74, 110, 0.52)', 'rgba(2, 10, 24, 0.94)',
  ),
  envOpenTop: spec(
    'envOpenTop', 'shareFutureBridge', 'mysticEye', 'divineEye', 'topDownOrbit', 'mystic', 2.1,
    '🪞 TRẬN PHÁP · QUAN TINH ĐÀI', 'TRẬN: LẬT ĐỈNH!',
    0xa855f7, 0xfacc15, '#c084fc', '#fde047', 'rgba(88, 28, 135, 0.5)', 'rgba(10, 4, 24, 0.93)',
  ),
  envSilentValley: spec(
    'envSilentValley', 'streakingCicadaShell', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'mystic', 2.1,
    '🧘 TRẬN PHÁP · TĨNH TÂM CỐC', '1 CHIÊU / LƯỢT!',
    0x10b981, 0xa7f3d0, '#34d399', '#a7f3d0', 'rgba(6, 78, 59, 0.5)', 'rgba(3, 18, 12, 0.93)',
  ),
  envFrozenSanctum: spec(
    'envFrozenSanctum', 'cat5TortoiseShell', 'tigerGale', 'royalStand', 'topDownOrbit', 'barrier', 2.1,
    '❄️ TRẬN PHÁP · HÀN BĂNG TUYỆT ĐỊA', 'CẤM CƯỚP BÀI!',
    0x38bdf8, 0xe0f2fe, '#7dd3fc', '#f0f9ff', 'rgba(14, 116, 144, 0.52)', 'rgba(4, 14, 28, 0.94)',
  ),
  envHandLimit: spec(
    'envHandLimit', 'towerGoldenBell', 'tortoiseQuake', 'royalStand', 'cauldronFocus', 'barrier', 2.1,
    '⚖️ TRẬN PHÁP · CỬU TRỌNG THIÊN ÁP', 'TỐI ĐA 5 LÁ!',
    0xf59e0b, 0xef4444, '#fbbf24', '#f87171', 'rgba(120, 53, 15, 0.5)', 'rgba(20, 8, 3, 0.93)',
  ),
  envShuffleOnDraw: spec(
    'envShuffleOnDraw', 'shuffleBaguaWheel', 'timeWarp', 'royalStand', 'topDownOrbit', 'wind', 2.1,
    '🌀 TRẬN PHÁP · VÔ TẬN MÊ TRẬN', 'RÚT LÀ XÁO!',
    0x8b5cf6, 0x38bdf8, '#a78bfa', '#7dd3fc', 'rgba(67, 56, 202, 0.5)', 'rgba(8, 6, 28, 0.93)',
  ),
  envDiscardTax: spec(
    'envDiscardTax', 'personalThreeBeats', 'crimsonChain', 'tripleStrike', 'cauldronFocus', 'roar', 2.1,
    '🩸 TRẬN PHÁP · HUYẾT LỆ ĐOẠN NHAI', 'THUẾ 1 LÁ!',
    0xe11d48, 0xf97316, '#fb7185', '#fb923c', 'rgba(136, 19, 55, 0.52)', 'rgba(22, 4, 8, 0.94)',
  ),
  envTripleDraw: spec(
    'envTripleDraw', 'attackLightningSword', 'lightningStorm', 'lowLeap', 'lowAngleLeap', 'thunder', 2.25,
    '⚡ TRẬN PHÁP · VẠN KIẾP LÔI TRÌ', 'RÚT 3 LÁ / LƯỢT!',
    0xfacc15, 0x38bdf8, '#fde047', '#67e8f9', 'rgba(113, 63, 18, 0.5)', 'rgba(8, 12, 26, 0.94)',
  ),
  envEndlessDungeon: spec(
    'envEndlessDungeon', 'markCrimsonSeal', 'crimsonChain', 'royalStand', 'topDownOrbit', 'barrier', 2.2,
    '⛓️ TRẬN PHÁP · U MINH THÂM NGỤC', 'NGỤC TỐI VÔ TẬN!',
    0xf59e0b, 0xef4444, '#fbbf24', '#f87171', 'rgba(120, 53, 15, 0.54)', 'rgba(14, 5, 5, 0.95)',
  ),
  trapSwapPoorest: spec(
    'trapSwapPoorest', 'markCrimsonSeal', 'crimsonChain', 'stealthDive', 'dramaticTilt', 'blade', 1.9,
    '⚖️ BẪY RÚT · HUYẾT TRÌ HOÁN MỆNH', 'HOÁN MỆNH!',
    0xe11d48, 0xfbbf24, '#fb7185', '#fde047', 'rgba(136, 19, 55, 0.5)', 'rgba(20, 4, 8, 0.92)',
  ),
  trapMutualWipe: spec(
    'trapMutualWipe', 'explodingCauldron', 'meteorInferno', 'cauldronBlast', 'cauldronFocus', 'explosion', 2.0,
    '💀 BẪY RÚT · ĐỒNG QUY VU TẬN', 'ĐỒNG QUY VU TẬN!',
    0xef4444, 0xf97316, '#f87171', '#fb923c', 'rgba(127, 29, 29, 0.54)', 'rgba(18, 4, 4, 0.94)',
  ),
  massRevive: spec(
    'massRevive', 'zombieSoulLantern', 'phoenixSolar', 'spiritRise', 'topDownOrbit', 'mystic', 2.25,
    '✨ TUYỆT KỸ · VẠN LINH TÁI THẾ', 'TÁI THẾ TOÀN BÀN!',
    0x22c55e, 0xfef08a, '#4ade80', '#fef08a', 'rgba(20, 83, 45, 0.52)', 'rgba(4, 18, 10, 0.94)',
  ),
  randomAttack: spec(
    'randomAttack', 'attackLightningSword', 'tigerGale', 'lowLeap', 'lowAngleLeap', 'blade', 1.85,
    '🏹 TUYỆT KỸ · BẮN CHỈ THIÊN', '+2 NGẪU NHIÊN!',
    0xf97316, 0xfde047, '#fb923c', '#fef08a', 'rgba(124, 45, 18, 0.48)', 'rgba(20, 8, 4, 0.92)',
  ),
  birthdayGift: spec(
    'birthdayGift', 'potluckLanternRing', 'sakuraWind', 'royalStand', 'centerClose', 'mystic', 1.9,
    '🎁 TUYỆT KỸ · HỒNG BAO MỪNG THỌ', 'LẬT ĐỈNH THU QUÀ!',
    0xfbbf24, 0xf472b6, '#fde047', '#f472b6', 'rgba(133, 77, 14, 0.48)', 'rgba(20, 8, 12, 0.92)',
  ),
  rpsAllIn: spec(
    'rpsAllIn', 'personalThreeBeats', 'crimsonChain', 'sniperDash', 'dramaticTilt', 'roar', 2.1,
    '✊ ĐẤU TRƯỜNG · THỜI KHẮC SINH TỬ', 'KÉO BÚA BAO!',
    0xf43f5e, 0xfacc15, '#fb7185', '#fde047', 'rgba(136, 19, 55, 0.5)', 'rgba(20, 4, 10, 0.93)',
  ),
  ritualSupremeOrder: spec(
    'ritualSupremeOrder', 'towerGoldenBell', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'barrier', 2.2,
    '👑 NGHI THỨC · CHÍ TÔN LỆNH', 'ẤN CHÍ TÔN 5 LƯỢT!',
    0xf59e0b, 0xfef08a, '#fbbf24', '#fef08a', 'rgba(146, 64, 14, 0.52)', 'rgba(20, 10, 2, 0.94)',
  ),
  ritualEqualizeCurse: spec(
    'ritualEqualizeCurse', 'garbageSwordFunnel', 'crimsonChain', 'royalStand', 'topDownOrbit', 'roar', 2.05,
    '⚖️ NGHI THỨC · CHUYỂN HỌA VI PHÚC', 'CÂN BẰNG TAY BÀI!',
    0xe11d48, 0xf59e0b, '#fb7185', '#fbbf24', 'rgba(136, 19, 55, 0.5)', 'rgba(20, 4, 10, 0.93)',
  ),
  ritualForbiddenSeal: spec(
    'ritualForbiddenSeal', 'nopeYinYangShield', 'lightningStorm', 'deflectGuard', 'centerClose', 'barrier', 2.2,
    '🚫 NGHI THỨC · THÁI THƯỢNG VONG TÌNH', 'XÓA SỔ VĨNH VIỄN!',
    0xef4444, 0xfde047, '#f87171', '#fef08a', 'rgba(127, 29, 29, 0.52)', 'rgba(16, 4, 6, 0.95)',
  ),
  ritualTribute: spec(
    'ritualTribute', 'futureThreeCards', 'mysticEye', 'divineEye', 'topDownOrbit', 'mystic', 2.1,
    '🏛️ NGHI THỨC · VẠN BANG TRIỀU CỐNG', 'TRIỀU CỐNG!',
    0xeab308, 0xc084fc, '#facc15', '#d8b4fe', 'rgba(113, 63, 18, 0.5)', 'rgba(16, 6, 22, 0.93)',
  ),
  ritualSoulPurge: spec(
    'ritualSoulPurge', 'graveRobberTombPillars', 'soulNecro', 'spiritRise', 'cauldronFocus', 'necro', 2.1,
    '👻 NGHI THỨC · THANH TẨY LINH HỒN', 'THU HỒN BÀI!',
    0xa855f7, 0x38bdf8, '#c084fc', '#7dd3fc', 'rgba(88, 28, 135, 0.5)', 'rgba(12, 4, 24, 0.93)',
  ),
  ritualUndeadShield: spec(
    'ritualUndeadShield', 'zombieSoulLantern', 'soulNecro', 'spiritRise', 'dramaticTilt', 'necro', 2.2,
    '⚰️ NGHI THỨC · KHẾ ƯỚC TỬ SĨ', 'TỬ SĨ THẾ MẠNG!',
    0x84cc16, 0xa855f7, '#a3e635', '#c084fc', 'rgba(54, 83, 20, 0.5)', 'rgba(12, 8, 20, 0.94)',
  ),
  ritualDecay: spec(
    'ritualDecay', 'targetedSniperLance', 'crimsonChain', 'tripleStrike', 'lowAngleLeap', 'blade', 2.1,
    '🩸 NGHI THỨC · HUYẾT TẾ SUY VONG', 'SUY VONG +X LƯỢT!',
    0xbe123c, 0xf97316, '#fb7185', '#fb923c', 'rgba(136, 19, 55, 0.52)', 'rgba(20, 4, 8, 0.94)',
  ),
  ritualAscension: spec(
    'ritualAscension', 'cat3PhoenixWings', 'phoenixSolar', 'beastSummon', 'lowAngleLeap', 'roar', 2.25,
    '🐦‍🔥 NGHI THỨC · VŨ HÓA THĂNG HOA', 'THĂNG HOA GỠ BOM!',
    0xf97316, 0xfef08a, '#fb923c', '#fef08a', 'rgba(154, 52, 18, 0.52)', 'rgba(24, 6, 2, 0.94)',
  ),
  ritualSoulLink: spec(
    'ritualSoulLink', 'markCrimsonSeal', 'crimsonChain', 'royalStand', 'topDownOrbit', 'necro', 2.15,
    '⛓️ NGHI THỨC · LIÊN KẾT TÂM LINH', 'TRÓI HỒN 3 VÒNG!',
    0x8b5cf6, 0xef4444, '#a78bfa', '#f87171', 'rgba(76, 29, 149, 0.5)', 'rgba(16, 4, 20, 0.94)',
  ),
  ritualUltimate: spec(
    'ritualUltimate', 'seeFuture5Pentagram', 'taiChiBarrier', 'royalStand', 'centerClose', 'mystic', 2.25,
    '🌟 NGHI THỨC · VẠN PHÁP QUY TÔNG', 'THU HỒI NGHI THỨC!',
    0xfacc15, 0xf97316, '#fde047', '#fb923c', 'rgba(133, 77, 14, 0.52)', 'rgba(20, 8, 2, 0.94)',
  ),
  gambleBronzeAllIn: spec(
    'gambleBronzeAllIn', 'shuffleBaguaWheel', 'timeWarp', 'royalStand', 'cauldronFocus', 'roar', 2.0,
    '🥉 HỆ ĐỎ ĐEN · HÀO ĐỔ THANH ĐỒNG', '4–6 NHÂN ĐÔI!',
    0xd97706, 0xfde047, '#f59e0b', '#fef08a', 'rgba(120, 53, 15, 0.5)', 'rgba(20, 10, 4, 0.93)',
  ),
  gambleSilverAllIn: spec(
    'gambleSilverAllIn', 'towerGoldenBell', 'timeWarp', 'royalStand', 'cauldronFocus', 'roar', 2.15,
    '🥈 HỆ ĐỎ ĐEN · HÀO ĐỔ BẠCH NGÂN', '5–6 GỠ BOM + x2!',
    0x94a3b8, 0xfef08a, '#cbd5e1', '#fef08a', 'rgba(51, 65, 85, 0.52)', 'rgba(10, 14, 22, 0.94)',
  ),
  gambleMagicDice: spec(
    'gambleMagicDice', 'futureThreeCards', 'mysticEye', 'divineEye', 'centerClose', 'mystic', 1.95,
    '☯️ HỆ ĐỎ ĐEN · ÂM DƯƠNG ĐỊNH MỆNH', 'TÀI HAY XỈU!',
    0x06b6d4, 0xfbbf24, '#22d3ee', '#fde047', 'rgba(21, 94, 117, 0.5)', 'rgba(4, 14, 22, 0.93)',
  ),
  gambleDefuseCoin: spec(
    'gambleDefuseCoin', 'defuseScroll', 'taiChiBarrier', 'lotusMeditate', 'centerClose', 'mystic', 2.2,
    '🪙 HỆ ĐỎ ĐEN · ĐỔ MỆNH PHỤC SINH', 'ĐỒNG XU 50/50!',
    0xfbbf24, 0x22c55e, '#fde047', '#4ade80', 'rgba(133, 77, 14, 0.52)', 'rgba(16, 12, 4, 0.94)',
  ),
  gambleDiceDuel: spec(
    'gambleDiceDuel', 'attackLightningSword', 'tigerGale', 'sniperDash', 'dramaticTilt', 'roar', 2.05,
    '🎲 HỆ ĐỎ ĐEN · LONG TRANH HỔ ĐẤU', 'SO XÚC XẮC!',
    0xf59e0b, 0xef4444, '#fbbf24', '#f87171', 'rgba(120, 53, 15, 0.5)', 'rgba(20, 6, 4, 0.93)',
  ),
};

export function getCutsceneSpec(cardType: CardType): FullScreenCutsceneSpec {
  return CUTSCENE_SPECS[cardType];
}

export interface LiveCutsceneTrigger {
  id: number;
  cardType: CardType;
  actorName: string;
  targetName?: string;
  stampText?: string;
}

function findPlayerName(game: PlayerView, id?: string): string | undefined {
  if (!id) return undefined;
  return game.players.find((p) => p.id === id)?.name;
}

/** Resolve which card's full-screen cutscene should fire from a live state transition. */
export function resolveLiveCutsceneTrigger(
  prev: PlayerView | null,
  game: PlayerView,
  lastHandledEventId: number,
  nextSeq: number,
): LiveCutsceneTrigger | null {
  const ev = game.lastEvent;
  const topDiscard = game.discard.length > 0 ? game.discard[game.discard.length - 1] : undefined;

  if (ev && ev.id !== lastHandledEventId) {
    if (ev.kind === 'explode') {
      const cardType: CardType =
        ev.cause === 'imploding'
          ? 'imploding'
          : ev.cause === 'barking'
            ? 'barking'
            : ev.cause === 'megaBomb'
              ? 'megaBomb'
              : 'exploding';
      const victimName = findPlayerName(game, ev.victimId) ?? 'Người chơi';
      return {
        id: ev.id,
        cardType,
        actorName: victimName,
        stampText: CUTSCENE_SPECS[cardType].stampText,
      };
    }

    if (ev.kind === 'steal') {
      const actorName = findPlayerName(game, ev.toId) ?? 'Người chơi';
      const targetName = findPlayerName(game, ev.fromId) ?? 'Đối thủ';
      let cardType: CardType;
      if (ev.source === 'favor') {
        cardType = 'favor';
      } else if (ev.source === 'illTakeThat') {
        cardType = 'illTakeThat';
      } else if (ev.source === 'tower') {
        cardType = 'towerOfPower';
      } else if (ev.source === 'ritualTribute') {
        cardType = 'ritualTribute';
      } else if (
        topDiscard?.type === 'cat1' ||
        topDiscard?.type === 'cat2' ||
        topDiscard?.type === 'cat3' ||
        topDiscard?.type === 'cat4' ||
        topDiscard?.type === 'cat5' ||
        topDiscard?.type === 'feral' ||
        topDiscard?.type === 'clone'
      ) {
        cardType = topDiscard.type;
      } else {
        cardType = 'cat1';
      }
      return {
        id: ev.id,
        cardType,
        actorName,
        targetName,
        stampText: CUTSCENE_SPECS[cardType].stampText,
      };
    }

    if (ev.kind === 'effect') {
      const actorName = findPlayerName(game, ev.actorId) ?? 'Người chơi';
      const targetName = findPlayerName(game, ev.targetIds?.[0]);
      let cardType: CardType | null = ev.cardType ?? null;

      if (!cardType) {
        if (topDiscard?.type === 'clone' && ev.effect !== 'defuse' && ev.effect !== 'revive') {
          cardType = 'clone';
        } else {
          switch (ev.effect) {
            case 'future':
              cardType = topDiscard?.type === 'seeFuture5' ? 'seeFuture5' : 'future';
              break;
            case 'alterFuture':
              cardType =
                topDiscard?.type === 'alterFuture5' || topDiscard?.type === 'shareFuture'
                  ? topDiscard.type
                  : 'alterFuture';
              break;
            case 'garbage':
              cardType =
                ev.label === 'Trộm Mộ' || topDiscard?.type === 'graveRobber'
                  ? 'graveRobber'
                  : 'garbageCollection';
              break;
            case 'five':
              cardType = topDiscard?.type ?? 'cat1';
              break;
            case 'revive':
              cardType = 'zombieKitten';
              break;
            case 'feedDead':
              cardType = 'feedTheDead';
              break;
            case 'barkingArm':
            case 'barkingHit':
              cardType = 'barking';
              break;
            case 'nope':
            case 'nopeBlocked':
              cardType = 'nope';
              break;
            case 'attack':
            case 'targetedAttack':
            case 'attackDead':
            case 'personalAttack':
            case 'skip':
            case 'superSkip':
            case 'reverse':
            case 'shuffle':
            case 'swapTopBottom':
            case 'catomicBomb':
            case 'curseCatButt':
            case 'mark':
            case 'illTakeThat':
            case 'towerOfPower':
            case 'potluck':
            case 'bury':
            case 'digDeeper':
            case 'drawBottom':
            case 'defuse':
            case 'clairvoyance':
              cardType = ev.effect;
              break;
          }
        }
      }

      if (cardType) {
        return {
          id: ev.id,
          cardType,
          actorName,
          targetName,
          stampText: ev.label
            ? `${ev.label.toUpperCase()}!`
            : CUTSCENE_SPECS[cardType].stampText,
        };
      }
    }
  }

  // Fallback triggers for cards without immediate lastEvent emissions
  if (prev && game.phase.kind === 'placeImploding' && prev.phase.kind !== 'placeImploding') {
    const actorName = findPlayerName(game, game.phase.playerId) ?? 'Người chơi';
    return {
      id: -nextSeq,
      cardType: 'imploding',
      actorName,
      stampText: CUTSCENE_SPECS.imploding.stampText,
    };
  }

  if (prev && game.hand.some((c) => c.type === 'streaking')) {
    const prevBombs = prev.hand.filter((c) => c.type === 'exploding').length;
    const currBombs = game.hand.filter((c) => c.type === 'exploding').length;
    if (currBombs > prevBombs) {
      const actorName = findPlayerName(game, game.myId) ?? 'Đại Hiệp';
      return {
        id: -nextSeq,
        cardType: 'streaking',
        actorName,
        stampText: CUTSCENE_SPECS.streaking.stampText,
      };
    }
  }

  return null;
}

/** Deterministically generate a jagged 2D lightning polyline preserving exact endpoints. */
export function generateLightningPolyline(
  start: readonly [number, number],
  end: readonly [number, number],
  segments: number,
  jitter: number,
  seed: number,
): Array<[number, number]> {
  const count = Math.max(1, Math.floor(segments));
  const points: Array<[number, number]> = [[start[0], start[1]]];
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  let state = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0;
  const nextSigned = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };

  for (let i = 1; i < count; i++) {
    const t = i / count;
    const envelope = Math.sin(t * Math.PI);
    const offset = nextSigned() * jitter * envelope;
    points.push([
      start[0] + dx * t + nx * offset,
      start[1] + dy * t + ny * offset,
    ]);
  }

  points.push([end[0], end[1]]);
  return points;
}
