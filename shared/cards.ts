import type {
  Card,
  CardType,
  CustomGeneralCardType,
  CustomLowHandCardType,
  CustomNoDefuseCardType,
  EnvironmentType,
} from './types.ts';

export const CAT_TYPES: readonly CardType[] = [
  'cat1',
  'cat2',
  'cat3',
  'cat4',
  'cat5',
] as const;

export type BaseCardType =
  | 'exploding'
  | 'defuse'
  | 'attack'
  | 'skip'
  | 'favor'
  | 'shuffle'
  | 'future'
  | 'nope'
  | 'cat1'
  | 'cat2'
  | 'cat3'
  | 'cat4'
  | 'cat5';

export type ImplodingCardType =
  | 'imploding'
  | 'reverse'
  | 'drawBottom'
  | 'feral'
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
  | 'barking'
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
  attack: 4,
  skip: 4,
  favor: 4,
  shuffle: 4,
  future: 5,
  nope: 5,
  cat1: 4,
  cat2: 4,
  cat3: 4,
  cat4: 4,
  cat5: 4,
};

export const IMPLODING_CARD_COUNTS: Record<ImplodingCardType, number> = {
  imploding: 1,
  reverse: 4,
  drawBottom: 4,
  feral: 4,
  targetedAttack: 3,
  alterFuture: 4,
};

export const STREAKING_CARD_COUNTS: Record<StreakingCardType, number> = {
  streaking: 1,
  superSkip: 1,
  seeFuture5: 1,
  alterFuture5: 1,
  swapTopBottom: 3,
  catomicBomb: 1,
  curseCatButt: 2,
  garbageCollection: 1,
  mark: 3,
};

export const BARKING_CARD_COUNTS: Record<BarkingCardType, number> = {
  barking: 2,
  towerOfPower: 1,
  potluck: 2,
  illTakeThat: 4,
  shareFuture: 2,
  bury: 2,
  personalAttack: 4,
};

export const ZOMBIE_CARD_COUNTS: Record<ZombieCardType, number> = {
  zombieKitten: 5,
  feedTheDead: 2,
  clone: 3,
  digDeeper: 4,
  graveRobber: 1,
  attackDead: 3,
  clairvoyance: 3,
};

export const CUSTOM_GENERAL_COUNTS: Record<CustomGeneralCardType, number> = {
  heavenlyInferno: 1,
  megaBomb: 1,
  qiDispersion: 2,
  exposedHand: 2,
  choiceTrap: 2,
  discardTwoRandom: 2,
  drawToFive: 2,
  drawThreePutOneBottom: 2,
  luckyDefuse: 2,
  greedyTrade: 2,
  divinePower: 2,
  countdown: 1,
  randomSteal: 3,
  counterNope: 2,
  instantDraw: 3,
  mulliganSelf: 2,
  reflect: 2,
  lootCorpse: 2,
  freeze: 2,
  halveRandomHand: 2,
  sacrificeDefuse: 2,
  mulliganAll: 1,
  buryAllDefuses: 1,
  inspectHand: 2,
  counterSteal: 2,
  guardedSteal: 2,
};

export const CUSTOM_NO_DEFUSE_COUNTS: Record<CustomNoDefuseCardType, number> = {
  noDefuseNope: 2,
  noDefuseSteal: 2,
  noDefuseAttack: 2,
  noDefuseFuture: 2,
  noDefuseRescue: 2,
};

export const CUSTOM_LOW_HAND_COUNTS: Record<CustomLowHandCardType, number> = {
  lowHandNope: 1,
  lowHandAttack: 2,
  lowHandFuture: 2,
  lowHandSkip: 2,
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
]);

export const EXCLUDE_FROM_STARTING_HAND: ReadonlySet<CardType> = new Set<CardType>([
  'exploding',
  'imploding',
  'megaBomb',
  'qiDispersion',
  'exposedHand',
  'choiceTrap',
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
]);

export const STEAL_ACTION_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  'favor',
  'illTakeThat',
  'randomSteal',
  'guardedSteal',
  'greedyTrade',
  'noDefuseSteal',
]);

export const TAX_EXEMPT_CARD_TYPES: ReadonlySet<CardType> = new Set<CardType>([
  ...DEFUSE_LIKE_TYPES,
  ...ENVIRONMENT_TYPES,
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
]);

