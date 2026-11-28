import { CARD_NAMES } from '../../shared/cards.ts';
import type { CardType } from '../../shared/types.ts';

export type AnimPresetId =
  | 'default'
  | 'fuse'
  | 'hotPotato'
  | 'fateSwap'
  | 'deathBet'
  | 'mirrorReflect'
  | 'hourglass'
  | 'cutWire'
  | 'lastStand'
  | 'doubleKitten'
  | 'dudBomb'
  | 'explode'
  | 'defuse'
  | 'attack'
  | 'nope'
  | 'nopeBrawl'
  | 'shuffle'
  | 'future'
  | 'steal'
  | 'skip'
  | 'revive'
  | 'vortex'
  | 'tower'
  | 'mark'
  | 'curse'
  | 'bury'
  | 'draw'
  | 'victory'
  | 'ghostClaw'
  | 'selfPunch'
  | 'cloneMirror'
  | 'graveCrack'
  | 'cicadaShell'
  | 'lotusSword'
  | 'azureDragon'
  | 'crimsonPhoenix'
  | 'whiteTiger'
  | 'blackTortoise'
  | 'formless';

export type ArenaSfxKind =
  | 'none'
  | 'boom'
  | 'put'
  | 'sizzle'
  | 'meow'
  | 'slap'
  | 'clang'
  | 'powerup'
  | 'tick'
  | 'nope'
  | 'zither'
  | 'flute'
  | 'swordRing'
  | 'gong'
  | 'warDrum'
  | 'diceRoll'
  | 'coinFlip'
  | 'glassShatter'
  | 'iceFreeze'
  | 'trapSnap'
  | 'cardRiffle'
  | 'ritualChime';

export type SkillCameraShot =
  | 'orbit'
  | 'actor'
  | 'target'
  | 'cauldron'
  | 'duel'
  | 'wide';

export type TargetReactionKind =
  | 'none'
  | 'knockback'
  | 'seal'
  | 'blind'
  | 'absorb'
  | 'explode'
  | 'meditate'
  | 'revive';

export interface SkillSpec {
  type: CardType | string;
  /** Always read from CARD_NAMES for official cards — never hardcoded. */
  tenChieu: string;
  kieu: AnimPresetId;
  thoiLuong: number;
  hieuUng: string;
  amThanh: ArenaSfxKind;
  cameraShot: SkillCameraShot;
  phanUngMucTieu: TargetReactionKind;
  color: number;
  stampText?: string;
  zoom?: boolean;
  slowMo?: boolean;
}

function defSkill(
  type: CardType,
  kieu: AnimPresetId,
  thoiLuong: number,
  color: number,
  hieuUng: string,
  amThanh: ArenaSfxKind,
  cameraShot: SkillCameraShot,
  phanUngMucTieu: TargetReactionKind,
  extra: { stampText?: string; zoom?: boolean; slowMo?: boolean } = {},
): SkillSpec {
  return {
    type,
    tenChieu: CARD_NAMES[type],
    kieu,
    thoiLuong,
    hieuUng,
    amThanh,
    cameraShot,
    phanUngMucTieu,
    color,
    ...extra,
  };
}

/**
 * 1-line-per-card declarative Wuxia Skill Registry for all 42 CardTypes.
 * Names come strictly from CARD_NAMES in shared/cards.ts.
 */
