export type EnvironmentType =
  | 'envBottomDraw'
  | 'envOpenTop'
  | 'envSilentValley'
  | 'envFrozenSanctum'
  | 'envHandLimit'
  | 'envShuffleOnDraw'
  | 'envDiscardTax'
  | 'envTripleDraw'
  | 'envEndlessDungeon';

export type ExpansionId =
  | 'base'
  | 'imploding'
  | 'streaking'
  | 'barking'
  | 'zombie'
  | 'custom'
  | 'lowHand'
  | 'noDefuse'
  | 'ritual'
  | 'trap'
  | 'gamble'
  | 'environment'
  | 'dawn'
  | 'dusk';

export type CustomTrapCardType =
  | 'qiDispersion'
  | 'exposedHand'
  | 'choiceTrap'
  | 'trapSwapPoorest'
  | 'trapMutualWipe';

export type CustomGeneralCardType =
  | 'heavenlyInferno'
  | 'megaBomb'
  | 'discardTwoRandom'
  | 'drawToFive'
  | 'drawThreePutOneBottom'
  | 'luckyDefuse'
  | 'greedyTrade'
  | 'divinePower'
  | 'countdown'
  | 'randomSteal'
  | 'counterNope'
  | 'instantDraw'
  | 'mulliganSelf'
  | 'reflect'
  | 'lootCorpse'
  | 'freeze'
  | 'halveRandomHand'
  | 'sacrificeDefuse'
  | 'mulliganAll'
  | 'buryAllDefuses'
  | 'inspectHand'
  | 'counterSteal'
  | 'guardedSteal'
  | 'massRevive'
  | 'randomAttack'
  | 'birthdayGift'
  | 'rpsAllIn';

export type CustomRitualCardType =
  | 'ritualSupremeOrder'
  | 'ritualEqualizeCurse'
  | 'ritualForbiddenSeal'
  | 'ritualTribute'
  | 'ritualSoulPurge'
  | 'ritualUndeadShield'
  | 'ritualDecay'
  | 'ritualAscension'
  | 'ritualSoulLink'
  | 'ritualUltimate'
  | 'ritualSecretArt';

export type CustomDawnCardType =
  | 'dawnMorning'
  | 'dawnClarity'
  | 'dawnSunbathe'
  | 'dawnSolarPower'
  | 'dawnShiningLight'
  | 'dawnScorchedEarth'
  | 'dawnSolarShield';

export type CustomDuskCardType =
  | 'duskBloodMoon'
  | 'duskMoonfall'
  | 'duskEclipseBlind'
  | 'duskHazyMoon'
  | 'duskMoonlightGuide'
  | 'duskWaterMoon'
  | 'duskLunarRecall';

export type CustomGambleCardType =
  | 'gambleBronzeAllIn'
  | 'gambleSilverAllIn'
  | 'gambleMagicDice'
  | 'gambleDefuseCoin'
  | 'gambleDiceDuel';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export type GambleBet = 'high' | 'low';

export type CustomNoDefuseCardType =
  | 'noDefuseNope'
  | 'noDefuseSteal'
  | 'noDefuseAttack'
  | 'noDefuseFuture'
  | 'noDefuseRescue';

export type CustomLowHandCardType =
  | 'lowHandNope'
  | 'lowHandAttack'
  | 'lowHandFuture'
  | 'lowHandSkip'
  | 'lowHandDefuse';

