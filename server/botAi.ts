import {
  ALL_CARD_TYPES,
  CARD_CATALOG,
  DAWN_CARD_TYPES,
  DEFUSE_LIKE_TYPES,
  DUSK_CARD_TYPES,
  ENVIRONMENT_TYPES,
  RITUAL_CARD_TYPES,
  STEAL_ACTION_TYPES,
  TAX_EXEMPT_CARD_TYPES,
  TRAP_CARD_TYPES,
  UNCLONABLE_CARD_TYPES,
} from '../shared/cards.ts';
import { applyAction } from '../shared/engine.ts';
import type { Action, Card, CardType, DivinePowerMode, GameState, Player, RpsChoice } from '../shared/types.ts';

type Personality = 'aggressive' | 'tactical' | 'cautious';

interface BoardAnalysis {
  personality: Personality;
  knownTopCards: Card[];
  knownTopCard: Card | undefined;
  topIsKnownHazard: boolean;
  topIsKnownSafe: boolean;
  topIsKnownHighValue: boolean;
  inspectedHand: { targetId: string; cards: Card[] } | undefined;
  botHasBombShield: boolean;
  defuseCount: number;
  hasEscapeCard: boolean;
  aliveOpponents: Player[];
  nextPlayer: Player | undefined;
  bombDanger: number;
  playedSoFar: number;
  isLateGame: boolean;
  stealBlocked: boolean;
}

const AVOID_RANDOM_BAN_AND_NAME: ReadonlySet<CardType> = new Set([
  'exploding',
  'imploding',
  'megaBomb',
]);

const HARMFUL_TARGETED_KINDS = new Set<string>([
  'targetedAttack',
  'favor',
  'pair',
  'triple',
  'randomSteal',
  'guardedSteal',
  'noDefuseSteal',
  'greedyTrade',
  'discardTwoRandom',
  'halveRandomHand',
  'duskMoonlightGuide',
  'ritualSecretArt',
  'ritualDecay',
  'ritualSoulLink',
  'rpsAllIn',
  'freeze',
  'curseCatButt',
  'mark',
  'illTakeThat',
  'gambleMagicDice',
  'gambleDiceDuel',
]);

function isBomb(type: CardType): boolean {
  return type === 'exploding' || type === 'imploding' || type === 'megaBomb';
}

function isHazard(type: CardType): boolean {
  return isBomb(type) || TRAP_CARD_TYPES.has(type);
}

