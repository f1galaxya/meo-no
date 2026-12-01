import { useState } from 'react';
import type { PublicRoomSummary, RoomSettings, RoomView } from '../shared/protocol.ts';
import { Avatar, AvatarPicker } from './Avatar.tsx';
import type { BgmStatus, BgmStyle } from './bgm.ts';
import { useCardNameStyle } from './cardNaming.ts';
import { ChatPanel } from './ChatPanel.tsx';
import {
  loadQuality3D,
  QUALITY_3D_OPTIONS,
  saveQuality3D,
  TABLE_THEMES,
  type Quality3DSetting,
  type TableThemeId,
  type ViewMode,
} from './themes.ts';

interface LobbyProps {
  room: RoomView | null;
  publicRooms: PublicRoomSummary[];
  connected: boolean;
  name: string;
  avatar: string;
  tableTheme: TableThemeId;
  viewMode: ViewMode;
  muted?: boolean;
  bgmStatus?: BgmStatus;
  initialCode: string;
  onNameChange: (name: string) => void;
  onAvatarChange: (avatar: string) => void;
  onTableThemeChange: (theme: TableThemeId) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onToggleMute?: () => void;
  onToggleBgm?: () => void;
  onBgmVolumeChange?: (volume: number) => void;
  onBgmStyleChange?: (style: BgmStyle) => void;
  onNextBgmTrack?: () => void;
  onPreviewBgm?: () => void;
  onPreviewSfx?: () => void;
  onUpdateAvatar: (avatar: string) => void;
  onUpdateSettings: (
    settings: RoomSettings,
    extra?: { maxPlayers?: number; password?: string | null },
  ) => void;
  onSendChat: (text: string) => void;
  onRefreshRooms?: () => void;
  onCreate: (opts?: { maxPlayers?: number; password?: string }) => void;
  onQuickPractice?: (fullExpansion?: boolean) => void;
  onJoin: (code: string, password?: string) => void;
  onAddBot?: (botName?: string) => void;
  onStart: () => void;
  onLeave: () => void;
  onKick?: (playerId: string) => void;
}

