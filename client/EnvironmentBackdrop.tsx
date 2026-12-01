import { useEffect, useRef } from 'react';
import type { EnvironmentType } from '../shared/types.ts';
import { getEnvironmentTheme, type EnvironmentEffectKind } from './environmentThemes.ts';

interface EnvironmentBackdropProps {
  environmentType: EnvironmentType | null | undefined;
  /** True in 2D mode (renders full background painting + dark vignette). False in 3D when Three.js renders scene.background. */
  renderImage?: boolean;
  /** True in 2D mode to animate floating weather particles on a 2D canvas. Disabled in 3D to avoid duplicate rAF loops. */
  enableCanvas?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rot: number;
  vrot: number;
  hueShift: number;
}

interface BoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

interface LightningBolt {
  segments: BoltSegment[];
  alpha: number;
  color: string;
}

function createBolt(width: number, height: number): LightningBolt {
  const startX = width * (0.14 + Math.random() * 0.72);
  let cx = startX;
  let cy = 0;
  const targetY = height * (0.45 + Math.random() * 0.42);
  const steps = 11;
  const segments: BoltSegment[] = [];
  const stepY = targetY / steps;

  for (let i = 0; i < steps; i++) {
    const nx = cx + (Math.random() - 0.5) * width * 0.085;
    const ny = cy + stepY * (0.8 + Math.random() * 0.4);
    segments.push({ x1: cx, y1: cy, x2: nx, y2: ny, width: 3.2 - i * 0.16 });
    if (i > 1 && i < steps - 2 && Math.random() < 0.45) {
      let bx = nx;
      let by = ny;
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let b = 0; b < 4; b++) {
        const bnx = bx + dir * (14 + Math.random() * 34);
        const bny = by + 18 + Math.random() * 28;
        segments.push({ x1: bx, y1: by, x2: bnx, y2: bny, width: 1.5 - b * 0.25 });
        bx = bnx;
        by = bny;
      }
    }
    cx = nx;
    cy = ny;
  }

  return {
    segments,
    alpha: 1,
    color: Math.random() < 0.45 ? '#7dd3fc' : '#e879f9',
  };
}

function seedParticles(
  kind: EnvironmentEffectKind,
  width: number,
  height: number,
  scale = 1,
): Particle[] {
  const baseCount =
    kind === 'lightning'
      ? 68
      : kind === 'snow'
        ? 75
        : kind === 'embers'
          ? 56
          : kind === 'stars'
            ? 64
            : kind === 'bubbles'
              ? 44
              : kind === 'gravity'
                ? 50
                : kind === 'bagua'
                  ? 42
                  : kind === 'chains'
                    ? 28
                    : 36;
  const count = Math.max(12, Math.round(baseCount * scale));

  return Array.from({ length: count }, () => spawnParticle(kind, width, height, true));
}

