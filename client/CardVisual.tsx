import { memo, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  CARD_DEFINITIONS,
  CARD_ROLE_STYLES,
  EXTENSION_BADGES,
  type CardDefinition,
  type CardRole,
} from '../shared/cardRoles.ts';
import { CARD_CATALOG, CARD_NAMES } from '../shared/cards.ts';
import type { Card, CardType } from '../shared/types.ts';
import { CARD_ENGLISH_NAMES, getCardName, useCardNameStyle } from './cardNaming.ts';
import { AVAILABLE_CARD_IMAGES } from './generatedCardImages.ts';

export {
  CARD_DEFINITIONS,
  CARD_ROLE_STYLES,
  EXTENSION_BADGES,
  type CardDefinition,
  type CardRole,
};

export const CARD_HINTS: Record<CardType, string> = Object.fromEntries(
  (Object.keys(CARD_DEFINITIONS) as CardType[]).map((type) => [
    type,
    CARD_DEFINITIONS[type].shortDesc,
  ]),
) as Record<CardType, string>;

export const CARD_ROLE_LABELS: Record<CardType, string> = Object.fromEntries(
  (Object.keys(CARD_DEFINITIONS) as CardType[]).map((type) => [
    type,
    CARD_ROLE_STYLES[CARD_DEFINITIONS[type].role].label,
  ]),
) as Record<CardType, string>;

interface CardMeta {
  icon: string;
  badge: string;
  accent: string;
  role: CardRole;
  foil?: boolean;
}

const SPECIAL_FOIL_ROLES = new Set<CardRole>([
  'bomb',
  'trap',
  'environment',
  'noDefuse',
  'lowHand',
  'gamble',
  'ritual',
  'dawn',
  'dusk',
]);
const SPECIAL_FOIL_TYPES = new Set<CardType>([
  'defuse',
  'nope',
  'zombieKitten',
  'streaking',
  'superSkip',
  'towerOfPower',
  'counterNope',
  'reflect',
  'divinePower',
  'lowHandDefuse',
  'lowHandNope',
  'noDefuseNope',
  'noDefuseRescue',
]);

export const CARD_META: Record<CardType, CardMeta> = Object.fromEntries(
  (Object.keys(CARD_DEFINITIONS) as CardType[]).map((type) => {
    const def = CARD_DEFINITIONS[type];
    const roleStyle = CARD_ROLE_STYLES[def.role];
    return [
      type,
      {
        icon: roleStyle.icon,
        badge: def.cornerBadge ?? roleStyle.label,
        accent: roleStyle.accent,
        role: def.role,
        foil: SPECIAL_FOIL_ROLES.has(def.role) || SPECIAL_FOIL_TYPES.has(type),
      },
    ];
  }),
) as Record<CardType, CardMeta>;

const missingCardImages = new Set<CardType>();

type MediaFlagStore = {
  value: boolean;
  listeners: Set<() => void>;
  init: () => void;
};

function createMediaStore(query: string): { subscribe: (cb: () => void) => () => void; get: () => boolean } {
  let initialized = false;
  const store: MediaFlagStore = {
    value: false,
    listeners: new Set(),
    init() {
      if (initialized || typeof window === 'undefined' || !window.matchMedia) return;
      initialized = true;
      const mq = window.matchMedia(query);
      store.value = mq.matches;
      const onChange = () => {
        if (store.value !== mq.matches) {
          store.value = mq.matches;
          store.listeners.forEach((cb) => cb());
        }
      };
      mq.addEventListener?.('change', onChange);
    },
  };
  return {
    get() {
      store.init();
      return store.value;
    },
    subscribe(cb: () => void) {
      store.init();
      store.listeners.add(cb);
      return () => {
        store.listeners.delete(cb);
      };
    },
  };
}

const coarsePointerStore = createMediaStore('(pointer: coarse)');
const mobileTouchStore = createMediaStore('(pointer: coarse), (max-width: 640px)');
const reducedMotionStore = createMediaStore('(prefers-reduced-motion: reduce)');

