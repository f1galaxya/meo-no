import { useEffect, useState } from 'react';
import {
  formatBytesCompact,
  isValidServerUrl,
  type DesktopBridge,
  type DesktopUpdateStatus,
  type PcDownloadInfo,
} from './desktop.ts';

export function DesktopPromptModal({
  open,
  onClose,
  onChooseWeb,
  info,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onChooseWeb: () => void;
  info: PcDownloadInfo | null;
  loading: boolean;
}) {
  if (!open) return null;

  const sizeLabel = formatBytesCompact(info?.sizeBytes ?? null);
  const canDownload = Boolean(info?.available && info?.downloadUrl);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-choice-title"
      onClick={onClose}
    >
      <div
        className="modal-box desktop-choice-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="desktop-choice-title">Chọn cách chơi Mèo Nổ Võ Lâm</h2>
            <p className="desktop-choice-sub">
              Chơi ngay trên trình duyệt hoặc cài bản App PC Windows để khóa GPU tối ưu FPS.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            ✕
          </button>
        </div>

        <div className="desktop-choice-grid">
          <div className="desktop-choice-card desktop-choice-card--featured">
            <div className="desktop-choice-head">
              <h3>🖥️ Tải App PC (Windows .exe)</h3>
              <span className="desktop-badge">FPS Mượt Nhất</span>
            </div>
            <ul className="desktop-choice-list">
              <li>Mở khóa phần cứng GPU (Direct3D 11 / WebGL) &amp; tắt giảm nhịp nền.</li>
              <li>Gói sẵn toàn bộ ảnh bài, 3D, nhạc nền &amp; 152 SFX trên ổ cứng — vào bàn tức thì.</li>
              <li>Chơi Offline với Bot, lập phòng LAN cùng Wi-Fi, hoặc nối Server Online.</li>
            </ul>
            <div className="desktop-choice-foot">
              {loading ? (
                <button type="button" className="btn btn-primary" disabled>
                  Đang kiểm tra bộ cài…
                </button>
              ) : canDownload ? (
                <a
                  href={info!.downloadUrl!}
                  download={info?.filename ?? 'Meo-No-Vo-Lam-Setup.exe'}
                  className="btn btn-primary desktop-download-link"
                >
                  ⬇️ Tải bộ cài Windows {sizeLabel ? `(${sizeLabel})` : ''}
                </a>
              ) : (
                <button type="button" className="btn btn-primary" disabled>
                  Chưa có bộ cài .exe trên server
                </button>
              )}
              <p className="desktop-choice-note">
                {canDownload
                  ? 'Nếu Windows SmartScreen hỏi, chọn More info → Run anyway để cài đặt.'
                  : 'Chủ server cần chạy `npm run desktop:build` hoặc cấu hình PC_DOWNLOAD_URL.'}
              </p>
            </div>
          </div>

          <div className="desktop-choice-card">
            <div className="desktop-choice-head">
              <h3>🌐 Giữ chơi trên Web</h3>
              <span className="desktop-badge desktop-badge--muted">Tức Thì</span>
            </div>
            <ul className="desktop-choice-list">
              <li>Không cần tải về hay cài đặt, chơi được cả trên điện thoại lẫn máy tính.</li>
              <li>Gửi link phòng cho bạn bè bấm vào là chơi chung ngay.</li>
              <li>Luôn chạy phiên bản mới nhất mỗi khi tải lại trang.</li>
            </ul>
            <div className="desktop-choice-foot">
              <button type="button" className="btn" onClick={onChooseWeb}>
                Tiếp tục chơi trên Web
              </button>
              <p className="desktop-choice-note">
                Bạn vẫn có thể bấm nút “🖥️ Tải App PC” trên thanh trên cùng bất cứ lúc nào.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DesktopServerModal({
  open,
  onClose,
  bridge,
  currentUrl,
  onApplyServerUrl,
  updateStatus,
  onCheckUpdate,
  onDownloadUpdate,
  onInstallUpdate,
}: {
  open: boolean;
  onClose: () => void;
  bridge: DesktopBridge;
  currentUrl: string;
  onApplyServerUrl: (nextUrl: string) => void;
  updateStatus: DesktopUpdateStatus | null;
  onCheckUpdate: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}) {
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(currentUrl);
      setFormError(null);
      setCopiedUrl(null);
    }
  }, [open, currentUrl]);

  if (!open) return null;

  const isLocal = !currentUrl;

  function handleUseLocal() {
    setFormError(null);
    onApplyServerUrl('');
    onClose();
  }

  function handleConnectOnline(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = urlInput.trim().replace(/\/+$/, '');
    if (!isValidServerUrl(cleaned)) {
      setFormError('Vui lòng nhập URL hợp lệ bắt đầu bằng http:// hoặc https://');
      return;
    }
    setFormError(null);
    onApplyServerUrl(cleaned);
    onClose();
  }

  function handleCopyLan(url: string) {
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    });
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-server-title"
      onClick={onClose}
    >
      <div
        className="modal-box desktop-server-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="desktop-server-title">Máy chủ App PC (v{bridge.version})</h2>
            <p className="desktop-choice-sub">
              Chuyển nhanh giữa Server nội bộ (Offline / LAN) và Server Online.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="desktop-server-box">
          <div className="desktop-server-section">
            <div className="desktop-choice-head">
              <h3>🏠 Offline / LAN (Máy này)</h3>
              {isLocal && <span className="desktop-badge">Đang dùng</span>}
            </div>
            <p className="desktop-choice-note">
              Độ trễ 0ms — chơi đấu Bot không cần mạng, hoặc cho bạn bè chung Wi-Fi vào qua địa chỉ:
            </p>
            {bridge.lanUrls.length > 0 ? (
              <div className="desktop-lan-list">
                {bridge.lanUrls.map((lanUrl) => (
                  <div key={lanUrl} className="desktop-lan-row">
                    <code>{lanUrl}</code>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleCopyLan(lanUrl)}
                    >
                      {copiedUrl === lanUrl ? '✓ Đã chép' : '📋 Chép'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="desktop-choice-note">
                Server nội bộ đang chạy tại <code>{bridge.localServerUrl || 'http://127.0.0.1'}</code>
              </p>
            )}
            <button
              type="button"
              className={`btn ${isLocal ? '' : 'btn-primary'}`}
              onClick={handleUseLocal}
              disabled={isLocal}
            >
              {isLocal ? '✓ Đang kết nối Offline / LAN' : 'Chuyển về Server Offline / LAN'}
            </button>
          </div>

          <form className="desktop-server-section" onSubmit={handleConnectOnline}>
            <div className="desktop-choice-head">
              <h3>🌐 Kết nối Server Online</h3>
              {!isLocal && <span className="desktop-badge">Đang dùng</span>}
            </div>
            <label className="field-label" htmlFor="desktop-online-url">
              Địa chỉ Server (URL web đang chạy game)
            </label>
            <input
              id="desktop-online-url"
              type="url"
              className="input"
              placeholder="https://meo-no.example.com"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            {formError && <p className="desktop-form-error">{formError}</p>}
            <button type="submit" className="btn btn-primary">
              Kết nối Server Online
            </button>
          </form>

          <div className="desktop-server-section">
            <div className="desktop-choice-head">
              <h3>🔄 Cập nhật App PC</h3>
              <span className="desktop-badge desktop-badge--muted">
                v{updateStatus?.currentVersion ?? bridge.version}
              </span>
            </div>
            <p className="desktop-choice-note">
              {updateStatus?.message ?? 'Kiểm tra bản cập nhật mới từ GitHub Releases.'}
            </p>
            {updateStatus?.state === 'downloading' && (
              <div className="desktop-update-bar" role="progressbar" aria-valuenow={updateStatus.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="desktop-update-fill"
                  style={{ width: `${Math.min(100, Math.max(0, updateStatus.percent ?? 0))}%` }}
                />
              </div>
            )}
            {updateStatus?.state === 'available' ? (
              <button type="button" className="btn btn-primary" onClick={onDownloadUpdate}>
                ⬇️ Tải bản v{updateStatus.latestVersion ?? 'mới'}
              </button>
            ) : updateStatus?.state === 'downloaded' ? (
              <button type="button" className="btn btn-update-ready" onClick={onInstallUpdate}>
                🔄 Cài &amp; Khởi động lại
              </button>
            ) : updateStatus?.state === 'downloading' ? (
              <button type="button" className="btn" disabled>
                Đang tải {updateStatus.percent ?? 0}%…
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={onCheckUpdate}
                disabled={updateStatus?.state === 'checking'}
              >
                {updateStatus?.state === 'checking' ? 'Đang kiểm tra…' : '🔍 Kiểm tra cập nhật'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
