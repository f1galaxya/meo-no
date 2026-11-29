import {
  type VfxDrawCtx,
  clamp01,
  drawArrowArc,
  drawCrescentSlash,
  drawFlameTongue,
  drawGlowingCard,
  drawLightningBolt,
  drawPhoenixWings,
  drawPolygon,
  drawRadialGlow,
  drawShockwave,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  envelope,
  rgba,
  subProg,
} from './vfxPrimitives.ts';

export const COMBAT_DEFENSE_VARIANTS = new Set<string>([
  'blockingPalm',
  'nopeX',
  'standard',
  'megaWave',
  'singularity',
  'luckyClover',
  'sacrificeBurn',
  'crimsonRescue',
  'phoenix4Draw',
  'doubleArc',
  'sniperLance',
  'selfBeats3',
  'shatter2',
  'halveBlade',
  'skyHoming',
  'amberShell',
  'goldenCrown',
  'shatterNope',
  'hexMirror',
  'fireWallNope',
  'empCrush',
  'solarHalo',
  'afterimage',
  'reverseRing',
  'lightningBreak',
  'zapDraw',
  'burnEvade',
]);

function drawBlockingPalm(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec } = d;
  const env = envelope(t, 0.08, 0.82);
  const punch = easeOutBack(clamp01(t / 0.22));
  const palmScale = (0.78 + punch * 0.42) * scale;
  const crimson = { r: 255, g: 58, b: 92 };

  // Incoming crimson beam originating from left viewport edge x = 0, shattering at palm barrier
  const beamEnd = easeOutCubic(subProg(t, 0, 0.24));
  const impactGlow = 1 - subProg(t, 0.25, 0.85);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hitX = cx - 80 * scale;
  const xEnd = hitX * beamEnd;
  ctx.strokeStyle = rgba(crimson, env * (0.45 + impactGlow * 0.5));
  ctx.lineWidth = 22 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, cy + 75 * scale);
  ctx.lineTo(xEnd, cy + (1 - beamEnd) * 75 * scale);
  ctx.stroke();

  if (t > 0.16) {
    const defl = easeOutCubic(subProg(t, 0.16, 0.78));
    for (const sgn of [-1, 1]) {
      ctx.strokeStyle = rgba(crimson, env * (1 - defl) * 0.82);
      ctx.lineWidth = 6 * scale;
      ctx.beginPath();
      ctx.moveTo(hitX, cy);
      ctx.lineTo(hitX - (90 + 260 * defl) * scale, cy + sgn * 250 * defl * scale);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i - 2.5) * 0.45;
      const sd = 40 + defl * 210 * scale;
      ctx.fillStyle = rgba({ r: 255, g: 220, b: 140 }, env * (1 - defl));
      ctx.beginPath();
      ctx.arc(hitX + Math.cos(a) * sd, cy + Math.sin(a) * sd, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (t > 0.14) {
    const ringP = easeOutCubic(subProg(t, 0.14, 0.92));
    drawShockwave(ctx, cx, cy, (90 + ringP * w * 0.44), 12 * (1 - ringP * 0.5) * scale, pri, env * (1 - ringP) * 0.92);
    drawShockwave(ctx, cx, cy, (60 + ringP * w * 0.3), 6 * scale, sec, env * (1 - ringP) * 0.72);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(palmScale, palmScale);

  ctx.save();
  ctx.rotate(t * 0.65);
  ctx.globalCompositeOperation = 'lighter';
  drawPolygon(ctx, 0, 0, 140, 8, Math.PI / 8);
  ctx.strokeStyle = rgba(sec, env * 0.58);
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  drawRadialGlow(ctx, 0, 0, 165, pri, env * 0.58, true);

  const drawFinger = (fx: number, fy: number, fw: number, fh: number, rot = 0) => {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rot);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-fw * 0.5, -fh, fw, fh, fw * 0.48);
    } else {
      ctx.rect(-fw * 0.5, -fh, fw, fh);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  ctx.fillStyle = rgba({ r: 235, g: 255, b: 250 }, env * 0.95);
  ctx.strokeStyle = rgba(pri, env);
  ctx.lineWidth = 4;

  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(-50, -16, 100, 102, 32);
  } else {
    ctx.rect(-50, -16, 100, 102);
  }
  ctx.fill();
  ctx.stroke();

  drawFinger(-35, -8, 21, 70, -0.09);
  drawFinger(-12, -13, 22, 85, -0.02);
  drawFinger(13, -12, 22, 80, 0.03);
  drawFinger(36, -6, 20, 62, 0.1);
  drawFinger(-50, 38, 23, 56, -0.78);

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(sec, env * 0.92);
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.arc(0, 34, 23, 0, Math.PI * 2);
  ctx.moveTo(-14, 20);
  ctx.lineTo(14, 48);
  ctx.moveTo(14, 20);
  ctx.lineTo(-14, 48);
  ctx.stroke();
  ctx.restore();
}

