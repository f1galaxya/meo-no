import { type CSSProperties, useEffect, useRef } from 'react';
import { CARD_DEFINITIONS, CARD_ROLE_STYLES } from '../shared/cardRoles.ts';
import type { CardType } from '../shared/types.ts';
import { getCardName, useCardNameStyle } from './cardNaming.ts';
import { playCutsceneSound } from './sound.ts';
import {
  type BackdropMotif,
  type FullScreenCutsceneSpec,
  generateLightningPolyline,
  getCutscenePhase,
  getCutsceneSpec,
} from './stage3d/cutsceneCatalog.ts';

export interface SkillCutsceneRequest {
  id: number;
  cardType: CardType;
  actorName: string;
  targetName?: string;
  stampText?: string;
}

export interface SkillCutsceneOverlayProps {
  request: SkillCutsceneRequest | null;
  muted: boolean;
  onComplete: () => void;
}

export type CutsceneMode = 'major' | 'all' | 'off';

const CUTSCENE_MODE_KEY = 'meo-no:cutsceneMode';

const MAJOR_CUTSCENE_CARDS = new Set<CardType>([
  'exploding',
  'imploding',
  'megaBomb',
  'defuse',
  'zombieKitten',
  'luckyDefuse',
  'sacrificeDefuse',
  'lowHandDefuse',
  'noDefuseRescue',
  'attack',
  'targetedAttack',
  'personalAttack',
  'attackDead',
  'noDefuseAttack',
  'lowHandAttack',
  'superSkip',
  'lowHandSkip',
  'catomicBomb',
  'heavenlyInferno',
  'countdown',
  'mulliganAll',
  'buryAllDefuses',
  'reflect',
  'lowHandNope',
  'noDefuseNope',
  'counterNope',
  'divinePower',
  'barking',
  'graveRobber',
  'envBottomDraw',
  'envOpenTop',
  'envSilentValley',
  'envFrozenSanctum',
  'envHandLimit',
  'envShuffleOnDraw',
  'envDiscardTax',
  'envTripleDraw',
  'envEndlessDungeon',
  'massRevive',
  'rpsAllIn',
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
  'gambleBronzeAllIn',
  'gambleSilverAllIn',
  'gambleDefuseCoin',
  'gambleDiceDuel',
]);

export function loadCutsceneMode(): CutsceneMode {
  try {
    const raw = localStorage.getItem(CUTSCENE_MODE_KEY);
    if (raw === 'all' || raw === 'major' || raw === 'off') return raw;
  } catch {
    // ignore storage errors
  }
  return 'major';
}

