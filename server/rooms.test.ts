import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../shared/engine.ts';
import {
  DEFAULT_AVATAR,
  EMOTES,
  PRESET_AVATARS,
  type Ack,
  type ChatMessage,
  type ClientToServerEvents,
  type EmoteEvent,
  type PublicRoomSummary,
  type RoomView,
  type ServerToClientEvents,
} from '../shared/protocol.ts';
import { createServerApp, parseAction } from './index.ts';
import { RoomManager, validateAvatar } from './rooms.ts';

function createHarness(
  options: {
    nopeWindowMs?: number;
    emoteCooldownMs?: number;
    chatCooldownMs?: number;
    botThinkDelayMs?: number;
    seed?: () => number;
  } = {},
) {
  const views = new Map<string, RoomView[]>();
  const emotes: Array<{ socketId: string; event: EmoteEvent }> = [];
  const chats: Array<{ socketId: string; message: ChatMessage }> = [];
  const roomLists: PublicRoomSummary[][] = [];
  let clock = 1_000_000;

  const manager = new RoomManager({
    nopeWindowMs: options.nopeWindowMs,
    emoteCooldownMs: options.emoteCooldownMs ?? 600,
    chatCooldownMs: options.chatCooldownMs ?? 400,
    botThinkDelayMs: options.botThinkDelayMs ?? 20,
    now: () => clock,
    seed: options.seed ?? (() => 42),
    onBroadcast: (socketId, view) => {
      const list = views.get(socketId) ?? [];
      list.push(view);
      views.set(socketId, list);
    },
    onEmote: (socketId, event) => {
      emotes.push({ socketId, event });
    },
    onChat: (socketId, message) => {
      chats.push({ socketId, message });
    },
    onRoomsChange: (list) => {
      roomLists.push(list);
    },
  });

  return {
    manager,
    emotes,
    roomLists,
    chats,
    advanceClock: (ms: number) => {
      clock += ms;
    },
    latest: (socketId: string): RoomView | undefined => {
      const list = views.get(socketId);
      return list?.[list.length - 1];
    },
    allViews: (socketId: string): RoomView[] => views.get(socketId) ?? [],
  };
}

function findSeedForNopeTest(): number {
  const players = [
    { id: '1', name: 'P1' },
    { id: '2', name: 'P2' },
  ];
  for (let s = 1; s < 50000; s++) {
    const g = createGame(players, s, {
      expansions: {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        custom: false,
        lowHand: false,
        noDefuse: false,
        ritual: false,
        trap: false,
        gamble: false,
        environment: false,
      },
    });
    const p1Skip = g.players[0].hand.filter((c) => c.type === 'skip');
    const p2Nope = g.players[1].hand.find((c) => c.type === 'nope');
    if (p1Skip.length >= 2 && p2Nope) {
      return s;
    }
  }
  throw new Error('Could not find deterministic seed');
}