function hasBombShield(state: GameState, player: Player): boolean {
  return Boolean(
    player.solarShieldActive ||
      (player.supremeOrderTurns ?? 0) > 0 ||
      state.players.some((p) => p.alive && p.undeadShieldFor === player.id),
  );
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicRoll(state: GameState, salt: string): number {
  const key = `${state.rng}:${state.turnIndex}:${state.turnNumber ?? 0}:${state.deck.length}:${state.discard.length}:${state.log.length}:${salt}`;
  return (hashStr(key) % 10_000) / 10_000;
}

function getPersonality(botId: string): Personality {
  const mod = hashStr(botId) % 3;
  return mod === 0 ? 'aggressive' : mod === 1 ? 'tactical' : 'cautious';
}

function findNextAlivePlayer(state: GameState): Player | undefined {
  const len = state.players.length;
  if (len === 0) return undefined;
  for (let step = 1; step < len; step++) {
    const idx = (((state.turnIndex + state.direction * step) % len) + len) % len;
    const p = state.players[idx];
    if (p && p.alive) return p;
  }
  return undefined;
}

function cardKeepScore(card: Card, state?: GameState, owner?: Player): number {
  const defuseCount = owner ? owner.hand.filter((c) => DEFUSE_LIKE_TYPES.has(c.type)).length : 1;
  const lateGameBoost = state && state.deck.length <= 12 ? 6 : 0;

  switch (card.type) {
    case 'exploding':
      return 1000;
    case 'streaking':
      return owner?.hand.some((c) => c.type === 'exploding') ? 950 : 62;
    case 'defuse':
    case 'zombieKitten':
      return defuseCount <= 1 ? 95 : 76;
    case 'luckyDefuse':
    case 'sacrificeDefuse':
    case 'lowHandDefuse':
      return defuseCount <= 1 ? 88 : 72;
    case 'noDefuseRescue':
    case 'ritualAscension':
      return 85;
    case 'gambleDefuseCoin':
      return 78;
    case 'nope':
    case 'counterNope':
    case 'noDefuseNope':
    case 'lowHandNope':
    case 'reflect':
      return 76 + lateGameBoost;
    case 'divinePower':
    case 'ritualSupremeOrder':
    case 'ritualSecretArt':
    case 'dawnSolarShield':
      return 74 + Math.floor(lateGameBoost / 2);
    case 'superSkip':
    case 'lowHandSkip':
    case 'duskMoonfall':
    case 'towerOfPower':
      return 64 + Math.floor(lateGameBoost / 2);
    case 'attack':
    case 'targetedAttack':
    case 'personalAttack':
    case 'randomAttack':
    case 'attackDead':
    case 'skip':
    case 'reverse':
    case 'drawBottom':
    case 'dawnMorning':
    case 'dawnSolarPower':
    case 'dawnSunbathe':
    case 'heavenlyInferno':
    case 'duskWaterMoon':
    case 'duskMoonlightGuide':
      return 54 + Math.floor(lateGameBoost / 2);
    case 'future':
    case 'seeFuture5':
    case 'alterFuture':
    case 'alterFuture5':
    case 'shareFuture':
    case 'favor':
    case 'shuffle':
    case 'swapTopBottom':
    case 'digDeeper':
    case 'bury':
    case 'inspectHand':
    case 'guardedSteal':
    case 'randomSteal':
    case 'noDefuseSteal':
    case 'drawToFive':
    case 'drawThreePutOneBottom':
    case 'dawnClarity':
    case 'dawnShiningLight':
      return 44;
    case 'qiDispersion':
    case 'exposedHand':
    case 'choiceTrap':
    case 'trapSwapPoorest':
    case 'trapMutualWipe':
    case 'imploding':
    case 'megaBomb':
      return -10;
    default:
      return 32;
  }
}

function lowestValueCards(hand: readonly Card[], excludeIds?: ReadonlySet<number>, state?: GameState): Card[] {
  const owner = { id: '', name: '', alive: true, hand: hand as Card[] };
  return hand
    .filter((c) => !excludeIds?.has(c.id) && c.type !== 'exploding')
    .sort((a, b) => cardKeepScore(a, state, owner) - cardKeepScore(b, state, owner));
}

function aliveOpponentsOf(state: GameState, myId: string): Player[] {
  return state.players.filter((p) => p.alive && p.id !== myId);
}

function analyzeBoard(state: GameState, bot: Player): BoardAnalysis {
  const aliveOpponents = aliveOpponentsOf(state, bot.id);
  const defuseCount = bot.hand.filter((c) => DEFUSE_LIKE_TYPES.has(c.type)).length;
  const botHasBombShield = hasBombShield(state, bot);

  let knownTopCards: Card[] = [];
  if (state.reveal?.playerId === bot.id && state.reveal.cards.length > 0) {
    knownTopCards = state.reveal.cards;
  } else if (state.activeEnvironment?.card.type === 'envOpenTop' && state.deck[0]) {
    knownTopCards = [state.deck[0]];
  } else if (state.deck[0]?.faceUp) {
    knownTopCards = [state.deck[0]];
  }
  const knownTopCard = knownTopCards[0];

  const peekAtTop =
    Boolean(state.bombPeek?.watcherIds.includes(bot.id) && state.bombPeek.position === 0) ||
    Boolean(state.bombPositions?.viewerId === bot.id && state.bombPositions.positions.includes(1));

  const topIsKnownHazard = Boolean((knownTopCard && isHazard(knownTopCard.type)) || peekAtTop);
  const topIsKnownSafe = Boolean(knownTopCard && !isHazard(knownTopCard.type) && !peekAtTop);
  const topIsKnownHighValue = Boolean(
    topIsKnownSafe && knownTopCard && cardKeepScore(knownTopCard, state, bot) >= 58,
  );

  const inspectedHand =
    state.inspectHand?.viewerId === bot.id
      ? { targetId: state.inspectHand.targetId, cards: state.inspectHand.cards }
      : undefined;

  const hasEscapeCard = bot.hand.some(
    (c) =>
      !state.bannedCardTypes?.includes(c.type) &&
      (c.type === 'skip' ||
        c.type === 'superSkip' ||
        c.type === 'lowHandSkip' ||
        c.type === 'attack' ||
        c.type === 'targetedAttack' ||
        c.type === 'reverse' ||
        c.type === 'drawBottom' ||
        c.type === 'duskMoonfall'),
  );

  let bombDanger = 0;
  if (state.deck.length === 0) {
    bombDanger = 0;
  } else if (topIsKnownHazard) {
    bombDanger = botHasBombShield ? 0.35 : 1.0;
  } else if (topIsKnownSafe) {
    bombDanger = 0;
  } else {
    const drawFactor = state.activeEnvironment?.card.type === 'envTripleDraw' ? 2.2 : 1;
    const estBombs = Math.max(1, aliveOpponents.length);
    const rawProb = Math.min(1, (estBombs * drawFactor) / Math.max(1, state.deck.length));
    const shieldScale = botHasBombShield ? 0.35 : defuseCount >= 2 ? 0.65 : defuseCount === 1 ? 0.85 : 1.15;
    bombDanger = Math.min(1, rawProb * shieldScale + (state.turnsRemaining > 1 ? 0.2 : 0));
  }

  return {
    personality: getPersonality(bot.id),
    knownTopCards,
    knownTopCard,
    topIsKnownHazard,
    topIsKnownSafe,
    topIsKnownHighValue,
    inspectedHand,
    botHasBombShield,
    defuseCount,
    hasEscapeCard,
    aliveOpponents,
    nextPlayer: findNextAlivePlayer(state),
    bombDanger,
    playedSoFar: state.turnActionCardsPlayed ?? 0,
    isLateGame: state.deck.length <= 12,
    stealBlocked: state.activeEnvironment?.card.type === 'envFrozenSanctum',
  };
}

function pickStealTarget(
  state: GameState,
  bot: Player,
  board: BoardAnalysis,
  requireCards = true,
): Player | undefined {
  const pool = aliveOpponentsOf(state, bot.id).filter((p) => !requireCards || p.hand.length > 0);
  if (pool.length === 0) return undefined;

  return [...pool].sort((a, b) => {
    const score = (p: Player): number => {
      let s = p.hand.length * 10;
      if (p.towerStash && p.towerStash.length > 0) s -= 25;
      if (board.inspectedHand?.targetId === p.id) {
        if (board.inspectedHand.cards.some((c) => DEFUSE_LIKE_TYPES.has(c.type))) s += 35;
        if (board.inspectedHand.cards.some((c) => c.type === 'nope' || c.type === 'superSkip')) s += 15;
      }
      return s;
    };
    return score(b) - score(a);
  })[0];
}

function pickAttackTarget(state: GameState, bot: Player, board: BoardAnalysis): Player | undefined {
  const pool = aliveOpponentsOf(state, bot.id);
  if (pool.length === 0) return undefined;

  return [...pool].sort((a, b) => {
    const score = (p: Player): number => {
      let s = 50 - p.hand.length * 5;
      if (!hasBombShield(state, p)) s += 30;
      else s -= 40;
      if ((p.frozenTurns ?? 0) > 0) s -= 20;
      if (board.inspectedHand?.targetId === p.id) {
        const hasDef = board.inspectedHand.cards.some((c) => DEFUSE_LIKE_TYPES.has(c.type));
        s += hasDef ? -20 : 35;
      }
      if (board.topIsKnownHazard && !hasBombShield(state, p)) s += 20;
      return s;
    };
    return score(b) - score(a);
  })[0];
}

function pickRescueTarget(state: GameState, bot: Player, board: BoardAnalysis): Player | undefined {
  const pool = aliveOpponentsOf(state, bot.id);
  if (pool.length === 0) return undefined;
  return [...pool].sort((a, b) => {
    const score = (p: Player): number => {
      let s = p.hand.length * 10;
      if (board.inspectedHand?.targetId === p.id) {
        s += board.inspectedHand.cards.some((c) => DEFUSE_LIKE_TYPES.has(c.type)) ? 80 : -60;
      }
      return s;
    };
    return score(b) - score(a);
  })[0];
}

function pickLuckyDefuseTarget(state: GameState, bot: Player): Player | undefined {
  const pool = aliveOpponentsOf(state, bot.id);
  if (pool.length === 0) return undefined;
  return [...pool].sort((a, b) => a.hand.length - b.hand.length)[0];
}

function pickTripleNamedType(state: GameState, bot: Player, target: Player | undefined, board: BoardAnalysis): CardType {
  if (target && board.inspectedHand?.targetId === target.id) {
    const bestKnown = [...board.inspectedHand.cards]
      .filter((c) => !AVOID_RANDOM_BAN_AND_NAME.has(c.type) && !state.bannedCardTypes?.includes(c.type))
      .sort((a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot))[0];
    if (bestKnown) return bestKnown.type;
  }
  const preferred: CardType[] =
    board.defuseCount === 0
      ? ['defuse', 'zombieKitten', 'superSkip', 'nope', 'attack', 'skip', 'favor']
      : ['nope', 'superSkip', 'defuse', 'attack', 'targetedAttack', 'skip', 'favor'];
  for (const t of preferred) {
    if (!state.bannedCardTypes?.includes(t) && CARD_CATALOG.some((e) => e.type === t)) {
      return t;
    }
  }
  return 'defuse';
}

function pickFiveNamedType(state: GameState, bot: Player): CardType | null {
  const eligible = state.discard.filter(
    (c) => !isBomb(c.type) && !state.bannedCardTypes?.includes(c.type),
  );
  if (eligible.length === 0) return null;
  const best = [...eligible].sort((a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot))[0];
  return best?.type ?? null;
}

function pickBanType(state: GameState, bot: Player): CardType | undefined {
  const held = new Set(bot.hand.map((c) => c.type));
  const preferred: CardType[] = [
    'skip',
    'attack',
    'nope',
    'targetedAttack',
    'superSkip',
    'favor',
    'shuffle',
    'future',
  ];
  const notHeld = preferred.find((t) => !held.has(t) && !state.bannedCardTypes?.includes(t));
  if (notHeld) return notHeld;
  return (
    preferred.find((t) => !state.bannedCardTypes?.includes(t)) ??
    ALL_CARD_TYPES.find((t) => !isBomb(t) && !DEFUSE_LIKE_TYPES.has(t) && !state.bannedCardTypes?.includes(t))
  );
}

function findTaxCard(
  state: GameState,
  bot: Player,
  playedIds: readonly number[],
): Card | undefined {
  if (state.activeEnvironment?.card.type !== 'envDiscardTax') return undefined;
  if (playedIds.length === 1) {
    const first = bot.hand.find((c) => c.id === playedIds[0]);
    if (first && TAX_EXEMPT_CARD_TYPES.has(first.type)) return undefined;
  }
  return lowestValueCards(bot.hand, new Set(playedIds), state)[0];
}

function pickDivineMode(state: GameState, board: BoardAnalysis): DivinePowerMode {
  if (board.topIsKnownHazard || board.bombDanger >= 0.45) return 'attack3';
  if (state.turnsRemaining >= 2) return 'skip2';
  return 'future4';
}

function buildPlayAction(
  state: GameState,
  bot: Player,
  board: BoardAnalysis,
  cards: readonly Card[],
  explicitTarget?: Player,
  explicitTarget2?: Player,
): Action | null {
  const cardIds = cards.map((c) => c.id);
  const taxCard = findTaxCard(state, bot, cardIds);
  const needsTax =
    state.activeEnvironment?.card.type === 'envDiscardTax' &&
    !(cards.length === 1 && TAX_EXEMPT_CARD_TYPES.has(cards[0].type));
  if (needsTax && !taxCard) return null;

  const extra: Partial<Extract<Action, { type: 'play' }>> = {
    ...(explicitTarget ? { targetId: explicitTarget.id } : {}),
    ...(explicitTarget2 ? { targetId2: explicitTarget2.id } : {}),
    ...(taxCard ? { taxDiscardCardId: taxCard.id } : {}),
  };

  if (cards.length === 1) {
    const rawType = cards[0].type;
    const effectiveType =
      rawType === 'clone'
        ? state.discard[state.discard.length - 1]?.type ?? 'clone'
        : rawType;

    if (effectiveType === 'divinePower') {
      extra.divineMode = pickDivineMode(state, board);
    } else if (effectiveType === 'noDefuseAttack') {
      extra.drawCount = state.deck.length <= 8 ? 1 : state.deck.length <= 16 ? 2 : 3;
    } else if (effectiveType === 'greedyTrade') {
      const excluded = new Set(cardIds);
      if (taxCard) excluded.add(taxCard.id);
      const tradeCard = lowestValueCards(bot.hand, excluded, state)[0];
      if (!tradeCard) return null;
      extra.tradeCardId = tradeCard.id;
    } else if (effectiveType === 'graveRobber' && state.discard.length === 0) {
      return null;
    } else if (effectiveType === 'gambleMagicDice') {
      extra.gambleBet = deterministicRoll(state, bot.id) >= 0.5 ? 'high' : 'low';
    } else if (effectiveType === 'ritualForbiddenSeal') {
      const picked = pickBanType(state, bot);
      if (!picked) return null;
      extra.namedType = picked;
    }
  } else if (cards.length === 3) {
    extra.namedType = pickTripleNamedType(state, bot, explicitTarget, board);
  } else if (cards.length === 5) {
    const fiveNamed = pickFiveNamedType(state, bot);
    if (!fiveNamed) return null;
    extra.namedType = fiveNamed;
  }

  return { type: 'play', cardIds, ...extra };
}

function getEffectiveDiscardPreview(state: GameState, card: Card): CardType {
  if (card.type !== 'clone') return card.type;
  const top = state.discard[state.discard.length - 1];
  if (!top || UNCLONABLE_CARD_TYPES.has(top.type) || state.bannedCardTypes?.includes(top.type)) {
    return 'clone';
  }
  return top.type;
}

function scoreSinglePlay(
  state: GameState,
  bot: Player,
  board: BoardAnalysis,
  kind: CardType,
  target?: Player,
): number {
  const canEndTurnSafe = board.topIsKnownHazard || board.bombDanger >= 0.38 || state.turnsRemaining > 1;
  const holdsDusk = bot.hand.some(
    (c) => DUSK_CARD_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type),
  );
  const setupBonus = board.playedSoFar === 0 && holdsDusk ? 10 : 0;
  const aggBias = board.personality === 'aggressive' ? 4 : board.personality === 'cautious' ? -2 : 0;
  const cautBias = board.personality === 'cautious' ? 4 : 0;

  if (DAWN_CARD_TYPES.has(kind)) {
    if (board.playedSoFar > 0) return -999;
    switch (kind) {
      case 'dawnMorning':
        return state.deck.length > 0 ? 52 + setupBonus : -20;
      case 'dawnSolarPower':
        if (bot.hand.length <= 6) return 66 + setupBonus;
        if (bot.hand.length <= 8) return 40 + setupBonus;
        return -15;
      case 'dawnClarity':
        return board.aliveOpponents.some((o) => o.hand.length > 0) ? 46 + setupBonus : -20;
      case 'dawnSunbathe': {
        const bestDiscard = state.discard
          .filter((c) => !isBomb(c.type) && !state.bannedCardTypes?.includes(c.type))
          .reduce((best, c) => Math.max(best, cardKeepScore(c, state, bot)), -10);
        return bestDiscard >= 54 ? 50 + setupBonus : bestDiscard > 0 ? 28 : -30;
      }
      case 'dawnSolarShield':
        if (bot.solarShieldActive) return -50;
        return (board.bombDanger >= 0.3 || state.turnsRemaining > 1 ? 62 : 38) + cautBias + setupBonus;
      case 'dawnShiningLight':
        return 42 + setupBonus;
      case 'dawnScorchedEarth': {
        const badEnv =
          state.activeEnvironment?.card.type === 'envDiscardTax' ||
          state.activeEnvironment?.card.type === 'envSilentValley' ||
          state.activeEnvironment?.card.type === 'envTripleDraw';
        const hasGoodDiscardEnv = state.discard.some(
          (c) => ENVIRONMENT_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type),
        );
        return badEnv || hasGoodDiscardEnv ? 40 + setupBonus : -12;
      }
    }
  }

  if (DUSK_CARD_TYPES.has(kind)) {
    if (board.playedSoFar < 1) return -999;
    switch (kind) {
      case 'duskMoonfall':
        return board.topIsKnownHazard ? 115 + aggBias : state.turnsRemaining > 1 ? 82 : 50 + aggBias;
      case 'duskWaterMoon':
        return board.aliveOpponents.some((o) => o.hand.length > 0) ? 54 + aggBias : -20;
      case 'duskMoonlightGuide':
        return target && target.hand.length >= 2 ? 52 + aggBias : 15;
      case 'duskHazyMoon':
        return state.deck.length >= 5 ? 38 : 10;
      case 'duskEclipseBlind':
        return board.aliveOpponents.some((o) => !o.blind) ? 42 + aggBias : -10;
      case 'duskBloodMoon':
        return bot.hand.length >= 4 && board.aliveOpponents.some((o) => o.hand.length > 0) ? 34 : -25;
      case 'duskLunarRecall':
        return state.discard.some((c) => DUSK_CARD_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type))
          ? 46
          : -30;
    }
  }

  if (ENVIRONMENT_TYPES.has(kind)) {
    if (state.activeEnvironment?.card.type === kind) return -999;
    switch (kind) {
      case 'envHandLimit':
        return board.aliveOpponents.some((o) => o.hand.length > 5) && bot.hand.length <= 5 ? 42 : -15;
      case 'envFrozenSanctum':
        return bot.hand.length >= 5 || board.defuseCount > 0 ? 34 + cautBias : -10;
      case 'envOpenTop':
      case 'envBottomDraw':
        return state.activeEnvironment ? 14 : 28;
      case 'envShuffleOnDraw':
      case 'envEndlessDungeon':
        return state.activeEnvironment ? 10 : 22;
      case 'envTripleDraw':
        return board.botHasBombShield || board.hasEscapeCard ? 26 + aggBias : -25;
      case 'envSilentValley':
      case 'envDiscardTax':
        return !state.activeEnvironment && bot.hand.length >= 5 ? 20 : -20;
    }
  }

  if (RITUAL_CARD_TYPES.has(kind)) {
    const nonRitualNonBomb = bot.hand.filter((c) => !RITUAL_CARD_TYPES.has(c.type) && !isBomb(c.type));
    if (kind === 'ritualSecretArt' && nonRitualNonBomb.length < 1) return -999;
    const sacrificeTax =
      board.defuseCount > 0 && nonRitualNonBomb.length > 2 ? -45 : nonRitualNonBomb.length * -6;
    if (board.defuseCount > 0 && nonRitualNonBomb.length > 2 && !board.topIsKnownHazard) {
      return -40;
    }
    switch (kind) {
      case 'ritualSecretArt':
        return (target && target.hand.length >= 2 ? 58 : 22) + (nonRitualNonBomb.length <= 2 ? 12 : -25);
      case 'ritualSupremeOrder':
        return (board.topIsKnownHazard || board.bombDanger > 0.4 ? 72 : 42) + cautBias;
      case 'ritualTribute':
        return board.aliveOpponents.some((o) => o.hand.length > 0) ? 54 + sacrificeTax : -30;
      case 'ritualDecay':
        return board.topIsKnownHazard ? 90 : 40 + sacrificeTax;
      case 'ritualEqualizeCurse':
        return board.aliveOpponents.some((o) => o.hand.length >= bot.hand.length + 2) ? 45 : -25;
      case 'ritualForbiddenSeal':
        return 38 + sacrificeTax;
      case 'ritualSoulLink':
        return board.aliveOpponents.length >= 2 ? 38 + sacrificeTax : -15;
      case 'ritualSoulPurge':
      case 'ritualUndeadShield':
      case 'ritualUltimate':
        return 42 + sacrificeTax;
      case 'ritualAscension':
        return 10;
    }
  }

  switch (kind) {
    // Escapes & Attacks
    case 'superSkip':
    case 'lowHandSkip':
      if (state.turnsRemaining >= 2) return 112 + cautBias;
      return board.topIsKnownHazard ? 98 : board.bombDanger >= 0.45 ? 58 + cautBias : 6;
    case 'skip':
      if (board.topIsKnownHazard) return 102 + cautBias;
      if (state.turnsRemaining > 1) return 76;
      return board.bombDanger >= 0.4 ? 52 + cautBias : 5;
    case 'reverse':
      if (board.topIsKnownHazard && state.turnsRemaining === 1) return 108 + aggBias;
      if (state.turnsRemaining === 1 && board.bombDanger >= 0.4) return 54 + cautBias;
      return 6;
    case 'attack':
    case 'targetedAttack':
    case 'randomAttack':
    case 'attackDead': {
      const targetProtected = target && hasBombShield(state, target);
      if (board.topIsKnownHazard) return (targetProtected ? 78 : 122) + aggBias;
      if (state.turnsRemaining > 1) return 96 + aggBias;
      return (board.bombDanger >= 0.35 ? 60 : 32) + aggBias;
    }
    case 'personalAttack':
      return board.topIsKnownSafe && !board.bombDanger ? 26 : -40;
    case 'divinePower': {
      const mode = pickDivineMode(state, board);
      if (mode === 'attack3') return 114 + aggBias;
      if (mode === 'skip2') return 94 + cautBias;
      return board.knownTopCard ? 28 : 48 + setupBonus;
    }
    case 'drawBottom':
      return board.topIsKnownHazard ? 96 : board.bombDanger >= 0.4 ? 52 : 8;
    case 'swapTopBottom':
      return board.topIsKnownHazard ? 88 : board.bombDanger >= 0.45 ? 48 : 8;
    case 'digDeeper':
      return board.topIsKnownHazard ? 84 : canEndTurnSafe ? 46 : 10;
    case 'bury':
      return board.topIsKnownHazard ? 82 : board.bombDanger >= 0.45 ? 42 : 10;
    case 'shuffle':
      if (board.topIsKnownSafe) return -45;
      return board.topIsKnownHazard ? 74 : board.bombDanger >= 0.4 ? 36 : 4;

    // Deck / Hand Info
    case 'future':
    case 'seeFuture5':
    case 'lowHandFuture':
    case 'noDefuseFuture':
      if (board.knownTopCard) return -25;
      return 48 + setupBonus + (board.isLateGame ? 12 : 0);
    case 'alterFuture':
    case 'alterFuture5':
    case 'shareFuture':
      if (board.topIsKnownHazard) return 86;
      return (board.knownTopCard ? 22 : 52) + setupBonus;
    case 'inspectHand':
      return target && board.inspectedHand?.targetId !== target.id ? 38 + setupBonus : -10;

    // Card Advantage & Stealing
    case 'towerOfPower':
      return 62 + setupBonus;
    case 'drawToFive':
      if (bot.hand.length <= 3) return 60 + setupBonus;
      if (bot.hand.length === 4) return 34 + setupBonus;
      return -20;
    case 'drawThreePutOneBottom':
      return state.deck.length >= 4 ? 48 + setupBonus : 12;
    case 'lowHandAttack': {
      const maxOpp = Math.max(0, ...board.aliveOpponents.map((o) => o.hand.length));
      return maxOpp > bot.hand.length + 1 ? 62 + setupBonus : -10;
    }
    case 'noDefuseAttack':
      return state.deck.length >= 10 && board.bombDanger < 0.3 ? 34 : -25;
    case 'favor':
    case 'randomSteal':
    case 'guardedSteal':
    case 'noDefuseSteal':
      return target && target.hand.length > 0 ? 44 + setupBonus + aggBias : -25;
    case 'greedyTrade':
      return target && target.hand.length >= 2 && bot.hand.length >= 3 ? 38 + setupBonus : -20;
    case 'discardTwoRandom':
    case 'halveRandomHand':
    case 'freeze':
    case 'curseCatButt':
    case 'mark':
    case 'illTakeThat':
      return target ? 42 + aggBias + setupBonus : -20;
    case 'birthdayGift':
      return board.aliveOpponents.some((o) => o.hand.length > 0) ? 40 + setupBonus : -15;
    case 'rpsAllIn':
      return target && board.defuseCount === 0 && target.hand.length >= bot.hand.length + 2
        ? 38 + aggBias
        : -40;
    case 'heavenlyInferno':
      return state.deck.length >= 10 && board.defuseCount > 0 ? 34 + aggBias : -15;
    case 'catomicBomb':
      return board.hasEscapeCard || board.botHasBombShield ? 42 + aggBias : -35;
    case 'buryAllDefuses':
      return board.defuseCount === 0 && board.aliveOpponents.some((o) => o.hand.length >= 4) ? 48 : -40;
    case 'mulliganSelf':
      return board.defuseCount === 0 && bot.hand.length <= 4 ? 36 : -30;
    case 'mulliganAll':
      return board.defuseCount === 0 && board.aliveOpponents.some((o) => o.hand.length >= bot.hand.length + 2)
        ? 34
        : -25;
    case 'gambleBronzeAllIn':
    case 'gambleSilverAllIn':
      return board.defuseCount === 0 && bot.hand.length <= 4 ? 32 + aggBias : -35;
    case 'gambleMagicDice':
    case 'gambleDiceDuel':
      return 34 + aggBias;
    case 'garbageCollection':
      return board.aliveOpponents.length >= 2 ? 28 : 12;
    case 'potluck':
      return board.topIsKnownHazard ? 52 : 24;
    case 'countdown':
      return 36 + aggBias;
    case 'graveRobber':
      return state.discard.length > 0 ? 30 + setupBonus : -30;
    case 'massRevive':
    case 'feedTheDead':
      return 12;
    default:
      return 24;
  }
}

