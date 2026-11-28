import * as THREE from 'three';
import {
  CARD_DEFINITIONS,
  CARD_ROLE_STYLES,
  EXTENSION_BADGES,
} from '../../shared/cardRoles.ts';
import type { CardType } from '../../shared/types.ts';
import { getCardName, getCardNameStyle, type CardNameStyle } from '../cardNaming.ts';
import { AVAILABLE_CARD_IMAGES } from '../generatedCardImages.ts';
import { createCardBackTexture } from './cards3d.ts';

export { createCardBackTexture };

const textureCache = new Map<string, THREE.CanvasTexture>();
const artImageCache = new Map<CardType, HTMLImageElement>();

function drawCardArtWindow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  accent: string,
  roleLabel: string,
  roleIcon: string,
  badgeBg: string,
  badgeText: string,
): void {
  const artX = 44;
  const artY = 148;
  const artW = width - 88;
  const artH = 368;
  const iw = img.naturalWidth || img.width || 512;
  const ih = img.naturalHeight || img.height || 512;
  const scale = Math.max(artW / iw, artH / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const drawX = artX + (artW - drawW) / 2;
  const drawY = artY + (artH - drawH) / 2;

  ctx.save();
  roundedRect(ctx, artX, artY, artW, artH, 18);
  ctx.clip();
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  const scrim = ctx.createLinearGradient(0, artY + artH - 104, 0, artY + artH);
  scrim.addColorStop(0, 'rgba(6, 5, 10, 0)');
  scrim.addColorStop(1, 'rgba(6, 5, 10, 0.78)');
  ctx.fillStyle = scrim;
  ctx.fillRect(artX, artY + artH - 104, artW, 104);
  ctx.restore();

  ctx.save();
  roundedRect(ctx, artX, artY, artW, artH, 18);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(accent, 0.72);
  ctx.stroke();
  ctx.restore();

  roundedRect(ctx, width * 0.5 - 115, height - 242, 230, 38, 19);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${roleIcon} ${roleLabel}`, width * 0.5, height - 223);
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines.join(' ');
    if (joined.length < text.trim().length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(245, 158, 11, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createGameCardTexture(
  type: CardType,
  nameStyle: CardNameStyle = getCardNameStyle(),
): THREE.CanvasTexture {
  const cacheKey = `${nameStyle}:${type}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const width = 512;
  const height = 716;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const def = CARD_DEFINITIONS[type];
  const roleStyle = CARD_ROLE_STYLES[def.role];
  const extBadge = EXTENSION_BADGES[def.extension];
  const title = getCardName(type, nameStyle);
  const shortLine = `${def.keyword} · ${def.shortDesc}`;
  const accent = roleStyle.accent;
  const isGamble = def.role === 'gamble';
  const isRitual = def.role === 'ritual';
  const isDawn = def.role === 'dawn';
  const isDusk = def.role === 'dusk';
  const isJewel =
    def.role === 'environment' || def.role === 'noDefuse' || def.role === 'lowHand';

  // Role-colored card body
  roundedRect(ctx, 10, 10, width - 20, height - 20, 38);
  if (isGamble) {
    const splitGrad = ctx.createLinearGradient(0, 0, width, height);
    splitGrad.addColorStop(0, '#DC2626');
    splitGrad.addColorStop(0.482, '#B91C1C');
    splitGrad.addColorStop(0.496, '#FACC15');
    splitGrad.addColorStop(0.504, '#FACC15');
    splitGrad.addColorStop(0.518, '#18181B');
    splitGrad.addColorStop(1, '#09090B');
    ctx.fillStyle = splitGrad;
  } else if (isRitual) {
    const prismGrad = ctx.createLinearGradient(0, 0, width, height);
    prismGrad.addColorStop(0, '#1E1B4B');
    prismGrad.addColorStop(0.32, '#312E81');
    prismGrad.addColorStop(0.65, '#4C1D95');
    prismGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = prismGrad;
  } else if (isDawn) {
    const dawnGrad = ctx.createLinearGradient(0, 0, width, height);
    dawnGrad.addColorStop(0, '#451A03');
    dawnGrad.addColorStop(0.45, '#92400E');
    dawnGrad.addColorStop(0.8, '#78350F');
    dawnGrad.addColorStop(1, '#1C1917');
    ctx.fillStyle = dawnGrad;
  } else if (isDusk) {
    const duskGrad = ctx.createLinearGradient(0, 0, width, height);
    duskGrad.addColorStop(0, '#0F172A');
    duskGrad.addColorStop(0.45, '#1E1B4B');
    duskGrad.addColorStop(0.8, '#3B0764');
    duskGrad.addColorStop(1, '#09090B');
    ctx.fillStyle = duskGrad;
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, roleStyle.surfaceHighlight);
    bgGrad.addColorStop(0.58, roleStyle.surfaceBg);
    bgGrad.addColorStop(1, '#0B0B0E');
    ctx.fillStyle = bgGrad;
  }
  ctx.fill();

  const glow = ctx.createRadialGradient(width * 0.5, height * 0.42, 24, width * 0.5, height * 0.42, 260);
  glow.addColorStop(0, hexToRgba(accent, 0.36));
  glow.addColorStop(0.6, hexToRgba(accent, 0.12));
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  roundedRect(ctx, 10, 10, width - 20, height - 20, 38);
  ctx.fill();

  if (isRitual) {
    const prismDots: Array<[number, number, string]> = [
      [width * 0.22, height * 0.25, 'rgba(103, 232, 249, 0.28)'],
      [width * 0.78, height * 0.28, 'rgba(249, 168, 212, 0.26)'],
      [width * 0.5, height * 0.65, 'rgba(254, 240, 138, 0.2)'],
    ];
    for (const [px, py, pcol] of prismDots) {
      const pg = ctx.createRadialGradient(px, py, 8, px, py, 160);
      pg.addColorStop(0, pcol);
      pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pg;
      roundedRect(ctx, 10, 10, width - 20, height - 20, 38);
      ctx.fill();
    }
  } else if (isJewel) {
    const jg = ctx.createRadialGradient(width * 0.28, height * 0.24, 6, width * 0.28, height * 0.24, 150);
    jg.addColorStop(0, hexToRgba(roleStyle.borderColor, 0.34));
    jg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = jg;
    roundedRect(ctx, 10, 10, width - 20, height - 20, 38);
    ctx.fill();
  }

  // Outer & inner functional frame
  ctx.lineWidth =
    def.role === 'bomb' || def.role === 'trap' || isRitual || isGamble || isDawn || isDusk ? 12 : 9;
  ctx.strokeStyle = roleStyle.borderColor;
  roundedRect(ctx, 18, 18, width - 36, height - 36, 32);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  roundedRect(ctx, 32, 32, width - 64, height - 64, 24);
  ctx.stroke();

  // Top header ribbon
  roundedRect(ctx, 44, 44, width - 88, 92, 20);
  ctx.fillStyle = 'rgba(12, 10, 18, 0.78)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(accent, 0.78);
  ctx.stroke();

  // Top-left functional corner index (icon + short cornerBadge)
  roundedRect(ctx, 56, 56, 76, 68, 16);
  ctx.fillStyle = roleStyle.badgeBg;
  ctx.fill();
  ctx.font = def.cornerBadge
    ? '30px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'
    : '38px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = roleStyle.badgeText;
  ctx.fillText(roleStyle.icon, 94, def.cornerBadge ? 79 : 91);
  if (def.cornerBadge) {
    ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(def.cornerBadge, 94, 109);
  }

  // Subtle top-right extension watermark (~70% opacity)
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.font = '26px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(extBadge.icon, width - 64, 90);
  ctx.restore();

  // Card title
  let titleSize = 32;
  ctx.font = `800 ${titleSize}px "Segoe UI", system-ui, sans-serif`;
  while (titleSize > 20 && ctx.measureText(title).width > width - 250) {
    titleSize -= 2;
    ctx.font = `800 ${titleSize}px "Segoe UI", system-ui, sans-serif`;
  }
  ctx.fillStyle = roleStyle.textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 146, 90);

  // Center illustration medallion
  const cx = width * 0.5;
  const cy = height * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 124 - i * 24, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(accent, 0.11 + i * 0.08);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = hexToRgba(accent, 0.36 + i * 0.14);
    ctx.stroke();
  }
  ctx.font = '122px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = hexToRgba(accent, 0.65);
  ctx.shadowBlur = 22;
  ctx.fillText(roleStyle.icon, 0, 4);
  ctx.restore();

  // High-contrast role pill above footer
  roundedRect(ctx, width * 0.5 - 115, height - 242, 230, 38, 19);
  ctx.fillStyle = roleStyle.badgeBg;
  ctx.fill();
  ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = roleStyle.badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${roleStyle.icon} ${roleStyle.label}`, width * 0.5, height - 223);

  // Compact 1-line description box
  roundedRect(ctx, 44, height - 186, width - 88, 128, 20);
  ctx.fillStyle = 'rgba(9, 8, 16, 0.86)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(accent, 0.72);
  ctx.stroke();

  ctx.font = '700 23px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = roleStyle.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const lines = wrapLines(ctx, shortLine, width - 128, 2);
  const startY = height - 156 + (lines.length === 1 ? 16 : 0);
  lines.forEach((line, idx) => {
    ctx.fillText(line, width * 0.5, startY + idx * 34);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(cacheKey, tex);

  if (AVAILABLE_CARD_IMAGES.has(type) && typeof Image !== 'undefined') {
    const cachedImg = artImageCache.get(type);
    if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
      drawCardArtWindow(
        ctx,
        cachedImg,
        width,
        height,
        accent,
        roleStyle.label,
        roleStyle.icon,
        roleStyle.badgeBg,
        roleStyle.badgeText,
      );
      tex.needsUpdate = true;
    } else if (!cachedImg) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth <= 0) return;
        artImageCache.set(type, img);
        drawCardArtWindow(
          ctx,
          img,
          width,
          height,
          accent,
          roleStyle.label,
          roleStyle.icon,
          roleStyle.badgeBg,
          roleStyle.badgeText,
        );
        tex.needsUpdate = true;
      };
      img.src = `/cards/${type}.webp`;
    }
  }

  return tex;
}
