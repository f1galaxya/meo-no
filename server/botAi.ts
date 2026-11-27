import {
  ALL_CARD_TYPES,
  CARD_CATALOG,
  DEFUSE_LIKE_TYPES,
  DUSK_CARD_TYPES,
  ENVIRONMENT_TYPES,
  RITUAL_CARD_TYPES,
  STEAL_ACTION_TYPES,
  TAX_EXEMPT_CARD_TYPES,
} from '../shared/cards.ts';
import { applyAction } from '../shared/engine.ts';
import type { Action, Card, CardType, GameState, Player, RpsChoice } from '../shared/types.ts';

function isBomb(type: CardType): boolean {
  return type === 'exploding' || type === 'imploding' || type === 'megaBomb';
}

function cardKeepScore(card: Card): number {
  switch (card.type) {
    case 'exploding':
      return 1000;
    case 'defuse':
    case 'zombieKitten':
      return 90;
    case 'luckyDefuse':
    case 'sacrificeDefuse':
    case 'lowHandDefuse':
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
    case 'divinePower':
    case 'ritualSupremeOrder':
    case 'ritualSecretArt':
    case 'dawnSolarShield':
      return 74;
    case 'duskMoonfall':
    case 'dawnMorning':
    case 'dawnSunbathe':
      return 58;
    case 'streaking':
    case 'towerOfPower':
    case 'superSkip':
    case 'lowHandSkip':
      return 62;
    case 'skip':
    case 'attack':
    case 'targetedAttack':
    case 'personalAttack':
    case 'randomAttack':
    case 'reverse':
    case 'heavenlyInferno':
      return 48;
    default:
      return 32;
  }
}

function lowestValueCards(hand: readonly Card[], excludeIds?: ReadonlySet<number>): Card[] {
  return hand
    .filter((c) => !excludeIds?.has(c.id) && c.type !== 'exploding')
    .sort((a, b) => cardKeepScore(a) - cardKeepScore(b));
}

function aliveOpponentsOf(state: GameState, myId: string): Player[] {
  return state.players.filter((p) => p.alive && p.id !== myId);
}

function richestOpponent(state: GameState, myId: string): Player | undefined {
  const opps = aliveOpponentsOf(state, myId).sort((a, b) => b.hand.length - a.hand.length);
  return opps[0];
}

function pickNamedType(state: GameState): CardType {
  // Prefer high-value cards present in catalog (default defuse/nope/attack)
  const preferred: CardType[] = ['defuse', 'nope', 'skip', 'attack', 'favor', 'shuffle'];
  for (const t of preferred) {
    if (CARD_CATALOG.some((e) => e.type === t)) return t;
  }
  return state.discard[0]?.type ?? 'defuse';
}

function findTaxCard(
  state: GameState,
  bot: Player,
  playedIds: readonly number[],
): Card | undefined {
  if (state.activeEnvironment?.card.type !== 'envDiscardTax') return undefined;
  if (
    playedIds.length === 1 &&
    TAX_EXEMPT_CARD_TYPES.has(bot.hand.find((c) => c.id === playedIds[0])?.type ?? 'skip')
  ) {
    return undefined;
  }
  const excluded = new Set(playedIds);
  return lowestValueCards(bot.hand, excluded)[0];
}

