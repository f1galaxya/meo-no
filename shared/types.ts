export type EnvironmentType =
  | 'envBottomDraw'
  | 'envOpenTop'
  | 'envSilentValley'
  | 'envFrozenSanctum'
  | 'envHandLimit'
  | 'envShuffleOnDraw'
  | 'envDiscardTax'
  | 'envTripleDraw';

export type CustomGeneralCardType =
  | 'heavenlyInferno'
  | 'megaBomb'
  | 'qiDispersion'
  | 'exposedHand'
  | 'choiceTrap'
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
  | 'guardedSteal';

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
  | 'cat1'
  | 'cat2'
  | 'cat3'
  | 'cat4'
  | 'cat5'
  | 'imploding'
  | 'reverse'
  | 'drawBottom'
  | 'feral'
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
  | 'barking'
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
  | CustomNoDefuseCardType
  | CustomLowHandCardType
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
  barkingArmed?: boolean;
  exposedRounds?: number;
  frozenTurns?: number;
  skippedTurnsBank?: number;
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
  | 'barking'
  | 'potluck'
  | 'illTakeThat'
  | 'shareFuture'
  | 'bury'
  | 'personalAttack'
  | 'feedTheDead'
  | 'digDeeper'
  | 'graveRobber'
  | 'attackDead'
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
  | EnvironmentType;

export interface PendingAction {
  actorId: string;
  cards: Card[];
  kind: PendingKind;
  targetId?: string;
  namedType?: CardType;
  divineMode?: DivinePowerMode;
  drawCount?: number;
  tradeCardId?: number;
}

export type DefuseVariant =
  | 'defuse'
  | 'zombieKitten'
  | 'luckyDefuse'
  | 'sacrificeDefuse'
  | 'lowHandDefuse'
  | 'rescue';

export type Phase =
  | { kind: 'play' }
  | { kind: 'nope'; action: PendingAction; nopes: number; nopeTier?: 0 | 1 | 2 | 3 }
  | { kind: 'favor'; victimId: string; actorId: string }
  | {
      kind: 'defuse';
      playerId: string;
      card: Card;
      endsTurn: boolean;
      mustRevive?: boolean;
      defuseVariant?: DefuseVariant;
      defuseCard?: Card;
      watchers?: string[];
      resumeGarbage?: string[];
    }
  | {
      kind: 'placeImploding';
      playerId: string;
      card: Card;
      endsTurn?: boolean;
      watchers?: string[];
    }
  | { kind: 'alterFuture'; playerId: string; cards: Card[]; shareWithNext?: boolean }
  | { kind: 'garbage'; pendingPlayerIds: string[] }
  | { kind: 'potluck'; pendingPlayerIds: string[] }
  | { kind: 'bury'; playerId: string; card: Card }
  | { kind: 'digDeeper'; playerId: string; card: Card }
  | { kind: 'feedDead'; deadPlayerId: string; pendingPlayerIds: string[] }
  | { kind: 'choiceTrap'; playerId: string; endsTurn: boolean }
  | { kind: 'drawThreeBottom'; playerId: string; cards: Card[] }
  | { kind: 'greedyTrade'; actorId: string; victimId: string; count: number; givenCard?: Card }
  | { kind: 'guardedSteal'; actorId: string; victimId: string }
  | { kind: 'noDefuseFuture'; playerId: string; cards: Card[] }
  | { kind: 'handLimit'; playerId: string; excess: number }
  | { kind: 'noDefuseRescue'; playerId: string; bombCard: Card; endsTurn: boolean }
  | { kind: 'over'; winnerId: string };

export type PublicPhase =
  | { kind: 'play' }
  | { kind: 'nope'; action: PendingAction; nopes: number; nopeTier?: 0 | 1 | 2 | 3 }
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
  | 'barkingArm'
  | 'barkingHit'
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
  | 'customSkill';

export type GameEvent =
  | {
      id: number;
      kind: 'steal';
      fromId: string;
      toId: string;
      source: 'pair' | 'triple' | 'favor' | 'illTakeThat' | 'tower';
      cardType?: CardType;
    }
  | {
      id: number;
      kind: 'explode';
      victimId: string;
      cause: 'exploding' | 'imploding' | 'barking' | 'megaBomb';
    }
  | {
      id: number;
      kind: 'effect';
      effect: CardEffectKind;
      actorId: string;
      targetIds?: string[];
      label?: string;
      cardType?: CardType;
    };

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
      namedType?: CardType;
      divineMode?: DivinePowerMode;
      drawCount?: number;
      taxDiscardCardId?: number;
      tradeCardId?: number;
    }
  | { type: 'nope'; cardId: number }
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
  | { type: 'resolveRescue'; targetId: string };

export interface PublicPlayer {
  id: string;
  name: string;
  alive: boolean;
  handCount: number;
  blind: boolean;
  markedCards: Card[];
  towerCount: number;
  illTakeThatBy?: string;
  barkingArmed: boolean;
  exposedHand?: Card[];
  exposedRounds?: number;
  frozen?: boolean;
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
  lastEvent?: GameEvent;
  log: string[];
}
