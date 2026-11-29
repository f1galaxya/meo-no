import {
  type VfxDrawCtx,
  clamp01,
  drawBaguaFrame,
  drawChainRibbon,
  drawCrescentSlash,
  drawFlameTongue,
  drawGlowingCard,
  drawLightningBolt,
  drawMoonOrb,
  drawMysticEye,
  drawPhoenixWings,
  drawPolygon,
  drawRadialGlow,
  drawShockwave,
  drawSnowflakeBranch,
  drawSunCorona,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  envelope,
  rgba,
  subProg,
} from './vfxPrimitives.ts';

export const CATACLYSM_WORLDS_VARIANTS = new Set<string>([
  'blindfold',
  'markPin',
  'icePrison',
  'toxicCloud',
  'spotlightReveal',
  'metalJaws',
  'portalSwap',
  'twinFuseWipe',
  'bloodMoonPulse',
  'eclipseAllBlind',
  'catomicRise',
  'burnDeck50',
  'hourglassPulse',
  'scorchEnv',
  'moonfallDrop',
  'supremeOrder',
  'equalizeScales',
  'forbiddenSeal',
  'tributeBeams',
  'soulPurge',
  'undeadPact',
  'decayArrows',
  'ascension',
  'soulLink',
  'ultimateRecall',
  'secretArtSwap',
  'bottomDraw',
  'openTop',
  'silentValley',
  'frozenSanctum',
  'handLimit',
  'shuffleOnDraw',
  'discardTax',
  'tripleDraw',
  'endlessDungeon',
  'bronze',
  'silver',
  'magic',
  'duelDice',
  'defuseCoin',
  'duel',
]);

