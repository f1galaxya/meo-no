import { CARD_NAMES } from '../shared/cards.ts';
import { CARD_DEFINITIONS, CARD_ROLE_STYLES } from '../shared/cardRoles.ts';
import type { CardType, GameEvent, PendingAction } from '../shared/types.ts';
import { getCardName, type CardNameStyle } from './cardNaming.ts';
import {
  CARD_CHOREOGRAPHY,
  type CardEffectKind3D,
  type CardFaction,
  type ChoreographyTier,
} from './stage3d/cardChoreography.ts';

export type VfxIntensityMode = 'explosive' | 'compact' | 'off';

export const VFX_INTENSITY_STORAGE_KEY = 'meo-no:vfx-intensity';

export function loadVfxIntensity(): VfxIntensityMode {
  try {
    const raw = window.localStorage.getItem(VFX_INTENSITY_STORAGE_KEY);
    if (raw === 'explosive' || raw === 'compact' || raw === 'off') {
      return raw;
    }
  } catch {
    // Ignore storage read error
  }
  return 'explosive';
}

export function saveVfxIntensity(mode: VfxIntensityMode): void {
  try {
    window.localStorage.setItem(VFX_INTENSITY_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write error
  }
}

export interface FullScreenVfxEvent {
  id: number;
  mode: 'impact' | 'cast';
  cardType: CardType;
  tier: ChoreographyTier;
  faction: CardFaction;
  effectKind: CardEffectKind3D;
  variant: string;
  primaryHex: number;
  secondaryHex: number;
  accentCss: string;
  stampText: string;
  durationMs: number;
  cardTitle: string;
  shortDesc: string;
  roleLabel: string;
  roleIcon: string;
  actorName: string;
  targetNames: string[];
  hitStopFlash: boolean;
  shakeMode: 'none' | 'normal' | 'hard';
  artUrl: string;
  hasCenterStage: boolean;
  isBlockedOutcome?: boolean;
}

export function resolveEventCardType(ev: GameEvent, topDiscard?: CardType): CardType | null {
  if (ev.kind === 'explode') {
    return ev.cause;
  }
  if (ev.kind === 'steal') {
    if (ev.cardType) return ev.cardType;
    switch (ev.source) {
      case 'favor':
        return 'favor';
      case 'illTakeThat':
        return 'illTakeThat';
      case 'tower':
        return 'towerOfPower';
      case 'ritualTribute':
        return 'ritualTribute';
      default:
        return topDiscard ?? 'randomSteal';
    }
  }

  if (ev.cardType) {
    return ev.cardType;
  }

  switch (ev.effect) {
    case 'attack':
    case 'targetedAttack':
    case 'attackDead':
    case 'personalAttack':
    case 'skip':
    case 'superSkip':
    case 'reverse':
    case 'drawBottom':
    case 'shuffle':
    case 'swapTopBottom':
    case 'catomicBomb':
    case 'curseCatButt':
    case 'mark':
    case 'illTakeThat':
    case 'towerOfPower':
    case 'bury':
    case 'digDeeper':
    case 'clairvoyance':
    case 'heavenlyInferno':
    case 'megaBomb':
    case 'freeze':
    case 'reflect':
    case 'inspectHand':
    case 'countdown':
      return ev.effect;
    case 'garbage':
      return 'garbageCollection';
    case 'potluck':
      return 'potluck';
    case 'feedDead':
      return 'feedTheDead';
    case 'future':
      return ev.label?.includes('5') ? 'seeFuture5' : 'future';
    case 'alterFuture':
      if (ev.label === 'Chia sẻ') return 'shareFuture';
      return ev.label?.includes('5') ? 'alterFuture5' : 'alterFuture';
    case 'nope':
    case 'nopeBlocked':
      return 'nope';
    case 'defuse':
      return ev.label === 'Mèo Xác Sống' ? 'zombieKitten' : 'defuse';
    case 'revive':
      return 'zombieKitten';
    case 'gambleCoin':
      return 'gambleDefuseCoin';
    case 'rpsDuel':
      return 'rpsAllIn';
    default:
      return topDiscard ?? null;
  }
}

export function resolvePendingCardType(action: PendingAction): CardType | null {
  if (action.cards.length > 0) {
    return action.cards[0].type;
  }
  return (action.kind as CardType) in CARD_CHOREOGRAPHY ? (action.kind as CardType) : null;
}

export function buildCardVfxEvent(params: {
  id: number;
  cardType: CardType;
  mode: 'impact' | 'cast';
  cardNameStyle: CardNameStyle;
  actorName: string;
  targetNames?: string[];
  label?: string;
  isNopeBlocked?: boolean;
  hasCenterStage?: boolean;
}): FullScreenVfxEvent {
  const {
    id,
    cardType,
    mode,
    cardNameStyle,
    actorName,
    targetNames = [],
    label,
    isNopeBlocked = false,
    hasCenterStage = false,
  } = params;

  const choreo = CARD_CHOREOGRAPHY[cardType];
  const def = CARD_DEFINITIONS[cardType];
  const roleStyle = CARD_ROLE_STYLES[def.role];

  let tier: ChoreographyTier = choreo.tier;
  let variant = choreo.variant;
  let primaryHex = choreo.primaryHex;
  let secondaryHex = choreo.secondaryHex;
  let accentCss = choreo.accentCss;
  let stampText = label && label.length <= 24 ? label : choreo.stampText;

  if (cardType === 'nope') {
    tier = 2;
    variant = 'blockingPalm';
    if (isNopeBlocked) {
      primaryHex = 0xef4444;
      secondaryHex = 0xfca5a5;
      accentCss = '#f87171';
      stampText = '❌ BỊ CHẶN!';
    } else {
      primaryHex = 0xeab308;
      secondaryHex = 0xfef08a;
      accentCss = '#facc15';
      stampText = '✋ KHÔNG!';
    }
  } else if (cardType === 'dawnSolarPower') {
    tier = 3;
  }

  const baseDurationMs =
    mode === 'cast'
      ? 4800
      : hasCenterStage
        ? 3400
        : tier === 3
          ? 3200
          : tier === 2
            ? 2500
            : 1900;

  return {
    id,
    mode,
    cardType,
    tier,
    faction: choreo.faction,
    effectKind: choreo.effectKind,
    variant,
    primaryHex,
    secondaryHex,
    accentCss,
    stampText,
    durationMs: baseDurationMs,
    cardTitle: getCardName(cardType, cardNameStyle) || CARD_NAMES[cardType],
    shortDesc: def.shortDesc,
    roleLabel: roleStyle.label,
    roleIcon: roleStyle.icon,
    actorName,
    targetNames,
    hitStopFlash: mode === 'impact' && tier >= 2,
    shakeMode: mode === 'cast' ? 'none' : tier === 3 ? 'hard' : tier === 2 ? 'normal' : 'none',
    artUrl: `/cards/${cardType}.webp`,
    hasCenterStage,
    ...(isNopeBlocked ? { isBlockedOutcome: true } : {}),
  };
}
