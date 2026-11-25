import type { CardEffectKind, CardType, EffectFxMeta, PlayerView } from '../../shared/types.ts';
import type { CardAnimSpec } from './cardAnimations.ts';

export type ArenaStatusKind =
  | 'implodingFaceUp'
  | 'mark'
  | 'curseCatButt'
  | 'illTakeThat'
  | 'towerOfPower'
  | 'streakingArmed'
  | 'barkingArmed';

export interface CardPlayedExtra {
  comboSize?: number;
  clonedType?: CardType;
  deadCount?: number;
}

export type ArenaEvent =
  | {
      kind: 'cardPlayed';
      cardId: number;
      cardType: CardType;
      actorId: string;
      targetId?: string;
      targetId2?: string;
      extra?: CardPlayedExtra;
    }
  | {
      kind: 'cardDrawn';
      actorId: string;
      deckCount: number;
      dangerTop: boolean;
    }
  | {
      kind: 'bombDrawn';
      victimId: string;
      cause: 'exploding' | 'imploding';
    }
  | {
      kind: 'defused';
      actorId: string;
      isZombie: boolean;
      cardType?: CardType;
    }
  | {
      kind: 'exploded';
      victimId: string;
      cause: 'exploding' | 'imploding' | 'barking' | 'megaBomb';
      cardType?: CardType;
    }
  | {
      kind: 'playerEliminated';
      playerId: string;
    }
  | {
      kind: 'playerRevived';
      playerId: string;
      actorId?: string;
    }
  | {
      kind: 'turnChanged';
      playerId: string;
      turnsRemaining: number;
      direction: 1 | -1;
    }
  | {
      kind: 'directionChanged';
      direction: 1 | -1;
    }
  | {
      kind: 'nopeChain';
      actorId: string;
      targetId?: string;
      count: number;
      blocked: boolean;
      cardType?: CardType;
    }
  | {
      kind: 'attackApplied';
      actorId: string;
      targetId?: string;
      turnsCount: number;
      attackKind: 'attack' | 'targetedAttack' | 'personalAttack' | 'attackDead';
    }
  | {
      kind: 'reactionPlayed';
      actorId: string;
      effect: CardEffectKind;
      targetIds: string[];
      label?: string;
      cardType?: CardType;
      fxMeta?: EffectFxMeta;
    }
  | {
      kind: 'cardStolen';
      fromId: string;
      toId: string;
      source: 'pair' | 'triple' | 'favor' | 'illTakeThat' | 'tower' | 'ritualTribute';
      cardType?: CardType;
    }
  | {
      kind: 'statusAttached';
      statusKind: ArenaStatusKind;
      fromId?: string;
      toId: string;
    }
  | {
      kind: 'statusResolved';
      statusKind: ArenaStatusKind;
      playerId: string;
    }
  | {
      kind: 'emoteSent';
      playerId: string;
      emote: string;
    }
  | {
      kind: 'gameWon';
      winnerId: string;
    };

export type ArenaEventListener = (event: ArenaEvent) => void;

export class ArenaEventBus {
  private listeners = new Set<ArenaEventListener>();