function pickActionTarget(
  state: GameState,
  bot: Player,
  board: BoardAnalysis,
  kind: CardType,
): { target?: Player; target2?: Player; ok: boolean } {
  const dead = state.players.filter((p) => !p.alive);

  if (kind === 'ritualSoulLink' || kind === 'gambleDiceDuel') {
    const sorted = [...board.aliveOpponents].sort((a, b) => b.hand.length - a.hand.length);
    if (kind === 'ritualSoulLink') {
      if (sorted.length >= 2) return { target: sorted[0], target2: sorted[1], ok: true };
      if (sorted.length === 1 && (board.defuseCount > 0 || board.botHasBombShield)) {
        return { target: bot, target2: sorted[0], ok: true };
      }
      return { ok: false };
    }
    if (sorted.length >= 2) return { target: sorted[0], target2: sorted[1], ok: true };
    if (sorted.length === 1) return { target: bot, target2: sorted[0], ok: true };
    return { ok: false };
  }

  if (kind === 'feedTheDead' || kind === 'ritualUndeadShield') {
    const deadTarget = dead[0];
    return deadTarget ? { target: deadTarget, ok: true } : { ok: false };
  }

  if (kind === 'targetedAttack' || kind === 'gambleMagicDice' || kind === 'ritualDecay' || kind === 'freeze') {
    const t = pickAttackTarget(state, bot, board);
    return t ? { target: t, ok: true } : { ok: false };
  }

  if (kind === 'illTakeThat') {
    const t = board.aliveOpponents.find((o) => !o.illTakeThatBy && o.hand.length > 0) ??
      board.aliveOpponents.find((o) => !o.illTakeThatBy);
    return t ? { target: t, ok: true } : { ok: false };
  }

  if (
    kind === 'favor' ||
    kind === 'curseCatButt' ||
    kind === 'mark' ||
    kind === 'discardTwoRandom' ||
    kind === 'greedyTrade' ||
    kind === 'randomSteal' ||
    kind === 'inspectHand' ||
    kind === 'guardedSteal' ||
    kind === 'noDefuseSteal' ||
    kind === 'rpsAllIn' ||
    kind === 'ritualSecretArt' ||
    kind === 'duskMoonlightGuide'
  ) {
    const requireCards =
      kind === 'favor' ||
      kind === 'greedyTrade' ||
      kind === 'randomSteal' ||
      kind === 'guardedSteal' ||
      kind === 'noDefuseSteal' ||
      kind === 'duskMoonlightGuide' ||
      kind === 'ritualSecretArt';
    const t = pickStealTarget(state, bot, board, requireCards) ?? board.aliveOpponents[0];
    return t ? { target: t, ok: true } : { ok: false };
  }

  return { ok: true };
}

