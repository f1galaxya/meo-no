export type TableThemeId =
  | 'lavender-teahouse'
  | 'casino-emerald'
  | 'crimson-velvet'
  | 'master-duel'
  | 'midnight-nebula'
  | 'tavern-wood'
  | 'volcano-cat';

export interface TableThemeOption {
  id: TableThemeId;
  name: string;
  swatch: string;
}

export const TABLE_THEMES: readonly TableThemeOption[] = [
  { id: 'lavender-teahouse', name: 'Trà Đình Oải Hương', swatch: '#9b7bbd' },
  { id: 'casino-emerald', name: 'Thảm Casino Xanh', swatch: '#14533f' },
  { id: 'crimson-velvet', name: 'Nhung Đỏ Hoàng Gia', swatch: '#6d1624' },
  { id: 'master-duel', name: 'Đấu Trường Cyber', swatch: '#163d66' },
  { id: 'midnight-nebula', name: 'Vũ Trụ Tím Đêm', swatch: '#3e1e68' },
  { id: 'tavern-wood', name: 'Bàn Gỗ Quán Rượu', swatch: '#593620' },
  { id: 'volcano-cat', name: 'Dung Nham Mèo Nổ', swatch: '#6e2310' },
] as const;

export const DEFAULT_TABLE_THEME: TableThemeId = 'lavender-teahouse';
const THEME_STORAGE_KEY = 'meo-no:table-theme';
const VALID_THEME_IDS = new Set<string>(TABLE_THEMES.map((t) => t.id));

export function loadTableTheme(): TableThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && VALID_THEME_IDS.has(saved)) {
      return saved as TableThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TABLE_THEME;
}

export function saveTableTheme(theme: TableThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export type ViewMode = '2d' | '3d';

const VIEW_MODE_STORAGE_KEY = 'meo-no:view-mode';

export function loadViewMode(): ViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === '2d' || saved === '3d') return saved;
  } catch {
    // ignore storage errors
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches
  ) {
    return '2d';
  }
  return '3d';
}

export function saveViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export type Quality3DSetting = 'auto' | 'high' | 'medium' | 'low';

export const QUALITY_3D_OPTIONS: readonly {
  id: Quality3DSetting;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'auto', label: 'Tự động', shortLabel: 'Tự động' },
  { id: 'high', label: 'Cao', shortLabel: 'Cao' },
  { id: 'medium', label: 'Trung bình', shortLabel: 'TB' },
  { id: 'low', label: 'Thấp', shortLabel: 'Thấp' },
] as const;

const QUALITY_3D_STORAGE_KEY = 'meo-no:quality-3d';

export function loadQuality3D(): Quality3DSetting {
  try {
    const saved = localStorage.getItem(QUALITY_3D_STORAGE_KEY);
    if (saved === 'auto' || saved === 'high' || saved === 'medium' || saved === 'low') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveQuality3D(mode: Quality3DSetting): void {
  try {
    localStorage.setItem(QUALITY_3D_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}