export type CardType =
  | 'exploding'
  | 'defuse'
  | 'attack'
  | 'skip'
  | 'favor'
  | 'shuffle'
  | 'future'
  | 'nope'
  | 'imploding'
  | 'reverse'
  | 'drawBottom'
  | 'targetedAttack'
  | 'alterFuture'
  | 'streaking'
  | 'superSkip'
  | 'seeFuture5'
  | 'alterFuture5'
  | 'swapTopBottom'
  | 'catomicBomb'
  | 'curseCatButt'
  | 'garbageCollection'
  | 'mark'
  | 'towerOfPower'
  | 'potluck'
  | 'illTakeThat'
  | 'shareFuture'
  | 'bury'
  | 'personalAttack'
  | 'zombieKitten'
  | 'feedTheDead'
  | 'clone'
  | 'digDeeper'
  | 'graveRobber'
  | 'attackDead'
  | 'clairvoyance'
  | CustomGeneralCardType
  | CustomTrapCardType
  | CustomNoDefuseCardType
  | CustomLowHandCardType
  | CustomRitualCardType
  | CustomGambleCardType
  | CustomDawnCardType
  | CustomDuskCardType
  | EnvironmentType;

export type DivinePowerMode = 'attack3' | 'future4' | 'skip2';

export interface Card {
  id: number;
  type: CardType;
  faceUp?: boolean;
  marked?: boolean;
}

export interface ActiveEnvironmentState {
  card: Card;
  playedBy: string;
  activatedAtTurn: number;
}

export interface Player {
  id: string;
  name: string;
  hand: Card[];
  alive: boolean;
  blind?: boolean;
  towerStash?: Card[];
  illTakeThatBy?: string;
  exposedRounds?: number;
  frozenTurns?: number;
  skippedTurnsBank?: number;
  supremeOrderTurns?: number;
  undeadShieldFor?: string;
  solarShieldActive?: boolean;
  pendingBonusTurns?: number;
}

export type PendingKind =
  | 'attack'
  | 'skip'
  | 'favor'
  | 'shuffle'
  | 'future'
  | 'pair'
  | 'triple'
  | 'five'
  | 'reverse'
  | 'drawBottom'
  | 'targetedAttack'
  | 'alterFuture'
  | 'superSkip'
  | 'seeFuture5'
  | 'alterFuture5'
  | 'swapTopBottom'
  | 'catomicBomb'
  | 'curseCatButt'
  | 'garbageCollection'
  | 'mark'
  | 'potluck'
  | 'illTakeThat'
  | 'shareFuture'
  | 'bury'
  | 'personalAttack'
  | 'feedTheDead'
  | 'digDeeper'
  | 'graveRobber'
  | 'attackDead'
  | 'clairvoyance'
  | 'heavenlyInferno'
  | 'discardTwoRandom'
  | 'drawToFive'
  | 'drawThreePutOneBottom'
  | 'greedyTrade'
  | 'divinePower'
  | 'countdown'
  | 'randomSteal'
  | 'mulliganSelf'
  | 'freeze'
  | 'halveRandomHand'
  | 'mulliganAll'
  | 'buryAllDefuses'
  | 'inspectHand'
  | 'guardedSteal'
  | 'noDefuseSteal'
  | 'noDefuseAttack'
  | 'noDefuseFuture'
  | 'lowHandAttack'
  | 'lowHandFuture'
  | 'lowHandSkip'
  | 'massRevive'
  | 'randomAttack'
  | 'birthdayGift'
  | 'rpsAllIn'
  | 'ritualSupremeOrder'
  | 'ritualEqualizeCurse'
  | 'ritualForbiddenSeal'
  | 'ritualTribute'
  | 'ritualSoulPurge'
  | 'ritualUndeadShield'
  | 'ritualDecay'
  | 'ritualSoulLink'
  | 'ritualUltimate'
  | 'ritualSecretArt'
  | 'gambleBronzeAllIn'
  | 'gambleSilverAllIn'
  | 'gambleMagicDice'
  | 'gambleDiceDuel'
  | CustomDawnCardType
  | CustomDuskCardType
  | EnvironmentType;

export interface PendingAction {
  actorId: string;
  cards: Card[];
  kind: PendingKind;
  targetId?: string;
  targetId2?: string;
  namedType?: CardType;
  divineMode?: DivinePowerMode;
  drawCount?: number;
  tradeCardId?: number;
  gambleBet?: GambleBet;
  sacrificedCount?: number;
}

