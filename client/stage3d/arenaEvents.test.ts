import { describe, expect, it } from 'vitest';
import { ALL_CARD_TYPES, CARD_NAMES } from '../../shared/cards.ts';
import type { PlayerView } from '../../shared/types.ts';
import {
  AnimationQueue,
  ArenaEventBus,
  ArenaStateAdapter,
  type ArenaEvent,
} from './arenaEvents.ts';
import {
  CARD_ANIMATION_MAP,
  DEFAULT_CARD_ANIM,
  getCardAnimationSpec,
} from './cardAnimations.ts';
import { DEFAULT_SKILL, getSkillForCard, SKILLS_BY_TYPE } from './skills.ts';

function makeView(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    myId: 'p1',
    hand: [],
    myBlind: false,
    players: [
      {
        id: 'p1',
        name: 'An',
        alive: true,
        handCount: 5,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
      {
        id: 'p2',
        name: 'Bình',
        alive: true,
        handCount: 5,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
    ],
    deckCount: 20,
    discard: [],
    turnIndex: 0,
    turnsRemaining: 1,
    direction: 1,
    phase: { kind: 'play' },
    zombieEnabled: false,
    log: [],
    ...overrides,
  };
}

describe('cardAnimations mapping', () => {
  it('maps all 42 official cards plus custom prompt presets and falls back cleanly', () => {
    for (const cardType of ALL_CARD_TYPES) {
      expect(CARD_ANIMATION_MAP[cardType]).toBeDefined();
      expect(SKILLS_BY_TYPE[cardType]).toBeDefined();
      expect(SKILLS_BY_TYPE[cardType].tenChieu).toBe(CARD_NAMES[cardType]);
      const spec = getCardAnimationSpec(cardType);
      expect(spec.durationMs).toBeGreaterThan(0);
      expect(spec.durationMs).toBeLessThanOrEqual(3000);
    }

    const customIds = [
      'ngoi_no',
      'khoai_nong',
      'hoan_doi_so_phan',
      'cuoc_sinh_tu',
      'guong_phan_chieu',
      'dong_ho_cat',
      'cat_day',
      'don_cuoi',
      'meo_no_kep',
      'bom_lep',
    ];
    for (const id of customIds) {
      expect(CARD_ANIMATION_MAP[id]).toBeDefined();
    }

    expect(getCardAnimationSpec('future_expansion_xyz')).toBe(DEFAULT_CARD_ANIM);
    expect(getSkillForCard('future_expansion_xyz')).toBe(DEFAULT_SKILL);
    expect(CARD_NAMES.cat1).toBe('Liên Hoa Kiếm Ý');
    expect(CARD_NAMES.attack).toBe('Lưu Tinh Trảm Nguyệt');
  });
});

describe('ArenaStateAdapter & ArenaEventBus', () => {
  it('emits semantic match events on state transitions without mutating input snapshots', () => {
    const bus = new ArenaEventBus();
    const adapter = new ArenaStateAdapter();
    const seen: ArenaEvent[] = [];
    bus.on((ev) => seen.push(ev));

    // Initial baseline emits nothing
    const v0 = makeView();
    adapter.ingest(v0, bus);
    expect(seen).toHaveLength(0);

    // Attack played -> cardPlayed + attackApplied + turnChanged
    const v1 = makeView({
      discard: [{ id: 10, type: 'attack' }],
      turnIndex: 1,
      turnsRemaining: 2,
      lastEvent: { id: 1, kind: 'effect', effect: 'attack', actorId: 'p1', targetIds: ['p2'] },
    });
    const beforeSnapshot = JSON.stringify(v1);
    adapter.ingest(v1, bus);
    expect(JSON.stringify(v1)).toBe(beforeSnapshot);
    expect(seen.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['cardPlayed', 'attackApplied', 'turnChanged']),
    );
    seen.length = 0;

    // Nope reaction chain (without targetIds keeps compact payload, with targetIds preserves targetId)
    const v2 = makeView({
      discard: [{ id: 10, type: 'attack' }, { id: 11, type: 'nope' }],
      turnIndex: 1,
      turnsRemaining: 2,
      phase: {
        kind: 'nope',
        action: { actorId: 'p1', cards: [{ id: 10, type: 'attack' }], kind: 'attack', targetId: 'p2' },
        nopes: 2,
      },
      lastEvent: { id: 2, kind: 'effect', effect: 'nope', actorId: 'p2' },
    });
    adapter.ingest(v2, bus);
    expect(seen).toContainEqual({ kind: 'nopeChain', actorId: 'p2', count: 2, blocked: false });
    seen.length = 0;

    // Nope with explicit targetIds forwards targetId for 3D counter-strike choreography
    const v2b = makeView({
      discard: [...v2.discard, { id: 110, type: 'nope' }],
      turnIndex: 1,
      turnsRemaining: 2,
      phase: {
        kind: 'nope',
        action: { actorId: 'p1', cards: [{ id: 10, type: 'attack' }], kind: 'attack', targetId: 'p2' },
        nopes: 3,
      },
      lastEvent: { id: 3, kind: 'effect', effect: 'nope', actorId: 'p1', targetIds: ['p2'] },
    });
    adapter.ingest(v2b, bus);
    expect(seen).toContainEqual({
      kind: 'nopeChain',
      actorId: 'p1',
      targetId: 'p2',
      count: 3,
      blocked: false,
    });
    seen.length = 0;

    // Normal card draw
    const v3 = makeView({
      discard: v2b.discard,
      deckCount: 19,
      turnIndex: 0,
      lastEvent: v2b.lastEvent,
    });
    adapter.ingest(v3, bus);
    expect(seen).toContainEqual({ kind: 'cardDrawn', actorId: 'p2', deckCount: 19, dangerTop: false });
    seen.length = 0;

    // Bomb drawn -> defused
    const v4 = makeView({
      discard: [...v3.discard, { id: 12, type: 'defuse' }],
      deckCount: 19,
      phase: { kind: 'defuse', playerId: 'p1', mustRevive: false },
      lastEvent: { id: 4, kind: 'effect', effect: 'defuse', actorId: 'p1', label: 'Gỡ Bom' },
    });
    adapter.ingest(v4, bus);
    expect(seen).toContainEqual({ kind: 'bombDrawn', victimId: 'p1', cause: 'exploding' });
    expect(seen).toContainEqual({ kind: 'defused', actorId: 'p1', isZombie: false });
    seen.length = 0;

    // Explode + player eliminated + winner
    const v5 = makeView({
      discard: [...v4.discard, { id: 99, type: 'exploding' }],
      deckCount: 18,
      players: [
        { ...v0.players[0], alive: true },
        { ...v0.players[1], alive: false },
      ],
      phase: { kind: 'over', winnerId: 'p1' },
      lastEvent: { id: 5, kind: 'explode', victimId: 'p2', cause: 'exploding' },
    });
    adapter.ingest(v5, bus);
    expect(seen.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['exploded', 'playerEliminated', 'gameWon']),
    );
    seen.length = 0;

    // Revival + direction change + status attached & resolved
    const v6 = makeView({
      discard: [...v5.discard, { id: 100, type: 'zombieKitten' }],
      deckCount: 18,
      direction: -1,
      players: [
        { ...v0.players[0], alive: true, towerCount: 6 },
        { ...v0.players[1], alive: true, blind: true },
      ],
      phase: { kind: 'play' },
      lastEvent: { id: 6, kind: 'effect', effect: 'revive', actorId: 'p1', targetIds: ['p2'] },
    });
    adapter.ingest(v6, bus);
    expect(seen).toContainEqual({ kind: 'playerRevived', playerId: 'p2', actorId: 'p1' });
    expect(seen).toContainEqual({ kind: 'directionChanged', direction: -1 });
    expect(seen).toContainEqual({ kind: 'statusAttached', statusKind: 'towerOfPower', toId: 'p1' });
    expect(seen).toContainEqual({ kind: 'statusAttached', statusKind: 'curseCatButt', toId: 'p2' });
    seen.length = 0;

    const v7 = makeView({
      discard: v6.discard,
      deckCount: 17,
      direction: -1,
      players: [
        { ...v0.players[0], alive: true, towerCount: 6 },
        { ...v0.players[1], alive: true, blind: false },
      ],
      phase: { kind: 'play' },
      lastEvent: v6.lastEvent,
    });
    adapter.ingest(v7, bus);
    expect(seen).toContainEqual({ kind: 'statusResolved', statusKind: 'curseCatButt', playerId: 'p2' });
  });
});

