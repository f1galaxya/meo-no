import { CARD_NAMES } from '../shared/cards.ts';
import type { EnvironmentType } from '../shared/types.ts';
import { isEnvironmentType } from './environmentThemes.ts';

export interface BgmTrack {
  id: string;
  title: string;
  url: string;
}

export const LOBBY_TRACKS: readonly BgmTrack[] = [
  { id: 'lobby-1', title: 'Giang Hồ Tụ Nghĩa', url: '/music/lobby-1.mp3' },
  { id: 'lobby-2', title: 'Thanh Phong Trúc Lâm', url: '/music/lobby-2.mp3' },
  { id: 'lobby-3', title: 'Võ Đang Vấn Đạo', url: '/music/lobby-3.mp3' },
  { id: 'lobby-4', title: 'Tửu Quán Hoàng Hôn', url: '/music/lobby-4.mp3' },
  { id: 'lobby-5', title: 'Minh Nguyệt Giang Nam', url: '/music/lobby-5.mp3' },
];

export const BATTLE_TRACKS: readonly BgmTrack[] = [
  { id: 'battle-1', title: 'Kiếm Khí Tung Hoành', url: '/music/battle-1.mp3' },
  { id: 'battle-2', title: 'Thập Diện Mai Phục', url: '/music/battle-2.mp3' },
  { id: 'battle-3', title: 'Long Tranh Hổ Đấu', url: '/music/battle-3.mp3' },
  { id: 'battle-4', title: 'Ám Khí Vô Hình', url: '/music/battle-4.mp3' },
  { id: 'battle-5', title: 'Hoa Sơn Luận Kiếm', url: '/music/battle-5.mp3' },
];

export const JAZZ_LOBBY_TRACKS: readonly BgmTrack[] = [
  { id: 'jazz-lobby-1', title: 'Cozy Lobby', url: '/music/jazz-lobby-1.mp3' },
  { id: 'jazz-lobby-2', title: 'Playful Waiting Room', url: '/music/jazz-lobby-2.mp3' },
  { id: 'jazz-lobby-3', title: 'Rainy Balcony Tea', url: '/music/jazz-lobby-3.mp3' },
  { id: 'jazz-lobby-4', title: 'Sunset Cat Café', url: '/music/jazz-lobby-4.mp3' },
  { id: 'jazz-lobby-5', title: 'Neon Lounge Check-In', url: '/music/jazz-lobby-5.mp3' },
];

export const JAZZ_BATTLE_TRACKS: readonly BgmTrack[] = [
  { id: 'jazz-battle-1', title: 'Midnight Café Table', url: '/music/jazz-battle-1.mp3' },
  { id: 'jazz-battle-2', title: 'Velvet Shuffle', url: '/music/jazz-battle-2.mp3' },
  { id: 'jazz-battle-3', title: 'Tea House Rain', url: '/music/jazz-battle-3.mp3' },
  { id: 'jazz-battle-4', title: 'Lucky Cat Lounge', url: '/music/jazz-battle-4.mp3' },
  { id: 'jazz-battle-5', title: 'Lantern Smoke & Vinyl', url: '/music/jazz-battle-5.mp3' },
];

export const ENV_TRACKS: Record<EnvironmentType, BgmTrack> = {
  envTripleDraw: {
    id: 'envTripleDraw',
    title: CARD_NAMES.envTripleDraw,
    url: '/music/envTripleDraw.mp3',
  },
  envBottomDraw: {
    id: 'envBottomDraw',
    title: CARD_NAMES.envBottomDraw,
    url: '/music/envBottomDraw.mp3',
  },
  envOpenTop: {
    id: 'envOpenTop',
    title: CARD_NAMES.envOpenTop,
    url: '/music/envOpenTop.mp3',
  },
  envSilentValley: {
    id: 'envSilentValley',
    title: CARD_NAMES.envSilentValley,
    url: '/music/envSilentValley.mp3',
  },
  envFrozenSanctum: {
    id: 'envFrozenSanctum',
    title: CARD_NAMES.envFrozenSanctum,
    url: '/music/envFrozenSanctum.mp3',
  },
  envHandLimit: {
    id: 'envHandLimit',
    title: CARD_NAMES.envHandLimit,
    url: '/music/envHandLimit.mp3',
  },
  envShuffleOnDraw: {
    id: 'envShuffleOnDraw',
    title: CARD_NAMES.envShuffleOnDraw,
    url: '/music/envShuffleOnDraw.mp3',
  },
  envDiscardTax: {
    id: 'envDiscardTax',
    title: CARD_NAMES.envDiscardTax,
    url: '/music/envDiscardTax.mp3',
  },
  envEndlessDungeon: {
    id: 'envEndlessDungeon',
    title: CARD_NAMES.envEndlessDungeon,
    url: '/music/battle-2.mp3',
  },
};

const BGM_ENABLED_KEY = 'meo-no:bgmEnabled';
const BGM_VOLUME_KEY = 'meo-no:bgmVolume';
const BGM_STYLE_KEY = 'meo-no:bgmStyle';
const CROSSFADE_MS = 1000;

