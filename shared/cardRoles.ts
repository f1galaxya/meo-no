import {
  CARD_CATALOG,
  CARD_NAMES,
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  ENVIRONMENT_TYPES,
  TRAP_CARD_TYPES,
  type CardCatalogEntry,
} from './cards.ts';
import type { CardType } from './types.ts';

export type CardRole = 'hazard' | 'defense' | 'escape' | 'attack' | 'intel' | 'steal' | 'cat';

export interface CardRoleStyle {
  role: CardRole;
  label: string;
  icon: string;
  accent: string;
  borderColor: string;
  surfaceBg: string;
  surfaceHighlight: string;
  badgeBg: string;
  badgeText: string;
  textColor: string;
  subTextColor: string;
  descBg: string;
}

export interface CardDefinition {
  id: CardType;
  name: string;
  role: CardRole;
  cornerBadge?: string;
  extension: CardCatalogEntry['expansion'];
  keyword: string;
  shortDesc: string;
  tooltipRules: string[];
}

export const CARD_ROLE_STYLES: Record<CardRole, CardRoleStyle> = {
  hazard: {
    role: 'hazard',
    label: 'NGUY HIỂM',
    icon: '💣',
    accent: '#FF5722',
    borderColor: '#FF5722',
    surfaceBg: '#1E1E24',
    surfaceHighlight: '#2D2120',
    badgeBg: '#FF5722',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FED7AA',
    descBg: 'rgba(18, 16, 20, 0.88)',
  },
  defense: {
    role: 'defense',
    label: 'CỨU / CHẶN',
    icon: '🛡️',
    accent: '#10B981',
    borderColor: '#10B981',
    surfaceBg: '#0E1F1A',
    surfaceHighlight: '#133128',
    badgeBg: '#10B981',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#D1FAE5',
    descBg: 'rgba(6, 20, 16, 0.84)',
  },
  escape: {
    role: 'escape',
    label: 'THOÁT LƯỢT',
    icon: '💨',
    accent: '#3B82F6',
    borderColor: '#3B82F6',
    surfaceBg: '#0F1B2E',
    surfaceHighlight: '#152A4A',
    badgeBg: '#3B82F6',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#DBEAFE',
    descBg: 'rgba(8, 16, 30, 0.84)',
  },
  attack: {
    role: 'attack',
    label: 'TẤN CÔNG',
    icon: '⚔️',
    accent: '#EF4444',
    borderColor: '#EF4444',
    surfaceBg: '#261114',
    surfaceHighlight: '#3B161B',
    badgeBg: '#EF4444',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FEE2E2',
    descBg: 'rgba(24, 9, 12, 0.86)',
  },
  intel: {
    role: 'intel',
    label: 'THÔNG TIN',
    icon: '👁️',
    accent: '#8B5CF6',
    borderColor: '#8B5CF6',
    surfaceBg: '#19122B',
    surfaceHighlight: '#281B45',
    badgeBg: '#8B5CF6',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#EDE9FE',
    descBg: 'rgba(16, 10, 28, 0.86)',
  },
  steal: {
    role: 'steal',
    label: 'CƯỚP / ĐỔI',
    icon: '🤏',
    accent: '#F59E0B',
    borderColor: '#F59E0B',
    surfaceBg: '#241A0B',
    surfaceHighlight: '#38270D',
    badgeBg: '#F59E0B',
    badgeText: '#1E293B',
    textColor: '#FFFFFF',
    subTextColor: '#FEF3C7',
    descBg: 'rgba(22, 16, 7, 0.86)',
  },
  cat: {
    role: 'cat',
    label: 'MÈO GHÉP',
    icon: '🐾',
    accent: '#CBD5E1',
    borderColor: '#CBD5E1',
    surfaceBg: '#F8FAFC',
    surfaceHighlight: '#FFFFFF',
    badgeBg: '#E2E8F0',
    badgeText: '#334155',
    textColor: '#334155',
    subTextColor: '#334155',
    descBg: 'rgba(226, 232, 240, 0.92)',
  },
};

export const EXTENSION_BADGES: Record<
  CardCatalogEntry['expansion'],
  { icon: string; label: string }
