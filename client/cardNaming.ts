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
  defuse: 'Gỡ Bom (Defuse)',
  attack: 'Tấn Công x2 (Attack)',
  skip: 'Bỏ Lượt (Skip)',
  favor: 'Xin Bài (Favor)',
  shuffle: 'Xáo Bài (Shuffle)',
  future: 'Soi 3 Lá (Future)',
  nope: 'Chặn! (Nope)',
  cat1: 'Mèo Taco',
  cat2: 'Mèo Dưa Hấu',
  cat3: 'Mèo Cầu Vồng',
  cat4: 'Mèo Râu',
  cat5: 'Mèo Khoai Tây',
  imploding: 'Mèo Sập Nguồn',
  reverse: 'Đảo Chiều (Reverse)',
  drawBottom: 'Rút Đáy (Draw Bottom)',
  feral: 'Mèo Hoang (Wild)',
  targetedAttack: 'Chỉ Định x2',
  alterFuture: 'Sửa 3 Lá Đỉnh',
  streaking: 'Mèo Cảm Tử',
  superSkip: 'Bỏ Hết Lượt',
  seeFuture5: 'Soi 5 Lá (Future x5)',
  alterFuture5: 'Sửa 5 Lá Đỉnh',
  swapTopBottom: 'Đổi Đỉnh ↔ Đáy',
  catomicBomb: 'Bom Nguyên Tử',
  curseCatButt: 'Lời Nguyền Mù Bài',
  garbageCollection: 'Thu Gom Bài',
  mark: 'Đánh Dấu Lộ Bài',
  barking: 'Mèo Sủa',
  towerOfPower: 'Tháp Quyền Lực',
  potluck: 'Góp Bài Chung',
  illTakeThat: 'Tớ Lấy Lá Đó',
  shareFuture: 'Cùng Xem 3 Lá',
  bury: 'Chôn Lá Bài',
  personalAttack: 'Tự Tấn Công x3',
  zombieKitten: 'Mèo Xác Sống',
  feedTheDead: 'Nuôi Xác Sống',
  clone: 'Nhân Bản (Clone)',
  digDeeper: 'Đào Sâu Hơn',
  graveRobber: 'Đào Mộ (Chồng Bỏ)',
  attackDead: 'Tấn Công Xác Sống',
  clairvoyance: 'Thiên Nhãn Soi Bom',
  heavenlyInferno: 'Đốt 50% Chồng An Toàn',
  megaBomb: 'Siêu Bom (Hủy Diệt)',
  qiDispersion: 'Bẫy Tán Khí (Bỏ 2)',
  exposedHand: 'Bẫy Lộ Bài (2 Vòng)',
  choiceTrap: 'Bẫy Lựa Chọn',
  discardTwoRandom: 'Hủy 2 Lá Ngẫu Nhiên',
  drawToFive: 'Rút Tới 5 Lá',
  drawThreePutOneBottom: 'Rút 3 Đặt 1 Đáy',
  luckyDefuse: 'Gỡ Bom May Mắn',
  greedyTrade: 'Đổi 1 Lấy 2',
  divinePower: 'Quyền Năng 4 Trong 1',
  countdown: 'Đếm Ngược Vị Trí Bom',
  randomSteal: 'Cướp Ngẫu Nhiên 1 Lá',
  counterNope: 'Siêu Chặn (Counter-Nope)',
  instantDraw: 'Rút Ngay Lập Tức',
  mulliganSelf: 'Đổi Toàn Bộ Tay Bài',
  reflect: 'Phản Đòn (Reflect)',
  lootCorpse: 'Cướp Xác (2 Lá)',
  freeze: 'Đóng Băng Mất Lượt',
  halveRandomHand: 'Hủy Nửa Tay Ngẫu Nhiên',
  sacrificeDefuse: 'Hy Sinh 2 Lá Gỡ Bom',
  mulliganAll: 'Cả Bàn Đổi Tay Bài',
  buryAllDefuses: 'Trả Hết Gỡ Bom Về Chồng',
  inspectHand: 'Soi Toàn Bộ Bài',
  counterSteal: 'Phản Trộm 2 Lá',
  guardedSteal: 'Cướp Có Bảo Vệ',
  noDefuseNope: 'Chặn+ (Không Gỡ Bom)',
  noDefuseSteal: 'Cướp+ 2 Lá (Không Gỡ)',
  noDefuseAttack: 'Tự Rút+ 1–5 Lá',
  noDefuseFuture: 'Soi 5 Hủy 2 (Không Gỡ)',
  noDefuseRescue: 'Mượn Gỡ Bom (Không Gỡ)',
  lowHandNope: 'Chặn++ (<4 Lá)',
  lowHandAttack: 'Rút Bằng Đối Thủ (<4)',
  lowHandFuture: 'Soi 3 + Bom (<4 Lá)',
  lowHandSkip: 'Đốt Hết Bỏ Lượt (<4)',
  lowHandDefuse: 'Gỡ Bom + Rút 4 (<4 Lá)',
  envBottomDraw: 'Môi Trường: Rút Đáy',
  envOpenTop: 'Môi Trường: Ngửa Đỉnh',
  envSilentValley: 'Môi Trường: 1 Lá/Lượt',
  envFrozenSanctum: 'Môi Trường: Cấm Cướp',
  envHandLimit: 'Môi Trường: Tối Đa 5 Lá',
  envShuffleOnDraw: 'Môi Trường: Rút Là Xáo',
  envDiscardTax: 'Môi Trường: Thuế Bỏ Bài',
  envTripleDraw: 'Môi Trường: Rút 3 Lá',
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
