import {
  type VfxDrawCtx,
  clamp01,
  drawCrescentSlash,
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
  // blockingPalm (nope)
  'blockingPalm',
  'nopeX',
  // bombExplode
  'standard',
  'megaWave',
  // implodeHole
  'singularity',
  // defuseLaser
  'luckyClover',
  'sacrificeBurn',
  'crimsonRescue',
  'phoenix4Draw',
  // energySlash
  'doubleArc',
  'sniperLance',
  'selfBeats3',
  'shatter2',
  'halveBlade',
  'skyHoming',
  // crystalShield
  'amberShell',
  'goldenCrown',
  'shatterNope',
  'hexMirror',
  'fireWallNope',
  'empCrush',
  'solarHalo',
  // mirageDash
  'afterimage',
  'reverseRing',
  'lightningBreak',
  'zapDraw',
  'burnEvade',
]);

function drawBlockingPalm(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec } = d;
  const env = envelope(t, 0.1, 0.82);
  const punch = easeOutBack(clamp01(t / 0.24));
  const palmScale = (0.72 + punch * 0.42) * scale;

  // Incoming crimson threat lance hitting the barrier and deflecting cleanly
  const beamEnd = easeOutCubic(subProg(t, 0, 0.24));
  const impactGlow = 1 - subProg(t, 0.25, 0.85);
  const crimson = { r: 255, g: 58, b: 92 };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bx1 = cx - 420 * scale;
  const by1 = cy + 65 * scale;
  const bx2 = cx - (420 - 340 * beamEnd) * scale;
  const by2 = cy + (65 - 65 * beamEnd) * scale;
  ctx.strokeStyle = rgba(crimson, env * (0.35 + impactGlow * 0.45));
  ctx.lineWidth = 18 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx1, by1);
  ctx.lineTo(bx2, by2);
  ctx.stroke();

  if (t > 0.18) {
    const defl = easeOutCubic(subProg(t, 0.18, 0.72));
    for (const sgn of [-1, 1]) {
      ctx.strokeStyle = rgba(crimson, env * (1 - defl) * 0.75);
      ctx.lineWidth = 5 * scale;
      ctx.beginPath();
      ctx.moveTo(cx - 75 * scale, cy);
      ctx.lineTo(cx - (75 + 165 * defl) * scale, cy + sgn * 165 * defl * scale);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Jade seal barrier rings behind palm
  if (t > 0.14) {
    const ringP = easeOutCubic(subProg(t, 0.14, 0.92));
    drawShockwave(ctx, cx, cy, (80 + ringP * 255) * scale, 10 * (1 - ringP * 0.5) * scale, pri, env * (1 - ringP) * 0.9);
    drawShockwave(ctx, cx, cy, (55 + ringP * 175) * scale, 5 * scale, sec, env * (1 - ringP) * 0.7);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(palmScale, palmScale);

  // Octagonal seal halo
  ctx.save();
  ctx.rotate(t * 0.65);
  ctx.globalCompositeOperation = 'lighter';
  drawPolygon(ctx, 0, 0, 128, 8, Math.PI / 8);
  ctx.strokeStyle = rgba(sec, env * 0.52);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawRadialGlow(ctx, 0, 0, 145, pri, env * 0.55, true);

  // Stylized upright STOP hand silhouette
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

  ctx.fillStyle = rgba({ r: 235, g: 255, b: 250 }, env * 0.94);
  ctx.strokeStyle = rgba(pri, env);
  ctx.lineWidth = 4;

  // Palm base
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(-48, -16, 96, 98, 30);
  } else {
    ctx.rect(-48, -16, 96, 98);
  }
  ctx.fill();
  ctx.stroke();

  // Four fingers + thumb
  drawFinger(-34, -8, 20, 68, -0.09);
  drawFinger(-11, -13, 21, 82, -0.02);
  drawFinger(13, -12, 21, 78, 0.03);
  drawFinger(35, -6, 19, 60, 0.1);
  drawFinger(-48, 38, 22, 54, -0.78);

  // Glowing inner seal cross on center of palm
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(sec, env * 0.9);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 32, 22, 0, Math.PI * 2);
  ctx.moveTo(-14, 18);
  ctx.lineTo(14, 46);
  ctx.moveTo(14, 18);
  ctx.lineTo(-14, 46);
  ctx.stroke();
  ctx.restore();
}