export const CARD_NAMES: Record<CardType, string> = {
  exploding: 'Tẩu Hỏa Nhập Ma',
  defuse: 'Cửu Dương Chân Kinh',
  attack: 'Lưu Tinh Trảm Nguyệt',
  skip: 'Lăng Ba Vi Bộ',
  favor: 'Hấp Tinh Đại Pháp',
  shuffle: 'Bát Quái Mê Trận',
  future: 'Thiên Nhãn Thông',
  nope: 'Đẩu Chuyển Tinh Di',
  cat1: 'Liên Hoa Kiếm Ý',
  cat2: 'Thanh Long Đao Pháp',
  cat3: 'Phượng Vũ Cửu Thiên',
  cat4: 'Bạch Hổ Trảo Công',
  cat5: 'Huyền Vũ Thần Chưởng',
  imploding: 'Hắc Ám Ma Hỏa',
  reverse: 'Thái Cực Đảo Càn Khôn',
  drawBottom: 'Hải Để Lao Nguyệt',
  feral: 'Vô Chiêu Thắng Hữu Chiêu',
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
  barking: 'Sư Tử Hống',
  towerOfPower: 'Kim Chung Trạo',
  potluck: 'Anh Hùng Tụ Nghĩa',
  illTakeThat: 'Diệu Thủ Không Không',
  shareFuture: 'Truyền Âm Nhập Mật',
  bury: 'Mai Hoa Ẩn Tích',
  personalAttack: 'Thất Thương Quyền',
  zombieKitten: 'Cửu Chuyển Hoàn Hồn',
  feedTheDead: 'Truyền Công Tục Mệnh',
  clone: 'Bắc Minh Phục Chế',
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
  countdown: 'Vô Thường Đếm Ngược',
  randomSteal: 'Tiện Thủ Khiên Dương',
  counterNope: 'Phá Chuyển Càn Khôn',
  instantDraw: 'Tốc Thủ Thám Nang',
  mulliganSelf: 'Tẩy Tủy Dịch Cân',
  reflect: 'Càn Khôn Đại Na Di',
  lootCorpse: 'Hôi Hỏa Đả Kiếp',
  freeze: 'Hàn Băng Chưởng',
  halveRandomHand: 'Vô Ảnh Phá Công',
  sacrificeDefuse: 'Huyết Tế Hoán Mệnh',
  mulliganAll: 'Càn Khôn Tái Tạo',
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
  lowHandDefuse: 'Tàn Thủ: Phượng Hoàng Tái Sinh',
  // === HỆ MÔI TRƯỜNG (8) ===
  envBottomDraw: 'Hải Để Huyền Cảnh',
  envOpenTop: 'Thiên Cơ Quan Tượng Đài',
  envSilentValley: 'Tĩnh Tâm Cốc',
  envFrozenSanctum: 'Hàn Băng Tuyệt Địa',
  envHandLimit: 'Cửu Trọng Thiên Áp',
  envShuffleOnDraw: 'Vô Tận Bát Quái Trận',
  envDiscardTax: 'Huyết Lệ Đoạn Nhai',
  envTripleDraw: 'Vạn Kiếp Lôi Trì',
};

