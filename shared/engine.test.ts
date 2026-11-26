import { describe, expect, it } from 'vitest';
import { CARD_COUNTS, createBaseDeck } from './cards.ts';
import {
  applyAction,
  createGame,
  eliminatePlayer,
  resolvePending,
  viewFor,
} from './engine.ts';
import type { Card, CardType, GameState, Player } from './types.ts';

function card(id: number, type: CardType): Card {
  return { id, type };
}

function makeState(overrides: Partial<GameState> & { players: Player[] }): GameState {
  return {
    deck: [],
    discard: [],
    turnIndex: 0,
    turnsRemaining: 1,
    direction: 1,
    phase: { kind: 'play' },
    rng: 12345,
    log: [],
    ...overrides,
  };
}

function mustApply(
  state: GameState,
  playerId: string,
  action: Parameters<typeof applyAction>[2],
): GameState {
  const res = applyAction(state, playerId, action);
  if (!res.ok) {
    throw new Error(`Expected ok=true, got error: ${res.error}`);
  }
  return res.state;
}

describe('cards & setup', () => {
  it('builds a 32-card base deck with exact counts and unique ids', () => {
    const deck = createBaseDeck();
    expect(deck).toHaveLength(32);
    expect(new Set(deck.map((c) => c.id)).size).toBe(32);

    const counts = new Map<CardType, number>();
    for (const c of deck) {
      counts.set(c.type, (counts.get(c.type) ?? 0) + 1);
    }
    for (const [type, expected] of Object.entries(CARD_COUNTS)) {
      expect(counts.get(type as CardType)).toBe(expected);
    }
  });

  it.each([2, 3, 4, 5])('sets up valid starting state for %i players', (n) => {
    const players = Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Người ${i + 1}`,
    }));
    const state = createGame(players, 42);

    expect(state.players).toHaveLength(n);
    const expectedHand = Math.min(4, Math.floor(22 / n)) + 1;
    for (const p of state.players) {
      expect(p.alive).toBe(true);
      expect(p.hand).toHaveLength(expectedHand);
      expect(p.hand.some((c) => c.type === 'defuse')).toBe(true);
      expect(p.hand.some((c) => c.type === 'exploding')).toBe(false);
    }

    const deckExploding = state.deck.filter((c) => c.type === 'exploding').length;
    const deckDefuse = state.deck.filter((c) => c.type === 'defuse').length;
    const expectedExtraDefuse = n <= 3 ? 2 : 6 - n;

    expect(deckExploding).toBe(n - 1);
    expect(deckDefuse).toBe(expectedExtraDefuse);

    const allCards = [...state.players.flatMap((p) => p.hand), ...state.deck];
    const expectedTotal = 22 + n + expectedExtraDefuse + (n - 1);
    expect(allCards).toHaveLength(expectedTotal);
    expect(new Set(allCards.map((c) => c.id)).size).toBe(expectedTotal);
  });

  it('rejects fewer than 2 or more than 5 players', () => {
    expect(() => createGame([{ id: 'p1', name: 'A' }], 1)).toThrow();
    expect(() =>
      createGame(
        Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
        1,
      ),
    ).toThrow();
  });
});

describe('validation & immutability', () => {
  it('rejects out-of-turn, missing card, invalid combos, and actions during nope phase without mutating state', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'nope'),
            card(2, 'defuse'),
            card(3, 'cat1'),
            card(4, 'cat2'),
            card(5, 'skip'),
          ],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(6, 'skip')],
        },
      ],
      deck: [card(7, 'cat3')],
    });
    const snapshot = structuredClone(state);

    expect(applyAction(state, 'p2', { type: 'play', cardIds: [6] }).ok).toBe(false);
    expect(applyAction(state, 'p2', { type: 'draw' }).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardIds: [999] }).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardIds: [1] }).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardIds: [2] }).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardIds: [3] }).ok).toBe(false);
    expect(
      applyAction(state, 'p1', { type: 'play', cardIds: [3, 3], targetId: 'p2' }).ok,
    ).toBe(false);
    expect(
      applyAction(state, 'p1', { type: 'play', cardIds: [3, 4], targetId: 'p2' }).ok,
    ).toBe(false);
    expect(state).toEqual(snapshot);

    const nopePhase = mustApply(state, 'p1', { type: 'play', cardIds: [5] });
    expect(nopePhase.phase.kind).toBe('nope');
    const nopeSnap = structuredClone(nopePhase);
    expect(applyAction(nopePhase, 'p1', { type: 'draw' }).ok).toBe(false);
    expect(applyAction(nopePhase, 'p1', { type: 'play', cardIds: [3] }).ok).toBe(false);
    expect(nopePhase).toEqual(nopeSnap);
  });
});

describe('nope parity', () => {
  it('applies with 0 nopes, cancels with 1 nope, applies with 2 nopes', () => {
    const base = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'skip'), card(2, 'nope')],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(3, 'nope')],
        },
      ],
      deck: [card(10, 'cat1')],
    });

    // 0 nopes -> skip applies (advances turn to p2)
    const p0 = mustApply(base, 'p1', { type: 'play', cardIds: [1] });
    const r0 = resolvePending(p0);
    expect(r0.phase).toEqual({ kind: 'play' });
    expect(r0.turnIndex).toBe(1);

    // 1 nope -> cancelled (stays p1's turn, both skip and nope in discard)
    const n1 = mustApply(p0, 'p2', { type: 'nope', cardId: 3 });
    const r1 = resolvePending(n1);
    expect(r1.phase).toEqual({ kind: 'play' });
    expect(r1.turnIndex).toBe(0);
    expect(r1.discard.map((c) => c.id)).toEqual([1, 3]);

    // 2 nopes -> actor nopes back -> skip applies
    const n2 = mustApply(n1, 'p1', { type: 'nope', cardId: 2 });
    const r2 = resolvePending(n2);
    expect(r2.phase).toEqual({ kind: 'play' });
    expect(r2.turnIndex).toBe(1);
    expect(r2.discard.map((c) => c.id)).toEqual([1, 3, 2]);
  });
});

describe('attack & skip', () => {
  it('stacks attack turns (1 -> 2 -> 4) and skips dead players', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'attack')] },
        { id: 'p2', name: 'Bình', alive: false, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(2, 'attack')] },
      ],
    });

    const p1Play = mustApply(state, 'p1', { type: 'play', cardIds: [1] });
    const afterFirst = resolvePending(p1Play);
    expect(afterFirst.turnIndex).toBe(2);
    expect(afterFirst.turnsRemaining).toBe(2);

    const p3Play = mustApply(afterFirst, 'p3', { type: 'play', cardIds: [2] });
    const afterSecond = resolvePending(p3Play);
    expect(afterSecond.turnIndex).toBe(0);
    expect(afterSecond.turnsRemaining).toBe(4);
  });

  it('decrements turnsRemaining on skip without advancing when > 1 turn remains', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'skip'), card(2, 'skip')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      turnsRemaining: 2,
    });

    const s1 = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [1] }));
    expect(s1.turnIndex).toBe(0);
    expect(s1.turnsRemaining).toBe(1);

    const s2 = resolvePending(mustApply(s1, 'p1', { type: 'play', cardIds: [2] }));
    expect(s2.turnIndex).toBe(1);
    expect(s2.turnsRemaining).toBe(1);
  });
});

describe('exploding, defuse & win condition', () => {
  it('defuses exploding kitten and places it at chosen deck position', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'defuse')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [card(99, 'exploding'), card(10, 'cat1'), card(11, 'cat2')],
      turnsRemaining: 2,
    });

    const defusing = mustApply(state, 'p1', { type: 'draw' });
    expect(defusing.phase.kind).toBe('defuse');
    expect(defusing.players[0].hand).toHaveLength(0);
    expect(defusing.discard.map((c) => c.id)).toEqual([1]);

    // Invalid placement fails cleanly
    expect(applyAction(defusing, 'p1', { type: 'placeExploding', position: -1 }).ok).toBe(false);
    expect(applyAction(defusing, 'p1', { type: 'placeExploding', position: 3 }).ok).toBe(false);

    const placed = mustApply(defusing, 'p1', { type: 'placeExploding', position: 1 });
    expect(placed.phase).toEqual({ kind: 'play' });
    expect(placed.deck.map((c) => c.id)).toEqual([10, 99, 11]);
    expect(placed.turnIndex).toBe(0);
    expect(placed.turnsRemaining).toBe(1);
  });

  it('eliminates player without defuse and ends game when 1 survivor remains', () => {
    const threePlayers = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'cat1')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(98, 'exploding'), card(99, 'exploding')],
      turnsRemaining: 2,
    });

    const afterP1Explodes = mustApply(threePlayers, 'p1', { type: 'draw' });
    expect(afterP1Explodes.players[0].alive).toBe(false);
    expect(afterP1Explodes.discard.map((c) => c.id)).toEqual([98]);
    expect(afterP1Explodes.turnIndex).toBe(1);
    expect(afterP1Explodes.turnsRemaining).toBe(1);
    expect(afterP1Explodes.phase).toEqual({ kind: 'play' });

    const gameOver = mustApply(afterP1Explodes, 'p2', { type: 'draw' });
    expect(gameOver.players[1].alive).toBe(false);
    expect(gameOver.phase).toEqual({ kind: 'over', winnerId: 'p3' });
    expect(applyAction(gameOver, 'p3', { type: 'draw' }).ok).toBe(false);
  });
});

describe('favor, combos & future', () => {
  it('handles favor flow including victim selection', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'favor')] },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(2, 'cat1'), card(3, 'defuse')],
        },
      ],
    });

    const pending = mustApply(state, 'p1', {
      type: 'play',
      cardIds: [1],
      targetId: 'p2',
    });
    const awaitingFavor = resolvePending(pending);
    expect(awaitingFavor.phase).toEqual({
      kind: 'favor',
      victimId: 'p2',
      actorId: 'p1',
    });

    expect(applyAction(awaitingFavor, 'p1', { type: 'giveFavor', cardId: 2 }).ok).toBe(false);
    const done = mustApply(awaitingFavor, 'p2', { type: 'giveFavor', cardId: 3 });
    expect(done.phase).toEqual({ kind: 'play' });
    expect(done.players[0].hand.map((c) => c.id)).toEqual([3]);
    expect(done.players[1].hand.map((c) => c.id)).toEqual([2]);
  });

  it('handles pair steal, triple named hit/miss, and five-card discard pick', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'cat1'),
            card(2, 'cat1'),
            card(3, 'cat2'),
            card(4, 'cat2'),
            card(5, 'cat2'),
            card(6, 'cat1'),
            card(7, 'cat2'),
            card(8, 'cat3'),
            card(9, 'cat4'),
            card(10, 'cat5'),
          ],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(20, 'skip'), card(21, 'attack')],
        },
      ],
      discard: [card(30, 'defuse')],
    });

    // Pair steals 1 card from p2
    const afterPair = resolvePending(
      mustApply(state, 'p1', {
        type: 'play',
        cardIds: [1, 2],
        targetId: 'p2',
      }),
    );
    expect(afterPair.players[1].hand).toHaveLength(1);
    expect(afterPair.players[0].hand).toHaveLength(9);

    // Triple miss when p2 does not have 'future'
    const afterMiss = resolvePending(
      mustApply(afterPair, 'p1', {
        type: 'play',
        cardIds: [3, 4, 5],
        targetId: 'p2',
        namedType: 'future',
      }),
    );
    expect(afterMiss.players[1].hand).toHaveLength(1);
    expect(afterMiss.players[0].hand).toHaveLength(6);

    // Triple hit when targeting whatever card p2 still holds
    const remainingP2Card = afterMiss.players[1].hand[0];
    const p1Cards = afterMiss.players[0].hand;
    const fiveIds = p1Cards
      .filter((c) => [6, 7, 8, 9, 10].includes(c.id))
      .map((c) => c.id);
    expect(fiveIds).toHaveLength(5);

    // Five distinct cats picks defuse from discard
    const afterFive = resolvePending(
      mustApply(afterMiss, 'p1', {
        type: 'play',
        cardIds: fiveIds,
        namedType: 'defuse',
      }),
    );
    expect(afterFive.players[0].hand.some((c) => c.id === 30)).toBe(true);
    expect(afterFive.discard.some((c) => c.id === 30)).toBe(false);

    // Also test triple hit explicitly
    const hitBase = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'cat3'), card(2, 'cat3'), card(3, 'cat3')],
        },
        { id: 'p2', name: 'Bình', alive: true, hand: [remainingP2Card] },
      ],
    });
    const afterHit = resolvePending(
      mustApply(hitBase, 'p1', {
        type: 'play',
        cardIds: [1, 2, 3],
        targetId: 'p2',
        namedType: remainingP2Card.type,
      }),
    );
    expect(afterHit.players[0].hand.map((c) => c.id)).toEqual([remainingP2Card.id]);
    expect(afterHit.players[1].hand).toHaveLength(0);
  });

  it('shows future reveal only to actor and clears it on actor next successful action', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'future'), card(2, 'skip')],
        },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [card(101, 'cat1'), card(102, 'cat2'), card(103, 'cat3'), card(104, 'cat4')],
    });

    const revealed = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(revealed.reveal?.playerId).toBe('p1');
    expect(revealed.reveal?.cards.map((c) => c.id)).toEqual([101, 102, 103]);

    expect(viewFor(revealed, 'p1').reveal?.cards.map((c) => c.id)).toEqual([101, 102, 103]);
    expect(viewFor(revealed, 'p2').reveal).toBeUndefined();

    const afterNextAction = mustApply(revealed, 'p1', { type: 'play', cardIds: [2] });
    expect(afterNextAction.reveal).toBeUndefined();
  });
});

describe('viewFor privacy', () => {
  it('hides other hands, deck contents, defuse exploding card, and other player reveals', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(111, 'cat1')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(222, 'nope'), card(223, 'defuse')] },
      ],
      deck: [card(333, 'attack'), card(334, 'skip')],
      discard: [card(444, 'favor')],
      phase: { kind: 'defuse', playerId: 'p1', card: card(555, 'exploding'), endsTurn: true },
      reveal: { playerId: 'p1', cards: [card(333, 'attack')] },
    });

    const p2View = viewFor(state, 'p2');
    expect(p2View.myId).toBe('p2');
    expect(p2View.hand.map((c) => c.id)).toEqual([222, 223]);
    expect(p2View.deckCount).toBe(2);
    expect(p2View.players).toEqual([
      {
        id: 'p1',
        name: 'An',
        alive: true,
        handCount: 1,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
      {
        id: 'p2',
        name: 'Bình',
        alive: true,
        handCount: 2,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
    ]);
    expect(p2View.phase).toEqual({ kind: 'defuse', playerId: 'p1' });
    expect(p2View.reveal).toBeUndefined();

    const serialized = JSON.stringify(p2View);
    expect(serialized).not.toContain('111');
    expect(serialized).not.toContain('333');
    expect(serialized).not.toContain('334');
    expect(serialized).not.toContain('555');
    expect(serialized).toContain('444');
  });
});

describe('eliminatePlayer', () => {
  it('advances turn, removes 1 exploding from deck to discard, and logs elimination', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'cat1')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(2, 'cat2')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(3, 'cat3')] },
      ],
      deck: [card(10, 'skip'), card(91, 'exploding'), card(92, 'exploding')],
      turnIndex: 0,
      turnsRemaining: 2,
    });

    const res = eliminatePlayer(state, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);

    expect(res.state.players[0].alive).toBe(false);
    expect(res.state.deck.map((c) => c.id)).toEqual([10, 92]);
    expect(res.state.discard.map((c) => c.id)).toEqual([91]);
    expect(res.state.turnIndex).toBe(1);
    expect(res.state.turnsRemaining).toBe(1);
    expect(res.state.log.at(-1)).toContain('mất kết nối');
  });

  it('discards held exploding card when eliminated during defuse', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(92, 'exploding'), card(10, 'cat1')],
      phase: { kind: 'defuse', playerId: 'p1', card: card(91, 'exploding'), endsTurn: true },
      turnIndex: 0,
    });

    const res = eliminatePlayer(state, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);

    expect(res.state.phase).toEqual({ kind: 'play' });
    expect(res.state.discard.map((c) => c.id)).toEqual([91]);
    expect(res.state.deck.map((c) => c.id)).toEqual([92, 10]);
    expect(res.state.turnIndex).toBe(1);
  });

  it('clears blocked favor and nope phases referencing the eliminated player', () => {
    const favorState = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(1, 'cat1')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(91, 'exploding'), card(92, 'exploding')],
      phase: { kind: 'favor', victimId: 'p2', actorId: 'p1' },
      turnIndex: 0,
    });
    const afterFavorElim = eliminatePlayer(favorState, 'p2');
    expect(afterFavorElim.ok).toBe(true);
    if (!afterFavorElim.ok) throw new Error(afterFavorElim.error);
    expect(afterFavorElim.state.phase).toEqual({ kind: 'play' });
    expect(afterFavorElim.state.turnIndex).toBe(0);

    const nopeState = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(91, 'exploding'), card(92, 'exploding')],
      phase: {
        kind: 'nope',
        action: { actorId: 'p1', cards: [card(5, 'skip')], kind: 'skip' },
        nopes: 0,
      },
      turnIndex: 0,
    });
    const afterNopeElim = eliminatePlayer(nopeState, 'p1');
    expect(afterNopeElim.ok).toBe(true);
    if (!afterNopeElim.ok) throw new Error(afterNopeElim.error);
    expect(afterNopeElim.state.phase).toEqual({ kind: 'play' });
    expect(afterNopeElim.state.turnIndex).toBe(1);
  });

  it('sets game over with winner when only 1 survivor remains', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [card(91, 'exploding')],
      turnIndex: 0,
    });

    const res = eliminatePlayer(state, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);
    expect(res.state.phase).toEqual({ kind: 'over', winnerId: 'p2' });
  });
});

describe('Imploding Kittens expansion', () => {
  it.each([2, 3, 4, 5])('sets up imploding deck for %i players with 1 imploding and n-2 exploding', (n) => {
    const players = Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Người ${i + 1}`,
    }));
    const state = createGame(players, 77, { expansions: { imploding: true } });

    const implodingCards = state.deck.filter((c) => c.type === 'imploding');
    const explodingCards = state.deck.filter((c) => c.type === 'exploding');
    const extraDefuses = state.deck.filter((c) => c.type === 'defuse').length;
    const expectedExtraDefuse = n <= 3 ? 2 : 6 - n;

    expect(implodingCards).toHaveLength(1);
    expect(implodingCards[0].faceUp).toBe(false);
    expect(explodingCards).toHaveLength(Math.max(0, n - 2));
    expect(extraDefuses).toBe(expectedExtraDefuse);

    const allCards = [...state.players.flatMap((p) => p.hand), ...state.deck];
    const expectedTotal = 32 + n + expectedExtraDefuse + (n - 1);
    expect(allCards).toHaveLength(expectedTotal);
    expect(new Set(allCards.map((c) => c.id)).size).toBe(expectedTotal);
  });

  it('flips face-down imploding kitten without consuming defuse, exposes topDeckFaceUp, and kills through defuse when face-up', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'defuse')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(2, 'defuse')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(3, 'cat1')] },
      ],
      deck: [{ id: 90, type: 'imploding', faceUp: false }, card(10, 'cat1')],
    });

    // Draw face-down imploding -> enters placeImploding, defuse stays in p1's hand
    const placing = mustApply(state, 'p1', { type: 'draw' });
    expect(placing.phase).toEqual({
      kind: 'placeImploding',
      playerId: 'p1',
      card: { id: 90, type: 'imploding', faceUp: true },
      endsTurn: true,
    });
    expect(placing.players[0].hand).toHaveLength(1);
    expect(viewFor(placing, 'p2').phase).toEqual({
      kind: 'placeImploding',
      playerId: 'p1',
    });

    // Place face-up imploding at top (position 0) -> topDeckFaceUp visible to everyone
    const placed = mustApply(placing, 'p1', { type: 'placeImploding', position: 0 });
    expect(placed.turnIndex).toBe(1);
    expect(viewFor(placed, 'p3').topDeckFaceUp).toEqual({
      id: 90,
      type: 'imploding',
      faceUp: true,
    });

    // p2 draws face-up imploding WITH defuse in hand -> explodes immediately, defuse unused
    const boom = mustApply(placed, 'p2', { type: 'draw' });
    expect(boom.players[1].alive).toBe(false);
    expect(boom.players[1].hand.map((c) => c.id)).toEqual([2]);
    expect(boom.discard.map((c) => c.id)).toEqual([90]);
    expect(boom.turnIndex).toBe(2);
  });

  it('handles reverse, targetedAttack, and drawBottom', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'reverse'), card(2, 'targetedAttack')],
        },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(3, 'drawBottom')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(10, 'cat1'), card(11, 'skip')],
    });

    // p1 plays reverse -> direction becomes -1 and turn advances from 0 to 2 (p3)
    const reversed = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [1] }));
    expect(reversed.direction).toBe(-1);
    expect(reversed.turnIndex).toBe(2);

    // p3 draws top (cat1) -> advances in direction -1 to 1 (p2)
    const p3Drew = mustApply(reversed, 'p3', { type: 'draw' });
    expect(p3Drew.turnIndex).toBe(1);

    // p2 plays drawBottom -> draws bottom card (skip, id 11) -> advances to 0 (p1)
    const p2Bottom = resolvePending(
      mustApply(p3Drew, 'p2', { type: 'play', cardIds: [3] }),
    );
    expect(p2Bottom.players[1].hand.map((c) => c.id)).toContain(11);
    expect(p2Bottom.deck.map((c) => c.id)).toEqual([]);
    expect(p2Bottom.turnIndex).toBe(0);

    // p1 plays targetedAttack on p3 (skipping p2) -> p3 gets 2 turns
    const attacked = resolvePending(
      mustApply(p2Bottom, 'p1', {
        type: 'play',
        cardIds: [2],
        targetId: 'p3',
      }),
    );
    expect(attacked.turnIndex).toBe(2);
    expect(attacked.turnsRemaining).toBe(2);
  });

  it('handles alterFuture with private phase cards and permutation validation', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'alterFuture')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [card(10, 'cat1'), card(11, 'cat2'), card(12, 'cat3'), card(13, 'cat4')],
    });

    const altering = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [1] }));
    expect(altering.phase.kind).toBe('alterFuture');

    const p1View = viewFor(altering, 'p1');
    const p2View = viewFor(altering, 'p2');
    expect(p1View.phase.kind === 'alterFuture' && p1View.phase.cards?.map((c) => c.id)).toEqual([
      10, 11, 12,
    ]);
    expect(p2View.phase).toEqual({ kind: 'alterFuture', playerId: 'p1' });

    // Reject wrong player or invalid permutation
    expect(
      applyAction(altering, 'p2', { type: 'reorderFuture', cardIds: [12, 11, 10] }).ok,
    ).toBe(false);
    expect(
      applyAction(altering, 'p1', { type: 'reorderFuture', cardIds: [10, 10, 11] }).ok,
    ).toBe(false);

    // Valid reorder puts [12, 10, 11] on top, keeping 13 underneath
    const reordered = mustApply(altering, 'p1', {
      type: 'reorderFuture',
      cardIds: [12, 10, 11],
    });
    expect(reordered.phase).toEqual({ kind: 'play' });
    expect(reordered.deck.map((c) => c.id)).toEqual([12, 10, 11, 13]);
    expect(reordered.turnIndex).toBe(0);
  });

  it('supports feral cat as wildcard for 2/3/5 cat combos and rejects pairing with action cards', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'cat1'),
            card(2, 'feral'),
            card(3, 'cat2'),
            card(4, 'feral'),
            card(5, 'feral'),
            card(6, 'cat1'),
            card(7, 'cat2'),
            card(8, 'cat3'),
            card(9, 'cat4'),
            card(10, 'feral'),
            card(11, 'skip'),
          ],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(20, 'attack'), card(21, 'nope')],
        },
      ],
      discard: [card(30, 'defuse')],
    });

    // Reject [skip, feral] and [cat1, cat2, feral]
    expect(
      applyAction(state, 'p1', { type: 'play', cardIds: [11, 2], targetId: 'p2' }).ok,
    ).toBe(false);
    expect(
      applyAction(state, 'p1', {
        type: 'play',
        cardIds: [1, 3, 2],
        targetId: 'p2',
        namedType: 'attack',
      }).ok,
    ).toBe(false);

    // Pair [cat1, feral]
    const afterPair = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1, 2], targetId: 'p2' }),
    );
    expect(afterPair.players[1].hand).toHaveLength(1);

    // Triple [cat2, feral, feral] naming remaining card in p2's hand
    const targetCardType = afterPair.players[1].hand[0].type;
    const afterTriple = resolvePending(
      mustApply(afterPair, 'p1', {
        type: 'play',
        cardIds: [3, 4, 5],
        targetId: 'p2',
        namedType: targetCardType,
      }),
    );
    expect(afterTriple.players[1].hand).toHaveLength(0);

    // Five [cat1, cat2, cat3, cat4, feral] picks defuse from discard
    const afterFive = resolvePending(
      mustApply(afterTriple, 'p1', {
        type: 'play',
        cardIds: [6, 7, 8, 9, 10],
        namedType: 'defuse',
      }),
    );
    expect(afterFive.players[0].hand.some((c) => c.id === 30)).toBe(true);
  });
});

