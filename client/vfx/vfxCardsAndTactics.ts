import {
  type VfxDrawCtx,
  clamp01,
  drawArrowArc,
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
  drawSunCorona,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  envelope,
  rgba,
  subProg,
} from './vfxPrimitives.ts';

export const CARDS_TACTICS_VARIANTS = new Set<string>([
  'pullOne',
  'shadowThread',
  'trade1For2',
  'quickSnatch',
  'corpseClaws',
  'counterSnap',
  'bypassShield',
  'giftReveal',
  'crimsonClaws2',
  'dawnTribute',
  'moonDistribute',
  'waterMoonAllSteal',
  'bottomLift',
  'figureEight',
  'petalBury',
  'digLift2',
  'drawStream5',
  'draw3Put1',
  'crimsonRush',
  'overdriveDraw',
  'solarDraw10',
  'scan3',
  'swap3',
  'scan5',
  'swap5',
  'shareBridge',
  'xrayDeck',
  'inspectTarget',
  'burnFuture5',
  'xrayLaser',
  'dawnSunScan',
  'hazyDraft5',
  'riffle',
  'tableVortex',
  'potluckArcs',
  'selfCyclone',
  'globalCyclone',
  'defuseRecall',
  'aquaClone',
  'fourEmblems',
  'zombieSingle',
  'feedStreams',
  'graveCrack',
  'ghostClaw',
  'massAll',
  'dawnRecall',
  'dawnTwinPull',
  'lunarRecall',
]);

