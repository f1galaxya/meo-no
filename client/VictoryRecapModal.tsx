import { useMemo } from 'react';
import { DEFAULT_AVATAR, type EmoteEvent, type LobbyPlayer } from '../shared/protocol.ts';
import type { PlayerView } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';
import { computeMatchRecap } from './matchStats.ts';

interface VictoryRecapModalProps {
  game: PlayerView;
  players: readonly LobbyPlayer[];
  isHost: boolean;
  nameOf: (id: string) => string;
  onStartNew: () => void;
  onReturnToLobby: () => void;
  onLeave: () => void;
  onEmote: (emote: EmoteEvent['emote']) => void;
}

const QUICK_EMOTES: readonly EmoteEvent['emote'][] = ['😼', '🔥', '😂', '😱'];

export function VictoryRecapModal({
  game,
  players,
  isHost,
  nameOf,
  onStartNew,
  onReturnToLobby,
  onLeave,
  onEmote,
}: VictoryRecapModalProps) {
  const recap = useMemo(() => computeMatchRecap(game, nameOf), [game, nameOf]);
  const winnerAvatar =
    players.find((lp) => lp.id === recap.winnerId)?.avatar ?? DEFAULT_AVATAR;
  const isWinnerSelf = recap.winnerId === game.myId;

  return (
    <div
      className="phase-alert over arena-dialog victory-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Kết quả trận đấu"
    >
      <div className="victory-hero">
        <div className="victory-seal" aria-hidden="true">
          🏆
        </div>
        <Avatar avatar={winnerAvatar} name={recap.winnerName} size="lg" />
        <div className="victory-headline-wrap">
          <div className="victory-kicker">
            {isWinnerSelf ? 'VINH QUANG VÕ LÂM' : 'TRẬN ĐẤU KHÉP LẠI'}
          </div>
          <h3 className="victory-title">{recap.winnerName} — Đệ Nhất Cao Thủ!</h3>
        </div>
      </div>

      <div className="victory-stats-row">
        <span className="victory-stat-pill">
          🐱 Người thắng: <strong>{recap.winnerName}</strong>
        </span>
        <span className="victory-stat-pill">
          💥 Đã loại: <strong>{recap.eliminatedCount}</strong>/{recap.totalPlayers}
        </span>
        <span className="victory-stat-pill">
          🃏 Bài còn lại: <strong>{recap.deckRemaining}</strong>
        </span>
        <span className="victory-stat-pill">
          📜 Diễn biến: <strong>{recap.logCount}</strong> nước
        </span>
      </div>

      {recap.mvps.length > 0 && (
        <div className="victory-mvp-grid" aria-label="Danh hiệu nổi bật">
          {recap.mvps.map((award) => (
            <div key={award.title} className="victory-mvp-card">
              <span className="victory-mvp-icon" aria-hidden="true">
                {award.icon}
              </span>
              <div className="victory-mvp-body">
                <div className="victory-mvp-title">{award.title}</div>
                <div className="victory-mvp-player">
                  <strong>{award.playerName}</strong> · <span>{award.detail}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="victory-actions">
        {isHost ? (
          <>
            <button type="button" className="btn btn-primary" onClick={onStartNew}>
              ⚔️ Chơi ván mới
            </button>
            <button type="button" className="btn" onClick={onReturnToLobby}>
              🏯 Về phòng chờ
            </button>
          </>
        ) : (
          <>
            <span className="victory-waiting-note">
              🏯 Đang chờ chủ phòng mở ván mới...
            </span>
            <div className="victory-quick-emotes" role="group" aria-label="Biểu cảm nhanh">
              {QUICK_EMOTES.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="btn btn-sm"
                  aria-label={`Gửi biểu cảm ${em}`}
                  onClick={() => onEmote(em)}
                >
                  {em}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-sm" onClick={onLeave}>
              🚪 Rời phòng
            </button>
          </>
        )}
      </div>
    </div>
  );
}
