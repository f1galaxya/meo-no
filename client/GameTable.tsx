import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from 'react';
import {
  ALL_CARD_TYPES,
  CARD_CATALOG,
  CARD_NAMES,
  CUSTOM_LOW_HAND_COUNTS,
  CUSTOM_NO_DEFUSE_COUNTS,
  DAWN_CARD_TYPES,
  DEFUSE_LIKE_TYPES,
  DUSK_CARD_TYPES,
  ENVIRONMENT_TYPES,
  RITUAL_CARD_TYPES,
  STEAL_ACTION_TYPES,
  TAX_EXEMPT_CARD_TYPES,
  UNCLONABLE_CARD_TYPES,
} from '../shared/cards.ts';
import {
  DEFAULT_AVATAR,
  EMOTES,
  type EmoteEvent,
  type RoomView,
} from '../shared/protocol.ts';
import type {
  Action,
  Card,
  CardType,
  DivinePowerMode,
  EnvironmentType,
  GambleBet,
  PendingAction,
  PlayerView,
  RpsChoice,
} from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';
import type { BgmStatus, BgmStyle } from './bgm.ts';
import { getCardEligibilityBadge } from './cardEligibility.ts';
import {
  formatNopeChainSummary,
  getActiveTutorialStep,
  getBotGuidedTip,
  getConfirmActionLabel,
  loadTutorialDismissed,
  saveTutorialDismissed,
  type GuidedMoveKind,
  type TutorialStepId,
} from './guidedTutorial.ts';
import { VictoryRecapModal } from './VictoryRecapModal.tsx';
import {
  CARD_CLASSIC_VI_NAMES,
  CARD_ENGLISH_NAMES,
  getCardName,
  localizeLogText,
  useCardNameStyle,
  type CardNameStyle,
} from './cardNaming.ts';
import { EnvironmentBackdrop } from './EnvironmentBackdrop.tsx';
import {
  ALL_ENVIRONMENT_TYPES,
  getEnvironmentTheme,
  isEnvironmentType,
} from './environmentThemes.ts';
import {
  CardEffectOverlay,
  getPileFxClass,
  getSeatFxInfo,
  type CardEffectFx,
  type FxPoint,
} from './CardEffectOverlay.tsx';
import {
  buildCardVfxEvent,
  loadVfxIntensity,
  resolveEventCardType,
  saveVfxIntensity,
  type FullScreenVfxEvent,
  type VfxIntensityMode,
} from './cardVfxSpecs.ts';
import { FullscreenCardVfx } from './FullscreenCardVfx.tsx';
import {
  CARD_DEFINITIONS,
  CARD_HINTS,
  CARD_META,
  CARD_ROLE_LABELS,
  CardRulesTooltipBox,
  CardZoomModal,
  PlayingCard,
  PortalCardRulesTooltip,
} from './CardVisual.tsx';
import { ChatPanel } from './ChatPanel.tsx';
import {
  playAttackSound,
  playCardSkillSound,
  playCardSound,
  playCoinSound,
  playDefuseSound,
  playDiceSound,
  playDrawSound,
  playExplodeSound,
  playMagicSound,
  playNopeSound,
  playRitualSound,
  playShuffleSound,
  playStealSound,
  playSystemSfx,
  playTickSound,
  playWinSound,
  preloadHandCardSfx,
} from './sound.ts';
import {
  loadQuality3D,
  QUALITY_3D_OPTIONS,
  saveQuality3D,
  TABLE_THEMES,
  type Quality3DSetting,
  type TableThemeId,
  type ViewMode,
} from './themes.ts';

const Match3DStage = lazy(() => import('./Match3DStage.tsx'));

interface StealFxState {
  id: number;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  source: 'pair' | 'triple' | 'favor' | 'illTakeThat' | 'tower' | 'ritualTribute';
  cardType?: CardType;
  sx: number;
  sy: number;
  mx: number;
  my: number;
  ex: number;
  ey: number;
}

interface ExplosionFxState {
  id: number;
  victimId: string;
  victimName: string;
  isSelf: boolean;
  cause: 'exploding' | 'imploding' | 'megaBomb';
}

const EXPLOSION_COLORS = [
  '#fef08a',
  '#fde047',
  '#fb923c',
  '#f97316',
  '#ef4444',
  '#dc2626',
] as const;

const EXPLOSION_PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  angle: `${(i * 20).toFixed(0)}deg`,
  dist: `${160 + ((i * 53) % 210)}px`,
  delay: `${((i % 4) * 0.035).toFixed(3)}s`,
  size: `${10 + ((i * 7) % 12)}px`,
  color: EXPLOSION_COLORS[i % EXPLOSION_COLORS.length],
}));

interface GameTableProps {
  room: RoomView;
  connected: boolean;
  muted: boolean;
  tableTheme: TableThemeId;
  nopeDeadline: number | null;
  actionDeadline: number | null;
  actionActorId: string | null;
  emotes: EmoteEvent[];
  onAction: (action: Action) => void;
  onStartNew: () => void;
  onReturnToLobby: () => void;
  onLeave: () => void;
  onKick: (playerId: string) => void;
  onEmote: (emote: string) => void;
  onSendChat: (text: string) => void;
  onToggleMute: () => void;
  onTableThemeChange: (theme: TableThemeId) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onOpenLibrary: () => void;
  onOpenRules: () => void;
  onOpenStage3D: () => void;
  bgmStatus?: BgmStatus;
  onToggleBgm?: () => void;
  onBgmVolumeChange?: (volume: number) => void;
  onBgmStyleChange?: (style: BgmStyle) => void;
  onNextBgmTrack?: () => void;
  onPreviewBgm?: () => void;
  onPreviewSfx?: () => void;
  initialGuidedMode?: boolean;
}

const EXPANSION_GROUP_ORDER = [
  'base',
  'imploding',
  'streaking',
  'barking',
  'zombie',
  'custom',
  'trap',
  'noDefuse',
  'lowHand',
  'ritual',
  'gamble',
  'environment',
] as const;

const EXPANSION_GROUP_LABELS: Record<(typeof EXPANSION_GROUP_ORDER)[number], string> = {
  base: 'Cơ bản',
  imploding: 'Mèo Nổ Đảo Chiều (Imploding)',
  streaking: 'Mèo Cảm Tử (Streaking)',
  barking: 'Vương Miện & Tương Tác (Barking)',
  zombie: 'Mèo Xác Sống (Zombie)',
  custom: 'Võ Lâm Custom (27 loại)',
  trap: 'Gói Bẫy Rút (5 loại)',
  noDefuse: 'Gói Tuyệt Cảnh (5 loại)',
  lowHand: 'Gói Tàn Thủ (5 loại)',
  ritual: 'Gói Nghi Thức (10 loại)',
  gamble: 'Gói Đỏ Đen (5 loại)',
  environment: 'Gói Môi Trường (9 loại)',
};

const QUICK_NAMED_CARD_TYPES: readonly CardType[] = [
  'defuse',
  'nope',
  'attack',
  'skip',
  'randomSteal',
  'future',
];

const FEATURED_SKILL_TYPES: readonly CardType[] = [
  'exploding',
  'imploding',
  'megaBomb',
  'defuse',
  'zombieKitten',
  'divinePower',
  'counterNope',
  'noDefuseNope',
  'lowHandNope',
  'reflect',
  'noDefuseAttack',
  'lowHandAttack',
  'catomicBomb',
  'heavenlyInferno',
  'countdown',
  'mulliganAll',
  'buryAllDefuses',
  'graveRobber',
  'ritualSecretArt',
  'dawnMorning',
  'dawnSolarShield',
  'duskBloodMoon',
  'duskMoonfall',
  'duskHazyMoon',
  ...ALL_ENVIRONMENT_TYPES,
];

const SINGLE_PLAYABLE = new Set<CardType>([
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
  // Custom Võ Lâm (Active + 8 Trận Pháp)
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
  'gambleBronzeAllIn',
  'gambleSilverAllIn',
  'gambleMagicDice',
  'gambleDiceDuel',
  'envBottomDraw',
  'envOpenTop',
  'envSilentValley',
  'envFrozenSanctum',
  'envHandLimit',
  'envShuffleOnDraw',
  'envDiscardTax',
  'envTripleDraw',
  'envEndlessDungeon',
]);

const ALIVE_TARGET_SINGLES = new Set<CardType>([
  'favor',
  'targetedAttack',
  'curseCatButt',
  'mark',
  'illTakeThat',
  'discardTwoRandom',
  'greedyTrade',
  'randomSteal',
  'freeze',
  'halveRandomHand',
  'inspectHand',
  'guardedSteal',
  'noDefuseSteal',
  'rpsAllIn',
  'ritualDecay',
  'ritualSecretArt',
  'duskMoonlightGuide',
  'gambleMagicDice',
]);

const TWO_ALIVE_TARGET_SINGLES = new Set<CardType>([
  'ritualSoulLink',
  'gambleDiceDuel',
]);

const CARD_ORDER: Record<CardType, number> = {
  defuse: 0,
  zombieKitten: 1,
  luckyDefuse: 2,
  sacrificeDefuse: 3,
  lowHandDefuse: 4,
  noDefuseRescue: 5,
  nope: 6,
  counterNope: 7,
  noDefuseNope: 8,
  lowHandNope: 9,
  reflect: 10,
  divinePower: 11,
  clairvoyance: 12,
  streaking: 13,
  towerOfPower: 14,
  superSkip: 15,
  heavenlyInferno: 16,
  attack: 17,
  targetedAttack: 18,
  attackDead: 19,
  personalAttack: 20,
  noDefuseAttack: 21,
  lowHandAttack: 22,
  skip: 23,
  lowHandSkip: 24,
  reverse: 25,
  freeze: 26,
  drawBottom: 27,
  bury: 28,
  digDeeper: 29,
  instantDraw: 30,
  drawToFive: 31,
  drawThreePutOneBottom: 32,
  alterFuture5: 33,
  alterFuture: 34,
  shareFuture: 35,
  seeFuture5: 36,
  future: 37,
  noDefuseFuture: 38,
  lowHandFuture: 39,
  countdown: 40,
  swapTopBottom: 41,
  shuffle: 42,
  catomicBomb: 43,
  buryAllDefuses: 44,
  mulliganSelf: 45,
  mulliganAll: 46,
  garbageCollection: 47,
  potluck: 48,
  graveRobber: 49,
  feedTheDead: 50,
  lootCorpse: 51,
  curseCatButt: 52,
  illTakeThat: 53,
  mark: 54,
  inspectHand: 55,
  favor: 56,
  randomSteal: 57,
  guardedSteal: 58,
  noDefuseSteal: 59,
  counterSteal: 60,
  greedyTrade: 61,
  discardTwoRandom: 62,
  halveRandomHand: 63,
  clone: 65,
  envBottomDraw: 66,
  envOpenTop: 67,
  envSilentValley: 68,
  envFrozenSanctum: 69,
  envHandLimit: 70,
  envShuffleOnDraw: 71,
  envDiscardTax: 72,
  envTripleDraw: 73,
  envEndlessDungeon: 74,
  massRevive: 75,
  randomAttack: 76,
  birthdayGift: 77,
  rpsAllIn: 78,
  ritualAscension: 79,
  ritualSupremeOrder: 80,
  ritualEqualizeCurse: 81,
  ritualForbiddenSeal: 82,
  ritualTribute: 83,
  ritualSoulPurge: 84,
  ritualUndeadShield: 85,
  ritualDecay: 86,
  ritualSoulLink: 87,
  ritualUltimate: 88,
  ritualSecretArt: 89,
  dawnMorning: 90,
  dawnClarity: 91,
  dawnSunbathe: 92,
  dawnSolarPower: 93,
  dawnShiningLight: 94,
  dawnScorchedEarth: 95,
  dawnSolarShield: 96,
  duskBloodMoon: 97,
  duskMoonfall: 98,
  duskEclipseBlind: 99,
  duskHazyMoon: 100,
  duskMoonlightGuide: 101,
  duskWaterMoon: 102,
  duskLunarRecall: 103,
  gambleDefuseCoin: 104,
  gambleBronzeAllIn: 105,
  gambleSilverAllIn: 106,
  gambleMagicDice: 107,
  gambleDiceDuel: 108,
  qiDispersion: 115,
  exposedHand: 116,
  choiceTrap: 117,
  trapSwapPoorest: 118,
  trapMutualWipe: 119,
  exploding: 120,
  imploding: 121,
  megaBomb: 122,
};

type TargetRequirement = 'none' | 'alive' | 'illTakeThat' | 'dead' | 'twoAlive';

type PlayAnalysis =
  | {
      valid: true;
      kind: PendingAction['kind'];
      targetMode: TargetRequirement;
      needsNamed: boolean;
      cloneLabel?: string;
    }
  | { valid: false; reason: string };

function targetModeForSingle(type: CardType): TargetRequirement {
  if (type === 'feedTheDead' || type === 'ritualUndeadShield') return 'dead';
  if (TWO_ALIVE_TARGET_SINGLES.has(type)) return 'twoAlive';
  if (type === 'illTakeThat') return 'illTakeThat';
  if (ALIVE_TARGET_SINGLES.has(type)) return 'alive';
  return 'none';
}

interface PlayConditionContext {
  frozenSanctum?: boolean;
  hasDefuse?: boolean;
  isLowHand?: boolean;
  silentValleyBlocked?: boolean;
  illTakeThatBy?: boolean;
  discardTaxActive?: boolean;
  dungeonLocked?: boolean;
  bannedCardTypes?: readonly CardType[];
  hasDeadPlayer?: boolean;
  hasDeadWithCards?: boolean;
  hasDiscardRitual?: boolean;
  turnActionCardsPlayed?: number;
  hasDiscardAny?: boolean;
  hasDiscardDusk?: boolean;
  handLength?: number;
  ritualSacrificeCount?: number;
  alive?: boolean;
  blind?: boolean;
  deckCount?: number;
  nameStyle?: CardNameStyle;
}

function analyzeSelection(
  cards: readonly Card[],
  topDiscard?: Card,
  frozenSanctumOrCtx: boolean | PlayConditionContext = false,
): PlayAnalysis {
  const ctx: PlayConditionContext =
    typeof frozenSanctumOrCtx === 'boolean'
      ? { frozenSanctum: frozenSanctumOrCtx }
      : frozenSanctumOrCtx;
  const frozenSanctum = Boolean(ctx.frozenSanctum);

  if (cards.length === 0) {
    return { valid: false, reason: 'Chưa chọn lá nào' };
  }
  if (ctx.dungeonLocked) {
    return {
      valid: false,
      reason: '⛓️ U Minh Thâm Ngục: Xúc xắc ra 4–6, lượt này chỉ được rút bài!',
    };
  }
  if (cards.some((c) => ctx.bannedCardTypes?.includes(c.type))) {
    return { valid: false, reason: '🚫 Lá bài này đã bị Thái Thượng Vong Tình xóa sổ vĩnh viễn!' };
  }
  if (
    ctx.discardTaxActive &&
    !cards.every((c) => TAX_EXEMPT_CARD_TYPES.has(c.type)) &&
    ctx.handLength !== undefined &&
    ctx.handLength < cards.length + 1
  ) {
    return {
      valid: false,
      reason: '🩸 Huyết Lệ Đoạn Nhai: cần ít nhất 1 lá khác trên tay để nộp thuế bỏ bài',
    };
  }
  if (cards.length === 1) {
    const t = cards[0].type;
    if (t === 'instantDraw') {
      if (ctx.alive === false || ctx.blind || (ctx.deckCount ?? 1) <= 0) {
        return { valid: false, reason: 'Không đủ điều kiện rút ngay lập tức lúc này' };
      }
      return {
        valid: true,
        kind: 'skip',
        targetMode: 'none',
        needsNamed: false,
      };
    }
    if (!SINGLE_PLAYABLE.has(t)) {
      return { valid: false, reason: 'Lá này không đánh lẻ được — cần ghép bộ' };
    }
    const resolvedType =
      t === 'clone' && topDiscard ? topDiscard.type : t;
    if (t === 'clone') {
      if (
        !topDiscard ||
        topDiscard.type === 'clone' ||
        topDiscard.type === 'towerOfPower' ||
        UNCLONABLE_CARD_TYPES.has(topDiscard.type) ||
        !SINGLE_PLAYABLE.has(topDiscard.type) ||
        ctx.bannedCardTypes?.includes(topDiscard.type)
      ) {
        return { valid: false, reason: 'Không thể Nhân Bản lá trên cùng chồng bỏ' };
      }
    }
    if (resolvedType in CUSTOM_NO_DEFUSE_COUNTS && ctx.hasDefuse) {
      return {
        valid: false,
        reason: 'Hệ Tuyệt Cảnh chỉ đánh được khi trên tay KHÔNG CÓ lá Gỡ Bom nào',
      };
    }
    if (resolvedType in CUSTOM_LOW_HAND_COUNTS && ctx.isLowHand === false) {
      return {
        valid: false,
        reason: 'Hệ Tàn Thủ chỉ đánh được khi trên tay có ít hơn 4 lá bài',
      };
    }
    if (
      ctx.silentValleyBlocked &&
      !ENVIRONMENT_TYPES.has(resolvedType)
    ) {
      return {
        valid: false,
        reason: '🧘 Tĩnh Tâm Cốc: mỗi lượt chỉ đánh tối đa 1 lá hành động (trừ Môi Trường)',
      };
    }
    if (resolvedType === 'bury' && ctx.illTakeThatBy) {
      return {
        valid: false,
        reason: 'Không thể đánh Mai Hoa Ẩn Tích khi đang bị gắn Diệu Thủ Không Không',
      };
    }
    if (
      (resolvedType === 'massRevive' || resolvedType === 'ritualUndeadShield') &&
      ctx.hasDeadPlayer === false
    ) {
      return { valid: false, reason: 'Chưa có người chơi nào đã bị loại để hồi sinh' };
    }
    if (resolvedType === 'ritualSoulPurge' && ctx.hasDeadWithCards === false) {
      return { valid: false, reason: 'Không có người đã chết nào còn bài trên tay' };
    }
    if (resolvedType === 'ritualUltimate' && ctx.hasDiscardRitual === false) {
      return { valid: false, reason: 'Chồng bỏ chưa có lá Nghi Thức nào để thu hồi' };
    }
    if (DAWN_CARD_TYPES.has(resolvedType) && (ctx.turnActionCardsPlayed ?? 0) > 0) {
      return {
        valid: false,
        reason: '🌅 Hệ Hửng Đông chỉ đánh được làm lá hành động đầu tiên trong lượt',
      };
    }
    if (DUSK_CARD_TYPES.has(resolvedType) && (ctx.turnActionCardsPlayed ?? 0) === 0) {
      return {
        valid: false,
        reason: '🌙 Hệ Chạng Vạng chỉ đánh được sau khi đã đánh ít nhất 1 lá trong lượt',
      };
    }
    if (resolvedType === 'dawnSunbathe' && ctx.hasDiscardAny === false) {
      return { valid: false, reason: 'Chồng bỏ chưa có lá bài hợp lệ để nhặt' };
    }
    if (resolvedType === 'duskLunarRecall' && ctx.hasDiscardDusk === false) {
      return { valid: false, reason: 'Chồng bỏ chưa có lá Chạng Vạng nào để thu hồi' };
    }
    const taxOffset =
      ctx.discardTaxActive && !TAX_EXEMPT_CARD_TYPES.has(t) ? 1 : 0;
    const remainingCount =
      ctx.handLength !== undefined ? Math.max(0, ctx.handLength - 1 - taxOffset) : undefined;
    if (resolvedType === 'gambleBronzeAllIn' && remainingCount !== undefined && remainingCount < 1) {
      return {
        valid: false,
        reason: '🥉 Hào Đổ Thanh Đồng cần còn ít nhất 1 lá khác trên tay để cược',
      };
    }
    if (resolvedType === 'gambleSilverAllIn' && remainingCount !== undefined && remainingCount < 2) {
      return {
        valid: false,
        reason: '🥈 Hào Đổ Bạch Ngân cần còn ít nhất 2 lá khác trên tay để cược',
      };
    }
    if (
      resolvedType === 'ritualSecretArt' &&
      ctx.ritualSacrificeCount !== undefined &&
      Math.max(0, ctx.ritualSacrificeCount - taxOffset) < 1
    ) {
      return {
        valid: false,
        reason: '📜 Truyền Thừa Tuyệt Học cần ít nhất 1 lá thường (không phải Nghi Thức/Bom) để hiến tế',
      };
    }
    if (frozenSanctum && STEAL_ACTION_TYPES.has(resolvedType)) {
      return {
        valid: false,
        reason: '🧊 Hàn Băng Tuyệt Địa: đang cấm toàn bộ hành động cướp bài và xin bài',
      };
    }
    return {
      valid: true,
      kind: resolvedType as PendingAction['kind'],
      targetMode: targetModeForSingle(resolvedType),
      needsNamed: resolvedType === 'ritualForbiddenSeal',
      ...(t === 'clone' && topDiscard
        ? { cloneLabel: getCardName(topDiscard.type, ctx.nameStyle ?? 'wuxia') }
        : {}),
    };
  }
  if (cards.length === 2) {
    if (cards[0].type !== cards[1].type) {
      return { valid: false, reason: 'Bộ 2 lá phải giống nhau' };
    }
    if (ctx.silentValleyBlocked) {
      return {
        valid: false,
        reason: '🧘 Tĩnh Tâm Cốc: mỗi lượt chỉ đánh tối đa 1 lá hành động (trừ Môi Trường)',
      };
    }
    if (frozenSanctum) {
      return {
        valid: false,
        reason: '🧊 Hàn Băng Tuyệt Địa: đang cấm cướp bài bằng bộ 2 lá',
      };
    }
    return { valid: true, kind: 'pair', targetMode: 'alive', needsNamed: false };
  }
  if (cards.length === 3) {
    const allSame = cards[0].type === cards[1].type && cards[1].type === cards[2].type;
    if (!allSame) {
      return { valid: false, reason: 'Bộ 3 lá phải giống nhau' };
    }
    if (ctx.silentValleyBlocked) {
      return {
        valid: false,
        reason: '🧘 Tĩnh Tâm Cốc: mỗi lượt chỉ đánh tối đa 1 lá hành động (trừ Môi Trường)',
      };
    }
    if (frozenSanctum) {
      return {
        valid: false,
        reason: '🧊 Hàn Băng Tuyệt Địa: đang cấm đòi bài bằng bộ 3 lá',
      };
    }
    return { valid: true, kind: 'triple', targetMode: 'alive', needsNamed: true };
  }
  if (cards.length === 5) {
    const hasBomb = cards.some(
      (c) => c.type === 'exploding' || c.type === 'imploding' || c.type === 'megaBomb',
    );
    const distinctCount = new Set(cards.map((c) => c.type)).size;
    if (hasBomb || distinctCount !== 5) {
      return {
        valid: false,
        reason: 'Bộ 5 lá phải gồm 5 loại bài khác nhau (không gồm bom)',
      };
    }
    if (ctx.silentValleyBlocked) {
      return {
        valid: false,
        reason: '🧘 Tĩnh Tâm Cốc: mỗi lượt chỉ đánh tối đa 1 lá hành động (trừ Môi Trường)',
      };
    }
    return { valid: true, kind: 'five', targetMode: 'none', needsNamed: true };
  }
  return {
    valid: false,
    reason: 'Chỉ đánh được 1 lá hành động, 2 giống, 3 giống, hoặc 5 mèo khác nhau',
  };
}

function describePending(
  action: PendingAction,
  nameOf: (id: string) => string,
  cardNameFn: (type: CardType) => string,
): string {
  const actor = nameOf(action.actorId);
  const target = action.targetId ? nameOf(action.targetId) : '';
  const isClone = action.cards[0]?.type === 'clone';
  const clonedKind = action.kind as CardType;
  const cardLabel = isClone
    ? `${cardNameFn('clone')} (${ALL_CARD_TYPES.includes(clonedKind) ? cardNameFn(clonedKind) : action.kind})`
    : cardNameFn(action.cards[0].type);

  switch (action.kind) {
    case 'pair':
      return `${actor} đánh bộ 2 lá vào ${target}`;
    case 'triple':
      return `${actor} đánh bộ 3 lá đòi ${cardNameFn(action.namedType!)} từ ${target}`;
    case 'five':
      return `${actor} đánh bộ 5 mèo lấy ${cardNameFn(action.namedType!)}`;
    case 'ritualForbiddenSeal':
      return `${actor} đánh ${cardLabel} (cấm ${action.namedType ? cardNameFn(action.namedType) : '...'})`;
    case 'ritualSoulLink':
    case 'gambleDiceDuel':
      return target && action.targetId2
        ? `${actor} đánh ${cardLabel} (${target} ⇄ ${nameOf(action.targetId2)})`
        : `${actor} đang đánh ${cardLabel}`;
    case 'gambleMagicDice': {
      const betText = action.gambleBet === 'low' ? 'Xỉu (1–3)' : 'Tài (4–6)';
      return `${actor} đánh ${cardLabel} [${betText}] vào ${target}`;
    }
    default:
      return target
        ? `${actor} đánh ${cardLabel} vào ${target}`
        : `${actor} đang đánh ${cardLabel}`;
  }
}

interface DeckPositionControlsProps {
  deckCount: number;
  value: number;
  onChange: (pos: number) => void;
  submitLabel: string;
  onSubmit: () => void;
  warningText?: string | null;
}