function drawBombExplode(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const isMega = event.variant === 'megaWave';
  const mult = isMega ? 1.25 : 1;
  const env = envelope(t, 0.06, 0.8);
  const blastP = easeOutCubic(subProg(t, 0.04, 0.72));

  // Fuse countdown flash (first 12%)
  if (t < 0.16) {
    const fuseP = t / 0.16;
    drawRadialGlow(ctx, cx, cy, (55 - fuseP * 32) * scale, { r: 255, g: 245, b: 190 }, 0.95, true);
  }

  // Ground fracture rays cracking outward
  const crackCount = isMega ? 12 : 8;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < crackCount; i++) {
    const a = (i * Math.PI * 2) / crackCount + 0.18;
    const len = (110 + blastP * 270 * mult) * scale;
    const midR = len * 0.52;
    const bend = Math.sin(i * 4.3) * 26 * scale;
    const x1 = cx + Math.cos(a) * midR - Math.sin(a) * bend;
    const y1 = cy + Math.sin(a) * midR + Math.cos(a) * bend;
    const x2 = cx + Math.cos(a) * len;
    const y2 = cy + Math.sin(a) * len;

    ctx.strokeStyle = rgba(sec, env * (1 - blastP * 0.55) * 0.85);
    ctx.lineWidth = (4.5 - blastP * 2.5) * scale;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // Cataclysm fireball + billowing dark smoke ring + twin blast rings
  drawRadialGlow(ctx, cx, cy, (140 + blastP * 240 * mult) * scale, pri, env * 0.85, true);
  drawRadialGlow(ctx, cx, cy, (75 + blastP * 125 * mult) * scale, { r: 255, g: 245, b: 205 }, env * (1 - blastP * 0.45), true);

  // Dark smoke puffs around fireball
  ctx.save();
  const puffCount = isMega ? 14 : 10;
  for (let i = 0; i < puffCount; i++) {
    const a = (i * Math.PI * 2) / puffCount + blastP * 0.35;
    const dist = (45 + blastP * 165 * mult) * scale;
    const pr = (32 + blastP * 44) * scale;
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    ctx.fillStyle = rgba({ r: 28, g: 14, b: 14 }, env * (1 - blastP * 0.6) * 0.58);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawShockwave(ctx, cx, cy, (50 + blastP * 380 * mult) * scale, 12 * (1 - blastP * 0.55) * scale, pri, env * (1 - blastP * 0.45));
  drawShockwave(ctx, cx, cy, (20 + blastP * 260 * mult) * scale, 7 * scale, sec, env * (1 - blastP * 0.5));
  if (isMega) {
    drawShockwave(ctx, cx, cy, (85 + blastP * 445) * scale, 5 * scale, { r: 255, g: 225, b: 140 }, env * (1 - blastP * 0.5));
  }
}

function drawImplodeHole(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec } = d;
  const collapseP = subProg(t, 0, 0.56);
  const reboundP = subProg(t, 0.56, 1);

  // Imploding inward gravitational suction + accretion disk, then violet nova rebound
  const holeR = (t < 0.56 ? 128 - easeInOutQuad(collapseP) * 98 : 30 + easeOutBack(reboundP) * 260) * scale;

  ctx.save();
  if (t < 0.62) {
    // Suction streaks spiralling into black hole
    ctx.globalCompositeOperation = 'lighter';
    const inPull = 1 - collapseP;
    for (let i = 0; i < 16; i++) {
      const baseA = (i * Math.PI * 2) / 16 + t * 4.5;
      const rOuter = (150 + inPull * 240) * scale;
      const rInner = Math.max(24 * scale, holeR * 0.9);
      ctx.strokeStyle = rgba(i % 2 === 0 ? pri : sec, inPull * 0.85 + 0.12);
      ctx.lineWidth = 2.8 * scale;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(baseA) * rOuter, cy + Math.sin(baseA) * rOuter);
      ctx.quadraticCurveTo(
        cx + Math.cos(baseA + 0.6) * (rOuter * 0.55),
        cy + Math.sin(baseA + 0.6) * (rOuter * 0.55),
        cx + Math.cos(baseA + 1.1) * rInner,
        cy + Math.sin(baseA + 1.1) * rInner,
      );
      ctx.stroke();
    }

    // Event horizon black core
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(5,3,14,0.96)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(18 * scale, holeR * 0.55), 0, Math.PI * 2);
    ctx.fill();

    // Accretion ring
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.32 + t * 0.8);
    ctx.strokeStyle = rgba(sec, 0.88);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(36 * scale, holeR * 1.45), Math.max(12 * scale, holeR * 0.44), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    // Singularity rebound nova
    const fade = 1 - reboundP;
    drawRadialGlow(ctx, cx, cy, 340 * reboundP * scale, pri, fade * 0.9, true);
    drawShockwave(ctx, cx, cy, holeR, 14 * fade * scale, sec, fade * 0.95);
    drawShockwave(ctx, cx, cy, holeR * 0.68, 7 * scale, pri, fade * 0.85);
  }
  ctx.restore();
}