function drawChainSteal(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const v = event.variant;
  const pull = easeInOutQuad(subProg(t, 0.12, 0.85));

  if (v === 'waterMoonAllSteal' || v === 'moonDistribute') {
    drawMoonOrb(ctx, cx, cy - 35 * scale, 76 * scale, v === 'waterMoonAllSteal' ? 0 : 0.35, pri, sec, env);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + t * 1.4;
      const r = (v === 'waterMoonAllSteal' ? w * 0.34 - pull * w * 0.24 : 75 * scale + pull * w * 0.26);
      const sx = cx + Math.cos(a) * r;
      const sy = cy - 16 * scale + Math.sin(a) * r * 0.62;
      drawChainRibbon(ctx, cx, cy - 16 * scale, sx, sy, Math.sin(i) * 52 * scale, 7, i % 2 === 0 ? pri : sec, env * 0.88, t * 4);
      drawGlowingCard(ctx, sx, sy, 52 * scale, 74 * scale, a * 0.2, pri, sec, env * 0.95, true);
    }
  } else if (v === 'dawnTribute') {
    drawSunCorona(ctx, cx, cy, 80 * scale, 12, t * 1.2, pri, sec, env * 0.92);
    for (const sgn of [-1, 1]) {
      const cardX = cx + sgn * (w * 0.36 - pull * w * 0.26);
      drawChainRibbon(ctx, cx, cy, cardX, cy, sgn * -65 * scale, 8, sec, env, t * 4);
      drawGlowingCard(ctx, cardX, cy, 62 * scale, 90 * scale, sgn * 0.15, sec, pri, env * 0.96, true);
    }
  } else if (v === 'bypassShield') {
    ctx.save();
    ctx.strokeStyle = rgba({ r: 170, g: 210, b: 255 }, env * 0.55);
    ctx.lineWidth = 5 * scale;
    drawPolygon(ctx, cx + 80 * scale, cy, 115 * scale, 6, 0);
    ctx.stroke();
    ctx.restore();
    drawChainRibbon(ctx, w * 0.12, cy + 50 * scale, w * 0.86, cy - 40 * scale, -80 * scale, 12, pri, env, t * 5);
    drawGlowingCard(ctx, w * 0.78 - pull * w * 0.56, cy, 68 * scale, 98 * scale, -0.15, sec, pri, env, true);
  } else if (v === 'corpseClaws') {
    const rake = subProg(t, 0.06, 0.6);
    drawCrescentSlash(ctx, cx, cy, 175 * scale, -0.5, Math.PI * 0.95, 14 * scale, pri, sec, rake, env);
    drawCrescentSlash(ctx, cx, cy, 145 * scale, -0.25, Math.PI * 0.95, 11 * scale, sec, pri, rake, env);
    drawGlowingCard(ctx, cx - 45 * scale, h * 0.82 - pull * h * 0.34, 60 * scale, 86 * scale, -0.12, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 45 * scale, h * 0.82 - pull * h * 0.34, 60 * scale, 86 * scale, 0.12, sec, pri, env, true);
  } else if (v === 'crimsonClaws2') {
    const rake = subProg(t, 0.05, 0.58);
    drawCrescentSlash(ctx, cx, cy, 200 * scale, -0.78, Math.PI * 0.95, 16 * scale, pri, sec, rake, env);
    drawCrescentSlash(ctx, cx, cy, 200 * scale, Math.PI - 0.78, Math.PI * 0.95, 16 * scale, sec, pri, rake, env);
    for (const sgn of [-1, 1]) {
      const kx = cx + sgn * (220 - pull * 165) * scale;
      drawFlameTongue(ctx, kx, cy + 45 * scale, 34 * scale, 95 * scale, 0, pri, sec, env * 0.75);
      drawGlowingCard(ctx, kx, cy + sgn * 18 * scale, 62 * scale, 90 * scale, sgn * 0.2, pri, sec, env, true);
    }
  } else if (v === 'shadowThread') {
    // 5 undulating dark-violet silk threads from upper corners ensnaring 1 target card
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const sx = (w / 6) * (i + 1);
      ctx.strokeStyle = rgba(i % 2 === 0 ? pri : sec, env * 0.85);
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.quadraticCurveTo(cx + Math.sin(t * 7 + i) * 75 * scale, cy * 0.5, cx, cy);
      ctx.stroke();
    }
    ctx.restore();
    drawGlowingCard(ctx, cx, cy - 30 * scale + pull * 50 * scale, 72 * scale, 104 * scale, Math.sin(t * 5) * 0.14, pri, sec, env, false);
  } else if (v === 'trade1For2') {
    // Bidirectional arc arrows: 1 card left->right above, 2 cards right->left below
    drawArrowArc(ctx, cx, cy, 175 * scale, Math.PI * 1.15, Math.PI * 1.85, false, 6 * scale, sec, env);
    drawArrowArc(ctx, cx, cy, 175 * scale, Math.PI * 0.15, Math.PI * 0.85, false, 6 * scale, pri, env);
    drawGlowingCard(ctx, cx - 175 * scale + pull * 350 * scale, cy - 115 * scale, 56 * scale, 82 * scale, 0.12, sec, pri, env, true);
    drawGlowingCard(ctx, cx + 175 * scale - pull * 350 * scale, cy + 100 * scale, 54 * scale, 78 * scale, -0.1, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 225 * scale - pull * 350 * scale, cy + 125 * scale, 54 * scale, 78 * scale, 0.08, pri, sec, env, true);
  } else if (v === 'quickSnatch') {
    // Diagonal dash swipe across screen snatching card with 3 trailing pink ghosts
    const swipe = easeOutCubic(subProg(t, 0.05, 0.82));
    drawCrescentSlash(ctx, cx, cy, 210 * scale, -0.45, Math.PI * 0.8, 15 * scale, pri, sec, swipe, env);
    for (let i = 0; i < 3; i++) {
      const lag = clamp01(swipe - i * 0.1);
      drawGlowingCard(ctx, w * 0.78 - lag * w * 0.56, cy + 60 * scale - lag * 120 * scale, 58 * scale, 84 * scale, -0.22, pri, sec, env * (1 - i * 0.25), i === 0);
    }
  } else if (v === 'counterSnap') {
    // Snapping clamp jaws locking 2 rebound cards at center
    const snap = easeInOutQuad(Math.abs(Math.sin(clamp01(t * 1.5) * Math.PI)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sgn of [-1, 1]) {
      const jy = cy + sgn * (110 - snap * 95) * scale;
      ctx.strokeStyle = rgba(sec, env * 0.95);
      ctx.lineWidth = 6 * scale;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        const px = cx + i * 44 * scale;
        const py = jy + (i % 2 === 0 ? 0 : -sgn * 26 * scale);
        if (i === -3) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
    drawGlowingCard(ctx, cx - 45 * scale, cy, 56 * scale, 82 * scale, -0.15, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 45 * scale, cy, 56 * scale, 82 * scale, 0.15, sec, pri, env, true);
  } else if (v === 'giftReveal') {
    // Glowing gift box lid popping open + 12 firework rays + 3 cards bursting upward
    const pop = easeOutBack(subProg(t, 0.08, 0.52));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI + (i / 11) * Math.PI;
      ctx.strokeStyle = rgba(i % 2 === 0 ? pri : sec, env * (1 - subProg(t, 0.5, 1) * 0.5));
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 40 * scale);
      ctx.lineTo(cx + Math.cos(a) * 260 * pop * scale, cy + 40 * scale + Math.sin(a) * 220 * pop * scale);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = -1; i <= 1; i++) {
      drawGlowingCard(ctx, cx + i * 95 * pop * scale, cy + 40 * scale - pop * 105 * scale, 56 * scale, 82 * scale, i * 0.22, pri, sec, env, true);
    }
  } else {
    // 'pullOne' (Xin Bài): heavy full-width chain firing right-to-left
    const sx = w * 0.82;
    const ex = w * 0.18;
    drawChainRibbon(ctx, ex, cy + 25 * scale, sx, cy - 25 * scale, -80 * scale, 12, pri, env, t * 4);
    drawGlowingCard(ctx, sx + (ex - sx) * pull, cy - 20 * scale, 72 * scale, 104 * scale, (0.5 - pull) * 0.4, pri, sec, env, false);
    drawShockwave(ctx, ex, cy + 25 * scale, (45 + pull * 190) * scale, 6 * scale, sec, env * (1 - pull * 0.5));
  }
}

