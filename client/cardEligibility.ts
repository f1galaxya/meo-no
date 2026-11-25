import {
  CAT_TYPES,
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  RITUAL_CARD_TYPES,
} from '../shared/cards.ts';
import type { Card, CardType } from '../shared/types.ts';

export type EligibilityBadgeTone = 'ready' | 'locked' | 'combo';

export interface CardEligibilityBadge {
  label: string;
  tone: EligibilityBadgeTone;
  title: string;
}

export interface CardEligibilityContext {
  hasDefuse: boolean;
  isLowHand: boolean;
  hasDeadPlayer: boolean;
  hasDeadWithCards: boolean;
  hasDiscardRitual: boolean;
  canFormFiveCats: boolean;
}

/**
 * Returns a short situational badge for conditional hand cards (Tuyệt Cảnh, Tàn Thủ,
 * Nghi Thức, Đỏ Đen bet minimum) and ready Cat combos (`Bộ 2/3/5`), or null for regular cards.
 */
export function getCardEligibilityBadge(
  card: Card,
  hand: readonly Card[],
  ctx: CardEligibilityContext,
): CardEligibilityBadge | null {
  if (card.type in CUSTOM_NO_DEFUSE_COUNTS) {
    return ctx.hasDefuse
      ? {
          label: 'Có Gỡ Bom',
          tone: 'locked',
          title: 'Hệ Tuyệt Cảnh chỉ đánh được khi trên tay KHÔNG CÓ lá Gỡ Bom nào',
        }
      : {
          label: 'Tuyệt Cảnh ✓',
          tone: 'ready',
          title: 'Đủ điều kiện Tuyệt Cảnh (0 Gỡ Bom trên tay)',
        };
  }

  if (card.type in CUSTOM_LOW_HAND_COUNTS) {
    return ctx.isLowHand
      ? {
          label: 'Tàn Thủ ✓',
          tone: 'ready',
          title: 'Đủ điều kiện Tàn Thủ (< 4 lá trên tay)',
        }
      : {
          label: '≥4 lá',
          tone: 'locked',
          title: 'Hệ Tàn Thủ chỉ đánh được khi trên tay có ít hơn 4 lá',
        };
  }

  if (RITUAL_CARD_TYPES.has(card.type)) {
    if (card.type === 'ritualUndeadShield' && !ctx.hasDeadPlayer) {
      return {
        label: 'Chưa có tử',
        tone: 'locked',
        title: 'Cần có ít nhất 1 người chơi đã bị loại',
      };
    }
    if (card.type === 'ritualSoulPurge' && !ctx.hasDeadWithCards) {
      return {
        label: 'Không bài tử',
        tone: 'locked',
        title: 'Chưa có người bị loại nào còn bài trên tay',
      };
    }
    if (card.type === 'ritualUltimate' && !ctx.hasDiscardRitual) {
      return {
        label: 'Chưa có NT',
        tone: 'locked',
        title: 'Chồng bỏ chưa có lá Nghi Thức nào để thu hồi',
      };
    }
    const sacrificeCount = hand.filter(
      (c) => c.id !== card.id && !RITUAL_CARD_TYPES.has(c.type),
    ).length;
    return {
      label: sacrificeCount > 0 ? `Hiến ${sacrificeCount}` : '0 hiến tế',
      tone: 'ready',
      title:
        sacrificeCount > 0
          ? `Khai mở sẽ hiến tế ${sacrificeCount} lá thường còn lại trên tay`
          : 'Không có lá thường nào — khai mở trực tiếp',
    };
  }

  if (card.type === 'gambleBronzeAllIn' && hand.length < 2) {
    return {
      label: 'Thiếu cược',
      tone: 'locked',
      title: 'Cần thêm ít nhất 1 lá khác trên tay để đặt cược',
    };
  }

  if (card.type === 'gambleSilverAllIn' && hand.length < 3) {
    return {
      label: 'Thiếu cược',
      tone: 'locked',
      title: 'Cần thêm ít nhất 2 lá khác trên tay để đặt cược',
    };
  }

  if (CAT_TYPES.includes(card.type) || card.type === 'feral') {
    if (ctx.canFormFiveCats) {
      return {
        label: 'Bộ 5 ✓',
        tone: 'combo',
        title: 'Đủ 5 Mèo khác loại — chọn lấy 1 lá từ chồng bỏ',
      };
    }
    const feralCount = hand.filter((c) => c.type === 'feral').length;
    let groupSize = 0;
    if (card.type === 'feral') {
      const catCounts = new Map<CardType, number>();
      for (const c of hand) {
        if (CAT_TYPES.includes(c.type)) {
          catCounts.set(c.type, (catCounts.get(c.type) ?? 0) + 1);
        }
      }
      const bestBase = Math.max(0, ...catCounts.values());
      groupSize = bestBase + feralCount;
    } else {
      const sameCount = hand.filter((c) => c.type === card.type).length;
      groupSize = sameCount + feralCount;
    }

    if (groupSize >= 3) {
      return {
        label: 'Bộ 3 ✓',
        tone: 'combo',
        title: 'Đủ 3 lá Mèo giống nhau để gọi tên cướp bài',
      };
    }
    if (groupSize === 2) {
      return {
        label: 'Bộ 2 ✓',
        tone: 'combo',
        title: 'Đủ 2 lá Mèo giống nhau để rút ngẫu nhiên 1 lá',
      };
    }
  }

  return null;
}
