import { useEffect, useState, type CSSProperties } from 'react';
import { CARD_NAMES } from '../shared/cards.ts';
import type { CardEffectKind, CardType, EffectFxMeta, RpsChoice } from '../shared/types.ts';
import { getCardName, useCardNameStyle, type CardNameStyle } from './cardNaming.ts';
import { PlayingCard } from './CardVisual.tsx';

export interface FxPoint {
  x: number;
  y: number;
}

export interface CardEffectFx {
  id: number;
  effect: CardEffectKind;
  actorId: string;
  actorName: string;
  targetIds: string[];
  targetNames: string[];
  label?: string;
  cardType?: CardType;
  fxMeta?: EffectFxMeta;
  fromPt: FxPoint;
  targetPts: FxPoint[];
  deckPt: FxPoint;
  discardPt: FxPoint;
}

const RPS_ICON: Record<RpsChoice, string> = {
  rock: '✊',
  paper: '🖐️',
  scissors: '✌️',
};

interface EffectVisualMeta {
  seatClass: string;
  icon: string;
  color: string;
}

const EFFECT_VISUALS: Record<CardEffectKind, EffectVisualMeta> = {
  attack: { seatClass: 'seat-fx-zap', icon: '⚡', color: '#f97316' },
  targetedAttack: { seatClass: 'seat-fx-zap', icon: '🎯⚡', color: '#f43f5e' },
  attackDead: { seatClass: 'seat-fx-ghost', icon: '👻⚡', color: '#4ade80' },
  personalAttack: { seatClass: 'seat-fx-zap', icon: '💢', color: '#fb7185' },
  skip: { seatClass: 'seat-fx-dash', icon: '⏭️', color: '#38bdf8' },
  superSkip: { seatClass: 'seat-fx-dash', icon: '⏩', color: '#0ea5e9' },
  reverse: { seatClass: 'seat-fx-spin', icon: '🔄', color: '#2dd4bf' },
  shuffle: { seatClass: 'seat-fx-mystic', icon: '🔀', color: '#a78bfa' },
  swapTopBottom: { seatClass: 'seat-fx-mystic', icon: '⇅', color: '#38bdf8' },
  catomicBomb: { seatClass: 'seat-fx-danger', icon: '☢️', color: '#ef4444' },
  future: { seatClass: 'seat-fx-mystic', icon: '🔮', color: '#818cf8' },
  alterFuture: { seatClass: 'seat-fx-mystic', icon: '✨', color: '#6366f1' },
  curseCatButt: { seatClass: 'seat-fx-curse', icon: '🙈', color: '#d946ef' },
  mark: { seatClass: 'seat-fx-lock', icon: '👁️', color: '#fbbf24' },
  illTakeThat: { seatClass: 'seat-fx-lock-pink', icon: '🤏', color: '#ec4899' },
  towerOfPower: { seatClass: 'seat-fx-shield', icon: '👑', color: '#eab308' },
  garbage: { seatClass: 'seat-fx-pull', icon: '🗑️', color: '#84cc16' },
  potluck: { seatClass: 'seat-fx-pull', icon: '🍲', color: '#14b8a6' },
  feedDead: { seatClass: 'seat-fx-pull', icon: '🦴', color: '#a3e635' },
  bury: { seatClass: 'seat-fx-dash', icon: '🪦', color: '#d97706' },
  digDeeper: { seatClass: 'seat-fx-dash', icon: '⛏️', color: '#0ea5e9' },
  drawBottom: { seatClass: 'seat-fx-dash', icon: '⬇️', color: '#94a3b8' },
  nope: { seatClass: 'seat-fx-nope', icon: '🚫', color: '#eab308' },
  nopeBlocked: { seatClass: 'seat-fx-nope', icon: '❌', color: '#ef4444' },
  defuse: { seatClass: 'seat-fx-shield', icon: '🛡️', color: '#22c55e' },
  revive: { seatClass: 'seat-fx-revive', icon: '🧟✨', color: '#84cc16' },
  clairvoyance: { seatClass: 'seat-fx-mystic', icon: '🧿', color: '#c084fc' },
  five: { seatClass: 'seat-fx-dash', icon: '🌈', color: '#fbbf24' },
  environment: { seatClass: 'seat-fx-mystic', icon: '🏯', color: '#14b8a6' },
  trap: { seatClass: 'seat-fx-curse', icon: '🕸️', color: '#e11d48' },
  megaBomb: { seatClass: 'seat-fx-danger', icon: '☄️', color: '#dc2626' },
  freeze: { seatClass: 'seat-fx-lock', icon: '❄️', color: '#38bdf8' },
  reflect: { seatClass: 'seat-fx-shield', icon: '🪞', color: '#fbbf24' },
  inspectHand: { seatClass: 'seat-fx-mystic', icon: '👁️‍🗨️', color: '#a855f7' },
  countdown: { seatClass: 'seat-fx-danger', icon: '⏳', color: '#f97316' },
  mulligan: { seatClass: 'seat-fx-spin', icon: '🌀', color: '#6366f1' },
  heavenlyInferno: { seatClass: 'seat-fx-danger', icon: '🔥', color: '#ef4444' },
  customSkill: { seatClass: 'seat-fx-mystic', icon: '⚔️', color: '#f59e0b' },
  ritual: { seatClass: 'seat-fx-mystic', icon: '🕯️', color: '#f59e0b' },
  dawn: { seatClass: 'seat-fx-shield', icon: '🌅', color: '#fbbf24' },
  dusk: { seatClass: 'seat-fx-curse', icon: '🌙', color: '#818cf8' },
  gambleDice: { seatClass: 'seat-fx-spin', icon: '🎲', color: '#fbbf24' },
  gambleCoin: { seatClass: 'seat-fx-shield', icon: '🪙', color: '#facc15' },
  rpsDuel: { seatClass: 'seat-fx-sonic', icon: '✊', color: '#f43f5e' },
};