function spawnParticle(
  kind: EnvironmentEffectKind,
  w: number,
  h: number,
  initial: boolean,
): Particle {
  const randX = Math.random() * w;
  const randY = Math.random() * h;
  switch (kind) {
    case 'lightning':
      return {
        x: randX,
        y: initial ? randY : -20,
        vx: -95 - Math.random() * 60,
        vy: 560 + Math.random() * 260,
        size: 12 + Math.random() * 14,
        alpha: 0.2 + Math.random() * 0.3,
        phase: Math.random() * 6.28,
        rot: 0,
        vrot: 0,
        hueShift: Math.random(),
      };
    case 'bubbles':
      return {
        x: randX,
        y: initial ? randY : h + 16,
        vx: (Math.random() - 0.5) * 14,
        vy: -(24 + Math.random() * 42),
        size: 3 + Math.random() * 7,
        alpha: 0.28 + Math.random() * 0.42,
        phase: Math.random() * 6.28,
        rot: 0,
        vrot: 0,
        hueShift: Math.random(),
      };
    case 'stars':
      return {
        x: randX,
        y: randY,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        size: 1.5 + Math.random() * 2.8,
        alpha: 0.25 + Math.random() * 0.7,
        phase: Math.random() * 6.28,
        rot: Math.random() * 3.14,
        vrot: 0.4,
        hueShift: Math.random(),
      };
    case 'mist':
      return {
        x: randX,
        y: initial ? randY : -12,
        vx: 14 + Math.random() * 16,
        vy: 14 + Math.random() * 18,
        size: 4 + Math.random() * 4.5,
        alpha: 0.32 + Math.random() * 0.45,
        phase: Math.random() * 6.28,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 1.4,
        hueShift: Math.random(),
      };
    case 'snow':
      return {
        x: randX,
        y: initial ? randY : -10,
        vx: -18 - Math.random() * 28,
        vy: 42 + Math.random() * 62,
        size: 2 + Math.random() * 4.2,
        alpha: 0.42 + Math.random() * 0.48,
        phase: Math.random() * 6.28,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 1.5,
        hueShift: Math.random(),
      };
    case 'gravity':
      return {
        x: randX,
        y: initial ? randY : -12,
        vx: (Math.random() - 0.5) * 8,
        vy: 78 + Math.random() * 90,
        size: 2 + Math.random() * 3.2,
        alpha: 0.3 + Math.random() * 0.5,
        phase: Math.random() * 6.28,
        rot: 0,
        vrot: 0,
        hueShift: Math.random(),
      };
    case 'bagua':
      return {
        x: w * 0.5,
        y: h * 0.5,
        vx: Math.random() * 6.28, // angle
        vy: 0.12 + Math.random() * 0.35, // angular speed
        size: 0.18 + Math.random() * 0.32, // radius ratio
        alpha: 0.32 + Math.random() * 0.45,
        phase: Math.random() * 6.28,
        rot: 2 + Math.random() * 2.5,
        vrot: 0,
        hueShift: Math.random(),
      };
    case 'embers':
      return {
        x: randX,
        y: initial ? randY : h + 14,
        vx: (Math.random() - 0.35) * 26,
        vy: -(38 + Math.random() * 65),
        size: 2.2 + Math.random() * 3.8,
        alpha: 0.45 + Math.random() * 0.5,
        phase: Math.random() * 6.28,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 2,
        hueShift: Math.random(),
      };
    case 'chains':
      return {
        x: randX,
        y: initial ? randY : -24,
        vx: (Math.random() - 0.5) * 6,
        vy: 34 + Math.random() * 44,
        size: 5 + Math.random() * 4,
        alpha: 0.25 + Math.random() * 0.35,
        phase: Math.random() * 6.28,
        rot: (Math.random() - 0.5) * 0.24,
        vrot: (Math.random() - 0.5) * 0.2,
        hueShift: Math.random(),
      };
  }
}