export type DefuseVariant =
  | 'defuse'
  | 'zombieKitten'
  | 'luckyDefuse'
  | 'sacrificeDefuse'
  | 'lowHandDefuse'
  | 'rescue'
  | 'supremeOrder'
  | 'undeadShield'
  | 'ritualAscension'
  | 'gambleDefuseCoin'
  | 'solarShield';

export interface HazyMoonResumeState {
  cards: Card[];
  pendingPlayerIds: string[];
}

export type Phase =
  | { kind: 'play' }
  | { kind: 'nope'; action: PendingAction; nopes: number; nopeTier?: 0 | 1 | 2 | 3; lastNopeActorId?: string }
  | { kind: 'favor'; victimId: string; actorId: string }
  | {
      kind: 'defuse';
      playerId: string;
      card: Card;
      endsTurn: boolean;
      mustRevive?: boolean;
      defuseVariant?: DefuseVariant;
      defuseCard?: Card;
      ascensionDrawCount?: number;
      watchers?: string[];
      resumeGarbage?: string[];
      resumeHazyMoon?: HazyMoonResumeState;
    }
  | {
      kind: 'placeImploding';
      playerId: string;
      card: Card;
      endsTurn?: boolean;
      watchers?: string[];
      resumeHazyMoon?: HazyMoonResumeState;
    }
  | { kind: 'alterFuture'; playerId: string; cards: Card[]; shareWithNext?: boolean }
  | { kind: 'garbage'; pendingPlayerIds: string[] }
  | { kind: 'potluck'; pendingPlayerIds: string[] }
  | { kind: 'bury'; playerId: string; card: Card }
  | { kind: 'digDeeper'; playerId: string; card: Card }
  | { kind: 'feedDead'; deadPlayerId: string; pendingPlayerIds: string[] }
  | {
      kind: 'choiceTrap';
      playerId: string;
      endsTurn: boolean;
      resumeHazyMoon?: HazyMoonResumeState;
    }
  | { kind: 'drawThreeBottom'; playerId: string; cards: Card[] }
  | { kind: 'greedyTrade'; actorId: string; victimId: string; count: number; givenCard?: Card }
  | { kind: 'guardedSteal'; actorId: string; victimId: string }
  | { kind: 'noDefuseFuture'; playerId: string; cards: Card[] }
  | { kind: 'handLimit'; playerId: string; excess: number }
  | { kind: 'noDefuseRescue'; playerId: string; bombCard: Card; endsTurn: boolean }
  | {
      kind: 'rpsDuel';
      challengerId: string;
      opponentId: string;
      choices: Record<string, RpsChoice>;
      round: number;
      lastTie?: { challengerChoice: RpsChoice; opponentChoice: RpsChoice };
    }
  | { kind: 'ritualEqualize'; actorId: string; targetCount: number; pendingPlayerIds: string[] }
  | {
      kind: 'ritualTribute';
      actorId: string;
      remainingTargetIds: string[];
      currentTargetId: string;
      picksAllowed: number;
      pickedDefuse: boolean;
    }
  | { kind: 'dawnMorning'; playerId: string; cards: Card[] }
  | { kind: 'dawnClarity'; actorId: string; pendingPlayerIds: string[] }
  | {
      kind: 'pickDiscard';
      playerId: string;
      source: 'dawnSunbathe' | 'dawnScorchedEarth' | 'duskLunarRecall';
      maxPicks: number;
      filter: 'any' | 'environment' | 'dusk';
      excludeCardId?: number;
    }
  | {
      kind: 'selfDiscard';
      playerId: string;
      count: number;
      source: 'dawnSolarPower' | 'duskBloodMoon';
    }
  | { kind: 'duskHazyMoon'; cards: Card[]; pendingPlayerIds: string[] }
  | { kind: 'duskMoonlightGuide'; victimId: string; remainingRecipientIds: string[] }
  | { kind: 'over'; winnerId: string };