export const SKILLS_BY_TYPE: Record<CardType, SkillSpec> = {
  // === BẢN GỐC (13) ===
  exploding: defSkill('exploding', 'explode', 2400, 0xef4444, 'Đan lô bật nắp nổ lửa đỏ, mèo bay qua mái đình hóa du hồn', 'gong', 'cauldron', 'explode', { stampText: 'TẨU HỎA!', zoom: true, slowMo: true }),
  defuse: defSkill('defuse', 'defuse', 2000, 0x22c55e, 'Cuộn kinh vàng mở ra, mèo ngồi thiền điểm huyệt trấn đan độc', 'zither', 'actor', 'meditate', { stampText: 'HÓA GIẢI!', zoom: true, slowMo: true }),
  attack: defSkill('attack', 'attack', 1450, 0xf97316, 'Phi thân chém vệt trăng lưỡi liềm sang đối thủ kế tiếp', 'swordRing', 'duel', 'knockback', { stampText: '+2 LƯỢT!' }),
  skip: defSkill('skip', 'skip', 1100, 0x38bdf8, 'Lướt khinh công trên lá phong để lại ảo ảnh mờ', 'flute', 'actor', 'none', { stampText: 'THOÁT LƯỢT!' }),
  favor: defSkill('favor', 'steal', 1350, 0xe879f9, 'Xoáy khí hút 1 lá bài từ tay mục tiêu bay về tay mình', 'zither', 'duel', 'absorb', { stampText: 'ĐOẠT BÀI!' }),
  shuffle: defSkill('shuffle', 'shuffle', 1250, 0xa78bfa, 'Đồ hình Bát Quái xoay trên đan lô đảo loạn toàn bộ bài', 'warDrum', 'cauldron', 'none', { stampText: 'LOẠN TRẬN!' }),
  future: defSkill('future', 'future', 1200, 0x818cf8, 'Thiên nhãn mở trên trán, 3 lá trên đỉnh đan lô bay lên', 'flute', 'cauldron', 'none', { stampText: 'THẤU THỊ x3' }),
  nope: defSkill('nope', 'nope', 1200, 0xeab308, 'Vòng Âm Dương dựng lên đánh bật chiêu thức vừa xuất', 'clang', 'wide', 'knockback', { stampText: 'KHÔNG!' }),

  // === IMPLODING KITTENS (5) ===
  imploding: defSkill('imploding', 'doubleKitten', 2200, 0xc084fc, 'Hắc hỏa bùng lên từ đan lô, đốt cháy chân kinh không thể đỡ', 'gong', 'cauldron', 'explode', { stampText: 'HẮC HỎA!', zoom: true, slowMo: true }),
  reverse: defSkill('reverse', 'mirrorReflect', 1300, 0x2dd4bf, 'Vòng Âm Dương dưới sàn đảo chiều quay, lá phong bay ngược', 'zither', 'wide', 'none', { stampText: 'ĐẢO CHIỀU!' }),
  drawBottom: defSkill('drawBottom', 'bury', 1150, 0x94a3b8, 'Thò tay xuống đáy đan lô vớt lá bài như mò trăng đáy nước', 'flute', 'cauldron', 'none', { stampText: 'RÚT ĐÁY!' }),
  targetedAttack: defSkill('targetedAttack', 'attack', 1500, 0xf43f5e, 'Một kiếm xuyên không lao thẳng tới đúng đối thủ chỉ định', 'swordRing', 'target', 'knockback', { stampText: '+2 LƯỢT!', zoom: true }),
  alterFuture: defSkill('alterFuture', 'fateSwap', 1350, 0x6366f1, '3 lá đỉnh đan lô xoay vòng theo vòng khí đảo chiều thiên cơ', 'zither', 'cauldron', 'none', { stampText: 'ĐẢO THIÊN CƠ' }),

  // === STREAKING KITTENS (9) ===
  streaking: defSkill('streaking', 'cicadaShell', 1350, 0xfacc15, 'Kim thiền vàng tạo lớp vỏ hộ thể giấu kín đan độc', 'flute', 'actor', 'none', { stampText: 'THOÁT XÁC!' }),
  superSkip: defSkill('superSkip', 'lastStand', 1450, 0x0ea5e9, 'Thân hình hóa tia chớp xanh xóa sạch toàn bộ lượt chờ', 'swordRing', 'actor', 'none', { stampText: 'XÓA MỌI LƯỢT!', zoom: true }),
  seeFuture5: defSkill('seeFuture5', 'future', 1300, 0xa5b4fc, 'Năm đóa linh nhãn khai mở soi thấu 5 lá trên đỉnh đan lô', 'flute', 'cauldron', 'none', { stampText: 'THẤU THỊ x5' }),
  alterFuture5: defSkill('alterFuture5', 'fateSwap', 1450, 0x818cf8, 'Trận đồ Kỳ Môn xoay chuyển sắp đặt lại 5 lá đầu đan lô', 'zither', 'cauldron', 'none', { stampText: 'ĐỘN GIÁP x5' }),
  swapTopBottom: defSkill('swapTopBottom', 'fateSwap', 1300, 0x38bdf8, 'Hai lá đỉnh và đáy đan lô bay lên hoán vị như hoa chuyển cành', 'flute', 'cauldron', 'none', { stampText: 'ĐỔI ĐỈNH ĐÁY!' }),
  catomicBomb: defSkill('catomicBomb', 'fuse', 1750, 0xef4444, 'Thiên lôi giáng xuống đan lô đẩy toàn bộ đan độc lên đỉnh', 'gong', 'cauldron', 'none', { stampText: 'THIÊN LÔI!', zoom: true }),
  curseCatButt: defSkill('curseCatButt', 'curse', 1350, 0xd946ef, 'Bắn chỉ lực điểm huyệt khiến đối thủ bị băng đen bịt mắt', 'slap', 'target', 'blind', { stampText: 'BẾ NHÃN!' }),
  garbageCollection: defSkill('garbageCollection', 'vortex', 1400, 0x84cc16, 'Vạn kiếm từ tay quần hùng cùng bay quy tụ về đan lô', 'swordRing', 'wide', 'none', { stampText: 'VẠN KIẾM!' }),
  mark: defSkill('mark', 'mark', 1200, 0xfbbf24, 'Phóng ấn chu sa khắc lên 1 lá trên tay đối thủ cho cả bàn thấy', 'swordRing', 'target', 'seal', { stampText: 'TRUY TUNG!' }),

  // === BARKING KITTENS (6) ===
  towerOfPower: defSkill('towerOfPower', 'tower', 1400, 0xeab308, 'Chuông đồng Kim Chung úp xuống cùng 6 lá hộ thân xoay quanh', 'gong', 'actor', 'none', { stampText: 'KIM CHUNG!', zoom: true }),
  potluck: defSkill('potluck', 'vortex', 1350, 0x14b8a6, 'Đèn lồng quanh đài sáng rực, quần hùng lần lượt góp bài lên đỉnh', 'zither', 'wide', 'none', { stampText: 'TỤ NGHĨA!' }),
  illTakeThat: defSkill('illTakeThat', 'steal', 1300, 0xec4899, 'Tơ đen cùng bàn tay ảo ảnh bám lên mục tiêu chờ giật lá rút tới', 'slap', 'target', 'seal', { stampText: 'CƯỚP LÁ RÚT!' }),
  shareFuture: defSkill('shareFuture', 'fateSwap', 1350, 0x38bdf8, 'Xếp lại 3 lá đỉnh đan lô rồi truyền âm sang đại hiệp kế tiếp', 'flute', 'duel', 'none', { stampText: 'TRUYỀN ÂM!' }),
  bury: defSkill('bury', 'bury', 1200, 0xd97706, 'Cánh hoa mai phủ kín lá bài rồi chôn sâu xuống lòng đan lô', 'flute', 'cauldron', 'none', { stampText: 'ẨN TÍCH!' }),
  personalAttack: defSkill('personalAttack', 'selfPunch', 1400, 0xfb7185, 'Tự xuất Thất Thương Quyền đấm ngực 3 nhịp kích phát nội lực', 'warDrum', 'actor', 'knockback', { stampText: '+3 LƯỢT!' }),

  // === ZOMBIE KITTENS (7) ===
  zombieKitten: defSkill('zombieKitten', 'revive', 1850, 0x84cc16, 'Linh đan xanh biếc hóa giải tẩu hỏa và triệu hồi du hồn nhập thể', 'zither', 'actor', 'revive', { stampText: 'HOÀN HỒN!', zoom: true }),
  feedTheDead: defSkill('feedTheDead', 'vortex', 1400, 0xa3e635, 'Quần hùng còn sống đồng loạt truyền nội công về phía du hồn', 'flute', 'target', 'absorb', { stampText: 'TRUYỀN CÔNG!' }),
  clone: defSkill('clone', 'cloneMirror', 1300, 0x06b6d4, 'Hóa kính nước Bắc Minh sao chép nguyên vẹn tuyệt kỹ trên giá kiếm', 'zither', 'actor', 'none', { stampText: 'PHỤC CHẾ!' }),
  digDeeper: defSkill('digDeeper', 'bury', 1200, 0x0ea5e9, 'Thám nang lấy lá đầu đan lô thẩm định hoặc đào sâu xuống lớp dưới', 'flute', 'cauldron', 'none', { stampText: 'THÁM NANG!' }),
  graveRobber: defSkill('graveRobber', 'graveCrack', 1450, 0x94a3b8, 'Bia đá quanh đài nứt mở, các du hồn nộp lại bí kíp vào đan lô', 'gong', 'wide', 'none', { stampText: 'ĐOẠT CỔ MỘ!' }),
  attackDead: defSkill('attackDead', 'ghostClaw', 1600, 0x4ade80, 'Quỷ trảo xanh lục từ lòng đất vươn lên chộp mạnh đối thủ kế tiếp', 'warDrum', 'duel', 'knockback', { stampText: 'QUỶ TRẢO!', zoom: true }),
  clairvoyance: defSkill('clairvoyance', 'future', 1250, 0xc084fc, 'Tuệ nhãn kim quang nhìn xuyên thành đan lô thấu rõ nơi giấu bom', 'flute', 'cauldron', 'none', { stampText: 'TUỆ NHÃN!' }),

  // === VÕ LÂM CUSTOM CHUNG (26) ===
  heavenlyInferno: defSkill('heavenlyInferno', 'explode', 1900, 0xf97316, 'Thiên hỏa giáng xuống thiêu rụi nửa chồng bài an toàn', 'gong', 'cauldron', 'none', { stampText: 'PHẦN THIÊN!', zoom: true }),
  megaBomb: defSkill('megaBomb', 'doubleKitten', 2350, 0xdc2626, 'Thiên kiếp ma hỏa bùng nổ càn quét toàn bộ võ đài', 'gong', 'wide', 'explode', { stampText: 'THIÊN KIẾP!', zoom: true, slowMo: true }),
  qiDispersion: defSkill('qiDispersion', 'curse', 1400, 0x84cc16, 'Độc khí xanh lục bốc lên tán loạn chân khí đánh rơi 2 lá', 'sizzle', 'actor', 'blind', { stampText: 'TÁN CÔNG!' }),
  exposedHand: defSkill('exposedHand', 'mark', 1350, 0xf59e0b, 'Thiên cơ bại lộ chiếu sáng toàn bộ tay bài suốt 2 vòng', 'flute', 'actor', 'seal', { stampText: 'LỘ TOÀN BỘ!' }),
  choiceTrap: defSkill('choiceTrap', 'fuse', 1500, 0x94a3b8, 'Mạng nhện cơ quan siết chặt ép chọn bỏ Gỡ Bom hoặc bỏ tay', 'clang', 'actor', 'seal', { stampText: 'CƠ QUAN!' }),
  discardTwoRandom: defSkill('discardTwoRandom', 'attack', 1400, 0xef4444, 'Chỉ lực bộc phá đánh rớt 2 lá trên tay mục tiêu', 'slap', 'target', 'knockback', { stampText: 'PHÁ KHÍ -2!' }),
  drawToFive: defSkill('drawToFive', 'vortex', 1300, 0x22c55e, 'Linh khí quy tụ kéo liên tiếp bài về đủ 5 lá', 'zither', 'actor', 'none', { stampText: 'ĐỦ 5 LÁ!' }),
  drawThreePutOneBottom: defSkill('drawThreePutOneBottom', 'lotusSword', 1400, 0xf472b6, 'Tam hoa tụ đỉnh rút 3 lá rồi giấu 1 xuống đáy', 'flute', 'cauldron', 'none', { stampText: 'TAM HOA!' }),
  luckyDefuse: defSkill('luckyDefuse', 'defuse', 1900, 0x10b981, 'Phúc duyên chân kinh hóa giải bom rồi truyền duyên cho người khác', 'zither', 'duel', 'meditate', { stampText: 'PHÚC DUYÊN!', zoom: true }),
  greedyTrade: defSkill('greedyTrade', 'steal', 1450, 0xeab308, 'Dục hỏa tham lang đổi 1 lấy 2 hút bài đối thủ', 'warDrum', 'duel', 'absorb', { stampText: 'ĐỔI 1 LẤY 2!' }),
  divinePower: defSkill('divinePower', 'lastStand', 1650, 0xa855f7, 'Tứ tượng thần thông bùng sáng 4 phương biến hóa khôn lường', 'gong', 'wide', 'none', { stampText: 'TỨ TƯỢNG!', zoom: true }),
  countdown: defSkill('countdown', 'hourglass', 1900, 0xf97316, 'Đồng hồ cát vô thường giáng xuống ép cả bàn bốc tới khi dính bom', 'warDrum', 'wide', 'none', { stampText: 'ĐẾM NGƯỢC!', zoom: true }),
  randomSteal: defSkill('randomSteal', 'steal', 1250, 0xec4899, 'Tiện thủ khiên dương giật nhanh 1 lá của đối thủ', 'slap', 'duel', 'absorb', { stampText: 'CƯỚP 1 LÁ!' }),
  counterNope: defSkill('counterNope', 'nopeBrawl', 1450, 0xef4444, 'Tuyệt chuyển tinh di đánh tan lá Không! không thể phản kháng', 'clang', 'wide', 'knockback', { stampText: 'PHÁ KHÔNG!' }),
  instantDraw: defSkill('instantDraw', 'skip', 1050, 0x38bdf8, 'Thân pháp tốc thủ chớp nhoáng rút ngay 1 lá bất kỳ lúc nào', 'flute', 'cauldron', 'none', { stampText: 'TỐC THỦ!' }),
  mulliganSelf: defSkill('mulliganSelf', 'shuffle', 1400, 0x2dd4bf, 'Tẩy tủy dịch cân thay sạch toàn bộ bài trên tay', 'zither', 'actor', 'none', { stampText: 'DỊCH CÂN!' }),
  reflect: defSkill('reflect', 'mirrorReflect', 1500, 0x06b6d4, 'Kính Càn Khôn dựng lên phản ngược toàn bộ chiêu về kẻ đánh', 'clang', 'duel', 'knockback', { stampText: 'PHẢN ĐÒN!', zoom: true }),
  lootCorpse: defSkill('lootCorpse', 'ghostClaw', 1400, 0xa855f7, 'Ưng trảo lướt qua tàn tro cướp 2 lá từ kẻ vừa nổ', 'slap', 'target', 'absorb', { stampText: 'ĐẢ KIẾP +2!' }),
  freeze: defSkill('freeze', 'curse', 1450, 0x38bdf8, 'Hàn băng chưởng đóng băng toàn thân khóa cứng lượt kế của địch', 'flute', 'target', 'seal', { stampText: 'ĐÓNG BĂNG!' }),
  halveRandomHand: defSkill('halveRandomHand', 'vortex', 1500, 0x818cf8, 'Lốc xoáy vô ảnh thổi bay một nửa bài của kẻ xấu số', 'warDrum', 'wide', 'knockback', { stampText: 'PHÁ NỬA TAY!' }),
  sacrificeDefuse: defSkill('sacrificeDefuse', 'defuse', 1950, 0xe11d48, 'Huyết tế hoán mệnh đốt 2 lá đổi mạng trước Mèo Nổ', 'gong', 'actor', 'meditate', { stampText: 'HUYẾT TẾ!', zoom: true }),
  mulliganAll: defSkill('mulliganAll', 'shuffle', 1800, 0x6366f1, 'Thiên địa tái tạo cuốn sạch bài cả bàn chia lại vận mệnh', 'gong', 'wide', 'none', { stampText: 'TÁI TẠO!', zoom: true }),
  buryAllDefuses: defSkill('buryAllDefuses', 'graveCrack', 1800, 0xf43f5e, 'Phế công tán kinh hút sạch Gỡ Bom cả bàn trả về đan lô', 'gong', 'wide', 'none', { stampText: 'TÁN KINH!', zoom: true }),
  inspectHand: defSkill('inspectHand', 'future', 1350, 0xc084fc, 'Tha tâm thông mở luồng sóng thấu thị toàn bộ bài đối thủ', 'flute', 'target', 'none', { stampText: 'THA TÂM!' }),
  counterSteal: defSkill('counterSteal', 'mirrorReflect', 1450, 0xf59e0b, 'Tương kế tựu kế bẫy ngược kẻ trộm giật lại 2 lá', 'clang', 'duel', 'absorb', { stampText: 'TRỘM LẠI +2!' }),
  guardedSteal: defSkill('guardedSteal', 'steal', 1500, 0xec4899, 'Minh tu sạn đạo vượt qua 2 lá giấu cướp 2 lá đối thủ', 'slap', 'duel', 'absorb', { stampText: 'SẠN ĐẠO!' }),

  // === HỆ TUYỆT CẢNH (5) ===
  noDefuseNope: defSkill('noDefuseNope', 'nope', 1550, 0xeab308, 'Bất Động Minh Vương trấn áp tuyệt đối không thể bị Không! phá', 'gong', 'wide', 'knockback', { stampText: 'MINH VƯƠNG!', zoom: true }),
  noDefuseSteal: defSkill('noDefuseSteal', 'steal', 1450, 0xf43f5e, 'Song thủ đoạt hồn chụp liền 2 lá trên tay địch', 'slap', 'duel', 'absorb', { stampText: 'ĐOẠT HỒN +2!' }),
  noDefuseAttack: defSkill('noDefuseAttack', 'azureDragon', 1550, 0xf97316, 'Nghịch lân tụ lực hóa rồng rút liên hoàn 1 tới 5 lá', 'warDrum', 'actor', 'none', { stampText: 'NGHỊCH LÂN!' }),
  noDefuseFuture: defSkill('noDefuseFuture', 'future', 1450, 0x6366f1, 'Phá vọng thiên nhãn soi 5 lá đầu và đốt bỏ tùy ý', 'flute', 'cauldron', 'none', { stampText: 'PHÁ VỌNG!' }),
  noDefuseRescue: defSkill('noDefuseRescue', 'revive', 1800, 0x22c55e, 'Cứu viện giang hồ triệu gọi Gỡ Bom từ đồng đạo giữa sinh tử', 'zither', 'duel', 'meditate', { stampText: 'CỨU VIỆN!', zoom: true }),

  // === HỆ TÀN THỦ (5) ===
  lowHandNope: defSkill('lowHandNope', 'lastStand', 1850, 0xc084fc, 'Diệt thế đẩu chuyển chặn đứng mọi thứ kể cả Bom lẫn Gỡ Bom', 'gong', 'wide', 'knockback', { stampText: 'NOPE++!', zoom: true }),
  lowHandAttack: defSkill('lowHandAttack', 'vortex', 1700, 0x38bdf8, 'Hấp khí quy nhất hút bài lên bằng người nhiều bài nhất mà miễn bom', 'warDrum', 'actor', 'none', { stampText: 'QUY NHẤT!', zoom: true }),
  lowHandFuture: defSkill('lowHandFuture', 'future', 1500, 0x818cf8, 'Thiên cơ độc chiếu lộ rõ từng vị trí bom trong đan lô', 'flute', 'cauldron', 'none', { stampText: 'ĐỘC CHIẾU!' }),
  lowHandSkip: defSkill('lowHandSkip', 'skip', 1450, 0x2dd4bf, 'Đạp tuyết vô ngân xả sạch tay bài lướt qua hàng loạt lượt', 'flute', 'actor', 'none', { stampText: 'VÔ NGÂN!' }),
  lowHandDefuse: defSkill('lowHandDefuse', 'crimsonPhoenix', 2000, 0xf97316, 'Phượng hoàng niết bàn hóa giải bom rồi rút 4 lá an toàn', 'gong', 'actor', 'revive', { stampText: 'NIẾT BÀN!', zoom: true }),

  // === HỆ MÔI TRƯỜNG — TRẬN PHÁP (8) ===
  envBottomDraw: defSkill('envBottomDraw', 'bury', 1700, 0x0ea5e9, 'Hải Để Huyền Cảnh mở trận: toàn bàn rút từ đáy chồng bài', 'flute', 'wide', 'none', { stampText: 'TRẬN: RÚT ĐÁY!', zoom: true }),
  envOpenTop: defSkill('envOpenTop', 'future', 1700, 0xa855f7, 'Quan Tinh Đài: lá đỉnh chồng rút luôn lật ngửa', 'zither', 'wide', 'none', { stampText: 'TRẬN: LẬT ĐỈNH!', zoom: true }),
  envSilentValley: defSkill('envSilentValley', 'defuse', 1700, 0x10b981, 'Tĩnh Tâm Cốc: mỗi lượt chỉ đánh tối đa 1 lá hành động', 'flute', 'wide', 'none', { stampText: 'TĨNH TÂM CỐC!', zoom: true }),
  envFrozenSanctum: defSkill('envFrozenSanctum', 'curse', 1700, 0x38bdf8, 'Hàn Băng Tuyệt Địa: đóng băng cấm toàn bộ cướp và xin bài', 'clang', 'wide', 'none', { stampText: 'CẤM CƯỚP!', zoom: true }),
  envHandLimit: defSkill('envHandLimit', 'tower', 1700, 0xf59e0b, 'Cửu Trọng Thiên Áp: cuối lượt chỉ được giữ tối đa 5 lá', 'gong', 'wide', 'none', { stampText: 'TỐI ĐA 5 LÁ!', zoom: true }),
  envShuffleOnDraw: defSkill('envShuffleOnDraw', 'shuffle', 1700, 0x8b5cf6, 'Vô Tận Mê Trận: cứ bốc bài là chồng rút tự xáo', 'warDrum', 'wide', 'none', { stampText: 'RÚT LÀ XÁO!', zoom: true }),
  envDiscardTax: defSkill('envDiscardTax', 'selfPunch', 1700, 0xe11d48, 'Huyết Lệ Đoạn Nhai: đánh 1 hành động phải bỏ thêm 1 lá thuế', 'warDrum', 'wide', 'none', { stampText: 'THUẾ 1 LÁ!', zoom: true }),
  envTripleDraw: defSkill('envTripleDraw', 'attack', 1800, 0xfacc15, 'Vạn Kiếp Lôi Trì: cuối lượt rút thường phải rút tới 3 lá', 'gong', 'wide', 'none', { stampText: 'RÚT 3 LÁ!', zoom: true }),
  envEndlessDungeon: defSkill('envEndlessDungeon', 'curse', 1800, 0xf59e0b, 'U Minh Thâm Ngục: đầu mỗi lượt tung xúc xắc — 4 đến 6 khóa bài hành động', 'gong', 'wide', 'none', { stampText: 'NGỤC TỐI!', zoom: true }),

  // === BÀI MỚI & ĐẤU TRƯỜNG (6) ===
  trapSwapPoorest: defSkill('trapSwapPoorest', 'curse', 1500, 0xe11d48, 'Huyết Trì Hoán Mệnh: đổi sạch tay với người ít bài nhất bàn', 'clang', 'duel', 'knockback', { stampText: 'HOÁN MỆNH!', zoom: true }),
  trapMutualWipe: defSkill('trapMutualWipe', 'explode', 1650, 0xef4444, 'Đồng Quy Vu Tận: đốt sạch tay bạn và 1 đối thủ ngẫu nhiên', 'gong', 'duel', 'knockback', { stampText: 'VU TẬN!', zoom: true }),
  massRevive: defSkill('massRevive', 'revive', 2000, 0x22c55e, 'Vạn Linh Tái Thế: hồi sinh toàn bộ người chơi đã chết', 'zither', 'wide', 'revive', { stampText: 'TÁI THẾ!', zoom: true }),
  randomAttack: defSkill('randomAttack', 'attack', 1450, 0xf97316, 'Bắn Chỉ Thiên: công kích ngẫu nhiên 1 đối thủ +2 lượt', 'swordRing', 'duel', 'knockback', { stampText: '+2 NGẪU NHIÊN!' }),
  birthdayGift: defSkill('birthdayGift', 'steal', 1550, 0xfbbf24, 'Hồng Bao Mừng Thọ: lật lá đầu và thu mọi bản sao cùng loại trên bàn', 'zither', 'cauldron', 'absorb', { stampText: 'HỒNG BAO!' }),
  rpsAllIn: defSkill('rpsAllIn', 'attack', 1800, 0xf43f5e, 'Thời Khắc Sinh Tử: quyết đấu Kéo–Búa–Bao cược sạch tay bài', 'warDrum', 'duel', 'knockback', { stampText: 'QUYẾT ĐẤU!', zoom: true }),

  // === HỆ NGHI THỨC (10) ===
  ritualSupremeOrder: defSkill('ritualSupremeOrder', 'defuse', 1900, 0xf59e0b, 'Chí Tôn Lệnh: nhận ấn miễn tử 5 lượt trước mọi Mèo Nổ', 'gong', 'actor', 'meditate', { stampText: 'CHÍ TÔN 5 LƯỢT!', zoom: true }),
  ritualEqualizeCurse: defSkill('ritualEqualizeCurse', 'curse', 1750, 0xe11d48, 'Chuyển Họa Vi Phúc: ép cả bàn hủy bài ngang bằng tay mình', 'warDrum', 'wide', 'knockback', { stampText: 'CÂN BẰNG!', zoom: true }),
  ritualForbiddenSeal: defSkill('ritualForbiddenSeal', 'nope', 1850, 0xef4444, 'Thái Thượng Vong Tình: xóa sổ vĩnh viễn 1 loại lá khỏi ván', 'gong', 'wide', 'knockback', { stampText: 'CẤM VĨNH VIỄN!', zoom: true }),
  ritualTribute: defSkill('ritualTribute', 'steal', 1850, 0xeab308, 'Vạn Bang Triều Cống: soi tay mọi đối thủ và chọn cống phẩm', 'zither', 'duel', 'absorb', { stampText: 'TRIỀU CỐNG!', zoom: true }),
  ritualSoulPurge: defSkill('ritualSoulPurge', 'steal', 1750, 0xa855f7, 'Thanh Tẩy Linh Hồn: thu gom sạch bài trên tay người đã chết', 'clang', 'wide', 'absorb', { stampText: 'THANH TẨY!' }),
  ritualUndeadShield: defSkill('ritualUndeadShield', 'revive', 1950, 0x84cc16, 'Khế Ước Tử Sĩ: hồi sinh 1 người đã chết làm Tử Sĩ thế mạng', 'warDrum', 'duel', 'revive', { stampText: 'TỬ SĨ!', zoom: true }),
  ritualDecay: defSkill('ritualDecay', 'attack', 1800, 0xbe123c, 'Huyết Tế Suy Vong: dồn X lượt tấn công theo số lá hiến tế', 'swordRing', 'duel', 'knockback', { stampText: 'SUY VONG!', zoom: true }),
  ritualAscension: defSkill('ritualAscension', 'crimsonPhoenix', 2000, 0xf97316, 'Vũ Hóa Thăng Hoa: đốt tay gỡ bom rồi rút lại X lá an toàn', 'gong', 'actor', 'revive', { stampText: 'THĂNG HOA!', zoom: true }),
  ritualSoulLink: defSkill('ritualSoulLink', 'curse', 1900, 0x8b5cf6, 'Liên Kết Tâm Linh: trói sinh tử 2 người trong 3 vòng', 'clang', 'wide', 'knockback', { stampText: 'TRÓI HỒN!', zoom: true }),
  ritualUltimate: defSkill('ritualUltimate', 'vortex', 2000, 0xfacc15, 'Vạn Pháp Quy Tông: thu hồi mọi Nghi Thức từ chồng bỏ', 'gong', 'cauldron', 'meditate', { stampText: 'QUY TÔNG!', zoom: true }),
  ritualSecretArt: defSkill('ritualSecretArt', 'curse', 2000, 0xa855f7, 'Truyền Thừa Tuyệt Học: hiến X lá (≥1), trao lá này & cướp tối đa X lá từ 1 địch', 'gong', 'duel', 'knockback', { stampText: 'TUYỆT HỌC!', zoom: true }),

  // === HỆ HỬNG ĐÔNG — DAWN (7) ===
  dawnMorning: defSkill('dawnMorning', 'future', 1550, 0xfbbf24, 'Thự Quang Sơ Hiện: xem 5 lá đầu chồng rút và chọn lấy 1–3 lá tùy ý', 'flute', 'cauldron', 'none', { stampText: 'THỰ QUANG!' }),
  dawnClarity: defSkill('dawnClarity', 'steal', 1700, 0xf59e0b, 'Quang Minh Phổ Chiếu: mọi đối thủ còn sống có bài tự chọn 1 lá đưa cho bạn', 'gong', 'wide', 'absorb', { stampText: 'PHỔ CHIẾU!', zoom: true }),
  dawnSunbathe: defSkill('dawnSunbathe', 'revive', 1600, 0xfb923c, 'Triều Dương Hấp Khí: mở chồng bỏ và chọn bốc tối đa 3 lá bất kỳ về tay', 'zither', 'cauldron', 'meditate', { stampText: 'TẮM NẮNG!' }),
  dawnSolarPower: defSkill('dawnSolarPower', 'vortex', 1750, 0xfbbf24, 'Thái Dương Chân Khí: rút an toàn đủ 10 lá rồi tự chọn bỏ 2 lá', 'gong', 'cauldron', 'meditate', { stampText: 'CHÂN KHÍ!' }),
  dawnShiningLight: defSkill('dawnShiningLight', 'revive', 1750, 0xfacc15, 'Nhật Quang Dẫn Lộ: lấy 1 lá Hửng Đông từ chồng rút & 1 lá từ chồng bỏ', 'zither', 'cauldron', 'absorb', { stampText: 'DẪN LỘ!' }),
  dawnScorchedEarth: defSkill('dawnScorchedEarth', 'explode', 1750, 0xf97316, 'Liệt Nhật Phần Địa: phá môi trường hiện tại, chọn bốc 1 môi trường từ chồng bỏ', 'warDrum', 'cauldron', 'none', { stampText: 'PHẦN ĐỊA!', zoom: true }),
  dawnSolarShield: defSkill('dawnSolarShield', 'defuse', 1950, 0xf59e0b, 'Thái Dương Kim Giáp: dựng khiên miễn nhiễm nổ bom trong vòng này', 'gong', 'actor', 'meditate', { stampText: 'KIM GIÁP!', zoom: true }),

  // === HỆ CHẠNG VẠNG — DUSK (7) ===
  duskBloodMoon: defSkill('duskBloodMoon', 'explode', 1950, 0xef4444, 'Huyết Nguyệt Tàn Sát: tự hủy 2 lá; mọi địch mất ngẫu nhiên tối đa 2 lá', 'gong', 'wide', 'knockback', { stampText: 'HUYẾT NGUYỆT!', zoom: true }),
  duskMoonfall: defSkill('duskMoonfall', 'attack', 1900, 0x818cf8, 'Lạc Nguyệt Kinh Thiên: qua lượt và dồn +2 lượt lên mọi đối thủ', 'warDrum', 'wide', 'knockback', { stampText: 'TRĂNG RƠI!', zoom: true }),
  duskEclipseBlind: defSkill('duskEclipseBlind', 'curse', 1750, 0x6366f1, 'Hắc Nguyệt Mê Tung: gây mù toàn bộ người chơi khác trên bàn', 'clang', 'wide', 'knockback', { stampText: 'NGUYỆT THỰC!' }),
  duskHazyMoon: defSkill('duskHazyMoon', 'future', 1950, 0x818cf8, 'Mông Lung Tàn Nguyệt: lật 5 lá đỉnh cho cả bàn lần lượt chọn 1 lá', 'flute', 'wide', 'none', { stampText: 'TRĂNG MỜ!', zoom: true }),
  duskMoonlightGuide: defSkill('duskMoonlightGuide', 'steal', 1750, 0xa78bfa, 'Nguyệt Hoa Dẫn Lộ: 1 địch lộ toàn bộ tay và nộp mỗi người khác 1 lá', 'zither', 'duel', 'knockback', { stampText: 'DẪN LỐI!' }),
  duskWaterMoon: defSkill('duskWaterMoon', 'steal', 1750, 0x38bdf8, 'Thủy Trung Lao Nguyệt: cướp ngẫu nhiên 1 lá của mọi địch còn bài', 'zither', 'wide', 'absorb', { stampText: 'THỦY NGUYỆT!' }),
  duskLunarRecall: defSkill('duskLunarRecall', 'revive', 1650, 0x818cf8, 'Nguyệt Thực Hồi Quang: chọn bốc tối đa 3 lá Chạng Vạng từ chồng bỏ', 'zither', 'cauldron', 'meditate', { stampText: 'HỒI NGUYỆT!' }),

  // === HỆ ĐỎ ĐEN (5) ===
  gambleBronzeAllIn: defSkill('gambleBronzeAllIn', 'vortex', 1700, 0xd97706, 'Hào Đổ Thanh Đồng: tung xúc xắc 4–6 nhân đôi tay chức năng', 'warDrum', 'actor', 'none', { stampText: 'TẤT TAY ĐỒNG!' }),
  gambleSilverAllIn: defSkill('gambleSilverAllIn', 'vortex', 1850, 0x94a3b8, 'Hào Đổ Bạch Ngân: tung 5–6 nhận Gỡ Bom và gấp đôi tay bài', 'gong', 'actor', 'none', { stampText: 'TẤT TAY BẠC!', zoom: true }),
  gambleMagicDice: defSkill('gambleMagicDice', 'future', 1550, 0x06b6d4, 'Âm Dương Định Mệnh: cược Tài/Xỉu để đẩy +2 lượt', 'clang', 'duel', 'knockback', { stampText: 'TÀI HAY XỈU!' }),
  gambleDefuseCoin: defSkill('gambleDefuseCoin', 'defuse', 1900, 0xfbbf24, 'Đổ Mệnh Phục Sinh: tung đồng xu 50/50 cứu mạng trước Mèo Nổ', 'clang', 'actor', 'meditate', { stampText: '50/50!', zoom: true }),
  gambleDiceDuel: defSkill('gambleDiceDuel', 'attack', 1750, 0xf59e0b, 'Long Tranh Hổ Đấu: so xúc xắc 2 người, thắng cướp 2 lá', 'warDrum', 'duel', 'absorb', { stampText: 'SO XÚC XẮC!', zoom: true }),
};

export const DEFAULT_SKILL: SkillSpec = {
  type: 'default',
  tenChieu: 'Xuất Chiêu',
  kieu: 'default',
  thoiLuong: 850,
  hieuUng: 'Lá bài bay ra giữa võ đài, kiếm khí loé sáng',
  amThanh: 'none',
  cameraShot: 'orbit',
  phanUngMucTieu: 'none',
  color: 0xfbbf24,
  stampText: 'XUẤT CHIÊU!',
};

export function getSkillForCard(type: string): SkillSpec {
  return (SKILLS_BY_TYPE as Record<string, SkillSpec>)[type] ?? DEFAULT_SKILL;
}