function drawDeckSlide(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const v = event.variant;

  if (v === 'solarDraw10') {
    // Heroic giant sun corona + wide 10-card fan + 2 burn embers on outer pair
    const open = easeOutBack(subProg(t, 0.06, 0.52));
    drawSunCorona(ctx, cx, cy - 45 * scale, 145 * scale, 20, t * 0.75, pri, sec, env);
    drawShockwave(ctx, cx, cy - 45 * scale, 95 * scale + easeOutCubic(t) * w * 0.45, 11 * scale, pri, env * (1 - t * 0.45));

    const total = 10;
    for (let i = 0; i < total; i++) {
      const frac = (i / (total - 1)) * 2 - 1;
      const ang = frac * 0.96 * open;
      const dist = 215 * open * scale;
      const kx = cx + Math.sin(ang) * dist;
      const ky = cy + 88 * scale - Math.cos(ang) * dist * 0.82;
      const isBurn = (i === 0 || i === total - 1) && t > 0.62;
      if (isBurn) {
        drawFlameTongue(ctx, kx, ky + 38 * scale, 28 * scale, 82 * scale, 0, { r: 249, g: 115, b: 22 }, sec, env);
      }
      drawGlowingCard(ctx, kx, ky, 52 * scale, 76 * scale, ang * 0.85, pri, sec, env * (isBurn ? 0.55 : 0.97), true);
    }
  } else if (v === 'figureEight') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(pri, env * 0.9);
    ctx.lineWidth = 9 * scale;
    ctx.beginPath();
    for (let i = 0; i <= 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      const px = cx + Math.sin(a) * w * 0.3;
      const py = cy + Math.sin(a * 2) * 105 * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    const beadA = t * Math.PI * 2;
    drawGlowingCard(ctx, cx + Math.sin(beadA) * w * 0.3, cy + Math.sin(beadA * 2) * 105 * scale, 64 * scale, 94 * scale, 0.25, sec, pri, env, true);
  } else if (v === 'petalBury') {
    const sink = easeInOutQuad(subProg(t, 0.08, 0.84));
    drawGlowingCard(ctx, cx, cy + (-105 + sink * 195) * scale, 76 * scale, 110 * scale, sink * 0.22, pri, sec, env * (1 - sink * 0.35), false);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const a = i * 0.42 + t * 3.4;
      const r = (195 - sink * 95) * scale;
      ctx.fillStyle = rgba(i % 2 === 0 ? sec : pri, env * 0.88);
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55, 13 * scale, 5.5 * scale, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (v === 'bottomLift') {
    // Deck stack lifting slightly while glowing bottom card slides smoothly out underneath
    const slide = easeOutCubic(subProg(t, 0.08, 0.82));
    drawGlowingCard(ctx, cx, cy - 35 * scale, 74 * scale, 108 * scale, 0, sec, pri, env * 0.65, false);
    drawGlowingCard(ctx, cx + slide * 135 * scale, cy + 55 * scale - slide * 65 * scale, 74 * scale, 108 * scale, slide * 0.14, pri, sec, env, true);
  } else if (v === 'digLift2') {
    // Deck splitting upper/lower while 2 cards emerge left & right
    const open = easeOutBack(subProg(t, 0.08, 0.65));
    drawGlowingCard(ctx, cx, cy - 55 * open * scale, 68 * scale, 98 * scale, 0, pri, sec, env * 0.6, false);
    drawGlowingCard(ctx, cx - 125 * open * scale, cy + 25 * scale, 68 * scale, 98 * scale, -0.18, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 125 * open * scale, cy + 25 * scale, 68 * scale, 98 * scale, 0.18, sec, pri, env, true);
  } else if (v === 'drawStream5') {
    // 5-card parabolic cascade sweeping across w
    const flow = easeOutCubic(subProg(t, 0.05, 0.84));
    for (let i = 0; i < 5; i++) {
      const u = clamp01(flow - i * 0.08);
      const px = w * 0.16 + u * w * 0.68;
      const py = cy + 65 * scale - Math.sin(u * Math.PI) * 145 * scale;
      drawGlowingCard(ctx, px, py, 60 * scale, 88 * scale, (u - 0.5) * 0.4, i % 2 === 0 ? pri : sec, pri, env, true);
    }
  } else if (v === 'draw3Put1') {
    // 3 cards fan upward, then center card flips face-down & sinks to deck bottom
    const fan = easeOutBack(subProg(t, 0.06, 0.48));
    const sink = easeInOutQuad(subProg(t, 0.52, 0.94));
    drawGlowingCard(ctx, cx - 110 * fan * scale, cy - 25 * scale, 62 * scale, 90 * scale, -0.15, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 110 * fan * scale, cy - 25 * scale, 62 * scale, 90 * scale, 0.15, pri, sec, env, true);
    drawGlowingCard(ctx, cx, cy - 45 * scale + sink * 155 * scale, 62 * scale, 90 * scale, 0, sec, pri, env, sink < 0.45);
  } else if (v === 'crimsonRush') {
    // 4 red-rimmed cards rocketing forward through flame tongues
    const p = easeOutCubic(subProg(t, 0.05, 0.85));
    for (let i = 0; i < 4; i++) {
      const kx = cx + (i - 1.5) * 95 * p * scale;
      const ky = cy + 80 * scale - p * 110 * scale;
      drawFlameTongue(ctx, kx, ky + 48 * scale, 34 * scale, 100 * scale, 0, pri, sec, env * 0.85);
      drawGlowingCard(ctx, kx, ky, 58 * scale, 84 * scale, (i - 1.5) * 0.1, pri, sec, env, true);
    }
  } else {
    // 'overdriveDraw': glowing electric speedometer arc + 5 turbo cards
    const p = easeOutCubic(subProg(t, 0.05, 0.85));
    drawArrowArc(ctx, cx, cy + 40 * scale, 190 * scale, Math.PI * 1.1, Math.PI * (1.1 + 0.8 * p), false, 8 * scale, sec, env);
    for (let i = 0; i < 5; i++) {
      const kx = cx + (i - 2) * 105 * p * scale;
      drawGlowingCard(ctx, kx, cy - 15 * scale, 56 * scale, 82 * scale, (i - 2) * 0.12, sec, pri, env, true);
    }
  }
}

function drawCardScan(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const v = event.variant;
  const isSwap = v === 'swap3' || v === 'swap5' || v === 'hazyDraft5';
  const count = v === 'scan5' || v === 'swap5' || v === 'burnFuture5' || v === 'dawnSunScan' || v === 'hazyDraft5' ? 5 : v === 'inspectTarget' ? 4 : 3;

  const eyeOpen = Math.max(0.28, Math.sin(clamp01(t / 0.88) * Math.PI));
  drawMysticEye(ctx, cx, cy - 135 * scale, 225 * scale, 88 * scale, eyeOpen, Math.sin(t * 7), pri, sec, env * 0.94);

  // Light cone / variant-specific scan motif
  if (v === 'shareBridge') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.78);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, cy + 95 * scale);
    ctx.quadraticCurveTo(cx, cy - 45 * scale, w * 0.92, cy + 95 * scale);
    ctx.stroke();
    ctx.restore();
  } else if (v === 'xrayDeck') {
    // Vertical 6-card deck stack + sweeping scanner beam exposing 1 pulsing crimson bomb inside
    const beamY = cy - 75 * scale + Math.sin(t * Math.PI * 2) * 105 * scale;
    for (let i = 0; i < 5; i++) {
      drawGlowingCard(ctx, cx, cy - 35 * scale + i * 26 * scale, 80 * scale, 48 * scale, 0, i === 2 ? { r: 239, g: 68, b: 68 } : pri, sec, env * 0.88, i === 2);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 170 * scale, beamY);
    ctx.lineTo(cx + 170 * scale, beamY);
    ctx.stroke();
    ctx.restore();
    return;
  } else if (v === 'xrayLaser') {
    // Circular radar reticle + crossed laser scan beams
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.85);
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy + 40 * scale, 130 * scale, 0, Math.PI * 2);
    ctx.stroke();
    drawLightningBolt(ctx, cx - 220 * scale, cy + 40 * scale, cx + 220 * scale, cy + 40 * scale, Math.floor(t * 16), 14 * scale, 8, 4 * scale, sec, env);
    ctx.restore();
  } else if (v === 'inspectTarget') {
    // Giant sweeping magnifying glass lens across opponent's 4-card hand
    const lx = cx + Math.sin(t * Math.PI * 2) * 145 * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.arc(lx, cy + 45 * scale, 78 * scale, 0, Math.PI * 2);
    ctx.moveTo(lx + 55 * scale, cy + 100 * scale);
    ctx.lineTo(lx + 115 * scale, cy + 160 * scale);
    ctx.stroke();
    ctx.restore();
  } else if (v === 'dawnSunScan') {
    drawSunCorona(ctx, cx, cy - 135 * scale, 72 * scale, 14, t * 1.1, pri, sec, env * 0.78);
  } else if (v === 'hazyDraft5') {
    drawMoonOrb(ctx, cx, cy - 135 * scale, 60 * scale, 0.35, sec, pri, env * 0.85);
  } else {
    // Volumetric projection light cone from eye down to cards
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cone = ctx.createLinearGradient(cx, cy - 125 * scale, cx, cy + 110 * scale);
    cone.addColorStop(0, rgba(sec, env * 0.32));
    cone.addColorStop(1, rgba(pri, 0));
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(cx - 24 * scale, cy - 120 * scale);
    ctx.lineTo(cx + 24 * scale, cy - 120 * scale);
    ctx.lineTo(cx + count * 64 * scale, cy + 125 * scale);
    ctx.lineTo(cx - count * 64 * scale, cy + 125 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const revealP = easeOutBack(subProg(t, 0.12, 0.56));
  const swapPhase = isSwap ? Math.sin(subProg(t, 0.32, 0.88) * Math.PI) : 0;

  if (isSwap) {
    drawArrowArc(ctx, cx, cy + 45 * scale, 125 * scale, Math.PI * 1.15, Math.PI * 1.85, false, 5 * scale, sec, env * 0.9);
  }

  for (let i = 0; i < count; i++) {
    const step = count >= 5 ? 88 : 104;
    const baseOffset = (i - (count - 1) * 0.5) * step * scale;
    const swapShift = isSwap && (i === 0 || i === count - 1) ? (i === 0 ? 1 : -1) * swapPhase * step * (count - 1) * 0.5 * scale : 0;
    const x = cx + (baseOffset + swapShift) * revealP;
    const y = cy + 48 * scale + (isSwap && i === 0 ? -swapPhase * 52 * scale : isSwap && i === count - 1 ? swapPhase * 52 * scale : 0);
    if (v === 'burnFuture5' && t > 0.35) {
      drawFlameTongue(ctx, x, y + 48 * scale, 36 * scale, 105 * subProg(t, 0.35, 0.9) * scale, 0, pri, sec, env * 0.9);
    }
    drawGlowingCard(ctx, x, y, 64 * scale, 94 * scale, 0, pri, sec, env * (v === 'burnFuture5' ? 1 - subProg(t, 0.6, 1) * 0.55 : 1), true);
  }
}

function drawDeckShuffle(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const v = event.variant;
  drawRadialGlow(ctx, cx, cy, 210 * scale, pri, env * 0.56, true);

  if (v === 'riffle') {
    // Split 2 half-decks left/right then zip-interleave sharply at center
    const sep = Math.sin(clamp01(t / 0.85) * Math.PI);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ox = side * (110 * (1 - sep * 0.65) + i * 6) * scale;
      const oy = (i - 2.5) * 18 * scale;
      drawGlowingCard(ctx, cx + ox, cy + oy, 56 * scale, 82 * scale, side * 0.16 * (1 - sep), i % 2 === 0 ? pri : sec, pri, env, false);
    }
  } else if (v === 'tableVortex') {
    // 8 cards spiralling inward from all 4 screen edges/corners
    const pull = easeInOutQuad(subProg(t, 0.05, 0.85));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 4.5;
      const r = (1 - pull) * w * 0.42 + 45 * scale;
      drawGlowingCard(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.65, 52 * scale, 76 * scale, a, i % 2 === 0 ? pri : sec, pri, env, i % 2 === 0);
    }
  } else if (v === 'potluckArcs') {
    // 8 cards flying along high rainbow arcs into central pot
    const p = easeOutCubic(subProg(t, 0.06, 0.86));
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const startX = cx + side * w * 0.38;
      const kx = startX + (cx - startX) * p;
      const arc = Math.sin(p * Math.PI) * (95 + (i % 4) * 32) * scale;
      const ky = cy + 60 * scale - arc;
      drawGlowingCard(ctx, kx, ky, 48 * scale, 70 * scale, (1 - p) * side * 0.5, i % 2 === 0 ? sec : pri, pri, env, true);
    }
  } else if (v === 'selfCyclone') {
    // Vertical funnel tornado swirling cards
    for (let i = 0; i < 8; i++) {
      const tierY = -130 + i * 36;
      const r = (45 + (7 - i) * 18) * scale;
      const a = t * 5.2 + i * 0.9;
      drawGlowingCard(ctx, cx + Math.cos(a) * r, cy + tierY * scale, 48 * scale, 70 * scale, Math.cos(a) * 0.3, i % 2 === 0 ? pri : sec, pri, env, i > 3);
    }
  } else if (v === 'defuseRecall') {
    drawPhoenixWings(ctx, cx, cy, 175 * scale, subProg(t, 0.08, 0.5), sec, pri, env * 0.8);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + t * 2;
      const dist = (220 - easeOutCubic(t) * 145) * scale;
      drawChainRibbon(ctx, cx, cy, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 35 * scale, 6, sec, env * 0.85, t * 4);
      drawGlowingCard(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 52 * scale, 76 * scale, a, { r: 34, g: 197, b: 94 }, sec, env, true);
    }
  } else {
    // 'globalCyclone': twin massive counter-rotating hurricane rings spanning 72% w
    const spin = t * Math.PI * 4.2;
    for (let i = 0; i < 14; i++) {
      const outer = i % 2 === 0;
      const a = (outer ? 1 : -1) * spin + (i * Math.PI * 2) / 14;
      const rx = (outer ? w * 0.34 : w * 0.21);
      const ry = (outer ? h * 0.28 : h * 0.17);
      drawGlowingCard(ctx, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 50 * scale, 72 * scale, a + Math.PI * 0.5, outer ? pri : sec, pri, env * 0.94, i % 3 === 0);
    }
  }
  drawShockwave(ctx, cx, cy, (85 + easeOutCubic(t) * w * 0.36), 7 * scale, sec, env * (1 - t * 0.5));
}

