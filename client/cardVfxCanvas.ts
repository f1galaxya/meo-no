import type { FullScreenVfxEvent } from './cardVfxSpecs.ts';
import { CARDS_TACTICS_VARIANTS, drawCardsOrTacticsVfx } from './vfx/vfxCardsAndTactics.ts';
import { CATACLYSM_WORLDS_VARIANTS, drawCataclysmOrWorldVfx } from './vfx/vfxCataclysmAndWorlds.ts';
import { COMBAT_DEFENSE_VARIANTS, drawCombatOrDefenseVfx } from './vfx/vfxCombatAndDefense.ts';
import {
  type VfxDrawCtx,
  clamp01,
  drawScreenEdgeVignette,
  drawSpeedLines,
  hexRgb,
  rgba,
} from './vfx/vfxPrimitives.ts';

export const ALL_BESPOKE_VFX_VARIANTS = new Set<string>([
  ...COMBAT_DEFENSE_VARIANTS,
  ...CARDS_TACTICS_VARIANTS,
  ...CATACLYSM_WORLDS_VARIANTS,
]);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: { r: number; g: number; b: number };
}

function createParticle(cx: number, cy: number, scale: number, event: FullScreenVfxEvent): Particle {
  const pri = hexRgb(event.primaryHex);
  const sec = hexRgb(event.secondaryHex);
  const a = Math.random() * Math.PI * 2;
  const speed = (220 + Math.random() * 640) * (0.85 + event.tier * 0.25) * scale;
  return {
    x: cx + Math.cos(a) * (16 + Math.random() * 54) * scale,
    y: cy + Math.sin(a) * (16 + Math.random() * 54) * scale,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed - (event.effectKind === 'skyInferno' ? 135 * scale : 0),
    size: (2.6 + Math.random() * 5.2) * scale,
    alpha: 0.72 + Math.random() * 0.28,
    life: 0,
    maxLife: 0.42 + Math.random() * 0.72,
    color: Math.random() > 0.36 ? pri : sec,
  };
}

export function mountCardVfxCanvas(canvas: HTMLCanvasElement, event: FullScreenVfxEvent): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let rafId = 0;
  let stopped = false;
  let w = 1;
  let h = 1;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, window.innerWidth);
    h = Math.max(1, window.innerHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const cx = () => w * 0.5;
  const cy = () => h * 0.48;
  // Full-viewport scale (~1.62x larger than legacy 760 baseline so center art fills 65-85% of viewport)
  const scaleOf = () => Math.max(0.85, Math.min(w, h) / 470);

  const particleBudget = event.tier === 3 ? 150 : event.tier === 2 ? 96 : 46;
  const particles: Particle[] = Array.from({ length: particleBudget }, () =>
    createParticle(cx(), cy(), scaleOf(), event),
  );

  const pri = hexRgb(event.primaryHex);
  const sec = hexRgb(event.secondaryHex);
  const startMs = performance.now();
  let lastMs = startMs;
  const durationSec = Math.max(0.45, event.durationMs / 1000);

  const frame = (nowMs: number) => {
    if (stopped) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    const rawSec = (nowMs - startMs) / 1000;
    const t = clamp01(rawSec / durationSec);

    const centerX = cx();
    const centerY = cy();
    const scale = scaleOf();

    ctx.clearRect(0, 0, w, h);

    // Full-screen radial backdrop + colored edge aura framing + impact speedlines
    const bgAlpha = event.tier === 3 ? 0.44 : event.tier === 2 ? 0.34 : 0.24;
    const fadeOut = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
    const bg = ctx.createRadialGradient(centerX, centerY, 24 * scale, centerX, centerY, Math.max(w, h) * 0.78);
    bg.addColorStop(0, rgba(pri, bgAlpha * fadeOut));
    bg.addColorStop(0.55, rgba(sec, bgAlpha * 0.34 * fadeOut));
    bg.addColorStop(1, 'rgba(6,8,16,0.08)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawScreenEdgeVignette(ctx, w, h, pri, sec, fadeOut * (0.45 + event.tier * 0.16), event.tier);
    drawSpeedLines(
      ctx,
      w,
      h,
      centerX,
      centerY,
      event.tier === 3 ? 28 : event.tier === 2 ? 20 : 14,
      rawSec * 0.4,
      sec,
      (1 - clamp01(t / 0.65)) * 0.55,
    );

    if (t < 0.11 && (event.hitStopFlash || event.tier === 3)) {
      const flash = (1 - t / 0.11) * (event.tier === 3 ? 0.32 : 0.22);
      ctx.fillStyle = rgba({ r: 255, g: 250, b: 235 }, flash);
      ctx.fillRect(0, 0, w, h);
    }

    // Dispatch exact bespoke animation module
    const drawCtx: VfxDrawCtx = {
      ctx,
      w,
      h,
      cx: centerX,
      cy: centerY,
      scale,
      t,
      rawSec,
      event,
      pri,
      sec,
    };

    const handled =
      drawCombatOrDefenseVfx(drawCtx) ||
      drawCardsOrTacticsVfx(drawCtx) ||
      drawCataclysmOrWorldVfx(drawCtx);

    if (!handled) {
      ctx.save();
      ctx.strokeStyle = rgba(pri, 0.75 * fadeOut);
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(centerX, centerY, (40 + t * 220) * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Fast additive particles without per-particle shadowBlur
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      const ratio = 1 - p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;

      const a = p.alpha * ratio * fadeOut;
      if (a <= 0.01) continue;
      ctx.fillStyle = rgba(p.color, a * 0.35);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(p.color, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (t < 1) {
      rafId = requestAnimationFrame(frame);
    }
  };

  rafId = requestAnimationFrame(frame);

  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}
