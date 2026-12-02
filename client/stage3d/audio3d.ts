import { playCardSkillSound, playNopeSound, playSystemSfx } from '../sound.ts';
import type { ArenaSfxKind } from './skills.ts';

export class StageAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private musicEnabled = false;
  private tension = 0.15;
  private musicTimer: ReturnType<typeof setTimeout> | null = null;
  private beatStep = 0;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.muted) return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      if (!this.ctx) {
        this.ctx = new Ctor();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
        comp.ratio.setValueAtTime(5, this.ctx.currentTime);
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.95, this.ctx.currentTime);
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.masterGain = master;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getOutputNode(c: AudioContext): AudioNode {
    return this.masterGain ?? c.destination;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    delay = 0,
  ): void {
    const c = this.ensureContext();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.getOutputNode(c));
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  private noiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    peakGain: number,
    delay = 0,
  ): void {
    const c = this.ensureContext();
    if (!c) return;
    const sampleCount = Math.max(1, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.3);
    }
    const src = c.createBufferSource();
    src.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    const t0 = c.currentTime + delay;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);

    const gain = c.createGain();
    gain.gain.setValueAtTime(peakGain, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode(c));
    src.start(t0);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusicLoop();
    } else if (this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusicLoop();
    } else if (!this.muted) {
      this.ensureContext();
      this.startMusicLoop();
    }
  }

  setTension(level: number): void {
    this.tension = Math.max(0, Math.min(1, level));
  }

  private startMusicLoop(): void {
    if (this.disposed || this.musicTimer !== null || !this.musicEnabled || this.muted) {
      return;
    }
    const scheduleNext = () => {
      if (this.disposed || !this.musicEnabled || this.muted) {
        this.musicTimer = null;
        return;
      }
      const c = this.ensureContext();
      if (c && c.state === 'running') {
        // Wuxia pentatonic scale (D, E, G, A, B) + escalating War Drum
        const zitherScale = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33];
        const drumFreq = 82 + this.tension * 18;
        const pitchLift = 1 + this.tension * 0.12;
        const step = this.beatStep++;

        if (step % 2 === 0) {
          // Trống dồn (War Drum)
          this.tone(drumFreq, 42, 0.18, 'sine', 0.055 + this.tension * 0.03);
        }
        // Đàn tranh (Plucked Zither)
        const zFreq = zitherScale[(step * 3) % zitherScale.length] * pitchLift;
        this.tone(zFreq, zFreq * 1.008, 0.22, 'triangle', 0.032);

        if (this.tension > 0.55 && step % 4 === 3) {
          // Sáo trúc accent on high tension
          this.tone(587.33 * pitchLift, 659.25 * pitchLift, 0.24, 'sine', 0.022);
        }
      }

      const intervalMs = Math.round(500 - this.tension * 255);
      this.musicTimer = setTimeout(scheduleNext, intervalMs);
    };
    this.musicTimer = setTimeout(scheduleNext, 120);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  wake(): void {
    const c = this.ensureContext();
    if (c && this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  private canPlayExternalSfx(): boolean {
    return !this.disposed && !this.muted;
  }

  playCue(sfx: ArenaSfxKind | undefined, chain = 1): void {
    if (!sfx || sfx === 'none' || this.disposed || this.muted) return;
    switch (sfx) {
      case 'boom':
        this.playBoom();
        break;
      case 'put':
        this.playPut();
        break;
      case 'sizzle':
        this.playSizzle();
        break;
      case 'meow':
        this.playMeow(1 + (Math.random() - 0.5) * 0.14);
        break;
      case 'slap':
        this.playSlap();
        break;
      case 'clang':
        this.playClang();
        break;
      case 'powerup':
        this.playPowerup();
        break;
      case 'tick':
        this.playTick();
        break;
      case 'nope':
        this.playNope(chain);
        break;
      case 'zither':
        this.playZither();
        break;
      case 'flute':
        this.playFlute();
        break;
      case 'swordRing':
        this.playSwordRing();
        break;
      case 'gong':
        this.playGong();
        break;
      case 'warDrum':
        this.playWarDrum();
        break;
      case 'diceRoll':
        this.playDiceRoll();
        break;
      case 'coinFlip':
        this.playCoinFlip();
        break;
      case 'glassShatter':
        this.playGlassShatter();
        break;
      case 'iceFreeze':
        this.playIceFreeze();
        break;
      case 'trapSnap':
        this.playTrapSnap();
        break;
      case 'cardRiffle':
        this.playCardRiffle();
        break;
      case 'ritualChime':
        this.playRitualChime();
        break;
    }
  }

  /** Đàn tranh (Guzheng pentatonic glissando) */
  playZither(): void {
    this.wake();
    const pentatonic = [293.66, 329.63, 392.0, 440.0, 587.33];
    pentatonic.forEach((f, idx) => {
      this.tone(f, f * 1.015, 0.24, 'triangle', 0.11, idx * 0.045);
    });
  }

  /** Sáo trúc (Bamboo flute breathy phrase) */
  playFlute(): void {
    this.wake();
    this.tone(587.33, 659.25, 0.22, 'sine', 0.11, 0);
    this.tone(659.25, 587.33, 0.26, 'sine', 0.1, 0.18);
    this.noiseBurst(0.18, 'bandpass', 1800, 1400, 0.03, 0);
  }

  /** Kiếm ngân (Metallic Wuxia sword resonance) */
  playSwordRing(): void {
    if (!this.canPlayExternalSfx()) return;
    playCardSkillSound('attack', () => this.synthSwordRing(), 0.88);
  }

  private synthSwordRing(): void {
    this.wake();
    this.noiseBurst(0.08, 'highpass', 3600, 1800, 0.16, 0);
    this.tone(1318.5, 1290, 0.34, 'sine', 0.12, 0.01);
    this.tone(2637, 2580, 0.28, 'triangle', 0.07, 0.015);
  }

  /** Chiêng đồng (Deep bronze gong when eliminated / thunder) */
  playGong(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_eliminated', 0.88, () => this.synthGong());
  }

  private synthGong(): void {
    this.wake();
    this.tone(110, 96, 0.75, 'sawtooth', 0.18, 0);
    this.tone(164.8, 152, 0.68, 'triangle', 0.14, 0.01);
    this.noiseBurst(0.45, 'bandpass', 620, 180, 0.18, 0);
  }

  /** Trống dồn (Deep martial war drum) */
  playWarDrum(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_war_drum', 0.88, () => this.synthWarDrum());
  }

  private synthWarDrum(): void {
    this.wake();
    this.tone(105, 44, 0.22, 'sine', 0.22, 0);
    this.tone(115, 46, 0.24, 'triangle', 0.18, 0.14);
  }

  playBoom(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_explode', 0.95, () => this.synthBoom());
  }

  private synthBoom(): void {
    this.wake();
    this.noiseBurst(0.78, 'lowpass', 1200, 75, 0.42);
    this.tone(140, 28, 0.65, 'sawtooth', 0.28);
    this.tone(72, 24, 0.72, 'sine', 0.34, 0.02);
  }

  /** Wooden dice bounces settling on table */
  playDiceRoll(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_dice_roll', 0.88, () => this.synthDiceRoll());
  }

  private synthDiceRoll(): void {
    this.wake();
    const taps = [0, 0.11, 0.21, 0.3, 0.42];
    taps.forEach((d, idx) => {
      const f = 320 + idx * 55;
      this.tone(f, f * 0.62, 0.055, 'triangle', 0.14 * (1 - idx * 0.12), d);
      this.noiseBurst(0.04, 'bandpass', 1600, 900, 0.09, d);
    });
    this.tone(587.33, 880, 0.18, 'sine', 0.1, 0.56);
  }

  /** Spinning metallic coin flip + land */
  playCoinFlip(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_coin_flip', 0.88, () => this.synthCoinFlip());
  }

  private synthCoinFlip(): void {
    this.wake();
    this.tone(2420, 2560, 0.14, 'sine', 0.13, 0);
    this.tone(3640, 3810, 0.16, 'triangle', 0.08, 0.03);
    this.tone(2680, 2480, 0.14, 'sine', 0.1, 0.22);
    this.tone(1850, 980, 0.12, 'triangle', 0.14, 0.48);
    this.noiseBurst(0.06, 'highpass', 2200, 1200, 0.1, 0.48);
  }

  /** Crystalline shield impact + shattering shards */
  playGlassShatter(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_nope_t3', 0.88, () => this.synthGlassShatter());
  }

  private synthGlassShatter(): void {
    this.wake();
    this.noiseBurst(0.18, 'highpass', 4200, 1900, 0.26, 0);
    [1950, 2420, 3180, 3890, 4420].forEach((f, idx) => {
      this.tone(f, f * 0.78, 0.14, 'triangle', 0.09, 0.03 + idx * 0.035);
    });
  }

  /** Glacial crystal crack & cold chime */
  playIceFreeze(): void {
    if (!this.canPlayExternalSfx()) return;
    playCardSkillSound('freeze', () => this.synthIceFreeze(), 0.88);
  }

  private synthIceFreeze(): void {
    this.wake();
    this.noiseBurst(0.24, 'bandpass', 2800, 1600, 0.2, 0);
    [1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      this.tone(f, f * 1.01, 0.34, 'sine', 0.09, idx * 0.05);
    });
  }

  /** Heavy mechanical jaw / trap snap */
  playTrapSnap(): void {
    if (!this.canPlayExternalSfx()) return;
    playCardSkillSound('choiceTrap', () => this.synthTrapSnap(), 0.88);
  }

  private synthTrapSnap(): void {
    this.wake();
    this.noiseBurst(0.12, 'lowpass', 1400, 260, 0.32, 0.04);
    this.tone(220, 65, 0.16, 'sawtooth', 0.22, 0.04);
    this.tone(1180, 880, 0.18, 'triangle', 0.14, 0.05);
  }

  /** Rapid card riffle flutter */
  playCardRiffle(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_shuffle', 0.85, () => this.synthCardRiffle());
  }

  private synthCardRiffle(): void {
    this.wake();
    for (let i = 0; i < 8; i += 1) {
      this.noiseBurst(0.028, 'bandpass', 2400 - i * 80, 1100, 0.11, i * 0.042);
    }
  }

  /** Resonant mystical pentatonic ritual chime */
  playRitualChime(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_ritual_chime', 0.88, () => this.synthRitualChime());
  }

  private synthRitualChime(): void {
    this.wake();
    this.tone(146.83, 144, 0.65, 'sine', 0.16, 0);
    [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
      this.tone(f, f * 1.005, 0.48, 'triangle', 0.095, 0.06 + idx * 0.075);
    });
  }

  playPut(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_place_bomb', 0.85, () => this.synthPut());
  }

  private synthPut(): void {
    this.wake();
    this.tone(360, 72, 0.22, 'triangle', 0.22, 0);
    this.tone(240, 58, 0.18, 'sawtooth', 0.12, 0.05);
    this.noiseBurst(0.14, 'bandpass', 520, 180, 0.14, 0.04);
    this.tone(720, 960, 0.06, 'sine', 0.09, 0.22);
    this.tone(880, 1140, 0.06, 'sine', 0.09, 0.28);
  }

  playSizzle(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_bomb_alert', 0.82, () => this.synthSizzle());
  }

  private synthSizzle(): void {
    this.wake();
    this.noiseBurst(0.32, 'highpass', 3200, 1100, 0.18);
    this.tone(920, 420, 0.15, 'triangle', 0.06);
  }

  playMeow(pitchScale = 1): void {
    this.wake();
    const p = pitchScale;
    this.tone(420 * p, 640 * p, 0.12, 'triangle', 0.12, 0);
    this.tone(640 * p, 390 * p, 0.2, 'sine', 0.13, 0.11);
  }

  playSlap(): void {
    this.wake();
    this.noiseBurst(0.1, 'bandpass', 1600, 400, 0.26);
    this.tone(480, 140, 0.11, 'sawtooth', 0.15);
  }

  playClang(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_qte_parry', 0.88, () => this.synthClang());
  }

  private synthClang(): void {
    this.wake();
    this.tone(940, 890, 0.22, 'triangle', 0.14, 0);
    this.tone(1420, 1340, 0.24, 'sine', 0.12, 0);
  }

  playPowerup(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_qte_qi', 0.85, () => this.synthPowerup());
  }

  private synthPowerup(): void {
    this.wake();
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.16, 'triangle', 0.13, idx * 0.07);
    });
  }

  playTick(): void {
    if (!this.canPlayExternalSfx()) return;
    playSystemSfx('sys_tick_normal', 0.68, () => this.synthTick());
  }

  private synthTick(): void {
    this.wake();
    this.tone(980, 740, 0.045, 'square', 0.06);
  }

  playNope(chain: number): void {
    if (!this.canPlayExternalSfx()) return;
    playNopeSound(chain);
  }

  dispose(): void {
    this.disposed = true;
    this.stopMusicLoop();
    this.masterGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