export interface CardCatalogEntry {
  type: CardType;
  name: string;
  englishName: string;
  expansion: 'base' | 'imploding' | 'streaking' | 'barking' | 'zombie' | 'custom';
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
      'Nếu bạn rút trúng lá này và không có Gỡ Bom / Mèo Xác Sống (hoặc Mèo Chạy Rông) trên tay, bạn bị nổ tung và loại khỏi ván ngay lập tức.',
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
    type: 'cat1',
    name: CARD_NAMES.cat1,
    englishName: 'Tacocat',
    expansion: 'base',
    count: CARD_COUNTS.cat1,
    summary: 'Ghép bộ 2 / 3 / 5 lá',
    detail:
      'Không có tác dụng khi đánh lẻ. Đánh 2 lá giống nhau để rút ngẫu nhiên 1 lá của người khác; 3 lá giống để gọi tên lá; 5 lá mèo khác nhau để lấy 1 lá từ chồng bỏ.',
  },
  {
    type: 'cat2',
    name: CARD_NAMES.cat2,
    englishName: 'Catermelon',
    expansion: 'base',
    count: CARD_COUNTS.cat2,
    summary: 'Ghép bộ 2 / 3 / 5 lá',
    detail:
      'Lá mèo thường dùng để ghép bộ 2 lá giống nhau, 3 lá giống nhau, hoặc đủ bộ 5 lá khác nhau.',
  },
  {
    type: 'cat3',
    name: CARD_NAMES.cat3,
    englishName: 'Rainbow-Ralphing Cat',
    expansion: 'base',
    count: CARD_COUNTS.cat3,
    summary: 'Ghép bộ 2 / 3 / 5 lá',
    detail:
      'Lá mèo thường dùng để ghép bộ 2 lá giống nhau, 3 lá giống nhau, hoặc đủ bộ 5 lá khác nhau.',
  },
  {
    type: 'cat4',
    name: CARD_NAMES.cat4,
    englishName: 'Beard Cat',
    expansion: 'base',
    count: CARD_COUNTS.cat4,
    summary: 'Ghép bộ 2 / 3 / 5 lá',
    detail:
      'Lá mèo thường dùng để ghép bộ 2 lá giống nhau, 3 lá giống nhau, hoặc đủ bộ 5 lá khác nhau.',
  },
  {
    type: 'cat5',
    name: CARD_NAMES.cat5,
    englishName: 'Hairy Potato Cat',
    expansion: 'base',
    count: CARD_COUNTS.cat5,
    summary: 'Ghép bộ 2 / 3 / 5 lá',
    detail:
      'Lá mèo thường dùng để ghép bộ 2 lá giống nhau, 3 lá giống nhau, hoặc đủ bộ 5 lá khác nhau.',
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
    type: 'feral',
    name: CARD_NAMES.feral,
    englishName: 'Feral Cat',
    expansion: 'imploding',
    count: IMPLODING_CARD_COUNTS.feral,
    summary: 'Lá mèo vạn năng để ghép bộ 2 / 3 / 5',
    detail:
      'Thay thế được bất kỳ loại mèo thường nào khi ghép bộ 2 lá, 3 lá hoặc 5 lá mèo khác nhau (không thay được lá hành động).',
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
      'Khi cầm lá này trên tay, bạn có thể giữ bí mật 1 lá Mèo Nổ mà không bị nổ. Nếu bị mất Mèo Chạy Rông hoặc rút thêm lá Mèo Nổ thứ 2, bom sẽ kích nổ ngay!',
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
    type: 'barking',
    name: CARD_NAMES.barking,
    englishName: 'Barking Kitten',
    expansion: 'barking',
    count: BARKING_CARD_COUNTS.barking,
    summary: 'Gọi lá Mèo Sủa thứ 2; người kia mất Gỡ Bom hoặc nổ',
    detail:
      'Đặt trước mặt chờ người giữ lá Mèo Sủa còn lại. Nếu ai đó đang cầm hoặc đặt Mèo Sủa thứ 2, người đó lập tức phải bỏ 1 Gỡ Bom (hoặc Mèo Xác Sống) để sống sót — nếu không sẽ nổ ngay!',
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
      'Chọn ngẫu nhiên và đốt bỏ hoàn toàn một nửa (làm tròn xuống) số lá không phải bom còn lại trong chồng rút. Không thể bị sao chép bởi Bắc Minh Phục Chế.',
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
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.qiDispersion,
    summary: '[BẪY RÚT] Mất ngẫu nhiên 2 lá; không đủ 2 lá phải rút tiếp',
    detail:
      'Kích hoạt ngay khi rút, không thể chặn bằng Không!. Hủy ngẫu nhiên 2 lá trên tay bạn (tránh đốt Gỡ Bom nếu còn lá khác). Nếu trên tay ít hơn 2 lá, mất trắng tay bài và buộc phải rút tiếp.',
  },
  {
    type: 'exposedHand',
    name: CARD_NAMES.exposedHand,
    englishName: 'Exposed Hand Trap',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.exposedHand,
    summary: '[BẪY RÚT] Lật ngửa công khai toàn bộ bài trên tay 2 vòng',
    detail:
      'Kích hoạt ngay khi rút, không thể chặn bằng Không!. Toàn bộ bài trên tay bạn bị lật ngửa công khai cho cả bàn thấy trong 2 vòng chơi.',
  },
  {
    type: 'choiceTrap',
    name: CARD_NAMES.choiceTrap,
    englishName: 'Choice Trap',
    expansion: 'custom',
    count: CUSTOM_GENERAL_COUNTS.choiceTrap,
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
    summary: '[NGAY LẬP TỨC] Chỉ chặn lá Không! và không thể bị chặn lại',
    detail:
      'Kích hoạt trong khung phản ứng khi có người vừa đánh Không!. Hủy bỏ lá Không! đó ngay lập tức và không thể bị chặn lại bởi lá Không! thông thường.',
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
    expansion: 'custom',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseNope,
    summary: '[TUYỆT CẢNH · NGAY LẬP TỨC] Chặn hành động, không thể bị Không! chặn',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Hủy hành động vừa đánh và không thể bị chặn lại bởi lá Không! thông thường hay Phá Chuyển Càn Khôn.',
  },
  {
    type: 'noDefuseSteal',
    name: CARD_NAMES.noDefuseSteal,
    englishName: 'Steal+ (No Defuse)',
    expansion: 'custom',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseSteal,
    summary: '[TUYỆT CẢNH] Cướp ngẫu nhiên 2 lá từ 1 đối thủ',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Chọn 1 đối thủ còn sống và rút ngẫu nhiên 2 lá bài từ tay họ về tay bạn.',
  },
  {
    type: 'noDefuseAttack',
    name: CARD_NAMES.noDefuseAttack,
    englishName: 'Attack+ (No Defuse)',
    expansion: 'custom',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseAttack,
    summary: '[TUYỆT CẢNH] Tự chọn rút từ 1 đến 5 lá bài từ chồng rút',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Chọn một số từ 1 đến 5 rồi rút đúng số lá đó từ đỉnh chồng rút (dừng ngay nếu trúng bom/bẫy).',
  },
  {
    type: 'noDefuseFuture',
    name: CARD_NAMES.noDefuseFuture,
    englishName: 'See Future+ (No Defuse)',
    expansion: 'custom',
    count: CUSTOM_NO_DEFUSE_COUNTS.noDefuseFuture,
    summary: '[TUYỆT CẢNH] Xem 5 lá đầu chồng rút và chọn bỏ tùy ý (trừ bom)',
    detail:
      'Chỉ đánh khi trên tay không có Gỡ Bom. Xem 5 lá trên cùng chồng rút, hủy bỏ tùy ý các lá không phải bom, phần còn lại giữ nguyên thứ tự.',
  },
  {
    type: 'noDefuseRescue',
    name: CARD_NAMES.noDefuseRescue,
    englishName: 'Rescue (No Defuse)',
    expansion: 'custom',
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
    expansion: 'custom',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandNope,
    summary: '[TÀN THỦ · NGAY LẬP TỨC] Chặn MỌI THỨ, kể cả Bom lẫn Gỡ Bom!',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Chặn mọi hành động, Nope+, thậm chí hủy pha Gỡ Bom của đối thủ (khiến họ phải gỡ lại hoặc nổ ngay).',
  },
  {
    type: 'lowHandAttack',
    name: CARD_NAMES.lowHandAttack,
    englishName: 'Attack++ (Low Hand)',
    expansion: 'custom',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandAttack,
    summary: '[TÀN THỦ] Bốc tới khi bằng người nhiều bài nhất (bom tự trả chồng)',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Rút liên tục tới khi bằng số bài người nhiều bài nhất bàn; nếu rút trúng Bom thì tự trả ngẫu nhiên lại chồng rút.',
  },
  {
    type: 'lowHandFuture',
    name: CARD_NAMES.lowHandFuture,
    englishName: 'See Future++ (Low Hand)',
    expansion: 'custom',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandFuture,
    summary: '[TÀN THỦ] Xem 3 lá đầu và biết chính xác vị trí mọi lá bom',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá. Xem bí mật 3 lá trên cùng chồng rút đồng thời hiển thị chính xác vị trí của tất cả lá Bom trong chồng rút.',
  },
  {
    type: 'lowHandSkip',
    name: CARD_NAMES.lowHandSkip,
    englishName: 'Skip++ (Low Hand)',
    expansion: 'custom',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandSkip,
    summary: '[TÀN THỦ] Bỏ hết bài còn lại để bỏ qua tương ứng từng đó lượt',
    detail:
      'Chỉ đánh khi trên tay ít hơn 4 lá (còn ít nhất 1 lá khác). Vứt sạch X lá còn lại trên tay để bỏ qua ngay X lượt (phần dư bảo lưu cho lượt sau).',
  },
  {
    type: 'lowHandDefuse',
    name: CARD_NAMES.lowHandDefuse,
    englishName: 'Defuse++ (Low Hand)',
    expansion: 'custom',
    count: CUSTOM_LOW_HAND_COUNTS.lowHandDefuse,
    summary: '[TÀN THỦ] Gỡ bom rồi rút thêm 4 lá an toàn (dính bom trả về chồng)',
    detail:
      'Kích hoạt khi rút Mèo Nổ và trên tay ít hơn 4 lá: hóa giải bom, nhét bom vào chồng rút rồi rút thêm 4 lá bài an toàn (trúng bom tự trả về chồng).',
  },
  // === HỆ MÔI TRƯỜNG — TRẬN PHÁP (8) ===
  {
    type: 'envBottomDraw',
    name: CARD_NAMES.envBottomDraw,
    englishName: 'Bottom Draw Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envBottomDraw,
    summary: '[MÔI TRƯỜNG] Toàn bàn mặc định rút bài từ đáy chồng rút',
    detail:
      'Mọi lượt rút bài thường đều lấy lá đáy chồng rút; riêng Hải Để Lao Nguyệt (drawBottom) đảo ngược thành rút đỉnh. Không kết thúc lượt.',
  },
  {
    type: 'envOpenTop',
    name: CARD_NAMES.envOpenTop,
    englishName: 'Open Top Deck Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envOpenTop,
    summary: '[MÔI TRƯỜNG] Lá trên cùng chồng rút luôn lật ngửa công khai',
    detail:
      'Lá bài trên đỉnh chồng rút luôn hiển thị công khai cho cả bàn nhìn thấy (kể cả Mèo Nổ, Bom+ và Bẫy Rút). Không kết thúc lượt.',
  },
  {
    type: 'envSilentValley',
    name: CARD_NAMES.envSilentValley,
    englishName: '1 Action/Turn Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envSilentValley,
    summary: '[MÔI TRƯỜNG] Mỗi lượt chỉ được đánh tối đa 1 lá hành động',
    detail:
      'Mỗi người chỉ đánh tối đa 1 lá chủ động trong 1 lượt (không tính phản ứng, gỡ bom và đánh lá Môi Trường khác để phá trận).',
  },
  {
    type: 'envFrozenSanctum',
    name: CARD_NAMES.envFrozenSanctum,
    englishName: 'No Steal Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envFrozenSanctum,
    summary: '[MÔI TRƯỜNG] Cấm toàn bộ hành động cướp bài và xin bài',
    detail:
      'Khóa toàn bộ các lá và combo lấy bài từ tay đối thủ (Hấp Tinh, Diệu Thủ, bộ 2/3 mèo, Cướp Bóc, Tham Lam, Cướp+...) cho tới khi bị thay thế.',
  },
  {
    type: 'envHandLimit',
    name: CARD_NAMES.envHandLimit,
    englishName: 'Max 5 Hand Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envHandLimit,
    summary: '[MÔI TRƯỜNG] Cuối mỗi lượt chỉ được giữ tối đa 5 lá trên tay',
    detail:
      'Cuối lượt mỗi người chơi, nếu tay bài vượt quá 5 lá (không tính Kim Chung Trạo), buộc phải chọn vứt bỏ bài cho tới khi còn đúng 5 lá.',
  },
  {
    type: 'envShuffleOnDraw',
    name: CARD_NAMES.envShuffleOnDraw,
    englishName: 'Shuffle On Draw Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envShuffleOnDraw,
    summary: '[MÔI TRƯỜNG] Mỗi khi có người bốc bài, chồng rút tự xáo lại',
    detail:
      'Ngay sau mỗi lần bất kỳ ai rút 1 lá khỏi chồng rút, phần còn lại của chồng rút lập tức bị xáo ngẫu nhiên và xóa mọi soi bài cũ.',
  },
  {
    type: 'envDiscardTax',
    name: CARD_NAMES.envDiscardTax,
    englishName: 'Action Discard Tax Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envDiscardTax,
    summary: '[MÔI TRƯỜNG] Mỗi khi dùng 1 lá hành động phải bỏ thêm 1 lá khác',
    detail:
      'Đánh bài hành động chủ động buộc phải chọn vứt thêm 1 lá khác vào chồng bỏ (miễn thuế cho Gỡ Bom, Phản Ứng và lá Môi Trường khác).',
  },
  {
    type: 'envTripleDraw',
    name: CARD_NAMES.envTripleDraw,
    englishName: 'Triple Draw Env',
    expansion: 'custom',
    count: ENVIRONMENT_COUNTS.envTripleDraw,
    summary: '[MÔI TRƯỜNG] Cuối mỗi lượt rút bài phải rút 3 lá thay vì 1 lá',
    detail:
      'Khi kết thúc lượt bằng rút bài thường, người chơi phải rút liên tiếp 3 lá (dừng ngay nếu trúng bom). Các lá rút đặc biệt vẫn chỉ rút 1 lá.',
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
  const stashTypes: CardType[] = ['cat1', 'cat2', 'cat3', 'cat4', 'cat5', 'cat1'];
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

export function createCustomCards(startId: number): Card[] {
  const cards: Card[] = [];
  let nextId = startId;
  const groups: Array<Record<string, number>> = [
    CUSTOM_GENERAL_COUNTS,
    CUSTOM_NO_DEFUSE_COUNTS,
    CUSTOM_LOW_HAND_COUNTS,
    ENVIRONMENT_COUNTS,
  ];
  for (const group of groups) {
    for (const [type, count] of Object.entries(group)) {
      for (let i = 0; i < count; i++) {
        cards.push({ id: nextId++, type: type as CardType });
      }
    }
  }
  return cards;
}