export function EnvironmentBackdrop({
  environmentType,
  renderImage = true,
  enableCanvas = true,
}: EnvironmentBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = getEnvironmentTheme(environmentType);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enableCanvas || !canvas || !theme) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isMobile = Boolean(
      window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches,
    );
    let width = Math.max(320, canvas.clientWidth || window.innerWidth);
    let height = Math.max(200, canvas.clientHeight || window.innerHeight);

    const resize = () => {
      width = Math.max(320, canvas.clientWidth || window.innerWidth);
      height = Math.max(200, canvas.clientHeight || window.innerHeight);
      const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const kind = theme.effectKind;
    const particles = seedParticles(kind, width, height, isMobile ? 0.4 : 1);
    const bolts: LightningBolt[] = kind === 'lightning' ? [createBolt(width, height)] : [];
    let nextBoltIn = 0.7;
    let flashAlpha = kind === 'lightning' ? 0.35 : 0;
    let elapsed = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let rafId = 0;

    const drawBaguaRing = (cx: number, cy: number, radius: number, angle: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rIn = radius * 0.87;
        const rOut = radius * 0.96;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        for (let line = 0; line < 3; line++) {
          const r = rIn + ((rOut - rIn) * line) / 2;
          const broken = ((i >> line) & 1) === 1;
          if (broken) {
            ctx.moveTo(-14, -r);
            ctx.lineTo(-3, -r);
            ctx.moveTo(3, -r);
            ctx.lineTo(14, -r);
          } else {
            ctx.moveTo(-14, -r);
            ctx.lineTo(14, -r);
          }
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = now;
        if (!reducedMotion) rafId = requestAnimationFrame(frame);
        return;
      }
      if (isMobile && lastDrawTs > 0 && now - lastDrawTs < 42) {
        if (!reducedMotion) rafId = requestAnimationFrame(frame);
        return;
      }
      lastDrawTs = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += reducedMotion ? dt * 0.15 : dt;

      ctx.clearRect(0, 0, width, height);

      if (kind === 'lightning') {
        nextBoltIn -= dt;
        if (nextBoltIn <= 0 && !reducedMotion) {
          bolts.push(createBolt(width, height));
          if (Math.random() < 0.38) bolts.push(createBolt(width, height));
          flashAlpha = 0.24 + Math.random() * 0.2;
          nextBoltIn = 1.0 + Math.random() * 1.9;
        }
        if (flashAlpha > 0.005) {
          ctx.fillStyle = `rgba(192, 132, 252, ${flashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          flashAlpha = Math.max(0, flashAlpha - dt * 1.5);
        }

        // Storm rain streaks
        ctx.lineCap = 'round';
        for (const p of particles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > height + 30 || p.x < -30) {
            Object.assign(p, spawnParticle('lightning', width, height, false));
          }
          ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha.toFixed(2)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + p.size);
          ctx.stroke();
        }

        // Forked lightning bolts
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          ctx.save();
          if (!isMobile) {
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 16;
          }
          ctx.strokeStyle = `rgba(245, 243, 255, ${b.alpha.toFixed(2)})`;
          for (const seg of b.segments) {
            ctx.lineWidth = Math.max(0.8, seg.width);
            ctx.beginPath();
            ctx.moveTo(seg.x1, seg.y1);
            ctx.lineTo(seg.x2, seg.y2);
            ctx.stroke();
          }
          ctx.restore();
          b.alpha -= dt * 2.8;
          if (b.alpha <= 0) bolts.splice(i, 1);
        }
      } else if (kind === 'bubbles') {
        // Underwater sun shafts
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const rx = width * (0.18 + i * 0.22) + Math.sin(elapsed * 0.4 + i) * 28;
          const grad = ctx.createLinearGradient(rx, 0, rx + 65, height * 0.85);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.10)');
          grad.addColorStop(1, 'rgba(13, 148, 136, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(rx - 30, 0);
          ctx.lineTo(rx + 45, 0);
          ctx.lineTo(rx + 140, height * 0.9);
          ctx.lineTo(rx - 10, height * 0.9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        for (const p of particles) {
          p.y += p.vy * dt;
          p.x += Math.sin(elapsed * 1.8 + p.phase) * 14 * dt;
          if (p.y < -20) {
            Object.assign(p, spawnParticle('bubbles', width, height, false));
          }
          ctx.strokeStyle = `rgba(125, 211, 252, ${p.alpha.toFixed(2)})`;
          ctx.fillStyle = `rgba(34, 211, 238, ${(p.alpha * 0.25).toFixed(2)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (kind === 'stars') {
        const cx = width * 0.5;
        const cy = height * 0.46;
        const minDim = Math.min(width, height);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(elapsed * 0.08);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, minDim * 0.34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.rotate(-elapsed * 0.15);
        ctx.setLineDash([8, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, minDim * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        for (const p of particles) {
          p.x = (p.x + p.vx * dt + width) % width;
          p.y = (p.y + p.vy * dt + height) % height;
          const tw = 0.45 + 0.55 * Math.sin(elapsed * 2.4 + p.phase);
          ctx.fillStyle = `rgba(253, 224, 71, ${(p.alpha * tw).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'mist') {
        // Gentle drifting jade mist bands + lotus petals
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const yBand = height * (0.28 + i * 0.25);
          const xDrift = Math.sin(elapsed * 0.25 + i * 2) * 70;
          const grad = ctx.createRadialGradient(
            width * 0.5 + xDrift,
            yBand,
            20,
            width * 0.5 + xDrift,
            yBand,
            width * 0.48,
          );
          grad.addColorStop(0, 'rgba(110, 231, 183, 0.08)');
          grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, yBand - height * 0.22, width, height * 0.44);
        }
        ctx.restore();

        for (const p of particles) {
          p.x += (p.vx + Math.sin(elapsed + p.phase) * 10) * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          if (p.y > height + 16 || p.x > width + 20) {
            Object.assign(p, spawnParticle('mist', width, height, false));
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = `rgba(240, 253, 244, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (kind === 'snow') {
        for (const p of particles) {
          p.x += (p.vx + Math.sin(elapsed * 1.6 + p.phase) * 12) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 14 || p.x < -14) {
            Object.assign(p, spawnParticle('snow', width, height, false));
          }
          ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'gravity') {
        const pulse = 0.07 + 0.05 * Math.sin(elapsed * 2.2);
        const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.65);
        topGrad.addColorStop(0, `rgba(251, 191, 36, ${pulse.toFixed(3)})`);
        topGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, width, height * 0.65);

        for (const p of particles) {
          p.y += p.vy * dt;
          if (p.y > height + 14) {
            Object.assign(p, spawnParticle('gravity', width, height, false));
          }
          ctx.fillStyle = `rgba(253, 224, 71, ${p.alpha.toFixed(2)})`;
          ctx.fillRect(p.x, p.y, 1.8, p.size * 2.6);
        }
      } else if (kind === 'bagua') {
        const cx = width * 0.5;
        const cy = height * 0.5;
        const baseR = Math.min(width, height) * 0.37;
        drawBaguaRing(cx, cy, baseR, elapsed * 0.14, 'rgba(45, 212, 191, 0.20)');
        drawBaguaRing(cx, cy, baseR * 0.68, -elapsed * 0.22, 'rgba(251, 191, 36, 0.16)');

        for (const p of particles) {
          p.vx += p.vy * dt;
          const px = cx + Math.cos(p.vx) * (Math.min(width, height) * p.size);
          const py = cy + Math.sin(p.vx) * (Math.min(width, height) * p.size * 0.78);
          ctx.fillStyle =
            p.hueShift > 0.5
              ? `rgba(94, 234, 212, ${p.alpha.toFixed(2)})`
              : `rgba(251, 191, 36, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.rot, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'embers') {
        for (const p of particles) {
          p.x += (p.vx + Math.sin(elapsed * 2.1 + p.phase) * 16) * dt;
          p.y += p.vy * dt;
          if (p.y < -16 || p.x > width + 20 || p.x < -20) {
            Object.assign(p, spawnParticle('embers', width, height, false));
          }
          ctx.fillStyle =
            p.hueShift > 0.35
              ? `rgba(251, 146, 60, ${p.alpha.toFixed(2)})`
              : `rgba(248, 113, 113, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'chains') {
        for (const p of particles) {
          p.x += Math.sin(elapsed * 1.4 + p.phase) * 8 * dt;
          p.y += p.vy * dt;
          if (p.y > height + 30) {
            Object.assign(p, spawnParticle('chains', width, height, false));
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot + Math.sin(elapsed * 1.2 + p.phase) * 0.08);
          ctx.strokeStyle =
            p.hueShift > 0.65
              ? `rgba(245, 158, 11, ${p.alpha.toFixed(2)})`
              : `rgba(148, 163, 184, ${(p.alpha * 0.72).toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.55, p.size * 1.25, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [theme, enableCanvas]);

  if (!theme) return null;

  return (
    <div
      className={`env-backdrop env-backdrop--${theme.effectKind} ${
        renderImage ? 'env-backdrop--with-art' : 'env-backdrop--overlay-only'
      }`}
      aria-hidden="true"
    >
      {renderImage && (
        <div
          key={theme.type}
          className="env-backdrop-art"
          style={{ backgroundImage: `url("${theme.imageUrl}")` }}
        />
      )}
      <div
        className="env-backdrop-vignette"
        style={
          {
            '--env-accent': theme.accentCss,
          } as React.CSSProperties
        }
      />
      {enableCanvas && <canvas ref={canvasRef} className="env-backdrop-canvas" />}
    </div>
  );
}
