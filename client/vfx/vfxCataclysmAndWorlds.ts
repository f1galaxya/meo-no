import {
  type VfxDrawCtx,
  clamp01,
  drawBaguaFrame,
  drawCrescentSlash,
  drawGlowingCard,
  drawLightningBolt,
  drawMoonOrb,
  drawMysticEye,
  drawPhoenixWings,
  drawPolygon,
  drawRadialGlow,
  drawShockwave,
  drawSnowflakeBranch,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  envelope,
  rgba,
  subProg,
} from './vfxPrimitives.ts';

export const CATACLYSM_WORLDS_VARIANTS = new Set<string>([
  // iceAndCurse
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
  // skyInferno
  'catomicRise',
  'burnDeck50',
  'hourglassPulse',
  'scorchEnv',
  'moonfallDrop',
  // ritualCast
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
  // envDomain
  'bottomDraw',
  'openTop',
  'silentValley',
  'frozenSanctum',
  'handLimit',
  'shuffleOnDraw',
  'discardTax',
  'tripleDraw',
  'endlessDungeon',
  // gambleDice / gambleCoin / rpsClash
  'bronze',
  'silver',
  'magic',
  'duelDice',
  'defuseCoin',
  'duel',
]);

function drawIceAndCurse(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.84);
  const v = event.variant;

  if (v === 'blindfold' || v === 'eclipseAllBlind') {
    // Velvet blindfold slash / eclipse ring blacking out target vision
    if (v === 'eclipseAllBlind') {
      drawMoonOrb(ctx, cx, cy, 88 * scale, 0.14, pri, sec, env);
    } else {
      drawMysticEye(ctx, cx, cy, 190 * scale, 80 * scale, Math.max(0.05, 1 - subProg(t, 0.15, 0.55)), 0, pri, sec, env);
    }
    const slashP = easeOutCubic(subProg(t, 0.2, 0.68));
    drawCrescentSlash(ctx, cx, cy, 165 * scale, -0.25, Math.PI * 0.9, 15 * scale, pri, sec, slashP, env);
  } else if (v === 'icePrison') {
    const snap = easeOutBack(subProg(t, 0.08, 0.45));
    drawSnowflakeBranch(ctx, cx, cy, 145 * snap * scale, t * 0.4, sec, env * 0.92);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const dist = 115 * snap * scale;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = rgba(pri, env * 0.35);
      ctx.strokeStyle = rgba(sec, env * 0.95);
      ctx.lineWidth = 2.5 * scale;
      ctx.beginPath();
      ctx.moveTo(0, -32 * scale);
      ctx.lineTo(14 * scale, 16 * scale);
      ctx.lineTo(-14 * scale, 16 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (v === 'toxicCloud') {
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 0.8;
      const r = (45 + easeOutCubic(t) * 95) * scale;
      drawRadialGlow(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 90 * scale, i % 2 === 0 ? pri : sec, env * 0.55, true);
    }
    ctx.restore();
  } else if (v === 'metalJaws') {
    // Snapping bear-trap steel jaws clamping down on target
    const clampP = easeInOutQuad(Math.abs(Math.sin(clamp01(t * 1.4) * Math.PI)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sgn of [-1, 1]) {
      const jawY = cy + sgn * (95 - clampP * 82) * scale;
      ctx.strokeStyle = rgba(sec, env * 0.95);
      ctx.lineWidth = 6 * scale;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        const px = cx + i * 38 * scale;
        const py = jawY + (i % 2 === 0 ? 0 : -sgn * 28 * scale);
        if (i === -3) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (v === 'portalSwap') {
    for (const sgn of [-1, 1]) {
      const px = cx + sgn * 155 * scale;
      ctx.save();
      ctx.translate(px, cy);
      ctx.rotate(t * sgn * 3);
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, 0, 0, 74 * scale, 6, 0);
      ctx.strokeStyle = rgba(sgn > 0 ? pri : sec, env * 0.95);
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      ctx.restore();
    }
    const swapT = easeInOutQuad(subProg(t, 0.15, 0.85));
    drawGlowingCard(ctx, cx + (-155 + swapT * 310) * scale, cy - Math.sin(swapT * Math.PI) * 55 * scale, 48 * scale, 70 * scale, swapT * 0.3, pri, sec, env, true);
    drawGlowingCard(ctx, cx + (155 - swapT * 310) * scale, cy + Math.sin(swapT * Math.PI) * 55 * scale, 48 * scale, 70 * scale, -swapT * 0.3, sec, pri, env, true);
  } else if (v === 'bloodMoonPulse') {
    drawMoonOrb(ctx, cx, cy, 86 * scale, 0, pri, sec, env);
    drawShockwave(ctx, cx, cy, (80 + easeOutCubic(t) * 280) * scale, 10 * scale, pri, env * (1 - t * 0.45));
  } else {
    // markPin, spotlightReveal, twinFuseWipe
    const lock = easeOutCubic(subProg(t, 0.08, 0.6));
    drawRadialGlow(ctx, cx, cy, 160 * scale, pri, env * 0.55, true);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 1.4);
    ctx.globalCompositeOperation = 'lighter';
    drawPolygon(ctx, 0, 0, (125 - lock * 42) * scale, 4, Math.PI / 4);
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 3.5 * scale;
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (50 + lock * 230) * scale, 6 * scale, pri, env * (1 - lock * 0.5));
  }
}

