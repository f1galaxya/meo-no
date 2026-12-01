import { type DragEvent, memo, useEffect, useRef, useState } from 'react';
import { ALL_CARD_TYPES } from '../shared/cards.ts';
import type { EmoteEvent } from '../shared/protocol.ts';
import type { CardType, EnvironmentType, PlayerView } from '../shared/types.ts';
import { getCardName, useCardNameStyle } from './cardNaming.ts';
import { CardRulesTooltipBox } from './CardVisual.tsx';
import { EnvironmentBackdrop } from './EnvironmentBackdrop.tsx';
import { isEnvironmentType } from './environmentThemes.ts';
import type { QueueStatus } from './stage3d/arenaEvents.ts';
import {
  Match3DController,
  type Match3DPerfSample,
  type Match3DQtePrompt,
} from './stage3d/matchScene3d.ts';
import { isScenic3DTheme, type Quality3DSetting, type TableThemeId } from './themes.ts';

export interface Match3DStageProps {
  game: PlayerView;
  myId: string;
  theme: TableThemeId;
  quality3d?: Quality3DSetting;
  muted: boolean;
  canDraw: boolean;
  canDragPlay: boolean;
  isDragOverDiscard: boolean;
  avatarsById: Record<string, string>;
  emotes: EmoteEvent[];
  onDraw: () => void;
  onOpenDiscard?: () => void;
  onBackgroundClick: () => void;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: DragEvent<HTMLDivElement>) => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  previewEnv?: EnvironmentType | null;
  externalVfxActive?: boolean;
  onOpenSidebarTools?: () => void;
  onRegisterSkillPreview?: (fn: ((type: CardType) => void) | null) => void;
}