function drawBeastBurst(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.82);
  const open = easeOutBack(subProg(t, 0.08, 0.5));

  if (event.variant === 'fourEmblems') {
    drawRadialGlow(ctx, cx, cy, 220 * scale, sec, env * 0.78, true);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4 + t * 0.65;
      const r = 175 * open * scale;
      const mx = cx + Math.cos(a) * r;
      const my = cy + Math.sin(a) * r;
      drawGlowingCard(ctx, mx, my, 68 * scale, 98 * scale, a * 0.15, i % 2 === 0 ? pri : sec, pri, env * 0.97, true);
      drawShockwave(ctx, mx, my, (28 + t * 65) * scale, 4 * scale, sec, env * 0.75);
    }
  } else {
    // 'aquaClone': bright vertical mirror line splitting center duplicating symmetric cards
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.9);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 170 * scale);
    ctx.lineTo(cx, cy + 170 * scale);
    ctx.stroke();
    ctx.restore();
    drawShockwave(ctx, cx, cy, (60 + easeOutCubic(t) * 300) * scale, 8 * scale, pri, env * (1 - t * 0.45));
    for (const sgn of [-1, 1]) {
      drawGlowingCard(ctx, cx + sgn * 105 * open * scale, cy, 76 * scale, 110 * scale, sgn * 0.14, pri, sec, env * 0.96, true);
    }
  }
}