export type PublicPhase =
  | { kind: 'play' }
  | { kind: 'nope'; action: PendingAction; nopes: number; nopeTier?: 0 | 1 | 2 | 3; lastNopeActorId?: string }
  | { kind: 'favor'; victimId: string; actorId: string }
  | {
      kind: 'defuse';
      playerId: string;
      mustRevive?: boolean;
      defuseVariant?: DefuseVariant;
    }
  | { kind: 'placeImploding'; playerId: string }
  | { kind: 'alterFuture'; playerId: string; cards?: Card[]; shareWithNext?: boolean }
  | { kind: 'garbage'; pendingPlayerIds: string[] }
  | { kind: 'potluck'; pendingPlayerIds: string[] }
  | { kind: 'bury'; playerId: string; card?: Card }
  | { kind: 'digDeeper'; playerId: string; card?: Card }
  | { kind: 'feedDead'; deadPlayerId: string; pendingPlayerIds: string[] }
  | { kind: 'choiceTrap'; playerId: string }
  | { kind: 'drawThreeBottom'; playerId: string; cards?: Card[] }
  | { kind: 'greedyTrade'; actorId: string; victimId: string; count: number; givenCard?: Card }
  | { kind: 'guardedSteal'; actorId: string; victimId: string }
  | { kind: 'noDefuseFuture'; playerId: string; cards?: Card[] }
  | { kind: 'handLimit'; playerId: string; excess: number }
  | { kind: 'noDefuseRescue'; playerId: string }
  | {
      kind: 'rpsDuel';
      challengerId: string;
      opponentId: string;
      submittedIds: string[];
      myChoice?: RpsChoice;
      round: number;
      lastTie?: { challengerChoice: RpsChoice; opponentChoice: RpsChoice };
    }
  | { kind: 'ritualEqualize'; actorId: string; targetCount: number; pendingPlayerIds: string[] }
  | {
      kind: 'ritualTribute';
      actorId: string;
      remainingTargetIds: string[];
      currentTargetId: string;
      picksAllowed: number;
      pickedDefuse: boolean;
      targetCards?: Card[];
    }
  | { kind: 'dawnMorning'; playerId: string; cards?: Card[] }
  | { kind: 'dawnClarity'; actorId: string; pendingPlayerIds: string[] }
  | {
      kind: 'pickDiscard';
      playerId: string;
      source: 'dawnSunbathe' | 'dawnScorchedEarth' | 'duskLunarRecall';
      maxPicks: number;
      filter: 'any' | 'environment' | 'dusk';
      excludeCardId?: number;
    }
  | {
      kind: 'selfDiscard';
      playerId: string;
      count: number;
      source: 'dawnSolarPower' | 'duskBloodMoon';
    }
  | { kind: 'duskHazyMoon'; cards: Card[]; pendingPlayerIds: string[] }
  | { kind: 'duskMoonlightGuide'; victimId: string; remainingRecipientIds: string[] }
  | { kind: 'over'; winnerId: string };

export interface RevealState {
  playerId: string;
  cards: Card[];
}

export interface InspectHandState {
  viewerId: string;
  targetId: string;
  targetName: string;
  cards: Card[];
}

export interface BombPositionsState {
  viewerId: string;
  positions: number[]; // 1-based positions from top
  deckLength: number;
}

export interface GameOptions {
  expansions?: {
    imploding?: boolean;
    streaking?: boolean;
    barking?: boolean;
    zombie?: boolean;
    custom?: boolean;
    lowHand?: boolean;
    noDefuse?: boolean;
    ritual?: boolean;
    trap?: boolean;
    gamble?: boolean;
    environment?: boolean;
    dawn?: boolean;
    dusk?: boolean;
  };
  bombCount?: number;
}