export function getSeatFxInfo(
  fx: CardEffectFx | null,
  playerId: string,
): { className: string; icon: string } | null {
  if (!fx || !fx.targetIds.includes(playerId)) return null;
  const meta = EFFECT_VISUALS[fx.effect];
  return { className: meta.seatClass, icon: meta.icon };
}

export function getPileFxClass(fx: CardEffectFx | null): string {
  if (!fx) return '';
  switch (fx.effect) {
    case 'shuffle':
      return 'pile-fx-shuffle';
    case 'swapTopBottom':
      return 'pile-fx-swap';
    case 'catomicBomb':
      return 'pile-fx-catomic';
    case 'bury':
      return 'pile-fx-bury';
    case 'digDeeper':
    case 'drawBottom':
      return 'pile-fx-dig';
    case 'future':
    case 'alterFuture':
    case 'potluck':
    case 'garbage':
    case 'clairvoyance':
      return 'pile-fx-mystic';
    default:
      return '';
  }
}

function buildCurvePath(a: FxPoint, b: FxPoint): string {
  const cx = (a.x + b.x) / 2;
  const cy = Math.max(40, Math.min(a.y, b.y) - 56);
  return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
}

function formatCallout(fx: CardEffectFx, style: CardNameStyle): string {
  const targets = fx.targetNames.join(', ');
  const cn = (type: CardType) => getCardName(type, style);
  const resolvedLabel = fx.cardType
    ? fx.label && fx.label !== CARD_NAMES[fx.cardType]
      ? `${cn(fx.cardType)} (${fx.label})`
      : cn(fx.cardType)
    : fx.label;
  switch (fx.effect) {
    case 'attack':
      return `⚔️ ${fx.actorName} thi triển ${cn('attack')} lên ${targets} (${fx.label ?? ''})`;
    case 'targetedAttack':
      return `🎯⚔️ ${fx.actorName} tung ${cn('targetedAttack')} vào ${targets} (${fx.label ?? ''})`;
    case 'attackDead':
      return `💀⚔️ ${fx.actorName} tung ${cn('attackDead')} vào ${targets} (${fx.label ?? ''})`;
    case 'personalAttack':
      return `💢 ${fx.actorName} chịu ${cn('personalAttack')} (${fx.label ?? ''})`;
    case 'skip':
      return `💨 ${fx.actorName} thi triển ${cn('skip')}`;
    case 'superSkip':
      return `⚡ ${fx.actorName} thi triển ${cn('superSkip')}!`;
    case 'reverse':
      return `☯️ ${fx.actorName} xoay chuyển ${cn('reverse')} (${fx.label ?? ''})`;
    case 'shuffle':
      return `☯️ ${fx.actorName} bày trận ${cn('shuffle')}!`;
    case 'swapTopBottom':
      return `🪷 ${fx.actorName} xuất chiêu ${cn('swapTopBottom')}!`;
    case 'catomicBomb':
      return `⚡ ${fx.actorName} kích hoạt ${cn('catomicBomb')}!`;
    case 'future':
      return `🧿 ${fx.actorName} vận ${cn('future')} (${fx.label ?? ''} lá)`;
    case 'alterFuture':
      return fx.label === 'Chia sẻ'
        ? `💬 ${fx.actorName} ${cn('shareFuture')} cùng ${targets}!`
        : `✨ ${fx.actorName} vận ${cn('alterFuture')} (${fx.label ?? ''})`;
    case 'curseCatButt':
      return `🫳 ${fx.actorName} tung ${cn('curseCatButt')} lên ${targets}!`;
    case 'mark':
      return `👁️ ${fx.actorName} điểm ${cn('mark')} lên ${targets}!`;
    case 'illTakeThat':
      return `🥷 ${fx.actorName} gài ${cn('illTakeThat')} lên ${targets}!`;
    case 'towerOfPower':
      return `🔔 ${fx.actorName} vận hộ thể ${cn('towerOfPower')} (${fx.label ?? ''})`;
    case 'garbage':
      return `🗡️ ${fx.actorName} phát động ${resolvedLabel ?? cn('garbageCollection')}!`;
    case 'potluck':
      return `🏮 ${fx.actorName} mở ${cn('potluck')} — chư vị nộp 1 bí kíp!`;
    case 'feedDead':
      return `✨ ${fx.actorName} dùng ${cn('feedTheDead')} cho ${fx.targetNames[0] ?? ''}!`;
    case 'bury':
      return `🌺 ${fx.actorName} thi triển ${cn('bury')}`;
    case 'digDeeper':
      return `🎋 ${fx.actorName} thi triển ${cn('digDeeper')}`;
    case 'drawBottom':
      return `🌊 ${fx.actorName} thi triển ${cn('drawBottom')}`;
    case 'nope':
      return `🛡️ ${fx.actorName} tung ${cn('nope')}! (${fx.label ?? ''})`;
    case 'nopeBlocked':
      return `❌ Chiêu của ${fx.actorName} bị ${cn('nope')} hóa giải!`;
    case 'defuse':
      return `📜 ${fx.actorName} hóa giải tẩu hỏa bằng ${resolvedLabel ?? cn('defuse')}!`;
    case 'revive':
      return `💊✨ ${fx.actorName} dùng ${cn('zombieKitten')} cứu sống ${targets}!`;
    case 'clairvoyance':
      return `🧿 ${fx.actorName} mở ${cn('clairvoyance')} nhìn lén ${targets}!`;
    case 'five':
      return `🌈 ${fx.actorName} đoạt ${fx.label ?? '1 bí kíp'} từ chồng bỏ!`;
    case 'environment':
      return `🏯 ${fx.actorName} kích hoạt Trận Pháp: ${resolvedLabel ?? 'Môi Trường'}!`;
    case 'trap':
      return `🕸️ ${fx.actorName} kích hoạt bẫy ${resolvedLabel ?? ''}!`;
    case 'megaBomb':
      return `☄️ ${fx.actorName} kích hoạt ${cn('megaBomb')}!`;
    case 'freeze':
      return `❄️ ${fx.actorName} đóng băng ${targets}!`;
    case 'reflect':
      return `🪞 ${fx.actorName} thi triển ${cn('reflect')}!`;
    case 'inspectHand':
      return `👁️‍🗨️ ${fx.actorName} soi toàn bộ bài của ${targets}!`;
    case 'countdown':
      return `⏳ ${fx.actorName} mở ${cn('countdown')}!`;
    case 'mulligan':
      return `🌀 ${fx.actorName} thi triển ${resolvedLabel ?? 'Đổi Bài'}!`;
    case 'heavenlyInferno':
      return `🔥 ${fx.actorName} thi triển ${cn('heavenlyInferno')}!`;
    case 'customSkill':
      return `⚔️ ${fx.actorName} thi triển ${resolvedLabel ?? 'Tuyệt Kỹ'}${targets ? ` lên ${targets}` : ''}!`;
    case 'ritual':
      return `🕯️ ${fx.actorName} khai mở ${resolvedLabel ?? 'Nghi Thức'}${targets ? ` (${targets})` : ''}!`;
    case 'dawn':
      return `🌅 ${fx.actorName} kích hoạt ${resolvedLabel ?? 'Hửng Đông'}${targets ? ` lên ${targets}` : ''}!`;
    case 'dusk':
      return `🌙 ${fx.actorName} kích hoạt ${resolvedLabel ?? 'Chạng Vạng'}${targets ? ` lên ${targets}` : ''}!`;
    case 'gambleDice':
      return `🎲 ${fx.actorName} tung xúc xắc ${resolvedLabel ?? 'Đỏ Đen'}!`;
    case 'gambleCoin':
      return `🪙 ${fx.actorName} tung đồng xu ${resolvedLabel ?? 'Thập Tử Nhất Sinh'}!`;
    case 'rpsDuel':
      return `⚔️ ${fx.actorName} quyết đấu ${targets} — ${resolvedLabel ?? 'Kéo–Búa–Bao'}!`;
  }
}