function drawSpiritRevive(d: VfxDrawCtx): void {
  const { ctx, cx, cy, w, h, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.06, 0.84);
  const v = event.variant;
  const rise = easeOutCubic(subProg(t, 0.06, 0.8));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(pri, env * 0.84);
  ctx.lineWidth = 4.5 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 115 * scale, 215 * scale, 48 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawRadialGlow(ctx, cx, cy + 95 * scale, 195 * scale, sec, env * 0.55, true);
  ctx.restore();

  if (v === 'massAll') {
    // 9 full-height vertical resurrection pillars across w
    for (let i = 0; i < 9; i++) {
      const px = (w / 10) * (i + 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(px, h * 0.9, px, h * 0.15);
      g.addColorStop(0, rgba(pri, env * 0.72));
      g.addColorStop(1, rgba(sec, 0));
      ctx.fillStyle = g;
      ctx.fillRect(px - 18 * scale, h * 0.15, 36 * scale, h * 0.75);
      ctx.restore();
      drawGlowingCard(ctx, px, cy + 110 * scale - rise * 175 * scale, 44 * scale, 64 * scale, (i - 4) * 0.04, pri, sec, env * 0.95, true);
    }
  } else if (v === 'dawnRecall') {
    drawSunCorona(ctx, cx, cy - 110 * scale, 72 * scale, 12, t, pri, sec, env * 0.9);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + t * 1.6;
      drawGlowingCard(ctx, cx + Math.cos(a) * 165 * scale, cy + 100 * scale - rise * 165 * scale, 52 * scale, 76 * scale, Math.cos(a) * 0.18, pri, sec, env * 0.95, true);
    }
  } else if (v === 'lunarRecall') {
    drawMoonOrb(ctx, cx, cy - 110 * scale, 64 * scale, 0.3, sec, pri, env * 0.9);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + t * 1.4;
      drawGlowingCard(ctx, cx + Math.cos(a) * 165 * scale, cy + 100 * scale - rise * 165 * scale, 52 * scale, 76 * scale, Math.cos(a) * 0.18, sec, pri, env * 0.95, true);
    }
  } else if (v === 'dawnTwinPull') {
    // 2 diagonal golden sunbeams from top corners lifting 2 cards
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(sec, env * 0.45);
      ctx.lineWidth = 42 * scale;
      ctx.beginPath();
      ctx.moveTo(cx + sgn * w * 0.35, 0);
      ctx.lineTo(cx + sgn * 85 * scale, cy + 100 * scale);
      ctx.stroke();
      ctx.restore();
      drawGlowingCard(ctx, cx + sgn * 90 * scale, cy + 100 * scale - rise * 165 * scale, 68 * scale, 98 * scale, sgn * 0.1, pri, sec, env, true);
    }
  } else if (v === 'feedStreams') {
    // 3 curved soul energy streams flowing from left into summoning pool lifting 2 cards
    for (let i = -1; i <= 1; i++) {
      drawChainRibbon(ctx, 0, cy + i * 75 * scale, cx, cy + 75 * scale, i * 45 * scale, 9, sec, env * 0.85, t * 4);
    }
    drawGlowingCard(ctx, cx - 55 * scale, cy + 95 * scale - rise * 145 * scale, 62 * scale, 90 * scale, -0.1, pri, sec, env, true);
    drawGlowingCard(ctx, cx + 55 * scale, cy + 95 * scale - rise * 145 * scale, 62 * scale, 90 * scale, 0.1, sec, pri, env, true);
  } else if (v === 'graveCrack') {
    // Jagged ground fissure + tombstone outline cracking open to erupt 2 spirit cards
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawPolygon(ctx, cx, cy + 35 * scale, 68 * scale, 5, -Math.PI / 2);
    ctx.strokeStyle = rgba(pri, env * 0.9);
    ctx.lineWidth = 4 * scale;
    ctx.stroke();
    drawLightningBolt(ctx, cx - 180 * scale, cy + 115 * scale, cx + 180 * scale, cy + 115 * scale, 2, 20 * scale, 7, 5 * scale, sec, env);
    ctx.restore();
    drawGlowingCard(ctx, cx, cy + 105 * scale - rise * 175 * scale, 70 * scale, 102 * scale, 0, sec, pri, env, true);
  } else if (v === 'ghostClaw') {
    for (let i = -1; i <= 1; i++) {
      drawCrescentSlash(ctx, cx, cy, (140 + i * 24) * scale, -0.5 + i * 0.15, Math.PI, 13 * scale, sec, pri, rise, env);
    }
    drawGlowingCard(ctx, cx, cy + 90 * scale - rise * 155 * scale, 72 * scale, 104 * scale, 0.08, pri, sec, env, true);
  } else {
    // 'zombieSingle': lightning strike onto necromancy circle raising 1 zombie card
    drawLightningBolt(ctx, cx, 0, cx, cy + 95 * scale, Math.floor(t * 16), 24 * scale, 9, 5 * scale, sec, env * 0.9);
    drawGlowingCard(ctx, cx, cy + 110 * scale - rise * 175 * scale, 78 * scale, 114 * scale, (1 - rise) * 0.15, pri, sec, env, true);
  }
}

export function drawCardsOrTacticsVfx(d: VfxDrawCtx): boolean {
  switch (d.event.effectKind) {
    case 'chainSteal':
      drawChainSteal(d);
      return true;
    case 'deckSlide':
      drawDeckSlide(d);
      return true;
    case 'cardScan':
      drawCardScan(d);
      return true;
    case 'deckShuffle':
      drawDeckShuffle(d);
      return true;
    case 'beastBurst':
      drawBeastBurst(d);
      return true;
    case 'spiritRevive':
      drawSpiritRevive(d);
      return true;
    default:
      return false;
  }
}
