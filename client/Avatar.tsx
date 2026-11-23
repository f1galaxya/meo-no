import { useRef, useState } from 'react';
import { DEFAULT_AVATAR, PRESET_AVATARS } from '../shared/protocol.ts';

interface AvatarProps {
  avatar: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ avatar, name, size = 'md' }: AvatarProps) {
  const preset = PRESET_AVATARS.find((p) => p.id === avatar);
  if (avatar.startsWith('data:image/')) {
    return (
      <img
        className={`avatar-circle avatar-${size}`}
        src={avatar}
        alt={`Avatar của ${name}`}
      />
    );
  }
  const resolved = preset ?? PRESET_AVATARS.find((p) => p.id === DEFAULT_AVATAR)!;
  return (
    <span
      className={`avatar-circle avatar-${size}`}
      style={{ background: resolved.bg }}
      title={name}
      aria-label={name}
    >
      {resolved.emoji}
    </span>
  );
}

interface AvatarPickerProps {
  value: string;
  onChange: (nextAvatar: string) => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh'));
      el.src = objectUrl;
    });

    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh');
    }

    const minSide = Math.min(img.width, img.height);
    const sx = Math.floor((img.width - minSide) / 2);
    const sy = Math.floor((img.height - minSide) / 2);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp') && webp.length <= 32_000) {
      return webp;
    }
    const jpeg = canvas.toDataURL('image/jpeg', 0.78);
    if (jpeg.length <= 32_000) {
      return jpeg;
    }
    const smallJpeg = canvas.toDataURL('image/jpeg', 0.5);
    if (smallJpeg.length <= 32_000) {
      return smallJpeg;
    }
    throw new Error('Ảnh quá lớn sau khi nén');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Lỗi tải ảnh');
    }
  }

  const isCustom = value.startsWith('data:image/');

  return (
    <div className="avatar-picker">
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <div className="row-wrap">
          <Avatar avatar={value} name="Ảnh đại diện hiện tại" size="lg" />
          <div>
            <div style={{ fontWeight: 600 }}>Ảnh đại diện</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
              Chọn biểu tượng có sẵn hoặc tải ảnh từ máy
            </div>
          </div>
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => inputRef.current?.click()}
          >
            📷 Tải ảnh từ máy
          </button>
        </div>
      </div>

      <div className="avatar-presets">
        {PRESET_AVATARS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`avatar-preset-btn ${value === preset.id ? 'selected' : ''}`}
            style={{ background: preset.bg }}
            title={preset.label}
            onClick={() => {
              setUploadError(null);
              onChange(preset.id);
            }}
          >
            {preset.emoji}
          </button>
        ))}
        {isCustom && (
          <span className="badge" style={{ marginLeft: 0 }}>
            Đang dùng ảnh riêng
          </span>
        )}
      </div>

      {uploadError && (
        <div style={{ color: '#fca5a5', fontSize: '0.85rem', marginTop: 6 }}>
          {uploadError}
        </div>
      )}
    </div>
  );
}