function drawIceAndCurse(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.84);
  const v = event.variant;

  if (v === 'blindfold' || v === 'eclipseAllBlind') {
    if (v === 'eclipseAllBlind') {
      drawMoonOrb(ctx, cx, cy, 112 * scale, 0.14, pri, sec, env);
    } else {
      drawMysticEye(ctx, cx, cy, 240 * scale, 96 * scale, Math.max(0.05, 1 - subProg(t, 0.15, 0.55)), 0, pri, sec, env);
    }
    drawCrescentSlash(ctx, cx, cy, 205 * scale, -0.25, Math.PI * 0.92, 18 * scale, pri, sec, easeOutCubic(subProg(t, 0.2, 0.68)), env);
  } else if (v === 'icePrison') {
    const snap = easeOutBack(subProg(t, 0.06, 0.45));
    drawSnowflakeBranch(ctx, cx, cy, 180 * snap * scale, t * 0.4, sec, env * 0.94);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const dist = 145 * snap * scale;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = rgba(pri, env * 0.38);
      ctx.strokeStyle = rgba(sec, env * 0.96);
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(0, -40 * scale);
      ctx.lineTo(18 * scale, 20 * scale);
      ctx.lineTo(-18 * scale, 20 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // 4 frost spikes protruding inward from screen corners
    for (const [kx, ky] of [[0, 0], [w, 0], [0, h], [w, h]] as const) {
      const a = Math.atan2(cy - ky, cx - kx);
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(a);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(pri, env * 0.42);
      ctx.beginPath();
      ctx.moveTo(0, -34 * scale);
      ctx.lineTo(145 * snap * scale, 0);
      ctx.lineTo(0, 34 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (v === 'toxicCloud') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + t * 0.8;
      const r = (55 + easeOutCubic(t) * 145) * scale;
      drawRadialGlow(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.72, 120 * scale, i % 2 === 0 ? pri : sec, env * 0.58, true);
    }
  } else if (v === 'metalJaws') {
    const clampP = easeInOutQuad(Math.abs(Math.sin(clamp01(t * 1.45) * Math.PI)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sgn of [-1, 1]) {
      const jawY = cy + sgn * (125 - clampP * 108) * scale;
      ctx.strokeStyle = rgba(sec, env * 0.96);
      ctx.lineWidth = 7 * scale;
      ctx.beginPath();
      for (let i = -4; i <= 4; i++) {
        const px = cx + i * 52 * scale;
        const py = jawY + (i % 2 === 0 ? 0 : -sgn * 34 * scale);
        if (i === -4) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (v === 'portalSwap') {
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + sgn * w * 0.24, cy);
      ctx.rotate(t * sgn * 3);
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, 0, 0, 96 * scale, 6, 0);
      ctx.strokeStyle = rgba(sgn > 0 ? pri : sec, env * 0.96);
      ctx.lineWidth = 5 * scale;
      ctx.stroke();
      ctx.restore();
    }
    const swapT = easeInOutQuad(subProg(t, 0.14, 0.86));
    drawGlowingCard(ctx, cx + (-w * 0.24 + swapT * w * 0.48), cy - Math.sin(swapT * Math.PI) * 75 * scale, 60 * scale, 88 * scale, swapT * 0.3, pri, sec, env, true);
    drawGlowingCard(ctx, cx + (w * 0.24 - swapT * w * 0.48), cy + Math.sin(swapT * Math.PI) * 75 * scale, 60 * scale, 88 * scale, -swapT * 0.3, sec, pri, env, true);
  } else if (v === 'bloodMoonPulse') {
    drawMoonOrb(ctx, cx, cy, 112 * scale, 0, pri, sec, env);
    drawShockwave(ctx, cx, cy, (90 + easeOutCubic(t) * w * 0.45), 12 * scale, pri, env * (1 - t * 0.45));
  } else if (v === 'spotlightReveal') {
    // 2 wide volumetric spotlight beams from upper corners illuminating 3 exposed cards
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sx of [w * 0.12, w * 0.88]) {
      const g = ctx.createLinearGradient(sx, 0, cx, cy + 120 * scale);
      g.addColorStop(0, rgba(sec, env * 0.48));
      g.addColorStop(1, rgba(pri, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx - 20 * scale, 0);
      ctx.lineTo(sx + 20 * scale, 0);
      ctx.lineTo(cx + 185 * scale, cy + 140 * scale);
      ctx.lineTo(cx - 185 * scale, cy + 140 * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    for (let i = -1; i <= 1; i++) {
      drawGlowingCard(ctx, cx + i * 98 * scale, cy + 32 * scale, 62 * scale, 90 * scale, i * 0.1, pri, sec, env, true);
    }
  } else if (v === 'twinFuseWipe') {
    // 2 sparking fuses burning rapidly from left x=0 and right x=w colliding in twin center blast
    const burn = easeOutCubic(subProg(t, 0, 0.56));
    const xL = cx * burn;
    const xR = w - cx * burn;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(pri, env * 0.9);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(xL, cy);
    ctx.moveTo(w, cy);
    ctx.lineTo(xR, cy);
    ctx.stroke();
    ctx.restore();
    if (t > 0.52) {
      const imp = subProg(t, 0.52, 1);
      drawRadialGlow(ctx, cx, cy, 240 * imp * scale, sec, (1 - imp * 0.5) * 0.9, true);
      drawShockwave(ctx, cx, cy, (60 + imp * w * 0.48), 14 * (1 - imp * 0.5) * scale, sec, 1 - imp);
    }
  } else {
    // 'markPin': giant targeting pin slamming straight down onto target ring
    const slam = easeOutBack(subProg(t, 0.08, 0.45));
    const pinY = (cy - 220 * scale) + slam * 195 * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(sec, env * 0.45);
    ctx.strokeStyle = rgba(pri, env * 0.98);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.arc(cx, pinY - 48 * scale, 36 * scale, 0, Math.PI * 2);
    ctx.moveTo(cx - 20 * scale, pinY - 22 * scale);
    ctx.lineTo(cx, pinY + 34 * scale);
    ctx.lineTo(cx + 20 * scale, pinY - 22 * scale);
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy + 28 * scale, (55 + easeOutCubic(t) * 280) * scale, 7 * scale, pri, env * (1 - t * 0.5));
  }
}

function drawSkyInferno(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.05, 0.84);
  const v = event.variant;

  if (v === 'moonfallDrop') {
    const drop = easeInOutQuad(subProg(t, 0, 0.54));
    const moonY = -60 * scale + drop * (cy + 60 * scale);
    drawMoonOrb(ctx, cx, moonY, 122 * scale, 0, pri, sec, env);
    if (t > 0.5) {
      const imp = subProg(t, 0.5, 1);
      drawShockwave(ctx, cx, cy, (65 + easeOutCubic(imp) * w * 0.52), 16 * (1 - imp * 0.5) * scale, pri, (1 - imp) * 0.95);
      drawShockwave(ctx, cx, cy, (45 + easeOutCubic(imp) * w * 0.36), 9 * scale, sec, (1 - imp) * 0.88);
    }
  } else if (v === 'hourglassPulse') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(easeInOutQuad(subProg(t, 0.1, 0.5)) * Math.PI);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.96);
    ctx.lineWidth = 5.5 * scale;
    ctx.beginPath();
    ctx.moveTo(-88 * scale, -120 * scale);
    ctx.lineTo(88 * scale, -120 * scale);
    ctx.lineTo(-88 * scale, 120 * scale);
    ctx.lineTo(88 * scale, 120 * scale);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (65 + easeOutCubic(t) * w * 0.45), 10 * scale, pri, env * (1 - t * 0.45));
  } else if (v === 'catomicRise') {
    // Full atomic mushroom cloud (stem + dome cap + condensation halo + triple waves)
    const rise = easeOutCubic(subProg(t, 0.06, 0.84));
    drawRadialGlow(ctx, cx, cy - 85 * rise * scale, 280 * scale, pri, env * 0.85, true);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const capY = cy + 60 * scale - rise * 200 * scale;
    const stemG = ctx.createLinearGradient(cx, cy + 165 * scale, cx, capY);
    stemG.addColorStop(0, rgba(sec, env * 0.92));
    stemG.addColorStop(1, rgba(pri, env * 0.65));
    ctx.fillStyle = stemG;
    ctx.fillRect(cx - 48 * scale, capY, 96 * scale, cy + 165 * scale - capY);
    // Mushroom dome
    ctx.fillStyle = rgba(pri, env * 0.78);
    ctx.beginPath();
    ctx.ellipse(cx, capY, 175 * rise * scale + 45 * scale, 78 * rise * scale + 24 * scale, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Condensation ring around stem
    ctx.strokeStyle = rgba({ r: 255, g: 245, b: 210 }, env * 0.82);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.ellipse(cx, capY + 62 * scale, 130 * rise * scale, 22 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (65 + rise * w * 0.52), 14 * scale, pri, env * (1 - rise * 0.45));
    drawShockwave(ctx, cx, cy, (35 + rise * w * 0.36), 8 * scale, sec, env * (1 - rise * 0.5));
  } else if (v === 'burnDeck50') {
    // 6 diagonal blazing meteors slamming from top-right sky across lower flames
    const dive = easeOutCubic(subProg(t, 0.04, 0.82));
    for (let i = 0; i < 6; i++) {
      const mx = w * (0.28 + i * 0.14) - dive * 220 * scale;
      const my = -40 * scale + dive * (cy + 140 * scale);
      drawFlameTongue(ctx, mx, my, 42 * scale, 150 * scale, 0.52, pri, sec, env * 0.92);
    }
    drawShockwave(ctx, cx, cy + 40 * scale, (65 + dive * w * 0.46), 11 * scale, pri, env * (1 - dive * 0.45));
  } else {
    // 'scorchEnv': blazing overhead sun + jagged lava ground cracks spreading across lower viewport
    const spread = easeOutCubic(subProg(t, 0.06, 0.85));
    drawSunCorona(ctx, cx, cy - 115 * scale, 88 * scale, 14, t * 0.8, pri, sec, env * 0.92);
    for (let i = 0; i < 7; i++) {
      const tx = (w / 8) * (i + 1);
      drawLightningBolt(ctx, cx, cy + 55 * scale, tx, h * 0.92 * spread + cy * (1 - spread), i + 4, 24 * scale, 7, 5.5 * scale, sec, env);
    }
    drawShockwave(ctx, cx, cy + 55 * scale, (60 + spread * w * 0.46), 10 * scale, pri, env * (1 - spread * 0.5));
  }
}

