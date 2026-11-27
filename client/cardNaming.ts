import { useSyncExternalStore } from 'react';
import { CARD_CATALOG, CARD_NAMES } from '../shared/cards.ts';
import type { CardType } from '../shared/types.ts';

export type CardNameStyle = 'wuxia' | 'classic';

const CARD_NAME_STYLE_KEY = 'meo-no:cardNameStyle';

export const CARD_ENGLISH_NAMES: Record<CardType, string> = Object.fromEntries(
  CARD_CATALOG.map((entry) => [entry.type, entry.englishName]),
) as Record<CardType, string>;

export const CARD_CLASSIC_VI_NAMES: Record<CardType, string> = {
  exploding: 'Mèo Nổ',
  defuse: 'Gỡ Bom',
  attack: 'Tấn Công x2',
  skip: 'Bỏ Lượt',
  favor: 'Xin Bài',
  shuffle: 'Xáo Bài',
  future: 'Thấu Thị Tương Lai x3',
  nope: 'Không!',
  imploding: 'Mèo Sập Nguồn',
  reverse: 'Đảo Chiều',
  drawBottom: 'Rút Từ Đáy',
  targetedAttack: 'Tấn Công Chỉ Định',
  alterFuture: 'Biến Đổi Tương Lai',
  streaking: 'Mèo Cảm Tử',
  superSkip: 'Siêu Bỏ Lượt',
  seeFuture5: 'Thấu Thị Tương Lai x5',
  alterFuture5: 'Biến Đổi Tương Lai x5',
  swapTopBottom: 'Thay Đầu Tráo Đuôi',
  catomicBomb: 'Bom Nguyên Tử',
  curseCatButt: 'Gây Mù',
  garbageCollection: 'Thu Gom Bài',
  mark: 'Đánh Dấu',
  towerOfPower: 'Tháp Quyền Lực',
  potluck: 'Góp Bài Chung',
  illTakeThat: 'Lá Đó Của Tớ!',
  shareFuture: 'Chia Sẻ Tương Lai',
  bury: 'Kho Báu Chôn Giấu',
  personalAttack: 'Tự Vả',
  zombieKitten: 'Mèo Xác Sống',
  feedTheDead: 'Nuôi Xác Sống',
  clone: 'Nhân Bản',
  digDeeper: 'Đào Sâu Hơn',
  graveRobber: 'Đào Mộ',
  attackDead: 'Tấn Công Xác Sống',
  clairvoyance: 'Tiên Tri',
  heavenlyInferno: 'Đẩy Nhanh Tiến Độ',
  megaBomb: 'Siêu Bom Địa Ngục',
  qiDispersion: 'Bẫy Phá Bài',
  exposedHand: 'Bẫy Lộ Thiên',
  choiceTrap: 'Bẫy Sinh Tử',
  discardTwoRandom: 'Hủy Bài',
  drawToFive: 'Phước Lành Vũ Trụ',
  drawThreePutOneBottom: 'Thiên Sứ Ban Phước',
  luckyDefuse: 'Gỡ Bom May Mắn',
  greedyTrade: 'Tham Lam',
  divinePower: 'Lá Vạn Năng',
  countdown: 'Hướng Đến Hồi Kết',
  randomSteal: 'Móc Túi',
  counterNope: 'Không Đâu Nha!',
  instantDraw: 'Rút Chớp Nhoáng',
  mulliganSelf: 'Thay Đổi Số Phận',
  reflect: 'Gương Phản Chiếu',
  lootCorpse: 'Quà Của Kẻ Chết',
  freeze: 'Đóng Băng',
  halveRandomHand: 'Nhát Chém Ân Huệ',
  sacrificeDefuse: 'Huyết Tế',
  mulliganAll: 'Thần Linh Định Đoạt',
  buryAllDefuses: 'No Defuse!',
  inspectHand: 'Soi Mói',
  counterSteal: 'Bắt Quả Tang',
  guardedSteal: 'Cướp Có Tâm',
  noDefuseNope: 'Từ Chối!',
  noDefuseSteal: 'Cướp Liều x2',
  noDefuseAttack: 'Liều Mạng',
  noDefuseFuture: 'Thấu Thị Vũ Trụ',
  noDefuseRescue: 'Cầu Cứu Gỡ Bom',
  lowHandNope: 'Tuyệt Mệnh!',
  lowHandAttack: 'Bứt Tốc',
  lowHandFuture: 'Thiên Lý Nhãn',
  lowHandSkip: 'Bước Đường Cùng',
  lowHandDefuse: 'Cơ Hội Thứ 2',
  // New Custom General, Ritual, Gamble & Environment cards
  trapSwapPoorest: 'Bẫy Sập (Đổi Tay Ít Nhất)',
  trapMutualWipe: 'Song Sát Tốc Hành',
  massRevive: 'Phục Sinh Toàn Bàn',
  randomAttack: 'Nhắm Mắt Chơi Bừa',
  birthdayGift: 'Quà Sinh Nhật',
  rpsAllIn: 'Quyết Đấu Oẳn Tù Tì',
  ritualSupremeOrder: 'Nghi Thức: Kiên Định',
  ritualEqualizeCurse: 'Nghi Thức: Tàn Phá',
  ritualForbiddenSeal: 'Nghi Thức: Câm Lặng',
  ritualTribute: 'Nghi Thức: Khai Nhãn',
  ritualSoulPurge: 'Nghi Thức: Thanh Tẩy',
  ritualUndeadShield: 'Nghi Thức: Tà Thuật',
  ritualDecay: 'Nghi Thức: Suy Vong',
  ritualAscension: 'Nghi Thức: Thăng Hoa',
  ritualSoulLink: 'Nghi Thức: Trói Hồn',
  ritualUltimate: 'Nghi Thức: Tối Thượng',
  ritualSecretArt: 'Nghi Thức: Tuyệt Học',
  dawnMorning: 'Ban Mai',
  dawnClarity: 'Sáng Tỏ',
  dawnSunbathe: 'Tắm Nắng',
  dawnSolarPower: 'Năng Lượng Mặt Trời',
  dawnShiningLight: 'Ánh Sáng Soi Rọi',
  dawnScorchedEarth: 'Đất Cháy',
  dawnSolarShield: 'Khiên Thái Dương',
  duskBloodMoon: 'Trăng Máu',
  duskMoonfall: 'Trăng Rơi',
  duskEclipseBlind: 'Nguyệt Thực',
  duskHazyMoon: 'Trăng Mờ',
  duskMoonlightGuide: 'Ánh Trăng Dẫn Lối',
  duskWaterMoon: 'Thủy Nguyệt',
  duskLunarRecall: 'Hồi Nguyệt',
  gambleBronzeAllIn: 'Tất Tay Bậc Đồng',
  gambleSilverAllIn: 'Tất Tay Bậc Bạc',
  gambleMagicDice: 'Xúc Xắc Ma Pháp',
  gambleDefuseCoin: 'Thập Tử Nhất Sinh',
  gambleDiceDuel: 'Ván Cược Hoàng Kim',
  envBottomDraw: 'Hải Để Huyền Cảnh',
  envOpenTop: 'Quan Tinh Đài',
  envSilentValley: 'Tĩnh Tâm Cốc',
  envFrozenSanctum: 'Hàn Băng Tuyệt Địa',
  envHandLimit: 'Cửu Trọng Thiên Áp',
  envShuffleOnDraw: 'Vô Tận Mê Trận',
  envDiscardTax: 'Huyết Lệ Đoạn Nhai',
  envTripleDraw: 'Vạn Kiếp Lôi Trì',
  envEndlessDungeon: 'Ngục Tối Vô Tận',
};

