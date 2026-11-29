import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface VfxDrawCtx {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  cx: number;
  cy: number;
  scale: number;
  t: number; // normalized 0..1 progress
  rawSec: number;
  event: FullScreenVfxEvent;
  pri: Rgb;
  sec: Rgb;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp01(t) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

export function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function hexRgb(hex: number): Rgb {
  return {
    r: (hex >> 16) & 255,
    g: (hex >> 8) & 255,
    b: hex & 255,
  };
}

export function rgba(c: Rgb, a: number): string {
  return `rgba(${c.r},${c.g},${c.b},${clamp01(a).toFixed(3)})`;
}

export function subProg(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

export function envelope(t: number, fadeIn = 0.14, fadeOut = 0.78): number {
  if (t < fadeIn) return easeOutCubic(t / fadeIn);
  if (t > fadeOut) return 1 - easeInOutQuad((t - fadeOut) / (1 - fadeOut));
  return 1;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad);
    return;
  }
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  c: Rgb,
  alpha: number,
  additive = true,
): void {
  if (radius <= 1 || alpha <= 0.005) return;
  ctx.save();
  if (additive) ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, rgba(c, alpha));
  g.addColorStop(0.42, rgba(c, alpha * 0.45));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawShockwave(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  width: number,
  c: Rgb,
  alpha: number,
): void {
  if (radius <= 1 || alpha <= 0.005) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(c, alpha * 0.35);
  ctx.lineWidth = width * 2.4;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rgba(c, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sides: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawCrescentSlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  sweep: number,
  thickness: number,
  c: Rgb,
  coreColor: Rgb,
  progress: number,
  alpha: number,
): void {
  const p = clamp01(progress);
  if (p <= 0.01 || alpha <= 0.01) return;
  const startA = angle - sweep * 0.5;
  const endA = startA + sweep * easeOutCubic(p);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // Outer aura arc
  ctx.strokeStyle = rgba(c, alpha * 0.45);
  ctx.lineWidth = thickness * 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius, startA, endA);
  ctx.stroke();

  // Mid neon arc
  ctx.strokeStyle = rgba(c, alpha * 0.9);
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.arc(0, 0, radius, startA, endA);
  ctx.stroke();

  // White-hot leading razor core
  ctx.strokeStyle = rgba(coreColor, alpha);
  ctx.lineWidth = Math.max(2, thickness * 0.36);
  ctx.beginPath();
  ctx.arc(0, 0, radius, Math.max(startA, endA - sweep * 0.65), endA);
  ctx.stroke();

  // Slash tip sparkle
  const tipX = Math.cos(endA) * radius;
  const tipY = Math.sin(endA) * radius;
  drawRadialGlow(ctx, tipX, tipY, thickness * 2.6, coreColor, alpha * 0.9, true);
  ctx.restore();
}

export function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  jitter: number,
  segments: number,
  width: number,
  c: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<[number, number]> = [[x1, y1]];
  for (let i = 1; i < segments; i++) {
    const f = i / segments;
    const wave = Math.sin(seed * 19.3 + i * 7.7) * 0.65 + Math.cos(seed * 31.1 + i * 13.3) * 0.35;
    const offset = wave * jitter * Math.sin(f * Math.PI);
    pts.push([x1 + dx * f + nx * offset, y1 + dy * f + ny * offset]);
  }
  pts.push([x2, y2]);

  const strokePts = (strokeStyle: string, lw: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  strokePts(rgba(c, alpha * 0.38), width * 2.8);
  strokePts(rgba(c, alpha * 0.85), width * 1.25);
  strokePts(rgba({ r: 255, g: 255, b: 255 }, alpha), Math.max(1.5, width * 0.48));
  ctx.restore();
}

