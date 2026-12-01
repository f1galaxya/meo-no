import {
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  DAWN_CARD_TYPES,
  DUSK_CARD_TYPES,
  RITUAL_CARD_TYPES,
} from '../shared/cards.ts';
import type { Card } from '../shared/types.ts';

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
  turnActionCardsPlayed?: number;
  hasDiscardAny?: boolean;
  hasDiscardDusk?: boolean;
}

/**
 * Returns a short situational badge for conditional hand cards (Tuyệt Cảnh, Tàn Thủ,
 * Nghi Thức, Hửng Đông, Chạng Vạng, Đỏ Đen bet minimum), or null for regular cards.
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
      (c) =>
        c.id !== card.id &&
        !RITUAL_CARD_TYPES.has(c.type) &&
        c.type !== 'exploding' &&
        c.type !== 'imploding' &&
        c.type !== 'megaBomb',
    ).length;
    if (card.type === 'ritualSecretArt') {
      return sacrificeCount < 1
        ? {
            label: 'Cần ≥1 lá',
            tone: 'locked',
            title: 'Cần ít nhất 1 lá thường (không phải Nghi Thức/Bom) để hiến tế và cướp bài',
          }
        : {
            label: `Hiến & cướp ${sacrificeCount}`,
            tone: 'ready',
            title: `Hiến tế ${sacrificeCount} lá thường để trao lá này và cướp tối đa ${sacrificeCount} lá của 1 địch`,
          };
    }
    return {
      label: sacrificeCount > 0 ? `Hiến ${sacrificeCount}` : '0 hiến tế',
      tone: 'ready',
      title:
        sacrificeCount > 0
          ? `Khai mở sẽ hiến tế ${sacrificeCount} lá thường còn lại trên tay`
          : 'Không có lá thường nào — khai mở trực tiếp',
    };
  }

  if (DAWN_CARD_TYPES.has(card.type)) {
    const played = ctx.turnActionCardsPlayed ?? 0;
    if (played > 0) {
      return {
        label: 'Sau lá 1',
        tone: 'locked',
        title: 'Hệ Hửng Đông chỉ đánh được làm lá hành động đầu tiên trong lượt',
      };
    }
    if (card.type === 'dawnSunbathe' && ctx.hasDiscardAny === false) {
      return {
        label: 'Bỏ trống',
        tone: 'locked',
        title: 'Chồng bỏ chưa có lá hợp lệ để hồi chiêu',
      };
    }
    return {
      label: 'Đầu lượt ✓',
      tone: 'ready',
      title: 'Đủ điều kiện Hửng Đông (chưa đánh lá hành động nào trong lượt)',
    };
  }

  if (DUSK_CARD_TYPES.has(card.type)) {
    const played = ctx.turnActionCardsPlayed ?? 0;
    if (played === 0) {
      return {
        label: 'Cần ≥1 lá',
        tone: 'locked',
        title: 'Hệ Chạng Vạng chỉ đánh được sau khi đã đánh ít nhất 1 lá trước đó trong lượt',
      };
    }
    if (card.type === 'duskLunarRecall' && ctx.hasDiscardDusk === false) {
      return {
        label: 'Chưa có CV',
        tone: 'locked',
        title: 'Chồng bỏ chưa có lá Chạng Vạng nào để thu hồi',
      };
    }
    return {
      label: 'Sau lá 1 ✓',
      tone: 'ready',
      title: 'Đủ điều kiện Chạng Vạng (đã đánh ít nhất 1 lá trong lượt)',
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

  if (card.type === 'counterNope') {
    const extraSafe = hand.filter(
      (c) =>
        c.id !== card.id &&
        c.type !== 'exploding' &&
        c.type !== 'imploding' &&
        c.type !== 'megaBomb',
    ).length;
    return extraSafe < 1
      ? {
          label: 'Cần ≥1 lá bỏ',
          tone: 'locked',
          title: 'Cần thêm ít nhất 1 lá khác (không phải Bom) trên tay để bỏ kèm',
        }
      : {
          label: 'Bỏ 1 lá ✓',
          tone: 'ready',
          title: 'Đủ điều kiện bỏ kèm 1 lá để tung Siêu Chặn Tầng 2',
        };
  }

  return null;
}
