import {
  ALL_CARD_TYPES,
  CARD_NAMES,
  CARD_SUMMARIES,
  CAT_TYPES,
  createBarkingCards,
  createBaseDeck,
  createCustomCards,
  createImplodingCards,
  createStreakingCards,
  createTowerStashCards,
  createZombieCards,
  DEFUSE_LIKE_TYPES,
  ENVIRONMENT_TYPES,
  EXCLUDE_FROM_STARTING_HAND,
  STEAL_ACTION_TYPES,
  TAX_EXEMPT_CARD_TYPES,
  TRAP_CARD_TYPES,
  UNCLONABLE_CARD_TYPES,
} from './cards.ts';
import { next, shuffle } from './rng.ts';
import type {
  Action,
  Card,
  CardType,
  EnvironmentType,
  GameEvent,
  GameOptions,
  GameState,
  PendingAction,
  PendingKind,
  Player,
  PlayerView,
  PublicPhase,
} from './types.ts';

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };

const SINGLE_ACTION_TYPES: ReadonlySet<CardType> = new Set([
  'attack',
  'skip',
  'favor',
  'shuffle',
  'future',
  'reverse',
  'drawBottom',
  'targetedAttack',
  'alterFuture',
  'superSkip',
  'seeFuture5',
  'alterFuture5',
  'swapTopBottom',
  'catomicBomb',
  'curseCatButt',
  'garbageCollection',
  'mark',
  'barking',
  'towerOfPower',
  'potluck',
  'illTakeThat',
  'shareFuture',
  'bury',
  'personalAttack',
  'feedTheDead',
  'clone',
  'digDeeper',
  'graveRobber',
  'attackDead',
  // Custom active cards
  'heavenlyInferno',
  'discardTwoRandom',
  'drawToFive',
  'drawThreePutOneBottom',
  'greedyTrade',
  'divinePower',
  'countdown',
  'randomSteal',
  'mulliganSelf',
  'freeze',
  'halveRandomHand',
  'mulliganAll',
  'buryAllDefuses',
  'inspectHand',
  'guardedSteal',
  'noDefuseSteal',
  'noDefuseAttack',
  'noDefuseFuture',
  'lowHandAttack',
  'lowHandFuture',
  'lowHandSkip',
  ...ENVIRONMENT_TYPES,
]);

const ALIVE_TARGET_KINDS: ReadonlySet<PendingKind> = new Set([
  'favor',
  'pair',
  'triple',
  'targetedAttack',
  'curseCatButt',
  'mark',
  'illTakeThat',
  'discardTwoRandom',
  'greedyTrade',
  'randomSteal',
  'freeze',
  'inspectHand',
  'guardedSteal',
  'noDefuseSteal',
]);

const NO_DEFUSE_REQUIRED_TYPES: ReadonlySet<CardType> = new Set([
  'noDefuseNope',
  'noDefuseSteal',
  'noDefuseAttack',
  'noDefuseFuture',
  'noDefuseRescue',
]);

const LOW_HAND_REQUIRED_TYPES: ReadonlySet<CardType> = new Set([
  'lowHandNope',
  'lowHandAttack',
  'lowHandFuture',
  'lowHandSkip',
  'lowHandDefuse',
]);

const DEAD_TARGET_KINDS: ReadonlySet<PendingKind> = new Set(['feedTheDead']);

const VALID_CARD_TYPES: ReadonlySet<CardType> = new Set(ALL_CARD_TYPES);

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function isCatOrFeral(type: CardType): boolean {
  return CAT_TYPES.includes(type) || type === 'feral';
}

function hasAnyDefuse(player: Player): boolean {
  return player.hand.some((c) => DEFUSE_LIKE_TYPES.has(c.type));
}

function isLowHand(player: Player): boolean {
  return player.hand.length < 4;
}

function isBombType(type: CardType): boolean {
  return type === 'exploding' || type === 'imploding' || type === 'megaBomb';
}

function isStealBlockedKind(kind: string): boolean {
  return (
    STEAL_ACTION_TYPES.has(kind as CardType) ||
    kind === 'pair' ||
    kind === 'triple' ||
    kind === 'lootCorpse' ||
    kind === 'counterSteal'
  );
}

function maybeShuffleOnDraw(state: GameState, reasonLog?: string): boolean {
  if (state.activeEnvironment?.card.type !== 'envShuffleOnDraw' || state.deck.length <= 1) {
    return false;
  }
  const shuffled = shuffle(state.deck, state.rng);
  state.deck = shuffled.arr;
  state.rng = shuffled.seed;
  delete state.bombPeek;
  delete state.bombPositions;
  delete state.reveal;
  if (reasonLog) {
    state.log.push(reasonLog);
  }
  return true;
}

function popCardFromDeck(state: GameState, source: 'normal' | 'drawBottom' = 'normal'): Card | undefined {
  if (state.deck.length === 0) return undefined;
  const bottomEnv = state.activeEnvironment?.card.type === 'envBottomDraw';
  const takeBottom = bottomEnv ? source === 'normal' : source === 'drawBottom';
  const card = takeBottom ? state.deck.pop() : state.deck.shift();
  if (card) {
    maybeShuffleOnDraw(state);
  }
  return card;
}

function advanceTurnToNextAlive(state: GameState): void {
  const len = state.players.length;
  for (let guard = 0; guard < len; guard++) {
    state.turnIndex = nextAliveIndex(state.players, state.turnIndex, state.direction);
    state.turnsRemaining = 1;
    state.turnActionCardsPlayed = 0;
    state.pendingEndTurnDraws = 0;
    state.turnNumber = (state.turnNumber ?? 0) + 1;

    const current = state.players[state.turnIndex];
    if (!current || !current.alive) break;

    if (current.exposedRounds && current.exposedRounds > 0) {
      current.exposedRounds -= 1;
      if (current.exposedRounds <= 0) delete current.exposedRounds;
    }

    if (current.frozenTurns && current.frozenTurns > 0) {
      current.frozenTurns -= 1;
      if (current.frozenTurns <= 0) delete current.frozenTurns;
      state.log.push(`${current.name} đang bị đóng băng (Hàn Băng Chưởng) — bỏ qua lượt này!`);
      continue;
    }

    if (current.skippedTurnsBank && current.skippedTurnsBank > 0) {
      current.skippedTurnsBank -= 1;
      if (current.skippedTurnsBank <= 0) delete current.skippedTurnsBank;
      state.log.push(`${current.name} dùng lượt né bảo lưu (Đạp Tuyết Vô Ngân) — bỏ qua lượt!`);
      continue;
    }
    break;
  }
}

function nextAliveIndex(
  players: readonly Player[],
  fromIndex: number,
  direction: 1 | -1,
): number {
  const len = players.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (((fromIndex + direction * offset) % len) + len) % len;
    if (players[idx].alive) return idx;
  }
  return fromIndex;
}

function finishOneTurn(state: GameState, skipHandLimitCheck = false): void {
  const current = state.players[state.turnIndex];
  state.turnActionCardsPlayed = 0;
  state.pendingEndTurnDraws = 0;

  if (
    !skipHandLimitCheck &&
    state.activeEnvironment?.card.type === 'envHandLimit' &&
    current &&
    current.alive &&
    current.hand.length > 5 &&
    state.phase.kind === 'play'
  ) {
    state.phase = {
      kind: 'handLimit',
      playerId: current.id,
      excess: current.hand.length - 5,
    };
    state.log.push(
      `⚖️ Cửu Trọng Thiên Áp: ${current.name} cần bỏ ${current.hand.length - 5} lá về còn 5 lá`,
    );
    return;
  }

  state.turnsRemaining -= 1;
  if (state.turnsRemaining <= 0) {
    advanceTurnToNextAlive(state);
  }
}

function findPlayer(state: GameState, playerId: string): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

function removeCardAt(hand: Card[], idx: number): Card {
  const removed = hand.splice(idx, 1)[0];
  delete removed.marked;
  return removed;
}

function takeCardFromHand(hand: Card[], cardId: number): Card | undefined {
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return undefined;
  return removeCardAt(hand, idx);
}

function classifyPlay(cards: readonly Card[]): PendingKind | null {
  if (cards.length === 1) {
    return SINGLE_ACTION_TYPES.has(cards[0].type) ? (cards[0].type as PendingKind) : null;
  }
  if (cards.length === 2) {
    if (cards[0].type === cards[1].type) return 'pair';
    return cards.every((c) => isCatOrFeral(c.type)) &&
      cards.some((c) => c.type === 'feral')
      ? 'pair'
      : null;
  }
  if (cards.length === 3) {
    if (cards[0].type === cards[1].type && cards[1].type === cards[2].type) {
      return 'triple';
    }
    if (!cards.every((c) => isCatOrFeral(c.type))) return null;
    const nonFeralTypes = new Set(
      cards.filter((c) => c.type !== 'feral').map((c) => c.type),
    );
    return nonFeralTypes.size <= 1 ? 'triple' : null;
  }
  if (cards.length === 5) {
    if (!cards.every((c) => isCatOrFeral(c.type))) return null;
    const nonFerals = cards.filter((c) => c.type !== 'feral');
    return nonFerals.length === new Set(nonFerals.map((c) => c.type)).size
      ? 'five'
      : null;
  }
  return null;
}

function clearOwnerReveal(state: GameState, playerId: string): void {
  if (state.reveal?.playerId === playerId) {
    delete state.reveal;
  }
  if (state.bombPeek) {
    state.bombPeek.watcherIds = state.bombPeek.watcherIds.filter((id) => id !== playerId);
    if (state.bombPeek.watcherIds.length === 0) {
      delete state.bombPeek;
    }
  }
}

function markPlayerDead(state: GameState, victim: Player): void {
  victim.alive = false;
  victim.blind = false;
  victim.barkingArmed = false;
  delete victim.illTakeThatBy;
  for (const p of state.players) {
    if (p.illTakeThatBy === victim.id) {
      delete p.illTakeThatBy;
    }
  }
}

function formatCardList(cards: readonly Card[]): string {
  return cards.map((c) => CARD_NAMES[c.type]).join(', ');
}

function pushScopedLog(
  state: GameState,
  publicText: string,
  perPlayer?: Record<string, string>,
): void {
  const index = state.log.length;
  state.log.push(publicText);
  if (perPlayer && Object.keys(perPlayer).length > 0) {
    if (!state.privateLogs) state.privateLogs = [];
    state.privateLogs.push({ index, perPlayer });
  }
}

function describePlay(
  actorName: string,
  kind: PendingKind,
  cards: readonly Card[],
  targetName?: string,
  namedType?: CardType,
): string {
  switch (kind) {
    case 'pair':
      return `${actorName} đánh bộ 2 lá chọn ${targetName} — 💡 Cướp ngẫu nhiên 1 lá trên tay đối thủ`;
    case 'triple':
      return `${actorName} đánh bộ 3 lá đòi ${CARD_NAMES[namedType!]} từ ${targetName} — 💡 Đoạt đúng lá bài chỉ định`;
    case 'five':
      return `${actorName} đánh bộ 5 lá khác nhau lấy ${CARD_NAMES[namedType!]} — 💡 Chọn lấy 1 lá từ chồng bỏ`;
    default: {
      const played = cards[0];
      const summary =
        played.type === 'clone'
          ? CARD_SUMMARIES[kind as CardType] ?? ''
          : CARD_SUMMARIES[played.type] ?? '';
      const explain = summary ? ` — 💡 ${summary}` : '';
      if (played.type === 'clone') {
        const clonedName = CARD_NAMES[kind as CardType] ?? kind;
        return targetName
          ? `${actorName} đánh Nhân Bản (${clonedName}) vào ${targetName}${explain}`
          : `${actorName} đánh Nhân Bản (${clonedName})${explain}`;
      }
      const cardName = CARD_NAMES[played.type];
      return targetName
        ? `${actorName} đánh ${cardName} vào ${targetName}${explain}`
        : `${actorName} đánh ${cardName}${explain}`;
    }
  }
}

function resumeOrFinishGarbage(state: GameState, pendingIds: readonly string[]): void {
  const remaining = pendingIds.filter((id) => {
    const p = findPlayer(state, id);
    return Boolean(p && p.hand.length > 0);
  });
  if (remaining.length > 0) {
    state.phase = { kind: 'garbage', pendingPlayerIds: remaining };
    return;
  }
  const shuffled = shuffle(state.deck, state.rng);
  state.deck = shuffled.arr;
  state.rng = shuffled.seed;
  delete state.bombPeek;
  state.phase = { kind: 'play' };
  state.log.push('Tất cả đã nộp bài — chồng rút đã được xáo trộn!');
}

function recordEvent(
  state: GameState,
  event:
    | Omit<Extract<GameEvent, { kind: 'steal' }>, 'id'>
    | Omit<Extract<GameEvent, { kind: 'explode' }>, 'id'>
    | Omit<Extract<GameEvent, { kind: 'effect' }>, 'id'>,
): void {
  const id = (state.eventSeq ?? 0) + 1;
  state.eventSeq = id;
  state.lastEvent = { id, ...event };
}

function explodePlayer(
  state: GameState,
  victim: Player,
  bombCard: Card | null,
  reason: string,
  cause: 'exploding' | 'imploding' | 'barking' | 'megaBomb',
  resumeGarbage?: readonly string[],
): void {
  // Snapshot victim's hand for Thừa Hỏa Đả Kiếp (lootCorpse) before clearing/freezing
  if (victim.hand.length > 0) {
    state.recentCorpse = {
      victimId: victim.id,
      cards: victim.hand.map((c) => structuredClone(c)),
      lootedBy: [],
    };
  }
  markPlayerDead(state, victim);
  if (bombCard) {
    state.discard.push(bombCard);
  }
  recordEvent(state, { kind: 'explode', victimId: victim.id, cause });
  state.log.push(reason);

  const alivePlayers = state.players.filter((p) => p.alive);
  if (alivePlayers.length === 1) {
    state.phase = { kind: 'over', winnerId: alivePlayers[0].id };
    state.log.push(`${alivePlayers[0].name} là người chiến thắng!`);
    return;
  }

  maybeShuffleOnDraw(state, '🌀 Vô Tận Mê Trận: Chồng bài tự động xáo lại!');

  if (state.players[state.turnIndex]?.id === victim.id) {
    advanceTurnToNextAlive(state);
  }

  if (resumeGarbage) {
    resumeOrFinishGarbage(state, resumeGarbage);
  } else {
    state.phase = { kind: 'play' };
  }
}

function triggerExploding(
  state: GameState,
  victim: Player,
  bomb: Card,
  endsTurn: boolean,
  resumeGarbage?: readonly string[],
): void {
  const hasDead = state.players.some((p) => !p.alive);
  const defuseCard = victim.hand.find((c) => c.type === 'defuse');
  const zombieCard = victim.hand.find((c) => c.type === 'zombieKitten');
  const luckyCard = victim.hand.find((c) => c.type === 'luckyDefuse');
  const lowHandDefuseCard =
    victim.hand.length < 4 ? victim.hand.find((c) => c.type === 'lowHandDefuse') : undefined;
  const sacrificeCard =
    victim.hand.length >= 3 ? victim.hand.find((c) => c.type === 'sacrificeDefuse') : undefined;

  if (zombieCard && (hasDead || !defuseCard)) {
    takeCardFromHand(victim.hand, zombieCard.id);
    state.discard.push(zombieCard);
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: hasDead,
      defuseVariant: 'zombieKitten',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'defuse',
      actorId: victim.id,
      targetIds: [victim.id],
      label: 'Mèo Xác Sống',
      cardType: 'zombieKitten',
    });
    state.log.push(`${victim.name} gặp Mèo Nổ và dùng ${CARD_NAMES.zombieKitten}!`);
    return;
  }

  if (defuseCard) {
    takeCardFromHand(victim.hand, defuseCard.id);
    state.discard.push(defuseCard);
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'defuse',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'defuse',
      actorId: victim.id,
      targetIds: [victim.id],
      label: 'Gỡ Bom',
      cardType: 'defuse',
    });
    state.log.push(`${victim.name} gặp Mèo Nổ và dùng ${CARD_NAMES.defuse}!`);
    return;
  }

  if (luckyCard) {
    takeCardFromHand(victim.hand, luckyCard.id);
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'luckyDefuse',
      defuseCard: luckyCard,
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'defuse',
      actorId: victim.id,
      targetIds: [victim.id],
      label: CARD_NAMES.luckyDefuse,
      cardType: 'luckyDefuse',
    });
    state.log.push(`${victim.name} gặp Mèo Nổ và dùng ${CARD_NAMES.luckyDefuse}!`);
    return;
  }

  if (lowHandDefuseCard) {
    takeCardFromHand(victim.hand, lowHandDefuseCard.id);
    state.discard.push(lowHandDefuseCard);
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'lowHandDefuse',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'defuse',
      actorId: victim.id,
      targetIds: [victim.id],
      label: CARD_NAMES.lowHandDefuse,
      cardType: 'lowHandDefuse',
    });
    state.log.push(`${victim.name} dùng ${CARD_NAMES.lowHandDefuse} để tái sinh!`);
    return;
  }

  if (sacrificeCard) {
    takeCardFromHand(victim.hand, sacrificeCard.id);
    state.discard.push(sacrificeCard);
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'sacrificeDefuse',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'defuse',
      actorId: victim.id,
      targetIds: [victim.id],
      label: CARD_NAMES.sacrificeDefuse,
      cardType: 'sacrificeDefuse',
    });
    state.log.push(`${victim.name} dùng ${CARD_NAMES.sacrificeDefuse} (cần hy sinh 2 lá)!`);
    return;
  }

  const rescueCard = victim.hand.find((c) => c.type === 'noDefuseRescue');
  if (rescueCard && !hasAnyDefuse(victim)) {
    takeCardFromHand(victim.hand, rescueCard.id);
    state.discard.push(rescueCard);
    state.phase = {
      kind: 'noDefuseRescue',
      playerId: victim.id,
      bombCard: bomb,
      endsTurn,
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'customSkill',
      actorId: victim.id,
      targetIds: [victim.id],
      cardType: 'noDefuseRescue',
    });
    state.log.push(`${victim.name} kích hoạt ${CARD_NAMES.noDefuseRescue} — chọn người mượn Gỡ Bom!`);
    return;
  }

  explodePlayer(
    state,
    victim,
    bomb,
    `${victim.name} gặp Mèo Nổ và bị loại!`,
    'exploding',
    resumeGarbage,
  );
}

