import { describe, expect, it } from 'vitest';
import {
  ALL_CARD_TYPES,
  EXCLUDE_FROM_STARTING_HAND,
  createCustomCards,
} from './cards.ts';
import { applyAction, createGame, resolvePending, viewFor } from './engine.ts';
import {
  CARD_DEFINITIONS,
  CARD_ROLE_STYLES,
  EXTENSION_BADGES,
  type CardRole,
} from './cardRoles.ts';
import { getCardNameStyle, localizeLogText } from '../client/cardNaming.ts';
import type { Action, Card, GameState } from './types.ts';

function mustApply(state: GameState, playerId: string, action: Action): GameState {
  const res = applyAction(state, playerId, action);
  if (!res.ok) throw new Error(`Expected ok, got error: ${res.error}`);
  return res.state;
}

function makeBaseState(hand0: Card[], hand1: Card[], deck: Card[]): GameState {
  const g = createGame(
    [
      { id: 'p1', name: 'An' },
      { id: 'p2', name: 'Bình' },
    ],
    42,
    { expansions: { custom: true } },
  );
  g.players[0].hand = hand0;
  g.players[1].hand = hand1;
  g.deck = deck;
  g.discard = [];
  g.turnIndex = 0;
  g.turnsRemaining = 1;
  g.phase = { kind: 'play' };
  g.activeEnvironment = null;
  g.turnActionCardsPlayed = 0;
  return g;
}

