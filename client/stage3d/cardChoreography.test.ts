import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ALL_CARD_TYPES } from '../../shared/cards.ts';
import type { EnvironmentType, PlayerView } from '../../shared/types.ts';
import {
  CARD_CHOREOGRAPHY,
  FACTION_SIGNATURES,
  getCardChoreography,
  resolveCardChoreography,
  type CardEffectKind3D,
} from './cardChoreography.ts';
import {
  PersistentTableEffects,
  spawnCardChoreographyFx,
  type CardChoreographyContext,
} from './cardProps3d.ts';
import { createTeaSeatMotion, updateTeaSeatMotion } from './teaSeatMotion.ts';

function makeDummyTexture(): THREE.Texture {
  return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
}

function makeView(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    myId: 'p1',
    hand: [],
    myBlind: false,
    players: [
      {
        id: 'p1',
        name: 'Tuyết Hoa',
        alive: true,
        handCount: 4,
        blind: false,
        markedCards: [],
        towerCount: 0,
        supremeOrderTurns: 5,
        exposedRounds: 2,
      },
      {
        id: 'p2',
        name: 'Thanh Long',
        alive: true,
        handCount: 4,
        blind: false,
        markedCards: [],
        towerCount: 0,
        frozen: true,
      },
      {
        id: 'p3',
        name: 'Vô Danh',
        alive: true,
        handCount: 3,
        blind: false,
        markedCards: [],
        towerCount: 0,
        undeadShieldFor: 'p1',
      },
    ],
    deckCount: 16,
    discard: [],
    turnIndex: 0,
    turnsRemaining: 1,
    direction: 1,
    phase: { kind: 'play' },
    zombieEnabled: true,
    soulLink: { playerIds: ['p1', 'p2'], roundsRemaining: 3 },
    dungeonRoll: { playerId: 'p1', roll: 4, locked: true },
    log: [],
    ...overrides,
  };
}

