import {
  ALL_CARD_TYPES,
  CARD_NAMES,
  CARD_SUMMARIES,
  createBarkingCards,
  createBaseDeck,
  createCustomGeneralCards,
  createDawnCards,
  createDuskCards,
  createEnvironmentCards,
  createGambleCards,
  createImplodingCards,
  createLowHandCards,
  createNoDefuseCards,
  createRitualCards,
  createStreakingCards,
  createTowerStashCards,
  createTrapCards,
  createZombieCards,
  DAWN_CARD_TYPES,
  DEFUSE_LIKE_TYPES,
  DUSK_CARD_TYPES,
  ENVIRONMENT_TYPES,
  EXCLUDE_FROM_STARTING_HAND,
  isActionCard,
  RITUAL_CARD_TYPES,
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
  GambleBet,
  HazyMoonResumeState,
  PendingAction,
  PendingKind,
  Player,
  PlayerView,
  PublicPhase,
  RpsChoice,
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
  // New custom active, ritual & gamble cards
  'massRevive',
  'randomAttack',
  'birthdayGift',
  'rpsAllIn',
  'ritualSupremeOrder',
  'ritualEqualizeCurse',
  'ritualForbiddenSeal',
  'ritualTribute',
  'ritualSoulPurge',
  'ritualUndeadShield',
  'ritualDecay',
  'ritualSoulLink',
  'ritualUltimate',
  'ritualSecretArt',
  'gambleBronzeAllIn',
  'gambleSilverAllIn',
  'gambleMagicDice',
  'gambleDiceDuel',
  'dawnMorning',
  'dawnClarity',
  'dawnSunbathe',
  'dawnSolarPower',
  'dawnShiningLight',
  'dawnScorchedEarth',
  'dawnSolarShield',
  'duskBloodMoon',
  'duskMoonfall',
  'duskEclipseBlind',
  'duskHazyMoon',
  'duskMoonlightGuide',
  'duskWaterMoon',
  'duskLunarRecall',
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
  'ritualDecay',
  'ritualSecretArt',
  'duskMoonlightGuide',
  'gambleMagicDice',
]);