const PIP_CELLS: Record<number, readonly number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieCube({
  value,
  rolling,
  settled,
  winner,
  owner,
}: {
  value: number;
  rolling: boolean;
  settled: boolean;
  winner: boolean;
  owner?: string;
}) {
  const clamped = Math.max(1, Math.min(6, Math.round(value)));
  const activeCells = new Set(PIP_CELLS[clamped] ?? PIP_CELLS[1]);
  const isRedFace = clamped === 1 || clamped === 4;

  return (
    <div className="card-fx-die-slot">
      {owner && <span className="card-fx-die-owner">{owner}</span>}
      <div
        className={`card-fx-die ${rolling ? 'is-rolling' : ''} ${settled ? 'is-settled' : ''} ${winner ? 'is-winner-die' : ''}`.trim()}
      >
        <div className="card-fx-die-pips">
          {Array.from({ length: 9 }, (_, cell) => {
            if (!activeCells.has(cell)) {
              return <span key={cell} />;
            }
            const isAce = clamped === 1 && cell === 4;
            return (
              <span
                key={cell}
                className={`card-fx-pip ${isRedFace ? 'is-red' : ''} ${isAce ? 'is-ace' : ''}`.trim()}
              />
            );
          })}
        </div>
      </div>
      <span className={`card-fx-die-score ${rolling ? 'is-hidden' : ''}`}>
        {rolling ? '?' : clamped}
      </span>
    </div>
  );
}