function TableThemeSelector({
  value,
  onChange,
}: {
  value: TableThemeId;
  onChange: (theme: TableThemeId) => void;
}) {
  const scenicThemes = TABLE_THEMES.filter((t) => t.category === 'scenic3d');
  const classicThemes = TABLE_THEMES.filter((t) => t.category === 'classic');
  return (
    <div className="theme-picker-box">
      <div className="field-label" style={{ marginBottom: 6 }}>
        🎨 Nền bàn chơi
      </div>
      <div className="theme-group-label">✨ Thế giới 3D</div>
      <div className="theme-swatch-row">
        {scenicThemes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={`theme-swatch-btn ${value === theme.id ? 'selected' : ''}`}
            onClick={() => onChange(theme.id)}
          >
            <span className="theme-dot" style={{ background: theme.swatch }} />
            <span>{theme.name}</span>
          </button>
        ))}
      </div>
      <div className="theme-group-label" style={{ marginTop: 8 }}>🎴 Bàn cổ điển</div>
      <div className="theme-swatch-row">
        {classicThemes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={`theme-swatch-btn ${value === theme.id ? 'selected' : ''}`}
            onClick={() => onChange(theme.id)}
          >
            <span className="theme-dot" style={{ background: theme.swatch }} />
            <span>{theme.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ViewModeSelector({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <div className="theme-picker-box">
      <div className="field-label" style={{ marginBottom: 6 }}>
        ⚔️ Giao diện bàn đấu
      </div>
      <div className="view-mode-switch" role="group" aria-label="Giao diện bàn đấu">
        <button
          type="button"
          className={`view-mode-btn ${value === '2d' ? 'active' : ''}`}
          onClick={() => onChange('2d')}
        >
          🗺️ Bàn 2D Cổ điển
        </button>
        <button
          type="button"
          className={`view-mode-btn ${value === '3d' ? 'active' : ''}`}
          onClick={() => onChange('3d')}
        >
          ⚔️ Võ Đài 3D
        </button>
      </div>
    </div>
  );
}

function CustomizationDrawer({
  avatar,
  playerName,
  tableTheme,
  viewMode,
  muted,
  bgmStatus,
  onAvatarSelect,
  onTableThemeChange,
  onViewModeChange,
  onToggleMute,
  onToggleBgm,
  onBgmVolumeChange,
  onBgmStyleChange,
  onNextBgmTrack,
  onPreviewBgm,
  onPreviewSfx,
}: {
  avatar: string;
  playerName: string;
  tableTheme: TableThemeId;
  viewMode: ViewMode;
  muted?: boolean;
  bgmStatus?: BgmStatus;
  onAvatarSelect: (nextAvatar: string) => void;
  onTableThemeChange: (theme: TableThemeId) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onToggleMute?: () => void;
  onToggleBgm?: () => void;
  onBgmVolumeChange?: (volume: number) => void;
  onBgmStyleChange?: (style: BgmStyle) => void;
  onNextBgmTrack?: () => void;
  onPreviewBgm?: () => void;
  onPreviewSfx?: () => void;
}) {
  const [nameStyle, setNameStyle] = useCardNameStyle();
  const [quality3d, setQuality3d] = useState<Quality3DSetting>(() => loadQuality3D());
  const activeTheme =
    TABLE_THEMES.find((t) => t.id === tableTheme) ?? TABLE_THEMES[0];
  const isAudioMutedOrZero = Boolean(muted) || (bgmStatus ? bgmStatus.volume <= 0 : false);

  return (
    <details className="lobby-customize">
      <summary className="lobby-customize-summary">
        <span className="row-wrap">
          <Avatar avatar={avatar} name={playerName || 'Nhân vật'} size="sm" />
          <strong>⚙️ Cài đặt giao diện, tên lá bài &amp; âm thanh</strong>
        </span>
        <span className="lobby-customize-chips">
          <span className="lobby-summary-chip">
            <span className="theme-dot" style={{ background: activeTheme.swatch }} />
            {activeTheme.name}
          </span>
          <span className="lobby-summary-chip">
            {viewMode === '3d' ? '⚔️ Võ Đài 3D' : '🗺️ Bàn 2D'}
          </span>
          <span className="lobby-summary-chip">
            {nameStyle === 'classic' ? '🏷️ Tên: Cổ điển' : '🏷️ Tên: Võ Lâm'}
          </span>
          {bgmStatus && (
            <span className="lobby-summary-chip">
              {bgmStatus.style === 'jazz' ? '🎷 Jazz' : '🏯 Võ Lâm'} ·{' '}
              {isAudioMutedOrZero ? '🔇 Đang tắt tiếng' : `🔊 ${Math.round(bgmStatus.volume * 100)}%`}
            </span>
          )}
        </span>
      </summary>
      <div className="lobby-customize-body">
        <AvatarPicker value={avatar} onChange={onAvatarSelect} />
        <TableThemeSelector value={tableTheme} onChange={onTableThemeChange} />
        <ViewModeSelector value={viewMode} onChange={onViewModeChange} />

        <div className="theme-picker-box">
          <div className="field-label" style={{ marginBottom: 6 }}>
            ✨ Chất lượng đồ họa 3D
          </div>
          <div className="view-mode-switch" role="group" aria-label="Chất lượng đồ họa 3D">
            {QUALITY_3D_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`view-mode-btn ${quality3d === opt.id ? 'active' : ''}`}
                aria-pressed={quality3d === opt.id}
                onClick={() => {
                  setQuality3d(opt.id);
                  saveQuality3D(opt.id);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="theme-picker-box">
          <div className="field-label" style={{ marginBottom: 4 }}>
            🏷️ Tên lá bài
          </div>
          <div style={{ color: 'var(--muted)', fontSize: '0.78rem', marginBottom: 6 }}>
            Chỉ đổi cách gọi tên lá bài, không đổi bộ bài của phòng.
          </div>
          <div className="view-mode-switch" role="group" aria-label="Tên lá bài">
            <button
              type="button"
              className={`view-mode-btn ${nameStyle === 'wuxia' ? 'active' : ''}`}
              onClick={() => setNameStyle('wuxia')}
            >
              🏯 Tên Võ Lâm
            </button>
            <button
              type="button"
              className={`view-mode-btn ${nameStyle === 'classic' ? 'active' : ''}`}
              onClick={() => setNameStyle('classic')}
            >
              🐱 Tên Cổ điển
            </button>
          </div>
        </div>

        {bgmStatus && (
          <div className="theme-picker-box lobby-audio-box">
            <div className="field-label" style={{ marginBottom: 6 }}>
              🎵 Âm thanh &amp; Nhạc nền
            </div>
            {onBgmStyleChange && (
              <div className="view-mode-switch" role="group" aria-label="Thể loại nhạc nền" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  className={`view-mode-btn ${bgmStatus.style === 'wuxia' ? 'active' : ''}`}
                  onClick={() => onBgmStyleChange('wuxia')}
                >
                  🏯 Nhạc Võ Lâm
                </button>
                <button
                  type="button"
                  className={`view-mode-btn ${bgmStatus.style === 'jazz' ? 'active' : ''}`}
                  onClick={() => onBgmStyleChange('jazz')}
                >
                  🎷 Nhạc Jazz
                </button>
              </div>
            )}
            <div className="row-wrap" style={{ gap: 8, marginBottom: 8 }}>
              {onToggleMute && (
                <button
                  type="button"
                  className={`btn btn-sm ${muted ? 'btn-danger' : ''}`}
                  onClick={onToggleMute}
                >
                  {muted ? '🔇 Đang tắt tiếng' : '🔊 Âm thanh: Bật'}
                </button>
              )}
              {onToggleBgm && (
                <button
                  type="button"
                  className={`btn btn-sm ${bgmStatus.enabled && !isAudioMutedOrZero ? 'btn-primary' : ''}`}
                  disabled={muted}
                  onClick={onToggleBgm}
                >
                  {bgmStatus.enabled ? '🎵 Nhạc nền: Bật' : '🎵 Nhạc nền: Tắt'}
                </button>
              )}
              {onNextBgmTrack &&
                bgmStatus.enabled &&
                !isAudioMutedOrZero &&
                (bgmStatus.style === 'jazz' || bgmStatus.mode === 'lobby' || bgmStatus.mode === 'battle') && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onNextBgmTrack}
                  >
                    ⏭️ Đổi bài
                  </button>
                )}
              {onPreviewBgm && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onPreviewBgm}
                >
                  🎵 Nghe thử nhạc
                </button>
              )}
              {onPreviewSfx && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onPreviewSfx}
                >
                  🔔 Nghe thử hiệu ứng
                </button>
              )}
            </div>
            {onBgmVolumeChange && (
              <label className="bgm-vol-row">
                <span>
                  {isAudioMutedOrZero ? (
                    <strong>🔇 Đang tắt tiếng</strong>
                  ) : (
                    <>
                      Âm lượng nhạc nền: <strong>{Math.round(bgmStatus.volume * 100)}%</strong>
                      {bgmStatus.track ? ` · ${bgmStatus.track.title}` : ''}
                    </>
                  )}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(bgmStatus.volume * 100)}
                  onChange={(e) => onBgmVolumeChange(Number(e.target.value) / 100)}
                />
              </label>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

type ExpansionPresetFlags = Pick<
  RoomSettings,
  | 'imploding'
  | 'streaking'
  | 'barking'
  | 'zombie'
  | 'custom'
  | 'trap'
  | 'noDefuse'
  | 'lowHand'
  | 'ritual'
  | 'gamble'
  | 'environment'
  | 'dawn'
  | 'dusk'
>;

const CARD_MODE_PRESETS: readonly {
  id: string;
  label: string;
  title: string;
  flags: ExpansionPresetFlags;
}[] = [
  {
    id: 'base',
    label: 'Cơ bản',
    title: 'Bộ gốc tiêu chuẩn — dễ làm quen',
    flags: {
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      custom: false,
      trap: false,
      noDefuse: false,
      lowHand: false,
      ritual: false,
      gamble: false,
      environment: false,
      dawn: false,
      dusk: false,
    },
  },
  {
    id: 'starter',
    label: '🌱 Nhập Môn',
    title: 'Gốc + Mèo Hạt Nhân & Mèo Trần Truồng',
    flags: {
      imploding: true,
      streaking: true,
      barking: false,
      zombie: false,
      custom: false,
      trap: false,
      noDefuse: false,
      lowHand: false,
      ritual: false,
      gamble: false,
      environment: false,
      dawn: false,
      dusk: false,
    },
  },
  {
    id: 'tactical',
    label: '⚔️ Chiến Thuật',
    title: 'Các gói cân bằng nhất: Mở rộng + Bẫy + Tàn Thủ + Môi Trường',
    flags: {
      imploding: true,
      streaking: true,
      barking: true,
      zombie: true,
      custom: false,
      trap: true,
      noDefuse: false,
      lowHand: true,
      ritual: false,
      gamble: false,
      environment: true,
      dawn: false,
      dusk: false,
    },
  },
  {
    id: 'all',
    label: '🔥 Tất cả 116 lá',
    title: 'Mở toàn bộ 13 gói — đại chiến loạn thế',
    flags: {
      imploding: true,
      streaking: true,
      barking: true,
      zombie: true,
      custom: true,
      trap: true,
      noDefuse: true,
      lowHand: true,
      ritual: true,
      gamble: true,
      environment: true,
      dawn: true,
      dusk: true,
    },
  },
];

function isPresetActive(settings: RoomSettings, flags: ExpansionPresetFlags): boolean {
  return (Object.keys(flags) as (keyof ExpansionPresetFlags)[]).every(
    (k) => Boolean(settings[k]) === Boolean(flags[k]),
  );
}

export function Lobby({
  room,
  publicRooms,
  connected,
  name,
  avatar,
  tableTheme,
  viewMode,
  muted,
  bgmStatus,
  initialCode,
  onNameChange,
  onAvatarChange,
  onTableThemeChange,
  onViewModeChange,
  onToggleMute,
  onToggleBgm,
  onBgmVolumeChange,
  onBgmStyleChange,
  onNextBgmTrack,
  onPreviewBgm,
  onPreviewSfx,
  onUpdateAvatar,
  onUpdateSettings,
  onSendChat,
  onRefreshRooms,
  onCreate,
  onQuickPractice,
  onJoin,
  onAddBot,
  onStart,
  onLeave,
  onKick,
}: LobbyProps) {
  const [joinCode, setJoinCode] = useState(initialCode);
  const [joinPassword, setJoinPassword] = useState('');
  const [createMaxPlayers, setCreateMaxPlayers] = useState<number>(5);
  const [createPassword, setCreatePassword] = useState('');
  const [promptRoomCode, setPromptRoomCode] = useState<string | null>(null);
  const [promptPassword, setPromptPassword] = useState('');
  const [roomPasswordDraft, setRoomPasswordDraft] = useState('');
  const [copied, setCopied] = useState(false);

  if (!room) {
    const trimmedName = name.trim();
    return (
      <section className="panel">
        <label className="field-label" htmlFor="player-name">
          Danh xưng / Tên của bạn
        </label>
        <input
          id="player-name"
          className="input"
          maxLength={20}
          placeholder="Nhập tên để vào giang hồ (VD: Minh)"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
        />
        {!trimmedName && (
          <div className="field-hint">
            Nhập tên của bạn để mở khóa nút Tạo phòng và Vào phòng.
          </div>
        )}

        <div className="lobby-grid">
          <div className="panel" style={{ marginBottom: 0 }}>
            <h3 style={{ marginTop: 0 }}>Tạo phòng mới</h3>
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginBottom: 10 }}>
              Tạo mã 4 ký tự rồi gửi mã hoặc link phòng cho bạn bè.
            </p>
            <div className="room-config-row">
              <div className="room-config-field">
                <span className="field-label" style={{ marginBottom: 4 }}>
                  👥 Số người tối đa
                </span>
                <div className="row-wrap" role="group" aria-label="Số người tối đa">
                  {[2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`btn btn-sm ${createMaxPlayers === n ? 'btn-primary' : ''}`}
                      aria-pressed={createMaxPlayers === n}
                      onClick={() => setCreateMaxPlayers(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="room-config-field" style={{ flex: 1, minWidth: 150 }}>
                <label className="field-label" htmlFor="create-room-password" style={{ marginBottom: 4 }}>
                  🔒 Mật khẩu (tùy chọn)
                </label>
                <input
                  id="create-room-password"
                  type="password"
                  className="input"
                  maxLength={20}
                  placeholder="Để trống = Công khai"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                />
              </div>
            </div>
            <div className="row-wrap" style={{ gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!connected || !trimmedName}
                onClick={() =>
                  onCreate({
                    maxPlayers: createMaxPlayers,
                    password: createPassword.trim() || undefined,
                  })
                }
              >
                Tạo phòng
              </button>
              {onQuickPractice && (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={!connected}
                    onClick={() => onQuickPractice(false)}
                    title="Vào ngay ván Cơ bản 1v1 với Bot hướng dẫn"
                  >
                    🤖 Tập Cơ Bản
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!connected}
                    onClick={() => onQuickPractice(true)}
                    title="Vào ngay ván 3 người đầy đủ 116 lá mở rộng với 2 Bot"
                  >
                    ⚔️ Đấu Bot 116 Lá
                  </button>
                </>
              )}
            </div>
            {onQuickPractice && (
              <div style={{ color: 'var(--muted)', fontSize: '0.78rem', marginTop: 6 }}>
                Vào nhanh: 1v1 Cơ bản (hướng dẫn) hoặc Đại chiến 116 lá với 2 Bot
              </div>
            )}
          </div>

          <form
            className="panel"
            style={{ marginBottom: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              onJoin(joinCode, joinPassword.trim() || undefined);
            }}
          >
            <h3 style={{ marginTop: 0 }}>Vào phòng có sẵn</h3>
            <label className="field-label" htmlFor="room-code-input">
              Mã phòng (4 ký tự)
            </label>
            <div className="row-wrap">
              <input
                id="room-code-input"
                className="input"
                style={{ flex: 1, textTransform: 'uppercase', letterSpacing: '0.12em' }}
                maxLength={4}
                placeholder="ABCD"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!connected || !trimmedName || joinCode.trim().length < 4}
              >
                Vào phòng
              </button>
            </div>
            <label
              className="field-label"
              htmlFor="join-room-password"
              style={{ marginTop: 10 }}
            >
              Mật khẩu phòng (nếu có)
            </label>
            <input
              id="join-room-password"
              type="password"
              className="input"
              maxLength={20}
              placeholder="Bỏ trống nếu phòng công khai"
              value={joinPassword}
              onChange={(e) => setJoinPassword(e.target.value)}
            />
          </form>
        </div>

        <div className="panel room-list-panel">
          <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>📋 Danh sách phòng ({publicRooms.length})</h3>
            {onRefreshRooms && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={!connected}
                onClick={onRefreshRooms}
              >
                🔄 Làm mới
              </button>
            )}
          </div>
          {publicRooms.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
              Chưa có phòng nào đang mở. Hãy tạo phòng mới hoặc luyện với Bot!
            </div>
          ) : (
            <ul className="room-list">
              {publicRooms.map((item) => {
                const isFull = item.playerCount >= item.maxPlayers;
                const canJoinItem =
                  connected && Boolean(trimmedName) && item.status === 'lobby' && !isFull;
                const isPrompting = promptRoomCode === item.code;
                return (
                  <li key={item.code} className="room-list-item-wrap">
                    <div className="room-list-item">
                      <div className="room-list-main">
                        <span className="room-list-code">{item.code}</span>
                        <span
                          className="badge"
                          style={{ marginLeft: 0 }}
                          title={item.hasPassword ? 'Phòng có mật khẩu' : 'Phòng công khai'}
                        >
                          {item.hasPassword ? '🔒' : '🔓'}
                        </span>
                        <Avatar avatar={item.hostAvatar} name={item.hostName} size="sm" />
                        <div className="room-list-meta">
                          <strong>Phòng của {item.hostName}</strong>
                          <div className="room-list-sub">
                            <span>{item.modeLabel}</span>
                            <span>
                              · {item.playerCount}/{item.maxPlayers} người
                            </span>
                            {item.botCount > 0 && <span>· 🤖 {item.botCount}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span
                          className={`badge ${
                            item.status === 'playing'
                              ? 'badge-off'
                              : isFull
                                ? ''
                                : 'badge-host'
                          }`}
                          style={{ marginLeft: 0 }}
                        >
                          {item.status === 'playing'
                            ? 'Đang chơi'
                            : isFull
                              ? 'Đầy'
                              : 'Đang chờ'}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!canJoinItem}
                          onClick={() => {
                            if (item.hasPassword) {
                              setPromptRoomCode(isPrompting ? null : item.code);
                              setPromptPassword('');
                            } else {
                              setPromptRoomCode(null);
                              onJoin(item.code);
                            }
                          }}
                        >
                          {item.hasPassword ? '🔑 Vào' : 'Vào'}
                        </button>
                      </div>
                    </div>
                    {isPrompting && item.hasPassword && (
                      <form
                        className="room-pass-inline"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const pw = promptPassword.trim();
                          if (!pw) return;
                          setPromptRoomCode(null);
                          setPromptPassword('');
                          onJoin(item.code, pw);
                        }}
                      >
                        <input
                          type="password"
                          className="input"
                          maxLength={20}
                          autoFocus
                          placeholder={`Nhập mật khẩu phòng ${item.code}`}
                          value={promptPassword}
                          onChange={(e) => setPromptPassword(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="btn btn-sm btn-primary"
                          disabled={!canJoinItem || !promptPassword.trim()}
                        >
                          Xác nhận
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setPromptRoomCode(null);
                            setPromptPassword('');
                          }}
                        >
                          Hủy
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <CustomizationDrawer
          avatar={avatar}
          playerName={name}
          tableTheme={tableTheme}
          viewMode={viewMode}
          muted={muted}
          bgmStatus={bgmStatus}
          onAvatarSelect={onAvatarChange}
          onTableThemeChange={onTableThemeChange}
          onViewModeChange={onViewModeChange}
          onToggleMute={onToggleMute}
          onToggleBgm={onToggleBgm}
          onBgmVolumeChange={onBgmVolumeChange}
          onBgmStyleChange={onBgmStyleChange}
          onNextBgmTrack={onNextBgmTrack}
          onPreviewBgm={onPreviewBgm}
          onPreviewSfx={onPreviewSfx}
        />
      </section>
    );
  }

  const isHost = room.hostId === room.myId;
  const myLobbyPlayer = room.players.find((p) => p.id === room.myId);
  const roomCode = room.code;
  const inviteUrl = `${window.location.origin}/?room=${roomCode}`;

  async function copyInvite() {
    const inviteText = `Vào chơi Mèo Nổ · Võ Lâm cùng mình! Mã phòng: ${roomCode} — ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Sao chép lời mời:', inviteText);
    }
  }

  return (
    <div className="lobby-waiting-layout">
      <section className="panel" style={{ marginBottom: 0 }}>
        <div className="lobby-code-box">
          <div>
            <div className="field-label">Mã phòng</div>
            <div className="row-wrap" style={{ gap: 8 }}>
              <div className="room-code">{room.code}</div>
              <span className="badge" style={{ marginLeft: 0 }}>
                👥 Tối đa {room.maxPlayers}
              </span>
              <span className="badge" style={{ marginLeft: 0 }}>
                {room.hasPassword ? '🔒 Có mật khẩu' : '🔓 Công khai'}
              </span>
            </div>
          </div>
          <div className="row-wrap">
            <button type="button" className="btn btn-primary" onClick={copyInvite}>
              {copied ? '✅ Đã sao chép lời mời!' : '📋 Sao chép lời mời'}
            </button>
            <button type="button" className="btn" onClick={onLeave}>
              Rời phòng
            </button>
          </div>
        </div>

        <div className="settings-box">
          {isHost ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <strong style={{ fontSize: '0.88rem' }}>
                  📜 Bộ bài của phòng:{' '}
                  <span className="badge badge-host" style={{ marginLeft: 4 }}>
                    {(CARD_MODE_PRESETS.find((p) => isPresetActive(room.settings, p.flags))?.label ??
                      'Tùy chỉnh')}
                  </span>
                </strong>
                <div className="row-wrap" style={{ gap: 6 }}>
                  {CARD_MODE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.title}
                      className={`btn btn-sm ${isPresetActive(room.settings, preset.flags) ? 'btn-primary' : ''}`}
                      onClick={() => onUpdateSettings({ ...room.settings, ...preset.flags })}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <details>
                <summary style={{ cursor: 'pointer', fontSize: '0.84rem', color: 'var(--muted)' }}>
                  Tùy chỉnh từng gói mở rộng ({[
                    room.settings.imploding && 'Imploding',
                    room.settings.streaking && 'Streaking',
                    room.settings.barking && 'Barking',
                    room.settings.zombie && 'Zombie',
                    room.settings.custom && 'Võ Lâm Custom',
                    room.settings.trap && 'Bẫy Rút',
                    room.settings.noDefuse && 'Tuyệt Cảnh',
                    room.settings.lowHand && 'Tàn Thủ',
                    room.settings.ritual && 'Nghi Thức',
                    room.settings.gamble && 'Đỏ Đen',
                    room.settings.environment && 'Môi Trường',
                    room.settings.dawn && 'Hửng Đông',
                    room.settings.dusk && 'Chạng Vạng',
                  ].filter(Boolean).join(', ') || 'Chỉ bản gốc'})
                </summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={room.settings.imploding}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          imploding: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>Imploding Kittens (5 loại · 9 lá):</strong> Bom Ngửa, Đảo Chiều, Rút Đáy, Chỉ Định +2, Sửa 3 Lá
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={room.settings.streaking}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          streaking: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>Streaking Kittens (9 loại · 14 lá):</strong> Giữ 1 Bom, Bỏ Hết Lượt, Thấu Thị x5, Gom Bom Đỉnh, Mù Bài, Đánh Dấu
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={room.settings.barking}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          barking: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>Barking Kittens (6 loại · 9 lá):</strong> Khiên 6 Lá, Góp Đỉnh, Cướp Lá Rút, Chia Sẻ 3 Lá, Chôn Lá, Tự +3 Lượt
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={room.settings.zombie}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          zombie: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>Zombie Kittens (7 loại · 12 lá):</strong> Mèo Xác Sống Hồi Sinh, Nuôi Xác Sống, Nhân Bản, Đào Sâu Hơn, Soi Bom
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.custom)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          custom: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>⚔️ Võ Lâm Custom (27 loại · 32 lá):</strong> Siêu Bom, Đốt Chồng, Phản Đòn, Đóng Băng, Hồi Sinh Toàn Bàn
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.trap)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          trap: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🪤 Gói Bẫy Rút (5 loại · 5 lá):</strong> Tán Công Độc, Lộ Thiên, Bẫy Chọn, Đổi Tay Ít Nhất, Song Sát
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.noDefuse)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          noDefuse: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🔥 Gói Tuyệt Cảnh (5 loại · 5 lá · Ruby):</strong> Kích hoạt khi không giữ Gỡ Bom trên tay
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.lowHand)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          lowHand: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>⚡ Gói Tàn Thủ (5 loại · 5 lá · Sapphire):</strong> Kích hoạt khi trên tay còn ít hơn 4 lá
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.ritual)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          ritual: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>💎 Gói Nghi Thức (11 loại · 11 lá · Kim Cương):</strong> Hiến tế bài thường để kích hoạt đại pháp
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.gamble)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          gamble: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🎲 Gói Đỏ Đen (5 loại · 5 lá · Đỏ-Đen):</strong> Xúc xắc Tài/Xỉu, Tỷ thí &amp; Đồng xu 50/50
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.environment)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          environment: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🏯 Gói Môi Trường (9 loại · 9 lá · Lục Bảo):</strong> 9 Trận Pháp thay đổi luật cả bàn đấu
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.dawn)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          dawn: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🌅 Gói Hửng Đông (7 loại · 7 lá · Bình Minh):</strong> Chỉ đánh làm lá đầu tiên trong lượt
                    </span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(room.settings.dusk)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          dusk: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>🌙 Gói Chạng Vạng (7 loại · 7 lá · Hoàng Hôn):</strong> Chỉ đánh sau khi đã đánh ít nhất 1 lá trong lượt
                    </span>
                  </label>
                </div>
              </details>

              {(() => {
                const defaultBombs = room.settings.streaking
                  ? Math.max(2, room.players.length)
                  : Math.max(1, room.players.length - 1);
                const selectedBombs = room.settings.bombCount ?? 0;
                const tooFew =
                  selectedBombs > 0 && selectedBombs < room.players.length - 1;
                return (
                  <div className="bomb-setting-row">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <label htmlFor="bomb-count-range">
                        <strong>💣 Số Mèo Nổ (bom) trong bộ bài:</strong>
                      </label>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span className="badge badge-host" style={{ marginLeft: 0 }}>
                          {selectedBombs === 0
                            ? `Mặc định (${defaultBombs} bom)`
                            : `${selectedBombs} / 20 bom`}
                        </span>
                        {selectedBombs > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              onUpdateSettings({ ...room.settings, bombCount: 0 })
                            }
                          >
                            ↺ Mặc định
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="bomb-range-wrap">
                      <span className="bomb-range-bound">Tự động (0)</span>
                      <input
                        id="bomb-count-range"
                        type="range"
                        className="bomb-range-slider"
                        min={0}
                        max={20}
                        step={1}
                        value={selectedBombs}
                        aria-label="Điều chỉnh số lượng bom tối đa 20"
                        onChange={(e) =>
                          onUpdateSettings({
                            ...room.settings,
                            bombCount: Number(e.target.value),
                          })
                        }
                      />
                      <span className="bomb-range-bound">20 bom</span>
                    </div>
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: tooFew ? '#fbbf24' : 'var(--muted)',
                        marginTop: 4,
                      }}
                    >
                      {tooFew
                        ? '⚠️ Ít hơn số người - 1: ván có thể kéo dài lâu hơn (hoặc cạn bài nếu bom nổ hết).'
                        : 'Kéo sang phải để tăng tối đa 20 bom cho ván kịch tính; kéo về 0 để dùng mức tự động.'}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const thinkSec = room.settings.cardThinkSeconds ?? 0;
                const enabled = thinkSec > 0;
                return (
                  <div className="bomb-setting-row">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <label htmlFor="card-think-range">
                        <strong>⏱️ Thời gian suy nghĩ (mỗi lá):</strong>
                      </label>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span className="badge badge-host" style={{ marginLeft: 0 }}>
                          {enabled ? `${thinkSec} giây / lá` : 'Đang tắt'}
                        </span>
                        <button
                          type="button"
                          className={`btn btn-sm ${enabled ? 'btn-primary' : ''}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...room.settings,
                              cardThinkSeconds: enabled ? 0 : 15,
                            })
                          }
                        >
                          {enabled ? 'Tắt giới hạn' : 'Bật (15s)'}
                        </button>
                      </div>
                    </div>
                    {enabled && (
                      <div className="bomb-range-wrap">
                        <span className="bomb-range-bound">5s</span>
                        <input
                          id="card-think-range"
                          type="range"
                          className="bomb-range-slider"
                          min={5}
                          max={30}
                          step={1}
                          value={thinkSec}
                          aria-label="Điều chỉnh thời gian suy nghĩ mỗi lá từ 5 đến 30 giây"
                          onChange={(e) =>
                            onUpdateSettings({
                              ...room.settings,
                              cardThinkSeconds: Number(e.target.value),
                            })
                          }
                        />
                        <span className="bomb-range-bound">30s</span>
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--muted)',
                        marginTop: 4,
                      }}
                    >
                      {enabled
                        ? `Mỗi lần đánh 1 lá hoặc xử lý hiệu ứng có ${thinkSec}s (hết giờ tự rút/xử lý). Đánh bài xong tự reset lại đồng hồ.`
                        : 'Không giới hạn thời gian suy nghĩ cho từng lá bài.'}
                    </div>
                  </div>
                );
              })()}

              <div className="bomb-setting-row">
                <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <strong>⚙️ Cài đặt phòng:</strong>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <span className="badge" style={{ marginLeft: 0 }}>
                      👥 Tối đa {room.maxPlayers} người
                    </span>
                    <span className="badge" style={{ marginLeft: 0 }}>
                      {room.hasPassword ? '🔒 Đang khóa' : '🔓 Công khai'}
                    </span>
                  </div>
                </div>
                <div className="room-config-row">
                  <div className="room-config-field">
                    <span className="field-label" style={{ marginBottom: 4 }}>
                      Số người tối đa
                    </span>
                    <div className="row-wrap" role="group" aria-label="Đổi số người tối đa">
                      {[2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`btn btn-sm ${room.maxPlayers === n ? 'btn-primary' : ''}`}
                          disabled={n < room.players.length}
                          title={
                            n < room.players.length
                              ? `Hiện đã có ${room.players.length} người trong phòng`
                              : `Giới hạn tối đa ${n} người`
                          }
                          onClick={() => onUpdateSettings(room.settings, { maxPlayers: n })}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="room-config-field" style={{ flex: 1, minWidth: 200 }}>
                    <label className="field-label" htmlFor="host-room-password" style={{ marginBottom: 4 }}>
                      Mật khẩu phòng
                    </label>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <input
                        id="host-room-password"
                        type="password"
                        className="input"
                        style={{ flex: 1, minWidth: 120 }}
                        maxLength={20}
                        placeholder={room.hasPassword ? 'Nhập mật khẩu mới…' : 'Đặt mật khẩu…'}
                        value={roomPasswordDraft}
                        onChange={(e) => setRoomPasswordDraft(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!roomPasswordDraft.trim()}
                        onClick={() => {
                          const pw = roomPasswordDraft.trim();
                          if (!pw) return;
                          onUpdateSettings(room.settings, { password: pw });
                          setRoomPasswordDraft('');
                        }}
                      >
                        {room.hasPassword ? 'Đổi' : 'Đặt'}
                      </button>
                      {room.hasPassword && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            onUpdateSettings(room.settings, { password: '' });
                            setRoomPasswordDraft('');
                          }}
                        >
                          Gỡ khóa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="row-wrap">
              <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>Chế độ chơi:</span>
              <span className="badge badge-host" style={{ marginLeft: 0 }}>
                Bản gốc
                {room.settings.imploding ? ' + Imploding' : ''}
                {room.settings.streaking ? ' + Streaking' : ''}
                {room.settings.barking ? ' + Barking' : ''}
                {room.settings.zombie ? ' + Zombie' : ''}
                {room.settings.custom ? ' + Võ Lâm Custom' : ''}
                {room.settings.trap ? ' + Bẫy Rút' : ''}
                {room.settings.noDefuse ? ' + Tuyệt Cảnh' : ''}
                {room.settings.lowHand ? ' + Tàn Thủ' : ''}
                {room.settings.ritual ? ' + Nghi Thức' : ''}
                {room.settings.gamble ? ' + Đỏ Đen' : ''}
                {room.settings.environment ? ' + Môi Trường' : ''}
                {room.settings.dawn ? ' + Hửng Đông' : ''}
                {room.settings.dusk ? ' + Chạng Vạng' : ''}
              </span>
              <span className="badge" style={{ marginLeft: 0 }}>
                👥 Tối đa {room.maxPlayers}
              </span>
              <span className="badge" style={{ marginLeft: 0 }}>
                {room.hasPassword ? '🔒 Có mật khẩu' : '🔓 Công khai'}
              </span>
              <span className="badge" style={{ marginLeft: 0 }}>
                💣{' '}
                {(room.settings.bombCount ?? 0) > 0
                  ? `${room.settings.bombCount} bom`
                  : `Mặc định (${
                      room.settings.streaking
                        ? Math.max(2, room.players.length)
                        : Math.max(1, room.players.length - 1)
                    } bom)`}
              </span>
              <span className="badge" style={{ marginLeft: 0 }}>
                ⏱️{' '}
                {(room.settings.cardThinkSeconds ?? 0) > 0
                  ? `${room.settings.cardThinkSeconds}s / lá`
                  : 'Suy nghĩ: Tắt'}
              </span>
            </div>
          )}
        </div>

        <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>
            Người chơi ({room.players.length}/{room.maxPlayers})
          </h3>
          {isHost && onAddBot && room.players.length < room.maxPlayers && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={!connected}
              onClick={() => onAddBot()}
              title="Thêm 1 Bot AI vào phòng để chơi cùng hoặc test game"
            >
              🤖 + Thêm Bot
            </button>
          )}
        </div>
        <ul className="player-list">
          {room.players.map((p) => (
            <li key={p.id} className="player-row">
              <span className="row-wrap">
                <Avatar avatar={p.avatar} name={p.name} size="sm" />
                <strong>{p.name}</strong>
                {p.id === room.myId && <span className="badge">Bạn</span>}
                {p.isHost && <span className="badge badge-host">Chủ phòng</span>}
                {p.isBot && <span className="badge">🤖 Bot</span>}
                {!p.connected && <span className="badge badge-off">Mất kết nối</span>}
              </span>
              {isHost && p.id !== room.myId && onKick && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    if (p.isBot || window.confirm(`Đuổi "${p.name}" khỏi phòng?`)) {
                      onKick(p.id);
                    }
                  }}
                >
                  {p.isBot ? 'Xóa Bot' : 'Đuổi'}
                </button>
              )}
            </li>
          ))}
        </ul>

        {isHost ? (
          <div className="row-wrap" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!connected || room.players.length < 2}
              onClick={onStart}
            >
              ⚔️ Bắt đầu ván
            </button>
            {room.players.length < 2 && (
              <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                Cần ít nhất 2 người chơi (hoặc thêm Bot) để bắt đầu.
              </span>
            )}
          </div>
        ) : (
          <p style={{ color: 'var(--muted)', marginBottom: 12 }}>
            Đang chờ chủ phòng bấm bắt đầu...
          </p>
        )}

        <CustomizationDrawer
          avatar={myLobbyPlayer?.avatar ?? avatar}
          playerName={name}
          tableTheme={tableTheme}
          viewMode={viewMode}
          muted={muted}
          bgmStatus={bgmStatus}
          onAvatarSelect={(nextAvatar) => {
            onAvatarChange(nextAvatar);
            onUpdateAvatar(nextAvatar);
          }}
          onTableThemeChange={onTableThemeChange}
          onViewModeChange={onViewModeChange}
          onToggleMute={onToggleMute}
          onToggleBgm={onToggleBgm}
          onBgmVolumeChange={onBgmVolumeChange}
          onBgmStyleChange={onBgmStyleChange}
          onNextBgmTrack={onNextBgmTrack}
          onPreviewBgm={onPreviewBgm}
          onPreviewSfx={onPreviewSfx}
        />
      </section>

      <ChatPanel messages={room.chat} myId={room.myId} onSend={onSendChat} />
    </div>
  );
}
