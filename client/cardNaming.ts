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
  cat1: 'Mèo Taco',
  cat2: 'Mèo Dưa Hấu',
  cat3: 'Mèo Cầu Vồng',
  cat4: 'Mèo Râu',
  cat5: 'Mèo Khoai Tây',
  imploding: 'Mèo Sập Nguồn',
  reverse: 'Đảo Chiều',
  drawBottom: 'Rút Từ Đáy',
  feral: 'Mèo Vạn Năng',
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
  barking: 'Mèo Sủa',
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
  envBottomDraw: 'Hải Để Huyền Cảnh',
  envOpenTop: 'Quan Tinh Đài',
  envSilentValley: 'Tĩnh Tâm Cốc',
  envFrozenSanctum: 'Hàn Băng Tuyệt Địa',
  envHandLimit: 'Cửu Trọng Thiên Áp',
  envShuffleOnDraw: 'Vô Tận Mê Trận',
  envDiscardTax: 'Huyết Lệ Đoạn Nhai',
  envTripleDraw: 'Vạn Kiếp Lôi Trì',
};

function readStoredStyle(): CardNameStyle {
  try {
    const raw = localStorage.getItem(CARD_NAME_STYLE_KEY);
    if (raw === 'classic' || raw === 'wuxia') return raw;
  } catch {
    // ignore storage errors
  }
  return 'wuxia';
}

let currentStyle: CardNameStyle =
  typeof window !== 'undefined' ? readStoredStyle() : 'wuxia';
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
    () => 'wuxia' as CardNameStyle,
  );
  return [style, setCardNameStyle];
}

export function getCardName(
  type: CardType,
  style: CardNameStyle = currentStyle,
): string {
  return style === 'classic' ? CARD_CLASSIC_VI_NAMES[type] : CARD_NAMES[type];
}