export type CardEffectKind =
  | 'attack'
  | 'targetedAttack'
  | 'attackDead'
  | 'personalAttack'
  | 'skip'
  | 'superSkip'
  | 'reverse'
  | 'shuffle'
  | 'swapTopBottom'
  | 'catomicBomb'
  | 'future'
  | 'alterFuture'
  | 'curseCatButt'
  | 'mark'
  | 'illTakeThat'
  | 'towerOfPower'
  | 'garbage'
  | 'potluck'
  | 'feedDead'
  | 'bury'
  | 'digDeeper'
  | 'drawBottom'
  | 'nope'
  | 'nopeBlocked'
  | 'defuse'
  | 'revive'
  | 'clairvoyance'
  | 'five'
  | 'environment'
  | 'trap'
  | 'megaBomb'
  | 'freeze'
  | 'reflect'
  | 'inspectHand'
  | 'countdown'
  | 'mulligan'
  | 'heavenlyInferno'
  | 'customSkill'
  | 'ritual'
  | 'gambleDice'
  | 'gambleCoin'
  | 'rpsDuel'
  | 'dawn'
  | 'dusk';

export interface EffectFxMeta {
  movedCount?: number;
  returnedToBottom?: boolean;
  discardedCount?: number;
  resolvedCardType?: CardType;
  dice?: number[];
  coin?: 'heads' | 'tails';
  rps?: { a: RpsChoice; b: RpsChoice; winnerName?: string; tie?: boolean };
  won?: boolean;
  sacrificeCount?: number;
}

export type GameEvent =
  | {
      id: number;
      kind: 'steal';
      fromId: string;
      toId: string;
      source: 'pair' | 'triple' | 'favor' | 'illTakeThat' | 'tower' | 'ritualTribute';
      cardType?: CardType;
    }
  | {
      id: number;
      kind: 'explode';
      victimId: string;
      cause: 'exploding' | 'imploding' | 'megaBomb';
    }
  | {
      id: number;
      kind: 'effect';
      effect: CardEffectKind;
      actorId: string;
      targetIds?: string[];
      label?: string;
      cardType?: CardType;
      fxMeta?: EffectFxMeta;
    };

export interface SoulLinkState {
  playerIds: [string, string];
  roundsRemaining: number;
}

export interface DungeonRollState {
  playerId: string;
  roll: number;
  locked: boolean;
}

export interface GameState {
  players: Player[];
  deck: Card[]; // index 0 = top
  discard: Card[];
  turnIndex: number;
  turnsRemaining: number;
  direction: 1 | -1;
  phase: Phase;
  rng: number;
  reveal?: RevealState;
  zombieEnabled?: boolean;
  towerStashPool?: Card[];
  bombPeek?: { watcherIds: string[]; position: number; deckLength: number };
  activeEnvironment?: ActiveEnvironmentState | null;
  turnActionCardsPlayed?: number;
  pendingEndTurnDraws?: number;
  turnNumber?: number;
  inspectHand?: InspectHandState;
  bombPositions?: BombPositionsState;
  recentCorpse?: { victimId: string; cards: Card[]; lootedBy: string[] };
  recentSteal?: { thiefId: string; victimId: string; countered: boolean };
  soulLink?: SoulLinkState;
  bannedCardTypes?: CardType[];
  dungeonRoll?: DungeonRollState;
  eventSeq?: number;
  lastEvent?: GameEvent;
  log: string[];
  privateLogs?: Array<{ index: number; perPlayer: Record<string, string> }>;
}

