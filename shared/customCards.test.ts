import { describe, expect, it } from 'vitest';
import {
  ALL_CARD_TYPES,
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  ENVIRONMENT_TYPES,
  EXCLUDE_FROM_STARTING_HAND,
  GAMBLE_CARD_TYPES,
  RITUAL_CARD_TYPES,
  TRAP_CARD_TYPES,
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
  it('registers all 108 card types and keeps traps/megaBomb out of starting hands', () => {
    expect(ALL_CARD_TYPES).toHaveLength(108);
    const custom = createCustomCards(1000);
    expect(custom).toHaveLength(71);

    const g = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
        { id: 'p3', name: 'Chi' },
      ],
      77,
      {
        expansions: {
          custom: true,
          trap: true,
          noDefuse: true,
          lowHand: true,
          ritual: true,
          gamble: true,
          environment: true,
        },
      },
    );

    for (const p of g.players) {
      for (const c of p.hand) {
        expect(EXCLUDE_FROM_STARTING_HAND.has(c.type)).toBe(false);
      }
    }

    const ritualOnly = createGame(
      [
        { id: 'p1', name: 'An' },
        { id: 'p2', name: 'Bình' },
      ],
      91,
      { expansions: { ritual: true } },
    );
    const ritualCards = [...ritualOnly.players.flatMap((p) => p.hand), ...ritualOnly.deck];
    expect(ritualCards.some((c) => RITUAL_CARD_TYPES.has(c.type))).toBe(true);
    expect(ritualCards.some((c) => ENVIRONMENT_TYPES.has(c.type))).toBe(false);
    expect(ritualCards.some((c) => GAMBLE_CARD_TYPES.has(c.type))).toBe(false);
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
  it('defines all 13 functional roles with exact colors and contrast requirements', () => {
    const expectedRoles: CardRole[] = [
      'bomb',
      'trap',
      'defense',
      'attack',
      'steal',
      'cat',
      'intel',
      'escape',
      'environment',
      'noDefuse',
      'lowHand',
      'gamble',
      'ritual',
    ];
    expect(Object.keys(CARD_ROLE_STYLES).sort()).toEqual([...expectedRoles].sort());
    expect(CARD_ROLE_STYLES.bomb.surfaceBg).toBe('#09090B');
    expect(CARD_ROLE_STYLES.trap.accent).toBe('#A855F7');
    expect(CARD_ROLE_STYLES.defense.accent).toBe('#22C55E');
    expect(CARD_ROLE_STYLES.attack.accent).toBe('#EF4444');
    expect(CARD_ROLE_STYLES.steal.accent).toBe('#FACC15');
    expect(CARD_ROLE_STYLES.steal.badgeText).toBe('#1E293B');
    expect(CARD_ROLE_STYLES.cat.surfaceBg).toBe('#FFFFFF');
    expect(CARD_ROLE_STYLES.cat.borderColor).toBe('#CBD5E1');
    expect(CARD_ROLE_STYLES.cat.textColor).toBe('#1E293B');
    expect(CARD_ROLE_STYLES.intel.accent).toBe('#EC4899');
    expect(CARD_ROLE_STYLES.escape.accent).toBe('#3B82F6');
    expect(CARD_ROLE_STYLES.environment.accent).toBe('#10B981');
    expect(CARD_ROLE_STYLES.noDefuse.accent).toBe('#E11D48');
    expect(CARD_ROLE_STYLES.lowHand.accent).toBe('#2563EB');
    expect(CARD_ROLE_STYLES.gamble.accent).toBe('#DC2626');
    expect(CARD_ROLE_STYLES.gamble.surfaceBg).toBe('#0B0B0F');
    expect(CARD_ROLE_STYLES.ritual.accent).toBe('#E0F2FE');
  });

  it('assigns bomb, trap, environment, noDefuse, lowHand, gamble, and ritual cards to dedicated roles', () => {
    expect(CARD_DEFINITIONS.exploding.role).toBe('bomb');
    expect(CARD_DEFINITIONS.imploding.role).toBe('bomb');
    expect(CARD_DEFINITIONS.megaBomb.role).toBe('bomb');
    for (const type of TRAP_CARD_TYPES) {
      expect(CARD_DEFINITIONS[type].role).toBe('trap');
    }
    for (const type of ENVIRONMENT_TYPES) {
      expect(CARD_DEFINITIONS[type].role).toBe('environment');
    }
    for (const type of Object.keys(CUSTOM_NO_DEFUSE_COUNTS) as Array<keyof typeof CUSTOM_NO_DEFUSE_COUNTS>) {
      expect(CARD_DEFINITIONS[type].role).toBe('noDefuse');
    }
    for (const type of Object.keys(CUSTOM_LOW_HAND_COUNTS) as Array<keyof typeof CUSTOM_LOW_HAND_COUNTS>) {
      expect(CARD_DEFINITIONS[type].role).toBe('lowHand');
    }
    for (const type of GAMBLE_CARD_TYPES) {
      expect(CARD_DEFINITIONS[type].role).toBe('gamble');
    }
    for (const type of RITUAL_CARD_TYPES) {
      expect(CARD_DEFINITIONS[type].role).toBe('ritual');
    }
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
      expect(def.tooltipRules.length).toBeLessThanOrEqual(2);
      for (const rule of def.tooltipRules) {
        expect(rule.length).toBeLessThanOrEqual(110);
        expect(rule.startsWith('[')).toBe(false);
      }
      expect(Array.isArray(def.tags)).toBe(true);
      expect(def.tags.length).toBeLessThanOrEqual(3);
      for (const tag of def.tags) {
        expect(tag.length).toBeLessThanOrEqual(24);
      }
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

function makeThreePlayerState(
  h0: Card[],
  h1: Card[],
  h2: Card[],
  deck: Card[],
): GameState {
  const g = createGame(
    [
      { id: 'p1', name: 'An' },
      { id: 'p2', name: 'Bình' },
      { id: 'p3', name: 'Chi' },
    ],
    777,
    { expansions: { imploding: true, streaking: true, zombie: true, custom: true } },
  );
  g.players[0].hand = h0;
  g.players[1].hand = h1;
  g.players[2].hand = h2;
  g.deck = deck;
  g.discard = [];
  g.turnIndex = 0;
  g.turnsRemaining = 1;
  g.phase = { kind: 'play' };
  g.activeEnvironment = null;
  delete g.dungeonRoll;
  delete g.soulLink;
  delete g.bannedCardTypes;
  return g;
}

describe('New expansion: traps, arena, rituals, casino & envEndlessDungeon', () => {
  it('trapSwapPoorest shatters harmlessly if drawer has fewest cards, else swaps atomically keeping streaking+exploding safe', () => {
    // 1) Poorest drawer -> shatters safely
    const gSelfPoorest = makeBaseState(
      [{ id: 1, type: 'cat1' }],
      [
        { id: 2, type: 'cat2' },
        { id: 3, type: 'cat3' },
      ],
      [{ id: 10, type: 'trapSwapPoorest' }],
    );
    const sSelf = mustApply(gSelfPoorest, 'p1', { type: 'draw' });
    expect(sSelf.players[0].hand.map((c) => c.id)).toEqual([1]);
    expect(sSelf.players[1].hand.map((c) => c.id)).toEqual([2, 3]);

    // 2) Swapping with player holding streaking + exploding moves both safely without premature explosion
    const gSwap = makeBaseState(
      [
        { id: 1, type: 'cat1' },
        { id: 2, type: 'cat2' },
        { id: 3, type: 'cat3' },
      ],
      [
        { id: 4, type: 'streaking' },
        { id: 5, type: 'exploding' },
      ],
      [{ id: 10, type: 'trapSwapPoorest' }],
    );
    const sAfterSwap = mustApply(gSwap, 'p1', { type: 'draw' });
    expect(sAfterSwap.phase.kind).toBe('play');
    expect(sAfterSwap.players[0].alive).toBe(true);
    expect(sAfterSwap.players[0].hand.map((c) => c.type).sort()).toEqual(['exploding', 'streaking']);
    expect(sAfterSwap.players[1].hand).toHaveLength(3);
  });

  it('trapMutualWipe discards drawer hand and one random alive opponent hand', () => {
    const g = makeBaseState(
      [
        { id: 1, type: 'cat1' },
        { id: 2, type: 'skip' },
      ],
      [
        { id: 3, type: 'defuse' },
        { id: 4, type: 'attack' },
      ],
      [{ id: 10, type: 'trapMutualWipe' }],
    );
    const after = mustApply(g, 'p1', { type: 'draw' });
    expect(after.players[0].hand).toHaveLength(0);
    expect(after.players[1].hand).toHaveLength(0);
    expect(after.discard.length).toBeGreaterThanOrEqual(5);
  });

  it('massRevive revives all dead players and deals 2 safe cards to empty hands', () => {
    const gReject = makeThreePlayerState(
      [{ id: 1, type: 'massRevive' }],
      [{ id: 2, type: 'cat1' }],
      [{ id: 3, type: 'cat2' }],
      [{ id: 10, type: 'cat3' }],
    );
    expect(applyAction(gReject, 'p1', { type: 'play', cardIds: [1] }).ok).toBe(false);

    const g = makeThreePlayerState(
      [{ id: 1, type: 'massRevive' }],
      [],
      [{ id: 3, type: 'cat2' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'skip' },
        { id: 12, type: 'favor' },
      ],
    );
    g.players[1].alive = false;
    g.players[2].alive = false;
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.players[1].alive).toBe(true);
    expect(s.players[2].alive).toBe(true);
    // p2 had 0 cards -> received 2 safe cards while exploding stayed in deck
    expect(s.players[1].hand.map((c) => c.type)).toEqual(['skip', 'favor']);
    expect(s.players[2].hand.map((c) => c.id)).toEqual([3]);
    expect(s.deck.some((c) => c.type === 'exploding')).toBe(true);
  });

  it('randomAttack transfers turn with +2 stacked turns onto another alive opponent', () => {
    const g = makeBaseState(
      [{ id: 1, type: 'randomAttack' }],
      [{ id: 2, type: 'cat1' }],
      [{ id: 10, type: 'cat2' }],
    );
    g.turnsRemaining = 2;
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.turnIndex).toBe(1);
    expect(s.turnsRemaining).toBe(4);
  });

  it('birthdayGift steals matching copies from opponents and never steals held exploding', () => {
    // 1) Non-bomb reveal collects all matching copies
    const gSafe = makeThreePlayerState(
      [{ id: 1, type: 'birthdayGift' }],
      [
        { id: 2, type: 'skip' },
        { id: 3, type: 'cat1' },
      ],
      [{ id: 4, type: 'skip' }],
      [{ id: 10, type: 'skip' }],
    );
    let sSafe = mustApply(gSafe, 'p1', { type: 'play', cardIds: [1] });
    sSafe = resolvePending(sSafe);
    expect(sSafe.players[0].hand.map((c) => c.type)).toEqual(['skip', 'skip', 'skip']);
    expect(sSafe.players[1].hand.map((c) => c.type)).toEqual(['cat1']);
    expect(sSafe.players[2].hand).toHaveLength(0);

    // 2) Bomb reveal does NOT steal held exploding from streaking holder
    const gBomb = makeBaseState(
      [{ id: 1, type: 'birthdayGift' }],
      [
        { id: 2, type: 'streaking' },
        { id: 3, type: 'exploding' },
      ],
      [{ id: 10, type: 'exploding' }],
    );
    let sBomb = mustApply(gBomb, 'p1', { type: 'play', cardIds: [1] });
    sBomb = resolvePending(sBomb);
    expect(sBomb.players[1].hand.some((c) => c.type === 'exploding')).toBe(true);
    expect(sBomb.players[0].alive).toBe(false);
  });

  it('rpsAllIn handles ties, viewFor redaction, and atomic streaking+exploding hand transfer', () => {
    const g = makeBaseState(
      [
        { id: 1, type: 'rpsAllIn' },
        { id: 2, type: 'cat1' },
      ],
      [
        { id: 3, type: 'streaking' },
        { id: 4, type: 'exploding' },
      ],
      [{ id: 10, type: 'cat2' }],
    );
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1], targetId: 'p2' });
    s = resolvePending(s);
    expect(s.phase.kind).toBe('rpsDuel');

    s = mustApply(s, 'p1', { type: 'submitRps', choice: 'rock' });
    // p2 cannot see p1's choice yet
    const v2 = viewFor(s, 'p2');
    expect(v2.phase.kind).toBe('rpsDuel');
    if (v2.phase.kind === 'rpsDuel') {
      expect(v2.phase.submittedIds).toEqual(['p1']);
      expect(v2.phase.myChoice).toBeUndefined();
    }

    // Tie advances round and clears choices
    s = mustApply(s, 'p2', { type: 'submitRps', choice: 'rock' });
    expect(s.phase.kind).toBe('rpsDuel');
    if (s.phase.kind === 'rpsDuel') {
      expect(s.phase.round).toBe(2);
      expect(s.phase.lastTie).toEqual({ challengerChoice: 'rock', opponentChoice: 'rock' });
    }

    // p1 paper beats p2 rock -> takes all of p2's hand (including streaking + exploding) safely
    s = mustApply(s, 'p1', { type: 'submitRps', choice: 'paper' });
    s = mustApply(s, 'p2', { type: 'submitRps', choice: 'rock' });
    expect(s.phase.kind).toBe('play');
    expect(s.players[0].alive).toBe(true);
    expect(s.players[0].hand.map((c) => c.type).sort()).toEqual(['cat1', 'exploding', 'streaking']);
    expect(s.players[1].hand).toHaveLength(0);
  });

  it('Ritual rules: casts without sacrifice when holding only Rituals, keeps other Rituals, and supports SupremeOrder, Decay & Ascension', () => {
    // Only Rituals on hand -> still casts cleanly with 0 sacrifices, keeping other Rituals
    const gOnlyRituals = makeBaseState(
      [
        { id: 1, type: 'ritualSupremeOrder' },
        { id: 2, type: 'ritualUltimate' },
      ],
      [{ id: 3, type: 'cat1' }],
      [{ id: 10, type: 'cat2' }],
    );
    let sOnly = mustApply(gOnlyRituals, 'p1', { type: 'play', cardIds: [1] });
    expect(sOnly.players[0].hand.map((c) => c.id)).toEqual([2]);
    sOnly = resolvePending(sOnly);
    expect(sOnly.players[0].supremeOrderTurns).toBe(5);

    // Only ritualDecay on hand -> casts with 0 sacrifices and deals +1 turn
    const gDecayZero = makeBaseState(
      [{ id: 1, type: 'ritualDecay' }],
      [{ id: 2, type: 'cat1' }],
      [{ id: 10, type: 'cat2' }],
    );
    let sDecayZero = mustApply(gDecayZero, 'p1', {
      type: 'play',
      cardIds: [1],
      targetId: 'p2',
    });
    sDecayZero = resolvePending(sDecayZero);
    expect(sDecayZero.turnIndex).toBe(1);
    expect(sDecayZero.turnsRemaining).toBe(1);

    // Only ritualAscension on hand -> auto-defuses bomb with 0 sacrifices and 0 extra draws
    const gAscZero = makeBaseState(
      [{ id: 1, type: 'ritualAscension' }],
      [{ id: 4, type: 'cat3' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'skip' },
      ],
    );
    let sAscZero = mustApply(gAscZero, 'p1', { type: 'draw' });
    expect(sAscZero.phase.kind).toBe('defuse');
    if (sAscZero.phase.kind === 'defuse') {
      expect(sAscZero.phase.defuseVariant).toBe('ritualAscension');
      expect(sAscZero.phase.ascensionDrawCount).toBe(0);
    }
    sAscZero = mustApply(sAscZero, 'p1', { type: 'placeExploding', position: 1 });
    expect(sAscZero.players[0].alive).toBe(true);
    expect(sAscZero.players[0].hand).toHaveLength(0);

    // 1 non-ritual + extra Ritual kept intact; SupremeOrder grants 5-turn bomb immunity
    const gSup = makeBaseState(
      [
        { id: 1, type: 'ritualSupremeOrder' },
        { id: 2, type: 'ritualEqualizeCurse' },
        { id: 3, type: 'cat1' },
      ],
      [{ id: 4, type: 'cat2' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'cat3' },
      ],
    );
    let sSup = mustApply(gSup, 'p1', { type: 'play', cardIds: [1] });
    expect(sSup.players[0].hand.map((c) => c.id)).toEqual([2]); // sacrificed id 3 immediately
    sSup = resolvePending(sSup);
    expect(sSup.players[0].supremeOrderTurns).toBe(5);
    // Drawing exploding auto-defuses via supremeOrder without losing a Defuse!
    sSup = mustApply(sSup, 'p1', { type: 'draw' });
    expect(sSup.phase.kind).toBe('defuse');
    if (sSup.phase.kind === 'defuse') {
      expect(sSup.phase.defuseVariant).toBe('supremeOrder');
    }
    sSup = mustApply(sSup, 'p1', { type: 'placeExploding', position: 1 });
    expect(sSup.players[0].supremeOrderTurns).toBe(4);

    // ritualAscension burns X non-rituals on bomb draw & draws X safe cards after placing bomb
    const gAsc = makeBaseState(
      [
        { id: 1, type: 'ritualAscension' },
        { id: 2, type: 'cat1' },
        { id: 3, type: 'cat2' },
      ],
      [{ id: 4, type: 'cat3' }],
      [
        { id: 10, type: 'exploding' },
        { id: 11, type: 'skip' },
        { id: 12, type: 'exploding' },
        { id: 13, type: 'favor' },
      ],
    );
    let sAsc = mustApply(gAsc, 'p1', { type: 'draw' });
    expect(sAsc.phase.kind).toBe('defuse');
    if (sAsc.phase.kind === 'defuse') {
      expect(sAsc.phase.defuseVariant).toBe('ritualAscension');
      expect(sAsc.phase.ascensionDrawCount).toBe(2);
    }
    sAsc = mustApply(sAsc, 'p1', { type: 'placeExploding', position: 3 });
    expect(sAsc.players[0].hand.map((c) => c.type).sort()).toEqual(['favor', 'skip']);
  });

  it('ritualEqualizeCurse, ritualDecay, and ritualUltimate work accurately', () => {
    // Equalize + Decay + Ultimate
    const g = makeBaseState(
      [
        { id: 1, type: 'ritualEqualizeCurse' },
        { id: 2, type: 'ritualDecay' },
        { id: 3, type: 'cat1' },
        { id: 4, type: 'cat2' },
      ],
      [
        { id: 5, type: 'cat3' },
        { id: 6, type: 'cat4' },
        { id: 7, type: 'cat5' },
      ],
      [{ id: 10, type: 'cat1' }],
    );
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    // p1 still holds id 2 (ritualDecay = 1 card), so p2 (3 cards) must discard 2
    expect(s.phase.kind).toBe('ritualEqualize');
    if (s.phase.kind === 'ritualEqualize') {
      expect(s.phase.targetCount).toBe(1);
    }
    expect(
      applyAction(s, 'p2', { type: 'resolveRitualEqualize', discardCardIds: [5] }).ok,
    ).toBe(false);
    s = mustApply(s, 'p2', { type: 'resolveRitualEqualize', discardCardIds: [5, 6] });
    expect(s.phase.kind).toBe('play');
    expect(s.players[1].hand).toHaveLength(1);

    // Give p1 2 non-ritual cards, cast ritualDecay -> +2 turns to p2
    s.players[0].hand.push({ id: 20, type: 'cat1' }, { id: 21, type: 'cat2' });
    s = mustApply(s, 'p1', { type: 'play', cardIds: [2], targetId: 'p2' });
    s = resolvePending(s);
    expect(s.turnIndex).toBe(1);
    expect(s.turnsRemaining).toBe(2);

    // p2 plays ritualUltimate to reclaim ritualEqualizeCurse & ritualDecay without itself
    s.players[1].hand.push(
      { id: 30, type: 'ritualUltimate' },
      { id: 31, type: 'cat1' },
    );
    s = mustApply(s, 'p2', { type: 'play', cardIds: [30] });
    s = resolvePending(s);
    const p2Rituals = s.players[1].hand.filter((c) => c.type.startsWith('ritual')).map((c) => c.type);
    expect(p2Rituals.sort()).toEqual(['ritualDecay', 'ritualEqualizeCurse']);
    expect(s.discard.some((c) => c.id === 30)).toBe(true);
  });

  it('ritualForbiddenSeal permanently erases target card type and blocks banning Bombs/Defuses', () => {
    const g = makeThreePlayerState(
      [
        { id: 1, type: 'ritualForbiddenSeal' },
        { id: 2, type: 'cat1' },
      ],
      [
        { id: 3, type: 'attack' },
        { id: 4, type: 'cat2' },
      ],
      [{ id: 5, type: 'attack' }],
      [
        { id: 10, type: 'attack' },
        { id: 11, type: 'skip' },
      ],
    );
    expect(
      applyAction(g, 'p1', { type: 'play', cardIds: [1], namedType: 'defuse' }).ok,
    ).toBe(false);
    expect(
      applyAction(g, 'p1', { type: 'play', cardIds: [1], namedType: 'exploding' }).ok,
    ).toBe(false);

    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1], namedType: 'attack' });
    s = resolvePending(s);
    expect(s.bannedCardTypes).toContain('attack');
    expect(s.players.every((p) => !p.hand.some((c) => c.type === 'attack'))).toBe(true);
    expect(s.deck.some((c) => c.type === 'attack')).toBe(false);
  });

  it('ritualTribute enforces max-1-Defuse overall and 2 picks in 1v1', () => {
    const g = makeBaseState(
      [
        { id: 1, type: 'ritualTribute' },
        { id: 2, type: 'cat1' },
      ],
      [
        { id: 3, type: 'defuse' },
        { id: 4, type: 'luckyDefuse' },
        { id: 5, type: 'skip' },
      ],
      [{ id: 10, type: 'cat2' }],
    );
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.phase.kind).toBe('ritualTribute');
    if (s.phase.kind === 'ritualTribute') {
      expect(s.phase.picksAllowed).toBe(2); // 1v1 allows 2 picks
    }
    const vOther = viewFor(s, 'p2');
    if (vOther.phase.kind === 'ritualTribute') {
      expect(vOther.phase.targetCards).toBeUndefined();
    }
    // Picking 2 Defuses must fail while non-defuse Skip exists
    expect(
      applyAction(s, 'p1', { type: 'resolveRitualTribute', cardIds: [3, 4] }).ok,
    ).toBe(false);
    // Picking 1 Defuse + 1 Skip succeeds
    s = mustApply(s, 'p1', { type: 'resolveRitualTribute', cardIds: [3, 5] });
    expect(s.phase.kind).toBe('play');
    expect(s.players[0].hand.map((c) => c.id).sort((a, b) => a - b)).toEqual([3, 5]);
  });

  it('ritualSoulPurge, ritualUndeadShield, and ritualSoulLink 1v1 winner resolution', () => {
    // 1) SoulPurge + UndeadShield in 3-player game
    const g = makeThreePlayerState(
      [
        { id: 1, type: 'ritualSoulPurge' },
        { id: 2, type: 'ritualUndeadShield' },
        { id: 3, type: 'cat1' },
      ],
      [{ id: 4, type: 'cat2' }],
      [
        { id: 5, type: 'skip' },
        { id: 6, type: 'attack' },
      ],
      [
        { id: 10, type: 'cat3' },
        { id: 11, type: 'cat4' },
        { id: 12, type: 'cat5' },
        { id: 13, type: 'exploding' },
      ],
    );
    g.players[2].alive = false;
    let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
    s = resolvePending(s);
    expect(s.players[0].hand.map((c) => c.type).sort()).toEqual(['attack', 'ritualUndeadShield', 'skip']);
    expect(s.players[2].hand).toHaveLength(0);

    // Revive p3 as Undead Shield (deals 3 safe cards)
    s = mustApply(s, 'p1', { type: 'play', cardIds: [2], targetId: 'p3' });
    s = resolvePending(s);
    expect(s.players[2].alive).toBe(true);
    expect(s.players[2].undeadShieldFor).toBe('p1');
    expect(s.players[2].hand).toHaveLength(3);

    // Now p1 draws exploding with NO defuse -> Shield p3 dies instead, p1 enters defuse!
    s = mustApply(s, 'p1', { type: 'draw' });
    expect(s.players[2].alive).toBe(false);
    expect(s.players[0].alive).toBe(true);
    expect(s.phase.kind).toBe('defuse');
    if (s.phase.kind === 'defuse') {
      expect(s.phase.defuseVariant).toBe('undeadShield');
    }

    // 2) 1v1 SoulLink: if p1 & p2 are only survivors and linked, p1 exploding grants win to pulled p2
    const gLink = makeBaseState(
      [
        { id: 1, type: 'ritualSoulLink' },
        { id: 2, type: 'cat1' },
      ],
      [{ id: 3, type: 'cat2' }],
      [{ id: 10, type: 'exploding' }],
    );
    let sLink = mustApply(gLink, 'p1', { type: 'play', cardIds: [1], targetId: 'p1', targetId2: 'p2' });
    sLink = resolvePending(sLink);
    expect(sLink.soulLink).toEqual({ playerIds: ['p1', 'p2'], roundsRemaining: 3 });
    sLink = mustApply(sLink, 'p1', { type: 'draw' });
    expect(sLink.phase).toEqual({ kind: 'over', winnerId: 'p2' });
  });

  it('Casino cards (Bronze/Silver AllIn, MagicDice, DefuseCoin, DiceDuel) resolve wins, losses & ties', () => {
    // Find deterministic seeds yielding both Bronze win (4-6) and Bronze loss (1-3)
    let bronzeWin: GameState | undefined;
    let bronzeLoss: GameState | undefined;
    for (let seed = 1; seed <= 50 && (!bronzeWin || !bronzeLoss); seed++) {
      const g = makeBaseState(
        [
          { id: 1, type: 'gambleBronzeAllIn' },
          { id: 2, type: 'cat1' },
        ],
        [{ id: 3, type: 'cat2' }],
        [
          { id: 10, type: 'exploding' },
          { id: 11, type: 'skip' },
          { id: 12, type: 'cat3' },
        ],
      );
      g.rng = seed;
      const res = resolvePending(mustApply(g, 'p1', { type: 'play', cardIds: [1] }));
      if (res.lastEvent?.kind === 'effect' && res.lastEvent.fxMeta?.won) {
        bronzeWin ??= res;
      } else {
        bronzeLoss ??= res;
      }
    }
    expect(bronzeWin?.players[0].hand.map((c) => c.type)).toEqual(['cat1', 'skip']);
    expect(bronzeLoss?.players[0].hand).toHaveLength(0);

    // Silver All-In requires >= 2 remaining cards
    const gSilverShort = makeBaseState(
      [
        { id: 1, type: 'gambleSilverAllIn' },
        { id: 2, type: 'cat1' },
      ],
      [{ id: 3, type: 'cat2' }],
      [{ id: 10, type: 'cat3' }],
    );
    expect(applyAction(gSilverShort, 'p1', { type: 'play', cardIds: [1] }).ok).toBe(false);

    // Defuse Coin: check both heads (defuse) and tails (explode) across seeds
    let coinHeads: GameState | undefined;
    let coinTails: GameState | undefined;
    for (let seed = 1; seed <= 50 && (!coinHeads || !coinTails); seed++) {
      const gCoin = makeBaseState(
        [{ id: 1, type: 'gambleDefuseCoin' }],
        [{ id: 2, type: 'cat1' }],
        [{ id: 10, type: 'exploding' }],
      );
      gCoin.rng = seed;
      const after = mustApply(gCoin, 'p1', { type: 'draw' });
      if (after.phase.kind === 'defuse') {
        coinHeads ??= after;
      } else {
        coinTails ??= after;
      }
    }
    expect(coinHeads?.phase.kind).toBe('defuse');
    expect(coinTails?.players[0].alive).toBe(false);

    // Magic Dice: right -> +2 turns to p2; wrong -> lose 1 card & +1 self turn
    let magicHit: GameState | undefined;
    let magicMiss: GameState | undefined;
    for (let seed = 1; seed <= 50 && (!magicHit || !magicMiss); seed++) {
      const gMagic = makeBaseState(
        [
          { id: 1, type: 'gambleMagicDice' },
          { id: 2, type: 'cat1' },
        ],
        [{ id: 3, type: 'cat2' }],
        [{ id: 10, type: 'cat3' }],
      );
      gMagic.rng = seed;
      const res = resolvePending(
        mustApply(gMagic, 'p1', { type: 'play', cardIds: [1], targetId: 'p2', gambleBet: 'high' }),
      );
      if (res.lastEvent?.kind === 'effect' && res.lastEvent.fxMeta?.won) {
        magicHit ??= res;
      } else {
        magicMiss ??= res;
      }
    }
    expect(magicHit?.turnIndex).toBe(1);
    expect(magicHit?.turnsRemaining).toBe(2);
    expect(magicMiss?.turnIndex).toBe(0);
    expect(magicMiss?.turnsRemaining).toBe(2);
    expect(magicMiss?.players[0].hand).toHaveLength(0);

    // Dice Duel: win steals 2, tie forces both to draw 1 card
    let duelWin: GameState | undefined;
    let duelTie: GameState | undefined;
    for (let seed = 1; seed <= 120 && (!duelWin || !duelTie); seed++) {
      const gDuel = makeBaseState(
        [
          { id: 1, type: 'gambleDiceDuel' },
          { id: 2, type: 'cat1' },
        ],
        [
          { id: 3, type: 'cat2' },
          { id: 4, type: 'skip' },
        ],
        [
          { id: 10, type: 'favor' },
          { id: 11, type: 'future' },
        ],
      );
      gDuel.rng = seed;
      const res = resolvePending(
        mustApply(gDuel, 'p1', { type: 'play', cardIds: [1], targetId: 'p1', targetId2: 'p2' }),
      );
      const dice = res.lastEvent?.kind === 'effect' ? res.lastEvent.fxMeta?.dice : undefined;
      if (dice && dice[0] === dice[1]) {
        duelTie ??= res;
      } else if (dice) {
        duelWin ??= res;
      }
    }
    expect(duelWin).toBeDefined();
    expect(duelTie?.deck).toHaveLength(0);
    expect(duelTie?.players[0].hand.some((c) => c.id === 10)).toBe(true);
    expect(duelTie?.players[1].hand.some((c) => c.id === 11)).toBe(true);
  });

  it('envEndlessDungeon rolls 1-6 per sub-turn, locks active play on 4-6 while allowing draw & out-of-turn nope', () => {
    // Activate envEndlessDungeon on turn, then find seed yielding locked roll (4-6) on p2's turn
    let lockedTurnState: GameState | undefined;
    for (let seed = 1; seed <= 50; seed++) {
      const g = makeBaseState(
        [
          { id: 1, type: 'envEndlessDungeon' },
          { id: 2, type: 'skip' },
        ],
        [
          { id: 3, type: 'skip' },
          { id: 4, type: 'nope' },
        ],
        [
          { id: 10, type: 'cat1' },
          { id: 11, type: 'cat2' },
        ],
      );
      g.rng = seed;
      let s = mustApply(g, 'p1', { type: 'play', cardIds: [1] });
      s = resolvePending(s);
      s = mustApply(s, 'p1', { type: 'draw' }); // ends p1's turn -> rolls for p2
      if (s.dungeonRoll?.playerId === 'p2' && s.dungeonRoll.locked) {
        lockedTurnState = s;
        break;
      }
    }
    expect(lockedTurnState).toBeDefined();
    if (!lockedTurnState) return;

    // Active play rejected when locked, draw still succeeds
    expect(applyAction(lockedTurnState, 'p2', { type: 'play', cardIds: [3] }).ok).toBe(false);
    const afterDraw = mustApply(lockedTurnState, 'p2', { type: 'draw' });
    expect(afterDraw.turnIndex).toBe(0);
  });
});
