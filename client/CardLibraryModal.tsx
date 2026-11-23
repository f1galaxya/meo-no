import { useState } from 'react';
import { CARD_CATALOG } from '../shared/cards.ts';
import { CARD_CLASSIC_VI_NAMES, getCardName, useCardNameStyle } from './cardNaming.ts';
import { CARD_ROLE_LABELS, PlayingCard } from './CardVisual.tsx';
import { getEnvironmentTheme } from './environmentThemes.ts';
import { useModalDialog } from './useModalDialog.ts';

interface CardLibraryModalProps {
  open: boolean;
  onClose: () => void;
}

type ExpansionFilter =
  | 'all'
  | 'base'
  | 'imploding'
  | 'streaking'
  | 'barking'
  | 'zombie'
  | 'custom';

const EXPANSION_LABELS: Record<Exclude<ExpansionFilter, 'all'>, string> = {
  base: 'Bản gốc',
  imploding: 'Imploding Kittens',
  streaking: 'Streaking Kittens',
  barking: 'Barking Kittens',
  zombie: 'Zombie Kittens',
  custom: 'Võ Lâm Custom (44)',
};

export function CardLibraryModal({ open, onClose }: CardLibraryModalProps) {
  const [filter, setFilter] = useState<ExpansionFilter>('all');
  const [query, setQuery] = useState('');
  const [nameStyle, setNameStyle] = useCardNameStyle();
  const boxRef = useModalDialog(open, onClose);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const entries = CARD_CATALOG.filter((entry) => {
    if (filter !== 'all' && entry.expansion !== filter) return false;
    if (!q) return true;
    const roleLabel = CARD_ROLE_LABELS[entry.type].toLowerCase();
    return (
      entry.name.toLowerCase().includes(q) ||
      CARD_CLASSIC_VI_NAMES[entry.type].toLowerCase().includes(q) ||
      roleLabel.includes(q) ||
      entry.englishName.toLowerCase().includes(q) ||
      entry.detail.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-library-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={boxRef} className="modal-box" tabIndex={-1}>
        <div className="modal-header">
          <h2 id="card-library-title" style={{ margin: 0 }}>
            📚 Thư viện bài ({entries.length})
          </h2>
          <div className="row-wrap" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setNameStyle(nameStyle === 'wuxia' ? 'classic' : 'wuxia')}
              title="Đổi kiểu tên lá bài giữa Võ Lâm và Mèo Nổ Cơ Bản"
            >
              🏷️ Tên: {nameStyle === 'classic' ? 'Mèo Nổ Cơ Bản' : 'Võ Lâm'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="Đóng thư viện bài"
              onClick={onClose}
            >
              Đóng
            </button>
          </div>
        </div>

        <div className="row-wrap" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('all')}
          >
            Tất cả ({CARD_CATALOG.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'base' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('base')}
          >
            Bản gốc (13)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'imploding' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('imploding')}
          >
            Imploding (6)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'streaking' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('streaking')}
          >
            Streaking (9)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'barking' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('barking')}
          >
            Barking (7)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'zombie' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('zombie')}
          >
            Zombie (7)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filter === 'custom' ? 'btn-primary' : ''}`}
            onClick={() => setFilter('custom')}
          >
            Võ Lâm Custom (44)
          </button>
          <input
            className="input"
            style={{ flex: 1, minWidth: 160 }}
            placeholder="Tìm tên lá bài hoặc hiệu ứng..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {entries.length === 0 ? (
          <div className="library-empty-state">
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              Không tìm thấy lá bài nào khớp với &ldquo;{query.trim()}&rdquo;.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <div className="library-grid">
            {entries.map((entry, idx) => {
              const envTheme = getEnvironmentTheme(entry.type);
              return (
                <div key={entry.type} className="library-card-item">
                  <PlayingCard card={{ id: -(idx + 1), type: entry.type }} compact />
                  <div className="library-card-info">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <strong>{getCardName(entry.type, nameStyle)}</strong>
                      <span className="badge" style={{ marginLeft: 0 }}>
                        SL: {entry.count}
                      </span>
                    </div>
                    <div className="library-en">
                      {CARD_ROLE_LABELS[entry.type]} ·{' '}
                      {nameStyle === 'classic' ? entry.name : entry.englishName} ·{' '}
                      {EXPANSION_LABELS[entry.expansion]}
                    </div>
                    <p className="library-detail">{entry.detail}</p>
                    {envTheme && (
                      <div className="env-library-preview">
                        <img src={envTheme.imageUrl} alt={envTheme.label} loading="lazy" />
                        <span>✨ {envTheme.fxDescription}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