function enforceStreakingLimit(
  state: GameState,
  player: Player,
  endsTurn: boolean,
  resumeGarbage?: readonly string[],
): boolean {
  if (!player.alive) return false;
  const capacity = player.hand.some((c) => c.type === 'streaking') ? 1 : 0;
  const explodingCount = player.hand.filter((c) => c.type === 'exploding').length;
  if (explodingCount <= capacity) return false;

  const idx = player.hand.findIndex((c) => c.type === 'exploding');
  const excess = removeCardAt(player.hand, idx);
  triggerExploding(state, player, excess, endsTurn, resumeGarbage);
  return true;
}

function stealFromTowerIfProtected(
  state: GameState,
  target: Player,
  actor: Player,
): boolean {
  if (!target.towerStash || target.towerStash.length === 0) return false;
  const r = next(state.rng);
  state.rng = r.seed;
  const idx = Math.floor(r.value * target.towerStash.length);
  const [stolen] = target.towerStash.splice(idx, 1);
  actor.hand.push(stolen);
  recordEvent(state, {
    kind: 'steal',
    fromId: target.id,
    toId: actor.id,
    source: 'tower',
    cardType: stolen.type,
  });
  pushScopedLog(
    state,
    `${actor.name} rút 1 lá từ Tháp Quyền Lực của ${target.name} — 💡 Tháp Quyền Lực đỡ thay tay bài!`,
    {
      [target.id]: ` (Mất từ Tháp: [${CARD_NAMES[stolen.type]}])`,
      [actor.id]: ` (Đã lấy: [${CARD_NAMES[stolen.type]}])`,
    },
  );
  return true;
}

function deliverDrawnToPlayer(
  state: GameState,
  receiver: Player,
  drawn: Card,
  endsTurn: boolean,
  drawnLog?: string,
): 'safe' | 'stopped' | 'extraDraw' {
  if (drawn.type === 'exploding') {
    const hasStreaking = receiver.hand.some((c) => c.type === 'streaking');
    const heldExploding = receiver.hand.some((c) => c.type === 'exploding');
    if (hasStreaking && !heldExploding) {
      receiver.hand.push(drawn);
      if (drawnLog) state.log.push(drawnLog);
      if (endsTurn) finishOneTurn(state);
      return 'safe';
    }
    triggerExploding(state, receiver, drawn, endsTurn);
    return 'stopped';
  }

  if (drawn.type === 'imploding') {
    if (!drawn.faceUp) {
      drawn.faceUp = true;
      state.phase = {
        kind: 'placeImploding',
        playerId: receiver.id,
        card: drawn,
        endsTurn,
      };
      state.log.push(
        `${receiver.name} gặp Mèo Sập Nguồn (úp) — lật ngửa để nhét lại!`,
      );
      return 'stopped';
    }
    explodePlayer(
      state,
      receiver,
      drawn,
      `${receiver.name} gặp Mèo Sập Nguồn (đang ngửa) và bị nổ ngay lập tức!`,
      'imploding',
    );
    return 'stopped';
  }

  if (drawn.type === 'megaBomb') {
    state.discard.push(drawn);
    recordEvent(state, {
      kind: 'effect',
      effect: 'megaBomb',
      actorId: receiver.id,
      targetIds: state.players.filter((p) => p.alive).map((p) => p.id),
      cardType: 'megaBomb',
    });
    state.log.push(`☄️ ${receiver.name} rút trúng ${CARD_NAMES.megaBomb} — 💡 Cả bàn buộc phải bỏ 1 lá Gỡ Bom hoặc nổ tung ngay!`);
    const perPlayerLoss: Record<string, string> = {};
    const victims: Player[] = [];
    for (const p of state.players) {
      if (!p.alive) continue;
      const defIdx = p.hand.findIndex((c) => DEFUSE_LIKE_TYPES.has(c.type));
      if (defIdx !== -1) {
        const spent = removeCardAt(p.hand, defIdx);
        state.discard.push(spent);
        perPlayerLoss[p.id] = ` — 🃏 Bạn đã mất: [${CARD_NAMES[spent.type]}]`;
      } else {
        victims.push(p);
      }
    }
    if (Object.keys(perPlayerLoss).length > 0) {
      pushScopedLog(state, '🛡️ Những người giữ Gỡ Bom đã tự động bỏ bài để sống sót qua Hủy Diệt Toàn Bàn.', perPlayerLoss);
    }
    for (const v of victims) {
      if (state.phase.kind === 'over') break;
      explodePlayer(
        state,
        v,
        null,
        `${v.name} không có Gỡ Bom chống ${CARD_NAMES.megaBomb} và bị nổ tung!`,
        'megaBomb',
      );
    }
    if (state.phase.kind !== 'over' && endsTurn && receiver.alive) {
      finishOneTurn(state);
    }
    return 'stopped';
  }

  if (drawn.type === 'qiDispersion') {
    state.discard.push(drawn);
    recordEvent(state, {
      kind: 'effect',
      effect: 'trap',
      actorId: receiver.id,
      targetIds: [receiver.id],
      cardType: 'qiDispersion',
    });
    const hadLessThanTwo = receiver.hand.length < 2;
    const lostCards: Card[] = [];
    let toRemove = Math.min(2, receiver.hand.length);
    while (toRemove > 0 && receiver.hand.length > 0) {
      const nonDefuses = receiver.hand.filter((c) => !DEFUSE_LIKE_TYPES.has(c.type));
      const pool = nonDefuses.length > 0 ? nonDefuses : receiver.hand;
      const r = next(state.rng);
      state.rng = r.seed;
      const pick = pool[Math.floor(r.value * pool.length)];
      const removed = takeCardFromHand(receiver.hand, pick.id);
      if (removed) {
        state.discard.push(removed);
        lostCards.push(removed);
      }
      toRemove -= 1;
    }
    const lostNote = lostCards.length > 0 ? { [receiver.id]: ` — 🃏 Lá của bạn bị hủy: [${formatCardList(lostCards)}]` } : undefined;
    if (hadLessThanTwo) {
      pushScopedLog(
        state,
        `☠️ ${receiver.name} dính ${CARD_NAMES.qiDispersion} (không đủ 2 lá) — 💡 Bị hủy sạch bài và phải rút thêm 1 lá!`,
        lostNote,
      );
      return 'extraDraw';
    }
    pushScopedLog(
      state,
      `☠️ ${receiver.name} dính ${CARD_NAMES.qiDispersion} — 💡 Bị hủy ngẫu nhiên ${lostCards.length} lá (${formatCardList(lostCards)})!`,
      lostNote,
    );
    if (endsTurn) finishOneTurn(state);
    return 'safe';
  }

  if (drawn.type === 'exposedHand') {
    state.discard.push(drawn);
    receiver.exposedRounds = 2;
    recordEvent(state, {
      kind: 'effect',
      effect: 'trap',
      actorId: receiver.id,
      targetIds: [receiver.id],
      cardType: 'exposedHand',
    });
    state.log.push(`👁️ ${receiver.name} dính ${CARD_NAMES.exposedHand} — lộ toàn bộ bài 2 vòng!`);
    if (endsTurn) finishOneTurn(state);
    return 'safe';
  }

  if (drawn.type === 'choiceTrap') {
    state.discard.push(drawn);
    recordEvent(state, {
      kind: 'effect',
      effect: 'trap',
      actorId: receiver.id,
      targetIds: [receiver.id],
      cardType: 'choiceTrap',
    });
    state.phase = { kind: 'choiceTrap', playerId: receiver.id, endsTurn };
    state.log.push(`🕸️ ${receiver.name} dính ${CARD_NAMES.choiceTrap} — chọn bỏ 1 Gỡ Bom hoặc bỏ toàn bộ bài khác!`);
    return 'stopped';
  }

  receiver.hand.push(drawn);
  if (drawnLog) state.log.push(drawnLog);
  if (endsTurn) finishOneTurn(state);
  return 'safe';
}

function resolveDrawnCard(
  state: GameState,
  actor: Player,
  drawn: Card,
  endsTurn = true,
): 'safe' | 'stopped' | 'extraDraw' {
  actor.blind = false;

  if (actor.illTakeThatBy) {
    const thiefId = actor.illTakeThatBy;
    delete actor.illTakeThatBy;
    if (state.activeEnvironment?.card.type === 'envFrozenSanctum') {
      state.log.push(
        `🧊 ${CARD_NAMES.envFrozenSanctum} hóa giải ${CARD_NAMES.illTakeThat} — ${actor.name} giữ lại lá bài!`,
      );
    } else {
      const thief = findPlayer(state, thiefId);
      if (thief && thief.alive) {
        if (endsTurn) finishOneTurn(state);
        state.recentSteal = { thiefId: thief.id, victimId: actor.id, countered: false };
        recordEvent(state, {
          kind: 'steal',
          fromId: actor.id,
          toId: thief.id,
          source: 'illTakeThat',
          cardType: drawn.type,
        });
        pushScopedLog(
          state,
          `${actor.name} rút 1 lá và phải đưa cho ${thief.name} — 💡 Do đang bị gắn ${CARD_NAMES.illTakeThat}!`,
          {
            [actor.id]: ` — 🃏 Bạn bị cướp lá: [${CARD_NAMES[drawn.type]}]`,
            [thief.id]: ` — 🃏 Bạn đã cướp: [${CARD_NAMES[drawn.type]}]`,
          },
        );
        deliverDrawnToPlayer(state, thief, drawn, false);
        return 'safe';
      }
    }
  }

  return deliverDrawnToPlayer(state, actor, drawn, endsTurn, `${actor.name} rút 1 lá bài`);
}

export function createGame(
  playerInfos: readonly { id: string; name: string }[],
  seed: number,
  options?: GameOptions,
): GameState {
  const n = playerInfos.length;
  if (n < 2 || n > 5) {
    throw new Error('Số người chơi phải từ 2 đến 5');
  }
  const seenIds = new Set<string>();
  for (const info of playerInfos) {
    if (!info.id || seenIds.has(info.id)) {
      throw new Error('ID người chơi không hợp lệ hoặc bị trùng');
    }
    seenIds.add(info.id);
  }

  const useImploding = Boolean(options?.expansions?.imploding);
  const useStreaking = Boolean(options?.expansions?.streaking);
  const useBarking = Boolean(options?.expansions?.barking);
  const useZombie = Boolean(options?.expansions?.zombie);
  const useCustom = Boolean(options?.expansions?.custom);

  const base = createBaseDeck();
  let nextId = base.length + 1;

  const implodingPack = useImploding ? createImplodingCards(nextId) : [];
  nextId += implodingPack.length;

  const streakingPack = useStreaking ? createStreakingCards(nextId) : [];
  nextId += streakingPack.length;

  const barkingPack = useBarking ? createBarkingCards(nextId) : [];
  nextId += barkingPack.length;

  const towerStashPool = useBarking ? createTowerStashCards(nextId) : undefined;
  if (towerStashPool) nextId += towerStashPool.length;

  const zombiePack = useZombie ? createZombieCards(nextId) : [];
  nextId += zombiePack.length;

  const customPack = useCustom ? createCustomCards(nextId) : [];
  nextId += customPack.length;

  const baseExplodings = base.filter((c) => c.type === 'exploding');
  const defuses = base.filter((c) => c.type === 'defuse');
  const baseOthers = base.filter((c) => c.type !== 'exploding' && c.type !== 'defuse');

  const implodings = implodingPack.filter((c) => c.type === 'imploding');
  const implodingOthers = implodingPack.filter((c) => c.type !== 'imploding');
  const streakingExplodings = streakingPack.filter((c) => c.type === 'exploding');
  const streakingOthers = streakingPack.filter((c) => c.type !== 'exploding');
  const customDeferred = customPack.filter((c) => EXCLUDE_FROM_STARTING_HAND.has(c.type));
  const customDealable = customPack.filter((c) => !EXCLUDE_FROM_STARTING_HAND.has(c.type));

  const firstShuffle = shuffle(
    [
      ...baseOthers,
      ...implodingOthers,
      ...streakingOthers,
      ...barkingPack,
      ...zombiePack,
      ...customDealable,
    ],
    seed,
  );
  let rng = firstShuffle.seed;
  const remaining = firstShuffle.arr;

  const players: Player[] = playerInfos.map((info) => {
    const hand = remaining.splice(0, 7);
    hand.push(defuses.shift()!);
    return {
      id: info.id,
      name: info.name,
      hand,
      alive: true,
    };
  });

  const extraDefuseCount = n <= 3 ? 2 : 6 - n;
  const allExplodings = [...baseExplodings, ...streakingExplodings];
  const rawBombCount = options?.bombCount;
  const targetBombs =
    typeof rawBombCount === 'number' &&
    Number.isInteger(rawBombCount) &&
    rawBombCount >= 1
      ? Math.min(20, rawBombCount)
      : useStreaking
        ? n
        : n - 1;
  const explodingNeeded = useImploding
    ? Math.max(0, targetBombs - implodings.length)
    : targetBombs;
  const pickedExplodings = allExplodings.slice(0, explodingNeeded);
  while (pickedExplodings.length < explodingNeeded) {
    pickedExplodings.push({ id: nextId++, type: 'exploding' });
  }
  const bombs: Card[] = useImploding
    ? [...implodings, ...pickedExplodings]
    : pickedExplodings;

  const deckPool: Card[] = [
    ...remaining,
    ...defuses.slice(0, extraDefuseCount),
    ...bombs,
    ...customDeferred,
  ];

  const finalShuffle = shuffle(deckPool, rng);
  rng = finalShuffle.seed;

  const enabledPacks: string[] = [];
  if (useImploding) enabledPacks.push('Imploding');
  if (useStreaking) enabledPacks.push('Streaking');
  if (useBarking) enabledPacks.push('Barking');
  if (useZombie) enabledPacks.push('Zombie');
  if (useCustom) enabledPacks.push('Võ Lâm Custom');

  return {
    players,
    deck: finalShuffle.arr,
    discard: [],
    turnIndex: 0,
    turnsRemaining: 1,
    direction: 1,
    phase: { kind: 'play' },
    rng,
    ...(useZombie ? { zombieEnabled: true } : {}),
    ...(towerStashPool ? { towerStashPool } : {}),
    log: [
      enabledPacks.length > 0
        ? `Ván mới bắt đầu với ${n} người chơi (${enabledPacks.join(' + ')})`
        : `Ván mới bắt đầu với ${n} người chơi`,
    ],
  };
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: Action,
): ActionResult {
  if (state.phase.kind === 'over') {
    return fail('Ván đấu đã kết thúc');
  }

  const nextState = structuredClone(state);
  const actor = findPlayer(nextState, playerId);
  if (!actor) {
    return fail('Người chơi không tồn tại');
  }

  if (!actor.alive) {
    const allowedDead =
      ((action.type === 'nope' || action.type === 'clairvoyance') &&
        Boolean(nextState.zombieEnabled)) ||
      (action.type === 'submitGarbage' &&
        nextState.phase.kind === 'garbage' &&
        nextState.phase.pendingPlayerIds.includes(actor.id));
    if (!allowedDead) {
      return fail('Bạn đã bị loại');
    }
  }

  switch (action.type) {
    case 'play':
      return handlePlay(nextState, actor, action);
    case 'nope':
      return handleNope(nextState, actor, action.cardId);
    case 'draw':
      return handleDraw(nextState, actor);
    case 'giveFavor':
      return handleGiveFavor(nextState, actor, action.cardId);
    case 'placeExploding':
      return handlePlaceBomb(
        nextState,
        actor,
        action.position,
        'defuse',
        action.revivePlayerId,
        action.luckyTargetId,
        action.sacrificeCardIds,
      );
    case 'placeImploding':
      return handlePlaceBomb(nextState, actor, action.position, 'placeImploding');
    case 'reorderFuture':
      return handleReorderFuture(nextState, actor, action.cardIds);
    case 'submitGarbage':
      return handleSubmitGarbage(nextState, actor, action.cardId);
    case 'submitPotluck':
      return handleSubmitPotluck(nextState, actor, action.cardId);
    case 'placeBury':
      return handlePlaceBury(nextState, actor, action.position);
    case 'resolveDigDeeper':
      return handleResolveDigDeeper(nextState, actor, action.keep);
    case 'submitFeedDead':
      return handleSubmitFeedDead(nextState, actor, action.cardId);
    case 'clairvoyance':
      return handleClairvoyance(nextState, actor, action.cardId);
    case 'instantDraw':
      return handleInstantDraw(nextState, actor, action.cardId);
    case 'lootCorpse':
      return handleLootCorpse(nextState, actor, action.cardId);
    case 'counterSteal':
      return handleCounterSteal(nextState, actor, action.cardId);
    case 'resolveChoiceTrap':
      return handleResolveChoiceTrap(nextState, actor, action.choice);
    case 'resolveDrawThreeBottom':
      return handleResolveDrawThreeBottom(nextState, actor, action.bottomCardId);
    case 'resolveGreedyTrade':
      return handleResolveGreedyTrade(nextState, actor, action.cardIds);
    case 'resolveGuardedSteal':
      return handleResolveGuardedSteal(nextState, actor, action.protectCardIds);
    case 'resolveNoDefuseFuture':
      return handleResolveNoDefuseFuture(nextState, actor, action.discardCardIds);
    case 'resolveHandLimit':
      return handleResolveHandLimit(nextState, actor, action.discardCardIds);
    case 'resolveRescue':
      return handleResolveRescue(nextState, actor, action.targetId);
  }
}