  on(listener: ArenaEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: ArenaEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export class ArenaStateAdapter {
  private initialized = false;
  private lastEventId = 0;
  private discardLength = 0;
  private discardTopId: number | null = null;
  private deckCount = 0;
  private turnPlayerId = '';
  private direction: 1 | -1 = 1;
  private phaseKind: PlayerView['phase']['kind'] = 'play';
  private aliveIds = new Set<string>();
  private winnerId = '';
  private activeStatuses = new Set<string>();

  reset(): void {
    this.initialized = false;
    this.lastEventId = 0;
    this.discardLength = 0;
    this.discardTopId = null;
    this.deckCount = 0;
    this.turnPlayerId = '';
    this.direction = 1;
    this.phaseKind = 'play';
    this.aliveIds.clear();
    this.winnerId = '';
    this.activeStatuses.clear();
  }

  private collectStatuses(
    game: PlayerView,
  ): Map<string, { statusKind: ArenaStatusKind; playerId: string; fromId?: string }> {
    const map = new Map<
      string,
      { statusKind: ArenaStatusKind; playerId: string; fromId?: string }
    >();
    if (game.topDeckFaceUp) {
      map.set('implodingFaceUp:deck', {
        statusKind: 'implodingFaceUp',
        playerId: 'deck',
      });
    }
    const myHoldingStreakingBomb =
      game.hand.some((c) => c.type === 'streaking') &&
      game.hand.some((c) => c.type === 'exploding');
    if (myHoldingStreakingBomb && game.myId) {
      map.set(`streakingArmed:${game.myId}`, {
        statusKind: 'streakingArmed',
        playerId: game.myId,
      });
    }
    for (const p of game.players) {
      if (!p.alive) continue;
      if (p.blind) {
        map.set(`curseCatButt:${p.id}`, { statusKind: 'curseCatButt', playerId: p.id });
      }
      if (p.markedCards.length > 0) {
        map.set(`mark:${p.id}`, { statusKind: 'mark', playerId: p.id });
      }
      if (p.illTakeThatBy) {
        map.set(`illTakeThat:${p.id}`, {
          statusKind: 'illTakeThat',
          playerId: p.id,
          fromId: p.illTakeThatBy,
        });
      }
      if (p.towerCount > 0) {
        map.set(`towerOfPower:${p.id}`, { statusKind: 'towerOfPower', playerId: p.id });
      }
      if (p.barkingArmed) {
        map.set(`barkingArmed:${p.id}`, { statusKind: 'barkingArmed', playerId: p.id });
      }
    }
    return map;
  }

  ingest(game: PlayerView, bus: ArenaEventBus): void {
    const topDiscard =
      game.discard.length > 0 ? game.discard[game.discard.length - 1] : undefined;
    const currentTurnId = game.players[game.turnIndex]?.id ?? '';
    const nextWinnerId = game.phase.kind === 'over' ? game.phase.winnerId : '';

    // Auto-reset if a brand new game started in the same room
    if (
      this.initialized &&
      ((game.lastEvent && game.lastEvent.id < this.lastEventId) ||
        (game.discard.length === 0 && this.discardLength > 0 && game.log.length <= 2))
    ) {
      this.reset();
    }

    if (!this.initialized) {
      this.initialized = true;
      this.lastEventId = game.lastEvent?.id ?? 0;
      this.discardLength = game.discard.length;
      this.discardTopId = topDiscard?.id ?? null;
      this.deckCount = game.deckCount;
      this.turnPlayerId = currentTurnId;
      this.direction = game.direction;
      this.phaseKind = game.phase.kind;
      this.aliveIds = new Set(game.players.filter((p) => p.alive).map((p) => p.id));
      this.winnerId = nextWinnerId;
      this.activeStatuses = new Set(this.collectStatuses(game).keys());
      return;
    }

    const ev = game.lastEvent;
    const hasNewEvent = Boolean(ev && ev.id !== this.lastEventId);

    // 1. Discard growth -> cardPlayed (read-only inference of actor, target & combo/clone extra)
    if (
      topDiscard &&
      (game.discard.length > this.discardLength || topDiscard.id !== this.discardTopId)
    ) {
      const skipBecauseExplodeBomb =
        hasNewEvent &&
        ev?.kind === 'explode' &&
        (topDiscard.type === 'exploding' || topDiscard.type === 'imploding');
      if (!skipBecauseExplodeBomb) {
        let actorId = this.turnPlayerId || currentTurnId;
        let targetId: string | undefined;
        let targetId2: string | undefined;
        if (hasNewEvent && ev?.kind === 'effect') {
          actorId = ev.actorId;
          targetId = ev.targetIds?.[0];
          targetId2 = ev.targetIds?.[1];
        } else if (game.phase.kind === 'nope') {
          actorId = game.phase.action.actorId;
          targetId = game.phase.action.targetId;
          targetId2 = game.phase.action.targetId2;
        }
        const deltaCards = Math.max(1, game.discard.length - this.discardLength);
        const prevCard =
          game.discard.length >= 2 ? game.discard[game.discard.length - 2] : undefined;
        const deadCount = game.players.filter((p) => !p.alive).length;
        const extra: CardPlayedExtra | undefined =
          deltaCards > 1 || topDiscard.type === 'clone' || topDiscard.type === 'attackDead'
            ? {
                ...(deltaCards > 1 ? { comboSize: deltaCards } : {}),
                ...(topDiscard.type === 'clone' && prevCard
                  ? { clonedType: prevCard.type }
                  : {}),
                ...(topDiscard.type === 'attackDead' ? { deadCount } : {}),
              }
            : undefined;

        bus.emit({
          kind: 'cardPlayed',
          cardId: topDiscard.id,
          cardType: topDiscard.type,
          actorId,
          targetId,
          ...(targetId2 ? { targetId2 } : {}),
          ...(extra ? { extra } : {}),
        });
      }
    }

    // 2. Bomb drawn phase transition
    if (
      (game.phase.kind === 'defuse' || game.phase.kind === 'placeImploding') &&
      game.phase.kind !== this.phaseKind
    ) {
      bus.emit({
        kind: 'bombDrawn',
        victimId: game.phase.playerId,
        cause: game.phase.kind === 'placeImploding' ? 'imploding' : 'exploding',
      });
    }

    // 3. Draw pile shrunk cleanly (normal draw / drawBottom without shuffle swap)
    const isDeckReorderEffect =
      hasNewEvent &&
      ev?.kind === 'effect' &&
      (ev.effect === 'shuffle' ||
        ev.effect === 'swapTopBottom' ||
        ev.effect === 'catomicBomb');
    if (
      game.deckCount < this.deckCount &&
      game.phase.kind !== 'defuse' &&
      game.phase.kind !== 'placeImploding' &&
      !isDeckReorderEffect
    ) {
      bus.emit({
        kind: 'cardDrawn',
        actorId: this.turnPlayerId || currentTurnId,
        deckCount: game.deckCount,
        dangerTop: Boolean(game.topDeckFaceUp),
      });
    }

    // 4. Engine domain GameEvent translation
    if (hasNewEvent && ev) {
      this.lastEventId = ev.id;
      if (ev.kind === 'steal') {
        bus.emit({
          kind: 'cardStolen',
          fromId: ev.fromId,
          toId: ev.toId,
          source: ev.source,
          cardType: ev.cardType,
        });
      } else if (ev.kind === 'explode') {
        bus.emit({
          kind: 'exploded',
          victimId: ev.victimId,
          cause: ev.cause,
        });
      } else {
        if (ev.effect === 'nope') {
          bus.emit({
            kind: 'nopeChain',
            actorId: ev.actorId,
            ...(ev.targetIds?.[0] ? { targetId: ev.targetIds[0] } : {}),
            count: game.phase.kind === 'nope' ? game.phase.nopes : 1,
            blocked: false,
            ...(ev.cardType ? { cardType: ev.cardType } : {}),
          });
        } else if (ev.effect === 'nopeBlocked') {
          bus.emit({
            kind: 'nopeChain',
            actorId: ev.actorId,
            ...(ev.targetIds?.[0] ? { targetId: ev.targetIds[0] } : {}),
            count: 2,
            blocked: true,
            ...(ev.cardType ? { cardType: ev.cardType } : {}),
          });
        } else if (ev.effect === 'defuse') {
          bus.emit({
            kind: 'defused',
            actorId: ev.actorId,
            isZombie: ev.label === 'Mèo Xác Sống' || ev.cardType === 'zombieKitten',
            ...(ev.cardType ? { cardType: ev.cardType } : {}),
          });
        } else if (
          ev.effect === 'attack' ||
          ev.effect === 'targetedAttack' ||
          ev.effect === 'personalAttack' ||
          ev.effect === 'attackDead'
        ) {
          bus.emit({
            kind: 'attackApplied',
            actorId: ev.actorId,
            targetId: ev.targetIds?.[0],
            turnsCount: Math.max(1, game.turnsRemaining),
            attackKind: ev.effect,
          });
        } else {
          bus.emit({
            kind: 'reactionPlayed',
            actorId: ev.actorId,
            effect: ev.effect,
            targetIds: ev.targetIds ?? [],
            label: ev.label,
            ...(ev.cardType ? { cardType: ev.cardType } : {}),
            ...(ev.fxMeta ? { fxMeta: ev.fxMeta } : {}),
          });
        }
      }
    }

    // 5. Player eliminations & revivals
    for (const p of game.players) {
      if (!p.alive && this.aliveIds.has(p.id)) {
        this.aliveIds.delete(p.id);
        bus.emit({ kind: 'playerEliminated', playerId: p.id });
      } else if (p.alive && !this.aliveIds.has(p.id)) {
        this.aliveIds.add(p.id);
        bus.emit({
          kind: 'playerRevived',
          playerId: p.id,
          ...(hasNewEvent && ev?.kind === 'effect' ? { actorId: ev.actorId } : {}),
        });
      }
    }

    // 6. Persistent status attached / resolved diff
    const nextStatuses = this.collectStatuses(game);
    for (const [key, info] of nextStatuses.entries()) {
      if (!this.activeStatuses.has(key)) {
        bus.emit({
          kind: 'statusAttached',
          statusKind: info.statusKind,
          ...(info.fromId ? { fromId: info.fromId } : {}),
          toId: info.playerId,
        });
      }
    }
    for (const oldKey of this.activeStatuses) {
      if (!nextStatuses.has(oldKey)) {
        const [statusKind, playerId] = oldKey.split(':') as [ArenaStatusKind, string];
        bus.emit({
          kind: 'statusResolved',
          statusKind,
          playerId,
        });
      }
    }
    this.activeStatuses = new Set(nextStatuses.keys());

    // 7. Direction & Turn changes
    if (game.direction !== this.direction) {
      bus.emit({
        kind: 'directionChanged',
        direction: game.direction,
      });
    }
    if (
      game.phase.kind !== 'over' &&
      currentTurnId &&
      (currentTurnId !== this.turnPlayerId || game.direction !== this.direction)
    ) {
      bus.emit({
        kind: 'turnChanged',
        playerId: currentTurnId,
        turnsRemaining: game.turnsRemaining,
        direction: game.direction,
      });
    }

    // 8. Victory
    if (nextWinnerId && nextWinnerId !== this.winnerId) {
      bus.emit({ kind: 'gameWon', winnerId: nextWinnerId });
    }

    this.discardLength = game.discard.length;
    this.discardTopId = topDiscard?.id ?? null;
    this.deckCount = game.deckCount;
    this.turnPlayerId = currentTurnId;
    this.direction = game.direction;
    this.phaseKind = game.phase.kind;
    this.winnerId = nextWinnerId;
  }
}

export interface QueuedAnimation {
  id: number;
  event: ArenaEvent;
  spec: CardAnimSpec;
  durationSec: number;
}

export interface QueueStatus {
  active: boolean;
  label: string;
  pendingCount: number;
}

const MAX_PENDING_ANIMATIONS = 5;
const MAX_DURATION_SEC = 3.0;
const CRITICAL_KINDS = new Set<ArenaEvent['kind']>([
  'exploded',
  'defused',
  'bombDrawn',
  'nopeChain',
  'gameWon',
]);

export class AnimationQueue {
  private seq = 1;
  private current: { item: QueuedAnimation; elapsed: number } | null = null;
  private pending: QueuedAnimation[] = [];
  private reducedMotion = false;

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled && this.current) {
      this.current.item = {
        ...this.current.item,
        durationSec: Math.min(this.current.item.durationSec, 0.22),
      };
    }
  }