describe('Streaking Kittens expansion', () => {
  it.each([2, 3, 4, 5])('sets up streaking deck for %i players with n total bombs alone and with imploding', (n) => {
    const players = Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Người ${i + 1}`,
    }));

    const streakingOnly = createGame(players, 88, {
      expansions: { streaking: true },
    });
    const expectedExtraDefuse = n <= 3 ? 2 : 6 - n;
    expect(streakingOnly.deck.filter((c) => c.type === 'exploding')).toHaveLength(n);
    const allCards1 = [
      ...streakingOnly.players.flatMap((p) => p.hand),
      ...streakingOnly.deck,
    ];
    expect(allCards1).toHaveLength(36 + n + expectedExtraDefuse + n);
    expect(new Set(allCards1.map((c) => c.id)).size).toBe(allCards1.length);

    const both = createGame(players, 99, {
      expansions: { imploding: true, streaking: true },
    });
    expect(both.deck.filter((c) => c.type === 'imploding')).toHaveLength(1);
    expect(both.deck.filter((c) => c.type === 'exploding')).toHaveLength(n - 1);
    const allCards2 = [...both.players.flatMap((p) => p.hand), ...both.deck];
    expect(allCards2).toHaveLength(46 + n + expectedExtraDefuse + n);
    expect(new Set(allCards2.map((c) => c.id)).size).toBe(allCards2.length);
  });

  it('allows holding 1 exploding silently with streaking, explodes on 2nd or when losing streaking or stealing exploding', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'streaking'), card(2, 'defuse')],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(3, 'favor')],
        },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(91, 'exploding'), card(92, 'exploding'), card(10, 'cat1')],
    });

    // p1 draws 1st exploding while holding streaking -> kept secretly in hand, turn advances to p2
    const afterFirst = mustApply(state, 'p1', { type: 'draw' });
    expect(afterFirst.players[0].alive).toBe(true);
    expect(afterFirst.players[0].hand.some((c) => c.id === 91)).toBe(true);
    expect(afterFirst.turnIndex).toBe(1);
    expect(afterFirst.log.at(-1)).toBe('An rút 1 lá bài');

    // p2 plays Favor on p1 and p1 gives streaking -> p1 loses capacity while holding exploding -> defuse triggers with endsTurn=false (still p2's turn)
    const favorResolving = resolvePending(
      mustApply(afterFirst, 'p2', { type: 'play', cardIds: [3], targetId: 'p1' }),
    );
    const afterGive = mustApply(favorResolving, 'p1', {
      type: 'giveFavor',
      cardId: 1,
    });
    expect(afterGive.phase.kind).toBe('defuse');
    if (afterGive.phase.kind !== 'defuse') throw new Error('expected defuse');
    expect(afterGive.phase.playerId).toBe('p1');
    expect(afterGive.phase.endsTurn).toBe(false);

    // p1 places exploding at deck[0] -> still p2's turn
    const afterPlace = mustApply(afterGive, 'p1', {
      type: 'placeExploding',
      position: 0,
    });
    expect(afterPlace.turnIndex).toBe(1);

    // Give p2 a streaking + exploding, then draw a 2nd exploding -> triggers explosion on p2 (no defuse)
    const p2State = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [] },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(1, 'streaking'), card(91, 'exploding')],
        },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(92, 'exploding')],
      turnIndex: 1,
    });
    const p2Boom = mustApply(p2State, 'p2', { type: 'draw' });
    expect(p2Boom.players[1].alive).toBe(false);
    expect(p2Boom.turnIndex).toBe(2);

    // Stealing exploding via pair triggers exploding on thief
    const stealBombState = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'cat1'), card(2, 'cat1')] },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(91, 'exploding')],
        },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(10, 'cat2')],
    });
    const thiefBoom = resolvePending(
      mustApply(stealBombState, 'p1', {
        type: 'play',
        cardIds: [1, 2],
        targetId: 'p2',
      }),
    );
    expect(thiefBoom.players[0].alive).toBe(false);
  });

  it('handles superSkip, seeFuture5, alterFuture5, swapTopBottom, and catomicBomb', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'superSkip'),
            card(2, 'seeFuture5'),
            card(3, 'alterFuture5'),
            card(4, 'swapTopBottom'),
            card(5, 'catomicBomb'),
          ],
        },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [
        card(10, 'cat1'),
        card(11, 'cat2'),
        card(91, 'exploding'),
        card(12, 'cat3'),
        card(13, 'cat4'),
        card(14, 'cat5'),
      ],
      turnsRemaining: 4,
    });

    // seeFuture5 reveals top 5
    const s5 = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [2] }));
    expect(s5.reveal?.cards.map((c) => c.id)).toEqual([10, 11, 91, 12, 13]);

    // alterFuture5 reorders top 5
    const af5 = resolvePending(mustApply(s5, 'p1', { type: 'play', cardIds: [3] }));
    expect(af5.phase.kind).toBe('alterFuture');
    const reordered = mustApply(af5, 'p1', {
      type: 'reorderFuture',
      cardIds: [13, 12, 91, 11, 10],
    });
    expect(reordered.deck.map((c) => c.id)).toEqual([13, 12, 91, 11, 10, 14]);

    // swapTopBottom swaps 13 and 14
    const swapped = resolvePending(
      mustApply(reordered, 'p1', { type: 'play', cardIds: [4] }),
    );
    expect(swapped.deck[0].id).toBe(14);
    expect(swapped.deck.at(-1)?.id).toBe(13);

    // superSkip skips ALL 4 remaining turns -> moves to p2 with 1 turn
    const skippedAll = resolvePending(
      mustApply(swapped, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(skippedAll.turnIndex).toBe(1);
    expect(skippedAll.turnsRemaining).toBe(1);

    // catomicBomb puts exploding at top and finishes p1's turn
    const bombReady = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(5, 'catomicBomb')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
      ],
      deck: [card(10, 'cat1'), card(91, 'exploding'), card(11, 'cat2')],
    });
    const bombed = resolvePending(mustApply(bombReady, 'p1', { type: 'play', cardIds: [5] }));
    expect(bombed.deck[0].type).toBe('exploding');
    expect(bombed.turnIndex).toBe(1);
  });

  it('handles curseCatButt blind play, nope block, and curing on draw', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'curseCatButt')] },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(2, 'cat1'), card(3, 'nope'), card(4, 'skip')],
        },
      ],
      deck: [card(10, 'cat2'), card(11, 'cat3')],
    });

    const cursed = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1], targetId: 'p2' }),
    );
    expect(cursed.players[1].blind).toBe(true);

    // viewFor hides p2's hand and exposes blindHandIds
    const p2View = viewFor(cursed, 'p2');
    expect(p2View.myBlind).toBe(true);
    expect(p2View.hand).toEqual([]);
    expect(p2View.blindHandIds).toHaveLength(3);
    expect(JSON.stringify(p2View)).not.toContain('"cat1"');

    // Move to p2's turn by drawing on p1
    const p2Turn = mustApply(cursed, 'p1', { type: 'draw' });

    // Blind play non-action card (id 2, cat1) -> wasted to discard, still blind
    const afterWaste = mustApply(p2Turn, 'p2', { type: 'play', cardIds: [2] });
    expect(afterWaste.discard.some((c) => c.id === 2)).toBe(true);
    expect(afterWaste.players[1].blind).toBe(true);

    // Blind play action card (id 4, skip) -> enters nope; blind player cannot play nope
    const blindSkip = mustApply(afterWaste, 'p2', { type: 'play', cardIds: [4] });
    expect(blindSkip.phase.kind).toBe('nope');
    expect(applyAction(blindSkip, 'p2', { type: 'nope', cardId: 3 }).ok).toBe(false);

    // Drawing a card clears blind
    const backToPlay = resolvePending(blindSkip);
    const p1DrawsAgain = makeState({
      ...backToPlay,
      players: backToPlay.players,
      turnIndex: 1,
    });
    const cured = mustApply(p1DrawsAgain, 'p2', { type: 'draw' });
    expect(cured.players[1].blind).toBe(false);
    expect(viewFor(cured, 'p2').myBlind).toBe(false);
  });

  it('handles garbageCollection and mark visibility/cleanup', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'garbageCollection'), card(2, 'mark'), card(3, 'cat1')],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(4, 'defuse')],
        },
      ],
      deck: [card(10, 'cat2')],
    });

    // p1 marks p2's card (id 4, defuse)
    const marked = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [2], targetId: 'p2' }),
    );
    expect(viewFor(marked, 'p1').players[1].markedCards.map((c) => c.id)).toEqual([4]);

    // p1 plays garbageCollection -> p1 and p2 must submit 1 card each
    const garbage = resolvePending(
      mustApply(marked, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(garbage.phase).toEqual({ kind: 'garbage', pendingPlayerIds: ['p1', 'p2'] });

    const g1 = mustApply(garbage, 'p1', { type: 'submitGarbage', cardId: 3 });
    expect(g1.phase).toEqual({ kind: 'garbage', pendingPlayerIds: ['p2'] });

    // p2 submits marked card (id 4) -> marked cleared and deck shuffled
    const g2 = mustApply(g1, 'p2', { type: 'submitGarbage', cardId: 4 });
    expect(g2.phase).toEqual({ kind: 'play' });
    expect(g2.deck).toHaveLength(3);
    expect(g2.deck.find((c) => c.id === 4)?.marked).toBeUndefined();
    expect(viewFor(g2, 'p1').players[1].markedCards).toEqual([]);
  });
});

describe('Barking Kittens expansion', () => {
  it('sets up barking + zombie deck with unique ids, tower stash pool, and zombieEnabled', () => {
    const players = [
      { id: 'p1', name: 'An' },
      { id: 'p2', name: 'Bình' },
      { id: 'p3', name: 'Chi' },
    ];
    const g = createGame(players, 55, {
      expansions: { imploding: true, streaking: true, barking: true, zombie: true },
    });
    expect(g.zombieEnabled).toBe(true);
    expect(g.towerStashPool).toHaveLength(6);

    const allIds = [
      ...g.players.flatMap((p) => p.hand),
      ...g.deck,
      ...(g.towerStashPool ?? []),
    ].map((c) => c.id);
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('towerOfPower bypasses Nope and intercepts favor/pair/triple steals from stash instead of hand', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'towerOfPower')],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(2, 'favor'), card(3, 'cat1'), card(4, 'cat1')],
        },
      ],
      deck: [card(10, 'cat2')],
      towerStashPool: [card(80, 'cat3'), card(81, 'cat4')],
    });

    // p1 plays towerOfPower -> resolves immediately without nope window
    const crowned = mustApply(state, 'p1', { type: 'play', cardIds: [1] });
    expect(crowned.phase).toEqual({ kind: 'play' });
    expect(crowned.players[0].towerStash).toHaveLength(2);
    expect(crowned.towerStashPool).toBeUndefined();
    expect(viewFor(crowned, 'p2').players[0].towerCount).toBe(2);

    // p1 draws to pass turn to p2
    const p2Turn = mustApply(crowned, 'p1', { type: 'draw' });

    // p2 plays Favor on p1 -> takes from towerStash instead of p1's hand!
    const afterFavor = resolvePending(
      mustApply(p2Turn, 'p2', { type: 'play', cardIds: [2], targetId: 'p1' }),
    );
    expect(afterFavor.phase).toEqual({ kind: 'play' });
    expect(afterFavor.players[0].towerStash).toHaveLength(1);
    expect(afterFavor.players[0].hand.map((c) => c.id)).toEqual([10]);

    // p2 plays pair on p1 -> takes last stash card, still leaving p1's hand untouched
    const afterPair = resolvePending(
      mustApply(afterFavor, 'p2', { type: 'play', cardIds: [3, 4], targetId: 'p1' }),
    );
    expect(afterPair.players[0].towerStash).toHaveLength(0);
    expect(afterPair.players[0].hand.map((c) => c.id)).toEqual([10]);
  });

  it('barking arms and forces defuse or explodes when second barking is held or armed', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'barking')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(2, 'barking'), card(3, 'defuse')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(4, 'barking')] },
      ],
      deck: [card(10, 'cat1')],
    });

    // p1 plays barking -> p2 holds barking -> p2 loses defuse and barking card
    const hitDefuse = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(hitDefuse.players[1].alive).toBe(true);
    expect(hitDefuse.players[1].hand).toHaveLength(0);

    // When no other player holds barking, actor becomes barkingArmed
    const state2 = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'barking')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(10, 'cat1')],
    });
    const armState = resolvePending(
      mustApply(state2, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(armState.players[0].barkingArmed).toBe(true);
    expect(viewFor(armState, 'p2').players[0].barkingArmed).toBe(true);

    // Direct barking explosion check: p3 plays barking when p1 is armed without defuse -> p1 explodes!
    const state3 = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [], barkingArmed: true },
        { id: 'p2', name: 'Bình', alive: true, hand: [] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(5, 'barking')] },
      ],
      turnIndex: 2,
    });
    const boom = resolvePending(
      mustApply(state3, 'p3', { type: 'play', cardIds: [5] }),
    );
    expect(boom.players[0].alive).toBe(false);
    expect(boom.players[0].barkingArmed).toBe(false);
  });

  it('handles potluck, illTakeThat, bury, shareFuture, and personalAttack', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'potluck'),
            card(2, 'illTakeThat'),
            card(3, 'bury'),
            card(4, 'shareFuture'),
            card(5, 'personalAttack'),
            card(6, 'cat1'),
          ],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(20, 'cat2'), card(21, 'bury')],
        },
      ],
      deck: [card(10, 'cat3'), card(11, 'cat4'), card(99, 'exploding')],
    });

    // Potluck: p1 places id 6 on top, then p2 places id 20 on top -> deck[0] = 20, deck[1] = 6
    const potluck = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(potluck.phase).toEqual({ kind: 'potluck', pendingPlayerIds: ['p1', 'p2'] });
    const p1Pot = mustApply(potluck, 'p1', { type: 'submitPotluck', cardId: 6 });
    const p2Pot = mustApply(p1Pot, 'p2', { type: 'submitPotluck', cardId: 20 });
    expect(p2Pot.phase).toEqual({ kind: 'play' });
    expect(p2Pot.deck.slice(0, 2).map((c) => c.id)).toEqual([20, 6]);

    // shareFuture: p1 reorders top 3 [20, 6, 10] -> [10, 6, 20], and p2 receives reveal!
    const sharing = resolvePending(
      mustApply(p2Pot, 'p1', { type: 'play', cardIds: [4] }),
    );
    const shared = mustApply(sharing, 'p1', {
      type: 'reorderFuture',
      cardIds: [10, 6, 20],
    });
    expect(viewFor(shared, 'p2').reveal?.cards.map((c) => c.id)).toEqual([10, 6, 20]);

    // personalAttack: p1 turnsRemaining goes 1 -> 3
    const selfAttack = resolvePending(
      mustApply(shared, 'p1', { type: 'play', cardIds: [5] }),
    );
    expect(selfAttack.turnsRemaining).toBe(3);

    // illTakeThat on p2 -> p2 cannot play bury while marked, and when p2 draws it goes to p1
    const markedThief = resolvePending(
      mustApply(selfAttack, 'p1', {
        type: 'play',
        cardIds: [2],
        targetId: 'p2',
      }),
    );
    expect(markedThief.players[1].illTakeThatBy).toBe('p1');

    // p1 plays bury -> draws top (10) privately, places at index 1 -> finishes 1 turn (3 -> 2)
    const burying = resolvePending(
      mustApply(markedThief, 'p1', { type: 'play', cardIds: [3] }),
    );
    expect(burying.phase.kind).toBe('bury');
    expect(viewFor(burying, 'p2').phase).toEqual({ kind: 'bury', playerId: 'p1' });
    const buried = mustApply(burying, 'p1', { type: 'placeBury', position: 1 });
    expect(buried.deck[1].id).toBe(10);
    expect(buried.turnsRemaining).toBe(2);

    // Pass remaining 2 turns on p1 to reach p2
    const p1Draw1 = mustApply(buried, 'p1', { type: 'draw' }); // draws 6
    const p2Turn = mustApply(p1Draw1, 'p1', { type: 'draw' }); // draws 10
    expect(p2Turn.turnIndex).toBe(1);

    // p2 cannot play bury while illTakeThatBy is active
    expect(applyAction(p2Turn, 'p2', { type: 'play', cardIds: [21] }).ok).toBe(false);

    // p2 draws top (20) -> redirected to p1!
    const stolenDraw = mustApply(p2Turn, 'p2', { type: 'draw' });
    expect(stolenDraw.players[0].hand.some((c) => c.id === 20)).toBe(true);
    expect(stolenDraw.players[1].illTakeThatBy).toBeUndefined();
    expect(stolenDraw.turnIndex).toBe(0);
  });
});

describe('Zombie Kittens expansion', () => {
  it('zombieKitten revives dead player, dead player plays nope & clairvoyance to receive bombPeek', () => {
    const state = makeState({
      zombieEnabled: true,
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [card(1, 'zombieKitten'), card(2, 'skip')],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: false,
          hand: [card(3, 'nope'), card(4, 'clairvoyance')],
        },
        { id: 'p3', name: 'Chi', alive: true, hand: [] },
      ],
      deck: [card(91, 'exploding'), card(10, 'cat1'), card(11, 'cat2')],
    });

    // Dead p2 CAN play nope in Zombie mode
    const skipNope = mustApply(state, 'p1', { type: 'play', cardIds: [2] });
    const deadNoped = mustApply(skipNope, 'p2', { type: 'nope', cardId: 3 });
    const cancelled = resolvePending(deadNoped);
    expect(cancelled.turnIndex).toBe(0);

    // p1 draws exploding -> zombieKitten triggers with mustRevive=true
    const defusing = mustApply(cancelled, 'p1', { type: 'draw' });
    expect(defusing.phase.kind).toBe('defuse');
    if (defusing.phase.kind !== 'defuse') throw new Error('expected defuse');
    expect(defusing.phase.mustRevive).toBe(true);

    // Dead p2 plays clairvoyance during defuse!
    const watched = mustApply(defusing, 'p2', { type: 'clairvoyance', cardId: 4 });

    // Must provide dead revivePlayerId
    expect(
      applyAction(watched, 'p1', { type: 'placeExploding', position: 1 }).ok,
    ).toBe(false);

    // p1 places bomb at position 1 and revives p2
    const revived = mustApply(watched, 'p1', {
      type: 'placeExploding',
      position: 1,
      revivePlayerId: 'p2',
    });
    expect(revived.players[1].alive).toBe(true);
    expect(viewFor(revived, 'p2').bombPeek).toEqual({ position: 1, deckLength: 3 });
    expect(viewFor(revived, 'p3').bombPeek).toBeUndefined();
  });

  it('handles digDeeper keep vs reject, feedTheDead, graveRobber, attackDead, and clone', () => {
    const state = makeState({
      zombieEnabled: true,
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'digDeeper'),
            card(2, 'feedTheDead'),
            card(3, 'graveRobber'),
            card(4, 'attackDead'),
            card(5, 'clone'),
            card(6, 'cat1'),
          ],
        },
        { id: 'p2', name: 'Bình', alive: false, hand: [card(20, 'cat2')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(30, 'cat3')] },
      ],
      deck: [card(10, 'skip'), card(11, 'future'), card(12, 'cat4')],
      discard: [card(50, 'personalAttack')],
    });

    // clone copies personalAttack on top of discard -> p1 gets 3 turns!
    const cloned = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [5] }),
    );
    expect(cloned.turnsRemaining).toBe(3);

    // digDeeper reject top (10) -> draws 2nd card (11, future), keeping 10 on top!
    const digging = resolvePending(
      mustApply(cloned, 'p1', { type: 'play', cardIds: [1] }),
    );
    expect(digging.phase.kind).toBe('digDeeper');
    const dugSecond = mustApply(digging, 'p1', {
      type: 'resolveDigDeeper',
      keep: false,
    });
    expect(dugSecond.players[0].hand.some((c) => c.id === 11)).toBe(true);
    expect(dugSecond.deck[0].id).toBe(10);
    expect(dugSecond.turnsRemaining).toBe(2);

    // feedTheDead -> p1 & p3 give 1 card each to dead p2
    const feeding = resolvePending(
      mustApply(dugSecond, 'p1', {
        type: 'play',
        cardIds: [2],
        targetId: 'p2',
      }),
    );
    expect(feeding.phase).toEqual({
      kind: 'feedDead',
      deadPlayerId: 'p2',
      pendingPlayerIds: ['p1', 'p3'],
    });
    const f1 = mustApply(feeding, 'p1', { type: 'submitFeedDead', cardId: 6 });
    const f2 = mustApply(f1, 'p3', { type: 'submitFeedDead', cardId: 30 });
    expect(f2.phase).toEqual({ kind: 'play' });
    expect(f2.players[1].hand).toHaveLength(3);

    // graveRobber -> dead p2 submits 1 card to deck and shuffles
    const robbed = resolvePending(
      mustApply(f2, 'p1', { type: 'play', cardIds: [3] }),
    );
    expect(robbed.phase).toEqual({ kind: 'garbage', pendingPlayerIds: ['p2'] });
    const afterRob = mustApply(robbed, 'p2', { type: 'submitGarbage', cardId: 20 });
    expect(afterRob.phase).toEqual({ kind: 'play' });
    expect(afterRob.deck).toHaveLength(3);

    // attackDead -> 1 dead player -> bonus 3, stacked with remaining 2 turns -> 5 turns for p3!
    const attacked = resolvePending(
      mustApply(afterRob, 'p1', { type: 'play', cardIds: [4] }),
    );
    expect(attacked.turnIndex).toBe(2);
    expect(attacked.turnsRemaining).toBe(5);
  });

  it('supports custom bombCount in createGame with unique card IDs', () => {
    const twoPlayers = [
      { id: 'p1', name: 'An' },
      { id: 'p2', name: 'Bình' },
    ];
    const fourPlayers = [
      ...twoPlayers,
      { id: 'p3', name: 'Chi' },
      { id: 'p4', name: 'Dũng' },
    ];

    // Custom high bombCount (7 bombs for 2 players -> synthesizes extra exploding cards uniquely)
    const manyBombs = createGame(twoPlayers, 101, {
      expansions: { imploding: false, streaking: false, barking: false, zombie: false },
      bombCount: 7,
    });
    const bombs7 = manyBombs.deck.filter((c) => c.type === 'exploding');
    expect(bombs7).toHaveLength(7);
    const allIds = [...manyBombs.players.flatMap((p) => p.hand), ...manyBombs.deck].map(
      (c) => c.id,
    );
    expect(new Set(allIds).size).toBe(allIds.length);

    // Custom bombCount with imploding expansion enabled -> 1 imploding + 5 exploding
    const mixedBombs = createGame(twoPlayers, 202, {
      expansions: { imploding: true, streaking: true, barking: true, zombie: true },
      bombCount: 6,
    });
    expect(mixedBombs.deck.filter((c) => c.type === 'imploding')).toHaveLength(1);
    expect(mixedBombs.deck.filter((c) => c.type === 'exploding')).toHaveLength(5);

    // Custom low bombCount (1 bomb for 4 players)
    const fewBombs = createGame(fourPlayers, 303, {
      expansions: { imploding: false, streaking: false, barking: false, zombie: false },
      bombCount: 1,
    });
    expect(fewBombs.deck.filter((c) => c.type === 'exploding')).toHaveLength(1);
  });

  it('records steal and explode lastEvent with privacy filtering in viewFor', () => {
    const state = makeState({
      players: [
        { id: 'p1', name: 'An', alive: true, hand: [card(1, 'cat1'), card(2, 'cat1')] },
        { id: 'p2', name: 'Bình', alive: true, hand: [card(3, 'skip')] },
        { id: 'p3', name: 'Chi', alive: true, hand: [card(4, 'cat2')] },
      ],
      deck: [card(99, 'exploding')],
    });

    const stolen = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [1, 2], targetId: 'p2' }),
    );
    expect(stolen.lastEvent).toEqual({
      id: 1,
      kind: 'steal',
      fromId: 'p2',
      toId: 'p1',
      source: 'pair',
      cardType: 'skip',
    });

    // Thief & victim see cardType; 3rd-party observer p3 does not
    expect(viewFor(stolen, 'p1').lastEvent).toEqual({
      id: 1,
      kind: 'steal',
      fromId: 'p2',
      toId: 'p1',
      source: 'pair',
      cardType: 'skip',
    });
    expect(viewFor(stolen, 'p2').lastEvent).toEqual({
      id: 1,
      kind: 'steal',
      fromId: 'p2',
      toId: 'p1',
      source: 'pair',
      cardType: 'skip',
    });
    expect(viewFor(stolen, 'p3').lastEvent).toEqual({
      id: 1,
      kind: 'steal',
      fromId: 'p2',
      toId: 'p1',
      source: 'pair',
    });

    // p1 draws fatal exploding bomb -> lastEvent becomes explode
    const boom = mustApply(stolen, 'p1', { type: 'draw' });
    expect(boom.lastEvent).toEqual({
      id: 2,
      kind: 'explode',
      victimId: 'p1',
      cause: 'exploding',
    });
    expect(viewFor(boom, 'p3').lastEvent).toEqual({
      id: 2,
      kind: 'explode',
      victimId: 'p1',
      cause: 'exploding',
    });
  });

  it('emits signature effect events for attack, targetedAttack, curseCatButt, mark, reverse, shuffle, nope, nopeBlocked, defuse, and revive', () => {
    const state = makeState({
      players: [
        {
          id: 'p1',
          name: 'An',
          alive: true,
          hand: [
            card(1, 'attack'),
            card(2, 'targetedAttack'),
            card(3, 'curseCatButt'),
            card(4, 'mark'),
            card(5, 'reverse'),
            card(6, 'shuffle'),
            card(7, 'zombieKitten'),
          ],
        },
        {
          id: 'p2',
          name: 'Bình',
          alive: true,
          hand: [card(10, 'nope'), card(11, 'cat1')],
        },
        { id: 'p3', name: 'Chi', alive: false, hand: [card(20, 'cat2')] },
      ],
      deck: [card(90, 'exploding'), card(91, 'cat3'), card(92, 'cat4')],
    });

    // nope + nopeBlocked
    const pendingAtk = mustApply(state, 'p1', { type: 'play', cardIds: [1] });
    const noped = mustApply(pendingAtk, 'p2', { type: 'nope', cardId: 10 });
    expect(viewFor(noped, 'p1').lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'nope',
      actorId: 'p2',
      targetIds: ['p1'],
    });
    const blocked = resolvePending(noped);
    expect(viewFor(blocked, 'p2').lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'nopeBlocked',
      actorId: 'p1',
      targetIds: ['p1'],
    });

    // targetedAttack (no p2 hand card interference needed -> resolvePending directly)
    const afterTgt = resolvePending(
      mustApply(blocked, 'p1', { type: 'play', cardIds: [2], targetId: 'p2' }),
    );
    expect(afterTgt.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'targetedAttack',
      actorId: 'p1',
      targetIds: ['p2'],
      label: '×2 lượt',
    });

    // attack from p1 directly
    const sAtk = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [1] }));
    expect(sAtk.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'attack',
      actorId: 'p1',
      targetIds: ['p2'],
      label: '×2 lượt',
    });

    // curseCatButt on p2
    const sCurse = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [3], targetId: 'p2' }),
    );
    expect(sCurse.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'curseCatButt',
      actorId: 'p1',
      targetIds: ['p2'],
    });

    // mark on p2
    const sMark = resolvePending(
      mustApply(state, 'p1', { type: 'play', cardIds: [4], targetId: 'p2' }),
    );
    expect(sMark.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'mark',
      actorId: 'p1',
      targetIds: ['p2'],
    });

    // reverse hits all alive players
    const sRev = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [5] }));
    expect(sRev.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'reverse',
      actorId: 'p1',
      targetIds: ['p1', 'p2'],
    });

    // shuffle targets deck
    const sShuf = resolvePending(mustApply(state, 'p1', { type: 'play', cardIds: [6] }));
    expect(sShuf.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'shuffle',
      actorId: 'p1',
    });

    // defuse + revive with zombieKitten
    const sDefuse = mustApply(state, 'p1', { type: 'draw' });
    expect(sDefuse.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'defuse',
      actorId: 'p1',
      targetIds: ['p1'],
      label: 'Mèo Xác Sống',
    });
    const sRevived = mustApply(sDefuse, 'p1', {
      type: 'placeExploding',
      position: 0,
      revivePlayerId: 'p3',
    });
    expect(sRevived.lastEvent).toMatchObject({
      kind: 'effect',
      effect: 'revive',
      actorId: 'p1',
      targetIds: ['p3'],
    });
  });
});
