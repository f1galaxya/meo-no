import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  DEFAULT_AVATAR,
  type Ack,
  type ClientToServerEvents,
  type EmoteEvent,
  type PublicRoomSummary,
  type RoomSettings,
  type RoomView,
  type ServerToClientEvents,
} from '../shared/protocol.ts';
import type { Action, CatOutfitId } from '../shared/types.ts';
import { isCatOutfitId } from '../shared/types.ts';
import {
  BgmPlayer,
  loadBgmEnabled,
  loadBgmStyle,
  loadBgmVolume,
  saveBgmEnabled,
  saveBgmStyle,
  saveBgmVolume,
  type BgmStatus,
  type BgmStyle,
} from './bgm.ts';
import { Lobby } from './Lobby.tsx';
import {
  getDesktopBridge,
  loadDesktopServerUrl,
  loadPlatformChoice,
  saveDesktopServerUrl,
  savePlatformChoice,
  type DesktopUpdateStatus,
  type PcDownloadInfo,
} from './desktop.ts';
import { DesktopPromptModal, DesktopServerModal } from './DesktopPromptModal.tsx';
import { isMuted, playEmoteSound, playPreviewSfx, setMuted } from './sound.ts';
import {
  loadTableTheme,
  loadViewMode,
  saveTableTheme,
  saveViewMode,
  type TableThemeId,
  type ViewMode,
} from './themes.ts';

const GameTable = lazy(() =>
  import('./GameTable.tsx').then((m) => ({ default: m.GameTable })),
);
const CardLibraryModal = lazy(() =>
  import('./CardLibraryModal.tsx').then((m) => ({ default: m.CardLibraryModal })),
);
const RulesModal = lazy(() =>
  import('./RulesModal.tsx').then((m) => ({ default: m.RulesModal })),
);
const Stage3DModal = lazy(() => import('./Stage3DModal.tsx'));

const Wardrobe = lazy(() => import('./Wardrobe.tsx').then((module) => ({ default: module.Wardrobe })));
function loadOutfit(): CatOutfitId {
  try { const id = localStorage.getItem('meo-no:outfit'); return isCatOutfitId(id) ? id : 'default'; } catch { return 'default'; }
}

const SESSION_KEY = 'meo-no:session';

interface SavedSession {
  name: string;
  avatar: string;
  code?: string;
  token?: string;
}

function loadSession(): SavedSession {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return { name: '', avatar: DEFAULT_AVATAR };
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      avatar: typeof parsed.avatar === 'string' ? parsed.avatar : DEFAULT_AVATAR,
      ...(typeof parsed.code === 'string' ? { code: parsed.code } : {}),
      ...(typeof parsed.token === 'string' ? { token: parsed.token } : {}),
    };
  } catch {
    return { name: '', avatar: DEFAULT_AVATAR };
  }
}