function drawBombExplode(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec, event } = d;
  const isMega = event.variant === 'megaWave';
  const mult = isMega ? 1.3 : 1;
  const env = envelope(t, 0.05, 0.8);
  const blastP = easeOutCubic(subProg(t, 0.04, 0.74));

  if (t < 0.14) {
    const fuseP = t / 0.14;
    drawRadialGlow(ctx, cx, cy, (68 - fuseP * 38) * scale, { r: 255, g: 245, b: 190 }, 0.96, true);
  }

  // Rising mushroom plume & flying debris shards
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const stemH = 260 * blastP * mult * scale;
  const stemG = ctx.createLinearGradient(cx, cy + 90 * scale, cx, cy - stemH);
  stemG.addColorStop(0, rgba(sec, env * 0.85));
  stemG.addColorStop(0.7, rgba(pri, env * 0.55));
  stemG.addColorStop(1, rgba(pri, 0));
  ctx.fillStyle = stemG;
  ctx.fillRect(cx - 46 * scale, cy - stemH, 92 * scale, stemH + 80 * scale);

  const shards = isMega ? 14 : 8;
  for (let i = 0; i < shards; i++) {
    const a = (i * Math.PI * 2) / shards + 0.25;
    const dist = (60 + blastP * 360 * mult) * scale;
    const sx = cx + Math.cos(a) * dist;
    const sy = cy + Math.sin(a) * dist * 0.8;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a + t * 5);
    ctx.fillStyle = rgba(i % 2 === 0 ? sec : pri, env * (1 - blastP * 0.4));
    ctx.fillRect(-9 * scale, -3.5 * scale, 18 * scale, 7 * scale);
    ctx.restore();
  }
  ctx.restore();

  drawRadialGlow(ctx, cx, cy, (155 + blastP * 280 * mult) * scale, pri, env * 0.88, true);
  drawRadialGlow(ctx, cx, cy, (85 + blastP * 140 * mult) * scale, { r: 255, g: 245, b: 205 }, env * (1 - blastP * 0.45), true);

  ctx.save();
  const puffCount = isMega ? 14 : 10;
  for (let i = 0; i < puffCount; i++) {
    const a = (i * Math.PI * 2) / puffCount + blastP * 0.35;
    const dist = (55 + blastP * 185 * mult) * scale;
    const pr = (36 + blastP * 48) * scale;
    ctx.fillStyle = rgba({ r: 26, g: 12, b: 12 }, env * (1 - blastP * 0.6) * 0.58);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawShockwave(ctx, cx, cy, 55 * scale + blastP * w * 0.52 * mult, 14 * (1 - blastP * 0.5) * scale, pri, env * (1 - blastP * 0.45));
  drawShockwave(ctx, cx, cy, 28 * scale + blastP * w * 0.36 * mult, 8 * scale, sec, env * (1 - blastP * 0.5));
  if (isMega) {
    drawShockwave(ctx, cx, cy, 90 * scale + blastP * w * 0.62, 6 * scale, { r: 255, g: 225, b: 140 }, env * (1 - blastP * 0.5));
  }
}