export type BgmStyle = 'wuxia' | 'jazz';
export type BgmMode = 'lobby' | 'battle' | EnvironmentType;

export interface BgmStatus {
  enabled: boolean;
  muted: boolean;
  volume: number;
  style: BgmStyle;
  mode: BgmMode;
  track: BgmTrack | null;
}

export function loadBgmEnabled(): boolean {
  try {
    return localStorage.getItem(BGM_ENABLED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveBgmEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(BGM_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function loadBgmVolume(): number {
  try {
    const raw = Number(localStorage.getItem(BGM_VOLUME_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // ignore
  }
  return 0.36;
}

export function saveBgmVolume(volume: number): void {
  try {
    localStorage.setItem(BGM_VOLUME_KEY, String(Math.max(0, Math.min(1, volume))));
  } catch {
    // ignore
  }
}

export function loadBgmStyle(): BgmStyle {
  try {
    return localStorage.getItem(BGM_STYLE_KEY) === 'jazz' ? 'jazz' : 'wuxia';
  } catch {
    return 'wuxia';
  }
}

export function saveBgmStyle(style: BgmStyle): void {
  try {
    localStorage.setItem(BGM_STYLE_KEY, style);
  } catch {
    // ignore
  }
}

function pickNextFromPlaylist(
  list: readonly BgmTrack[],
  lastTrackId: string | null,
): BgmTrack {
  const pool = list.length > 1 && lastTrackId
    ? list.filter((t) => t.id !== lastTrackId)
    : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

export class BgmPlayer {
  private currentAudio: HTMLAudioElement | null = null;
  private fadingAudio: HTMLAudioElement | null = null;
  private previewAudio: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private duckScale = 1;

  private mode: BgmMode = 'lobby';
  private style: BgmStyle = loadBgmStyle();
  private enabled = loadBgmEnabled();
  private muted = false;
  private volume = loadBgmVolume();
  private currentTrack: BgmTrack | null = null;
  private lastLobbyId: string | null = null;
  private lastBattleId: string | null = null;
  private waitingGesture = false;
  private onChange: ((status: BgmStatus) => void) | null = null;

  private duckHandler = (e: Event) => {
    const detail = (e as CustomEvent<{ durationMs?: number; factor?: number }>).detail;
    this.duck(detail?.durationMs ?? 1100, detail?.factor ?? 0.36);
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('meo-no:sfx-duck', this.duckHandler);
    }
  }

  duck(durationMs = 1100, factor = 0.36): void {
    this.duckScale = Math.max(0.15, Math.min(1, factor));
    if (this.currentAudio && !this.fadeTimer) {
      this.currentAudio.volume = Math.max(0, Math.min(1, this.volume * this.duckScale));
    }
    if (this.duckTimer !== null) clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      this.duckTimer = null;
      this.duckScale = 1;
      if (this.currentAudio && !this.fadeTimer && this.enabled && !this.muted) {
        this.currentAudio.volume = Math.max(0, Math.min(1, this.volume));
      }
    }, Math.max(250, durationMs));
  }

  private unlockHandler = () => {
    if (!this.waitingGesture) return;
    this.waitingGesture = false;
    window.removeEventListener('pointerdown', this.unlockHandler);
    window.removeEventListener('keydown', this.unlockHandler);
    this.resumeCurrent();
  };

  setListener(cb: ((status: BgmStatus) => void) | null): void {
    this.onChange = cb;
    cb?.(this.getStatus());
  }

  getStatus(): BgmStatus {
    return {
      enabled: this.enabled,
      muted: this.muted,
      volume: this.volume,
      style: this.style,
      mode: this.mode,
      track: this.currentTrack,
    };
  }

  private emit(): void {
    this.onChange?.(this.getStatus());
  }

  syncContext(params: {
    inGame: boolean;
    activeEnvironmentType?: string | null;
    muted: boolean;
    enabled?: boolean;
    volume?: number;
    style?: BgmStyle;
  }): void {
    const nextMuted = params.muted;
    const nextEnabled = params.enabled ?? this.enabled;
    const nextVolume = params.volume ?? this.volume;
    const nextStyle = params.style ?? this.style;

    let nextMode: BgmMode = 'lobby';
    if (params.inGame) {
      nextMode =
        nextStyle === 'wuxia' && isEnvironmentType(params.activeEnvironmentType)
          ? params.activeEnvironmentType
          : 'battle';
    }

    const modeChanged = nextMode !== this.mode;
    const styleChanged = nextStyle !== this.style;
    const muteOrEnableChanged = nextMuted !== this.muted || nextEnabled !== this.enabled;
    const volChanged = Math.abs(nextVolume - this.volume) > 0.005;

    this.mode = nextMode;
    this.style = nextStyle;
    this.muted = nextMuted;
    this.enabled = nextEnabled;
    this.volume = Math.max(0, Math.min(1, nextVolume));

    if (!this.enabled || this.muted) {
      this.pauseAll();
      if (modeChanged || styleChanged) {
        this.currentTrack = this.selectTrackForMode(nextMode);
      }
      this.emit();
      return;
    }

    if (modeChanged || styleChanged || !this.currentTrack) {
      this.switchToTrack(this.selectTrackForMode(nextMode));
      return;
    }

    if (muteOrEnableChanged) {
      this.resumeCurrent();
    } else if (volChanged && this.currentAudio) {
      this.currentAudio.volume = this.volume;
    }
    this.emit();
  }

  nextTrack(): void {
    if (!this.enabled || this.muted) return;
    if (this.style !== 'jazz' && this.mode !== 'lobby' && this.mode !== 'battle') return;
    this.switchToTrack(this.selectTrackForMode(this.mode));
  }

  /** Play a brief 3-second preview clip of the active style without altering mute/enabled settings. */
  previewTrack(durationMs = 3000): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stopPreview();
    const track = this.currentTrack ?? this.selectTrackForMode(this.mode);
    const wasPlayingCurrent = Boolean(
      this.currentAudio && !this.currentAudio.paused && this.enabled && !this.muted,
    );
    if (wasPlayingCurrent && this.currentAudio) {
      this.currentAudio.pause();
    }
    const audio = new Audio(track.url);
    audio.volume = Math.max(0.28, this.volume);
    this.previewAudio = audio;
    void audio.play().catch(() => {});
    this.previewTimer = setTimeout(() => {
      this.stopPreview();
      if (wasPlayingCurrent) {
        this.resumeCurrent();
      }
    }, durationMs);
  }

  private stopPreview(): void {
    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio.src = '';
      this.previewAudio = null;
    }
  }

  dispose(): void {
    this.stopPreview();
    this.clearFade();
    if (this.duckTimer !== null) {
      clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('meo-no:sfx-duck', this.duckHandler);
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }
  }

  private selectTrackForMode(mode: BgmMode): BgmTrack {
    if (mode === 'lobby') {
      const list = this.style === 'jazz' ? JAZZ_LOBBY_TRACKS : LOBBY_TRACKS;
      const pick = pickNextFromPlaylist(list, this.lastLobbyId);
      this.lastLobbyId = pick.id;
      return pick;
    }
    if (this.style === 'jazz' || mode === 'battle') {
      const list = this.style === 'jazz' ? JAZZ_BATTLE_TRACKS : BATTLE_TRACKS;
      const pick = pickNextFromPlaylist(list, this.lastBattleId);
      this.lastBattleId = pick.id;
      return pick;
    }
    return ENV_TRACKS[mode];
  }

  private switchToTrack(track: BgmTrack): void {
    if (this.currentTrack?.id === track.id && this.currentAudio && !this.currentAudio.paused) {
      return;
    }

    this.clearFade();
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }

    const outgoing = this.currentAudio;
    this.fadingAudio = outgoing;

    const shouldLoopPlaylist =
      this.style === 'jazz' || this.mode === 'lobby' || this.mode === 'battle';
    const incoming = new Audio(track.url);
    incoming.preload = 'auto';
    incoming.loop = !shouldLoopPlaylist;
    incoming.volume = outgoing ? 0 : this.volume;

    incoming.addEventListener('ended', () => {
      if (this.currentAudio !== incoming) return;
      if (this.style === 'jazz' || this.mode === 'lobby' || this.mode === 'battle') {
        this.switchToTrack(this.selectTrackForMode(this.mode));
      }
    });

    this.currentAudio = incoming;
    this.currentTrack = track;
    this.emit();

    const playPromise = incoming.play();
    if (playPromise) {
      playPromise.catch(() => {
        this.armGestureUnlock();
      });
    }

    if (outgoing && !outgoing.paused) {
      const startOutVol = outgoing.volume;
      const steps = 20;
      let step = 0;
      this.fadeTimer = setInterval(() => {
        step += 1;
        const p = Math.min(1, step / steps);
        if (this.fadingAudio === outgoing) {
          outgoing.volume = Math.max(0, startOutVol * (1 - p));
        }
        if (this.currentAudio === incoming) {
          incoming.volume = Math.min(1, this.volume * p);
        }
        if (p >= 1) {
          this.clearFade();
          outgoing.pause();
          outgoing.src = '';
          if (this.fadingAudio === outgoing) this.fadingAudio = null;
        }
      }, Math.round(CROSSFADE_MS / steps));
    }
  }

  private resumeCurrent(): void {
    if (!this.enabled || this.muted) return;
    if (!this.currentTrack) {
      this.switchToTrack(this.selectTrackForMode(this.mode));
      return;
    }
    if (!this.currentAudio || this.currentAudio.src === '') {
      this.switchToTrack(this.currentTrack);
      return;
    }
    this.currentAudio.volume = this.volume;
    const p = this.currentAudio.play();
    if (p) {
      p.catch(() => {
        this.armGestureUnlock();
      });
    }
  }

  private pauseAll(): void {
    this.clearFade();
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }
    if (this.currentAudio && !this.currentAudio.paused) {
      this.currentAudio.pause();
    }
  }

  private clearFade(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private armGestureUnlock(): void {
    if (this.waitingGesture || typeof window === 'undefined') return;
    this.waitingGesture = true;
    window.addEventListener('pointerdown', this.unlockHandler, { once: true });
    window.addEventListener('keydown', this.unlockHandler, { once: true });
  }
}