function RoleCardArtwork({ type }: { type: CardType }) {
  const def = CARD_DEFINITIONS[type];
  const roleStyle = CARD_ROLE_STYLES[def.role];
  const stroke = roleStyle.accent;
  const fill = roleStyle.surfaceHighlight;
  const innerFill = roleStyle.surfaceBg;

  switch (def.role) {
    case 'bomb':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="36" r="17" fill="#09090B" stroke="#A1A1AA" strokeWidth="2.8" />
          <path d="M40 20 Q47 11 54 14" stroke="#FBBF24" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <circle cx="54" cy="14" r="3.5" fill="#FDE047" />
          <circle cx="26" cy="34" r="2.6" fill="#FFFFFF" />
          <circle cx="38" cy="34" r="2.6" fill="#FFFFFF" />
          <path d="M25 43 L29 40 L32 43 L35 40 L39 43" stroke="#E4E4E7" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'trap':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="32,8 56,32 32,56 8,32" fill={fill} stroke={stroke} strokeWidth="2.8" />
          <path d="M21 26 L27 32 L21 38 M43 26 L37 32 L43 38" stroke="#FFFFFF" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="32" r="4" fill={stroke} />
        </svg>
      );
    case 'defense':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M32 8 L52 16 V32 C52 45 43 53 32 57 C21 53 12 45 12 32 V16 Z" fill={fill} stroke={stroke} strokeWidth="3" />
          <path d="M22 33 L29 40 L43 24" stroke="#FFFFFF" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'escape':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="23" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <path d="M18 32 H39 M31 22 L44 32 L31 42" stroke="#FFFFFF" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'attack':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="23" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <path d="M18 46 L46 18 M36 18 H46 V28" stroke="#FFFFFF" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M21 23 L41 43" stroke={stroke} strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'intel':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M8 32 Q32 10 56 32 Q32 54 8 32 Z" fill={fill} stroke={stroke} strokeWidth="3" />
          <circle cx="32" cy="32" r="9" fill="#FFFFFF" />
          <circle cx="32" cy="32" r="4.5" fill={innerFill} />
        </svg>
      );
    case 'steal':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="32,8 55,22 55,44 32,56 9,44 9,22" fill={fill} stroke={stroke} strokeWidth="2.8" />
          <text x="32" y="40" textAnchor="middle" fontSize="24">{roleStyle.icon}</text>
        </svg>
      );
    case 'environment':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="23" fill={fill} stroke={stroke} strokeWidth="2.5" strokeDasharray="5 3" />
          <path d="M16 25 H48 M21 25 V47 M43 25 V47 M14 25 L32 13 L50 25" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'noDefuse':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="23" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <path d="M33 13 C41 21 44 27 44 34 C44 43 38 49 32 49 C25 49 20 43 20 35 C20 29 24 23 28 20 C27 25 30 28 33 27 C31 22 32 18 33 13 Z" fill="#FFFFFF" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'lowHand':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <polygon points="32,8 55,32 32,56 9,32" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <path d="M35 14 L21 34 H32 L29 50 L43 30 H32 Z" fill="#FFFFFF" />
        </svg>
      );
    case 'gamble':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="gambleHalf" x1="0" y1="0" x2="1" y2="1">
              <stop offset="48%" stopColor="#DC2626" />
              <stop offset="52%" stopColor="#18181B" />
            </linearGradient>
          </defs>
          <rect x="12" y="12" width="40" height="40" rx="10" fill="url(#gambleHalf)" stroke="#FACC15" strokeWidth="2.6" />
          <line x1="15" y1="49" x2="49" y2="15" stroke="#FACC15" strokeWidth="2" />
          <circle cx="24" cy="24" r="3" fill="#FFFFFF" />
          <circle cx="40" cy="40" r="3" fill="#FFFFFF" />
          <circle cx="24" cy="40" r="2.6" fill="#FDE047" />
        </svg>
      );
    case 'ritual':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="diamondPrism" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#67E8F9" />
              <stop offset="45%" stopColor="#E0F2FE" />
              <stop offset="75%" stopColor="#F9A8D4" />
              <stop offset="100%" stopColor="#FEF08A" />
            </linearGradient>
          </defs>
          <polygon points="20,14 44,14 55,28 32,53 9,28" fill="url(#diamondPrism)" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
          <polyline points="9,28 55,28" stroke="#FFFFFF" strokeWidth="1.8" fill="none" />
          <polyline points="20,14 25,28 32,53 39,28 44,14" stroke="rgba(30,27,75,0.55)" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
          <polygon points="25,28 32,14 39,28" fill="rgba(255,255,255,0.45)" />
        </svg>
      );
    case 'dawn':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="dawnSunGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <path d="M12 42 H52" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
          <path d="M18 42 A14 14 0 0 1 46 42 Z" fill="url(#dawnSunGrad)" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M32 13 V21 M16 21 L21 26 M48 21 L43 26 M9 33 H16 M48 33 H55" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M22 49 H42" stroke="#FDBA74" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'dusk':
      return (
        <svg className="card-svg" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="duskMoonGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0E7FF" />
              <stop offset="60%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <path
            d="M39 14 C27 16 20 27 22 39 C24 47 32 52 42 50 C34 47 30 39 31 30 C32 23 35 17 39 14 Z"
            fill="url(#duskMoonGrad)"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="46" cy="22" r="2.6" fill="#FDE68A" />
          <circle cx="50" cy="34" r="1.9" fill="#C7D2FE" />
          <circle cx="17" cy="20" r="1.8" fill="#E0E7FF" />
        </svg>
      );
  }
}

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  compact?: boolean;
  zoom?: boolean;
  playable?: boolean;
  interactive3D?: boolean;
  disabled?: boolean;
  disableTooltip?: boolean;
  onClick?: () => void;
  onClickCard?: (cardId: number) => void;
  onDoubleClick?: () => void;
  onDoubleClickCard?: (card: Card) => void;
}

