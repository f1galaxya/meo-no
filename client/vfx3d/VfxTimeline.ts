import { MathUtils } from 'three';

export interface VfxBeats {
  t: number;
  seconds: number;
  anticipation: number;
  telegraph: number;
  impact: number;
  payload: number;
  cooling: number;
  fade: number;
  punch: number;
  held: boolean;
}

export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Absolute-time evaluation keeps a paused frame or a skipped RAF deterministic. */
export function evaluateBeats(out: VfxBeats, elapsed: number, duration: number, cue: number, holdMs: number) {
  const activeMs = duration - holdMs;
  const telegraphMs = activeMs * cue;
  const impactMs = telegraphMs + holdMs;
  const sinceImpact = elapsed - impactMs;
  const playhead = elapsed - MathUtils.clamp(elapsed - telegraphMs, 0, holdMs);
  const t = MathUtils.clamp(playhead / activeMs, 0, 1);
  const smooth = MathUtils.smoothstep;

  out.t = t;
  out.seconds = playhead / 1000;
  out.held = elapsed >= telegraphMs && elapsed < impactMs;
  out.anticipation = smooth(t, 0, cue * .35) * (1 - smooth(t, cue * .35, cue * .70));
  out.telegraph = smooth(t, cue * .32, cue * .83) * (1 - smooth(t, cue, cue + .12));
  out.impact = sinceImpact < 0 ? 0 : Math.max(0, 1 - sinceImpact / 64);
  out.payload = sinceImpact < 0 ? 0 : (1 - Math.exp(-sinceImpact / 34)) * (1 - smooth(t, .73, 1));
  out.cooling = smooth(t, Math.max(.68, cue + .06), .96);
  out.fade = 1 - smooth(t, Math.max(.72, cue + .06), 1);
  out.punch = sinceImpact < 0 ? 0 : Math.exp(-sinceImpact / 168);
}
