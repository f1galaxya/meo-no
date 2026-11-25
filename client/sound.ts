const MUTE_KEY = 'meo-no:muted';

let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function ensureContext(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

function getContext(): AudioContext | null {
  if (isMuted()) return null;
  return ensureContext();
}

function tone(
  context: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
): void {
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playCardSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 520, 260, 0.08, 'triangle', 0.14);
}

export function playDrawSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 340, 620, 0.11, 'sine', 0.12);
}

export function playNopeSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 420, 310, 0.09, 'sawtooth', 0.12, 0);
  tone(c, 280, 190, 0.14, 'sawtooth', 0.14, 0.09);
}

export function playTickSound(urgent = false): void {
  const c = getContext();
  if (!c) return;
  if (!urgent) {
    tone(c, 880, 820, 0.055, 'square', 0.09);
    return;
  }
  tone(c, 1046.5, 932, 0.085, 'sawtooth', 0.26, 0);
  tone(c, 1396.9, 1174.7, 0.095, 'triangle', 0.24, 0.075);
}

export function playDefuseSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 523.25, 523.25, 0.11, 'triangle', 0.14, 0);
  tone(c, 659.25, 659.25, 0.11, 'triangle', 0.14, 0.09);
  tone(c, 783.99, 783.99, 0.18, 'triangle', 0.16, 0.18);
}

export function playExplodeSound(): void {
  const c = getContext();
  if (!c) return;
  try {
    const duration = 0.5;
    const sampleCount = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.5);
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, c.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, c.currentTime + duration);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.35, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start();
  } catch {
    // fallback already skipped safely
  }
  tone(c, 150, 38, 0.45, 'sawtooth', 0.22);
}

export function playWinSound(): void {
  const c = getContext();
  if (!c) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    tone(c, n, n, idx === notes.length - 1 ? 0.3 : 0.12, 'triangle', 0.15, idx * 0.09);
  });
}

export function playEmoteSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 480, 760, 0.075, 'sine', 0.09);
}

export function playStealSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 360, 820, 0.09, 'triangle', 0.13, 0);
  tone(c, 740, 520, 0.11, 'sine', 0.11, 0.08);
}

export function playAttackSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 680, 290, 0.09, 'sawtooth', 0.12, 0);
  tone(c, 820, 340, 0.12, 'sawtooth', 0.13, 0.075);
}

export function playMagicSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 440, 660, 0.12, 'sine', 0.1, 0);
  tone(c, 587.33, 880, 0.16, 'triangle', 0.1, 0.07);
}

export function playShuffleSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 280, 360, 0.045, 'triangle', 0.09, 0);
  tone(c, 330, 420, 0.045, 'triangle', 0.09, 0.055);
  tone(c, 380, 480, 0.06, 'triangle', 0.09, 0.11);
}

export function playDiceSound(): void {
  const c = getContext();
  if (!c) return;
  const rattleOffsets = [0, 0.065, 0.135, 0.21, 0.295, 0.39, 0.5];
  const rattlePitches = [420, 560, 470, 640, 510, 600, 720];
  rattleOffsets.forEach((delay, idx) => {
    const startFreq = rattlePitches[idx] ?? 520;
    const isLanding = idx === rattleOffsets.length - 1;
    tone(
      c,
      startFreq,
      isLanding ? 920 : startFreq * 0.72,
      isLanding ? 0.13 : 0.045,
      isLanding ? 'triangle' : 'square',
      isLanding ? 0.12 : 0.065,
      delay,
    );
  });
}

export function playCoinSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 1380, 1980, 0.08, 'sine', 0.11, 0);
  tone(c, 1980, 2640, 0.18, 'sine', 0.1, 0.07);
}

export function playRitualSound(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 180, 140, 0.45, 'sawtooth', 0.08, 0);
  tone(c, 270, 540, 0.36, 'sine', 0.1, 0.08);
  tone(c, 540, 810, 0.32, 'triangle', 0.09, 0.22);
}

export type CutsceneSfxCategory =
  | 'thunder'
  | 'explosion'
  | 'blade'
  | 'mystic'
  | 'barrier'
  | 'necro'
  | 'roar'
  | 'wind';

function triggerFilteredNoise(
  c: AudioContext,
  delaySec: number,
  durSec: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  q = 1.0,
): void {
  try {
    const start = c.currentTime + delaySec;
    const sampleCount = Math.max(1, Math.floor(c.sampleRate * durSec));
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const decay = Math.pow(1 - i / sampleCount, 1.75);
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, start);
    filter.frequency.setValueAtTime(freqStart, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + durSec);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durSec);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start(start);
    noise.stop(start + durSec + 0.02);
  } catch {
    // Ignore noise synthesis fallback errors cleanly
  }
}