function getCloneableDiscardKind(state: GameState): PendingKind | null {
  const top = state.discard[state.discard.length - 1];
  if (
    !top ||
    UNCLONABLE_CARD_TYPES.has(top.type) ||
    !SINGLE_ACTION_TYPES.has(top.type)
  ) {
    return null;
  }
  return top.type as PendingKind;
}

function handlePlayTower(state: GameState, actor: Player, card: Card): ActionResult {
  takeCardFromHand(actor.hand, card.id);
  state.discard.push(card);
  actor.towerStash = [...(actor.towerStash ?? []), ...(state.towerStashPool ?? [])];
  delete state.towerStashPool;
  clearOwnerReveal(state, actor.id);
  recordEvent(state, {
    kind: 'effect',
    effect: 'towerOfPower',
    actorId: actor.id,
    targetIds: [actor.id],
    label: `${actor.towerStash.length} lá`,
  });
  state.log.push(
    `${actor.name} đội Tháp Quyền Lực (bảo vệ bởi ${actor.towerStash.length} lá dự trữ)!`,
  );
  return { ok: true, state };
}

function pickRandomTarget(
  state: GameState,
  actorId: string,
  aliveRequired: boolean,
): Player | undefined {
  const pool = state.players.filter(
    (p) => p.id !== actorId && (aliveRequired ? p.alive : !p.alive),
  );
  if (pool.length === 0) return undefined;
  const r = next(state.rng);
  state.rng = r.seed;
  return pool[Math.floor(r.value * pool.length)];
}