describe('44 Custom Wuxia Cards & 8 Environments', () => {
  it('registers all 86 card types and keeps traps/megaBomb out of starting hands', () => {
    expect(ALL_CARD_TYPES).toHaveLength(86);
    const custom = createCustomCards(1000);
    expect(custom).toHaveLength(75);

    const g = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
        { id: 'p3', name: 'Chi' },
      ],
      77,
      { expansions: { custom: true } },
    );

    for (const p of g.players) {
      for (const c of p.hand) {
        expect(EXCLUDE_FROM_STARTING_HAND.has(c.type)).toBe(false);
      }
    }
  });

  it('heavenlyInferno burns half of safe cards without removing bombs', () => {
    let s = makeBaseState(
      [{ id: 1, type: 'heavenlyInferno' }],
      [{ id: 2, type: 'cat1' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'cat1' },
        { id: 12, type: 'cat2' },
        { id: 13, type: 'cat3' },
        { id: 14, type: 'cat4' },
        { id: 15, type: 'megaBomb' },
      ],
    );

    s = mustApply(s, 'p1', { type: 'play', cardIds: [1] });
    expect(s.phase.kind).toBe('nope');
    s = resolvePending(s);
    expect(s.phase.kind).toBe('play');
    expect(s.deck.filter((c) => c.type === 'exploding' || c.type === 'megaBomb')).toHaveLength(2);
    expect(s.deck).toHaveLength(4);
  });

  it('megaBomb forces everyone to spend Defuse or explode', () => {
    let s = makeBaseState(
      [{ id: 1, type: 'defuse' }],
      [{ id: 2, type: 'cat1' }],
      [{ id: 10, type: 'megaBomb' }],
    );

    s = mustApply(s, 'p1', { type: 'draw' });
    // p1 spent Defuse and survived; p2 had no Defuse and exploded!
    expect(s.players[0].alive).toBe(true);
    expect(s.players[0].hand).toHaveLength(0);
    expect(s.players[1].alive).toBe(false);
    expect(s.phase.kind).toBe('over');
    expect(s.lastEvent?.kind).toBe('explode');
    if (s.lastEvent?.kind === 'explode') {
      expect(s.lastEvent.cause).toBe('megaBomb');
    }
  });

  it('traps trigger on draw (qiDispersion halves hand; choiceTrap enters choice phase)', () => {
    let s = makeBaseState(
      [
        { id: 1, type: 'cat1' },
        { id: 2, type: 'cat2' },
        { id: 3, type: 'cat3' },
        { id: 4, type: 'cat4' },
      ],
      [{ id: 5, type: 'cat1' }],
      [{ id: 10, type: 'qiDispersion' }],
    );

    s = mustApply(s, 'p1', { type: 'draw' });
    expect(s.players[0].hand).toHaveLength(2);

    let s2 = makeBaseState(
      [
        { id: 1, type: 'defuse' },
        { id: 2, type: 'cat1' },
      ],
      [{ id: 5, type: 'cat1' }],
      [{ id: 10, type: 'choiceTrap' }],
    );
    s2 = mustApply(s2, 'p1', { type: 'draw' });
    expect(s2.phase.kind).toBe('choiceTrap');
    s2 = mustApply(s2, 'p1', { type: 'resolveChoiceTrap', choice: 'defuse' });
    expect(s2.phase.kind).toBe('play');
    expect(s2.players[0].hand.map((c) => c.type)).toEqual(['cat1']);
  });

  it('enforces No-Defuse and Low-Hand conditions and supports reflect', () => {
    const sWithDefuse = makeBaseState(
      [
        { id: 1, type: 'noDefuseAttack' },
        { id: 2, type: 'defuse' },
      ],
      [{ id: 3, type: 'cat1' }],
      [{ id: 10, type: 'cat2' }],
    );
    expect(
      applyAction(sWithDefuse, 'p1', { type: 'play', cardIds: [1], drawCount: 3 }).ok,
    ).toBe(false);

    let sNoDefuse = makeBaseState(
      [{ id: 1, type: 'noDefuseAttack' }],
      [{ id: 3, type: 'cat1' }],
      [
        { id: 10, type: 'cat2' },
        { id: 11, type: 'cat3' },
        { id: 12, type: 'cat4' },
      ],
    );
    sNoDefuse = mustApply(sNoDefuse, 'p1', { type: 'play', cardIds: [1], drawCount: 3 });
    sNoDefuse = resolvePending(sNoDefuse);
    expect(sNoDefuse.players[0].hand).toHaveLength(3);

    const sBigHand = makeBaseState(
      [
        { id: 1, type: 'lowHandSkip' },
        { id: 2, type: 'cat1' },
        { id: 3, type: 'cat2' },
        { id: 4, type: 'cat3' },
      ],
      [{ id: 5, type: 'cat1' }],
      [{ id: 10, type: 'cat2' }],
    );
    expect(applyAction(sBigHand, 'p1', { type: 'play', cardIds: [1] }).ok).toBe(false);

    let sReflect = makeBaseState(
      [{ id: 1, type: 'targetedAttack' }],
      [{ id: 2, type: 'reflect' }],
      [{ id: 10, type: 'cat1' }],
    );
    sReflect = mustApply(sReflect, 'p1', { type: 'play', cardIds: [1], targetId: 'p2' });
    sReflect = mustApply(sReflect, 'p2', { type: 'nope', cardId: 2 });
    sReflect = resolvePending(sReflect);
    expect(sReflect.turnIndex).toBe(0);
    expect(sReflect.turnsRemaining).toBe(2);
  });

  it('activates singleton Environment slot and enforces key Environment rules', () => {
    let s = makeBaseState(
      [
        { id: 1, type: 'envOpenTop' },
        { id: 2, type: 'envSilentValley' },
        { id: 3, type: 'skip' },
      ],
      [{ id: 4, type: 'nope' }],
      [
        { id: 10, type: 'cat1' },
        { id: 11, type: 'cat2' },
      ],
    );

    s = mustApply(s, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.activeEnvironment?.card.type).toBe('envOpenTop');
    expect(viewFor(s, 'p1').revealedTopCard?.id).toBe(10);
    expect(viewFor(s, 'p2').revealedTopCard?.id).toBe(10);

    s = mustApply(s, 'p1', { type: 'play', cardIds: [2] });
    s = resolvePending(s);
    expect(s.activeEnvironment?.card.type).toBe('envSilentValley');
    expect(s.discard.some((c) => c.id === 1)).toBe(true);

    s = mustApply(s, 'p1', { type: 'play', cardIds: [3] });
    expect(applyAction(s, 'p2', { type: 'nope', cardId: 4 }).ok).toBe(false);

    let sBot = makeBaseState(
      [{ id: 1, type: 'envBottomDraw' }],
      [{ id: 2, type: 'cat1' }],
      [
        { id: 10, type: 'cat1' },
        { id: 11, type: 'cat5' },
      ],
    );
    sBot = mustApply(sBot, 'p1', { type: 'play', cardIds: [1] });
    sBot = resolvePending(sBot);
    sBot = mustApply(sBot, 'p1', { type: 'draw' });
    expect(sBot.players[0].hand.map((c) => c.id)).toContain(11);

    let sTax = makeBaseState(
      [
        { id: 1, type: 'envDiscardTax' },
        { id: 2, type: 'skip' },
        { id: 3, type: 'cat1' },
      ],
      [{ id: 4, type: 'cat2' }],
      [{ id: 10, type: 'cat3' }],
    );
    sTax = mustApply(sTax, 'p1', { type: 'play', cardIds: [1] });
    sTax = resolvePending(sTax);
    expect(applyAction(sTax, 'p1', { type: 'play', cardIds: [2] }).ok).toBe(false);
    sTax = mustApply(sTax, 'p1', { type: 'play', cardIds: [2], taxDiscardCardId: 3 });
    expect(sTax.discard.some((c) => c.id === 3)).toBe(true);
  });

  it('includes effect explanations and per-player stolen/destroyed card details in log', () => {
    const g = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
        { id: 'p3', name: 'Chi' },
      ],
      42,
      { expansions: { custom: true } },
    );
    g.players[0].hand = [
      { id: 1, type: 'randomSteal' },
      { id: 2, type: 'discardTwoRandom' },
    ];
    g.players[1].hand = [
      { id: 10, type: 'defuse' },
      { id: 11, type: 'skip' },
      { id: 12, type: 'attack' },
    ];
    g.players[2].hand = [{ id: 20, type: 'cat1' }];
    g.deck = [{ id: 30, type: 'cat2' }];
    g.turnIndex = 0;
    g.turnsRemaining = 1;
    g.phase = { kind: 'play' };
    g.activeEnvironment = null;

    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1], targetId: 'p2' });
    // Action explanation present in log
    expect(s.log.at(-1)).toContain('💡');
    s = resolvePending(s);

    // Victim (p2) and Thief (p1) see the exact card stolen, while bystander (p3) does not!
    const p1Last = viewFor(s, 'p1').log.at(-1)!;
    const p2Last = viewFor(s, 'p2').log.at(-1)!;
    const p3Last = viewFor(s, 'p3').log.at(-1)!;
    expect(p1Last).toContain('🃏 Bạn cướp được:');
    expect(p2Last).toContain('🃏 Bạn bị cướp:');
    expect(p3Last).not.toContain('🃏 Bạn');

    // Destroyed cards also tell victim exact card names
    s = mustApply(s, 'p1', { type: 'play', cardIds: [2], targetId: 'p2' });
    s = resolvePending(s);
    const p2DestroyLog = viewFor(s, 'p2').log.at(-1)!;
    expect(p2DestroyLog).toContain('🃏 Lá của bạn bị hủy:');
  });

  it('mulliganAll skips bombs/traps and refills every alive player with matching hand counts', () => {
    const sInit = makeBaseState(
      [
        { id: 1, type: 'mulliganAll' },
        { id: 2, type: 'cat1' },
        { id: 3, type: 'cat2' },
        { id: 4, type: 'skip' },
      ],
      [
        { id: 5, type: 'defuse' },
        { id: 6, type: 'attack' },
      ],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'imploding', faceUp: false },
        { id: 12, type: 'choiceTrap' },
        { id: 13, type: 'megaBomb' },
        { id: 14, type: 'cat3' },
        { id: 15, type: 'cat4' },
        { id: 16, type: 'favor' },
        { id: 17, type: 'future' },
        { id: 18, type: 'shuffle' },
      ],
    );

    let s = mustApply(sInit, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);

    expect(s.phase.kind).toBe('play');
    expect(s.players.every((p) => p.alive)).toBe(true);
    expect(s.players[0].hand).toHaveLength(3);
    expect(s.players[1].hand).toHaveLength(2);
    // All 4 bombs/traps are returned intact into the deck, never discarded
    const deckIds = new Set(s.deck.map((c) => c.id));
    expect(deckIds.has(10)).toBe(true);
    expect(deckIds.has(11)).toBe(true);
    expect(deckIds.has(12)).toBe(true);
    expect(deckIds.has(13)).toBe(true);
  });

  it('envFrozenSanctum blocks all steals including lootCorpse, counterSteal, blind steals, and illTakeThat trigger', () => {
    const g = makeBaseState(
      [
        { id: 1, type: 'envFrozenSanctum' },
        { id: 2, type: 'favor' },
        { id: 3, type: 'randomSteal' },
        { id: 4, type: 'noDefuseSteal' },
        { id: 5, type: 'cat1' },
        { id: 6, type: 'cat1' },
        { id: 7, type: 'counterSteal' },
        { id: 8, type: 'lootCorpse' },
      ],
      [
        { id: 20, type: 'cat2' },
        { id: 21, type: 'cat3' },
      ],
      [{ id: 30, type: 'cat4' }],
    );
    // Simulate a recent steal, corpse, and pre-armed illTakeThat + blind status
    g.recentSteal = { thiefId: 'p2', victimId: 'p1', countered: false };
    g.recentCorpse = { victimId: 'p2', cards: [{ id: 22, type: 'skip' }], lootedBy: [] };
    g.players[0].illTakeThatBy = 'p2';

    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.activeEnvironment?.card.type).toBe('envFrozenSanctum');

    // Out-of-turn steal flags hidden & actions rejected
    const p1View = viewFor(s, 'p1');
    expect(p1View.canLootCorpse).toBeFalsy();
    expect(p1View.canCounterSteal).toBeFalsy();
    expect(applyAction(s, 'p1', { type: 'lootCorpse', cardId: 8 }).ok).toBe(false);
    expect(applyAction(s, 'p1', { type: 'counterSteal', cardId: 7 }).ok).toBe(false);

    // Direct steal actions and pairs are blocked
    expect(applyAction(s, 'p1', { type: 'play', cardIds: [2], targetId: 'p2' }).ok).toBe(false);
    expect(applyAction(s, 'p1', { type: 'play', cardIds: [3], targetId: 'p2' }).ok).toBe(false);
    expect(applyAction(s, 'p1', { type: 'play', cardIds: [4], targetId: 'p2' }).ok).toBe(false);
    expect(applyAction(s, 'p1', { type: 'play', cardIds: [5, 6], targetId: 'p2' }).ok).toBe(false);

    // Blind play of a steal card fizzles without stealing
    const blindState = structuredClone(s);
    blindState.players[0].blind = true;
    const afterBlind = mustApply(blindState, 'p1', { type: 'play', cardIds: [3], targetId: 'p2' });
    expect(afterBlind.phase.kind).toBe('play');
    expect(afterBlind.players[1].hand).toHaveLength(2);

    // Pre-armed illTakeThatBy is neutralized when p1 draws under envFrozenSanctum
    const afterDraw = mustApply(s, 'p1', { type: 'draw' });
    expect(afterDraw.players[0].hand.some((c) => c.id === 30)).toBe(true);
    expect(afterDraw.players[1].hand.some((c) => c.id === 30)).toBe(false);
  });

  it('greedyTrade exposes givenCard to victim and actor in phase view without leaking to bystanders', () => {
    const g = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
        { id: 'p3', name: 'Chi' },
      ],
      99,
      { expansions: { custom: true } },
    );
    g.players[0].hand = [
      { id: 1, type: 'greedyTrade' },
      { id: 2, type: 'skip' },
    ];
    g.players[1].hand = [
      { id: 10, type: 'cat1' },
      { id: 11, type: 'cat2' },
    ];
    g.players[2].hand = [{ id: 20, type: 'cat3' }];
    g.deck = [{ id: 30, type: 'cat4' }];
    g.turnIndex = 0;
    g.turnsRemaining = 1;
    g.phase = { kind: 'play' };
    g.activeEnvironment = null;

    let s = mustApply(g, 'p1', {
      type: 'play',
      cardIds: [1],
      targetId: 'p2',
      tradeCardId: 2,
    });
    s = resolvePending(s);
    expect(s.phase.kind).toBe('greedyTrade');

    const p2Phase = viewFor(s, 'p2').phase;
    const p3Phase = viewFor(s, 'p3').phase;
    expect(p2Phase.kind === 'greedyTrade' && p2Phase.givenCard?.type).toBe('skip');
    expect(p3Phase.kind === 'greedyTrade' && p3Phase.givenCard).toBeUndefined();
  });
});

