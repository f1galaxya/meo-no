export type DesktopUpdateState =
  | 'idle'
  | 'dev'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateStatus {
  state: DesktopUpdateState;
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  message?: string;
}

export interface DesktopBridge {
  isDesktop: true;
  version: string;
  localServerUrl: string;
  lanUrls: string[];
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  getUpdateStatus: () => Promise<DesktopUpdateStatus>;
  checkForUpdates: () => Promise<DesktopUpdateStatus>;
  downloadUpdate: () => Promise<DesktopUpdateStatus>;
  installUpdate: () => Promise<boolean>;
  onUpdateStatus: (callback: (status: DesktopUpdateStatus) => void) => () => void;
}

export interface PcDownloadInfo {
  available: boolean;
  filename: string | null;
  sizeBytes: number | null;
  version: string;
  downloadUrl: string | null;
}

declare global {
  interface Window {
    meoNoDesktop?: DesktopBridge;
  }
}

const PLATFORM_CHOICE_KEY = 'meo-no:platform-choice';
const DESKTOP_SERVER_URL_KEY = 'meo-no:desktop-server-url';

export function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.meoNoDesktop;
  return bridge?.isDesktop ? bridge : null;
}

export function isDesktopApp(): boolean {
  return getDesktopBridge() !== null;
}

export function loadPlatformChoice(): 'web' | null {
  try {
    return localStorage.getItem(PLATFORM_CHOICE_KEY) === 'web' ? 'web' : null;
  } catch {
    return null;
  }
}

export function savePlatformChoice(choice: 'web'): void {
  try {
    localStorage.setItem(PLATFORM_CHOICE_KEY, choice);
  } catch {
    // ignore storage errors
  }
}

export function loadDesktopServerUrl(): string {
  try {
    const raw = localStorage.getItem(DESKTOP_SERVER_URL_KEY);
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function saveDesktopServerUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(DESKTOP_SERVER_URL_KEY);
    } else {
      localStorage.setItem(DESKTOP_SERVER_URL_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function isValidServerUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatBytesCompact(bytes: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '';
  }
  const mb = bytes / (1024 * 1024);
  return `~${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}