function drawImplodeHole(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec } = d;
  const collapseP = subProg(t, 0, 0.55);
  const reboundP = subProg(t, 0.55, 1);
  const maxReach = Math.max(w, h) * 0.58;
  const holeR = (t < 0.55 ? 145 - easeInOutQuad(collapseP) * 112 : 34 + easeOutBack(reboundP) * 320) * scale;

  ctx.save();
  if (t < 0.6) {
    ctx.globalCompositeOperation = 'lighter';
    const inPull = 1 - collapseP;
    for (let i = 0; i < 24; i++) {
      const baseA = (i * Math.PI * 2) / 24 + t * 4.8;
      const rOuter = (180 * scale + inPull * maxReach * 0.85);
      const rInner = Math.max(24 * scale, holeR * 0.85);
      ctx.strokeStyle = rgba(i % 2 === 0 ? pri : sec, inPull * 0.86 + 0.12);
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(baseA) * rOuter, cy + Math.sin(baseA) * rOuter);
      ctx.quadraticCurveTo(
        cx + Math.cos(baseA + 0.65) * (rOuter * 0.52),
        cy + Math.sin(baseA + 0.65) * (rOuter * 0.52),
        cx + Math.cos(baseA + 1.15) * rInner,
        cy + Math.sin(baseA + 1.15) * rInner,
      );
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(5,3,14,0.97)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(20 * scale, holeR * 0.6), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.3 + t * 0.9);
    ctx.strokeStyle = rgba(sec, 0.92);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(42 * scale, holeR * 1.65), Math.max(14 * scale, holeR * 0.48), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    const fade = 1 - reboundP;
    drawRadialGlow(ctx, cx, cy, maxReach * reboundP, pri, fade * 0.92, true);
    drawShockwave(ctx, cx, cy, maxReach * reboundP * 1.1, 16 * fade * scale, sec, fade * 0.96);
    drawShockwave(ctx, cx, cy, maxReach * reboundP * 0.72, 8 * scale, pri, fade * 0.86);
  }
  ctx.restore();
}