describe('CARD_ROLE_STYLES & CARD_DEFINITIONS schema', () => {
  it('defines all 7 functional roles with exact contrast requirements', () => {
    const expectedRoles: CardRole[] = [
      'hazard',
      'defense',
      'escape',
      'attack',
      'intel',
      'steal',
      'cat',
    ];
    expect(Object.keys(CARD_ROLE_STYLES).sort()).toEqual([...expectedRoles].sort());
    expect(CARD_ROLE_STYLES.hazard.surfaceBg).toBe('#1E1E24');
    expect(CARD_ROLE_STYLES.hazard.accent).toBe('#FF5722');
    expect(CARD_ROLE_STYLES.defense.accent).toBe('#10B981');
    expect(CARD_ROLE_STYLES.escape.accent).toBe('#3B82F6');
    expect(CARD_ROLE_STYLES.attack.accent).toBe('#EF4444');
    expect(CARD_ROLE_STYLES.intel.accent).toBe('#8B5CF6');
    expect(CARD_ROLE_STYLES.steal.accent).toBe('#F59E0B');
    expect(CARD_ROLE_STYLES.steal.badgeText).toBe('#1E293B');
    expect(CARD_ROLE_STYLES.cat.surfaceBg).toBe('#F8FAFC');
    expect(CARD_ROLE_STYLES.cat.borderColor).toBe('#CBD5E1');
    expect(CARD_ROLE_STYLES.cat.textColor).toBe('#334155');
  });

  it('maps every CardType to a compact CardDefinition with role, keyword, shortDesc, and tooltipRules', () => {
    for (const type of ALL_CARD_TYPES) {
      const def = CARD_DEFINITIONS[type];
      expect(def, `missing CARD_DEFINITIONS[${type}]`).toBeDefined();
      expect(def.id).toBe(type);
      expect(CARD_ROLE_STYLES[def.role]).toBeDefined();
      expect(EXTENSION_BADGES[def.extension]).toBeDefined();
      expect(def.keyword.trim().length).toBeGreaterThan(0);
      expect(def.shortDesc.trim().length).toBeGreaterThan(0);
      expect(def.shortDesc.trim().split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(def.tooltipRules.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('defaults card naming style to classic (Mèo Nổ) and translates logs when classic mode is active', () => {
    expect(getCardNameStyle()).toBe('classic');
    const sampleSteal =
      'An dùng Phá Khí Chỉ hủy 2 lá của Bình — 🃏 Lá của bạn bị hủy: [Đẩu Chuyển Tinh Di, Tẩy Tủy Dịch Cân]';
    const localized = localizeLogText(sampleSteal, 'classic');
    expect(localized).toContain('Hủy Bài');
    expect(localized).toContain('Không!');
    expect(localized).toContain('Thay Đổi Số Phận');
    expect(localized).not.toContain('Phá Khí Chỉ');
    expect(localized).not.toContain('Đẩu Chuyển Tinh Di');
  });

  it('envShuffleOnDraw reshuffles deck and clears stale reveals when a player draws a bomb and dies', () => {
    const g = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
        { id: 'p3', name: 'Chi' },
      ],
      99,
      { expansions: { custom: true } },
    );
    g.activeEnvironment = {
      card: { id: 999, type: 'envShuffleOnDraw' },
      playedBy: 'p2',
      activatedAtTurn: 0,
    };
    g.players[0].hand = [];
    const remainingDeck: Card[] = [
      { id: 101, type: 'cat1' },
      { id: 102, type: 'cat2' },
      { id: 103, type: 'cat3' },
      { id: 104, type: 'cat4' },
      { id: 105, type: 'cat5' },
      { id: 106, type: 'skip' },
      { id: 107, type: 'attack' },
    ];
    g.deck = [{ id: 100, type: 'exploding' }, ...remainingDeck];
    g.reveal = { playerId: 'p2', cards: [{ id: 100, type: 'exploding' }, { id: 101, type: 'cat1' }] };
    g.bombPositions = { viewerId: 'p2', positions: [0], deckLength: g.deck.length };

    const after = mustApply(g, 'p1', { type: 'draw' });
    expect(after.players[0].alive).toBe(false);
    expect(after.reveal).toBeUndefined();
    expect(after.bombPositions).toBeUndefined();
    expect(after.deck).toHaveLength(remainingDeck.length);
    expect(after.deck.map((c) => c.id)).not.toEqual(remainingDeck.map((c) => c.id));
    expect(after.log.some((l) => l.includes('Vô Tận Mê Trận'))).toBe(true);
  });

  it('cloning an environment card on top of discard activates that environment type instead of clone', () => {
    const g = makeBaseState(
      [{ id: 50, type: 'clone' }],
      [{ id: 51, type: 'cat1' }],
      [{ id: 52, type: 'cat2' }],
    );
    g.discard = [{ id: 40, type: 'envOpenTop' }];
    g.activeEnvironment = {
      card: { id: 41, type: 'envTripleDraw' },
      playedBy: 'p2',
      activatedAtTurn: 0,
    };

    const pending = mustApply(g, 'p1', { type: 'play', cardIds: [50] });
    const resolved = resolvePending(pending);
    expect(resolved.activeEnvironment?.card.type).toBe('envOpenTop');
    expect(resolved.activeEnvironment?.card.id).toBe(50);
    expect(resolved.discard.map((c) => c.type)).toEqual(['envOpenTop', 'envTripleDraw']);
    expect(viewFor(resolved, 'p2').topDeckFaceUp?.type ?? viewFor(resolved, 'p2').revealedTopCard?.type).toBe('cat2');
  });
});
