import {
  CARD_CATALOG,
  CARD_NAMES,
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  DAWN_CARD_TYPES,
  DUSK_CARD_TYPES,
  ENVIRONMENT_TYPES,
  GAMBLE_CARD_TYPES,
  RITUAL_CARD_TYPES,
  TRAP_CARD_TYPES,
  type CardCatalogEntry,
} from './cards.ts';
import type { CardType } from './types.ts';

export type CardRole =
  | 'bomb'
  | 'trap'
  | 'defense'
  | 'attack'
  | 'steal'
  | 'intel'
  | 'escape'
  | 'environment'
  | 'noDefuse'
  | 'lowHand'
  | 'gamble'
  | 'ritual'
  | 'dawn'
  | 'dusk';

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
  tags: string[];
}

export const CARD_ROLE_STYLES: Record<CardRole, CardRoleStyle> = {
  bomb: {
    role: 'bomb',
    label: 'BOM NỔ',
    icon: '💣',
    accent: '#52525B',
    borderColor: '#71717A',
    surfaceBg: '#09090B',
    surfaceHighlight: '#18181B',
    badgeBg: '#18181B',
    badgeText: '#FAFAFA',
    textColor: '#FFFFFF',
    subTextColor: '#D4D4D8',
    descBg: 'rgba(9, 9, 11, 0.92)',
  },
  trap: {
    role: 'trap',
    label: 'BẪY RÚT',
    icon: '🪤',
    accent: '#A855F7',
    borderColor: '#A855F7',
    surfaceBg: '#1A0F2E',
    surfaceHighlight: '#2B174D',
    badgeBg: '#9333EA',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#F3E8FF',
    descBg: 'rgba(18, 9, 32, 0.88)',
  },
  defense: {
    role: 'defense',
    label: 'CỨU / CHẶN',
    icon: '🛡️',
    accent: '#22C55E',
    borderColor: '#22C55E',
    surfaceBg: '#0B2014',
    surfaceHighlight: '#123522',
    badgeBg: '#15803D',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#DCFCE7',
    descBg: 'rgba(6, 20, 12, 0.86)',
  },
  attack: {
    role: 'attack',
    label: 'TẤN CÔNG',
    icon: '⚔️',
    accent: '#EF4444',
    borderColor: '#EF4444',
    surfaceBg: '#261114',
    surfaceHighlight: '#3B161B',
    badgeBg: '#DC2626',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FEE2E2',
    descBg: 'rgba(24, 9, 12, 0.86)',
  },
  steal: {
    role: 'steal',
    label: 'CƯỚP / ĐỔI',
    icon: '🤏',
    accent: '#FACC15',
    borderColor: '#FACC15',
    surfaceBg: '#241D08',
    surfaceHighlight: '#3A2E0B',
    badgeBg: '#FACC15',
    badgeText: '#1E293B',
    textColor: '#FFFFFF',
    subTextColor: '#FEF9C3',
    descBg: 'rgba(22, 18, 6, 0.88)',
  },
  intel: {
    role: 'intel',
    label: 'THÔNG TIN',
    icon: '👁️',
    accent: '#EC4899',
    borderColor: '#EC4899',
    surfaceBg: '#270F1E',
    surfaceHighlight: '#3F1630',
    badgeBg: '#DB2777',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FCE7F3',
    descBg: 'rgba(26, 9, 20, 0.88)',
  },
  escape: {
    role: 'escape',
    label: 'THOÁT LƯỢT',
    icon: '💨',
    accent: '#3B82F6',
    borderColor: '#3B82F6',
    surfaceBg: '#0F1B2E',
    surfaceHighlight: '#152A4A',
    badgeBg: '#2563EB',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#DBEAFE',
    descBg: 'rgba(8, 16, 30, 0.84)',
  },
  environment: {
    role: 'environment',
    label: 'MÔI TRƯỜNG',
    icon: '🏯',
    accent: '#10B981',
    borderColor: '#34D399',
    surfaceBg: '#04261E',
    surfaceHighlight: '#0B4635',
    badgeBg: '#047857',
    badgeText: '#ECFDF5',
    textColor: '#FFFFFF',
    subTextColor: '#A7F3D0',
    descBg: 'rgba(3, 24, 18, 0.88)',
  },
  noDefuse: {
    role: 'noDefuse',
    label: 'TUYỆT CẢNH',
    icon: '🔥',
    accent: '#E11D48',
    borderColor: '#FB7185',
    surfaceBg: '#2B0613',
    surfaceHighlight: '#4C0D24',
    badgeBg: '#BE123C',
    badgeText: '#FFF1F2',
    textColor: '#FFFFFF',
    subTextColor: '#FECDD3',
    descBg: 'rgba(30, 5, 14, 0.9)',
  },
  lowHand: {
    role: 'lowHand',
    label: 'TÀN THỦ',
    icon: '⚡',
    accent: '#2563EB',
    borderColor: '#60A5FA',
    surfaceBg: '#061538',
    surfaceHighlight: '#102C6B',
    badgeBg: '#1D4ED8',
    badgeText: '#EFF6FF',
    textColor: '#FFFFFF',
    subTextColor: '#BFDBFE',
    descBg: 'rgba(5, 16, 44, 0.9)',
  },
  gamble: {
    role: 'gamble',
    label: 'ĐỎ ĐEN',
    icon: '🎲',
    accent: '#DC2626',
    borderColor: '#EF4444',
    surfaceBg: '#0B0B0F',
    surfaceHighlight: '#7F1D1D',
    badgeBg: '#991B1B',
    badgeText: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FECACA',
    descBg: 'rgba(11, 11, 15, 0.9)',
  },
  ritual: {
    role: 'ritual',
    label: 'NGHI THỨC',
    icon: '💎',
    accent: '#E0F2FE',
    borderColor: '#F0F9FF',
    surfaceBg: '#181828',
    surfaceHighlight: '#2D2B4E',
    badgeBg: '#1E1B4B',
    badgeText: '#F8FAFC',
    textColor: '#FFFFFF',
    subTextColor: '#E0F2FE',
    descBg: 'rgba(15, 16, 32, 0.88)',
  },
  dawn: {
    role: 'dawn',
    label: 'HỬNG ĐÔNG',
    icon: '☀️',
    accent: '#FB923C',
    borderColor: '#FDBA74',
    surfaceBg: '#2B1406',
    surfaceHighlight: '#4A230C',
    badgeBg: '#EA580C',
    badgeText: '#FFF7ED',
    textColor: '#FFFFFF',
    subTextColor: '#FFEDD5',
    descBg: 'rgba(43, 20, 6, 0.9)',
  },
  dusk: {
    role: 'dusk',
    label: 'CHẠNG VẠNG',
    icon: '🌙',
    accent: '#6366F1',
    borderColor: '#818CF8',
    surfaceBg: '#12102B',
    surfaceHighlight: '#221E4F',
    badgeBg: '#4F46E5',
    badgeText: '#EEF2FF',
    textColor: '#FFFFFF',
    subTextColor: '#E0E7FF',
    descBg: 'rgba(18, 16, 43, 0.9)',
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
  trap: { icon: '🪤', label: 'Gói Bẫy Rút' },
  noDefuse: { icon: '🔥', label: 'Gói Tuyệt Cảnh' },
  lowHand: { icon: '⚡', label: 'Gói Tàn Thủ' },
  ritual: { icon: '💎', label: 'Gói Nghi Thức' },
  gamble: { icon: '🎲', label: 'Gói Đỏ Đen' },
  environment: { icon: '🏯', label: 'Gói Môi Trường' },
  dawn: { icon: '☀️', label: 'Gói Hửng Đông' },
  dusk: { icon: '🌙', label: 'Gói Chạng Vạng' },
};

interface CardSpecSeed {
  role: CardRole;
  cornerBadge?: string;
  keyword: string;
  shortDesc: string;
  extraRules?: string[];
}

const CARD_SPEC_SEEDS: Record<CardType, CardSpecSeed> = {
  // === BOMB (3) ===
  exploding: {
    role: 'bomb',
    cornerBadge: '💥',
    keyword: 'Bom nổ',
    shortDesc: 'Rút trúng là nổ ngay',
    extraRules: ['Cần Gỡ Bom, Mèo Cảm Tử hoặc Mèo Xác Sống để thoát.'],
  },
  imploding: {
    role: 'bomb',
    cornerBadge: '↻2',
    keyword: 'Bom sập',
    shortDesc: 'Lần 1 lật ngửa, lần 2 nổ',
    extraRules: ['Khi đã ngửa, mọi lá Gỡ Bom đều không chặn được.'],
  },
  megaBomb: {
    role: 'bomb',
    cornerBadge: '☄️',
    keyword: 'Siêu bom',
    shortDesc: 'Cả bàn mất Gỡ Bom hoặc nổ',
    extraRules: ['Không thể dùng Không! để chặn khi bị rút từ chồng bài.'],
  },

  // === TRAP (5) ===
  qiDispersion: {
    role: 'trap',
    cornerBadge: '-2',
    keyword: 'Bẫy rút',
    shortDesc: 'Hủy ngẫu nhiên 2 lá trên tay',
    extraRules: ['Nếu có ít hơn 2 lá: hủy hết và buộc rút thêm 1 lá.'],
  },
  exposedHand: {
    role: 'trap',
    cornerBadge: '2V',
    keyword: 'Bẫy lộ',
    shortDesc: 'Lộ toàn bộ tay bài 2 vòng',
  },
  choiceTrap: {
    role: 'trap',
    cornerBadge: '?!',
    keyword: 'Bẫy chọn',
    shortDesc: 'Bỏ 1 Gỡ Bom hoặc hết bài thường',
  },
  trapSwapPoorest: {
    role: 'trap',
    cornerBadge: '⚖️',
    keyword: 'Bẫy sập',
    shortDesc: 'Đổi toàn bộ tay với người ít bài nhất',
  },
  trapMutualWipe: {
    role: 'trap',
    cornerBadge: '💀',
    keyword: 'Song sát',
    shortDesc: 'Hủy sạch tay mình & 1 địch ngẫu nhiên',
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
    extraRules: ['Đánh trong 5s phản ứng; 2 Không! hủy lẫn nhau.'],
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
    shortDesc: 'Bỏ 1 lá · chặn chiêu, khóa Không! thường',
    extraRules: [
      'Dùng bất cứ lúc nào trong khung Không!, nhưng cần bỏ thêm 1 lá khác trên tay (không phải Bom).',
      'Khóa Không! thường và các lá Tầng 2 khác; chỉ bị Tuyệt Mệnh Tầng 3 phá.',
    ],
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
    role: 'noDefuse',
    cornerBadge: '!✕',
    keyword: 'Chặn+',
    shortDesc: 'Không có Gỡ Bom · khóa Không! thường',
  },
  noDefuseRescue: {
    role: 'noDefuse',
    cornerBadge: '!🆘',
    keyword: 'Mượn gỡ',
    shortDesc: 'Khi nổ · mượn Gỡ Bom của địch',
    extraRules: ['Nếu đối thủ được chọn không giữ Gỡ Bom nào, bạn vẫn nổ.'],
  },
  lowHandNope: {
    role: 'lowHand',
    cornerBadge: '<4✕',
    keyword: 'Chặn++',
    shortDesc: '<4 lá · chặn cả Bom lẫn Gỡ Bom',
    extraRules: ['Dùng được cả lúc đối thủ đang gỡ Mèo Nổ.'],
  },
  lowHandDefuse: {
    role: 'lowHand',
    cornerBadge: '<4+4',
    keyword: 'Gỡ +4',
    shortDesc: '<4 lá · gỡ bom và rút 4 lá',
    extraRules: ['Bom gặp trong 4 lá rút thêm sẽ tự trả ngẫu nhiên vào chồng.'],
  },
  envSilentValley: {
    role: 'environment',
    cornerBadge: '1/L',
    keyword: 'Trận pháp',
    shortDesc: 'Mỗi lượt đánh tối đa 1 lá',
  },
  envFrozenSanctum: {
    role: 'environment',
    cornerBadge: '❄️',
    keyword: 'Trận pháp',
    shortDesc: 'Cấm toàn bộ cướp và xin bài',
    extraRules: ['Khóa cả bộ 2–3 mèo, Cướp Xác, Phản Trộm và Hấp Tinh.'],
  },
  massRevive: {
    role: 'defense',
    cornerBadge: '✨',
    keyword: 'Phục sinh',
    shortDesc: 'Hồi sinh toàn bộ người chơi đã chết',
  },
  ritualSupremeOrder: {
    role: 'ritual',
    cornerBadge: '👑',
    keyword: 'Nghi thức',
    shortDesc: 'Miễn tử bom trong 5 lượt của bạn',
  },
  ritualUndeadShield: {
    role: 'ritual',
    cornerBadge: '⚰️',
    keyword: 'Nghi thức',
    shortDesc: 'Hồi sinh 1 Tử Sĩ nổ thay bạn 1 lần',
  },
  ritualAscension: {
    role: 'ritual',
    cornerBadge: '🔥',
    keyword: 'Gỡ thăng hoa',
    shortDesc: 'Hiến X lá gỡ bom và rút X lá mới',
  },
  gambleDefuseCoin: {
    role: 'gamble',
    cornerBadge: '🪙',
    keyword: 'Gỡ 50/50',
    shortDesc: 'Tung đồng xu may rủi để gỡ bom',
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
    role: 'lowHand',
    cornerBadge: '<4',
    keyword: 'Đốt né',
    shortDesc: '<4 lá · đốt hết để bỏ X lượt',
    extraRules: ['Phần lượt né dư được bảo lưu cho những lượt sau.'],
  },
  envBottomDraw: {
    role: 'environment',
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
    role: 'noDefuse',
    cornerBadge: '!5',
    keyword: 'Tự rút+',
    shortDesc: 'Không Gỡ Bom · chọn rút 1–5 lá',
  },
  lowHandAttack: {
    role: 'lowHand',
    cornerBadge: '<4↑',
    keyword: 'Rút bằng',
    shortDesc: '<4 lá · rút bằng người nhiều nhất',
    extraRules: ['Bom gặp trong lúc rút tự trả ngẫu nhiên về chồng rút.'],
  },
  envHandLimit: {
    role: 'environment',
    cornerBadge: '≤5',
    keyword: 'Trận pháp',
    shortDesc: 'Cuối lượt chỉ giữ tối đa 5 lá',
  },
  envDiscardTax: {
    role: 'environment',
    cornerBadge: '-1💰',
    keyword: 'Trận pháp',
    shortDesc: 'Đánh bài phải bỏ thêm 1 lá',
    extraRules: ['Miễn thuế cho Gỡ Bom, lá phản ứng và lá Trận Pháp.'],
  },
  envTripleDraw: {
    role: 'environment',
    cornerBadge: '×3',
    keyword: 'Trận pháp',
    shortDesc: 'Cuối lượt buộc phải rút 3 lá',
  },
  envEndlessDungeon: {
    role: 'environment',
    cornerBadge: '⛓️',
    keyword: 'Trận pháp',
    shortDesc: 'Đầu lượt tung xúc xắc: 4–6 bị khóa đánh bài',
  },
  randomAttack: {
    role: 'attack',
    cornerBadge: '🏹',
    keyword: 'Đánh bừa',
    shortDesc: 'Đẩy +2 lượt lên 1 địch ngẫu nhiên',
  },
  ritualEqualizeCurse: {
    role: 'ritual',
    cornerBadge: '⚖️',
    keyword: 'Nghi thức',
    shortDesc: 'Ép mọi địch bỏ bài bằng đúng số bài bạn',
  },
  ritualForbiddenSeal: {
    role: 'ritual',
    cornerBadge: '🚫',
    keyword: 'Nghi thức',
    shortDesc: 'Xóa vĩnh viễn 1 loại bài khỏi ván đấu',
  },
  ritualDecay: {
    role: 'ritual',
    cornerBadge: '🩸',
    keyword: 'Nghi thức',
    shortDesc: 'Hiến X lá, dồn +X lượt cho 1 đối thủ',
  },
  ritualSoulLink: {
    role: 'ritual',
    cornerBadge: '⛓️',
    keyword: 'Nghi thức',
    shortDesc: 'Trói 2 người 3 vòng: 1 nổ cả hai chết',
  },
  gambleMagicDice: {
    role: 'gamble',
    cornerBadge: '☯️',
    keyword: 'Tài / Xỉu',
    shortDesc: 'Đúng Tài/Xỉu đẩy +2; sai mất 1 lá +1 lượt',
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
    role: 'noDefuse',
    cornerBadge: '!5-2',
    keyword: 'Soi & hủy',
    shortDesc: 'Không Gỡ Bom · soi 5 hủy 2',
  },
  lowHandFuture: {
    role: 'lowHand',
    cornerBadge: '<4💣',
    keyword: 'Soi++',
    shortDesc: '<4 lá · soi 3 lá và vị trí bom',
  },
  envOpenTop: {
    role: 'environment',
    cornerBadge: '🔓',
    keyword: 'Trận pháp',
    shortDesc: 'Lá đỉnh chồng luôn lật ngửa',
  },
  envShuffleOnDraw: {
    role: 'environment',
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
    role: 'noDefuse',
    cornerBadge: '!2',
    keyword: 'Cướp+',
    shortDesc: 'Không Gỡ Bom · cướp 2 lá địch',
  },
  birthdayGift: {
    role: 'steal',
    cornerBadge: '🎁',
    keyword: 'Quà chung',
    shortDesc: 'Lật đỉnh chồng · ai trùng loại phải nộp hết',
  },
  rpsAllIn: {
    role: 'steal',
    cornerBadge: '✊',
    keyword: 'Quyết đấu',
    shortDesc: 'Kéo–Búa–Bao cược toàn bộ tay bài',
  },
  ritualTribute: {
    role: 'ritual',
    cornerBadge: '🏛️',
    keyword: 'Nghi thức',
    shortDesc: 'Soi tay từng địch và lấy 1 lá mỗi người',
  },
  ritualSoulPurge: {
    role: 'ritual',
    cornerBadge: '👻',
    keyword: 'Nghi thức',
    shortDesc: 'Gom toàn bộ bài của người đã chết',
  },
  ritualUltimate: {
    role: 'ritual',
    cornerBadge: '🌟',
    keyword: 'Nghi thức',
    shortDesc: 'Thu hồi mọi lá Nghi Thức trong chồng bỏ',
  },
  ritualSecretArt: {
    role: 'ritual',
    cornerBadge: '📜',
    keyword: 'Nghi thức',
    shortDesc: 'Hiến X≥1 lá: trao lá & cướp X lá',
  },
  gambleBronzeAllIn: {
    role: 'gamble',
    cornerBadge: '🥉',
    keyword: 'Cược đồng',
    shortDesc: 'Tung 4–6 x2 bài chức năng; 1–3 mất trắng',
  },
  gambleSilverAllIn: {
    role: 'gamble',
    cornerBadge: '🥈',
    keyword: 'Cược bạc',
    shortDesc: 'Tung 5–6 nhận Gỡ Bom + x2; 1–4 mất trắng',
  },
  gambleDiceDuel: {
    role: 'gamble',
    cornerBadge: '🎲',
    keyword: 'So xúc xắc',
    shortDesc: '2 người tung xúc xắc: thắng cướp 2 lá',
  },

  // === DAWN / HỬNG ĐÔNG (7) ===
  dawnMorning: {
    role: 'dawn',
    cornerBadge: '🌅',
    keyword: 'Hửng Đông',
    shortDesc: 'Xem 5 lá đầu, chọn lấy 1–3 lá',
  },
  dawnClarity: {
    role: 'dawn',
    cornerBadge: '☀️',
    keyword: 'Hửng Đông',
    shortDesc: 'Mọi đối thủ tự chọn 1 lá đưa bạn',
  },
  dawnSunbathe: {
    role: 'dawn',
    cornerBadge: '🏖️',
    keyword: 'Hửng Đông',
    shortDesc: 'Chọn bốc tối đa 3 lá từ chồng bỏ',
  },
  dawnSolarPower: {
    role: 'dawn',
    cornerBadge: '⚡',
    keyword: 'Hửng Đông',
    shortDesc: 'Rút an toàn đủ 10 lá, bỏ 2 lá',
    extraRules: ['Gặp Bom/Bẫy sẽ bỏ qua và trả lại ngẫu nhiên vào chồng rút.'],
  },
  dawnShiningLight: {
    role: 'dawn',
    cornerBadge: '✨',
    keyword: 'Hửng Đông',
    shortDesc: 'Lấy 1 Hửng Đông từ rút & bỏ',
    extraRules: ['Tìm trong chồng rút (rồi xáo lại) và trong chồng bỏ.'],
  },
  dawnScorchedEarth: {
    role: 'dawn',
    cornerBadge: '🔥',
    keyword: 'Hửng Đông',
    shortDesc: 'Phá Môi Trường, bốc 1 từ chồng bỏ',
  },
  dawnSolarShield: {
    role: 'dawn',
    cornerBadge: '🛡️',
    keyword: 'Hửng Đông',
    shortDesc: 'Miễn tử bom trong 1 vòng chơi',
    extraRules: ['Duy trì tới đầu lượt kế tiếp của chính bạn.'],
  },

  // === DUSK / CHẠNG VẠNG (7) ===
  duskBloodMoon: {
    role: 'dusk',
    cornerBadge: '🩸',
    keyword: 'Chạng Vạng',
    shortDesc: 'Tự hủy 2 lá; địch mất ngẫu nhiên 2',
  },
  duskMoonfall: {
    role: 'dusk',
    cornerBadge: '☄️',
    keyword: 'Chạng Vạng',
    shortDesc: 'Qua lượt và +2 lượt cho mọi địch',
  },
  duskEclipseBlind: {
    role: 'dusk',
    cornerBadge: '🌑',
    keyword: 'Chạng Vạng',
    shortDesc: 'Gây mù toàn bộ đối thủ còn sống',
    extraRules: ['Hết mù ngay khi nạn nhân rút 1 lá bài.'],
  },
  duskHazyMoon: {
    role: 'dusk',
    cornerBadge: '🌫️',
    keyword: 'Chạng Vạng',
    shortDesc: 'Lật 5 lá đỉnh, cả bàn lần lượt chọn',
    extraRules: ['Xử lý Bom/Bẫy nếu chọn phải; lá dư trả về đỉnh.'],
  },
  duskMoonlightGuide: {
    role: 'dusk',
    cornerBadge: '🔦',
    keyword: 'Chạng Vạng',
    shortDesc: '1 địch lộ tay và nộp mỗi người 1',
  },
  duskWaterMoon: {
    role: 'dusk',
    cornerBadge: '🌊',
    keyword: 'Chạng Vạng',
    shortDesc: 'Cướp ngẫu nhiên 1 lá mọi đối thủ',
  },
  duskLunarRecall: {
    role: 'dusk',
    cornerBadge: '♻️',
    keyword: 'Chạng Vạng',
    shortDesc: 'Chọn bốc tối đa 3 Chạng Vạng từ bỏ',
    extraRules: ['Không thể lấy lại chính lá Chạng Vạng vừa đánh.'],
  },
};

const OUT_OF_TURN_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'nope',
  'counterNope',
  'noDefuseNope',
  'lowHandNope',
  'reflect',
  'clairvoyance',
  'lootCorpse',
  'counterSteal',
  'instantDraw',
]);

