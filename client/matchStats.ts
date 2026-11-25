import type { PlayerView } from '../shared/types.ts';

export interface PlayerRecapStat {
  id: string;
  name: string;
  alive: boolean;
  remainingCards: number;
  defuses: number;
  nopes: number;
  gambles: number;
  ritualsOrEnvs: number;
}

export interface MvpAward {
  icon: string;
  title: string;
  playerId: string;
  playerName: string;
  detail: string;
}

export interface MatchRecap {
  winnerId: string;
  winnerName: string;
  eliminatedCount: number;
  totalPlayers: number;
  deckRemaining: number;
  logCount: number;
  playerStats: PlayerRecapStat[];
  mvps: MvpAward[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickLeader(
  rows: readonly PlayerRecapStat[],
  selector: (row: PlayerRecapStat) => number,
): PlayerRecapStat | undefined {
  let best: PlayerRecapStat | undefined;
  let bestVal = 0;
  for (const row of rows) {
    const val = selector(row);
    if (val > bestVal) {
      bestVal = val;
      best = row;
    }
  }
  return best;
}

/**
 * Computes end-of-match MVP awards and per-player highlight counters from `PlayerView.log`
 * and final player statuses without requiring any server schema changes.
 */
export function computeMatchRecap(
  game: Pick<PlayerView, 'players' | 'deckCount' | 'log' | 'phase'>,
  nameOf: (id: string) => string = (id) =>
    game.players.find((p) => p.id === id)?.name ?? id,
): MatchRecap {
  const winnerId =
    game.phase.kind === 'over'
      ? game.phase.winnerId
      : (game.players.find((p) => p.alive)?.id ?? game.players[0]?.id ?? '');

  const statsMap = new Map<string, PlayerRecapStat>();
  for (const p of game.players) {
    statsMap.set(p.id, {
      id: p.id,
      name: nameOf(p.id),
      alive: p.alive,
      remainingCards: p.handCount,
      defuses: 0,
      nopes: 0,
      gambles: 0,
      ritualsOrEnvs: 0,
    });
  }

  const orderedByNameLen = [...statsMap.values()].sort(
    (a, b) => b.name.length - a.name.length,
  );
  const nameMatchers = orderedByNameLen.map((stat) => ({
    stat,
    re: new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(stat.name)}(?=$|[^\\p{L}\\p{N}])`, 'u'),
  }));

  for (const rawLine of game.log) {
    const line = rawLine.trim();
    if (!line) continue;

    // Actor is consistently the first matching player name mentioned in the log sentence.
    let actorStat: PlayerRecapStat | undefined;
    let earliestIdx = Number.POSITIVE_INFINITY;
    for (const { stat, re } of nameMatchers) {
      const m = re.exec(line);
      if (m && m.index < earliestIdx) {
        earliestIdx = m.index;
        actorStat = stat;
      }
    }
    if (!actorStat) continue;

    const lower = line.toLowerCase();
    if (
      (lower.includes('gặp mèo nổ') && lower.includes('dùng')) ||
      lower.includes('hóa giải mèo nổ') ||
      lower.includes('miễn tử trước mèo nổ') ||
      lower.includes('ra ngửa — thoát chết') ||
      lower.includes('mượn gỡ bom')
    ) {
      actorStat.defuses += 1;
    } else if (
      lower.includes('(lần ') ||
      lower.includes('phản ngược chiêu') ||
      lower.includes('hủy pha gỡ bom')
    ) {
      actorStat.nopes += 1;
    } else if (
      lower.includes('tung ra ') ||
      lower.includes('tung ') && lower.includes('đại cược') ||
      lower.includes('hào đổ') ||
      lower.includes('xúc xắc') ||
      lower.includes('đổ cược') ||
      lower.includes('oẳn tù tì')
    ) {
      actorStat.gambles += 1;
    } else if (
      lower.includes('hiến tế') ||
      lower.includes('khai mở') ||
      lower.includes('trận pháp môi trường') ||
      lower.includes('thu hồi') && lower.includes('nghi thức')
    ) {
      actorStat.ritualsOrEnvs += 1;
    }
  }

  const playerStats = [...statsMap.values()];
  const mvps: MvpAward[] = [
    {
      icon: '🏆',
      title: 'Đệ Nhất Cao Thủ',
      playerId: winnerId,
      playerName: nameOf(winnerId),
      detail: 'Sống sót cuối cùng',
    },
  ];

  const topDefuser = pickLeader(playerStats, (r) => r.defuses);
  if (topDefuser) {
    mvps.push({
      icon: '🛡️',
      title: 'Thần Gỡ Bom',
      playerId: topDefuser.id,
      playerName: topDefuser.name,
      detail: `${topDefuser.defuses} lần thoát hiểm`,
    });
  }

  const topNoper = pickLeader(playerStats, (r) => r.nopes);
  if (topNoper) {
    mvps.push({
      icon: '🚫',
      title: 'Bậc Thầy Phản Chiêu',
      playerId: topNoper.id,
      playerName: topNoper.name,
      detail: `${topNoper.nopes} pha chặn / phản đòn`,
    });
  } else {
    const topMystic = pickLeader(playerStats, (r) => r.ritualsOrEnvs + r.gambles);
    if (topMystic) {
      mvps.push({
        icon: '🕯️',
        title: 'Bậc Thầy Pháp Trận',
        playerId: topMystic.id,
        playerName: topMystic.name,
        detail: `${topMystic.ritualsOrEnvs + topMystic.gambles} chiêu đặc biệt`,
      });
    }
  }

  return {
    winnerId,
    winnerName: nameOf(winnerId),
    eliminatedCount: game.players.filter((p) => !p.alive).length,
    totalPlayers: game.players.length,
    deckRemaining: game.deckCount,
    logCount: game.log.length,
    playerStats,
    mvps,
  };
}
