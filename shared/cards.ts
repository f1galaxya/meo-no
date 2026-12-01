import type {
  Card,
  CardType,
  CustomGambleCardType,
  CustomGeneralCardType,
  CustomLowHandCardType,
  CustomNoDefuseCardType,
  CustomRitualCardType,
  CustomTrapCardType,
  CustomDawnCardType,
  CustomDuskCardType,
  EnvironmentType,
  ExpansionId,
} from './types.ts';

export type BaseCardType =
  | 'exploding'
  | 'defuse'
  | 'attack'
  | 'skip'
  | 'favor'
  | 'shuffle'
  | 'future'
  | 'nope';

export type ImplodingCardType =
  | 'imploding'
  | 'reverse'
  | 'drawBottom'
  | 'targetedAttack'
  | 'alterFuture';

export type StreakingCardType =
  | 'streaking'
  | 'superSkip'
  | 'seeFuture5'
  | 'alterFuture5'
  | 'swapTopBottom'
  | 'catomicBomb'
  | 'curseCatButt'
  | 'garbageCollection'
  | 'mark';

export type BarkingCardType =
  | 'towerOfPower'
  | 'potluck'
  | 'illTakeThat'
  | 'shareFuture'
  | 'bury'
  | 'personalAttack';

export type ZombieCardType =
  | 'zombieKitten'
  | 'feedTheDead'
  | 'clone'
  | 'digDeeper'
  | 'graveRobber'
  | 'attackDead'
  | 'clairvoyance';

export const CARD_COUNTS: Record<BaseCardType, number> = {
  exploding: 4,
  defuse: 6,
  attack: 2,
  skip: 2,
  favor: 2,
  shuffle: 2,
  future: 2,
  nope: 2,
};

export const IMPLODING_CARD_COUNTS: Record<ImplodingCardType, number> = {
  imploding: 1,
  reverse: 2,
  drawBottom: 2,
  targetedAttack: 2,
  alterFuture: 2,
};

export const STREAKING_CARD_COUNTS: Record<StreakingCardType, number> = {
  streaking: 1,
  superSkip: 1,
  seeFuture5: 2,
  alterFuture5: 2,
  swapTopBottom: 2,
  catomicBomb: 1,
  curseCatButt: 2,
  garbageCollection: 1,
  mark: 2,
};

export const BARKING_CARD_COUNTS: Record<BarkingCardType, number> = {
  towerOfPower: 1,
  potluck: 1,
  illTakeThat: 2,
  shareFuture: 1,
  bury: 2,
  personalAttack: 2,
};

export const ZOMBIE_CARD_COUNTS: Record<ZombieCardType, number> = {
  zombieKitten: 3,
  feedTheDead: 1,
  clone: 2,
  digDeeper: 2,
  graveRobber: 1,
  attackDead: 1,
  clairvoyance: 2,
};

export const CUSTOM_GENERAL_COUNTS: Record<CustomGeneralCardType, number> = {
  heavenlyInferno: 2,
  megaBomb: 1,
  discardTwoRandom: 1,
  drawToFive: 1,
  drawThreePutOneBottom: 1,
  luckyDefuse: 1,
  greedyTrade: 1,
  divinePower: 1,
  countdown: 1,
  randomSteal: 2,
  counterNope: 2,
  instantDraw: 2,
  mulliganSelf: 1,
  reflect: 2,
  lootCorpse: 1,
  freeze: 1,
  halveRandomHand: 1,
  sacrificeDefuse: 1,
  mulliganAll: 1,
  buryAllDefuses: 1,
  inspectHand: 1,
  counterSteal: 1,
  guardedSteal: 1,
  massRevive: 1,
  randomAttack: 1,
  birthdayGift: 1,
  rpsAllIn: 1,
};

export const CUSTOM_TRAP_COUNTS: Record<CustomTrapCardType, number> = {
  qiDispersion: 1,
  exposedHand: 1,
  choiceTrap: 1,
  trapSwapPoorest: 1,
  trapMutualWipe: 1,
};

export const CUSTOM_RITUAL_COUNTS: Record<CustomRitualCardType, number> = {
  ritualSupremeOrder: 1,
  ritualEqualizeCurse: 1,
  ritualForbiddenSeal: 1,
  ritualTribute: 1,
  ritualSoulPurge: 1,
  ritualUndeadShield: 1,
  ritualDecay: 1,
  ritualAscension: 1,
  ritualSoulLink: 1,
  ritualUltimate: 1,
  ritualSecretArt: 1,
};

export const CUSTOM_DAWN_COUNTS: Record<CustomDawnCardType, number> = {
  dawnMorning: 1,
  dawnClarity: 1,
  dawnSunbathe: 1,
  dawnSolarPower: 1,
  dawnShiningLight: 1,
  dawnScorchedEarth: 1,
  dawnSolarShield: 1,
};

export const CUSTOM_DUSK_COUNTS: Record<CustomDuskCardType, number> = {
  duskBloodMoon: 1,
  duskMoonfall: 1,
  duskEclipseBlind: 1,
  duskHazyMoon: 1,
  duskMoonlightGuide: 1,
  duskWaterMoon: 1,
  duskLunarRecall: 1,
};

export const CUSTOM_GAMBLE_COUNTS: Record<CustomGambleCardType, number> = {
  gambleBronzeAllIn: 1,
  gambleSilverAllIn: 1,
  gambleMagicDice: 1,
  gambleDefuseCoin: 1,
  gambleDiceDuel: 1,
};

export const CUSTOM_NO_DEFUSE_COUNTS: Record<CustomNoDefuseCardType, number> = {
  noDefuseNope: 1,
  noDefuseSteal: 1,
  noDefuseAttack: 1,
  noDefuseFuture: 1,
  noDefuseRescue: 1,
};

export const CUSTOM_LOW_HAND_COUNTS: Record<CustomLowHandCardType, number> = {
  lowHandNope: 1,
  lowHandAttack: 1,
  lowHandFuture: 1,
  lowHandSkip: 1,
  lowHandDefuse: 1,
};

export const ENVIRONMENT_COUNTS: Record<EnvironmentType, number> = {
  envBottomDraw: 1,
  envOpenTop: 1,
  envSilentValley: 1,
  envFrozenSanctum: 1,
  envHandLimit: 1,
  envShuffleOnDraw: 1,
  envDiscardTax: 1,
  envTripleDraw: 1,
  envEndlessDungeon: 1,
};

export const ENVIRONMENT_TYPES: ReadonlySet<CardType> = new Set<EnvironmentType>([
  'envBottomDraw',
  'envOpenTop',
  'envSilentValley',
  'envFrozenSanctum',
  'envHandLimit',
  'envShuffleOnDraw',
  'envDiscardTax',
  'envTripleDraw',
  'envEndlessDungeon',
]);

export const RITUAL_CARD_TYPES: ReadonlySet<CardType> = new Set<CustomRitualCardType>([
  'ritualSupremeOrder',
  'ritualEqualizeCurse',
  'ritualForbiddenSeal',
  'ritualTribute',
  'ritualSoulPurge',
  'ritualUndeadShield',
  'ritualDecay',
  'ritualAscension',
  'ritualSoulLink',
  'ritualUltimate',
  'ritualSecretArt',
]);

export const DAWN_CARD_TYPES: ReadonlySet<CardType> = new Set<CustomDawnCardType>([
  'dawnMorning',
  'dawnClarity',
  'dawnSunbathe',
  'dawnSolarPower',
  'dawnShiningLight',
  'dawnScorchedEarth',
  'dawnSolarShield',
]);

export const DUSK_CARD_TYPES: ReadonlySet<CardType> = new Set<CustomDuskCardType>([
  'duskBloodMoon',
  'duskMoonfall',
  'duskEclipseBlind',
  'duskHazyMoon',
  'duskMoonlightGuide',
  'duskWaterMoon',
  'duskLunarRecall',
]);

export const GAMBLE_CARD_TYPES: ReadonlySet<CardType> = new Set<CustomGambleCardType>([
  'gambleBronzeAllIn',
  'gambleSilverAllIn',
  'gambleMagicDice',
  'gambleDefuseCoin',
  'gambleDiceDuel',
]);

export const DEFUSE_LIKE_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'defuse',
  'zombieKitten',
  'luckyDefuse',
  'sacrificeDefuse',
  'lowHandDefuse',
]);

export const TRAP_CARD_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'qiDispersion',
  'exposedHand',
  'choiceTrap',
  'trapSwapPoorest',
  'trapMutualWipe',
]);

export const EXCLUDE_FROM_STARTING_HAND: ReadonlySet<CardType> = new Set<CardType>([
  'exploding',
  'imploding',
  'megaBomb',
  'qiDispersion',
  'exposedHand',
  'choiceTrap',
  'trapSwapPoorest',
  'trapMutualWipe',
]);

export const UNCLONABLE_CARD_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'clone',
  'towerOfPower',
  'heavenlyInferno',
  'countdown',
  'mulliganAll',
  'buryAllDefuses',
  'counterNope',
  'reflect',
  'lootCorpse',
  'counterSteal',
  'noDefuseNope',
  'lowHandNope',
  'luckyDefuse',
  'sacrificeDefuse',
  'lowHandDefuse',
  'noDefuseRescue',
  'ritualAscension',
  'ritualUltimate',
  'ritualSecretArt',
  'gambleDefuseCoin',
]);

export const STEAL_ACTION_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'favor',
  'illTakeThat',
  'randomSteal',
  'guardedSteal',
  'greedyTrade',
  'noDefuseSteal',
  'birthdayGift',
  'rpsAllIn',
  'ritualTribute',
  'ritualSecretArt',
  'dawnClarity',
  'duskMoonlightGuide',
  'duskWaterMoon',
  'gambleDiceDuel',
]);

export const TAX_EXEMPT_CARD_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  ...DEFUSE_LIKE_TYPES,
  ...ENVIRONMENT_TYPES,
  ...RITUAL_CARD_TYPES,
  'nope',
  'counterNope',
  'reflect',
  'clairvoyance',
  'lootCorpse',
  'counterSteal',
  'noDefuseNope',
  'lowHandNope',
  'noDefuseRescue',
  'instantDraw',
  'gambleDefuseCoin',
]);

export function isActionCard(card: Card): boolean {
  if (
    card.type === 'exploding' ||
    card.type === 'imploding' ||
    card.type === 'megaBomb'
  ) {
    return false;
  }
  if (TRAP_CARD_TYPES.has(card.type)) return false;
  return true;
}

