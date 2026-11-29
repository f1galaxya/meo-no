import {
  type VfxDrawCtx,
  clamp01,
  drawChainRibbon,
  drawCrescentSlash,
  drawGlowingCard,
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
  // chainSteal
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
  // deckSlide
  'bottomLift',
  'figureEight',
  'petalBury',
  'digLift2',
  'drawStream5',
  'draw3Put1',
  'crimsonRush',
  'overdriveDraw',
  'solarDraw10',
  // cardScan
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
  // deckShuffle
  'riffle',
  'tableVortex',
  'potluckArcs',
  'selfCyclone',
  'globalCyclone',
  'defuseRecall',
  // beastBurst
  'aquaClone',
  'fourEmblems',
  // spiritRevive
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
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.8);
  const v = event.variant;
  const pull = easeInOutQuad(subProg(t, 0.14, 0.85));

  if (v === 'waterMoonAllSteal' || v === 'moonDistribute') {
    // Full glowing lunar orb distributing swirling stolen card beams
    drawMoonOrb(ctx, cx, cy - 35 * scale, 62 * scale, v === 'waterMoonAllSteal' ? 0 : 0.35, pri, sec, env);
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + t * 1.4;
      const r = (v === 'waterMoonAllSteal' ? 235 - pull * 165 : 70 + pull * 175) * scale;
      const sx = cx + Math.cos(a) * r;
      const sy = cy - 20 * scale + Math.sin(a) * r * 0.65;
      drawChainRibbon(ctx, cx, cy - 20 * scale, sx, sy, Math.sin(i) * 45 * scale, 6, i % 2 === 0 ? pri : sec, env * 0.85, t * 4);
      drawGlowingCard(ctx, sx, sy, 42 * scale, 60 * scale, a * 0.2, pri, sec, env * 0.92, true);
    }
    return;
  }

  if (v === 'dawnTribute') {
    // Golden solar rings pulling tributes into the sun altar
    drawSunCorona(ctx, cx, cy, 62 * scale, 10, t * 1.2, pri, sec, env * 0.9);
    for (const sgn of [-1, 1]) {
      const cardX = cx + sgn * (280 - pull * 210) * scale;
      drawChainRibbon(ctx, cx, cy, cardX, cy, sgn * -55 * scale, 7, sec, env, t * 4);
      drawGlowingCard(ctx, cardX, cy, 52 * scale, 76 * scale, sgn * 0.15, sec, pri, env * 0.95, true);
    }
    return;
  }

  if (v === 'bypassShield') {
    // Ghostly piercing chain phase-stepping straight through an enemy barrier ring
    ctx.save();
    ctx.strokeStyle = rgba({ r: 170, g: 210, b: 255 }, env * 0.45);
    ctx.lineWidth = 4 * scale;
    drawPolygon(ctx, cx + 65 * scale, cy, 88 * scale, 6, 0);
    ctx.stroke();
    ctx.restore();
    drawChainRibbon(ctx, cx - 260 * scale, cy + 40 * scale, cx + 220 * scale, cy - 30 * scale, -70 * scale, 10, pri, env, t * 5);
    drawGlowingCard(ctx, cx + (190 - pull * 340) * scale, cy, 62 * scale, 88 * scale, -0.15, sec, pri, env, true);
    return;
  }

  if (v === 'corpseClaws' || v === 'crimsonClaws2') {
    // Twin ghost/crimson claw rakes + snatched cards
    const rake = subProg(t, 0.06, 0.58);
    drawCrescentSlash(ctx, cx, cy, 130 * scale, -0.45, Math.PI * 0.85, 13 * scale, pri, sec, rake, env);
    drawCrescentSlash(ctx, cx, cy, 105 * scale, -0.25, Math.PI * 0.85, 10 * scale, sec, pri, rake, env);
    drawGlowingCard(ctx, cx + (150 - pull * 260) * scale, cy + 16 * scale, 56 * scale, 82 * scale, 0.12, pri, sec, env, true);
    if (v === 'crimsonClaws2') {
      drawGlowingCard(ctx, cx + (190 - pull * 260) * scale, cy - 28 * scale, 52 * scale, 76 * scale, -0.18, sec, pri, env, true);
    }
    return;
  }

  // pullOne, shadowThread, trade1For2, quickSnatch, counterSnap, giftReveal
  const sx = cx + 240 * scale;
  const ex = cx - 220 * scale;
  const count = v === 'trade1For2' ? 2 : 1;
  drawChainRibbon(ctx, ex, cy + 20 * scale, sx, cy - 20 * scale, -65 * scale, 9, pri, env, t * 4);
  for (let i = 0; i < count; i++) {
    const cxCard = sx + (ex - sx) * pull + i * 38 * scale;
    const cyCard = cy - 20 * scale + (1 - pull) * -30 * scale + i * 24 * scale;
    drawGlowingCard(ctx, cxCard, cyCard, 62 * scale, 90 * scale, (0.5 - pull) * 0.4, pri, sec, env, v === 'giftReveal' || v === 'counterSnap');
  }
  drawShockwave(ctx, ex, cy + 20 * scale, (35 + pull * 145) * scale, 5 * scale, sec, env * (1 - pull * 0.5));
}