function drawDefuseLaser(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const v = event.variant;
  const lockP = easeOutCubic(subProg(t, 0.1, 0.74));
  drawRadialGlow(ctx, cx, cy, 160 * scale, pri, env * 0.52, true);

  if (v === 'luckyClover') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 2.2);
    ctx.globalCompositeOperation = 'lighter';
    const leafDist = 48 * easeOutBack(clamp01(t / 0.35)) * scale;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.fillStyle = rgba(pri, env * 0.48);
      ctx.strokeStyle = rgba(sec, env * 0.95);
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * leafDist, Math.sin(a) * leafDist, 42 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawRadialGlow(ctx, 0, 0, 56 * scale, { r: 255, g: 250, b: 190 }, env * 0.92, true);
    ctx.restore();
    drawShockwave(ctx, cx, cy, (60 + lockP * 320) * scale, 7 * scale, sec, env * (1 - lockP * 0.5));
  } else if (v === 'sacrificeBurn') {
    // 2 burning cards engulfed in flames converging at center to quench bomb blast
    const dist = 140 * (1 - lockP) * scale;
    for (const sgn of [-1, 1]) {
      const kx = cx + sgn * dist;
      drawFlameTongue(ctx, kx, cy + 52 * scale, 48 * scale, 145 * scale, sgn * -0.12, pri, sec, env * 0.9);
      drawGlowingCard(ctx, kx, cy, 78 * scale, 114 * scale, sgn * (-0.24 + lockP * 0.24), sec, pri, env * 0.95, true);
    }
    drawShockwave(ctx, cx, cy, (55 + lockP * 340) * scale, 9 * scale, { r: 52, g: 211, b: 153 }, env * (1 - lockP * 0.45));
  } else if (v === 'crimsonRescue') {
    for (const sgn of [-1, 1]) {
      drawLightningBolt(ctx, sgn < 0 ? 0 : w, 0, cx, cy, Math.floor(t * 15) + sgn, 34 * scale, 9, 5 * scale, sgn > 0 ? pri : sec, env);
      drawCrescentSlash(ctx, cx, cy, 130 * scale, sgn > 0 ? 0 : Math.PI, Math.PI * 0.95, 11 * scale, pri, sec, lockP, env);
    }
    drawShockwave(ctx, cx, cy, (65 + lockP * 340) * scale, 9 * scale, pri, env * (1 - lockP * 0.5));
  } else if (v === 'phoenix4Draw') {
    drawPhoenixWings(ctx, cx, cy + 16 * scale, Math.min(w * 0.44, 340 * scale), subProg(t, 0.08, 0.55), pri, sec, env);
    drawRadialGlow(ctx, cx, cy, 145 * scale, sec, env * 0.85, true);
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI * 0.75 + i * (Math.PI * 0.5);
      const dist = (85 + lockP * 185) * scale;
      drawGlowingCard(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 48 * scale, 70 * scale, a + Math.PI * 0.5, sec, pri, env * 0.94, true);
    }
  } else {
    // 'standard' full-width precision defuse laser spanning 0..w
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.96);
    ctx.lineWidth = 7 * scale;
    const beamX = easeOutCubic(subProg(t, 0.06, 0.42)) * w;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(beamX, cy);
    ctx.stroke();
    ctx.restore();
    drawCrescentSlash(ctx, cx, cy, 118 * scale, -Math.PI * 0.5, Math.PI * 1.45, 10 * scale, pri, sec, lockP, env);
    drawCrescentSlash(ctx, cx, cy, 118 * scale, Math.PI * 0.5, Math.PI * 1.45, 10 * scale, sec, pri, lockP, env);
    drawShockwave(ctx, cx, cy, (65 + lockP * 330) * scale, 8 * scale, pri, env * (1 - lockP * 0.45));
  }
}

function drawEnergySlash(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.05, 0.8);
  const v = event.variant;
  const white = { r: 255, g: 245, b: 225 };

  if (v === 'sniperLance') {
    const p = easeOutCubic(subProg(t, 0.08, 0.44));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawPolygon(ctx, cx, cy, (115 - p * 55) * scale, 4, Math.PI / 4);
    ctx.strokeStyle = rgba(sec, env * 0.92);
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    const len = p * w;
    ctx.strokeStyle = rgba(pri, env * 0.52);
    ctx.lineWidth = 34 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.5, cy);
    ctx.lineTo(cx + len * 0.5, cy);
    ctx.stroke();

    ctx.strokeStyle = rgba(white, env);
    ctx.lineWidth = 10 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.5, cy);
    ctx.lineTo(cx + len * 0.5, cy);
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (45 + p * 360) * scale, 8 * scale, sec, env * (1 - p * 0.5));
  } else if (v === 'selfBeats3') {
    for (let i = 0; i < 3; i++) {
      const p = subProg(t, i * 0.1, i * 0.1 + 0.45);
      drawCrescentSlash(ctx, cx, cy, (105 + i * 38) * scale, -0.75 + i * 0.38, Math.PI * 1.2, 12 * scale, pri, white, p, env);
      drawShockwave(ctx, cx, cy, (55 + p * (170 + i * 55)) * scale, 5 * scale, sec, env * (1 - p * 0.65));
    }
  } else if (v === 'shatter2') {
    const cleave = easeOutCubic(subProg(t, 0.08, 0.5));
    const split = easeOutCubic(subProg(t, 0.22, 0.86));
    drawCrescentSlash(ctx, cx, cy, 205 * scale, -Math.PI * 0.6, Math.PI * 1.1, 18 * scale, pri, white, cleave, env);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + dir * split * 145 * scale, cy + split * 32 * scale);
      ctx.rotate(dir * split * 0.52);
      drawPolygon(ctx, 0, 0, 56 * scale, 6, 0);
      ctx.strokeStyle = rgba(sec, env * (1 - split * 0.62));
      ctx.lineWidth = 3.5 * scale;
      ctx.stroke();
      ctx.restore();
    }
  } else if (v === 'halveBlade') {
    const p = easeOutCubic(subProg(t, 0.06, 0.55));
    drawCrescentSlash(ctx, cx, cy, 265 * scale, -0.78, Math.PI * 0.88, 20 * scale, pri, white, p, env);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(white, env * (1 - subProg(t, 0.5, 1)));
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * p, h * (1 - p));
    ctx.stroke();
    ctx.restore();
  } else if (v === 'skyHoming') {
    const dive = easeOutCubic(subProg(t, 0.05, 0.62));
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 240 * (1 - dive) * scale;
      const sy = dive * cy;
      drawCrescentSlash(ctx, sx, sy, 108 * scale, Math.PI * 0.5 - i * 0.35, Math.PI, 12 * scale, sec, white, dive, env);
    }
    drawShockwave(ctx, cx, cy, (50 + dive * 370) * scale, 9 * scale, pri, env * (1 - dive * 0.5));
  } else {
    const p1 = subProg(t, 0.04, 0.56);
    const p2 = subProg(t, 0.16, 0.74);
    drawCrescentSlash(ctx, cx, cy, 210 * scale, -0.68, Math.PI * 1.15, 18 * scale, pri, white, p1, env);
    drawCrescentSlash(ctx, cx, cy, 215 * scale, 0.68 + Math.PI, Math.PI * 1.15, 18 * scale, sec, white, p2, env);
    drawShockwave(ctx, cx, cy, (55 + easeOutCubic(t) * 340) * scale, 9 * scale, pri, env * (1 - t * 0.5));
  }
}