export const CARD_NAMES: Record<CardType, string> = {
  exploding: 'Tẩu Hỏa Nhập Ma',
  defuse: 'Cửu Dương Chân Kinh',
  attack: 'Lưu Tinh Trảm Nguyệt',
  skip: 'Lăng Ba Vi Bộ',
  favor: 'Hấp Tinh Đại Pháp',
  shuffle: 'Bát Quái Mê Trận',
  future: 'Thiên Nhãn Thông',
  nope: 'Đẩu Chuyển Tinh Di',
  imploding: 'Hắc Ám Ma Hỏa',
  reverse: 'Thái Cực Nghịch Chuyển',
  drawBottom: 'Hải Để Lao Nguyệt',
  targetedAttack: 'Độc Cô Cửu Kiếm',
  alterFuture: 'Nghịch Chuyển Thiên Cơ',
  streaking: 'Kim Thiền Thoát Xác',
  superSkip: 'Thần Hành Bách Biến',
  seeFuture5: 'Ngũ Nhãn Thiên Cơ',
  alterFuture5: 'Kỳ Môn Độn Giáp',
  swapTopBottom: 'Di Hoa Tiếp Mộc',
  catomicBomb: 'Thiên Lôi Phá Trận',
  curseCatButt: 'Điểm Huyệt Bế Nhãn',
  garbageCollection: 'Vạn Kiếm Quy Tông',
  mark: 'Thiên Lý Truy Tung',
  towerOfPower: 'Kim Chung Trạo',
  potluck: 'Anh Hùng Tụ Nghĩa',
  illTakeThat: 'Diệu Thủ Không Không',
  shareFuture: 'Truyền Âm Nhập Mật',
  bury: 'Mai Hoa Ẩn Tích',
  personalAttack: 'Thất Thương Quyền',
  zombieKitten: 'Cửu Chuyển Hoàn Hồn',
  feedTheDead: 'Truyền Công Tục Mệnh',
  clone: 'Bắc Minh Đoạt Ảnh',
  digDeeper: 'Thám Nang Thủ Vật',
  graveRobber: 'Đoạt Bảo Cổ Mộ',
  attackDead: 'U Minh Quỷ Trảo',
  clairvoyance: 'Tuệ Nhãn Quán Âm',
  // === CUSTOM CHUNG (26) ===
  heavenlyInferno: 'Liệt Hỏa Phần Thiên',
  megaBomb: 'Thiên Kiếp Ma Hỏa',
  qiDispersion: 'Tán Công Độc',
  exposedHand: 'Thiên Cơ Bại Lộ',
  choiceTrap: 'Tuyệt Mệnh Cơ Quan',
  discardTwoRandom: 'Phá Khí Chỉ',
  drawToFive: 'Tụ Khí Quy Nguyên',
  drawThreePutOneBottom: 'Tam Hoa Tụ Đỉnh',
  luckyDefuse: 'Phúc Duyên Chân Kinh',
  greedyTrade: 'Dục Hỏa Tham Lang',
  divinePower: 'Tứ Tượng Thần Thông',
  countdown: 'Vô Thường Thôi Mệnh',
  randomSteal: 'Tiện Thủ Khiên Dương',
  counterNope: 'Tuyệt Chuyển Tinh Di',
  instantDraw: 'Tốc Thủ Thám Nang',
  mulliganSelf: 'Tẩy Tủy Dịch Cân',
  reflect: 'Càn Khôn Đại Na Di',
  lootCorpse: 'Thừa Hỏa Đả Kiếp',
  freeze: 'Hàn Băng Chưởng',
  halveRandomHand: 'Vô Ảnh Phá Công',
  sacrificeDefuse: 'Huyết Tế Hoán Mệnh',
  mulliganAll: 'Thiên Địa Tái Tạo',
  buryAllDefuses: 'Phế Công Tán Kinh',
  inspectHand: 'Tha Tâm Thông',
  counterSteal: 'Tương Kế Tựu Kế',
  guardedSteal: 'Minh Tu Sạn Đạo',
  // === HỆ TUYỆT CẢNH (5) ===
  noDefuseNope: 'Tuyệt Cảnh: Bất Động Minh Vương',
  noDefuseSteal: 'Tuyệt Cảnh: Song Thủ Đoạt Hồn',
  noDefuseAttack: 'Tuyệt Cảnh: Nghịch Lân Tụ Lực',
  noDefuseFuture: 'Tuyệt Cảnh: Phá Vọng Thiên Nhãn',
  noDefuseRescue: 'Tuyệt Cảnh: Cứu Viện Giang Hồ',
  // === HỆ TÀN THỦ (5) ===
  lowHandNope: 'Tàn Thủ: Diệt Thế Đẩu Chuyển',
  lowHandAttack: 'Tàn Thủ: Hấp Khí Quy Nhất',
  lowHandFuture: 'Tàn Thủ: Thiên Cơ Độc Chiếu',
  lowHandSkip: 'Tàn Thủ: Đạp Tuyết Vô Ngân',
  lowHandDefuse: 'Tàn Thủ: Phượng Hoàng Niết Bàn',
  // === HỆ MÔI TRƯỜNG (8) ===
  envBottomDraw: 'Hải Để Huyền Cảnh',
  envOpenTop: 'Quan Tinh Đài',
  envSilentValley: 'Tĩnh Tâm Cốc',
  envFrozenSanctum: 'Hàn Băng Tuyệt Địa',
  envHandLimit: 'Cửu Trọng Thiên Áp',
  envShuffleOnDraw: 'Vô Tận Mê Trận',
  envDiscardTax: 'Huyết Lệ Đoạn Nhai',
  envTripleDraw: 'Vạn Kiếp Lôi Trì',
  envEndlessDungeon: 'U Minh Thâm Ngục',
  // === MỞ RỘNG MỚI: BẪY & ĐẤU TRƯỜNG (6) ===
  trapSwapPoorest: 'Huyết Trì Hoán Mệnh',
  trapMutualWipe: 'Đồng Quy Vu Tận',
  massRevive: 'Vạn Linh Tái Thế',
  randomAttack: 'Bắn Chỉ Thiên',
  birthdayGift: 'Hồng Bao Mừng Thọ',
  rpsAllIn: 'Thời Khắc Sinh Tử',
  // === HỆ NGHI THỨC — RITUAL (10) ===
  ritualSupremeOrder: 'Nghi Thức: Chí Tôn Lệnh',
  ritualEqualizeCurse: 'Nghi Thức: Chuyển Họa Vi Phúc',
  ritualForbiddenSeal: 'Nghi Thức: Thái Thượng Vong Tình',
  ritualTribute: 'Nghi Thức: Vạn Bang Triều Cống',
  ritualSoulPurge: 'Nghi Thức: Thanh Tẩy Linh Hồn',
  ritualUndeadShield: 'Nghi Thức: Khế Ước Tử Sĩ',
  ritualDecay: 'Nghi Thức: Huyết Tế Suy Vong',
  ritualAscension: 'Nghi Thức: Vũ Hóa Thăng Hoa',
  ritualSoulLink: 'Nghi Thức: Liên Kết Tâm Linh',
  ritualUltimate: 'Nghi Thức: Vạn Pháp Quy Tông',
  ritualSecretArt: 'Nghi Thức: Truyền Thừa Tuyệt Học',
  // === HỆ ĐỎ ĐEN — CASINO (5) ===
  gambleBronzeAllIn: 'Hào Đổ Thanh Đồng',
  gambleSilverAllIn: 'Hào Đổ Bạch Ngân',
  gambleMagicDice: 'Âm Dương Định Mệnh',
  gambleDefuseCoin: 'Đổ Mệnh Phục Sinh',
  gambleDiceDuel: 'Long Tranh Hổ Đấu',
  // === HỆ HỬNG ĐÔNG — DAWN (7) ===
  dawnMorning: 'Hửng Đông: Thự Quang Sơ Hiện',
  dawnClarity: 'Hửng Đông: Quang Minh Phổ Chiếu',
  dawnSunbathe: 'Hửng Đông: Triều Dương Hấp Khí',
  dawnSolarPower: 'Hửng Đông: Thái Dương Chân Khí',
  dawnShiningLight: 'Hửng Đông: Nhật Quang Dẫn Lộ',
  dawnScorchedEarth: 'Hửng Đông: Liệt Nhật Phần Địa',
  dawnSolarShield: 'Hửng Đông: Thái Dương Kim Giáp',
  // === HỆ CHẠNG VẠNG — DUSK (7) ===
  duskBloodMoon: 'Chạng Vạng: Huyết Nguyệt Tàn Sát',
  duskMoonfall: 'Chạng Vạng: Lạc Nguyệt Kinh Thiên',
  duskEclipseBlind: 'Chạng Vạng: Hắc Nguyệt Mê Tung',
  duskHazyMoon: 'Chạng Vạng: Mông Lung Tàn Nguyệt',
  duskMoonlightGuide: 'Chạng Vạng: Nguyệt Hoa Dẫn Lộ',
  duskWaterMoon: 'Chạng Vạng: Thủy Trung Lao Nguyệt',
  duskLunarRecall: 'Chạng Vạng: Nguyệt Thực Hồi Quang',
};

export interface CardCatalogEntry {
  type: CardType;
  name: string;
  englishName: string;
  expansion: ExpansionId;
  count: number;
  summary: string;
  detail: string;
}