/** Play dramatic synthesized SFX matched to each card's full-screen cutscene category. */
export function playCutsceneSound(category: CutsceneSfxCategory): void {
  const c = getContext();
  if (!c) return;

  switch (category) {
    case 'thunder': {
      tone(c, 160, 620, 0.55, 'sawtooth', 0.085, 0.05);
      tone(c, 240, 880, 0.5, 'sine', 0.075, 0.1);
      tone(c, 1320, 1760, 0.24, 'triangle', 0.11, 0.65);
      tone(c, 1980, 1480, 0.22, 'sine', 0.075, 0.68);
      triggerFilteredNoise(c, 1.25, 0.42, 'bandpass', 2200, 110, 0.28, 1.1);
      triggerFilteredNoise(c, 1.45, 0.58, 'bandpass', 1450, 95, 0.22, 1.1);
      tone(c, 135, 36, 0.56, 'sawtooth', 0.2, 1.25);
      tone(c, 96, 32, 0.62, 'triangle', 0.16, 1.45);
      break;
    }
    case 'explosion': {
      tone(c, 240, 680, 0.45, 'sawtooth', 0.07, 0.04);
      triggerFilteredNoise(c, 0.52, 0.68, 'lowpass', 1500, 75, 0.34, 0.9);
      triggerFilteredNoise(c, 0.72, 0.55, 'bandpass', 920, 80, 0.24, 0.8);
      tone(c, 140, 28, 0.7, 'sawtooth', 0.24, 0.52);
      tone(c, 92, 24, 0.72, 'triangle', 0.18, 0.65);
      break;
    }
    case 'blade': {
      tone(c, 960, 1940, 0.14, 'triangle', 0.1, 0.06);
      triggerFilteredNoise(c, 0.35, 0.2, 'highpass', 1800, 650, 0.16, 1.2);
      tone(c, 1480, 420, 0.22, 'sawtooth', 0.13, 0.52);
      tone(c, 1860, 560, 0.18, 'triangle', 0.11, 0.64);
      triggerFilteredNoise(c, 0.64, 0.26, 'bandpass', 2600, 420, 0.18, 1.4);
      break;
    }
    case 'mystic': {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((hz, idx) => {
        tone(c, hz, hz * 1.02, 0.34, 'sine', 0.085, 0.06 + idx * 0.12);
      });
      tone(c, 392, 587.33, 0.45, 'triangle', 0.07, 0.48);
      break;
    }
    case 'barrier': {
      tone(c, 220, 215, 0.65, 'triangle', 0.18, 0.06);
      tone(c, 440, 432, 0.58, 'sine', 0.14, 0.08);
      tone(c, 659.25, 880, 0.28, 'triangle', 0.11, 0.48);
      triggerFilteredNoise(c, 0.52, 0.32, 'bandpass', 1100, 260, 0.16, 1.3);
      break;
    }
    case 'necro': {
      tone(c, 310, 145, 0.55, 'sawtooth', 0.09, 0.05);
      tone(c, 460, 220, 0.62, 'sine', 0.09, 0.22);
      triggerFilteredNoise(c, 0.38, 0.62, 'bandpass', 720, 180, 0.2, 2.1);
      tone(c, 587.33, 293.66, 0.48, 'triangle', 0.1, 0.62);
      break;
    }
    case 'roar': {
      triggerFilteredNoise(c, 0.18, 0.65, 'bandpass', 620, 190, 0.26, 1.6);
      tone(c, 190, 82, 0.58, 'sawtooth', 0.18, 0.18);
      tone(c, 260, 115, 0.52, 'sawtooth', 0.14, 0.32);
      break;
    }
    case 'wind': {
      triggerFilteredNoise(c, 0.04, 0.72, 'bandpass', 520, 1650, 0.15, 1.8);
      tone(c, 620, 980, 0.22, 'sine', 0.08, 0.24);
      tone(c, 880, 1240, 0.24, 'triangle', 0.075, 0.46);
      break;
    }
  }
}

/** Play a short chime when testing SFX in audio settings, regardless of mute toggle. */
export function playPreviewSfx(): void {
  const c = ensureContext();
  if (!c) return;
  tone(c, 587.33, 587.33, 0.1, 'triangle', 0.13, 0);
  tone(c, 880, 880, 0.16, 'triangle', 0.14, 0.08);
}

/** Synthesize wind-charge, blade shimmer, and double thunder crack for full-screen attack cutscene. */
export function playLightningStormSound(): void {
  playCutsceneSound('thunder');
}