function drawCrystalShield(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const v = event.variant;
  const open = easeOutBack(subProg(t, 0.06, 0.42));

  if (v === 'goldenCrown') {
    ctx.save();
    ctx.translate(cx, cy - 12 * scale);
    ctx.scale(open, open);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 210 * scale, sec, env * 0.68, true);
    ctx.fillStyle = rgba(pri, env * 0.36);
    ctx.strokeStyle = rgba(sec, env * 0.96);
    ctx.lineWidth = 4.5 * scale;
    ctx.beginPath();
    ctx.moveTo(-110 * scale, 60 * scale);
    ctx.lineTo(-128 * scale, -42 * scale);
    ctx.lineTo(-55 * scale, 10 * scale);
    ctx.lineTo(0, -86 * scale);
    ctx.lineTo(55 * scale, 10 * scale);
    ctx.lineTo(128 * scale, -42 * scale);
    ctx.lineTo(110 * scale, 60 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (95 + t * 300) * scale, 8 * scale, pri, env * (1 - t * 0.55));
  } else if (v === 'fireWallNope') {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const fx = (w / (count + 1)) * (i + 1);
      const fh = (240 - Math.abs(i - 4) * 20) * open * scale;
      drawFlameTongue(ctx, fx, cy + 140 * scale, 48 * scale, fh, Math.sin(t * 8 + i) * 0.08, pri, sec, env * 0.88);
    }
    drawShockwave(ctx, cx, cy, (80 + t * 320) * scale, 9 * scale, pri, env * (1 - t * 0.5));
  } else if (v === 'empCrush') {
    const p = easeOutCubic(subProg(t, 0.08, 0.85));
    drawShockwave(ctx, cx, cy, 45 * scale + p * w * 0.52, 12 * scale, pri, env * (1 - p * 0.5));
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + t * 1.1;
      const reach = Math.max(w, h) * 0.55 * p;
      drawLightningBolt(ctx, cx, cy, cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, i + 3, 24 * scale, 8, 4 * scale, sec, env);
    }
  } else if (v === 'solarHalo') {
    drawRadialGlow(ctx, cx, cy, 260 * open * scale, pri, env * 0.72, true);
    for (let ring = 0; ring < 3; ring++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (ring % 2 === 0 ? 1.5 : -1.9) + ring);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(ring === 1 ? sec : pri, env * 0.92);
      ctx.lineWidth = (5 - ring * 0.9) * scale;
      ctx.beginPath();
      ctx.arc(0, 0, (98 + ring * 52) * open * scale, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }
  } else if (v === 'amberShell') {
    // Translucent golden cocoon shielding a pulsing bomb inside ("Om Bom")
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(open, open);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 200 * scale, pri, env * 0.58, true);
    drawPolygon(ctx, 0, 0, 140 * scale, 8, Math.PI / 8);
    ctx.fillStyle = rgba(pri, env * 0.22);
    ctx.fill();
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4.5 * scale;
    ctx.stroke();

    // Inner glowing bomb silhouette safely held inside shell
    const pulse = 1 + Math.sin(t * 14) * 0.08;
    ctx.fillStyle = rgba({ r: 255, g: 90, b: 60 }, env * 0.85);
    ctx.beginPath();
    ctx.arc(0, 12 * scale, 36 * pulse * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(sec, env);
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.moveTo(0, -24 * scale);
    ctx.quadraticCurveTo(18 * scale, -48 * scale, 32 * scale, -36 * scale);
    ctx.stroke();
    ctx.restore();
  } else if (v === 'shatterNope') {
    // Octagonal crystal shield shattering outward into 10 shards + bright red/gold X slash
    const frac = easeOutCubic(subProg(t, 0.16, 0.92));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      const r = (75 + frac * 260) * scale;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.rotate(a + frac * 2.4);
      drawPolygon(ctx, 0, 0, 24 * (1 - frac * 0.4) * scale, 3, 0);
      ctx.fillStyle = rgba(i % 2 === 0 ? pri : sec, env * (1 - frac * 0.5));
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    drawCrescentSlash(ctx, cx, cy, 165 * scale, -0.78, Math.PI * 0.9, 14 * scale, pri, sec, subProg(t, 0.06, 0.65), env);
    drawCrescentSlash(ctx, cx, cy, 165 * scale, Math.PI - 0.78, Math.PI * 0.9, 14 * scale, sec, pri, subProg(t, 0.14, 0.72), env);
    drawShockwave(ctx, cx, cy, (90 + t * 300) * scale, 7 * scale, sec, env * (1 - t * 0.5));
  } else {
    // 'hexMirror': hexagonal cyan mirror deflecting incoming red beam right back to left edge
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(cx, cy);
    ctx.scale(open, open);
    drawPolygon(ctx, 0, 0, 138 * scale, 6, 0);
    ctx.fillStyle = rgba(pri, env * 0.24);
    ctx.fill();
    ctx.strokeStyle = rgba(sec, env * 0.98);
    ctx.lineWidth = 4.5 * scale;
    ctx.stroke();
    ctx.restore();

    const inP = easeOutCubic(subProg(t, 0, 0.28));
    const outP = easeOutCubic(subProg(t, 0.26, 0.82));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba({ r: 255, g: 64, b: 96 }, env * 0.88);
    ctx.lineWidth = 10 * scale;
    ctx.beginPath();
    ctx.moveTo(0, cy - 80 * scale);
    ctx.lineTo(cx * inP, cy - 80 * (1 - inP) * scale);
    ctx.stroke();
    if (outP > 0) {
      ctx.strokeStyle = rgba(sec, env * 0.96);
      ctx.lineWidth = 14 * scale;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - cx * outP, cy + 95 * outP * scale);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMirageDash(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.8);
  const v = event.variant;

  if (v === 'reverseRing') {
    const p = easeOutCubic(t);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-t * Math.PI * 2.2);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const a = -t * Math.PI * 2.2 + (i * Math.PI * 2) / 3;
      drawArrowArc(ctx, cx, cy, 165 * scale, a + Math.PI * 0.52, a, true, 7 * scale, i === 0 ? sec : pri, env * 0.94);
    }
    drawShockwave(ctx, cx, cy, (60 + p * 290) * scale, 6 * scale, pri, env * (1 - p * 0.55));
  } else if (v === 'lightningBreak') {
    // 3 thick horizontal lightning bolts tearing edge-to-edge across w
    const dash = easeOutCubic(subProg(t, 0, 0.65));
    const xEnd = w * dash;
    for (let i = -1; i <= 1; i++) {
      drawLightningBolt(ctx, 0, cy + i * 85 * scale, xEnd, cy - i * 55 * scale, Math.floor(t * 20) + i * 5, 36 * scale, 11, 6.5 * scale, i === 0 ? sec : pri, env);
    }
    drawShockwave(ctx, cx, cy, (50 + dash * 320) * scale, 7 * scale, sec, env * (1 - dash * 0.5));
  } else if (v === 'zapDraw') {
    // Sky lightning bolt striking top-to-center launching 1 radiant card upward/diagonal
    const strike = easeOutCubic(subProg(t, 0, 0.4));
    const shoot = easeOutCubic(subProg(t, 0.25, 0.92));
    drawLightningBolt(ctx, cx - 80 * scale, 0, cx, cy * strike + (1 - strike) * 20, Math.floor(t * 18), 28 * scale, 9, 6 * scale, sec, env);
    drawGlowingCard(ctx, cx + shoot * 260 * scale, cy + 40 * scale - shoot * 130 * scale, 72 * scale, 104 * scale, 0.22, sec, pri, env * 0.98, true);
    drawShockwave(ctx, cx, cy, (45 + shoot * 290) * scale, 7 * scale, pri, env * (1 - shoot * 0.5));
  } else if (v === 'burnEvade') {
    const sweep = easeOutCubic(t);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = -3; i <= 3; i++) {
      const y = cy + i * Math.min(46 * scale, h * 0.08);
      const sx = w * 0.1 + sweep * w * 0.9;
      const g = ctx.createLinearGradient(sx - 280 * scale, y, sx + 90 * scale, y);
      g.addColorStop(0, rgba(pri, 0));
      g.addColorStop(0.65, rgba(pri, env * 0.88));
      g.addColorStop(1, rgba(sec, env));
      ctx.strokeStyle = g;
      ctx.lineWidth = (12 - Math.abs(i) * 1.8) * scale;
      ctx.beginPath();
      ctx.moveTo(sx - 280 * scale, y);
      ctx.lineTo(sx + 90 * scale, y - 22 * scale);
      ctx.stroke();
    }
    ctx.restore();
    drawShockwave(ctx, cx, cy, (60 + sweep * 310) * scale, 8 * scale, sec, env * (1 - sweep * 0.5));
  } else {
    // 'afterimage': 6 speed-line phantom cards sweeping edge-to-edge across w
    const dash = easeOutCubic(t);
    for (let i = 0; i < 6; i++) {
      const lag = clamp01(dash - i * 0.08);
      const ax = w * 0.12 + lag * w * 0.76;
      drawGlowingCard(ctx, ax, cy - i * 7 * scale, 64 * scale, 94 * scale, 0.18, pri, sec, env * (1 - i * 0.14) * 0.8, false);
    }
    drawShockwave(ctx, cx, cy, (60 + dash * 320) * scale, 8 * scale, pri, env * (1 - dash * 0.5));
  }
}

export function drawCombatOrDefenseVfx(d: VfxDrawCtx): boolean {
  const k = d.event.effectKind;
  if (d.event.variant === 'blockingPalm' || d.event.variant === 'nopeX') {
    drawBlockingPalm(d);
    return true;
  }
  switch (k) {
    case 'bombExplode':
      drawBombExplode(d);
      return true;
    case 'implodeHole':
      drawImplodeHole(d);
      return true;
    case 'defuseLaser':
      drawDefuseLaser(d);
      return true;
    case 'energySlash':
      drawEnergySlash(d);
      return true;
    case 'crystalShield':
      drawCrystalShield(d);
      return true;
    case 'mirageDash':
      drawMirageDash(d);
      return true;
    default:
      return false;
  }
}