function readStoredStyle(): CardNameStyle {
  try {
    const raw = localStorage.getItem(CARD_NAME_STYLE_KEY);
    if (raw === 'classic' || raw === 'wuxia') return raw;
  } catch {
    // ignore storage errors
  }
  return 'classic';
}

let currentStyle: CardNameStyle =
  typeof window !== 'undefined' ? readStoredStyle() : 'classic';
const listeners = new Set<() => void>();

export function getCardNameStyle(): CardNameStyle {
  return currentStyle;
}

export function setCardNameStyle(next: CardNameStyle): void {
  if (currentStyle === next) return;
  currentStyle = next;
  try {
    localStorage.setItem(CARD_NAME_STYLE_KEY, next);
  } catch {
    // ignore storage errors
  }
  listeners.forEach((fn) => fn());
}

export function subscribeCardNameStyle(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useCardNameStyle(): [CardNameStyle, (style: CardNameStyle) => void] {
  const style = useSyncExternalStore(
    subscribeCardNameStyle,
    getCardNameStyle,
    () => 'classic' as CardNameStyle,
  );
  return [style, setCardNameStyle];
}

export function getCardName(
  type: CardType,
  style: CardNameStyle = currentStyle,
): string {
  return style === 'classic' ? CARD_CLASSIC_VI_NAMES[type] : CARD_NAMES[type];
}

const LOG_REPLACEMENTS_CLASSIC: Array<[string, string]> = (() => {
  const pairs: Array<[string, string]> = [];
  for (const [type, wuxiaName] of Object.entries(CARD_NAMES) as Array<[CardType, string]>) {
    const classicName = CARD_CLASSIC_VI_NAMES[type];
    if (wuxiaName && classicName && wuxiaName !== classicName) {
      pairs.push([wuxiaName, classicName]);
    }
  }
  const extraAliases: Array<[string, CardType]> = [
    ['Đạp Tuyết Vô Ngân', 'lowHandSkip'],
    ['Chôn Bài', 'bury'],
    ['Tớ Lấy Lá Đó', 'illTakeThat'],
    ['Nuôi Xác Sống', 'feedTheDead'],
    ['Thấu Thị', 'clairvoyance'],
    ['Thu Gom Rác', 'garbageCollection'],
    ['Trộm Mộ', 'graveRobber'],
    ['Tiệc Chung', 'potluck'],
    ['Lời Nguyền Đuôi Mèo', 'curseCatButt'],
    ['Hủy Diệt Toàn Bàn', 'megaBomb'],
  ];
  for (const [alias, type] of extraAliases) {
    pairs.push([alias, CARD_CLASSIC_VI_NAMES[type]]);
  }
  return pairs.sort((a, b) => b[0].length - a[0].length);
})();

export function localizeLogText(
  text: string,
  style: CardNameStyle = currentStyle,
): string {
  if (style !== 'classic' || !text) return text;
  let result = text;
  for (const [from, to] of LOG_REPLACEMENTS_CLASSIC) {
    if (result.includes(from)) {
      result = result.split(from).join(to);
    }
  }
  return result;
}