describe('116-Card In-Stage 3D Choreography Catalog', () => {
  it('registers all 116 CardTypes with valid factions, tiers, and effect kinds', () => {
    expect(ALL_CARD_TYPES).toHaveLength(116);
    expect(Object.keys(CARD_CHOREOGRAPHY)).toHaveLength(116);

    const factionCounts: Record<string, number> = {};
    const effectKinds = new Set<CardEffectKind3D>();

    for (const cardType of ALL_CARD_TYPES) {
      const spec = getCardChoreography(cardType);
      expect(spec.cardType).toBe(cardType);
      expect([1, 2, 3]).toContain(spec.tier);
      expect(spec.durationMs).toBeGreaterThanOrEqual(1100);
      expect(spec.durationMs).toBeLessThanOrEqual(2500);
      expect(spec.variant.length).toBeGreaterThan(1);
      expect(spec.stampText.length).toBeGreaterThan(1);
      expect(FACTION_SIGNATURES[spec.faction]).toBeDefined();
      factionCounts[spec.faction] = (factionCounts[spec.faction] ?? 0) + 1;
      effectKinds.add(spec.effectKind);
    }

    expect(factionCounts.noDefuse).toBe(5);
    expect(factionCounts.lowHand).toBe(5);
    expect(factionCounts.ritual).toBe(11);
    expect(factionCounts.trap).toBe(5);
    expect(factionCounts.gamble).toBe(5);
    expect(factionCounts.environment).toBe(9);
    expect(factionCounts.dawn).toBe(7);
    expect(factionCounts.dusk).toBe(7);
    expect(effectKinds.size).toBe(19);
    expect(resolveCardChoreography('nonexistent_card')).toBeNull();
  });

  it('spawns and cleans up props across all 19 effect kinds in normal and reducedMotion modes', () => {
    const tex = makeDummyTexture();
    const seenKinds = new Set<CardEffectKind3D>();

    for (const spec of Object.values(CARD_CHOREOGRAPHY)) {
      if (seenKinds.has(spec.effectKind)) continue;
      seenKinds.add(spec.effectKind);

      for (const reducedMotion of [false, true]) {
        const fxGroup = new THREE.Group();
        const propAnims: CardChoreographyContext['propAnims'] = [];
        const ctx: CardChoreographyContext = {
          fxGroup,
          propAnims,
          particlePool: { emit: vi.fn() },
          spawnFlyingCard: vi.fn(),
          spawnShockRing: vi.fn(),
          flashSceneLight: vi.fn(),
          addCameraShake: vi.fn(),
          triggerHitStop: vi.fn(),
          triggerCatAction: vi.fn(),
          actorId: 'p1',
          actorPos: new THREE.Vector3(0, 0.95, 3.8),
          targetId: 'p2',
          targetPos: new THREE.Vector3(0, 0.95, -3.8),
          targetId2: 'p3',
          target2Pos: new THREE.Vector3(3.8, 0.95, 0),
          allAliveSeatPositions: [
            { id: 'p1', pos: new THREE.Vector3(0, 0, 3.8) },
            { id: 'p2', pos: new THREE.Vector3(0, 0, -3.8) },
            { id: 'p3', pos: new THREE.Vector3(3.8, 0, 0) },
          ],
          deadSeatPositions: [{ id: 'p3', pos: new THREE.Vector3(3.8, 0, 0) }],
          deckPos: new THREE.Vector3(-0.95, 0.55, -0.35),
          discardPos: new THREE.Vector3(0.95, 0.55, 0.35),
          qualityTier: 'high',
          reducedMotion,
          fxMeta: {
            dice: [6, 3],
            coin: 'heads',
            rps: { a: 'rock', b: 'scissors' },
            won: true,
            sacrificeCount: 3,
          },
          direction: 1,
          createCardTexture: () => tex,
          cardBackTex: tex,
        };

        spawnCardChoreographyFx(ctx, spec);
        expect(propAnims.length).toBeGreaterThan(0);

        for (const anim of propAnims) {
          anim.onUpdate(0);
          anim.onUpdate(0.5);
          anim.onUpdate(1);
          anim.onDone?.();
        }
      }
    }

    expect(seenKinds.size).toBe(19);
    tex.dispose();
  });

  it('spawns bespoke variants across all 10 rituals, 5 traps, curses, beasts, and gamble outcomes cleanly', () => {
    const tex = makeDummyTexture();
    const variantCards = [
      'ritualSupremeOrder',
      'ritualEqualizeCurse',
      'ritualForbiddenSeal',
      'ritualTribute',
      'ritualSoulPurge',
      'ritualUndeadShield',
      'ritualDecay',
      'ritualAscension',
      'ritualSoulLink',
      'ritualUltimate',
      'qiDispersion',
      'exposedHand',
      'choiceTrap',
      'trapSwapPoorest',
      'trapMutualWipe',
      'curseCatButt',
      'mark',
      'freeze',
      'gambleBronzeAllIn',
      'gambleSilverAllIn',
      'gambleMagicDice',
      'gambleDefuseCoin',
      'gambleDiceDuel',
      'nope',
      'counterNope',
      'noDefuseNope',
      'reflect',
      'lowHandNope',
      'targetedAttack',
      'halveRandomHand',
      'reverse',
      'superSkip',
      'skip',
      'instantDraw',
      'bury',
      'drawBottom',
      'digDeeper',
      'swapTopBottom',
      'drawToFive',
      'drawThreePutOneBottom',
      'shuffle',
      'potluck',
      'garbageCollection',
      'mulliganSelf',
      'mulliganAll',
      'buryAllDefuses',
      'future',
      'seeFuture5',
      'alterFuture',
      'alterFuture5',
      'shareFuture',
      'clairvoyance',
      'lowHandFuture',
      'noDefuseFuture',
      'inspectHand',
      'favor',
      'illTakeThat',
      'randomSteal',
      'noDefuseSteal',
      'lootCorpse',
      'counterSteal',
      'guardedSteal',
      'greedyTrade',
      'birthdayGift',
      'zombieKitten',
      'feedTheDead',
      'graveRobber',
      'attackDead',
      'massRevive',
      'ritualSecretArt',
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
    ] as const;

    const outcomes: Array<Partial<CardChoreographyContext['fxMeta']>> = [
      { dice: [6, 3], coin: 'heads', won: true, sacrificeCount: 3 },
      { dice: [2, 5], coin: 'tails', won: false, sacrificeCount: 1 },
    ];

    for (const cardType of variantCards) {
      const spec = getCardChoreography(cardType);
      for (const fxMeta of outcomes) {
        const fxGroup = new THREE.Group();
        const propAnims: CardChoreographyContext['propAnims'] = [];
        const ctx: CardChoreographyContext = {
          fxGroup,
          propAnims,
          particlePool: { emit: vi.fn() },
          spawnFlyingCard: vi.fn(),
          spawnShockRing: vi.fn(),
          flashSceneLight: vi.fn(),
          addCameraShake: vi.fn(),
          triggerHitStop: vi.fn(),
          triggerCatAction: vi.fn(),
          actorId: 'p1',
          actorPos: new THREE.Vector3(0, 0.95, 3.8),
          targetId: 'p2',
          targetPos: new THREE.Vector3(0, 0.95, -3.8),
          targetId2: 'p3',
          target2Pos: new THREE.Vector3(3.8, 0.95, 0),
          allAliveSeatPositions: [
            { id: 'p1', pos: new THREE.Vector3(0, 0, 3.8) },
            { id: 'p2', pos: new THREE.Vector3(0, 0, -3.8) },
            { id: 'p3', pos: new THREE.Vector3(3.8, 0, 0) },
          ],
          deadSeatPositions: [{ id: 'p3', pos: new THREE.Vector3(3.8, 0, 0) }],
          deckPos: new THREE.Vector3(-0.95, 0.55, -0.35),
          discardPos: new THREE.Vector3(0.95, 0.55, 0.35),
          qualityTier: 'high',
          reducedMotion: false,
          fxMeta,
          direction: -1,
          createCardTexture: () => tex,
          cardBackTex: tex,
        };
        spawnCardChoreographyFx(ctx, spec);
        expect(propAnims.length).toBeGreaterThan(0);
        if (cardType === 'bury') {
          const flySpy = ctx.spawnFlyingCard as ReturnType<typeof vi.fn>;
          expect(flySpy).toHaveBeenCalled();
          const [, startArg, endArg] = flySpy.mock.calls[0];
          expect((startArg as THREE.Vector3).distanceTo(ctx.actorPos)).toBeLessThan(0.5);
          expect((endArg as THREE.Vector3).x).toBeCloseTo(ctx.deckPos.x, 3);
        }
        for (const anim of propAnims) {
          anim.onUpdate(0);
          anim.onUpdate(0.25);
          anim.onUpdate(0.5);
          anim.onUpdate(0.85);
          anim.onUpdate(1);
          anim.onDone?.();
        }
      }
    }
    tex.dispose();
  });

  it('builds, anchors to explicit deckPos/discardPos, and disposes PersistentTableEffects across all 9 environments and player statuses', () => {
    const envs: Array<EnvironmentType | null> = [
      'envBottomDraw',
      'envOpenTop',
      'envSilentValley',
      'envFrozenSanctum',
      'envHandLimit',
      'envShuffleOnDraw',
      'envDiscardTax',
      'envTripleDraw',
      'envEndlessDungeon',
      null,
    ];
    const pfx = new PersistentTableEffects();
    const seatPosMap = new Map<string, THREE.Vector3>([
      ['p1', new THREE.Vector3(0, 0, 3.8)],
      ['p2', new THREE.Vector3(0, 0, -3.8)],
      ['p3', new THREE.Vector3(3.8, 0, 0)],
    ]);
    const deckPos = new THREE.Vector3(-1.35, 0.52, -0.42);
    const discardPos = new THREE.Vector3(1.42, 0.52, 0.44);
    const view = makeView();
    view.players[0].solarShield = true;

    for (const env of envs) {
      const { deckLiftY } = pfx.sync(view, env, 0.52, seatPosMap, deckPos, discardPos);
      expect(deckLiftY).toBe(env === 'envBottomDraw' ? 0.14 : 0);
      if (env === 'envDiscardTax') {
        const envChild = pfx.group.children[0].children[0];
        expect(envChild.position.x).toBeCloseTo(discardPos.x, 4);
        expect(envChild.position.z).toBeCloseTo(discardPos.z, 4);
      }
      pfx.update(1.2, false);
    }

    pfx.dispose();
    expect(pfx.group.children).toHaveLength(2);
  });

  it('maps the 7 new multi-layer ArenaSfxKind audio cues to matching cards', () => {
    expect(getCardChoreography('gambleMagicDice').sfx).toBe('diceRoll');
    expect(getCardChoreography('gambleDefuseCoin').sfx).toBe('coinFlip');
    expect(getCardChoreography('reflect').sfx).toBe('glassShatter');
    expect(getCardChoreography('freeze').sfx).toBe('iceFreeze');
    expect(getCardChoreography('choiceTrap').sfx).toBe('trapSnap');
    expect(getCardChoreography('shuffle').sfx).toBe('cardRiffle');
    expect(getCardChoreography('ritualAscension').sfx).toBe('ritualChime');
  });

  it('applies subtle head & card shiver on high deckDanger and zeroes it on reducedMotion', () => {
    const head = new THREE.Group();
    const cards = new THREE.Group();
    const pose = createTeaSeatMotion(head, cards);

    updateTeaSeatMotion(pose, 1.25, 0, 0.3, 0.8, 0.95, false);
    const activePitch = cards.rotation.x;
    expect(activePitch).toBeLessThan(0);

    updateTeaSeatMotion(pose, 1.25, 0, 0.3, 0.8, 0.95, true);
    expect(cards.rotation.x).toBe(0);
    expect(head.rotation.y).toBe(0);
  });
});
