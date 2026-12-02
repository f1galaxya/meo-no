import type { CardType } from '../shared/types.ts';

const MUTE_KEY = 'meo-no:muted';
const DEDUP_WINDOW_MS = 120;
const LATE_LOAD_CUTOFF_MS = 450;

export type SystemSfxId =
  | 'sys_draw_card'
  | 'sys_draw_bottom'
  | 'sys_play_card'
  | 'sys_card_select'
  | 'sys_card_flip'
  | 'sys_shuffle'
  | 'sys_deal_cards'
  | 'sys_discard'
  | 'sys_place_bomb'
  | 'sys_cat_combo'
  | 'sys_nope_t1'
  | 'sys_nope_t2'
  | 'sys_nope_t3'
  | 'sys_nope_blocked'
  | 'sys_tick_normal'
  | 'sys_tick_urgent'
  | 'sys_turn_self'
  | 'sys_reverse_dir'
  | 'sys_steal'
  | 'sys_bomb_alert'
  | 'sys_explode'
  | 'sys_defuse_ok'
  | 'sys_revive'
  | 'sys_eliminated'
  | 'sys_victory'
  | 'sys_defeat'
  | 'sys_dice_roll'
  | 'sys_coin_flip'
  | 'sys_rps_clash'
  | 'sys_ritual_chime'
  | 'sys_qte_parry'
  | 'sys_qte_qi'
  | 'sys_war_drum'
  | 'sys_emote'
  | 'sys_chat'
  | 'sys_ui_click';

const CORE_PRELOAD_IDS: readonly SystemSfxId[] = [
  'sys_draw_card',
  'sys_draw_bottom',
  'sys_play_card',
  'sys_card_select',
  'sys_card_flip',
  'sys_shuffle',
  'sys_deal_cards',
  'sys_discard',
  'sys_place_bomb',
  'sys_cat_combo',
  'sys_nope_t1',
  'sys_nope_t2',
  'sys_nope_t3',
  'sys_nope_blocked',
  'sys_tick_normal',
  'sys_tick_urgent',
  'sys_turn_self',
  'sys_steal',
  'sys_bomb_alert',
  'sys_explode',
  'sys_defuse_ok',
  'sys_eliminated',
  'sys_victory',
  'sys_defeat',
];

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let corePreloaded = false;

const bufferCache = new Map<string, AudioBuffer | null>();
const inFlight = new Map<string, Promise<AudioBuffer | null>>();
const lastPlayedAt = new Map<string, number>();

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
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.78, ctx.currentTime);
      master.connect(comp);
      comp.connect(ctx.destination);
      sfxBus = master;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

function getOutputNode(c: AudioContext): AudioNode {
  return sfxBus ?? c.destination;
}

function getContext(): AudioContext | null {
  if (isMuted()) return null;
  return ensureContext();
}

function loadSfxBuffer(id: string, context: AudioContext): Promise<AudioBuffer | null> {
  if (bufferCache.has(id)) {
    return Promise.resolve(bufferCache.get(id) ?? null);
  }
  const existing = inFlight.get(id);
  if (existing) return existing;

  const task = fetch(`/sfx/${id}.mp3`)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((arr) => context.decodeAudioData(arr))
    .then((buf) => {
      bufferCache.set(id, buf);
      inFlight.delete(id);
      return buf;
    })
    .catch(() => {
      bufferCache.set(id, null);
      inFlight.delete(id);
      return null;
    });

  inFlight.set(id, task);
  return task;
}

function playDecodedBuffer(
  context: AudioContext,
  buffer: AudioBuffer,
  volume: number,
  playbackRate = 1,
): void {
  const src = context.createBufferSource();
  src.buffer = buffer;
  if (playbackRate !== 1) {
    src.playbackRate.setValueAtTime(playbackRate, context.currentTime);
  }
  const gain = context.createGain();
  gain.gain.setValueAtTime(Math.max(0, Math.min(1.5, volume)), context.currentTime);
  src.connect(gain);
  gain.connect(getOutputNode(context));
  src.start();
}