export function drawGlowingCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
  faceUp = true,
  scaleX = 1,
): void {
  if (alpha <= 0.01 || Math.abs(scaleX) < 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scaleX, 1);

  // Outer aura
  ctx.globalCompositeOperation = 'lighter';
  roundRectPath(ctx, -w * 0.5 - 4, -h * 0.5 - 4, w + 8, h + 8, 10);
  ctx.strokeStyle = rgba(c, alpha * 0.38);
  ctx.lineWidth = 4;
  ctx.stroke();

  // Card body
  ctx.globalCompositeOperation = 'source-over';
  const bodyGrad = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
  if (faceUp) {
    bodyGrad.addColorStop(0, rgba({ r: 22, g: 28, b: 48 }, alpha * 0.94));
    bodyGrad.addColorStop(1, rgba(c, alpha * 0.35));
  } else {
    bodyGrad.addColorStop(0, rgba({ r: 16, g: 18, b: 34 }, alpha * 0.96));
    bodyGrad.addColorStop(1, rgba(sec, alpha * 0.32));
  }
  roundRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 8);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.strokeStyle = rgba(faceUp ? c : sec, alpha * 0.95);
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner sigil / diamond emblem
  ctx.globalCompositeOperation = 'lighter';
  const r = Math.min(w, h) * 0.24;
  drawPolygon(ctx, 0, 0, r, 4, Math.PI * 0.25);
  ctx.strokeStyle = rgba(faceUp ? sec : c, alpha * 0.85);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (faceUp) {
    ctx.fillStyle = rgba({ r: 255, g: 255, b: 255 }, alpha * 0.7);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    roundRectPath(ctx, -w * 0.34, -h * 0.36, w * 0.68, h * 0.72, 4);
    ctx.strokeStyle = rgba(c, alpha * 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawChainRibbon(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveOffset: number,
  links: number,
  c: Rgb,
  alpha: number,
  phase = 0,
): void {
  if (alpha <= 0.01) return;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cpx = mx + nx * curveOffset;
  const cpy = my + ny * curveOffset;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Glowing guide line
  ctx.strokeStyle = rgba(c, alpha * 0.35);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cpx, cpy, x2, y2);
  ctx.stroke();

  for (let i = 0; i <= links; i++) {
    const u = clamp01(i / links + (phase % 1) / links);
    const inv = 1 - u;
    const px = inv * inv * x1 + 2 * inv * u * cpx + u * u * x2;
    const py = inv * inv * y1 + 2 * inv * u * cpy + u * u * y2;
    const tx = 2 * inv * (cpx - x1) + 2 * u * (x2 - cpx);
    const ty = 2 * inv * (cpy - y1) + 2 * u * (y2 - cpy);
    const ang = Math.atan2(ty, tx);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c : { r: 255, g: 255, b: 255 }, alpha * 0.9);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 4.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawMysticEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  openAmount: number,
  lookX: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  const openH = Math.max(2, height * clamp01(openAmount));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  // Eye outer contour
  ctx.beginPath();
  ctx.moveTo(-width * 0.5, 0);
  ctx.quadraticCurveTo(0, -openH, width * 0.5, 0);
  ctx.quadraticCurveTo(0, openH, -width * 0.5, 0);
  ctx.closePath();

  ctx.fillStyle = rgba(c, alpha * 0.16);
  ctx.fill();
  ctx.strokeStyle = rgba(c, alpha * 0.95);
  ctx.lineWidth = 3;
  ctx.stroke();

  if (openAmount > 0.15) {
    ctx.clip();
    const irisR = Math.min(width * 0.2, height * 0.48);
    const ix = lookX * width * 0.16;
    drawRadialGlow(ctx, ix, 0, irisR * 1.4, sec, alpha * 0.85, true);

    ctx.strokeStyle = rgba(sec, alpha * 0.95);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ix, 0, irisR * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    // Vertical cat-eye pupil
    ctx.fillStyle = rgba({ r: 255, g: 255, b: 255 }, alpha * 0.95);
    ctx.beginPath();
    ctx.ellipse(ix, 0, irisR * 0.14, irisR * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPhoenixWings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  span: number,
  spread: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  const sp = easeOutBack(spread);

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    for (let f = 0; f < 6; f++) {
      const ratio = f / 5;
      const len = span * (0.45 + (1 - ratio) * 0.55) * sp;
      const lift = -span * (0.1 + ratio * 0.32) * sp;
      const angle = (-0.52 + ratio * 0.28) * sp;

      ctx.save();
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(0, 0, len, lift);
      grad.addColorStop(0, rgba(sec, alpha * 0.9));
      grad.addColorStop(0.55, rgba(c, alpha * 0.75));
      grad.addColorStop(1, rgba(c, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.55, lift - 18, len, lift);
      ctx.quadraticCurveTo(len * 0.48, lift + 22, 0, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawSunCorona(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rays: number,
  rot: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  drawRadialGlow(ctx, 0, 0, radius * 2.1, c, alpha * 0.72, true);
  drawRadialGlow(ctx, 0, 0, radius * 0.95, { r: 255, g: 248, b: 215 }, alpha * 0.9, true);

  for (let i = 0; i < rays; i++) {
    const a = rot + (i * Math.PI * 2) / rays;
    const len = radius * (i % 2 === 0 ? 1.85 : 1.35);
    const w = radius * (i % 2 === 0 ? 0.14 : 0.08);
    ctx.save();
    ctx.rotate(a);
    const rg = ctx.createLinearGradient(radius * 0.4, 0, len, 0);
    rg.addColorStop(0, rgba(sec, alpha * 0.85));
    rg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(radius * 0.4, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(radius * 0.4, w);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = rgba({ r: 255, g: 245, b: 205 }, alpha * 0.95);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawMoonOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  crescentOffset: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  drawRadialGlow(ctx, 0, 0, radius * 2.1, c, alpha * 0.65, true);

  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgba(c, alpha * 0.85);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  if (Math.abs(crescentOffset) > 0.01) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba({ r: 10, g: 12, b: 26 }, alpha * 0.92);
    ctx.beginPath();
    ctx.arc(crescentOffset * radius, -radius * 0.12, radius * 0.88, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(sec, alpha * 0.9);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawSnowflakeBranch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  c: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(c, alpha * 0.9);
  ctx.lineCap = 'round';

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    ctx.lineWidth = 2;
    for (const frac of [0.45, 0.72]) {
      const y = -radius * frac;
      const bLen = radius * (1 - frac) * 0.55;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-bLen * 0.75, y - bLen * 0.65);
      ctx.moveTo(0, y);
      ctx.lineTo(bLen * 0.75, y - bLen * 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawBaguaFrame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  c: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = 'lighter';

  drawPolygon(ctx, 0, 0, radius, 8, Math.PI / 8);
  ctx.strokeStyle = rgba(c, alpha * 0.82);
  ctx.lineWidth = 2.6;
  ctx.stroke();

  drawPolygon(ctx, 0, 0, radius * 0.84, 8, 0);
  ctx.strokeStyle = rgba(sec, alpha * 0.52);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 8 trigrams around rim
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    for (let bar = 0; bar < 3; bar++) {
      const y = -radius * (0.9 + bar * 0.045);
      const isBroken = ((i >> bar) & 1) === 1;
      ctx.strokeStyle = rgba(bar === 1 ? sec : c, alpha * 0.85);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (isBroken) {
        ctx.moveTo(-12, y);
        ctx.lineTo(-3, y);
        ctx.moveTo(3, y);
        ctx.lineTo(12, y);
      } else {
        ctx.moveTo(-12, y);
        ctx.lineTo(12, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawScreenEdgeVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pri: Rgb,
  sec: Rgb,
  alpha: number,
  tier: number,
): void {
  if (alpha <= 0.01) return;
  const edge = Math.max(48, Math.min(w, h) * (0.1 + tier * 0.03));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const topG = ctx.createLinearGradient(0, 0, 0, edge);
  topG.addColorStop(0, rgba(pri, alpha * 0.55));
  topG.addColorStop(1, rgba(pri, 0));
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, edge);

  const botG = ctx.createLinearGradient(0, h, 0, h - edge);
  botG.addColorStop(0, rgba(sec, alpha * 0.52));
  botG.addColorStop(1, rgba(sec, 0));
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - edge, w, edge);

  const leftG = ctx.createLinearGradient(0, 0, edge * 1.15, 0);
  leftG.addColorStop(0, rgba(pri, alpha * 0.45));
  leftG.addColorStop(1, rgba(pri, 0));
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edge * 1.15, h);

  const rightG = ctx.createLinearGradient(w, 0, w - edge * 1.15, 0);
  rightG.addColorStop(0, rgba(sec, alpha * 0.45));
  rightG.addColorStop(1, rgba(sec, 0));
  ctx.fillStyle = rightG;
  ctx.fillRect(w - edge * 1.15, 0, edge * 1.15, h);
  ctx.restore();
}

export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  count: number,
  rot: number,
  c: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01 || count <= 0) return;
  const outerR = Math.hypot(w, h) * 0.65;
  const innerMin = Math.min(w, h) * 0.24;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = rot + (i * Math.PI * 2) / count + Math.sin(i * 5.7) * 0.08;
    const innerR = innerMin * (0.85 + ((i * 37) % 10) * 0.045);
    const x1 = cx + Math.cos(a) * outerR;
    const y1 = cy + Math.sin(a) * outerR;
    const x2 = cx + Math.cos(a) * innerR;
    const y2 = cy + Math.sin(a) * innerR;
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, rgba(c, alpha * 0.85));
    g.addColorStop(1, rgba(c, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = i % 3 === 0 ? 3.5 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFlameTongue(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  tilt: number,
  pri: Rgb,
  sec: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01 || height <= 2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.globalCompositeOperation = 'lighter';

  const g = ctx.createLinearGradient(0, 0, 0, -height);
  g.addColorStop(0, rgba(sec, alpha * 0.92));
  g.addColorStop(0.45, rgba(pri, alpha * 0.78));
  g.addColorStop(1, rgba(pri, 0));
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-width * 0.75, -height * 0.38, 0, -height);
  ctx.quadraticCurveTo(width * 0.75, -height * 0.38, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgba({ r: 255, g: 248, b: 210 }, alpha * 0.65);
  ctx.beginPath();
  ctx.moveTo(0, -height * 0.06);
  ctx.quadraticCurveTo(-width * 0.28, -height * 0.28, 0, -height * 0.56);
  ctx.quadraticCurveTo(width * 0.28, -height * 0.28, 0, -height * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawArrowArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startA: number,
  endA: number,
  ccw: boolean,
  width: number,
  c: Rgb,
  alpha: number,
): void {
  if (alpha <= 0.01 || radius <= 2) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(c, alpha * 0.92);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius, startA, endA, ccw);
  ctx.stroke();

  const tx = Math.cos(endA) * radius;
  const ty = Math.sin(endA) * radius;
  const dir = ccw ? endA - Math.PI * 0.5 : endA + Math.PI * 0.5;
  const head = Math.max(10, width * 2.4);
  ctx.fillStyle = rgba(c, alpha);
  ctx.beginPath();
  ctx.moveTo(tx + Math.cos(dir) * head * 0.6, ty + Math.sin(dir) * head * 0.6);
  ctx.lineTo(tx + Math.cos(dir + 2.45) * head, ty + Math.sin(dir + 2.45) * head);
  ctx.lineTo(tx + Math.cos(dir - 2.45) * head, ty + Math.sin(dir - 2.45) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