export const CARD_CATALOG: readonly CardCatalogEntry[] = [
  {
    type: 'exploding',
    name: CARD_NAMES.exploding,
    englishName: 'Exploding Kitten',
    expansion: 'base',
    count: CARD_COUNTS.exploding,
    summary: 'Rút phải sẽ nổ ngay',
    detail:
      'Nếu bạn rút trúng lá này và không có Gỡ Bom / Mèo Xác Sống (hoặc Mèo Cảm Tử) trên tay, bạn bị nổ tung và loại khỏi ván ngay lập tức.',
  },
  {
    type: 'defuse',
    name: CARD_NAMES.defuse,
    englishName: 'Defuse',
    expansion: 'base',
    count: CARD_COUNTS.defuse,
    summary: 'Gỡ Mèo Nổ và giấu lại vào chồng bài',
    detail:
      'Khi rút phải Mèo Nổ, Gỡ Bom tự kích hoạt để cứu bạn và cho phép bạn bí mật nhét lại Mèo Nổ vào bất kỳ vị trí nào trong chồng rút. Không chặn được Mèo Sập Nguồn đang ngửa.',
  },
  {
    type: 'attack',
    name: CARD_NAMES.attack,
    englishName: 'Attack (x2)',
    expansion: 'base',
    count: CARD_COUNTS.attack,
    summary: 'Kết thúc lượt & +2 lượt cho người kế',
    detail:
      'Kết thúc lượt ngay mà không cần rút bài. Người chơi kế tiếp phải chơi 2 lượt liên tiếp (cộng dồn nếu họ đánh tiếp Tấn Công).',
  },
  {
    type: 'skip',
    name: CARD_NAMES.skip,
    englishName: 'Skip',
    expansion: 'base',
    count: CARD_COUNTS.skip,
    summary: 'Bỏ qua 1 lượt không cần rút',
    detail:
      'Kết thúc ngay 1 lượt hiện tại mà không rút bài. Nếu đang chịu nhiều lượt từ Tấn Công, lá này chỉ giảm đi 1 lượt.',
  },
  {
    type: 'favor',
    name: CARD_NAMES.favor,
    englishName: 'Favor',
    expansion: 'base',
    count: CARD_COUNTS.favor,
    summary: 'Bắt 1 người tự chọn đưa bạn 1 lá',
    detail:
      'Chọn một người chơi khác còn sống; họ phải tự chọn 1 lá bài trên tay đưa cho bạn.',
  },
  {
    type: 'shuffle',
    name: CARD_NAMES.shuffle,
    englishName: 'Shuffle',
    expansion: 'base',
    count: CARD_COUNTS.shuffle,
    summary: 'Xáo trộn chồng rút',
    detail:
      'Xáo ngẫu nhiên toàn bộ chồng bài rút hiện tại. Rất hữu ích sau khi ai đó vừa gài Mèo Nổ lên đầu.',
  },
  {
    type: 'future',
    name: CARD_NAMES.future,
    englishName: 'See the Future (x3)',
    expansion: 'base',
    count: CARD_COUNTS.future,
    summary: 'Xem bí mật 3 lá trên cùng',
    detail:
      'Xem riêng 3 lá bài trên cùng của chồng rút theo đúng thứ tự mà không làm thay đổi vị trí của chúng.',
  },
  {
    type: 'nope',
    name: CARD_NAMES.nope,
    englishName: 'Nope',
    expansion: 'base',
    count: CARD_COUNTS.nope,
    summary: 'Chặn mọi hành động trừ Mèo Nổ / Gỡ Bom',
    detail:
      'Đánh bất cứ lúc nào trong khung chờ để hủy hành động vừa đánh (kể cả đánh đè lên một lá Không! khác). Khi bật Zombie Kittens, người đã chết cũng đánh được Không!.',
  },
  {
    type: 'imploding',
    name: CARD_NAMES.imploding,
    englishName: 'Imploding Kitten',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.imploding,
    summary: 'Lần 1 lật ngửa nhét lại; lần 2 nổ thẳng không gỡ được',
    detail:
      'Lần đầu rút phải khi đang úp: không nổ, lật ngửa lá bài rồi bí mật nhét lại vào chồng rút (không mất Gỡ Bom). Khi đã ngửa lên đầu chồng rút, ai rút phải sẽ nổ ngay lập tức — Gỡ Bom KHÔNG thể cứu!',
  },
  {
    type: 'reverse',
    name: CARD_NAMES.reverse,
    englishName: 'Reverse',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.reverse,
    summary: 'Đảo chiều vòng chơi & kết thúc 1 lượt không rút',
    detail:
      'Đảo ngược chiều đánh bài (xuôi ↔ ngược kim đồng hồ) và kết thúc 1 lượt hiện tại của bạn mà không cần rút bài.',
  },
  {
    type: 'drawBottom',
    name: CARD_NAMES.drawBottom,
    englishName: 'Draw from the Bottom',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.drawBottom,
    summary: 'Kết thúc lượt bằng cách rút lá dưới đáy chồng',
    detail:
      'Kết thúc lượt của bạn nhưng rút lá dưới cùng của chồng rút thay vì lá trên cùng (vẫn có thể trúng Mèo Nổ hoặc Mèo Sập Nguồn).',
  },
  {
    type: 'targetedAttack',
    name: CARD_NAMES.targetedAttack,
    englishName: 'Targeted Attack (x2)',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.targetedAttack,
    summary: 'Chỉ định 1 người bất kỳ chịu +2 lượt',
    detail:
      'Kết thúc lượt không cần rút và chuyển lượt ngay tới người bạn chọn (bất kỳ ai còn sống), buộc họ đi 2 lượt (hoặc cộng dồn nếu bạn đang chịu nhiều lượt).',
  },
  {
    type: 'alterFuture',
    name: CARD_NAMES.alterFuture,
    englishName: 'Alter the Future (x3)',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.alterFuture,
    summary: 'Xem và sắp xếp lại 3 lá trên cùng',
    detail:
      'Xem bí mật 3 lá trên cùng của chồng rút và sắp xếp lại thứ tự của chúng theo ý muốn trước khi trả về đỉnh chồng bài.',
  },
  {
    type: 'streaking',
    name: CARD_NAMES.streaking,
    englishName: 'Streaking Kitten',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.streaking,
    summary: 'Giữ bí mật tối đa 1 lá Mèo Nổ trên tay mà không nổ',
    detail:
      'Khi cầm lá này trên tay, bạn có thể giữ bí mật 1 lá Mèo Nổ mà không bị nổ. Nếu bị mất Mèo Cảm Tử hoặc rút thêm lá Mèo Nổ thứ 2, bom sẽ kích nổ ngay!',
  },
  {
    type: 'superSkip',
    name: CARD_NAMES.superSkip,
    englishName: 'Super Skip',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.superSkip,
    summary: 'Bỏ qua TOÀN BỘ các lượt phải đi không cần rút',
    detail:
      'Kết thúc ngay toàn bộ số lượt bạn đang phải chơi (kể cả khi đang bị chồng nhiều lá Tấn Công) mà không cần rút bất kỳ lá nào.',
  },
  {
    type: 'seeFuture5',
    name: CARD_NAMES.seeFuture5,
    englishName: 'See the Future (x5)',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.seeFuture5,
    summary: 'Xem bí mật 5 lá trên cùng',
    detail:
      'Xem riêng 5 lá bài trên cùng của chồng rút theo đúng thứ tự hiện tại.',
  },
  {
    type: 'alterFuture5',
    name: CARD_NAMES.alterFuture5,
    englishName: 'Alter the Future (x5)',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.alterFuture5,
    summary: 'Xem và sắp xếp lại 5 lá trên cùng',
    detail:
      'Xem bí mật tối đa 5 lá trên cùng của chồng rút và tự do sắp xếp lại thứ tự của chúng.',
  },
  {
    type: 'swapTopBottom',
    name: CARD_NAMES.swapTopBottom,
    englishName: 'Swap Top and Bottom',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.swapTopBottom,
    summary: 'Đổi chỗ lá trên cùng và lá dưới đáy chồng rút',
    detail:
      'Hoán đổi vị trí giữa lá trên cùng và lá dưới cùng của chồng rút mà không cần xem.',
  },
  {
    type: 'catomicBomb',
    name: CARD_NAMES.catomicBomb,
    englishName: 'Catomic Bomb',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.catomicBomb,
    summary: 'Đưa toàn bộ Mèo Nổ lên đầu & kết thúc 1 lượt',
    detail:
      'Gom tất cả Mèo Nổ còn lại trong chồng rút đặt lên trên cùng, xáo phần bài còn lại bên dưới, rồi kết thúc 1 lượt của bạn mà không cần rút.',
  },
  {
    type: 'curseCatButt',
    name: CARD_NAMES.curseCatButt,
    englishName: 'Curse of the Cat Butt',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.curseCatButt,
    summary: 'Làm 1 người bị mù bài cho tới khi họ rút bài',
    detail:
      'Chọn 1 người chơi khác: bài trên tay họ bị xáo trộn và úp kín. Khi mù, họ không thể đánh Không!, chỉ có thể đánh mù từng lá. Lời nguyền hết khi họ rút 1 lá.',
  },
  {
    type: 'garbageCollection',
    name: CARD_NAMES.garbageCollection,
    englishName: 'Garbage Collection',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.garbageCollection,
    summary: 'Mọi người (kể cả bạn) bỏ 1 lá vào chồng rút rồi xáo',
    detail:
      'Mỗi người chơi còn bài trên tay đều phải chọn 1 lá đưa vào chồng rút, sau đó toàn bộ chồng rút được xáo trộn.',
  },
  {
    type: 'mark',
    name: CARD_NAMES.mark,
    englishName: 'Mark',
    expansion: 'streaking',
    count: STREAKING_CARD_COUNTS.mark,
    summary: 'Lật ngửa công khai ngẫu nhiên 1 lá trên tay đối thủ',
    detail:
      'Chọn 1 người chơi khác: chọn ngẫu nhiên 1 lá bài trên tay họ để lật ngửa công khai cho cả bàn nhìn thấy cho tới khi lá đó rời khỏi tay họ.',
  },
  {
    type: 'towerOfPower',
    name: CARD_NAMES.towerOfPower,
    englishName: 'Tower of Power',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.towerOfPower,
    summary: 'Đội vương miện 6 lá đỡ đòn (không thể bị Không!)',
    detail:
      'Không thể bị chặn bởi Không!. Bạn nhận 6 lá dự trữ bí mật trên vương miện; mọi hành động Xin Xỏ / cướp bài nhắm vào bạn sẽ rút ngẫu nhiên từ vương miện thay vì bài trên tay bạn.',
  },
  {
    type: 'potluck',
    name: CARD_NAMES.potluck,
    englishName: 'Potluck',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.potluck,
    summary: 'Mọi người lần lượt đặt 1 lá lên đỉnh chồng rút',
    detail:
      'Bắt đầu từ bạn theo vòng chơi, mỗi người chơi còn bài trên tay lần lượt chọn bí mật 1 lá đặt lên đỉnh chồng rút.',
  },
  {
    type: 'illTakeThat',
    name: CARD_NAMES.illTakeThat,
    englishName: "I'll Take That",
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.illTakeThat,
    summary: 'Cướp lá bài tiếp theo mà đối thủ rút được',
    detail:
      'Gắn trước mặt 1 người chơi khác: lần tới khi họ rút bài, lá rút được sẽ chuyển thẳng sang tay bạn (kể cả là Mèo Nổ thì bạn là người phải xử lý!).',
  },
  {
    type: 'shareFuture',
    name: CARD_NAMES.shareFuture,
    englishName: 'Share the Future (x3)',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.shareFuture,
    summary: 'Sắp xếp 3 lá trên cùng rồi cho người kế xem',
    detail:
      'Xem và sắp xếp lại 3 lá trên cùng của chồng rút, sau đó người chơi kế tiếp cũng được nhìn thấy 3 lá sau khi bạn xếp xong.',
  },
  {
    type: 'bury',
    name: CARD_NAMES.bury,
    englishName: 'Bury',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.bury,
    summary: 'Rút xem lá trên cùng rồi bí mật chôn lại chồng rút',
    detail:
      'Kết thúc lượt bằng cách xem lá trên cùng và tự chọn vị trí chôn lại vào chồng rút. Không thể dùng khi đang bị gắn Tớ Lấy Lá Đó.',
  },
  {
    type: 'personalAttack',
    name: CARD_NAMES.personalAttack,
    englishName: 'Personal Attack (x3)',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.personalAttack,
    summary: 'Tự nhận thêm thành 3 lượt liên tiếp',
    detail:
      'Chơi lên chính bạn: bạn phải đi 3 lượt liên tiếp (hoặc cộng thêm 3 lượt vào số lượt hiện còn).',
  },
  {
    type: 'zombieKitten',
    name: CARD_NAMES.zombieKitten,
    englishName: 'Zombie Kitten',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.zombieKitten,
    summary: 'Gỡ Mèo Nổ và bắt buộc hồi sinh 1 người đã chết',
    detail:
      'Dùng thay Gỡ Bom khi rút phải Mèo Nổ: giữ mạng, bí mật nhét lại bom vào chồng rút, và nếu đang có người chết thì bạn PHẢI chọn hồi sinh 1 người quay lại bàn!',
  },
  {
    type: 'feedTheDead',
    name: CARD_NAMES.feedTheDead,
    englishName: 'Feed the Dead',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.feedTheDead,
    summary: 'Mọi người còn sống đưa 1 lá cho 1 người đã chết',
    detail:
      'Chọn 1 người chơi đã chết: tất cả người chơi còn sống đều phải chọn 1 lá bài trên tay đưa cho người đó.',
  },
  {
    type: 'clone',
    name: CARD_NAMES.clone,
    englishName: 'Clone',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.clone,
    summary: 'Sao chép hiệu ứng của lá trên cùng chồng bỏ',
    detail:
      'Đánh lá này để biến thành và kích hoạt đúng hiệu ứng của lá hành động vừa nằm trên đỉnh chồng bỏ.',
  },
  {
    type: 'digDeeper',
    name: CARD_NAMES.digDeeper,
    englishName: 'Dig Deeper',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.digDeeper,
    summary: 'Xem lá trên cùng: giữ lấy hoặc bỏ qua để rút lá thứ 2',
    detail:
      'Xem bí mật lá trên cùng rồi chọn: lấy lá đó để kết thúc lượt, hoặc giữ nguyên nó trên đỉnh và rút bắt buộc lá kế tiếp bên dưới.',
  },
  {
    type: 'graveRobber',
    name: CARD_NAMES.graveRobber,
    englishName: 'Grave Robber',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.graveRobber,
    summary: 'Mọi người đã chết nộp 1 lá vào chồng rút rồi xáo',
    detail:
      'Tất cả người chơi đã chết còn bài trên tay đều phải chọn 1 lá bỏ vào chồng rút, sau đó chồng rút được xáo trộn.',
  },
  {
    type: 'attackDead',
    name: CARD_NAMES.attackDead,
    englishName: 'Attack of the Dead',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.attackDead,
    summary: 'Tấn công người kế bằng 3 lượt × số người đã chết',
    detail:
      'Kết thúc lượt không cần rút; người kế tiếp phải đi số lượt bằng 3 × số người chơi đang chết (tối thiểu 2 lượt nếu chưa ai chết). Cộng dồn được.',
  },
  {
    type: 'clairvoyance',
    name: CARD_NAMES.clairvoyance,
    englishName: 'Clairvoyance',
    expansion: 'zombie',
    count: ZOMBIE_CARD_COUNTS.clairvoyance,
    summary: '[NGAY LẬP TỨC] Nhìn lén vị trí người khác vừa nhét Mèo Nổ',
    detail:
      'Đánh bất cứ lúc nào (kể cả khi bạn đã chết!) khi đối thủ đang gỡ bom / Mèo Sập Nguồn để nhìn thấy chính xác vị trí họ vừa nhét bom vào chồng rút.',
  },
  // === CUSTOM CHUNG (26) ===
  {
    type: 'heavenlyInferno',
    name: CARD_NAMES.heavenlyInferno,
    englishName: 'Burn 50% Safe Deck',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.heavenlyInferno,
    summary: 'Thiêu hủy 50% số lá không phải bom trong chồng rút',
    detail:
      'Chọn ngẫu nhiên và đốt bỏ hoàn toàn một nửa (làm tròn xuống) số lá không phải bom còn lại trong chồng rút. Không thể bị sao chép bởi Bắc Minh Đoạt Ảnh.',
  },
  {
    type: 'megaBomb',
    name: CARD_NAMES.megaBomb,
    englishName: 'Mega Bomb (Bom+)',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.megaBomb,
    summary: '[BOM+] Ai bốc phải khiến cả bàn bỏ Gỡ Bom hoặc nổ tung',
    detail:
      'Không chia vào tay đầu ván. Khi có người bốc trúng, tất cả người chơi còn sống đều phải bỏ 1 Gỡ Bom / Mèo Xác Sống để sống sót — ai không có sẽ nổ tung ngay lập tức!',
  },
  {
    type: 'qiDispersion',
    name: CARD_NAMES.qiDispersion,
    englishName: 'Qi Dispersion Trap',
    expansion: 'trap',
    count: CUSTOM_TRAP_COUNTS.qiDispersion,
    summary: '[BẪY RÚT] Mất ngẫu nhiên 2 lá; không đủ 2 lá phải rút tiếp',
    detail:
      'Kích hoạt ngay khi rút, không thể chặn bằng Không!. Hủy ngẫu nhiên 2 lá trên tay bạn (tránh đốt Gỡ Bom nếu còn lá khác). Nếu trên tay ít hơn 2 lá, mất trắng tay bài và buộc phải rút tiếp.',
  },
  {
    type: 'exposedHand',
    name: CARD_NAMES.exposedHand,
    englishName: 'Exposed Hand Trap',
    expansion: 'trap',
    count: CUSTOM_TRAP_COUNTS.exposedHand,
    summary: '[BẪY RÚT] Lật ngửa công khai toàn bộ bài trên tay 2 vòng',
    detail:
      'Kích hoạt ngay khi rút, không thể chặn bằng Không!. Toàn bộ bài trên tay bạn bị lật ngửa công khai cho cả bàn thấy trong 2 vòng chơi.',
  },
  {
    type: 'choiceTrap',
    name: CARD_NAMES.choiceTrap,
    englishName: 'Choice Trap',
    expansion: 'trap',
    count: CUSTOM_TRAP_COUNTS.choiceTrap,
    summary: '[BẪY RÚT] Chọn bỏ 1 Gỡ Bom hoặc bỏ hết bài còn lại trừ Gỡ Bom',
    detail:
      'Kích hoạt ngay khi rút, không thể chặn bằng Không!. Chọn bỏ 1 Gỡ Bom (nếu có), hoặc vứt bỏ toàn bộ các lá bài khác trên tay (giữ lại các lá Gỡ Bom).',
  },
  {
    type: 'discardTwoRandom',
    name: CARD_NAMES.discardTwoRandom,
    englishName: 'Discard 2 Random',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.discardTwoRandom,
    summary: 'Hủy ngẫu nhiên 2 lá trên tay 1 đối thủ',
    detail:
      'Chọn 1 người chơi khác còn sống: hệ thống tự động hủy bỏ ngẫu nhiên tối đa 2 lá bài trên tay họ vào chồng bỏ.',
  },
  {
    type: 'drawToFive',
    name: CARD_NAMES.drawToFive,
    englishName: 'Draw Until 5',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.drawToFive,
    summary: 'Bốc bài liên tục cho tới khi trên tay đủ 5 lá',
    detail:
      'Nếu trên tay có ít hơn 5 lá, lần lượt rút bài từ đỉnh chồng rút cho tới khi đủ đúng 5 lá (dừng ngay nếu rút trúng Bom hoặc Bẫy Rút). Không kết thúc lượt.',
  },
  {
    type: 'drawThreePutOneBottom',
    name: CARD_NAMES.drawThreePutOneBottom,
    englishName: 'Draw 3 Put 1 Bottom',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.drawThreePutOneBottom,
    summary: 'Rút 3 lá rồi chọn 1 lá đặt xuống đáy chồng bài (kể cả bom)',
    detail:
      'Rút tạm 3 lá trên cùng chồng rút xem riêng (bom chưa phát nổ ngay), chọn 1 lá bất kỳ đặt xuống đáy chồng rút và giữ 2 lá còn lại (xử lý bom/bẫy nếu giữ lại).',
  },
  {
    type: 'luckyDefuse',
    name: CARD_NAMES.luckyDefuse,
    englishName: 'Lucky Defuse',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.luckyDefuse,
    summary: 'Gỡ Mèo Nổ rồi trao lại lá này cho 1 người chơi khác',
    detail:
      'Dùng thay Gỡ Bom khi rút phải Mèo Nổ: cứu bạn, nhét lại Mèo Nổ vào chồng rút, rồi trao lá Phúc Duyên Chân Kinh này sang tay 1 người chơi khác còn sống.',
  },
  {
    type: 'greedyTrade',
    name: CARD_NAMES.greedyTrade,
    englishName: 'Greedy Trade',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.greedyTrade,
    summary: 'Đưa đối thủ 1 lá trên tay bạn để đòi lại 2 lá từ họ',
    detail:
      'Chọn 1 đối thủ còn sống và trao cho họ 1 lá bạn chọn; đổi lại, họ buộc phải chọn 2 lá trên tay đưa ngược lại cho bạn (hoặc 1 lá nếu chỉ còn 1).',
  },
  {
    type: 'divinePower',
    name: CARD_NAMES.divinePower,
    englishName: 'Divine Power 4-in-1',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.divinePower,
    summary: 'Chọn 1 trong 4: Tấn Công x3, Soi Bài x4, Bỏ Lượt x2 hoặc Không!',
    detail:
      'Lá vạn năng cho phép chọn Tấn Công x3 (+3 lượt), Soi Bài x4 (xem 4 lá đầu), Bỏ Lượt x2 (né tối đa 2 lượt), hoặc đánh ngay trong khung chờ như Không!.',
  },
  {
    type: 'countdown',
    name: CARD_NAMES.countdown,
    englishName: 'Countdown',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.countdown,
    summary: 'Cả bàn lần lượt bốc bài liên tục tới khi có 1 người dính bom',
    detail:
      'Từ người kế tiếp theo chiều vòng chơi, tất cả người chơi còn sống lần lượt rút 1 lá liên tục cho tới khi có 1 người rút trúng Bom.',
  },
  {
    type: 'randomSteal',
    name: CARD_NAMES.randomSteal,
    englishName: 'Random Steal',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.randomSteal,
    summary: 'Cướp ngẫu nhiên 1 lá từ tay 1 người chơi khác',
    detail:
      'Chọn 1 người chơi khác còn sống có bài trên tay và rút ngẫu nhiên 1 lá của họ về tay bạn.',
  },
  {
    type: 'counterNope',
    name: CARD_NAMES.counterNope,
    englishName: 'Counter-Nope',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.counterNope,
    summary: '[NGAY LẬP TỨC] Bỏ thêm 1 lá trên tay để chặn chiêu, khóa Không! thường',
    detail:
      'Kích hoạt bất cứ lúc nào trong cửa sổ Không!: bỏ thêm 1 lá khác trên tay (không phải Bom) để hủy hành động vừa đánh hoặc phá lá Không! của đối thủ. Không thể bị chặn lại bởi Không! thông thường hay một lá Chặn Tầng 2 khác.',
  },
  {
    type: 'instantDraw',
    name: CARD_NAMES.instantDraw,
    englishName: 'Instant Draw',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.instantDraw,
    summary: '[NGAY LẬP TỨC] Rút ngay 1 lá bài bất cứ lúc nào',
    detail:
      'Đánh bất kỳ thời điểm nào (kể cả ngoài lượt) để lập tức rút 1 lá trên cùng chồng rút về tay (vẫn xử lý bom/bẫy nếu trúng). Không kết thúc lượt.',
  },
  {
    type: 'mulliganSelf',
    name: CARD_NAMES.mulliganSelf,
    englishName: 'Self Mulligan',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.mulliganSelf,
    summary: 'Bỏ toàn bộ bài trên tay và rút lại đúng số lá tương ứng',
    detail:
      'Vứt bỏ toàn bộ các lá bài còn lại trên tay bạn vào chồng bỏ, sau đó rút lại đúng bấy nhiêu lá mới từ đỉnh chồng rút (dừng ngay nếu gặp Bom/Bẫy).',
  },
  {
    type: 'reflect',
    name: CARD_NAMES.reflect,
    englishName: 'Reflect',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.reflect,
    summary: '[NGAY LẬP TỨC] Phản ngược hiệu ứng lá đối thủ nhắm lên bạn',
    detail:
      'Đánh trong khung phản ứng khi người khác vừa dùng lá nhắm trực tiếp vào bạn: toàn bộ hiệu ứng dội ngược lại chính người vừa ra chiêu.',
  },
  {
    type: 'lootCorpse',
    name: CARD_NAMES.lootCorpse,
    englishName: 'Corpse Looter',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.lootCorpse,
    summary: '[NGAY LẬP TỨC] Khi có người nổ tung, cướp ngay 2 lá trên tay họ',
    detail:
      'Đánh ngay sau khi 1 người chơi khác bị nổ để cướp ngẫu nhiên 2 lá bài từ tay nạn nhân về tay bạn.',
  },
  {
    type: 'freeze',
    name: CARD_NAMES.freeze,
    englishName: 'Freeze',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.freeze,
    summary: 'Bắt 1 người chơi khác phải bỏ qua lượt kế tiếp của họ',
    detail:
      'Chọn 1 người chơi khác còn sống để đóng băng: khi vòng chơi tới lượt kế tiếp của họ, họ bị bỏ qua toàn bộ lượt đó rồi băng tự tan.',
  },
  {
    type: 'halveRandomHand',
    name: CARD_NAMES.halveRandomHand,
    englishName: 'Halve Random Player',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.halveRandomHand,
    summary: 'Hủy ngẫu nhiên một nửa số bài của 1 người chơi ngẫu nhiên',
    detail:
      'Chọn ngẫu nhiên 1 người chơi khác còn sống và hủy ngẫu nhiên một nửa số bài trên tay họ (làm tròn lên) vào chồng bỏ.',
  },
  {
    type: 'sacrificeDefuse',
    name: CARD_NAMES.sacrificeDefuse,
    englishName: 'Sacrifice Defuse',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.sacrificeDefuse,
    summary: 'Gỡ bom bằng cách hy sinh lá này cùng 2 lá khác trên tay',
    detail:
      'Dùng khi rút phải Mèo Nổ: bỏ lá này cùng 2 lá bất kỳ khác trên tay để hóa giải Mèo Nổ và bí mật nhét lại bom vào chồng rút.',
  },
  {
    type: 'mulliganAll',
    name: CARD_NAMES.mulliganAll,
    englishName: 'Global Mulligan',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.mulliganAll,
    summary: 'Toàn bộ người chơi bỏ hết tay bài và rút lại đúng số lượng cũ',
    detail:
      'Mọi người chơi còn sống bỏ sạch bài vào chồng bỏ, sau đó từ bạn theo chiều vòng chơi mỗi người lần lượt rút lại đúng số lá tương ứng.',
  },
  {
    type: 'buryAllDefuses',
    name: CARD_NAMES.buryAllDefuses,
    englishName: 'Bury All Defuses',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.buryAllDefuses,
    summary: 'Mọi người chơi nhét toàn bộ Gỡ Bom trên tay vào lại chồng rút',
    detail:
      'Toàn bộ người chơi còn sống (kể cả bạn) trả toàn bộ các lá Gỡ Bom trên tay về lại chồng rút, sau đó xáo đều chồng rút.',
  },
  {
    type: 'inspectHand',
    name: CARD_NAMES.inspectHand,
    englishName: 'Inspect Hand',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.inspectHand,
    summary: 'Chọn 1 người chơi để xem toàn bộ bài trên tay họ',
    detail:
      'Chọn 1 người chơi khác còn sống để xem bí mật toàn bộ các lá bài hiện có trên tay họ (chỉ mình bạn nhìn thấy).',
  },
  {
    type: 'counterSteal',
    name: CARD_NAMES.counterSteal,
    englishName: 'Counter Steal',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.counterSteal,
    summary: '[NGAY LẬP TỨC] Khi bị cướp bài, cướp ngược lại 2 lá từ kẻ đó',
    detail:
      'Kích hoạt ngay sau khi có đối thủ cướp bài từ tay bạn: bạn lập tức rút ngẫu nhiên 2 lá bài từ tay kẻ vừa trộm mình.',
  },
  {
    type: 'guardedSteal',
    name: CARD_NAMES.guardedSteal,
    englishName: 'Guarded Steal',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.guardedSteal,
    summary: 'Cướp ngẫu nhiên 2 lá sau khi đối thủ chọn giấu đi 2 lá',
    detail:
      'Chọn 1 đối thủ còn sống: họ chọn bí mật tối đa 2 lá để bảo vệ, sau đó bạn rút ngẫu nhiên tối đa 2 lá từ phần bài còn lại của họ.',
  },
  // === HỆ TUYỆT CẢNH (5) ===
  {
    type: 'noDefuseNope',
    name: CARD_NAMES.noDefuseNope,
    englishName: 'Nope+ (No Defuse)',
    expansion: 'noDefuse',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseNope,
    summary: '[TUYỆT CẢNH · NGAY LẬP TỨC] Chặn hành động, không thể bị Không! chặn',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Hủy hành động vừa đánh và không thể bị chặn lại bởi lá Không! thông thường hay Tuyệt Chuyển Tinh Di.',
  },
  {
    type: 'noDefuseSteal',
    name: CARD_NAMES.noDefuseSteal,
    englishName: 'Steal+ (No Defuse)',
    expansion: 'noDefuse',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseSteal,
    summary: '[TUYỆT CẢNH] Cướp ngẫu nhiên 2 lá từ 1 đối thủ',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Chọn 1 đối thủ còn sống và rút ngẫu nhiên 2 lá bài từ tay họ về tay bạn.',
  },
  {
    type: 'noDefuseAttack',
    name: CARD_NAMES.noDefuseAttack,
    englishName: 'Attack+ (No Defuse)',
    expansion: 'noDefuse',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseAttack,
    summary: '[TUYỆT CẢNH] Tự chọn rút từ 1 đến 5 lá bài từ chồng rút',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Chọn một số từ 1 đến 5 rồi rút đúng số lá đó từ đỉnh chồng rút (dừng ngay nếu trúng bom/bẫy).',
  },
  {
    type: 'noDefuseFuture',
    name: CARD_NAMES.noDefuseFuture,
    englishName: 'See Future+ (No Defuse)',
    expansion: 'noDefuse',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseFuture,
    summary: '[TUYỆT CẢNH] Xem 5 lá đầu chồng rút và chọn bỏ tùy ý (trừ bom)',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Xem 5 lá trên cùng chồng rút, hủy bỏ tùy ý các lá không phải bom, phần còn lại giữ nguyên thứ tự.',
  },
  {
    type: 'noDefuseRescue',
    name: CARD_NAMES.noDefuseRescue,
    englishName: 'Rescue (No Defuse)',
    expansion: 'noDefuse',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseRescue,
    summary: '[TUYỆT CẢNH] Khi bốc bom, chọn 1 người để mượn Gỡ Bom dùng ngay',
    detail:
      'Kích hoạt khi bạn rút Mèo Nổ và không có Gỡ Bom: chọn 1 người chơi còn sống; nếu họ có Gỡ Bom thì buộc phải đưa bạn gỡ ngay, ngược lại bạn nổ!',
  },
  // === HỆ TÀN THỦ (5) ===
  {
    type: 'lowHandNope',
    name: CARD_NAMES.lowHandNope,
    englishName: 'Nope++ (Low Hand)',
    expansion: 'lowHand',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandNope,
    summary: '[TÀN THỦ · NGAY LẬP TỨC] Chặn MỌI THỨ, kể cả Bom lẫn Gỡ Bom!',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Chặn mọi hành động, Nope+, thậm chí hủy pha Gỡ Bom của đối thủ (khiến họ phải gỡ lại hoặc nổ ngay).',
  },
  {
    type: 'lowHandAttack',
    name: CARD_NAMES.lowHandAttack,
    englishName: 'Attack++ (Low Hand)',
    expansion: 'lowHand',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandAttack,
    summary: '[TÀN THỦ] Bốc tới khi bằng người nhiều bài nhất (bom tự trả chồng)',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Rút liên tục tới khi bằng số bài người nhiều bài nhất bàn; nếu rút trúng Bom thì tự trả ngẫu nhiên lại chồng rút.',
  },
  {
    type: 'lowHandFuture',
    name: CARD_NAMES.lowHandFuture,
    englishName: 'See Future++ (Low Hand)',
    expansion: 'lowHand',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandFuture,
    summary: '[TÀN THỦ] Xem 3 lá đầu và biết chính xác vị trí mọi lá bom',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Xem bí mật 3 lá trên cùng chồng rút đồng thời hiển thị chính xác vị trí của tất cả lá Bom trong chồng rút.',
  },
  {
    type: 'lowHandSkip',
    name: CARD_NAMES.lowHandSkip,
    englishName: 'Skip++ (Low Hand)',
    expansion: 'lowHand',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandSkip,
    summary: '[TÀN THỦ] Bỏ hết bài còn lại để bỏ qua tương ứng từng đó lượt',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá (còn ít nhất 1 lá khác). Vứt sạch X lá còn lại trên tay để bỏ qua ngay X lượt (phần dư bảo lưu cho lượt sau).',
  },
  {
    type: 'lowHandDefuse',
    name: CARD_NAMES.lowHandDefuse,
    englishName: 'Defuse++ (Low Hand)',
    expansion: 'lowHand',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandDefuse,
    summary: '[TÀN THỦ] Gỡ bom rồi rút thêm 4 lá an toàn (dính bom trả về chồng)',
    detail:
      'Kích hoạt khi rút Mèo Nổ và trên tay ít hơn 4 lá: hóa giải bom, nhét bom vào chồng rút rồi rút thêm 4 lá bài an toàn (trúng bom tự trả về chồng).',
  },
  // === HỆ MÔI TRƯỜNG — TRẬN PHÁP (9) ===
  {
    type: 'envBottomDraw',
    name: CARD_NAMES.envBottomDraw,
    englishName: 'Bottom Draw Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envBottomDraw,
    summary: '[MÔI TRƯỜNG] Toàn bàn mặc định rút bài từ đáy chồng rút',
    detail:
      'Mọi lượt rút bài thường đều lấy lá đáy chồng rút; riêng Hải Để Lao Nguyệt (drawBottom) đảo ngược thành rút đỉnh. Không kết thúc lượt.',
  },
  {
    type: 'envOpenTop',
    name: CARD_NAMES.envOpenTop,
    englishName: 'Open Top Deck Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envOpenTop,
    summary: '[MÔI TRƯỜNG] Lá trên cùng chồng rút luôn lật ngửa công khai',
    detail:
      'Lá bài trên đỉnh chồng rút luôn hiển thị công khai cho cả bàn nhìn thấy (kể cả Mèo Nổ, Bom+ và Bẫy Rút). Không kết thúc lượt.',
  },
  {
    type: 'envSilentValley',
    name: CARD_NAMES.envSilentValley,
    englishName: '1 Action/Turn Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envSilentValley,
    summary: '[MÔI TRƯỜNG] Mỗi lượt chỉ được đánh tối đa 1 lá hành động',
    detail:
      'Mỗi người chỉ đánh tối đa 1 lá chủ động trong 1 lượt (không tính phản ứng, gỡ bom và đánh lá Môi Trường khác để phá trận).',
  },
  {
    type: 'envFrozenSanctum',
    name: CARD_NAMES.envFrozenSanctum,
    englishName: 'No Steal Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envFrozenSanctum,
    summary: '[MÔI TRƯỜNG] Cấm toàn bộ hành động cướp bài và xin bài',
    detail:
      'Khóa toàn bộ các lá và combo lấy bài từ tay đối thủ (Hấp Tinh, Diệu Thủ, bộ 2/3 mèo, Cướp Bóc, Tham Lam, Cướp+...) cho tới khi bị thay thế.',
  },
  {
    type: 'envHandLimit',
    name: CARD_NAMES.envHandLimit,
    englishName: 'Max 5 Hand Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envHandLimit,
    summary: '[MÔI TRƯỜNG] Cuối mỗi lượt chỉ được giữ tối đa 5 lá trên tay',
    detail:
      'Cuối lượt mỗi người chơi, nếu tay bài vượt quá 5 lá (không tính Kim Chung Trạo), buộc phải chọn vứt bỏ bài cho tới khi còn đúng 5 lá.',
  },
  {
    type: 'envShuffleOnDraw',
    name: CARD_NAMES.envShuffleOnDraw,
    englishName: 'Shuffle On Draw Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envShuffleOnDraw,
    summary: '[MÔI TRƯỜNG] Mỗi khi có người bốc bài, chồng rút tự xáo lại',
    detail:
      'Ngay sau mỗi lần bất kỳ ai rút 1 lá khỏi chồng rút, phần còn lại của chồng rút lập tức bị xáo ngẫu nhiên và xóa mọi soi bài cũ.',
  },
  {
    type: 'envDiscardTax',
    name: CARD_NAMES.envDiscardTax,
    englishName: 'Action Discard Tax Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envDiscardTax,
    summary: '[MÔI TRƯỜNG] Mỗi khi dùng 1 lá hành động phải bỏ thêm 1 lá khác',
    detail:
      'Đánh bài hành động chủ động buộc phải chọn vứt thêm 1 lá khác vào chồng bỏ (miễn thuế cho Gỡ Bom, Phản Ứng và lá Môi Trường khác).',
  },
  {
    type: 'envTripleDraw',
    name: CARD_NAMES.envTripleDraw,
    englishName: 'Triple Draw Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envTripleDraw,
    summary: '[MÔI TRƯỜNG] Cuối mỗi lượt rút bài phải rút 3 lá thay vì 1 lá',
    detail:
      'Khi kết thúc lượt bằng rút bài thường, người chơi phải rút liên tiếp 3 lá (dừng ngay nếu trúng bom). Các lá rút đặc biệt vẫn chỉ rút 1 lá.',
  },
  {
    type: 'envEndlessDungeon',
    name: CARD_NAMES.envEndlessDungeon,
    englishName: 'Endless Dungeon Env',
    expansion: 'environment',
    count: ENVIRONMENT_COUNTS.envEndlessDungeon,
    summary: '[MÔI TRƯỜNG] Đầu mỗi lượt tung xúc xắc: 1–3 được đánh, 4–6 chỉ được rút bài',
    detail:
      'Đầu mỗi lượt của bất kỳ người chơi nào, hệ thống tự động tung xúc xắc (1–6). Ra 1–3 được đánh bài bình thường; ra 4–6 bị khóa hành động chủ động trong lượt đó, chỉ được rút bài kết thúc lượt (Gỡ Bom và phản ứng ngoài lượt vẫn dùng được).',
  },
  // === MỞ RỘNG MỚI: BẪY, HÀNH ĐỘNG & ĐẤU TRƯỜNG (6) ===
  {
    type: 'trapSwapPoorest',
    name: CARD_NAMES.trapSwapPoorest,
    englishName: 'Swap Poorest Trap',
    expansion: 'trap',
    count: CUSTOM_TRAP_COUNTS.trapSwapPoorest,
    summary: '[BẪY RÚT] Đổi toàn bộ tay bài với người ít bài nhất bàn',
    detail:
      'Không chia vào tay khởi đầu, tự kích hoạt khi rút phải và không bị Không! chặn. Kết thúc lượt và hoán đổi toàn bộ tay bài của bạn với người còn sống giữ ít bài nhất bàn (nếu chính bạn đang ít bài nhất thì bẫy tự vỡ vô hại).',
  },
  {
    type: 'trapMutualWipe',
    name: CARD_NAMES.trapMutualWipe,
    englishName: 'Mutual Wipe Trap',
    expansion: 'trap',
    count: CUSTOM_TRAP_COUNTS.trapMutualWipe,
    summary: '[BẪY RÚT] Hủy toàn bộ bài của bản thân và 1 người chơi ngẫu nhiên',
    detail:
      'Không chia vào tay khởi đầu, tự kích hoạt khi rút phải và không bị Không! chặn. Lập tức hủy toàn bộ bài trên tay bạn và 1 người chơi khác còn sống ngẫu nhiên vào chồng bỏ, rồi kết thúc lượt.',
  },
  {
    type: 'massRevive',
    name: CARD_NAMES.massRevive,
    englishName: 'Mass Revive',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.massRevive,
    summary: 'Hồi sinh toàn bộ người chơi đã chết quay lại ván đấu',
    detail:
      'Chỉ dùng khi trên bàn có ít nhất 1 người chơi đã bị loại. Toàn bộ người chơi đã chết lập tức hồi sinh quay lại bàn (ai có 0 lá sẽ được phát thêm 2 lá an toàn từ chồng rút).',
  },
  {
    type: 'randomAttack',
    name: CARD_NAMES.randomAttack,
    englishName: 'Random Attack (x2)',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.randomAttack,
    summary: 'Kết thúc lượt & tấn công ngẫu nhiên 1 người chơi +2 lượt',
    detail:
      'Kết thúc lượt hiện tại không cần rút bài. Hệ thống chọn ngẫu nhiên 1 người chơi khác còn sống trên bàn để dồn ngay +2 lượt (cộng dồn nếu đang chịu nhiều lượt).',
  },
  {
    type: 'birthdayGift',
    name: CARD_NAMES.birthdayGift,
    englishName: 'Birthday Gift',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.birthdayGift,
    summary: 'Lật lá đầu chồng bốc; ai giữ lá giống hệt phải nộp hết cho bạn',
    detail:
      'Rút lá đầu tiên trên đỉnh chồng rút và lật công khai. Mọi đối thủ còn sống đang cầm lá cùng loại trên tay đều buộc phải nộp hết bản sao đó (trừ Mèo Nổ) cho bạn. Nếu lá rút là Bom/Bẫy, bạn vẫn phải xử lý ngay sau khi lật.',
  },
  {
    type: 'rpsAllIn',
    name: CARD_NAMES.rpsAllIn,
    englishName: 'RPS All-In Duel',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.rpsAllIn,
    summary: 'Solo Kéo–Búa–Bao cược toàn bộ tay bài với 1 đối thủ',
    detail:
      'Chọn 1 người chơi còn sống để đấu Kéo–Búa–Bao bí mật 1 hiệp (hòa đấu lại ngay). Thắng đoạt toàn bộ tay bài đối thủ; thua phải giao nộp toàn bộ tay bài của mình cho đối thủ.',
  },
  // === HỆ NGHI THỨC — RITUAL (10) ===
  {
    type: 'ritualSupremeOrder',
    name: CARD_NAMES.ritualSupremeOrder,
    englishName: 'Ritual: Supreme Order',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualSupremeOrder,
    summary: '[NGHI THỨC] Tự động sống sót an toàn qua 5 lượt của bản thân',
    detail:
      'Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế). Bạn nhận ấn Chí Tôn trong 5 lượt của bản thân: gặp mọi loại Bom đều tự động miễn tử sống sót và bí mật nhét lại bom mà không mất Gỡ Bom.',
  },
  {
    type: 'ritualEqualizeCurse',
    name: CARD_NAMES.ritualEqualizeCurse,
    englishName: 'Ritual: Equalize Curse',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualEqualizeCurse,
    summary: '[NGHI THỨC] Ép mọi đối thủ bỏ bài xuống bằng đúng số bài của bạn',
    detail:
      'Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế). Đếm số bài Nghi Thức còn lại trên tay bạn: tất cả đối thủ còn sống phải tự chọn vứt bớt bài sao cho tay họ không vượt quá số bài đó.',
  },
  {
    type: 'ritualForbiddenSeal',
    name: CARD_NAMES.ritualForbiddenSeal,
    englishName: 'Ritual: Forbidden Seal',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualForbiddenSeal,
    summary: '[NGHI THỨC] Xóa vĩnh viễn 1 loại lá hành động khỏi ván đấu',
    detail:
      'Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế). Chọn 1 loại lá bất kỳ (không chọn Bom hoặc Gỡ Bom): toàn bộ bản sao của lá đó trên tay mọi người lẫn trong chồng rút bị xóa vĩnh viễn tới hết ván.',
  },
  {
    type: 'ritualTribute',
    name: CARD_NAMES.ritualTribute,
    englishName: 'Ritual: Imperial Tribute',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualTribute,
    summary: '[NGHI THỨC] Soi toàn bộ tay từng đối thủ và chọn lấy 1 lá mỗi người',
    detail:
      'Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế). Lần lượt xem toàn bộ tay bài từng đối thủ còn sống và chọn lấy 1 lá mỗi người (tối đa 1 Gỡ Bom cả lượt; riêng đối đầu 1v1 được lấy 2 lá từ đối thủ).',
  },
  {
    type: 'ritualSoulPurge',
    name: CARD_NAMES.ritualSoulPurge,
    englishName: 'Ritual: Soul Purge',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualSoulPurge,
    summary: '[NGHI THỨC] Thu gom toàn bộ bài còn sót của mọi người đã chết',
    detail:
      'Chỉ kích hoạt khi có người đã chết còn bài trên tay. Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế) rồi gom toàn bộ tay bài của tất cả người chơi đã chết về tay bạn.',
  },
  {
    type: 'ritualUndeadShield',
    name: CARD_NAMES.ritualUndeadShield,
    englishName: 'Ritual: Undead Shield',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualUndeadShield,
    summary: '[NGHI THỨC] Hồi sinh 1 người chết làm Tử Sĩ đỡ đòn nổ thay bạn 1 lần',
    detail:
      'Chỉ dùng khi có ít nhất 1 người đã chết. Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế) để hồi sinh 1 người chết (phát 3 lá an toàn) làm Tử Sĩ: lần tới bạn dính Bom không gỡ được, Tử Sĩ sẽ nổ thay bạn!',
  },
  {
    type: 'ritualDecay',
    name: CARD_NAMES.ritualDecay,
    englishName: 'Ritual: Blood Decay',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualDecay,
    summary: '[NGHI THỨC] Hiến tế X lá, dồn ngay +X lượt lên 1 đối thủ chỉ định',
    detail:
      'Hiến tế toàn bộ X lá không phải Nghi Thức trên tay (nếu không có lá nào để hiến tế vẫn dồn tối thiểu +1 lượt). Kết thúc lượt không cần rút bài và chỉ định 1 đối thủ còn sống gánh ngay số lượt đó (cộng dồn nếu bạn đang chịu nhiều lượt).',
  },
  {
    type: 'ritualAscension',
    name: CARD_NAMES.ritualAscension,
    englishName: 'Ritual: Phoenix Ascension',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualAscension,
    summary: '[NGHI THỨC / CỨU] Gỡ bom bằng hiến tế X lá rồi rút bù X lá an toàn',
    detail:
      'Tự kích hoạt thay Gỡ Bom khi rút phải Mèo Nổ: hiến tế toàn bộ X lá không phải Nghi Thức trên tay để hóa giải bom, bí mật nhét bom lại rồi rút bù X lá an toàn (nếu chỉ có Nghi Thức thì gỡ bom với 0 hiến tế và không rút bù).',
  },
  {
    type: 'ritualSoulLink',
    name: CARD_NAMES.ritualSoulLink,
    englishName: 'Ritual: Soul Link',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualSoulLink,
    summary: '[NGHI THỨC] Trói 2 người chơi 3 vòng: 1 người nổ, người kia chết theo',
    detail:
      'Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế). Chọn 2 người chơi còn sống trên bàn để liên kết linh hồn trong 3 vòng: nếu 1 người bị nổ chết thì người kia lập tức nổ chết theo!',
  },
  {
    type: 'ritualUltimate',
    name: CARD_NAMES.ritualUltimate,
    englishName: 'Ritual: Ultimate Recall',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualUltimate,
    summary: '[NGHI THỨC] Thu hồi toàn bộ lá Nghi Thức trong chồng bỏ lên tay',
    detail:
      'Chỉ dùng khi trong chồng bỏ đang có ít nhất 1 lá Nghi Thức khác. Hiến tế toàn bộ bài không phải Nghi Thức trên tay (nếu chỉ có Nghi Thức vẫn đánh được, 0 hiến tế) rồi thu hồi toàn bộ các lá thuộc Hệ Nghi Thức đang nằm trong chồng bỏ về tay bạn.',
  },
  {
    type: 'ritualSecretArt',
    name: CARD_NAMES.ritualSecretArt,
    englishName: 'Ritual: Secret Art',
    expansion: 'ritual',
    count: CUSTOM_RITUAL_COUNTS.ritualSecretArt,
    summary: '[NGHI THỨC] Hiến tế X lá thường (≥1), trao lá này cho 1 địch và cướp tối đa X lá ngẫu nhiên của họ',
    detail:
      'Cần ít nhất 1 lá không phải Nghi Thức/Bom trên tay để hiến tế. Hiến tế toàn bộ X lá đó, trao chính lá Nghi Thức: Tuyệt Học này sang tay 1 đối thủ và cướp ngẫu nhiên tối đa X lá từ tay họ (tránh vòng lặp cướp vô tận).',
  },
  // === HỆ ĐỎ ĐEN — CASINO (5) ===
  {
    type: 'gambleBronzeAllIn',
    name: CARD_NAMES.gambleBronzeAllIn,
    englishName: 'Bronze All-In Dice',
    expansion: 'gamble',
    count: CUSTOM_GAMBLE_COUNTS.gambleBronzeAllIn,
    summary: 'Cược sạch tay bài, tung xúc xắc: 4–6 nhận gấp đôi bài chức năng; 1–3 mất trắng',
    detail:
      'Cần có ít nhất 1 lá khác trên tay. Tung xúc xắc 1–6: ra 4–6 nhận thêm đúng số lá chức năng bằng số bài đang cầm (bỏ qua Bom/Bẫy/Mèo thường); ra 1–3 vứt sạch bài trên tay vào chồng bỏ.',
  },
  {
    type: 'gambleSilverAllIn',
    name: CARD_NAMES.gambleSilverAllIn,
    englishName: 'Silver All-In Dice',
    expansion: 'gamble',
    count: CUSTOM_GAMBLE_COUNTS.gambleSilverAllIn,
    summary: 'Cược sạch tay (≥2 lá): 5–6 nhận 1 Gỡ Bom + gấp đôi bài; 1–4 mất trắng & +1 lượt',
    detail:
      'Cần có ít nhất 2 lá khác trên tay. Tung xúc xắc 1–6: ra 5–6 nhận ngay 1 Gỡ Bom (ưu tiên từ chồng bỏ) cộng bài chức năng đủ gấp đôi số đã cược; ra 1–4 mất sạch tay bài và tự nhận thêm +1 lượt.',
  },
  {
    type: 'gambleMagicDice',
    name: CARD_NAMES.gambleMagicDice,
    englishName: 'Yin-Yang Magic Dice',
    expansion: 'gamble',
    count: CUSTOM_GAMBLE_COUNTS.gambleMagicDice,
    summary: 'Chọn Tài (4–6) hoặc Xỉu (1–3): đoán đúng đẩy +2 lượt; sai mất 1 lá & +1 lượt',
    detail:
      'Chọn Tài (4–6) hoặc Xỉu (1–3) và 1 đối thủ rồi tung xúc xắc 1–6. Đoán đúng: qua lượt và đẩy +2 lượt cho đối thủ; đoán sai: mất ngẫu nhiên 1 lá trên tay và tự nhận thêm +1 lượt.',
  },
  {
    type: 'gambleDefuseCoin',
    name: CARD_NAMES.gambleDefuseCoin,
    englishName: 'Heads-or-Tails Defuse',
    expansion: 'gamble',
    count: CUSTOM_GAMBLE_COUNTS.gambleDefuseCoin,
    summary: '[NGAY LẬP TỨC] Dùng thay Gỡ Bom tung xu 50/50: thắng gỡ bom, thua nổ ngay',
    detail:
      'Tự kích hoạt thay Gỡ Bom khi rút phải Mèo Nổ nếu không còn Gỡ Bom thường. Tung đồng xu 50/50 công khai: ra Ngửa (Thắng) thì gỡ bom và giấu lại an toàn; ra Sấp (Thua) thì nổ ngay lập tức!',
  },
  {
    type: 'gambleDiceDuel',
    name: CARD_NAMES.gambleDiceDuel,
    englishName: 'Golden Dice Duel',
    expansion: 'gamble',
    count: CUSTOM_GAMBLE_COUNTS.gambleDiceDuel,
    summary: 'Chọn 2 người so xúc xắc: thắng cướp 2 lá của kẻ thua; hòa cả hai rút 1 lá',
    detail:
      'Chọn 2 người chơi còn sống bất kỳ (có thể gồm cả bạn) để tung xúc xắc 1–6. Người điểm cao hơn cướp ngẫu nhiên 2 lá từ tay người kia; nếu hòa điểm thì cả hai phải rút ngay 1 lá từ chồng rút.',
  },
  // === HỆ HỬNG ĐÔNG — DAWN (7) ===
  {
    type: 'dawnMorning',
    name: CARD_NAMES.dawnMorning,
    englishName: 'Dawn: First Light',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnMorning,
    summary: 'Xem 5 lá đầu chồng rút, lấy 1–3 lá tùy ý',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Xem bí mật 5 lá trên đỉnh chồng rút và chọn lấy từ 1 đến 3 lá tùy ý về tay (xử lý Bom/Bẫy nếu lấy phải); các lá còn lại giữ nguyên thứ tự đặt về đỉnh chồng rút.',
  },
  {
    type: 'dawnClarity',
    name: CARD_NAMES.dawnClarity,
    englishName: 'Dawn: Radiant Tribute',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnClarity,
    summary: 'Mọi đối thủ tự chọn 1 lá đưa cho bạn',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Tất cả người chơi khác còn sống và còn bài trên tay đều phải tự chọn 1 lá bài đưa cho bạn.',
  },
  {
    type: 'dawnSunbathe',
    name: CARD_NAMES.dawnSunbathe,
    englishName: 'Dawn: Sunbathe',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnSunbathe,
    summary: 'Chọn bốc tối đa 3 lá bất kỳ từ chồng bỏ',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Mở chồng bài bỏ và chọn lấy tối đa 3 lá bất kỳ về tay bạn.',
  },
  {
    type: 'dawnSolarPower',
    name: CARD_NAMES.dawnSolarPower,
    englishName: 'Dawn: Solar Energy',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnSolarPower,
    summary: 'Rút an toàn đủ 10 lá rồi bỏ 2 lá',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Rút an toàn cho tới khi trên tay đủ 10 lá (gặp Bom hoặc Bẫy sẽ bỏ qua và trả lại ngẫu nhiên vào chồng rút, không kích hoạt), sau đó bạn tự chọn bỏ 2 lá vào chồng bỏ.',
  },
  {
    type: 'dawnShiningLight',
    name: CARD_NAMES.dawnShiningLight,
    englishName: 'Dawn: Guiding Light',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnShiningLight,
    summary: 'Lấy 1 lá Hửng Đông từ chồng rút & chồng bỏ',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Tìm và rút 1 lá thuộc hệ Hửng Đông bất kỳ trong chồng bài rút (nếu có, sau đó xáo chồng rút) và 1 lá thuộc hệ Hửng Đông bất kỳ trong chồng bài bỏ (nếu có).',
  },
  {
    type: 'dawnScorchedEarth',
    name: CARD_NAMES.dawnScorchedEarth,
    englishName: 'Dawn: Scorched Earth',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnScorchedEarth,
    summary: 'Phá môi trường hiện tại, bốc 1 môi trường từ chồng bỏ',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Xóa bỏ lá Môi Trường đang hiệu lực trên sân vào chồng bỏ, sau đó chọn bốc 1 lá Môi Trường khác đang nằm trong chồng bỏ về tay (nếu có).',
  },
  {
    type: 'dawnSolarShield',
    name: CARD_NAMES.dawnSolarShield,
    englishName: 'Dawn: Solar Shield',
    expansion: 'dawn',
    count: CUSTOM_DAWN_COUNTS.dawnSolarShield,
    summary: 'Miễn nhiễm nổ bom trong 1 vòng chơi',
    detail:
      'Chỉ đánh khi là lá đầu tiên trong lượt. Bạn nhận Khiên Thái Dương trong 1 vòng chơi (cho tới đầu lượt kế tiếp của bạn): gặp Bom trong thời gian này tự động miễn tử sống sót và bí mật nhét lại bom mà không mất Gỡ Bom.',
  },
  // === HỆ CHẠNG VẠNG — DUSK (7) ===
  {
    type: 'duskBloodMoon',
    name: CARD_NAMES.duskBloodMoon,
    englishName: 'Dusk: Blood Moon',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskBloodMoon,
    summary: 'Tự hủy 2 lá; mọi địch mất ngẫu nhiên 2 lá',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Bạn tự chọn hủy 2 lá bài trên tay mình, đồng thời tất cả người chơi khác còn sống bị hủy ngẫu nhiên tối đa 2 lá bài trên tay vào chồng bỏ.',
  },
  {
    type: 'duskMoonfall',
    name: CARD_NAMES.duskMoonfall,
    englishName: 'Dusk: Moonfall',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskMoonfall,
    summary: 'Qua lượt và dồn +2 lượt lên mọi địch',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Kết thúc lượt hiện tại của bạn mà không cần rút bài; tất cả người chơi khác còn sống đều bị cộng thêm +2 lượt khi tới lượt họ.',
  },
  {
    type: 'duskEclipseBlind',
    name: CARD_NAMES.duskEclipseBlind,
    englishName: 'Dusk: Total Eclipse',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskEclipseBlind,
    summary: 'Gây mù toàn bộ người chơi khác còn sống',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Tất cả người chơi khác còn sống đều bị xáo và úp mù toàn bộ bài trên tay (không thể đánh Không!, chỉ đánh mù từng lá; hết mù khi họ rút 1 lá).',
  },
  {
    type: 'duskHazyMoon',
    name: CARD_NAMES.duskHazyMoon,
    englishName: 'Dusk: Hazy Moon',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskHazyMoon,
    summary: 'Lật 5 lá đỉnh, cả bàn lần lượt chọn 1 lá',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Lật công khai 5 lá trên đầu chồng rút cho cả bàn cùng xem; bắt đầu từ bạn theo chiều vòng chơi, mỗi người chơi còn sống lần lượt chọn 1 lá trong 5 lá đó về tay (xử lý Bom/Bẫy nếu chọn phải; các lá còn dư trả về đỉnh chồng rút).',
  },
  {
    type: 'duskMoonlightGuide',
    name: CARD_NAMES.duskMoonlightGuide,
    englishName: 'Dusk: Moonlight Guide',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskMoonlightGuide,
    summary: '1 địch lộ toàn bộ tay và nộp mỗi người 1 lá',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Chọn 1 đối thủ còn sống: toàn bộ bài trên tay họ bị lật ngửa công khai, đồng thời họ buộc phải đưa cho tất cả người chơi khác còn sống mỗi người 1 lá bài (tới khi đủ hoặc hết bài).',
  },
  {
    type: 'duskWaterMoon',
    name: CARD_NAMES.duskWaterMoon,
    englishName: 'Dusk: Water Moon',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskWaterMoon,
    summary: 'Cướp ngẫu nhiên 1 lá của mọi đối thủ',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Bạn rút ngẫu nhiên 1 lá bài từ tay của tất cả người chơi khác còn sống có bài trên tay.',
  },
  {
    type: 'duskLunarRecall',
    name: CARD_NAMES.duskLunarRecall,
    englishName: 'Dusk: Lunar Recall',
    expansion: 'dusk',
    count: CUSTOM_DUSK_COUNTS.duskLunarRecall,
    summary: 'Chọn bốc tối đa 3 lá Chạng Vạng từ chồng bỏ',
    detail:
      'Chỉ đánh khi đã đánh ít nhất 1 lá khác trong lượt. Mở chồng bài bỏ và chọn lấy tối đa 3 lá thuộc hệ Chạng Vạng về tay bạn (không lấy lại chính lá vừa đánh).',
  },
];