function drawDeckSlide(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const v = event.variant;

  if (v === 'solarDraw10') {
    // 10/10 Heroic Dawn Solar Power: radiant sun corona + 10-card luminous golden fan + 2 burn embers
    const open = easeOutBack(subProg(t, 0.08, 0.56));
    drawSunCorona(ctx, cx, cy - 35 * scale, 118 * scale, 16, t * 0.75, pri, sec, env);
    drawShockwave(ctx, cx, cy - 35 * scale, (80 + easeOutCubic(t) * 320) * scale, 10 * scale, pri, env * (1 - t * 0.45));

    const total = 10;
    for (let i = 0; i < total; i++) {
      const frac = (i / (total - 1)) * 2 - 1; // -1..1
      const ang = frac * 0.92 * open;
      const dist = 165 * open * scale;
      const kx = cx + Math.sin(ang) * dist;
      const ky = cy + 68 * scale - Math.cos(ang) * dist * 0.82;
      drawGlowingCard(ctx, kx, ky, 46 * scale, 68 * scale, ang * 0.85, pri, sec, env * 0.96, true);
    }
    return;
  }

  if (v === 'figureEight') {
    // Reverse: luminous figure-8 infinity loop + reversal glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(pri, env * 0.88);
    ctx.lineWidth = 7 * scale;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const px = cx + Math.sin(a) * 180 * scale;
      const py = cy + Math.sin(a * 2) * 78 * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    const beadA = t * Math.PI * 2;
    drawGlowingCard(ctx, cx + Math.sin(beadA) * 180 * scale, cy + Math.sin(beadA * 2) * 78 * scale, 54 * scale, 78 * scale, 0.25, sec, pri, env, true);
    return;
  }

  if (v === 'petalBury') {
    // Bury: spiraling sakura/ink petals burying a glowing card downward into deck strata
    const sink = easeInOutQuad(subProg(t, 0.1, 0.82));
    drawGlowingCard(ctx, cx, cy + (-85 + sink * 155) * scale, 66 * scale, 94 * scale, sink * 0.22, pri, sec, env * (1 - sink * 0.35), false);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = i * 0.55 + t * 3.2;
      const r = (145 - sink * 75) * scale;
      ctx.fillStyle = rgba(i % 2 === 0 ? sec : pri, env * 0.85);
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55, 10 * scale, 4.5 * scale, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // bottomLift, digLift2, drawStream5, draw3Put1, crimsonRush, overdriveDraw
  const count = v === 'drawStream5' ? 5 : v === 'overdriveDraw' ? 4 : v === 'draw3Put1' ? 3 : v === 'digLift2' ? 2 : 1;
  const flow = easeOutCubic(subProg(t, 0.05, 0.82));
  const fromBottom = v === 'bottomLift';

  drawShockwave(ctx, cx, cy + (fromBottom ? 90 : 0) * scale, (40 + flow * 210) * scale, 6 * scale, pri, env * (1 - flow * 0.55));
  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0 : (i - (count - 1) * 0.5) * 62 * scale;
    const yStart = fromBottom ? cy + 170 * scale : cy - 120 * scale;
    const yEnd = cy + (i % 2 === 0 ? -16 : 14) * scale;
    const py = yStart + (yEnd - yStart) * flow;
    const px = cx + spread * flow;
    drawGlowingCard(ctx, px, py, 56 * scale, 82 * scale, spread * 0.0022, i % 2 === 0 ? pri : sec, pri, env, true);
  }
}