describe('AnimationQueue', () => {
  it('runs sequentially, caps at 3s, honors skipCurrent/skipAll and reducedMotion', () => {
    const queue = new AnimationQueue();
    const started: number[] = [];
    const finished: number[] = [];

    const evA: ArenaEvent = { kind: 'cardDrawn', actorId: 'p1', deckCount: 10, dangerTop: false };
    const evB: ArenaEvent = { kind: 'exploded', victimId: 'p2', cause: 'exploding' };

    queue.enqueue(evA, { preset: 'default', durationMs: 9000, color: 0xffffff, label: 'A' });
    queue.enqueue(evB, { preset: 'explode', durationMs: 1200, color: 0xff0000, label: 'B' });

    // Start first animation
    queue.tick(0.016, (q) => started.push(q.id), (q) => finished.push(q.id));
    expect(started).toEqual([1]);
    expect(queue.getStatus()).toEqual({ active: true, label: 'A', pendingCount: 1 });

    // Still active at 2.9s (capped at 3.0s, not 9.0s)
    queue.tick(2.9, (q) => started.push(q.id), (q) => finished.push(q.id));
    expect(finished).toEqual([]);

    // Finishes at 3.0s and immediately starts B
    queue.tick(0.15, (q) => started.push(q.id), (q) => finished.push(q.id));
    expect(finished).toEqual([1]);
    expect(started).toEqual([1, 2]);
    expect(queue.getStatus().label).toBe('B');

    // Skip current clears B immediately
    queue.skipCurrent((q) => finished.push(q.id));
    expect(finished).toEqual([1, 2]);
    expect(queue.getStatus().active).toBe(false);

    // Reduced motion shrinks durations <= 0.22s and skipAll clears pending queue
    queue.setReducedMotion(true);
    queue.enqueue(evA, { preset: 'default', durationMs: 2500, color: 0xffffff, label: 'RM1' });
    queue.enqueue(evB, { preset: 'explode', durationMs: 2500, color: 0xff0000, label: 'RM2' });
    queue.tick(0.01, (q) => started.push(q.id), (q) => finished.push(q.id));
    queue.tick(0.25, (q) => started.push(q.id), (q) => finished.push(q.id));
    expect(finished).toContain(3);
    expect(queue.getStatus().active).toBe(true);

    queue.skipAll();
    expect(queue.getStatus()).toEqual({ active: false, label: '', pendingCount: 0 });
  });
});