function drawSkyInferno(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.84);
  const v = event.variant;

  if (v === 'moonfallDrop') {
    // Giant blazing crimson moon descending from sky onto impact point
    const drop = easeInOutQuad(subProg(t, 0, 0.55));
    const moonY = cy - (260 - drop * 260) * scale;
    drawMoonOrb(ctx, cx, moonY, 92 * scale, 0, pri, sec, env);
    if (t > 0.5) {
      const imp = subProg(t, 0.5, 1);
      drawShockwave(ctx, cx, cy, (60 + easeOutCubic(imp) * 380) * scale, 14 * (1 - imp * 0.5) * scale, pri, (1 - imp) * 0.95);
      drawShockwave(ctx, cx, cy, (40 + easeOutCubic(imp) * 260) * scale, 8 * scale, sec, (1 - imp) * 0.85);
    }
    return;
  }

  if (v === 'hourglassPulse') {
    // Inverted cosmic sandglass + time-freeze shockwave
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(easeInOutQuad(subProg(t, 0.1, 0.5)) * Math.PI);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(-64 * scale, -88 * scale);
    ctx.lineTo(64 * scale, -88 * scale);
    ctx.lineTo(-64 * scale, 88 * scale);
    ctx.lineTo(64 * scale, 88 * scale);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (55 + easeOutCubic(t) * 300) * scale, 9 * scale, pri, env * (1 - t * 0.45));
    return;
  }

  // catomicRise, burnDeck50, scorchEnv
  const rise = easeOutCubic(subProg(t, 0.06, 0.82));
  drawRadialGlow(ctx, cx, cy + 40 * scale, (140 + rise * 220) * scale, pri, env * 0.85, true);
  // Mushroom/pillar beam
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamW = (v === 'catomicRise' ? 115 : 85) * scale;
  const g = ctx.createLinearGradient(cx, cy + 200 * scale, cx, cy - 280 * scale);
  g.addColorStop(0, rgba(sec, env * 0.95));
  g.addColorStop(0.65, rgba(pri, env * 0.72));
  g.addColorStop(1, rgba(pri, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - beamW * 0.5, cy - 260 * scale, beamW, 440 * scale);
  ctx.restore();
  drawShockwave(ctx, cx, cy, (60 + rise * 360) * scale, 12 * (1 - rise * 0.45) * scale, pri, env * (1 - rise * 0.45));
  drawShockwave(ctx, cx, cy, (30 + rise * 250) * scale, 7 * scale, sec, env * (1 - rise * 0.5));
}

function drawRitualCast(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.84);
  const v = event.variant;
  const spread = easeOutBack(subProg(t, 0.06, 0.46));

  drawRadialGlow(ctx, cx, cy, 240 * scale, pri, env * 0.5, true);
  drawBaguaFrame(ctx, cx, cy, 178 * spread * scale, t * 0.65, pri, sec, env * 0.9);
  drawBaguaFrame(ctx, cx, cy, 122 * spread * scale, -t * 0.95, sec, pri, env * 0.7);

  // Per-ritual distinct centerpiece sigil inside the Bagua circle
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  if (v === 'equalizeScales') {
    // Golden balance beam & dual hanging pans
    const tilt = Math.sin(t * Math.PI * 2) * 0.14;
    ctx.rotate(tilt);
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(-78 * scale, 0);
    ctx.lineTo(78 * scale, 0);
    ctx.moveTo(0, -48 * scale);
    ctx.lineTo(0, 56 * scale);
    ctx.stroke();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sgn * 74 * scale, 32 * scale, 18 * scale, 0, Math.PI);
      ctx.stroke();
    }
  } else if (v === 'tributeBeams' || v === 'soulPurge' || v === 'decayArrows') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + t * 0.5;
      const rIn = 34 * scale;
      const rOut = (140 + t * 65) * scale;
      ctx.strokeStyle = rgba(i % 2 === 0 ? sec : pri, env * 0.9);
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      ctx.stroke();
    }
  } else if (v === 'ascension' || v === 'ultimateRecall') {
    drawPhoenixWings(ctx, 0, 8 * scale, 165 * scale, subProg(t, 0.08, 0.55), pri, sec, env);
  } else if (v === 'secretArtSwap') {
    // Twin Yin-Yang luminous orbs circling
    for (const sgn of [-1, 1]) {
      const a = t * 4.5 + (sgn > 0 ? 0 : Math.PI);
      drawRadialGlow(ctx, Math.cos(a) * 58 * scale, Math.sin(a) * 58 * scale, 48 * scale, sgn > 0 ? pri : sec, env * 0.95, true);
    }
  } else {
    // supremeOrder, forbiddenSeal, undeadPact, soulLink
    drawPolygon(ctx, 0, 0, 68 * spread * scale, 5, -Math.PI / 2);
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 3.2 * scale;
    ctx.stroke();
  }
  ctx.restore();

  drawShockwave(ctx, cx, cy, (90 + easeOutCubic(t) * 280) * scale, 8 * scale, sec, env * (1 - t * 0.5));
}