export function saveCutsceneMode(mode: CutsceneMode): void {
  try {
    localStorage.setItem(CUTSCENE_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function shouldPlayLiveCutscene(cardType: CardType, mode: CutsceneMode): boolean {
  if (mode === 'off') return false;
  if (mode === 'all') return true;
  return MAJOR_CUTSCENE_CARDS.has(cardType);
}

/** All 86 cards now have a bespoke full-screen cutscene. */
export function hasFullScreenCutscene(_cardType: CardType): boolean {
  return true;
}

interface PerimeterBoltSpec {
  start: [number, number];
  end: [number, number];
  branchAt: number;
  branchEnd: [number, number];
  color: string;
}

function buildPerimeterBolts(w: number, h: number, c1: string, c2: string): PerimeterBoltSpec[] {
  return [
    { start: [w * 0.08, 0], end: [w * 0.24, h * 0.34], branchAt: 0.45, branchEnd: [w * 0.12, h * 0.28], color: c1 },
    { start: [w * 0.26, 0], end: [w * 0.38, h * 0.28], branchAt: 0.55, branchEnd: [w * 0.47, h * 0.19], color: c2 },
    { start: [w * 0.74, 0], end: [w * 0.62, h * 0.31], branchAt: 0.5, branchEnd: [w * 0.54, h * 0.21], color: c1 },
    { start: [w * 0.92, 0], end: [w * 0.78, h * 0.36], branchAt: 0.45, branchEnd: [w * 0.89, h * 0.29], color: c1 },
    { start: [0, h * 0.14], end: [w * 0.28, h * 0.3], branchAt: 0.6, branchEnd: [w * 0.18, h * 0.44], color: c1 },
    { start: [0, h * 0.52], end: [w * 0.31, h * 0.48], branchAt: 0.5, branchEnd: [w * 0.19, h * 0.65], color: c2 },
    { start: [0, h * 0.86], end: [w * 0.25, h * 0.68], branchAt: 0.55, branchEnd: [w * 0.12, h * 0.56], color: c1 },
    { start: [w, h * 0.16], end: [w * 0.72, h * 0.32], branchAt: 0.55, branchEnd: [w * 0.83, h * 0.46], color: c1 },
    { start: [w, h * 0.54], end: [w * 0.69, h * 0.49], branchAt: 0.5, branchEnd: [w * 0.8, h * 0.66], color: c2 },
    { start: [w, h * 0.85], end: [w * 0.74, h * 0.67], branchAt: 0.5, branchEnd: [w * 0.88, h * 0.57], color: c1 },
    { start: [w * 0.14, h], end: [w * 0.34, h * 0.73], branchAt: 0.5, branchEnd: [w * 0.21, h * 0.8], color: c1 },
    { start: [w * 0.86, h], end: [w * 0.66, h * 0.72], branchAt: 0.52, branchEnd: [w * 0.79, h * 0.81], color: c1 },
    { start: [w * 0.04, 8], end: [w * 0.96, 10], branchAt: 0.5, branchEnd: [w * 0.5, h * 0.14], color: c2 },
    { start: [w * 0.04, h - 8], end: [w * 0.96, h - 10], branchAt: 0.5, branchEnd: [w * 0.5, h * 0.86], color: c1 },
  ];
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  width: number,
  color: string,
  alpha: number,
  blur: number,
): void {
  if (pts.length < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (blur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
  ctx.restore();
}

function drawLightningStormMotif(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsedSec: number,
  phase: 'ascent' | 'charge' | 'unleash' | 'outro',
  phaseProgress: number,
  fade: number,
  spec: FullScreenCutsceneSpec,
  reducedMotion: boolean,
  isMobile: boolean,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  const rainCount = reducedMotion || isMobile ? 24 : 64;
  const rainSpeed = reducedMotion ? 0 : elapsedSec * 1850;
  for (let i = 0; i < rainCount; i++) {
    const sx = ((i * 197 + 53) % 1000) / 1000;
    const sy = ((i * 389 + 17) % 1000) / 1000;
    const rx = ((sx * w - rainSpeed * 0.32) % w + w) % w;
    const ry = ((sy * h + rainSpeed) % h + h) % h;
    const len = 28 + (i % 5) * 14;
    ctx.strokeStyle = i % 4 === 0 ? spec.primaryCss : spec.secondaryCss;
    ctx.globalAlpha = (i % 4 === 0 ? 0.36 : 0.2) * fade;
    ctx.lineWidth = i % 5 === 0 ? 2 : 1.15;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - len * 0.34, ry + len);
    ctx.stroke();
  }
  ctx.restore();

  const bolts = buildPerimeterBolts(w, h, spec.primaryCss, spec.secondaryCss);
  const activeCount = phase === 'ascent' ? 5 : phase === 'charge' ? 10 : bolts.length;
  const tick = reducedMotion ? 7 : Math.floor(elapsedSec * 22);
  const alpha =
    phase === 'ascent' ? 0.5 + phaseProgress * 0.35 : phase === 'charge' ? 0.85 : phase === 'unleash' ? 1 : fade * 0.45;

  for (let i = 0; i < activeCount; i++) {
    const b = bolts[i];
    if (!reducedMotion && phase !== 'unleash' && (tick + i * 3) % 4 === 0) continue;
    const seed = tick * 13 + i * 37;
    const jitter = phase === 'unleash' ? 38 : 26;
    const pts = generateLightningPolyline(b.start, b.end, 10, jitter, seed);
    strokePolyline(ctx, pts, phase === 'unleash' ? 5.5 : 3.8, b.color, alpha * 0.85, isMobile ? 0 : 20);
    strokePolyline(ctx, pts, phase === 'unleash' ? 2.1 : 1.5, '#ffffff', alpha * 0.95, isMobile ? 0 : 8);
    const branchOrigin = pts[Math.max(1, Math.min(pts.length - 2, Math.floor(pts.length * b.branchAt)))];
    const branchPts = generateLightningPolyline(branchOrigin, b.branchEnd, 6, jitter * 0.7, seed + 101);
    strokePolyline(ctx, branchPts, 2.8, b.color, alpha * 0.72, isMobile ? 0 : 14);
  }
}

function drawMotifOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsedSec: number,
  spec: FullScreenCutsceneSpec,
  reducedMotion: boolean,
  isMobile = false,
): void {
  ctx.clearRect(0, 0, w, h);

  const { phase, phaseProgress } = getCutscenePhase(elapsedSec, spec.durationSec);
  const fade = phase === 'outro' ? Math.max(0, 1 - phaseProgress) : 1;
  const edgeAlpha =
    phase === 'ascent'
      ? 0.52 + phaseProgress * 0.22
      : phase === 'charge'
        ? 0.8
        : phase === 'unleash'
          ? 0.88
          : 0.88 * fade;

  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.45,
    Math.min(w, h) * 0.16,
    w * 0.5,
    h * 0.48,
    Math.hypot(w, h) * 0.58,
  );
  grad.addColorStop(0, `rgba(15, 23, 42, ${0.06 * fade})`);
  grad.addColorStop(0.55, `rgba(10, 14, 28, ${edgeAlpha * 0.45})`);
  grad.addColorStop(1, `rgba(2, 6, 20, ${Math.min(0.94, edgeAlpha)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (!reducedMotion && phase === 'unleash' && phaseProgress < 0.22) {
    ctx.save();
    ctx.globalAlpha = (1 - phaseProgress / 0.22) * 0.32;
    ctx.fillStyle = spec.secondaryCss;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const t = reducedMotion ? spec.durationSec * 0.65 : elapsedSec;
  const motif: BackdropMotif = spec.backdropMotif;

  if (motif === 'lightningStorm') {
    drawLightningStormMotif(ctx, w, h, t, phase, phaseProgress, fade, spec, reducedMotion, isMobile);
    return;
  }

  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.48;

  if (motif === 'meteorInferno') {
    const bolts = buildPerimeterBolts(w, h, spec.primaryCss, spec.secondaryCss);
    for (let i = 0; i < 8; i++) {
      const b = bolts[i % bolts.length];
      const pts = generateLightningPolyline(b.start, b.end, 8, 22, i * 19 + 5);
      strokePolyline(ctx, pts, 4.5, spec.primaryCss, fade * 0.8, isMobile ? 0 : 18);
    }
    const emberCount = isMobile ? 16 : 36;
    for (let i = 0; i < emberCount; i++) {
      const px = ((i * 173 + 29) % 1000) / 1000 * w;
      const py = (((i * 251) % 1000) / 1000 * h - t * (190 + (i % 5) * 45) % h + h) % h;
      ctx.globalAlpha = fade * (0.45 + (i % 3) * 0.2);
      ctx.fillStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      ctx.beginPath();
      ctx.arc(px + Math.sin(t * 4 + i) * 18, py, 2.5 + (i % 4) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'bladeBarrage' || motif === 'tigerGale') {
    const slashCount = motif === 'tigerGale' ? 6 : 10;
    for (let i = 0; i < slashCount; i++) {
      const prog = ((t * 1.65 + i * 0.14) % 1);
      const yBase = ((i + 0.5) / slashCount) * h;
      const tilt = motif === 'tigerGale' ? -0.35 : (i % 2 === 0 ? -0.45 : 0.45);
      const sx = -w * 0.1 + prog * w * 1.2;
      ctx.globalAlpha = fade * Math.sin(prog * Math.PI) * 0.92;
      ctx.strokeStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      if (!isMobile) {
        ctx.shadowColor = spec.primaryCss;
        ctx.shadowBlur = 18;
      }
      ctx.lineWidth = motif === 'tigerGale' ? 7 - (i % 3) * 1.5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(sx - 180, yBase - 180 * tilt);
      ctx.lineTo(sx + 180, yBase + 180 * tilt);
      ctx.stroke();
    }
  } else if (motif === 'sakuraWind') {
    const petalCount = isMobile ? 14 : 34;
    for (let i = 0; i < petalCount; i++) {
      const px = (((i * 193) % 1000) / 1000 * w + t * (260 + (i % 4) * 55)) % w;
      const py = (((i * 317) % 1000) / 1000 * h + t * 140 + Math.sin(t * 3 + i) * 30) % h;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 3 + i);
      ctx.globalAlpha = fade * 0.78;
      ctx.fillStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8 + (i % 3) * 3, 4 + (i % 2) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === 'mysticEye' || motif === 'timeWarp' || motif === 'taiChiBarrier') {
    const baseR = Math.min(w, h) * 0.42;
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (0.8 + r * 0.4) * (r % 2 === 0 ? 1 : -1));
      ctx.globalAlpha = fade * (0.45 - r * 0.08);
      ctx.strokeStyle = r % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      ctx.lineWidth = 3 - r * 0.5;
      ctx.setLineDash(motif === 'timeWarp' ? [22, 14] : motif === 'mysticEye' ? [12, 18] : []);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (0.72 + r * 0.22), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (motif === 'mysticEye') {
      const scanY = ((t * 420) % h);
      ctx.globalAlpha = fade * 0.35;
      ctx.fillStyle = spec.secondaryCss;
      ctx.fillRect(0, scanY, w, 4);
    }
  } else if (motif === 'soulNecro') {
    const soulCount = isMobile ? 12 : 28;
    for (let i = 0; i < soulCount; i++) {
      const px = ((i * 157 + 41) % 1000) / 1000 * w + Math.sin(t * 2.4 + i) * 26;
      const py = h - (((t * (130 + (i % 4) * 35) + i * 71) % (h * 0.85)));
      ctx.globalAlpha = fade * 0.65;
      ctx.fillStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      if (!isMobile) {
        ctx.shadowColor = spec.primaryCss;
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.arc(px, py, 5 + (i % 4) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'crimsonChain') {
    const corners: Array<[number, number]> = [[0, 0], [w, 0], [0, h], [w, h]];
    corners.forEach(([sx, sy], idx) => {
      const pts = generateLightningPolyline(
        [sx, sy],
        [cx + (idx % 2 === 0 ? -90 : 90), cy + (idx < 2 ? -60 : 60)],
        8,
        14,
        Math.floor(t * 10) + idx * 13,
      );
      strokePolyline(ctx, pts, 4, idx % 2 === 0 ? spec.primaryCss : spec.secondaryCss, fade * 0.82, isMobile ? 0 : 14);
    });
  } else if (motif === 'dragonTempest' || motif === 'phoenixSolar') {
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = fade * 0.52;
      ctx.strokeStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const y =
          (motif === 'dragonTempest' ? h * (0.14 + i * 0.18) : h * (0.2 + i * 0.16)) +
          Math.sin(x * 0.012 + t * 5 + i) * 34;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // tortoiseQuake / sonicRoar concentric perimeter pulse waves
    for (let i = 0; i < 4; i++) {
      const wave = ((t * 1.35 + i * 0.25) % 1);
      ctx.globalAlpha = fade * (1 - wave) * 0.72;
      ctx.strokeStyle = i % 2 === 0 ? spec.primaryCss : spec.secondaryCss;
      ctx.lineWidth = 4.5 - wave * 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, wave * w * 0.58, wave * h * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export default function SkillCutsceneOverlay({
  request,
  muted,
  onComplete,
}: SkillCutsceneOverlayProps) {
  const stage3dHostRef = useRef<HTMLDivElement | null>(null);
  const stormCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const active = Boolean(request && hasFullScreenCutscene(request.cardType));
  const spec = request ? getCutsceneSpec(request.cardType) : null;

  useEffect(() => {
    if (!active || !request || !spec) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isMobile =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches);

    if (!mutedRef.current) {
      playCutsceneSound(spec.sfxCategory);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCompleteRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let disposed = false;
    let cutscene3d: { dispose(): void } | null = null;
    if (!isMobile && stage3dHostRef.current) {
      void import('./stage3d/skillCutscene3d.ts').then(({ SkillCutscene3D }) => {
        if (disposed || !stage3dHostRef.current) return;
        cutscene3d = new SkillCutscene3D(stage3dHostRef.current, {
          cardType: request.cardType,
          reducedMotion,
          onComplete: () => onCompleteRef.current(),
        });
      });
    }

    const canvas = stormCanvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    let rafId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const startMs = performance.now();
    let lastDrawMs = 0;

    const syncCanvasSize = () => {
      if (!canvas || !ctx) return;
      const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, window.innerWidth || 1280);
      const h = Math.max(240, window.innerHeight || 720);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);

    if (reducedMotion && canvas && ctx) {
      drawMotifOverlay(ctx, window.innerWidth || 1280, window.innerHeight || 720, spec.durationSec * 0.62, spec, true, isMobile);
      timeoutId = setTimeout(
        () => onCompleteRef.current(),
        Math.min(1250, spec.durationSec * 1000),
      );
    } else if (canvas && ctx) {
      const renderLoop = (nowMs: number) => {
        const elapsedSec = (nowMs - startMs) / 1000;
        if (!isMobile || lastDrawMs === 0 || nowMs - lastDrawMs >= 33) {
          lastDrawMs = nowMs;
          drawMotifOverlay(
            ctx,
            window.innerWidth || 1280,
            window.innerHeight || 720,
            elapsedSec,
            spec,
            false,
            isMobile,
          );
        }
        if (elapsedSec < spec.durationSec + 0.05) {
          rafId = requestAnimationFrame(renderLoop);
        }
      };
      rafId = requestAnimationFrame(renderLoop);
      timeoutId = setTimeout(
        () => onCompleteRef.current(),
        isMobile ? spec.durationSec * 1000 : spec.durationSec * 1000 + 800,
      );
    } else {
      timeoutId = setTimeout(
        () => onCompleteRef.current(),
        spec.durationSec * 1000 + 250,
      );
    }

    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', syncCanvasSize);
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (timeoutId !== null) clearTimeout(timeoutId);
      cutscene3d?.dispose();
    };
  }, [active, request, spec]);

  const [cardNameStyle] = useCardNameStyle();

  if (!active || !request || !spec) return null;

  const skillTitle = getCardName(request.cardType, cardNameStyle);
  const roleStyle = CARD_ROLE_STYLES[CARD_DEFINITIONS[request.cardType].role];
  const eyebrowText =
    cardNameStyle === 'classic'
      ? `${roleStyle.icon} MÈO NỔ · ${roleStyle.label}`
      : spec.eyebrow;
  const stampText = request.stampText ?? spec.stampText;
  const stampDelaySec = Number((spec.durationSec * 0.52).toFixed(2));
  const themeStyle = {
    '--cutscene-primary': spec.primaryCss,
    '--cutscene-secondary': spec.secondaryCss,
    '--cutscene-bg': spec.bgGradientCss,
    '--cutscene-stamp-delay': `${stampDelaySec}s`,
  } as CSSProperties;

  return (
    <div
      key={request.id}
      className="skill-cutscene-overlay"
      style={themeStyle}
      role="dialog"
      aria-modal="false"
      aria-label={`Tuyệt kỹ ${skillTitle}`}
    >
      <div ref={stage3dHostRef} className="skill-cutscene-3d" aria-hidden="true" />
      <canvas ref={stormCanvasRef} className="skill-cutscene-storm-canvas" aria-hidden="true" />

      <div className="skill-cutscene-hud">
        <div className="skill-cutscene-banner">
          <div className="skill-cutscene-eyebrow">{eyebrowText}</div>
          <div className="skill-cutscene-title">{skillTitle.toUpperCase()}!</div>
          <div className="skill-cutscene-sub">
            <span>🐱 {request.actorName}</span>
            {request.targetName && (
              <>
                <span className="skill-cutscene-arrow">⚡➔</span>
                <span>{request.targetName}</span>
              </>
            )}
          </div>
        </div>

        <div className="skill-cutscene-stamp">{stampText}</div>
      </div>

      <button
        type="button"
        className="btn btn-sm skill-cutscene-skip"
        onClick={() => onCompleteRef.current()}
        title="Bỏ qua hoạt cảnh tuyệt kỹ (Esc)"
      >
        ⏭️ Bỏ qua [Esc]
      </button>
    </div>
  );
}