const Match3DStage = memo(function Match3DStage({
  game,
  myId,
  theme,
  quality3d = 'auto',
  muted,
  canDraw,
  canDragPlay,
  isDragOverDiscard,
  avatarsById,
  emotes,
  onDraw,
  onOpenDiscard,
  onBackgroundClick,
  onDragOver,
  onDragLeave,
  onDrop,
  previewEnv = null,
  externalVfxActive = false,
  onOpenSidebarTools,
  onRegisterSkillPreview,
}: Match3DStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<Match3DController | null>(null);
  const callbacksRef = useRef({ onDraw, onOpenDiscard, onBackgroundClick });
  callbacksRef.current = { onDraw, onOpenDiscard, onBackgroundClick };
  const registerSkillPreviewRef = useRef(onRegisterSkillPreview);
  registerSkillPreviewRef.current = onRegisterSkillPreview;
  const [cardNameStyle] = useCardNameStyle();
  const latestSyncInputRef = useRef({
    game,
    myId,
    theme,
    qualityMode: quality3d,
    muted,
    musicEnabled: false,
    canDraw,
    dragActive: isDragOverDiscard,
    avatarsById,
    previewEnvironment: previewEnv,
    cardNameStyle,
  });
  const lastEmoteIdRef = useRef<string>('');

  const [queueStatus, setQueueStatus] = useState<QueueStatus>({
    active: false,
    label: '',
    pendingCount: 0,
  });
  const [musicEnabled, setMusicEnabled] = useState(false);
  latestSyncInputRef.current = {
    game,
    myId,
    theme,
    qualityMode: quality3d,
    muted,
    musicEnabled: musicEnabled && !muted,
    canDraw,
    dragActive: isDragOverDiscard,
    avatarsById,
    previewEnvironment: previewEnv,
    cardNameStyle,
  };
  const [qteEnabled, setQteEnabled] = useState(true);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showPerfHud, setShowPerfHud] = useState(false);
  const showPerfHudRef = useRef(false);
  showPerfHudRef.current = showPerfHud;
  const [perfSample, setPerfSample] = useState<Match3DPerfSample | null>(null);
  const [comboCount, setComboCount] = useState(0);
  const [qtePrompt, setQtePrompt] = useState<Match3DQtePrompt | null>(null);
  const qiCursorRef = useRef(50);
  const qiNeedleRef = useRef<HTMLDivElement | null>(null);
  const [acupointHolding, setAcupointHolding] = useState(false);
  const [drawTopHovered, setDrawTopHovered] = useState(false);
  const [hudTopHovered, setHudTopHovered] = useState(false);
  const [cameraRotated, setCameraRotated] = useState(false);
  const toolsWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;

    const controller = new Match3DController(el, {
      onDrawClick: () => callbacksRef.current.onDraw(),
      onDiscardClick: () => callbacksRef.current.onOpenDiscard?.(),
      onBackgroundClick: () => callbacksRef.current.onBackgroundClick(),
      onQueueChange: setQueueStatus,
      onComboChange: (count) => {
        setComboCount(count);
      },
      onQtePrompt: (prompt) => {
        setQtePrompt(prompt);
        setAcupointHolding(false);
      },
      onDrawHoverChange: setDrawTopHovered,
      onOrbitChange: setCameraRotated,
      onPerfSample: (sample) => {
        if (showPerfHudRef.current) {
          setPerfSample(sample);
        }
      },
    });
    controllerRef.current = controller;
    controller.setExternalVfxActive(Boolean(externalVfxActive));
    controller.sync(latestSyncInputRef.current);
    registerSkillPreviewRef.current?.((cardType) => {
      controller.previewSkill(cardType);
    });

    return () => {
      registerSkillPreviewRef.current?.(null);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (comboCount < 2) return undefined;
    const t = setTimeout(() => setComboCount(0), 2200);
    return () => clearTimeout(t);
  }, [comboCount]);

  useEffect(() => {
    if (!qtePrompt || !qteEnabled) return undefined;
    const rem = Math.max(120, qtePrompt.expiresAt - Date.now());
    const expTimer = setTimeout(() => {
      setQtePrompt(null);
      setAcupointHolding(false);
    }, rem);

    let qiRaf = 0;
    if (qtePrompt.kind === 'nopeQi') {
      const start = performance.now();
      const stepQi = (now: number) => {
        const elapsed = (now - start) / 1000;
        const pos = Math.round(50 + Math.sin(elapsed * 9) * 44);
        qiCursorRef.current = pos;
        if (qiNeedleRef.current) {
          qiNeedleRef.current.style.left = `${pos}%`;
        }
        qiRaf = requestAnimationFrame(stepQi);
      };
      qiRaf = requestAnimationFrame(stepQi);
    }

    return () => {
      clearTimeout(expTimer);
      if (qiRaf) cancelAnimationFrame(qiRaf);
    };
  }, [qtePrompt, qteEnabled]);

  useEffect(() => {
    controllerRef.current?.setExternalVfxActive(Boolean(externalVfxActive));
  }, [externalVfxActive]);

  useEffect(() => {
    if (!showToolsMenu) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowToolsMenu(false);
      }
    };
    const onPointerDown = (e: globalThis.MouseEvent) => {
      if (
        showToolsMenu &&
        toolsWrapRef.current &&
        !toolsWrapRef.current.contains(e.target as Node)
      ) {
        setShowToolsMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [showToolsMenu]);

  useEffect(() => {
    controllerRef.current?.sync({
      game,
      myId,
      theme,
      qualityMode: quality3d,
      muted,
      musicEnabled: musicEnabled && !muted,
      canDraw,
      dragActive: isDragOverDiscard,
      avatarsById,
      previewEnvironment: previewEnv,
      cardNameStyle,
    });
  }, [game, myId, theme, quality3d, muted, musicEnabled, canDraw, isDragOverDiscard, avatarsById, previewEnv, cardNameStyle]);

  useEffect(() => {
    if (emotes.length === 0) return;
    const latest = emotes[emotes.length - 1];
    if (latest.id !== lastEmoteIdRef.current) {
      lastEmoteIdRef.current = latest.id;
      controllerRef.current?.emitEmote(latest.playerId, latest.emote);
    }
  }, [emotes]);

  const topDiscard = game.discard[game.discard.length - 1];
  const isLowDeck = game.deckCount > 0 && game.deckCount <= 5;
  const gameEnvType = isEnvironmentType(game.activeEnvironment?.card.type)
    ? game.activeEnvironment.card.type
    : null;
  const effectiveEnv = previewEnv ?? gameEnvType;

  return (
    <div
      className={[
        'match3d-stage',
        canDragPlay ? 'drop-ready' : '',
        isDragOverDiscard ? 'drop-active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div ref={hostRef} className="match3d-canvas-host" />
      <EnvironmentBackdrop environmentType={effectiveEnv} renderImage={false} enableCanvas={false} />

      {isDragOverDiscard && (
        <div className="match3d-drop-banner">✨ Thả lá bài xuống võ đài 3D để xuất chiêu!</div>
      )}

      {comboCount >= 2 && (
        <div className="match3d-combo-badge" aria-live="polite">
          🔥 LIÊN HOÀN x{comboCount}!
        </div>
      )}

      {( (qteEnabled && qtePrompt) || queueStatus.active ) && (
        <div className="match3d-action-prompts">
          {qteEnabled && qtePrompt && (
            <div className="match3d-qte-box" role="region" aria-label="Hiệu ứng tương tác võ đài 3D">
              <span className="match3d-qte-tag">Hiệu ứng võ đài</span>
              {qtePrompt.kind === 'parry' && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary match3d-qte-btn"
                  onClick={() => {
                    controllerRef.current?.triggerCosmeticParry(qtePrompt.targetId || myId);
                    setQtePrompt(null);
                  }}
                >
                  🛡️ ĐỠ CHIÊU! ({getCardName(qtePrompt.cardType, cardNameStyle)})
                </button>
              )}

              {qtePrompt.kind === 'nopeQi' && (
                <div className="match3d-qi-bar-wrap">
                  <div className="match3d-qi-track">
                    <div className="match3d-qi-green-zone" />
                    <div ref={qiNeedleRef} className="match3d-qi-needle" style={{ left: '50%' }} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary match3d-qte-btn"
                    onClick={() => {
                      const inGreen = qiCursorRef.current >= 36 && qiCursorRef.current <= 64;
                      controllerRef.current?.triggerCosmeticQiBurst(
                        qtePrompt.actorId,
                        inGreen ? 'ĐẨU CHUYỂN ĐẠI THÀNH!' : 'VẬN KHÍ PHẢN CHIÊU!',
                      );
                      setQtePrompt(null);
                    }}
                  >
                    ☯️ VẬN NỘI LỰC!
                  </button>
                </div>
              )}

              {qtePrompt.kind === 'acupoint' && (
                <button
                  type="button"
                  className={`btn btn-sm btn-primary match3d-qte-btn ${acupointHolding ? 'holding' : ''}`}
                  onPointerDown={() => setAcupointHolding(true)}
                  onPointerUp={() => {
                    controllerRef.current?.triggerCosmeticQiBurst(
                      qtePrompt.actorId,
                      'ĐIỂM HUYỆT TRẤN ĐAN!',
                    );
                    setAcupointHolding(false);
                    setQtePrompt(null);
                  }}
                >
                  {acupointHolding ? '✨ THẢ TAY ĐỂ ĐIỂM HUYỆT!' : '👉 ẤN GIỮ & THẢ: ĐIỂM HUYỆT'}
                </button>
              )}
            </div>
          )}

          {queueStatus.active && (
            <div className="match3d-skip-bar" role="status" aria-live="polite">
              <span className="match3d-skip-label">⚔️ {queueStatus.label || 'Đang xuất chiêu'}</span>
              {queueStatus.pendingCount > 0 && (
                <span className="match3d-skip-count">+{queueStatus.pendingCount}</span>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => controllerRef.current?.skipCurrentAnimation()}
              >
                ⏭️ Bỏ qua
              </button>
              {queueStatus.pendingCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => controllerRef.current?.skipAllAnimations()}
                  title="Bỏ qua toàn bộ hàng đợi animation"
                >
                  ✕
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {(() => {
        const visibleTop = game.topDeckFaceUp ?? game.revealedTopCard;
        if (!visibleTop || (!drawTopHovered && !hudTopHovered)) return null;
        return (
          <CardRulesTooltipBox
            cardType={visibleTop.type}
            open
            className="match3d-topcard-tooltip"
          />
        );
      })()}

      <div className="match3d-hud-bar">
        <div className="match3d-hud-pills">
          <span
            className={`match3d-hud-pill ${game.topDeckFaceUp ? 'danger' : isLowDeck ? 'warn' : ''}`}
            onMouseEnter={() => {
              if (game.topDeckFaceUp ?? game.revealedTopCard) setHudTopHovered(true);
            }}
            onMouseLeave={() => setHudTopHovered(false)}
          >
            <span className="hud-label-full">
              {game.topDeckFaceUp
                ? `🔥 ${getCardName('imploding', cardNameStyle)} (NGỬA) · ${game.deckCount} lá`
                : game.revealedTopCard
                  ? `🔭 Đỉnh${game.revealedTopCard.type === 'imploding' && !game.revealedTopCard.faceUp ? ' (Úp)' : ''}: ${getCardName(game.revealedTopCard.type, cardNameStyle)} · ${game.deckCount} lá`
                  : isScenic3DTheme(theme) ? `🂠 Chồng rút: ${game.deckCount} lá` : `⚱️ Đan lô: ${game.deckCount} lá`}
            </span>
            <span className="hud-label-short">
              {game.topDeckFaceUp
                ? `🔥 NGỬA · ${game.deckCount}`
                : game.revealedTopCard
                  ? `🔭 ${getCardName(game.revealedTopCard.type, cardNameStyle)} · ${game.deckCount}`
                  : isScenic3DTheme(theme) ? `🂠 ${game.deckCount}` : `⚱️ ${game.deckCount}`}
            </span>
          </span>
          <button
            type="button"
            className="match3d-hud-pill match3d-hud-pill-btn"
            onClick={onOpenDiscard}
            title="Bấm để xem toàn bộ lá bài trong chồng bỏ"
          >
            <span className="hud-label-full">
              {isScenic3DTheme(theme) ? '🃏 Chồng bỏ' : '🗡️ Giá kiếm'}: {topDiscard ? getCardName(topDiscard.type, cardNameStyle) : 'Trống'} ({game.discard.length})
            </span>
            <span className="hud-label-short">
              {isScenic3DTheme(theme) ? '🃏' : '🗡️'} Bỏ ({game.discard.length})
            </span>
          </button>
          {showPerfHud && (
            <span className="match3d-hud-pill" title="Tốc độ khung hình thực tế & tầng chất lượng 3D">
              📊{' '}
              {perfSample
                ? `${perfSample.fps} FPS · ${
                    perfSample.tier === 'high' ? 'Cao' : perfSample.tier === 'medium' ? 'TB' : 'Thấp'
                  } · ${perfSample.drawCalls}c`
                : 'Đang đo…'}
            </span>
          )}
        </div>

        <div className="match3d-hud-actions">
          {cameraRotated && (
            <button
              type="button"
              className="btn btn-sm match3d-reset-orbit-btn"
              onClick={() => controllerRef.current?.resetCameraOrbit()}
              title="Đưa góc camera 3D về mặc định (kéo giữ bàn chơi để xoay 360°)"
            >
              ↺ <span className="hud-label-full">Góc gốc</span>
            </button>
          )}

          <div ref={toolsWrapRef} className="match3d-tools-wrap">
            <button
              type="button"
              className={`btn btn-sm ${showToolsMenu ? 'btn-primary' : ''}`}
              aria-expanded={showToolsMenu}
              aria-haspopup="menu"
              aria-label="Mở tùy chọn võ đài 3D"
              onClick={() => setShowToolsMenu((v) => !v)}
              title={`Cài đặt Nhạc Synth, QTE và Thử ${ALL_CARD_TYPES.length} Skill`}
            >
              🎛️ 3D
            </button>

            {showToolsMenu && (
              <div className="match3d-tools-popover" role="menu" aria-label="Tùy chọn võ đài 3D">
                <button
                  type="button"
                  role="menuitem"
                  className={`btn btn-sm ${musicEnabled && !muted ? 'btn-primary' : ''}`}
                  disabled={muted}
                  onClick={() => setMusicEnabled((v) => !v)}
                >
                  {muted
                    ? '🔇 Đang tắt tiếng toàn app'
                    : musicEnabled
                      ? '🎹 Nhạc Synth 3D: Bật'
                      : '🎹 Nhạc Synth 3D: Tắt'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`btn btn-sm ${qteEnabled ? 'btn-primary' : ''}`}
                  onClick={() => setQteEnabled((v) => !v)}
                >
                  {qteEnabled ? '⚡ QTE Võ đài: Bật' : '⚡ QTE Võ đài: Tắt'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`btn btn-sm ${showPerfHud ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setShowPerfHud((v) => {
                      if (v) setPerfSample(null);
                      return !v;
                    });
                  }}
                >
                  {showPerfHud ? '📊 Hiện FPS: Bật' : '📊 Hiện FPS: Tắt'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="btn btn-sm"
                  onClick={() => {
                    setShowToolsMenu(false);
                    onOpenDiscard?.();
                  }}
                >
                  🃏 Xem chồng bỏ ({game.discard.length} lá)
                </button>
                {cameraRotated && (
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-sm match3d-reset-orbit-btn"
                    onClick={() => {
                      setShowToolsMenu(false);
                      controllerRef.current?.resetCameraOrbit();
                    }}
                  >
                    ↺ Đặt lại góc nhìn 3D
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="btn btn-sm"
                  onClick={() => {
                    setShowToolsMenu(false);
                    onOpenSidebarTools?.();
                  }}
                >
                  ⚔️ Thử {ALL_CARD_TYPES.length} Skill &amp; Môi Trường
                </button>
              </div>
            )}
          </div>

          {canDraw && (
            <span className="match3d-hud-pill draw-turn-hint">
              {game.turnsRemaining > 1
                ? `⚡ Bạn còn ${game.turnsRemaining} lượt · Rút để qua 1 lượt`
                : 'Rút bài để kết thúc lượt'}
            </span>
          )}

          <button
            type="button"
            data-pile="draw"
            className={`btn btn-sm ${canDraw ? 'btn-primary match3d-draw-btn' : ''}`}
            disabled={!canDraw}
            onClick={onDraw}
            title={canDraw ? 'Rút một lá từ chồng bài trên bàn' : 'Chờ tới lượt rút'}
          >
            {game.topDeckFaceUp ? '🔥 Rút ngay' : isScenic3DTheme(theme) ? 'Rút bài' : '⚱️ Rút đan'}
          </button>
        </div>
      </div>
    </div>
  );
});

export default Match3DStage;
