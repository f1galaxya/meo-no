import { describe, expect, it } from 'vitest';
import { ALL_CARD_TYPES } from '../shared/cards.ts';
import type { GameEvent } from '../shared/types.ts';
import { ALL_BESPOKE_VFX_VARIANTS, resolveCardVfxBuilder } from './cardVfxCanvas.ts';
import { evaluateBeats, VFX_HOLD_MS, type VfxBeats } from './vfx3d/VfxTimeline.ts';
import {
  buildCardVfxEvent,
  resolveEventCardType,
  resolvePendingCardType,
} from './cardVfxSpecs.ts';

describe('Full-Screen Card VFX Specs', () => {
  it.each([[1, 1900, 60], [2, 2500, 85], [3, 3200, 110]] as const)(
    'holds tier %i and keeps the payload bright until cooling',
    (tier, duration, hold) => {
      const frame: VfxBeats = {
        t: 0, seconds: 0, anticipation: 0, telegraph: 0, impact: 0,
        payload: 0, cooling: 0, fade: 1, punch: 0, held: false,
      };
      const cue = .5;
      const impact = (duration - hold) * cue + hold;
      expect(VFX_HOLD_MS[tier]).toBe(hold);
      evaluateBeats(frame, impact - 1, duration, cue, hold);
      expect(frame.held).toBe(true);
      expect(frame.t).toBeCloseTo(cue);
      expect(frame.punch).toBe(0);
      evaluateBeats(frame, impact, duration, cue, hold);
      expect(frame.held).toBe(false);
      expect(frame.impact).toBe(1);
      expect(frame.punch).toBe(1);
      evaluateBeats(frame, hold + (duration - hold) * .84, duration, cue, hold);
      expect(frame.fade).toBe(1);
      expect(frame.payload).toBeCloseTo(1);
      evaluateBeats(frame, hold + (duration - hold) * .92, duration, cue, hold);
      expect(frame.fade).toBeCloseTo(.5);
      evaluateBeats(frame, duration, duration, cue, hold);
      expect(frame.t).toBe(1);
      expect(frame.fade).toBe(0);
      expect(frame.cooling).toBe(1);
    },
  );

  it('resolves complete VFX specs with artUrl, valid tier, title, and shortDesc for all 116 cards', () => {
    expect(ALL_CARD_TYPES).toHaveLength(116);
    for (const cardType of ALL_CARD_TYPES) {
      const ev = buildCardVfxEvent({
        id: 1,
        cardType,
        mode: 'impact',
        cardNameStyle: 'classic',
        actorName: 'Đông Phương Bất Bại',
        targetNames: ['Kiều Phong'],
      });
      expect(ev.cardType).toBe(cardType);
      expect([1, 2, 3]).toContain(ev.tier);
      expect(ev.cardTitle.trim().length).toBeGreaterThan(0);
      expect(ev.shortDesc.trim().length).toBeGreaterThan(0);
      expect(ev.stampText.trim().length).toBeGreaterThan(0);
      expect(ev.artUrl).toBe(`/cards/${cardType}.webp`);
      expect(ev.durationMs).toBe(ev.hasCenterStage ? 3400 : [1900, 2500, 3200][ev.tier - 1]);
    }
  });

  it('allows 3400 ms for center-stage results and preserves the cast window', () => {
    const params = {
      id: 1,
      cardType: 'gambleMagicDice',
      cardNameStyle: 'classic',
      actorName: 'Player',
      hasCenterStage: true,
    } as const;
    expect(buildCardVfxEvent({ ...params, mode: 'impact' }).durationMs).toBe(3400);
    expect(buildCardVfxEvent({ ...params, mode: 'cast' }).durationMs).toBe(4800);
  });

  it('configures Không! (nope) with the Tier-2 blockingPalm preset and dawnSolarPower as Tier 3', () => {
    const nopeEv = buildCardVfxEvent({
      id: 10,
      cardType: 'nope',
      mode: 'impact',
      cardNameStyle: 'classic',
      actorName: 'Tiểu Long Nữ',
    });
    expect(nopeEv.tier).toBe(2);
    expect(nopeEv.variant).toBe('blockingPalm');
    expect(nopeEv.stampText).toBe('✋ KHÔNG!');
    expect(nopeEv.shakeMode).toBe('normal');

    const blockedEv = buildCardVfxEvent({
      id: 11,
      cardType: 'nope',
      mode: 'impact',
      cardNameStyle: 'classic',
      actorName: 'Kiều Phong',
      isNopeBlocked: true,
    });
    expect(blockedEv.variant).toBe('blockingPalm');
    expect(blockedEv.stampText).toBe('❌ BỊ CHẶN!');
    expect(blockedEv.isBlockedOutcome).toBe(true);

    const solarEv = buildCardVfxEvent({
      id: 12,
      cardType: 'dawnSolarPower',
      mode: 'impact',
      cardNameStyle: 'classic',
      actorName: 'Trương Vô Kỵ',
    });
    expect(solarEv.tier).toBe(3);
    expect(solarEv.shakeMode).toBe('hard');
  });

  it('infers base-pack and legacy GameEvent cardType accurately even when ev.cardType is omitted', () => {
    const samples: Array<[GameEvent, string]> = [
      [{ id: 1, kind: 'explode', victimId: 'p1', cause: 'exploding' }, 'exploding'],
      [{ id: 2, kind: 'explode', victimId: 'p1', cause: 'imploding' }, 'imploding'],
      [{ id: 3, kind: 'steal', fromId: 'p1', toId: 'p2', source: 'favor' }, 'favor'],
      [{ id: 4, kind: 'effect', effect: 'attack', actorId: 'p1' }, 'attack'],
      [{ id: 5, kind: 'effect', effect: 'targetedAttack', actorId: 'p1' }, 'targetedAttack'],
      [{ id: 6, kind: 'effect', effect: 'skip', actorId: 'p1' }, 'skip'],
      [{ id: 7, kind: 'effect', effect: 'superSkip', actorId: 'p1' }, 'superSkip'],
      [{ id: 8, kind: 'effect', effect: 'reverse', actorId: 'p1' }, 'reverse'],
      [{ id: 9, kind: 'effect', effect: 'shuffle', actorId: 'p1' }, 'shuffle'],
      [{ id: 10, kind: 'effect', effect: 'catomicBomb', actorId: 'p1' }, 'catomicBomb'],
      [{ id: 11, kind: 'effect', effect: 'future', actorId: 'p1', label: '×5' }, 'seeFuture5'],
      [{ id: 12, kind: 'effect', effect: 'alterFuture', actorId: 'p1', label: 'Chia sẻ' }, 'shareFuture'],
      [{ id: 13, kind: 'effect', effect: 'nopeBlocked', actorId: 'p1' }, 'nope'],
      [{ id: 14, kind: 'effect', effect: 'defuse', actorId: 'p1', label: 'Mèo Xác Sống' }, 'zombieKitten'],
      [{ id: 15, kind: 'effect', effect: 'towerOfPower', actorId: 'p1' }, 'towerOfPower'],
      [{ id: 16, kind: 'effect', effect: 'garbage', actorId: 'p1' }, 'garbageCollection'],
    ];

    for (const [ev, expected] of samples) {
      expect(resolveEventCardType(ev)).toBe(expected);
    }

    expect(
      resolvePendingCardType({
        actorId: 'p1',
        cards: [{ id: 1, type: 'dawnMorning' }],
        kind: 'dawnMorning',
      }),
    ).toBe('dawnMorning');
  });

  it('dispatches every card to a registered 3D VFX by effect kind and variant', () => {
    const missing: string[] = [];
    const expected = new Set<string>();
    for (const cardType of ALL_CARD_TYPES) {
      const ev = buildCardVfxEvent({
        id: 99,
        cardType,
        mode: 'impact',
        cardNameStyle: 'classic',
        actorName: 'Tester',
      });
      expected.add(ev.variant);
      if (!resolveCardVfxBuilder(ev)) {
        missing.push(`${cardType}:${ev.effectKind}:${ev.variant}`);
      }
    }
    expect(missing).toEqual([]);
    expect(ALL_BESPOKE_VFX_VARIANTS).toEqual(expected);
  });

  it('keeps shared variant names separate across effect kinds and rejects unmatched variants', () => {
    const bomb = resolveCardVfxBuilder({ effectKind: 'bombExplode', variant: 'standard' });
    const defuse = resolveCardVfxBuilder({ effectKind: 'defuseLaser', variant: 'standard' });
    expect(bomb).toBeTypeOf('function');
    expect(defuse).toBeTypeOf('function');
    expect(bomb).not.toBe(defuse);
    expect(resolveCardVfxBuilder({ effectKind: 'bombExplode', variant: 'megaWave' })).not.toBe(bomb);
    expect(resolveCardVfxBuilder({ effectKind: 'iceAndCurse', variant: 'standard' })).toBeUndefined();
    expect(resolveCardVfxBuilder({ effectKind: 'ritualCast', variant: 'toString' })).toBeUndefined();
  });
});