function playSample(
  id: string,
  options: {
    volume?: number;
    fallback?: () => void;
    ignoreMute?: boolean;
    playbackRate?: number;
  } = {},
): void {
  const { volume = 0.85, fallback, ignoreMute = false, playbackRate = 1 } = options;
  const c = ignoreMute ? ensureContext() : getContext();
  if (!c) return;

  if (!corePreloaded) {
    corePreloaded = true;
    void preloadSfxIds(CORE_PRELOAD_IDS);
  }

  const now = performance.now();
  const prev = lastPlayedAt.get(id) ?? 0;
  if (now - prev < DEDUP_WINDOW_MS) return;
  lastPlayedAt.set(id, now);

  if (bufferCache.has(id)) {
    const cached = bufferCache.get(id);
    if (cached) {
      playDecodedBuffer(c, cached, volume, playbackRate);
    } else {
      fallback?.();
    }
    return;
  }

  const requestedAt = now;
  void loadSfxBuffer(id, c).then((buf) => {
    if (!buf) {
      if (ignoreMute || !isMuted()) fallback?.();
      return;
    }
    if (performance.now() - requestedAt > LATE_LOAD_CUTOFF_MS) return;
    if (!ignoreMute && isMuted()) return;
    playDecodedBuffer(c, buf, volume, playbackRate);
  });
}

async function preloadSfxIds(ids: readonly string[]): Promise<void> {
  const c = ensureContext();
  if (!c) return;
  const pending = ids.filter((id) => !bufferCache.has(id) && !inFlight.has(id));
  const batchSize = 4;
  for (let i = 0; i < pending.length; i += batchSize) {
    await Promise.all(pending.slice(i, i + batchSize).map((id) => loadSfxBuffer(id, c)));
  }
}

export function preloadCoreSfx(): void {
  if (corePreloaded) return;
  corePreloaded = true;
  void preloadSfxIds(CORE_PRELOAD_IDS);
}

export function preloadHandCardSfx(cardTypes: readonly CardType[]): void {
  if (cardTypes.length === 0) return;
  const uniqueIds = Array.from(new Set(cardTypes)).map((t) => `card_${t}`);
  void preloadSfxIds(uniqueIds);
}

export function playSystemSfx(
  id: SystemSfxId,
  volume = 0.85,
  fallback?: () => void,
  ignoreMute = false,
  playbackRate = 1,
): void {
  playSample(id, { volume, fallback, ignoreMute, playbackRate });
}

export function playCardSkillSound(
  cardType: CardType,
  fallback?: () => void,
  volume = 0.9,
): void {
  playSample(`card_${cardType}`, { volume, fallback });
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
  gain.connect(getOutputNode(context));
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function synthCard(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 520, 260, 0.08, 'triangle', 0.14);
}

export function playCardSound(): void {
  const rate = 0.97 + Math.random() * 0.06;
  playSystemSfx('sys_play_card', 0.8, synthCard, false, rate);
}

function synthDraw(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 340, 620, 0.11, 'sine', 0.12);
}

export function playDrawSound(fromBottom = false): void {
  playSystemSfx(fromBottom ? 'sys_draw_bottom' : 'sys_draw_card', 0.82, synthDraw);
}

function synthNope(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 420, 310, 0.09, 'sawtooth', 0.12, 0);
  tone(c, 280, 190, 0.14, 'sawtooth', 0.14, 0.09);
}

export function playNopeSound(chain = 1): void {
  const id: SystemSfxId =
    chain >= 3 ? 'sys_nope_t3' : chain === 2 ? 'sys_nope_t2' : 'sys_nope_t1';
  playSystemSfx(id, 0.9, synthNope);
}

function synthTick(urgent = false): void {
  const c = getContext();
  if (!c) return;
  if (!urgent) {
    tone(c, 880, 820, 0.055, 'square', 0.09);
    return;
  }
  tone(c, 1046.5, 932, 0.085, 'sawtooth', 0.26, 0);
  tone(c, 1396.9, 1174.7, 0.095, 'triangle', 0.24, 0.075);
}

export function playTickSound(urgent = false): void {
  playSystemSfx(urgent ? 'sys_tick_urgent' : 'sys_tick_normal', urgent ? 0.82 : 0.65, () =>
    synthTick(urgent),
  );
}

function synthDefuse(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 523.25, 523.25, 0.11, 'triangle', 0.14, 0);
  tone(c, 659.25, 659.25, 0.11, 'triangle', 0.14, 0.09);
  tone(c, 783.99, 783.99, 0.18, 'triangle', 0.16, 0.18);
}

export function playDefuseSound(): void {
  playSystemSfx('sys_defuse_ok', 0.9, synthDefuse);
}

function synthExplode(): void {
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
    gain.connect(getOutputNode(c));
    noise.start();
  } catch {
    // fallback already skipped safely
  }
  tone(c, 150, 38, 0.45, 'sawtooth', 0.22);
}