export const PlayingCard = memo(function PlayingCard({
  card,
  selected = false,
  compact = false,
  zoom = false,
  playable = false,
  interactive3D = false,
  disabled = false,
  disableTooltip = false,
  onClick,
  onClickCard,
  onDoubleClick,
  onDoubleClickCard,
}: PlayingCardProps) {
  const [imgFailed, setImgFailed] = useState(
    () => !AVAILABLE_CARD_IMAGES.has(card.type) || missingCardImages.has(card.type),
  );
  const [longPressTooltip, setLongPressTooltip] = useState(false);
  const [tooltipPlacement, setTooltipPlacement] = useState('');
  const [compactAnchorRect, setCompactAnchorRect] = useState<DOMRect | null>(null);
  const [isCoarsePointer, setIsCoarsePointer] = useState(() => coarsePointerStore.get());
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const tiltRectRef = useRef<DOMRect | null>(null);
  const tiltRafRef = useRef<number>(0);
  const tiltPendingRef = useRef<{ x: number; y: number } | null>(null);
  const [nameStyle] = useCardNameStyle();

  const def = CARD_DEFINITIONS[card.type];
  const roleStyle = CARD_ROLE_STYLES[def.role];
  const extBadge = EXTENSION_BADGES[def.extension];
  const displayName = getCardName(card.type, nameStyle);
  const meta = CARD_META[card.type];
  const tiltEnabled = interactive3D && !compact && !isCoarsePointer;
  const hasClickAction = Boolean(onClick || onClickCard);
  const handleDoubleClickAction = onDoubleClickCard
    ? () => onDoubleClickCard(card)
    : onDoubleClick;

  useEffect(() => coarsePointerStore.subscribe(() => setIsCoarsePointer(coarsePointerStore.get())), []);

  useEffect(() => {
    setImgFailed(!AVAILABLE_CARD_IMAGES.has(card.type) || missingCardImages.has(card.type));
    setCompactAnchorRect(null);
  }, [card.id, card.type]);

  useEffect(() => {
    if (!compactAnchorRect || typeof window === 'undefined') return;
    const clear = () => setCompactAnchorRect(null);
    window.addEventListener('scroll', clear, true);
    return () => window.removeEventListener('scroll', clear, true);
  }, [compactAnchorRect]);

  useEffect(() => {
    return () => {
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
      if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  function clearTouchTimer() {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  }

  function handleTouchStart() {
    if (compact || zoom || mobileTouchStore.get()) return;
    clearTouchTimer();
    touchTimerRef.current = setTimeout(() => {
      setLongPressTooltip(true);
    }, 420);
  }

  function handleTouchEndOrCancel() {
    clearTouchTimer();
    if (longPressTooltip) {
      setLongPressTooltip(false);
    }
  }

  function handleMouseMove(e: MouseEvent<HTMLElement>) {
    if (!tiltEnabled || !faceRef.current || reducedMotionStore.get()) return;
    const rect = tiltRectRef.current ?? (tiltRectRef.current = e.currentTarget.getBoundingClientRect());
    if (rect.width <= 0 || rect.height <= 0) return;
    tiltPendingRef.current = { x: e.clientX, y: e.clientY };
    if (tiltRafRef.current) return;
    tiltRafRef.current = requestAnimationFrame(() => {
      tiltRafRef.current = 0;
      const el = faceRef.current;
      const pt = tiltPendingRef.current;
      const box = tiltRectRef.current;
      if (!el || !pt || !box || box.width <= 0 || box.height <= 0) return;
      const nx = (pt.x - box.left) / box.width - 0.5;
      const ny = (pt.y - box.top) / box.height - 0.5;
      el.style.setProperty('--tilt-rx', `${(-ny * 15).toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${(nx * 17).toFixed(2)}deg`);
      el.style.setProperty('--glare-x', `${((nx + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${((ny + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-op', '1');
    });
  }

  function updateTooltipPlacement(el: HTMLElement) {
    if (compact || zoom || isCoarsePointer || typeof window === 'undefined') return;
    const rect = tiltRectRef.current ?? (tiltRectRef.current = el.getBoundingClientRect());
    const containerRight = Math.min(
      window.innerWidth,
      el.closest('.game-main-col')?.getBoundingClientRect().right ?? window.innerWidth,
    );
    const centerX = rect.left + rect.width / 2;
    const nextClasses: string[] = [];
    if (centerX < 150) nextClasses.push('align-left');
    else if (containerRight - centerX < 150) nextClasses.push('align-right');
    if (rect.top < 220) nextClasses.push('place-bottom');
    setTooltipPlacement(nextClasses.join(' '));
  }

  function openCompactTooltip(el: HTMLElement) {
    if (!compact || zoom || disableTooltip || isCoarsePointer) return;
    setCompactAnchorRect(el.getBoundingClientRect());
  }

  function closeCompactTooltip() {
    setCompactAnchorRect(null);
  }

  function handleMouseLeave() {
    setLongPressTooltip(false);
    closeCompactTooltip();
    tiltRectRef.current = null;
    tiltPendingRef.current = null;
    if (tiltRafRef.current) {
      cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = 0;
    }
    if (!tiltEnabled || !faceRef.current) return;
    const el = faceRef.current;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--glare-op', '0');
  }

  const classes = [
    'card-btn',
    `card-type-${card.type}`,
    selected ? 'selected' : '',
    compact ? 'compact' : '',
    zoom ? 'zoom' : '',
    playable ? 'playable' : '',
    meta.foil ? 'has-foil' : '',
    longPressTooltip ? 'tooltip-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const cardStyle = {
    '--card-accent': roleStyle.accent,
    '--card-surface': roleStyle.surfaceBg,
    '--card-surface-hi': roleStyle.surfaceHighlight,
    '--card-border': roleStyle.borderColor,
    '--card-text': roleStyle.textColor,
    '--card-subtext': roleStyle.subTextColor,
    '--card-badge-bg': roleStyle.badgeBg,
    '--card-badge-text': roleStyle.badgeText,
    '--card-desc-bg': roleStyle.descBg,
  } as CSSProperties;

  const isFaceUpImploding = card.type === 'imploding' && Boolean(card.faceUp);
  const isFaceDownImploding = card.type === 'imploding' && card.faceUp === false;
  const roleLabel = isFaceUpImploding
    ? 'BOM NGỬA · NỔ'
    : isFaceDownImploding
      ? 'BOM ÚP · AN TOÀN'
      : roleStyle.label;

  const hasCardArt = !imgFailed;

  const faceContent = (
    <div ref={faceRef} className="card-face">
      {meta.foil && <div className="card-foil-layer" aria-hidden="true" />}
      {tiltEnabled && <div className="card-glare" aria-hidden="true" />}

      <div className="card-corner-index" aria-hidden="true">
        <span className="card-corner-stripe" />
        <span className="card-corner-icon">{roleStyle.icon}</span>
        {def.cornerBadge && (
          <span className="card-corner-sub">{def.cornerBadge}</span>
        )}
      </div>

      <div className="card-title-bar">
        <span className="card-name">{displayName}</span>
        {isFaceUpImploding ? (
          <span className="card-badge-pill danger">⚠️ NGỬA</span>
        ) : isFaceDownImploding ? (
          <span className="card-badge-pill warn">🔒 ÚP</span>
        ) : (
          card.marked && <span className="card-badge-pill warn">👁️ DẤU</span>
        )}
        <span
          className="card-ext-mark"
          title={`Gói: ${extBadge.label}`}
          aria-hidden="true"
        >
          {extBadge.icon}
        </span>
      </div>

      <div className={`card-art-frame ${hasCardArt ? 'has-card-art' : ''}`.trim()}>
        <div className="card-art-backdrop" aria-hidden="true" />
        <div className="card-art-wrap">
          {hasCardArt ? (
            <img
              className="card-img"
              src={`/cards/${card.type}.webp`}
              alt={displayName}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => {
                missingCardImages.add(card.type);
                setImgFailed(true);
              }}
            />
          ) : (
            <RoleCardArtwork type={card.type} />
          )}
        </div>
        <span className="card-role-tag">{roleLabel}</span>
      </div>

      {!compact && (
        <div className="card-desc-box">
          <span className="card-sub">{def.shortDesc}</span>
        </div>
      )}
    </div>
  );

  const useCompactPortal = compact && !zoom && !disableTooltip && !isCoarsePointer;
  const tooltipContent = !compact && !zoom && !disableTooltip && (
    <CardRulesTooltipBox
      cardType={card.type}
      open={longPressTooltip}
      className={tooltipPlacement}
    />
  );
  const compactPortalTooltip =
    useCompactPortal && compactAnchorRect ? (
      <PortalCardRulesTooltip cardType={card.type} anchorRect={compactAnchorRect} />
    ) : null;

  if (!hasClickAction) {
    return (
      <div
        className={classes}
        data-card-role={def.role}
        style={cardStyle}
        onDoubleClick={handleDoubleClickAction}
        onMouseEnter={(e) => {
          updateTooltipPlacement(e.currentTarget);
          openCompactTooltip(e.currentTarget);
        }}
        onFocus={(e) => {
          updateTooltipPlacement(e.currentTarget);
          openCompactTooltip(e.currentTarget);
        }}
        onMouseLeave={closeCompactTooltip}
        onBlur={closeCompactTooltip}
        onTouchStart={handleTouchStart}
        onTouchMove={clearTouchTimer}
        onTouchEnd={handleTouchEndOrCancel}
        onTouchCancel={handleTouchEndOrCancel}
        title={
          handleDoubleClickAction && !useCompactPortal
            ? `${displayName} — Click đúp để phóng to`
            : undefined
        }
      >
        {faceContent}
        {tooltipContent}
        {compactPortalTooltip}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={classes}
      data-card-role={def.role}
      style={cardStyle}
      disabled={disabled}
      onClick={() => {
        closeCompactTooltip();
        if (onClickCard) onClickCard(card.id);
        else onClick?.();
      }}
      onDoubleClick={handleDoubleClickAction}
      onMouseEnter={(e) => {
        if (tiltEnabled) {
          tiltRectRef.current = e.currentTarget.getBoundingClientRect();
        }
        updateTooltipPlacement(e.currentTarget);
        openCompactTooltip(e.currentTarget);
      }}
      onFocus={(e) => {
        updateTooltipPlacement(e.currentTarget);
        openCompactTooltip(e.currentTarget);
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={clearTouchTimer}
      onTouchEnd={handleTouchEndOrCancel}
      onTouchCancel={handleTouchEndOrCancel}
      onMouseMove={tiltEnabled ? handleMouseMove : undefined}
      onMouseLeave={handleMouseLeave}
      onBlur={closeCompactTooltip}
      title={
        handleDoubleClickAction && !useCompactPortal
          ? `${displayName} — ${def.shortDesc} (Click đúp để phóng to)`
          : undefined
      }
    >
      {faceContent}
      {tooltipContent}
      {compactPortalTooltip}
    </button>
  );
});

export function CardRulesTooltipBox({
  cardType,
  open = false,
  className = '',
  style,
}: {
  cardType: CardType;
  open?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const [nameStyle] = useCardNameStyle();
  const def = CARD_DEFINITIONS[cardType];
  const roleStyle = CARD_ROLE_STYLES[def.role];
  const extBadge = EXTENSION_BADGES[def.extension];
  const displayName = getCardName(cardType, nameStyle);

  return (
    <div
      className={`card-rules-tooltip ${open ? 'is-open' : ''} ${className}`.trim()}
      style={{ '--card-border': roleStyle.borderColor, ...style } as CSSProperties}
      role="tooltip"
    >
      <div className="card-tooltip-head">
        <span>
          {roleStyle.icon} <strong>{displayName}</strong>
        </span>
        <span className="card-tooltip-ext" title={`Gói: ${extBadge.label}`}>
          {extBadge.icon}
        </span>
      </div>
      <p className="card-tooltip-main">{def.tooltipRules[0]}</p>
      {def.tooltipRules.slice(1).map((rule, i) => (
        <p key={i} className="card-tooltip-note">
          ↳ {rule}
        </p>
      ))}
      {def.tags.length > 0 && (
        <div className="card-tooltip-tags">
          {def.tags.map((tag) => (
            <span key={tag} className="card-tooltip-tag">
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function PortalCardRulesTooltip({
  cardType,
  anchorRect,
}: {
  cardType: CardType;
  anchorRect: DOMRect;
}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  const width = 220;
  const left = Math.max(
    12,
    Math.min(
      window.innerWidth - width - 12,
      anchorRect.left + anchorRect.width / 2 - width / 2,
    ),
  );
  const placeAbove = anchorRect.top >= 190;
  const posStyle: CSSProperties = placeAbove
    ? {
        left,
        bottom: Math.max(12, window.innerHeight - anchorRect.top + 8),
        top: 'auto',
      }
    : {
        left,
        top: Math.min(window.innerHeight - 120, anchorRect.bottom + 8),
        bottom: 'auto',
      };

  return createPortal(
    <CardRulesTooltipBox
      cardType={cardType}
      open
      className="card-rules-tooltip--floating"
      style={posStyle}
    />,
    document.body,
  );
}

const EXPANSION_NAMES: Record<string, string> = {
  base: 'Bản Cơ Bản',
  imploding: 'Mèo Nổ Đảo Chiều',
  streaking: 'Mèo Cảm Tử',
  barking: 'Vương Miện & Tương Tác',
  zombie: 'Mèo Xác Sống',
  custom: 'Võ Lâm Custom',
  trap: 'Gói Bẫy Rút',
  noDefuse: 'Gói Tuyệt Cảnh',
  lowHand: 'Gói Tàn Thủ',
  ritual: 'Gói Nghi Thức',
  gamble: 'Gói Đỏ Đen',
  environment: 'Gói Môi Trường',
  dawn: 'Gói Hửng Đông',
  dusk: 'Gói Chạng Vạng',
};

export function CardZoomModal({
  card,
  onClose,
}: {
  card: Card | null;
  onClose: () => void;
}) {
  const [nameStyle] = useCardNameStyle();

  useEffect(() => {
    if (!card) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, onClose]);

  if (!card) return null;
  const entry = CARD_CATALOG.find((e) => e.type === card.type);
  const def = CARD_DEFINITIONS[card.type];
  const roleStyle = CARD_ROLE_STYLES[def.role];
  const extBadge = EXTENSION_BADGES[def.extension];
  const displayName = getCardName(card.type, nameStyle);
  const altLabel =
    nameStyle === 'classic' ? `Võ Lâm: ${CARD_NAMES[card.type]}` : CARD_ENGLISH_NAMES[card.type];
  const roleLabel =
    card.type === 'imploding'
      ? card.faceUp
        ? 'BOM NGỬA · NỔ NGAY'
        : 'BOM ÚP · AN TOÀN LẦN 1'
      : roleStyle.label;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết lá bài ${displayName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-box card-zoom-modal">
        <div className="modal-header">
          <div className="card-zoom-header-title">
            <span aria-hidden="true">{roleStyle.icon}</span>
            <h3 style={{ margin: 0 }}>{displayName}</h3>
            {entry && (
              <span className="badge badge-host">
                {extBadge.icon} {EXPANSION_NAMES[entry.expansion] ?? entry.expansion}
              </span>
            )}
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            ✕ Đóng
          </button>
        </div>

        <div className="card-zoom-layout">
          <div className="card-zoom-preview">
            <PlayingCard card={card} zoom interactive3D />
          </div>
          <div className="card-zoom-info">
            <div className="card-zoom-badges">
              <span
                className="card-role-tag"
                style={{
                  background: roleStyle.badgeBg,
                  color: roleStyle.badgeText,
                  borderColor: roleStyle.borderColor,
                }}
              >
                {roleStyle.icon} {roleLabel}
              </span>
              <span className="card-zoom-eng">{altLabel}</span>
              {def.tags.map((tag) => (
                <span key={tag} className="card-zoom-tag">
                  {tag}
                </span>
              ))}
              {card.type === 'imploding' && (
                <span className={`badge ${card.faceUp ? 'badge-off' : 'badge-host'}`}>
                  {card.faceUp
                    ? '⚠️ Đang lật ngửa (rút trúng là nổ!)'
                    : '🔒 Đang úp (rút lần đầu sẽ lật ngửa chứ chưa nổ)'}
                </span>
              )}
            </div>

            <div className="card-zoom-block card-zoom-detail-box">
              <div className="card-zoom-label">⚡ Chức năng</div>
              <div className="card-zoom-summary">{def.tooltipRules[0]}</div>
              {def.tooltipRules.slice(1).map((rule, idx) => (
                <p key={idx} className="card-zoom-note">
                  ↳ {rule}
                </p>
              ))}
            </div>

            {entry && entry.detail.trim() && entry.detail.trim() !== def.tooltipRules[0] && (
              <details className="card-zoom-more">
                <summary>Xem giải thích đầy đủ</summary>
                <p className="card-zoom-detail">{entry.detail}</p>
              </details>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