function drawEnvDomain(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.1, 0.84);
  const v = event.variant;
  const open = easeOutCubic(subProg(t, 0.06, 0.55));

  // Panoramic horizontal horizon ring + variant world emblem
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(pri, env * 0.72);
  ctx.lineWidth = 3.5 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 45 * scale, w * 0.36 * open, h * 0.16 * open, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba(sec, env * 0.45);
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 45 * scale, w * 0.44 * open, h * 0.2 * open, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (v === 'frozenSanctum') {
    drawSnowflakeBranch(ctx, cx, cy - 20 * scale, 130 * open * scale, t * 0.45, sec, env);
  } else if (v === 'openTop') {
    drawMysticEye(ctx, cx, cy - 20 * scale, 185 * scale, 72 * scale, Math.max(0.3, open), 0, pri, sec, env);
  } else if (v === 'endlessDungeon') {
    drawLightningBolt(ctx, cx - 220 * scale, cy - 160 * scale, cx, cy, 4, 24 * scale, 8, 5 * scale, pri, env);
    drawLightningBolt(ctx, cx + 220 * scale, cy - 160 * scale, cx, cy, 7, 24 * scale, 8, 5 * scale, sec, env);
  } else if (v === 'tripleDraw') {
    for (let i = -1; i <= 1; i++) {
      drawGlowingCard(ctx, cx + i * 74 * open * scale, cy - 10 * scale, 54 * scale, 78 * scale, i * 0.16, pri, sec, env, true);
    }
  } else {
    // bottomDraw, silentValley, handLimit, shuffleOnDraw, discardTax
    drawBaguaFrame(ctx, cx, cy - 10 * scale, 118 * open * scale, t * 0.5, pri, sec, env * 0.85);
  }
}

function drawGambleOrDuel(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const k = event.effectKind;

  if (k === 'gambleCoin') {
    // Spinning golden coin flipping in 3D foreshortening
    const spin = Math.cos(t * Math.PI * 9);
    const jumpY = cy - Math.sin(clamp01(t / 0.78) * Math.PI) * 145 * scale;
    ctx.save();
    ctx.translate(cx, jumpY);
    ctx.scale(Math.max(0.14, Math.abs(spin)), 1);
    ctx.globalCompositeOperation = 'lighter';
    drawRadialGlow(ctx, 0, 0, 120 * scale, pri, env * 0.6, true);
    ctx.fillStyle = rgba(spin >= 0 ? pri : sec, env * 0.45);
    ctx.strokeStyle = rgba(sec, env * 0.98);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 68 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (t > 0.7) {
      const land = subProg(t, 0.7, 1);
      drawShockwave(ctx, cx, cy, (40 + land * 210) * scale, 6 * scale, pri, (1 - land) * 0.9);
    }
  } else if (k === 'rpsClash') {
    // Oẳn Tù Tì: two energy fists/emblems colliding at center with lightning shockwave
    const clash = easeOutCubic(subProg(t, 0.08, 0.48));
    const sep = (1 - clash) * 260 * scale;
    for (const sgn of [-1, 1]) {
      drawPolygon(ctx, cx + sgn * sep, cy, 52 * scale, 6, t * sgn * 2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(sgn > 0 ? sec : pri, env * 0.95);
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      ctx.restore();
    }
    if (t > 0.35) {
      const burst = subProg(t, 0.35, 1);
      drawShockwave(ctx, cx, cy, (45 + burst * 280) * scale, 9 * scale, sec, (1 - burst) * 0.95);
    }
  } else {
    // gambleDice: bronze / silver / magic / duelDice tumbling luminous die
    const rot = t * Math.PI * 3.5;
    const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * 75 * scale;
    const count = event.variant === 'duelDice' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const ox = count === 2 ? (i === 0 ? -75 : 75) * scale : 0;
      ctx.save();
      ctx.translate(cx + ox, cy - bounce);
      ctx.rotate(rot * (i === 0 ? 1 : -1));
      ctx.globalCompositeOperation = 'lighter';
      drawPolygon(ctx, 0, 0, 62 * scale, 4, Math.PI / 4);
      ctx.fillStyle = rgba(pri, env * 0.28);
      ctx.fill();
      ctx.strokeStyle = rgba(sec, env * 0.98);
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      // Die pips
      ctx.fillStyle = rgba({ r: 255, g: 255, b: 255 }, env);
      for (const px of [-18, 0, 18]) {
        for (const py of [-18, 18]) {
          if (px === 0 && py === 18) continue;
          ctx.beginPath();
          ctx.arc(px * scale, py * scale, 4.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    drawShockwave(ctx, cx, cy, (50 + easeOutCubic(t) * 235) * scale, 6 * scale, pri, env * (1 - t * 0.5));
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