function pickBestPlayAction(state: GameState, bot: Player): Action {
  const drawFallback: Action = { type: 'draw' };
  if (
    state.activeEnvironment?.card.type === 'envEndlessDungeon' &&
    state.dungeonRoll?.playerId === bot.id &&
    state.dungeonRoll.locked
  ) {
    return drawFallback;
  }

  if (bot.blind) {
    if (state.deck.length > 0) return drawFallback;
    if (bot.hand[0]) {
      const blindPlay: Action = { type: 'play', cardIds: [bot.hand[0].id] };
      if (applyAction(state, bot.id, blindPlay).ok) return blindPlay;
    }
    return drawFallback;
  }

  const board = analyzeBoard(state, bot);
  const canPlayMoreAction =
    state.activeEnvironment?.card.type !== 'envSilentValley' || board.playedSoFar < 1;

  let drawScore: number;
  if (state.deck.length === 0) {
    drawScore = -999;
  } else if (board.topIsKnownHazard) {
    drawScore = board.botHasBombShield ? -20 : -120;
  } else if (board.topIsKnownHighValue) {
    drawScore = 56;
  } else if (board.topIsKnownSafe) {
    drawScore = 26;
  } else {
    drawScore = 22 - board.bombDanger * 90 - (state.turnsRemaining > 1 ? 45 : 0) + board.playedSoFar * 14;
  }

  const scored: Array<{ action: Action; score: number }> = [];
  const consider = (action: Action | null, score: number) => {
    if (!action) return;
    if (applyAction(state, bot.id, action).ok) {
      scored.push({ action, score });
    }
  };

  // 1. Evaluate unique playable single card types
  const seenTypes = new Set<CardType>();
  for (const card of bot.hand) {
    if (state.bannedCardTypes?.includes(card.type)) continue;
    const isEnv = ENVIRONMENT_TYPES.has(card.type);
    if (!canPlayMoreAction && !isEnv) continue;
    if (seenTypes.has(card.type)) continue;
    seenTypes.add(card.type);

    const effectiveKind = getEffectiveDiscardPreview(state, card);
    if (board.stealBlocked && STEAL_ACTION_TYPES.has(effectiveKind)) continue;

    const { target, target2, ok } = pickActionTarget(state, bot, board, effectiveKind);
    if (!ok) continue;

    const action = buildPlayAction(state, bot, board, [card], target, target2);
    const score = scoreSinglePlay(state, bot, board, effectiveKind, target);
    consider(action, score);
  }

  // 2. Evaluate combos (Pair / Triple / Five) when action cap allows
  if (canPlayMoreAction && !board.stealBlocked) {
    const stealTarget = pickStealTarget(state, bot, board, true);
    const byType = new Map<CardType, Card[]>();
    for (const c of bot.hand) {
      if (
        c.type === 'exploding' ||
        c.type === 'defuse' ||
        c.type === 'zombieKitten' ||
        c.type === 'nope' ||
        c.type === 'superSkip' ||
        c.type === 'streaking' ||
        state.bannedCardTypes?.includes(c.type)
      ) {
        continue;
      }
      const list = byType.get(c.type) ?? [];
      list.push(c);
      byType.set(c.type, list);
    }

    if (stealTarget) {
      for (const [, list] of byType) {
        if (list.length >= 3 && list.every((c) => cardKeepScore(c, state, bot) <= 60)) {
          consider(buildPlayAction(state, bot, board, list.slice(0, 3), stealTarget), 56);
        }
        if (list.length >= 2 && cardKeepScore(list[0], state, bot) <= 46) {
          consider(buildPlayAction(state, bot, board, list.slice(0, 2), stealTarget), 36);
        }
      }
    }

    // Five different low-value cards to recover a top discard card
    if (pickFiveNamedType(state, bot) && state.discard.some((c) => cardKeepScore(c, state, bot) >= 70 && !isBomb(c.type))) {
      const distinctLow: Card[] = [];
      const seenDistinct = new Set<CardType>();
      for (const c of lowestValueCards(bot.hand, undefined, state)) {
        if (seenDistinct.has(c.type) || cardKeepScore(c, state, bot) > 46) continue;
        seenDistinct.add(c.type);
        distinctLow.push(c);
        if (distinctLow.length === 5) break;
      }
      if (distinctLow.length === 5) {
        consider(buildPlayAction(state, bot, board, distinctLow), 52);
      }
    }
  }

  if (scored.length === 0 && state.deck.length === 0 && canPlayMoreAction && !board.stealBlocked) {
    const stealTarget = pickStealTarget(state, bot, board, true);
    if (stealTarget) {
      const fallbackGroups = new Map<CardType, Card[]>();
      for (const c of bot.hand) {
        if (c.type === 'exploding' || state.bannedCardTypes?.includes(c.type)) continue;
        const arr = fallbackGroups.get(c.type) ?? [];
        arr.push(c);
        fallbackGroups.set(c.type, arr);
      }
      for (const [, list] of fallbackGroups) {
        if (list.length >= 2) {
          consider(buildPlayAction(state, bot, board, list.slice(0, 2), stealTarget), 1);
        }
      }
    }
  }

  if (scored.length === 0) {
    return drawFallback;
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (best.score > drawScore || state.deck.length === 0) {
    return best.action;
  }
  return drawFallback;
}

function isHighImpactAction(action: GameState['phase'] & { kind: 'nope' } extends never ? never : NonNullable<Extract<GameState['phase'], { kind: 'nope' }>['action']>): boolean {
  if (
    action.kind === 'attack' ||
    action.kind === 'targetedAttack' ||
    action.kind === 'duskMoonfall' ||
    action.kind === 'randomAttack' ||
    action.kind === 'catomicBomb' ||
    action.kind === 'dawnSolarPower' ||
    action.kind === 'dawnSolarShield' ||
    action.kind === 'triple' ||
    action.kind === 'five' ||
    action.kind === 'divinePower' ||
    action.kind === 'skip' ||
    action.kind === 'superSkip' ||
    action.kind === 'lowHandSkip'
  ) {
    return true;
  }
  return RITUAL_CARD_TYPES.has(action.kind as CardType);
}

function buildBotNopeAction(state: GameState, bot: Player, card: Card): Action | null {
  if (card.type !== 'counterNope') {
    return { type: 'nope', cardId: card.id };
  }
  const fodder = bot.hand
    .filter(
      (c) =>
        c.id !== card.id &&
        c.type !== 'exploding' &&
        c.type !== 'imploding' &&
        c.type !== 'megaBomb',
    )
    .sort((a, b) => cardKeepScore(a, state, bot) - cardKeepScore(b, state, bot));
  if (fodder.length === 0) return null;
  const pick = fodder[0];
  if (
    DEFUSE_LIKE_TYPES.has(pick.type) &&
    bot.hand.filter((c) => DEFUSE_LIKE_TYPES.has(c.type)).length <= 1
  ) {
    return null;
  }
  return { type: 'nope', cardId: card.id, discardCardId: pick.id };
}

function decideNopePhaseAction(
  state: GameState,
  botIds: ReadonlySet<string>,
): { actorId: string; action: Action } | null {
  if (state.phase.kind !== 'nope') return null;
  if (state.activeEnvironment?.card.type === 'envSilentValley') return null;

  const { action, nopes } = state.phase;
  const currentlyCancelled = nopes % 2 === 1;

  // If our own high-value play was just Noped, only the original bot actor considers counter-Noping ("Yup!")
  if (currentlyCancelled) {
    const actor = state.players.find((p) => p.id === action.actorId);
    if (!actor || !botIds.has(actor.id) || actor.blind || (!actor.alive && !state.zombieEnabled)) {
      return null;
    }
    const board = analyzeBoard(state, actor);
    const worthFighting = isHighImpactAction(action) || board.topIsKnownHazard || state.turnsRemaining > 1;
    if (!worthFighting) return null;

    const yupPriority: CardType[] = ['counterNope', 'nope', 'noDefuseNope', 'lowHandNope'];
    for (const nt of yupPriority) {
      const card = actor.hand.find((c) => c.type === nt);
      const candidate = card ? buildBotNopeAction(state, actor, card) : null;
      if (candidate && applyAction(state, actor.id, candidate).ok) {
        return { actorId: actor.id, action: candidate };
      }
    }
    return null;
  }

  // Action is currently LIVE -> opponents evaluate reflecting or Noping it
  const nextAlive = findNextAlivePlayer(state);
  const candidates = state.players.filter(
    (p) =>
      botIds.has(p.id) &&
      p.id !== action.actorId &&
      !p.blind &&
      (p.alive || state.zombieEnabled),
  );

  for (const bot of candidates) {
    const isTargeted = action.targetId === bot.id || action.targetId2 === bot.id;
    const isHarmfulTargeted = isTargeted && HARMFUL_TARGETED_KINDS.has(action.kind);

    if (action.targetId === bot.id) {
      const reflectCard = bot.hand.find((c) => c.type === 'reflect');
      if (reflectCard && applyAction(state, bot.id, { type: 'nope', cardId: reflectCard.id }).ok) {
        return { actorId: bot.id, action: { type: 'nope', cardId: reflectCard.id } };
      }
    }

    const isNextVictimAttack =
      nextAlive?.id === bot.id &&
      (action.kind === 'attack' ||
        action.kind === 'randomAttack' ||
        action.kind === 'catomicBomb' ||
        (action.kind === 'divinePower' && action.divineMode === 'attack3'));

    const isGlobalThreat =
      action.kind === 'duskMoonfall' ||
      action.kind === 'duskWaterMoon' ||
      action.kind === 'duskBloodMoon' ||
      action.kind === 'dawnSolarPower' ||
      action.kind === 'dawnClarity' ||
      action.kind === 'ritualTribute' ||
      action.kind === 'ritualForbiddenSeal' ||
      action.kind === 'heavenlyInferno' ||
      (action.kind === 'ritualEqualizeCurse' && bot.hand.length > 3) ||
      ((action.kind === 'buryAllDefuses' || action.kind === 'mulliganAll') &&
        bot.hand.some((c) => DEFUSE_LIKE_TYPES.has(c.type)));

    const mustReact =
      isHarmfulTargeted ||
      isNextVictimAttack ||
      (isGlobalThreat && deterministicRoll(state, `nope:${bot.id}`) < 0.72);

    if (!mustReact) continue;

    const nopeTypes: CardType[] =
      isHarmfulTargeted || isNextVictimAttack
        ? ['nope', 'noDefuseNope', 'counterNope', 'lowHandNope']
        : ['nope', 'noDefuseNope', 'counterNope'];
    for (const nt of nopeTypes) {
      const card = bot.hand.find((c) => c.type === nt);
      const candidate = card ? buildBotNopeAction(state, bot, card) : null;
      if (candidate && applyAction(state, bot.id, candidate).ok) {
        return { actorId: bot.id, action: candidate };
      }
    }
  }
  return null;
}

function decideReactivePlayCards(
  state: GameState,
  botIds: ReadonlySet<string>,
): { actorId: string; action: Action } | null {
  if (state.phase.kind !== 'play') return null;

  // Counter-steal immediately if a bot was just stolen from
  if (state.recentSteal && !state.recentSteal.countered && botIds.has(state.recentSteal.victimId)) {
    const victimBot = state.players.find(
      (p) => p.id === state.recentSteal!.victimId && p.alive && !p.blind,
    );
    const csCard = victimBot?.hand.find((c) => c.type === 'counterSteal');
    if (
      victimBot &&
      csCard &&
      applyAction(state, victimBot.id, { type: 'counterSteal', cardId: csCard.id }).ok
    ) {
      return { actorId: victimBot.id, action: { type: 'counterSteal', cardId: csCard.id } };
    }
  }

  // Loot fresh corpse before someone else does
  if (state.recentCorpse && state.recentCorpse.cards.length > 0) {
    for (const p of state.players) {
      if (!p.alive || p.blind || !botIds.has(p.id) || state.recentCorpse.lootedBy.includes(p.id)) {
        continue;
      }
      const lootCard = p.hand.find((c) => c.type === 'lootCorpse');
      if (lootCard && applyAction(state, p.id, { type: 'lootCorpse', cardId: lootCard.id }).ok) {
        return { actorId: p.id, action: { type: 'lootCorpse', cardId: lootCard.id } };
      }
    }
  }

  return null;
}

function chooseBombInsertPosition(state: GameState, bot: Player, endsTurn: boolean): number {
  const deckLen = state.deck.length;
  if (deckLen === 0) return 0;

  const board = analyzeBoard(state, bot);
  const bottomDraw = state.activeEnvironment?.card.type === 'envBottomDraw';

  // If bot still has more turns to survive on its own and lacks an escape, hide bomb away from its own draw
  if (!endsTurn || state.turnsRemaining > 1) {
    if (!board.hasEscapeCard) {
      return bottomDraw ? Math.max(0, deckLen - state.turnsRemaining) : Math.min(deckLen, state.turnsRemaining);
    }
  }

  // Otherwise trap the next player at the active draw end!
  const nextShielded = Boolean(board.nextPlayer && hasBombShield(state, board.nextPlayer));
  if (bottomDraw) {
    return nextShielded ? Math.max(0, deckLen - 1) : deckLen;
  }
  return nextShielded ? Math.min(deckLen, 1) : 0;
}

export function decideBotAction(
  state: GameState,
  botIds: ReadonlySet<string>,
  options?: { allowNope?: boolean },
): { actorId: string; action: Action } | null {
  const { phase } = state;

  switch (phase.kind) {
    case 'over':
      return null;

    case 'play': {
      const reactive = decideReactivePlayCards(state, botIds);
      if (reactive) return reactive;

      const current = state.players[state.turnIndex];
      if (!current || !current.alive || !botIds.has(current.id)) return null;
      return {
        actorId: current.id,
        action: pickBestPlayAction(state, current),
      };
    }

    case 'nope':
      if (!options?.allowNope) return null;
      return decideNopePhaseAction(state, botIds);

    case 'defuse': {
      if (!botIds.has(phase.playerId)) {
        // Opportunistic LowHand Nope++ to cancel opponent Defuse, or Clairvoyance to peek bomb location
        for (const p of state.players) {
          if (!botIds.has(p.id) || p.id === phase.playerId || p.blind) continue;
          if (p.alive) {
            const nopePP = p.hand.find((c) => c.type === 'lowHandNope');
            if (nopePP && applyAction(state, p.id, { type: 'nope', cardId: nopePP.id }).ok) {
              return { actorId: p.id, action: { type: 'nope', cardId: nopePP.id } };
            }
          }
          if ((p.alive || state.zombieEnabled) && !phase.watchers?.includes(p.id)) {
            const cv = p.hand.find((c) => c.type === 'clairvoyance');
            if (cv && applyAction(state, p.id, { type: 'clairvoyance', cardId: cv.id }).ok) {
              return { actorId: p.id, action: { type: 'clairvoyance', cardId: cv.id } };
            }
          }
        }
        return null;
      }

      const bot = state.players.find((p) => p.id === phase.playerId);
      if (!bot) return null;
      const pos = chooseBombInsertPosition(state, bot, phase.endsTurn);
      const deadOpp = state.players.find((p) => !p.alive && p.id !== bot.id);
      const luckyTarget = pickLuckyDefuseTarget(state, bot);
      const sacrificeIds =
        phase.defuseVariant === 'sacrificeDefuse'
          ? lowestValueCards(bot.hand, undefined, state)
              .slice(0, Math.min(2, bot.hand.length))
              .map((c) => c.id)
          : undefined;
      return {
        actorId: bot.id,
        action: {
          type: 'placeExploding',
          position: pos,
          ...(phase.mustRevive && deadOpp ? { revivePlayerId: deadOpp.id } : {}),
          ...(phase.defuseVariant === 'luckyDefuse' && luckyTarget
            ? { luckyTargetId: luckyTarget.id }
            : {}),
          ...(sacrificeIds ? { sacrificeCardIds: sacrificeIds } : {}),
        },
      };
    }

    case 'placeImploding': {
      if (!botIds.has(phase.playerId)) {
        for (const p of state.players) {
          if (!botIds.has(p.id) || p.id === phase.playerId || p.blind || phase.watchers?.includes(p.id)) {
            continue;
          }
          if (p.alive || state.zombieEnabled) {
            const cv = p.hand.find((c) => c.type === 'clairvoyance');
            if (cv && applyAction(state, p.id, { type: 'clairvoyance', cardId: cv.id }).ok) {
              return { actorId: p.id, action: { type: 'clairvoyance', cardId: cv.id } };
            }
          }
        }
        return null;
      }
      const bot = state.players.find((p) => p.id === phase.playerId);
      const pos = bot ? chooseBombInsertPosition(state, bot, phase.endsTurn !== false) : 0;
      return {
        actorId: phase.playerId,
        action: { type: 'placeImploding', position: pos },
      };
    }

    case 'favor': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      const card = victim ? lowestValueCards(victim.hand, undefined, state)[0] ?? victim.hand[0] : undefined;
      if (!card) return null;
      return { actorId: phase.victimId, action: { type: 'giveFavor', cardId: card.id } };
    }

    case 'garbage': {
      const botId = phase.pendingPlayerIds.find((id) => {
        if (!botIds.has(id)) return false;
        const p = state.players.find((pl) => pl.id === id);
        return Boolean(p && p.hand.length > 0);
      });
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId)!;
      const card = lowestValueCards(p.hand, undefined, state)[0] ?? p.hand[0];
      return { actorId: botId, action: { type: 'submitGarbage', cardId: card.id } };
    }

    case 'potluck': {
      const currentId = phase.pendingPlayerIds[0];
      if (!currentId || !botIds.has(currentId)) return null;
      const p = state.players.find((pl) => pl.id === currentId);
      const card = p ? lowestValueCards(p.hand, undefined, state)[0] ?? p.hand[0] : undefined;
      if (!card) return null;
      return { actorId: currentId, action: { type: 'submitPotluck', cardId: card.id } };
    }

    case 'feedDead': {
      const botId = phase.pendingPlayerIds.find((id) => {
        if (!botIds.has(id)) return false;
        const p = state.players.find((pl) => pl.id === id);
        return Boolean(p && p.alive && p.hand.length > 0);
      });
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId)!;
      const card = lowestValueCards(p.hand, undefined, state)[0] ?? p.hand[0];
      return { actorId: botId, action: { type: 'submitFeedDead', cardId: card.id } };
    }

    case 'bury': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      const bottomDraw = state.activeEnvironment?.card.type === 'envBottomDraw';
      const deckLen = state.deck.length;
      let pos: number;
      if (isHazard(phase.card.type)) {
        pos = bot ? chooseBombInsertPosition(state, bot, true) : 0;
      } else if (cardKeepScore(phase.card, state, bot) >= 54) {
        pos = bottomDraw ? 0 : deckLen;
      } else {
        pos = bottomDraw ? deckLen : 0;
      }
      return { actorId: phase.playerId, action: { type: 'placeBury', position: pos } };
    }

    case 'digDeeper': {
      if (!botIds.has(phase.playerId)) return null;
      const keep = !isHazard(phase.card.type) || state.deck.length < 2;
      return { actorId: phase.playerId, action: { type: 'resolveDigDeeper', keep } };
    }

    case 'alterFuture': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      const canWeaponizeNext =
        !phase.shareWithNext &&
        Boolean(
          bot?.hand.some(
            (c) =>
              !state.bannedCardTypes?.includes(c.type) &&
              (c.type === 'attack' ||
                c.type === 'targetedAttack' ||
                c.type === 'skip' ||
                c.type === 'superSkip' ||
                c.type === 'reverse' ||
                c.type === 'duskMoonfall'),
          ),
        );

      const safe = phase.cards
        .filter((c) => !isHazard(c.type))
        .sort((a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot));
      const hazards = phase.cards.filter((c) => isHazard(c.type));

      let ordered: Card[];
      if (hazards.length === 0) {
        ordered = safe;
      } else if (canWeaponizeNext && safe.length > 0) {
        // Keep the bomb right at index 0 to Attack/Skip onto the opponent!
        ordered = [...hazards, ...safe];
      } else if (safe.length > 0) {
        // Draw the best safe card first, leaving the bomb at index 1 for the next player
        ordered = [safe[0], ...hazards, ...safe.slice(1)];
      } else {
        ordered = [...hazards];
      }

      return {
        actorId: phase.playerId,
        action: { type: 'reorderFuture', cardIds: ordered.map((c) => c.id) },
      };
    }

    case 'choiceTrap': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      const defCount = p ? p.hand.filter((c) => DEFUSE_LIKE_TYPES.has(c.type)).length : 0;
      const choice =
        (defCount >= 2 && (p?.hand.length ?? 0) >= 4) || (defCount === 1 && (p?.hand.length ?? 0) >= 6)
          ? 'defuse'
          : 'discardOthers';
      return { actorId: phase.playerId, action: { type: 'resolveChoiceTrap', choice } };
    }

    case 'drawThreeBottom': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      const bomb = phase.cards.find((c) => isBomb(c.type));
      const trap = phase.cards.find((c) => TRAP_CARD_TYPES.has(c.type));
      const weakest = [...phase.cards].sort(
        (a, b) => cardKeepScore(a, state, bot) - cardKeepScore(b, state, bot),
      )[0];
      return {
        actorId: phase.playerId,
        action: { type: 'resolveDrawThreeBottom', bottomCardId: (bomb ?? trap ?? weakest).id },
      };
    }

    case 'greedyTrade': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      if (!victim) return null;
      const need = Math.min(phase.count, victim.hand.length);
      const pool = lowestValueCards(victim.hand, undefined, state);
      const give = [...pool];
      for (const c of victim.hand) {
        if (give.length >= need) break;
        if (!give.some((g) => g.id === c.id)) give.push(c);
      }
      return {
        actorId: phase.victimId,
        action: { type: 'resolveGreedyTrade', cardIds: give.slice(0, need).map((c) => c.id) },
      };
    }

    case 'guardedSteal': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      if (!victim) return null;
      const protect = [...victim.hand]
        .sort((a, b) => cardKeepScore(b, state, victim) - cardKeepScore(a, state, victim))
        .slice(0, Math.min(2, victim.hand.length))
        .map((c) => c.id);
      return {
        actorId: phase.victimId,
        action: { type: 'resolveGuardedSteal', protectCardIds: protect },
      };
    }

    case 'noDefuseFuture': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      // Never discard Bombs (rejected by engine). Burn Traps first, then weakest/opponent-next cards.
      const traps = phase.cards.filter((c) => TRAP_CARD_TYPES.has(c.type));
      const nonHazardRest = phase.cards
        .filter((c) => !isHazard(c.type))
        .filter((_, idx, arr) => {
          // Keep an awesome card if it's at index 0 for ourselves
          const card = arr[idx];
          const topIdx = phase.cards[0]?.id === card.id;
          return !(topIdx && cardKeepScore(card, state, bot) >= 54);
        })
        .sort((a, b) => cardKeepScore(a, state, bot) - cardKeepScore(b, state, bot));

      const discardIds = [...traps, ...nonHazardRest].slice(0, 2).map((c) => c.id);
      return {
        actorId: phase.playerId,
        action: { type: 'resolveNoDefuseFuture', discardCardIds: discardIds },
      };
    }

    case 'handLimit': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      if (!p) return null;
      const needed = Math.max(0, p.hand.length - 5);
      const discardIds = lowestValueCards(p.hand, undefined, state)
        .slice(0, needed)
        .map((c) => c.id);
      return {
        actorId: phase.playerId,
        action: { type: 'resolveHandLimit', discardCardIds: discardIds },
      };
    }

    case 'noDefuseRescue': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      if (!bot) return null;
      const board = analyzeBoard(state, bot);
      const target = pickRescueTarget(state, bot, board);
      if (!target) return null;
      return {
        actorId: phase.playerId,
        action: { type: 'resolveRescue', targetId: target.id },
      };
    }

    case 'rpsDuel': {
      const waitingBotId = [phase.challengerId, phase.opponentId].find(
        (id) => botIds.has(id) && !phase.choices[id],
      );
      if (!waitingBotId) return null;
      const choices: RpsChoice[] = ['rock', 'paper', 'scissors'];
      const pick = choices[Math.floor(deterministicRoll(state, `rps:${waitingBotId}:${phase.round}`) * 3)];
      return {
        actorId: waitingBotId,
        action: { type: 'submitRps', choice: pick },
      };
    }

    case 'ritualEqualize': {
      const botId = phase.pendingPlayerIds.find((id) => {
        if (!botIds.has(id)) return false;
        const p = state.players.find((pl) => pl.id === id);
        return Boolean(p && p.alive && p.hand.length > phase.targetCount);
      });
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId)!;
      const need = Math.max(0, p.hand.length - phase.targetCount);
      const sorted = [...p.hand].sort((a, b) => cardKeepScore(a, state, p) - cardKeepScore(b, state, p));
      return {
        actorId: botId,
        action: {
          type: 'resolveRitualEqualize',
          discardCardIds: sorted.slice(0, Math.min(need, sorted.length)).map((c) => c.id),
        },
      };
    }

    case 'ritualTribute': {
      if (!botIds.has(phase.actorId)) return null;
      const target = state.players.find((pl) => pl.id === phase.currentTargetId);
      if (!target) return null;
      const req = Math.min(phase.picksAllowed, target.hand.length);
      if (req === 0) {
        return { actorId: phase.actorId, action: { type: 'resolveRitualTribute', cardIds: [] } };
      }
      const bot = state.players.find((pl) => pl.id === phase.actorId);
      const sorted = [...target.hand].sort(
        (a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot),
      );
      const picked: Card[] = [];
      let usedDefuseSlot = phase.pickedDefuse;
      for (const c of sorted) {
        if (picked.length >= req) break;
        const isDef = DEFUSE_LIKE_TYPES.has(c.type);
        if (isDef && usedDefuseSlot) continue;
        picked.push(c);
        if (isDef) usedDefuseSlot = true;
      }
      for (const c of sorted) {
        if (picked.length >= req) break;
        if (!picked.some((pc) => pc.id === c.id)) picked.push(c);
      }
      return {
        actorId: phase.actorId,
        action: {
          type: 'resolveRitualTribute',
          cardIds: picked.map((c) => c.id),
        },
      };
    }

    case 'dawnMorning': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      const safe = [...phase.cards]
        .filter((c) => !isHazard(c.type))
        .sort((a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot));
      const picks =
        safe.length > 0
          ? safe.slice(0, Math.min(3, safe.length)).map((c) => c.id)
          : phase.cards[0]
            ? [phase.cards[0].id]
            : [];
      return {
        actorId: phase.playerId,
        action: { type: 'resolveDawnMorning', cardIds: picks },
      };
    }

    case 'dawnClarity': {
      const botId = phase.pendingPlayerIds.find((id) => {
        if (!botIds.has(id)) return false;
        const p = state.players.find((pl) => pl.id === id);
        return Boolean(p && p.alive && p.hand.length > 0);
      });
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId)!;
      const card = lowestValueCards(p.hand, undefined, state)[0] ?? p.hand[0];
      return { actorId: botId, action: { type: 'submitDawnClarity', cardId: card.id } };
    }

    case 'pickDiscard': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      const eligible = state.discard.filter((c) => {
        if (c.id === phase.excludeCardId || isBomb(c.type) || state.bannedCardTypes?.includes(c.type)) {
          return false;
        }
        if (phase.filter === 'environment') return ENVIRONMENT_TYPES.has(c.type);
        if (phase.filter === 'dusk') return DUSK_CARD_TYPES.has(c.type);
        return true;
      });
      if (eligible.length === 0) {
        return { actorId: phase.playerId, action: { type: 'resolvePickDiscard', cardIds: [] } };
      }
      const picked = [...eligible]
        .sort((a, b) => cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot))
        .slice(0, Math.min(phase.maxPicks, eligible.length))
        .map((c) => c.id);
      return { actorId: phase.playerId, action: { type: 'resolvePickDiscard', cardIds: picked } };
    }

    case 'selfDiscard': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      if (!p) return null;
      const need = Math.min(phase.count, p.hand.length);
      const pool = lowestValueCards(p.hand, undefined, state);
      const picked = [...pool];
      for (const c of p.hand) {
        if (picked.length >= need) break;
        if (!picked.some((x) => x.id === c.id)) picked.push(c);
      }
      return {
        actorId: phase.playerId,
        action: { type: 'resolveSelfDiscard', cardIds: picked.slice(0, need).map((c) => c.id) },
      };
    }

    case 'duskHazyMoon': {
      const currentId = phase.pendingPlayerIds[0];
      if (!currentId || !botIds.has(currentId)) return null;
      const bot = state.players.find((p) => p.id === currentId);
      const sorted = [...phase.cards].sort((a, b) => {
        const hazardTier = (c: Card) => (isBomb(c.type) ? 2 : TRAP_CARD_TYPES.has(c.type) ? 1 : 0);
        const diff = hazardTier(a) - hazardTier(b);
        return diff !== 0 ? diff : cardKeepScore(b, state, bot) - cardKeepScore(a, state, bot);
      });
      if (!sorted[0]) return null;
      return { actorId: currentId, action: { type: 'resolveHazyMoon', cardId: sorted[0].id } };
    }

    case 'duskMoonlightGuide': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      const card = victim ? lowestValueCards(victim.hand, undefined, state)[0] ?? victim.hand[0] : undefined;
      if (!card) return null;
      return { actorId: phase.victimId, action: { type: 'submitMoonlightGuide', cardId: card.id } };
    }
  }
}