describe('RoomManager lifecycle & privacy', () => {
  const managers: RoomManager[] = [];

  afterEach(() => {
    vi.useRealTimers();
    while (managers.length > 0) {
      managers.pop()!.dispose();
    }
  });

  it('handles create, join up to 5, rejects 6th and mid-game join, transfers host, deletes empty room', () => {
    const h = createHarness();
    managers.push(h.manager);

    expect(h.manager.createRoom('s1', '   ').ok).toBe(false);
    expect(h.manager.createRoom('s1', 'A'.repeat(21)).ok).toBe(false);

    const created = h.manager.createRoom('s1', 'An');
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error(created.error);

    const { code, token } = created.data;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(JSON.stringify(h.latest('s1'))).not.toContain(token);

    for (let i = 2; i <= 5; i++) {
      const joined = h.manager.joinRoom(`s${i}`, code.toLowerCase(), `P${i}`);
      expect(joined.ok).toBe(true);
    }

    const sixth = h.manager.joinRoom('s6', code, 'P6');
    expect(sixth.ok).toBe(false);

    // Leave as host transfers host to P2
    expect(h.manager.leaveRoom('s1').ok).toBe(true);
    expect(h.latest('s2')?.hostId).toBe(h.latest('s2')?.players[0].id);
    expect(h.latest('s2')?.players).toHaveLength(4);

    // Start game -> mid-game join rejected
    expect(h.manager.startGame('s3').ok).toBe(false); // non-host
    expect(h.manager.startGame('s2').ok).toBe(true);
    expect(h.manager.joinRoom('s6', code, 'Late').ok).toBe(false);

    // New empty room gets deleted when last player leaves in lobby
    const r2 = h.manager.createRoom('s9', 'Solo');
    if (!r2.ok) throw new Error(r2.error);
    expect(h.manager.startGame('s9').ok).toBe(false); // < 2 players
    expect(h.manager.leaveRoom('s9').ok).toBe(true);
    expect(h.manager.joinRoom('s10', r2.data.code, 'Other').ok).toBe(false);
  });

  it('broadcasts per-player RoomView with private hand and hidden deck', () => {
    const h = createHarness();
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An');
    if (!c.ok) throw new Error(c.error);
    expect(h.latest('s1')!.settings).toEqual({
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      custom: false,
      lowHand: false,
      noDefuse: false,
      ritual: false,
      trap: false,
      gamble: false,
      environment: false,
      dawn: false,
      dusk: false,
      bombCount: 0,
      cardThinkSeconds: 0,
    });
    h.manager.joinRoom('s2', c.data.code, 'Bình');
    h.manager.joinRoom('s3', c.data.code, 'Chi');
    expect(h.manager.startGame('s1').ok).toBe(true);

    const v1 = h.latest('s1')!;
    const v2 = h.latest('s2')!;
    const v3 = h.latest('s3')!;

    expect(v1.game).toBeDefined();
    expect(v2.game).toBeDefined();
    expect(v3.game).toBeDefined();

    const g1 = v1.game!;
    const g2 = v2.game!;
    const g3 = v3.game!;

    expect(g1.hand).toHaveLength(5);
    expect(g2.hand).toHaveLength(5);
    expect(g3.hand).toHaveLength(5);
    expect('deck' in g1).toBe(false);
    for (const p of g1.players) {
      expect('hand' in p).toBe(false);
    }

    const allIds = [...g1.hand, ...g2.hand, ...g3.hand].map((card) => card.id);
    expect(new Set(allIds).size).toBe(15);
  });

  it('manages Nope countdown timer and resets it when a Nope is played', () => {
    vi.useFakeTimers();
    const seed = findSeedForNopeTest();
    const h = createHarness({ seed: () => seed });
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An');
    if (!c.ok) throw new Error(c.error);
    expect(h.latest('s1')!.settings).toEqual({
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      custom: false,
      lowHand: false,
      noDefuse: false,
      ritual: false,
      trap: false,
      gamble: false,
      environment: false,
      dawn: false,
      dusk: false,
      bombCount: 0,
      cardThinkSeconds: 0,
    });
    h.manager.joinRoom('s2', c.data.code, 'Bình');
    expect(h.manager.startGame('s1').ok).toBe(true);

    const s1Hand = h.latest('s1')!.game!.hand;
    const s2Hand = h.latest('s2')!.game!.hand;
    const skipCards = s1Hand.filter((card) => card.type === 'skip');
    const nopeCard = s2Hand.find((card) => card.type === 'nope')!;

    // P1 plays Skip -> enters nope window (default 5000ms)
    expect(
      h.manager.handleAction('s1', { type: 'play', cardIds: [skipCards[0].id] }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.game!.phase.kind).toBe('nope');
    expect(h.latest('s1')!.nopeRemainingMs).toBe(5000);

    // 2000ms passes -> still in nope
    h.advanceClock(2000);
    vi.advanceTimersByTime(2000);
    expect(h.latest('s1')!.game!.phase.kind).toBe('nope');

    // P2 plays Nope -> timer resets to another 5000ms!
    expect(
      h.manager.handleAction('s2', { type: 'nope', cardId: nopeCard.id }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.nopeRemainingMs).toBe(5000);

    // Advance another 3000ms (total 5000ms since play, 3000ms since nope) -> still in nope
    h.advanceClock(3000);
    vi.advanceTimersByTime(3000);
    expect(h.latest('s1')!.game!.phase.kind).toBe('nope');

    // Advance final 2000ms -> resolves cancelled (odd nopes = 1), still P1's turn
    h.advanceClock(2000);
    vi.advanceTimersByTime(2000);
    expect(h.latest('s1')!.game!.phase).toEqual({ kind: 'play' });
    expect(h.latest('s1')!.game!.turnIndex).toBe(0);

    // P1 plays second Skip with 0 nopes -> resolves after 5000ms and advances to P2
    expect(
      h.manager.handleAction('s1', { type: 'play', cardIds: [skipCards[1].id] }).ok,
    ).toBe(true);
    h.advanceClock(5000);
    vi.advanceTimersByTime(5000);
    expect(h.latest('s1')!.game!.phase).toEqual({ kind: 'play' });
    expect(h.latest('s1')!.game!.turnIndex).toBe(1);

    // P2 plays Skip -> P2 and P1 both passNope -> resolves IMMEDIATELY without waiting 5000ms
    const p2Skip = h.latest('s2')!.game!.hand.find((c) => c.type === 'skip');
    if (p2Skip) {
      expect(
        h.manager.handleAction('s2', { type: 'play', cardIds: [p2Skip.id] }).ok,
      ).toBe(true);
      expect(h.latest('s1')!.game!.phase.kind).toBe('nope');
      expect(h.manager.handleAction('s2', { type: 'passNope' }).ok).toBe(true);
      expect(h.latest('s1')!.game!.phase.kind).toBe('nope');
      expect(h.manager.handleAction('s1', { type: 'passNope' }).ok).toBe(true);
      expect(h.latest('s1')!.game!.phase).toEqual({ kind: 'play' });
    }
  });

  it('reconnects mid-game with token and prevents stale disconnect race', () => {
    const h = createHarness();
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An');
    if (!c.ok) throw new Error(c.error);
    const j = h.manager.joinRoom('s2', c.data.code, 'Bình');
    if (!j.ok) throw new Error(j.error);
    expect(h.manager.startGame('s1').ok).toBe(true);

    const originalHand = h.latest('s2')!.game!.hand;

    // Disconnect s2 -> s1 sees Bình offline
    h.manager.handleDisconnect('s2');
    expect(h.latest('s1')!.players[1].connected).toBe(false);

    // Reconnect on new socket s2-new
    const rec = h.manager.reconnect('s2-new', c.data.code, j.data.token);
    expect(rec.ok).toBe(true);
    expect(h.latest('s1')!.players[1].connected).toBe(true);
    expect(h.latest('s2-new')!.game!.hand).toEqual(originalHand);

    // Late disconnect from old socket s2 must not knock out s2-new
    h.manager.handleDisconnect('s2');
    expect(h.latest('s1')!.players[1].connected).toBe(true);

    // Invalid reconnect fails
    expect(h.manager.reconnect('s99', c.data.code, 'wrong-token').ok).toBe(false);
  });

  it('allows host to kick players in lobby and offline players mid-game', () => {
    const h = createHarness();
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An');
    if (!c.ok) throw new Error(c.error);
    const j2 = h.manager.joinRoom('s2', c.data.code, 'Bình');
    const j3 = h.manager.joinRoom('s3', c.data.code, 'Chi');
    if (!j2.ok || !j3.ok) throw new Error('join failed');

    // Non-host cannot kick
    expect(h.manager.kickPlayer('s2', j3.data.playerId).ok).toBe(false);
    // Host kicks p3 in lobby
    expect(h.manager.kickPlayer('s1', j3.data.playerId).ok).toBe(true);
    expect(h.latest('s1')!.players).toHaveLength(2);

    // Re-add p3 and start game
    const j3b = h.manager.joinRoom('s3', c.data.code, 'Chi');
    if (!j3b.ok) throw new Error(j3b.error);
    expect(h.manager.startGame('s1').ok).toBe(true);

    // Cannot kick connected player mid-game
    expect(h.manager.kickPlayer('s1', j2.data.playerId).ok).toBe(false);

    // Disconnect p2 -> host can kick offline p2, eliminating them
    h.manager.handleDisconnect('s2');
    expect(h.manager.kickPlayer('s1', j2.data.playerId).ok).toBe(true);
    expect(h.latest('s1')!.game!.players.find((p) => p.id === j2.data.playerId)?.alive).toBe(false);
  });

  it('validates emotes and enforces cooldown rate limit', () => {
    const h = createHarness({ emoteCooldownMs: 600 });
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An');
    if (!c.ok) throw new Error(c.error);
    expect(h.latest('s1')!.settings).toEqual({
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      custom: false,
      lowHand: false,
      noDefuse: false,
      ritual: false,
      trap: false,
      gamble: false,
      environment: false,
      dawn: false,
      dusk: false,
      bombCount: 0,
      cardThinkSeconds: 0,
    });
    h.manager.joinRoom('s2', c.data.code, 'Bình');

    expect(h.manager.sendEmote('s1', 'invalid-emote')).toBe(false);
    expect(h.manager.sendEmote('s1', EMOTES[0])).toBe(true);
    expect(h.emotes).toHaveLength(2); // sent to s1 and s2
    expect(h.emotes[0].event.emote).toBe(EMOTES[0]);

    // Too soon -> rate limited
    h.advanceClock(300);
    expect(h.manager.sendEmote('s1', EMOTES[1])).toBe(false);
    expect(h.emotes).toHaveLength(2);

    // After cooldown -> succeeds
    h.advanceClock(350);
    expect(h.manager.sendEmote('s1', EMOTES[1])).toBe(true);
    expect(h.emotes).toHaveLength(4);
  });

  it('validates avatars, updates profile & settings, and handles room chat with cooldown and history', () => {
    expect(validateAvatar(PRESET_AVATARS[2].id)).toBe(PRESET_AVATARS[2].id);
    expect(validateAvatar('data:image/webp;base64,AAAA')).toBe('data:image/webp;base64,AAAA');
    expect(validateAvatar('data:image/svg+xml;base64,AAAA')).toBeNull();
    expect(validateAvatar(`data:image/jpeg;base64,${'A'.repeat(33_000)}`)).toBeNull();

    const h = createHarness({ chatCooldownMs: 400 });
    managers.push(h.manager);

    const c = h.manager.createRoom('s1', 'An', PRESET_AVATARS[1].id, 'yone');
    if (!c.ok) throw new Error(c.error);
    const j = h.manager.joinRoom('s2', c.data.code, 'Bình', 'bad-avatar');
    if (!j.ok) throw new Error(j.error);

    expect(h.latest('s1')!.players[0].avatar).toBe(PRESET_AVATARS[1].id);
    expect(h.latest('s1')!.players[1].avatar).toBe(DEFAULT_AVATAR);
    expect(h.latest('s1')!.players[0].outfitId).toBe('yone');
    expect(h.latest('s1')!.players[1].outfitId).toBe('default');
    expect(h.manager.updateProfile('s2', undefined, 'xayah').ok).toBe(true);
    expect(h.latest('s1')!.players[1].outfitId).toBe('xayah');
    expect(h.manager.updateProfile('s2', PRESET_AVATARS[0].id, 'invalid').ok).toBe(false);
    expect(h.latest('s1')!.players[1].avatar).toBe(DEFAULT_AVATAR);
    expect(h.latest('s1')!.players[1].outfitId).toBe('xayah');

    // updateProfile
    expect(h.manager.updateProfile('s2', 'invalid').ok).toBe(false);
    expect(h.manager.updateProfile('s2', 'data:image/png;base64,ABCD').ok).toBe(true);
    expect(h.latest('s1')!.players[1].avatar).toBe('data:image/png;base64,ABCD');

    // updateSettings: host only, propagates to startGame
    expect(
      h.manager.updateSettings('s2', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
      }).ok,
    ).toBe(false);
    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings).toEqual({
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      bombCount: 0,
      cardThinkSeconds: 0,
    });

    // Custom bombCount validation (out-of-range resets to 0; valid propagates to startGame)
    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        bombCount: 99,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.bombCount).toBe(0);

    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        bombCount: 5,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.bombCount).toBe(5);

    // Chat validation, rate limit, and reconnect history
    expect(h.manager.sendChat('s1', '   ').ok).toBe(false);
    expect(h.manager.sendChat('s1', 'A'.repeat(201)).ok).toBe(false);
    expect(h.manager.sendChat('s1', '  Chào mọi người!  ').ok).toBe(true);
    expect(h.chats).toHaveLength(2);
    expect(h.chats[0].message.text).toBe('Chào mọi người!');

    h.advanceClock(200);
    expect(h.manager.sendChat('s1', 'Spam').ok).toBe(false);

    // Host can kick offline p2 later; first test starting with custom bombCount:
    expect(h.manager.updateSettings('s1', {
      imploding: false,
      streaking: false,
      barking: false,
      zombie: false,
      bombCount: 4,
    }).ok).toBe(true);

    // Join Chat check happens before start, keep chat test clean:
    h.advanceClock(250);
    expect(h.manager.sendChat('s2', 'Vào chiến thôi').ok).toBe(true);

    // Start game with expansions disabled + bombCount 4 -> 6 non-bombs + 4 bombs = 10 cards in deck
    expect(h.manager.startGame('s1').ok).toBe(true);
    expect(h.latest('s1')!.game!.deckCount).toBe(10);
    expect(
      h.manager.updateSettings('s1', {
        imploding: true,
        streaking: true,
        barking: true,
        zombie: true,
      }).ok,
    ).toBe(false);

    // Reconnect keeps recent chat history in RoomView
    h.manager.handleDisconnect('s2');
    expect(h.manager.reconnect('s2-new', c.data.code, j.data.token).ok).toBe(true);
    expect(h.latest('s2-new')!.chat.map((m) => m.text)).toEqual([
      'Chào mọi người!',
      'Vào chiến thôi',
    ]);
  });

  it('persists individual custom sub-pack toggles across settings and game start', () => {
    const h = createHarness();
    managers.push(h.manager);
    const c = h.manager.createRoom('s1', 'Host');
    if (!c.ok) throw new Error(c.error);
    const j = h.manager.joinRoom('s2', c.data.code, 'P2');
    if (!j.ok) throw new Error(j.error);

    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        ritual: true,
        trap: true,
        gamble: false,
      }).ok,
    ).toBe(true);

    const view = h.latest('s1')!;
    expect(view.settings.ritual).toBe(true);
    expect(view.settings.trap).toBe(true);
    expect(view.settings.gamble).toBeUndefined();

    expect(h.manager.startGame('s1').ok).toBe(true);
    // 12 baseOthers - 8 dealt + 2 extraDefuse + 1 bomb + 11 ritual + 5 trap = 23 cards in deck
    expect(h.latest('s1')!.game!.deckCount).toBe(23);
  });

  it('enforces maxPlayers (2..5), password protection, and live public room list', () => {
    const h = createHarness();
    managers.push(h.manager);

    // Reject invalid maxPlayers & overlong password
    expect(h.manager.createRoom('s1', 'An', undefined, undefined, { maxPlayers: 1 }).ok).toBe(false);
    expect(h.manager.createRoom('s1', 'An', undefined, undefined, { maxPlayers: 6 }).ok).toBe(false);
    expect(
      h.manager.createRoom('s1', 'An', undefined, undefined, { password: 'x'.repeat(21) }).ok,
    ).toBe(false);

    // Valid room: maxPlayers = 2, password = 'matkhau'
    const c1 = h.manager.createRoom('s1', 'An', undefined, undefined, {
      maxPlayers: 2,
      password: ' matkhau ',
    });
    if (!c1.ok) throw new Error(c1.error);
    const code1 = c1.data.code;
    expect(h.latest('s1')!.maxPlayers).toBe(2);
    expect(h.latest('s1')!.hasPassword).toBe(true);
    expect('password' in h.latest('s1')!).toBe(false);

    // ListRooms returns summary without leaking password
    let list = h.manager.listRooms();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      code: code1,
      hostName: 'An',
      playerCount: 1,
      maxPlayers: 2,
      status: 'lobby',
      hasPassword: true,
      modeLabel: 'Cơ bản',
    });
    expect('password' in list[0]).toBe(false);

    // Join rejects missing or wrong password, allows correct password
    expect(h.manager.joinRoom('s2', code1, 'Bình').ok).toBe(false);
    expect(h.manager.joinRoom('s2', code1, 'Bình', undefined, undefined, 'sai').ok).toBe(false);
    const j2 = h.manager.joinRoom('s2', code1, 'Bình', undefined, undefined, 'matkhau');
    expect(j2.ok).toBe(true);
    if (!j2.ok) throw new Error(j2.error);

    // Room is now full at 2 players -> rejects 3rd human and rejects addBot
    expect(h.manager.joinRoom('s3', code1, 'Chi', undefined, undefined, 'matkhau').ok).toBe(false);
    expect(h.manager.addBot('s1').ok).toBe(false);

    // Reconnect by token succeeds without password
    h.manager.handleDisconnect('s2');
    expect(h.manager.reconnect('s2-re', code1, j2.data.token).ok).toBe(true);

    // Host cannot lower maxPlayers below current 2, can raise to 3, and can clear password
    expect(
      h.manager.updateSettings('s1', h.latest('s1')!.settings, { maxPlayers: 3, password: '' }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.maxPlayers).toBe(3);
    expect(h.latest('s1')!.hasPassword).toBe(false);
    expect(h.manager.addBot('s1').ok).toBe(true);
    expect(h.manager.updateSettings('s1', h.latest('s1')!.settings, { maxPlayers: 2 }).ok).toBe(
      false,
    );

    // Second open room appears before full/playing room; starting moves room after open rooms
    h.advanceClock(100);
    const c2 = h.manager.createRoom('s4', 'Dũng', undefined, undefined, { maxPlayers: 4 });
    if (!c2.ok) throw new Error(c2.error);
    expect(h.manager.startGame('s1').ok).toBe(true);
    list = h.manager.listRooms();
    expect(list.map((r) => r.code)).toEqual([c2.data.code, code1]);

    // Leaving room deletes empty room and drops it from list
    expect(h.manager.leaveRoom('s4').ok).toBe(true);
    expect(h.manager.listRooms().map((r) => r.code)).toEqual([code1]);
  });
});