> = {
  base: { icon: '🐾', label: 'Cơ bản' },
  imploding: { icon: '🌑', label: 'Imploding Kittens' },
  streaking: { icon: '⚡', label: 'Streaking Kittens' },
  barking: { icon: '👑', label: 'Barking Kittens' },
  zombie: { icon: '🧟', label: 'Zombie Kittens' },
  custom: { icon: '⚔️', label: 'Võ Lâm Custom' },
};

interface CardSpecSeed {
  role: CardRole;
  cornerBadge?: string;
  keyword: string;
  shortDesc: string;
  extraRules?: string[];
}

const CARD_SPEC_SEEDS: Record<CardType, CardSpecSeed> = {
  // === HAZARD (6) ===
  exploding: {
    role: 'hazard',
    cornerBadge: '💥',
    keyword: 'Bom nổ',
    shortDesc: 'Rút trúng là nổ ngay',
    extraRules: ['Cần Gỡ Bom, Mèo Cảm Tử hoặc Mèo Xác Sống để thoát.'],
  },
  imploding: {
    role: 'hazard',
    cornerBadge: '↻2',
    keyword: 'Bom sập',
    shortDesc: 'Lần 1 lật ngửa, lần 2 nổ',
    extraRules: ['Khi đã ngửa, mọi lá Gỡ Bom đều không chặn được.'],
  },
  megaBomb: {
    role: 'hazard',
    cornerBadge: '☄️',
    keyword: 'Siêu bom',
    shortDesc: 'Cả bàn mất Gỡ Bom hoặc nổ',
    extraRules: ['Không thể dùng Không! để chặn khi bị rút từ chồng bài.'],
  },
  qiDispersion: {
    role: 'hazard',
    cornerBadge: '-2',
    keyword: 'Bẫy rút',
    shortDesc: 'Hủy ngẫu nhiên 2 lá trên tay',
    extraRules: ['Nếu có ít hơn 2 lá: hủy hết và buộc rút thêm 1 lá.'],
  },
  exposedHand: {
    role: 'hazard',
    cornerBadge: '2V',
    keyword: 'Bẫy lộ',
    shortDesc: 'Lộ toàn bộ tay bài 2 vòng',
  },
  choiceTrap: {
    role: 'hazard',
    cornerBadge: '?!',
    keyword: 'Bẫy chọn',
    shortDesc: 'Bỏ 1 Gỡ Bom hoặc hết bài thường',
  },

  // === DEFENSE (15) ===
  defuse: {
    role: 'defense',
    cornerBadge: '✓',
    keyword: 'Gỡ bom',
    shortDesc: 'Hóa giải bom và giấu lại',
    extraRules: ['Không thể dùng khi rút trúng Mèo Sập Nguồn đang ngửa.'],
  },
  nope: {
    role: 'defense',
    cornerBadge: '✕',
    keyword: 'Chặn chiêu',
    shortDesc: 'Hủy hành động vừa đánh ngoài lượt',
    extraRules: ['Có thể đánh bất kỳ lúc nào trong cửa sổ Không!; chồng chẵn lần sẽ thực hiện lại.'],
  },
  streaking: {
    role: 'defense',
    cornerBadge: '+1💣',
    keyword: 'Ôm bom',
    shortDesc: 'Giữ tối đa 1 Mèo Nổ an toàn',
    extraRules: ['Nếu bị cướp mất Mèo Cảm Tử khi đang giữ Bom, bạn phải gỡ ngay.'],
  },
  towerOfPower: {
    role: 'defense',
    cornerBadge: '🛡️6',
    keyword: 'Khiên 6 lá',
    shortDesc: 'Đỡ thay mọi lần bị cướp bài',
    extraRules: ['Kích hoạt ngay lập tức, không đi qua cửa sổ Không!.'],
  },
  zombieKitten: {
    role: 'defense',
    cornerBadge: '💚',
    keyword: 'Gỡ & cứu',
    shortDesc: 'Gỡ bom và hồi sinh 1 người',
    extraRules: ['Nếu đã có người bị loại, bắt buộc chọn 1 người để hồi sinh.'],
  },
  luckyDefuse: {
    role: 'defense',
    cornerBadge: '🍀',
    keyword: 'Gỡ & trao',
    shortDesc: 'Gỡ bom và nhét cho đối thủ',
  },
  counterNope: {
    role: 'defense',
    cornerBadge: '✕✕',
    keyword: 'Siêu chặn',
    shortDesc: 'Chặn chiêu, khóa Không! thường',
    extraRules: ['Chỉ bị phản lại bởi Từ Chối!, Tuyệt Mệnh! hoặc Tuyệt Chuyển Tinh Di khác.'],
  },
  reflect: {
    role: 'defense',
    cornerBadge: '↩️',
    keyword: 'Phản đòn',
    shortDesc: 'Dội chiêu nhắm vào bạn ngược lại',
    extraRules: ['Chỉ dùng trong cửa sổ Không! khi chính bạn là mục tiêu bị nhắm.'],
  },
  sacrificeDefuse: {
    role: 'defense',
    cornerBadge: '-2',
    keyword: 'Hy sinh gỡ',
    shortDesc: 'Bỏ thêm 2 lá để gỡ bom',
  },
  noDefuseNope: {
    role: 'defense',
    cornerBadge: '!✕',
    keyword: 'Chặn+',
    shortDesc: 'Không có Gỡ Bom · khóa Không! thường',
  },
  noDefuseRescue: {
    role: 'defense',
    cornerBadge: '!🆘',
    keyword: 'Mượn gỡ',
    shortDesc: 'Khi nổ · mượn Gỡ Bom của địch',
    extraRules: ['Nếu đối thủ được chọn không giữ Gỡ Bom nào, bạn vẫn nổ.'],
  },
  lowHandNope: {
    role: 'defense',
    cornerBadge: '<4✕',
    keyword: 'Chặn++',
    shortDesc: '<4 lá · chặn cả Bom lẫn Gỡ Bom',
    extraRules: ['Dùng được cả lúc đối thủ đang gỡ Mèo Nổ.'],
  },
  lowHandDefuse: {
    role: 'defense',
    cornerBadge: '<4+4',
    keyword: 'Gỡ +4',
    shortDesc: '<4 lá · gỡ bom và rút 4 lá',
    extraRules: ['Bom gặp trong 4 lá rút thêm sẽ tự trả ngẫu nhiên vào chồng.'],
  },
  envSilentValley: {
    role: 'defense',
    cornerBadge: '1/L',
    keyword: 'Trận pháp',
    shortDesc: 'Mỗi lượt đánh tối đa 1 lá',
  },
  envFrozenSanctum: {
    role: 'defense',
    cornerBadge: '❄️',
    keyword: 'Trận pháp',
    shortDesc: 'Cấm toàn bộ cướp và xin bài',
    extraRules: ['Khóa cả Hấp Tinh, bộ 2–3 mèo, Cướp Xác, Phản Trộm và Đánh Mù cướp.'],
  },

  // === ESCAPE (10) ===
  skip: {
    role: 'escape',
    cornerBadge: '-1',
    keyword: 'Thoát lượt',
    shortDesc: 'Kết thúc 1 lượt không rút',
  },
  reverse: {
    role: 'escape',
    cornerBadge: '⇄',
    keyword: 'Đảo chiều',
    shortDesc: 'Đổi chiều vòng và bỏ 1 lượt',
  },
  drawBottom: {
    role: 'escape',
    cornerBadge: '↓1',
    keyword: 'Thoát lượt',
    shortDesc: 'Rút 1 lá dưới đáy thay đỉnh',
    extraRules: ['Nếu Trận Hải Đáy đang bật, lá này đảo ngược thành rút đỉnh.'],
  },
  superSkip: {
    role: 'escape',
    cornerBadge: '✕L',
    keyword: 'Thoát hết',
    shortDesc: 'Bỏ toàn bộ lượt đang gánh',
  },
  digDeeper: {
    role: 'escape',
    cornerBadge: '1/2',
    keyword: 'Đổi lá rút',
    shortDesc: 'Xem đỉnh · chọn rút lá 1 hoặc 2',
  },
  bury: {
    role: 'escape',
    cornerBadge: '↓?',
    keyword: 'Chôn lá',
    shortDesc: 'Xem lá đỉnh rồi giấu vào chồng',
    extraRules: ['Nếu lá đỉnh là Mèo Nổ / Sập Nguồn, bạn vẫn phải xử lý ngay.'],
  },
  instantDraw: {
    role: 'escape',
    cornerBadge: '⚡1',
    keyword: 'Rút nhanh',
    shortDesc: 'Rút ngay 1 lá bất kỳ lúc nào',
  },
  drawToFive: {
    role: 'escape',
    cornerBadge: '→5',
    keyword: 'Tụ khí',
    shortDesc: 'Rút liên tục cho đủ 5 lá',
  },
  lowHandSkip: {
    role: 'escape',
    cornerBadge: '<4',
    keyword: 'Đốt né',
    shortDesc: '<4 lá · đốt hết để bỏ X lượt',
    extraRules: ['Phần lượt né dư được bảo lưu cho những lượt sau.'],
  },
  envBottomDraw: {
    role: 'escape',
    cornerBadge: '↓↓',
    keyword: 'Trận pháp',
    shortDesc: 'Cả bàn mặc định rút từ đáy',
  },

  // === ATTACK (20) ===
  attack: {
    role: 'attack',
    cornerBadge: '+2',
    keyword: 'Tấn công',
    shortDesc: 'Qua lượt · người kế rút +2',
  },
  targetedAttack: {
    role: 'attack',
    cornerBadge: '🎯2',
    keyword: 'Chỉ định',
    shortDesc: 'Chuyển lượt và +2 lượt cho 1 địch',
  },
  catomicBomb: {
    role: 'attack',
    cornerBadge: '☄️↑',
    keyword: 'Gom bom',
    shortDesc: 'Đẩy mọi Mèo Nổ lên đầu chồng',
  },
  curseCatButt: {
    role: 'attack',
    cornerBadge: '🙈',
    keyword: 'Mù bài',
    shortDesc: 'Làm 1 địch úp mù toàn bộ bài',
    extraRules: ['Hết hiệu lực ngay sau khi nạn nhân rút 1 lá bài.'],
  },
  garbageCollection: {
    role: 'attack',
    cornerBadge: '♻️',
    keyword: 'Thu gom',
    shortDesc: 'Mỗi người nhét 1 lá lại chồng',
  },
  barking: {
    role: 'attack',
    cornerBadge: '🐶',
    keyword: 'Bom đôi',
    shortDesc: 'Gọi nổ nếu địch giữ Mèo Sủa',
  },
  personalAttack: {
    role: 'attack',
    cornerBadge: '+3',
    keyword: 'Tự ép rút',
    shortDesc: 'Nhận thêm +3 lượt liên tiếp',
  },
  feedTheDead: {
    role: 'attack',
    cornerBadge: '💀',
    keyword: 'Nuôi xác',
    shortDesc: 'Cả bàn nộp 1 lá cho xác sống',
  },
  attackDead: {
    role: 'attack',
    cornerBadge: '💀+',
    keyword: 'Đòn xác',
    shortDesc: 'Cộng +3 lượt mỗi người đã chết',
  },
  heavenlyInferno: {
    role: 'attack',
    cornerBadge: '🔥½',
    keyword: 'Đốt chồng',
    shortDesc: 'Hủy 50% lá an toàn trong chồng',
  },
  discardTwoRandom: {
    role: 'attack',
    cornerBadge: '-2',
    keyword: 'Hủy bài',
    shortDesc: 'Hủy ngẫu nhiên 2 lá của 1 địch',
  },
  divinePower: {
    role: 'attack',
    cornerBadge: '4v1',
    keyword: 'Quyền năng',
    shortDesc: 'Tấn công x3, soi 4, bỏ 2 hoặc Chặn',
  },
  freeze: {
    role: 'attack',
    cornerBadge: '❄️1',
    keyword: 'Đóng băng',
    shortDesc: 'Khiến 1 địch mất trọn lượt kế',
  },
  halveRandomHand: {
    role: 'attack',
    cornerBadge: '÷2',
    keyword: 'Hủy nửa',
    shortDesc: 'Hủy nửa tay 1 người ngẫu nhiên',
  },
  buryAllDefuses: {
    role: 'attack',
    cornerBadge: '↓🛡️',
    keyword: 'Tán kinh',
    shortDesc: 'Ép cả bàn trả Gỡ Bom về chồng',
  },
  noDefuseAttack: {
    role: 'attack',
    cornerBadge: '!5',
    keyword: 'Tự rút+',
    shortDesc: 'Không Gỡ Bom · chọn rút 1–5 lá',
  },
  lowHandAttack: {
    role: 'attack',
    cornerBadge: '<4↑',
    keyword: 'Rút bằng',
    shortDesc: '<4 lá · rút bằng người nhiều nhất',
    extraRules: ['Bom gặp trong lúc rút tự trả ngẫu nhiên về chồng rút.'],
  },
  envHandLimit: {
    role: 'attack',
    cornerBadge: '≤5',
    keyword: 'Trận pháp',
    shortDesc: 'Cuối lượt chỉ giữ tối đa 5 lá',
  },
  envDiscardTax: {
    role: 'attack',
    cornerBadge: '-1💰',
    keyword: 'Trận pháp',
    shortDesc: 'Đánh bài phải bỏ thêm 1 lá',
    extraRules: ['Miễn thuế cho Gỡ Bom, lá phản ứng và lá Trận Pháp.'],
  },
  envTripleDraw: {
    role: 'attack',
    cornerBadge: '×3',
    keyword: 'Trận pháp',
    shortDesc: 'Cuối lượt buộc phải rút 3 lá',
  },

  // === INTEL (16) ===
  shuffle: {
    role: 'intel',
    cornerBadge: '⟳',
    keyword: 'Xáo bài',
    shortDesc: 'Trộn ngẫu nhiên chồng rút bài',
  },
  future: {
    role: 'intel',
    cornerBadge: '3',
    keyword: 'Tiên tri',
    shortDesc: 'Xem bí mật 3 lá trên đỉnh',
  },
  alterFuture: {
    role: 'intel',
    cornerBadge: '⇅3',
    keyword: 'Sửa đỉnh',
    shortDesc: 'Xem và xếp lại 3 lá đỉnh',
  },
  seeFuture5: {
    role: 'intel',
    cornerBadge: '5',
    keyword: 'Tiên tri',
    shortDesc: 'Xem bí mật 5 lá trên đỉnh',
  },
  alterFuture5: {
    role: 'intel',
    cornerBadge: '⇅5',
    keyword: 'Sửa đỉnh',
    shortDesc: 'Xem và xếp lại 5 lá đỉnh',
  },
  swapTopBottom: {
    role: 'intel',
    cornerBadge: '⇅',
    keyword: 'Đảo chồng',
    shortDesc: 'Tráo lá đỉnh với lá đáy chồng',
  },
  mark: {
    role: 'intel',
    cornerBadge: '📍1',
    keyword: 'Đánh dấu',
    shortDesc: 'Lật ngửa 1 lá trên tay địch',
  },
  shareFuture: {
    role: 'intel',
    cornerBadge: '👥3',
    keyword: 'Cùng xem',
    shortDesc: 'Xếp 3 lá đỉnh · người kế xem',
  },
  clairvoyance: {
    role: 'intel',
    cornerBadge: '🔭',
    keyword: 'Soi bom',
    shortDesc: 'Thấy vị trí bom địch vừa nhét',
    extraRules: ['Đánh ngay lúc đối thủ đang bước nhét lại Mèo Nổ.'],
  },
  drawThreePutOneBottom: {
    role: 'intel',
    cornerBadge: '3↓1',
    keyword: 'Chọn lọc',
    shortDesc: 'Rút 3 lá, giữ 2 và đặt 1 đáy',
  },
  countdown: {
    role: 'intel',
    cornerBadge: '⏳',
    keyword: 'Đếm bom',
    shortDesc: 'Hiện chính xác mọi vị trí bom',
  },
  inspectHand: {
    role: 'intel',
    cornerBadge: '👀',
    keyword: 'Soi tay',
    shortDesc: 'Xem toàn bộ bài trên tay 1 địch',
  },
  noDefuseFuture: {
    role: 'intel',
    cornerBadge: '!5-2',
    keyword: 'Soi & hủy',
    shortDesc: 'Không Gỡ Bom · soi 5 hủy 2',
  },
  lowHandFuture: {
    role: 'intel',
    cornerBadge: '<4💣',
    keyword: 'Soi++',
    shortDesc: '<4 lá · soi 3 lá và vị trí bom',
  },
  envOpenTop: {
    role: 'intel',
    cornerBadge: '🔓',
    keyword: 'Trận pháp',
    shortDesc: 'Lá đỉnh chồng luôn lật ngửa',
  },
  envShuffleOnDraw: {
    role: 'intel',
    cornerBadge: '⟳↓',
    keyword: 'Trận pháp',
    shortDesc: 'Mỗi lần rút xong tự xáo chồng',
  },

  // === STEAL (13) ===
  favor: {
    role: 'steal',
    cornerBadge: '🙏1',
    keyword: 'Xin bài',
    shortDesc: 'Địch chọn 1 lá đưa cho bạn',
  },
  potluck: {
    role: 'steal',
    cornerBadge: '🎁',
    keyword: 'Góp bài',
    shortDesc: 'Mỗi người đặt 1 lá lên đỉnh',
  },
  illTakeThat: {
    role: 'steal',
    cornerBadge: '🎯1',
    keyword: 'Cướp rút',
    shortDesc: 'Chiếm lá địch rút lượt kế',
  },
  clone: {
    role: 'steal',
    cornerBadge: '🧬',
    keyword: 'Nhân bản',
    shortDesc: 'Chép hiệu ứng lá vừa đánh',
  },
  graveRobber: {
    role: 'steal',
    cornerBadge: '⚰️',
    keyword: 'Đào mộ',
    shortDesc: 'Cả bàn bốc 1 lá từ chồng bỏ',
  },
  greedyTrade: {
    role: 'steal',
    cornerBadge: '1⇄2',
    keyword: 'Đổi bài',
    shortDesc: 'Đưa 1 lá để lấy lại 2 lá',
  },
  randomSteal: {
    role: 'steal',
    cornerBadge: '🎲1',
    keyword: 'Cướp bài',
    shortDesc: 'Cướp ngẫu nhiên 1 lá của địch',
  },
  mulliganSelf: {
    role: 'steal',
    cornerBadge: '🔄',
    keyword: 'Đổi tay',
    shortDesc: 'Bỏ hết bài và rút lại bằng cũ',
    extraRules: ['Dừng rút ngay nếu bốc phải Bom hoặc Bẫy.'],
  },
  lootCorpse: {
    role: 'steal',
    cornerBadge: '💀2',
    keyword: 'Cướp xác',
    shortDesc: 'Lấy 2 lá của người vừa nổ',
    extraRules: ['Đánh ngoài lượt ngay sau khi có người chơi khác bị nổ.'],
  },
  mulliganAll: {
    role: 'steal',
    cornerBadge: '🌀',
    keyword: 'Đổi cả bàn',
    shortDesc: 'Cả bàn bỏ bài và rút lại',
    extraRules: ['Bom/Bẫy gặp lúc chia lại sẽ tự trả về chồng rút.'],
  },
  counterSteal: {
    role: 'steal',
    cornerBadge: '↩️2',
    keyword: 'Phản trộm',
    shortDesc: 'Khi bị cướp · trộm lại 2 lá',
  },
  guardedSteal: {
    role: 'steal',
    cornerBadge: '🛡️2',
    keyword: 'Cướp+',
    shortDesc: 'Địch giấu tối đa 3, bạn cướp 2',
  },
  noDefuseSteal: {
    role: 'steal',
    cornerBadge: '!2',
    keyword: 'Cướp+',
    shortDesc: 'Không Gỡ Bom · cướp 2 lá địch',
  },

  // === CAT (6) ===
  cat1: {
    role: 'cat',
    cornerBadge: 'x2',
    keyword: 'Ghép cặp',
    shortDesc: 'Đánh 2 lá giống để cướp bài',
    extraRules: ['Bộ 2 giống: cướp ngẫu nhiên 1 lá. Bộ 3 giống: gọi tên lấy 1 lá. 5 mèo khác nhau: lấy 1 lá từ chồng bỏ.'],
  },
  cat2: {
    role: 'cat',
    cornerBadge: 'x2',
    keyword: 'Ghép cặp',
    shortDesc: 'Đánh 2 lá giống để cướp bài',
    extraRules: ['Bộ 2 giống: cướp ngẫu nhiên 1 lá. Bộ 3 giống: gọi tên lấy 1 lá. 5 mèo khác nhau: lấy 1 lá từ chồng bỏ.'],
  },
  cat3: {
    role: 'cat',
    cornerBadge: 'x2',
    keyword: 'Ghép cặp',
    shortDesc: 'Đánh 2 lá giống để cướp bài',
    extraRules: ['Bộ 2 giống: cướp ngẫu nhiên 1 lá. Bộ 3 giống: gọi tên lấy 1 lá. 5 mèo khác nhau: lấy 1 lá từ chồng bỏ.'],
  },
  cat4: {
    role: 'cat',
    cornerBadge: 'x2',
    keyword: 'Ghép cặp',
    shortDesc: 'Đánh 2 lá giống để cướp bài',
    extraRules: ['Bộ 2 giống: cướp ngẫu nhiên 1 lá. Bộ 3 giống: gọi tên lấy 1 lá. 5 mèo khác nhau: lấy 1 lá từ chồng bỏ.'],
  },
  cat5: {
    role: 'cat',
    cornerBadge: 'x2',
    keyword: 'Ghép cặp',
    shortDesc: 'Đánh 2 lá giống để cướp bài',
    extraRules: ['Bộ 2 giống: cướp ngẫu nhiên 1 lá. Bộ 3 giống: gọi tên lấy 1 lá. 5 mèo khác nhau: lấy 1 lá từ chồng bỏ.'],
  },
  feral: {
    role: 'cat',
    cornerBadge: '★',
    keyword: 'Mèo vạn năng',
    shortDesc: 'Thay thế mọi mèo khi ghép bộ',
    extraRules: ['Không thể đánh lẻ 1 lá; kết hợp cùng bất kỳ lá Mèo nào thành bộ 2, 3 hoặc 5.'],
  },
};