function handleBlindPlay(
  state: GameState,
  actor: Player,
  action: Extract<Action, { type: 'play' }>,
): ActionResult {
  if (action.cardIds.length !== 1) {
    return fail('Đang bị mù bài, chỉ được đánh từng 1 lá ngẫu nhiên');
  }
  const peekCard = actor.hand.find((c) => c.id === action.cardIds[0]);
  if (!peekCard) {
    return fail('Không có lá bài này trên tay');
  }

  if (peekCard.type === 'towerOfPower') {
    return handlePlayTower(state, actor, peekCard);
  }

  const card = takeCardFromHand(actor.hand, action.cardIds[0])!;
  clearOwnerReveal(state, actor.id);

  if (card.type === 'exploding') {
    triggerExploding(state, actor, card, false);
    return { ok: true, state };
  }

  let effectiveKind: PendingKind | null = SINGLE_ACTION_TYPES.has(card.type)
    ? (card.type as PendingKind)
    : null;
  if (card.type === 'clone') {
    effectiveKind = getCloneableDiscardKind(state);
  }

  state.discard.push(card);

  if (!effectiveKind) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES[card.type]} — lá bài bị bỏ phí!`);
    enforceStreakingLimit(state, actor, false);
    return { ok: true, state };
  }

  if (effectiveKind === 'bury' && actor.illTakeThatBy) {
    state.log.push(
      `${actor.name} đánh mù Chôn Bài nhưng đang bị gắn Tớ Lấy Lá Đó — bị bỏ phí!`,
    );
    return { ok: true, state };
  }

  if (
    state.activeEnvironment?.card.type === 'envFrozenSanctum' &&
    isStealBlockedKind(effectiveKind)
  ) {
    state.log.push(
      `🧊 ${actor.name} đánh mù trúng ${CARD_NAMES[card.type]} nhưng ${CARD_NAMES.envFrozenSanctum} đang cấm cướp bài — bị hóa giải!`,
    );
    return { ok: true, state };
  }

  let target: Player | undefined;
  if (ALIVE_TARGET_KINDS.has(effectiveKind)) {
    const requested =
      action.targetId && action.targetId !== actor.id
        ? findPlayer(state, action.targetId)
        : undefined;
    target = requested && requested.alive ? requested : pickRandomTarget(state, actor.id, true);
    if (effectiveKind === 'illTakeThat' && target?.illTakeThatBy) {
      const eligible = state.players.filter(
        (p) => p.alive && p.id !== actor.id && !p.illTakeThatBy,
      );
      if (eligible.length === 0) {
        state.log.push(`${actor.name} đánh mù Tớ Lấy Lá Đó nhưng không có mục tiêu hợp lệ!`);
        return { ok: true, state };
      }
      const r = next(state.rng);
      state.rng = r.seed;
      target = eligible[Math.floor(r.value * eligible.length)];
    }
  } else if (DEAD_TARGET_KINDS.has(effectiveKind)) {
    target = pickRandomTarget(state, actor.id, false);
    if (!target) {
      state.log.push(`${actor.name} đánh mù Nuôi Xác Sống nhưng chưa có ai chết!`);
      return { ok: true, state };
    }
  }

  const pending: PendingAction = {
    actorId: actor.id,
    cards: [card],
    kind: effectiveKind,
    ...(target ? { targetId: target.id } : {}),
  };
  state.phase = { kind: 'nope', action: pending, nopes: 0 };
  state.log.push(describePlay(actor.name, effectiveKind, [card], target?.name));
  return { ok: true, state };
}

function handlePlay(
  state: GameState,
  actor: Player,
  action: Extract<Action, { type: 'play' }>,
): ActionResult {
  if (state.phase.kind !== 'play') {
    return fail('Không thể đánh bài ở trạng thái hiện tại');
  }
  const current = state.players[state.turnIndex];
  if (!current || current.id !== actor.id) {
    return fail('Chưa tới lượt của bạn');
  }

  if (actor.blind) {
    return handleBlindPlay(state, actor, action);
  }

  if (action.cardIds.length === 0) {
    return fail('Chưa chọn lá bài nào');
  }
  if (new Set(action.cardIds).size !== action.cardIds.length) {
    return fail('Danh sách lá bài bị trùng');
  }

  const cards: Card[] = [];
  for (const cardId of action.cardIds) {
    const found = actor.hand.find((c) => c.id === cardId);
    if (!found) {
      return fail('Không có lá bài này trên tay');
    }
    cards.push(found);
  }

  if (cards.length === 1 && cards[0].type === 'towerOfPower') {
    return handlePlayTower(state, actor, cards[0]);
  }

  let kind: PendingKind | null;
  if (cards.length === 1 && cards[0].type === 'clone') {
    kind = getCloneableDiscardKind(state);
    if (!kind) {
      return fail('Không thể Nhân Bản lá trên cùng chồng bỏ');
    }
  } else {
    kind = classifyPlay(cards);
  }

  if (!kind) {
    return fail('Lá bài hoặc bộ bài đánh ra không hợp lệ');
  }

  // Condition checks for Tuyệt Cảnh (no defuse) and Tàn Thủ (< 4 cards) BEFORE removing cards
  if (cards.length === 1 && NO_DEFUSE_REQUIRED_TYPES.has(cards[0].type) && hasAnyDefuse(actor)) {
    return fail('Hệ Tuyệt Cảnh chỉ đánh được khi trên tay không có lá Gỡ Bom nào');
  }
  if (cards.length === 1 && LOW_HAND_REQUIRED_TYPES.has(cards[0].type) && !isLowHand(actor)) {
    return fail('Hệ Tàn Thủ chỉ đánh được khi trên tay có ít hơn 4 lá bài');
  }

  const isEnvPlay =
    cards.length === 1 &&
    (ENVIRONMENT_TYPES.has(cards[0].type) ||
      (cards[0].type === 'clone' && ENVIRONMENT_TYPES.has(kind as CardType)));
  if (
    state.activeEnvironment?.card.type === 'envSilentValley' &&
    !isEnvPlay &&
    (state.turnActionCardsPlayed ?? 0) >= 1
  ) {
    return fail('Tĩnh Tâm Cốc: mỗi lượt chỉ được đánh tối đa 1 lá hành động (trừ lá Môi Trường)');
  }

  if (
    state.activeEnvironment?.card.type === 'envFrozenSanctum' &&
    isStealBlockedKind(kind)
  ) {
    return fail('Hàn Băng Tuyệt Địa: đang cấm toàn bộ hành động cướp bài và xin bài');
  }

  if (kind === 'bury' && actor.illTakeThatBy) {
    return fail('Không thể đánh Chôn Bài khi đang bị gắn Tớ Lấy Lá Đó');
  }

  // Tax check for Huyết Lệ Đoạn Nhai (envDiscardTax)
  const needsTax =
    state.activeEnvironment?.card.type === 'envDiscardTax' &&
    !(cards.length === 1 && TAX_EXEMPT_CARD_TYPES.has(cards[0].type));
  let taxCard: Card | undefined;
  if (needsTax) {
    if (action.taxDiscardCardId === undefined) {
      return fail('Huyết Lệ Đoạn Nhai: cần chọn thêm 1 lá bài khác để nộp thuế');
    }
    if (action.cardIds.includes(action.taxDiscardCardId)) {
      return fail('Lá nộp thuế không được trùng với lá đang đánh');
    }
    taxCard = actor.hand.find((c) => c.id === action.taxDiscardCardId);
    if (!taxCard) {
      return fail('Lá nộp thuế không có trên tay');
    }
    if (taxCard.type === 'exploding') {
      return fail('Không thể chọn Mèo Nổ làm lá nộp thuế');
    }
  }

  let tradeCard: Card | undefined;
  if (kind === 'greedyTrade') {
    if (action.tradeCardId === undefined) {
      return fail('Dục Hỏa Tham Lang: cần chọn 1 lá bài khác trên tay để trao cho đối thủ');
    }
    if (
      action.cardIds.includes(action.tradeCardId) ||
      action.tradeCardId === action.taxDiscardCardId
    ) {
      return fail('Lá trao đổi không được trùng với lá đang đánh hoặc nộp thuế');
    }
    tradeCard = actor.hand.find((c) => c.id === action.tradeCardId);
    if (!tradeCard) {
      return fail('Không tìm thấy lá bài trao đổi trên tay');
    }
  }

  if (kind === 'lowHandSkip') {
    const remainingAfterPlay =
      actor.hand.length - action.cardIds.length - (taxCard ? 1 : 0);
    if (remainingAfterPlay < 1) {
      return fail('Đạp Tuyết Vô Ngân cần còn ít nhất 1 lá khác trên tay để đốt');
    }
  }

  let target: Player | undefined;
  if (ALIVE_TARGET_KINDS.has(kind)) {
    if (!action.targetId) {
      return fail('Cần chọn người chơi mục tiêu');
    }
    if (action.targetId === actor.id) {
      return fail('Không thể chọn chính mình làm mục tiêu');
    }
    target = findPlayer(state, action.targetId);
    if (!target || !target.alive) {
      return fail('Người chơi mục tiêu không hợp lệ');
    }
    if (kind === 'illTakeThat' && target.illTakeThatBy) {
      return fail('Người chơi này đã bị gắn Tớ Lấy Lá Đó');
    }
  } else if (DEAD_TARGET_KINDS.has(kind)) {
    if (!action.targetId) {
      return fail('Cần chọn 1 người chơi đã chết');
    }
    target = findPlayer(state, action.targetId);
    if (!target || target.alive) {
      return fail('Cần chọn 1 người chơi đã chết');
    }
  }

  if (kind === 'triple' || kind === 'five') {
    if (!action.namedType || !VALID_CARD_TYPES.has(action.namedType)) {
      return fail('Cần chọn loại bài muốn lấy');
    }
    if (
      kind === 'five' &&
      (action.namedType === 'exploding' || action.namedType === 'imploding')
    ) {
      return fail('Không thể lấy Mèo Nổ hoặc Mèo Sập Nguồn từ chồng bỏ');
    }
  }

  if (taxCard) {
    const removedTax = takeCardFromHand(actor.hand, taxCard.id);
    if (removedTax) {
      state.discard.push(removedTax);
      state.log.push(`🩸 ${actor.name} nộp 1 lá thuế (${CARD_NAMES[removedTax.type]}) cho Huyết Lệ Đoạn Nhai`);
    }
  }

  for (const cardId of action.cardIds) {
    const removed = takeCardFromHand(actor.hand, cardId)!;
    state.discard.push(removed);
  }

  if (!isEnvPlay) {
    state.turnActionCardsPlayed = (state.turnActionCardsPlayed ?? 0) + 1;
  }

  const clampedDrawCount =
    kind === 'noDefuseAttack'
      ? Math.max(1, Math.min(5, Math.floor(action.drawCount ?? 3)))
      : undefined;

  const pending: PendingAction = {
    actorId: actor.id,
    cards,
    kind,
    ...(target ? { targetId: target.id } : {}),
    ...(kind === 'triple' || kind === 'five' ? { namedType: action.namedType } : {}),
    ...(kind === 'divinePower' ? { divineMode: action.divineMode ?? 'attack3' } : {}),
    ...(clampedDrawCount !== undefined ? { drawCount: clampedDrawCount } : {}),
    ...(tradeCard ? { tradeCardId: tradeCard.id } : {}),
  };

  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'nope', action: pending, nopes: 0, nopeTier: 0 };
  state.log.push(describePlay(actor.name, kind, cards, target?.name, action.namedType));
  enforceStreakingLimit(state, actor, false);
  return { ok: true, state };
}

function handleNope(state: GameState, actor: Player, cardId: number): ActionResult {
  if (actor.blind) {
    return fail('Đang bị mù bài, không thể đánh phản ứng');
  }
  if (state.activeEnvironment?.card.type === 'envSilentValley') {
    return fail('Vô Thanh Cốc đang kích hoạt — không thể dùng lá phản ứng Không!');
  }
  const card = actor.hand.find((c) => c.id === cardId);
  if (!card) {
    return fail('Không có lá bài phản ứng này trên tay');
  }

  // Low-Hand Nope++ (Diệt Thế Đẩu Chuyển) can even cancel a Defuse phase!
  if (state.phase.kind === 'defuse') {
    if (card.type !== 'lowHandNope') {
      return fail('Chỉ Tàn Thủ: Diệt Thế Đẩu Chuyển (Nope++) mới chặn được pha Gỡ Bom');
    }
    if (!isLowHand(actor)) {
      return fail('Hệ Tàn Thủ chỉ đánh được khi trên tay có ít hơn 4 lá');
    }
    takeCardFromHand(actor.hand, cardId);
    state.discard.push(card);
    const victim = findPlayer(state, state.phase.playerId);
    const bomb = state.phase.card;
    const endsTurn = state.phase.endsTurn;
    const resumeGarbage = state.phase.resumeGarbage;
    recordEvent(state, {
      kind: 'effect',
      effect: 'nope',
      actorId: actor.id,
      targetIds: [state.phase.playerId],
      label: 'NOPE++ HỦY GỠ BOM!',
      cardType: 'lowHandNope',
    });
    state.log.push(`🌌 ${actor.name} đánh ${CARD_NAMES.lowHandNope} HỦY pha Gỡ Bom của ${victim?.name ?? ''}!`);
    if (victim && victim.alive) {
      triggerExploding(state, victim, bomb, endsTurn, resumeGarbage);
    } else {
      state.phase = { kind: 'play' };
    }
    return { ok: true, state };
  }

  if (state.phase.kind !== 'nope') {
    return fail('Hiện không trong khung chờ phản ứng');
  }

  // Càn Khôn Đại Na Di (reflect): bounces a targeted pending action back to its caster!
  if (card.type === 'reflect') {
    if (state.phase.action.targetId !== actor.id) {
      return fail('Càn Khôn Đại Na Di chỉ phản đòn khi đối thủ đang nhắm trực tiếp vào bạn');
    }
    if ((state.phase.nopeTier ?? 0) >= 3) {
      return fail('Không thể phản đòn sau khi đã bị Diệt Thế Đẩu Chuyển chặn');
    }
    takeCardFromHand(actor.hand, cardId);
    state.discard.push(card);
    const originalActor = state.phase.action.actorId;
    state.phase.action = {
      ...state.phase.action,
      actorId: actor.id,
      targetId: originalActor,
    };
    state.phase.nopes = 0;
    state.phase.nopeTier = 0;
    recordEvent(state, {
      kind: 'effect',
      effect: 'reflect',
      actorId: actor.id,
      targetIds: [originalActor],
      label: 'PHẢN ĐÒN!',
      cardType: 'reflect',
    });
    state.log.push(`🪞 ${actor.name} dùng ${CARD_NAMES.reflect} phản ngược chiêu lại!`);
    return { ok: true, state };
  }

  const currentTier = state.phase.nopeTier ?? 0;
  let playedTier: 1 | 2 | 3;

  if (card.type === 'lowHandNope') {
    if (!isLowHand(actor)) {
      return fail('Hệ Tàn Thủ chỉ đánh được khi trên tay có ít hơn 4 lá');
    }
    playedTier = 3;
  } else if (card.type === 'noDefuseNope') {
    if (hasAnyDefuse(actor)) {
      return fail('Hệ Tuyệt Cảnh chỉ đánh được khi trên tay không có Gỡ Bom');
    }
    if (currentTier >= 2) {
      return fail('Không thể đánh đè lên lá chặn cấp cao hơn hoặc ngang cấp khóa');
    }
    playedTier = 2;
  } else if (card.type === 'counterNope') {
    if (state.phase.nopes === 0) {
      return fail('Tuyệt Chuyển Tinh Di chỉ dùng để chặn lá Không! của đối thủ');
    }
    if (currentTier >= 2) {
      return fail('Không thể chặn lá Không+ hoặc Không++');
    }
    playedTier = 2;
  } else if (card.type === 'nope' || card.type === 'divinePower') {
    if (currentTier >= 2) {
      return fail('Lá phản ứng hiện tại không thể bị Không! thông thường chặn lại');
    }
    playedTier = 1;
  } else {
    return fail('Lá bài này không phải lá phản ứng Không!');
  }

  takeCardFromHand(actor.hand, cardId);
  state.discard.push(card);
  state.phase.nopes += 1;
  state.phase.nopeTier = playedTier;
  clearOwnerReveal(state, actor.id);
  recordEvent(state, {
    kind: 'effect',
    effect: 'nope',
    actorId: actor.id,
    targetIds: [state.phase.action.actorId],
    label:
      playedTier === 3
        ? 'NOPE++ TỐI THƯỢNG!'
        : playedTier === 2
          ? CARD_NAMES[card.type]
          : `Lần ${state.phase.nopes}`,
    cardType: card.type,
  });
  state.log.push(`${actor.name} đánh ${CARD_NAMES[card.type]} (lần ${state.phase.nopes}) — 💡 ${CARD_SUMMARIES[card.type] ?? 'Chặn hành động hiện tại'}`);
  return { ok: true, state };
}

function handleClairvoyance(
  state: GameState,
  actor: Player,
  cardId: number,
): ActionResult {
  if (actor.blind) {
    return fail('Đang bị mù bài, không thể dùng Thấu Thị');
  }
  if (state.phase.kind !== 'defuse' && state.phase.kind !== 'placeImploding') {
    return fail('Chỉ dùng được Thấu Thị khi người khác đang nhét Mèo Nổ');
  }
  if (state.phase.playerId === actor.id) {
    return fail('Bạn đang là người tự nhét bài');
  }

  const card = actor.hand.find((c) => c.id === cardId);
  if (!card || card.type !== 'clairvoyance') {
    return fail('Cần có lá Thấu Thị trên tay');
  }

  takeCardFromHand(actor.hand, cardId);
  state.discard.push(card);

  const watchers = state.phase.watchers ?? [];
  if (!watchers.includes(actor.id)) {
    watchers.push(actor.id);
  }
  state.phase.watchers = watchers;
  clearOwnerReveal(state, actor.id);
  recordEvent(state, {
    kind: 'effect',
    effect: 'clairvoyance',
    actorId: actor.id,
    targetIds: [state.phase.playerId],
  });
  state.log.push(`${actor.name} dùng Thấu Thị nhìn lén vị trí nhét bom!`);
  return { ok: true, state };
}

function handleDraw(state: GameState, actor: Player): ActionResult {
  if (state.phase.kind !== 'play') {
    return fail('Không thể rút bài lúc này');
  }
  const current = state.players[state.turnIndex];
  if (!current || current.id !== actor.id) {
    return fail('Chưa tới lượt của bạn');
  }
  if (state.deck.length === 0) {
    return fail('Chồng bài đã hết');
  }

  clearOwnerReveal(state, actor.id);
  const drawTarget =
    state.activeEnvironment?.card.type === 'envTripleDraw'
      ? Math.min(3, state.deck.length)
      : 1;
  state.pendingEndTurnDraws = drawTarget;

  while ((state.pendingEndTurnDraws ?? 0) > 0 && state.deck.length > 0 && state.phase.kind === 'play') {
    const drawn = popCardFromDeck(state, 'normal')!;
    const isLast = (state.pendingEndTurnDraws ?? 1) <= 1;
    const outcome = resolveDrawnCard(state, actor, drawn, isLast);
    if (outcome === 'stopped') {
      state.pendingEndTurnDraws = 0;
      break;
    }
    if (outcome === 'extraDraw') {
      // Qi Dispersion with < 2 cards forces an extra draw without completing the turn
      state.pendingEndTurnDraws = (state.pendingEndTurnDraws ?? 1);
      continue;
    }
    state.pendingEndTurnDraws = Math.max(0, (state.pendingEndTurnDraws ?? 1) - 1);
  }
  return { ok: true, state };
}

function handleGiveFavor(state: GameState, victim: Player, cardId: number): ActionResult {
  if (state.phase.kind !== 'favor') {
    return fail('Hiện không có yêu cầu Xin Xỏ');
  }
  if (state.phase.victimId !== victim.id) {
    return fail('Bạn không phải người bị Xin Xỏ');
  }

  const card = takeCardFromHand(victim.hand, cardId);
  if (!card) {
    return fail('Không có lá bài này trên tay');
  }

  const actor = findPlayer(state, state.phase.actorId);
  if (!actor) {
    return fail('Người yêu cầu không tồn tại');
  }

  actor.hand.push(card);
  clearOwnerReveal(state, victim.id);
  state.phase = { kind: 'play' };
  recordEvent(state, {
    kind: 'steal',
    fromId: victim.id,
    toId: actor.id,
    source: 'favor',
    cardType: card.type,
  });
  pushScopedLog(
    state,
    `${victim.name} đưa 1 lá bài cho ${actor.name} — 💡 Xử lý yêu cầu ${CARD_NAMES.favor}`,
    {
      [victim.id]: ` — 🃏 Bạn đã đưa: [${CARD_NAMES[card.type]}]`,
      [actor.id]: ` — 🃏 Bạn nhận được: [${CARD_NAMES[card.type]}]`,
    },
  );
  if (!enforceStreakingLimit(state, victim, false)) {
    enforceStreakingLimit(state, actor, false);
  }
  return { ok: true, state };
}

function handlePlaceBomb(
  state: GameState,
  actor: Player,
  position: number,
  expectedKind: 'defuse' | 'placeImploding',
  revivePlayerId?: string,
  luckyTargetId?: string,
  sacrificeCardIds?: number[],
): ActionResult {
  if (state.phase.kind !== expectedKind) {
    return fail(
      expectedKind === 'defuse'
        ? 'Hiện không ở bước nhét Mèo Nổ'
        : 'Hiện không ở bước nhét Mèo Sập Nguồn',
    );
  }
  if (state.phase.playerId !== actor.id) {
    return fail('Bạn không phải người đang đặt lại bài');
  }
  if (!Number.isInteger(position) || position < 0 || position > state.deck.length) {
    return fail('Vị trí nhét bài không hợp lệ');
  }

  const phase = state.phase;
  if (phase.kind === 'defuse' && phase.mustRevive) {
    const deadTarget = revivePlayerId ? findPlayer(state, revivePlayerId) : undefined;
    if (!deadTarget || deadTarget.alive) {
      return fail('Cần chọn 1 người chơi đã chết để hồi sinh');
    }
    deadTarget.alive = true;
    recordEvent(state, {
      kind: 'effect',
      effect: 'revive',
      actorId: actor.id,
      targetIds: [deadTarget.id],
      cardType: 'zombieKitten',
    });
    state.log.push(`${actor.name} hồi sinh ${deadTarget.name} bằng Mèo Xác Sống!`);
  }

  if (phase.kind === 'defuse' && phase.defuseVariant === 'luckyDefuse' && phase.defuseCard) {
    const recipient =
      (luckyTargetId && luckyTargetId !== actor.id ? findPlayer(state, luckyTargetId) : undefined) ??
      pickRandomTarget(state, actor.id, true);
    if (recipient && recipient.alive) {
      recipient.hand.push(phase.defuseCard);
      state.log.push(`🍀 ${actor.name} trao lại ${CARD_NAMES.luckyDefuse} cho ${recipient.name}!`);
    } else {
      state.discard.push(phase.defuseCard);
    }
  }

  if (phase.kind === 'defuse' && phase.defuseVariant === 'sacrificeDefuse') {
    const chosen = sacrificeCardIds ?? [];
    const sacrificedCards: Card[] = [];
    for (const cid of new Set(chosen)) {
      if (sacrificedCards.length >= 2) break;
      const taken = takeCardFromHand(actor.hand, cid);
      if (taken) {
        state.discard.push(taken);
        sacrificedCards.push(taken);
      }
    }
    while (sacrificedCards.length < 2 && actor.hand.length > 0) {
      const r = next(state.rng);
      state.rng = r.seed;
      const idx = Math.floor(r.value * actor.hand.length);
      const removed = removeCardAt(actor.hand, idx);
      state.discard.push(removed);
      sacrificedCards.push(removed);
    }
    pushScopedLog(
      state,
      `🩸 ${actor.name} hy sinh ${sacrificedCards.length} lá (${formatCardList(sacrificedCards)}) để hoàn tất ${CARD_NAMES.sacrificeDefuse}!`,
      sacrificedCards.length > 0 ? { [actor.id]: ` — 🃏 Đã bỏ: [${formatCardList(sacrificedCards)}]` } : undefined,
    );
  }

  state.deck.splice(position, 0, phase.card);
  clearOwnerReveal(state, actor.id);

  if (phase.watchers && phase.watchers.length > 0) {
    state.bombPeek = {
      watcherIds: [...phase.watchers],
      position,
      deckLength: state.deck.length,
    };
  }

  state.log.push(
    phase.kind === 'defuse'
      ? `${actor.name} bí mật nhét lại Mèo Nổ vào chồng bài`
      : `${actor.name} đã nhét lại Mèo Sập Nguồn (ngửa) vào chồng bài`,
  );

  // Phượng Hoàng Niết Bàn (lowHandDefuse): draw 4 safe cards (returning any bombs randomly to deck)
  if (phase.kind === 'defuse' && phase.defuseVariant === 'lowHandDefuse') {
    let drawnSafe = 0;
    const returnedBombs: Card[] = [];
    for (let i = 0; i < 4 && state.deck.length > 0; i++) {
      const c = popCardFromDeck(state, 'normal')!;
      if (isBombType(c.type)) {
        returnedBombs.push(c);
      } else {
        actor.hand.push(c);
        drawnSafe += 1;
      }
    }
    for (const b of returnedBombs) {
      const r = next(state.rng);
      state.rng = r.seed;
      const pos = Math.floor(r.value * (state.deck.length + 1));
      state.deck.splice(pos, 0, b);
    }
    state.log.push(`🐦‍🔥 ${actor.name} hồi phục ${drawnSafe} lá an toàn nhờ ${CARD_NAMES.lowHandDefuse}!`);
  }

  if (phase.kind === 'defuse' && phase.resumeGarbage) {
    resumeOrFinishGarbage(state, phase.resumeGarbage);
    return { ok: true, state };
  }

  state.phase = { kind: 'play' };
  if (phase.endsTurn !== false) {
    finishOneTurn(state);
  }
  return { ok: true, state };
}

function handleInstantDraw(state: GameState, actor: Player, cardId: number): ActionResult {
  if (actor.blind) return fail('Đang bị mù bài, không thể dùng Tốc Thủ Thám Nang');
  const card = actor.hand.find((c) => c.id === cardId && c.type === 'instantDraw');
  if (!card) return fail('Cần có lá Tốc Thủ Thám Nang trên tay');
  if (state.deck.length === 0) return fail('Chồng bài đã hết');

  takeCardFromHand(actor.hand, cardId);
  state.discard.push(card);
  recordEvent(state, {
    kind: 'effect',
    effect: 'customSkill',
    actorId: actor.id,
    targetIds: [actor.id],
    cardType: 'instantDraw',
  });
  const drawn = popCardFromDeck(state, 'normal')!;
  deliverDrawnToPlayer(state, actor, drawn, false, `⚡ ${actor.name} dùng ${CARD_NAMES.instantDraw} rút ngay 1 lá!`);
  return { ok: true, state };
}

function handleLootCorpse(state: GameState, actor: Player, cardId: number): ActionResult {
  if (actor.blind) return fail('Đang bị mù bài, không thể dùng Thừa Hỏa Đả Kiếp');
  if (state.activeEnvironment?.card.type === 'envFrozenSanctum') {
    return fail('Hàn Băng Tuyệt Địa: đang cấm toàn bộ hành động cướp bài');
  }
  const card = actor.hand.find((c) => c.id === cardId && c.type === 'lootCorpse');
  if (!card) return fail('Cần có lá Thừa Hỏa Đả Kiếp trên tay');
  if (!state.recentCorpse || state.recentCorpse.cards.length === 0) {
    return fail('Hiện không có người vừa nổ tung còn bài để cướp');
  }
  if (state.recentCorpse.lootedBy.includes(actor.id)) {
    return fail('Bạn đã cướp xác nạn nhân này rồi');
  }

  takeCardFromHand(actor.hand, cardId);
  state.discard.push(card);
  state.recentCorpse.lootedBy.push(actor.id);
  const stolenCount = Math.min(2, state.recentCorpse.cards.length);
  const lootedCards: Card[] = [];
  for (let i = 0; i < stolenCount; i++) {
    const r = next(state.rng);
    state.rng = r.seed;
    const idx = Math.floor(r.value * state.recentCorpse.cards.length);
    const [stolen] = state.recentCorpse.cards.splice(idx, 1);
    actor.hand.push(stolen);
    lootedCards.push(stolen);
  }
  recordEvent(state, {
    kind: 'effect',
    effect: 'customSkill',
    actorId: actor.id,
    targetIds: [state.recentCorpse.victimId],
    label: `CƯỚP ${stolenCount} LÁ!`,
    cardType: 'lootCorpse',
  });
  pushScopedLog(
    state,
    `🦅 ${actor.name} dùng ${CARD_NAMES.lootCorpse} cướp ${stolenCount} lá từ nạn nhân vừa nổ — 💡 ${CARD_SUMMARIES.lootCorpse}`,
    {
      [actor.id]: ` — 🃏 Đã lấy: [${formatCardList(lootedCards)}]`,
      [state.recentCorpse.victimId]: ` — 🃏 Đã mất khỏi tay: [${formatCardList(lootedCards)}]`,
    },
  );
  enforceStreakingLimit(state, actor, false);
  return { ok: true, state };
}

function handleCounterSteal(state: GameState, actor: Player, cardId: number): ActionResult {
  if (actor.blind) return fail('Đang bị mù bài, không thể dùng Tương Kế Tựu Kế');
  if (state.activeEnvironment?.card.type === 'envFrozenSanctum') {
    return fail('Hàn Băng Tuyệt Địa: đang cấm toàn bộ hành động cướp bài');
  }
  const card = actor.hand.find((c) => c.id === cardId && c.type === 'counterSteal');
  if (!card) return fail('Cần có lá Tương Kế Tựu Kế trên tay');
  if (!state.recentSteal || state.recentSteal.victimId !== actor.id || state.recentSteal.countered) {
    return fail('Chỉ kích hoạt ngay sau khi bạn vừa bị ai đó cướp bài');
  }
  const thief = findPlayer(state, state.recentSteal.thiefId);
  if (!thief || !thief.alive) return fail('Kẻ vừa trộm không còn sống');

  takeCardFromHand(actor.hand, cardId);
  state.discard.push(card);
  state.recentSteal.countered = true;

  let taken = 0;
  const stolenCards: Card[] = [];
  for (let i = 0; i < 2 && thief.hand.length > 0; i++) {
    const r = next(state.rng);
    state.rng = r.seed;
    const idx = Math.floor(r.value * thief.hand.length);
    const cardTaken = removeCardAt(thief.hand, idx);
    actor.hand.push(cardTaken);
    stolenCards.push(cardTaken);
    taken += 1;
  }
  recordEvent(state, {
    kind: 'effect',
    effect: 'customSkill',
    actorId: actor.id,
    targetIds: [thief.id],
    label: `TRỘM LẠI ${taken} LÁ!`,
    cardType: 'counterSteal',
  });
  pushScopedLog(
    state,
    `🪤 ${actor.name} dùng ${CARD_NAMES.counterSteal} cướp ngược ${taken} lá từ ${thief.name} — 💡 Phản trộm lấy lại 2 lá!`,
    {
      [thief.id]: ` — 🃏 Bạn bị cướp lại: [${formatCardList(stolenCards)}]`,
      [actor.id]: ` — 🃏 Bạn lấy lại: [${formatCardList(stolenCards)}]`,
    },
  );
  if (!enforceStreakingLimit(state, thief, false)) {
    enforceStreakingLimit(state, actor, false);
  }
  return { ok: true, state };
}

function handleResolveChoiceTrap(
  state: GameState,
  actor: Player,
  choice: 'defuse' | 'discardOthers',
): ActionResult {
  if (state.phase.kind !== 'choiceTrap' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước xử lý Tuyệt Mệnh Cơ Quan');
  }
  const endsTurn = state.phase.endsTurn;
  if (choice === 'defuse') {
    const idx = actor.hand.findIndex((c) => DEFUSE_LIKE_TYPES.has(c.type));
    if (idx === -1) return fail('Bạn không có lá Gỡ Bom nào để bỏ');
    const removed = removeCardAt(actor.hand, idx);
    state.discard.push(removed);
    pushScopedLog(
      state,
      `🕸️ ${actor.name} chọn bỏ 1 lá Gỡ Bom (${CARD_NAMES[removed.type]}) để thoát ${CARD_NAMES.choiceTrap}`,
      { [actor.id]: ` — 🃏 Đã bỏ: [${CARD_NAMES[removed.type]}]` },
    );
  } else {
    const kept: Card[] = [];
    const discarded: Card[] = [];
    for (const c of actor.hand) {
      if (DEFUSE_LIKE_TYPES.has(c.type)) kept.push(c);
      else {
        state.discard.push(c);
        discarded.push(c);
      }
    }
    actor.hand = kept;
    pushScopedLog(
      state,
      `🕸️ ${actor.name} chọn bỏ ${discarded.length} lá thường (giữ Gỡ Bom) vì ${CARD_NAMES.choiceTrap}`,
      discarded.length > 0 ? { [actor.id]: ` — 🃏 Đã mất: [${formatCardList(discarded)}]` } : undefined,
    );
  }
  state.phase = { kind: 'play' };
  if (endsTurn) finishOneTurn(state);
  return { ok: true, state };
}

function handleResolveDrawThreeBottom(
  state: GameState,
  actor: Player,
  bottomCardId: number,
): ActionResult {
  if (state.phase.kind !== 'drawThreeBottom' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước chọn bài Tam Hoa Tụ Đỉnh');
  }
  const idx = state.phase.cards.findIndex((c) => c.id === bottomCardId);
  if (idx === -1) return fail('Lá bài chọn đặt xuống đáy không hợp lệ');

  const cards = [...state.phase.cards];
  const [bottomCard] = cards.splice(idx, 1);
  state.deck.push(bottomCard);
  state.phase = { kind: 'play' };
  state.log.push(`🪷 ${actor.name} đặt 1 lá xuống đáy chồng rút và giữ ${cards.length} lá (${CARD_NAMES.drawThreePutOneBottom})`);

  for (const kept of cards) {
    if (state.phase.kind !== 'play') {
      // If first kept card triggered defuse/trap, hold remaining non-bomb safely or queue
      actor.hand.push(kept);
      continue;
    }
    deliverDrawnToPlayer(state, actor, kept, false);
  }
  return { ok: true, state };
}

function handleResolveGreedyTrade(
  state: GameState,
  victim: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'greedyTrade' || state.phase.victimId !== victim.id) {
    return fail('Hiện không ở bước trao đổi Dục Hỏa Tham Lang');
  }
  const needed = Math.min(state.phase.count, victim.hand.length);
  const uniqueIds = [...new Set(cardIds)];
  if (uniqueIds.length !== needed) {
    return fail(`Cần chọn đúng ${needed} lá bài để đưa lại`);
  }
  const actor = findPlayer(state, state.phase.actorId);
  if (!actor) return fail('Người chơi không tồn tại');

  const givenCards: Card[] = [];
  for (const cid of uniqueIds) {
    const taken = takeCardFromHand(victim.hand, cid);
    if (!taken) return fail('Lá bài không có trên tay');
    actor.hand.push(taken);
    givenCards.push(taken);
  }
  state.recentSteal = { thiefId: actor.id, victimId: victim.id, countered: false };
  state.phase = { kind: 'play' };
  pushScopedLog(
    state,
    `💰 ${victim.name} đưa ${uniqueIds.length} lá cho ${actor.name} (${CARD_NAMES.greedyTrade})`,
    {
      [victim.id]: ` — 🃏 Bạn đã đưa: [${formatCardList(givenCards)}]`,
      [actor.id]: ` — 🃏 Bạn nhận được: [${formatCardList(givenCards)}]`,
    },
  );
  if (!enforceStreakingLimit(state, victim, false)) {
    enforceStreakingLimit(state, actor, false);
  }
  return { ok: true, state };
}

function handleResolveGuardedSteal(
  state: GameState,
  victim: Player,
  protectCardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'guardedSteal' || state.phase.victimId !== victim.id) {
    return fail('Hiện không ở bước giấu bài Minh Tu Sạn Đạo');
  }
  const protectedSet = new Set(protectCardIds.slice(0, 2));
  const actor = findPlayer(state, state.phase.actorId);
  if (!actor) return fail('Người chơi không tồn tại');

  const vulnerable = victim.hand.filter((c) => !protectedSet.has(c.id));
  const stolenCards: Card[] = [];
  for (let i = 0; i < 2 && vulnerable.length > 0; i++) {
    const r = next(state.rng);
    state.rng = r.seed;
    const pickIdx = Math.floor(r.value * vulnerable.length);
    const [picked] = vulnerable.splice(pickIdx, 1);
    const removed = takeCardFromHand(victim.hand, picked.id);
    if (removed) {
      actor.hand.push(removed);
      stolenCards.push(removed);
    }
  }
  const stolenCount = stolenCards.length;
  if (stolenCount > 0) {
    state.recentSteal = { thiefId: actor.id, victimId: victim.id, countered: false };
  }
  state.phase = { kind: 'play' };
  pushScopedLog(
    state,
    `🥷 ${actor.name} cướp ${stolenCount} lá không được bảo vệ từ ${victim.name} — 💡 ${CARD_SUMMARIES.guardedSteal}`,
    stolenCount > 0
      ? {
          [victim.id]: ` — 🃏 Bạn bị cướp: [${formatCardList(stolenCards)}]`,
          [actor.id]: ` — 🃏 Bạn cướp được: [${formatCardList(stolenCards)}]`,
        }
      : undefined,
  );
  if (!enforceStreakingLimit(state, victim, false)) {
    enforceStreakingLimit(state, actor, false);
  }
  return { ok: true, state };
}

function handleResolveNoDefuseFuture(
  state: GameState,
  actor: Player,
  discardCardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'noDefuseFuture' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước Phá Vọng Thiên Nhãn');
  }
  const discardSet = new Set(discardCardIds);
  const topCards = state.phase.cards;
  const kept: Card[] = [];
  let burned = 0;
  for (const c of topCards) {
    if (discardSet.has(c.id)) {
      if (isBombType(c.type)) {
        return fail('Không được bỏ lá Bom trong Phá Vọng Thiên Nhãn');
      }
      state.discard.push(c);
      burned += 1;
    } else {
      kept.push(c);
    }
  }
  // Replace top N cards of deck with kept cards preserving order
  state.deck.splice(0, topCards.length, ...kept);
  state.phase = { kind: 'play' };
  state.log.push(`🧿 ${actor.name} soi 5 lá đầu và hủy bỏ ${burned} lá (${CARD_NAMES.noDefuseFuture})`);
  return { ok: true, state };
}

function handleResolveHandLimit(
  state: GameState,
  actor: Player,
  discardCardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'handLimit' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước bỏ bài Cửu Trọng Thiên Áp');
  }
  const uniqueIds = [...new Set(discardCardIds)];
  const needed = Math.max(0, actor.hand.length - 5);
  if (uniqueIds.length !== needed) {
    return fail(`Cần chọn bỏ đúng ${needed} lá bài để về còn 5 lá`);
  }
  for (const cid of uniqueIds) {
    const c = actor.hand.find((card) => card.id === cid);
    if (!c) return fail('Lá bài không có trên tay');
    if (c.type === 'exploding') return fail('Không được bỏ Mèo Nổ vào chồng bỏ');
  }
  for (const cid of uniqueIds) {
    const removed = takeCardFromHand(actor.hand, cid)!;
    state.discard.push(removed);
  }
  state.phase = { kind: 'play' };
  state.log.push(`⚖️ ${actor.name} bỏ ${uniqueIds.length} lá về đúng 5 lá (Cửu Trọng Thiên Áp)`);
  if (!enforceStreakingLimit(state, actor, true)) {
    finishOneTurn(state, true);
  }
  return { ok: true, state };
}

function handleResolveRescue(
  state: GameState,
  actor: Player,
  targetId: string,
): ActionResult {
  if (state.phase.kind !== 'noDefuseRescue' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước Cứu Viện Giang Hồ');
  }
  if (targetId === actor.id) return fail('Không thể tự cứu chính mình');
  const target = findPlayer(state, targetId);
  if (!target || !target.alive) return fail('Người chơi được chọn không hợp lệ');

  const { bombCard, endsTurn } = state.phase;
  const defIdx = target.hand.findIndex((c) => DEFUSE_LIKE_TYPES.has(c.type));
  if (defIdx === -1) {
    explodePlayer(
      state,
      actor,
      bombCard,
      `🤝 ${actor.name} cầu cứu ${target.name} nhưng họ không có Gỡ Bom — ${actor.name} nổ tung!`,
      'exploding',
    );
    return { ok: true, state };
  }

  const borrowed = removeCardAt(target.hand, defIdx);
  state.discard.push(borrowed);
  state.phase = {
    kind: 'defuse',
    playerId: actor.id,
    card: bombCard,
    endsTurn,
    mustRevive: false,
    defuseVariant: 'rescue',
  };
  state.log.push(`🤝 ${target.name} buộc phải đưa ${CARD_NAMES[borrowed.type]} cứu ${actor.name}!`);
  return { ok: true, state };
}

function handleReorderFuture(
  state: GameState,
  actor: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'alterFuture') {
    return fail('Hiện không ở bước Sửa Tương Lai');
  }
  if (state.phase.playerId !== actor.id) {
    return fail('Bạn không phải người đang sắp xếp bài');
  }

  const phaseCards = state.phase.cards;
  if (
    cardIds.length !== phaseCards.length ||
    new Set(cardIds).size !== phaseCards.length
  ) {
    return fail('Danh sách lá sắp xếp không hợp lệ');
  }

  const byId = new Map(phaseCards.map((c) => [c.id, c]));
  const reordered: Card[] = [];
  for (const id of cardIds) {
    const found = byId.get(id);
    if (!found) {
      return fail('Thứ tự chứa lá không thuộc nhóm trên cùng');
    }
    reordered.push(found);
  }

  const shareWithNext = state.phase.shareWithNext;
  state.deck.splice(0, reordered.length, ...reordered);
  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'play' };

  if (shareWithNext) {
    const nextIdx = nextAliveIndex(state.players, state.turnIndex, state.direction);
    const nextPlayer = state.players[nextIdx];
    if (nextPlayer && nextPlayer.id !== actor.id) {
      state.reveal = {
        playerId: nextPlayer.id,
        cards: structuredClone(reordered),
      };
    }
    state.log.push(
      `${actor.name} đã sắp xếp và chia sẻ ${reordered.length} lá trên cùng với ${nextPlayer?.name ?? 'người kế'}`,
    );
  } else {
    state.log.push(`${actor.name} đã sắp xếp lại thứ tự lá trên cùng`);
  }
  return { ok: true, state };
}

function handleSubmitGarbage(
  state: GameState,
  actor: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'garbage') {
    return fail('Hiện không ở bước nộp bài vào chồng rút');
  }
  if (!state.phase.pendingPlayerIds.includes(actor.id)) {
    return fail('Bạn đã nộp bài hoặc không cần nộp');
  }

  const card = takeCardFromHand(actor.hand, cardId);
  if (!card) {
    return fail('Không có lá bài này trên tay');
  }

  clearOwnerReveal(state, actor.id);
  state.deck.push(card);
  state.log.push(`${actor.name} đã bỏ 1 lá vào chồng rút`);

  const remaining = state.phase.pendingPlayerIds.filter((id) => {
    if (id === actor.id) return false;
    const p = findPlayer(state, id);
    return Boolean(p && p.hand.length > 0);
  });

  if (enforceStreakingLimit(state, actor, false, remaining)) {
    return { ok: true, state };
  }

  resumeOrFinishGarbage(state, remaining);
  return { ok: true, state };
}

function handleSubmitPotluck(
  state: GameState,
  actor: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'potluck') {
    return fail('Hiện không ở bước Tiệc Chung');
  }
  if (state.phase.pendingPlayerIds[0] !== actor.id) {
    return fail('Chưa tới lượt bạn đặt bài cho Tiệc Chung');
  }

  const card = takeCardFromHand(actor.hand, cardId);
  if (!card) {
    return fail('Không có lá bài này trên tay');
  }

  clearOwnerReveal(state, actor.id);
  state.deck.unshift(card);
  state.log.push(`${actor.name} đặt 1 lá lên đỉnh chồng rút (Tiệc Chung)`);

  const remaining = state.phase.pendingPlayerIds.slice(1).filter((id) => {
    const p = findPlayer(state, id);
    return Boolean(p && p.alive && p.hand.length > 0);
  });

  if (remaining.length > 0) {
    state.phase = { kind: 'potluck', pendingPlayerIds: remaining };
  } else {
    state.phase = { kind: 'play' };
    enforceStreakingLimit(state, actor, false);
  }
  return { ok: true, state };
}

function handlePlaceBury(
  state: GameState,
  actor: Player,
  position: number,
): ActionResult {
  if (state.phase.kind !== 'bury') {
    return fail('Hiện không ở bước Chôn Bài');
  }
  if (state.phase.playerId !== actor.id) {
    return fail('Bạn không phải người đang Chôn Bài');
  }
  if (!Number.isInteger(position) || position < 0 || position > state.deck.length) {
    return fail('Vị trí chôn bài không hợp lệ');
  }

  state.deck.splice(position, 0, state.phase.card);
  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'play' };
  state.log.push(`${actor.name} đã bí mật chôn lá bài vào chồng rút`);
  finishOneTurn(state);
  return { ok: true, state };
}

function handleResolveDigDeeper(
  state: GameState,
  actor: Player,
  keep: boolean,
): ActionResult {
  if (state.phase.kind !== 'digDeeper') {
    return fail('Hiện không ở bước Đào Sâu Hơn');
  }
  if (state.phase.playerId !== actor.id) {
    return fail('Bạn không phải người đang Đào Sâu Hơn');
  }

  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'play' };

  if (state.deck.length === 0) {
    return { ok: true, state };
  }

  if (keep || state.deck.length === 1) {
    const drawn = state.deck.shift()!;
    maybeShuffleOnDraw(state);
    resolveDrawnCard(state, actor, drawn, true);
    return { ok: true, state };
  }

  const drawn = state.deck.splice(1, 1)[0];
  maybeShuffleOnDraw(state);
  state.log.push(`${actor.name} bỏ qua lá đầu để rút lá thứ 2 (Đào Sâu Hơn)`);
  resolveDrawnCard(state, actor, drawn, true);
  return { ok: true, state };
}

function handleSubmitFeedDead(
  state: GameState,
  actor: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'feedDead') {
    return fail('Hiện không ở bước Nuôi Xác Sống');
  }
  if (!state.phase.pendingPlayerIds.includes(actor.id)) {
    return fail('Bạn không cần nộp bài');
  }

  const deadTarget = findPlayer(state, state.phase.deadPlayerId);
  if (!deadTarget) {
    return fail('Người nhận không tồn tại');
  }

  const card = takeCardFromHand(actor.hand, cardId);
  if (!card) {
    return fail('Không có lá bài này trên tay');
  }

  clearOwnerReveal(state, actor.id);
  deadTarget.hand.push(card);
  state.log.push(`${actor.name} đưa 1 lá bài cho ${deadTarget.name}`);

  const remaining = state.phase.pendingPlayerIds.filter((id) => {
    if (id === actor.id) return false;
    const p = findPlayer(state, id);
    return Boolean(p && p.alive && p.hand.length > 0);
  });

  if (remaining.length > 0) {
    state.phase = {
      kind: 'feedDead',
      deadPlayerId: state.phase.deadPlayerId,
      pendingPlayerIds: remaining,
    };
  } else {
    state.phase = { kind: 'play' };
  }
  enforceStreakingLimit(state, actor, false);
  return { ok: true, state };
}

export function resolvePending(state: GameState): GameState {
  if (state.phase.kind !== 'nope') {
    throw new Error('Không có hành động đang chờ xử lý');
  }

  const nextState = structuredClone(state);
  const { action, nopes } = nextState.phase as Extract<GameState['phase'], { kind: 'nope' }>;
  const actor = findPlayer(nextState, action.actorId);

  if (nopes % 2 === 1) {
    nextState.phase = { kind: 'play' };
    recordEvent(nextState, {
      kind: 'effect',
      effect: 'nopeBlocked',
      actorId: action.actorId,
      targetIds: [action.actorId],
    });
    nextState.log.push(
      `Hành động của ${actor?.name ?? action.actorId} đã bị Không! chặn`,
    );
    return nextState;
  }

  if (
    nextState.activeEnvironment?.card.type === 'envFrozenSanctum' &&
    isStealBlockedKind(action.kind)
  ) {
    nextState.phase = { kind: 'play' };
    nextState.log.push(
      `🧊 ${CARD_NAMES.envFrozenSanctum} ngăn chặn hoàn toàn hành động cướp bài của ${actor?.name ?? action.actorId}!`,
    );
    return nextState;
  }

  switch (action.kind) {
    case 'attack': {
      const nextTurns =
        nextState.turnsRemaining === 1 ? 2 : nextState.turnsRemaining + 2;
      nextState.turnIndex = nextAliveIndex(
        nextState.players,
        nextState.turnIndex,
        nextState.direction,
      );
      nextState.turnsRemaining = nextTurns;
      nextState.phase = { kind: 'play' };
      const nextPlayer = nextState.players[nextState.turnIndex];
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'attack',
        actorId: action.actorId,
        targetIds: [nextPlayer.id],
        label: `×${nextTurns} lượt`,
      });
      nextState.log.push(`Lượt chuyển sang ${nextPlayer.name} (${nextTurns} lượt)`);
      return nextState;
    }
    case 'attackDead': {
      const deadCount = nextState.players.filter((p) => !p.alive).length;
      const bonus = Math.max(2, deadCount * 3);
      const nextTurns =
        nextState.turnsRemaining === 1 ? bonus : nextState.turnsRemaining + bonus;
      nextState.turnIndex = nextAliveIndex(
        nextState.players,
        nextState.turnIndex,
        nextState.direction,
      );
      nextState.turnsRemaining = nextTurns;
      nextState.phase = { kind: 'play' };
      const nextPlayer = nextState.players[nextState.turnIndex];
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'attackDead',
        actorId: action.actorId,
        targetIds: [nextPlayer.id],
        label: `×${nextTurns} lượt`,
      });
      nextState.log.push(
        `Tấn Công Xác Sống! Lượt chuyển sang ${nextPlayer.name} (${nextTurns} lượt)`,
      );
      return nextState;
    }
    case 'personalAttack': {
      nextState.turnsRemaining =
        nextState.turnsRemaining === 1 ? 3 : nextState.turnsRemaining + 3;
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'personalAttack',
        actorId: action.actorId,
        targetIds: [action.actorId],
        label: `×${nextState.turnsRemaining} lượt`,
      });
      nextState.log.push(
        `${actor?.name ?? action.actorId} Tự Tấn Công (còn ${nextState.turnsRemaining} lượt)`,
      );
      return nextState;
    }
    case 'targetedAttack': {
      const targetIdx = action.targetId
        ? nextState.players.findIndex((p) => p.id === action.targetId && p.alive)
        : -1;
      if (targetIdx !== -1) {
        const nextTurns =
          nextState.turnsRemaining === 1 ? 2 : nextState.turnsRemaining + 2;
        nextState.turnIndex = targetIdx;
        nextState.turnsRemaining = nextTurns;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'targetedAttack',
          actorId: action.actorId,
          targetIds: [nextState.players[targetIdx].id],
          label: `×${nextTurns} lượt`,
        });
        nextState.log.push(
          `Lượt chuyển tới ${nextState.players[targetIdx].name} (${nextTurns} lượt)`,
        );
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'reverse': {
      nextState.direction = nextState.direction === 1 ? -1 : 1;
      nextState.phase = { kind: 'play' };
      finishOneTurn(nextState);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'reverse',
        actorId: action.actorId,
        targetIds: nextState.players.filter((p) => p.alive).map((p) => p.id),
        label: nextState.direction === 1 ? 'Xuôi chiều' : 'Ngược chiều',
      });
      nextState.log.push(
        `${actor?.name ?? action.actorId} đảo chiều vòng chơi (${nextState.direction === 1 ? 'xuôi' : 'ngược'})`,
      );
      return nextState;
    }
    case 'drawBottom': {
      nextState.phase = { kind: 'play' };
      if (actor && nextState.deck.length > 0) {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'drawBottom',
          actorId: action.actorId,
          targetIds: [action.actorId],
        });
        const bottom = popCardFromDeck(nextState, 'drawBottom')!;
        resolveDrawnCard(nextState, actor, bottom, true);
      }
      return nextState;
    }
    case 'skip': {
      nextState.phase = { kind: 'play' };
      finishOneTurn(nextState);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'skip',
        actorId: action.actorId,
        targetIds: [action.actorId],
      });
      nextState.log.push(`${actor?.name ?? action.actorId} bỏ qua 1 lượt`);
      return nextState;
    }
    case 'superSkip': {
      nextState.phase = { kind: 'play' };
      nextState.turnsRemaining = 1;
      finishOneTurn(nextState);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'superSkip',
        actorId: action.actorId,
        targetIds: [action.actorId],
      });
      nextState.log.push(
        `${actor?.name ?? action.actorId} dùng Siêu Bỏ Lượt, bỏ qua toàn bộ lượt còn lại`,
      );
      return nextState;
    }
    case 'shuffle': {
      const shuffled = shuffle(nextState.deck, nextState.rng);
      nextState.deck = shuffled.arr;
      nextState.rng = shuffled.seed;
      delete nextState.bombPeek;
      delete nextState.bombPositions;
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'shuffle',
        actorId: action.actorId,
      });
      nextState.log.push('Chồng bài đã được xáo');
      return nextState;
    }
    case 'swapTopBottom': {
      if (nextState.deck.length >= 2) {
        const last = nextState.deck.length - 1;
        [nextState.deck[0], nextState.deck[last]] = [
          nextState.deck[last],
          nextState.deck[0],
        ];
        delete nextState.bombPeek;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'swapTopBottom',
          actorId: action.actorId,
        });
        nextState.log.push('Lá trên cùng và lá dưới đáy chồng bài đã đổi chỗ');
      } else {
        nextState.log.push('Chồng bài không đủ lá để đổi chỗ');
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'catomicBomb': {
      const bombs = nextState.deck.filter((c) => c.type === 'exploding');
      const rest = nextState.deck.filter((c) => c.type !== 'exploding');
      const shuffled = shuffle(rest, nextState.rng);
      nextState.rng = shuffled.seed;
      nextState.deck = [...bombs, ...shuffled.arr];
      delete nextState.bombPeek;
      nextState.phase = { kind: 'play' };
      finishOneTurn(nextState);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'catomicBomb',
        actorId: action.actorId,
        targetIds: nextState.players
          .filter((p) => p.alive && p.id !== action.actorId)
          .map((p) => p.id),
      });
      nextState.log.push(
        `${actor?.name ?? action.actorId} thả Bom Mèo Nguyên Tử — đưa toàn bộ Mèo Nổ lên đầu chồng rút!`,
      );
      return nextState;
    }
    case 'future':
    case 'seeFuture5': {
      const limit = action.kind === 'seeFuture5' ? 5 : 3;
      nextState.reveal = {
        playerId: action.actorId,
        cards: nextState.deck.slice(0, limit),
      };
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'future',
        actorId: action.actorId,
        targetIds: [action.actorId],
        label: `×${nextState.reveal.cards.length}`,
      });
      nextState.log.push(
        `${actor?.name ?? action.actorId} đã xem trước ${nextState.reveal.cards.length} lá trên cùng`,
      );
      return nextState;
    }
    case 'alterFuture':
    case 'alterFuture5':
    case 'shareFuture': {
      const limit = action.kind === 'alterFuture5' ? 5 : 3;
      const shareWithNext = action.kind === 'shareFuture';
      const count = Math.min(limit, nextState.deck.length);
      const nextIdx = nextAliveIndex(
        nextState.players,
        nextState.turnIndex,
        nextState.direction,
      );
      const nextPlayerId = nextState.players[nextIdx]?.id;
      const effectTargetIds =
        shareWithNext && nextPlayerId && nextPlayerId !== action.actorId
          ? [action.actorId, nextPlayerId]
          : [action.actorId];
      if (count <= 1) {
        if (count === 1) {
          const recipient =
            shareWithNext && nextPlayerId ? nextPlayerId : action.actorId;
          nextState.reveal = {
            playerId: recipient,
            cards: nextState.deck.slice(0, 1),
          };
        }
        nextState.phase = { kind: 'play' };
        nextState.log.push(`${actor?.name ?? action.actorId} đã xem đỉnh chồng bài`);
      } else {
        nextState.phase = {
          kind: 'alterFuture',
          playerId: action.actorId,
          cards: nextState.deck.slice(0, count),
          ...(shareWithNext ? { shareWithNext: true } : {}),
        };
        nextState.log.push(
          `${actor?.name ?? action.actorId} đang xem và sắp xếp ${count} lá trên cùng`,
        );
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'alterFuture',
        actorId: action.actorId,
        targetIds: effectTargetIds,
        label: shareWithNext ? 'Chia sẻ' : `×${count}`,
      });
      return nextState;
    }
    case 'curseCatButt': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (target && target.alive) {
        target.blind = true;
        const shuffled = shuffle(target.hand, nextState.rng);
        target.hand = shuffled.arr;
        nextState.rng = shuffled.seed;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'curseCatButt',
          actorId: action.actorId,
          targetIds: [target.id],
        });
        nextState.log.push(`${target.name} bị dính Lời Nguyền Đuôi Mèo (mù bài)!`);
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'garbageCollection': {
      const len = nextState.players.length;
      const actorIdx = Math.max(
        0,
        nextState.players.findIndex((p) => p.id === action.actorId),
      );
      const pendingPlayerIds: string[] = [];
      for (let offset = 0; offset < len; offset++) {
        const idx = (((actorIdx + nextState.direction * offset) % len) + len) % len;
        const p = nextState.players[idx];
        if (p.alive && p.hand.length > 0) {
          pendingPlayerIds.push(p.id);
        }
      }
      if (pendingPlayerIds.length === 0) {
        resumeOrFinishGarbage(nextState, []);
      } else {
        nextState.phase = { kind: 'garbage', pendingPlayerIds };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'garbage',
          actorId: action.actorId,
          targetIds: [...pendingPlayerIds],
          label: 'Thu Gom Rác',
        });
        nextState.log.push('Mỗi người chơi hãy chọn 1 lá bài nộp vào Thu Gom Rác');
      }
      return nextState;
    }
    case 'graveRobber': {
      const pendingPlayerIds = nextState.players
        .filter((p) => !p.alive && p.hand.length > 0)
        .map((p) => p.id);
      if (pendingPlayerIds.length === 0) {
        nextState.phase = { kind: 'play' };
        nextState.log.push('Trộm Mộ: không có người chơi đã chết nào còn bài');
      } else {
        nextState.phase = { kind: 'garbage', pendingPlayerIds };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'garbage',
          actorId: action.actorId,
          targetIds: [...pendingPlayerIds],
          label: 'Trộm Mộ',
        });
        nextState.log.push('Trộm Mộ: người chơi đã chết nộp 1 lá vào chồng rút');
      }
      return nextState;
    }
    case 'potluck': {
      const len = nextState.players.length;
      const actorIdx = Math.max(
        0,
        nextState.players.findIndex((p) => p.id === action.actorId),
      );
      const pendingPlayerIds: string[] = [];
      for (let offset = 0; offset < len; offset++) {
        const idx = (((actorIdx + nextState.direction * offset) % len) + len) % len;
        const p = nextState.players[idx];
        if (p.alive && p.hand.length > 0) {
          pendingPlayerIds.push(p.id);
        }
      }
      if (pendingPlayerIds.length === 0) {
        nextState.phase = { kind: 'play' };
      } else {
        nextState.phase = { kind: 'potluck', pendingPlayerIds };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'potluck',
          actorId: action.actorId,
          targetIds: [...pendingPlayerIds],
        });
        nextState.log.push('Tiệc Chung: mọi người lần lượt đặt 1 lá lên đỉnh chồng rút');
      }
      return nextState;
    }
    case 'illTakeThat': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (target && target.alive && !target.illTakeThatBy) {
        target.illTakeThatBy = action.actorId;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'illTakeThat',
          actorId: action.actorId,
          targetIds: [target.id],
        });
        nextState.log.push(
          `${actor?.name ?? action.actorId} gắn Tớ Lấy Lá Đó lên ${target.name}!`,
        );
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'bury': {
      if (nextState.deck.length === 0 || !actor) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const drawn = nextState.deck.shift()!;
      if (drawn.type === 'exploding' || drawn.type === 'imploding') {
        maybeShuffleOnDraw(nextState);
        nextState.phase = { kind: 'play' };
        resolveDrawnCard(nextState, actor, drawn, true);
        return nextState;
      }
      actor.blind = false;
      nextState.phase = { kind: 'bury', playerId: actor.id, card: drawn };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'bury',
        actorId: actor.id,
        targetIds: [actor.id],
      });
      nextState.log.push(`${actor.name} đang xem lá bài để Chôn Bài`);
      return nextState;
    }
    case 'digDeeper': {
      if (nextState.deck.length === 0 || !actor) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      actor.blind = false;
      nextState.phase = { kind: 'digDeeper', playerId: actor.id, card: nextState.deck[0] };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'digDeeper',
        actorId: actor.id,
        targetIds: [actor.id],
      });
      nextState.log.push(`${actor.name} đang xem lá trên cùng (Đào Sâu Hơn)`);
      return nextState;
    }
    case 'feedTheDead': {
      const deadTarget = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      const pendingPlayerIds = nextState.players
        .filter((p) => p.alive && p.hand.length > 0)
        .map((p) => p.id);
      if (deadTarget && !deadTarget.alive && pendingPlayerIds.length > 0) {
        nextState.phase = {
          kind: 'feedDead',
          deadPlayerId: deadTarget.id,
          pendingPlayerIds,
        };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'feedDead',
          actorId: action.actorId,
          targetIds: [deadTarget.id, ...pendingPlayerIds],
        });
        nextState.log.push(
          `Nuôi Xác Sống: mọi người còn sống đưa 1 lá cho ${deadTarget.name}`,
        );
      } else {
        nextState.phase = { kind: 'play' };
        nextState.log.push('Không có bài để Nuôi Xác Sống');
      }
      return nextState;
    }
    case 'barking': {
      const victim = nextState.players.find(
        (p) =>
          p.id !== action.actorId &&
          p.alive &&
          (p.barkingArmed || p.hand.some((c) => c.type === 'barking')),
      );
      if (!victim) {
        if (actor) actor.barkingArmed = true;
        nextState.phase = { kind: 'play' };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'barkingArm',
          actorId: action.actorId,
          targetIds: [action.actorId],
        });
        nextState.log.push(`${actor?.name ?? action.actorId} đặt Mèo Sủa chờ trước mặt!`);
        return nextState;
      }

      if (actor) actor.barkingArmed = false;
      if (victim.barkingArmed) {
        victim.barkingArmed = false;
      } else {
        const idx = victim.hand.findIndex((c) => c.type === 'barking');
        if (idx !== -1) {
          nextState.discard.push(removeCardAt(victim.hand, idx));
        }
      }

      const defuseCard = victim.hand.find((c) => c.type === 'defuse');
      const zombieCard = victim.hand.find((c) => c.type === 'zombieKitten');
      if (defuseCard) {
        takeCardFromHand(victim.hand, defuseCard.id);
        nextState.discard.push(defuseCard);
        nextState.phase = { kind: 'play' };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'barkingHit',
          actorId: action.actorId,
          targetIds: [victim.id],
          label: 'Mất Gỡ Bom!',
        });
        nextState.log.push(
          `${victim.name} bị Mèo Sủa gọi tên và phải bỏ 1 Gỡ Bom để sống sót!`,
        );
      } else if (zombieCard) {
        takeCardFromHand(victim.hand, zombieCard.id);
        nextState.discard.push(zombieCard);
        nextState.phase = { kind: 'play' };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'barkingHit',
          actorId: action.actorId,
          targetIds: [victim.id],
          label: 'Mất Mèo Xác Sống!',
        });
        nextState.log.push(
          `${victim.name} bị Mèo Sủa gọi tên và phải bỏ 1 Mèo Xác Sống để sống sót!`,
        );
      } else {
        explodePlayer(
          nextState,
          victim,
          null,
          `${victim.name} bị Mèo Sủa làm nổ tung!`,
          'barking',
        );
      }
      return nextState;
    }
    case 'mark': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (target && target.alive && target.hand.length > 0) {
        const unmarked = target.hand.filter((c) => !c.marked);
        const pool = unmarked.length > 0 ? unmarked : target.hand;
        const r = next(nextState.rng);
        nextState.rng = r.seed;
        const picked = pool[Math.floor(r.value * pool.length)];
        picked.marked = true;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'mark',
          actorId: action.actorId,
          targetIds: [target.id],
        });
        nextState.log.push(
          `1 lá trên tay ${target.name} bị Đánh Dấu: ${CARD_NAMES[picked.type]}`,
        );
      } else {
        nextState.log.push(`${target?.name ?? 'Mục tiêu'} không có bài để Đánh Dấu`);
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'favor': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (actor && target && target.alive && stealFromTowerIfProtected(nextState, target, actor)) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      if (target && target.alive && target.hand.length > 0) {
        nextState.phase = {
          kind: 'favor',
          victimId: target.id,
          actorId: action.actorId,
        };
      } else {
        nextState.phase = { kind: 'play' };
        nextState.log.push(`${target?.name ?? 'Mục tiêu'} không có bài để cho`);
      }
      return nextState;
    }
    case 'pair': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (actor && target && target.alive && stealFromTowerIfProtected(nextState, target, actor)) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      if (actor && target && target.alive && target.hand.length > 0) {
        const r = next(nextState.rng);
        nextState.rng = r.seed;
        const pickIdx = Math.floor(r.value * target.hand.length);
        const stolen = removeCardAt(target.hand, pickIdx);
        actor.hand.push(stolen);
        recordEvent(nextState, {
          kind: 'steal',
          fromId: target.id,
          toId: actor.id,
          source: 'pair',
          cardType: stolen.type,
        });
        pushScopedLog(
          nextState,
          `${actor.name} rút ngẫu nhiên 1 lá từ ${target.name} — 💡 Do bộ 2 lá giống nhau`,
          {
            [target.id]: ` — 🃏 Bạn bị cướp: [${CARD_NAMES[stolen.type]}]`,
            [actor.id]: ` — 🃏 Bạn cướp được: [${CARD_NAMES[stolen.type]}]`,
          },
        );
        nextState.phase = { kind: 'play' };
        if (!enforceStreakingLimit(nextState, target, false)) {
          enforceStreakingLimit(nextState, actor, false);
        }
        return nextState;
      }
      nextState.log.push(`${target?.name ?? 'Mục tiêu'} không có bài để rút`);
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'triple': {
      const target = action.targetId
        ? findPlayer(nextState, action.targetId)
        : undefined;
      if (actor && target && target.alive && stealFromTowerIfProtected(nextState, target, actor)) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const named = action.namedType;
      if (actor && target && target.alive && named) {
        const idx = target.hand.findIndex((c) => c.type === named);
        if (idx !== -1) {
          const stolen = removeCardAt(target.hand, idx);
          actor.hand.push(stolen);
          recordEvent(nextState, {
            kind: 'steal',
            fromId: target.id,
            toId: actor.id,
            source: 'triple',
            cardType: stolen.type,
          });
          nextState.log.push(
            `${actor.name} lấy được ${CARD_NAMES[named]} từ ${target.name}`,
          );
          nextState.phase = { kind: 'play' };
          if (!enforceStreakingLimit(nextState, target, false)) {
            enforceStreakingLimit(nextState, actor, false);
          }
          return nextState;
        }
        nextState.log.push(`${target.name} không có lá ${CARD_NAMES[named]}`);
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'five': {
      const named = action.namedType;
      if (actor && named) {
        const playedIds = new Set(action.cards.map((c) => c.id));
        let taken: Card | undefined;
        for (let i = nextState.discard.length - 1; i >= 0; i--) {
          const candidate = nextState.discard[i];
          if (candidate.type === named && !playedIds.has(candidate.id)) {
            taken = nextState.discard.splice(i, 1)[0];
            break;
          }
        }
        if (taken) {
          actor.hand.push(taken);
          recordEvent(nextState, {
            kind: 'effect',
            effect: 'five',
            actorId: action.actorId,
            targetIds: [action.actorId],
            label: CARD_NAMES[named],
          });
          nextState.log.push(`${actor.name} lấy ${CARD_NAMES[named]} từ chồng bỏ`);
        } else {
          nextState.log.push(`Chồng bỏ không có lá ${CARD_NAMES[named]}`);
        }
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'heavenlyInferno': {
      const safeCards = nextState.deck.filter((c) => !isBombType(c.type));
      const burnCount = Math.floor(safeCards.length / 2);
      const shuffledSafe = shuffle(safeCards, nextState.rng);
      nextState.rng = shuffledSafe.seed;
      const burnIds = new Set(shuffledSafe.arr.slice(0, burnCount).map((c) => c.id));
      nextState.deck = nextState.deck.filter((c) => !burnIds.has(c.id));
      delete nextState.bombPeek;
      delete nextState.bombPositions;
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'heavenlyInferno',
        actorId: action.actorId,
        label: `THIÊU ${burnCount} LÁ!`,
        cardType: 'heavenlyInferno',
      });
      nextState.log.push(`🔥 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.heavenlyInferno} thiêu hủy ${burnCount} lá an toàn!`);
      return nextState;
    }
    case 'discardTwoRandom': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      const droppedCards: Card[] = [];
      if (target && target.alive) {
        for (let i = 0; i < 2 && target.hand.length > 0; i++) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const idx = Math.floor(r.value * target.hand.length);
          const removed = removeCardAt(target.hand, idx);
          nextState.discard.push(removed);
          droppedCards.push(removed);
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [target.id],
          label: `HỦY ${droppedCards.length} LÁ!`,
          cardType: 'discardTwoRandom',
        });
        const listStr = droppedCards.length > 0 ? ` (${formatCardList(droppedCards)})` : '';
        pushScopedLog(
          nextState,
          `💥 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.discardTwoRandom} hủy ${droppedCards.length} lá của ${target.name}${listStr} — 💡 ${CARD_SUMMARIES.discardTwoRandom}`,
          droppedCards.length > 0
            ? { [target.id]: ` — 🃏 Lá của bạn bị hủy: [${formatCardList(droppedCards)}]` }
            : undefined,
        );
      }
      nextState.phase = { kind: 'play' };
      if (target) enforceStreakingLimit(nextState, target, false);
      return nextState;
    }
    case 'drawToFive': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'drawToFive',
        });
        while (actor.hand.length < 5 && nextState.deck.length > 0 && nextState.phase.kind === 'play' && actor.alive) {
          const c = popCardFromDeck(nextState, 'normal')!;
          const outcome = deliverDrawnToPlayer(nextState, actor, c, false);
          if (outcome !== 'safe') break;
        }
        nextState.log.push(`🌿 ${actor.name} dùng ${CARD_NAMES.drawToFive} (tay hiện có ${actor.hand.length} lá)`);
      }
      return nextState;
    }
    case 'drawThreePutOneBottom': {
      if (actor && nextState.deck.length > 0) {
        const picked: Card[] = [];
        for (let i = 0; i < 3 && nextState.deck.length > 0; i++) {
          picked.push(popCardFromDeck(nextState, 'normal')!);
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'drawThreePutOneBottom',
        });
        if (picked.length === 1) {
          nextState.deck.push(picked[0]);
          nextState.phase = { kind: 'play' };
        } else {
          nextState.phase = { kind: 'drawThreeBottom', playerId: actor.id, cards: picked };
        }
        nextState.log.push(`🪷 ${actor.name} rút ${picked.length} lá để chọn 1 đặt đáy (${CARD_NAMES.drawThreePutOneBottom})`);
      } else {
        nextState.phase = { kind: 'play' };
      }
      return nextState;
    }
    case 'greedyTrade': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (actor && target && target.alive) {
        const given =
          action.tradeCardId !== undefined ? takeCardFromHand(actor.hand, action.tradeCardId) : undefined;
        if (given) {
          target.hand.push(given);
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [target.id],
          cardType: 'greedyTrade',
        });
        if (target.hand.length === 0) {
          nextState.phase = { kind: 'play' };
        } else {
          nextState.phase = {
            kind: 'greedyTrade',
            actorId: actor.id,
            victimId: target.id,
            count: Math.min(2, target.hand.length),
            ...(given ? { givenCard: structuredClone(given) } : {}),
          };
        }
        pushScopedLog(
          nextState,
          `💰 ${actor.name} dùng ${CARD_NAMES.greedyTrade} trao 1 lá cho ${target.name} và đòi lại 2 lá — 💡 ${CARD_SUMMARIES.greedyTrade}`,
          given
            ? {
                [actor.id]: ` — 🃏 Bạn đã đưa: [${CARD_NAMES[given.type]}]`,
                [target.id]: ` — 🃏 Bạn nhận từ ${actor.name}: [${CARD_NAMES[given.type]}]`,
              }
            : undefined,
        );
      } else {
        nextState.phase = { kind: 'play' };
      }
      return nextState;
    }
    case 'divinePower': {
      const mode = action.divineMode ?? 'attack3';
      nextState.phase = { kind: 'play' };
      if (mode === 'attack3') {
        const carried = nextState.turnsRemaining > 1 ? nextState.turnsRemaining : 0;
        const nextTurns = carried + 3;
        nextState.turnIndex = nextAliveIndex(nextState.players, nextState.turnIndex, nextState.direction);
        nextState.turnsRemaining = nextTurns;
        nextState.turnActionCardsPlayed = 0;
        const nextPlayer = nextState.players[nextState.turnIndex];
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'attack',
          actorId: action.actorId,
          targetIds: nextPlayer ? [nextPlayer.id] : [],
          label: `×${nextTurns} lượt`,
          cardType: 'divinePower',
        });
        nextState.log.push(`✨ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.divinePower} (Tấn Công x3 -> ${nextPlayer?.name ?? ''})!`);
      } else if (mode === 'future4') {
        nextState.reveal = {
          playerId: action.actorId,
          cards: nextState.deck.slice(0, 4),
        };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'future',
          actorId: action.actorId,
          targetIds: [action.actorId],
          label: 'SOI x4',
          cardType: 'divinePower',
        });
        nextState.log.push(`✨ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.divinePower} soi 4 lá đầu chồng rút!`);
      } else {
        nextState.turnsRemaining = Math.max(1, nextState.turnsRemaining - 1);
        finishOneTurn(nextState);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'skip',
          actorId: action.actorId,
          targetIds: [action.actorId],
          label: 'BỎ 2 LƯỢT!',
          cardType: 'divinePower',
        });
        nextState.log.push(`✨ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.divinePower} bỏ qua tối đa 2 lượt!`);
      }
      return nextState;
    }
    case 'countdown': {
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'countdown',
        actorId: action.actorId,
        targetIds: nextState.players.filter((p) => p.alive).map((p) => p.id),
        cardType: 'countdown',
      });
      nextState.log.push(`⏳ ${actor?.name ?? action.actorId} kích hoạt ${CARD_NAMES.countdown} — cả bàn xoay vòng bốc tới khi dính bom!`);
      let cursor = nextAliveIndex(nextState.players, nextState.turnIndex, nextState.direction);
      let safety = 0;
      while (nextState.deck.length > 0 && nextState.phase.kind === 'play' && safety < 200) {
        safety += 1;
        const p = nextState.players[cursor];
        if (p && p.alive) {
          const drawn = popCardFromDeck(nextState, 'normal')!;
          if (isBombType(drawn.type)) {
            deliverDrawnToPlayer(nextState, p, drawn, false);
            break;
          }
          const outcome = deliverDrawnToPlayer(nextState, p, drawn, false);
          if (outcome === 'stopped') break;
        }
        cursor = nextAliveIndex(nextState.players, cursor, nextState.direction);
      }
      return nextState;
    }
    case 'randomSteal':
    case 'noDefuseSteal': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      const count = action.kind === 'noDefuseSteal' ? 2 : 1;
      if (actor && target && target.alive) {
        const stolenFromHand: Card[] = [];
        let stolenTotal = 0;
        for (let i = 0; i < count; i++) {
          if (stealFromTowerIfProtected(nextState, target, actor)) {
            stolenTotal += 1;
          } else if (target.hand.length > 0) {
            const r = next(nextState.rng);
            nextState.rng = r.seed;
            const idx = Math.floor(r.value * target.hand.length);
            const stolenCard = removeCardAt(target.hand, idx);
            actor.hand.push(stolenCard);
            stolenFromHand.push(stolenCard);
            stolenTotal += 1;
          }
        }
        if (stolenTotal > 0) {
          nextState.recentSteal = { thiefId: actor.id, victimId: target.id, countered: false };
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [target.id],
          label: `CƯỚP ${stolenTotal} LÁ!`,
          cardType: action.kind,
        });
        pushScopedLog(
          nextState,
          `${actor.name} dùng ${CARD_NAMES[action.kind]} cướp ${stolenTotal} lá của ${target.name} — 💡 ${CARD_SUMMARIES[action.kind]}`,
          stolenFromHand.length > 0
            ? {
                [target.id]: ` — 🃏 Bạn bị cướp: [${formatCardList(stolenFromHand)}]`,
                [actor.id]: ` — 🃏 Bạn cướp được: [${formatCardList(stolenFromHand)}]`,
              }
            : undefined,
        );
        if (!enforceStreakingLimit(nextState, target, false)) {
          enforceStreakingLimit(nextState, actor, false);
        }
      }
      if (nextState.phase.kind === 'nope') nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'mulliganSelf': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        const dropped = [...actor.hand];
        const count = dropped.length;
        for (const c of dropped) nextState.discard.push(c);
        actor.hand = [];
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'mulligan',
          actorId: action.actorId,
          targetIds: [actor.id],
          label: `ĐỔI ${count} LÁ!`,
          cardType: 'mulliganSelf',
        });
        for (let i = 0; i < count && nextState.deck.length > 0 && nextState.phase.kind === 'play'; i++) {
          const c = popCardFromDeck(nextState, 'normal')!;
          const outcome = deliverDrawnToPlayer(nextState, actor, c, false);
          if (outcome !== 'safe') break;
        }
        pushScopedLog(
          nextState,
          `🔄 ${actor.name} dùng ${CARD_NAMES.mulliganSelf} bỏ ${count} lá và rút lại — 💡 ${CARD_SUMMARIES.mulliganSelf}`,
          dropped.length > 0 ? { [actor.id]: ` — 🃏 Đã bỏ: [${formatCardList(dropped)}]` } : undefined,
        );
      }
      return nextState;
    }
    case 'freeze': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (target && target.alive) {
        target.frozenTurns = (target.frozenTurns ?? 0) + 1;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'freeze',
          actorId: action.actorId,
          targetIds: [target.id],
          label: 'ĐÓNG BĂNG!',
          cardType: 'freeze',
        });
        nextState.log.push(`❄️ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.freeze} đóng băng lượt kế tiếp của ${target.name}!`);
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'halveRandomHand': {
      const target = pickRandomTarget(nextState, action.actorId, true);
      if (target) {
        const dropCount = Math.ceil(target.hand.length / 2);
        const droppedCards: Card[] = [];
        for (let i = 0; i < dropCount && target.hand.length > 0; i++) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const idx = Math.floor(r.value * target.hand.length);
          const removed = removeCardAt(target.hand, idx);
          nextState.discard.push(removed);
          droppedCards.push(removed);
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [target.id],
          label: `HỦY ${droppedCards.length} LÁ!`,
          cardType: 'halveRandomHand',
        });
        const listStr = droppedCards.length > 0 ? ` (${formatCardList(droppedCards)})` : '';
        pushScopedLog(
          nextState,
          `🌪️ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.halveRandomHand} hủy ${droppedCards.length} lá của ${target.name}${listStr} — 💡 ${CARD_SUMMARIES.halveRandomHand}`,
          droppedCards.length > 0
            ? { [target.id]: ` — 🃏 Lá của bạn bị hủy: [${formatCardList(droppedCards)}]` }
            : undefined,
        );
        enforceStreakingLimit(nextState, target, false);
      }
      if (nextState.phase.kind === 'nope') nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'mulliganAll': {
      nextState.phase = { kind: 'play' };
      const counts = new Map<string, number>();
      const perPlayerLost: Record<string, string> = {};
      for (const p of nextState.players) {
        if (!p.alive) continue;
        counts.set(p.id, p.hand.length);
        if (p.hand.length > 0) {
          perPlayerLost[p.id] = ` — 🃏 Bạn đã bỏ: [${formatCardList(p.hand)}]`;
        }
        for (const c of p.hand) nextState.discard.push(c);
        p.hand = [];
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'mulligan',
        actorId: action.actorId,
        targetIds: nextState.players.filter((p) => p.alive).map((p) => p.id),
        cardType: 'mulliganAll',
      });
      const len = nextState.players.length;
      const startIdx = Math.max(0, nextState.players.findIndex((p) => p.id === action.actorId));
      const returnedHazards: Card[] = [];
      for (let off = 0; off < len; off++) {
        const idx = (((startIdx + nextState.direction * off) % len) + len) % len;
        const p = nextState.players[idx];
        const need = counts.get(p.id) ?? 0;
        let drawn = 0;
        // Set bombs & traps aside while refilling everyone's hands so an early bomb cannot strand remaining players at 0 cards.
        while (drawn < need && nextState.deck.length > 0 && p.alive) {
          const c = popCardFromDeck(nextState, 'normal')!;
          if (isBombType(c.type) || TRAP_CARD_TYPES.has(c.type)) {
            returnedHazards.push(c);
            continue;
          }
          p.hand.push(c);
          drawn += 1;
        }
      }
      if (returnedHazards.length > 0) {
        for (const h of returnedHazards) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const pos = Math.floor(r.value * (nextState.deck.length + 1));
          nextState.deck.splice(pos, 0, h);
        }
        delete nextState.bombPeek;
        delete nextState.bombPositions;
      }
      delete nextState.reveal;
      const hazardNote =
        returnedHazards.length > 0
          ? ` (${returnedHazards.length} lá Bom/Bẫy được trả lại ngẫu nhiên vào chồng rút)`
          : '';
      pushScopedLog(
        nextState,
        `🌀 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.mulliganAll}${hazardNote} — 💡 Cả bàn bỏ sạch bài cũ và rút lại số lượng tương ứng!`,
        perPlayerLost,
      );
      return nextState;
    }
    case 'buryAllDefuses': {
      let returned = 0;
      const perPlayerLost: Record<string, string> = {};
      for (const p of nextState.players) {
        if (!p.alive) continue;
        const kept: Card[] = [];
        const lost: Card[] = [];
        for (const c of p.hand) {
          if (DEFUSE_LIKE_TYPES.has(c.type)) {
            nextState.deck.push(c);
            lost.push(c);
            returned += 1;
          } else {
            kept.push(c);
          }
        }
        if (lost.length > 0) {
          perPlayerLost[p.id] = ` — 🃏 Thu hồi của bạn: [${formatCardList(lost)}]`;
        }
        p.hand = kept;
      }
      const shuffled = shuffle(nextState.deck, nextState.rng);
      nextState.deck = shuffled.arr;
      nextState.rng = shuffled.seed;
      delete nextState.bombPeek;
      delete nextState.bombPositions;
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'shuffle',
        actorId: action.actorId,
        label: `THU ${returned} GỠ BOM!`,
        cardType: 'buryAllDefuses',
      });
      pushScopedLog(
        nextState,
        `📉 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.buryAllDefuses} thu hồi ${returned} lá Gỡ Bom vào chồng rút và xáo đều — 💡 ${CARD_SUMMARIES.buryAllDefuses}`,
        perPlayerLost,
      );
      return nextState;
    }
    case 'inspectHand': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (actor && target && target.alive) {
        nextState.inspectHand = {
          viewerId: actor.id,
          targetId: target.id,
          targetName: target.name,
          cards: structuredClone(target.hand),
        };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'inspectHand',
          actorId: action.actorId,
          targetIds: [target.id],
          cardType: 'inspectHand',
        });
        nextState.log.push(`👁️‍🗨️ ${actor.name} dùng ${CARD_NAMES.inspectHand} soi toàn bộ tay bài của ${target.name}!`);
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'guardedSteal': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (actor && target && target.alive && target.hand.length > 0) {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [target.id],
          cardType: 'guardedSteal',
        });
        nextState.phase = { kind: 'guardedSteal', actorId: actor.id, victimId: target.id };
        nextState.log.push(`🥷 ${actor.name} dùng ${CARD_NAMES.guardedSteal} lên ${target.name} (chọn giấu tối đa 2 lá)!`);
      } else {
        nextState.phase = { kind: 'play' };
      }
      return nextState;
    }
    case 'noDefuseAttack': {
      nextState.phase = { kind: 'play' };
      const count = Math.max(1, Math.min(5, action.drawCount ?? 3));
      if (actor && actor.alive) {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          label: `RÚT ${count} LÁ!`,
          cardType: 'noDefuseAttack',
        });
        for (let i = 0; i < count && nextState.deck.length > 0 && nextState.phase.kind === 'play'; i++) {
          const c = popCardFromDeck(nextState, 'normal')!;
          const outcome = deliverDrawnToPlayer(nextState, actor, c, false);
          if (outcome !== 'safe') break;
        }
        nextState.log.push(`🐉 ${actor.name} dùng ${CARD_NAMES.noDefuseAttack} rút ${count} lá!`);
      }
      return nextState;
    }
    case 'noDefuseFuture': {
      if (actor && nextState.deck.length > 0) {
        const top5 = nextState.deck.slice(0, 5);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'future',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'noDefuseFuture',
        });
        nextState.phase = { kind: 'noDefuseFuture', playerId: actor.id, cards: structuredClone(top5) };
        nextState.log.push(`🧿 ${actor.name} dùng ${CARD_NAMES.noDefuseFuture} soi 5 lá đầu chồng rút!`);
      } else {
        nextState.phase = { kind: 'play' };
      }
      return nextState;
    }
    case 'lowHandAttack': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        const maxHand = Math.max(...nextState.players.filter((p) => p.alive).map((p) => p.hand.length));
        const returnedBombs: Card[] = [];
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'lowHandAttack',
        });
        let guard = 0;
        while (actor.hand.length < maxHand && nextState.deck.length > 0 && guard < 40) {
          guard += 1;
          const c = popCardFromDeck(nextState, 'normal')!;
          if (isBombType(c.type)) {
            returnedBombs.push(c);
          } else if (TRAP_CARD_TYPES.has(c.type)) {
            const outcome = deliverDrawnToPlayer(nextState, actor, c, false);
            if (outcome !== 'safe') break;
          } else {
            actor.hand.push(c);
          }
        }
        for (const b of returnedBombs) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const pos = Math.floor(r.value * (nextState.deck.length + 1));
          nextState.deck.splice(pos, 0, b);
        }
        nextState.log.push(`🌪️ ${actor.name} dùng ${CARD_NAMES.lowHandAttack} rút lên ${actor.hand.length} lá an toàn!`);
      }
      return nextState;
    }
    case 'lowHandFuture': {
      nextState.phase = { kind: 'play' };
      const top3 = nextState.deck.slice(0, 3);
      nextState.reveal = { playerId: action.actorId, cards: top3 };
      const positions: number[] = [];
      nextState.deck.forEach((c, idx) => {
        if (isBombType(c.type)) positions.push(idx + 1);
      });
      nextState.bombPositions = {
        viewerId: action.actorId,
        positions,
        deckLength: nextState.deck.length,
      };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'future',
        actorId: action.actorId,
        targetIds: [action.actorId],
        label: `${positions.length} BOM`,
        cardType: 'lowHandFuture',
      });
      nextState.log.push(`🔮 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.lowHandFuture} soi 3 lá đầu và toàn bộ vị trí bom!`);
      return nextState;
    }
    case 'lowHandSkip': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        const burnedCount = actor.hand.length;
        for (const c of actor.hand) nextState.discard.push(c);
        actor.hand = [];
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'superSkip',
          actorId: action.actorId,
          targetIds: [actor.id],
          label: `BỎ ${burnedCount} LƯỢT!`,
          cardType: 'lowHandSkip',
        });
        if (burnedCount >= nextState.turnsRemaining) {
          const surplus = burnedCount - nextState.turnsRemaining;
          if (surplus > 0) {
            actor.skippedTurnsBank = (actor.skippedTurnsBank ?? 0) + surplus;
          }
          nextState.turnsRemaining = 1;
          finishOneTurn(nextState);
        } else if (burnedCount > 0) {
          nextState.turnsRemaining -= burnedCount;
        }
        nextState.log.push(`💨 ${actor.name} dùng ${CARD_NAMES.lowHandSkip} đốt ${burnedCount} lá để bỏ qua ${burnedCount} lượt!`);
      }
      return nextState;
    }
    case 'envBottomDraw':
    case 'envOpenTop':
    case 'envSilentValley':
    case 'envFrozenSanctum':
    case 'envHandLimit':
    case 'envShuffleOnDraw':
    case 'envDiscardTax':
    case 'envTripleDraw': {
      const envCard = action.cards[0];
      const envType = action.kind as EnvironmentType;
      // Remove the active environment card from discard pile so it lives in singleton slot
      const dIdx = nextState.discard.findIndex((c) => c.id === envCard.id);
      if (dIdx !== -1) nextState.discard.splice(dIdx, 1);
      if (nextState.activeEnvironment?.card) {
        nextState.discard.push(nextState.activeEnvironment.card);
      }
      nextState.activeEnvironment = {
        card: envCard.type === 'clone' ? { id: envCard.id, type: envType } : envCard,
        playedBy: action.actorId,
        activatedAtTurn: nextState.turnNumber ?? 0,
      };
      // Breaking Tĩnh Tâm Cốc lifts action cap immediately
      if (envType !== 'envSilentValley') {
        nextState.turnActionCardsPlayed = 0;
      }
      nextState.phase = { kind: 'play' };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'environment',
        actorId: action.actorId,
        label: CARD_NAMES[envType],
        cardType: envType,
      });
      nextState.log.push(`⛩️ ${actor?.name ?? action.actorId} mở Trận Pháp Môi Trường: ${CARD_NAMES[envType]} — 💡 ${CARD_SUMMARIES[envType]}`);
      return nextState;
    }
  }
}

export function eliminatePlayer(state: GameState, playerId: string): ActionResult {
  if (state.phase.kind === 'over') {
    return fail('Ván đấu đã kết thúc');
  }

  const nextState = structuredClone(state);
  const player = findPlayer(nextState, playerId);
  if (!player) {
    return fail('Người chơi không tồn tại');
  }
  if (!player.alive) {
    return fail('Người chơi đã bị loại');
  }

  const priorPhase = nextState.phase;
  markPlayerDead(nextState, player);
  clearOwnerReveal(nextState, playerId);

  if (
    (priorPhase.kind === 'defuse' || priorPhase.kind === 'placeImploding') &&
    priorPhase.playerId === playerId
  ) {
    nextState.discard.push(priorPhase.card);
    nextState.phase = { kind: 'play' };
  } else {
    let bombIdx = nextState.deck.findIndex((c) => c.type === 'exploding');
    if (bombIdx === -1) {
      bombIdx = nextState.deck.findIndex((c) => c.type === 'imploding');
    }
    if (bombIdx !== -1) {
      nextState.discard.push(nextState.deck.splice(bombIdx, 1)[0]);
    }
  }

  if (
    (priorPhase.kind === 'favor' &&
      (priorPhase.victimId === playerId || priorPhase.actorId === playerId)) ||
    (priorPhase.kind === 'nope' && priorPhase.action.actorId === playerId) ||
    (priorPhase.kind === 'alterFuture' && priorPhase.playerId === playerId) ||
    (priorPhase.kind === 'digDeeper' && priorPhase.playerId === playerId)
  ) {
    nextState.phase = { kind: 'play' };
  } else if (priorPhase.kind === 'bury' && priorPhase.playerId === playerId) {
    nextState.discard.push(priorPhase.card);
    nextState.phase = { kind: 'play' };
  }

  nextState.log.push(`${player.name} bị loại khỏi ván do mất kết nối`);

  const alivePlayers = nextState.players.filter((p) => p.alive);
  if (alivePlayers.length === 1) {
    nextState.phase = { kind: 'over', winnerId: alivePlayers[0].id };
    nextState.log.push(`${alivePlayers[0].name} là người chiến thắng!`);
    return { ok: true, state: nextState };
  }

  if (nextState.players[nextState.turnIndex]?.id === playerId) {
    nextState.turnIndex = nextAliveIndex(
      nextState.players,
      nextState.turnIndex,
      nextState.direction,
    );
    nextState.turnsRemaining = 1;
  }

  if (priorPhase.kind === 'defuse' && priorPhase.playerId === playerId && priorPhase.resumeGarbage) {
    resumeOrFinishGarbage(nextState, priorPhase.resumeGarbage);
  } else if (priorPhase.kind === 'garbage') {
    resumeOrFinishGarbage(
      nextState,
      priorPhase.pendingPlayerIds.filter((id) => id !== playerId),
    );
  } else if (priorPhase.kind === 'potluck') {
    const remaining = priorPhase.pendingPlayerIds.filter((id) => {
      if (id === playerId) return false;
      const p = findPlayer(nextState, id);
      return Boolean(p && p.alive && p.hand.length > 0);
    });
    nextState.phase =
      remaining.length > 0
        ? { kind: 'potluck', pendingPlayerIds: remaining }
        : { kind: 'play' };
  } else if (priorPhase.kind === 'feedDead') {
    const remaining = priorPhase.pendingPlayerIds.filter((id) => {
      if (id === playerId) return false;
      const p = findPlayer(nextState, id);
      return Boolean(p && p.alive && p.hand.length > 0);
    });
    nextState.phase =
      remaining.length > 0
        ? {
            kind: 'feedDead',
            deadPlayerId: priorPhase.deadPlayerId,
            pendingPlayerIds: remaining,
          }
        : { kind: 'play' };
  }

  return { ok: true, state: nextState };
}

export function viewFor(state: GameState, playerId: string): PlayerView {
  const me = findPlayer(state, playerId);
  const myBlind = Boolean(me?.blind);

  let publicPhase: PublicPhase;
  switch (state.phase.kind) {
    case 'defuse':
      publicPhase = {
        kind: 'defuse',
        playerId: state.phase.playerId,
        ...(state.phase.mustRevive ? { mustRevive: true } : {}),
        ...(state.phase.defuseVariant ? { defuseVariant: state.phase.defuseVariant } : {}),
      };
      break;
    case 'drawThreeBottom':
      publicPhase =
        state.phase.playerId === playerId
          ? {
              kind: 'drawThreeBottom',
              playerId: state.phase.playerId,
              cards: structuredClone(state.phase.cards),
            }
          : { kind: 'drawThreeBottom', playerId: state.phase.playerId };
      break;
    case 'noDefuseFuture':
      publicPhase =
        state.phase.playerId === playerId
          ? {
              kind: 'noDefuseFuture',
              playerId: state.phase.playerId,
              cards: structuredClone(state.phase.cards),
            }
          : { kind: 'noDefuseFuture', playerId: state.phase.playerId };
      break;
    case 'noDefuseRescue':
      publicPhase = { kind: 'noDefuseRescue', playerId: state.phase.playerId };
      break;
    case 'placeImploding':
      publicPhase = { kind: 'placeImploding', playerId: state.phase.playerId };
      break;
    case 'alterFuture':
      publicPhase =
        state.phase.playerId === playerId
          ? {
              kind: 'alterFuture',
              playerId: state.phase.playerId,
              cards: structuredClone(state.phase.cards),
              ...(state.phase.shareWithNext ? { shareWithNext: true } : {}),
            }
          : {
              kind: 'alterFuture',
              playerId: state.phase.playerId,
              ...(state.phase.shareWithNext ? { shareWithNext: true } : {}),
            };
      break;
    case 'bury':
      publicPhase =
        state.phase.playerId === playerId
          ? { kind: 'bury', playerId: state.phase.playerId, card: structuredClone(state.phase.card) }
          : { kind: 'bury', playerId: state.phase.playerId };
      break;
    case 'greedyTrade':
      publicPhase = {
        kind: 'greedyTrade',
        actorId: state.phase.actorId,
        victimId: state.phase.victimId,
        count: state.phase.count,
        ...(state.phase.givenCard &&
        (playerId === state.phase.actorId || playerId === state.phase.victimId)
          ? { givenCard: structuredClone(state.phase.givenCard) }
          : {}),
      };
      break;
    case 'digDeeper':
      publicPhase =
        state.phase.playerId === playerId
          ? {
              kind: 'digDeeper',
              playerId: state.phase.playerId,
              card: structuredClone(state.phase.card),
            }
          : { kind: 'digDeeper', playerId: state.phase.playerId };
      break;
    default:
      publicPhase = structuredClone(state.phase);
      break;
  }

  const top = state.deck[0];
  const topDeckFaceUp =
    top && top.type === 'imploding' && top.faceUp ? structuredClone(top) : undefined;
  const revealedTopCard =
    state.activeEnvironment?.card.type === 'envOpenTop' && top
      ? structuredClone(top)
      : undefined;

  const bombPeek =
    state.bombPeek && state.bombPeek.watcherIds.includes(playerId)
      ? { position: state.bombPeek.position, deckLength: state.bombPeek.deckLength }
      : undefined;
  const inspectHand =
    state.inspectHand && state.inspectHand.viewerId === playerId
      ? {
          targetId: state.inspectHand.targetId,
          targetName: state.inspectHand.targetName,
          cards: structuredClone(state.inspectHand.cards),
        }
      : undefined;
  const bombPositions =
    state.bombPositions && state.bombPositions.viewerId === playerId
      ? {
          positions: [...state.bombPositions.positions],
          deckLength: state.bombPositions.deckLength,
        }
      : undefined;
  const frozenSanctum = state.activeEnvironment?.card.type === 'envFrozenSanctum';
  const canLootCorpse = Boolean(
    me?.alive &&
      !myBlind &&
      !frozenSanctum &&
      state.recentCorpse &&
      state.recentCorpse.cards.length > 0 &&
      !state.recentCorpse.lootedBy.includes(playerId) &&
      me.hand.some((c) => c.type === 'lootCorpse'),
  );
  const canCounterSteal = Boolean(
    me?.alive &&
      !myBlind &&
      !frozenSanctum &&
      state.recentSteal &&
      state.recentSteal.victimId === playerId &&
      !state.recentSteal.countered &&
      me.hand.some((c) => c.type === 'counterSteal'),
  );

  let lastEvent: GameEvent | undefined;
  if (state.lastEvent) {
    if (state.lastEvent.kind === 'explode' || state.lastEvent.kind === 'effect') {
      lastEvent = structuredClone(state.lastEvent);
    } else {
      const ev = state.lastEvent;
      const canSeeCardType =
        ev.source === 'triple' ||
        ((playerId === ev.fromId || playerId === ev.toId) && !myBlind);
      lastEvent = {
        id: ev.id,
        kind: 'steal',
        fromId: ev.fromId,
        toId: ev.toId,
        source: ev.source,
        ...(canSeeCardType && ev.cardType ? { cardType: ev.cardType } : {}),
      };
    }
  }

  const scopedByIdx = new Map<number, string>();
  if (state.privateLogs) {
    for (const entry of state.privateLogs) {
      const suffix = entry.perPlayer[playerId];
      if (suffix) scopedByIdx.set(entry.index, suffix);
    }
  }
  const personalizedLog = state.log.map((line, i) => {
    const extra = scopedByIdx.get(i);
    return extra ? `${line}${extra}` : line;
  });

  return {
    myId: playerId,
    hand: !me || myBlind ? [] : structuredClone(me.hand),
    myBlind,
    ...(me && myBlind ? { blindHandIds: me.hand.map((c) => c.id) } : {}),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      handCount: p.hand.length,
      blind: Boolean(p.blind),
      markedCards:
        p.id === playerId && p.blind
          ? []
          : p.hand.filter((c) => c.marked).map((c) => structuredClone(c)),
      towerCount: p.towerStash?.length ?? 0,
      ...(p.illTakeThatBy ? { illTakeThatBy: p.illTakeThatBy } : {}),
      barkingArmed: Boolean(p.barkingArmed),
      ...(p.exposedRounds && p.exposedRounds > 0
        ? { exposedHand: structuredClone(p.hand), exposedRounds: p.exposedRounds }
        : {}),
      ...(p.frozenTurns && p.frozenTurns > 0 ? { frozen: true } : {}),
    })),
    deckCount: state.deck.length,
    discard: structuredClone(state.discard),
    turnIndex: state.turnIndex,
    turnsRemaining: state.turnsRemaining,
    direction: state.direction,
    phase: publicPhase,
    ...(state.reveal && state.reveal.playerId === playerId
      ? { reveal: structuredClone(state.reveal) }
      : {}),
    ...(topDeckFaceUp ? { topDeckFaceUp } : {}),
    ...(revealedTopCard ? { revealedTopCard } : {}),
    ...(state.activeEnvironment ? { activeEnvironment: structuredClone(state.activeEnvironment) } : {}),
    ...(state.turnActionCardsPlayed !== undefined
      ? { turnActionCardsPlayed: state.turnActionCardsPlayed }
      : {}),
    ...(inspectHand ? { inspectHand } : {}),
    ...(bombPositions ? { bombPositions } : {}),
    ...(canLootCorpse ? { canLootCorpse } : {}),
    ...(canCounterSteal ? { canCounterSteal } : {}),
    zombieEnabled: Boolean(state.zombieEnabled),
    ...(bombPeek ? { bombPeek } : {}),
    ...(lastEvent ? { lastEvent } : {}),
    log: personalizedLog,
  };
}