  enqueue(event: ArenaEvent, spec: CardAnimSpec): void {
    const baseSec = Math.min(MAX_DURATION_SEC, Math.max(0.2, spec.durationMs / 1000));
    const durationSec = this.reducedMotion ? Math.min(0.22, baseSec) : baseSec;

    if (this.pending.length >= MAX_PENDING_ANIMATIONS) {
      const dropIdx = this.pending.findIndex((q) => !CRITICAL_KINDS.has(q.event.kind));
      if (dropIdx !== -1) {
        this.pending.splice(dropIdx, 1);
      } else if (!CRITICAL_KINDS.has(event.kind)) {
        return;
      } else {
        this.pending.shift();
      }
    }

    this.pending.push({
      id: this.seq++,
      event,
      spec,
      durationSec,
    });
  }

  tick(
    dtSec: number,
    onStart?: (item: QueuedAnimation) => void,
    onFinish?: (item: QueuedAnimation) => void,
  ): void {
    if (!this.current) {
      const next = this.pending.shift();
      if (!next) return;
      this.current = { item: next, elapsed: 0 };
      onStart?.(next);
      return;
    }

    this.current.elapsed += Math.max(0, dtSec);
    if (this.current.elapsed >= this.current.item.durationSec) {
      const done = this.current.item;
      this.current = null;
      onFinish?.(done);

      const next = this.pending.shift();
      if (next) {
        this.current = { item: next, elapsed: 0 };
        onStart?.(next);
      }
    }
  }

  skipCurrent(onFinish?: (item: QueuedAnimation) => void): void {
    if (!this.current) return;
    const done = this.current.item;
    this.current = null;
    onFinish?.(done);
  }

  skipAll(onFinish?: (item: QueuedAnimation) => void): void {
    if (this.current) {
      const done = this.current.item;
      this.current = null;
      onFinish?.(done);
    }
    this.pending = [];
  }

  getStatus(): QueueStatus {
    return {
      active: this.current !== null || this.pending.length > 0,
      label: this.current?.item.spec.label ?? this.pending[0]?.spec.label ?? '',
      pendingCount: this.pending.length,
    };
  }
}