const TWO_ALIVE_TARGET_KINDS: ReadonlySet<PendingKind> = new Set([
  'ritualSoulLink',
  'gambleDiceDuel',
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

const DEAD_TARGET_KINDS: ReadonlySet<PendingKind> = new Set([
  'feedTheDead',
  'ritualUndeadShield',
]);

const VALID_CARD_TYPES: ReadonlySet<CardType> = new Set(ALL_CARD_TYPES);

function fail(error: string): ActionResult {
  return { ok: false, error };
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

function rollEndlessDungeonIfActive(state: GameState): void {
  if (state.activeEnvironment?.card.type !== 'envEndlessDungeon') {
    delete state.dungeonRoll;
    return;
  }
  const current = state.players[state.turnIndex];
  if (!current || !current.alive) {
    delete state.dungeonRoll;
    return;
  }
  const r = next(state.rng);
  state.rng = r.seed;
  const roll = Math.floor(r.value * 6) + 1;
  const locked = roll >= 4;
  state.dungeonRoll = { playerId: current.id, roll, locked };
  recordEvent(state, {
    kind: 'effect',
    effect: 'gambleDice',
    actorId: current.id,
    targetIds: [current.id],
    cardType: 'envEndlessDungeon',
    label: locked
      ? `⛓️ ${current.name} tung ${roll} — KHÓA BÀI!`
      : `🔓 ${current.name} tung ${roll} — ĐƯỢC HÀNH ĐỘNG`,
    fxMeta: { dice: [roll], won: !locked },
  });
  state.log.push(
    locked
      ? `⛓️ ${CARD_NAMES.envEndlessDungeon}: ${current.name} tung ra ${roll} (4–6) — bị khóa bài hành động, chỉ được rút bài!`
      : `⛓️ ${CARD_NAMES.envEndlessDungeon}: ${current.name} tung ra ${roll} (1–3) — được đánh bài bình thường!`,
  );
}

function tickSoulLinkOnTurnLeave(state: GameState, leavingPlayerId?: string): void {
  if (state.soulLink && leavingPlayerId === state.soulLink.playerIds[0]) {
    state.soulLink.roundsRemaining -= 1;
    if (state.soulLink.roundsRemaining <= 0) {
      delete state.soulLink;
      state.log.push('⛓️ Liên Kết Tâm Linh đã hết hiệu lực sau 3 vòng chơi.');
    }
  }
}

function clearSolarShieldOnTurnArrival(state: GameState, player: Player | undefined): void {
  if (player?.solarShieldActive) {
    delete player.solarShieldActive;
    state.log.push(`☀️ Khiên Thái Dương của ${player.name} đã hết hiệu lực khi tới lượt!`);
  }
}

function applyPendingBonusTurns(state: GameState, player: Player | undefined): void {
  if (player && player.alive && player.pendingBonusTurns && player.pendingBonusTurns > 0) {
    const bonus = player.pendingBonusTurns;
    delete player.pendingBonusTurns;
    state.turnsRemaining += bonus;
    state.log.push(`☄️ ${player.name} gánh thêm +${bonus} lượt từ Lạc Nguyệt Kinh Thiên!`);
  }
}

function onTurnEntered(state: GameState, leavingPlayerId?: string): void {
  tickSoulLinkOnTurnLeave(state, leavingPlayerId);
  state.turnActionCardsPlayed = 0;
  state.pendingEndTurnDraws = 0;
  state.turnNumber = (state.turnNumber ?? 0) + 1;
  const current = state.players[state.turnIndex];
  clearSolarShieldOnTurnArrival(state, current);
  applyPendingBonusTurns(state, current);
  rollEndlessDungeonIfActive(state);
}

function advanceTurnToNextAlive(state: GameState): void {
  const len = state.players.length;
  for (let guard = 0; guard < len; guard++) {
    const leavingPlayerId = state.players[state.turnIndex]?.id;
    tickSoulLinkOnTurnLeave(state, leavingPlayerId);
    state.turnIndex = nextAliveIndex(state.players, state.turnIndex, state.direction);
    state.turnsRemaining = 1;
    state.turnActionCardsPlayed = 0;
    state.pendingEndTurnDraws = 0;
    state.turnNumber = (state.turnNumber ?? 0) + 1;

    const current = state.players[state.turnIndex];
    if (!current || !current.alive) break;

    clearSolarShieldOnTurnArrival(state, current);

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
    applyPendingBonusTurns(state, current);
    rollEndlessDungeonIfActive(state);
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

  if (current && current.alive && current.supremeOrderTurns && current.supremeOrderTurns > 0) {
    current.supremeOrderTurns -= 1;
    if (current.supremeOrderTurns <= 0) {
      delete current.supremeOrderTurns;
      state.log.push(`👑 Ấn Chí Tôn của ${current.name} đã mãn hạn 5 lượt!`);
    }
  }

  state.turnsRemaining -= 1;
  if (state.turnsRemaining <= 0) {
    advanceTurnToNextAlive(state);
  } else {
    rollEndlessDungeonIfActive(state);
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
    return cards[0].type === cards[1].type ? 'pair' : null;
  }
  if (cards.length === 3) {
    return cards[0].type === cards[1].type && cards[1].type === cards[2].type
      ? 'triple'
      : null;
  }
  if (cards.length === 5) {
    if (cards.some((c) => isBombType(c.type))) return null;
    return new Set(cards.map((c) => c.type)).size === 5 ? 'five' : null;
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

function drawSafeCards(state: GameState, recipient: Player, count: number): Card[] {
  const gained: Card[] = [];
  const returnedBombs: Card[] = [];
  while (gained.length < count && state.deck.length > 0) {
    const c = popCardFromDeck(state, 'normal')!;
    if (isBombType(c.type)) {
      returnedBombs.push(c);
    } else {
      recipient.hand.push(c);
      gained.push(c);
    }
  }
  for (const b of returnedBombs) {
    const r = next(state.rng);
    state.rng = r.seed;
    const pos = Math.floor(r.value * (state.deck.length + 1));
    state.deck.splice(pos, 0, b);
  }
  if (returnedBombs.length > 0) delete state.bombPeek;
  return gained;
}

function drawActionCards(state: GameState, recipient: Player, count: number): Card[] {
  const gained: Card[] = [];
  const skipped: Card[] = [];
  while (gained.length < count && state.deck.length > 0) {
    const c = popCardFromDeck(state, 'normal')!;
    if (isActionCard(c)) {
      recipient.hand.push(c);
      gained.push(c);
    } else {
      skipped.push(c);
    }
  }
  if (skipped.length > 0) {
    state.deck.push(...skipped);
    const shuffled = shuffle(state.deck, state.rng);
    state.deck = shuffled.arr;
    state.rng = shuffled.seed;
    delete state.bombPeek;
  }
  return gained;
}

function markPlayerDead(state: GameState, victim: Player): void {
  victim.alive = false;
  victim.blind = false;
  delete victim.illTakeThatBy;
  delete victim.supremeOrderTurns;
  delete victim.undeadShieldFor;
  delete victim.frozenTurns;
  delete victim.exposedRounds;
  delete victim.skippedTurnsBank;
  delete victim.solarShieldActive;
  delete victim.pendingBonusTurns;
  for (const p of state.players) {
    if (p.illTakeThatBy === victim.id) {
      delete p.illTakeThatBy;
    }
    if (p.undeadShieldFor === victim.id) {
      delete p.undeadShieldFor;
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
  target2Name?: string,
  gambleBet?: GambleBet,
): string {
  switch (kind) {
    case 'pair':
      return `${actorName} đánh bộ 2 lá chọn ${targetName} — 💡 Cướp ngẫu nhiên 1 lá trên tay đối thủ`;
    case 'triple':
      return `${actorName} đánh bộ 3 lá đòi ${CARD_NAMES[namedType!]} từ ${targetName} — 💡 Đoạt đúng lá bài chỉ định`;
    case 'five':
      return `${actorName} đánh bộ 5 lá khác nhau lấy ${CARD_NAMES[namedType!]} — 💡 Chọn lấy 1 lá từ chồng bỏ`;
    case 'ritualForbiddenSeal':
      return namedType
        ? `${actorName} đánh ${CARD_NAMES.ritualForbiddenSeal} cấm [${CARD_NAMES[namedType]}] — 💡 ${CARD_SUMMARIES.ritualForbiddenSeal}`
        : `${actorName} đánh ${CARD_NAMES.ritualForbiddenSeal} — 💡 ${CARD_SUMMARIES.ritualForbiddenSeal}`;
    case 'ritualSoulLink':
    case 'gambleDiceDuel':
      return targetName && target2Name
        ? `${actorName} đánh ${CARD_NAMES[kind]} (${targetName} ⇄ ${target2Name}) — 💡 ${CARD_SUMMARIES[kind]}`
        : `${actorName} đánh ${CARD_NAMES[kind]} — 💡 ${CARD_SUMMARIES[kind]}`;
    case 'gambleMagicDice': {
      const betLabel = gambleBet === 'low' ? 'Xỉu (1–3)' : 'Tài (4–6)';
      return `${actorName} đánh ${CARD_NAMES.gambleMagicDice} [${betLabel}] vào ${targetName ?? ''} — 💡 ${CARD_SUMMARIES.gambleMagicDice}`;
    }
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

function resumeOrFinishHazyMoon(state: GameState, resume: HazyMoonResumeState): void {
  const remainingIds = resume.pendingPlayerIds.filter((id) => {
    const p = findPlayer(state, id);
    return Boolean(p && p.alive);
  });
  if (remainingIds.length > 0 && resume.cards.length > 0) {
    state.phase = {
      kind: 'duskHazyMoon',
      cards: [...resume.cards],
      pendingPlayerIds: remainingIds,
    };
    return;
  }
  if (resume.cards.length > 0) {
    for (let i = resume.cards.length - 1; i >= 0; i--) {
      state.deck.unshift(resume.cards[i]);
    }
    state.log.push(`🌫️ ${resume.cards.length} lá dư từ Mông Lung Tàn Nguyệt được trả lại đỉnh chồng rút.`);
  }
  state.phase = { kind: 'play' };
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
  cause: 'exploding' | 'imploding' | 'megaBomb',
  resumeGarbage?: readonly string[],
): void {
  const activeLink = state.soulLink?.playerIds.includes(victim.id) ? state.soulLink : undefined;
  const linkedPartnerId = activeLink?.playerIds.find((id) => id !== victim.id);
  const linkedPartner = linkedPartnerId ? findPlayer(state, linkedPartnerId) : undefined;
  if (activeLink) {
    delete state.soulLink;
  }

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

  const aliveAfterVictim = state.players.filter((p) => p.alive);
  if (aliveAfterVictim.length === 1) {
    if (linkedPartner && linkedPartner.alive) {
      // Edge-case 1v1 Soul Link: victim died first, partner pulled along dies second -> partner wins!
      state.phase = { kind: 'over', winnerId: linkedPartner.id };
      state.log.push(
        `⛓️ Liên Kết Tâm Linh: ${victim.name} nổ trước, ${linkedPartner.name} chết sau nên được xử thắng chung cuộc!`,
      );
      return;
    }
    state.phase = { kind: 'over', winnerId: aliveAfterVictim[0].id };
    state.log.push(`${aliveAfterVictim[0].name} là người chiến thắng!`);
    return;
  }

  let linkedPartnerDied = false;
  if (linkedPartner && linkedPartner.alive) {
    markPlayerDead(state, linkedPartner);
    linkedPartnerDied = true;
    state.log.push(
      `⛓️ Liên Kết Tâm Linh kéo ${linkedPartner.name} nổ chết theo ${victim.name}!`,
    );
    const aliveAfterLink = state.players.filter((p) => p.alive);
    if (aliveAfterLink.length === 1) {
      state.phase = { kind: 'over', winnerId: aliveAfterLink[0].id };
      state.log.push(`${aliveAfterLink[0].name} là người chiến thắng!`);
      return;
    }
  }

  maybeShuffleOnDraw(state, '🌀 Vô Tận Mê Trận: Chồng bài tự động xáo lại!');

  const activeTurnId = state.players[state.turnIndex]?.id;
  if (activeTurnId === victim.id || (linkedPartnerDied && activeTurnId === linkedPartner?.id)) {
    advanceTurnToNextAlive(state);
  }

  if (resumeGarbage) {
    resumeOrFinishGarbage(state, resumeGarbage);
  } else {
    state.phase = { kind: 'play' };
  }
}

function tryActivateUndeadShield(
  state: GameState,
  victim: Player,
  bomb: Card,
  endsTurn: boolean,
  resumeGarbage?: readonly string[],
): boolean {
  const shieldBearer = state.players.find((p) => p.alive && p.undeadShieldFor === victim.id);
  if (!shieldBearer) return false;

  delete shieldBearer.undeadShieldFor;
  if (shieldBearer.hand.length > 0) {
    state.recentCorpse = {
      victimId: shieldBearer.id,
      cards: shieldBearer.hand.map((c) => structuredClone(c)),
      lootedBy: [],
    };
  }
  markPlayerDead(state, shieldBearer);
  recordEvent(state, {
    kind: 'explode',
    victimId: shieldBearer.id,
    cause: 'exploding',
  });
  state.log.push(
    `⚰️ Khế Ước Tử Sĩ: ${shieldBearer.name} nổ chết thay cho ${victim.name}!`,
  );

  const alivePlayers = state.players.filter((p) => p.alive);
  if (alivePlayers.length === 1) {
    state.discard.push(bomb);
    state.phase = { kind: 'over', winnerId: alivePlayers[0].id };
    state.log.push(`${alivePlayers[0].name} là người chiến thắng!`);
    return true;
  }

  state.phase = {
    kind: 'defuse',
    playerId: victim.id,
    card: bomb,
    endsTurn,
    mustRevive: false,
    defuseVariant: 'undeadShield',
    ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
  };
  return true;
}

function triggerExploding(
  state: GameState,
  victim: Player,
  bomb: Card,
  endsTurn: boolean,
  resumeGarbage?: readonly string[],
): void {
  if (victim.solarShieldActive) {
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'solarShield',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'dawn',
      actorId: victim.id,
      targetIds: [victim.id],
      label: 'KHIÊN THÁI DƯƠNG!',
      cardType: 'dawnSolarShield',
    });
    state.log.push(
      `☀️ Khiên ${CARD_NAMES.dawnSolarShield}: ${victim.name} miễn tử trước Mèo Nổ mà không mất Gỡ Bom!`,
    );
    return;
  }

  if (victim.supremeOrderTurns && victim.supremeOrderTurns > 0) {
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'supremeOrder',
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'ritual',
      actorId: victim.id,
      targetIds: [victim.id],
      label: 'CHÍ TÔN MIỄN TỬ!',
      cardType: 'ritualSupremeOrder',
    });
    state.log.push(
      `👑 Ấn ${CARD_NAMES.ritualSupremeOrder}: ${victim.name} miễn tử trước Mèo Nổ mà không mất Gỡ Bom!`,
    );
    return;
  }

  const hasDead = state.players.some((p) => !p.alive);
  const defuseCard = victim.hand.find((c) => c.type === 'defuse');
  const zombieCard = victim.hand.find((c) => c.type === 'zombieKitten');
  const luckyCard = victim.hand.find((c) => c.type === 'luckyDefuse');
  const lowHandDefuseCard =
    victim.hand.length < 4 ? victim.hand.find((c) => c.type === 'lowHandDefuse') : undefined;
  const sacrificeCard =
    victim.hand.length >= 3 ? victim.hand.find((c) => c.type === 'sacrificeDefuse') : undefined;
  const ascensionCard = victim.hand.find((c) => c.type === 'ritualAscension');
  const ascensionNonRituals = ascensionCard
    ? victim.hand.filter((c) => !RITUAL_CARD_TYPES.has(c.type) && !isBombType(c.type))
    : [];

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

  if (ascensionCard) {
    takeCardFromHand(victim.hand, ascensionCard.id);
    state.discard.push(ascensionCard);
    const sacrificedCount = ascensionNonRituals.length;
    for (const c of ascensionNonRituals) {
      const removed = takeCardFromHand(victim.hand, c.id);
      if (removed) state.discard.push(removed);
    }
    state.phase = {
      kind: 'defuse',
      playerId: victim.id,
      card: bomb,
      endsTurn,
      mustRevive: false,
      defuseVariant: 'ritualAscension',
      ascensionDrawCount: sacrificedCount,
      ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
    };
    recordEvent(state, {
      kind: 'effect',
      effect: 'ritual',
      actorId: victim.id,
      targetIds: [victim.id],
      label: `THĂNG HOA · ${sacrificedCount} LÁ`,
      cardType: 'ritualAscension',
      fxMeta: { sacrificeCount: sacrificedCount },
    });
    state.log.push(
      sacrificedCount > 0
        ? `🐦‍🔥 ${victim.name} kích hoạt ${CARD_NAMES.ritualAscension}: hủy ${sacrificedCount} lá để hóa giải Mèo Nổ và rút lại ${sacrificedCount} lá an toàn!`
        : `🐦‍🔥 ${victim.name} kích hoạt ${CARD_NAMES.ritualAscension} (không cần hiến tế) để hóa giải Mèo Nổ!`,
    );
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

  const defuseCoinCard = victim.hand.find((c) => c.type === 'gambleDefuseCoin');
  if (defuseCoinCard) {
    takeCardFromHand(victim.hand, defuseCoinCard.id);
    state.discard.push(defuseCoinCard);
    const r = next(state.rng);
    state.rng = r.seed;
    const heads = r.value >= 0.5;
    if (heads) {
      state.phase = {
        kind: 'defuse',
        playerId: victim.id,
        card: bomb,
        endsTurn,
        mustRevive: false,
        defuseVariant: 'gambleDefuseCoin',
        ...(resumeGarbage ? { resumeGarbage: [...resumeGarbage] } : {}),
      };
      recordEvent(state, {
        kind: 'effect',
        effect: 'gambleCoin',
        actorId: victim.id,
        targetIds: [victim.id],
        label: '🪙 NGỬA · THOÁT CHẾT!',
        cardType: 'gambleDefuseCoin',
        fxMeta: { coin: 'heads', won: true },
      });
      state.log.push(
        `🪙 ${victim.name} tung ${CARD_NAMES.gambleDefuseCoin} ra NGỬA — thoát chết ngoạn mục!`,
      );
      return;
    }
    recordEvent(state, {
      kind: 'effect',
      effect: 'gambleCoin',
      actorId: victim.id,
      targetIds: [victim.id],
      label: '🪙 SẤP · PHÁT NỔ!',
      cardType: 'gambleDefuseCoin',
      fxMeta: { coin: 'tails', won: false },
    });
    state.log.push(`🪙 ${victim.name} tung ${CARD_NAMES.gambleDefuseCoin} ra SẤP!`);
  }

  if (tryActivateUndeadShield(state, victim, bomb, endsTurn, resumeGarbage)) {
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
    if (receiver.solarShieldActive) {
      state.phase = {
        kind: 'defuse',
        playerId: receiver.id,
        card: drawn,
        endsTurn,
        mustRevive: false,
        defuseVariant: 'solarShield',
      };
      recordEvent(state, {
        kind: 'effect',
        effect: 'dawn',
        actorId: receiver.id,
        targetIds: [receiver.id],
        label: 'KHIÊN THÁI DƯƠNG!',
        cardType: 'dawnSolarShield',
      });
      state.log.push(
        `☀️ Khiên ${CARD_NAMES.dawnSolarShield}: ${receiver.name} miễn tử trước Mèo Sập Nguồn!`,
      );
      return 'stopped';
    }
    if (receiver.supremeOrderTurns && receiver.supremeOrderTurns > 0) {
      state.phase = {
        kind: 'defuse',
        playerId: receiver.id,
        card: drawn,
        endsTurn,
        mustRevive: false,
        defuseVariant: 'supremeOrder',
      };
      recordEvent(state, {
        kind: 'effect',
        effect: 'ritual',
        actorId: receiver.id,
        targetIds: [receiver.id],
        label: 'CHÍ TÔN MIỄN TỬ!',
        cardType: 'ritualSupremeOrder',
      });
      state.log.push(
        `👑 Ấn ${CARD_NAMES.ritualSupremeOrder}: ${receiver.name} miễn tử trước Mèo Sập Nguồn!`,
      );
      return 'stopped';
    }
    if (tryActivateUndeadShield(state, receiver, drawn, endsTurn)) {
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
      if (p.solarShieldActive) {
        perPlayerLoss[p.id] = ` — ☀️ Khiên ${CARD_NAMES.dawnSolarShield} bảo vệ miễn tử!`;
        continue;
      }
      if (p.supremeOrderTurns && p.supremeOrderTurns > 0) {
        perPlayerLoss[p.id] = ` — 👑 Ấn ${CARD_NAMES.ritualSupremeOrder} bảo vệ miễn tử!`;
        continue;
      }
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
      pushScopedLog(state, '🛡️ Những người có bảo vệ đã sống sót qua Hủy Diệt Toàn Bàn.', perPlayerLoss);
    }
    for (const v of victims) {
      if (state.phase.kind === 'over') break;
      if (!v.alive) continue;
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
      fxMeta: { discardedCount: Math.min(2, receiver.hand.length) },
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

  if (drawn.type === 'trapSwapPoorest') {
    state.discard.push(drawn);
    recordEvent(state, {
      kind: 'effect',
      effect: 'trap',
      actorId: receiver.id,
      targetIds: [receiver.id],
      cardType: 'trapSwapPoorest',
    });
    const alive = state.players.filter((p) => p.alive);
    const minLen = Math.min(...alive.map((p) => p.hand.length));
    if (receiver.hand.length <= minLen) {
      state.log.push(
        `⚖️ ${receiver.name} dẫm phải ${CARD_NAMES.trapSwapPoorest} nhưng đang ít bài nhất bàn (${receiver.hand.length} lá) — bẫy tự vỡ!`,
      );
      if (endsTurn) finishOneTurn(state);
      return 'safe';
    }
    const candidates = alive.filter((p) => p.id !== receiver.id && p.hand.length === minLen);
    const r = next(state.rng);
    state.rng = r.seed;
    const poorest = candidates[Math.floor(r.value * candidates.length)];
    if (poorest) {
      const tmp = receiver.hand;
      receiver.hand = poorest.hand;
      poorest.hand = tmp;
      clearOwnerReveal(state, receiver.id);
      clearOwnerReveal(state, poorest.id);
      state.log.push(
        `⚖️ ${receiver.name} dính ${CARD_NAMES.trapSwapPoorest} — buộc hoán đổi toàn bộ tay bài với ${poorest.name} (${minLen} lá)!`,
      );
      if (enforceStreakingLimit(state, receiver, endsTurn)) return 'stopped';
      if (enforceStreakingLimit(state, poorest, false)) return 'stopped';
    }
    if (endsTurn) finishOneTurn(state);
    return 'safe';
  }

  if (drawn.type === 'trapMutualWipe') {
    state.discard.push(drawn);
    const victim = pickRandomTarget(state, receiver.id, true);
    const myCount = receiver.hand.length;
    for (const c of receiver.hand) state.discard.push(c);
    receiver.hand = [];
    clearOwnerReveal(state, receiver.id);
    if (victim) {
      const vicCount = victim.hand.length;
      for (const c of victim.hand) state.discard.push(c);
      victim.hand = [];
      clearOwnerReveal(state, victim.id);
      recordEvent(state, {
        kind: 'effect',
        effect: 'trap',
        actorId: receiver.id,
        targetIds: [receiver.id, victim.id],
        cardType: 'trapMutualWipe',
      });
      state.log.push(
        `💀 ${receiver.name} dẫm phải ${CARD_NAMES.trapMutualWipe} — hủy sạch ${myCount} lá của bản thân và ${vicCount} lá của ${victim.name}!`,
      );
    } else {
      recordEvent(state, {
        kind: 'effect',
        effect: 'trap',
        actorId: receiver.id,
        targetIds: [receiver.id],
        cardType: 'trapMutualWipe',
      });
      state.log.push(
        `💀 ${receiver.name} dẫm phải ${CARD_NAMES.trapMutualWipe} — hủy sạch ${myCount} lá trên tay!`,
      );
    }
    if (endsTurn) finishOneTurn(state);
    return 'safe';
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

  const customSubPacks: Array<[boolean, string, (startId: number) => Card[]]> = [
    [Boolean(options?.expansions?.custom), 'Võ Lâm Custom', createCustomGeneralCards],
    [Boolean(options?.expansions?.trap), 'Bẫy Rút', createTrapCards],
    [Boolean(options?.expansions?.noDefuse), 'Tuyệt Cảnh', createNoDefuseCards],
    [Boolean(options?.expansions?.lowHand), 'Tàn Thủ', createLowHandCards],
    [Boolean(options?.expansions?.ritual), 'Nghi Thức', createRitualCards],
    [Boolean(options?.expansions?.gamble), 'Đỏ Đen', createGambleCards],
    [Boolean(options?.expansions?.environment), 'Môi Trường', createEnvironmentCards],
    [Boolean(options?.expansions?.dawn), 'Hửng Đông', createDawnCards],
    [Boolean(options?.expansions?.dusk), 'Chạng Vạng', createDuskCards],
  ];
  const customPack: Card[] = [];
  const enabledCustomLabels: string[] = [];
  for (const [enabled, label, builder] of customSubPacks) {
    if (!enabled) continue;
    const batch = builder(nextId);
    customPack.push(...batch);
    nextId += batch.length;
    enabledCustomLabels.push(label);
  }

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

  const dealPerPlayer = Math.min(4, Math.floor(remaining.length / n));
  const players: Player[] = playerInfos.map((info) => {
    const hand = remaining.splice(0, dealPerPlayer);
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
  enabledPacks.push(...enabledCustomLabels);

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
      action.type === 'passNope' ||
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
      return handleNope(nextState, actor, action.cardId, action.discardCardId);
    case 'passNope':
      return { ok: true, state: nextState };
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
    case 'submitRps':
      return handleSubmitRps(nextState, actor, action.choice);
    case 'resolveRitualEqualize':
      return handleResolveRitualEqualize(nextState, actor, action.discardCardIds);
    case 'resolveRitualTribute':
      return handleResolveRitualTribute(nextState, actor, action.cardIds);
    case 'resolveDawnMorning':
      return handleResolveDawnMorning(nextState, actor, action.cardIds);
    case 'submitDawnClarity':
      return handleSubmitDawnClarity(nextState, actor, action.cardId);
    case 'resolvePickDiscard':
      return handleResolvePickDiscard(nextState, actor, action.cardIds);
    case 'resolveSelfDiscard':
      return handleResolveSelfDiscard(nextState, actor, action.cardIds);
    case 'resolveHazyMoon':
      return handleResolveHazyMoon(nextState, actor, action.cardId);
    case 'submitMoonlightGuide':
      return handleSubmitMoonlightGuide(nextState, actor, action.cardId);
  }
}

function getCloneableDiscardKind(state: GameState): PendingKind | null {
  const top = state.discard[state.discard.length - 1];
  if (
    !top ||
    UNCLONABLE_CARD_TYPES.has(top.type) ||
    !SINGLE_ACTION_TYPES.has(top.type) ||
    state.bannedCardTypes?.includes(top.type)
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

  if (state.bannedCardTypes?.includes(card.type)) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES[card.type]} (đã bị cấm vĩnh viễn) — vô hiệu!`);
    enforceStreakingLimit(state, actor, false);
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

  if (effectiveKind === 'massRevive' && !state.players.some((p) => !p.alive)) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES.massRevive} nhưng chưa có ai chết!`);
    return { ok: true, state };
  }
  if (
    effectiveKind === 'ritualSoulPurge' &&
    !state.players.some((p) => !p.alive && p.hand.length > 0)
  ) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES.ritualSoulPurge} nhưng không có xác chết còn bài!`);
    return { ok: true, state };
  }
  if (
    effectiveKind === 'ritualUltimate' &&
    !state.discard.some((c) => RITUAL_CARD_TYPES.has(c.type) && c.id !== card.id)
  ) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES.ritualUltimate} nhưng chồng bỏ không có Nghi Thức!`);
    return { ok: true, state };
  }
  if (effectiveKind === 'gambleBronzeAllIn' && actor.hand.length < 1) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES.gambleBronzeAllIn} nhưng không đủ bài cược!`);
    return { ok: true, state };
  }
  if (effectiveKind === 'gambleSilverAllIn' && actor.hand.length < 2) {
    state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES.gambleSilverAllIn} nhưng không đủ 2 lá cược!`);
    return { ok: true, state };
  }

  let sacrificedCount: number | undefined;
  if (RITUAL_CARD_TYPES.has(effectiveKind as CardType)) {
    const sacrificePool = actor.hand.filter(
      (c) => !RITUAL_CARD_TYPES.has(c.type) && !isBombType(c.type),
    );
    for (const sc of sacrificePool) {
      const removed = takeCardFromHand(actor.hand, sc.id);
      if (removed) state.discard.push(removed);
    }
    sacrificedCount = sacrificePool.length;
  }

  let target: Player | undefined;
  let target2: Player | undefined;
  let blindNamedType: CardType | undefined;
  let blindBet: GambleBet | undefined;

  if (TWO_ALIVE_TARGET_KINDS.has(effectiveKind)) {
    const alivePool = state.players.filter((p) => p.alive);
    if (alivePool.length < 2) {
      state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES[card.type]} nhưng không đủ 2 người sống!`);
      return { ok: true, state };
    }
    const r1 = next(state.rng);
    state.rng = r1.seed;
    const i1 = Math.floor(r1.value * alivePool.length);
    target = alivePool[i1];
    const remainingPool = alivePool.filter((p) => p.id !== target!.id);
    const r2 = next(state.rng);
    state.rng = r2.seed;
    target2 = remainingPool[Math.floor(r2.value * remainingPool.length)];
  } else if (ALIVE_TARGET_KINDS.has(effectiveKind) || effectiveKind === 'rpsAllIn') {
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
    if (effectiveKind === 'gambleMagicDice') {
      const rb = next(state.rng);
      state.rng = rb.seed;
      blindBet = rb.value >= 0.5 ? 'high' : 'low';
    }
  } else if (DEAD_TARGET_KINDS.has(effectiveKind)) {
    target = pickRandomTarget(state, actor.id, false);
    if (!target) {
      state.log.push(`${actor.name} đánh mù trúng ${CARD_NAMES[card.type]} nhưng chưa có ai chết!`);
      return { ok: true, state };
    }
  }

  if (effectiveKind === 'ritualForbiddenSeal') {
    const bannable = ALL_CARD_TYPES.filter(
      (t) =>
        !isBombType(t) &&
        !DEFUSE_LIKE_TYPES.has(t) &&
        !state.bannedCardTypes?.includes(t),
    );
    if (bannable.length > 0) {
      const rb = next(state.rng);
      state.rng = rb.seed;
      blindNamedType = bannable[Math.floor(rb.value * bannable.length)];
    }
  }

  const pending: PendingAction = {
    actorId: actor.id,
    cards: [card],
    kind: effectiveKind,
    ...(target ? { targetId: target.id } : {}),
    ...(target2 ? { targetId2: target2.id } : {}),
    ...(blindNamedType ? { namedType: blindNamedType } : {}),
    ...(blindBet ? { gambleBet: blindBet } : {}),
    ...(sacrificedCount !== undefined ? { sacrificedCount } : {}),
  };
  state.phase = { kind: 'nope', action: pending, nopes: 0 };
  state.log.push(
    describePlay(
      actor.name,
      effectiveKind,
      [card],
      target?.name,
      blindNamedType,
      target2?.name,
      blindBet,
    ),
  );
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

  if (
    state.activeEnvironment?.card.type === 'envEndlessDungeon' &&
    state.dungeonRoll?.playerId === actor.id &&
    state.dungeonRoll.locked
  ) {
    return fail(
      '⛓️ U Minh Thâm Ngục: Xúc xắc ra 4–6, lượt này chỉ được rút bài kết thúc lượt!',
    );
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
    if (state.bannedCardTypes?.includes(found.type)) {
      return fail(`Lá [${CARD_NAMES[found.type]}] đã bị xóa sổ vĩnh viễn khỏi ván đấu!`);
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

  if (DAWN_CARD_TYPES.has(kind as CardType) && (state.turnActionCardsPlayed ?? 0) > 0) {
    return fail('Hệ Hửng Đông chỉ được đánh khi là lá đầu tiên trong lượt');
  }
  if (DUSK_CARD_TYPES.has(kind as CardType) && (state.turnActionCardsPlayed ?? 0) < 1) {
    return fail('Hệ Chạng Vạng chỉ được đánh sau khi đã đánh ít nhất 1 lá khác trong lượt');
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

  if (kind === 'massRevive' && !state.players.some((p) => !p.alive)) {
    return fail('Chưa có người chơi nào bị loại để hồi sinh');
  }
  if (
    kind === 'ritualSoulPurge' &&
    !state.players.some((p) => !p.alive && p.hand.length > 0)
  ) {
    return fail('Không có người chơi đã chết nào còn bài trên tay');
  }
  if (kind === 'ritualUltimate' && !state.discard.some((c) => RITUAL_CARD_TYPES.has(c.type))) {
    return fail('Trong chồng bỏ chưa có lá Nghi Thức nào khác để thu hồi');
  }
  if (
    kind === 'dawnSunbathe' &&
    !state.discard.some((c) => !isBombType(c.type) && !state.bannedCardTypes?.includes(c.type))
  ) {
    return fail('Chồng bỏ chưa có lá bài hợp lệ nào để bốc');
  }
  if (
    kind === 'duskLunarRecall' &&
    !state.discard.some((c) => DUSK_CARD_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type))
  ) {
    return fail('Trong chồng bỏ chưa có lá Chạng Vạng nào khác để thu hồi');
  }

  const remainingAfterPlayCards = actor.hand.filter(
    (c) => !action.cardIds.includes(c.id) && c.id !== action.taxDiscardCardId,
  );
  if (kind === 'gambleBronzeAllIn' && remainingAfterPlayCards.length < 1) {
    return fail('Hào Đổ Thanh Đồng cần còn ít nhất 1 lá khác trên tay để đặt cược');
  }
  if (kind === 'gambleSilverAllIn' && remainingAfterPlayCards.length < 2) {
    return fail('Hào Đổ Bạch Ngân cần còn ít nhất 2 lá khác trên tay để đặt cược');
  }
  if (
    kind === 'gambleMagicDice' &&
    action.gambleBet !== 'high' &&
    action.gambleBet !== 'low'
  ) {
    return fail('Âm Dương Định Mệnh cần chọn Tài (4–6) hoặc Xỉu (1–3)');
  }

  const ritualSacrificePool = RITUAL_CARD_TYPES.has(kind as CardType)
    ? remainingAfterPlayCards.filter((c) => !RITUAL_CARD_TYPES.has(c.type) && !isBombType(c.type))
    : [];
  if (kind === 'ritualSecretArt' && ritualSacrificePool.length < 1) {
    return fail('Truyền Thừa Tuyệt Học cần ít nhất 1 lá bài không phải Nghi Thức/Bom để hiến tế');
  }

  let target: Player | undefined;
  let target2: Player | undefined;
  if (TWO_ALIVE_TARGET_KINDS.has(kind)) {
    if (!action.targetId || !action.targetId2) {
      return fail('Cần chọn đủ 2 người chơi còn sống trên bàn');
    }
    if (action.targetId === action.targetId2) {
      return fail('2 người chơi được chọn phải khác nhau');
    }
    target = findPlayer(state, action.targetId);
    target2 = findPlayer(state, action.targetId2);
    if (!target || !target.alive || !target2 || !target2.alive) {
      return fail('Cả 2 người chơi mục tiêu đều phải còn sống');
    }
  } else if (kind === 'rpsAllIn') {
    if (action.targetId) {
      if (action.targetId === actor.id) {
        return fail('Không thể tự quyết đấu với chính mình');
      }
      target = findPlayer(state, action.targetId);
      if (!target || !target.alive) {
        return fail('Đối thủ quyết đấu không hợp lệ');
      }
    } else {
      target = pickRandomTarget(state, actor.id, true);
      if (!target) {
        return fail('Không có đối thủ còn sống để quyết đấu');
      }
    }
  } else if (ALIVE_TARGET_KINDS.has(kind)) {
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
    if (state.bannedCardTypes?.includes(action.namedType)) {
      return fail(`Loại bài [${CARD_NAMES[action.namedType]}] đã bị xóa sổ vĩnh viễn`);
    }
    if (
      kind === 'five' &&
      (action.namedType === 'exploding' || action.namedType === 'imploding')
    ) {
      return fail('Không thể lấy Mèo Nổ hoặc Mèo Sập Nguồn từ chồng bỏ');
    }
  } else if (kind === 'ritualForbiddenSeal') {
    if (!action.namedType || !VALID_CARD_TYPES.has(action.namedType)) {
      return fail('Cần chọn 1 loại lá bài để xóa sổ vĩnh viễn');
    }
    if (isBombType(action.namedType) || DEFUSE_LIKE_TYPES.has(action.namedType)) {
      return fail('Không thể cấm Bom hoặc Gỡ Bom bằng Thái Thượng Vong Tình');
    }
    if (state.bannedCardTypes?.includes(action.namedType)) {
      return fail('Loại lá bài này đã bị xóa sổ từ trước');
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

  let sacrificedCount: number | undefined;
  if (RITUAL_CARD_TYPES.has(kind as CardType)) {
    for (const sc of ritualSacrificePool) {
      const removed = takeCardFromHand(actor.hand, sc.id);
      if (removed) state.discard.push(removed);
    }
    sacrificedCount = ritualSacrificePool.length;
    if (sacrificedCount > 0) {
      pushScopedLog(
        state,
        `🕯️ ${actor.name} hiến tế ${sacrificedCount} lá không phải Nghi Thức để khai mở [${CARD_NAMES[kind as CardType]}]!`,
        { [actor.id]: ` — 🔥 Đã hiến tế: [${formatCardList(ritualSacrificePool)}]` },
      );
    } else {
      state.log.push(
        `💎 ${actor.name} khai mở [${CARD_NAMES[kind as CardType]}] mà không cần hiến tế!`,
      );
    }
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
    ...(target2 ? { targetId2: target2.id } : {}),
    ...(kind === 'triple' || kind === 'five' || kind === 'ritualForbiddenSeal'
      ? { namedType: action.namedType }
      : {}),
    ...(kind === 'divinePower' ? { divineMode: action.divineMode ?? 'attack3' } : {}),
    ...(clampedDrawCount !== undefined ? { drawCount: clampedDrawCount } : {}),
    ...(tradeCard ? { tradeCardId: tradeCard.id } : {}),
    ...(kind === 'gambleMagicDice' ? { gambleBet: action.gambleBet } : {}),
    ...(sacrificedCount !== undefined ? { sacrificedCount } : {}),
  };

  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'nope', action: pending, nopes: 0, nopeTier: 0 };
  state.log.push(
    describePlay(
      actor.name,
      kind,
      cards,
      target?.name,
      action.namedType,
      target2?.name,
      action.gambleBet,
    ),
  );
  enforceStreakingLimit(state, actor, false);
  return { ok: true, state };
}

function handleNope(
  state: GameState,
  actor: Player,
  cardId: number,
  discardCardId?: number,
): ActionResult {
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
    state.phase.lastNopeActorId = undefined;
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
  let extraDiscard: Card | undefined;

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
    if (currentTier >= 2) {
      return fail('Không thể đánh đè lên lá chặn cấp cao hơn hoặc ngang cấp khóa');
    }
    if (discardCardId === undefined || discardCardId === cardId) {
      return fail('Cần chọn 1 lá bài khác trên tay để bỏ kèm Tuyệt Chuyển Tinh Di');
    }
    const fodder = actor.hand.find((c) => c.id === discardCardId);
    if (!fodder) {
      return fail('Không tìm thấy lá bài bỏ kèm trên tay');
    }
    if (isBombType(fodder.type)) {
      return fail('Không được bỏ lá Bom làm cái giá cho Tuyệt Chuyển Tinh Di');
    }
    extraDiscard = fodder;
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
  if (extraDiscard) {
    takeCardFromHand(actor.hand, extraDiscard.id);
    state.discard.push(extraDiscard);
  }
  state.discard.push(card);
  state.phase.nopes += 1;
  state.phase.nopeTier = playedTier;
  state.phase.lastNopeActorId = actor.id;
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
  if (extraDiscard) {
    pushScopedLog(
      state,
      `${actor.name} đánh ${CARD_NAMES[card.type]} (bỏ kèm 1 lá, lần ${state.phase.nopes}) — 💡 ${CARD_SUMMARIES[card.type] ?? 'Chặn hành động hiện tại'}`,
      { [actor.id]: ` — 🃏 Đã bỏ: [${CARD_NAMES[extraDiscard.type]}]` },
    );
  } else {
    state.log.push(`${actor.name} đánh ${CARD_NAMES[card.type]} (lần ${state.phase.nopes}) — 💡 ${CARD_SUMMARIES[card.type] ?? 'Chặn hành động hiện tại'}`);
  }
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
    const drawnCards = drawSafeCards(state, actor, 4);
    state.log.push(`🐦‍🔥 ${actor.name} hồi phục ${drawnCards.length} lá an toàn nhờ ${CARD_NAMES.lowHandDefuse}!`);
  }

  // Nghi Thức: Vũ Hóa Thăng Hoa (ritualAscension): draw X safe cards matching sacrificed count
  if (phase.kind === 'defuse' && phase.defuseVariant === 'ritualAscension' && phase.ascensionDrawCount) {
    const drawnCards = drawSafeCards(state, actor, phase.ascensionDrawCount);
    recordEvent(state, {
      kind: 'effect', effect: 'ritual', actorId: actor.id, cardType: 'ritualAscension',
      fxMeta: { movedCount: drawnCards.length },
    });
    state.log.push(
      `🐦‍🔥 ${actor.name} hoàn tất ${CARD_NAMES.ritualAscension}, rút bù ${drawnCards.length} lá an toàn!`,
    );
  }

  if (phase.kind === 'defuse' && phase.resumeGarbage) {
    resumeOrFinishGarbage(state, phase.resumeGarbage);
    return { ok: true, state };
  }
  if ((phase.kind === 'defuse' || phase.kind === 'placeImploding') && phase.resumeHazyMoon) {
    resumeOrFinishHazyMoon(state, phase.resumeHazyMoon);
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
  const resumeHazy = state.phase.resumeHazyMoon;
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
  if (resumeHazy) {
    resumeOrFinishHazyMoon(state, resumeHazy);
    return { ok: true, state };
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
  recordEvent(state, {
    kind: 'effect', effect: 'customSkill', actorId: actor.id, cardType: 'drawThreePutOneBottom',
    fxMeta: { returnedToBottom: true, movedCount: 0 },
  });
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
    if (tryActivateUndeadShield(state, actor, bombCard, endsTurn)) {
      return { ok: true, state };
    }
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

function rpsBeats(a: RpsChoice, b: RpsChoice): boolean {
  return (
    (a === 'rock' && b === 'scissors') ||
    (a === 'scissors' && b === 'paper') ||
    (a === 'paper' && b === 'rock')
  );
}

function handleSubmitRps(
  state: GameState,
  actor: Player,
  choice: RpsChoice,
): ActionResult {
  if (state.phase.kind !== 'rpsDuel') {
    return fail('Hiện không có trận quyết đấu Kéo–Búa–Bao nào');
  }
  const { challengerId, opponentId, choices, round } = state.phase;
  if (actor.id !== challengerId && actor.id !== opponentId) {
    return fail('Bạn không phải người tham gia trận quyết đấu này');
  }
  if (choice !== 'rock' && choice !== 'paper' && choice !== 'scissors') {
    return fail('Lựa chọn quyết đấu không hợp lệ');
  }
  if (choices[actor.id]) {
    return fail('Bạn đã chọn chiêu cho hiệp này rồi');
  }

  choices[actor.id] = choice;
  const cChoice = choices[challengerId];
  const oChoice = choices[opponentId];
  if (!cChoice || !oChoice) {
    state.log.push(`✊ ${actor.name} đã chốt chiêu quyết đấu — đang chờ đối thủ!`);
    return { ok: true, state };
  }

  const challenger = findPlayer(state, challengerId);
  const opponent = findPlayer(state, opponentId);
  if (!challenger || !challenger.alive || !opponent || !opponent.alive) {
    state.phase = { kind: 'play' };
    return { ok: true, state };
  }

  if (cChoice === oChoice) {
    recordEvent(state, {
      kind: 'effect',
      effect: 'rpsDuel',
      actorId: challengerId,
      targetIds: [opponentId],
      cardType: 'rpsAllIn',
      label: 'HÒA — ĐẤU LẠI!',
      fxMeta: { rps: { a: cChoice, b: oChoice, tie: true } },
    });
    state.log.push(
      `✊ ${challenger.name} vs ${opponent.name} HÒA hiệp ${round} — đấu lại ngay!`,
    );
    state.phase = {
      kind: 'rpsDuel',
      challengerId,
      opponentId,
      choices: {},
      round: round + 1,
      lastTie: { challengerChoice: cChoice, opponentChoice: oChoice },
    };
    return { ok: true, state };
  }

  const challengerWon = rpsBeats(cChoice, oChoice);
  const winner = challengerWon ? challenger : opponent;
  const loser = challengerWon ? opponent : challenger;
  const takenCount = loser.hand.length;
  const transferred = [...loser.hand];
  // Atomic whole-hand transfer so streaking + exploding move together safely
  winner.hand.push(...loser.hand);
  loser.hand = [];
  clearOwnerReveal(state, winner.id);
  clearOwnerReveal(state, loser.id);
  state.phase = { kind: 'play' };

  recordEvent(state, {
    kind: 'effect',
    effect: 'rpsDuel',
    actorId: challengerId,
    targetIds: [opponentId],
    cardType: 'rpsAllIn',
    label: `${winner.name} THẮNG +${takenCount} LÁ!`,
    fxMeta: {
      rps: { a: cChoice, b: oChoice, winnerName: winner.name, tie: false },
      won: challengerWon,
    },
  });
  pushScopedLog(
    state,
    `⚔️ ${winner.name} đánh bại ${loser.name} trong ${CARD_NAMES.rpsAllIn} và đoạt toàn bộ ${takenCount} lá trên tay!`,
    transferred.length > 0
      ? {
          [winner.id]: ` — 🏆 Thu chiến lợi phẩm: [${formatCardList(transferred)}]`,
          [loser.id]: ` — 💔 Mất sạch ${takenCount} lá về tay ${winner.name}`,
        }
      : undefined,
  );
  enforceStreakingLimit(state, winner, false);
  return { ok: true, state };
}

function handleResolveRitualEqualize(
  state: GameState,
  actor: Player,
  discardCardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'ritualEqualize') {
    return fail('Hiện không ở bước Chuyển Họa Vi Phúc');
  }
  if (!state.phase.pendingPlayerIds.includes(actor.id)) {
    return fail('Bạn không cần hủy bài cho nghi thức này');
  }
  const { actorId, targetCount, pendingPlayerIds } = state.phase;
  const needed = Math.max(0, actor.hand.length - targetCount);
  if (new Set(discardCardIds).size !== discardCardIds.length) {
    return fail('Danh sách lá bài bị trùng');
  }
  if (discardCardIds.length !== needed) {
    return fail(`Cần chọn đúng ${needed} lá bài để hủy về còn ${targetCount} lá`);
  }

  const chosen: Card[] = [];
  for (const cid of discardCardIds) {
    const found = actor.hand.find((c) => c.id === cid);
    if (!found) return fail('Có lá bài không tồn tại trên tay bạn');
    chosen.push(found);
  }
  for (const cid of discardCardIds) {
    const removed = takeCardFromHand(actor.hand, cid)!;
    state.discard.push(removed);
  }
  clearOwnerReveal(state, actor.id);
  pushScopedLog(
    state,
    `⚖️ ${actor.name} hủy ${chosen.length} lá theo ${CARD_NAMES.ritualEqualizeCurse} (còn ${actor.hand.length} lá).`,
    chosen.length > 0 ? { [actor.id]: ` — 🔥 Đã hủy: [${formatCardList(chosen)}]` } : undefined,
  );

  const remaining = pendingPlayerIds.filter((id) => {
    if (id === actor.id) return false;
    const p = findPlayer(state, id);
    return Boolean(p && p.alive && p.hand.length > targetCount);
  });

  if (remaining.length > 0) {
    state.phase = { kind: 'ritualEqualize', actorId, targetCount, pendingPlayerIds: remaining };
    return { ok: true, state };
  }

  state.phase = { kind: 'play' };
  for (const p of state.players) {
    if (p.alive && enforceStreakingLimit(state, p, false)) {
      break;
    }
  }
  return { ok: true, state };
}

function handleResolveDawnMorning(
  state: GameState,
  actor: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'dawnMorning' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước chọn bài Hửng Đông: Thự Quang Sơ Hiện');
  }
  const pool = state.phase.cards;
  const maxAllowed = Math.min(3, pool.length);
  const uniqueIds = [...new Set(cardIds)];
  if (uniqueIds.length !== cardIds.length) {
    return fail('Danh sách lá bài được chọn bị trùng');
  }
  if (uniqueIds.length < 1 || uniqueIds.length > maxAllowed) {
    return fail(`Cần chọn từ 1 đến ${maxAllowed} lá bài để giữ về tay`);
  }
  const poolById = new Map(pool.map((c) => [c.id, c]));
  const picked: Card[] = [];
  for (const cid of uniqueIds) {
    const found = poolById.get(cid);
    if (!found) return fail('Lá bài chọn không nằm trong nhóm lá đầu');
    picked.push(found);
  }
  const chosenSet = new Set(uniqueIds);
  const leftovers = pool.filter((c) => !chosenSet.has(c.id));
  for (let i = leftovers.length - 1; i >= 0; i--) {
    state.deck.unshift(leftovers[i]);
  }
  state.phase = { kind: 'play' };
  clearOwnerReveal(state, actor.id);
  pushScopedLog(
    state,
    `🌅 ${actor.name} chọn lấy ${picked.length} lá từ đỉnh chồng rút (${CARD_NAMES.dawnMorning}), trả lại ${leftovers.length} lá.`,
    { [actor.id]: ` — 🃏 Đã lấy: [${formatCardList(picked)}]` },
  );
  for (const c of picked) {
    if (state.phase.kind !== 'play' || !actor.alive) {
      actor.hand.push(c);
      continue;
    }
    deliverDrawnToPlayer(state, actor, c, false);
  }
  return { ok: true, state };
}

function handleSubmitDawnClarity(
  state: GameState,
  giver: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'dawnClarity') {
    return fail('Hiện không ở bước cống nạp Quang Minh Phổ Chiếu');
  }
  if (!state.phase.pendingPlayerIds.includes(giver.id)) {
    return fail('Bạn không cần nộp bài trong lượt này');
  }
  const actor = findPlayer(state, state.phase.actorId);
  if (!actor || !actor.alive) {
    state.phase = { kind: 'play' };
    return { ok: true, state };
  }
  const removed = takeCardFromHand(giver.hand, cardId);
  if (!removed) return fail('Lá bài không có trên tay bạn');
  actor.hand.push(removed);
  clearOwnerReveal(state, giver.id);
  clearOwnerReveal(state, actor.id);
  pushScopedLog(
    state,
    `☀️ ${giver.name} cống nạp 1 lá cho ${actor.name} (${CARD_NAMES.dawnClarity})`,
    {
      [giver.id]: ` — 🃏 Đã đưa: [${CARD_NAMES[removed.type]}]`,
      [actor.id]: ` — 🃏 Nhận được: [${CARD_NAMES[removed.type]}]`,
    },
  );
  const remaining = state.phase.pendingPlayerIds.filter((id) => {
    if (id === giver.id) return false;
    const p = findPlayer(state, id);
    return Boolean(p && p.alive && p.hand.length > 0);
  });
  if (remaining.length > 0) {
    state.phase = { kind: 'dawnClarity', actorId: actor.id, pendingPlayerIds: remaining };
    return { ok: true, state };
  }
  state.phase = { kind: 'play' };
  enforceStreakingLimit(state, actor, false);
  return { ok: true, state };
}

function isEligiblePickDiscardCard(
  state: GameState,
  card: Card,
  filter: 'any' | 'environment' | 'dusk',
  excludeCardId?: number,
): boolean {
  if (card.id === excludeCardId) return false;
  if (isBombType(card.type) || state.bannedCardTypes?.includes(card.type)) return false;
  if (filter === 'environment') return ENVIRONMENT_TYPES.has(card.type);
  if (filter === 'dusk') return DUSK_CARD_TYPES.has(card.type);
  return true;
}

function handleResolvePickDiscard(
  state: GameState,
  actor: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'pickDiscard' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước chọn bốc từ chồng bỏ');
  }
  const { maxPicks, filter, excludeCardId, source } = state.phase;
  const eligible = state.discard.filter((c) =>
    isEligiblePickDiscardCard(state, c, filter, excludeCardId),
  );
  if (eligible.length === 0) {
    state.phase = { kind: 'play' };
    return { ok: true, state };
  }
  const uniqueIds = [...new Set(cardIds)];
  if (uniqueIds.length !== cardIds.length) {
    return fail('Danh sách lá chọn bị trùng');
  }
  const cap = Math.min(maxPicks, eligible.length);
  if (uniqueIds.length < 1 || uniqueIds.length > cap) {
    return fail(`Cần chọn từ 1 đến ${cap} lá hợp lệ từ chồng bỏ`);
  }
  const eligibleIds = new Set(eligible.map((c) => c.id));
  const picked: Card[] = [];
  for (const cid of uniqueIds) {
    if (!eligibleIds.has(cid)) {
      return fail('Có lá bài không hợp lệ để bốc từ chồng bỏ');
    }
    const idx = state.discard.findIndex((c) => c.id === cid);
    if (idx !== -1) {
      picked.push(state.discard.splice(idx, 1)[0]);
    }
  }
  actor.hand.push(...picked);
  recordEvent(state, {
    kind: 'effect', effect: source === 'duskLunarRecall' ? 'dusk' : 'dawn',
    actorId: actor.id, cardType: source, fxMeta: { movedCount: picked.length },
  });
  clearOwnerReveal(state, actor.id);
  state.phase = { kind: 'play' };
  state.log.push(
    `🃏 ${actor.name} thu hồi ${picked.length} lá từ chồng bỏ (${CARD_NAMES[source]}): [${formatCardList(picked)}]`,
  );
  return { ok: true, state };
}

function handleResolveSelfDiscard(
  state: GameState,
  actor: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'selfDiscard' || state.phase.playerId !== actor.id) {
    return fail('Hiện không ở bước chọn bài tự bỏ');
  }
  const needed = Math.min(state.phase.count, actor.hand.length);
  const uniqueIds = [...new Set(cardIds)];
  if (uniqueIds.length !== cardIds.length || uniqueIds.length !== needed) {
    return fail(`Cần chọn đúng ${needed} lá bài trên tay để bỏ`);
  }
  const discarded: Card[] = [];
  const hasNonBomb = actor.hand.some((c) => c.type !== 'exploding');
  for (const cid of uniqueIds) {
    const found = actor.hand.find((c) => c.id === cid);
    if (!found) return fail('Có lá bài không tồn tại trên tay bạn');
    if (found.type === 'exploding' && hasNonBomb) {
      return fail('Không thể tự bỏ Mèo Nổ khi vẫn còn lá khác trên tay');
    }
  }
  for (const cid of uniqueIds) {
    const removed = takeCardFromHand(actor.hand, cid)!;
    state.discard.push(removed);
    discarded.push(removed);
  }
  const sourceName = CARD_NAMES[state.phase.source];
  state.phase = { kind: 'play' };
  pushScopedLog(
    state,
    `🔥 ${actor.name} bỏ ${discarded.length} lá (${sourceName})`,
    discarded.length > 0 ? { [actor.id]: ` — 🃏 Đã bỏ: [${formatCardList(discarded)}]` } : undefined,
  );
  return { ok: true, state };
}

function handleResolveHazyMoon(
  state: GameState,
  picker: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'duskHazyMoon') {
    return fail('Hiện không ở bước Mông Lung Tàn Nguyệt');
  }
  if (state.phase.pendingPlayerIds[0] !== picker.id) {
    return fail('Chưa tới lượt bạn chọn lá từ Mông Lung Tàn Nguyệt');
  }
  const idx = state.phase.cards.findIndex((c) => c.id === cardId);
  if (idx === -1) return fail('Lá bài chọn không còn trong nhóm lật ngửa');
  const remainingCards = [...state.phase.cards];
  const chosen = remainingCards.splice(idx, 1)[0];
  const remainingQueue = state.phase.pendingPlayerIds.slice(1);
  state.phase = { kind: 'play' };
  deliverDrawnToPlayer(
    state,
    picker,
    chosen,
    false,
    `🌫️ ${picker.name} chọn lấy [${CARD_NAMES[chosen.type]}] từ Mông Lung Tàn Nguyệt`,
  );
  const nextPhase = state.phase as GameState['phase'];
  if (
    nextPhase.kind === 'defuse' ||
    nextPhase.kind === 'placeImploding' ||
    nextPhase.kind === 'choiceTrap'
  ) {
    nextPhase.resumeHazyMoon = {
      cards: remainingCards,
      pendingPlayerIds: remainingQueue,
    };
    return { ok: true, state };
  }
  if (nextPhase.kind === 'play') {
    resumeOrFinishHazyMoon(state, {
      cards: remainingCards,
      pendingPlayerIds: remainingQueue,
    });
  }
  return { ok: true, state };
}

function handleSubmitMoonlightGuide(
  state: GameState,
  victim: Player,
  cardId: number,
): ActionResult {
  if (state.phase.kind !== 'duskMoonlightGuide' || state.phase.victimId !== victim.id) {
    return fail('Hiện không ở bước nộp bài Nguyệt Hoa Dẫn Lộ');
  }
  const recipientId = state.phase.remainingRecipientIds[0];
  const recipient = recipientId ? findPlayer(state, recipientId) : undefined;
  if (!recipient || !recipient.alive) {
    const rest = state.phase.remainingRecipientIds.slice(1).filter((id) => findPlayer(state, id)?.alive);
    state.phase =
      rest.length > 0 && victim.hand.length > 0
        ? { kind: 'duskMoonlightGuide', victimId: victim.id, remainingRecipientIds: rest }
        : { kind: 'play' };
    return { ok: true, state };
  }
  const removed = takeCardFromHand(victim.hand, cardId);
  if (!removed) return fail('Lá bài không có trên tay bạn');
  recipient.hand.push(removed);
  clearOwnerReveal(state, recipient.id);
  state.log.push(
    `🔦 ${victim.name} nộp [${CARD_NAMES[removed.type]}] cho ${recipient.name} (${CARD_NAMES.duskMoonlightGuide})`,
  );
  const remaining = state.phase.remainingRecipientIds.slice(1).filter((id) => {
    const p = findPlayer(state, id);
    return Boolean(p && p.alive);
  });
  if (remaining.length > 0 && victim.hand.length > 0) {
    state.phase = {
      kind: 'duskMoonlightGuide',
      victimId: victim.id,
      remainingRecipientIds: remaining,
    };
    return { ok: true, state };
  }
  state.phase = { kind: 'play' };
  for (const p of state.players) {
    if (p.alive && enforceStreakingLimit(state, p, false)) break;
  }
  return { ok: true, state };
}

function handleResolveRitualTribute(
  state: GameState,
  actor: Player,
  cardIds: number[],
): ActionResult {
  if (state.phase.kind !== 'ritualTribute' || state.phase.actorId !== actor.id) {
    return fail('Hiện không ở bước Vạn Bang Triều Cống của bạn');
  }
  const { remainingTargetIds, currentTargetId, picksAllowed, pickedDefuse } = state.phase;
  const target = findPlayer(state, currentTargetId);
  if (!target || !target.alive) {
    return fail('Mục tiêu triều cống không còn hợp lệ');
  }

  const required = Math.min(picksAllowed, target.hand.length);
  if (new Set(cardIds).size !== cardIds.length) {
    return fail('Danh sách lá bài chọn bị trùng');
  }
  if (cardIds.length !== required) {
    return fail(`Cần chọn đúng ${required} lá từ tay ${target.name}`);
  }

  const chosen: Card[] = [];
  for (const cid of cardIds) {
    const found = target.hand.find((c) => c.id === cid);
    if (!found) return fail('Lá bài đã chọn không còn trên tay đối thủ');
    chosen.push(found);
  }

  const pickedDefuseCount = chosen.filter((c) => DEFUSE_LIKE_TYPES.has(c.type)).length;
  const maxDefusesAllowedNow = pickedDefuse ? 0 : 1;
  if (pickedDefuseCount > maxDefusesAllowedNow) {
    const nonDefuseCount = target.hand.filter((c) => !DEFUSE_LIKE_TYPES.has(c.type)).length;
    const minForcedDefuses = Math.max(0, required - nonDefuseCount);
    if (pickedDefuseCount > Math.max(maxDefusesAllowedNow, minForcedDefuses)) {
      return fail(
        `Trong cả lượt ${CARD_NAMES.ritualTribute} chỉ được chọn lấy tối đa 1 lá Gỡ Bom!`,
      );
    }
  }

  for (const cid of cardIds) {
    const removed = takeCardFromHand(target.hand, cid)!;
    actor.hand.push(removed);
  }
  clearOwnerReveal(state, target.id);
  const nextPickedDefuse = pickedDefuse || pickedDefuseCount > 0;

  if (chosen.length > 0) {
    recordEvent(state, {
      kind: 'steal',
      fromId: target.id,
      toId: actor.id,
      source: 'ritualTribute',
      cardType: chosen[0].type,
    });
    pushScopedLog(
      state,
      `🏛️ ${actor.name} triều cống lấy ${chosen.length} lá từ ${target.name}!`,
      {
        [actor.id]: ` — 🃏 Đã lấy: [${formatCardList(chosen)}]`,
        [target.id]: ` — 🃏 Bị lấy: [${formatCardList(chosen)}]`,
      },
    );
  }

  let nextId: string | undefined;
  const queue = [...remainingTargetIds];
  while (queue.length > 0) {
    const candidateId = queue.shift()!;
    const candidate = findPlayer(state, candidateId);
    if (candidate && candidate.alive && candidate.hand.length > 0) {
      nextId = candidate.id;
      break;
    }
  }

  if (nextId) {
    state.phase = {
      kind: 'ritualTribute',
      actorId: actor.id,
      remainingTargetIds: queue,
      currentTargetId: nextId,
      picksAllowed: 1,
      pickedDefuse: nextPickedDefuse,
    };
    return { ok: true, state };
  }

  state.phase = { kind: 'play' };
  for (const p of state.players) {
    if (p.alive && enforceStreakingLimit(state, p, false)) {
      break;
    }
  }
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
  const { action, nopes, lastNopeActorId } = nextState.phase as Extract<GameState['phase'], { kind: 'nope' }>;
  const actor = findPlayer(nextState, action.actorId);
  const blocker = lastNopeActorId ? findPlayer(nextState, lastNopeActorId) : undefined;

  if (nopes % 2 === 1) {
    nextState.phase = { kind: 'play' };
    recordEvent(nextState, {
      kind: 'effect',
      effect: 'nopeBlocked',
      actorId: blocker?.id ?? action.actorId,
      targetIds: [action.actorId],
    });
    nextState.log.push(
      `Hành động của ${actor?.name ?? action.actorId} đã bị ${blocker ? `${blocker.name} dùng Không! ` : 'Không! '}chặn`,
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
      onTurnEntered(nextState, action.actorId);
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
      onTurnEntered(nextState, action.actorId);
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
        onTurnEntered(nextState, action.actorId);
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
        fxMeta: { discardedCount: burnCount },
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
          fxMeta: { discardedCount: droppedCards.length },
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
        const fxMeta = { movedCount: 0 };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'drawToFive',
          fxMeta,
        });
        while (actor.hand.length < 5 && nextState.deck.length > 0 && nextState.phase.kind === 'play' && actor.alive) {
          const c = popCardFromDeck(nextState, 'normal')!;
          fxMeta.movedCount += 1;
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
          fxMeta: { movedCount: picked.length, returnedToBottom: picked.length === 1 },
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
        onTurnEntered(nextState, action.actorId);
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
          fxMeta: { discardedCount: droppedCards.length },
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
        const fxMeta = { movedCount: 0 };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          label: `RÚT ${count} LÁ!`,
          cardType: 'noDefuseAttack',
          fxMeta,
        });
        for (let i = 0; i < count && nextState.deck.length > 0 && nextState.phase.kind === 'play'; i++) {
          const c = popCardFromDeck(nextState, 'normal')!;
          fxMeta.movedCount += 1;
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
        const fxMeta = { movedCount: 0 };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'customSkill',
          actorId: action.actorId,
          targetIds: [actor.id],
          cardType: 'lowHandAttack',
          fxMeta,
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
            fxMeta.movedCount += 1;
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
    case 'massRevive': {
      nextState.phase = { kind: 'play' };
      const revived: Player[] = [];
      for (const p of nextState.players) {
        if (!p.alive) {
          p.alive = true;
          delete p.undeadShieldFor;
          if (p.hand.length === 0) {
            drawSafeCards(nextState, p, 2);
          }
          revived.push(p);
        }
      }
      if (revived.length > 0) {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'revive',
          actorId: action.actorId,
          targetIds: revived.map((r) => r.id),
          label: `HỒI SINH ${revived.length} NGƯỜI!`,
          cardType: 'massRevive',
        });
        nextState.log.push(
          `✨ ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.massRevive} hồi sinh ${revived.map((r) => r.name).join(', ')} quay lại ván đấu!`,
        );
      }
      return nextState;
    }
    case 'randomAttack': {
      const target = pickRandomTarget(nextState, action.actorId, true);
      nextState.phase = { kind: 'play' };
      if (target) {
        const targetIdx = nextState.players.findIndex((p) => p.id === target.id);
        if (targetIdx !== -1) {
          const nextTurns =
            nextState.turnsRemaining === 1 ? 2 : nextState.turnsRemaining + 2;
          nextState.turnIndex = targetIdx;
          nextState.turnsRemaining = nextTurns;
          onTurnEntered(nextState, action.actorId);
          recordEvent(nextState, {
            kind: 'effect',
            effect: 'targetedAttack',
            actorId: action.actorId,
            targetIds: [target.id],
            label: `×${nextTurns} lượt`,
            cardType: 'randomAttack',
          });
          nextState.log.push(
            `🏹 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.randomAttack} dồn ${nextTurns} lượt ngẫu nhiên sang ${target.name}!`,
          );
        }
      }
      return nextState;
    }
    case 'birthdayGift': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const top =
        nextState.deck.length > 0 ? popCardFromDeck(nextState, 'normal') : undefined;
      if (!top) {
        nextState.log.push(
          `🎁 ${actor.name} mở ${CARD_NAMES.birthdayGift} nhưng chồng rút đã hết!`,
        );
        return nextState;
      }
      const giftedCards: Card[] = [];
      const fromNames: string[] = [];
      // Edge-case 5.1: never steal held exploding from opponents' hands (streaking safety)
      if (top.type !== 'exploding' && !isBombType(top.type)) {
        for (const p of nextState.players) {
          if (!p.alive || p.id === actor.id) continue;
          const matching = p.hand.filter((c) => c.type === top.type);
          if (matching.length > 0) {
            fromNames.push(`${p.name}(×${matching.length})`);
            p.hand = p.hand.filter((c) => c.type !== top.type);
            for (const mc of matching) {
              actor.hand.push(mc);
              giftedCards.push(mc);
            }
            clearOwnerReveal(nextState, p.id);
          }
        }
      }
      clearOwnerReveal(nextState, actor.id);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'customSkill',
        actorId: actor.id,
        targetIds: [actor.id],
        label: giftedCards.length > 0 ? `+${giftedCards.length} [${CARD_NAMES[top.type]}]` : CARD_NAMES[top.type],
        cardType: 'birthdayGift',
      });
      nextState.log.push(
        `🎁 ${actor.name} lật ${CARD_NAMES.birthdayGift}: [${CARD_NAMES[top.type]}]` +
          (giftedCards.length > 0
            ? ` — thu ${giftedCards.length} bản sao từ ${fromNames.join(', ')}!`
            : ` — không ai giữ lá này trên tay!`),
      );
      deliverDrawnToPlayer(
        nextState,
        actor,
        top,
        false,
        `${actor.name} nhận lá lật [${CARD_NAMES[top.type]}] vào tay`,
      );
      return nextState;
    }
    case 'rpsAllIn': {
      const target =
        (action.targetId ? findPlayer(nextState, action.targetId) : undefined) ??
        pickRandomTarget(nextState, action.actorId, true);
      if (!actor || !actor.alive || !target || !target.alive) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      nextState.phase = {
        kind: 'rpsDuel',
        challengerId: actor.id,
        opponentId: target.id,
        choices: {},
        round: 1,
      };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'rpsDuel',
        actorId: actor.id,
        targetIds: [target.id],
        label: 'CHỌN CHIÊU!',
        cardType: 'rpsAllIn',
      });
      nextState.log.push(
        `✊ ${actor.name} phát động ${CARD_NAMES.rpsAllIn} solo Kéo–Búa–Bao với ${target.name}!`,
      );
      return nextState;
    }
    case 'ritualSupremeOrder': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        actor.supremeOrderTurns = (actor.supremeOrderTurns ?? 0) + 5;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: actor.id,
          targetIds: [actor.id],
          label: 'ẤN CHÍ TÔN · 5 LƯỢT',
          cardType: 'ritualSupremeOrder',
          fxMeta: { sacrificeCount: action.sacrificedCount },
        });
        nextState.log.push(
          `👑 ${actor.name} khai mở ${CARD_NAMES.ritualSupremeOrder} — miễn tử Mèo Nổ 5 lượt (Tổng: ${actor.supremeOrderTurns} lượt)!`,
        );
      }
      return nextState;
    }
    case 'ritualEqualizeCurse': {
      if (!actor || !actor.alive) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const targetCount = actor.hand.length;
      const pending = nextState.players
        .filter((p) => p.alive && p.id !== actor.id && p.hand.length > targetCount)
        .map((p) => p.id);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'ritual',
        actorId: actor.id,
        targetIds: pending.length > 0 ? pending : [actor.id],
        label: `CÂN BẰNG ${targetCount} LÁ`,
        cardType: 'ritualEqualizeCurse',
        fxMeta: { sacrificeCount: action.sacrificedCount },
      });
      if (pending.length === 0) {
        nextState.phase = { kind: 'play' };
        nextState.log.push(
          `⚖️ ${actor.name} tung ${CARD_NAMES.ritualEqualizeCurse} (tay còn ${targetCount} lá) — không đối thủ nào dư bài để hủy!`,
        );
      } else {
        nextState.phase = {
          kind: 'ritualEqualize',
          actorId: actor.id,
          targetCount,
          pendingPlayerIds: pending,
        };
        nextState.log.push(
          `⚖️ ${actor.name} kích hoạt ${CARD_NAMES.ritualEqualizeCurse}: mọi đối thủ có trên ${targetCount} lá phải tự hủy bài về ${targetCount} lá!`,
        );
      }
      return nextState;
    }
    case 'ritualForbiddenSeal': {
      nextState.phase = { kind: 'play' };
      const banType = action.namedType;
      if (banType && VALID_CARD_TYPES.has(banType)) {
        nextState.bannedCardTypes = Array.from(
          new Set([...(nextState.bannedCardTypes ?? []), banType]),
        );
        let purged = 0;
        for (const p of nextState.players) {
          const before = p.hand.length;
          p.hand = p.hand.filter((c) => c.type !== banType);
          purged += before - p.hand.length;
          clearOwnerReveal(nextState, p.id);
        }
        const deckBefore = nextState.deck.length;
        nextState.deck = nextState.deck.filter((c) => c.type !== banType);
        purged += deckBefore - nextState.deck.length;
        const discBefore = nextState.discard.length;
        nextState.discard = nextState.discard.filter((c) => c.type !== banType);
        purged += discBefore - nextState.discard.length;
        delete nextState.bombPeek;
        if (nextState.activeEnvironment?.card.type === banType) {
          delete nextState.activeEnvironment;
          delete nextState.dungeonRoll;
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: action.actorId,
          targetIds: nextState.players.filter((p) => p.alive).map((p) => p.id),
          label: `CẤM: ${CARD_NAMES[banType]}`,
          cardType: 'ritualForbiddenSeal',
          fxMeta: { resolvedCardType: banType, sacrificeCount: action.sacrificedCount },
        });
        nextState.log.push(
          `🚫 ${actor?.name ?? action.actorId} kết ấn ${CARD_NAMES.ritualForbiddenSeal} — xóa sổ vĩnh viễn [${CARD_NAMES[banType]}] (${purged} bản sao khỏi bàn)!`,
        );
        for (const p of nextState.players) {
          if (p.alive && enforceStreakingLimit(nextState, p, false)) {
            break;
          }
        }
      }
      return nextState;
    }
    case 'ritualTribute': {
      if (!actor || !actor.alive) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const alivePlayersCount = nextState.players.filter((p) => p.alive).length;
      const aliveTargets = nextState.players
        .filter((p) => p.alive && p.id !== actor.id && p.hand.length > 0)
        .map((p) => p.id);
      if (aliveTargets.length === 0) {
        nextState.phase = { kind: 'play' };
        nextState.log.push(
          `🏛️ ${actor.name} tung ${CARD_NAMES.ritualTribute} nhưng không có đối thủ nào còn bài trên tay!`,
        );
        return nextState;
      }
      const firstTarget = findPlayer(nextState, aliveTargets[0])!;
      const picksAllowed =
        alivePlayersCount === 2 ? Math.min(2, firstTarget.hand.length) : 1;
      nextState.phase = {
        kind: 'ritualTribute',
        actorId: actor.id,
        remainingTargetIds: aliveTargets.slice(1),
        currentTargetId: firstTarget.id,
        picksAllowed,
        pickedDefuse: false,
      };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'ritual',
        actorId: actor.id,
        targetIds: aliveTargets,
        label: alivePlayersCount === 2 ? '1v1 · LẤY 2 LÁ' : 'VẠN BANG TRIỀU CỐNG',
        cardType: 'ritualTribute',
        fxMeta: { sacrificeCount: action.sacrificedCount },
      });
      nextState.log.push(
        `🏛️ ${actor.name} mở ${CARD_NAMES.ritualTribute} — soi tay từng đối thủ để triều cống!`,
      );
      return nextState;
    }
    case 'ritualSoulPurge': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        const harvested: Card[] = [];
        for (const p of nextState.players) {
          if (!p.alive && p.hand.length > 0) {
            harvested.push(...p.hand);
            actor.hand.push(...p.hand);
            p.hand = [];
          }
        }
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `THU +${harvested.length} LÁ`,
          cardType: 'ritualSoulPurge',
          fxMeta: { sacrificeCount: action.sacrificedCount },
        });
        pushScopedLog(
          nextState,
          `👻 ${actor.name} dùng ${CARD_NAMES.ritualSoulPurge} thu gom toàn bộ ${harvested.length} lá trên tay các người chơi đã chết!`,
          harvested.length > 0 ? { [actor.id]: ` — 🃏 Đã thu hồi: [${formatCardList(harvested)}]` } : undefined,
        );
        enforceStreakingLimit(nextState, actor, false);
      }
      return nextState;
    }
    case 'ritualUndeadShield': {
      nextState.phase = { kind: 'play' };
      const deadTarget =
        (action.targetId ? findPlayer(nextState, action.targetId) : undefined) ??
        pickRandomTarget(nextState, action.actorId, false);
      if (actor && actor.alive && deadTarget && !deadTarget.alive) {
        deadTarget.alive = true;
        deadTarget.undeadShieldFor = actor.id;
        const dealt = drawSafeCards(nextState, deadTarget, 3);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'revive',
          actorId: actor.id,
          targetIds: [deadTarget.id],
          label: `TỬ SĨ · +${dealt.length} LÁ`,
          cardType: 'ritualUndeadShield',
          fxMeta: { sacrificeCount: action.sacrificedCount },
        });
        nextState.log.push(
          `⚰️ ${actor.name} kết ${CARD_NAMES.ritualUndeadShield} hồi sinh ${deadTarget.name} (+${dealt.length} lá an toàn) làm Tử Sĩ thế mạng 1 lần bom!`,
        );
      }
      return nextState;
    }
    case 'ritualDecay': {
      const targetIdx = action.targetId
        ? nextState.players.findIndex((p) => p.id === action.targetId && p.alive)
        : -1;
      const sacrificed = action.sacrificedCount ?? 0;
      const x = Math.max(1, sacrificed);
      if (targetIdx !== -1) {
        const nextTurns =
          nextState.turnsRemaining === 1 ? x : nextState.turnsRemaining + x;
        nextState.turnIndex = targetIdx;
        nextState.turnsRemaining = nextTurns;
        onTurnEntered(nextState, action.actorId);
        const victim = nextState.players[targetIdx];
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: action.actorId,
          targetIds: [victim.id],
          label: `+${x} LƯỢT (×${nextTurns})`,
          cardType: 'ritualDecay',
          fxMeta: { sacrificeCount: sacrificed },
        });
        nextState.log.push(
          sacrificed > 0
            ? `🩸 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.ritualDecay} hiến tế ${sacrificed} lá — dồn ${nextTurns} lượt liên tiếp lên ${victim.name}!`
            : `🩸 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.ritualDecay} (0 lá hiến tế) — dồn ${nextTurns} lượt liên tiếp lên ${victim.name}!`,
        );
      }
      nextState.phase = { kind: 'play' };
      return nextState;
    }
    case 'ritualSoulLink': {
      nextState.phase = { kind: 'play' };
      const p1 = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      const p2 = action.targetId2 ? findPlayer(nextState, action.targetId2) : undefined;
      if (p1 && p1.alive && p2 && p2.alive && p1.id !== p2.id) {
        nextState.soulLink = { playerIds: [p1.id, p2.id], roundsRemaining: 3 };
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: action.actorId,
          targetIds: [p1.id, p2.id],
          label: 'TRÓI HỒN 3 VÒNG',
          cardType: 'ritualSoulLink',
          fxMeta: { sacrificeCount: action.sacrificedCount },
        });
        nextState.log.push(
          `⛓️ ${actor?.name ?? action.actorId} kích hoạt ${CARD_NAMES.ritualSoulLink}: khóa sinh tử ${p1.name} ⇄ ${p2.name} trong 3 vòng chơi!`,
        );
      }
      return nextState;
    }
    case 'ritualUltimate': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        const selfCardId = action.cards[0]?.id;
        const recovered: Card[] = [];
        const keptDiscard: Card[] = [];
        for (const c of nextState.discard) {
          if (
            RITUAL_CARD_TYPES.has(c.type) &&
            c.id !== selfCardId &&
            !nextState.bannedCardTypes?.includes(c.type)
          ) {
            recovered.push(c);
          } else {
            keptDiscard.push(c);
          }
        }
        nextState.discard = keptDiscard;
        actor.hand.push(...recovered);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `THU +${recovered.length} NGHI THỨC`,
          cardType: 'ritualUltimate',
          fxMeta: { movedCount: recovered.length, sacrificeCount: action.sacrificedCount },
        });
        pushScopedLog(
          nextState,
          `🌟 ${actor.name} vận ${CARD_NAMES.ritualUltimate} thu hồi ${recovered.length} lá Nghi Thức từ chồng bỏ về tay!`,
          recovered.length > 0 ? { [actor.id]: ` — ✨ Đã thu hồi: [${formatCardList(recovered)}]` } : undefined,
        );
      }
      return nextState;
    }
    case 'gambleBronzeAllIn': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const r = next(nextState.rng);
      nextState.rng = r.seed;
      const roll = Math.floor(r.value * 6) + 1;
      const won = roll >= 4;
      const wager = actor.hand.length;
      if (won) {
        const gained = drawActionCards(nextState, actor, wager);
        clearOwnerReveal(nextState, actor.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `🎲 ${roll} · THẮNG +${gained.length} LÁ!`,
          cardType: 'gambleBronzeAllIn',
          fxMeta: { movedCount: gained.length, dice: [roll], won: true },
        });
        pushScopedLog(
          nextState,
          `🥉 ${actor.name} tung ${CARD_NAMES.gambleBronzeAllIn} ra ${roll} (4–6 THẮNG) — nhận thêm ${gained.length} lá chức năng!`,
          gained.length > 0 ? { [actor.id]: ` — 🃏 Nhận được: [${formatCardList(gained)}]` } : undefined,
        );
      } else {
        const lost = [...actor.hand];
        nextState.discard.push(...actor.hand);
        actor.hand = [];
        clearOwnerReveal(nextState, actor.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `🎲 ${roll} · MẤT TRẮNG!`,
          cardType: 'gambleBronzeAllIn',
          fxMeta: { movedCount: lost.length, dice: [roll], won: false },
        });
        nextState.log.push(
          `🥉 ${actor.name} tung ${CARD_NAMES.gambleBronzeAllIn} ra ${roll} (1–3 THUA) — mất sạch ${lost.length} lá vào chồng bỏ!`,
        );
      }
      return nextState;
    }
    case 'gambleSilverAllIn': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const r = next(nextState.rng);
      nextState.rng = r.seed;
      const roll = Math.floor(r.value * 6) + 1;
      const won = roll >= 5;
      const wager = actor.hand.length;
      if (won) {
        let gotDefuse: Card | undefined;
        for (let i = nextState.discard.length - 1; i >= 0; i--) {
          const c = nextState.discard[i];
          if (DEFUSE_LIKE_TYPES.has(c.type) && !nextState.bannedCardTypes?.includes(c.type)) {
            gotDefuse = nextState.discard.splice(i, 1)[0];
            break;
          }
        }
        if (!gotDefuse) {
          const deckDefIdx = nextState.deck.findIndex(
            (c) => DEFUSE_LIKE_TYPES.has(c.type) && !nextState.bannedCardTypes?.includes(c.type),
          );
          if (deckDefIdx !== -1) {
            gotDefuse = nextState.deck.splice(deckDefIdx, 1)[0];
            delete nextState.bombPeek;
          }
        }
        if (gotDefuse) {
          actor.hand.push(gotDefuse);
        }
        const extraNeed = Math.max(0, wager - (gotDefuse ? 1 : 0));
        const extraAction = drawActionCards(nextState, actor, extraNeed);
        const totalGained = (gotDefuse ? [gotDefuse] : []).concat(extraAction);
        clearOwnerReveal(nextState, actor.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `🎲 ${roll} · THẮNG ĐẠI CƯỢC!`,
          cardType: 'gambleSilverAllIn',
          fxMeta: { movedCount: totalGained.length, dice: [roll], won: true },
        });
        pushScopedLog(
          nextState,
          `🥈 ${actor.name} tung ${CARD_NAMES.gambleSilverAllIn} ra ${roll} (5–6 THẮNG) — nhận ${gotDefuse ? `1 Gỡ Bom + ${extraAction.length}` : `${extraAction.length}`} lá chức năng!`,
          totalGained.length > 0 ? { [actor.id]: ` — 🃏 Nhận được: [${formatCardList(totalGained)}]` } : undefined,
        );
      } else {
        const lost = [...actor.hand];
        nextState.discard.push(...actor.hand);
        actor.hand = [];
        nextState.turnsRemaining += 1;
        clearOwnerReveal(nextState, actor.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `🎲 ${roll} · THUA +1 LƯỢT!`,
          cardType: 'gambleSilverAllIn',
          fxMeta: { movedCount: lost.length, dice: [roll], won: false },
        });
        nextState.log.push(
          `🥈 ${actor.name} tung ${CARD_NAMES.gambleSilverAllIn} ra ${roll} (1–4 THUA) — mất sạch ${lost.length} lá và nhận thêm +1 lượt!`,
        );
      }
      return nextState;
    }
    case 'gambleMagicDice': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const r = next(nextState.rng);
      nextState.rng = r.seed;
      const roll = Math.floor(r.value * 6) + 1;
      const isHigh = roll >= 4;
      const bet = action.gambleBet ?? 'high';
      const won = (bet === 'high' && isHigh) || (bet === 'low' && !isHigh);
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (won && target && target.alive) {
        const targetIdx = nextState.players.findIndex((p) => p.id === target.id);
        const nextTurns =
          nextState.turnsRemaining === 1 ? 2 : nextState.turnsRemaining + 2;
        nextState.turnIndex = targetIdx;
        nextState.turnsRemaining = nextTurns;
        onTurnEntered(nextState, action.actorId);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [target.id],
          label: `🎲 ${roll} (${isHigh ? 'TÀI' : 'XỈU'}) · ĐÚNG!`,
          cardType: 'gambleMagicDice',
          fxMeta: { movedCount: 0, dice: [roll], won: true },
        });
        nextState.log.push(
          `☯️ ${actor.name} đoán đúng ${bet === 'high' ? 'TÀI' : 'XỈU'} (🎲 ${roll}) — đẩy ${nextTurns} lượt sang ${target.name}!`,
        );
      } else {
        let lostCard: Card | undefined;
        if (actor.hand.length > 0) {
          const rDrop = next(nextState.rng);
          nextState.rng = rDrop.seed;
          const idx = Math.floor(rDrop.value * actor.hand.length);
          lostCard = removeCardAt(actor.hand, idx);
          nextState.discard.push(lostCard);
        }
        nextState.turnsRemaining += 1;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: actor.id,
          targetIds: [actor.id],
          label: `🎲 ${roll} (${isHigh ? 'TÀI' : 'XỈU'}) · SAI!`,
          cardType: 'gambleMagicDice',
          fxMeta: { movedCount: lostCard ? 1 : 0, dice: [roll], won: false },
        });
        pushScopedLog(
          nextState,
          `☯️ ${actor.name} đoán sai ${bet === 'high' ? 'TÀI' : 'XỈU'} (🎲 ${roll}) — mất 1 lá và tự nhận +1 lượt!`,
          lostCard ? { [actor.id]: ` — 🔥 Bị hủy: [${CARD_NAMES[lostCard.type]}]` } : undefined,
        );
        enforceStreakingLimit(nextState, actor, false);
      }
      return nextState;
    }
    case 'gambleDiceDuel': {
      nextState.phase = { kind: 'play' };
      const p1 = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      const p2 = action.targetId2 ? findPlayer(nextState, action.targetId2) : undefined;
      if (!p1 || !p1.alive || !p2 || !p2.alive || p1.id === p2.id) {
        return nextState;
      }
      const rr1 = next(nextState.rng);
      nextState.rng = rr1.seed;
      const r1 = Math.floor(rr1.value * 6) + 1;
      const rr2 = next(nextState.rng);
      nextState.rng = rr2.seed;
      const r2 = Math.floor(rr2.value * 6) + 1;

      if (r1 !== r2) {
        const p1Won = r1 > r2;
        const winner = p1Won ? p1 : p2;
        const loser = p1Won ? p2 : p1;
        const stolenCards: Card[] = [];
        for (let k = 0; k < 2; k++) {
          if (stealFromTowerIfProtected(nextState, loser, winner)) {
            continue;
          }
          if (loser.hand.length === 0) break;
          const rp = next(nextState.rng);
          nextState.rng = rp.seed;
          const idx = Math.floor(rp.value * loser.hand.length);
          const stolen = removeCardAt(loser.hand, idx);
          winner.hand.push(stolen);
          stolenCards.push(stolen);
        }
        clearOwnerReveal(nextState, winner.id);
        clearOwnerReveal(nextState, loser.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: action.actorId,
          targetIds: [p1.id, p2.id],
          label: `🎲 ${r1} vs ${r2} · ${winner.name} THẮNG!`,
          cardType: 'gambleDiceDuel',
          fxMeta: { movedCount: stolenCards.length, dice: [r1, r2], won: true },
        });
        pushScopedLog(
          nextState,
          `🎲 ${CARD_NAMES.gambleDiceDuel}: ${p1.name} (${r1}) vs ${p2.name} (${r2}) — ${winner.name} thắng cướp ${stolenCards.length} lá từ ${loser.name}!`,
          stolenCards.length > 0
            ? {
                [winner.id]: ` — 🃏 Đã cướp: [${formatCardList(stolenCards)}]`,
                [loser.id]: ` — 💔 Bị cướp: [${formatCardList(stolenCards)}]`,
              }
            : undefined,
        );
        if (!enforceStreakingLimit(nextState, loser, false)) {
          enforceStreakingLimit(nextState, winner, false);
        }
      } else {
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'gambleDice',
          actorId: action.actorId,
          targetIds: [p1.id, p2.id],
          label: `🎲 ${r1} = ${r2} · HÒA! RÚT 1 LÁ`,
          cardType: 'gambleDiceDuel',
          fxMeta: { movedCount: 0, dice: [r1, r2], won: false },
        });
        nextState.log.push(
          `🎲 ${CARD_NAMES.gambleDiceDuel}: ${p1.name} (${r1}) = ${p2.name} (${r2}) HÒA — cả hai đều phải rút 1 lá!`,
        );
        const c1 = nextState.deck.length > 0 ? popCardFromDeck(nextState, 'normal') : undefined;
        const c2 = nextState.deck.length > 0 ? popCardFromDeck(nextState, 'normal') : undefined;
        if (c1) {
          deliverDrawnToPlayer(nextState, p1, c1, false, `${p1.name} rút 1 lá từ hòa cược`);
        }
        const phaseAfterP1 = (nextState.phase as GameState['phase']).kind;
        if (c2 && p2.alive && phaseAfterP1 !== 'over') {
          if (phaseAfterP1 === 'play') {
            deliverDrawnToPlayer(nextState, p2, c2, false, `${p2.name} rút 1 lá từ hòa cược`);
          } else if (!isBombType(c2.type) && !TRAP_CARD_TYPES.has(c2.type)) {
            p2.hand.push(c2);
            nextState.log.push(`${p2.name} rút 1 lá từ hòa cược`);
          } else {
            nextState.deck.unshift(c2);
          }
        }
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
    case 'envTripleDraw':
    case 'envEndlessDungeon': {
      const envCard = action.cards[0];
      const envType = action.kind as EnvironmentType;
      const prevEnvType = nextState.activeEnvironment?.card.type;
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
      delete nextState.dungeonRoll;
      // Breaking Tĩnh Tâm Cốc lifts action cap immediately
      if (prevEnvType === 'envSilentValley' && envType !== 'envSilentValley') {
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
    case 'ritualSecretArt': {
      nextState.phase = { kind: 'play' };
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (actor && actor.alive && target && target.alive) {
        const played = action.cards[0];
        const discIdx = nextState.discard.findIndex((c) => c.id === played.id);
        const givenCard = discIdx !== -1 ? nextState.discard.splice(discIdx, 1)[0] : played;
        const sacrificedCount = action.sacrificedCount ?? 0;
        const stealCount = Math.min(sacrificedCount, target.hand.length);
        const stolen: Card[] = [];
        for (let i = 0; i < stealCount; i++) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const idx = Math.floor(r.value * target.hand.length);
          stolen.push(removeCardAt(target.hand, idx));
        }
        target.hand.push(givenCard);
        actor.hand.push(...stolen);
        clearOwnerReveal(nextState, target.id);
        clearOwnerReveal(nextState, actor.id);
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'ritual',
          actorId: actor.id,
          targetIds: [target.id],
          label: `ĐOẠT ${stolen.length} LÁ!`,
          cardType: 'ritualSecretArt',
          fxMeta: { sacrificeCount: sacrificedCount, movedCount: stolen.length },
        });
        pushScopedLog(
          nextState,
          `📜 ${actor.name} hiến ${sacrificedCount} lá, truyền ${CARD_NAMES.ritualSecretArt} cho ${target.name} và cướp ${stolen.length} lá ngẫu nhiên!`,
          stolen.length > 0
            ? {
                [actor.id]: ` — 🃏 Đã đoạt: [${formatCardList(stolen)}]`,
                [target.id]: ` — 🃏 Bị đoạt ${stolen.length} lá ([${formatCardList(stolen)}]) & nhận [${CARD_NAMES[givenCard.type]}]`,
              }
            : { [target.id]: ` — 🃏 Nhận [${CARD_NAMES[givenCard.type]}]` },
        );
        if (!enforceStreakingLimit(nextState, target, false)) {
          enforceStreakingLimit(nextState, actor, false);
        }
      }
      return nextState;
    }
    case 'dawnMorning': {
      if (!actor || !actor.alive || nextState.deck.length === 0) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const peekCount = Math.min(5, nextState.deck.length);
      const top = nextState.deck.splice(0, peekCount);
      nextState.phase = { kind: 'dawnMorning', playerId: actor.id, cards: top };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: actor.id,
        targetIds: [actor.id],
        label: `SOI ${peekCount} LÁ`,
        cardType: 'dawnMorning',
      });
      nextState.log.push(`🌅 ${actor.name} mở ${CARD_NAMES.dawnMorning} — xem ${peekCount} lá đầu để chọn lấy 1–3 lá!`);
      return nextState;
    }
    case 'dawnClarity': {
      const pendingPlayerIds = nextState.players
        .filter((p) => p.alive && p.id !== action.actorId && p.hand.length > 0)
        .map((p) => p.id);
      if (!actor || !actor.alive || pendingPlayerIds.length === 0) {
        nextState.phase = { kind: 'play' };
        nextState.log.push(`☀️ ${actor?.name ?? action.actorId} đánh ${CARD_NAMES.dawnClarity} nhưng không ai còn bài!`);
        return nextState;
      }
      nextState.phase = { kind: 'dawnClarity', actorId: actor.id, pendingPlayerIds };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: actor.id,
        targetIds: pendingPlayerIds,
        label: 'TRIỀU CỐNG!',
        cardType: 'dawnClarity',
      });
      nextState.log.push(`☀️ ${actor.name} phát động ${CARD_NAMES.dawnClarity} — cả bàn chọn 1 lá cống nạp!`);
      return nextState;
    }
    case 'dawnSunbathe': {
      const selfId = action.cards[0]?.id;
      const hasAny = nextState.discard.some(
        (c) => c.id !== selfId && !isBombType(c.type) && !nextState.bannedCardTypes?.includes(c.type),
      );
      if (!actor || !actor.alive || !hasAny) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      nextState.phase = {
        kind: 'pickDiscard',
        playerId: actor.id,
        source: 'dawnSunbathe',
        maxPicks: 3,
        filter: 'any',
        excludeCardId: selfId,
      };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: actor.id,
        targetIds: [actor.id],
        label: 'CHỌN TỪ BỎ',
        cardType: 'dawnSunbathe',
      });
      nextState.log.push(`🏖️ ${actor.name} mở ${CARD_NAMES.dawnSunbathe} — chọn tối đa 3 lá từ chồng bỏ!`);
      return nextState;
    }
    case 'dawnSolarPower': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const drawnOk: Card[] = [];
      const returnedHazards: Card[] = [];
      while (actor.hand.length < 10 && nextState.deck.length > 0) {
        const card = popCardFromDeck(nextState, 'normal')!;
        if (isBombType(card.type) || TRAP_CARD_TYPES.has(card.type)) {
          returnedHazards.push(card);
          continue;
        }
        actor.hand.push(card);
        drawnOk.push(card);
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
      clearOwnerReveal(nextState, actor.id);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: actor.id,
        targetIds: [actor.id],
        label: `+${drawnOk.length} LÁ`,
        cardType: 'dawnSolarPower',
        fxMeta: { movedCount: drawnOk.length },
      });
      const hazardNote =
        returnedHazards.length > 0
          ? `, né & trả ngẫu nhiên ${returnedHazards.length} Bom/Bẫy vào chồng rút`
          : '';
      const statusNote =
        actor.hand.length >= 10
          ? 'đủ 10 lá'
          : `hết lá an toàn, hiện có ${actor.hand.length} lá`;
      pushScopedLog(
        nextState,
        `⚡ ${actor.name} vận ${CARD_NAMES.dawnSolarPower} rút an toàn ${drawnOk.length} lá (${statusNote}${hazardNote})!`,
        drawnOk.length > 0 ? { [actor.id]: ` — 🃏 Đã rút: [${formatCardList(drawnOk)}]` } : undefined,
      );
      if (actor.hand.length > 0) {
        const discardCount = Math.min(2, actor.hand.length);
        nextState.phase = {
          kind: 'selfDiscard',
          playerId: actor.id,
          count: discardCount,
          source: 'dawnSolarPower',
        };
      }
      return nextState;
    }
    case 'dawnShiningLight': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const selfId = action.cards[0]?.id;
      const found: Card[] = [];
      const deckIdx = nextState.deck.findIndex((c) => DAWN_CARD_TYPES.has(c.type));
      if (deckIdx !== -1) {
        const cDeck = nextState.deck.splice(deckIdx, 1)[0];
        actor.hand.push(cDeck);
        found.push(cDeck);
        const shuffled = shuffle(nextState.deck, nextState.rng);
        nextState.deck = shuffled.arr;
        nextState.rng = shuffled.seed;
        delete nextState.bombPeek;
      }
      const discIdx = nextState.discard.findIndex(
        (c) =>
          c.id !== selfId &&
          DAWN_CARD_TYPES.has(c.type) &&
          !nextState.bannedCardTypes?.includes(c.type),
      );
      if (discIdx !== -1) {
        const cDisc = nextState.discard.splice(discIdx, 1)[0];
        actor.hand.push(cDisc);
        found.push(cDisc);
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: actor.id,
        targetIds: [actor.id],
        label: `NHẬN +${found.length} HỬNG ĐÔNG`,
        cardType: 'dawnShiningLight',
      });
      pushScopedLog(
        nextState,
        `✨ ${actor.name} dùng ${CARD_NAMES.dawnShiningLight} thu về ${found.length} lá Hửng Đông!`,
        found.length > 0 ? { [actor.id]: ` — 🃏 Đã lấy: [${formatCardList(found)}]` } : undefined,
      );
      return nextState;
    }
    case 'dawnScorchedEarth': {
      let brokenId: number | undefined;
      let brokenName: string | undefined;
      if (nextState.activeEnvironment?.card) {
        const broken = nextState.activeEnvironment.card;
        brokenId = broken.id;
        brokenName = CARD_NAMES[broken.type];
        nextState.discard.push(broken);
        nextState.activeEnvironment = null;
        delete nextState.dungeonRoll;
      }
      const envPoolExists = nextState.discard.some(
        (c) =>
          c.id !== brokenId &&
          ENVIRONMENT_TYPES.has(c.type) &&
          !nextState.bannedCardTypes?.includes(c.type),
      );
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dawn',
        actorId: action.actorId,
        targetIds: [action.actorId],
        label: brokenName ? `PHÁ ${brokenName}` : 'THIÊU TRẬN',
        cardType: 'dawnScorchedEarth',
      });
      nextState.log.push(
        brokenName
          ? `🔥 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.dawnScorchedEarth} phá hủy [${brokenName}]!`
          : `🔥 ${actor?.name ?? action.actorId} dùng ${CARD_NAMES.dawnScorchedEarth}!`,
      );
      if (actor && actor.alive && envPoolExists) {
        nextState.phase = {
          kind: 'pickDiscard',
          playerId: actor.id,
          source: 'dawnScorchedEarth',
          maxPicks: 1,
          filter: 'environment',
          excludeCardId: brokenId,
        };
      } else {
        nextState.phase = { kind: 'play' };
      }
      return nextState;
    }
    case 'dawnSolarShield': {
      nextState.phase = { kind: 'play' };
      if (actor && actor.alive) {
        actor.solarShieldActive = true;
        recordEvent(nextState, {
          kind: 'effect',
          effect: 'dawn',
          actorId: actor.id,
          targetIds: [actor.id],
          label: 'KHIÊN 1 VÒNG',
          cardType: 'dawnSolarShield',
        });
        nextState.log.push(
          `🛡️ ${actor.name} kích hoạt ${CARD_NAMES.dawnSolarShield} — miễn nhiễm nổ bom tới lượt sau!`,
        );
      }
      return nextState;
    }
    case 'duskBloodMoon': {
      nextState.phase = { kind: 'play' };
      const targets = nextState.players.filter((p) => p.alive && p.id !== action.actorId);
      const summaryParts: string[] = [];
      for (const victim of targets) {
        let dropped = 0;
        for (let i = 0; i < 2 && victim.hand.length > 0; i++) {
          const nonBombs = victim.hand.filter((c) => c.type !== 'exploding');
          const pool = nonBombs.length > 0 ? nonBombs : victim.hand;
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const pick = pool[Math.floor(r.value * pool.length)];
          const removed = takeCardFromHand(victim.hand, pick.id);
          if (removed) {
            nextState.discard.push(removed);
            dropped += 1;
          }
        }
        clearOwnerReveal(nextState, victim.id);
        if (dropped > 0) summaryParts.push(`${victim.name}(-${dropped})`);
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: action.actorId,
        targetIds: targets.map((t) => t.id),
        label: 'HUYẾT NGUYỆT -2!',
        cardType: 'duskBloodMoon',
      });
      nextState.log.push(
        `🩸 ${actor?.name ?? action.actorId} kích hoạt ${CARD_NAMES.duskBloodMoon}` +
          (summaryParts.length > 0 ? ` — địch mất bài: ${summaryParts.join(', ')}` : ''),
      );
      if (actor && actor.alive && actor.hand.length > 0) {
        nextState.phase = {
          kind: 'selfDiscard',
          playerId: actor.id,
          count: Math.min(2, actor.hand.length),
          source: 'duskBloodMoon',
        };
      }
      return nextState;
    }
    case 'duskMoonfall': {
      const targets = nextState.players.filter((p) => p.alive && p.id !== action.actorId);
      for (const opp of targets) {
        opp.pendingBonusTurns = (opp.pendingBonusTurns ?? 0) + 2;
      }
      nextState.phase = { kind: 'play' };
      finishOneTurn(nextState);
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: action.actorId,
        targetIds: targets.map((t) => t.id),
        label: 'CẢ BÀN +2 LƯỢT!',
        cardType: 'duskMoonfall',
      });
      nextState.log.push(
        `☄️ ${actor?.name ?? action.actorId} giáng ${CARD_NAMES.duskMoonfall} — qua lượt & dồn +2 lượt cho mọi đối thủ!`,
      );
      return nextState;
    }
    case 'duskEclipseBlind': {
      nextState.phase = { kind: 'play' };
      const targets = nextState.players.filter((p) => p.alive && p.id !== action.actorId);
      for (const opp of targets) {
        opp.blind = true;
        const shuf = shuffle(opp.hand, nextState.rng);
        opp.hand = shuf.arr;
        nextState.rng = shuf.seed;
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: action.actorId,
        targetIds: targets.map((t) => t.id),
        label: 'NGUYỆT THỰC MÙ!',
        cardType: 'duskEclipseBlind',
      });
      nextState.log.push(
        `🌑 ${actor?.name ?? action.actorId} gieo ${CARD_NAMES.duskEclipseBlind} — toàn bộ đối thủ bị mù bài tới khi rút 1 lá!`,
      );
      return nextState;
    }
    case 'duskHazyMoon': {
      if (!actor || !actor.alive || nextState.deck.length === 0) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      const poolCount = Math.min(5, nextState.deck.length);
      const pool = nextState.deck.splice(0, poolCount);
      const queue: string[] = [];
      let cursorIdx = nextState.turnIndex;
      for (let i = 0; i < nextState.players.length; i++) {
        const p = nextState.players[cursorIdx];
        if (p && p.alive && !queue.includes(p.id)) {
          queue.push(p.id);
        }
        cursorIdx = nextAliveIndex(nextState.players, cursorIdx, nextState.direction);
      }
      nextState.phase = { kind: 'duskHazyMoon', cards: pool, pendingPlayerIds: queue };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: actor.id,
        targetIds: queue,
        label: `LẬT ${poolCount} LÁ`,
        cardType: 'duskHazyMoon',
      });
      nextState.log.push(
        `🌫️ ${actor.name} mở ${CARD_NAMES.duskHazyMoon} — lật ${poolCount} lá đỉnh để cả bàn lần lượt chọn!`,
      );
      return nextState;
    }
    case 'duskMoonlightGuide': {
      const target = action.targetId ? findPlayer(nextState, action.targetId) : undefined;
      if (!actor || !actor.alive || !target || !target.alive) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      target.exposedRounds = Math.max(target.exposedRounds ?? 0, 1);
      const recipients: string[] = [actor.id];
      for (const p of nextState.players) {
        if (p.alive && p.id !== target.id && p.id !== actor.id) {
          recipients.push(p.id);
        }
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: actor.id,
        targetIds: [target.id],
        label: 'LỘ TAY & NỘP BÀI!',
        cardType: 'duskMoonlightGuide',
      });
      if (target.hand.length === 0) {
        nextState.phase = { kind: 'play' };
        nextState.log.push(`🔦 ${actor.name} chiếu ${CARD_NAMES.duskMoonlightGuide} lên ${target.name} (đã hết bài)!`);
        return nextState;
      }
      nextState.phase = {
        kind: 'duskMoonlightGuide',
        victimId: target.id,
        remainingRecipientIds: recipients,
      };
      nextState.log.push(
        `🔦 ${actor.name} dùng ${CARD_NAMES.duskMoonlightGuide} lật bài ${target.name} — buộc nộp mỗi người 1 lá!`,
      );
      return nextState;
    }
    case 'duskWaterMoon': {
      nextState.phase = { kind: 'play' };
      if (!actor || !actor.alive) return nextState;
      const targets = nextState.players.filter((p) => p.alive && p.id !== actor.id);
      const stolenList: Card[] = [];
      let totalTaken = 0;
      const perVictimLog: Record<string, string> = {};
      for (const victim of targets) {
        if (stealFromTowerIfProtected(nextState, victim, actor)) {
          totalTaken += 1;
        } else if (victim.hand.length > 0) {
          const r = next(nextState.rng);
          nextState.rng = r.seed;
          const idx = Math.floor(r.value * victim.hand.length);
          const taken = removeCardAt(victim.hand, idx);
          actor.hand.push(taken);
          stolenList.push(taken);
          totalTaken += 1;
          clearOwnerReveal(nextState, victim.id);
          perVictimLog[victim.id] = ` — 🃏 Bị cướp: [${CARD_NAMES[taken.type]}]`;
        }
      }
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: actor.id,
        targetIds: targets.map((t) => t.id),
        label: `CƯỚP ${totalTaken} LÁ!`,
        cardType: 'duskWaterMoon',
      });
      pushScopedLog(
        nextState,
        `🌊 ${actor.name} tung ${CARD_NAMES.duskWaterMoon} cướp ${totalTaken} lá từ các đối thủ!`,
        {
          ...perVictimLog,
          ...(stolenList.length > 0
            ? { [actor.id]: ` — 🃏 Bạn cướp được: [${formatCardList(stolenList)}]` }
            : {}),
        },
      );
      enforceStreakingLimit(nextState, actor, false);
      return nextState;
    }
    case 'duskLunarRecall': {
      const selfId = action.cards[0]?.id;
      const hasDusk = nextState.discard.some(
        (c) => c.id !== selfId && DUSK_CARD_TYPES.has(c.type) && !nextState.bannedCardTypes?.includes(c.type),
      );
      if (!actor || !actor.alive || !hasDusk) {
        nextState.phase = { kind: 'play' };
        return nextState;
      }
      nextState.phase = {
        kind: 'pickDiscard',
        playerId: actor.id,
        source: 'duskLunarRecall',
        maxPicks: 3,
        filter: 'dusk',
        excludeCardId: selfId,
      };
      recordEvent(nextState, {
        kind: 'effect',
        effect: 'dusk',
        actorId: actor.id,
        targetIds: [actor.id],
        label: 'HỒI NGUYỆT!',
        cardType: 'duskLunarRecall',
      });
      nextState.log.push(`♻️ ${actor.name} mở ${CARD_NAMES.duskLunarRecall} — chọn tối đa 3 lá Chạng Vạng từ chồng bỏ!`);
      return nextState;
    }
    case 'clairvoyance': {
      nextState.phase = { kind: 'play' };
      return nextState;
    }
  }
  return nextState;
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
  if (nextState.soulLink?.playerIds.includes(playerId)) {
    delete nextState.soulLink;
  }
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
    (priorPhase.kind === 'digDeeper' && priorPhase.playerId === playerId) ||
    (priorPhase.kind === 'rpsDuel' &&
      (priorPhase.challengerId === playerId || priorPhase.opponentId === playerId)) ||
    (priorPhase.kind === 'ritualEqualize' && priorPhase.actorId === playerId) ||
    (priorPhase.kind === 'ritualTribute' && priorPhase.actorId === playerId) ||
    (priorPhase.kind === 'dawnClarity' && priorPhase.actorId === playerId) ||
    (priorPhase.kind === 'pickDiscard' && priorPhase.playerId === playerId) ||
    (priorPhase.kind === 'selfDiscard' && priorPhase.playerId === playerId) ||
    (priorPhase.kind === 'duskMoonlightGuide' && priorPhase.victimId === playerId)
  ) {
    nextState.phase = { kind: 'play' };
  } else if (priorPhase.kind === 'dawnMorning' && priorPhase.playerId === playerId) {
    for (let i = priorPhase.cards.length - 1; i >= 0; i--) {
      nextState.deck.unshift(priorPhase.cards[i]);
    }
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
    onTurnEntered(nextState, playerId);
  }

  if (priorPhase.kind === 'defuse' && priorPhase.playerId === playerId && priorPhase.resumeGarbage) {
    resumeOrFinishGarbage(nextState, priorPhase.resumeGarbage);
  } else if (
    (priorPhase.kind === 'defuse' || priorPhase.kind === 'placeImploding' || priorPhase.kind === 'choiceTrap') &&
    priorPhase.playerId === playerId &&
    priorPhase.resumeHazyMoon
  ) {
    resumeOrFinishHazyMoon(nextState, priorPhase.resumeHazyMoon);
  } else if (priorPhase.kind === 'duskHazyMoon') {
    resumeOrFinishHazyMoon(nextState, {
      cards: priorPhase.cards,
      pendingPlayerIds: priorPhase.pendingPlayerIds.filter((id) => id !== playerId),
    });
  } else if (priorPhase.kind === 'dawnClarity' && priorPhase.actorId !== playerId) {
    const remaining = priorPhase.pendingPlayerIds.filter((id) => {
      if (id === playerId) return false;
      const p = findPlayer(nextState, id);
      return Boolean(p && p.alive && p.hand.length > 0);
    });
    nextState.phase =
      remaining.length > 0
        ? { kind: 'dawnClarity', actorId: priorPhase.actorId, pendingPlayerIds: remaining }
        : { kind: 'play' };
  } else if (priorPhase.kind === 'duskMoonlightGuide' && priorPhase.victimId !== playerId) {
    const remaining = priorPhase.remainingRecipientIds.filter((id) => {
      if (id === playerId) return false;
      const p = findPlayer(nextState, id);
      return Boolean(p && p.alive);
    });
    const victim = findPlayer(nextState, priorPhase.victimId);
    nextState.phase =
      remaining.length > 0 && victim && victim.alive && victim.hand.length > 0
        ? { kind: 'duskMoonlightGuide', victimId: victim.id, remainingRecipientIds: remaining }
        : { kind: 'play' };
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
  } else if (priorPhase.kind === 'ritualEqualize' && priorPhase.actorId !== playerId) {
    const remaining = priorPhase.pendingPlayerIds.filter((id) => {
      if (id === playerId) return false;
      const p = findPlayer(nextState, id);
      return Boolean(p && p.alive && p.hand.length > priorPhase.targetCount);
    });
    nextState.phase =
      remaining.length > 0
        ? {
            kind: 'ritualEqualize',
            actorId: priorPhase.actorId,
            targetCount: priorPhase.targetCount,
            pendingPlayerIds: remaining,
          }
        : { kind: 'play' };
  } else if (priorPhase.kind === 'ritualTribute' && priorPhase.actorId !== playerId) {
    if (priorPhase.currentTargetId === playerId) {
      const queue = priorPhase.remainingTargetIds.filter((id) => id !== playerId);
      let nextId: string | undefined;
      while (queue.length > 0) {
        const cid = queue.shift()!;
        const cPlayer = findPlayer(nextState, cid);
        if (cPlayer && cPlayer.alive && cPlayer.hand.length > 0) {
          nextId = cPlayer.id;
          break;
        }
      }
      nextState.phase = nextId
        ? {
            kind: 'ritualTribute',
            actorId: priorPhase.actorId,
            remainingTargetIds: queue,
            currentTargetId: nextId,
            picksAllowed: 1,
            pickedDefuse: priorPhase.pickedDefuse,
          }
        : { kind: 'play' };
    } else {
      nextState.phase = {
        ...priorPhase,
        remainingTargetIds: priorPhase.remainingTargetIds.filter((id) => id !== playerId),
      };
    }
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
        (playerId === state.phase.actorId ||
          (playerId === state.phase.victimId && !myBlind))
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
    case 'rpsDuel':
      publicPhase = {
        kind: 'rpsDuel',
        challengerId: state.phase.challengerId,
        opponentId: state.phase.opponentId,
        submittedIds: Object.keys(state.phase.choices),
        ...(state.phase.choices[playerId] ? { myChoice: state.phase.choices[playerId] } : {}),
        round: state.phase.round,
        ...(state.phase.lastTie ? { lastTie: state.phase.lastTie } : {}),
      };
      break;
    case 'ritualTribute': {
      const tributeTarget =
        state.phase.actorId === playerId ? findPlayer(state, state.phase.currentTargetId) : undefined;
      publicPhase = {
        kind: 'ritualTribute',
        actorId: state.phase.actorId,
        remainingTargetIds: [...state.phase.remainingTargetIds],
        currentTargetId: state.phase.currentTargetId,
        picksAllowed: state.phase.picksAllowed,
        pickedDefuse: state.phase.pickedDefuse,
        ...(tributeTarget ? { targetCards: structuredClone(tributeTarget.hand) } : {}),
      };
      break;
    }
    case 'dawnMorning':
      publicPhase =
        state.phase.playerId === playerId
          ? {
              kind: 'dawnMorning',
              playerId: state.phase.playerId,
              cards: structuredClone(state.phase.cards),
            }
          : { kind: 'dawnMorning', playerId: state.phase.playerId };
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
      ...(p.exposedRounds && p.exposedRounds > 0
        ? { exposedHand: structuredClone(p.hand), exposedRounds: p.exposedRounds }
        : {}),
      ...(p.frozenTurns && p.frozenTurns > 0 ? { frozen: true } : {}),
      ...(p.supremeOrderTurns && p.supremeOrderTurns > 0
        ? { supremeOrderTurns: p.supremeOrderTurns }
        : {}),
      ...(p.undeadShieldFor ? { undeadShieldFor: p.undeadShieldFor } : {}),
      ...(p.solarShieldActive ? { solarShield: true } : {}),
      ...(p.pendingBonusTurns && p.pendingBonusTurns > 0
        ? { pendingBonusTurns: p.pendingBonusTurns }
        : {}),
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
    ...(state.soulLink
      ? {
          soulLink: {
            playerIds: [...state.soulLink.playerIds] as [string, string],
            roundsRemaining: state.soulLink.roundsRemaining,
          },
        }
      : {}),
    ...(state.bannedCardTypes && state.bannedCardTypes.length > 0
      ? { bannedCardTypes: [...state.bannedCardTypes] }
      : {}),
    ...(state.dungeonRoll ? { dungeonRoll: { ...state.dungeonRoll } } : {}),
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