function buildTooltipRules(entry: CardCatalogEntry, seed: CardSpecSeed): string[] {
  const rules: string[] = [entry.detail];
  if (seed.extraRules) {
    for (const r of seed.extraRules) {
      if (!rules.includes(r)) rules.push(r);
    }
  }
  if (entry.type in CUSTOM_NO_DEFUSE_COUNTS) {
    rules.push('Điều kiện: Chỉ đánh khi trên tay KHÔNG CÓ lá Gỡ Bom nào.');
  }
  if (entry.type in CUSTOM_LOW_HAND_COUNTS) {
    rules.push('Điều kiện: Chỉ đánh khi trên tay có ít hơn 4 lá.');
  }
  if (ENVIRONMENT_TYPES.has(entry.type)) {
    rules.push('Trận Pháp: Chỉ 1 môi trường hiệu lực trên bàn; đánh không mất lượt.');
  } else if (TRAP_CARD_TYPES.has(entry.type)) {
    rules.push('Bẫy Rút: Tự kích hoạt ngay khi rút từ chồng bài (không bị Không! chặn).');
  } else if (
    seed.role !== 'hazard' &&
    seed.role !== 'cat' &&
    entry.type !== 'towerOfPower' &&
    entry.type !== 'defuse' &&
    entry.type !== 'zombieKitten' &&
    entry.type !== 'luckyDefuse' &&
    entry.type !== 'sacrificeDefuse' &&
    entry.type !== 'lowHandDefuse' &&
    entry.type !== 'noDefuseRescue' &&
    entry.type !== 'streaking' &&
    entry.type !== 'lootCorpse' &&
    entry.type !== 'counterSteal' &&
    entry.type !== 'clairvoyance' &&
    entry.type !== 'instantDraw' &&
    entry.type !== 'nope' &&
    entry.type !== 'counterNope' &&
    entry.type !== 'noDefuseNope' &&
    entry.type !== 'lowHandNope' &&
    entry.type !== 'reflect'
  ) {
    rules.push('Phản ứng: Có thể bị Không! / Đẩu Chuyển Tinh Di chặn khi vừa đánh.');
  }
  return rules;
}

export const CARD_DEFINITIONS: Record<CardType, CardDefinition> = Object.fromEntries(
  CARD_CATALOG.map((entry) => {
    const seed = CARD_SPEC_SEEDS[entry.type];
    const def: CardDefinition = {
      id: entry.type,
      name: CARD_NAMES[entry.type],
      role: seed.role,
      ...(seed.cornerBadge ? { cornerBadge: seed.cornerBadge } : {}),
      extension: entry.expansion,
      keyword: seed.keyword,
      shortDesc: seed.shortDesc,
      tooltipRules: buildTooltipRules(entry, seed),
    };
    return [entry.type, def];
  }),
) as Record<CardType, CardDefinition>;