describe('Socket.IO wire integration', () => {
  it('supports create, join, start, action, and live reconnect over Socket.IO', async () => {
    const { server, io, rooms } = createServerApp({
      nopeWindowMs: 60,
      seed: () => 42,
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const port = (server.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}`;

    type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
    const clients: ClientSocket[] = [];

    const connectClient = () =>
      new Promise<ClientSocket>((resolve, reject) => {
        const sock: ClientSocket = ioClient(url, {
          transports: ['websocket'],
          reconnection: false,
        });
        clients.push(sock);
        sock.on('connect', () => resolve(sock));
        sock.on('connect_error', reject);
      });

    try {
      const c1 = await connectClient();
      const c2 = await connectClient();

      const createRes = await new Promise<Ack<{ code: string; playerId: string; token: string }>>(
        (resolve) => c1.emit('room:create', { name: 'An' }, resolve),
      );
      expect(createRes.ok).toBe(true);
      if (!createRes.ok) throw new Error(createRes.error);
      const { code } = createRes.data;

      const joinRes = await new Promise<Ack<{ code: string; playerId: string; token: string }>>(
        (resolve) => c2.emit('room:join', { code, name: 'Bình' }, resolve),
      );
      expect(joinRes.ok).toBe(true);
      if (!joinRes.ok) throw new Error(joinRes.error);
      const c2Token = joinRes.data.token;

      let c1View: RoomView | undefined;
      let c2View: RoomView | undefined;
      c1.on('room:state', (v) => {
        c1View = v;
      });
      c2.on('room:state', (v) => {
        c2View = v;
      });

      const updRes = await new Promise<Ack>((resolve) =>
        c1.emit(
          'room:updateSettings',
          {
            settings: {
              imploding: true,
              streaking: false,
              barking: false,
              zombie: false,
              bombCount: 6,
            },
          },
          resolve,
        ),
      );
      expect(updRes.ok).toBe(true);
      await vi.waitFor(() => {
        expect(c1View?.settings.bombCount).toBe(6);
        expect(c2View?.settings.bombCount).toBe(6);
      });

      const resetSettingsRes = await new Promise<Ack>((resolve) =>
        c1.emit(
          'room:updateSettings',
          {
            settings: {
              imploding: false,
              streaking: false,
              barking: false,
              zombie: false,
              bombCount: 0,
            },
          },
          resolve,
        ),
      );
      expect(resetSettingsRes.ok).toBe(true);
      await vi.waitFor(() => {
        expect(c1View?.settings.bombCount).toBe(0);
      });

      const startRes = await new Promise<Ack>((resolve) => c1.emit('room:start', resolve));
      expect(startRes.ok).toBe(true);

      await vi.waitFor(() => {
        expect(c1View?.status).toBe('playing');
        expect(c2View?.status).toBe('playing');
      });

      const handBeforeReconnect = c2View!.game!.hand;
      expect(handBeforeReconnect).toHaveLength(5);

      // P1 draws 1 card -> turn moves to P2 (or enters defuse if drew exploding, though deterministic seed 42 decides)
      const drawRes = await new Promise<Ack>((resolve) =>
        c1.emit('game:action', { type: 'draw' }, resolve),
      );
      expect(drawRes.ok).toBe(true);

      // Disconnect c2 and reconnect via a fresh client c2b
      c2.disconnect();
      const c2b = await connectClient();
      let c2bView: RoomView | undefined;
      c2b.on('room:state', (v) => {
        c2bView = v;
      });

      const recRes = await new Promise<Ack<{ code: string; playerId: string }>>((resolve) =>
        c2b.emit('room:reconnect', { code, token: c2Token }, resolve),
      );
      expect(recRes.ok).toBe(true);

      await vi.waitFor(() => {
        expect(c2bView?.status).toBe('playing');
        expect(c2bView?.players.every((p) => p.connected)).toBe(true);
      });
      expect(c2bView!.game!.hand).toEqual(handBeforeReconnect);

      // Live emote & chat roundtrip over Socket.IO
      const receivedEmotes: EmoteEvent[] = [];
      const receivedChats: ChatMessage[] = [];
      c2b.on('room:emote', (e) => receivedEmotes.push(e));
      c2b.on('room:chat', (m) => receivedChats.push(m));
      c1.emit('room:emote', { emote: EMOTES[0] });
      const chatRes = await new Promise<Ack>((resolve) =>
        c1.emit('room:chat', { text: 'Hello LAN!' }, resolve),
      );
      expect(chatRes.ok).toBe(true);
      await vi.waitFor(() => {
        expect(receivedEmotes).toHaveLength(1);
        expect(receivedChats).toHaveLength(1);
      });
      expect(receivedEmotes[0].emote).toBe(EMOTES[0]);
      expect(receivedChats[0].text).toBe('Hello LAN!');
    } finally {
      for (const c of clients) {
        c.disconnect();
      }
      rooms.dispose();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    }
  });

  it('supports adding/removing AI bots and lets a solo host play a full turn cycle against bots', () => {
    vi.useFakeTimers();
    const h = createHarness({ nopeWindowMs: 50, botThinkDelayMs: 25, seed: () => 123 });

    const created = h.manager.createRoom('s1', 'Minh');
    if (!created.ok) throw new Error(created.error);

    // Non-host cannot add bot once another player joins
    h.manager.joinRoom('s2', created.data.code, 'Lan');
    expect(h.manager.addBot('s2').ok).toBe(false);

    // Host can add bots up to room cap 5
    expect(h.manager.addBot('s1').ok).toBe(true);
    expect(h.manager.addBot('s1').ok).toBe(true);
    expect(h.manager.addBot('s1').ok).toBe(true);
    expect(h.latest('s1')!.players).toHaveLength(5);
    expect(h.latest('s1')!.players.filter((p) => p.isBot)).toHaveLength(3);
    expect(h.manager.addBot('s1').ok).toBe(false);

    // Remove s2 & 2 bots, leaving solo Minh + 1 Bot
    expect(h.manager.kickPlayer('s1', h.latest('s1')!.players[1].id).ok).toBe(true);
    const remainingBots = h.latest('s1')!.players.filter((p) => p.isBot);
    expect(h.manager.kickPlayer('s1', remainingBots[0].id).ok).toBe(true);
    expect(h.manager.kickPlayer('s1', remainingBots[1].id).ok).toBe(true);
    expect(h.latest('s1')!.players).toHaveLength(2);
    expect(h.latest('s1')!.players[1].isBot).toBe(true);

    // Start game solo vs Bot
    expect(h.manager.startGame('s1').ok).toBe(true);
    expect(h.latest('s1')!.status).toBe('playing');
    expect(h.latest('s1')!.game!.turnIndex).toBe(0);

    // Human draws -> turn passes to Bot, then Bot plays/draws automatically back to Human (or game ends)
    expect(h.manager.handleAction('s1', { type: 'draw' }).ok).toBe(true);
    vi.advanceTimersByTime(600);

    let afterBot = h.latest('s1')!.game!;
    if (afterBot.phase.kind === 'favor' && afterBot.phase.victimId === h.latest('s1')!.myId) {
      expect(
        h.manager.handleAction('s1', { type: 'giveFavor', cardId: afterBot.hand[0].id }).ok,
      ).toBe(true);
      vi.advanceTimersByTime(600);
      afterBot = h.latest('s1')!.game!;
    }
    expect(afterBot.log.length).toBeGreaterThan(2);
    expect(afterBot.turnIndex === 0 || afterBot.phase.kind === 'over').toBe(true);

    h.manager.dispose();
    vi.useRealTimers();
  });

  it('allows setting bombCount up to 20 and creates matching bomb cards', () => {
    const h = createHarness();
    const created = h.manager.createRoom('s1', 'Minh');
    if (!created.ok) throw new Error(created.error);
    expect(h.manager.addBot('s1').ok).toBe(true);

    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        bombCount: 20,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.bombCount).toBe(20);
    expect(h.manager.startGame('s1').ok).toBe(true);
    const bombDeck = createGame(
      [
        { id: 'p1', name: 'A' },
        { id: 'p2', name: 'B' },
      ],
      12,
      { bombCount: 20 },
    );
    expect(bombDeck.deck.filter((c) => c.type === 'exploding')).toHaveLength(20);

    // Above 20 falls back to auto (0)
    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        bombCount: 21,
      }).ok,
    ).toBe(false); // playing, so update rejected until lobby
    h.manager.dispose();
  });

  it('supports per-card think timer (5s-30s or off) that resets per card, not per turn', () => {
    vi.useFakeTimers();
    const h = createHarness({ nopeWindowMs: 1000 });
    const created = h.manager.createRoom('s1', 'Minh');
    if (!created.ok) throw new Error(created.error);
    expect(h.manager.joinRoom('s2', created.data.code, 'Lan').ok).toBe(true);

    // Clamping & toggling in lobby
    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        cardThinkSeconds: 2,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.cardThinkSeconds).toBe(5);

    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        cardThinkSeconds: 45,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.cardThinkSeconds).toBe(30);

    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        cardThinkSeconds: 0,
      }).ok,
    ).toBe(true);
    expect(h.latest('s1')!.settings.cardThinkSeconds).toBe(0);

    // Re-enable at 5s per card
    expect(
      h.manager.updateSettings('s1', {
        imploding: false,
        streaking: false,
        barking: false,
        zombie: false,
        cardThinkSeconds: 5,
      }).ok,
    ).toBe(true);
    expect(h.manager.startGame('s1').ok).toBe(true);

    const startView = h.latest('s1')!;
    expect(startView.actionRemainingMs).toBe(5000);
    expect(startView.actionActorId).toBe(startView.myId);

    // Advance 4s (not yet timed out)
    h.advanceClock(4000);
    vi.advanceTimersByTime(4000);
    expect(h.latest('s1')!.game!.turnIndex).toBe(0);

    // Play a non-turn-ending action card (shuffle/future) if in hand, or play favor/attack/skip;
    // try shuffle/future first so it stays player 0's turn after nope resolves!
    const p1Hand = h.latest('s1')!.game!.hand;
    const sameTurnCard = p1Hand.find((c) => c.type === 'future' || c.type === 'shuffle');
    const anyCard =
      sameTurnCard ??
      p1Hand.find(
        (c) =>
          c.type === 'skip' ||
          c.type === 'attack' ||
          c.type === 'favor' ||
          c.type === 'future' ||
          c.type === 'shuffle',
      );
    expect(anyCard).toBeDefined();

    const p2Id = h.latest('s1')!.players[1].id;
    expect(
      h.manager.handleAction('s1', {
        type: 'play',
        cardIds: [anyCard!.id],
        ...(anyCard!.type === 'favor' ? { targetId: p2Id } : {}),
      }).ok,
    ).toBe(true);

    // During nope window, card action timer pauses
    expect(h.latest('s1')!.game!.phase.kind).toBe('nope');
    expect(h.latest('s1')!.actionRemainingMs).toBeUndefined();

    // Resolve nope -> fresh full 5s card timer starts (even if still same player's turn)
    h.advanceClock(1000);
    vi.advanceTimersByTime(1000);
    expect(h.latest('s1')!.game!.phase.kind).not.toBe('nope');
    expect(h.latest('s1')!.actionRemainingMs).toBe(5000);

    // Advance 4s -> still has 1s left (proves timer reset instead of keeping elapsed 4s!)
    const logBeforeWait = h.latest('s1')!.game!.log.length;
    h.advanceClock(4000);
    vi.advanceTimersByTime(4000);
    expect(h.latest('s1')!.game!.log.length).toBe(logBeforeWait);

    // Advance past 5s -> auto-handles timeout
    h.advanceClock(1100);
    vi.advanceTimersByTime(1100);
    expect(h.latest('s1')!.game!.log.some((line) => line.includes('Hết giờ suy nghĩ'))).toBe(true);

    h.manager.dispose();
    vi.useRealTimers();
  });

  it('serves GET /health with 200 { ok: true } and supports Express 5 SPA fallback', async () => {
    const { server, rooms } = createServerApp();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const addr = server.address() as AddressInfo;
      const healthRes = await fetch(`http://127.0.0.1:${addr.port}/health`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ ok: true });

      const spaRes = await fetch(`http://127.0.0.1:${addr.port}/phong-khong-ton-tai`);
      expect(spaRes.status).toBe(200);
      const html = await spaRes.text();
      expect(html).toContain('<div id="root"></div>');
    } finally {
      rooms.dispose();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('parses submitRps, ritual resolution actions, and play targetId2/gambleBet over Socket.IO', async () => {
    expect(parseAction({ type: 'submitRps', choice: 'rock' })).toEqual({
      type: 'submitRps',
      choice: 'rock',
    });
    expect(parseAction({ type: 'submitRps', choice: 'invalid' })).toBeNull();
    expect(parseAction({ type: 'resolveRitualEqualize', discardCardIds: [1, 2] })).toEqual({
      type: 'resolveRitualEqualize',
      discardCardIds: [1, 2],
    });
    expect(parseAction({ type: 'resolveRitualTribute', cardIds: [3] })).toEqual({
      type: 'resolveRitualTribute',
      cardIds: [3],
    });
    expect(
      parseAction({ type: 'play', cardIds: [10], targetId: 'p1', targetId2: 'p2', gambleBet: 'high' }),
    ).toEqual({
      type: 'play',
      cardIds: [10],
      targetId: 'p1',
      targetId2: 'p2',
      gambleBet: 'high',
    });

    const { server, rooms } = createServerApp({ nopeWindowMs: 25 });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}`;

    const c1: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });
    const c2: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });
    const emitAck = <T>(fn: (cb: (ack: Ack<T>) => void) => void) =>
      new Promise<Ack<T>>((resolve) => fn(resolve));

    try {
      await Promise.all([
        new Promise<void>((resolve) => c1.on('connect', () => resolve())),
        new Promise<void>((resolve) => c2.on('connect', () => resolve())),
      ]);
      const created = await emitAck<{ code: string; token: string }>((cb) =>
        c1.emit('room:create', { name: 'An' }, cb),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const joined = await emitAck<{ code: string; token: string }>((cb) =>
        c2.emit('room:join', { code: created.data.code, name: 'Bình' }, cb),
      );
      expect(joined.ok).toBe(true);
      const updatedSettings = await emitAck<null>((cb) =>
        c1.emit(
          'room:updateSettings',
          {
            settings: {
              imploding: false,
              streaking: false,
              barking: false,
              zombie: false,
              dawn: true,
              dusk: true,
              bombCount: 0,
              cardThinkSeconds: 0,
            },
          },
          cb,
        ),
      );
      expect(updatedSettings.ok).toBe(true);
      const started = await emitAck<null>((cb) => c1.emit('room:start', cb));
      expect(started.ok).toBe(true);

      const internalRoom = (
        rooms as unknown as {
          rooms: Map<string, { game: NonNullable<ReturnType<typeof createGame>> }>;
        }
      ).rooms.get(created.data.code)!;
      expect(internalRoom.game.log[0]).toContain('Hửng Đông + Chạng Vạng');
      expect(parseAction({ type: 'resolveDawnMorning', cardIds: [1, 2] })).toEqual({
        type: 'resolveDawnMorning',
        cardIds: [1, 2],
      });
      expect(parseAction({ type: 'submitDawnClarity', cardId: 3 })).toEqual({
        type: 'submitDawnClarity',
        cardId: 3,
      });
      expect(parseAction({ type: 'resolvePickDiscard', cardIds: [4] })).toEqual({
        type: 'resolvePickDiscard',
        cardIds: [4],
      });
      expect(parseAction({ type: 'resolveSelfDiscard', cardIds: [5, 6] })).toEqual({
        type: 'resolveSelfDiscard',
        cardIds: [5, 6],
      });
      expect(parseAction({ type: 'resolveHazyMoon', cardId: 7 })).toEqual({
        type: 'resolveHazyMoon',
        cardId: 7,
      });
      expect(parseAction({ type: 'submitMoonlightGuide', cardId: 8 })).toEqual({
        type: 'submitMoonlightGuide',
        cardId: 8,
      });
      const [p1, p2] = internalRoom.game.players;
      internalRoom.game.phase = {
        kind: 'rpsDuel',
        challengerId: p1.id,
        opponentId: p2.id,
        choices: {},
        round: 1,
      };

      const r1 = await emitAck<null>((cb) =>
        c1.emit('game:action', { type: 'submitRps', choice: 'paper' }, cb),
      );
      expect(r1).toEqual({ ok: true, data: null });
      const r2 = await emitAck<null>((cb) =>
        c2.emit('game:action', { type: 'submitRps', choice: 'rock' }, cb),
      );
      expect(r2).toEqual({ ok: true, data: null });
      expect(internalRoom.game.phase.kind).toBe('play');
    } finally {
      c1.close();
      c2.close();
      rooms.dispose();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('pushes lobby:rooms and answers room:list over Socket.IO', async () => {
    const { server, rooms } = createServerApp({ nopeWindowMs: 500 });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}`;
    const c1: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });
    const c2: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });

    try {
      await Promise.all([
        new Promise<void>((r) => c1.on('connect', () => r())),
        new Promise<void>((r) => c2.on('connect', () => r())),
      ]);
      const pushes: PublicRoomSummary[][] = [];
      c2.on('lobby:rooms', (list) => pushes.push(list));

      const created = await new Promise<Ack<{ code: string; token: string }>>((resolve) =>
        c1.emit('room:create', { name: 'Chủ', maxPlayers: 3, password: '123' }, resolve),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      await vi.waitFor(() => {
        expect(pushes.some((arr) => arr.some((r) => r.code === created.data.code))).toBe(true);
      });

      const listAck = await new Promise<Ack<PublicRoomSummary[]>>((resolve) =>
        c2.emit('room:list', resolve),
      );
      expect(listAck.ok).toBe(true);
      if (listAck.ok) {
        expect(listAck.data).toHaveLength(1);
        expect(listAck.data[0]).toMatchObject({
          code: created.data.code,
          maxPlayers: 3,
          hasPassword: true,
        });
      }

      const badJoin = await new Promise<Ack<unknown>>((resolve) =>
        c2.emit('room:join', { code: created.data.code, name: 'Khách', password: 'wrong' }, resolve),
      );
      expect(badJoin.ok).toBe(false);

      const goodJoin = await new Promise<Ack<unknown>>((resolve) =>
        c2.emit('room:join', { code: created.data.code, name: 'Khách', password: '123' }, resolve),
      );
      expect(goodJoin.ok).toBe(true);
    } finally {
      c1.close();
      c2.close();
      rooms.dispose();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