function DeckPositionControls({
  deckCount,
  value,
  onChange,
  submitLabel,
  onSubmit,
  warningText,
}: DeckPositionControlsProps) {
  const maxIdx = Math.max(0, deckCount);
  const midIdx = Math.floor(maxIdx / 2);
  const humanPos = value + 1;
  const humanMax = maxIdx + 1;

  const positionHint =
    value === 0
      ? 'Đỉnh chồng rút — người kế rút trúng ngay!'
      : value >= maxIdx
        ? 'Đáy chồng rút — an toàn nhất trước mắt'
        : 'Giữa chồng rút — khó đoán';

  return (
    <div className="deck-pos-controls">
      <div className="row-wrap">
        <button
          type="button"
          className={`btn btn-sm ${value === 0 ? 'btn-primary' : ''}`}
          onClick={() => onChange(0)}
        >
          #1 Đỉnh
        </button>
        {maxIdx > 1 && (
          <button
            type="button"
            className={`btn btn-sm ${value === 1 ? 'btn-primary' : ''}`}
            onClick={() => onChange(1)}
          >
            #2
          </button>
        )}
        {maxIdx >= 2 && midIdx > 1 && midIdx < maxIdx && (
          <button
            type="button"
            className={`btn btn-sm ${value === midIdx ? 'btn-primary' : ''}`}
            onClick={() => onChange(midIdx)}
          >
            Giữa (#{midIdx + 1})
          </button>
        )}
        {maxIdx >= 1 && (
          <button
            type="button"
            className={`btn btn-sm ${value === maxIdx ? 'btn-primary' : ''}`}
            onClick={() => onChange(maxIdx)}
          >
            Đáy (#{humanMax})
          </button>
        )}
        {maxIdx >= 1 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange(Math.floor(Math.random() * (maxIdx + 1)))}
            title="Chọn ngẫu nhiên 1 vị trí bất kỳ"
          >
            🎲 Ngẫu nhiên
          </button>
        )}
      </div>

      <div className="deck-pos-slider-row">
        <input
          type="range"
          className="deck-pos-range"
          aria-label="Chọn vị trí đặt lá bài vào chồng rút"
          min={0}
          max={maxIdx}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="deck-pos-readout">
          Vị trí: <strong>#{humanPos}</strong> / {humanMax}
          <small> · {positionHint}</small>
        </span>
      </div>

      {warningText && <div className="deck-pos-warning">{warningText}</div>}

      <div>
        <button type="button" className="btn btn-primary" onClick={onSubmit}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

function discardTransform(cardId: number): CSSProperties {
  const abs = Math.abs(cardId);
  const rot = ((abs * 37) % 25) - 12;
  const tx = ((abs * 19) % 9) - 4;
  const ty = ((abs * 29) % 9) - 4;
  return {
    transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg)`,
  };
}

function canParticipateInPlay(
  card: Card,
  selectedCards: readonly Card[],
  hand: readonly Card[],
  canFormFiveDistinct: boolean,
  topDiscard?: Card,
  ctx: PlayConditionContext = {},
): boolean {
  const frozenSanctum = Boolean(ctx.frozenSanctum);
  const silentBlocked = Boolean(ctx.silentValleyBlocked);
  const isCardBomb =
    card.type === 'exploding' || card.type === 'imploding' || card.type === 'megaBomb';
  if (selectedCards.some((s) => s.id === card.id)) return true;
  if (selectedCards.length === 0) {
    if (analyzeSelection([card], topDiscard, ctx).valid) return true;
    const taxNeedsExtraCard =
      Boolean(ctx.discardTaxActive) && !TAX_EXEMPT_CARD_TYPES.has(card.type);
    if (!silentBlocked && !frozenSanctum && hand.filter((c) => c.type === card.type).length >= 2) {
      if (!taxNeedsExtraCard || hand.length >= 3) return true;
    }
    if (!silentBlocked && !isCardBomb && canFormFiveDistinct && (!taxNeedsExtraCard || hand.length >= 6)) {
      return true;
    }
    return false;
  }
  if (analyzeSelection([...selectedCards, card], topDiscard, ctx).valid) return true;
  if (!silentBlocked && !isCardBomb && selectedCards.length < 5) {
    const nextCards = [...selectedCards, card];
    const hasBomb = nextCards.some(
      (c) => c.type === 'exploding' || c.type === 'imploding' || c.type === 'megaBomb',
    );
    const uniqueTypes = new Set(nextCards.map((c) => c.type));
    const taxMinHand =
      Boolean(ctx.discardTaxActive) && !nextCards.every((c) => TAX_EXEMPT_CARD_TYPES.has(c.type))
        ? nextCards.length + 1
        : nextCards.length;
    if (!frozenSanctum && nextCards.length <= 3 && uniqueTypes.size === 1) {
      return (
        hand.length >= taxMinHand &&
        hand.filter((c) => c.type === card.type).length >= nextCards.length
      );
    }
    if (!hasBomb && canFormFiveDistinct && uniqueTypes.size === nextCards.length) {
      return hand.length >= (ctx.discardTaxActive ? 6 : 5);
    }
  }
  return false;
}

function formatLogEntry(entry: string, nameStyle: CardNameStyle) {
  const localized = localizeLogText(entry, nameStyle);
  const [withoutCard, cardDetail] = localized.split(' — 🃏 ');
  const [mainText, explainText] = withoutCard.split(' — 💡 ');
  const isLoss = Boolean(
    cardDetail &&
      (cardDetail.includes('bị') ||
        cardDetail.includes('Đã mất') ||
        cardDetail.includes('Đã bỏ') ||
        cardDetail.includes('Bạn mất') ||
        cardDetail.includes('Thu hồi') ||
        cardDetail.includes('Bạn đã đưa')),
  );
  return { mainText, explainText, cardDetail, isLoss };
}

function useDeadlineRemainingMs(deadline: number | null, intervalMs = 100): number {
  const [remMs, setRemMs] = useState<number>(() =>
    deadline !== null ? Math.max(0, deadline - Date.now()) : 0,
  );
  useEffect(() => {
    if (deadline === null) {
      setRemMs(0);
      return undefined;
    }
    const tick = () => setRemMs(Math.max(0, deadline - Date.now()));
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [deadline, intervalMs]);
  return remMs;
}

function useDeadlineSeconds(
  deadline: number | null,
  playUrgentBeep: boolean,
  urgentThresholdSec: number,
  beepUrgentStyle: boolean,
): number {
  const [sec, setSec] = useState<number>(() =>
    deadline !== null ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0,
  );
  const lastBeepSecRef = useRef<number | null>(null);
  useEffect(() => {
    lastBeepSecRef.current = null;
    if (deadline === null) {
      setSec(0);
      return undefined;
    }
    const sync = () => {
      const rem = Math.max(0, deadline - Date.now());
      const nextSec = Math.ceil(rem / 1000);
      setSec((prev) => (prev === nextSec ? prev : nextSec));
      if (playUrgentBeep && nextSec > 0 && nextSec <= urgentThresholdSec) {
        if (lastBeepSecRef.current !== nextSec) {
          lastBeepSecRef.current = nextSec;
          playTickSound(beepUrgentStyle);
        }
      }
    };
    sync();
    const id = setInterval(sync, 150);
    return () => clearInterval(id);
  }, [deadline, playUrgentBeep, urgentThresholdSec, beepUrgentStyle]);
  return sec;
}

const NopeChainLine = memo(function NopeChainLine({
  deadline,
  actorName,
  actionSummary,
  nopes,
  canRespond,
}: {
  deadline: number | null;
  actorName: string;
  actionSummary: string;
  nopes: number;
  canRespond: boolean;
}) {
  const sec = useDeadlineSeconds(deadline, false, 0, false);
  const summary = formatNopeChainSummary({
    actorName,
    actionSummary,
    nopes,
    canRespond,
    remainingMs: sec * 1000,
  });
  return <div className="nope-chain-line">{summary}</div>;
});

const NopeCountdownSpan = memo(function NopeCountdownSpan({
  deadline,
}: {
  deadline: number | null;
}) {
  const remMs = useDeadlineRemainingMs(deadline, 100);
  const lastBeepSecRef = useRef<number | null>(null);
  useEffect(() => {
    lastBeepSecRef.current = null;
  }, [deadline]);
  useEffect(() => {
    if (remMs > 0 && remMs <= 2000) {
      const sec = Math.ceil(remMs / 1000);
      if (lastBeepSecRef.current !== sec) {
        lastBeepSecRef.current = sec;
        playTickSound();
      }
    }
  }, [remMs]);
  return <span className="countdown">{(remMs / 1000).toFixed(1)}s</span>;
});

const NopeProgressFill = memo(function NopeProgressFill({
  deadline,
}: {
  deadline: number | null;
}) {
  const remMs = useDeadlineRemainingMs(deadline, 100);
  const scale = Math.max(0, Math.min(1, remMs / 5000));
  return (
    <div
      className="nope-progress-fill"
      style={{ transform: `scaleX(${scale.toFixed(4)})` }}
    />
  );
});

const ActionTimerBadge = memo(function ActionTimerBadge({
  deadline,
  isMine,
  thinkSeconds,
}: {
  deadline: number | null;
  isMine: boolean;
  thinkSeconds: number;
}) {
  const actionSec = useDeadlineSeconds(deadline, isMine, 5, true);
  const isUrgent = actionSec > 0 && actionSec <= 5;
  return (
    <span
      className={`action-timer-pill ${isMine ? 'mine' : ''} ${isUrgent ? 'urgent' : ''}`}
      aria-live="polite"
      title={`Thời gian suy nghĩ mỗi lá bài (${thinkSeconds}s)`}
    >
      ⏱️ {actionSec}s
    </span>
  );
});

const LowTimeWarningOverlay = memo(function LowTimeWarningOverlay({
  deadline,
  isMine,
}: {
  deadline: number | null;
  isMine: boolean;
}) {
  const actionSec = useDeadlineSeconds(deadline, false, 0, false);
  if (!isMine || actionSec <= 0 || actionSec > 5) return null;
  return (
    <>
      <div className="low-time-vignette" aria-hidden="true" />
      <div className="low-time-warning-pill" role="alert" aria-live="assertive">
        <span>⏰ SẮP HẾT GIỜ!</span>
        <strong>Còn {actionSec}s</strong>
      </div>
    </>
  );
});

const DEFUSE_VARIANT_CARD: Record<string, CardType | undefined> = {
  zombieKitten: 'zombieKitten',
  luckyDefuse: 'luckyDefuse',
  sacrificeDefuse: 'sacrificeDefuse',
  lowHandDefuse: 'lowHandDefuse',
  rescue: 'noDefuseRescue',
  supremeOrder: 'ritualSupremeOrder',
  undeadShield: 'ritualUndeadShield',
  ritualAscension: 'ritualAscension',
  gambleDefuseCoin: 'gambleDefuseCoin',
  solarShield: 'dawnSolarShield',
};

export function GameTable({
  room,
  connected,
  muted,
  tableTheme,
  nopeDeadline,
  actionDeadline,
  actionActorId,
  emotes,
  onAction,
  onStartNew,
  onReturnToLobby,
  onLeave,
  onKick,
  onEmote,
  onSendChat,
  onToggleMute,
  onTableThemeChange,
  viewMode,
  onViewModeChange,
  onOpenLibrary,
  onOpenRules,
  onOpenStage3D,
  bgmStatus,
  onToggleBgm,
  onBgmVolumeChange,
  onBgmStyleChange,
  onNextBgmTrack,
  onPreviewBgm,
  onPreviewSfx,
  initialGuidedMode,
}: GameTableProps) {
  const game = room.game!;
  const avatarsById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const lp of room.players) {
      map[lp.id] = lp.avatar || DEFAULT_AVATAR;
    }
    return map;
  }, [room.players]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [targetId, setTargetId] = useState<string>('');
  const [targetId2, setTargetId2] = useState<string>('');
  const [gambleBet, setGambleBet] = useState<GambleBet>('high');
  const [reviveId, setReviveId] = useState<string>('');
  const [namedType, setNamedType] = useState<CardType>('defuse');
  const [defusePos, setDefusePos] = useState<number>(0);
  const [futureOrder, setFutureOrder] = useState<Card[]>([]);
  const [divineMode, setDivineMode] = useState<DivinePowerMode>('attack3');
  const [noDefuseDrawCount, setNoDefuseDrawCount] = useState<number>(2);
  const [tradeCardId, setTradeCardId] = useState<number | null>(null);
  const [taxDiscardCardId, setTaxDiscardCardId] = useState<number | null>(null);
  const [luckyTargetId, setLuckyTargetId] = useState<string>('');
  const [sacrificeCardIds, setSacrificeCardIds] = useState<number[]>([]);
  const [handLimitIds, setHandLimitIds] = useState<number[]>([]);
  const [multiPickIds, setMultiPickIds] = useState<number[]>([]);
  const [sortHand, setSortHand] = useState<boolean>(true);
  const [shakeMode, setShakeMode] = useState<'none' | 'normal' | 'hard'>('none');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : true,
  );
  const [sidebarWide, setSidebarWide] = useState<boolean>(false);
  const [logCollapsed, setLogCollapsed] = useState<boolean>(false);
  const [chatCollapsed, setChatCollapsed] = useState<boolean>(false);
  const [envPanelCollapsed, setEnvPanelCollapsed] = useState<boolean>(false);
  const [showSandboxTester, setShowSandboxTester] = useState<boolean>(false);
  const [previewEnv, setPreviewEnv] = useState<EnvironmentType | null>(null);
  const [skillFilter, setSkillFilter] = useState<'major' | 'env' | 'custom' | 'all'>('major');
  const [skillSearch, setSkillSearch] = useState<string>('');
  const [quality3d, setQuality3d] = useState<Quality3DSetting>(() => loadQuality3D());
  const [cardNameStyle, setCardNameStyle] = useCardNameStyle();
  const cardName = (type: CardType) => getCardName(type, cardNameStyle);
  const [showEmoteMenu, setShowEmoteMenu] = useState<boolean>(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState<boolean>(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState<boolean>(false);
  const [zoomedCard, setZoomedCard] = useState<Card | null>(null);
  const [showDiscardModal, setShowDiscardModal] = useState<boolean>(false);

  useEffect(() => {
    if (!showDiscardModal || zoomedCard) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDiscardModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDiscardModal, zoomedCard]);
  const [pickingCounterNopeDiscard, setPickingCounterNopeDiscard] = useState<boolean>(false);
  const [pickPreviewCard, setPickPreviewCard] = useState<Card | null>(null);
  const [chipTooltip, setChipTooltip] = useState<{ type: CardType; rect: DOMRect } | null>(null);
  const [openExposedSeatIds, setOpenExposedSeatIds] = useState<string[]>([]);
  const [inspectCollapsed, setInspectCollapsed] = useState<boolean>(false);
  const [revealCollapsed, setRevealCollapsed] = useState<boolean>(false);
  const [dismissedRevealKey, setDismissedRevealKey] = useState<string>('');
  const [stealFx, setStealFx] = useState<StealFxState | null>(null);
  const [explosionFx, setExplosionFx] = useState<ExplosionFxState | null>(null);
  const [effectFx, setEffectFx] = useState<CardEffectFx | null>(null);
  const [vfxIntensity, setVfxIntensity] = useState<VfxIntensityMode>(() => loadVfxIntensity());
  const [fullscreenVfx, setFullscreenVfx] = useState<FullScreenVfxEvent | null>(null);
  const [turnBanner, setTurnBanner] = useState<{ id: number; turns: number } | null>(null);
  const [unreadChat, setUnreadChat] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [handDockWidth, setHandDockWidth] = useState<number>(840);
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900,
  );
  const [draggingCardId, setDraggingCardId] = useState<number | null>(null);
  const [isDragOverDiscard, setIsDragOverDiscard] = useState<boolean>(false);
  const [hasPlayedCardInMatch, setHasPlayedCardInMatch] = useState<boolean>(false);
  const [skippedTutorialSteps, setSkippedTutorialSteps] = useState<Set<TutorialStepId>>(
    () => new Set(),
  );
  const [tutorialDismissed, setTutorialDismissed] = useState<boolean>(() =>
    initialGuidedMode ? false : loadTutorialDismissed(),
  );
  const [guidedBotEnabled, setGuidedBotEnabled] = useState<boolean>(
    () => Boolean(initialGuidedMode) || !loadTutorialDismissed(),
  );
  const [guidedBotTip, setGuidedBotTip] = useState<string | null>(null);
  const seenBotKindsRef = useRef<Set<GuidedMoveKind>>(new Set());
  const seenGuidedKeyRef = useRef<string>('');
  const guidedTipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prevGameRef = useRef<PlayerView | null>(null);
  const prevChatCountRef = useRef<number>(room.chat.length);
  const lastHandledEventIdRef = useRef<number>(game.lastEvent?.id ?? 0);
  const skillPreviewFnRef = useRef<((type: CardType) => void) | null>(null);
  const handleRegisterSkillPreview = useCallback(
    (fn: ((type: CardType) => void) | null) => {
      skillPreviewFnRef.current = fn;
    },
    [],
  );
  const handleOpenSidebarTools = useCallback(() => {
    setSidebarOpen(true);
    setEnvPanelCollapsed(false);
    setShowSandboxTester(true);
  }, []);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const explosionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const effectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vfxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vfxSeqRef = useRef<number>(100_000);
  const vfxIntensityRef = useRef<VfxIntensityMode>(vfxIntensity);
  vfxIntensityRef.current = vfxIntensity;
  const cardNameStyleRef = useRef<CardNameStyle>(cardNameStyle);
  cardNameStyleRef.current = cardNameStyle;

  const triggerFullscreenVfx = useCallback((vfx: FullScreenVfxEvent) => {
    if (vfxIntensityRef.current === 'off') return;
    setFullscreenVfx(vfx);
    if (vfxTimerRef.current) clearTimeout(vfxTimerRef.current);
    vfxTimerRef.current = setTimeout(() => {
      setFullscreenVfx((cur) => (cur?.id === vfx.id && cur.mode === vfx.mode ? null : cur));
    }, vfx.durationMs);
  }, []);
  const turnBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnBannerSeqRef = useRef<number>(1);
  const prevTurnStateRef = useRef<{
    isMyTurn: boolean;
    turnIndex: number;
    phaseKind: string;
  } | null>(null);
  const handDockRef = useRef<HTMLDivElement | null>(null);
  const vfxPlayfieldRef = useRef<HTMLDivElement | null>(null);
  const emoteWrapRef = useRef<HTMLDivElement | null>(null);
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);
  const shortcutStateRef = useRef<{
    handleNopeHotkey: () => void;
    handlePassNopeHotkey: (e: KeyboardEvent) => void;
    handleEnterHotkey: () => void;
    handleDrawHotkey: () => void;
  }>({
    handleNopeHotkey: () => {},
    handlePassNopeHotkey: () => {},
    handleEnterHotkey: () => {},
    handleDrawHotkey: () => {},
  });

  const phaseKey = game.phase.kind;
  const handKey = (
    game.myBlind ? (game.blindHandIds ?? []) : game.hand.map((c) => c.id)
  ).join(',');
  const alterFutureKey =
    game.phase.kind === 'alterFuture' && game.phase.cards
      ? game.phase.cards.map((c) => c.id).join(',')
      : '';

  const namableTypes = useMemo(
    () =>
      CARD_CATALOG.filter(
        (entry) =>
          entry.type !== 'exploding' &&
          entry.type !== 'imploding' &&
          (entry.expansion === 'base' || room.settings[entry.expansion]),
      ).map((entry) => entry.type),
    [room.settings],
  );

  useEffect(() => {
    if (!namableTypes.includes(namedType)) {
      setNamedType(namableTypes[0] ?? 'defuse');
    }
  }, [namableTypes, namedType]);

  useEffect(() => {
    setSelectedIds([]);
    setHoveredIdx(null);
    setTradeCardId(null);
    setTaxDiscardCardId(null);
    setSacrificeCardIds([]);
    setHandLimitIds([]);
    setMultiPickIds([]);
    setPickPreviewCard(null);
    setPickingCounterNopeDiscard(false);
    setChipTooltip(null);
  }, [handKey, phaseKey]);

  useEffect(() => {
    if (!chipTooltip || typeof window === 'undefined') return undefined;
    const clear = () => setChipTooltip(null);
    window.addEventListener('scroll', clear, true);
    return () => window.removeEventListener('scroll', clear, true);
  }, [chipTooltip]);

  useEffect(() => {
    if (zoomedCard) setChipTooltip(null);
  }, [zoomedCard]);

  useEffect(() => {
    if (phaseKey === 'defuse' || phaseKey === 'placeImploding' || phaseKey === 'bury') {
      setDefusePos(Math.floor(game.deckCount / 2));
    }
  }, [phaseKey, game.deckCount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds([]);
        setShowEmoteMenu(false);
        setShowSettingsMenu(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop, .stage3d-backdrop')) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        shortcutStateRef.current.handleNopeHotkey();
      } else if (e.key === ' ') {
        if (tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
          shortcutStateRef.current.handlePassNopeHotkey(e);
        }
      } else if (e.key === 'd' || e.key === 'D') {
        shortcutStateRef.current.handleDrawHotkey();
      } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
        shortcutStateRef.current.handleEnterHotkey();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!showEmoteMenu && !showSettingsMenu) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      const targetNode = e.target as Node;
      if (
        showEmoteMenu &&
        emoteWrapRef.current &&
        !emoteWrapRef.current.contains(targetNode)
      ) {
        setShowEmoteMenu(false);
      }
      if (
        showSettingsMenu &&
        settingsWrapRef.current &&
        !settingsWrapRef.current.contains(targetNode)
      ) {
        setShowSettingsMenu(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showEmoteMenu, showSettingsMenu]);

  useEffect(() => {
    const el = handDockRef.current;
    if (el) setHandDockWidth(el.clientWidth || 840);
    const onWinResize = () => setViewportHeight(window.innerHeight || 900);
    window.addEventListener('resize', onWinResize);
    if (!el || typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', onWinResize);
    }
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setHandDockWidth(width);
      setViewportHeight(window.innerHeight || 900);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWinResize);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (sidebarOpen) {
      setUnreadChat(0);
    } else if (room.chat.length > prevChatCountRef.current) {
      setUnreadChat((u) => u + (room.chat.length - prevChatCountRef.current));
    }
    prevChatCountRef.current = room.chat.length;
  }, [room.chat.length, sidebarOpen]);

  useEffect(() => {
    if (game.phase.kind === 'alterFuture' && game.phase.cards) {
      setFutureOrder(game.phase.cards);
    } else {
      setFutureOrder([]);
    }
  }, [alterFutureKey, phaseKey]);

  useEffect(() => {
    setDefusePos((pos) => Math.min(pos, game.deckCount));
  }, [game.deckCount]);

  useEffect(() => {
    preloadHandCardSfx(game.hand.map((c) => c.type));
  }, [game.hand]);

  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;
    const ev = game.lastEvent;
    let handledExplosionByEvent = false;
    let playedEventSfx = false;

    if (ev && ev.id !== lastHandledEventIdRef.current) {
      lastHandledEventIdRef.current = ev.id;
      const getAnchorPoint = (playerId: string): { x: number; y: number } => {
        if (playerId === game.myId && handDockRef.current) {
          const rect = handDockRef.current.getBoundingClientRect();
          if (rect.width > 0) {
            return { x: rect.left + rect.width / 2, y: rect.top + 38 };
          }
        }
        const seatEl = document.querySelector(`[data-seat-id="${playerId}"]`);
        if (seatEl) {
          const rect = seatEl.getBoundingClientRect();
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
        return { x: window.innerWidth * 0.4, y: window.innerHeight * 0.35 };
      };

      const topDiscardType =
        game.discard[game.discard.length - 1]?.type ??
        prev?.discard[prev.discard.length - 1]?.type;

      if (ev.kind === 'steal') {
        const stealType = resolveEventCardType(ev, topDiscardType);
        if (stealType) {
          playCardSkillSound(stealType, playStealSound);
        } else {
          playStealSound();
        }
        playedEventSfx = true;
        const startPt = getAnchorPoint(ev.fromId);
        const endPt = getAnchorPoint(ev.toId);
        const mx = (startPt.x + endPt.x) / 2;
        const my = Math.max(56, Math.min(startPt.y, endPt.y) - 68);
        setStealFx({
          id: ev.id,
          fromId: ev.fromId,
          toId: ev.toId,
          fromName: game.players.find((p) => p.id === ev.fromId)?.name ?? 'Đối thủ',
          toName: game.players.find((p) => p.id === ev.toId)?.name ?? 'Người chơi',
          source: ev.source,
          cardType: ev.cardType,
          sx: Math.round(startPt.x),
          sy: Math.round(startPt.y),
          mx: Math.round(mx),
          my: Math.round(my),
          ex: Math.round(endPt.x),
          ey: Math.round(endPt.y),
        });
        if (stealTimerRef.current) clearTimeout(stealTimerRef.current);
        stealTimerRef.current = setTimeout(() => setStealFx(null), 1600);
        if (stealType && vfxIntensityRef.current !== 'off') {
          const thiefName = game.players.find((p) => p.id === ev.toId)?.name ?? 'Người chơi';
          const victimName = game.players.find((p) => p.id === ev.fromId)?.name ?? 'Đối thủ';
          triggerFullscreenVfx(
            buildCardVfxEvent({
              id: ev.id,
              cardType: stealType,
              mode: 'impact',
              cardNameStyle: cardNameStyleRef.current,
              actorName: thiefName,
              targetNames: [victimName],
            }),
          );
        }
      } else if (ev.kind === 'explode') {
        handledExplosionByEvent = true;
        const isSelf = ev.victimId === game.myId;
        playCardSkillSound(ev.cause, playExplodeSound);
        playedEventSfx = true;
        const victimName = game.players.find((p) => p.id === ev.victimId)?.name ?? 'Người chơi';
        if (vfxIntensityRef.current === 'explosive') {
          triggerFullscreenVfx(
            buildCardVfxEvent({
              id: ev.id,
              cardType: ev.cause,
              mode: 'impact',
              cardNameStyle: cardNameStyleRef.current,
              actorName: victimName,
              label: isSelf ? 'BẠN ĐÃ NỔ TUNG!' : `${victimName.toUpperCase()} NỔ TUNG!`,
            }),
          );
        } else {
          setShakeMode(isSelf ? 'hard' : 'normal');
          if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
          shakeTimerRef.current = setTimeout(() => setShakeMode('none'), 750);
          setExplosionFx({
            id: ev.id,
            victimId: ev.victimId,
            victimName,
            isSelf,
            cause: ev.cause,
          });
          if (explosionTimerRef.current) clearTimeout(explosionTimerRef.current);
          explosionTimerRef.current = setTimeout(() => setExplosionFx(null), 2200);
        }
      } else if (ev.kind === 'effect') {
        const eff = ev.effect;
        const resolvedVfxType = resolveEventCardType(ev, topDiscardType);
        const playGenericEffectFallback = () => {
          if (
            eff === 'attack' ||
            eff === 'targetedAttack' ||
            eff === 'attackDead' ||
            eff === 'personalAttack' ||
            eff === 'catomicBomb' ||
            eff === 'rpsDuel'
          ) {
            playAttackSound();
          } else if (eff === 'gambleDice') {
            playDiceSound();
          } else if (eff === 'gambleCoin') {
            playCoinSound();
          } else if (eff === 'ritual' || eff === 'dawn' || eff === 'dusk') {
            playRitualSound();
          } else if (
            eff === 'curseCatButt' ||
            eff === 'mark' ||
            eff === 'illTakeThat' ||
            eff === 'future' ||
            eff === 'alterFuture' ||
            eff === 'towerOfPower' ||
            eff === 'revive' ||
            eff === 'clairvoyance' ||
            eff === 'five'
          ) {
            playMagicSound();
          } else if (
            eff === 'shuffle' ||
            eff === 'swapTopBottom' ||
            eff === 'reverse' ||
            eff === 'garbage' ||
            eff === 'potluck' ||
            eff === 'bury' ||
            eff === 'digDeeper' ||
            eff === 'skip' ||
            eff === 'superSkip' ||
            eff === 'feedDead'
          ) {
            playShuffleSound();
          }
        };

        if (eff === 'nopeBlocked') {
          playSystemSfx('sys_nope_blocked');
          playedEventSfx = true;
        } else if (eff === 'rpsDuel' && ev.fxMeta?.rps) {
          playSystemSfx('sys_rps_clash', 0.9, playAttackSound);
          playedEventSfx = true;
        } else if (eff === 'five') {
          playSystemSfx('sys_cat_combo', 0.9, playMagicSound);
          playedEventSfx = true;
        } else if (resolvedVfxType) {
          playCardSkillSound(resolvedVfxType, playGenericEffectFallback);
          playedEventSfx = true;
        } else {
          playGenericEffectFallback();
          playedEventSfx = true;
        }

        const getPilePoint = (pile: 'draw' | 'discard', fallbackX: number): FxPoint => {
          const el = document.querySelector(`[data-pile="${pile}"]`);
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0) {
              return {
                x: Math.round(rect.left + rect.width / 2),
                y: Math.round(rect.top + rect.height / 2),
              };
            }
          }
          return {
            x: Math.round(window.innerWidth * fallbackX),
            y: Math.round(window.innerHeight * 0.44),
          };
        };

        const targetIds = ev.targetIds ?? [];
        const actorName = game.players.find((p) => p.id === ev.actorId)?.name ?? 'Người chơi';
        const targetNames = targetIds.map(
          (id) => game.players.find((p) => p.id === id)?.name ?? 'Người chơi',
        );
        const fromPt = getAnchorPoint(ev.actorId);
        const targetPts = targetIds.map((id) => getAnchorPoint(id));
        const deckPt = getPilePoint('draw', 0.34);
        const discardPt = getPilePoint('discard', 0.48);

        setEffectFx({
          id: ev.id,
          effect: ev.effect,
          actorId: ev.actorId,
          actorName,
          targetIds,
          targetNames,
          ...(ev.label ? { label: ev.label } : {}),
          ...(ev.cardType ? { cardType: ev.cardType } : {}),
          ...(ev.fxMeta ? { fxMeta: ev.fxMeta } : {}),
          fromPt: { x: Math.round(fromPt.x), y: Math.round(fromPt.y) },
          targetPts: targetPts.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) })),
          deckPt,
          discardPt,
        });
        if (effectTimerRef.current) clearTimeout(effectTimerRef.current);
        const hasCenterStage = Boolean(
          (eff === 'gambleDice' && ev.fxMeta?.dice && ev.fxMeta.dice.length > 0) ||
            (eff === 'gambleCoin' && ev.fxMeta?.coin) ||
            (eff === 'rpsDuel' && ev.fxMeta?.rps),
        );
        const fxDurationMs = hasCenterStage ? 2600 : 1450;
        effectTimerRef.current = setTimeout(() => setEffectFx(null), fxDurationMs);

        if (resolvedVfxType && vfxIntensityRef.current !== 'off') {
          triggerFullscreenVfx(
            buildCardVfxEvent({
              id: ev.id,
              cardType: resolvedVfxType,
              mode: 'impact',
              cardNameStyle: cardNameStyleRef.current,
              actorName,
              targetNames,
              label: ev.label,
              isNopeBlocked: eff === 'nopeBlocked',
              hasCenterStage,
            }),
          );
        }
      }
    }

    if (!prev) return;

    if (prev.phase.kind === 'over' && game.phase.kind !== 'over') {
      setExplosionFx(null);
      setHasPlayedCardInMatch(false);
      seenBotKindsRef.current.clear();
      setGuidedBotTip(null);
    }

    const prevAlive = prev.players.filter((p) => p.alive).length;
    const currAlive = game.players.filter((p) => p.alive).length;

    if (currAlive < prevAlive && !handledExplosionByEvent) {
      playSystemSfx('sys_eliminated', 0.9, playExplodeSound);
      setShakeMode('normal');
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = setTimeout(() => setShakeMode('none'), 550);
    } else if (game.phase.kind === 'over' && prev.phase.kind !== 'over') {
      playWinSound(game.phase.winnerId === game.myId);
    } else if (game.phase.kind === 'defuse' && prev.phase.kind !== 'defuse') {
      const variantCard = game.phase.defuseVariant
        ? DEFUSE_VARIANT_CARD[game.phase.defuseVariant]
        : undefined;
      if (variantCard) {
        playCardSkillSound(variantCard, playDefuseSound);
      } else {
        playDefuseSound();
      }
    } else if (game.phase.kind === 'placeImploding' && prev.phase.kind !== 'placeImploding') {
      playSystemSfx('sys_bomb_alert');
    } else if (
      (prev.phase.kind === 'defuse' || prev.phase.kind === 'placeImploding') &&
      game.phase.kind === 'play'
    ) {
      playSystemSfx('sys_place_bomb');
    } else if (
      game.phase.kind === 'nope' &&
      (prev.phase.kind !== 'nope' || game.phase.nopes > prev.phase.nopes)
    ) {
      const latestDiscardType = game.discard[game.discard.length - 1]?.type;
      const tier = game.phase.nopeTier ?? 0;
      const nopeCount = game.phase.nopes;
      if (
        tier >= 2 &&
        (latestDiscardType === 'counterNope' ||
          latestDiscardType === 'noDefuseNope' ||
          latestDiscardType === 'lowHandNope')
      ) {
        playCardSkillSound(latestDiscardType, () => playNopeSound(nopeCount));
      } else {
        playNopeSound(nopeCount);
      }
    } else if (!playedEventSfx && game.discard.length > prev.discard.length) {
      playCardSound();
    } else if (prev.phase.kind !== 'over' && game.hand.length > prev.hand.length) {
      playDrawSound();
    }

    const currTurnId = game.players[game.turnIndex]?.id;
    const prevTurnId = prev.players[prev.turnIndex]?.id;
    if (
      game.phase.kind === 'play' &&
      currTurnId === game.myId &&
      prevTurnId !== game.myId &&
      prev.phase.kind !== 'over'
    ) {
      playSystemSfx('sys_turn_self', 0.75);
    }
  }, [game]);

  useEffect(() => {
    if (!guidedBotEnabled || game.phase.kind === 'over') return;
    const botIds = new Set(room.players.filter((p) => p.isBot).map((p) => p.id));
    if (botIds.size === 0) return;
    const key = `${game.lastEvent?.id ?? 0}|${game.phase.kind}|${game.phase.kind === 'nope' ? game.phase.nopes : ''}`;
    if (key === seenGuidedKeyRef.current) return;
    seenGuidedKeyRef.current = key;
    const tip = getBotGuidedTip({
      event: game.lastEvent,
      phase: game.phase,
      botIds,
      seenKinds: seenBotKindsRef.current,
    });
    if (tip) {
      seenBotKindsRef.current.add(tip.kind);
      setGuidedBotTip(tip.message);
      if (guidedTipTimerRef.current) clearTimeout(guidedTipTimerRef.current);
      guidedTipTimerRef.current = setTimeout(() => setGuidedBotTip(null), 5500);
    }
  }, [game.lastEvent, game.phase, guidedBotEnabled, room.players]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (stealTimerRef.current) clearTimeout(stealTimerRef.current);
      if (explosionTimerRef.current) clearTimeout(explosionTimerRef.current);
      if (effectTimerRef.current) clearTimeout(effectTimerRef.current);
      if (vfxTimerRef.current) clearTimeout(vfxTimerRef.current);
      if (turnBannerTimerRef.current) clearTimeout(turnBannerTimerRef.current);
      if (guidedTipTimerRef.current) clearTimeout(guidedTipTimerRef.current);
    };
  }, []);

  const myPlayer = game.players.find((p) => p.id === game.myId);
  const isMyTurn = game.players[game.turnIndex]?.id === game.myId;

  useEffect(() => {
    const prev = prevTurnStateRef.current;
    prevTurnStateRef.current = {
      isMyTurn,
      turnIndex: game.turnIndex,
      phaseKind: game.phase.kind,
    };

    if (game.phase.kind !== 'play' || !isMyTurn) {
      return;
    }
    const becameMyTurn =
      !prev ||
      prev.phaseKind === 'over' ||
      !prev.isMyTurn ||
      prev.turnIndex !== game.turnIndex;
    if (!becameMyTurn) return;

    const nextId = turnBannerSeqRef.current++;
    setTurnBanner({ id: nextId, turns: game.turnsRemaining });
    if (turnBannerTimerRef.current) clearTimeout(turnBannerTimerRef.current);
    turnBannerTimerRef.current = setTimeout(() => {
      setTurnBanner(null);
    }, 1750);
  }, [game.phase.kind, game.turnIndex, game.turnsRemaining, isMyTurn]);
  const isHost = room.hostId === room.myId;
  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? id;

  const topDiscard = game.discard[game.discard.length - 1];
  const recentDiscards = game.discard.slice(-5);
  const aliveOpponents = game.players.filter((p) => p.alive && p.id !== game.myId);
  const deadOpponents = game.players.filter((p) => !p.alive);

  const displayedHand = sortHand
    ? [...game.hand].sort(
        (a, b) => CARD_ORDER[a.type] - CARD_ORDER[b.type] || a.id - b.id,
      )
    : game.hand;
  const handPickItems = game.myBlind
    ? (game.blindHandIds ?? []).map((id, idx) => ({
        id,
        blindIndex: idx,
        card: null as Card | null,
      }))
    : game.hand.map((c) => ({
        id: c.id,
        blindIndex: null as number | null,
        card: c as Card | null,
      }));

  const envFrozenSanctumActive = game.activeEnvironment?.card.type === 'envFrozenSanctum';
  const envSilentValleyBlocked =
    game.activeEnvironment?.card.type === 'envSilentValley' &&
    (game.turnActionCardsPlayed ?? 0) >= 1;
  const envDiscardTaxActive = game.activeEnvironment?.card.type === 'envDiscardTax';
  const envEndlessDungeonLocked =
    game.activeEnvironment?.card.type === 'envEndlessDungeon' &&
    game.dungeonRoll?.playerId === game.myId &&
    game.dungeonRoll.locked;
  const hasDefuseInHand = game.hand.some((c) => DEFUSE_LIKE_TYPES.has(c.type));
  const isLowHand = game.hand.length < 4;
  const turnActionCardsPlayed = game.turnActionCardsPlayed ?? 0;
  const hasDiscardAny = game.discard.some(
    (c) =>
      c.type !== 'exploding' &&
      c.type !== 'imploding' &&
      c.type !== 'megaBomb' &&
      !game.bannedCardTypes?.includes(c.type),
  );
  const hasDiscardDusk = game.discard.some(
    (c) =>
      DUSK_CARD_TYPES.has(c.type) && !game.bannedCardTypes?.includes(c.type),
  );
  const alivePlayersAll = game.players.filter((p) => p.alive);
  const playConditionCtx: PlayConditionContext = {
    frozenSanctum: envFrozenSanctumActive,
    hasDefuse: hasDefuseInHand,
    isLowHand,
    silentValleyBlocked: envSilentValleyBlocked,
    illTakeThatBy: Boolean(myPlayer?.illTakeThatBy),
    discardTaxActive: envDiscardTaxActive,
    dungeonLocked: envEndlessDungeonLocked,
    bannedCardTypes: game.bannedCardTypes,
    hasDeadPlayer: deadOpponents.length > 0,
    hasDeadWithCards: deadOpponents.some((d) => d.handCount > 0),
    hasDiscardRitual: game.discard.some((c) => RITUAL_CARD_TYPES.has(c.type)),
    turnActionCardsPlayed,
    hasDiscardAny,
    hasDiscardDusk,
    handLength: game.hand.length,
    ritualSacrificeCount: game.hand.filter(
      (c) =>
        !RITUAL_CARD_TYPES.has(c.type) &&
        c.type !== 'exploding' &&
        c.type !== 'imploding' &&
        c.type !== 'megaBomb',
    ).length,
    alive: Boolean(myPlayer?.alive),
    blind: Boolean(game.myBlind),
    deckCount: game.deckCount,
    nameStyle: cardNameStyle,
  };
  const selectedCards = game.hand.filter((c) => selectedIds.includes(c.id));
  const selectionInfo = analyzeSelection(selectedCards, topDiscard, playConditionCtx);

  const canFormFiveCats =
    new Set(
      game.hand
        .filter(
          (c) =>
            c.type !== 'exploding' && c.type !== 'imploding' && c.type !== 'megaBomb',
        )
        .map((c) => c.type),
    ).size >= 5;

  const targetPool =
    selectionInfo.valid && selectionInfo.targetMode === 'dead'
      ? deadOpponents
      : selectionInfo.valid && selectionInfo.targetMode === 'twoAlive'
        ? alivePlayersAll
        : selectionInfo.valid && selectionInfo.targetMode === 'illTakeThat'
          ? aliveOpponents.filter((o) => !o.illTakeThatBy)
          : aliveOpponents;
  const effectiveTargetId = targetPool.some((o) => o.id === targetId)
    ? targetId
    : (targetPool[0]?.id ?? '');
  const targetPool2 =
    selectionInfo.valid && selectionInfo.targetMode === 'twoAlive'
      ? alivePlayersAll.filter((o) => o.id !== effectiveTargetId)
      : [];
  const effectiveTargetId2 = targetPool2.some((o) => o.id === targetId2)
    ? targetId2
    : (targetPool2[0]?.id ?? '');
  const effectiveReviveId = deadOpponents.some((d) => d.id === reviveId)
    ? reviveId
    : (deadOpponents[0]?.id ?? '');

  const selectorNamableTypes = useMemo(() => {
    if (selectionInfo.valid && selectionInfo.kind === 'ritualForbiddenSeal') {
      return namableTypes.filter(
        (t) =>
          !DEFUSE_LIKE_TYPES.has(t) &&
          t !== 'megaBomb' &&
          !game.bannedCardTypes?.includes(t),
      );
    }
    return namableTypes.filter((t) => !game.bannedCardTypes?.includes(t));
  }, [game.bannedCardTypes, namableTypes, selectionInfo]);
  const effectiveNamedType = selectorNamableTypes.includes(namedType)
    ? namedType
    : (selectorNamableTypes[0] ?? 'attack');

  const isFavorVictim =
    game.phase.kind === 'favor' && game.phase.victimId === game.myId;
  const isGarbagePending =
    game.phase.kind === 'garbage' && game.phase.pendingPlayerIds.includes(game.myId);
  const isPotluckCurrent =
    game.phase.kind === 'potluck' && game.phase.pendingPlayerIds[0] === game.myId;
  const isFeedDeadPending =
    game.phase.kind === 'feedDead' && game.phase.pendingPlayerIds.includes(game.myId);
  const isSinglePickPhase =
    isFavorVictim || isGarbagePending || isPotluckCurrent || isFeedDeadPending;
  const isPlacingBomb =
    (game.phase.kind === 'defuse' || game.phase.kind === 'placeImploding') &&
    game.phase.playerId === game.myId;
  const isMyBury =
    game.phase.kind === 'bury' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.card);
  const isMyDigDeeper =
    game.phase.kind === 'digDeeper' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.card);
  const isMyAlterFuture =
    game.phase.kind === 'alterFuture' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.cards);
  const isMyChoiceTrap =
    game.phase.kind === 'choiceTrap' && game.phase.playerId === game.myId;
  const isMyDrawThreeBottom =
    game.phase.kind === 'drawThreeBottom' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.cards);
  const isMyGreedyTrade =
    game.phase.kind === 'greedyTrade' && game.phase.victimId === game.myId;
  const isMyGuardedSteal =
    game.phase.kind === 'guardedSteal' && game.phase.victimId === game.myId;
  const isMyNoDefuseFuture =
    game.phase.kind === 'noDefuseFuture' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.cards);
  const isMyHandLimit =
    game.phase.kind === 'handLimit' && game.phase.playerId === game.myId;
  const isMyNoDefuseRescue =
    game.phase.kind === 'noDefuseRescue' && game.phase.playerId === game.myId;
  const isMyRpsDuel =
    game.phase.kind === 'rpsDuel' &&
    (game.phase.challengerId === game.myId || game.phase.opponentId === game.myId) &&
    !game.phase.submittedIds.includes(game.myId);
  const isMyRitualEqualize =
    game.phase.kind === 'ritualEqualize' &&
    game.phase.pendingPlayerIds.includes(game.myId);
  const isMyRitualTribute =
    game.phase.kind === 'ritualTribute' &&
    game.phase.actorId === game.myId &&
    Boolean(game.phase.targetCards);
  const isMyDawnMorning =
    game.phase.kind === 'dawnMorning' &&
    game.phase.playerId === game.myId &&
    Boolean(game.phase.cards);
  const isMyDawnClarity =
    game.phase.kind === 'dawnClarity' &&
    game.phase.pendingPlayerIds.includes(game.myId);
  const isMyPickDiscard =
    game.phase.kind === 'pickDiscard' && game.phase.playerId === game.myId;
  const isMySelfDiscard =
    game.phase.kind === 'selfDiscard' && game.phase.playerId === game.myId;
  const isMyDuskHazyMoon =
    game.phase.kind === 'duskHazyMoon' &&
    game.phase.pendingPlayerIds[0] === game.myId &&
    Boolean(game.phase.cards);
  const isMyDuskMoonlightGuide =
    game.phase.kind === 'duskMoonlightGuide' && game.phase.victimId === game.myId;
  const hasCenterDialog =
    isPlacingBomb ||
    isMyBury ||
    isMyDigDeeper ||
    isMyAlterFuture ||
    isMyChoiceTrap ||
    isMyDrawThreeBottom ||
    isMyGreedyTrade ||
    isMyGuardedSteal ||
    isMyNoDefuseFuture ||
    isMyHandLimit ||
    isMyNoDefuseRescue ||
    isMyRpsDuel ||
    isMyRitualEqualize ||
    isMyRitualTribute ||
    isMyDawnMorning ||
    isMyDawnClarity ||
    isMyPickDiscard ||
    isMySelfDiscard ||
    isMyDuskHazyMoon ||
    isMyDuskMoonlightGuide ||
    (game.phase.kind === 'over' && !explosionFx);

  const canDraw =
    isMyTurn && game.phase.kind === 'play' && game.deckCount > 0;
  const isLowDeck = game.deckCount > 0 && game.deckCount <= 5;
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse), (hover: none)').matches);

  function chipHoverProps(type: CardType) {
    if (isCoarsePointer) return {};
    return {
      onMouseEnter: (e: { currentTarget: HTMLElement }) =>
        setChipTooltip({ type, rect: e.currentTarget.getBoundingClientRect() }),
      onFocus: (e: { currentTarget: HTMLElement }) =>
        setChipTooltip({ type, rect: e.currentTarget.getBoundingClientRect() }),
      onMouseLeave: () => setChipTooltip(null),
      onBlur: () => setChipTooltip(null),
    };
  }

  function getSelectedOrRandomBlindId(): number | null {
    if (selectedIds.length === 1) return selectedIds[0];
    if (game.myBlind && (game.blindHandIds?.length ?? 0) > 0) {
      const pool = game.blindHandIds!;
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return null;
  }
  const hideShortcutHints = isCoarsePointer || handDockWidth < 640 || viewportHeight <= 500;
  const canDragPlay = !isCoarsePointer && isMyTurn && game.phase.kind === 'play';

  const nopeCard = game.hand.find((c) => c.type === 'nope');
  const divinePowerCard = game.hand.find((c) => c.type === 'divinePower');
  const counterNopeCard = game.hand.find((c) => c.type === 'counterNope');
  const counterNopeDiscardPool = counterNopeCard
    ? game.hand.filter(
        (c) =>
          c.id !== counterNopeCard.id &&
          c.type !== 'exploding' &&
          c.type !== 'imploding',
      )
    : [];
  const canPlayCounterNope = Boolean(counterNopeCard && counterNopeDiscardPool.length > 0);
  const noDefuseNopeCard = !hasDefuseInHand
    ? game.hand.find((c) => c.type === 'noDefuseNope')
    : undefined;
  const lowHandNopeCard = isLowHand
    ? game.hand.find((c) => c.type === 'lowHandNope')
    : undefined;
  const reflectCard = game.hand.find((c) => c.type === 'reflect');
  const instantDrawCard = game.hand.find((c) => c.type === 'instantDraw');
  const lootCorpseCard = game.hand.find((c) => c.type === 'lootCorpse');
  const counterStealCard = game.hand.find((c) => c.type === 'counterSteal');
  const clairvoyanceCard = game.hand.find((c) => c.type === 'clairvoyance');
  const canUseOutOfTurn = Boolean(myPlayer?.alive || game.zombieEnabled);
  const currentNopeTier = game.phase.kind === 'nope' ? (game.phase.nopeTier ?? 0) : 0;
  const primaryNopeCard =
    game.phase.kind === 'nope'
      ? ((currentNopeTier < 2 ? nopeCard ?? divinePowerCard : undefined) ??
        (currentNopeTier < 2 && canPlayCounterNope ? counterNopeCard : undefined) ??
        (currentNopeTier < 2 ? noDefuseNopeCard : undefined) ??
        lowHandNopeCard ??
        (currentNopeTier < 3 && game.phase.action.targetId === game.myId ? reflectCard : undefined))
      : game.phase.kind === 'defuse'
        ? lowHandNopeCard
        : undefined;
  const activeEnvType: EnvironmentType | null =
    previewEnv ??
    (isEnvironmentType(game.activeEnvironment?.card.type)
      ? game.activeEnvironment.card.type
      : null);
  const selectedSingleType = selectedCards.length === 1 ? selectedCards[0].type : null;
  const needsTradeCard = selectedSingleType === 'greedyTrade';
  const needsTaxCard =
    envDiscardTaxActive &&
    selectedCards.length > 0 &&
    !selectedCards.every((c) => TAX_EXEMPT_CARD_TYPES.has(c.type));
  const otherHandCards = game.hand.filter((c) => !selectedIds.includes(c.id));
  const effectiveTradeCardId =
    tradeCardId !== null && otherHandCards.some((c) => c.id === tradeCardId)
      ? tradeCardId
      : (otherHandCards[0]?.id ?? null);
  const effectiveTaxCardId =
    taxDiscardCardId !== null &&
    otherHandCards.some((c) => c.id === taxDiscardCardId && c.id !== effectiveTradeCardId)
      ? taxDiscardCardId
      : (otherHandCards.find((c) => !needsTradeCard || c.id !== effectiveTradeCardId)?.id ?? null);
  const effectiveLuckyTargetId = aliveOpponents.some((o) => o.id === luckyTargetId)
    ? luckyTargetId
    : (aliveOpponents[0]?.id ?? '');
  const showActionTimer =
    game.phase.kind !== 'nope' &&
    game.phase.kind !== 'over' &&
    actionDeadline !== null &&
    (room.settings.cardThinkSeconds ?? 0) > 0;
  const isMyActionTimer = actionActorId === game.myId;

  const singlePickOrBlindRef = useRef(false);
  singlePickOrBlindRef.current = isSinglePickPhase || Boolean(game.myBlind);

  const handleCardClick = useCallback((cardId: number) => {
    if (singlePickOrBlindRef.current) {
      setSelectedIds((prev) => (prev[0] === cardId ? [] : [cardId]));
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
  }, []);

  const handleZoomCard = useCallback((c: Card) => {
    setZoomedCard(c);
  }, []);

  const handleDraw = useCallback(() => {
    onAction({ type: 'draw' });
  }, [onAction]);

  const handleOpenDiscard = useCallback(() => {
    setShowDiscardModal(true);
  }, []);

  const handleArenaBackgroundClick = useCallback(() => {
    setSelectedIds((prev) => (prev.length > 0 ? [] : prev));
  }, []);

  function submitPlay() {
    if (!selectionInfo.valid) return;
    setHasPlayedCardInMatch(true);
    if (selectedSingleType === 'instantDraw' && selectedCards.length === 1) {
      onAction({ type: 'instantDraw', cardId: selectedCards[0].id });
      setSelectedIds([]);
      return;
    }
    if (selectionInfo.targetMode !== 'none' && !effectiveTargetId) return;
    if (selectionInfo.targetMode === 'twoAlive' && !effectiveTargetId2) return;
    if (needsTradeCard && effectiveTradeCardId === null) return;
    if (needsTaxCard && effectiveTaxCardId === null) return;
    onAction({
      type: 'play',
      cardIds: selectedIds,
      ...(selectionInfo.targetMode !== 'none' ? { targetId: effectiveTargetId } : {}),
      ...(selectionInfo.targetMode === 'twoAlive' ? { targetId2: effectiveTargetId2 } : {}),
      ...(selectionInfo.needsNamed ? { namedType: effectiveNamedType } : {}),
      ...(selectionInfo.kind === 'divinePower' ? { divineMode } : {}),
      ...(selectionInfo.kind === 'noDefuseAttack' ? { drawCount: noDefuseDrawCount } : {}),
      ...(selectionInfo.kind === 'gambleMagicDice' ? { gambleBet } : {}),
      ...(needsTradeCard && effectiveTradeCardId !== null ? { tradeCardId: effectiveTradeCardId } : {}),
      ...(needsTaxCard && effectiveTaxCardId !== null ? { taxDiscardCardId: effectiveTaxCardId } : {}),
    });
  }

  function triggerCounterNope() {
    if (!counterNopeCard || counterNopeDiscardPool.length === 0) return;
    if (counterNopeDiscardPool.length === 1) {
      setPickingCounterNopeDiscard(false);
      onAction({
        type: 'nope',
        cardId: counterNopeCard.id,
        discardCardId: counterNopeDiscardPool[0].id,
      });
      return;
    }
    setPickingCounterNopeDiscard((open) => !open);
  }

  shortcutStateRef.current = {
    handleNopeHotkey: () => {
      if (
        (game.phase.kind === 'nope' || game.phase.kind === 'defuse') &&
        canUseOutOfTurn &&
        !game.myBlind &&
        primaryNopeCard
      ) {
        if (primaryNopeCard.type === 'counterNope') {
          triggerCounterNope();
        } else {
          onAction({ type: 'nope', cardId: primaryNopeCard.id });
        }
      }
    },
    handlePassNopeHotkey: (e) => {
      if (
        game.phase.kind === 'nope' &&
        canUseOutOfTurn &&
        !hasCenterDialog &&
        !(room.nopePassedIds ?? []).includes(game.myId)
      ) {
        e.preventDefault();
        onAction({ type: 'passNope' });
      }
    },
    handleEnterHotkey: () => {
      if (isMyTurn && game.phase.kind === 'play' && !hasCenterDialog && selectionInfo.valid) {
        submitPlay();
      }
    },
    handleDrawHotkey: () => {
      if (canDraw && selectedIds.length === 0 && !hasCenterDialog) {
        onAction({ type: 'draw' });
      }
    },
  };

  function confirmLeaveGame() {
    if (
      game.phase.kind !== 'over' &&
      !window.confirm('Ván đấu vẫn đang diễn ra. Rời phòng bây giờ?')
    ) {
      return;
    }
    onLeave();
  }

  function handleCardDragStart(e: DragEvent<HTMLDivElement>, cardId: number) {
    if (!canDragPlay) {
      e.preventDefault();
      return;
    }
    setDraggingCardId(cardId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(cardId));
  }

  function handleCardDragEnd() {
    setDraggingCardId(null);
    setIsDragOverDiscard(false);
  }

  const dragDropStateRef = useRef({
    canDragPlay,
    isDragOverDiscard,
    draggingCardId,
    myBlind: Boolean(game.myBlind),
    selectedIds,
    hand: game.hand,
    topDiscard,
    playConditionCtx,
    envDiscardTaxActive,
  });
  dragDropStateRef.current = {
    canDragPlay,
    isDragOverDiscard,
    draggingCardId,
    myBlind: Boolean(game.myBlind),
    selectedIds,
    hand: game.hand,
    topDiscard,
    playConditionCtx,
    envDiscardTaxActive,
  };

  const handleDiscardDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    const s = dragDropStateRef.current;
    if (!s.canDragPlay) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!s.isDragOverDiscard) setIsDragOverDiscard(true);
  }, []);

  const handleDiscardDragLeave = useCallback(() => {
    setIsDragOverDiscard(false);
  }, []);

  const handleDiscardDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverDiscard(false);
    const s = dragDropStateRef.current;
    if (!s.canDragPlay) return;
    const rawId = e.dataTransfer.getData('text/plain');
    const droppedId = s.draggingCardId ?? (rawId ? Number(rawId) : NaN);
    setDraggingCardId(null);
    if (!Number.isFinite(droppedId)) return;

    if (s.myBlind) {
      onAction({ type: 'play', cardIds: [droppedId] });
      return;
    }

    const idsToPlay =
      s.selectedIds.includes(droppedId) && s.selectedIds.length > 1
        ? s.selectedIds
        : [droppedId];
    const cardsToPlay = s.hand.filter((c) => idsToPlay.includes(c.id));
    if (cardsToPlay.length === 0) return;

    const analysis = analyzeSelection(cardsToPlay, s.topDiscard, s.playConditionCtx);
    const singleDroppedType = cardsToPlay.length === 1 ? cardsToPlay[0].type : null;
    const needsExtraOptions =
      singleDroppedType === 'divinePower' ||
      singleDroppedType === 'noDefuseAttack' ||
      singleDroppedType === 'greedyTrade' ||
      singleDroppedType === 'gambleMagicDice' ||
      (s.envDiscardTaxActive && !cardsToPlay.every((c) => TAX_EXEMPT_CARD_TYPES.has(c.type)));
    if (
      analysis.valid &&
      analysis.targetMode === 'none' &&
      !analysis.needsNamed &&
      !needsExtraOptions
    ) {
      onAction({ type: 'play', cardIds: idsToPlay });
    } else {
      setSelectedIds(idsToPlay);
    }
  }, [onAction]);

  function moveFutureItem(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= futureOrder.length) return;
    setFutureOrder((prev) => {
      const copy = [...prev];
      [copy[index], copy[nextIdx]] = [copy[nextIdx], copy[index]];
      return copy;
    });
  }

  function getHandCardSlotStyle(idx: number, total: number, isHovered: boolean): CSSProperties {
    const isNarrow = handDockWidth < 640 || viewportHeight <= 500 || isCoarsePointer;
    if (isNarrow) {
      return {
        marginLeft: idx === 0 ? 0 : -10,
        zIndex: selectedIds.includes(displayedHand[idx]?.id ?? -1) ? 80 + idx : 10 + idx,
        '--fan-angle': '0deg',
        '--fan-y': '0px',
        '--push-x': '0px',
      } as CSSProperties;
    }
    const cardW = 134;
    const maxAngle = Math.min(12, Math.max(0, (total - 1) * 2.1));
    const maxDrop = Math.min(20, Math.max(0, (total - 1) * 2.4));
    const availSpan = Math.max(250, Math.min(handDockWidth - 90, 940));
    const step =
      total <= 1
        ? cardW
        : Math.max(30, Math.min(cardW + 8, (availSpan - cardW) / (total - 1)));
    const overlapMargin = idx === 0 ? 0 : Math.round(step - cardW);
    const t = total <= 1 ? 0 : (idx / (total - 1)) * 2 - 1;
    const angle = t * maxAngle;
    const arcY = t * t * maxDrop;

    let pushX = 0;
    if (hoveredIdx !== null && hoveredIdx !== idx) {
      const dist = idx - hoveredIdx;
      if (dist === -1) pushX = -34;
      else if (dist === -2) pushX = -14;
      else if (dist === 1) pushX = 34;
      else if (dist === 2) pushX = 14;
    }

    const zIndex = isHovered
      ? 120
      : selectedIds.length > 0
        ? 20 + idx
        : 10 + idx;

    return {
      marginLeft: overlapMargin,
      zIndex,
      '--fan-angle': `${angle.toFixed(2)}deg`,
      '--fan-y': `${arcY.toFixed(1)}px`,
      '--push-x': `${pushX}px`,
    } as CSSProperties;
  }

  const showFloatingPlayDock =
    isFavorVictim ||
    isGarbagePending ||
    isPotluckCurrent ||
    isFeedDeadPending ||
    (game.myBlind && isMyTurn && game.phase.kind === 'play' && selectedIds.length === 1) ||
    (!game.myBlind &&
      isMyTurn &&
      game.phase.kind === 'play' &&
      selectedCards.length > 0);

  const handItemsCount = game.myBlind
    ? (game.blindHandIds?.length ?? 0)
    : displayedHand.length;
  const visibleDeckLayers = Math.min(4, Math.max(1, Math.ceil(game.deckCount / 14)));
  const currentTurnPlayer = game.players[game.turnIndex];
  const canSelectSeatTarget =
    !game.myBlind &&
    isMyTurn &&
    game.phase.kind === 'play' &&
    selectionInfo.valid &&
    selectionInfo.targetMode !== 'none';
  const defuseTopWarning =
    game.phase.kind === 'defuse' && defusePos === 0 && game.turnsRemaining > 1
      ? `⚠️ Bạn vẫn còn ${game.turnsRemaining} lượt — đặt ở #1 sẽ khiến chính bạn rút lại bom ngay lượt sau!`
      : null;

  // The 3D camera supplies impact shake while the fixed canvas tracks the table.
  const shakeClass = fullscreenVfx?.mode === 'impact' && vfxIntensity === 'explosive'
    ? ''
    : shakeMode === 'hard' ? 'shake-hard' : shakeMode === 'normal' ? 'shake' : '';

  return (
    <div className={`game-layout ${shakeClass}`}>
      <div className="game-main-col">
        <header className="table-topbar">
          <div className="topbar-cluster">
            <div className="brand-wrap">
              <span className="topbar-title">Mèo Nổ · Võ Lâm</span>
              <span
                className={`conn-dot ${connected ? 'ok' : 'bad'}`}
                title={connected ? 'Đã kết nối server' : 'Mất kết nối server'}
                aria-label={connected ? 'Đã kết nối server' : 'Mất kết nối server'}
              />
              {!connected && (
                <span className="badge badge-off" style={{ marginLeft: 0 }}>
                  Mất mạng
                </span>
              )}
            </div>
            <span className="room-pill topbar-mobile-secondary">
              Phòng <strong>{room.code}</strong>
            </span>
            {game.phase.kind !== 'over' && (
              <>
                <span className={`turn-pill ${isMyTurn ? 'mine' : ''}`} aria-live="polite">
                  {isMyTurn
                    ? `Đến lượt bạn (×${game.turnsRemaining})`
                    : `Lượt: ${currentTurnPlayer?.name ?? ''} (×${game.turnsRemaining})`}
                </span>
                {showActionTimer && (
                  <ActionTimerBadge
                    deadline={actionDeadline}
                    isMine={isMyActionTimer}
                    thinkSeconds={room.settings.cardThinkSeconds ?? 0}
                  />
                )}
                <span
                  className="direction-pill topbar-mobile-secondary"
                  title={
                    game.direction === 1
                      ? 'Chiều đánh: Xuôi chiều'
                      : 'Chiều đánh: Ngược chiều'
                  }
                >
                  {game.direction === 1 ? '↻ Xuôi' : '↺ Ngược'}
                </span>
              </>
            )}
          </div>

          <div className="topbar-cluster">
            <div ref={emoteWrapRef} className="theme-picker-wrap topbar-mobile-secondary">
              <button
                type="button"
                className={`btn btn-sm ${showEmoteMenu ? 'btn-primary' : ''}`}
                aria-label="Mở bảng biểu cảm"
                aria-expanded={showEmoteMenu}
                aria-haspopup="menu"
                title="Thả biểu cảm nhanh"
                onClick={() => {
                  setShowEmoteMenu((open) => !open);
                  setShowSettingsMenu(false);
                }}
              >
                😼
              </button>
              {showEmoteMenu && (
                <div className="topbar-popover emote-popover" role="menu" aria-label="Biểu cảm nhanh">
                  {EMOTES.map((emote) => (
                    <button
                      key={emote}
                      type="button"
                      role="menuitem"
                      className="emote-btn"
                      aria-label={`Gửi biểu cảm ${emote}`}
                      title={`Gửi ${emote}`}
                      onClick={() => {
                        onEmote(emote);
                        setShowEmoteMenu(false);
                      }}
                    >
                      {emote}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              className="view-mode-switch view-mode-switch--compact"
              role="group"
              aria-label="Chế độ hiển thị bàn"
            >
              <button
                type="button"
                className={`view-mode-btn ${viewMode === '2d' ? 'active' : ''}`}
                onClick={() => onViewModeChange('2d')}
                title="Chuyển sang bàn 2D cổ điển"
              >
                2D
              </button>
              <button
                type="button"
                className={`view-mode-btn ${viewMode === '3d' ? 'active' : ''}`}
                onClick={() => onViewModeChange('3d')}
                title="Chuyển sang Võ Đài 3D trực tiếp"
              >
                ⚔️ 3D
              </button>
            </div>

            <button
              type="button"
              className={`btn btn-sm topbar-vfx-btn ${vfxIntensity === 'explosive' ? 'btn-primary' : ''}`}
              onClick={() => {
                const nextMode: VfxIntensityMode =
                  vfxIntensity === 'explosive'
                    ? 'compact'
                    : vfxIntensity === 'compact'
                      ? 'off'
                      : 'explosive';
                setVfxIntensity(nextMode);
                saveVfxIntensity(nextMode);
                if (nextMode === 'off') setFullscreenVfx(null);
              }}
              title="Chế độ hiệu ứng lá bài: Bùng nổ / Gọn nhẹ / Tắt"
              aria-label="Đổi chế độ hiệu ứng lá bài"
            >
              {vfxIntensity === 'explosive'
                ? '🔥 VFX'
                : vfxIntensity === 'compact'
                  ? '⚡ Gọn'
                  : '✨ Tắt VFX'}
            </button>

            <button
              type="button"
              className="btn btn-sm topbar-mobile-secondary"
              onClick={onToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
              title={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <button
              type="button"
              className="btn btn-sm topbar-mobile-secondary"
              onClick={onOpenLibrary}
              aria-label={`Thư viện bài (${CARD_CATALOG.length} lá)`}
              title={`Thư viện bài (${CARD_CATALOG.length} lá)`}
            >
              📚
            </button>

            <button
              type="button"
              className="btn btn-sm topbar-mobile-secondary"
              onClick={onOpenRules}
              aria-label="Luật chơi Võ Lâm"
              title="Luật chơi Võ Lâm"
            >
              📖
            </button>

            <div ref={settingsWrapRef} className="theme-picker-wrap">
              <button
                type="button"
                className={`btn btn-sm ${showSettingsMenu ? 'btn-primary' : ''}`}
                aria-label="Mở menu bàn chơi và cài đặt"
                aria-expanded={showSettingsMenu}
                aria-haspopup="menu"
                title="Nền bàn, Thư viện, Luật chơi, Demo 3D & Rời phòng"
                onClick={() => {
                  setShowSettingsMenu((open) => !open);
                  setShowEmoteMenu(false);
                }}
              >
                ⚙️
              </button>
              {showSettingsMenu && (
                <div className="topbar-popover settings-popover" role="menu" aria-label="Tùy chọn bàn chơi">
                  <div className="popover-mobile-only">
                    <div className="popover-mobile-room-row">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setShowSettingsMenu(false);
                          onOpenLibrary();
                        }}
                      >
                        📚 Thư viện
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setShowSettingsMenu(false);
                          onOpenRules();
                        }}
                      >
                        📖 Luật chơi
                      </button>
                    </div>
                    <div className="popover-mobile-room-row">
                      <span className="room-pill">
                        Phòng <strong>{room.code}</strong>
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(room.code).catch(() => {});
                          setCopiedRoomCode(true);
                          window.setTimeout(() => setCopiedRoomCode(false), 1500);
                        }}
                        title="Sao chép mã phòng"
                      >
                        {copiedRoomCode ? '✓ Đã chép' : '📋 Copy mã'}
                      </button>
                    </div>
                    <div className="popover-mobile-room-row">
                      <span className="direction-pill">
                        {game.direction === 1 ? '↻ Xuôi chiều' : '↺ Ngược chiều'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={onToggleMute}
                        aria-label={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
                      >
                        {muted ? '🔇 Bật tiếng' : '🔊 Tắt tiếng'}
                      </button>
                    </div>
                    <div className="popover-section-label">😼 Biểu cảm nhanh</div>
                    <div className="popover-emote-row" role="group" aria-label="Biểu cảm nhanh">
                      {EMOTES.map((emote) => (
                        <button
                          key={emote}
                          type="button"
                          className="emote-btn"
                          aria-label={`Gửi biểu cảm ${emote}`}
                          onClick={() => {
                            onEmote(emote);
                            setShowSettingsMenu(false);
                          }}
                        >
                          {emote}
                        </button>
                      ))}
                    </div>
                    <div className="popover-divider" />
                  </div>
                  {bgmStatus && (
                    <>
                      <div className="popover-section-label">🎵 Nhạc nền</div>
                      <div className="bgm-popover-box">
                        <div className="bgm-now-playing">
                          {bgmStatus.muted || bgmStatus.volume <= 0
                            ? '🔇 Đang tắt tiếng'
                            : bgmStatus.enabled && bgmStatus.track
                              ? `♪ ${bgmStatus.track.title}`
                              : 'Nhạc nền đang tắt'}
                        </div>
                        {onBgmStyleChange && (
                          <div className="view-mode-switch" role="group" aria-label="Thể loại nhạc nền">
                            <button
                              type="button"
                              className={`view-mode-btn ${bgmStatus.style === 'wuxia' ? 'active' : ''}`}
                              onClick={() => onBgmStyleChange('wuxia')}
                            >
                              🏯 Võ Lâm
                            </button>
                            <button
                              type="button"
                              className={`view-mode-btn ${bgmStatus.style === 'jazz' ? 'active' : ''}`}
                              onClick={() => onBgmStyleChange('jazz')}
                            >
                              🎷 Jazz
                            </button>
                          </div>
                        )}
                        <div className="row-wrap" style={{ gap: 6 }}>
                          {onToggleBgm && (
                            <button
                              type="button"
                              className={`btn btn-sm ${bgmStatus.enabled && !bgmStatus.muted && bgmStatus.volume > 0 ? 'btn-primary' : ''}`}
                              disabled={bgmStatus.muted}
                              onClick={onToggleBgm}
                            >
                              {bgmStatus.enabled ? 'Tắt nhạc' : 'Bật nhạc'}
                            </button>
                          )}
                          {onNextBgmTrack &&
                            bgmStatus.enabled &&
                            !bgmStatus.muted &&
                            bgmStatus.volume > 0 &&
                            (bgmStatus.style === 'jazz' ||
                              bgmStatus.mode === 'lobby' ||
                              bgmStatus.mode === 'battle') && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={onNextBgmTrack}
                              >
                                ⏭️ Đổi bài
                              </button>
                            )}
                          {onPreviewBgm && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={onPreviewBgm}
                            >
                              🎵 Nghe thử nhạc
                            </button>
                          )}
                          {onPreviewSfx && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={onPreviewSfx}
                            >
                              🔔 Nghe thử hiệu ứng
                            </button>
                          )}
                        </div>
                        {onBgmVolumeChange && (
                          <label className="bgm-vol-row">
                            <span>
                              {bgmStatus.muted || bgmStatus.volume <= 0
                                ? '🔇 Đang tắt tiếng'
                                : `Âm lượng (${Math.round(bgmStatus.volume * 100)}%)`}
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={Math.round(bgmStatus.volume * 100)}
                              onChange={(e) => onBgmVolumeChange(Number(e.target.value) / 100)}
                            />
                          </label>
                        )}
                      </div>
                      <div className="popover-divider" />
                    </>
                  )}
                  <div className="popover-section-label">🎨 Nền bàn chơi</div>
                  <div className="theme-group-label">✨ Thế giới 3D</div>
                  <div className="popover-themes-list">
                    {TABLE_THEMES.filter((t) => t.category === 'scenic3d').map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={tableTheme === theme.id}
                        className={`theme-swatch-btn ${tableTheme === theme.id ? 'selected' : ''}`}
                        onClick={() => {
                          onTableThemeChange(theme.id);
                          setShowSettingsMenu(false);
                        }}
                      >
                        <span className="theme-dot" style={{ background: theme.swatch }} />
                        <span>{theme.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="theme-group-label" style={{ marginTop: 6 }}>🎴 Bàn cổ điển</div>
                  <div className="popover-themes-list">
                    {TABLE_THEMES.filter((t) => t.category === 'classic').map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={tableTheme === theme.id}
                        className={`theme-swatch-btn ${tableTheme === theme.id ? 'selected' : ''}`}
                        onClick={() => {
                          onTableThemeChange(theme.id);
                          setShowSettingsMenu(false);
                        }}
                      >
                        <span className="theme-dot" style={{ background: theme.swatch }} />
                        <span>{theme.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="popover-divider" />
                  <div className="popover-section-label">🏷️ Tên lá bài</div>
                  <div className="cutscene-mode-row" style={{ gridTemplateColumns: '1fr 1fr' }} role="group" aria-label="Tên lá bài">
                    <button
                      type="button"
                      className={`btn btn-sm ${cardNameStyle === 'wuxia' ? 'btn-primary' : ''}`}
                      aria-pressed={cardNameStyle === 'wuxia'}
                      onClick={() => setCardNameStyle('wuxia')}
                    >
                      🏯 Tên Võ Lâm
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${cardNameStyle === 'classic' ? 'btn-primary' : ''}`}
                      aria-pressed={cardNameStyle === 'classic'}
                      onClick={() => setCardNameStyle('classic')}
                    >
                      🐱 Tên Cổ điển
                    </button>
                  </div>
                  {room.players.some((p) => p.isBot) && (
                    <>
                      <div className="popover-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        className={`btn btn-sm popover-menu-item ${guidedBotEnabled ? 'btn-primary' : ''}`}
                        onClick={() => setGuidedBotEnabled((v) => !v)}
                      >
                        {guidedBotEnabled ? '🤖 Bot hướng dẫn: Bật' : '🤖 Bot hướng dẫn: Tắt'}
                      </button>
                    </>
                  )}
                  <div className="popover-divider" />
                  <div className="popover-section-label">✨ Chất lượng 3D</div>
                  <div
                    className="cutscene-mode-row"
                    style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}
                    role="group"
                    aria-label="Chất lượng đồ họa 3D"
                  >
                    {QUALITY_3D_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`btn btn-sm ${quality3d === opt.id ? 'btn-primary' : ''}`}
                        aria-pressed={quality3d === opt.id}
                        title={opt.label}
                        onClick={() => {
                          setQuality3d(opt.id);
                          saveQuality3D(opt.id);
                        }}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                  <div className="popover-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-sm popover-menu-item"
                    onClick={() => {
                      setShowSettingsMenu(false);
                      onOpenLibrary();
                    }}
                  >
                    📚 Thư viện bài ({CARD_CATALOG.length} lá)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-sm popover-menu-item"
                    onClick={() => {
                      setShowSettingsMenu(false);
                      onOpenRules();
                    }}
                  >
                    📖 Luật chơi Võ Lâm
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-sm popover-menu-item"
                    onClick={() => {
                      setShowSettingsMenu(false);
                      onOpenStage3D();
                    }}
                  >
                    🎬 Demo 3D Pixar
                  </button>
                  <div className="popover-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-sm btn-danger popover-menu-item"
                    onClick={() => {
                      setShowSettingsMenu(false);
                      confirmLeaveGame();
                    }}
                  >
                    🚪 Rời phòng
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className={`btn btn-sm ${sidebarOpen ? 'btn-primary' : ''}`}
              aria-label={sidebarOpen ? 'Ẩn thanh Nhật ký và Chat' : 'Hiện thanh Nhật ký và Chat'}
              onClick={() => setSidebarOpen((open) => !open)}
              title={sidebarOpen ? 'Ẩn thanh Nhật ký & Chat' : 'Hiện thanh Nhật ký & Chat'}
            >
              💬 <span className="topbar-chat-label">{sidebarOpen ? 'Ẩn' : 'Chat'}</span>
              {!sidebarOpen && unreadChat > 0 && (
                <span className="sidebar-unread-pill">{unreadChat}</span>
              )}
            </button>
          </div>
        </header>

        <div
          ref={vfxPlayfieldRef}
          className={`playmat-arena ${viewMode === '3d' ? 'playmat-arena--3d' : ''} ${
            activeEnvType ? 'playmat-arena--has-env' : ''
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget && selectedIds.length > 0) {
              setSelectedIds([]);
            }
          }}
        >
          {viewMode === '2d' && (
            <EnvironmentBackdrop
              environmentType={activeEnvType}
              renderImage
            />
          )}
          <div className="table-players-bar" aria-label="Danh sách người chơi">
            {game.players.map((p, idx) => {
              const lobbyInfo = room.players.find((lp) => lp.id === p.id);
              const active = idx === game.turnIndex && game.phase.kind !== 'over';
              const isMe = p.id === game.myId;
              const isStolenFrom = stealFx?.fromId === p.id;
              const isStolenTo = stealFx?.toId === p.id;
              const isExplodingSeat = explosionFx?.victimId === p.id;
              const seatFx = getSeatFxInfo(effectFx, p.id);
              const playerEmotes = emotes.filter((e) => e.playerId === p.id);
              const latestEmote = playerEmotes[playerEmotes.length - 1];
              const canKickOffline =
                isHost && lobbyInfo && !lobbyInfo.connected && p.alive && !isMe;
              const isTargetCandidate =
                canSelectSeatTarget && targetPool.some((o) => o.id === p.id);
              const isTargeted = isTargetCandidate && effectiveTargetId === p.id;

              return (
                <div
                  key={p.id}
                  data-seat-id={p.id}
                  role={isTargetCandidate ? 'button' : undefined}
                  tabIndex={isTargetCandidate ? 0 : undefined}
                  aria-pressed={isTargetCandidate ? isTargeted : undefined}
                  aria-label={
                    isTargetCandidate
                      ? `Chọn mục tiêu ${p.name} (${p.handCount} lá)`
                      : undefined
                  }
                  onClick={(e) => {
                    if (
                      isTargetCandidate &&
                      !(e.target instanceof HTMLElement && e.target.closest('button'))
                    ) {
                      setTargetId(p.id);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (isTargetCandidate && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setTargetId(p.id);
                    }
                  }}
                  className={[
                    'seat-chip',
                    active ? 'active-turn' : '',
                    !p.alive ? 'dead' : '',
                    isMe ? 'is-me' : '',
                    isTargetCandidate ? 'is-targetable' : '',
                    isTargeted ? 'is-targeted' : '',
                    isStolenFrom ? 'stolen-from' : '',
                    isStolenTo ? 'stolen-to' : '',
                    isExplodingSeat ? 'exploding-seat' : '',
                    seatFx?.className ?? '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {latestEmote && (
                    <span key={latestEmote.id} className="emote-float">
                      {latestEmote.emote}
                    </span>
                  )}
                  {seatFx && effectFx && (
                    <span
                      key={`fx-${effectFx.id}-${p.id}`}
                      className="seat-fx-badge"
                      aria-hidden="true"
                    >
                      {seatFx.icon}
                    </span>
                  )}

                  <div className="seat-chip-main">
                    <Avatar
                      avatar={lobbyInfo?.avatar ?? DEFAULT_AVATAR}
                      name={p.name}
                      size="sm"
                    />
                    <div className="seat-chip-info">
                      <div className="seat-name-row">
                        <span className="seat-name">
                          {p.name}
                          {isMe ? ' (Bạn)' : ''}
                        </span>
                        <span className="seat-cards-count">
                          {p.alive ? `${p.handCount} lá` : `💀 ${p.handCount}`}
                        </span>
                      </div>

                      <div className="seat-badges-row">
                        {active && (
                          <span className="badge badge-turn" title="Người đang giữ lượt đánh">
                            Đang lượt ×{game.turnsRemaining}
                          </span>
                        )}
                        {!p.alive && (
                          <span
                            className="badge badge-off"
                            title={
                              game.zombieEnabled
                                ? 'Đã nổ thành Xác sống (vẫn đánh được Không! & Tuệ Nhãn)'
                                : 'Đã nổ và bị loại'
                            }
                          >
                            {game.zombieEnabled ? 'Xác sống 💀' : 'Đã nổ'}
                          </span>
                        )}
                        {p.blind && p.alive && (
                          <span
                            className="badge badge-off"
                            title={`${CARD_NAMES.curseCatButt}: đang bị mù bài cho tới khi rút bài`}
                          >
                            🙈 Mù
                          </span>
                        )}
                        {p.towerCount > 0 && p.alive && (
                          <span
                            className="badge badge-host"
                            title={`${cardName('towerOfPower')}: còn ${p.towerCount} lá đỡ đòn`}
                          >
                            👑 {p.towerCount}
                          </span>
                        )}
                        {p.illTakeThatBy && p.alive && (
                          <span
                            className="badge badge-off"
                            title={`${cardName('illTakeThat')}: lá rút tiếp theo sẽ bị cướp`}
                          >
                            🎯 Bị nhắm
                          </span>
                        )}
                        {p.frozen && p.alive && (
                          <span
                            className="badge badge-off"
                            title="Bị Đóng Băng — không thể đánh lá bài lượt tới"
                          >
                            ❄️ Đóng băng
                          </span>
                        )}
                        {p.supremeOrderTurns && p.supremeOrderTurns > 0 && p.alive && (
                          <span
                            className="badge badge-host"
                            title={`Ấn ${cardName('ritualSupremeOrder')}: miễn tử Mèo Nổ còn ${p.supremeOrderTurns} lượt`}
                          >
                            👑 Chí Tôn ×{p.supremeOrderTurns}
                          </span>
                        )}
                        {p.solarShield && p.alive && (
                          <span
                            className="badge badge-host"
                            title={`${cardName('dawnSolarShield')}: miễn tử Mèo Nổ tới đầu lượt kế`}
                          >
                            ☀️ Khiên
                          </span>
                        )}
                        {(p.pendingBonusTurns ?? 0) > 0 && p.alive && (
                          <span
                            className="badge badge-host"
                            title={`${cardName('duskMoonfall')}: bị dồn +${p.pendingBonusTurns} lượt khi tới lượt`}
                          >
                            ☄️ +{p.pendingBonusTurns} lượt
                          </span>
                        )}
                        {p.undeadShieldFor && p.alive && (
                          <span
                            className="badge badge-off"
                            title={`Khế Ước Tử Sĩ: sẽ nổ chết thay cho ${nameOf(p.undeadShieldFor)}`}
                          >
                            ⚰️ Tử Sĩ ({nameOf(p.undeadShieldFor)})
                          </span>
                        )}
                        {game.soulLink?.playerIds.includes(p.id) && p.alive && (
                          <span
                            className="badge badge-off"
                            title={`Liên Kết Tâm Linh: sinh tử chung mệnh còn ${game.soulLink.roundsRemaining} vòng`}
                          >
                            ⛓️ Trói Hồn ({game.soulLink.roundsRemaining}v)
                          </span>
                        )}
                        {p.exposedHand && p.exposedHand.length > 0 && p.alive && !isMe && (
                          <button
                            type="button"
                            className={`badge badge-exposed-btn ${openExposedSeatIds.includes(p.id) ? 'active' : ''}`}
                            title="Bấm để xem/ẩn các lá bài đang bị lộ trên tay người chơi này"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenExposedSeatIds((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id],
                              );
                            }}
                          >
                            👁️ Lộ {p.exposedHand.length} lá {openExposedSeatIds.includes(p.id) ? '▾' : '▸'}
                          </button>
                        )}
                        {p.exposedHand && p.exposedHand.length > 0 && p.alive && isMe && (
                          <span
                            className="badge badge-off"
                            title="Toàn bộ bài trên tay bạn đang bị lộ với cả bàn"
                          >
                            👁️ Bị lộ bài
                          </span>
                        )}
                        {lobbyInfo?.isBot && (
                          <span className="badge" title="Người chơi máy tự động (Bot AI)">
                            🤖 Bot
                          </span>
                        )}
                        {lobbyInfo && !lobbyInfo.connected && (
                          <span
                            className="badge badge-off"
                            title="Người chơi hiện mất kết nối"
                          >
                            Offline
                          </span>
                        )}
                        {canKickOffline && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => {
                              if (window.confirm(`Loại người chơi offline "${p.name}" khỏi ván?`)) {
                                onKick(p.id);
                              }
                            }}
                          >
                            Loại
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {p.markedCards.length > 0 && p.alive && (
                    <div className="marked-row marked-row--scroll">
                      {p.markedCards.map((mc) => (
                        <button
                          key={mc.id}
                          type="button"
                          className="marked-chip marked-chip-btn"
                          title={isCoarsePointer ? `Bị lộ công khai bởi ${cardName('mark')} — Bấm để xem chi tiết` : undefined}
                          {...chipHoverProps(mc.type)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoomedCard(mc);
                          }}
                        >
                          👁️ {cardName(mc.type)}
                        </button>
                      ))}
                    </div>
                  )}
                  {p.exposedHand &&
                    p.exposedHand.length > 0 &&
                    p.alive &&
                    !isMe &&
                    openExposedSeatIds.includes(p.id) && (
                      <div className="marked-row marked-row--scroll">
                        {p.exposedHand.map((ec) => (
                          <button
                            key={ec.id}
                            type="button"
                            className="marked-chip marked-chip-btn"
                            title={isCoarsePointer ? 'Bấm để phóng to xem hiệu ứng lá bài này' : undefined}
                            {...chipHoverProps(ec.type)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setZoomedCard(ec);
                            }}
                          >
                            {CARD_META[ec.type].icon} {cardName(ec.type)}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            })}
          </div>

          <div
            className={`arena-overlays ${
              showFloatingPlayDock ? 'arena-overlays--condensed' : ''
            }`}
          >
            {(() => {
              const activeTut = getActiveTutorialStep({
                phaseKind: game.phase.kind,
                isMyTurn,
                hasPlayedCardInMatch,
                skippedSteps: skippedTutorialSteps,
                dismissedAll: tutorialDismissed,
                forceGuided: initialGuidedMode,
              });
              if (!activeTut) return null;
              return (
                <div className="tutorial-tip-bar arena-banner" role="status" aria-live="polite">
                  <div className="tutorial-tip-text">
                    <strong>{activeTut.title}</strong>
                    <span>{activeTut.body}</span>
                  </div>
                  <div className="tutorial-tip-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        setSkippedTutorialSteps((prev) => new Set([...prev, activeTut.id]))
                      }
                    >
                      Bỏ qua bước
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setTutorialDismissed(true);
                        saveTutorialDismissed(true);
                      }}
                    >
                      Tắt
                    </button>
                  </div>
                </div>
              );
            })()}
            {guidedBotTip && (
              <div className="guided-bot-tip arena-banner" role="status" aria-live="polite">
                <span>{guidedBotTip}</span>
                <button
                  type="button"
                  className="btn btn-sm sidebar-fold-btn"
                  aria-label="Đóng gợi ý Bot"
                  onClick={() => setGuidedBotTip(null)}
                >
                  ✕
                </button>
              </div>
            )}
            {!sidebarOpen && game.log.length > 0 && (() => {
              const latest = formatLogEntry(game.log[game.log.length - 1], cardNameStyle);
              return (
                <button
                  type="button"
                  className="arena-banner latest-log-ticker"
                  onClick={() => setSidebarOpen(true)}
                  title="Bấm để mở toàn bộ Nhật ký ván đấu"
                >
                  <span>📜 {latest.mainText}</span>
                  {latest.cardDetail && (
                    <span className={`log-card-detail ${latest.isLoss ? 'loss' : 'gain'}`}>
                      🃏 {latest.cardDetail}
                    </span>
                  )}
                </button>
              );
            })()}
            {!sidebarOpen && activeEnvType && (() => {
              const envTheme = getEnvironmentTheme(activeEnvType);
              return (
                <button
                  type="button"
                  className="phase-alert favor arena-banner env-mini-pill"
                  onClick={() => {
                    setSidebarOpen(true);
                    setEnvPanelCollapsed(false);
                  }}
                  title="Bấm để xem chi tiết Trận Pháp & công cụ thử ở cột bên phải"
                  style={
                    envTheme
                      ? ({ '--env-accent': envTheme.accentCss } as CSSProperties)
                      : undefined
                  }
                >
                  <span>
                    🏯 <strong>Trận Pháp:</strong> {cardName(activeEnvType)}
                    {previewEnv ? ' (Xem thử)' : ''}
                  </span>
                  {game.revealedTopCard && !previewEnv && (
                    <span className="badge badge-host">
                      👁️ {cardName(game.revealedTopCard.type)}
                    </span>
                  )}
                </button>
              );
            })()}

            {game.activeEnvironment?.card.type === 'envEndlessDungeon' &&
              game.dungeonRoll &&
              game.phase.kind === 'play' && (
                <div
                  className={`phase-alert arena-banner ${game.dungeonRoll.locked ? 'danger' : 'favor'}`}
                  role="status"
                >
                  <span>
                    ⛓️ <strong>{cardName('envEndlessDungeon')}:</strong>{' '}
                    <strong>{nameOf(game.dungeonRoll.playerId)}</strong> tung xúc xắc{' '}
                    <strong>🎲 {game.dungeonRoll.roll}</strong> —{' '}
                    {game.dungeonRoll.locked
                      ? 'KHÓA BÀI HÀNH ĐỘNG (chỉ được rút bài)!'
                      : 'Được đánh bài bình thường!'}
                  </span>
                </div>
              )}

            {game.bannedCardTypes && game.bannedCardTypes.length > 0 && (
              <div className="phase-alert danger arena-banner" role="status">
                <span>
                  🚫 <strong>Cấm vĩnh viễn:</strong>{' '}
                  {game.bannedCardTypes.map((bt) => cardName(bt)).join(', ')}
                </span>
              </div>
            )}

            {game.phase.kind === 'rpsDuel' && !isMyRpsDuel && (
              <div className="phase-alert favor arena-banner">
                <span>
                  ✊ <strong>{cardName('rpsAllIn')}:</strong>{' '}
                  {game.phase.submittedIds.includes(game.myId)
                    ? `Bạn đã ra chiêu (${game.phase.myChoice === 'rock' ? '✊ Búa' : game.phase.myChoice === 'paper' ? '🖐️ Bao' : '✌️ Kéo'}) — đang chờ đối thủ...`
                    : `${nameOf(game.phase.challengerId)} vs ${nameOf(game.phase.opponentId)} đang chọn Kéo–Búa–Bao...`}
                </span>
              </div>
            )}

            {game.phase.kind === 'ritualEqualize' && !isMyRitualEqualize && (
              <div className="phase-alert danger arena-banner">
                <span>
                  ⚖️ <strong>{cardName('ritualEqualizeCurse')}:</strong> Đang chờ{' '}
                  {game.phase.pendingPlayerIds.map(nameOf).join(', ')} hủy bài về{' '}
                  <strong>{game.phase.targetCount} lá</strong>...
                </span>
              </div>
            )}

            {game.phase.kind === 'ritualTribute' && !isMyRitualTribute && (
              <div className="phase-alert favor arena-banner">
                <span>
                  🏛️ <strong>{nameOf(game.phase.actorId)}</strong> đang soi tay{' '}
                  <strong>{nameOf(game.phase.currentTargetId)}</strong> để triều cống...
                </span>
              </div>
            )}

            {((!isMyTurn &&
              myPlayer?.alive &&
              game.phase.kind === 'play' &&
              !game.myBlind &&
              game.deckCount > 0 &&
              instantDrawCard) ||
              (game.canLootCorpse && !game.myBlind && lootCorpseCard) ||
              (game.canCounterSteal && !game.myBlind && counterStealCard)) && (
              <div className="phase-alert nope arena-banner" role="status">
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 8 }}>
                  {!isMyTurn &&
                    myPlayer?.alive &&
                    game.phase.kind === 'play' &&
                    !game.myBlind &&
                    game.deckCount > 0 &&
                    instantDrawCard && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onAction({ type: 'instantDraw', cardId: instantDrawCard.id })}
                    >
                      ⚡ {cardName('instantDraw')}
                    </button>
                  )}
                  {game.canLootCorpse && !game.myBlind && lootCorpseCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onAction({ type: 'lootCorpse', cardId: lootCorpseCard.id })}
                    >
                      💀 {cardName('lootCorpse')}
                    </button>
                  )}
                  {game.canCounterSteal && !game.myBlind && counterStealCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onAction({ type: 'counterSteal', cardId: counterStealCard.id })}
                    >
                      🥷 {cardName('counterSteal')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {game.bombPeek && (
              <div className="reveal-box arena-banner" role="status" aria-live="polite">
                <strong>
                  👁️ {cardName('clairvoyance')}: Bom vừa được nhét vào vị trí #
                  {game.bombPeek.position + 1} / {game.bombPeek.deckLength + 1} (#1 = Đỉnh)
                </strong>
              </div>
            )}

            {game.bombPositions && (
              <div className="reveal-box arena-banner" role="status" aria-live="polite">
                <strong>
                  ⏳ {cardName('countdown')} — Vị trí bom trong chồng rút ({game.bombPositions.deckLength} lá):{' '}
                  {game.bombPositions.positions.length === 0
                    ? 'Không có bom'
                    : game.bombPositions.positions.map((p) => `#${p + 1}`).join(', ')}
                </strong>
              </div>
            )}

            {game.inspectHand && (
              <div
                className="reveal-box reveal-box--compact arena-banner"
                role="status"
                aria-live="polite"
              >
                <div className="reveal-box-header">
                  <strong>
                    👁️‍🗨️ {cardName('inspectHand')} — {nameOf(game.inspectHand.targetId)} (
                    {game.inspectHand.cards.length} lá)
                  </strong>
                  <button
                    type="button"
                    className="btn btn-sm sidebar-fold-btn"
                    onClick={() => setInspectCollapsed((v) => !v)}
                  >
                    {inspectCollapsed ? '▸ Xem bài' : '▾ Thu gọn'}
                  </button>
                </div>
                {!inspectCollapsed && (
                  <div className="reveal-chips">
                    {game.inspectHand.cards.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="reveal-chip-btn"
                        title={isCoarsePointer ? 'Bấm để phóng to xem hiệu ứng chi tiết' : undefined}
                        {...chipHoverProps(c.type)}
                        onClick={() => setZoomedCard(c)}
                      >
                        <span>{CARD_META[c.type].icon}</span>
                        <span>{cardName(c.type)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}


            {game.phase.kind === 'favor' && (
              <div className="phase-alert favor arena-banner">
                {isFavorVictim ? (
                  <span>
                    <strong>{nameOf(game.phase.actorId)}</strong> dùng{' '}
                    <strong>{cardName('favor')}</strong> (Xin bài)! Chọn 1 lá ở tay bài bên
                    dưới.
                  </span>
                ) : (
                  <span>
                    Đang chờ <strong>{nameOf(game.phase.victimId)}</strong> chọn 1 lá bài
                    đưa cho <strong>{nameOf(game.phase.actorId)}</strong>...
                  </span>
                )}
              </div>
            )}

            {(game.phase.kind === 'defuse' || game.phase.kind === 'placeImploding') &&
              !isPlacingBomb && (
                <div className="phase-alert danger arena-banner">
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span>
                      <strong>{nameOf(game.phase.playerId)}</strong>{' '}
                      {game.phase.kind === 'defuse'
                        ? `vừa gỡ ${cardName('exploding')} và đang chọn vị trí giấu lại...`
                        : `vừa lật ngửa ${cardName('imploding')} và đang chọn vị trí đặt lại...`}
                    </span>
                    <div className="row-wrap">
                      {canUseOutOfTurn && !game.myBlind && clairvoyanceCard && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            onAction({
                              type: 'clairvoyance',
                              cardId: clairvoyanceCard.id,
                            })
                          }
                        >
                          👁️ Dùng {cardName('clairvoyance')}
                        </button>
                      )}
                      {game.phase.kind === 'defuse' &&
                        canUseOutOfTurn &&
                        !game.myBlind &&
                        lowHandNopeCard && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              onAction({
                                type: 'nope',
                                cardId: lowHandNopeCard.id,
                              })
                            }
                          >
                            ⚡ Phá Gỡ Bom ({cardName('lowHandNope')})
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              )}

            {game.phase.kind === 'bury' && !isMyBury && (
              <div className="phase-alert danger arena-banner">
                <span>
                  <strong>{nameOf(game.phase.playerId)}</strong> đang xem và dùng{' '}
                  {cardName('bury')}...
                </span>
              </div>
            )}

            {game.phase.kind === 'digDeeper' && !isMyDigDeeper && (
              <div className="phase-alert favor arena-banner">
                <span>
                  <strong>{nameOf(game.phase.playerId)}</strong> đang dùng{' '}
                  {cardName('digDeeper')}...
                </span>
              </div>
            )}

            {game.phase.kind === 'alterFuture' && !isMyAlterFuture && (
              <div className="phase-alert favor arena-banner">
                <span>
                  <strong>{nameOf(game.phase.playerId)}</strong> đang xem và sắp xếp
                  lại các lá trên cùng...
                </span>
              </div>
            )}

            {game.phase.kind === 'garbage' && (
              <div className="phase-alert favor arena-banner">
                {isGarbagePending ? (
                  <span>
                    <strong>🗡️ {cardName('garbageCollection')}:</strong> Chọn 1 lá ở tay bài
                    bên dưới để trả vào chồng rút.
                  </span>
                ) : (
                  <span>
                    🗡️ {cardName('garbageCollection')} — đang chờ{' '}
                    <strong>
                      {game.phase.pendingPlayerIds.map((id) => nameOf(id)).join(', ')}
                    </strong>{' '}
                    nộp bài vào chồng rút...
                  </span>
                )}
              </div>
            )}

            {game.phase.kind === 'potluck' && (
              <div className="phase-alert favor arena-banner">
                {isPotluckCurrent ? (
                  <span>
                    <strong>🏮 {cardName('potluck')}:</strong> Tới lượt bạn chọn 1 lá đặt
                    lên đỉnh chồng rút!
                  </span>
                ) : (
                  <span>
                    🏮 {cardName('potluck')} — đang chờ{' '}
                    <strong>{nameOf(game.phase.pendingPlayerIds[0])}</strong> đặt 1 lá lên
                    đỉnh chồng rút...
                  </span>
                )}
              </div>
            )}

            {game.phase.kind === 'feedDead' && (
              <div className="phase-alert favor arena-banner">
                {isFeedDeadPending ? (
                  <span>
                    <strong>✨ {cardName('feedTheDead')}:</strong> Chọn 1 lá ở tay bài để đưa
                    cho <strong>{nameOf(game.phase.deadPlayerId)}</strong>.
                  </span>
                ) : (
                  <span>
                    ✨ {cardName('feedTheDead')} — đang chờ{' '}
                    <strong>
                      {game.phase.pendingPlayerIds.map((id) => nameOf(id)).join(', ')}
                    </strong>{' '}
                    đưa bài cho <strong>{nameOf(game.phase.deadPlayerId)}</strong>...
                  </span>
                )}
              </div>
            )}

            {game.reveal && (() => {
              const revKey = game.reveal.cards.map((c) => c.id).join(',');
              if (dismissedRevealKey === revKey) {
                return (
                  <button
                    type="button"
                    className="btn btn-sm intel-restore-pill arena-banner"
                    onClick={() => {
                      setDismissedRevealKey('');
                      setRevealCollapsed(false);
                    }}
                  >
                    🔮 Xem lại {game.reveal.cards.length} lá{' '}
                    {cardName('future').replace(/\s*x\d+$/i, '')}
                  </button>
                );
              }
              return (
                <div className="reveal-box reveal-box--compact arena-banner">
                  <div className="reveal-box-header">
                    <strong>
                      🔮 Thấu Thị — {game.reveal.cards.length} lá trên cùng:
                    </strong>
                    <div className="reveal-box-actions">
                      <button
                        type="button"
                        className="btn btn-sm sidebar-fold-btn"
                        onClick={() => setRevealCollapsed((v) => !v)}
                      >
                        {revealCollapsed ? '▸ Mở' : '▾ Thu gọn'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm sidebar-fold-btn"
                        onClick={() => setDismissedRevealKey(revKey)}
                        title="Ẩn hộp Thấu Thị"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  {!revealCollapsed && (
                    <div className="reveal-cards reveal-cards--scroll">
                      {game.reveal.cards.map((c, i) => (
                        <div key={c.id} className="reveal-item">
                          <span className="reveal-index">#{i + 1}</span>
                          <PlayingCard
                            card={c}
                            compact
                            onDoubleClick={() => setZoomedCard(c)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {game.phase.kind === 'nope' && (() => {
            const nopeTier = game.phase.nopeTier ?? 0;
            const hasPassedNope = (room.nopePassedIds ?? []).includes(game.myId);
            const canReactNope =
              canUseOutOfTurn &&
              !game.myBlind &&
              Boolean(
                ((nopeCard || divinePowerCard) && nopeTier < 2) ||
                  (canPlayCounterNope && nopeTier < 2) ||
                  (noDefuseNopeCard && nopeTier < 2) ||
                  lowHandNopeCard ||
                  (reflectCard && game.phase.action.targetId === game.myId && nopeTier < 3),
              );
            return (
            <div
              className="phase-alert nope arena-banner nope-card-dock"
              role="status"
              aria-live="polite"
            >
              <NopeChainLine
                deadline={nopeDeadline}
                actorName={nameOf(game.phase.action.actorId)}
                actionSummary={cardName(game.phase.action.cards[0].type)}
                nopes={game.phase.nopes}
                canRespond={canReactNope}
              />
              <div className="nope-row">
                <div className="nope-played-wrap">
                  <div className="nope-played-cards">
                    {game.phase.action.cards.map((playedCard) => (
                      <PlayingCard
                        key={playedCard.id}
                        card={playedCard}
                        compact={game.phase.kind === 'nope' && game.phase.action.cards.length > 2}
                        onDoubleClickCard={handleZoomCard}
                      />
                    ))}
                  </div>
                  <div>
                    <strong>{describePending(game.phase.action, nameOf, cardName)}</strong>
                    <div className="nope-sub">
                      {cardName('nope')} (Chặn Chiêu): <strong>{game.phase.nopes}</strong> lần —{' '}
                      {game.phase.nopes % 2 === 0 ? 'Sẽ thực hiện' : 'Đang bị chặn'}
                    </div>
                  </div>
                </div>
                <div className="row-wrap">
                  <NopeCountdownSpan deadline={nopeDeadline} />
                  {canUseOutOfTurn && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={hasPassedNope}
                      title={
                        hasPassedNope
                          ? 'Bạn đã chọn cho qua lượt phản đòn này'
                          : hideShortcutHints
                            ? 'Bỏ qua cơ hội Chặn để giải quyết ngay'
                            : 'Phím tắt: Space — Bỏ qua cơ hội Chặn'
                      }
                      onClick={() => onAction({ type: 'passNope' })}
                    >
                      {hasPassedNope
                        ? '✓ Đã cho qua'
                        : hideShortcutHints
                          ? '⏭️ Cho qua'
                          : '⏭️ Cho qua [Space]'}
                    </button>
                  )}
                  {canUseOutOfTurn && !game.myBlind && nopeTier < 2 && nopeCard && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      title={
                        hideShortcutHints
                          ? 'Tầng 1: Chặn lá thường (chưa bị Tầng 2/3 khóa)'
                          : 'Phím tắt: N — Tầng 1: Chặn lá thường (chưa bị Tầng 2/3 khóa)'
                      }
                      onClick={() => onAction({ type: 'nope', cardId: nopeCard.id })}
                    >
                      {hideShortcutHints ? '🚫 Chặn' : '🚫 Chặn [N]'}
                    </button>
                  )}
                  {canUseOutOfTurn && !game.myBlind && nopeTier < 2 && divinePowerCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      title="Tầng 1: Dùng thay lá Chặn thường"
                      onClick={() => onAction({ type: 'nope', cardId: divinePowerCard.id })}
                    >
                      ✨ {cardName('divinePower')}
                    </button>
                  )}
                  {canUseOutOfTurn && !game.myBlind && nopeTier < 2 && counterNopeCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={!canPlayCounterNope}
                      title={
                        canPlayCounterNope
                          ? 'Tầng 2: Chặn hoặc phản đòn bất cứ lúc nào (bỏ thêm 1 lá không phải Bom)'
                          : 'Cần thêm 1 lá không phải Bom trên tay để kích hoạt'
                      }
                      onClick={triggerCounterNope}
                    >
                      🛡️ {cardName('counterNope')}{pickingCounterNopeDiscard ? ' ▾' : ' (-1 lá)'}
                    </button>
                  )}
                  {canUseOutOfTurn && !game.myBlind && nopeTier < 2 && noDefuseNopeCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      title="Tầng 2: Phản đòn khi trên tay không còn Gỡ Bom"
                      onClick={() => onAction({ type: 'nope', cardId: noDefuseNopeCard.id })}
                    >
                      🔥 {cardName('noDefuseNope')}
                    </button>
                  )}
                  {canUseOutOfTurn && !game.myBlind && lowHandNopeCard && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      title="Tầng 3 (Tối thượng): Phá mọi lá Chặn và không thể bị chặn lại"
                      onClick={() => onAction({ type: 'nope', cardId: lowHandNopeCard.id })}
                    >
                      ⚡ {cardName('lowHandNope')}
                    </button>
                  )}
                  {canUseOutOfTurn &&
                    !game.myBlind &&
                    nopeTier < 3 &&
                    reflectCard &&
                    game.phase.action.targetId === game.myId && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        title="Tầng 2: Phản ngược mục tiêu về lại người đánh"
                        onClick={() => onAction({ type: 'nope', cardId: reflectCard.id })}
                      >
                        🪞 {cardName('reflect')}
                      </button>
                    )}
                </div>
              </div>
              {pickingCounterNopeDiscard &&
                canUseOutOfTurn &&
                !game.myBlind &&
                nopeTier < 2 &&
                counterNopeCard &&
                counterNopeDiscardPool.length > 0 && (
                  <div className="counter-nope-discard-bar">
                    <div className="counter-nope-discard-head">
                      <span>Chọn 1 lá bỏ để kích hoạt {cardName('counterNope')}:</span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setPickingCounterNopeDiscard(false)}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="counter-nope-discard-list">
                      {counterNopeDiscardPool.map((discardCandidate) => (
                        <button
                          key={discardCandidate.id}
                          type="button"
                          className="btn btn-sm counter-nope-discard-chip"
                          onClick={() => {
                            setPickingCounterNopeDiscard(false);
                            onAction({
                              type: 'nope',
                              cardId: counterNopeCard.id,
                              discardCardId: discardCandidate.id,
                            });
                          }}
                        >
                          {CARD_META[discardCandidate.type].icon} {cardName(discardCandidate.type)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              <div className="nope-progress" aria-hidden="true">
                <NopeProgressFill deadline={nopeDeadline} />
              </div>
            </div>
            );
          })()}

          {viewMode === '3d' ? (
            <Suspense fallback={<div className="match3d-loading">Đang tải Võ Đài 3D…</div>}>
              <Match3DStage
                game={game}
                myId={game.myId}
                theme={tableTheme}
                quality3d={quality3d}
                muted={muted}
                canDraw={canDraw}
                canDragPlay={canDragPlay}
                isDragOverDiscard={isDragOverDiscard}
                avatarsById={avatarsById}
                emotes={emotes}
                onDraw={handleDraw}
                onOpenDiscard={handleOpenDiscard}
                onBackgroundClick={handleArenaBackgroundClick}
                onDragOver={handleDiscardDragOver}
                onDragLeave={handleDiscardDragLeave}
                onDrop={handleDiscardDrop}
                previewEnv={previewEnv}
                externalVfxActive={Boolean(
                  fullscreenVfx?.mode === 'impact' && vfxIntensity === 'explosive',
                )}
                onOpenSidebarTools={handleOpenSidebarTools}
                onRegisterSkillPreview={handleRegisterSkillPreview}
              />
            </Suspense>
          ) : (
            <div className="table-piles-stage">
            <div className="pile-station">
              {(() => {
                const faceUpCard = game.topDeckFaceUp ?? game.revealedTopCard;
                const isDangerFaceUp = Boolean(
                  game.topDeckFaceUp ||
                    faceUpCard?.type === 'exploding' ||
                    faceUpCard?.type === 'megaBomb',
                );
                return (
                  <>
                    <div className="deck-hover-anchor">
                      <button
                        type="button"
                        data-pile="draw"
                        className={[
                          'deck-stack-btn',
                          canDraw ? 'can-draw' : '',
                          isLowDeck ? 'deck-low' : '',
                          isDangerFaceUp ? 'deck-danger-top' : '',
                          faceUpCard ? 'deck-open-top' : '',
                          getPileFxClass(effectFx),
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        disabled={!canDraw}
                        onClick={() => onAction({ type: 'draw' })}
                        title={
                          faceUpCard
                            ? `${cardName(faceUpCard.type)} — Click đúp để phóng to`
                            : canDraw
                              ? `Bấm để rút bài (Còn ${game.deckCount} lá)`
                              : `Chồng rút còn ${game.deckCount} lá`
                        }
                      >
                        {game.deckCount === 0 ? (
                          <div className="deck-empty-slot">HẾT BÀI</div>
                        ) : (
                          <>
                            {Array.from({ length: visibleDeckLayers }).map((_, layerIdx) => (
                              <span
                                key={layerIdx}
                                className="deck-layer"
                                aria-hidden="true"
                                style={{
                                  transform: `translate(${-layerIdx * 2}px, ${-layerIdx * 2.5}px)`,
                                }}
                              />
                            ))}

                            {faceUpCard ? (
                              <div
                                className="deck-faceup-wrap"
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setZoomedCard(faceUpCard);
                                }}
                              >
                                <PlayingCard
                                  card={faceUpCard}
                                  compact
                                  onDoubleClick={() => setZoomedCard(faceUpCard)}
                                />
                              </div>
                            ) : (
                              <div className="deck-back-face">
                                <div className="deck-back-inner">
                                  <span className="deck-crest">💣🐱</span>
                                  <span className="deck-back-brand">MÈO NỔ</span>
                                  <span className="deck-count-badge">{game.deckCount}</span>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </button>

                      {faceUpCard && (
                        <CardRulesTooltipBox
                          cardType={faceUpCard.type}
                          className="deck-top-tooltip"
                        />
                      )}
                    </div>

                    <div className="pile-caption">
                      <div className="pile-caption-title">
                        Chồng rút · <strong>{game.deckCount} lá</strong>
                      </div>
                      <div
                        className={`pile-caption-sub ${
                          isDangerFaceUp ? 'danger' : isLowDeck ? 'warn' : ''
                        }`}
                      >
                        {game.topDeckFaceUp
                          ? `⚠️ ${cardName('imploding')} ngửa trên đỉnh!`
                          : game.revealedTopCard
                            ? `🔭 Lá đỉnh${game.revealedTopCard.type === 'imploding' && !game.revealedTopCard.faceUp ? ' (Úp · An toàn lần 1)' : ''}: ${cardName(game.revealedTopCard.type)}`
                            : canDraw
                              ? (game.turnsRemaining > 1
                                  ? `⚡ Bạn còn ${game.turnsRemaining} lượt · Rút để qua 1 lượt`
                                  : 'Rút 1 lá để kết thúc lượt')
                              : isLowDeck
                                ? '⚠️ Sắp hết bài rút'
                                : isMyTurn
                                  ? 'Đang xử lý pha hiện tại'
                                  : 'Chờ lượt rút'}
                      </div>
                      {canDraw && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm pile-caption-draw-btn"
                          onClick={() => onAction({ type: 'draw' })}
                        >
                          🃏 Rút bài{game.turnsRemaining > 1 ? ` (×${game.turnsRemaining})` : ''}
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <div
              className={`table-direction-emblem ${game.direction === 1 ? 'cw' : 'ccw'} ${
                effectFx?.effect === 'reverse' ? 'emblem-fx-reverse' : ''
              }`}
              title={
                game.direction === 1 ? 'Chiều đánh: Xuôi chiều' : 'Chiều đánh: Ngược chiều'
              }
            >
              <span>{game.direction === 1 ? '↻' : '↺'}</span>
            </div>

            <div className="pile-station">
              <div
                data-pile="discard"
                role="button"
                tabIndex={0}
                aria-label={`Xem toàn bộ chồng bỏ (${game.discard.length} lá)`}
                title="Bấm để xem toàn bộ lá bài trong chồng bỏ"
                className={[
                  'discard-slot discard-slot--clickable',
                  canDragPlay ? 'drop-ready' : '',
                  isDragOverDiscard ? 'drop-active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setShowDiscardModal(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setShowDiscardModal(true);
                  }
                }}
                onDragOver={handleDiscardDragOver}
                onDragLeave={handleDiscardDragLeave}
                onDrop={handleDiscardDrop}
              >
                {recentDiscards.length === 0 ? (
                  <div className="discard-empty">
                    <span>CHỒNG BỎ</span>
                    {canDragPlay && <small>Kéo bài vào đây</small>}
                  </div>
                ) : (
                  <div className="discard-stack">
                    {recentDiscards.map((card, i) => (
                      <div
                        key={card.id}
                        className="discard-card-layer"
                        style={{
                          ...discardTransform(card.id),
                          zIndex: i + 1,
                        }}
                      >
                        <PlayingCard
                          card={card}
                          compact
                          onDoubleClick={() => setZoomedCard(card)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pile-caption">
                <div className="pile-caption-title">
                  Chồng bỏ · <strong>{game.discard.length} lá</strong>
                </div>
                <div className="pile-caption-sub" title={topDiscard ? CARD_HINTS[topDiscard.type] : undefined}>
                  {isDragOverDiscard
                    ? 'Thả ra để đánh bài!'
                    : topDiscard
                      ? cardName(topDiscard.type)
                      : canDragPlay
                        ? 'Chọn bài dưới tay hoặc kéo vào đây'
                        : 'Chưa có lá nào'}
                </div>
                <button
                  type="button"
                  className="btn btn-sm pile-caption-discard-btn"
                  onClick={() => setShowDiscardModal(true)}
                >
                  👁️ Xem chồng bỏ ({game.discard.length})
                </button>
              </div>
            </div>
          </div>
          )}
        </div>

        {(() => {
          const activePreviewCard =
            !game.myBlind && selectedIds.length > 0
              ? (game.hand.find((c) => c.id === selectedIds[selectedIds.length - 1]) ??
                selectedCards[selectedCards.length - 1] ??
                null)
              : null;
          if (!showFloatingPlayDock && !activePreviewCard) return null;
          return (
            <div className="arena-bottom-stack">
              {activePreviewCard && (() => {
                const previewDef = CARD_DEFINITIONS[activePreviewCard.type];
                return (
                  <div className="mobile-card-preview" aria-live="polite">
                    <div className="mobile-card-preview-head">
                      <span className="mobile-card-preview-icon">
                        {CARD_META[activePreviewCard.type].icon}
                      </span>
                      <strong>{cardName(activePreviewCard.type)}</strong>
                      <span className="card-role-tag">
                        {CARD_ROLE_LABELS[activePreviewCard.type]}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm mobile-card-preview-btn"
                        onClick={() => setZoomedCard(activePreviewCard)}
                      >
                        🔍 Chi tiết
                      </button>
                      {!showFloatingPlayDock && (
                        <button
                          type="button"
                          className="btn btn-sm mobile-card-preview-close"
                          aria-label="Bỏ chọn lá bài"
                          onClick={() => setSelectedIds([])}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    <div className="mobile-card-preview-desc">
                      {previewDef.tooltipRules[0]}
                    </div>
                    {previewDef.tooltipRules.length > 1 && (
                      <div className="mobile-card-preview-note">
                        ↳ {previewDef.tooltipRules[1]}
                      </div>
                    )}
                    {previewDef.tags.length > 0 && (
                      <div className="card-tooltip-tags">
                        {previewDef.tags.map((tag) => (
                          <span key={tag} className="card-tooltip-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {showFloatingPlayDock && (
              <div className="floating-play-dock">
                {isFavorVictim && game.phase.kind === 'favor' && (
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span>
                      Chọn 1 lá để đưa cho <strong>{nameOf(game.phase.actorId)}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={selectedIds.length !== 1 && !(game.myBlind && (game.blindHandIds?.length ?? 0) > 0)}
                      onClick={() => {
                        const cid = getSelectedOrRandomBlindId();
                        if (cid !== null) onAction({ type: 'giveFavor', cardId: cid });
                      }}
                    >
                      {game.myBlind
                        ? selectedIds.length === 1
                          ? 'Đưa lá mù này'
                          : '🎲 Đưa 1 lá mù ngẫu nhiên'
                        : getConfirmActionLabel({ mode: 'favor' })}
                    </button>
                  </div>
                )}

                {isGarbagePending && (
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span>Chọn 1 lá nộp vào chồng rút</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={selectedIds.length !== 1 && !(game.myBlind && (game.blindHandIds?.length ?? 0) > 0)}
                      onClick={() => {
                        const cid = getSelectedOrRandomBlindId();
                        if (cid !== null) onAction({ type: 'submitGarbage', cardId: cid });
                      }}
                    >
                      {game.myBlind
                        ? selectedIds.length === 1
                          ? 'Nộp lá mù này'
                          : '🎲 Nộp 1 lá mù ngẫu nhiên'
                        : getConfirmActionLabel({ mode: 'garbage' })}
                    </button>
                  </div>
                )}

                {isPotluckCurrent && (
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span>Chọn 1 lá đặt lên đỉnh chồng rút (Tiệc Chung)</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={selectedIds.length !== 1 && !(game.myBlind && (game.blindHandIds?.length ?? 0) > 0)}
                      onClick={() => {
                        const cid = getSelectedOrRandomBlindId();
                        if (cid !== null) onAction({ type: 'submitPotluck', cardId: cid });
                      }}
                    >
                      {game.myBlind
                        ? selectedIds.length === 1
                          ? 'Đặt lá mù này'
                          : '🎲 Đặt 1 lá mù ngẫu nhiên'
                        : getConfirmActionLabel({ mode: 'potluck' })}
                    </button>
                  </div>
                )}

                {isFeedDeadPending && game.phase.kind === 'feedDead' && (
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <span>
                      Chọn 1 lá đưa cho <strong>{nameOf(game.phase.deadPlayerId)}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={selectedIds.length !== 1 && !(game.myBlind && (game.blindHandIds?.length ?? 0) > 0)}
                      onClick={() => {
                        const cid = getSelectedOrRandomBlindId();
                        if (cid !== null) onAction({ type: 'submitFeedDead', cardId: cid });
                      }}
                    >
                      {game.myBlind
                        ? selectedIds.length === 1
                          ? 'Đưa lá mù này'
                          : '🎲 Đưa 1 lá mù ngẫu nhiên'
                        : getConfirmActionLabel({ mode: 'feedDead' })}
                    </button>
                  </div>
                )}

                {game.myBlind &&
                  isMyTurn &&
                  game.phase.kind === 'play' &&
                  selectedIds.length === 1 && (
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <span>Bạn đang bị mù — đánh ngẫu nhiên lá đã chọn?</span>
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            onAction({ type: 'play', cardIds: [selectedIds[0]] })
                          }
                        >
                          Đánh mù lá này
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedIds([])}
                        >
                          Bỏ chọn
                        </button>
                      </div>
                    </div>
                  )}

                {!game.myBlind &&
                  isMyTurn &&
                  game.phase.kind === 'play' &&
                  selectedCards.length > 0 && (
                    <div className="play-dock-body">
                      {selectionInfo.valid ? (
                        <>
                          {selectionInfo.cloneLabel && (
                            <div className="clone-hint">
                              🧬 Nhân Bản sao chép: <strong>{selectionInfo.cloneLabel}</strong>
                            </div>
                          )}
                          <div className="dock-layout-row">
                            <div className="dock-params-grid">
                              {selectionInfo.targetMode !== 'none' && (
                                <label className="row-wrap">
                                  <span className="dock-label">
                                    {selectionInfo.targetMode === 'dead'
                                      ? 'Người đã chết:'
                                      : selectionInfo.targetMode === 'twoAlive'
                                        ? 'Người chơi 1:'
                                        : 'Mục tiêu (hoặc chạm thẻ tên):'}
                                  </span>
                                  <select
                                    className="input dock-select"
                                    value={effectiveTargetId}
                                    onChange={(e) => setTargetId(e.target.value)}
                                  >
                                    {targetPool.length === 0 ? (
                                      <option value="">Không có mục tiêu hợp lệ</option>
                                    ) : (
                                      targetPool.map((o) => (
                                        <option key={o.id} value={o.id}>
                                          {o.name} ({o.handCount} lá)
                                        </option>
                                      ))
                                    )}
                                  </select>
                                </label>
                              )}

                              {selectionInfo.targetMode === 'twoAlive' && (
                                <label className="row-wrap">
                                  <span className="dock-label">Người chơi 2:</span>
                                  <select
                                    className="input dock-select"
                                    value={effectiveTargetId2}
                                    onChange={(e) => setTargetId2(e.target.value)}
                                  >
                                    {targetPool2.length === 0 ? (
                                      <option value="">Cần thêm 1 người khác</option>
                                    ) : (
                                      targetPool2.map((o) => (
                                        <option key={o.id} value={o.id}>
                                          {o.name} ({o.handCount} lá)
                                        </option>
                                      ))
                                    )}
                                  </select>
                                </label>
                              )}

                              {selectionInfo.kind === 'gambleMagicDice' && (
                                <div className="row-wrap" role="group" aria-label="Chọn cửa cược Tài Xỉu">
                                  <span className="dock-label">Đoán xúc xắc:</span>
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${gambleBet === 'high' ? 'btn-primary' : ''}`}
                                    aria-pressed={gambleBet === 'high'}
                                    onClick={() => setGambleBet('high')}
                                  >
                                    ☀️ Tài (4–6)
                                  </button>
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${gambleBet === 'low' ? 'btn-primary' : ''}`}
                                    aria-pressed={gambleBet === 'low'}
                                    onClick={() => setGambleBet('low')}
                                  >
                                    🌑 Xỉu (1–3)
                                  </button>
                                </div>
                              )}

                              {selectionInfo.needsNamed && (() => {
                                const quickNamedPool = QUICK_NAMED_CARD_TYPES.filter((t) =>
                                  selectorNamableTypes.includes(t),
                                );
                                return (
                                  <div className="quick-named-wrap">
                                    {quickNamedPool.length > 0 && (
                                      <div className="quick-named-row" role="group" aria-label="Chọn nhanh loại lá">
                                        {quickNamedPool.map((t) => (
                                          <button
                                            key={t}
                                            type="button"
                                            className="quick-named-chip"
                                            aria-pressed={effectiveNamedType === t}
                                            onClick={() => setNamedType(t)}
                                          >
                                            <span>{CARD_META[t].icon}</span>
                                            <span>{cardName(t)}</span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                    <label className="row-wrap">
                                      <span className="dock-label">
                                        {selectionInfo.kind === 'ritualForbiddenSeal'
                                          ? 'Cấm loại bài:'
                                          : quickNamedPool.length > 0
                                            ? 'Khác:'
                                            : 'Loại lá:'}
                                      </span>
                                      <select
                                        className="input dock-select"
                                        value={effectiveNamedType}
                                        onChange={(e) => setNamedType(e.target.value as CardType)}
                                      >
                                        {EXPANSION_GROUP_ORDER.map((exp) => {
                                          const entries = CARD_CATALOG.filter(
                                            (entry) =>
                                              entry.expansion === exp &&
                                              selectorNamableTypes.includes(entry.type),
                                          );
                                          if (entries.length === 0) return null;
                                          return (
                                            <optgroup
                                              key={exp}
                                              label={EXPANSION_GROUP_LABELS[exp]}
                                            >
                                              {entries.map((entry) => (
                                                <option key={entry.type} value={entry.type}>
                                                  {cardName(entry.type)} ({CARD_ROLE_LABELS[entry.type]})
                                                </option>
                                              ))}
                                            </optgroup>
                                          );
                                        })}
                                      </select>
                                    </label>
                                  </div>
                                );
                              })()}

                              {selectedSingleType === 'divinePower' && (
                                <label className="row-wrap">
                                  <span className="dock-label">Chế độ Quyền Năng:</span>
                                  <select
                                    className="input dock-select"
                                    value={divineMode}
                                    onChange={(e) => setDivineMode(e.target.value as DivinePowerMode)}
                                  >
                                    <option value="attack3">⚔️ Tấn Công (+3 lượt)</option>
                                    <option value="future4">🧿 Tiên Tri (4 lá)</option>
                                    <option value="skip2">💨 Bỏ 2 Lượt</option>
                                  </select>
                                </label>
                              )}

                              {selectedSingleType === 'noDefuseAttack' && (
                                <label className="row-wrap">
                                  <span className="dock-label">Số lượt bắt rút (1–5):</span>
                                  <select
                                    className="input dock-select"
                                    value={noDefuseDrawCount}
                                    onChange={(e) => setNoDefuseDrawCount(Number(e.target.value))}
                                  >
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <option key={n} value={n}>
                                        {n} lượt
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}

                              {needsTradeCard && (() => {
                                const tradeCardObj =
                                  effectiveTradeCardId !== null
                                    ? otherHandCards.find((c) => c.id === effectiveTradeCardId)
                                    : undefined;
                                return (
                                  <div className="dock-step-block">
                                    <span className="dock-label">Lá đưa đổi:</span>
                                    {otherHandCards.length >= 1 && otherHandCards.length <= 8 ? (
                                      <div className="dock-chip-row" role="group" aria-label="Chọn lá đưa đổi">
                                        {otherHandCards.map((c) => (
                                          <button
                                            key={c.id}
                                            type="button"
                                            className="dock-card-chip"
                                            aria-pressed={effectiveTradeCardId === c.id}
                                            title={`${cardName(c.type)}: ${CARD_HINTS[c.type]}`}
                                            onClick={() => setTradeCardId(c.id)}
                                          >
                                            <span>{CARD_META[c.type].icon}</span>
                                            <span>{cardName(c.type)}</span>
                                          </button>
                                        ))}
                                      </div>
                                    ) : (
                                      <select
                                        className="input dock-select"
                                        aria-label="Lá đưa đổi"
                                        value={effectiveTradeCardId ?? ''}
                                        onChange={(e) => setTradeCardId(Number(e.target.value))}
                                      >
                                        {otherHandCards.length === 0 ? (
                                          <option value="">Cần thêm 1 lá khác để đổi</option>
                                        ) : (
                                          otherHandCards.map((c) => (
                                            <option key={c.id} value={c.id}>
                                              {cardName(c.type)} — {CARD_ROLE_LABELS[c.type]}
                                            </option>
                                          ))
                                        )}
                                      </select>
                                    )}
                                    {tradeCardObj && (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        title={CARD_HINTS[tradeCardObj.type]}
                                        onClick={() => setZoomedCard(tradeCardObj)}
                                      >
                                        🔍 Xem lá
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}

                              {needsTaxCard && (() => {
                                const taxCandidates = otherHandCards.filter(
                                  (c) => !needsTradeCard || c.id !== effectiveTradeCardId,
                                );
                                return (
                                  <div className="dock-step-block">
                                    <span className="dock-label">🏯 Thuế Bỏ Bài:</span>
                                    {taxCandidates.length >= 1 && taxCandidates.length <= 8 ? (
                                      <div className="dock-chip-row" role="group" aria-label="Chọn lá nộp thuế">
                                        {taxCandidates.map((c) => (
                                          <button
                                            key={c.id}
                                            type="button"
                                            className="dock-card-chip"
                                            aria-pressed={effectiveTaxCardId === c.id}
                                            title={`${cardName(c.type)}: ${CARD_HINTS[c.type]}`}
                                            onClick={() => setTaxDiscardCardId(c.id)}
                                          >
                                            <span>{CARD_META[c.type].icon}</span>
                                            <span>{cardName(c.type)}</span>
                                          </button>
                                        ))}
                                      </div>
                                    ) : (
                                      <select
                                        className="input dock-select"
                                        aria-label="Lá nộp thuế bỏ bài"
                                        value={effectiveTaxCardId ?? ''}
                                        onChange={(e) => setTaxDiscardCardId(Number(e.target.value))}
                                      >
                                        {taxCandidates.length === 0 ? (
                                          <option value="">Cần 1 lá để nộp thuế</option>
                                        ) : (
                                          taxCandidates.map((c) => (
                                            <option key={c.id} value={c.id}>
                                              {cardName(c.type)}
                                            </option>
                                          ))
                                        )}
                                      </select>
                                    )}
                                  </div>
                                );
                              })()}

                              {!hideShortcutHints &&
                                selectedIds.length === 1 &&
                                selectionInfo.targetMode === 'none' &&
                                !selectionInfo.needsNamed &&
                                selectionInfo.kind !== 'gambleMagicDice' && (
                                  <span className="dock-hint">
                                    Bấm nút xác nhận hoặc phím Enter để xuất chiêu
                                  </span>
                                )}
                            </div>

                            <div className="dock-actions-row">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={
                                  (selectionInfo.targetMode !== 'none' && !effectiveTargetId) ||
                                  (selectionInfo.targetMode === 'twoAlive' && !effectiveTargetId2) ||
                                  (needsTradeCard && effectiveTradeCardId === null) ||
                                  (needsTaxCard && effectiveTaxCardId === null)
                                }
                                onClick={submitPlay}
                              >
                                {getConfirmActionLabel({
                                  mode: 'play',
                                  cardCount: selectedCards.length,
                                  singleCardLabel:
                                    selectedCards.length === 1
                                      ? cardName(selectedCards[0].type)
                                      : undefined,
                                  selectionKind: selectionInfo.kind,
                                  needsTarget: selectionInfo.targetMode !== 'none',
                                  hasTarget:
                                    Boolean(effectiveTargetId) &&
                                    (selectionInfo.targetMode !== 'twoAlive' ||
                                      Boolean(effectiveTargetId2)),
                                  targetName:
                                    selectionInfo.targetMode !== 'none' && effectiveTargetId
                                      ? nameOf(effectiveTargetId)
                                      : undefined,
                                })}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setSelectedIds([])}
                              >
                                Bỏ chọn
                              </button>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                          <span className="dock-invalid">{selectionInfo.reason}</span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setSelectedIds([])}
                          >
                            Bỏ chọn ({selectedCards.length})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>
          );
        })()}

        <div className="hand-corner-controls">
          <span className="hand-count-pill">
            <span className="hud-label-full">
              {game.myBlind ? `🙈 ${handItemsCount} lá úp` : `🃏 ${handItemsCount} lá`}
            </span>
            <span className="hud-label-short">
              {game.myBlind ? `🙈 ${handItemsCount}` : `🃏 ${handItemsCount}`}
            </span>
          </span>
          {!game.myBlind && (
            <button
              type="button"
              className="btn btn-sm hand-ctrl-btn"
              onClick={() => setSortHand((s) => !s)}
              title="Bật hoặc tắt tự động xếp bài"
            >
              <span className="hud-label-full">
                {sortHand ? 'Xếp bài: Bật' : 'Xếp bài: Tắt'}
              </span>
              <span className="hud-label-short">
                {sortHand ? '⇅ Bật' : '⇅ Tắt'}
              </span>
            </button>
          )}
          {selectedIds.length > 0 && game.myBlind && !showFloatingPlayDock && (
            <button
              type="button"
              className="btn btn-sm hand-ctrl-btn"
              onClick={() => setSelectedIds([])}
            >
              Bỏ chọn ({selectedIds.length})
            </button>
          )}
        </div>

        <div
          ref={handDockRef}
          className={`hand-dock ${
            isSinglePickPhase || (isMyTurn && game.phase.kind === 'play')
              ? 'is-my-turn'
              : 'is-waiting-turn'
          }`}
          aria-label="Bài trên tay"
        >
          {game.myBlind && handItemsCount > 0 && (
            <div className="blind-banner">
              🙈 {CARD_NAMES.curseCatButt} — chỉ đánh mù từng lá hoặc rút bài để giải nguyền
            </div>
          )}

          {handItemsCount === 0 ? (
            <div className="hand-empty-pill">Bạn không còn lá nào trên tay.</div>
          ) : game.myBlind ? (
            <div className="hand-fan">
              {(game.blindHandIds ?? []).map((id, idx) => {
                const isSelected = selectedIds.includes(id);
                const isHovered = hoveredIdx === idx;
                const blindPlayable =
                  isSinglePickPhase || (isMyTurn && game.phase.kind === 'play');
                return (
                  <div
                    key={id}
                    className={[
                      'hand-card-slot',
                      isSelected ? 'is-selected' : '',
                      isHovered ? 'is-hovered' : '',
                      blindPlayable ? 'is-playable' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={getHandCardSlotStyle(idx, handItemsCount, isHovered)}
                    draggable={canDragPlay}
                    onDragStart={(e) => handleCardDragStart(e, id)}
                    onDragEnd={handleCardDragEnd}
                    onMouseEnter={() => {
                      if (!isCoarsePointer) setHoveredIdx(idx);
                    }}
                    onMouseLeave={() => {
                      if (!isCoarsePointer) {
                        setHoveredIdx((cur) => (cur === idx ? null : cur));
                      }
                    }}
                  >
                    <button
                      type="button"
                      className={`card-btn blind-card ${isSelected ? 'selected' : ''} ${
                        blindPlayable ? 'playable' : ''
                      }`}
                      onClick={() => handleCardClick(id)}
                    >
                      <div className="card-face">
                        <div className="card-corner-index" aria-hidden="true">
                          <span className="card-corner-stripe" />
                          <span className="card-corner-icon">🙈</span>
                        </div>
                        <div className="card-title-bar">
                          <span className="card-name">Lá úp #{idx + 1}</span>
                          <span className="card-badge-pill">MÙ</span>
                        </div>
                        <div className="card-art-frame">
                          <span className="blind-icon">🙈</span>
                        </div>
                        <div className="card-desc-box">
                          <span className="card-sub">
                            {isSinglePickPhase ? 'Bấm để chọn nộp' : 'Bấm để chọn đánh mù'}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="hand-fan">
              {displayedHand.map((card, idx) => {
                const isSelected = selectedIds.includes(card.id);
                const isHovered = hoveredIdx === idx;
                const nopeTier = game.phase.kind === 'nope' ? (game.phase.nopeTier ?? 0) : 0;
                const isInstantOrReaction =
                  canUseOutOfTurn &&
                  !game.myBlind &&
                  ((game.phase.kind === 'nope' &&
                    (((card.type === 'nope' || card.type === 'divinePower') && nopeTier < 2) ||
                      (card.type === 'counterNope' && canPlayCounterNope && nopeTier < 2) ||
                      (card.type === 'noDefuseNope' && !hasDefuseInHand && nopeTier < 2) ||
                      (card.type === 'lowHandNope' && isLowHand) ||
                      (card.type === 'reflect' &&
                        game.phase.action.targetId === game.myId &&
                        nopeTier < 3))) ||
                    (game.phase.kind === 'defuse' &&
                      card.type === 'lowHandNope' &&
                      isLowHand &&
                      game.phase.playerId !== game.myId) ||
                    (!hasCenterDialog &&
                      game.phase.kind !== 'over' &&
                      Boolean(myPlayer?.alive) &&
                      game.deckCount > 0 &&
                      card.type === 'instantDraw') ||
                    (game.canLootCorpse && !envFrozenSanctumActive && card.type === 'lootCorpse') ||
                    (game.canCounterSteal &&
                      !envFrozenSanctumActive &&
                      card.type === 'counterSteal') ||
                    ((game.phase.kind === 'defuse' ||
                      game.phase.kind === 'placeImploding') &&
                      game.phase.playerId !== game.myId &&
                      card.type === 'clairvoyance'));
                const playable = isSinglePickPhase
                  ? true
                  : isInstantOrReaction ||
                    (isMyTurn &&
                      game.phase.kind === 'play' &&
                      canParticipateInPlay(
                        card,
                        selectedCards,
                        game.hand,
                        canFormFiveCats,
                        topDiscard,
                        playConditionCtx,
                      ));
                const badge = isSinglePickPhase
                  ? null
                  : getCardEligibilityBadge(card, game.hand, {
                      hasDefuse: hasDefuseInHand,
                      isLowHand,
                      hasDeadPlayer: deadOpponents.length > 0,
                      hasDeadWithCards: deadOpponents.some((d) => d.handCount > 0),
                      hasDiscardRitual: game.discard.some((c) => RITUAL_CARD_TYPES.has(c.type)),
                      turnActionCardsPlayed,
                      hasDiscardAny,
                      hasDiscardDusk,
                    });

                return (
                  <div
                    key={card.id}
                    className={[
                      'hand-card-slot',
                      isSelected ? 'is-selected' : '',
                      isHovered ? 'is-hovered' : '',
                      playable ? 'is-playable' : '',
                      draggingCardId === card.id ? 'is-dragging' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={getHandCardSlotStyle(idx, handItemsCount, isHovered)}
                    draggable={canDragPlay}
                    onDragStart={(e) => handleCardDragStart(e, card.id)}
                    onDragEnd={handleCardDragEnd}
                    onMouseEnter={() => {
                      if (!isCoarsePointer) setHoveredIdx(idx);
                    }}
                    onMouseLeave={() => {
                      if (!isCoarsePointer) {
                        setHoveredIdx((cur) => (cur === idx ? null : cur));
                      }
                    }}
                  >
                    {badge && (
                      <span
                        className={`hand-card-badge tone-${badge.tone}`}
                        title={badge.title}
                      >
                        {badge.label}
                      </span>
                    )}
                    <PlayingCard
                      card={card}
                      selected={isSelected}
                      playable={playable}
                      interactive3D={!isCoarsePointer}
                      onClickCard={handleCardClick}
                      onDoubleClickCard={handleZoomCard}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {hasCenterDialog && (
          <div className="arena-dialog-backdrop">
            {isPlacingBomb && (
              <div
                className="phase-alert danger arena-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Chọn vị trí đặt lại bom"
              >
                <div style={{ marginBottom: 10 }}>
                  {game.phase.kind === 'defuse' ? (
                    <>
                      <strong>
                        {game.phase.mustRevive
                          ? `Bạn đã dùng ${cardName('zombieKitten')}!`
                          : game.phase.defuseVariant === 'supremeOrder'
                            ? `👑 Ấn ${cardName('ritualSupremeOrder')} kích hoạt miễn tử!`
                            : game.phase.defuseVariant === 'undeadShield'
                              ? `⚰️ Tử Sĩ đã nổ chết thay cho bạn!`
                              : game.phase.defuseVariant === 'ritualAscension'
                                ? `🐦‍🔥 ${cardName('ritualAscension')} đã hóa giải Mèo Nổ!`
                                : game.phase.defuseVariant === 'gambleDefuseCoin'
                                  ? `🪙 ${cardName('gambleDefuseCoin')} tung NGỬA — thoát chết!`
                                  : game.phase.defuseVariant === 'solarShield'
                                    ? `☀️ ${cardName('dawnSolarShield')} đỡ bom thành công!`
                                    : `Bạn đã dùng ${cardName('defuse')} gỡ bom thành công!`}
                      </strong>{' '}
                      Chọn vị trí giấu lại {cardName('exploding')} vào chồng bài (#1 = Đỉnh,
                      #{game.deckCount + 1} = Đáy):
                    </>
                  ) : (
                    <>
                      <strong>Bạn rút phải {cardName('imploding')} (úp)!</strong> Lá bài đã
                      lật ngửa — chọn vị trí đặt lại vào chồng bài (#1 = Đỉnh, #
                      {game.deckCount + 1} = Đáy):
                    </>
                  )}
                </div>

                {game.phase.kind === 'defuse' && game.phase.mustRevive && (
                  <div className="row-wrap" style={{ marginBottom: 10 }}>
                    <label className="row-wrap">
                      <span>Chọn người để hồi sinh:</span>
                      <select
                        className="input"
                        style={{ width: 'auto' }}
                        value={effectiveReviveId}
                        onChange={(e) => setReviveId(e.target.value)}
                      >
                        {deadOpponents.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {game.phase.kind === 'defuse' && game.phase.defuseVariant === 'luckyDefuse' && aliveOpponents.length > 0 && (
                  <div className="row-wrap" style={{ marginBottom: 10 }}>
                    <label className="row-wrap">
                      <span>🍀 {cardName('luckyDefuse')} — Nếu gặp may, nhét bom cho:</span>
                      <select
                        className="input"
                        style={{ width: 'auto' }}
                        value={effectiveLuckyTargetId}
                        onChange={(e) => setLuckyTargetId(e.target.value)}
                      >
                        {aliveOpponents.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {game.phase.kind === 'defuse' && game.phase.defuseVariant === 'sacrificeDefuse' && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ marginBottom: 6 }}>
                      🩸 <strong>{cardName('sacrificeDefuse')}:</strong> Chọn{' '}
                      {Math.min(2, handPickItems.length)} lá hiến tế ({sacrificeCardIds.length}/
                      {Math.min(2, handPickItems.length)}):
                    </div>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {handPickItems.map((item) => {
                        const picked = sacrificeCardIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={`btn btn-sm pick-card-chip ${picked ? 'btn-danger' : ''}`}
                            {...(item.card ? chipHoverProps(item.card.type) : {})}
                            onClick={() =>
                              setSacrificeCardIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : prev.length < 2
                                    ? [...prev, item.id]
                                    : prev,
                              )
                            }
                          >
                            <span className="pick-card-chip-icon" aria-hidden="true">
                              {picked ? '✓' : item.card ? CARD_META[item.card.type].icon : '🙈'}
                            </span>
                            <span>
                              {item.card
                                ? cardName(item.card.type)
                                : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <DeckPositionControls
                  deckCount={game.deckCount}
                  value={defusePos}
                  onChange={setDefusePos}
                  warningText={defuseTopWarning}
                  submitLabel={
                    game.phase.kind === 'defuse'
                      ? `Đặt lại ${cardName('exploding')}`
                      : `Đặt lại ${cardName('imploding')}`
                  }
                  onSubmit={() => {
                    if (game.phase.kind === 'defuse') {
                      if (
                        game.phase.defuseVariant === 'sacrificeDefuse' &&
                        sacrificeCardIds.length < Math.min(2, handPickItems.length)
                      ) {
                        return;
                      }
                      onAction({
                        type: 'placeExploding',
                        position: defusePos,
                        ...(game.phase.mustRevive
                          ? { revivePlayerId: effectiveReviveId }
                          : {}),
                        ...(game.phase.defuseVariant === 'luckyDefuse' && effectiveLuckyTargetId
                          ? { luckyTargetId: effectiveLuckyTargetId }
                          : {}),
                        ...(game.phase.defuseVariant === 'sacrificeDefuse'
                          ? { sacrificeCardIds }
                          : {}),
                      });
                    } else {
                      onAction({ type: 'placeImploding', position: defusePos });
                    }
                  }}
                />
              </div>
            )}

            {isMyBury && game.phase.kind === 'bury' && game.phase.card && (
              <div
                className="phase-alert danger arena-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Chọn vị trí chôn bài"
              >
                <div style={{ marginBottom: 10 }}>
                  <strong>🌺 {cardName('bury')}:</strong> Chọn vị trí chôn lại lá bài vừa
                  rút vào chồng rút (#1 = Đỉnh, #{game.deckCount + 1} = Đáy):
                </div>
                <div className="row-wrap" style={{ marginBottom: 10, justifyContent: 'center' }}>
                  <PlayingCard card={game.phase.card} compact />
                </div>
                <DeckPositionControls
                  deckCount={game.deckCount}
                  value={defusePos}
                  onChange={setDefusePos}
                  submitLabel="Chôn lá này"
                  onSubmit={() => onAction({ type: 'placeBury', position: defusePos })}
                />
              </div>
            )}

            {isMyDigDeeper && game.phase.kind === 'digDeeper' && game.phase.card && (
              <div
                className="phase-alert favor arena-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Quyết định Thám Nang Thủ Vật"
              >
                <div style={{ marginBottom: 10 }}>
                  <strong>🎋 {cardName('digDeeper')}:</strong> Lá trên cùng là lá này — giữ
                  lại để hết lượt hay bỏ qua để rút lá thứ 2?
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center' }}>
                  <PlayingCard card={game.phase.card} compact />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onAction({ type: 'resolveDigDeeper', keep: true })}
                  >
                    Giữ lá này (hết lượt)
                  </button>
                  {game.deckCount >= 2 && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        onAction({ type: 'resolveDigDeeper', keep: false })
                      }
                    >
                      Bỏ qua — rút lá thứ 2
                    </button>
                  )}
                </div>
              </div>
            )}

            {isMyAlterFuture && game.phase.kind === 'alterFuture' && (
              <div
                className="phase-alert favor arena-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Sắp xếp tương lai"
              >
                <div style={{ marginBottom: 10 }}>
                  <strong>
                    {game.phase.shareWithNext
                      ? `💬 ${cardName('shareFuture')}:`
                      : `✨ ${cardName('alterFuture')}:`}
                  </strong>{' '}
                  Sắp xếp {futureOrder.length} lá trên cùng (#1 là lá rút kế tiếp
                  {game.phase.shareWithNext ? '; người kế cũng sẽ xem kết quả' : ''}):
                </div>
                <div className="alter-grid">
                  {futureOrder.map((c, idx) => (
                    <div key={c.id} className="alter-item">
                      <span className="reveal-index">
                        #{idx + 1} {idx === 0 ? '(Đỉnh)' : ''}
                      </span>
                      <PlayingCard card={c} compact />
                      <div className="row-wrap" style={{ justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={idx === 0}
                          aria-label={`Đưa ${cardName(c.type)} lên trước`}
                          onClick={() => moveFutureItem(idx, -1)}
                        >
                          ◀ Trước
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={idx === futureOrder.length - 1}
                          aria-label={`Đưa ${cardName(c.type)} ra sau`}
                          onClick={() => moveFutureItem(idx, 1)}
                        >
                          Sau ▶
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      onAction({
                        type: 'reorderFuture',
                        cardIds: futureOrder.map((c) => c.id),
                      })
                    }
                  >
                    Xác nhận thứ tự
                  </button>
                </div>
              </div>
            )}

            {isMyChoiceTrap && (
              <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>🕸️ {cardName('choiceTrap')}:</strong> Bạn rút trúng bẫy! Hãy chọn 1 trong 2 hậu quả:
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={!game.myBlind && !hasDefuseInHand}
                    onClick={() => onAction({ type: 'resolveChoiceTrap', choice: 'defuse' })}
                  >
                    🛡️ Bỏ 1 lá Gỡ Bom
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onAction({ type: 'resolveChoiceTrap', choice: 'discardOthers' })}
                  >
                    💥 Bỏ toàn bộ bài khác (giữ Gỡ Bom)
                  </button>
                </div>
              </div>
            )}

            {isMyDrawThreeBottom && game.phase.kind === 'drawThreeBottom' && game.phase.cards && (
              <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>🎴 {cardName('drawThreePutOneBottom')}:</strong> Chọn 1 lá đặt xuống đáy chồng rút (2 lá còn lại giữ trên tay):
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 10 }}>
                  {game.phase.cards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="btn"
                      onClick={() =>
                        onAction({ type: 'resolveDrawThreeBottom', bottomCardId: c.id })
                      }
                    >
                      <PlayingCard card={c} compact />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isMyGreedyTrade && game.phase.kind === 'greedyTrade' && (() => {
              const needCount = Math.min(game.phase.count, handPickItems.length);
              const givenCard = game.myBlind ? undefined : game.phase.givenCard;
              const activePreview = game.myBlind
                ? null
                : (pickPreviewCard ?? givenCard ?? game.hand[0]);
              return (
                <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🤝 {cardName('greedyTrade')}:</strong>{' '}
                    <strong>{nameOf(game.phase.actorId)}</strong> đổi bài với bạn! Chọn{' '}
                    <strong>{needCount}</strong> lá để đưa lại ({multiPickIds.length}/{needCount}):
                  </div>
                  {givenCard && (
                    <div className="greedy-given-banner">
                      <div className="greedy-given-info">
                        <span>
                          🎁 <strong>{nameOf(game.phase.actorId)} vừa đưa cho bạn:</strong>{' '}
                          {CARD_META[givenCard.type].icon}{' '}
                          <strong>{cardName(givenCard.type)}</strong>
                        </span>
                        <small>{CARD_HINTS[givenCard.type]}</small>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setZoomedCard(givenCard)}
                      >
                        🔍 Chi tiết
                      </button>
                    </div>
                  )}
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 8 }}>
                    {handPickItems.map((item) => {
                      const picked = multiPickIds.includes(item.id);
                      const isNewlyGiven = givenCard?.id === item.id;
                      const card = item.card;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-primary' : ''}`}
                          title={card && isCoarsePointer ? `${cardName(card.type)}: ${CARD_HINTS[card.type]}` : undefined}
                          onMouseEnter={
                            card && !isCoarsePointer
                              ? (e) => {
                                  setPickPreviewCard(card);
                                  setChipTooltip({
                                    type: card.type,
                                    rect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }
                              : undefined
                          }
                          onFocus={
                            card && !isCoarsePointer
                              ? (e) => {
                                  setPickPreviewCard(card);
                                  setChipTooltip({
                                    type: card.type,
                                    rect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }
                              : undefined
                          }
                          onMouseLeave={card && !isCoarsePointer ? () => setChipTooltip(null) : undefined}
                          onBlur={card && !isCoarsePointer ? () => setChipTooltip(null) : undefined}
                          onDoubleClick={card ? () => setZoomedCard(card) : undefined}
                          onClick={() => {
                            if (card) setPickPreviewCard(card);
                            setMultiPickIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : prev.length < needCount
                                  ? [...prev, item.id]
                                  : prev,
                            );
                          }}
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card
                              ? `${cardName(card.type)}${isNewlyGiven ? ' (Mới)' : ''}`
                              : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {activePreview && (
                    <div className="pick-effect-bar">
                      <span>
                        💡 <strong>{cardName(activePreview.type)}:</strong>{' '}
                        {CARD_HINTS[activePreview.type]}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 7px', fontSize: '0.72rem' }}
                        onClick={() => setZoomedCard(activePreview)}
                      >
                        🔍 Xem
                      </button>
                    </div>
                  )}
                  <div style={{ textAlign: 'center', marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length !== needCount}
                      onClick={() =>
                        onAction({ type: 'resolveGreedyTrade', cardIds: multiPickIds })
                      }
                    >
                      Xác nhận đưa {needCount} lá
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyGuardedSteal && game.phase.kind === 'guardedSteal' && (() => {
              const maxProtect = Math.min(3, handPickItems.length);
              const activePreview = game.myBlind ? null : (pickPreviewCard ?? game.hand[0]);
              return (
                <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🛡️ {cardName('guardedSteal')}:</strong>{' '}
                    <strong>{nameOf(game.phase.actorId)}</strong> dùng Chiếm Đoạt Có Bảo Hộ! Chọn tối đa{' '}
                    <strong>{maxProtect}</strong> lá để bảo vệ ({multiPickIds.length}/{maxProtect}):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 8 }}>
                    {handPickItems.map((item) => {
                      const picked = multiPickIds.includes(item.id);
                      const card = item.card;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-primary' : ''}`}
                          title={card && isCoarsePointer ? `${cardName(card.type)}: ${CARD_HINTS[card.type]}` : undefined}
                          onMouseEnter={
                            card && !isCoarsePointer
                              ? (e) => {
                                  setPickPreviewCard(card);
                                  setChipTooltip({
                                    type: card.type,
                                    rect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }
                              : undefined
                          }
                          onFocus={
                            card && !isCoarsePointer
                              ? (e) => {
                                  setPickPreviewCard(card);
                                  setChipTooltip({
                                    type: card.type,
                                    rect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }
                              : undefined
                          }
                          onMouseLeave={card && !isCoarsePointer ? () => setChipTooltip(null) : undefined}
                          onBlur={card && !isCoarsePointer ? () => setChipTooltip(null) : undefined}
                          onDoubleClick={card ? () => setZoomedCard(card) : undefined}
                          onClick={() => {
                            if (card) setPickPreviewCard(card);
                            setMultiPickIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : prev.length < maxProtect
                                  ? [...prev, item.id]
                                  : prev,
                            );
                          }}
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '🛡️' : card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card
                              ? cardName(card.type)
                              : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {activePreview && (
                    <div className="pick-effect-bar">
                      <span>
                        💡 <strong>{cardName(activePreview.type)}:</strong>{' '}
                        {CARD_HINTS[activePreview.type]}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 7px', fontSize: '0.72rem' }}
                        onClick={() => setZoomedCard(activePreview)}
                      >
                        🔍 Xem
                      </button>
                    </div>
                  )}
                  <div style={{ textAlign: 'center', marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        onAction({ type: 'resolveGuardedSteal', protectCardIds: multiPickIds })
                      }
                    >
                      Xác nhận bảo vệ ({multiPickIds.length} lá)
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyNoDefuseFuture && game.phase.kind === 'noDefuseFuture' && game.phase.cards && (
              <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>🔮 {cardName('noDefuseFuture')}:</strong> Xem {game.phase.cards.length} lá đỉnh — chọn tối đa 2 lá muốn hủy bỏ ({multiPickIds.length}/2):
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 10, marginBottom: 10 }}>
                  {game.phase.cards.map((c, idx) => {
                    const picked = multiPickIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`btn ${picked ? 'btn-danger' : ''}`}
                        onClick={() =>
                          setMultiPickIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : prev.length < 2
                                ? [...prev, c.id]
                                : prev,
                          )
                        }
                      >
                        <div>
                          #{idx + 1} {picked ? '(Hủy)' : ''}
                        </div>
                        <PlayingCard card={c} compact />
                      </button>
                    );
                  })}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      onAction({ type: 'resolveNoDefuseFuture', discardCardIds: multiPickIds })
                    }
                  >
                    Xác nhận (hủy {multiPickIds.length} lá)
                  </button>
                </div>
              </div>
            )}

            {isMyHandLimit && game.phase.kind === 'handLimit' && (() => {
              const needDiscard = Math.min(game.phase.excess, handPickItems.length);
              return (
                <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🏯 {cardName('envHandLimit')}:</strong> Tay bài vượt giới hạn — chọn đúng{' '}
                    <strong>{needDiscard}</strong> lá để bỏ ({handLimitIds.length}/{needDiscard}):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {handPickItems.map((item) => {
                      const picked = handLimitIds.includes(item.id);
                      const card = item.card;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-danger' : ''}`}
                          {...(card ? chipHoverProps(card.type) : {})}
                          onClick={() =>
                            setHandLimitIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : prev.length < needDiscard
                                  ? [...prev, item.id]
                                  : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card ? cardName(card.type) : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={handLimitIds.length !== needDiscard}
                      onClick={() =>
                        onAction({ type: 'resolveHandLimit', discardCardIds: handLimitIds })
                      }
                    >
                      Xác nhận bỏ {needDiscard} lá
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyNoDefuseRescue && (
              <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>🛟 {cardName('noDefuseRescue')}:</strong> Bạn đã thoát bom trong gang tấc! Chọn 1 đối thủ để cướp ngẫu nhiên 1 lá:
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 8 }}>
                  {aliveOpponents.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        onAction({ type: 'resolveRescue', targetId: o.id })
                      }
                    >
                      🎯 {o.name} ({o.handCount} lá)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isMyRpsDuel && game.phase.kind === 'rpsDuel' && (() => {
              const vsName = nameOf(
                game.phase.challengerId === game.myId
                  ? game.phase.opponentId
                  : game.phase.challengerId,
              );
              const choices: { key: RpsChoice; label: string }[] = [
                { key: 'rock', label: '✊ Búa' },
                { key: 'paper', label: '🖐️ Bao' },
                { key: 'scissors', label: '✌️ Kéo' },
              ];
              return (
                <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>⚔️ {cardName('rpsAllIn')} (Hiệp {game.phase.round}):</strong> Đấu{' '}
                    <strong>{vsName}</strong> — thắng đoạt sạch tay đối thủ, thua giao hết bài!
                    {game.phase.lastTie && (
                      <div style={{ fontSize: '0.84rem', marginTop: 4, color: '#fde047' }}>
                        ⚡ Hiệp trước vừa HÒA — chọn lại chiêu ngay!
                      </div>
                    )}
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 10 }}>
                    {choices.map((ch) => (
                      <button
                        key={ch.key}
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onAction({ type: 'submitRps', choice: ch.key })}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {isMyRitualEqualize && game.phase.kind === 'ritualEqualize' && (() => {
              const needDiscard = Math.max(0, handPickItems.length - game.phase.targetCount);
              return (
                <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>⚖️ {cardName('ritualEqualizeCurse')}:</strong>{' '}
                    <strong>{nameOf(game.phase.actorId)}</strong> còn {game.phase.targetCount} lá — bạn phải chọn{' '}
                    <strong>{needDiscard}</strong> lá để hủy ({multiPickIds.length}/{needDiscard}):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {handPickItems.map((item) => {
                      const picked = multiPickIds.includes(item.id);
                      const card = item.card;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-danger' : ''}`}
                          {...(card ? chipHoverProps(card.type) : {})}
                          onClick={() =>
                            setMultiPickIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : prev.length < needDiscard
                                  ? [...prev, item.id]
                                  : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card ? cardName(card.type) : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length !== needDiscard}
                      onClick={() =>
                        onAction({ type: 'resolveRitualEqualize', discardCardIds: multiPickIds })
                      }
                    >
                      Xác nhận hủy {needDiscard} lá
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyRitualTribute && game.phase.kind === 'ritualTribute' && (() => {
              const targetCards = game.phase.targetCards ?? [];
              const required = Math.min(game.phase.picksAllowed, targetCards.length);
              const nonDefuseCount = targetCards.filter((c) => !DEFUSE_LIKE_TYPES.has(c.type)).length;
              const pickedDefusesNow = targetCards.filter(
                (c) => multiPickIds.includes(c.id) && DEFUSE_LIKE_TYPES.has(c.type),
              ).length;
              const defuseCap = game.phase.pickedDefuse ? 0 : 1;
              return (
                <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🏛️ {cardName('ritualTribute')}:</strong> Đang soi toàn bộ tay{' '}
                    <strong>{nameOf(game.phase.currentTargetId)}</strong> — chọn{' '}
                    <strong>{required}</strong> lá triều cống ({multiPickIds.length}/{required})
                    {defuseCap === 0 ? ' (Đã lấy 1 Gỡ Bom trong lượt này)' : ' (Tối đa 1 Gỡ Bom)'}:
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {targetCards.map((c) => {
                      const picked = multiPickIds.includes(c.id);
                      const isDef = DEFUSE_LIKE_TYPES.has(c.type);
                      const blockedExtraDefuse =
                        !picked &&
                        isDef &&
                        pickedDefusesNow >= defuseCap &&
                        nonDefuseCount >= required - pickedDefusesNow;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={blockedExtraDefuse}
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-primary' : ''}`}
                          title={isCoarsePointer ? `${cardName(c.type)}: ${CARD_HINTS[c.type]}` : undefined}
                          {...chipHoverProps(c.type)}
                          onDoubleClick={() => setZoomedCard(c)}
                          onClick={() =>
                            setMultiPickIds((prev) =>
                              prev.includes(c.id)
                                ? prev.filter((id) => id !== c.id)
                                : prev.length < required
                                  ? [...prev, c.id]
                                  : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : CARD_META[c.type].icon}
                          </span>
                          <span>{cardName(c.type)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length !== required}
                      onClick={() =>
                        onAction({ type: 'resolveRitualTribute', cardIds: multiPickIds })
                      }
                    >
                      Thu {required} lá triều cống
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyDawnMorning && game.phase.kind === 'dawnMorning' && (() => {
              const pool = game.phase.cards ?? [];
              const maxAllowed = Math.min(3, pool.length);
              return (
                <div className="phase-alert future arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🌅 {cardName('dawnMorning')}:</strong> Xem {pool.length} lá đầu chồng rút — chọn{' '}
                    <strong>1–{maxAllowed}</strong> lá để giữ về tay ({multiPickIds.length}/{maxAllowed}), phần còn lại đặt về đỉnh chồng rút:
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {pool.map((c) => {
                      const picked = multiPickIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-primary' : ''}`}
                          title={isCoarsePointer ? `${cardName(c.type)}: ${CARD_HINTS[c.type]}` : undefined}
                          {...chipHoverProps(c.type)}
                          onDoubleClick={() => setZoomedCard(c)}
                          onClick={() =>
                            setMultiPickIds((prev) =>
                              prev.includes(c.id)
                                ? prev.filter((id) => id !== c.id)
                                : prev.length < maxAllowed
                                  ? [...prev, c.id]
                                  : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : CARD_META[c.type].icon}
                          </span>
                          <span>{cardName(c.type)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length < 1 || multiPickIds.length > maxAllowed}
                      onClick={() =>
                        onAction({ type: 'resolveDawnMorning', cardIds: multiPickIds })
                      }
                    >
                      Giữ {multiPickIds.length} lá về tay
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyDawnClarity && game.phase.kind === 'dawnClarity' && (
              <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>☀️ {cardName('dawnClarity')}:</strong>{' '}
                  <strong>{nameOf(game.phase.actorId)}</strong> kích hoạt Quang Minh Phổ Chiếu! Chọn 1 lá trên tay để nộp cho họ:
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
                  {handPickItems.map((item) => {
                    const card = item.card;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="btn btn-sm pick-card-chip"
                        title={card && isCoarsePointer ? `${cardName(card.type)}: ${CARD_HINTS[card.type]}` : undefined}
                        {...(card ? chipHoverProps(card.type) : {})}
                        onClick={() => onAction({ type: 'submitDawnClarity', cardId: item.id })}
                      >
                        <span className="pick-card-chip-icon" aria-hidden="true">
                          {card ? CARD_META[card.type].icon : '🙈'}
                        </span>
                        <span>
                          {card ? cardName(card.type) : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isMyPickDiscard && game.phase.kind === 'pickDiscard' && (() => {
              const { maxPicks, filter, excludeCardId, source } = game.phase;
              const eligible = game.discard.filter((c) => {
                if (c.id === excludeCardId) return false;
                if (
                  c.type === 'exploding' ||
                  c.type === 'imploding' ||
                  c.type === 'megaBomb' ||
                  game.bannedCardTypes?.includes(c.type)
                ) {
                  return false;
                }
                if (filter === 'environment') return ENVIRONMENT_TYPES.has(c.type);
                if (filter === 'dusk') return DUSK_CARD_TYPES.has(c.type);
                return true;
              });
              const cap = Math.min(maxPicks, eligible.length);
              return (
                <div className="phase-alert future arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>☀️ {cardName(source)}:</strong> Chọn <strong>1{cap > 1 ? `–${cap}` : ''}</strong> lá từ chồng bỏ để nhặt về tay ({multiPickIds.length}/{cap}):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {eligible.map((c) => {
                      const picked = multiPickIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-primary' : ''}`}
                          title={isCoarsePointer ? `${cardName(c.type)}: ${CARD_HINTS[c.type]}` : undefined}
                          {...chipHoverProps(c.type)}
                          onDoubleClick={() => setZoomedCard(c)}
                          onClick={() =>
                            setMultiPickIds((prev) =>
                              prev.includes(c.id)
                                ? prev.filter((id) => id !== c.id)
                                : cap === 1
                                  ? [c.id]
                                  : prev.length < cap
                                    ? [...prev, c.id]
                                    : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : CARD_META[c.type].icon}
                          </span>
                          <span>{cardName(c.type)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length < 1 || multiPickIds.length > cap}
                      onClick={() =>
                        onAction({ type: 'resolvePickDiscard', cardIds: multiPickIds })
                      }
                    >
                      Nhặt {multiPickIds.length} lá về tay
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMySelfDiscard && game.phase.kind === 'selfDiscard' && (() => {
              const needed = Math.min(game.phase.count, handPickItems.length);
              const hasNonBomb =
                !game.myBlind && game.hand.some((c) => c.type !== 'exploding');
              return (
                <div className="phase-alert danger arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🔥 {cardName(game.phase.source)}:</strong> Chọn đúng{' '}
                    <strong>{needed}</strong> lá bài trên tay để bỏ vào chồng bỏ ({multiPickIds.length}/{needed}):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                    {handPickItems.map((item) => {
                      const picked = multiPickIds.includes(item.id);
                      const card = item.card;
                      const lockedBomb = card ? card.type === 'exploding' && hasNonBomb : false;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={lockedBomb}
                          className={`btn btn-sm pick-card-chip ${picked ? 'btn-danger' : ''}`}
                          {...(card ? chipHoverProps(card.type) : {})}
                          onClick={() =>
                            setMultiPickIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : prev.length < needed
                                  ? [...prev, item.id]
                                  : prev,
                            )
                          }
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {picked ? '✓' : card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card ? cardName(card.type) : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={multiPickIds.length !== needed}
                      onClick={() =>
                        onAction({ type: 'resolveSelfDiscard', cardIds: multiPickIds })
                      }
                    >
                      Bỏ {needed} lá đã chọn
                    </button>
                  </div>
                </div>
              );
            })()}

            {isMyDuskHazyMoon && game.phase.kind === 'duskHazyMoon' && (
              <div className="phase-alert future arena-dialog" role="dialog" aria-modal="true">
                <div style={{ marginBottom: 10 }}>
                  <strong>🌫️ {cardName('duskHazyMoon')}:</strong> Đến lượt bạn! Chọn lấy{' '}
                  <strong>1 lá</strong> trong số bài đang lật ngửa (còn {(game.phase.cards ?? []).length} lá):
                </div>
                <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
                  {(game.phase.cards ?? []).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="btn btn-sm pick-card-chip"
                      title={isCoarsePointer ? `${cardName(c.type)}: ${CARD_HINTS[c.type]}` : undefined}
                      {...chipHoverProps(c.type)}
                      onDoubleClick={() => setZoomedCard(c)}
                      onClick={() => onAction({ type: 'resolveHazyMoon', cardId: c.id })}
                    >
                      <span className="pick-card-chip-icon" aria-hidden="true">
                        {CARD_META[c.type].icon}
                      </span>
                      <span>{cardName(c.type)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isMyDuskMoonlightGuide && game.phase.kind === 'duskMoonlightGuide' && (() => {
              const nextRecipId = game.phase.remainingRecipientIds[0];
              return (
                <div className="phase-alert favor arena-dialog" role="dialog" aria-modal="true">
                  <div style={{ marginBottom: 10 }}>
                    <strong>🔦 {cardName('duskMoonlightGuide')}:</strong> Chọn 1 lá trên tay để nộp cho{' '}
                    <strong>{nextRecipId ? nameOf(nextRecipId) : 'đối thủ'}</strong> (còn{' '}
                    {game.phase.remainingRecipientIds.length} người nhận):
                  </div>
                  <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
                    {handPickItems.map((item) => {
                      const card = item.card;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className="btn btn-sm pick-card-chip"
                          title={card && isCoarsePointer ? `${cardName(card.type)}: ${CARD_HINTS[card.type]}` : undefined}
                          {...(card ? chipHoverProps(card.type) : {})}
                          onClick={() => onAction({ type: 'submitMoonlightGuide', cardId: item.id })}
                        >
                          <span className="pick-card-chip-icon" aria-hidden="true">
                            {card ? CARD_META[card.type].icon : '🙈'}
                          </span>
                          <span>
                            {card ? cardName(card.type) : `Lá úp #${(item.blindIndex ?? 0) + 1}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {game.phase.kind === 'over' && !explosionFx && (
              <VictoryRecapModal
                game={game}
                players={room.players}
                isHost={isHost}
                nameOf={nameOf}
                onStartNew={onStartNew}
                onReturnToLobby={onReturnToLobby}
                onLeave={onLeave}
                onEmote={onEmote}
              />
            )}
          </div>
        )}
      </div>

      {sidebarOpen && (
        <>
          <div
            className="sidebar-mobile-backdrop"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside
            className={`game-sidebar ${sidebarWide ? 'game-sidebar--wide' : ''}`}
            aria-label="Nhật ký, trò chuyện và Trận pháp"
          >
            <div className="sidebar-toolbar">
              <span className="sidebar-toolbar-title">📋 Nhật ký &amp; Võ Lâm</span>
              <div className="sidebar-toolbar-actions">
                <button
                  type="button"
                  className={`btn btn-sm sidebar-fold-btn ${sidebarWide ? 'btn-primary' : ''}`}
                  onClick={() => setSidebarWide((v) => !v)}
                  title={
                    sidebarWide
                      ? 'Thu hẹp khung bên phải'
                      : 'Mở rộng khung bên phải để xem Nhật ký & Trò chuyện rộng hơn'
                  }
                >
                  {sidebarWide ? '⇥ Thu hẹp' : '⇤ Mở rộng'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm sidebar-close-btn"
                  aria-label="Ẩn thanh bên phải"
                  onClick={() => setSidebarOpen(false)}
                  title="Ẩn thanh bên"
                >
                  ✕
                </button>
              </div>
            </div>

            <section
              className={`sidebar-section sidebar-log-section ${logCollapsed ? 'is-collapsed' : ''}`}
            >
              <div className="sidebar-section-header">
                <h4>📜 Nhật ký ({game.log.length})</h4>
                <button
                  type="button"
                  className="btn btn-sm sidebar-fold-btn"
                  aria-expanded={!logCollapsed}
                  onClick={() => setLogCollapsed((v) => !v)}
                >
                  {logCollapsed ? '▸ Mở rộng' : '▾ Thu gọn'}
                </button>
              </div>
              {!logCollapsed && (
                <ul className="log-list sidebar-log-list">
                  {[...game.log].reverse().map((entry, idx) => {
                    const { mainText, explainText, cardDetail, isLoss } = formatLogEntry(
                      entry,
                      cardNameStyle,
                    );
                    return (
                      <li
                        key={`${game.log.length - idx}-${entry}`}
                        className={`log-item ${cardDetail ? (isLoss ? 'log-item--loss' : 'log-item--gain') : ''}`}
                      >
                        <div className="log-main">{mainText}</div>
                        {explainText && <div className="log-explain">💡 {explainText}</div>}
                        {cardDetail && (
                          <div className={`log-card-detail ${isLoss ? 'loss' : 'gain'}`}>
                            🃏 {cardDetail}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <ChatPanel
              messages={room.chat}
              myId={room.myId}
              onSend={onSendChat}
              variant="sidebar"
              collapsed={chatCollapsed}
              onToggleCollapse={() => setChatCollapsed((v) => !v)}
            />

            <section
              className={`sidebar-section sidebar-env-section ${
                envPanelCollapsed
                  ? 'is-collapsed'
                  : !showSandboxTester
                    ? 'is-compact'
                    : ''
              }`}
              aria-label="Trận pháp và hiệu ứng"
            >
              <div className="sidebar-section-header">
                <h4>🏯 Trận Pháp</h4>
                <button
                  type="button"
                  className="btn btn-sm sidebar-fold-btn"
                  aria-expanded={!envPanelCollapsed}
                  onClick={() => setEnvPanelCollapsed((v) => !v)}
                >
                  {envPanelCollapsed ? '▸ Mở rộng' : '▾ Thu gọn'}
                </button>
              </div>
              {!envPanelCollapsed && (() => {
                const envTheme = activeEnvType ? getEnvironmentTheme(activeEnvType) : null;
                const searchLower = skillSearch.trim().toLowerCase();
                const basePool =
                  skillFilter === 'env'
                    ? ALL_ENVIRONMENT_TYPES
                    : skillFilter === 'custom'
                      ? CARD_CATALOG.filter((e) =>
                          e.expansion === 'custom' ||
                          e.expansion === 'trap' ||
                          e.expansion === 'noDefuse' ||
                          e.expansion === 'lowHand' ||
                          e.expansion === 'ritual' ||
                          e.expansion === 'gamble' ||
                          e.expansion === 'environment' ||
                          e.expansion === 'dawn' ||
                          e.expansion === 'dusk',
                        ).map((e) => e.type)
                      : skillFilter === 'major'
                        ? FEATURED_SKILL_TYPES
                        : ALL_CARD_TYPES;
                const filteredSkills = searchLower
                  ? ALL_CARD_TYPES.filter(
                      (t) =>
                        CARD_NAMES[t].toLowerCase().includes(searchLower) ||
                        CARD_CLASSIC_VI_NAMES[t].toLowerCase().includes(searchLower) ||
                        CARD_ENGLISH_NAMES[t].toLowerCase().includes(searchLower) ||
                        t.toLowerCase().includes(searchLower),
                    )
                  : basePool;

                return (
                  <div className="sidebar-env-body">
                    {activeEnvType && envTheme ? (
                      <div
                        className="sidebar-env-card"
                        style={{ '--env-accent': envTheme.accentCss } as CSSProperties}
                      >
                        <img
                          src={envTheme.imageUrl}
                          alt={envTheme.label}
                          className="sidebar-env-thumb"
                        />
                        <div className="sidebar-env-info">
                          <div className="sidebar-env-name">
                            <strong>{cardName(activeEnvType)}</strong>
                            {previewEnv && <span className="badge badge-off">Xem thử</span>}
                          </div>
                          <div className="sidebar-env-hint">{CARD_HINTS[activeEnvType]}</div>
                          <div className="sidebar-env-fx">✨ {envTheme.fxDescription}</div>
                          {game.revealedTopCard && !previewEnv && (
                            <div className="sidebar-env-revealed">
                              👁️ Lá đỉnh{game.revealedTopCard.type === 'imploding' && !game.revealedTopCard.faceUp ? ' (Úp)' : ''}:{' '}
                              <strong>{cardName(game.revealedTopCard.type)}</strong>
                            </div>
                          )}
                          {previewEnv && (
                            <button
                              type="button"
                              className="btn btn-sm sidebar-sandbox-reset"
                              onClick={() => setPreviewEnv(null)}
                            >
                              ↺ Về trận thật
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="sidebar-env-empty">
                        Chưa có Trận Pháp nào đang bật.
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-sm sidebar-sandbox-toggle"
                      aria-expanded={showSandboxTester}
                      onClick={() => setShowSandboxTester((v) => !v)}
                    >
                      {showSandboxTester
                        ? '▾ Ẩn bảng thử hiệu ứng'
                        : '🧪 Thử nền & skill (Sandbox)'}
                    </button>

                    {showSandboxTester && (
                      <>
                        <div className="sidebar-subblock">
                          <div className="sidebar-subblock-label">
                            🌀 Thử Nền Môi Trường ({ALL_ENVIRONMENT_TYPES.length})
                          </div>
                          <div className="sidebar-env-pills">
                            {ALL_ENVIRONMENT_TYPES.map((envType) => {
                              const isSelectedEnv = previewEnv === envType;
                              const isRealEnv =
                                !previewEnv && game.activeEnvironment?.card.type === envType;
                              return (
                                <button
                                  key={envType}
                                  type="button"
                                  className={`sidebar-mini-pill ${isSelectedEnv || isRealEnv ? 'active' : ''}`}
                                  onClick={() =>
                                    setPreviewEnv((cur) => (cur === envType ? null : envType))
                                  }
                                  title={CARD_HINTS[envType]}
                                >
                                  {CARD_META[envType].icon} {cardName(envType)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="sidebar-subblock">
                          <div className="sidebar-subblock-label">
                            ⚡ Thử Skill ({filteredSkills.length}/{ALL_CARD_TYPES.length} lá)
                          </div>
                          <div className="sidebar-skill-controls">
                            <div className="sidebar-filter-tabs" role="tablist" aria-label="Nhóm skill">
                              {(
                                [
                                  ['major', 'Nổi bật'],
                                  ['env', 'Trận pháp'],
                                  ['custom', 'Custom'],
                                  ['all', 'Tất cả'],
                                ] as const
                              ).map(([key, label]) => (
                                <button
                                  key={key}
                                  type="button"
                                  role="tab"
                                  aria-selected={skillFilter === key}
                                  className={`sidebar-filter-btn ${skillFilter === key ? 'active' : ''}`}
                                  onClick={() => setSkillFilter(key)}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                            <input
                              type="search"
                              className="input sidebar-skill-search"
                              placeholder="Tìm tên skill..."
                              aria-label="Tìm tên skill để thử hiệu ứng"
                              value={skillSearch}
                              onChange={(e) => setSkillSearch(e.target.value)}
                            />
                          </div>
                          <div className="sidebar-skill-grid">
                            {filteredSkills.map((t) => (
                              <button
                                key={t}
                                type="button"
                                className="sidebar-mini-pill"
                                title={`${cardName(t)}: ${CARD_HINTS[t]}`}
                                onClick={() => {
                                  skillPreviewFnRef.current?.(t);
                                  if (vfxIntensity !== 'off') {
                                    const actorLabel =
                                      game.players.find((p) => p.id === game.myId)?.name ?? 'Cao Thủ';
                                    const otherName =
                                      game.players.find((p) => p.id !== game.myId && p.alive)?.name;
                                    triggerFullscreenVfx(
                                      buildCardVfxEvent({
                                        id: ++vfxSeqRef.current,
                                        cardType: t,
                                        mode: 'impact',
                                        cardNameStyle,
                                        actorName: actorLabel,
                                        targetNames: otherName ? [otherName] : [],
                                      }),
                                    );
                                  }
                                }}
                              >
                                {CARD_META[t].icon} {cardName(t)}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
            </section>
          </aside>
        </>
      )}

      <CardEffectOverlay
        fx={effectFx}
        stageOnly={viewMode === '3d'}
        suppressDefaultShowcase={vfxIntensity !== 'off'}
      />
      <FullscreenCardVfx
        vfx={fullscreenVfx}
        intensity={vfxIntensity}
        playfieldRef={vfxPlayfieldRef}
        handDockRef={handDockRef}
      />

      {viewMode === '2d' && stealFx && (
        <div key={stealFx.id} className="steal-fx-overlay" aria-hidden="true">
          <div
            className="steal-flying-card"
            style={
              {
                '--sx': `${stealFx.sx}px`,
                '--sy': `${stealFx.sy}px`,
                '--mx': `${stealFx.mx}px`,
                '--my': `${stealFx.my}px`,
                '--ex': `${stealFx.ex}px`,
                '--ey': `${stealFx.ey}px`,
              } as CSSProperties
            }
          >
            {stealFx.cardType ? (
              <PlayingCard card={{ id: -999, type: stealFx.cardType }} compact disableTooltip />
            ) : (
              <div className="steal-card-back">
                <span>💣🐱</span>
              </div>
            )}
          </div>
          <div className="steal-banner">
            {stealFx.source === 'tower'
              ? `👑 ${stealFx.toName} rút 1 lá từ Tháp của ${stealFx.fromName}!`
              : stealFx.source === 'favor'
                ? `🎁 ${stealFx.fromName} đưa 1 lá bài cho ${stealFx.toName}!`
                : stealFx.source === 'triple'
                  ? `🎯 ${stealFx.toName} cướp ${stealFx.cardType ? cardName(stealFx.cardType) : '1 lá'} của ${stealFx.fromName}!`
                  : stealFx.source === 'illTakeThat'
                    ? `🤏 ${stealFx.toName} cướp lá vừa rút của ${stealFx.fromName}!`
                    : `🖐️ ${stealFx.toName} cướp ngẫu nhiên 1 lá của ${stealFx.fromName}!`}
          </div>
        </div>
      )}

      {turnBanner && game.phase.kind !== 'over' && (
        <div key={turnBanner.id} className="turn-banner-overlay" aria-hidden="true">
          <div className="turn-banner-sweep">
            <div className="turn-banner-title">ĐẾN LƯỢT BẠN!</div>
            {turnBanner.turns > 1 && (
              <div className="turn-banner-sub">⚡ ×{turnBanner.turns} lượt liên tiếp</div>
            )}
          </div>
        </div>
      )}

      {showActionTimer && (
        <LowTimeWarningOverlay deadline={actionDeadline} isMine={isMyActionTimer} />
      )}

      {explosionFx && (
        <div
          key={explosionFx.id}
          className={`explosion-overlay ${explosionFx.isSelf ? 'self' : ''}`}
          aria-hidden="true"
        >
          <div className="explosion-flash" />
          <div className="explosion-scorch" />
          <div className="explosion-shockwave" />
          <div className="explosion-shockwave delay" />
          {EXPLOSION_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="explosion-particle"
              style={
                {
                  '--p-angle': p.angle,
                  '--p-dist': p.dist,
                  '--p-delay': p.delay,
                  '--p-size': p.size,
                  '--p-color': p.color,
                } as CSSProperties
              }
            />
          ))}
          <div className="explosion-banner">
            <div className="explosion-emoji">💥💣💥</div>
            <div className="explosion-title">
              {explosionFx.isSelf
                ? 'BÙM! BẠN ĐÃ NỔ TUNG!'
                : `BÙM! ${explosionFx.victimName.toUpperCase()} ĐÃ NỔ TUNG!`}
            </div>
            <div className="explosion-sub">
              {explosionFx.cause === 'megaBomb'
                ? 'Trúng Mèo Nổ Đại Ma Vương — không thể gỡ!'
                : explosionFx.cause === 'imploding'
                  ? 'Rút trúng Mèo Sập Nguồn đang lật ngửa!'
                  : 'Không còn lá Gỡ Bom hay Mèo Xác Sống!'}
            </div>
          </div>
        </div>
      )}

      {showDiscardModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Danh sách lá trong chồng bỏ"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDiscardModal(false);
          }}
        >
          <div className="modal-box discard-pile-modal">
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>🃏 Chồng bỏ ({game.discard.length} lá)</h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowDiscardModal(false)}
              >
                ✕ Đóng
              </button>
            </div>

            {game.discard.length === 0 ? (
              <p className="discard-modal-empty">
                Chưa có lá bài nào trong chồng bỏ ở ván này.
              </p>
            ) : (
              <>
                <div className="discard-summary-bar" aria-label="Thống kê theo loại lá">
                  {Array.from(
                    game.discard.reduce((acc, c) => {
                      acc.set(c.type, (acc.get(c.type) ?? 0) + 1);
                      return acc;
                    }, new Map<CardType, number>()),
                  )
                    .sort((a, b) => b[1] - a[1])
                    .map(([type, count]) => (
                      <span key={type} className="discard-summary-chip">
                        {cardName(type)} <strong>×{count}</strong>
                      </span>
                    ))}
                </div>
                <p className="discard-modal-hint">
                  Xếp từ lá mới nhất xuống cũ nhất · Bấm vào lá bất kỳ để xem chi tiết
                </p>
                <div className="discard-pile-grid">
                  {[...game.discard].reverse().map((card, idx) => {
                    const order = game.discard.length - idx;
                    return (
                      <div key={card.id} className="discard-pile-item">
                        <span
                          className={`discard-pile-order ${idx === 0 ? 'is-latest' : ''}`}
                        >
                          #{order}{idx === 0 ? ' · Mới nhất' : ''}
                        </span>
                        <PlayingCard
                          card={card}
                          compact
                          onClick={() => setZoomedCard(card)}
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {chipTooltip && !isCoarsePointer && (
        <PortalCardRulesTooltip cardType={chipTooltip.type} anchorRect={chipTooltip.rect} />
      )}

      <CardZoomModal
        card={zoomedCard}
        onClose={() => setZoomedCard(null)}
      />
    </div>
  );
}
