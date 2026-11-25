import type { CardType, GameEvent, PublicPhase } from '../shared/types.ts';

export type TutorialStepId = 'play' | 'draw' | 'bomb';

export interface TutorialStepInfo {
  id: TutorialStepId;
  stepNumber: number;
  totalSteps: number;
  title: string;
  body: string;
}

const TUTORIAL_DONE_KEY = 'meo-no:tutorialDone';

export function loadTutorialDismissed(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTutorialDismissed(done: boolean): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, done ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getActiveTutorialStep(params: {
  phaseKind: PublicPhase['kind'];
  isMyTurn: boolean;
  hasPlayedCardInMatch: boolean;
  skippedSteps: ReadonlySet<TutorialStepId>;
  dismissedAll: boolean;
  forceGuided?: boolean;
}): TutorialStepInfo | null {
  const {
    phaseKind,
    isMyTurn,
    hasPlayedCardInMatch,
    skippedSteps,
    dismissedAll,
    forceGuided,
  } = params;

  if (dismissedAll && !forceGuided) return null;
  if (phaseKind === 'over') return null;

  if (phaseKind === 'defuse' && isMyTurn && !skippedSteps.has('bomb')) {
    return {
      id: 'bomb',
      stepNumber: 3,
      totalSteps: 3,
      title: 'Bước 3/3 · Gặp Mèo Nổ!',
      body: 'Lá Gỡ Bom tự cứu bạn. Hãy chọn vị trí giấu lại bom vào chồng bài rồi xác nhận.',
    };
  }

  if (phaseKind === 'play' && isMyTurn) {
    if (!hasPlayedCardInMatch && !skippedSteps.has('play')) {
      return {
        id: 'play',
        stepNumber: 1,
        totalSteps: 3,
        title: 'Bước 1/3 · Đánh bài trước khi rút',
        body: 'Đánh bài KHÔNG kết thúc lượt — bạn có thể đánh nhiều lá hoặc bỏ qua để rút ngay.',
      };
    }
    if ((hasPlayedCardInMatch || skippedSteps.has('play')) && !skippedSteps.has('draw')) {
      return {
        id: 'draw',
        stepNumber: 2,
        totalSteps: 3,
        title: 'Bước 2/3 · Kết thúc lượt bằng Rút bài',
        body: 'Bấm Rút bài để qua lượt (hoặc dùng Bỏ Lượt / Tấn Công để né phải rút).',
      };
    }
  }

  return null;
}

export type GuidedMoveKind =
  | 'attack'
  | 'skip'
  | 'future'
  | 'favor'
  | 'pair'
  | 'nope'
  | 'shuffle';

const GUIDED_BOT_TIPS: Record<GuidedMoveKind, string> = {
  attack: '🤖 Bot dùng Tấn Công (lần đầu): dồn thêm lượt rút cho người kế tiếp.',
  skip: '🤖 Bot dùng Bỏ Lượt (lần đầu): qua ngay lượt hiện tại mà không cần rút bài.',
  future: '🤖 Bot dùng Tiên Tri (lần đầu): vừa xem trước các lá trên đỉnh chồng rút.',
  favor: '🤖 Bot dùng Xin Bài (lần đầu): bạn phải chọn 1 lá trên tay để đưa cho họ.',
  pair: '🤖 Bot đánh Đôi Mèo (lần đầu): 2 lá mèo giống nhau cướp ngẫu nhiên 1 lá.',
  nope: '🤖 Bot dùng Chặn Chiêu (lần đầu): hủy hiệu lực lá vừa đánh (có thể chặn chồng lên).',
  shuffle: '🤖 Bot dùng Xào Bài (lần đầu): xáo trộn lại thứ tự chồng rút.',
};

function classifyActionKind(actionKind: string | undefined): GuidedMoveKind | null {
  if (!actionKind) return null;
  if (actionKind === 'attack' || actionKind === 'targetedAttack' || actionKind === 'personalAttack') {
    return 'attack';
  }
  if (actionKind === 'skip' || actionKind === 'superSkip') return 'skip';
  if (actionKind === 'future' || actionKind === 'seeFuture5' || actionKind === 'clairvoyance') {
    return 'future';
  }
  if (actionKind === 'favor') return 'favor';
  if (actionKind === 'shuffle') return 'shuffle';
  if (actionKind === 'pair') return 'pair';
  if (actionKind === 'nope') return 'nope';
  return null;
}

/**
 * Classifies a bot game event or phase into its first-match tutorial tip,
 * returning null if that category was already explained in this match.
 */
export function getBotGuidedTip(params: {
  event?: GameEvent;
  phase: PublicPhase;
  botIds: ReadonlySet<string>;
  seenKinds: ReadonlySet<GuidedMoveKind>;
}): { kind: GuidedMoveKind; message: string } | null {
  const { event, phase, botIds, seenKinds } = params;
  let kind: GuidedMoveKind | null = null;

  if (phase.kind === 'favor' && botIds.has(phase.actorId)) {
    kind = 'favor';
  } else if (phase.kind === 'nope' && phase.nopes > 0) {
    // Nope chain increment triggered while window active
    kind = 'nope';
  } else if (phase.kind === 'nope' && botIds.has(phase.action.actorId)) {
    kind = classifyActionKind(phase.action.kind);
  } else if (event) {
    if (event.kind === 'effect' && botIds.has(event.actorId)) {
      kind = classifyActionKind(event.effect);
    } else if (event.kind === 'steal' && botIds.has(event.toId)) {
      kind = event.source === 'pair' ? 'pair' : event.source === 'favor' ? 'favor' : null;
    }
  }

  if (!kind || seenKinds.has(kind)) return null;
  return { kind, message: GUIDED_BOT_TIPS[kind] };
}

export function getConfirmActionLabel(params: {
  mode: 'favor' | 'garbage' | 'potluck' | 'feedDead' | 'play';
  cardCount?: number;
  singleCardLabel?: string;
  selectionKind?: string;
  needsTarget?: boolean;
  hasTarget?: boolean;
  targetName?: string;
}): string {
  switch (params.mode) {
    case 'favor':
    case 'feedDead':
      return 'Đưa lá này';
    case 'garbage':
      return 'Nộp lá này';
    case 'potluck':
      return 'Đặt lên đỉnh';
    case 'play': {
      if (params.needsTarget && !params.hasTarget) {
        return 'Chọn mục tiêu';
      }
      if (params.needsTarget && params.targetName) {
        if (params.selectionKind === 'pair') {
          return `Cướp 1 lá của ${params.targetName}`;
        }
        return `Dùng lên ${params.targetName}`;
      }
      const count = params.cardCount ?? 1;
      if (count > 1) {
        return `Đánh bộ ${count} lá`;
      }
      return params.singleCardLabel ? `Đánh ${params.singleCardLabel}` : 'Đánh lá này';
    }
  }
}

export function formatNopeChainSummary(params: {
  actorName: string;
  actionSummary: string;
  nopes: number;
  canRespond: boolean;
  remainingMs: number;
}): string {
  const sec = Math.max(0, Math.ceil(params.remainingMs / 1000));
  const actionPart = `${params.actorName} đánh ${params.actionSummary}`;
  const statePart = params.canRespond
    ? 'Bạn có thể chặn'
    : params.nopes % 2 === 1
      ? `Đang bị chặn (×${params.nopes})`
      : 'Sẽ có hiệu lực';
  return `${actionPart} → ${statePart} → Còn ${sec}s`;
}

export type CardTypeForOrder = CardType;