export function playExplodeSound(): void {
  playSystemSfx('sys_explode', 0.95, synthExplode);
}

function synthWin(): void {
  const c = getContext();
  if (!c) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    tone(c, n, n, idx === notes.length - 1 ? 0.3 : 0.12, 'triangle', 0.15, idx * 0.09);
  });
}

export function playWinSound(won = true): void {
  playSystemSfx(won ? 'sys_victory' : 'sys_defeat', 0.9, synthWin);
}

function synthEmote(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 480, 760, 0.075, 'sine', 0.09);
}

export function playEmoteSound(): void {
  playSystemSfx('sys_emote', 0.72, synthEmote);
}

function synthSteal(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 360, 820, 0.09, 'triangle', 0.13, 0);
  tone(c, 740, 520, 0.11, 'sine', 0.11, 0.08);
}

export function playStealSound(): void {
  playSystemSfx('sys_steal', 0.85, synthSteal);
}

function synthAttack(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 680, 290, 0.09, 'sawtooth', 0.12, 0);
  tone(c, 820, 340, 0.12, 'sawtooth', 0.13, 0.075);
}

export function playAttackSound(): void {
  playCardSkillSound('attack', synthAttack, 0.88);
}

function synthMagic(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 440, 660, 0.12, 'sine', 0.1, 0);
  tone(c, 587.33, 880, 0.16, 'triangle', 0.1, 0.07);
}

export function playMagicSound(): void {
  playSystemSfx('sys_ritual_chime', 0.82, synthMagic);
}

function synthShuffle(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 280, 360, 0.045, 'triangle', 0.09, 0);
  tone(c, 330, 420, 0.045, 'triangle', 0.09, 0.055);
  tone(c, 380, 480, 0.06, 'triangle', 0.09, 0.11);
}

export function playShuffleSound(): void {
  playSystemSfx('sys_shuffle', 0.85, synthShuffle);
}

function synthDice(): void {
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

export function playDiceSound(): void {
  playSystemSfx('sys_dice_roll', 0.88, synthDice);
}

function synthCoin(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 1380, 1980, 0.08, 'sine', 0.11, 0);
  tone(c, 1980, 2640, 0.18, 'sine', 0.1, 0.07);
}

export function playCoinSound(): void {
  playSystemSfx('sys_coin_flip', 0.88, synthCoin);
}

function synthRitual(): void {
  const c = getContext();
  if (!c) return;
  tone(c, 180, 140, 0.45, 'sawtooth', 0.08, 0);
  tone(c, 270, 540, 0.36, 'sine', 0.1, 0.08);
  tone(c, 540, 810, 0.32, 'triangle', 0.09, 0.22);
}

export function playRitualSound(): void {
  playSystemSfx('sys_ritual_chime', 0.88, synthRitual);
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
    gain.connect(getOutputNode(c));
    noise.start(start);
    noise.stop(start + durSec + 0.02);
  } catch {
    // Ignore noise synthesis fallback errors cleanly
  }
}

function synthCutscene(category: CutsceneSfxCategory): void {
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

const CUTSCENE_SAMPLE_MAP: Record<CutsceneSfxCategory, string> = {
  thunder: 'card_catomicBomb',
  explosion: 'sys_explode',
  blade: 'card_attack',
  mystic: 'sys_ritual_chime',
  barrier: 'sys_nope_t1',
  necro: 'card_zombieKitten',
  roar: 'sys_war_drum',
  wind: 'card_skip',
};

/** Play dramatic SFX matched to each card's full-screen cutscene category. */
export function playCutsceneSound(category: CutsceneSfxCategory): void {
  playSample(CUTSCENE_SAMPLE_MAP[category], {
    volume: 0.9,
    fallback: () => synthCutscene(category),
  });
}

function synthPreview(): void {
  const c = ensureContext();
  if (!c) return;
  tone(c, 587.33, 587.33, 0.1, 'triangle', 0.13, 0);
  tone(c, 880, 880, 0.16, 'triangle', 0.14, 0.08);
}

/** Play a short chime when testing SFX in audio settings, regardless of mute toggle. */
export function playPreviewSfx(): void {
  playSystemSfx('sys_turn_self', 0.82, synthPreview, true);
}

/** Synthesize wind-charge, blade shimmer, and double thunder crack for full-screen attack cutscene. */
export function playLightningStormSound(): void {
  playCutsceneSound('thunder');
}