function drawRitualCast(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.84);
  const v = event.variant;
  const spread = easeOutBack(subProg(t, 0.06, 0.46));

  drawRadialGlow(ctx, cx, cy, 290 * scale, pri, env * 0.55, true);
  drawBaguaFrame(ctx, cx, cy, 220 * spread * scale, t * 0.65, pri, sec, env * 0.92);
  drawBaguaFrame(ctx, cx, cy, 152 * spread * scale, -t * 0.95, sec, pri, env * 0.72);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  if (v === 'supremeOrder') {
    // Upright golden broadsword inside octagon
    ctx.strokeStyle = rgba(sec, env * 0.98);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(0, -105 * scale);
    ctx.lineTo(0, 95 * scale);
    ctx.moveTo(-48 * scale, 40 * scale);
    ctx.lineTo(48 * scale, 40 * scale);
    ctx.stroke();
    drawPolygon(ctx, 0, -12 * scale, 78 * spread * scale, 8, Math.PI / 8);
    ctx.strokeStyle = rgba(pri, env * 0.88);
    ctx.lineWidth = 3.5 * scale;
    ctx.stroke();
  } else if (v === 'equalizeScales') {
    ctx.rotate(Math.sin(t * Math.PI * 2) * 0.16);
    ctx.strokeStyle = rgba(sec, env * 0.98);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(-98 * scale, 0);
    ctx.lineTo(98 * scale, 0);
    ctx.moveTo(0, -64 * scale);
    ctx.lineTo(0, 72 * scale);
    ctx.stroke();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sgn * 94 * scale, 42 * scale, 24 * scale, 0, Math.PI);
      ctx.stroke();
    }
  } else if (v === 'forbiddenSeal') {
    // Heavy diagonal crimson sealing bars (X) + lock ring
    ctx.strokeStyle = rgba(sec, env * 0.96);
    ctx.lineWidth = 10 * scale;
    ctx.beginPath();
    ctx.moveTo(-110 * scale, -110 * scale);
    ctx.lineTo(110 * scale, 110 * scale);
    ctx.moveTo(110 * scale, -110 * scale);
    ctx.lineTo(-110 * scale, 110 * scale);
    ctx.stroke();
    ctx.strokeStyle = rgba(pri, env);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 52 * spread * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else if (v === 'tributeBeams') {
    drawMysticEye(ctx, 0, 0, 185 * scale, 78 * scale, 0.9, 0, pri, sec, env);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + t * 0.4;
      ctx.strokeStyle = rgba(sec, env * 0.85);
      ctx.lineWidth = 4.5 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 65 * scale, Math.sin(a) * 65 * scale);
      ctx.lineTo(Math.cos(a) * 235 * scale, Math.sin(a) * 235 * scale);
      ctx.stroke();
    }
  } else if (v === 'soulPurge') {
    // Expanding purifying wave banishing 8 dark-violet spirit orbs outward
    const push = easeOutCubic(t);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 1.8;
      const dist = (45 + push * 215) * scale;
      drawRadialGlow(ctx, Math.cos(a) * dist, Math.sin(a) * dist, 38 * scale, sec, env * (1 - push * 0.5), true);
    }
  } else if (v === 'undeadPact') {
    // Inverted 5-point pentagram star with eerie green flames at tips
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = Math.PI / 2 + ((i * 2) % 5) * ((Math.PI * 2) / 5);
      const px = Math.cos(a) * 105 * spread * scale;
      const py = Math.sin(a) * 105 * spread * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + i * ((Math.PI * 2) / 5);
      drawFlameTongue(ctx, Math.cos(a) * 105 * spread * scale, Math.sin(a) * 105 * spread * scale, 22 * scale, 54 * scale, 0, pri, sec, env * 0.9);
    }
  } else if (v === 'decayArrows') {
    // 8 crimson arrows converging inward from rim toward center
    const inP = easeOutCubic(t);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rOuter = 230 * scale;
      const rInner = (210 - inP * 155) * scale;
      ctx.strokeStyle = rgba(sec, env * 0.92);
      ctx.lineWidth = 4.5 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
      ctx.lineTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
      ctx.stroke();
    }
  } else if (v === 'ascension') {
    drawPhoenixWings(ctx, 0, 10 * scale, 235 * scale, subProg(t, 0.08, 0.55), pri, sec, env);
  } else if (v === 'soulLink') {
    // 2 soul orbs bound by 3 taut chains across center
    const ox = 95 * spread * scale;
    drawRadialGlow(ctx, -ox, 0, 56 * scale, pri, env * 0.92, true);
    drawRadialGlow(ctx, ox, 0, 56 * scale, sec, env * 0.92, true);
    drawChainRibbon(ctx, -ox, 0, ox, 0, 38 * scale, 8, sec, env, t * 4);
    drawChainRibbon(ctx, -ox, 0, ox, 0, -38 * scale, 8, pri, env, -t * 4);
  } else if (v === 'ultimateRecall') {
    // Imperial crown inside 12 golden full-screen rays
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + t * 0.4;
      ctx.strokeStyle = rgba(sec, env * 0.65);
      ctx.lineWidth = 5 * scale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * w * 0.48, Math.sin(a) * w * 0.48);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(sec, env);
    ctx.lineWidth = 4.5 * scale;
    ctx.beginPath();
    ctx.moveTo(-64 * scale, 34 * scale);
    ctx.lineTo(-74 * scale, -28 * scale);
    ctx.lineTo(-30 * scale, 6 * scale);
    ctx.lineTo(0, -56 * scale);
    ctx.lineTo(30 * scale, 6 * scale);
    ctx.lineTo(74 * scale, -28 * scale);
    ctx.lineTo(64 * scale, 34 * scale);
    ctx.closePath();
    ctx.stroke();
  } else {
    // 'secretArtSwap': true rotating Yin-Yang symbol
    ctx.rotate(t * 2.8);
    const yr = 82 * spread * scale;
    ctx.strokeStyle = rgba(pri, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, yr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = rgba(pri, env * 0.85);
    ctx.beginPath();
    ctx.arc(0, 0, yr, -Math.PI / 2, Math.PI / 2);
    ctx.arc(0, yr / 2, yr / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.arc(0, -yr / 2, yr / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.fill();
    drawRadialGlow(ctx, 0, -yr / 2, 24 * scale, sec, env, true);
    drawRadialGlow(ctx, 0, yr / 2, 24 * scale, pri, env, true);
  }
  ctx.restore();

  drawShockwave(ctx, cx, cy, (105 + easeOutCubic(t) * w * 0.42), 9 * scale, sec, env * (1 - t * 0.5));
}

function drawEnvDomain(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.84);
  const v = event.variant;
  const open = easeOutCubic(subProg(t, 0.06, 0.55));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(pri, env * 0.74);
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 52 * scale, w * 0.42 * open, h * 0.19 * open, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba(sec, env * 0.48);
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 52 * scale, w * 0.48 * open, h * 0.24 * open, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (v === 'frozenSanctum') {
    drawSnowflakeBranch(ctx, cx, cy - 16 * scale, 175 * open * scale, t * 0.45, sec, env);
  } else if (v === 'openTop') {
    drawMysticEye(ctx, cx, cy - 30 * scale, 240 * scale, 92 * scale, Math.max(0.32, open), 0, pri, sec, env);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.65);
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.moveTo(w * 0.15, h * 0.22);
    ctx.lineTo(w * 0.35, h * 0.14);
    ctx.lineTo(cx, cy - 30 * scale);
    ctx.lineTo(w * 0.68, h * 0.16);
    ctx.lineTo(w * 0.86, h * 0.25);
    ctx.stroke();
    ctx.restore();
  } else if (v === 'bottomDraw') {
    // 3 sweeping ocean sine waves across 0..w + rising bubbles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let layer = 0; layer < 3; layer++) {
      ctx.strokeStyle = rgba(layer === 1 ? sec : pri, env * (0.85 - layer * 0.18));
      ctx.lineWidth = (5 - layer) * scale;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const y = cy + (layer - 1) * 48 * scale + Math.sin(x * 0.015 + t * 5 + layer) * 24 * scale;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (v === 'silentValley') {
    // Jade calm water ripples + center lotus
    for (let r = 0; r < 4; r++) {
      const rp = ((t + r * 0.25) % 1);
      drawShockwave(ctx, cx, cy + 45 * scale, (40 + rp * 260) * scale, 4 * scale, r % 2 === 0 ? pri : sec, env * (1 - rp));
    }
    drawBaguaFrame(ctx, cx, cy - 18 * scale, 118 * open * scale, t * 0.25, pri, sec, env * 0.75);
  } else if (v === 'handLimit') {
    // 3 golden heavenly suppression bars pressing downward from top edge
    const press = easeOutCubic(subProg(t, 0.08, 0.72));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const y = (h * 0.14 + press * h * 0.22) + i * 42 * scale;
      ctx.strokeStyle = rgba(sec, env * (0.92 - i * 0.2));
      ctx.lineWidth = (10 - i * 2) * scale;
      ctx.beginPath();
      ctx.moveTo(w * 0.16, y);
      ctx.lineTo(w * 0.84, y);
      ctx.stroke();
    }
    ctx.restore();
    drawShockwave(ctx, cx, cy + 20 * scale, (70 + press * 280) * scale, 7 * scale, pri, env * (1 - press * 0.5));
  } else if (v === 'shuffleOnDraw') {
    // 4 counter-rotating labyrinth rings with open maze gaps
    ctx.save();
    ctx.translate(cx, cy - 10 * scale);
    ctx.globalCompositeOperation = 'lighter';
    for (let ring = 0; ring < 4; ring++) {
      ctx.save();
      ctx.rotate(t * (ring % 2 === 0 ? 1.8 : -2.2) + ring);
      ctx.strokeStyle = rgba(ring % 2 === 0 ? pri : sec, env * 0.9);
      ctx.lineWidth = 4.5 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, (48 + ring * 38) * open * scale, 0, Math.PI * 1.48);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (v === 'discardTax') {
    // Jagged vertical crimson cliff cleave splitting screen + blood drops
    const split = easeOutCubic(subProg(t, 0.06, 0.6));
    drawLightningBolt(ctx, cx, 0, cx, h * split, 3, 28 * scale, 10, 8 * scale, pri, env);
    drawCrescentSlash(ctx, cx, cy, 175 * scale, -Math.PI * 0.4, Math.PI * 0.8, 14 * scale, sec, pri, split, env);
  } else if (v === 'tripleDraw') {
    // Van Kiep Loi Tri: 6 bolts crashing from sky onto 3 electrified cards
    for (let i = 0; i < 6; i++) {
      const sx = (w / 7) * (i + 1);
      drawLightningBolt(ctx, sx, 0, cx + (i - 2.5) * 65 * scale, cy + 45 * scale, Math.floor(t * 16) + i, 26 * scale, 9, 4.5 * scale, i % 2 === 0 ? pri : sec, env);
    }
    for (let i = -1; i <= 1; i++) {
      drawGlowingCard(ctx, cx + i * 98 * open * scale, cy + 12 * scale, 64 * scale, 94 * scale, i * 0.16, pri, sec, env, true);
    }
  } else {
    // 'endlessDungeon': twin dungeon gate pillars + iron chains + red lightning
    for (const sgn of [-1, 1]) {
      const px = cx + sgn * w * 0.28;
      drawChainRibbon(ctx, px, 0, px, h * 0.85, sgn * 18 * scale, 10, pri, env * 0.85, t * 3);
      drawLightningBolt(ctx, px, h * 0.1, cx, cy, Math.floor(t * 14) + sgn, 26 * scale, 8, 5.5 * scale, sec, env);
    }
  }
}

function drawGambleOrDuel(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const k = event.effectKind;

  if (k === 'gambleCoin') {
    const spin = Math.cos(t * Math.PI * 9);
    const jumpY = cy - Math.sin(clamp01(t / 0.78) * Math.PI) * 180 * scale;
    ctx.save();
    ctx.translate(cx, jumpY);
    ctx.scale(Math.max(0.14, Math.abs(spin)), 1);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 155 * scale, pri, env * 0.65, true);
    ctx.fillStyle = rgba(spin >= 0 ? pri : sec, env * 0.48);
    ctx.strokeStyle = rgba(sec, env * 0.98);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 88 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (t > 0.7) {
      const land = subProg(t, 0.7, 1);
      drawShockwave(ctx, cx, cy, (50 + land * 280) * scale, 8 * scale, pri, (1 - land) * 0.92);
    }
  } else if (k === 'rpsClash') {
    const clash = easeOutCubic(subProg(t, 0.08, 0.48));
    const sep = (1 - clash) * 320 * scale;
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, cx + sgn * sep, cy, 72 * scale, 6, t * sgn * 2);
      ctx.strokeStyle = rgba(sgn > 0 ? sec : pri, env * 0.96);
      ctx.lineWidth = 5 * scale;
      ctx.stroke();
      ctx.restore();
    }
    if (t > 0.35) {
      const burst = subProg(t, 0.35, 1);
      drawShockwave(ctx, cx, cy, (55 + burst * 360) * scale, 11 * scale, sec, (1 - burst) * 0.96);
    }
  } else {
    // gambleDice: bronze (spinning coins), silver (metallic glints), magic (hexagram circle), duelDice (2 colliding dice)
    const v = event.variant;
    const rot = t * Math.PI * 3.5;
    const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * 90 * scale;
    const count = v === 'duelDice' ? 2 : 1;

    if (v === 'bronze') {
      const spread = easeOutCubic(t);
      for (let c = 0; c < 8; c++) {
        const a = (c * Math.PI) / 4 + t * 2;
        const dist = (75 + spread * 185) * scale;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(sec, env * 0.9);
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 18 * scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (v === 'silver') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let g = 0; g < 4; g++) {
        const a = (g * Math.PI) / 2 + Math.PI / 4;
        ctx.strokeStyle = rgba({ r: 248, g: 250, b: 252 }, env * 0.85);
        ctx.lineWidth = 4 * scale;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 90 * scale, cy + Math.sin(a) * 90 * scale);
        ctx.lineTo(cx + Math.cos(a) * 260 * scale, cy + Math.sin(a) * 260 * scale);
        ctx.stroke();
      }
      ctx.restore();
    } else if (v === 'magic') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 1.6);
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, 0, 0, 155 * scale, 3, 0);
      ctx.strokeStyle = rgba(sec, env * 0.9);
      ctx.lineWidth = 3.5 * scale;
      ctx.stroke();
      drawPolygon(ctx, 0, 0, 155 * scale, 3, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < count; i++) {
      const ox = count === 2 ? (i === 0 ? -95 : 95) * scale : 0;
      ctx.save();
      ctx.translate(cx + ox, cy - bounce);
      ctx.rotate(rot * (i === 0 ? 1 : -1));
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, 0, 0, 76 * scale, 4, Math.PI / 4);
      ctx.fillStyle = rgba(pri, env * 0.3);
      ctx.fill();
      ctx.strokeStyle = rgba(sec, env * 0.98);
      ctx.lineWidth = 4.5 * scale;
      ctx.stroke();
      ctx.fillStyle = rgba({ r: 255, g: 255, b: 255 }, env);
      for (const px of [-22, 0, 22]) {
        for (const py of [-22, 22]) {
          if (px === 0 && py === 22) continue;
          ctx.beginPath();
          ctx.arc(px * scale, py * scale, 5.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    drawShockwave(ctx, cx, cy, (60 + easeOutCubic(t) * 300) * scale, 7 * scale, pri, env * (1 - t * 0.5));
  }
}

export function drawCataclysmOrWorldVfx(d: VfxDrawCtx): boolean {
  switch (d.event.effectKind) {
    case 'iceAndCurse':
      drawIceAndCurse(d);
      return true;
    case 'skyInferno':
      drawSkyInferno(d);
      return true;
    case 'ritualCast':
      drawRitualCast(d);
      return true;
    case 'envDomain':
      drawEnvDomain(d);
      return true;
    case 'gambleDice':
    case 'gambleCoin':
    case 'rpsClash':
      drawGambleOrDuel(d);
      return true;
    default:
      return false;
  }
}