export type Action =
  | {
      type: 'play';
      cardIds: number[];
      targetId?: string;
      targetId2?: string;
      namedType?: CardType;
      divineMode?: DivinePowerMode;
      drawCount?: number;
      taxDiscardCardId?: number;
      tradeCardId?: number;
      gambleBet?: GambleBet;
    }
  | { type: 'nope'; cardId: number; discardCardId?: number }
  | { type: 'passNope' }
  | { type: 'draw' }
  | { type: 'giveFavor'; cardId: number }
  | {
      type: 'placeExploding';
      position: number;
      revivePlayerId?: string;
      luckyTargetId?: string;
      sacrificeCardIds?: number[];
    }
  | { type: 'placeImploding'; position: number }
  | { type: 'reorderFuture'; cardIds: number[] }
  | { type: 'submitGarbage'; cardId: number }
  | { type: 'submitPotluck'; cardId: number }
  | { type: 'placeBury'; position: number }
  | { type: 'resolveDigDeeper'; keep: boolean }
  | { type: 'submitFeedDead'; cardId: number }
  | { type: 'clairvoyance'; cardId: number }
  | { type: 'instantDraw'; cardId: number }
  | { type: 'lootCorpse'; cardId: number }
  | { type: 'counterSteal'; cardId: number }
  | { type: 'resolveChoiceTrap'; choice: 'defuse' | 'discardOthers' }
  | { type: 'resolveDrawThreeBottom'; bottomCardId: number }
  | { type: 'resolveGreedyTrade'; cardIds: number[] }
  | { type: 'resolveGuardedSteal'; protectCardIds: number[] }
  | { type: 'resolveNoDefuseFuture'; discardCardIds: number[] }
  | { type: 'resolveHandLimit'; discardCardIds: number[] }
  | { type: 'resolveRescue'; targetId: string }
  | { type: 'submitRps'; choice: RpsChoice }
  | { type: 'resolveRitualEqualize'; discardCardIds: number[] }
  | { type: 'resolveRitualTribute'; cardIds: number[] }
  | { type: 'resolveDawnMorning'; cardIds: number[] }
  | { type: 'submitDawnClarity'; cardId: number }
  | { type: 'resolvePickDiscard'; cardIds: number[] }
  | { type: 'resolveSelfDiscard'; cardIds: number[] }
  | { type: 'resolveHazyMoon'; cardId: number }
  | { type: 'submitMoonlightGuide'; cardId: number };

export const CAT_OUTFIT_IDS = ['default', 'yone', 'irelia', 'master-yi', 'xayah', 'yasuo'] as const;
export type CatOutfitId = (typeof CAT_OUTFIT_IDS)[number];

export function isCatOutfitId(value: unknown): value is CatOutfitId {
  return typeof value === 'string' && (CAT_OUTFIT_IDS as readonly string[]).includes(value);
}

export interface PublicPlayer {
  id: string;
  name: string;
  alive: boolean;
  handCount: number;
  outfitId?: CatOutfitId;
  blind: boolean;
  markedCards: Card[];
  towerCount: number;
  illTakeThatBy?: string;
  exposedHand?: Card[];
  exposedRounds?: number;
  frozen?: boolean;
  supremeOrderTurns?: number;
  undeadShieldFor?: string;
  solarShield?: boolean;
  pendingBonusTurns?: number;
}

export interface PlayerView {
  myId: string;
  hand: Card[];
  myBlind: boolean;
  blindHandIds?: number[];
  players: PublicPlayer[];
  deckCount: number;
  discard: Card[];
  turnIndex: number;
  turnsRemaining: number;
  direction: 1 | -1;
  phase: PublicPhase;
  reveal?: RevealState;
  topDeckFaceUp?: Card;
  revealedTopCard?: Card;
  activeEnvironment?: ActiveEnvironmentState | null;
  turnActionCardsPlayed?: number;
  inspectHand?: { targetId: string; targetName: string; cards: Card[] };
  bombPositions?: { positions: number[]; deckLength: number };
  canLootCorpse?: boolean;
  canCounterSteal?: boolean;
  zombieEnabled: boolean;
  bombPeek?: { position: number; deckLength: number };
  soulLink?: SoulLinkState;
  bannedCardTypes?: CardType[];
  dungeonRoll?: DungeonRollState;
  lastEvent?: GameEvent;
  log: string[];
}