function drawCardScan(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const v = event.variant;

  const isSwap = v === 'swap3' || v === 'swap5' || v === 'hazyDraft5';
  const count = v === 'scan5' || v === 'swap5' || v === 'burnFuture5' || v === 'hazyDraft5' ? 5 : v === 'inspectTarget' ? 2 : 3;

  // Mystical prophetic eye at upper center
  const eyeOpen = Math.sin(clamp01(t / 0.85) * Math.PI);
  drawMysticEye(ctx, cx, cy - 110 * scale, 185 * scale, 72 * scale, Math.max(0.25, eyeOpen), Math.sin(t * 7), pri, sec, env * 0.92);

  if (v === 'xrayDeck' || v === 'xrayLaser') {
    // Sweeping horizontal X-Ray scan beam across stacked deck cards
    const beamY = cy - 60 * scale + Math.sin(t * Math.PI * 2) * 95 * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(sec, env * 0.95);
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 240 * scale, beamY);
    ctx.lineTo(cx + 240 * scale, beamY);
    ctx.stroke();
    ctx.restore();
  }

  if (v === 'dawnSunScan') {
    drawSunCorona(ctx, cx, cy - 110 * scale, 54 * scale, 12, t * 1.1, pri, sec, env * 0.72);
  }

  // Row of revealed or swapping cards
  const revealP = easeOutBack(subProg(t, 0.14, 0.56));
  const swapPhase = isSwap ? Math.sin(subProg(t, 0.35, 0.88) * Math.PI) : 0;

  for (let i = 0; i < count; i++) {
    const baseOffset = (i - (count - 1) * 0.5) * 86 * scale;
    const swapShift = isSwap && (i === 0 || i === count - 1) ? (i === 0 ? 1 : -1) * swapPhase * 86 * (count - 1) * 0.5 * scale : 0;
    const x = cx + (baseOffset + swapShift) * revealP;
    const y = cy + 38 * scale + (isSwap && i === 0 ? -swapPhase * 42 * scale : isSwap && i === count - 1 ? swapPhase * 42 * scale : 0);
    const flipX = v === 'burnFuture5' ? 1 - subProg(t, 0.5, 0.95) * 0.7 : 1;
    drawGlowingCard(ctx, x, y, 56 * scale, 82 * scale, 0, pri, sec, env * (v === 'burnFuture5' ? 1 - subProg(t, 0.65, 1) * 0.6 : 1), true, flipX);
  }
}

function drawDeckShuffle(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const v = event.variant;
  const spin = t * Math.PI * (v === 'globalCyclone' || v === 'tableVortex' ? 4.4 : 3.1);

  drawRadialGlow(ctx, cx, cy, 175 * scale, pri, env * 0.55, true);

  if (v === 'defuseRecall') {
    // Rewinds a radiant emerald defuse emblem back into the swirling deck
    drawPhoenixWings(ctx, cx, cy, 145 * scale, subProg(t, 0.1, 0.5), sec, pri, env * 0.75);
  }

  const orbCards = v === 'globalCyclone' ? 12 : v === 'potluckArcs' ? 8 : 10;
  for (let i = 0; i < orbCards; i++) {
    const a = spin + (i * Math.PI * 2) / orbCards;
    const radius = (v === 'riffle' ? 75 + Math.sin(t * 10 + i) * 30 : 125 + Math.sin(t * 5 + i) * 35) * scale;
    const kx = cx + Math.cos(a) * radius;
    const ky = cy + Math.sin(a) * radius * (v === 'riffle' ? 0.42 : 0.7);
    drawGlowingCard(ctx, kx, ky, 44 * scale, 64 * scale, a + Math.PI * 0.5, i % 2 === 0 ? pri : sec, pri, env * 0.92, i % 3 === 0);
  }
  drawShockwave(ctx, cx, cy, (75 + easeOutCubic(t) * 235) * scale, 6 * scale, sec, env * (1 - t * 0.5));
}