function DiceRollStage({
  fx,
  nameStyle,
}: {
  fx: CardEffectFx;
  nameStyle: CardNameStyle;
}) {
  const targetDice = fx.fxMeta?.dice ?? [];
  const diceCount = targetDice.length;
  const diceKey = targetDice.join(',');

  const [displayDice, setDisplayDice] = useState<number[]>(() =>
    targetDice.map((d, i) => ((d + i * 2) % 6) + 1),
  );
  const [settledCount, setSettledCount] = useState<number>(0);

  useEffect(() => {
    const finalDice = targetDice;
    if (finalDice.length === 0) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (prefersReduced) {
      setDisplayDice(finalDice);
      setSettledCount(finalDice.length);
      return undefined;
    }

    setSettledCount(0);
    setDisplayDice(finalDice.map((d, i) => ((d + i * 2) % 6) + 1));

    let settledLocal = 0;
    let tick = 0;
    const interval = setInterval(() => {
      tick += 1;
      setDisplayDice((prev) =>
        finalDice.map((finalVal, idx) => {
          if (idx < settledLocal) return finalVal;
          const base = prev[idx] ?? 1;
          return ((base + tick + idx) % 6) + 1;
        }),
      );
    }, 85);

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    timers.push(
      setTimeout(() => {
        settledLocal = 1;
        setSettledCount(1);
        setDisplayDice((prev) =>
          finalDice.map((finalVal, idx) => (idx < 1 ? finalVal : prev[idx] ?? finalVal)),
        );
        if (finalDice.length <= 1) clearInterval(interval);
      }, 820),
    );

    if (finalDice.length > 1) {
      timers.push(
        setTimeout(() => {
          settledLocal = finalDice.length;
          setSettledCount(finalDice.length);
          setDisplayDice(finalDice);
          clearInterval(interval);
        }, 980),
      );
    }

    return () => {
      clearInterval(interval);
      for (const t of timers) clearTimeout(t);
    };
  }, [fx.id, diceCount, diceKey]);

  if (diceCount === 0) return null;

  const allSettled = settledCount >= diceCount;
  const isDuel = diceCount === 2;
  const r0 = targetDice[0] ?? 0;
  const r1 = targetDice[1] ?? 0;
  const stageOutcomeClass = allSettled
    ? fx.fxMeta?.won === true
      ? 'is-win'
      : fx.fxMeta?.won === false
        ? 'is-lose'
        : ''
    : '';
  const cardTitle = fx.cardType ? getCardName(fx.cardType, nameStyle) : 'Xúc Xắc';

  return (
    <div className={`card-fx-gamble-stage ${stageOutcomeClass}`.trim()}>
      <div className="card-fx-dice-header">
        {allSettled ? `🎲 ${cardTitle}` : `🎲 ${fx.actorName} ĐANG TUNG XÚC XẮC...`}
      </div>
      <div className="card-fx-dice-row">
        {isDuel ? (
          <>
            <DieCube
              value={settledCount >= 1 ? r0 : displayDice[0] ?? r0}
              rolling={settledCount < 1}
              settled={settledCount >= 1}
              winner={allSettled && r0 > r1}
              owner={fx.targetNames[0] ?? fx.actorName}
            />
            <span className="card-fx-dice-vs">VS</span>
            <DieCube
              value={settledCount >= 2 ? r1 : displayDice[1] ?? r1}
              rolling={settledCount < 2}
              settled={settledCount >= 2}
              winner={allSettled && r1 > r0}
              owner={fx.targetNames[1] ?? 'Đối thủ'}
            />
          </>
        ) : (
          targetDice.map((finalVal, idx) => (
            <DieCube
              key={idx}
              value={settledCount > idx ? finalVal : displayDice[idx] ?? finalVal}
              rolling={settledCount <= idx}
              settled={settledCount > idx}
              winner={allSettled && fx.fxMeta?.won === true}
              owner={fx.actorName}
            />
          ))
        )}
      </div>
      <div className="card-fx-dice-verdict">
        {allSettled ? (fx.label ?? `Kết quả: ${targetDice.join(' - ')}`) : 'Đang lắc xúc xắc...'}
      </div>
    </div>
  );
}

