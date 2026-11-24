import { describe, expect, it } from 'vitest';
import { ALL_CARD_TYPES } from '../../shared/cards.ts';
import type { CardType, PlayerView } from '../../shared/types.ts';
import {
  CUTSCENE_SPECS,
  getCutscenePhase,
  getCutsceneSpec,
  resolveLiveCutsceneTrigger,
} from './cutsceneCatalog.ts';

function makeView(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    myId: 'p1',
    myBlind: false,
    zombieEnabled: false,
    hand: [],
    players: [
      {
        id: 'p1',
        name: 'Tuyết Hoa',
        alive: true,
        handCount: 4,
        markedCards: [],
        towerCount: 0,
        blind: false,
        barkingArmed: false,
      },
      {
        id: 'p2',
        name: 'Thanh Long',
        alive: true,
        handCount: 4,
        markedCards: [],
        towerCount: 0,
        blind: false,
        barkingArmed: false,
      },
    ],
    deckCount: 15,
    discard: [],
    turnIndex: 0,
    turnsRemaining: 1,
    direction: 1,
    phase: { kind: 'play' },
    log: [],
    ...overrides,
  };
}

describe('108-Card Full-Screen Cutscene Catalog', () => {
  it('defines bespoke 3D props and valid styling for all 108 cards', () => {
    expect(ALL_CARD_TYPES).toHaveLength(108);
    const propKinds = new Set<string>();

    for (const cardType of ALL_CARD_TYPES) {
      const spec = getCutsceneSpec(cardType);
      expect(spec.cardType).toBe(cardType);
      expect(spec.durationSec).toBeGreaterThanOrEqual(1.4);
      expect(spec.durationSec).toBeLessThanOrEqual(2.6);
      expect(spec.eyebrow.trim().length).toBeGreaterThan(3);
      expect(spec.stampText.trim().length).toBeGreaterThan(1);
      expect(spec.primaryCss).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(spec.secondaryCss).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(Number.isFinite(spec.primaryHex)).toBe(true);
      expect(Number.isFinite(spec.secondaryHex)).toBe(true);
      propKinds.add(spec.propKind);
    }

    expect(propKinds.size).toBeGreaterThanOrEqual(42);
    expect(Object.keys(CUTSCENE_SPECS)).toHaveLength(108);
  });

  it('scales phase progress proportionally across any custom duration', () => {
    const dur = 1.8;
    expect(getCutscenePhase(0, dur)).toEqual({
      phase: 'ascent',
      phaseProgress: 0,
      overallProgress: 0,
    });
    expect(getCutscenePhase(dur * 0.4, dur).phase).toBe('charge');
    expect(getCutscenePhase(dur * 0.7, dur).phase).toBe('unleash');
    expect(getCutscenePhase(dur * 0.95, dur).phase).toBe('outro');
    expect(getCutscenePhase(dur + 2, dur)).toEqual({
      phase: 'outro',
      phaseProgress: 1,
      overallProgress: 1,
    });
  });

  it('disambiguates live match events into exact CardType triggers', () => {
    const prev = makeView();

    const triggerCase = (cardType: CardType, view: PlayerView) => {
      const res = resolveLiveCutsceneTrigger(prev, view, 0, 1);
      expect(res?.cardType).toBe(cardType);
    };

    triggerCase(
      'seeFuture5',
      makeView({
        discard: [{ id: 10, type: 'seeFuture5' }],
        lastEvent: { id: 1, kind: 'effect', effect: 'future', actorId: 'p1' },
      }),
    );

    triggerCase(
      'alterFuture5',
      makeView({
        discard: [{ id: 11, type: 'alterFuture5' }],
        lastEvent: { id: 2, kind: 'effect', effect: 'alterFuture', actorId: 'p1' },
      }),
    );

    triggerCase(
      'shareFuture',
      makeView({
        discard: [{ id: 12, type: 'shareFuture' }],
        lastEvent: { id: 3, kind: 'effect', effect: 'alterFuture', actorId: 'p1', targetIds: ['p2'] },
      }),
    );

    triggerCase(
      'graveRobber',
      makeView({
        discard: [{ id: 13, type: 'graveRobber' }],
        lastEvent: { id: 4, kind: 'effect', effect: 'garbage', actorId: 'p1', label: 'Trộm Mộ' },
      }),
    );

    triggerCase(
      'clone',
      makeView({
        discard: [{ id: 14, type: 'clone' }],
        lastEvent: { id: 5, kind: 'effect', effect: 'shuffle', actorId: 'p1' },
      }),
    );

    triggerCase(
      'cat2',
      makeView({
        discard: [{ id: 15, type: 'cat2' }],
        lastEvent: { id: 6, kind: 'steal', fromId: 'p2', toId: 'p1', source: 'pair' },
      }),
    );

    triggerCase(
      'imploding',
      makeView({
        phase: { kind: 'placeImploding', playerId: 'p1' },
      }),
    );

    triggerCase(
      'streaking',
      makeView({
        hand: [
          { id: 20, type: 'streaking' },
          { id: 21, type: 'exploding' },
        ],
      }),
    );
  });
});