function drawBeastBurst(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.82);
  const open = easeOutBack(subProg(t, 0.08, 0.5));

  if (event.variant === 'fourEmblems') {
    // Four radiant beast clan medallions bursting outward from a golden nexus
    drawRadialGlow(ctx, cx, cy, 170 * scale, sec, env * 0.75, true);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4 + t * 0.65;
      const r = 135 * open * scale;
      const mx = cx + Math.cos(a) * r;
      const my = cy + Math.sin(a) * r;
      drawGlowingCard(ctx, mx, my, 58 * scale, 84 * scale, a * 0.15, i % 2 === 0 ? pri : sec, pri, env * 0.96, true);
      drawShockwave(ctx, mx, my, (24 + t * 48) * scale, 3 * scale, sec, env * 0.7);
    }
  } else {
    // 'aquaClone' (Feral Cat): luminous mirror wave duplicating target cards
    drawShockwave(ctx, cx, cy, (55 + easeOutCubic(t) * 240) * scale, 7 * scale, pri, env * (1 - t * 0.45));
    for (const sgn of [-1, 1]) {
      drawGlowingCard(ctx, cx + sgn * 82 * open * scale, cy, 66 * scale, 96 * scale, sgn * 0.14, pri, sec, env * 0.95, true);
    }
  }
}

function drawSpiritRevive(d: VfxDrawCtx): void {
  const { ctx, cx, cy, scale, t, pri, sec, event } = d;
  const env = envelope(t, 0.08, 0.84);
  const v = event.variant;
  const rise = easeOutCubic(subProg(t, 0.08, 0.78));

  // Soul vortex pool beneath
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(pri, env * 0.82);
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 95 * scale, 165 * scale, 38 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawRadialGlow(ctx, cx, cy + 75 * scale, 155 * scale, sec, env * 0.5, true);
  ctx.restore();

  if (v === 'massAll' || v === 'dawnRecall' || v === 'lunarRecall') {
    const orbCount = v === 'massAll' ? 7 : 5;
    for (let i = 0; i < orbCount; i++) {
      const a = (i / orbCount) * Math.PI * 2 + t * 1.6;
      const kx = cx + Math.cos(a) * 140 * scale;
      const ky = cy + 85 * scale - rise * 145 * scale + Math.sin(a) * 24 * scale;
      drawGlowingCard(ctx, kx, ky, 44 * scale, 64 * scale, Math.cos(a) * 0.18, pri, sec, env * 0.92, true);
    }
    if (v === 'lunarRecall') drawMoonOrb(ctx, cx, cy - 85 * scale, 48 * scale, 0.3, sec, pri, env * 0.85);
    if (v === 'dawnRecall') drawSunCorona(ctx, cx, cy - 85 * scale, 52 * scale, 10, t, pri, sec, env * 0.85);
  } else {
    // zombieSingle, feedStreams, graveCrack, ghostClaw, dawnTwinPull
    const cards = v === 'dawnTwinPull' || v === 'feedStreams' ? 2 : 1;
    for (let i = 0; i < cards; i++) {
      const ox = cards === 2 ? (i === 0 ? -74 : 74) * scale : 0;
      const oy = cy + 95 * scale - rise * 140 * scale;
      drawGlowingCard(ctx, cx + ox, oy, 64 * scale, 92 * scale, (i === 0 ? -0.1 : 0.1) * (1 - rise * 0.4), pri, sec, env * 0.96, true);
    }
    if (v === 'ghostClaw') {
      drawCrescentSlash(ctx, cx, cy, 130 * scale, -0.5, Math.PI, 12 * scale, sec, pri, rise, env);
    }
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