const UNBLOCKABLE_DIRECT_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'towerOfPower',
  'megaBomb',
]);

const NOPE_IMMUNE_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'towerOfPower',
  'defuse',
  'zombieKitten',
  'luckyDefuse',
  'sacrificeDefuse',
  'lowHandDefuse',
  'noDefuseRescue',
  'ritualAscension',
  'gambleDefuseCoin',
  'streaking',
  ...OUT_OF_TURN_TYPES,
]);

function buildTooltipRules(entry: CardCatalogEntry, seed: CardSpecSeed): string[] {
  const mainRule = entry.summary.replace(/^\[[^\]]+\]\s*/, '').trim();
  const rules: string[] = [mainRule];
  if (seed.extraRules) {
    for (const r of seed.extraRules) {
      if (!rules.includes(r) && rules.length < 2) rules.push(r);
    }
  }
  return rules;
}

function buildCardTags(entry: CardCatalogEntry, seed: CardSpecSeed): string[] {
  const tags: string[] = [];
  if (entry.type in CUSTOM_NO_DEFUSE_COUNTS) {
    tags.push('Cần: không Gỡ Bom');
  } else if (entry.type in CUSTOM_LOW_HAND_COUNTS) {
    tags.push('Cần: <4 lá');
  } else if (RITUAL_CARD_TYPES.has(entry.type)) {
    tags.push('Hiến bài thường');
  } else if (DAWN_CARD_TYPES.has(entry.type)) {
    tags.push('Lá đầu lượt');
  } else if (DUSK_CARD_TYPES.has(entry.type)) {
    tags.push('Sau lá đầu lượt');
  } else if (ENVIRONMENT_TYPES.has(entry.type)) {
    tags.push('1 sân · không mất lượt');
  } else if (TRAP_CARD_TYPES.has(entry.type)) {
    tags.push('Tự kích hoạt khi rút');
  } else if (GAMBLE_CARD_TYPES.has(entry.type) && entry.type !== 'gambleDefuseCoin') {
    tags.push('Chặn trước khi tung');
  }

  if (OUT_OF_TURN_TYPES.has(entry.type)) {
    tags.push('Đánh ngoài lượt');
  } else if (TRAP_CARD_TYPES.has(entry.type) || UNBLOCKABLE_DIRECT_TYPES.has(entry.type)) {
    tags.push('Không bị chặn');
  } else if (
    seed.role !== 'bomb' &&
    seed.role !== 'trap' &&
    seed.role !== 'environment' &&
    !NOPE_IMMUNE_TYPES.has(entry.type)
  ) {
    tags.push('Bị Không! chặn');
  }
  return tags;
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
      tags: buildCardTags(entry, seed),
    };
    return [entry.type, def];
  }),
) as Record<CardType, CardDefinition>;