function saveSession(session: SavedSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

function getInitialRoomCode(): string {
  const param = new URLSearchParams(window.location.search).get('room');
  return param ? param.trim().toUpperCase().slice(0, 4) : '';
}

export default function App() {
  const initialSession = useRef(loadSession());
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

  const [connected, setConnected] = useState(false);
  const [name, setName] = useState(initialSession.current.name);
  const [avatar, setAvatar] = useState(initialSession.current.avatar);
  const [outfitId, setOutfitId] = useState<CatOutfitId>(loadOutfit);
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [nopeDeadline, setNopeDeadline] = useState<number | null>(null);
  const [actionDeadline, setActionDeadline] = useState<number | null>(null);
  const [actionActorId, setActionActorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconnectNotice, setReconnectNotice] = useState<string | null>(null);
  const [practiceGuided, setPracticeGuided] = useState(false);
  const [initialCode] = useState(getInitialRoomCode);
  const [muted, setMutedState] = useState(isMuted);
  const [emotes, setEmotes] = useState<EmoteEvent[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showStage3D, setShowStage3D] = useState(false);
  const [tableTheme, setTableTheme] = useState<TableThemeId>(loadTableTheme);
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  const [bgmEnabled, setBgmEnabled] = useState(loadBgmEnabled);
  const [bgmVolume, setBgmVolume] = useState(loadBgmVolume);
  const [bgmStyle, setBgmStyle] = useState<BgmStyle>(loadBgmStyle);
  const [bgmStatus, setBgmStatus] = useState<BgmStatus>({
    enabled: loadBgmEnabled(),
    muted: isMuted(),
    volume: loadBgmVolume(),
    style: loadBgmStyle(),
    mode: 'lobby',
    track: null,
  });
  const bgmRef = useRef<BgmPlayer | null>(null);
  const emoteTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const justReconnectedRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desktopBridge = getDesktopBridge();
  const [desktopServerUrl, setDesktopServerUrl] = useState<string>(loadDesktopServerUrl);
  const [showDesktopPrompt, setShowDesktopPrompt] = useState<boolean>(() => {
    if (desktopBridge || typeof window === 'undefined') return false;
    return (
      window.innerWidth >= 900 &&
      loadPlatformChoice() !== 'web' &&
      !initialSession.current.code &&
      !initialCode
    );
  });
  const [showDesktopServer, setShowDesktopServer] = useState(false);
  const [pcDownloadInfo, setPcDownloadInfo] = useState<PcDownloadInfo | null>(null);
  const [pcDownloadLoading, setPcDownloadLoading] = useState<boolean>(() => !desktopBridge);
  const [isDesktopFullscreen, setIsDesktopFullscreen] = useState(false);
  const [desktopUpdateStatus, setDesktopUpdateStatus] = useState<DesktopUpdateStatus | null>(null);
  const prevShowDesktopPromptRef = useRef(showDesktopPrompt);

  useEffect(() => {
    if (desktopBridge) {
      void desktopBridge.isFullscreen().then(setIsDesktopFullscreen).catch(() => {});
      void desktopBridge.getUpdateStatus().then(setDesktopUpdateStatus).catch(() => {});
      return desktopBridge.onUpdateStatus(setDesktopUpdateStatus);
    }
    const controller = new AbortController();
    setPcDownloadLoading(true);
    fetch('/api/download/pc/info', { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<PcDownloadInfo>) : null))
      .then((data) => {
        if (data) setPcDownloadInfo(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setPcDownloadLoading(false);
      });
    return () => controller.abort();
  }, [desktopBridge]);

  useEffect(() => {
    const justOpened = showDesktopPrompt && !prevShowDesktopPromptRef.current;
    prevShowDesktopPromptRef.current = showDesktopPrompt;
    if (!justOpened || desktopBridge || pcDownloadInfo?.available) return undefined;
    const controller = new AbortController();
    setPcDownloadLoading(true);
    fetch('/api/download/pc/info', { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<PcDownloadInfo>) : null))
      .then((data) => {
        if (data) setPcDownloadInfo(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setPcDownloadLoading(false);
      });
    return () => controller.abort();
  }, [showDesktopPrompt, desktopBridge, pcDownloadInfo?.available]);

  useEffect(() => {
    const bgm = new BgmPlayer();
    bgmRef.current = bgm;
    bgm.setListener(setBgmStatus);
    return () => {
      bgm.dispose();
      bgmRef.current = null;
    };
  }, []);

  useEffect(() => {
    const targetUrl = desktopBridge && desktopServerUrl ? desktopServerUrl : undefined;
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = targetUrl
      ? io(targetUrl)
      : io();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('room:list', (res) => {
        if (res.ok) setPublicRooms(res.data);
      });
      const saved = loadSession();
      if (saved.code && saved.token) {
        socket.emit('room:reconnect', { code: saved.code, token: saved.token }, (res) => {
          if (!res.ok) {
            saveSession({ name: saved.name, avatar: saved.avatar });
            setRoom(null);
            setNopeDeadline(null);
            setActionDeadline(null);
            setActionActorId(null);
            setError('Phiên phòng trước đã hết hạn hoặc phòng đã đóng.');
          } else {
            justReconnectedRef.current = true;
          }
        });
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', () => {
      setConnected(false);
    });

    socket.on('room:state', (view) => {
      setRoom(view);
      setNopeDeadline(
        view.nopeRemainingMs !== undefined ? Date.now() + view.nopeRemainingMs : null,
      );
      setActionDeadline(
        view.actionRemainingMs !== undefined ? Date.now() + view.actionRemainingMs : null,
      );
      setActionActorId(view.actionActorId ?? null);

      if (justReconnectedRef.current) {
        justReconnectedRef.current = false;
        let notice = '✅ Đã kết nối lại vào phòng';
        if (view.game) {
          if (view.game.phase.kind !== 'over') {
            const turnPlayer = view.game.players[view.game.turnIndex];
            notice =
              turnPlayer?.id === view.game.myId
                ? '✅ Đã kết nối lại · Đến lượt bạn'
                : `✅ Đã kết nối lại · Đang lượt ${turnPlayer?.name ?? ''}`;
          }
        }
        setReconnectNotice(notice);
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => setReconnectNotice(null), 4500);
      }
    });

    socket.on('lobby:rooms', (list) => {
      setPublicRooms(list);
    });

    socket.on('room:chat', (message) => {
      setRoom((prev) => {
        if (!prev) return prev;
        if (prev.chat.some((m) => m.id === message.id)) return prev;
        const nextChat = [...prev.chat, message];
        if (nextChat.length > 50) nextChat.shift();
        return { ...prev, chat: nextChat };
      });
    });

    socket.on('room:emote', (event) => {
      playEmoteSound();
      setEmotes((prev) => [...prev, event]);
      const timer = setTimeout(() => {
        emoteTimersRef.current.delete(timer);
        setEmotes((prev) => prev.filter((item) => item.id !== event.id));
      }, 2200);
      emoteTimersRef.current.add(timer);
    });

    return () => {
      for (const timer of emoteTimersRef.current) {
        clearTimeout(timer);
      }
      emoteTimersRef.current.clear();
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [desktopBridge, desktopServerUrl]);

  function handleChooseWeb() {
    savePlatformChoice('web');
    setShowDesktopPrompt(false);
  }

  function handleApplyDesktopServerUrl(nextUrl: string) {
    saveDesktopServerUrl(nextUrl);
    const saved = loadSession();
    saveSession({ name: saved.name, avatar: saved.avatar });
    setRoom(null);
    setPublicRooms([]);
    setConnected(false);
    setNopeDeadline(null);
    setActionDeadline(null);
    setActionActorId(null);
    setDesktopServerUrl(nextUrl);
  }

  function handleToggleDesktopFullscreen() {
    if (!desktopBridge) return;
    void desktopBridge.toggleFullscreen().then(setIsDesktopFullscreen).catch(() => {});
  }

  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  function updateName(nextName: string) {
    setName(nextName);
    const saved = loadSession();
    saveSession({ ...saved, name: nextName });
  }

  function updateAvatarLocal(nextAvatar: string) {
    setAvatar(nextAvatar);
    const saved = loadSession();
    saveSession({ ...saved, avatar: nextAvatar });
  }

  function updateOutfit(nextOutfit: CatOutfitId) {
    setOutfitId(nextOutfit);
    try { localStorage.setItem('meo-no:outfit', nextOutfit); } catch { /* Storage can be unavailable. */ }
    if (room) socketRef.current?.emit('room:updateProfile', { outfitId: nextOutfit }, handleAckError);
  }

  function handleAckError(res: Ack<unknown>) {
    if (!res.ok) {
      setError(res.error);
    }
  }

  function handleRefreshRooms() {
    if (!socketRef.current?.connected) return;
    socketRef.current.emit('room:list', (res) => {
      if (res.ok) setPublicRooms(res.data);
    });
  }

  function handleCreate(opts?: { maxPlayers?: number; password?: string }) {
    setError(null);
    setPracticeGuided(false);
    socketRef.current?.emit(
      'room:create',
      {
        name,
        avatar,
        outfitId,
        ...(opts?.maxPlayers !== undefined ? { maxPlayers: opts.maxPlayers } : {}),
        ...(opts?.password ? { password: opts.password } : {}),
      },
      (res) => {
        if (!res.ok) {
          setError(res.error);
          return;
        }
        saveSession({
          name: name.trim(),
          avatar,
          code: res.data.code,
          token: res.data.token,
        });
      },
    );
  }

  function handleQuickPractice(fullExpansion = false) {
    if (!socketRef.current?.connected) return;
    setError(null);
    const playerName = name.trim() || 'Người chơi';
    if (!name.trim()) updateName(playerName);
    setPracticeGuided(!fullExpansion);
    socketRef.current.emit('room:create', { name: playerName, avatar, outfitId }, (createRes) => {
      if (!createRes.ok) {
        setPracticeGuided(false);
        setError(createRes.error);
        return;
      }
      saveSession({
        name: playerName,
        avatar,
        code: createRes.data.code,
        token: createRes.data.token,
      });
      const startWithBots = () => {
        socketRef.current?.emit('room:addBot', {}, (bot1Res) => {
          if (!bot1Res.ok) {
            setError(bot1Res.error);
            return;
          }
          if (!fullExpansion) {
            socketRef.current?.emit('room:start', handleAckError);
            return;
          }
          socketRef.current?.emit('room:addBot', {}, (bot2Res) => {
            if (!bot2Res.ok) {
              setError(bot2Res.error);
              return;
            }
            socketRef.current?.emit('room:start', handleAckError);
          });
        });
      };
      if (!fullExpansion) {
        startWithBots();
        return;
      }
      socketRef.current?.emit(
        'room:updateSettings',
        {
          settings: {
            imploding: true,
            streaking: true,
            barking: true,
            zombie: true,
            custom: true,
            lowHand: true,
            noDefuse: true,
            ritual: true,
            trap: true,
            gamble: true,
            environment: true,
            dawn: true,
            dusk: true,
          },
        },
        (setRes) => {
          if (!setRes.ok) {
            setError(setRes.error);
            return;
          }
          startWithBots();
        },
      );
    });
  }

  function handleJoin(code: string, password?: string) {
    setError(null);
    setPracticeGuided(false);
    socketRef.current?.emit(
      'room:join',
      {
        code,
        name,
        avatar,
        outfitId,
        ...(password ? { password } : {}),
      },
      (res) => {
        if (!res.ok) {
          setError(res.error);
          return;
        }
        saveSession({
          name: name.trim(),
          avatar,
          code: res.data.code,
          token: res.data.token,
        });
      },
    );
  }

  function handleLeave() {
    setError(null);
    setPracticeGuided(false);
    setReconnectNotice(null);
    const clearLocal = () => {
      const saved = loadSession();
      saveSession({ name: saved.name, avatar: saved.avatar });
      setRoom(null);
      setNopeDeadline(null);
    };
    if (!socketRef.current?.connected) {
      clearLocal();
      return;
    }
    socketRef.current.emit('room:leave', (res) => {
      handleAckError(res);
      clearLocal();
    });
  }

  function handleStart() {
    setError(null);
    socketRef.current?.emit('room:start', handleAckError);
  }

  function handleAddBot(botName?: string) {
    setError(null);
    socketRef.current?.emit('room:addBot', botName ? { name: botName } : {}, handleAckError);
  }

  function handleReturnToLobby() {
    setError(null);
    socketRef.current?.emit('room:returnToLobby', handleAckError);
  }

  function handleAction(action: Action) {
    setError(null);
    socketRef.current?.emit('game:action', action, handleAckError);
  }

  function handleKick(playerId: string) {
    setError(null);
    socketRef.current?.emit('room:kick', { playerId }, handleAckError);
  }

  function handleEmote(emote: string) {
    socketRef.current?.emit('room:emote', { emote });
  }

  function handleUpdateProfile(nextAvatar: string) {
    setError(null);
    socketRef.current?.emit('room:updateProfile', { avatar: nextAvatar }, handleAckError);
  }

  function handleUpdateSettings(
    settings: RoomSettings,
    extra?: { maxPlayers?: number; password?: string | null },
  ) {
    setError(null);
    socketRef.current?.emit(
      'room:updateSettings',
      {
        settings,
        ...(extra?.maxPlayers !== undefined ? { maxPlayers: extra.maxPlayers } : {}),
        ...(extra && 'password' in extra ? { password: extra.password } : {}),
      },
      handleAckError,
    );
  }

  function handleSendChat(text: string) {
    setError(null);
    socketRef.current?.emit('room:chat', { text }, handleAckError);
  }

  function handleTableThemeChange(nextTheme: TableThemeId) {
    setTableTheme(nextTheme);
    saveTableTheme(nextTheme);
  }

  function handleViewModeChange(nextMode: ViewMode) {
    setViewMode(nextMode);
    saveViewMode(nextMode);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  }

  function handleToggleBgm() {
    const next = !bgmEnabled;
    setBgmEnabled(next);
    saveBgmEnabled(next);
  }

  function handleBgmVolumeChange(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setBgmVolume(clamped);
    saveBgmVolume(clamped);
  }

  function handleBgmStyleChange(nextStyle: BgmStyle) {
    setBgmStyle(nextStyle);
    saveBgmStyle(nextStyle);
  }

  function handleNextBgmTrack() {
    bgmRef.current?.nextTrack();
  }

  const inGame = Boolean(room?.status === 'playing' && room.game);
  const inActiveMatch = Boolean(inGame && room?.game?.phase.kind !== 'over');
  const activeEnvType = room?.game?.activeEnvironment?.card.type ?? null;

  useEffect(() => {
    bgmRef.current?.syncContext({
      inGame: inActiveMatch,
      activeEnvironmentType: activeEnvType,
      muted,
      enabled: bgmEnabled,
      volume: bgmVolume,
      style: bgmStyle,
    });
  }, [inActiveMatch, activeEnvType, muted, bgmEnabled, bgmVolume, bgmStyle]);

  return (
    <main
      className={`app-shell ${inGame ? 'app-shell--game' : ''}`}
      data-table-theme={tableTheme}
    >
      {!inGame && (
        <header className="header-bar">
          <div className="brand-wrap">
            <h1 className="brand">Mèo Nổ · Võ Lâm</h1>
            <span
              className={`conn-dot ${connected ? 'ok' : 'bad'}`}
              title={connected ? 'Đã kết nối server' : 'Mất kết nối server'}
              aria-label={connected ? 'Đã kết nối server' : 'Mất kết nối server'}
            />
            {!connected && (
              <span className="conn-status-label" role="status" aria-live="polite">
                Đang mất kết nối…
              </span>
            )}
          </div>
          <div className="row-wrap">
            {!desktopBridge ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowDesktopPrompt(true)}
                title="Tải bản App PC (.exe) để chơi mượt hơn"
              >
                🖥️ Tải App PC
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowDesktopServer(true)}
                  title="Chọn Server Offline/LAN hoặc Server Online"
                >
                  {desktopServerUrl ? '🌐 Online' : '🖥️ Offline/LAN'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleToggleDesktopFullscreen}
                  title="Bật/tắt toàn màn hình (F11)"
                >
                  {isDesktopFullscreen ? '🗗 Thu nhỏ' : '⛶ Toàn màn hình'}
                </button>
                {desktopUpdateStatus?.state === 'downloaded' ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-update-ready"
                    onClick={() => void desktopBridge.installUpdate()}
                    title="Cài đặt bản cập nhật mới và khởi động lại app"
                  >
                    🔄 Cập nhật &amp; Khởi động lại
                  </button>
                ) : desktopUpdateStatus?.state === 'downloading' ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowDesktopServer(true)}
                  >
                    ⬇️ Đang tải {desktopUpdateStatus.percent ?? 0}%
                  </button>
                ) : desktopUpdateStatus?.state === 'available' ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => void desktopBridge.downloadUpdate()}
                    title="Tải bản cập nhật mới từ GitHub Releases"
                  >
                    ⬆️ Có bản v{desktopUpdateStatus.latestVersion ?? 'mới'}
                  </button>
                ) : null}
              </>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowLibrary(true)}
            >
              📚 Thư viện bài
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowRules(true)}
            >
              📖 Luật chơi
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowStage3D(true)}
              title="Xem demo Sân khấu 3D Pixar"
            >
              🎬 Demo 3D
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt tiếng'}
              onClick={toggleMute}
            >
              {muted ? '🔇 Đang tắt tiếng' : '🔊 Âm thanh'}
            </button>
            {!muted && (
              <button
                type="button"
                className={`btn btn-sm ${bgmEnabled && bgmVolume > 0 ? 'btn-primary' : ''}`}
                onClick={handleToggleBgm}
                title={
                  bgmVolume === 0
                    ? 'Âm lượng đang 0%'
                    : bgmStatus.track
                      ? `Đang phát: ${bgmStatus.track.title}`
                      : `Bật/tắt nhạc nền ${bgmStyle === 'jazz' ? 'Jazz' : 'Võ Lâm'}`
                }
              >
                {bgmVolume === 0
                  ? '🎵 Âm lượng: 0%'
                  : bgmEnabled && bgmStatus.track
                    ? `🎵 ${bgmStatus.track.title}`
                    : '🎵 Nhạc nền: Tắt'}
              </button>
            )}
            {bgmEnabled &&
              !muted &&
              bgmVolume > 0 &&
              (bgmStatus.style === 'jazz' || bgmStatus.mode === 'lobby' || bgmStatus.mode === 'battle') && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleNextBgmTrack}
                title="Chuyển sang bản nhạc tiếp theo"
              >
                ⏭️
              </button>
            )}
          </div>
        </header>
      )}

      {!connected && inGame && (
        <div className="reconnect-banner" role="status" aria-live="polite">
          ⚠️ Đang mất kết nối server — đang tự động kết nối lại…
        </div>
      )}

      {reconnectNotice && (
        <div
          className={`reconnect-toast ${inGame ? 'reconnect-toast--floating' : ''}`}
          role="status"
          aria-live="polite"
        >
          {reconnectNotice}
        </div>
      )}

      {error && (
        <div
          className={`error-banner ${inGame ? 'error-banner--floating' : ''}`}
          role="alert"
        >
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={() => setError(null)}>
            Đóng
          </button>
        </div>
      )}

      {room?.status === 'playing' && room.game ? (
        <Suspense fallback={<div className="match3d-loading">Đang vào bàn đấu…</div>}>
          <GameTable
            room={room}
            connected={connected}
            muted={muted}
            tableTheme={tableTheme}
            nopeDeadline={nopeDeadline}
            actionDeadline={actionDeadline}
            actionActorId={actionActorId}
            emotes={emotes}
            onAction={handleAction}
            onStartNew={handleStart}
            onReturnToLobby={handleReturnToLobby}
            onLeave={handleLeave}
            onKick={handleKick}
            onEmote={handleEmote}
            onSendChat={handleSendChat}
            onToggleMute={toggleMute}
            onTableThemeChange={handleTableThemeChange}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onOpenLibrary={() => setShowLibrary(true)}
            onOpenRules={() => setShowRules(true)}
            onOpenStage3D={() => setShowStage3D(true)}
            bgmStatus={bgmStatus}
            onToggleBgm={handleToggleBgm}
            onBgmVolumeChange={handleBgmVolumeChange}
            onBgmStyleChange={handleBgmStyleChange}
            onNextBgmTrack={handleNextBgmTrack}
            onPreviewBgm={() => bgmRef.current?.previewTrack()}
            onPreviewSfx={playPreviewSfx}
            initialGuidedMode={practiceGuided}
          />
        </Suspense>
      ) : (
        <Lobby
          room={room}
          publicRooms={publicRooms}
          connected={connected}
          name={name}
          avatar={avatar}
          tableTheme={tableTheme}
          viewMode={viewMode}
          muted={muted}
          bgmStatus={bgmStatus}
          initialCode={initialCode}
          onNameChange={updateName}
          onAvatarChange={updateAvatarLocal}
          onTableThemeChange={handleTableThemeChange}
          onViewModeChange={handleViewModeChange}
          onToggleMute={toggleMute}
          onToggleBgm={handleToggleBgm}
          onBgmVolumeChange={handleBgmVolumeChange}
          onBgmStyleChange={handleBgmStyleChange}
          onNextBgmTrack={handleNextBgmTrack}
          onPreviewBgm={() => bgmRef.current?.previewTrack()}
          onPreviewSfx={playPreviewSfx}
          onUpdateAvatar={handleUpdateProfile}
          onUpdateSettings={handleUpdateSettings}
          onSendChat={handleSendChat}
          onRefreshRooms={handleRefreshRooms}
          onCreate={handleCreate}
          onQuickPractice={handleQuickPractice}
          onJoin={handleJoin}
          onAddBot={handleAddBot}
          onStart={handleStart}
          onLeave={handleLeave}
          onKick={handleKick}
        />
      )}

      {!room?.game && <section className="wardrobe-entry">
        <button type="button" className={`btn ${showWardrobe ? 'btn-primary' : ''}`} aria-expanded={showWardrobe} onClick={() => setShowWardrobe((open) => !open)}>✦ Trang phục</button>
        {showWardrobe && <Suspense fallback={<p>Đang tải trang phục…</p>}><Wardrobe value={outfitId} onChange={updateOutfit} /></Suspense>}
      </section>}
      <Suspense fallback={null}>
        {showLibrary && (
          <CardLibraryModal open={showLibrary} onClose={() => setShowLibrary(false)} />
        )}
        {showRules && (
          <RulesModal open={showRules} onClose={() => setShowRules(false)} />
        )}
        {showStage3D && (
          <Stage3DModal initialMuted={muted} onClose={() => setShowStage3D(false)} />
        )}
      </Suspense>
      {!desktopBridge && (
        <DesktopPromptModal
          open={showDesktopPrompt}
          onClose={() => setShowDesktopPrompt(false)}
          onChooseWeb={handleChooseWeb}
          info={pcDownloadInfo}
          loading={pcDownloadLoading}
        />
      )}
      {desktopBridge && (
        <DesktopServerModal
          open={showDesktopServer}
          onClose={() => setShowDesktopServer(false)}
          bridge={desktopBridge}
          currentUrl={desktopServerUrl}
          onApplyServerUrl={handleApplyDesktopServerUrl}
          updateStatus={desktopUpdateStatus}
          onCheckUpdate={() => void desktopBridge.checkForUpdates()}
          onDownloadUpdate={() => void desktopBridge.downloadUpdate()}
          onInstallUpdate={() => void desktopBridge.installUpdate()}
        />
      )}
    </main>
  );
}