function drawDefuseLaser(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.1, 0.82);
  const v = event.variant;

  // Center hazard core being neutralized by variant-specific rescue motif
  const lockP = easeOutCubic(subProg(t, 0.12, 0.7));
  drawRadialGlow(ctx, cx, cy, 135 * scale, pri, env * 0.5, true);

  if (v === 'luckyClover') {
    // 4-leaf luminous emerald clover spinning into place over ticking fuse
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 2.2);
    ctx.globalCompositeOperation = 'lighter';
    const leafDist = 42 * easeOutBack(clamp01(t / 0.35)) * scale;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const lx = Math.cos(a) * leafDist;
      const ly = Math.sin(a) * leafDist;
      ctx.fillStyle = rgba(pri, env * 0.48);
      ctx.strokeStyle = rgba(sec, env * 0.95);
      ctx.lineWidth = 2.8 * scale;
      ctx.beginPath();
      ctx.arc(lx, ly, 36 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawRadialGlow(ctx, 0, 0, 48 * scale, { r: 255, g: 250, b: 190 }, env * 0.9, true);
    ctx.restore();
    drawShockwave(ctx, cx, cy, (55 + lockP * 240) * scale, 6 * scale, sec, env * (1 - lockP * 0.5));
  } else if (v === 'sacrificeBurn') {
    // Burning hand-card emblem torn into golden sparks that quench the blast
    drawGlowingCard(ctx, cx - 105 * (1 - lockP) * scale, cy, 74 * scale, 108 * scale, -0.25 + lockP * 0.25, sec, pri, env * 0.95, true);
    drawGlowingCard(ctx, cx + 105 * (1 - lockP) * scale, cy, 74 * scale, 108 * scale, 0.25 - lockP * 0.25, pri, sec, env * 0.95, true);
    drawShockwave(ctx, cx, cy, (40 + lockP * 260) * scale, 7 * scale, sec, env * (1 - lockP * 0.45));
  } else if (v === 'crimsonRescue') {
    // Crimson-gold twin arc defibrillator beams converging to clamp the bomb
    for (const sgn of [-1, 1]) {
      drawLightningBolt(ctx, cx + sgn * 320 * scale, cy - 170 * scale, cx, cy, Math.floor(t * 14) + sgn, 24 * scale, 8, 4.5 * scale, sgn > 0 ? pri : sec, env);
      drawCrescentSlash(ctx, cx, cy, 115 * scale, sgn > 0 ? 0 : Math.PI, Math.PI * 0.9, 10 * scale, pri, sec, lockP, env);
    }
    drawShockwave(ctx, cx, cy, (55 + lockP * 270) * scale, 8 * scale, pri, env * (1 - lockP * 0.5));
  } else if (v === 'phoenix4Draw') {
    // Grand crimson-gold phoenix spreading wings and launching 4 embers
    drawPhoenixWings(ctx, cx, cy + 16 * scale, 260 * scale, subProg(t, 0.08, 0.55), pri, sec, env);
    drawRadialGlow(ctx, cx, cy, 120 * scale, sec, env * 0.85, true);
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI * 0.75 + i * (Math.PI * 0.5);
      const dist = (70 + lockP * 145) * scale;
      drawGlowingCard(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 42 * scale, 62 * scale, a + Math.PI * 0.5, sec, pri, env * 0.92, true);
    }
  } else {
    // 'standard' Defuse Laser: dual orbital clamp arcs + precision jade laser beam snipping fuse
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 6 * scale;
    const beamX = -380 * scale + easeOutCubic(subProg(t, 0.08, 0.42)) * 760 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 380 * scale, cy);
    ctx.lineTo(cx + beamX, cy);
    ctx.stroke();
    ctx.restore();
    drawCrescentSlash(ctx, cx, cy, 98 * scale, -Math.PI * 0.5, Math.PI * 1.4, 9 * scale, pri, sec, lockP, env);
    drawCrescentSlash(ctx, cx, cy, 98 * scale, Math.PI * 0.5, Math.PI * 1.4, 9 * scale, sec, pri, lockP, env);
    drawShockwave(ctx, cx, cy, (60 + lockP * 245) * scale, 7 * scale, pri, env * (1 - lockP * 0.45));
  }
}

