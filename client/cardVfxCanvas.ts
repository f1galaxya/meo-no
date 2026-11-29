import type { FullScreenVfxEvent } from './cardVfxSpecs.ts';
import { CARDS_TACTICS_VARIANTS, drawCardsOrTacticsVfx } from './vfx/vfxCardsAndTactics.ts';
import { CATACLYSM_WORLDS_VARIANTS, drawCataclysmOrWorldVfx } from './vfx/vfxCataclysmAndWorlds.ts';
import { COMBAT_DEFENSE_VARIANTS, drawCombatOrDefenseVfx } from './vfx/vfxCombatAndDefense.ts';
import { type VfxDrawCtx, clamp01, hexRgb, rgba } from './vfx/vfxPrimitives.ts';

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
  const speed = (140 + Math.random() * 440) * (0.75 + event.tier * 0.25) * scale;
  return {
    x: cx + Math.cos(a) * (12 + Math.random() * 34) * scale,
    y: cy + Math.sin(a) * (12 + Math.random() * 34) * scale,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed - (event.effectKind === 'skyInferno' ? 95 * scale : 0),
    size: (2.2 + Math.random() * 4.5) * scale,
    alpha: 0.7 + Math.random() * 0.3,
    life: 0,
    maxLife: 0.38 + Math.random() * 0.65,
    color: Math.random() > 0.38 ? pri : sec,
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
  const scaleOf = () => Math.max(0.55, Math.min(w, h) / 760);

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

    // Subtle full-screen radial vignette + colored energy flash
    const bgAlpha = event.tier === 3 ? 0.36 : event.tier === 2 ? 0.26 : 0.16;
    const fadeOut = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
    const bg = ctx.createRadialGradient(centerX, centerY, 20 * scale, centerX, centerY, Math.max(w, h) * 0.68);
    bg.addColorStop(0, rgba(pri, bgAlpha * fadeOut));
    bg.addColorStop(0.55, rgba(sec, bgAlpha * 0.28 * fadeOut));
    bg.addColorStop(1, 'rgba(6,8,16,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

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

    // Zero generic fallback in production — safe emergency ring only if called with mock unknown test kind
    if (!handled) {
      ctx.save();
      ctx.strokeStyle = rgba(pri, 0.75 * fadeOut);
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(centerX, centerY, (40 + t * 180) * scale, 0, Math.PI * 2);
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
