import { useState } from 'react';
import { CARD_DEFINITIONS } from '../shared/cardRoles.ts';
import { CARD_CATALOG } from '../shared/cards.ts';
import type { Card, ExpansionId } from '../shared/types.ts';
import { CARD_CLASSIC_VI_NAMES, getCardName, useCardNameStyle } from './cardNaming.ts';
import { CARD_ROLE_LABELS, CardZoomModal, PlayingCard } from './CardVisual.tsx';
import { getEnvironmentTheme } from './environmentThemes.ts';
import { useModalDialog } from './useModalDialog.ts';

interface CardLibraryModalProps {
  open: boolean;
  onClose: () => void;
}

type ExpansionFilter = 'all' | ExpansionId;

const EXPANSION_ORDER: readonly ExpansionId[] = [
  'base',
  'imploding',
  'streaking',
  'barking',
  'zombie',
  'custom',
  'trap',
  'noDefuse',
  'lowHand',
  'ritual',
  'gamble',
  'environment',
  'dawn',
  'dusk',
];

const EXPANSION_LABELS: Record<ExpansionId, string> = {
  base: 'Bản gốc',
  imploding: 'Imploding Kittens',
  streaking: 'Streaking Kittens',
  barking: 'Barking Kittens',
  zombie: 'Zombie Kittens',
  custom: 'Võ Lâm Custom',
  trap: 'Bẫy Rút',
  noDefuse: 'Tuyệt Cảnh',
  lowHand: 'Tàn Thủ',
  ritual: 'Nghi Thức',
  gamble: 'Đỏ Đen',
  environment: 'Môi Trường',
  dawn: 'Hửng Đông',
  dusk: 'Chạng Vạng',
};

export function CardLibraryModal({ open, onClose }: CardLibraryModalProps) {
  const [filter, setFilter] = useState<ExpansionFilter>('all');
  const [query, setQuery] = useState('');
  const [zoomCard, setZoomCard] = useState<Card | null>(null);
  const [nameStyle, setNameStyle] = useCardNameStyle();
  const boxRef = useModalDialog(open && !zoomCard, onClose);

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
    <>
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

          <div className="library-controls">
            <input
              className="input library-search-input"
              placeholder="Tìm tên lá bài hoặc hiệu ứng..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="library-filter-rail" role="tablist" aria-label="Lọc theo gói mở rộng">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : ''}`}
                onClick={() => setFilter('all')}
              >
                Tất cả ({CARD_CATALOG.length})
              </button>
              {EXPANSION_ORDER.map((exp) => {
                const count = CARD_CATALOG.filter((e) => e.expansion === exp).length;
                return (
                  <button
                    key={exp}
                    type="button"
                    role="tab"
                    aria-selected={filter === exp}
                    className={`btn btn-sm ${filter === exp ? 'btn-primary' : ''}`}
                    onClick={() => setFilter(exp)}
                  >
                    {EXPANSION_LABELS[exp]} ({count})
                  </button>
                );
              })}
            </div>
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
                const def = CARD_DEFINITIONS[entry.type];
                const envTheme = getEnvironmentTheme(entry.type);
                return (
                  <div key={entry.type} className="library-card-item">
                    <PlayingCard
                      card={{ id: -(idx + 1), type: entry.type }}
                      compact
                      onClick={() => setZoomCard({ id: -(idx + 1), type: entry.type })}
                    />
                    <div className="library-card-info">
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <strong>{getCardName(entry.type, nameStyle)}</strong>
                        <span className="badge" style={{ marginLeft: 0 }}>
                          SL: {entry.count}
                        </span>
                      </div>
                      <div className="library-en">
                        {CARD_ROLE_LABELS[entry.type]} · {EXPANSION_LABELS[entry.expansion]}
                      </div>
                      <p className="library-detail">{def.tooltipRules[0]}</p>
                      {def.tooltipRules.length > 1 && (
                        <p className="library-note">↳ {def.tooltipRules[1]}</p>
                      )}
                      {def.tags.length > 0 && (
                        <div className="card-tooltip-tags">
                          {def.tags.map((tag) => (
                            <span key={tag} className="card-tooltip-tag">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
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
      <CardZoomModal card={zoomCard} onClose={() => setZoomCard(null)} />
    </>
  );
}