export const ALL_CARD_TYPES = Object.keys(CARD_NAMES) as CardType[];

export const CARD_SUMMARIES: Record<CardType, string> = Object.fromEntries(
  CARD_CATALOG.map((entry) => [entry.type, entry.summary]),
) as Record<CardType, string>;

export function createBaseDeck(): Card[] {
  const deck: Card[] = [];
  let nextId = 1;
  for (const type of Object.keys(CARD_COUNTS) as BaseCardType[]) {
    const count = CARD_COUNTS[type];
    for (let i = 0; i < count; i++) {
      deck.push({ id: nextId++, type });
    }
  }
  return deck;
}

export function createImplodingCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const type of Object.keys(IMPLODING_CARD_COUNTS) as ImplodingCardType[]) {
    const count = IMPLODING_CARD_COUNTS[type];
    for (let i = 0; i < count; i++) {
      cards.push({
        id: nextId++,
        type,
        ...(type === 'imploding' ? { faceUp: false } : {}),
      });
    }
  }
  return cards;
}

export function createStreakingCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const type of Object.keys(STREAKING_CARD_COUNTS) as StreakingCardType[]) {
    const count = STREAKING_CARD_COUNTS[type];
    for (let i = 0; i < count; i++) {
      cards.push({ id: nextId++, type });
    }
  }
  cards.push({ id: nextId++, type: 'exploding' });
  return cards;
}