export function CardEffectOverlay({
  fx,
  stageOnly = false,
  suppressDefaultShowcase = false,
}: {
  fx: CardEffectFx | null;
  stageOnly?: boolean;
  suppressDefaultShowcase?: boolean;
}) {
  const [cardNameStyle] = useCardNameStyle();
  if (!fx) return null;

  const isStageEffect =
    fx.effect === 'gambleDice' || fx.effect === 'gambleCoin' || fx.effect === 'rpsDuel';
  if (stageOnly && !isStageEffect) {
    return null;
  }

  const meta = EFFECT_VISUALS[fx.effect];
  const segments: { path: string; impact: FxPoint }[] = [];

  if (!stageOnly) {
    if (fx.effect === 'garbage' || fx.effect === 'potluck') {
      for (const pt of fx.targetPts) {
        segments.push({ path: buildCurvePath(pt, fx.deckPt), impact: pt });
      }
    } else if (fx.effect === 'feedDead' && fx.targetPts.length > 0) {
      const deadPt = fx.targetPts[0];
      for (const pt of fx.targetPts.slice(1)) {
        segments.push({ path: buildCurvePath(pt, deadPt), impact: pt });
      }
      segments.push({ path: buildCurvePath(fx.fromPt, deadPt), impact: deadPt });
    } else if (fx.effect === 'drawBottom') {
      segments.push({
        path: buildCurvePath(fx.deckPt, fx.fromPt),
        impact: fx.deckPt,
      });
    } else if (fx.effect === 'five') {
      segments.push({
        path: buildCurvePath(fx.discardPt, fx.fromPt),
        impact: fx.discardPt,
      });
    } else if (
      fx.effect === 'future' ||
      fx.effect === 'shuffle' ||
      fx.effect === 'swapTopBottom' ||
      fx.effect === 'bury' ||
      fx.effect === 'digDeeper'
    ) {
      segments.push({
        path: buildCurvePath(fx.fromPt, fx.deckPt),
        impact: fx.deckPt,
      });
    } else if (fx.effect === 'catomicBomb') {
      segments.push({
        path: buildCurvePath(fx.fromPt, fx.deckPt),
        impact: fx.deckPt,
      });
      for (const pt of fx.targetPts) {
        segments.push({ path: buildCurvePath(fx.deckPt, pt), impact: pt });
      }
    } else if (fx.effect === 'clairvoyance') {
      const bomberPt = fx.targetPts[0] ?? fx.deckPt;
      segments.push({ path: buildCurvePath(fx.fromPt, bomberPt), impact: bomberPt });
      segments.push({ path: buildCurvePath(bomberPt, fx.deckPt), impact: fx.deckPt });
    } else {
      for (const pt of fx.targetPts) {
        if (Math.hypot(pt.x - fx.fromPt.x, pt.y - fx.fromPt.y) > 28) {
          segments.push({ path: buildCurvePath(fx.fromPt, pt), impact: pt });
        } else {
          segments.push({ path: '', impact: pt });
        }
      }
    }
  }

  return (
    <div
      key={fx.id}
      className="card-fx-overlay"
      style={{ '--fx-color': meta.color } as CSSProperties}
      aria-hidden="true"
    >
      {!stageOnly && (
        <>
          <svg className="card-fx-svg">
            {segments.map(
              (seg, idx) =>
                seg.path && (
                  <path key={idx} className="card-fx-beam" d={seg.path} />
                ),
            )}
          </svg>

          {segments.map((seg, idx) => (
            <div
              key={idx}
              className="card-fx-impact"
              style={{ left: seg.impact.x, top: seg.impact.y }}
            >
              <span className="card-fx-impact-icon">{meta.icon}</span>
            </div>
          ))}

          {fx.effect === 'reverse' && (
            <div
              className="card-fx-vortex"
              style={{ left: fx.deckPt.x, top: fx.deckPt.y }}
            >
              <span>🔄</span>
            </div>
          )}

          {fx.effect === 'ritual' && (
            <div
              className="card-fx-ritual-ring"
              style={{ left: fx.deckPt.x, top: fx.deckPt.y }}
            >
              <span>🕯️</span>
            </div>
          )}
        </>
      )}

      {fx.effect === 'gambleDice' && fx.fxMeta?.dice && fx.fxMeta.dice.length > 0 && (
        <DiceRollStage fx={fx} nameStyle={cardNameStyle} />
      )}

      {fx.effect === 'gambleCoin' && fx.fxMeta?.coin && (
        <div
          className={`card-fx-gamble-stage ${fx.fxMeta.coin === 'heads' ? 'is-win' : 'is-lose'}`}
        >
          <div className={`card-fx-coin ${fx.fxMeta.coin === 'heads' ? 'coin-heads' : 'coin-tails'}`}>
            <span>{fx.fxMeta.coin === 'heads' ? '👑 NGỬA' : '💀 SẤP'}</span>
          </div>
        </div>
      )}

      {fx.effect === 'rpsDuel' && fx.fxMeta?.rps && (
        <div
          className={`card-fx-gamble-stage ${fx.fxMeta.rps.tie ? '' : fx.fxMeta.won ? 'is-win' : 'is-lose'}`}
        >
          <div className="card-fx-rps-clash">
            <span className="card-fx-rps-hand">{RPS_ICON[fx.fxMeta.rps.a]}</span>
            <span className="card-fx-rps-vs">VS</span>
            <span className="card-fx-rps-hand">{RPS_ICON[fx.fxMeta.rps.b]}</span>
          </div>
        </div>
      )}

      {!stageOnly && !suppressDefaultShowcase && (fx.effect === 'nope' || fx.effect === 'nopeBlocked') && (
        <div className={`card-fx-stamp ${fx.effect}`}>
          {fx.effect === 'nope' ? '🚫 KHÔNG!' : '❌ BỊ CHẶN!'}
        </div>
      )}

      {!stageOnly && !suppressDefaultShowcase && fx.cardType && (
        <div className="card-fx-showcase">
          <PlayingCard card={{ id: -fx.id, type: fx.cardType }} />
        </div>
      )}

      {!stageOnly && !suppressDefaultShowcase && (
        <div className="card-fx-callout">{formatCallout(fx, cardNameStyle)}</div>
      )}
    </div>
  );
}
