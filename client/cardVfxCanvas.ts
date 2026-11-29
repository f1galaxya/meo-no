import type { FullScreenVfxEvent } from './cardVfxSpecs.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  life: number;
  maxLife: number;
  angle: number;
  spin: number;
  shape: 'spark' | 'shard' | 'orb' | 'petal';
}

interface SlashLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  delay: number;
  width: number;
  color: string;
}

function hexRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, a))})`;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function drawShockwave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  width: number,
  color: string,
  alpha: number,
) {
  if (radius <= 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.shadowBlur = 24;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawBlockingPalm(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  pRgb: [number, number, number],
  sRgb: [number, number, number],
  blocked: boolean,
) {
  const punch = t < 0.24 ? easeOutBack(t / 0.24) : 1 + Math.sin(t * Math.PI * 2) * 0.03;
  const fade = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
  const baseScale = Math.min(cx, cy) * 0.0044 * (0.45 + 0.65 * punch);
  if (fade <= 0.01) return;

  // Expanding barrier shockwaves behind the palm
  const wave1 = easeOutCubic(Math.min(1, t / 0.65));
  drawShockwave(ctx, cx, cy, wave1 * Math.max(cx, cy) * 0.9, 10 * (1 - wave1) + 2, rgba(sRgb, 1), (1 - wave1) * 0.85 * fade);
  if (t > 0.12) {
    const wave2 = easeOutCubic(Math.min(1, (t - 0.12) / 0.65));
    drawShockwave(ctx, cx, cy, wave2 * Math.max(cx, cy) * 0.65, 6 * (1 - wave2) + 1.5, rgba(pRgb, 1), (1 - wave2) * 0.65 * fade);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(baseScale, baseScale);
  ctx.globalAlpha = fade;

  // Radial barrier aura behind hand
  const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 190);
  aura.addColorStop(0, rgba(sRgb, 0.55));
  aura.addColorStop(0.55, rgba(pRgb, 0.25));
  aura.addColorStop(1, rgba(pRgb, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 190, 0, Math.PI * 2);
  ctx.fill();

  // Rotating octagonal qi ward ring
  ctx.save();
  ctx.rotate(t * 0.9);
  ctx.strokeStyle = rgba(sRgb, 0.78);
  ctx.lineWidth = 4;
  ctx.shadowBlur = 22;
  ctx.shadowColor = rgba(pRgb, 1);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rx = Math.cos(ang) * 148;
    const ry = Math.sin(ang) * 148;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Sculpted open blocking hand silhouette (palm + 4 upright fingers + splayed thumb)
  ctx.shadowBlur = 32;
  ctx.shadowColor = rgba(pRgb, 0.95);
  const fillGrad = ctx.createLinearGradient(0, -110, 0, 100);
  fillGrad.addColorStop(0, rgba(sRgb, 0.94));
  fillGrad.addColorStop(0.55, rgba(pRgb, 0.88));
  fillGrad.addColorStop(1, rgba(pRgb, 0.72));
  ctx.fillStyle = fillGrad;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.5;

  const drawFinger = (x: number, yTop: number, w: number, h: number, tilt: number) => {
    ctx.save();
    ctx.translate(x, yTop + h / 2);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, w / 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // Index, middle, ring, pinky fingers
  drawFinger(-38, -104, 21, 74, -0.08);
  drawFinger(-13, -116, 22, 86, -0.02);
  drawFinger(13, -108, 21, 78, 0.04);
  drawFinger(37, -86, 19, 60, 0.11);

  // Palm & wrist base
  ctx.beginPath();
  ctx.roundRect(-50, -34, 100, 96, 36);
  ctx.fill();
  ctx.stroke();

  // Outstretched left blocking thumb
  drawFinger(-68, -12, 23, 66, -0.62);

  // Inner glowing Taiji/qi emblem in center of palm
  ctx.beginPath();
  ctx.arc(0, 16, 24, 0, Math.PI * 2);
  ctx.fillStyle = blocked ? 'rgba(127, 29, 29, 0.75)' : 'rgba(12, 18, 28, 0.65)';
  ctx.fill();
  ctx.strokeStyle = rgba(sRgb, 0.95);
  ctx.lineWidth = 3;
  ctx.stroke();

  if (blocked) {
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-42, -26);
    ctx.lineTo(42, 58);
    ctx.moveTo(42, -26);
    ctx.lineTo(-42, 58);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRitualCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  radius: number,
  pRgb: [number, number, number],
  sRgb: [number, number, number],
) {
  const fade = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
  if (fade <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = fade * 0.92;
  ctx.shadowBlur = 24;
  ctx.shadowColor = rgba(sRgb, 0.9);

  // Outer rotating rune rings
  ctx.save();
  ctx.rotate(t * 1.4);
  ctx.strokeStyle = rgba(sRgb, 0.9);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = rgba(pRgb, 0.85);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner rotating Bagua octagon + intersecting stars
  ctx.save();
  ctx.rotate(-t * 1.1);
  ctx.strokeStyle = rgba(pRgb, 0.95);
  ctx.lineWidth = 3;
  for (const offset of [0, Math.PI / 4]) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = offset + (i / 4) * Math.PI * 2;
      const x = Math.cos(a) * radius * 0.72;
      const y = Math.sin(a) * radius * 0.72;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // 8 converging qi beams from screen edges
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * 0.35;
    const outer = radius * (2.4 - easeOutCubic(Math.min(1, t * 1.5)) * 1.4);
    const inner = radius * 0.45;
    ctx.strokeStyle = rgba(i % 2 === 0 ? sRgb : pRgb, 0.65);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.lineTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.stroke();
  }

  ctx.restore();
}

export function mountCardVfxCanvas(
  canvas: HTMLCanvasElement,
  event: FullScreenVfxEvent,
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const pRgb = hexRgb(event.primaryHex);
  const sRgb = hexRgb(event.secondaryHex);

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const cx = width * 0.5;
  const cy = height * 0.48;

  const budget = event.tier === 3 ? 150 : event.tier === 2 ? 96 : 46;
  const particles: Particle[] = [];
  const slashes: SlashLine[] = [];

  // Deterministic pseudo-random seeded by event id
  let seed = (event.id * 9301 + 49297) % 233280;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  if (
    event.effectKind === 'energySlash' ||
    event.effectKind === 'defuseLaser' ||
    event.effectKind === 'envDomain'
  ) {
    const slashCount = event.tier === 3 ? 4 : 3;
    for (let i = 0; i < slashCount; i++) {
      const yA = height * (0.15 + rand() * 0.7);
      const yB = height * (0.15 + rand() * 0.7);
      const leftToRight = i % 2 === 0;
      slashes.push({
        x1: leftToRight ? -width * 0.1 : width * 1.1,
        y1: yA,
        x2: leftToRight ? width * 1.1 : -width * 0.1,
        y2: yB,
        delay: i * 0.08,
        width: event.tier === 3 ? 14 : 10,
        color: i % 2 === 0 ? rgba(sRgb, 0.95) : rgba(pRgb, 0.95),
      });
    }
  }

  for (let i = 0; i < budget; i++) {
    const angle = rand() * Math.PI * 2;
    const isImplode = event.effectKind === 'implodeHole' || event.effectKind === 'chainSteal';
    const isRain = event.effectKind === 'skyInferno';
    const isRise = event.effectKind === 'spiritRevive' || event.effectKind === 'deckSlide';
    const isDash = event.effectKind === 'mirageDash';

    let x = cx + (rand() - 0.5) * 80;
    let y = cy + (rand() - 0.5) * 80;
    let vx = Math.cos(angle) * (180 + rand() * 520);
    let vy = Math.sin(angle) * (180 + rand() * 520);

    if (isImplode) {
      const r = Math.max(width, height) * (0.4 + rand() * 0.3);
      x = cx + Math.cos(angle) * r;
      y = cy + Math.sin(angle) * r;
      vx = ((cx - x) / Math.max(120, r)) * (360 + rand() * 280);
      vy = ((cy - y) / Math.max(120, r)) * (360 + rand() * 280);
    } else if (isRain) {
      x = rand() * width * 1.15;
      y = -rand() * height * 0.35;
      vx = -120 - rand() * 140;
      vy = 520 + rand() * 520;
    } else if (isRise) {
      x = width * (0.15 + rand() * 0.7);
      y = height * (0.65 + rand() * 0.45);
      vx = (rand() - 0.5) * 90;
      vy = -(220 + rand() * 340);
    } else if (isDash) {
      x = -rand() * width * 0.2;
      y = rand() * height;
      vx = 900 + rand() * 750;
      vy = (rand() - 0.5) * 90;
    }

    particles.push({
      x,
      y,
      vx,
      vy,
      size: 2.5 + rand() * (event.tier === 3 ? 6.5 : 4.5),
      alpha: 0.75 + rand() * 0.25,
      color: rand() > 0.45 ? rgba(sRgb, 1) : rgba(pRgb, 1),
      life: 0,
      maxLife: 0.45 + rand() * (event.durationMs / 1000 - 0.3),
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 8,
      shape:
        event.effectKind === 'iceAndCurse' || event.variant === 'blockingPalm'
          ? 'shard'
          : event.effectKind === 'defuseLaser' || event.effectKind === 'spiritRevive'
            ? 'petal'
            : isRain || isDash || event.effectKind === 'energySlash'
              ? 'spark'
              : 'orb',
    });
  }

  let rafId = 0;
  let lastTime = performance.now();
  const startTime = lastTime;

  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const elapsedMs = now - startTime;
    const t = Math.min(1, elapsedMs / Math.max(400, event.durationMs));

    const w = window.innerWidth;
    const h = window.innerHeight;
    const centerX = w * 0.5;
    const centerY = h * 0.48;

    ctx.clearRect(0, 0, w, h);

    // 1. Central radial energy bloom
    const bloomRadius = Math.max(w, h) * (0.28 + easeOutCubic(Math.min(1, t * 1.6)) * 0.38);
    const bloomAlpha = (t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8) * (event.tier === 3 ? 0.52 : 0.34);
    if (bloomAlpha > 0.01) {
      const grad = ctx.createRadialGradient(centerX, centerY, 8, centerX, centerY, bloomRadius);
      grad.addColorStop(0, rgba(sRgb, bloomAlpha));
      grad.addColorStop(0.5, rgba(pRgb, bloomAlpha * 0.45));
      grad.addColorStop(1, rgba(pRgb, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Archetype-specific full-screen canvas graphics
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (event.variant === 'blockingPalm') {
      drawBlockingPalm(ctx, centerX, centerY, t, pRgb, sRgb, Boolean(event.isBlockedOutcome));
    } else if (event.effectKind === 'ritualCast') {
      drawRitualCircle(ctx, centerX, centerY, t, Math.min(w, h) * 0.33, pRgb, sRgb);
    } else if (event.effectKind === 'envDomain') {
      // Domain crack + expanding full-screen border wave
      const wave = easeOutCubic(Math.min(1, t / 0.72));
      const fade = 1 - Math.max(0, (t - 0.5) / 0.5);
      drawShockwave(ctx, centerX, centerY, wave * Math.hypot(w, h) * 0.65, 16 * (1 - wave) + 4, rgba(sRgb, 1), 0.9 * fade);
      drawShockwave(ctx, centerX, centerY, wave * Math.hypot(w, h) * 0.45, 9 * (1 - wave) + 2, rgba(pRgb, 1), 0.75 * fade);
      ctx.strokeStyle = rgba(sRgb, 0.65 * fade);
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.35;
        const reach = wave * Math.max(w, h) * 0.6;
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(centerX + Math.cos(ang) * reach * 0.5, centerY + Math.sin(ang) * reach * 0.5 + 22);
        ctx.lineTo(centerX + Math.cos(ang + 0.08) * reach, centerY + Math.sin(ang + 0.08) * reach);
        ctx.stroke();
      }
    } else if (event.effectKind === 'implodeHole') {
      const collapse = t < 0.55 ? t / 0.55 : 1 - (t - 0.55) / 0.45;
      const holeR = Math.min(w, h) * 0.16 * (0.4 + collapse);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const voidGrad = ctx.createRadialGradient(centerX, centerY, holeR * 0.2, centerX, centerY, holeR * 2.1);
      voidGrad.addColorStop(0, `rgba(4, 2, 10, ${0.92 * collapse})`);
      voidGrad.addColorStop(0.55, rgba(pRgb, 0.55 * collapse));
      voidGrad.addColorStop(1, rgba(pRgb, 0));
      ctx.fillStyle = voidGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY, holeR * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawShockwave(ctx, centerX, centerY, holeR * 1.15, 6, rgba(sRgb, 1), 0.9 * collapse);
    } else if (
      event.effectKind === 'bombExplode' ||
      event.effectKind === 'beastBurst' ||
      event.effectKind === 'gambleCoin' ||
      event.effectKind === 'rpsClash' ||
      event.effectKind === 'gambleDice'
    ) {
      const wave = easeOutCubic(Math.min(1, t / 0.7));
      const fade = 1 - wave;
      drawShockwave(ctx, centerX, centerY, wave * Math.max(w, h) * 0.75, 16 * (1 - wave) + 2, rgba(sRgb, 1), fade * 0.95);
      if (t > 0.09) {
        const wave2 = easeOutCubic(Math.min(1, (t - 0.09) / 0.7));
        drawShockwave(ctx, centerX, centerY, wave2 * Math.max(w, h) * 0.55, 10 * (1 - wave2) + 2, rgba(pRgb, 1), (1 - wave2) * 0.8);
      }
    } else if (event.effectKind === 'crystalShield') {
      const grow = easeOutBack(Math.min(1, t / 0.3));
      const fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
      const r = Math.min(w, h) * 0.24 * grow;
      ctx.strokeStyle = rgba(sRgb, 0.9 * fade);
      ctx.lineWidth = 4;
      ctx.shadowBlur = 24;
      ctx.shadowColor = rgba(pRgb, 1);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = centerX + Math.cos(a) * r;
        const py = centerY + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      const wave = easeOutCubic(Math.min(1, t / 0.65));
      drawShockwave(ctx, centerX, centerY, wave * Math.max(w, h) * 0.65, 6, rgba(pRgb, 1), (1 - wave) * 0.7);
    } else if (event.effectKind === 'cardScan') {
      const scanY = h * (0.12 + easeOutCubic(t) * 0.76);
      const fade = 1 - Math.max(0, (t - 0.7) / 0.3);
      ctx.strokeStyle = rgba(sRgb, 0.85 * fade);
      ctx.lineWidth = 3;
      ctx.shadowBlur = 20;
      ctx.shadowColor = rgba(pRgb, 1);
      ctx.beginPath();
      ctx.moveTo(0, scanY);
      ctx.lineTo(w, scanY);
      ctx.stroke();
      drawShockwave(ctx, centerX, centerY, easeOutCubic(t) * w * 0.42, 3, rgba(pRgb, 1), 0.55 * fade);
    } else if (event.effectKind === 'deckShuffle') {
      const fade = 1 - Math.max(0, (t - 0.65) / 0.35);
      for (let ring = 0; ring < 2; ring++) {
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate((ring === 0 ? 1 : -1) * t * 9);
        ctx.strokeStyle = rgba(ring === 0 ? pRgb : sRgb, 0.75 * fade);
        ctx.lineWidth = 3.5;
        ctx.setLineDash([28, 18]);
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * (0.2 + ring * 0.1), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (event.effectKind === 'iceAndCurse') {
      // Vignette spikes closing inward from 4 screen corners
      const reach = easeOutCubic(Math.min(1, t * 1.45)) * Math.hypot(w, h) * 0.36;
      const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      const corners: Array<[number, number]> = [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
      ctx.strokeStyle = rgba(sRgb, 0.85 * fade);
      ctx.lineWidth = 3.5;
      ctx.shadowBlur = 18;
      ctx.shadowColor = rgba(pRgb, 1);
      for (const [cx0, cy0] of corners) {
        const baseAng = Math.atan2(centerY - cy0, centerX - cx0);
        for (const off of [-0.18, 0, 0.18]) {
          ctx.beginPath();
          ctx.moveTo(cx0, cy0);
          ctx.lineTo(cx0 + Math.cos(baseAng + off) * reach, cy0 + Math.sin(baseAng + off) * reach);
          ctx.stroke();
        }
      }
    } else if (event.effectKind === 'spiritRevive') {
      // Ascending spirit pillar at center
      const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      const beamW = Math.min(260, w * 0.24);
      const beamGrad = ctx.createLinearGradient(centerX - beamW / 2, 0, centerX + beamW / 2, 0);
      beamGrad.addColorStop(0, rgba(pRgb, 0));
      beamGrad.addColorStop(0.5, rgba(sRgb, 0.45 * fade));
      beamGrad.addColorStop(1, rgba(pRgb, 0));
      ctx.fillStyle = beamGrad;
      ctx.fillRect(centerX - beamW / 2, 0, beamW, h);
    } else {
      // Mirage / Slide / Chain subtle shockwave
      const wave = easeOutCubic(Math.min(1, t / 0.7));
      drawShockwave(ctx, centerX, centerY, wave * w * 0.45, 5, rgba(sRgb, 1), (1 - wave) * 0.65);
    }

    // 3. Full-screen slashes (energySlash, defuseLaser, envDomain)
    for (const s of slashes) {
      const localT = (t - s.delay) / 0.42;
      if (localT <= 0 || localT >= 1.2) continue;
      const reach = easeOutCubic(Math.min(1, localT));
      const fade = localT > 0.45 ? Math.max(0, 1 - (localT - 0.45) / 0.75) : 1;
      const curX = s.x1 + (s.x2 - s.x1) * reach;
      const curY = s.y1 + (s.y2 - s.y1) * reach;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * fade;
      ctx.lineCap = 'round';
      ctx.shadowBlur = 28;
      ctx.shadowColor = s.color;
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(curX, curY);
      ctx.stroke();
    }

    // 4. Particles
    for (const p of particles) {
      p.life += dt;
      if (p.life > p.maxLife) continue;
      const lifeRatio = 1 - p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.975;
      p.vy *= 0.975;
      p.angle += p.spin * dt;

      ctx.save();
      ctx.globalAlpha = p.alpha * lifeRatio;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 12;
      ctx.shadowColor = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      if (p.shape === 'spark') {
        ctx.fillRect(-p.size * 2.2, -p.size * 0.38, p.size * 4.4, p.size * 0.76);
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.4);
        ctx.lineTo(p.size * 0.85, 0);
        ctx.lineTo(0, p.size * 1.4);
        ctx.lineTo(-p.size * 0.85, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    if (t < 1) {
      rafId = requestAnimationFrame(frame);
    }
  };

  rafId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}