export function createBarkingCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const type of Object.keys(BARKING_CARD_COUNTS) as BarkingCardType[]) {
    const count = BARKING_CARD_COUNTS[type];
    for (let i = 0; i < count; i++) {
      cards.push({ id: nextId++, type });
    }
  }
  return cards;
}

export function createTowerStashCards(startId: number): Card[] {
  const stashTypes: CardType[] = ['skip', 'future', 'shuffle', 'favor', 'attack', 'nope'];
  return stashTypes.map((type, idx) => ({ id: startId + idx, type }));
}

export function createZombieCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const type of Object.keys(ZOMBIE_CARD_COUNTS) as ZombieCardType[]) {
    const count = ZOMBIE_CARD_COUNTS[type];
    for (let i = 0; i < count; i++) {
      cards.push({ id: nextId++, type });
    }
  }
  return cards;
}

function buildCardsFromCounts(
  counts: Record<string, number>,
  startId: number,
): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const [type, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i++) {
      cards.push({ id: nextId++, type: type as CardType });
    }
  }
  return cards;
}

export function createCustomGeneralCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_GENERAL_COUNTS, startId);
}

export function createTrapCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_TRAP_COUNTS, startId);
}

export function createRitualCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_RITUAL_COUNTS, startId);
}

export function createGambleCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_GAMBLE_COUNTS, startId);
}

export function createNoDefuseCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_NO_DEFUSE_COUNTS, startId);
}

export function createLowHandCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_LOW_HAND_COUNTS, startId);
}

export function createEnvironmentCards(startId: number): Card[] {
  return buildCardsFromCounts(ENVIRONMENT_COUNTS, startId);
}

export function createDawnCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_DAWN_COUNTS, startId);
}

export function createDuskCards(startId: number): Card[] {
  return buildCardsFromCounts(CUSTOM_DUSK_COUNTS, startId);
}

export function createCustomCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  for (const builder of [
    createCustomGeneralCards,
    createTrapCards,
    createRitualCards,
    createGambleCards,
    createNoDefuseCards,
    createLowHandCards,
    createEnvironmentCards,
    createDawnCards,
    createDuskCards,
  ]) {
    const batch = builder(nextId);
    cards.push(...batch);
    nextId += batch.length;
  }
  return cards;
}
