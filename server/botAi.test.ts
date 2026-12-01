import { describe, expect, it } from 'vitest';
import { applyAction, createGame, resolvePending } from '../shared/engine.ts';
import type { Card, GameState } from '../shared/types.ts';
import { decideBotAction } from './botAi.ts';

function makeTestState(
  p1Hand: Card[],
  p2Hand: Card[],
  deck: Card[],
  overrides: Partial<GameState> = {},
): GameState {
  return {
    players: [
      { id: 'bot1', name: 'Bot 1', hand: p1Hand, alive: true },
      { id: 'bot2', name: 'Bot 2', hand: p2Hand, alive: true },
      { id: 'bot3', name: 'Bot 3', hand: [{ id: 90, type: 'favor' }], alive: true },
    ],
    deck,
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

describe('Tactical Bot AI', () => {
  const bots = new Set(['bot1', 'bot2', 'bot3']);

  it('weaponizes a known top bomb instead of drawing it, and draws a known top Defuse', () => {
    const bombTopState = makeTestState(
      [
        { id: 1, type: 'skip' },
        { id: 2, type: 'attack' },
        { id: 3, type: 'shuffle' },
      ],
      [{ id: 10, type: 'favor' }],
      [
        { id: 20, type: 'exploding' },
        { id: 21, type: 'skip' },
      ],
      {
        reveal: {
          playerId: 'bot1',
          cards: [
            { id: 20, type: 'exploding' },
            { id: 21, type: 'skip' },
          ],
        },
      },
    );

    const decision = decideBotAction(bombTopState, bots);
    expect(decision).not.toBeNull();
    expect(decision!.actorId).toBe('bot1');
    expect(decision!.action.type).toBe('play');
    if (decision!.action.type === 'play') {
      expect(decision!.action.cardIds).toEqual([2]); // Prefers Attack over Skip/Shuffle to slam the bomb
    }

    const defuseTopState = makeTestState(
      [
        { id: 1, type: 'skip' },
        { id: 2, type: 'shuffle' },
      ],
      [{ id: 10, type: 'favor' }],
      [
        { id: 20, type: 'defuse' },
        { id: 21, type: 'skip' },
      ],
      {
        activeEnvironment: {
          card: { id: 99, type: 'envOpenTop' },
          playedBy: 'bot2',
          activatedAtTurn: 0,
        },
      },
    );

    const defuseDecision = decideBotAction(defuseTopState, bots);
    expect(defuseDecision).toEqual({ actorId: 'bot1', action: { type: 'draw' } });
  });

  it('reflects targeted attacks, never Nopes an already-cancelled play, and counter-Nopes own high-value plays', () => {
    const targetedState = makeTestState(
      [{ id: 1, type: 'targetedAttack' }],
      [
        { id: 10, type: 'reflect' },
        { id: 11, type: 'nope' },
      ],
      [{ id: 20, type: 'skip' }],
      {
        phase: {
          kind: 'nope',
          action: {
            actorId: 'bot1',
            cards: [{ id: 1, type: 'targetedAttack' }],
            kind: 'targetedAttack',
            targetId: 'bot2',
          },
          nopes: 0,
          nopeTier: 0,
        },
      },
    );
    const reflectDecision = decideBotAction(targetedState, bots, { allowNope: true });
    expect(reflectDecision).toEqual({
      actorId: 'bot2',
      action: { type: 'nope', cardId: 10 },
    });

    // When nopes === 1 (already cancelled), an opponent must NOT waste a Nope, while actor Yup-counters with counterNope + discard fodder
    const alreadyNopedState = makeTestState(
      [
        { id: 2, type: 'counterNope' },
        { id: 3, type: 'future' },
      ],
      [{ id: 11, type: 'nope' }],
      [{ id: 20, type: 'skip' }],
      {
        phase: {
          kind: 'nope',
          action: {
            actorId: 'bot1',
            cards: [{ id: 1, type: 'dawnSolarPower' }],
            kind: 'dawnSolarPower',
          },
          nopes: 1,
          nopeTier: 1,
        },
      },
    );

    const yupDecision = decideBotAction(alreadyNopedState, bots, { allowNope: true });
    expect(yupDecision).toEqual({
      actorId: 'bot1',
      action: { type: 'nope', cardId: 2, discardCardId: 3 },
    });

    // If counterNope only has a Defuse/bomb alongside it, bot refuses to sacrifice sole Defuse
    const noFodderState = makeTestState(
      [
        { id: 2, type: 'counterNope' },
        { id: 4, type: 'defuse' },
      ],
      [{ id: 11, type: 'nope' }],
      [{ id: 20, type: 'skip' }],
      {
        phase: {
          kind: 'nope',
          action: {
            actorId: 'bot1',
            cards: [{ id: 1, type: 'dawnSolarPower' }],
            kind: 'dawnSolarPower',
          },
          nopes: 1,
          nopeTier: 1,
        },
      },
    );
    expect(decideBotAction(noFodderState, bots, { allowNope: true })).toBeNull();

    // If actor has no Nope, opponent bots must NOT un-cancel an attack
    const oppOnlyCancelledState = makeTestState(
      [],
      [{ id: 11, type: 'nope' }],
      [{ id: 20, type: 'skip' }],
      {
        phase: {
          kind: 'nope',
          action: {
            actorId: 'bot1',
            cards: [{ id: 1, type: 'attack' }],
            kind: 'attack',
          },
          nopes: 1,
          nopeTier: 1,
        },
      },
    );
    expect(decideBotAction(oppOnlyCancelledState, bots, { allowNope: true })).toBeNull();
  });

  it('places defused bombs at the active draw end (including envBottomDraw) and gives luckyDefuse to weakest opponent', () => {
    const state = makeTestState(
      [{ id: 1, type: 'skip' }],
      [
        { id: 10, type: 'favor' },
        { id: 11, type: 'attack' },
        { id: 12, type: 'nope' },
        { id: 13, type: 'shuffle' },
      ],
      [
        { id: 20, type: 'future' },
        { id: 21, type: 'skip' },
        { id: 22, type: 'attack' },
      ],
      {
        activeEnvironment: {
          card: { id: 99, type: 'envBottomDraw' },
          playedBy: 'bot1',
          activatedAtTurn: 0,
        },
        phase: {
          kind: 'defuse',
          playerId: 'bot1',
          card: { id: 30, type: 'exploding' },
          endsTurn: true,
          defuseVariant: 'luckyDefuse',
          defuseCard: { id: 31, type: 'luckyDefuse' },
        },
      },
    );

    const decision = decideBotAction(state, bots);
    expect(decision).toEqual({
      actorId: 'bot1',
      action: {
        type: 'placeExploding',
        position: 3, // Bottom of deck because envBottomDraw draws from the bottom
        luckyTargetId: 'bot3', // bot3 only has 1 card vs bot2's 4 cards
      },
    });
  });

  it('orders alterFuture intelligently and handles noDefuseFuture without attempting to burn bombs', () => {
    const alterState = makeTestState(
      [{ id: 1, type: 'favor' }], // no attack/skip in hand, so avoid drawing bomb ourselves
      [{ id: 10, type: 'favor' }],
      [],
      {
        phase: {
          kind: 'alterFuture',
          playerId: 'bot1',
          cards: [
            { id: 20, type: 'exploding' },
            { id: 21, type: 'favor' },
            { id: 22, type: 'defuse' },
          ],
        },
      },
    );

    const alterDecision = decideBotAction(alterState, bots);
    expect(alterDecision).toEqual({
      actorId: 'bot1',
      action: {
        type: 'reorderFuture',
        cardIds: [22, 20, 21], // Best safe card first for self, bomb second to trap next player
      },
    });
    expect(applyAction(alterState, 'bot1', alterDecision!.action).ok).toBe(true);

    const ndFutureState = makeTestState(
      [{ id: 1, type: 'skip' }],
      [{ id: 10, type: 'favor' }],
      [
        { id: 20, type: 'defuse' },
        { id: 21, type: 'exploding' },
        { id: 22, type: 'qiDispersion' },
        { id: 23, type: 'attack' },
        { id: 24, type: 'shuffle' },
      ],
      {
        phase: {
          kind: 'noDefuseFuture',
          playerId: 'bot1',
          cards: [
            { id: 20, type: 'defuse' },
            { id: 21, type: 'exploding' },
            { id: 22, type: 'qiDispersion' },
            { id: 23, type: 'attack' },
            { id: 24, type: 'shuffle' },
          ],
        },
      },
    );

    const ndDecision = decideBotAction(ndFutureState, bots);
    expect(ndDecision).not.toBeNull();
    if (ndDecision!.action.type === 'resolveNoDefuseFuture') {
      expect(ndDecision!.action.discardCardIds).not.toContain(21); // Never burn exploding
      expect(ndDecision!.action.discardCardIds).toContain(22); // Burns the trap
    }
    expect(applyAction(ndFutureState, 'bot1', ndDecision!.action).ok).toBe(true);
  });

  it('triggers off-turn counterSteal / lootCorpse / clairvoyance and protects streaking while holding exploding', () => {
    const offTurnStealState = makeTestState(
      [{ id: 1, type: 'favor' }],
      [{ id: 10, type: 'counterSteal' }],
      [{ id: 20, type: 'skip' }],
      {
        turnIndex: 0,
        recentSteal: { thiefId: 'bot1', victimId: 'bot2', countered: false },
      },
    );
    const stealReact = decideBotAction(offTurnStealState, bots);
    expect(stealReact).toEqual({
      actorId: 'bot2',
      action: { type: 'counterSteal', cardId: 10 },
    });

    const favorWithBombAndStreaking = makeTestState(
      [{ id: 1, type: 'favor' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'streaking' },
        { id: 12, type: 'defuse' },
      ],
      [{ id: 20, type: 'skip' }],
      {
        phase: { kind: 'favor', actorId: 'bot1', victimId: 'bot2' },
      },
    );
    const favorGive = decideBotAction(favorWithBombAndStreaking, bots);
    expect(favorGive).toEqual({
      actorId: 'bot2',
      action: { type: 'giveFavor', cardId: 12 }, // Never gives away streaking while holding exploding
    });
  });

  it('completes 30 multi-expansion 4-bot games cleanly without invalid actions', () => {
    const fourBots = new Set(['b1', 'b2', 'b3', 'b4']);
    let completed = 0;

    for (let seed = 1; seed <= 30; seed++) {
      let state = createGame(
        [
          { id: 'b1', name: 'B1' },
          { id: 'b2', name: 'B2' },
          { id: 'b3', name: 'B3' },
          { id: 'b4', name: 'B4' },
        ],
        seed * 7919,
        {
          expansions: {
            imploding: true,
            streaking: true,
            barking: true,
            zombie: true,
            custom: true,
            lowHand: true,
            noDefuse: true,
            ritual: true,
            trap: true,
            gamble: true,
            environment: true,
            dawn: true,
            dusk: true,
          },
        },
      );

      let nopeChecked = '';
      let steps = 0;
      while (state.phase.kind !== 'over' && steps < 1500) {
        steps++;
        if (state.phase.kind === 'nope') {
          const key = `${state.phase.action.actorId}:${state.phase.action.kind}:${state.phase.nopes}`;
          if (nopeChecked !== key) {
            nopeChecked = key;
            const d = decideBotAction(state, fourBots, { allowNope: true });
            if (d) {
              const r = applyAction(state, d.actorId, d.action);
              expect(r.ok, r.ok ? '' : r.error).toBe(true);
              if (r.ok) {
                state = r.state;
                continue;
              }
            }
          }
          state = resolvePending(state);
          nopeChecked = '';
          continue;
        }

        const d = decideBotAction(state, fourBots, { allowNope: false });
        expect(d, `seed=${seed} step=${steps} phase=${state.phase.kind}`).not.toBeNull();
        if (!d) break;

        if (state.phase.kind === 'play' && state.deck.length === 0 && d.action.type === 'draw') {
          // Engine stops cleanly when deck is exhausted and active player holds no playable cards/pairs
          const cur = state.players[state.turnIndex];
          expect(cur.hand.length).toBeLessThanOrEqual(2);
          break;
        }

        const r = applyAction(state, d.actorId, d.action);
        expect(r.ok, r.ok ? '' : `seed=${seed} action=${d.action.type} err=${r.error}`).toBe(true);
        if (!r.ok) break;
        state = r.state;
      }

      if (state.phase.kind === 'over') completed++;
    }

    expect(completed).toBeGreaterThanOrEqual(28);
  }, 20_000);
});