function drawEnergySlash(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.8);
  const v = event.variant;
  const white = { r: 255, g: 245, b: 225 };

  if (v === 'sniperLance') {
    // Piercing horizontal railgun spear + crosshair lock
    const p = easeOutCubic(subProg(t, 0.1, 0.45));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawPolygon(ctx, cx, cy, (95 - p * 45) * scale, 4, Math.PI / 4);
    ctx.strokeStyle = rgba(sec, env * 0.9);
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();

    const len = p * 920 * scale;
    ctx.strokeStyle = rgba(pri, env * 0.5);
    ctx.lineWidth = 28 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.5, cy);
    ctx.lineTo(cx + len * 0.5, cy);
    ctx.stroke();

    ctx.strokeStyle = rgba(white, env);
    ctx.lineWidth = 8 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - len * 0.5, cy);
    ctx.lineTo(cx + len * 0.5, cy);
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (40 + p * 280) * scale, 7 * scale, sec, env * (1 - p * 0.5));
  } else if (v === 'selfBeats3') {
    // 3 converging tiger-claw slashes centered inward
    for (let i = 0; i < 3; i++) {
      const p = subProg(t, i * 0.1, i * 0.1 + 0.45);
      drawCrescentSlash(ctx, cx, cy, (85 + i * 32) * scale, -0.7 + i * 0.35, Math.PI * 1.15, 11 * scale, pri, white, p, env);
    }
    drawShockwave(ctx, cx, cy, (50 + easeOutCubic(t) * 230) * scale, 6 * scale, sec, env * (1 - t * 0.55));
  } else if (v === 'shatter2') {
    // Heavy overhead cleave splitting a crystalline shield node in two
    const cleave = easeOutCubic(subProg(t, 0.08, 0.5));
    const split = easeOutCubic(subProg(t, 0.24, 0.85));
    drawCrescentSlash(ctx, cx, cy, 175 * scale, -Math.PI * 0.6, Math.PI * 1.05, 16 * scale, pri, white, cleave, env);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + dir * split * 95 * scale, cy + split * 24 * scale);
      ctx.rotate(dir * split * 0.45);
      drawPolygon(ctx, 0, 0, 44 * scale, 6, 0);
      ctx.strokeStyle = rgba(sec, env * (1 - split * 0.65));
      ctx.lineWidth = 3 * scale;
      ctx.stroke();
      ctx.restore();
    }
  } else if (v === 'halveBlade') {
    // Glowing golden katana bisector slicing across the whole screen diagonally
    const p = easeOutCubic(subProg(t, 0.08, 0.55));
    drawCrescentSlash(ctx, cx, cy, 240 * scale, -0.78, Math.PI * 0.82, 18 * scale, pri, white, p, env);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(white, env * (1 - subProg(t, 0.5, 1)));
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 420 * scale, cy + 280 * scale);
    ctx.lineTo(cx + 420 * scale, cy - 280 * scale);
    ctx.stroke();
    ctx.restore();
  } else if (v === 'skyHoming') {
    // Orbital sky meteor slashes diving from upper corners toward center
    const dive = easeOutCubic(subProg(t, 0.05, 0.62));
    for (const sgn of [-1, 1]) {
      const sx = cx + sgn * 360 * (1 - dive) * scale;
      const sy = cy - 260 * (1 - dive) * scale;
      drawCrescentSlash(ctx, sx, sy, 95 * scale, sgn > 0 ? Math.PI * 0.75 : Math.PI * 0.25, Math.PI, 11 * scale, sec, white, dive, env);
    }
    drawShockwave(ctx, cx, cy, (40 + dive * 310) * scale, 8 * scale, pri, env * (1 - dive * 0.5));
  } else {
    // 'doubleArc': classic twin crossed crimson/gold crescent slashes
    const p1 = subProg(t, 0.04, 0.56);
    const p2 = subProg(t, 0.18, 0.74);
    drawCrescentSlash(ctx, cx, cy, 178 * scale, -0.68, Math.PI * 1.1, 16 * scale, pri, white, p1, env);
    drawCrescentSlash(ctx, cx, cy, 182 * scale, 0.68 + Math.PI, Math.PI * 1.1, 16 * scale, sec, white, p2, env);
    drawShockwave(ctx, cx, cy, (45 + easeOutCubic(t) * 280) * scale, 8 * scale, pri, env * (1 - t * 0.5));
  }
}

