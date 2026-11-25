import { describe, expect, it } from 'vitest';
import type { PlayerView } from '../shared/types.ts';
import { computeMatchRecap } from './matchStats.ts';

function makeOverGame(log: string[]): Pick<PlayerView, 'players' | 'deckCount' | 'log' | 'phase'> {
  return {
    deckCount: 3,
    phase: { kind: 'over', winnerId: 'p1' },
    players: [
      {
        id: 'p1',
        name: 'Tuyết Hoa',
        alive: true,
        handCount: 4,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
      {
        id: 'p2',
        name: 'Thanh Long',
        alive: false,
        handCount: 0,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
      {
        id: 'p3',
        name: 'Vô Danh',
        alive: false,
        handCount: 2,
        blind: false,
        markedCards: [],
        towerCount: 0,
        barkingArmed: false,
      },
    ],
    log,
  };
}

describe('computeMatchRecap', () => {
  it('computes winner, elimination counts, and MVP awards from logs', () => {
    const game = makeOverGame([
      'Tuyết Hoa gặp Mèo Nổ và dùng Giải Độc Thần Tán!',
      'Tuyết Hoa gặp Mèo Nổ và dùng Giải Độc Thần Tán!',
      'Thanh Long đánh Không! (lần 1) — 💡 Chặn hành động hiện tại',
      '🕯️ Vô Danh hiến tế 2 lá không phải Nghi Thức để khai mở [Huyết Tế]!',
      'Thanh Long gặp Mèo Nổ và bị loại!',
    ]);

    const recap = computeMatchRecap(game);
    expect(recap.winnerId).toBe('p1');
    expect(recap.winnerName).toBe('Tuyết Hoa');
    expect(recap.eliminatedCount).toBe(2);
    expect(recap.totalPlayers).toBe(3);
    expect(recap.deckRemaining).toBe(3);

    const titles = recap.mvps.map((m) => `${m.title}:${m.playerName}`);
    expect(titles).toContain('Đệ Nhất Cao Thủ:Tuyết Hoa');
    expect(titles).toContain('Thần Gỡ Bom:Tuyết Hoa');
    expect(titles).toContain('Bậc Thầy Phản Chiêu:Thanh Long');
  });

  it('handles overlapping player names cleanly by matching longest name first', () => {
    const game = makeOverGame(['Thanh Long gặp Mèo Nổ và dùng Giải Độc Thần Tán!']);
    game.players[0].name = 'Thanh';
    const recap = computeMatchRecap(game);
    const thanh = recap.playerStats.find((s) => s.id === 'p1')!;
    const thanhLong = recap.playerStats.find((s) => s.id === 'p2')!;
    expect(thanh.defuses).toBe(0);
    expect(thanhLong.defuses).toBe(1);
  });
});
