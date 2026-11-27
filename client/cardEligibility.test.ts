import { describe, expect, it } from 'vitest';
import type { Card, CardType } from '../shared/types.ts';
import { getCardEligibilityBadge, type CardEligibilityContext } from './cardEligibility.ts';

function c(id: number, type: CardType): Card {
  return { id, type };
}

function baseCtx(overrides: Partial<CardEligibilityContext> = {}): CardEligibilityContext {
  return {
    hasDefuse: false,
    isLowHand: true,
    hasDeadPlayer: false,
    hasDeadWithCards: false,
    hasDiscardRitual: false,
    ...overrides,
  };
}

describe('getCardEligibilityBadge', () => {
  it('flags Tuyệt Cảnh cards ready when no defuse is in hand and locked when defuse is present', () => {
    const noDefAttack = c(1, 'noDefuseAttack');
    const hand = [noDefAttack, c(2, 'skip')];

    expect(getCardEligibilityBadge(noDefAttack, hand, baseCtx({ hasDefuse: false }))).toMatchObject({
      label: 'Tuyệt Cảnh ✓',
      tone: 'ready',
    });
    expect(getCardEligibilityBadge(noDefAttack, hand, baseCtx({ hasDefuse: true }))).toMatchObject({
      label: 'Có Gỡ Bom',
      tone: 'locked',
    });
  });

  it('flags Tàn Thủ cards ready under 4 cards and locked at 4+ cards', () => {
    const lowAttack = c(1, 'lowHandAttack');
    expect(
      getCardEligibilityBadge(lowAttack, [lowAttack, c(2, 'skip')], baseCtx({ isLowHand: true })),
    ).toMatchObject({ label: 'Tàn Thủ ✓', tone: 'ready' });
    expect(
      getCardEligibilityBadge(lowAttack, [lowAttack, c(2, 'skip')], baseCtx({ isLowHand: false })),
    ).toMatchObject({ label: '≥4 lá', tone: 'locked' });
  });

  it('shows ritual sacrifice counts and special prerequisites accurately', () => {
    const ritualOrder = c(1, 'ritualSupremeOrder');
    const ritualShield = c(2, 'ritualUndeadShield');
    const ritualUltimate = c(3, 'ritualUltimate');
    const hand = [ritualOrder, ritualShield, ritualUltimate, c(4, 'skip'), c(5, 'attack')];

    expect(getCardEligibilityBadge(ritualOrder, hand, baseCtx())).toMatchObject({
      label: 'Hiến 2',
      tone: 'ready',
    });
    expect(getCardEligibilityBadge(ritualShield, hand, baseCtx({ hasDeadPlayer: false }))).toMatchObject({
      label: 'Chưa có tử',
      tone: 'locked',
    });
    expect(getCardEligibilityBadge(ritualShield, hand, baseCtx({ hasDeadPlayer: true }))).toMatchObject({
      label: 'Hiến 2',
      tone: 'ready',
    });
    expect(getCardEligibilityBadge(ritualUltimate, hand, baseCtx({ hasDiscardRitual: false }))).toMatchObject({
      label: 'Chưa có NT',
      tone: 'locked',
    });
    const secretArt = c(6, 'ritualSecretArt');
    expect(getCardEligibilityBadge(secretArt, [secretArt], baseCtx())).toMatchObject({
      label: 'Cần ≥1 lá',
      tone: 'locked',
    });
    expect(
      getCardEligibilityBadge(secretArt, [secretArt, c(4, 'skip'), c(5, 'attack')], baseCtx()),
    ).toMatchObject({
      label: 'Hiến & cướp 2',
      tone: 'ready',
    });
  });

  it('locks bronze/silver all-in gambles if bet cards are missing and returns null for regular cards', () => {
    const bronze = c(1, 'gambleBronzeAllIn');
    const silver = c(2, 'gambleSilverAllIn');
    const skip = c(3, 'skip');

    expect(getCardEligibilityBadge(bronze, [bronze], baseCtx())).toMatchObject({
      label: 'Thiếu cược',
      tone: 'locked',
    });
    expect(getCardEligibilityBadge(silver, [silver, skip], baseCtx())).toMatchObject({
      label: 'Thiếu cược',
      tone: 'locked',
    });
    expect(getCardEligibilityBadge(skip, [skip], baseCtx())).toBeNull();
  });

  it('flags Dawn cards ready only on first action and Dusk cards only after >=1 action', () => {
    const dawn = c(1, 'dawnMorning');
    const sunbathe = c(2, 'dawnSunbathe');
    const dusk = c(3, 'duskMoonfall');
    const recall = c(4, 'duskLunarRecall');

    expect(
      getCardEligibilityBadge(dawn, [dawn], baseCtx({ turnActionCardsPlayed: 0 })),
    ).toMatchObject({ label: 'Đầu lượt ✓', tone: 'ready' });
    expect(
      getCardEligibilityBadge(dawn, [dawn], baseCtx({ turnActionCardsPlayed: 1 })),
    ).toMatchObject({ label: 'Sau lá 1', tone: 'locked' });
    expect(
      getCardEligibilityBadge(sunbathe, [sunbathe], baseCtx({ turnActionCardsPlayed: 0, hasDiscardAny: false })),
    ).toMatchObject({ label: 'Bỏ trống', tone: 'locked' });

    expect(
      getCardEligibilityBadge(dusk, [dusk], baseCtx({ turnActionCardsPlayed: 0 })),
    ).toMatchObject({ label: 'Cần ≥1 lá', tone: 'locked' });
    expect(
      getCardEligibilityBadge(dusk, [dusk], baseCtx({ turnActionCardsPlayed: 1 })),
    ).toMatchObject({ label: 'Sau lá 1 ✓', tone: 'ready' });
    expect(
      getCardEligibilityBadge(recall, [recall], baseCtx({ turnActionCardsPlayed: 1, hasDiscardDusk: false })),
    ).toMatchObject({ label: 'Chưa có CV', tone: 'locked' });
  });
});