function drawCrystalShield(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.1, 0.82);
  const v = event.variant;
  const open = easeOutBack(subProg(t, 0.06, 0.42));

  if (v === 'goldenCrown') {
    // Imperial golden crown radiating sanctuary dome
    ctx.save();
    ctx.translate(cx, cy - 10 * scale);
    ctx.scale(open, open);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 160 * scale, sec, env * 0.65, true);
    ctx.fillStyle = rgba(pri, env * 0.35);
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(-88 * scale, 48 * scale);
    ctx.lineTo(-102 * scale, -34 * scale);
    ctx.lineTo(-44 * scale, 8 * scale);
    ctx.lineTo(0, -68 * scale);
    ctx.lineTo(44 * scale, 8 * scale);
    ctx.lineTo(102 * scale, -34 * scale);
    ctx.lineTo(88 * scale, 48 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (85 + t * 230) * scale, 7 * scale, pri, env * (1 - t * 0.55));
  } else if (v === 'fireWallNope') {
    // Blazing fire curtain + sealing rings
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = -3; i <= 3; i++) {
      const fx = cx + i * 56 * scale;
      const fh = (170 - Math.abs(i) * 20) * open * scale;
      const g = ctx.createLinearGradient(fx, cy + 120 * scale, fx, cy + 120 * scale - fh * 1.4);
      g.addColorStop(0, rgba(pri, env * 0.85));
      g.addColorStop(0.6, rgba(sec, env * 0.55));
      g.addColorStop(1, rgba(sec, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, cy + 120 * scale - fh * 0.6, 26 * scale, fh * 0.75, Math.sin(t * 9 + i) * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawShockwave(ctx, cx, cy, (70 + t * 250) * scale, 8 * scale, pri, env * (1 - t * 0.5));
  } else if (v === 'empCrush') {
    // Electric crimson-cyan EMP pulse grid shattering outward
    const p = easeOutCubic(subProg(t, 0.08, 0.85));
    drawShockwave(ctx, cx, cy, (40 + p * 340) * scale, 10 * scale, pri, env * (1 - p * 0.5));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + t * 1.2;
      drawLightningBolt(ctx, cx, cy, cx + Math.cos(a) * 240 * p * scale, cy + Math.sin(a) * 240 * p * scale, i + 3, 18 * scale, 7, 3.5 * scale, sec, env);
    }
  } else if (v === 'solarHalo') {
    // Dawn Solar Shield: luminous concentric sun dome + orbiting solar beads
    drawRadialGlow(ctx, cx, cy, 210 * open * scale, pri, env * 0.7, true);
    for (let ring = 0; ring < 3; ring++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (ring % 2 === 0 ? 1.4 : -1.8) + ring);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(ring === 1 ? sec : pri, env * 0.9);
      ctx.lineWidth = (4 - ring * 0.8) * scale;
      ctx.beginPath();
      ctx.arc(0, 0, (78 + ring * 38) * open * scale, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // amberShell / shatterNope / hexMirror: rotating dual hexagon Aegis shield
    const sides = v === 'shatterNope' ? 8 : 6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(open, open);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 170 * scale, pri, env * 0.55, true);

    ctx.save();
    ctx.rotate(t * 0.9);
    drawPolygon(ctx, 0, 0, 122 * scale, sides, 0);
    ctx.fillStyle = rgba(pri, env * 0.18);
    ctx.fill();
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 1.25);
    drawPolygon(ctx, 0, 0, 82 * scale, sides, Math.PI / sides);
    ctx.strokeStyle = rgba(pri, env * 0.85);
    ctx.lineWidth = 2.8 * scale;
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    if (v === 'shatterNope') {
      drawShockwave(ctx, cx, cy, (90 + t * 235) * scale, 6 * scale, sec, env * (1 - t * 0.5));
    }
  }
}

