import { describe, expect, it } from 'vitest';
import {
  formatNopeChainSummary,
  getActiveTutorialStep,
  getBotGuidedTip,
  getConfirmActionLabel,
  type GuidedMoveKind,
} from './guidedTutorial.ts';

describe('guidedTutorial', () => {
  it('progresses cleanly across play -> draw -> bomb and respects per-step skip', () => {
    const step1 = getActiveTutorialStep({
      phaseKind: 'play',
      isMyTurn: true,
      hasPlayedCardInMatch: false,
      skippedSteps: new Set(),
      dismissedAll: false,
    });
    expect(step1?.id).toBe('play');
    expect(step1?.stepNumber).toBe(1);

    const step2AfterSkip = getActiveTutorialStep({
      phaseKind: 'play',
      isMyTurn: true,
      hasPlayedCardInMatch: false,
      skippedSteps: new Set(['play']),
      dismissedAll: false,
    });
    expect(step2AfterSkip?.id).toBe('draw');
    expect(step2AfterSkip?.stepNumber).toBe(2);

    const step3Bomb = getActiveTutorialStep({
      phaseKind: 'defuse',
      isMyTurn: true,
      hasPlayedCardInMatch: true,
      skippedSteps: new Set(['play', 'draw']),
      dismissedAll: false,
    });
    expect(step3Bomb?.id).toBe('bomb');
    expect(step3Bomb?.stepNumber).toBe(3);

    const suppressed = getActiveTutorialStep({
      phaseKind: 'play',
      isMyTurn: true,
      hasPlayedCardInMatch: false,
      skippedSteps: new Set(),
      dismissedAll: true,
    });
    expect(suppressed).toBeNull();

    const dismissedEvenWhenGuided = getActiveTutorialStep({
      phaseKind: 'play',
      isMyTurn: true,
      hasPlayedCardInMatch: false,
      skippedSteps: new Set(),
      dismissedAll: true,
      forceGuided: true,
    });
    expect(dismissedEvenWhenGuided).toBeNull();
  });

  it('explains only the first bot action of each category per match', () => {
    const botIds = new Set(['bot-1']);
    const seen = new Set<GuidedMoveKind>();

    const first = getBotGuidedTip({
      phase: { kind: 'favor', victimId: 'human-1', actorId: 'bot-1' },
      botIds,
      seenKinds: seen,
    });
    expect(first?.kind).toBe('favor');
    expect(first?.message).toContain('Xin Bài');

    seen.add('favor');
    const second = getBotGuidedTip({
      phase: { kind: 'favor', victimId: 'human-1', actorId: 'bot-1' },
      botIds,
      seenKinds: seen,
    });
    expect(second).toBeNull();

    const human = getBotGuidedTip({
      event: { id: 3, kind: 'effect', effect: 'attack', actorId: 'human-1' },
      phase: { kind: 'play' },
      botIds,
      seenKinds: seen,
    });
    expect(human).toBeNull();
  });

  it('formats action-specific confirm CTA labels and single-line nope summary', () => {
    expect(getConfirmActionLabel({ mode: 'favor' })).toBe('Đưa lá này');
    expect(
      getConfirmActionLabel({
        mode: 'play',
        needsTarget: true,
        hasTarget: false,
      }),
    ).toBe('Chọn mục tiêu');
    expect(
      getConfirmActionLabel({
        mode: 'play',
        needsTarget: true,
        hasTarget: true,
        targetName: 'Lệnh Hồ Xung',
        selectionKind: 'pair',
      }),
    ).toBe('Cướp 1 lá của Lệnh Hồ Xung');
    expect(
      getConfirmActionLabel({
        mode: 'play',
        cardCount: 1,
        singleCardLabel: 'Tiên Tri',
      }),
    ).toBe('Đánh Tiên Tri');

    expect(
      formatNopeChainSummary({
        actorName: 'Đông Phương',
        actionSummary: 'Tấn Công',
        nopes: 0,
        canRespond: true,
        remainingMs: 3400,
      }),
    ).toBe('Đông Phương đánh Tấn Công → Bạn có thể chặn → Còn 4s');
  });
});
