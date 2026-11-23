import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createCardCanvasDataUrl,
  STAGE_CARD_MAP,
  STAGE_CARDS,
  type StageCardId,
} from './stage3d/cards3d.ts';
import { Stage3DController, type Stage3DSnapshot } from './stage3d/scene3d.ts';
import { useModalDialog } from './useModalDialog.ts';

interface Stage3DModalProps {
  initialMuted?: boolean;
  onClose: () => void;
}

const THEME_KEY = 'meo-no:stage3d-light';

function loadLightPref(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === '1';
  } catch {
    return false;
  }
}

export default function Stage3DModal({
  initialMuted = false,
  onClose,
}: Stage3DModalProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<Stage3DController | null>(null);
  const modalRef = useModalDialog(true, onClose);

  const [lightMode, setLightMode] = useState<boolean>(loadLightPref);
  const [muted, setMuted] = useState<boolean>(initialMuted);
  const [musicOn, setMusicOn] = useState<boolean>(!initialMuted);
  const [snapshot, setSnapshot] = useState<Stage3DSnapshot>({
    activeCatIndex: 0,
    activeCatName: 'Cam Béo',
    caption: 'Chọn một lá bài bên dưới để xem hoạt ảnh 3D Pixar!',
    activeCardId: null,
    nopeBanner: null,
    hourglassSec: null,
    busy: false,
  });

  const thumbUrls = useMemo(() => {
    const map = new Map<StageCardId, string>();
    for (const card of STAGE_CARDS) {
      map.set(card.id, createCardCanvasDataUrl(card));
    }
    return map;
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ctrl = new Stage3DController(host, {
      onStateChange: (next) => setSnapshot(next),
    });
    ctrlRef.current = ctrl;
    ctrl.setLightMode(lightMode);
    ctrl.setMuted(muted);
    ctrl.setMusicEnabled(musicOn);

    return () => {
      ctrl.dispose();
      ctrlRef.current = null;
    };
    // Run once on mount; lightMode/muted/musicOn sync via dedicated effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    ctrlRef.current?.setLightMode(lightMode);
    try {
      localStorage.setItem(THEME_KEY, lightMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [lightMode]);

  useEffect(() => {
    ctrlRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    ctrlRef.current?.setMusicEnabled(musicOn);
  }, [musicOn]);

  const activeCardDef = snapshot.activeCardId
    ? STAGE_CARD_MAP[snapshot.activeCardId]
    : null;
  const activeThumb = snapshot.activeCardId
    ? thumbUrls.get(snapshot.activeCardId)
    : undefined;

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      className={`stage3d-backdrop ${lightMode ? 'stage3d-light' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Demo Sân khấu 3D Mèo Nổ Pixar"
    >
      <div ref={hostRef} className="stage3d-canvas-host" />

      <header className="stage3d-topbar">
        <div className="stage3d-cluster">
          <span className="stage3d-brand">🎬 Sân khấu 3D Mèo Nổ</span>
          <span className="stage3d-cat-pill">
            🐱 Lượt: <strong>{snapshot.activeCatName}</strong>
          </span>
          {snapshot.hourglassSec !== null && (
            <span className="stage3d-timer-pill">
              ⏳ {snapshot.hourglassSec}s
            </span>
          )}
        </div>

        <div className="stage3d-cluster">
          <button
            type="button"
            className={`btn btn-sm ${musicOn && !muted ? 'btn-primary' : ''}`}
            onClick={() => setMusicOn((m) => !m)}
            title="Bật hoặc tắt nhạc nền hồi hộp"
          >
            🎵 {musicOn ? 'Nhạc: Bật' : 'Nhạc: Tắt'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setMuted((m) => !m)}
            title="Bật hoặc tắt toàn bộ âm thanh"
          >
            {muted ? '🔇 Tắt tiếng' : '🔊 Âm thanh'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setLightMode((v) => !v)}
            title="Chuyển giao diện sáng / tối"
          >
            {lightMode ? '☀️ Sáng' : '🌙 Tối'}
          </button>
          <button type="button" className="btn btn-sm btn-danger" onClick={onClose}>
            ✕ Đóng 3D
          </button>
        </div>
      </header>

      <div className="stage3d-caption-bar">
        {activeThumb && activeCardDef && (
          <img
            src={activeThumb}
            alt={activeCardDef.name}
            className="stage3d-card-thumb"
          />
        )}
        <div className="stage3d-caption-text">{snapshot.caption}</div>
      </div>

      {snapshot.nopeBanner && (
        <div key={snapshot.nopeBanner.key} className="stage3d-nope-pop">
          {snapshot.nopeBanner.count > 1
            ? `🚫 NOPE ×${snapshot.nopeBanner.count}! ĐÁNH LỘN!`
            : '🚫 NOPE!'}
        </div>
      )}

      <div className="stage3d-dock">
        <div className="stage3d-cards-scroll">
          {STAGE_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className={`stage3d-card-btn cat-${card.category} ${
                snapshot.activeCardId === card.id ? 'active' : ''
              }`}
              title={card.shortDesc}
              onClick={() => ctrlRef.current?.playCard(card.id)}
            >
              <span className="stage3d-card-icon">{card.icon}</span>
              <span className="stage3d-card-name">{card.name}</span>
            </button>
          ))}
        </div>

        <div className="stage3d-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => ctrlRef.current?.nextCat()}
          >
            ➡️ Mèo kế tiếp
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => ctrlRef.current?.reset()}
          >
            🔄 Reset
          </button>
        </div>
      </div>
    </div>
  );
}