function drawMirageDash(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.8);
  const v = event.variant;

  if (v === 'reverseRing') {
    // Counter-clockwise time-reversal spiral arrows & glowing ring
    const p = easeOutCubic(t);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-t * Math.PI * 2.1);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const r = 135 * scale;
      ctx.strokeStyle = rgba(i === 0 ? sec : pri, env * 0.92);
      ctx.lineWidth = 6 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + Math.PI * 0.52);
      ctx.stroke();

      // Arrowhead at leading tail (counter-clockwise)
      const ax = Math.cos(a) * r;
      const ay = Math.sin(a) * r;
      ctx.fillStyle = rgba(sec, env * 0.95);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + Math.cos(a + 0.55) * 22 * scale, ay + Math.sin(a + 0.55) * 22 * scale);
      ctx.lineTo(ax + Math.cos(a - 0.55) * 16 * scale, ay + Math.sin(a - 0.55) * 16 * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    drawShockwave(ctx, cx, cy, (50 + p * 230) * scale, 5 * scale, pri, env * (1 - p * 0.55));
  } else if (v === 'lightningBreak' || v === 'zapDraw') {
    // Zig-zag electric dash trail splitting the arena
    const dash = easeOutCubic(subProg(t, 0, 0.65));
    const xStart = cx - 340 * scale;
    const xEnd = cx + (-340 + dash * 680) * scale;
    drawLightningBolt(ctx, xStart, cy + 55 * scale, xEnd, cy - 55 * scale, Math.floor(t * 20), 34 * scale, 10, 6 * scale, pri, env);
    drawLightningBolt(ctx, xStart, cy - 45 * scale, xEnd, cy + 45 * scale, Math.floor(t * 20) + 9, 26 * scale, 9, 4 * scale, sec, env);
    if (v === 'zapDraw') {
      drawGlowingCard(ctx, cx + 150 * dash * scale, cy, 58 * scale, 84 * scale, 0.14, sec, pri, env * 0.95, true);
    }
    drawShockwave(ctx, cx, cy, (40 + dash * 260) * scale, 6 * scale, sec, env * (1 - dash * 0.5));
  } else if (v === 'burnEvade') {
    // Blazing ember dash: flame streaks sweeping aside + seared speed rings
    const sweep = easeOutCubic(t);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = -2; i <= 2; i++) {
      const y = cy + i * 38 * scale;
      const sx = cx - 360 * scale + sweep * 520 * scale;
      const g = ctx.createLinearGradient(sx - 200 * scale, y, sx + 80 * scale, y);
      g.addColorStop(0, rgba(pri, 0));
      g.addColorStop(0.65, rgba(pri, env * 0.85));
      g.addColorStop(1, rgba(sec, env));
      ctx.strokeStyle = g;
      ctx.lineWidth = (10 - Math.abs(i) * 2) * scale;
      ctx.beginPath();
      ctx.moveTo(sx - 200 * scale, y);
      ctx.lineTo(sx + 80 * scale, y - 16 * scale);
      ctx.stroke();
    }
    ctx.restore();
    drawShockwave(ctx, cx, cy, (55 + sweep * 255) * scale, 7 * scale, sec, env * (1 - sweep * 0.5));
  } else {
    // 'afterimage' (Skip / Super Skip): crisp cyan speed-line afterimage silhouettes + sonic ring
    const dash = easeOutCubic(t);
    for (let i = 0; i < 4; i++) {
      const lag = clamp01(dash - i * 0.1);
      const ax = cx + (-260 + lag * 520) * scale;
      const fade = env * (1 - i * 0.22);
      drawGlowingCard(ctx, ax, cy - i * 6 * scale, 56 * scale, 82 * scale, 0.18, pri, sec, fade * 0.72, false);
    }
    drawShockwave(ctx, cx, cy, (50 + dash * 260) * scale, 7 * scale, pri, env * (1 - dash * 0.5));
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