function buildPlayAction(
  state: GameState,
  bot: Player,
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
    const t = cards[0].type;
    if (t === 'divinePower') {
      extra.divineMode = state.turnsRemaining > 1 ? 'skip2' : 'future4';
    } else if (t === 'noDefuseAttack') {
      extra.drawCount = 2;
    } else if (t === 'greedyTrade') {
      const excluded = new Set(cardIds);
      if (taxCard) excluded.add(taxCard.id);
      const tradeCard = lowestValueCards(bot.hand, excluded)[0];
      if (!tradeCard) return null;
      extra.tradeCardId = tradeCard.id;
    } else if (t === 'graveRobber' && state.discard.length === 0) {
      return null;
    } else if (t === 'gambleMagicDice') {
      extra.gambleBet = Math.random() < 0.5 ? 'high' : 'low';
    } else if (t === 'ritualForbiddenSeal') {
      const banPreferred: CardType[] = ['attack', 'skip', 'targetedAttack', 'nope', 'favor', 'shuffle'];
      const picked =
        banPreferred.find((bt) => !state.bannedCardTypes?.includes(bt)) ??
        ALL_CARD_TYPES.find(
          (bt) => !isBomb(bt) && !DEFUSE_LIKE_TYPES.has(bt) && !state.bannedCardTypes?.includes(bt),
        );
      if (!picked) return null;
      extra.namedType = picked;
    }
  } else if (cards.length === 3 || cards.length === 5) {
    extra.namedType = pickNamedType(state);
  }

  return { type: 'play', cardIds, ...extra };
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
  const canPlayMoreAction =
    state.activeEnvironment?.card.type !== 'envSilentValley' ||
    (state.turnActionCardsPlayed ?? 0) < 1;
  const stealBlocked = state.activeEnvironment?.card.type === 'envFrozenSanctum';
  const hasDefuse = bot.hand.some((c) => DEFUSE_LIKE_TYPES.has(c.type));
  const isLowHand = bot.hand.length < 4;
  const opps = aliveOpponentsOf(state, bot.id);
  const richest = richestOpponent(state, bot.id);
  const dead = state.players.filter((p) => !p.alive);

  // When blind, safely draw (or occasionally play 1 random blind card)
  if (bot.blind) {
    return drawFallback;
  }

  // Cap actions per turn so bots keep games brisk & unpredictable
  const playedSoFar = state.turnActionCardsPlayed ?? 0;
  const highDanger = state.turnsRemaining > 1 || (state.deck.length <= 6 && !hasDefuse);
  const holdsDusk = bot.hand.some((c) => DUSK_CARD_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type));

  if (!highDanger && playedSoFar >= 2) {
    return drawFallback;
  }
  if (!highDanger && playedSoFar >= 1 && !holdsDusk && Math.random() < 0.55) {
    return drawFallback;
  }
  if (!highDanger && playedSoFar === 0 && bot.hand.length <= 3 && Math.random() < 0.45) {
    return drawFallback;
  }

  const candidateActions: Action[] = [];
  const tryQueue = (act: Action | null) => {
    if (!act) return;
    if (applyAction(state, bot.id, act).ok) {
      candidateActions.push(act);
    }
  };

  // 1. If defending multi-turn attack or low deck without defuse, prioritize skip/attack/defensive
  const defensiveTypes: CardType[] = [
    'superSkip',
    'lowHandSkip',
    'skip',
    'reverse',
    'drawBottom',
    'heavenlyInferno',
    'attack',
    'targetedAttack',
    'randomAttack',
    'personalAttack',
    'attackDead',
    'gambleMagicDice',
    'ritualSupremeOrder',
    'ritualDecay',
    'shuffle',
    'future',
    'seeFuture5',
    'alterFuture',
    'alterFuture5',
    'digDeeper',
  ];
  if (highDanger && canPlayMoreAction) {
    for (const t of defensiveTypes) {
      if (state.bannedCardTypes?.includes(t)) continue;
      if (t === 'lowHandSkip' && !isLowHand) continue;
      if (RITUAL_CARD_TYPES.has(t) && hasDefuse && bot.hand.length > 3) continue;
      const card = bot.hand.find((c) => c.type === t);
      if (!card) continue;
      const target =
        t === 'targetedAttack' || t === 'gambleMagicDice' || t === 'ritualDecay'
          ? richest
          : undefined;
      tryQueue(buildPlayAction(state, bot, [card], target));
      if (candidateActions.length > 0) return candidateActions[0];
    }
  }

  if (!canPlayMoreAction) {
    // Under Tĩnh Tâm Cốc, only Environment cards bypass the 1-action-per-turn cap
    const envCard = bot.hand.find(
      (c) => ENVIRONMENT_TYPES.has(c.type) && !state.bannedCardTypes?.includes(c.type),
    );
    if (envCard && state.activeEnvironment?.card.type !== envCard.type) {
      tryQueue(buildPlayAction(state, bot, [envCard]));
      if (candidateActions.length > 0) return candidateActions[0];
    }
    return drawFallback;
  }

  // 2. General utility / environment / aggressive / custom plays
  const activePriority: CardType[] = [
    'towerOfPower',
    'dawnSolarShield',
    'dawnMorning',
    'dawnSolarPower',
    'dawnShiningLight',
    'dawnScorchedEarth',
    'dawnSunbathe',
    'dawnClarity',
    'duskMoonfall',
    'duskWaterMoon',
    'duskMoonlightGuide',
    'duskHazyMoon',
    'duskEclipseBlind',
    'duskBloodMoon',
    'duskLunarRecall',
    'ritualSecretArt',
    'drawToFive',
    'drawThreePutOneBottom',
    'lowHandAttack',
    'noDefuseAttack',
    'divinePower',
    'heavenlyInferno',
    'massRevive',
    'birthdayGift',
    'future',
    'seeFuture5',
    'lowHandFuture',
    'noDefuseFuture',
    'countdown',
    'inspectHand',
    'freeze',
    'discardTwoRandom',
    'halveRandomHand',
    'favor',
    'randomSteal',
    'guardedSteal',
    'noDefuseSteal',
    'rpsAllIn',
    'illTakeThat',
    'mark',
    'curseCatButt',
    'targetedAttack',
    'randomAttack',
    'attack',
    'gambleMagicDice',
    'gambleDiceDuel',
    'gambleBronzeAllIn',
    'gambleSilverAllIn',
    'ritualSupremeOrder',
    'ritualForbiddenSeal',
    'ritualEqualizeCurse',
    'ritualTribute',
    'ritualSoulPurge',
    'ritualUndeadShield',
    'ritualDecay',
    'ritualSoulLink',
    'ritualUltimate',
    'potluck',
    'garbageCollection',
    'graveRobber',
    'mulliganSelf',
    'buryAllDefuses',
    'envTripleDraw',
    'envOpenTop',
    'envBottomDraw',
    'envSilentValley',
    'envFrozenSanctum',
    'envHandLimit',
    'envShuffleOnDraw',
    'envDiscardTax',
    'envEndlessDungeon',
    'skip',
    'reverse',
  ];

  const singleTargetNeeded = new Set<CardType>([
    'favor',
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
    'rpsAllIn',
    'ritualDecay',
    'ritualSecretArt',
    'duskMoonlightGuide',
    'gambleMagicDice',
  ]);

  const twoTargetNeeded = new Set<CardType>(['ritualSoulLink', 'gambleDiceDuel']);
  const deadTargetNeeded = new Set<CardType>(['feedTheDead', 'ritualUndeadShield']);

  for (const t of activePriority) {
    if (state.bannedCardTypes?.includes(t)) continue;
    if (ENVIRONMENT_TYPES.has(t) && state.activeEnvironment?.card.type === t) continue;
    if (stealBlocked && STEAL_ACTION_TYPES.has(t)) continue;
    const card = bot.hand.find((c) => c.type === t);
    if (!card) continue;

    // Avoid throwing away Defuse cards for Rituals unless hand has <= 3 non-defuse junk
    if (RITUAL_CARD_TYPES.has(t) && hasDefuse && bot.hand.length > 3) continue;
    if (
      t === 'ritualSecretArt' &&
      bot.hand.filter(
        (c) =>
          c.id !== card.id &&
          !RITUAL_CARD_TYPES.has(c.type) &&
          c.type !== 'exploding' &&
          c.type !== 'imploding' &&
          c.type !== 'megaBomb',
      ).length < 1
    ) {
      continue;
    }
    if ((t === 'gambleBronzeAllIn' || t === 'gambleSilverAllIn') && bot.hand.length > 5 && hasDefuse) {
      continue;
    }

    let target: Player | undefined;
    let target2: Player | undefined;
    if (twoTargetNeeded.has(t)) {
      const sortedOpps = [...opps].sort((a, b) => b.hand.length - a.hand.length);
      if (sortedOpps.length >= 2) {
        target = sortedOpps[0];
        target2 = sortedOpps[1];
      } else if (sortedOpps.length === 1) {
        target = bot;
        target2 = sortedOpps[0];
      } else {
        continue;
      }
    } else if (singleTargetNeeded.has(t)) {
      if (t === 'illTakeThat') {
        target = opps.find((o) => !o.illTakeThatBy);
      } else {
        target = richest;
      }
      if (!target) continue;
    } else if (deadTargetNeeded.has(t)) {
      target = dead[0];
      if (!target) continue;
    }

    tryQueue(buildPlayAction(state, bot, [card], target, target2));
  }

  // 3. Matching pair (to steal) if steal is allowed & an opponent has cards
  if (!stealBlocked && richest && richest.hand.length > 0) {
    const byType = new Map<CardType, Card[]>();
    for (const c of bot.hand) {
      if (c.type === 'defuse' || c.type === 'nope' || c.type === 'exploding') continue;
      const arr = byType.get(c.type) ?? [];
      arr.push(c);
      byType.set(c.type, arr);
    }
    for (const [, list] of byType) {
      if (list.length >= 2) {
        tryQueue(buildPlayAction(state, bot, list.slice(0, 2), richest));
      }
    }
  }

  if (candidateActions.length > 0) {
    return candidateActions[Math.floor(Math.random() * Math.min(3, candidateActions.length))];
  }

  return drawFallback;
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
      const current = state.players[state.turnIndex];
      if (!current || !current.alive || !botIds.has(current.id)) return null;
      return {
        actorId: current.id,
        action: pickBestPlayAction(state, current),
      };
    }

    case 'nope': {
      if (!options?.allowNope) return null;
      if (state.activeEnvironment?.card.type === 'envSilentValley') return null;

      // Only react against opponent plays that threaten this bot (or high-stakes attacks)
      const candidates = state.players.filter(
        (p) =>
          botIds.has(p.id) &&
          p.id !== phase.action.actorId &&
          !p.blind &&
          (p.alive || state.zombieEnabled),
      );
      for (const bot of candidates) {
        const isTargeted =
          phase.action.targetId === bot.id || phase.action.targetId2 === bot.id;
        const isHarmful =
          phase.action.kind === 'attack' ||
          phase.action.kind === 'randomAttack' ||
          phase.action.kind === 'heavenlyInferno' ||
          phase.action.kind === 'catomicBomb' ||
          phase.action.kind === 'mulliganAll' ||
          phase.action.kind === 'ritualEqualizeCurse' ||
          phase.action.kind === 'ritualDecay' ||
          phase.action.kind === 'ritualForbiddenSeal' ||
          phase.action.kind === 'ritualTribute' ||
          phase.action.kind === 'ritualSoulLink' ||
          phase.action.kind === 'gambleDiceDuel' ||
          phase.action.kind === 'rpsAllIn';
        if (!isTargeted && !(isHarmful && Math.random() < 0.35)) continue;

        if (isTargeted) {
          const reflectCard = bot.hand.find((c) => c.type === 'reflect');
          if (reflectCard && applyAction(state, bot.id, { type: 'nope', cardId: reflectCard.id }).ok) {
            return { actorId: bot.id, action: { type: 'nope', cardId: reflectCard.id } };
          }
        }

        const nopeTypes: CardType[] = ['nope', 'counterNope', 'noDefuseNope', 'lowHandNope'];
        for (const nt of nopeTypes) {
          const card = bot.hand.find((c) => c.type === nt);
          if (card && applyAction(state, bot.id, { type: 'nope', cardId: card.id }).ok) {
            return { actorId: bot.id, action: { type: 'nope', cardId: card.id } };
          }
        }
      }
      return null;
    }

    case 'defuse': {
      if (!botIds.has(phase.playerId)) return null;
      const bot = state.players.find((p) => p.id === phase.playerId);
      if (!bot) return null;
      const deckLen = state.deck.length;
      const pos = deckLen > 0 ? Math.floor(Math.random() * Math.min(4, deckLen + 1)) : 0;
      const deadOpp = state.players.find((p) => !p.alive && p.id !== bot.id);
      const aliveOpp = richestOpponent(state, bot.id);
      const sacrificeIds =
        phase.defuseVariant === 'sacrificeDefuse'
          ? lowestValueCards(bot.hand)
              .slice(0, Math.min(2, bot.hand.length))
              .map((c) => c.id)
          : undefined;
      return {
        actorId: bot.id,
        action: {
          type: 'placeExploding',
          position: pos,
          ...(phase.mustRevive && deadOpp ? { revivePlayerId: deadOpp.id } : {}),
          ...(phase.defuseVariant === 'luckyDefuse' && aliveOpp
            ? { luckyTargetId: aliveOpp.id }
            : {}),
          ...(sacrificeIds ? { sacrificeCardIds: sacrificeIds } : {}),
        },
      };
    }

    case 'placeImploding': {
      if (!botIds.has(phase.playerId)) return null;
      const pos = Math.min(state.deck.length, Math.floor(Math.random() * 4));
      return {
        actorId: phase.playerId,
        action: { type: 'placeImploding', position: pos },
      };
    }

    case 'favor': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      const card = victim ? lowestValueCards(victim.hand)[0] ?? victim.hand[0] : undefined;
      if (!card) return null;
      return { actorId: phase.victimId, action: { type: 'giveFavor', cardId: card.id } };
    }

    case 'garbage': {
      const botId = phase.pendingPlayerIds.find((id) => botIds.has(id));
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId);
      const card = p ? lowestValueCards(p.hand)[0] ?? p.hand[0] : undefined;
      if (!card) return null;
      return { actorId: botId, action: { type: 'submitGarbage', cardId: card.id } };
    }

    case 'potluck': {
      const currentId = phase.pendingPlayerIds[0];
      if (!currentId || !botIds.has(currentId)) return null;
      const p = state.players.find((pl) => pl.id === currentId);
      const card = p ? lowestValueCards(p.hand)[0] ?? p.hand[0] : undefined;
      if (!card) return null;
      return { actorId: currentId, action: { type: 'submitPotluck', cardId: card.id } };
    }

    case 'feedDead': {
      const botId = phase.pendingPlayerIds.find((id) => botIds.has(id));
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId);
      const card = p ? lowestValueCards(p.hand)[0] ?? p.hand[0] : undefined;
      if (!card) return null;
      return { actorId: botId, action: { type: 'submitFeedDead', cardId: card.id } };
    }

    case 'bury': {
      if (!botIds.has(phase.playerId)) return null;
      const pos = isBomb(phase.card.type)
        ? 0
        : Math.max(0, state.deck.length);
      return { actorId: phase.playerId, action: { type: 'placeBury', position: pos } };
    }

    case 'digDeeper': {
      if (!botIds.has(phase.playerId)) return null;
      const keep = !isBomb(phase.card.type) || state.deck.length < 2;
      return { actorId: phase.playerId, action: { type: 'resolveDigDeeper', keep } };
    }

    case 'alterFuture': {
      if (!botIds.has(phase.playerId)) return null;
      const ordered = [...phase.cards].sort(
        (a, b) => (isBomb(a.type) ? 1 : 0) - (isBomb(b.type) ? 1 : 0),
      );
      return {
        actorId: phase.playerId,
        action: { type: 'reorderFuture', cardIds: ordered.map((c) => c.id) },
      };
    }

    case 'choiceTrap': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      const hasDef = p?.hand.some((c) => DEFUSE_LIKE_TYPES.has(c.type));
      const choice = hasDef && (p?.hand.length ?? 0) >= 5 ? 'defuse' : 'discardOthers';
      return { actorId: phase.playerId, action: { type: 'resolveChoiceTrap', choice } };
    }

    case 'drawThreeBottom': {
      if (!botIds.has(phase.playerId)) return null;
      const sorted = [...phase.cards].sort((a, b) => cardKeepScore(a) - cardKeepScore(b));
      const bomb = phase.cards.find((c) => isBomb(c.type));
      return {
        actorId: phase.playerId,
        action: { type: 'resolveDrawThreeBottom', bottomCardId: (bomb ?? sorted[0]).id },
      };
    }

    case 'greedyTrade': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      if (!victim) return null;
      const give = lowestValueCards(victim.hand)
        .slice(0, Math.min(phase.count, victim.hand.length))
        .map((c) => c.id);
      return { actorId: phase.victimId, action: { type: 'resolveGreedyTrade', cardIds: give } };
    }

    case 'guardedSteal': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      if (!victim) return null;
      const protect = [...victim.hand]
        .sort((a, b) => cardKeepScore(b) - cardKeepScore(a))
        .slice(0, Math.min(3, victim.hand.length))
        .map((c) => c.id);
      return {
        actorId: phase.victimId,
        action: { type: 'resolveGuardedSteal', protectCardIds: protect },
      };
    }

    case 'noDefuseFuture': {
      if (!botIds.has(phase.playerId)) return null;
      const bombs = phase.cards.filter((c) => isBomb(c.type)).slice(0, 2).map((c) => c.id);
      return {
        actorId: phase.playerId,
        action: { type: 'resolveNoDefuseFuture', discardCardIds: bombs },
      };
    }

    case 'handLimit': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      if (!p) return null;
      const discardIds = lowestValueCards(p.hand)
        .slice(0, Math.min(phase.excess, p.hand.length))
        .map((c) => c.id);
      return {
        actorId: phase.playerId,
        action: { type: 'resolveHandLimit', discardCardIds: discardIds },
      };
    }

    case 'noDefuseRescue': {
      if (!botIds.has(phase.playerId)) return null;
      const target = richestOpponent(state, phase.playerId);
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
      const pick = choices[Math.floor(Math.random() * choices.length)];
      return {
        actorId: waitingBotId,
        action: { type: 'submitRps', choice: pick },
      };
    }

    case 'ritualEqualize': {
      const botId = phase.pendingPlayerIds.find((id) => botIds.has(id));
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId);
      if (!p) return null;
      const need = Math.max(0, p.hand.length - phase.targetCount);
      const sorted = [...p.hand].sort((a, b) => cardKeepScore(a) - cardKeepScore(b));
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
      if (!target || target.hand.length === 0) return null;
      const req = Math.min(phase.picksAllowed, target.hand.length);
      const sorted = [...target.hand].sort((a, b) => cardKeepScore(b) - cardKeepScore(a));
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
      const safe = [...phase.cards]
        .filter((c) => !isBomb(c.type) && cardKeepScore(c) > 0)
        .sort((a, b) => cardKeepScore(b) - cardKeepScore(a));
      const fallback = safe.length > 0 ? safe : phase.cards;
      const picks = fallback.slice(0, Math.min(3, Math.max(1, safe.length))).map((c) => c.id);
      return {
        actorId: phase.playerId,
        action: { type: 'resolveDawnMorning', cardIds: picks },
      };
    }

    case 'dawnClarity': {
      const botId = phase.pendingPlayerIds.find((id) => botIds.has(id));
      if (!botId) return null;
      const p = state.players.find((pl) => pl.id === botId);
      const card = p ? lowestValueCards(p.hand)[0] ?? p.hand[0] : undefined;
      if (!card) return null;
      return { actorId: botId, action: { type: 'submitDawnClarity', cardId: card.id } };
    }

    case 'pickDiscard': {
      if (!botIds.has(phase.playerId)) return null;
      const eligible = state.discard.filter((c) => {
        if (c.id === phase.excludeCardId || isBomb(c.type) || state.bannedCardTypes?.includes(c.type)) {
          return false;
        }
        if (phase.filter === 'environment') return ENVIRONMENT_TYPES.has(c.type);
        if (phase.filter === 'dusk') return DUSK_CARD_TYPES.has(c.type);
        return true;
      });
      if (eligible.length === 0) return null;
      const picked = [...eligible]
        .sort((a, b) => cardKeepScore(b) - cardKeepScore(a))
        .slice(0, Math.min(phase.maxPicks, eligible.length))
        .map((c) => c.id);
      return { actorId: phase.playerId, action: { type: 'resolvePickDiscard', cardIds: picked } };
    }

    case 'selfDiscard': {
      if (!botIds.has(phase.playerId)) return null;
      const p = state.players.find((pl) => pl.id === phase.playerId);
      if (!p) return null;
      const need = Math.min(phase.count, p.hand.length);
      const pool = lowestValueCards(p.hand);
      const ids = (pool.length >= need ? pool : p.hand).slice(0, need).map((c) => c.id);
      return { actorId: phase.playerId, action: { type: 'resolveSelfDiscard', cardIds: ids } };
    }

    case 'duskHazyMoon': {
      const currentId = phase.pendingPlayerIds[0];
      if (!currentId || !botIds.has(currentId)) return null;
      const sorted = [...phase.cards].sort((a, b) => {
        const bombDiff = (isBomb(a.type) ? 1 : 0) - (isBomb(b.type) ? 1 : 0);
        return bombDiff !== 0 ? bombDiff : cardKeepScore(b) - cardKeepScore(a);
      });
      if (!sorted[0]) return null;
      return { actorId: currentId, action: { type: 'resolveHazyMoon', cardId: sorted[0].id } };
    }

    case 'duskMoonlightGuide': {
      if (!botIds.has(phase.victimId)) return null;
      const victim = state.players.find((p) => p.id === phase.victimId);
      const card = victim ? lowestValueCards(victim.hand)[0] ?? victim.hand[0] : undefined;
      if (!card) return null;
      return { actorId: phase.victimId, action: { type: 'submitMoonlightGuide', cardId: card.id } };
    }
  }
}
