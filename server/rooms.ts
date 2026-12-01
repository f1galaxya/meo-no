import crypto from 'node:crypto';
import {
  applyAction,
  createGame,
  eliminatePlayer,
  resolvePending,
  viewFor,
} from '../shared/engine.ts';
import { decideBotAction } from './botAi.ts';
import {
  DEFAULT_AVATAR,
  EMOTES,
  PRESET_AVATARS,
  type Ack,
  type ChatMessage,
  type CreateRoomResult,
  type Emote,
  type EmoteEvent,
  type JoinRoomResult,
  type LobbyPlayer,
  type PublicRoomSummary,
  type ReconnectResult,
  type RoomSettings,
  type RoomView,
} from '../shared/protocol.ts';
import type { Action, GameState } from '../shared/types.ts';
import { isCatOutfitId, type CatOutfitId } from '../shared/types.ts';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_NOPE_WINDOW_MS = 5000;
const DEFAULT_EMPTY_ROOM_TTL_MS = 300_000;
const DEFAULT_EMOTE_COOLDOWN_MS = 600;
const DEFAULT_CHAT_COOLDOWN_MS = 400;
const DEFAULT_BOT_THINK_DELAY_MS = 650;
const MAX_CHAT_HISTORY = 50;
const MIN_MAX_PLAYERS = 2;
const MAX_MAX_PLAYERS = 5;
const MAX_PASSWORD_LEN = 20;

const BOT_PROFILES: readonly { name: string; avatar: string }[] = [
  { name: 'Đông Phương Bất Bại', avatar: 'preset:ninja' },
  { name: 'Lệnh Hồ Xung', avatar: 'preset:crown' },
  { name: 'Tiểu Long Nữ', avatar: 'preset:ghost' },
  { name: 'Kiều Phong', avatar: 'preset:orange' },
  { name: 'Trương Vô Kỵ', avatar: 'preset:night' },
  { name: 'Quách Tĩnh', avatar: 'preset:bomb' },
];
const MAX_AVATAR_LEN = 32_000;
const EMOTE_SET = new Set<string>(EMOTES);
const PRESET_AVATAR_SET = new Set<string>(PRESET_AVATARS.map((a) => a.id));
const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

interface RoomPlayer {
  id: string;
  name: string;
  avatar: string;
  outfitId?: CatOutfitId;
  token: string;
  socketId: string | null;
  connected: boolean;
  isBot?: boolean;
  lastEmoteAt?: number;
  lastChatAt?: number;
}

interface Room {
  code: string;
  hostId: string;
  maxPlayers: number;
  password: string;
  createdAt: number;
  status: 'lobby' | 'playing';
  settings: RoomSettings;
  chat: ChatMessage[];
  players: RoomPlayer[];
  game?: GameState;
  nopeEndsAt?: number;
  nopeTimer?: ReturnType<typeof setTimeout>;
  actionEndsAt?: number;
  actionTimer?: ReturnType<typeof setTimeout>;
  actionActorId?: string;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  botTimer?: ReturnType<typeof setTimeout>;
  botNopeCheckedKey?: string;
  nopePassedIds?: Set<string>;
}

export interface RoomManagerOptions {
  nopeWindowMs?: number;
  emptyRoomTtlMs?: number;
  emoteCooldownMs?: number;
  chatCooldownMs?: number;
  botThinkDelayMs?: number;
  now?: () => number;
  seed?: () => number;
  onBroadcast: (socketId: string, view: RoomView) => void;
  onEmote?: (socketId: string, event: EmoteEvent) => void;
  onChat?: (socketId: string, message: ChatMessage) => void;
  onRoomsChange?: (rooms: PublicRoomSummary[]) => void;
}

function normalizeCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function validateName(raw: unknown): { ok: true; name: string } | { ok: false; error: string } {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name.length < 1 || name.length > 20) {
    return { ok: false, error: 'Tên phải từ 1 đến 20 ký tự' };
  }
  return { ok: true, name };
}

export function validateAvatar(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (PRESET_AVATAR_SET.has(raw)) return raw;
  if (raw.length <= MAX_AVATAR_LEN && DATA_URL_RE.test(raw)) return raw;
  return null;
}

function sanitizeAvatar(raw: unknown): string {
  return validateAvatar(raw) ?? DEFAULT_AVATAR;
}

function validateMaxPlayers(
  raw: unknown,
  minAllowed = MIN_MAX_PLAYERS,
): { ok: true; maxPlayers: number } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, maxPlayers: Math.max(minAllowed, MAX_MAX_PLAYERS) };
  }
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(num) || num < MIN_MAX_PLAYERS || num > MAX_MAX_PLAYERS) {
    return { ok: false, error: `Số người tối đa phải từ ${MIN_MAX_PLAYERS} đến ${MAX_MAX_PLAYERS}` };
  }
  if (num < minAllowed) {
    return {
      ok: false,
      error: `Số người tối đa không thể nhỏ hơn số người hiện có (${minAllowed})`,
    };
  }
  return { ok: true, maxPlayers: num };
}

function validatePassword(
  raw: unknown,
): { ok: true; password: string | undefined } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, password: undefined };
  if (raw === null) return { ok: true, password: '' };
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Mật khẩu không hợp lệ' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_PASSWORD_LEN) {
    return { ok: false, error: `Mật khẩu tối đa ${MAX_PASSWORD_LEN} ký tự` };
  }
  return { ok: true, password: trimmed };
}

function passwordsMatch(expected: string, provided: string): boolean {
  const digestA = crypto.createHash('sha256').update(expected).digest();
  const digestB = crypto.createHash('sha256').update(provided).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

const EXPANSION_SETTING_KEYS: readonly (keyof RoomSettings)[] = [
  'imploding',
  'streaking',
  'barking',
  'zombie',
  'custom',
  'lowHand',
  'noDefuse',
  'ritual',
  'trap',
  'gamble',
  'environment',
  'dawn',
  'dusk',
];

function summarizeRoomMode(settings: RoomSettings): string {
  const count = EXPANSION_SETTING_KEYS.reduce((acc, k) => acc + (settings[k] ? 1 : 0), 0);
  if (count === 0) return 'Cơ bản';
  if (count === EXPANSION_SETTING_KEYS.length) return 'Đầy đủ 116 lá';
  return `Mở rộng (${count} gói)`;
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly socketIndex = new Map<string, { code: string; playerId: string }>();
  private readonly nopeWindowMs: number;
  private readonly emptyRoomTtlMs: number;
  private readonly emoteCooldownMs: number;
  private readonly chatCooldownMs: number;
  private readonly botThinkDelayMs: number;
  private readonly now: () => number;
  private readonly seed: () => number;
  private readonly onBroadcast: (socketId: string, view: RoomView) => void;
  private readonly onEmote?: (socketId: string, event: EmoteEvent) => void;
  private readonly onChat?: (socketId: string, message: ChatMessage) => void;
  private readonly onRoomsChange?: (rooms: PublicRoomSummary[]) => void;

  constructor(options: RoomManagerOptions) {
    this.nopeWindowMs = options.nopeWindowMs ?? DEFAULT_NOPE_WINDOW_MS;
    this.emptyRoomTtlMs = options.emptyRoomTtlMs ?? DEFAULT_EMPTY_ROOM_TTL_MS;
    this.emoteCooldownMs = options.emoteCooldownMs ?? DEFAULT_EMOTE_COOLDOWN_MS;
    this.chatCooldownMs = options.chatCooldownMs ?? DEFAULT_CHAT_COOLDOWN_MS;
    this.botThinkDelayMs = options.botThinkDelayMs ?? DEFAULT_BOT_THINK_DELAY_MS;
    this.now = options.now ?? (() => Date.now());
    this.seed = options.seed ?? (() => Math.floor(Math.random() * 0x7fffffff));
    this.onBroadcast = options.onBroadcast;
    this.onEmote = options.onEmote;
    this.onChat = options.onChat;
    this.onRoomsChange = options.onRoomsChange;
  }

  listRooms(): PublicRoomSummary[] {
    const items: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.players.some((p) => !p.isBot && p.connected)) continue;
      const host = room.players.find((p) => p.id === room.hostId) ?? room.players[0];
      items.push({
        code: room.code,
        hostName: host?.name ?? 'Chủ phòng',
        hostAvatar: host?.avatar ?? DEFAULT_AVATAR,
        playerCount: room.players.length,
        maxPlayers: room.maxPlayers,
        botCount: room.players.filter((p) => p.isBot).length,
        status: room.status,
        hasPassword: room.password.length > 0,
        modeLabel: summarizeRoomMode(room.settings),
        createdAt: room.createdAt,
      });
    }
    const rank = (r: PublicRoomSummary) =>
      r.status === 'lobby' ? (r.playerCount < r.maxPlayers ? 0 : 1) : 2;
    items.sort((a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt);
    return items;
  }

  private notifyRoomsChange(): void {
    this.onRoomsChange?.(this.listRooms());
  }

  createRoom(
    socketId: string,
    rawName: string,
    rawAvatar?: unknown,
    rawOutfit?: unknown,
    rawOptions?: { maxPlayers?: unknown; password?: unknown },
  ): Ack<CreateRoomResult> {
    const valid = validateName(rawName);
    if (!valid.ok) return valid;

    const validMax = validateMaxPlayers(rawOptions?.maxPlayers);
    if (!validMax.ok) return validMax;

    const validPassword = validatePassword(rawOptions?.password);
    if (!validPassword.ok) return validPassword;

    this.detachSocket(socketId);

    const code = this.generateCode();
    const player: RoomPlayer = {
      id: crypto.randomUUID(),
      name: valid.name,
      avatar: sanitizeAvatar(rawAvatar),
      outfitId: isCatOutfitId(rawOutfit) ? rawOutfit : 'default',
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      connected: true,
    };

    const room: Room = {
      code,
      hostId: player.id,
      maxPlayers: validMax.maxPlayers,
      password: validPassword.password ?? '',
      createdAt: this.now(),
      status: 'lobby',
      settings: {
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
      },
      chat: [],
      players: [player],
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { code, playerId: player.id });
    this.broadcastRoom(room);
    this.notifyRoomsChange();

    return { ok: true, data: { code, playerId: player.id, token: player.token } };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    rawName: string,
    rawAvatar?: unknown,
    rawOutfit?: unknown,
    rawPassword?: unknown,
  ): Ack<JoinRoomResult> {
    const valid = validateName(rawName);
    if (!valid.ok) return valid;

    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Không tìm thấy phòng' };
    }
    if (this.socketIndex.get(socketId)?.code === code) {
      return { ok: false, error: 'Bạn đã ở trong phòng này' };
    }
    if (room.status === 'playing') {
      return { ok: false, error: 'Phòng đang trong ván chơi' };
    }
    if (room.password.length > 0) {
      const provided = typeof rawPassword === 'string' ? rawPassword.trim() : '';
      if (!provided) {
        return { ok: false, error: 'Phòng này yêu cầu mật khẩu' };
      }
      if (!passwordsMatch(room.password, provided)) {
        return { ok: false, error: 'Sai mật khẩu phòng' };
      }
    }
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: `Phòng đã đủ ${room.maxPlayers} người` };
    }

    this.detachSocket(socketId);
    this.clearCleanupTimer(room);

    const player: RoomPlayer = {
      id: crypto.randomUUID(),
      name: valid.name,
      avatar: sanitizeAvatar(rawAvatar),
      outfitId: isCatOutfitId(rawOutfit) ? rawOutfit : 'default',
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      connected: true,
    };

    room.players.push(player);
    this.socketIndex.set(socketId, { code, playerId: player.id });
    this.broadcastRoom(room);
    this.notifyRoomsChange();

    return { ok: true, data: { code, playerId: player.id, token: player.token } };
  }

  reconnect(socketId: string, rawCode: string, token: string): Ack<ReconnectResult> {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room || typeof token !== 'string' || !token) {
      return { ok: false, error: 'Phiên chơi không tồn tại hoặc đã hết hạn' };
    }

    const player = room.players.find((p) => p.token === token);
    if (!player) {
      return { ok: false, error: 'Phiên chơi không tồn tại hoặc đã hết hạn' };
    }

    const existing = this.socketIndex.get(socketId);
    if (existing && (existing.code !== code || existing.playerId !== player.id)) {
      this.detachSocket(socketId);
    }

    if (player.socketId && player.socketId !== socketId) {
      this.socketIndex.delete(player.socketId);
    }

    this.clearCleanupTimer(room);
    player.socketId = socketId;
    player.connected = true;
    this.socketIndex.set(socketId, { code, playerId: player.id });
    this.broadcastRoom(room);
    this.notifyRoomsChange();

    return { ok: true, data: { code: room.code, playerId: player.id } };
  }

  handleDisconnect(socketId: string): void {
    const entry = this.socketIndex.get(socketId);
    if (!entry) return;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(entry.code);
    if (!room) return;

    const player = room.players.find((p) => p.id === entry.playerId);
    if (!player || player.socketId !== socketId) return;

    player.socketId = null;
    player.connected = false;
    this.scheduleCleanupIfEmpty(room);
    this.broadcastRoom(room);
    this.notifyRoomsChange();
  }

  leaveRoom(socketId: string): Ack {
    const entry = this.socketIndex.get(socketId);
    if (!entry) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    this.detachSocket(socketId);
    return { ok: true, data: null };
  }

  updateProfile(socketId: string, rawAvatar?: unknown, rawOutfit?: unknown): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const avatar = rawAvatar === undefined ? found.player.avatar : validateAvatar(rawAvatar);
    if (!avatar) {
      return { ok: false, error: 'Ảnh đại diện không hợp lệ hoặc vượt quá dung lượng' };
    }
    if (rawOutfit !== undefined && !isCatOutfitId(rawOutfit)) {
      return { ok: false, error: 'Trang phục không hợp lệ' };
    }
    found.player.avatar = avatar;
    if (isCatOutfitId(rawOutfit)) found.player.outfitId = rawOutfit;
    this.broadcastRoom(found.room);
    if (found.room.hostId === found.player.id) {
      this.notifyRoomsChange();
    }
    return { ok: true, data: null };
  }

  updateSettings(
    socketId: string,
    settings: RoomSettings,
    rawOptions?: { maxPlayers?: unknown; password?: unknown },
  ): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player } = found;
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Chỉ chủ phòng mới được đổi cài đặt' };
    }
    if (room.status === 'playing' && room.game?.phase.kind !== 'over') {
      return { ok: false, error: 'Không thể đổi cài đặt khi ván đang diễn ra' };
    }
    if (rawOptions?.maxPlayers !== undefined) {
      const validMax = validateMaxPlayers(
        rawOptions.maxPlayers,
        Math.max(MIN_MAX_PLAYERS, room.players.length),
      );
      if (!validMax.ok) return validMax;
      room.maxPlayers = validMax.maxPlayers;
    }
    if (rawOptions && 'password' in rawOptions && rawOptions.password !== undefined) {
      const validPassword = validatePassword(rawOptions.password);
      if (!validPassword.ok) return validPassword;
      room.password = validPassword.password ?? '';
    }
    const rawBombs = Number(settings?.bombCount ?? 0);
    const bombCount =
      Number.isInteger(rawBombs) && rawBombs >= 1 && rawBombs <= 20 ? rawBombs : 0;
    const rawThink = Number(settings?.cardThinkSeconds ?? 0);
    const cardThinkSeconds =
      Number.isFinite(rawThink) && rawThink > 0
        ? Math.min(30, Math.max(5, Math.round(rawThink)))
        : 0;
    room.settings = {
      imploding: Boolean(settings.imploding),
      streaking: Boolean(settings.streaking),
      barking: Boolean(settings.barking),
      zombie: Boolean(settings.zombie),
      ...(settings.custom ? { custom: true } : {}),
      ...(settings.lowHand ? { lowHand: true } : {}),
      ...(settings.noDefuse ? { noDefuse: true } : {}),
      ...(settings.ritual ? { ritual: true } : {}),
      ...(settings.trap ? { trap: true } : {}),
      ...(settings.gamble ? { gamble: true } : {}),
      ...(settings.environment ? { environment: true } : {}),
      ...(settings.dawn ? { dawn: true } : {}),
      ...(settings.dusk ? { dusk: true } : {}),
      bombCount,
      cardThinkSeconds,
    };
    this.broadcastRoom(room);
    this.notifyRoomsChange();
    return { ok: true, data: null };
  }

  sendChat(socketId: string, rawText: unknown): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (text.length < 1 || text.length > 200) {
      return { ok: false, error: 'Tin nhắn phải từ 1 đến 200 ký tự' };
    }

    const { room, player } = found;
    const now = this.now();
    if (
      player.lastChatAt !== undefined &&
      now - player.lastChatAt < this.chatCooldownMs
    ) {
      return { ok: false, error: 'Bạn đang gửi tin nhắn quá nhanh' };
    }

    player.lastChatAt = now;
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      playerId: player.id,
      playerName: player.name,
      avatar: player.avatar,
      text,
      sentAt: now,
    };

    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.shift();
    }

    for (const p of room.players) {
      if (p.connected && p.socketId) {
        this.onChat?.(p.socketId, msg);
      }
    }
    return { ok: true, data: null };
  }

  addBot(socketId: string, rawName?: unknown): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player } = found;
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Chỉ chủ phòng mới được thêm Bot' };
    }
    if (room.status === 'playing' && room.game?.phase.kind !== 'over') {
      return { ok: false, error: 'Không thể thêm Bot khi ván đang diễn ra' };
    }
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: `Phòng đã đủ ${room.maxPlayers} người` };
    }

    const usedNames = new Set(room.players.map((p) => p.name.toLowerCase()));
    const customName =
      typeof rawName === 'string' && rawName.trim().length >= 1 && rawName.trim().length <= 20
        ? rawName.trim()
        : '';
    let botName = customName;
    let botAvatar = 'preset:ninja';

    if (!botName) {
      const candidate =
        BOT_PROFILES.find((p) => !usedNames.has(p.name.toLowerCase())) ??
        BOT_PROFILES[room.players.length % BOT_PROFILES.length];
      botName = usedNames.has(candidate.name.toLowerCase())
        ? `${candidate.name} #${room.players.length + 1}`
        : candidate.name;
      botAvatar = candidate.avatar;
    }

    room.players.push({
      id: crypto.randomUUID(),
      name: botName,
      avatar: botAvatar,
      token: '',
      socketId: null,
      connected: true,
      isBot: true,
    });
    this.broadcastRoom(room);
    this.notifyRoomsChange();
    return { ok: true, data: null };
  }

  startGame(socketId: string): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player } = found;
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Chỉ chủ phòng mới được bắt đầu' };
    }
    if (room.status === 'playing' && room.game?.phase.kind !== 'over') {
      return { ok: false, error: 'Ván chơi đang diễn ra' };
    }
    if (room.players.length < MIN_MAX_PLAYERS || room.players.length > room.maxPlayers) {
      return {
        ok: false,
        error: `Cần từ ${MIN_MAX_PLAYERS} đến ${room.maxPlayers} người chơi để bắt đầu`,
      };
    }

    this.clearNopeTimer(room);
    this.clearActionTimer(room);
    this.clearBotTimer(room);
    room.botNopeCheckedKey = undefined;
    room.game = createGame(
      room.players.map((p) => ({ id: p.id, name: p.name })),
      this.seed(),
      {
        expansions: {
          imploding: room.settings.imploding,
          streaking: room.settings.streaking,
          barking: room.settings.barking,
          zombie: room.settings.zombie,
          custom: Boolean(room.settings.custom),
          lowHand: Boolean(room.settings.lowHand),
          noDefuse: Boolean(room.settings.noDefuse),
          ritual: Boolean(room.settings.ritual),
          trap: Boolean(room.settings.trap),
          gamble: Boolean(room.settings.gamble),
          environment: Boolean(room.settings.environment),
          dawn: Boolean(room.settings.dawn),
          dusk: Boolean(room.settings.dusk),
        },
        ...(room.settings.bombCount && room.settings.bombCount > 0
          ? { bombCount: room.settings.bombCount }
          : {}),
      },
    );
    room.status = 'playing';
    this.syncGameTimers(room);
    this.broadcastRoom(room);
    this.notifyRoomsChange();
    this.scheduleBotStepIfNeeded(room);

    return { ok: true, data: null };
  }

  returnToLobby(socketId: string): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player } = found;
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Chỉ chủ phòng mới được về phòng chờ' };
    }
    if (room.status !== 'playing' || room.game?.phase.kind !== 'over') {
      return { ok: false, error: 'Chỉ có thể về phòng chờ sau khi ván kết thúc' };
    }

    this.clearNopeTimer(room);
    this.clearActionTimer(room);
    this.clearBotTimer(room);
    room.botNopeCheckedKey = undefined;
    room.status = 'lobby';
    room.game = undefined;
    this.broadcastRoom(room);
    this.notifyRoomsChange();

    return { ok: true, data: null };
  }

  kickPlayer(socketId: string, targetPlayerId: string): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player: caller } = found;
    if (room.hostId !== caller.id) {
      return { ok: false, error: 'Chỉ chủ phòng mới có quyền loại người chơi' };
    }
    if (targetPlayerId === caller.id) {
      return { ok: false, error: 'Không thể tự loại chính mình' };
    }

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) {
      return { ok: false, error: 'Không tìm thấy người chơi' };
    }
    const target = room.players[idx];

    if (room.status === 'lobby' || room.game?.phase.kind === 'over') {
      room.players.splice(idx, 1);
      if (target.socketId) {
        this.socketIndex.delete(target.socketId);
      }
      this.broadcastRoom(room);
      this.notifyRoomsChange();
      return { ok: true, data: null };
    }

    if (room.game) {
      if (target.connected) {
        return { ok: false, error: 'Chỉ có thể loại người chơi đang mất kết nối trong ván' };
      }
      const res = eliminatePlayer(room.game, target.id);
      if (!res.ok) return res;
      room.game = res.state;
      this.syncGameTimers(room);
      this.broadcastRoom(room);
      this.scheduleBotStepIfNeeded(room);
      return { ok: true, data: null };
    }

    return { ok: false, error: 'Không thể loại người chơi lúc này' };
  }

  sendEmote(socketId: string, rawEmote: unknown): boolean {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) return false;
    if (typeof rawEmote !== 'string' || !EMOTE_SET.has(rawEmote)) return false;

    const { room, player } = found;
    const now = this.now();
    if (
      player.lastEmoteAt !== undefined &&
      now - player.lastEmoteAt < this.emoteCooldownMs
    ) {
      return false;
    }

    player.lastEmoteAt = now;
    const event: EmoteEvent = {
      id: crypto.randomUUID(),
      playerId: player.id,
      playerName: player.name,
      emote: rawEmote as Emote,
    };

    for (const p of room.players) {
      if (p.connected && p.socketId) {
        this.onEmote?.(p.socketId, event);
      }
    }
    return true;
  }

  handleAction(socketId: string, action: Action): Ack {
    const found = this.getRoomAndPlayer(socketId);
    if (!found) {
      return { ok: false, error: 'Bạn chưa ở trong phòng nào' };
    }
    const { room, player } = found;
    if (room.status !== 'playing' || !room.game) {
      return { ok: false, error: 'Ván chơi chưa bắt đầu' };
    }

    if (action.type === 'passNope') {
      if (room.game.phase.kind !== 'nope') {
        return { ok: true, data: null };
      }
      room.nopePassedIds ??= new Set();
      room.nopePassedIds.add(player.id);
      const p = room.game.phase;
      const connectedHumans = room.players.filter((rp) => !rp.isBot && rp.connected);
      const waitingHumans =
        connectedHumans.length === 1
          ? connectedHumans
          : p.nopes % 2 === 1
            ? connectedHumans
            : connectedHumans.filter((rp) => rp.id !== p.action.actorId);
      const allHumansPassed = waitingHumans.every((rp) => room.nopePassedIds?.has(rp.id));
      const botIds = new Set(room.players.filter((rp) => rp.isBot).map((rp) => rp.id));
      const botPending =
        botIds.size > 0 && decideBotAction(room.game, botIds, { allowNope: true }) !== null;
      if (allHumansPassed && !botPending) {
        this.resolveNope(room.code);
      } else {
        this.broadcastRoom(room);
      }
      return { ok: true, data: null };
    }

    const res = applyAction(room.game, player.id, action);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    room.game = res.state;
    this.syncGameTimers(room);

    this.broadcastRoom(room);
    this.scheduleBotStepIfNeeded(room);
    return { ok: true, data: null };
  }

  resolveNope(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    this.clearNopeTimer(room);
    room.botNopeCheckedKey = undefined;
    room.nopePassedIds = undefined;
    if (room.game?.phase.kind !== 'nope') return;

    room.game = resolvePending(room.game);
    this.syncGameTimers(room);
    this.broadcastRoom(room);
    this.scheduleBotStepIfNeeded(room);
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearNopeTimer(room);
      this.clearActionTimer(room);
      this.clearCleanupTimer(room);
      this.clearBotTimer(room);
    }
    this.rooms.clear();
    this.socketIndex.clear();
  }

  private detachSocket(socketId: string): void {
    const entry = this.socketIndex.get(socketId);
    if (!entry) return;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(entry.code);
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === entry.playerId);
    if (idx === -1) return;
    const player = room.players[idx];

    if (room.status === 'lobby' || room.game?.phase.kind === 'over') {
      room.players.splice(idx, 1);
      if (room.players.length === 0 || room.players.every((p) => p.isBot)) {
        this.deleteRoom(room);
        return;
      }
      if (room.hostId === player.id) {
        room.hostId = (room.players.find((p) => !p.isBot) ?? room.players[0]).id;
      }
      this.scheduleCleanupIfEmpty(room);
      this.broadcastRoom(room);
      this.notifyRoomsChange();
      return;
    }

    if (player.socketId === socketId) {
      player.socketId = null;
      player.connected = false;
      this.scheduleCleanupIfEmpty(room);
      this.broadcastRoom(room);
      this.notifyRoomsChange();
    }
  }

  private getRoomAndPlayer(socketId: string): { room: Room; player: RoomPlayer } | null {
    const entry = this.socketIndex.get(socketId);
    if (!entry) return null;
    const room = this.rooms.get(entry.code);
    if (!room) return null;
    const player = room.players.find((p) => p.id === entry.playerId);
    if (!player) return null;
    return { room, player };
  }

  private broadcastRoom(room: Room): void {
    const lobbyPlayers: LobbyPlayer[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      outfitId: p.outfitId ?? 'default',
      connected: p.connected,
      isHost: p.id === room.hostId,
      ...(p.isBot ? { isBot: true } : {}),
    }));

    const nopeRemainingMs =
      room.game?.phase.kind === 'nope' && room.nopeEndsAt !== undefined
        ? Math.max(0, room.nopeEndsAt - this.now())
        : undefined;
    const actionRemainingMs =
      room.game &&
      room.game.phase.kind !== 'nope' &&
      room.game.phase.kind !== 'over' &&
      room.actionEndsAt !== undefined &&
      room.actionActorId !== undefined
        ? Math.max(0, room.actionEndsAt - this.now())
        : undefined;

    for (const player of room.players) {
      if (!player.connected || !player.socketId) continue;
      const game = room.game ? viewFor(room.game, player.id) : undefined;
      if (game) {
        game.players = game.players.map((p) => ({
          ...p,
          outfitId: lobbyPlayers.find((member) => member.id === p.id)?.outfitId ?? 'default',
        }));
      }
      const view: RoomView = {
        code: room.code,
        hostId: room.hostId,
        myId: player.id,
        players: lobbyPlayers,
        maxPlayers: room.maxPlayers,
        hasPassword: room.password.length > 0,
        status: room.status,
        settings: { ...room.settings },
        chat: [...room.chat],
        ...(game ? { game } : {}),
        ...(nopeRemainingMs !== undefined ? { nopeRemainingMs } : {}),
        ...(room.game?.phase.kind === 'nope' && room.nopePassedIds?.size
          ? { nopePassedIds: [...room.nopePassedIds] }
          : {}),
        ...(actionRemainingMs !== undefined
          ? { actionRemainingMs, actionActorId: room.actionActorId }
          : {}),
      };
      this.onBroadcast(player.socketId, view);
    }
  }

  private clearBotTimer(room: Room): void {
    if (room.botTimer !== undefined) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }
  }

  private canHumanReactInNope(game: GameState, playerId: string): boolean {
    if (game.phase.kind !== 'nope') return false;
    if (game.activeEnvironment?.card.type === 'envSilentValley') return false;
    const actor = game.players.find((pl) => pl.id === playerId);
    if (!actor || actor.blind || (!actor.alive && !game.zombieEnabled)) return false;
    for (const c of actor.hand) {
      if (c.type === 'counterNope') {
        const fodder = actor.hand.find(
          (other) =>
            other.id !== c.id &&
            other.type !== 'exploding' &&
            other.type !== 'imploding' &&
            other.type !== 'megaBomb',
        );
        if (fodder && applyAction(game, playerId, { type: 'nope', cardId: c.id, discardCardId: fodder.id }).ok) {
          return true;
        }
        continue;
      }
      if (applyAction(game, playerId, { type: 'nope', cardId: c.id }).ok) {
        return true;
      }
    }
    return false;
  }

  private scheduleBotStepIfNeeded(room: Room): void {
    this.clearBotTimer(room);
    if (room.status !== 'playing' || !room.game || room.game.phase.kind === 'over') {
      return;
    }
    const botIds = new Set(room.players.filter((p) => p.isBot).map((p) => p.id));
    if (botIds.size === 0) return;

    if (room.game.phase.kind === 'nope') {
      const p = room.game.phase;
      const nopeKey = `${p.action.actorId}:${p.action.kind}:${p.nopes}`;
      if (room.botNopeCheckedKey === nopeKey) return;
      const probe = decideBotAction(room.game, botIds, { allowNope: true });
      if (!probe) {
        room.botNopeCheckedKey = nopeKey;
        const humans = room.players.filter((rp) => !rp.isBot && rp.connected);
        if (humans.length === 1 && this.nopeWindowMs >= 1500 && room.nopeEndsAt !== undefined) {
          const human = humans[0];
          const humanCouldCare =
            (p.nopes % 2 === 1 || human.id !== p.action.actorId) &&
            this.canHumanReactInNope(room.game, human.id);
          if (!humanCouldCare) {
            const remaining = Math.max(50, room.nopeEndsAt - this.now());
            const shortMs = Math.min(remaining, 750);
            if (shortMs < remaining) {
              this.clearNopeTimer(room);
              room.nopeEndsAt = this.now() + shortMs;
              room.nopeTimer = setTimeout(() => {
                this.resolveNope(room.code);
              }, shortMs);
              this.broadcastRoom(room);
            }
          }
        }
        return;
      }
      const delay = Math.min(this.botThinkDelayMs, Math.max(50, Math.floor(this.nopeWindowMs * 0.45)));
      room.botTimer = setTimeout(() => {
        this.runBotStep(room.code, true);
      }, delay);
      return;
    }

    const decision = decideBotAction(room.game, botIds);
    if (!decision) return;

    room.botTimer = setTimeout(() => {
      this.runBotStep(room.code, false);
    }, this.botThinkDelayMs);
  }

  private runBotStep(code: string, allowNope: boolean): void {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.game || room.game.phase.kind === 'over') {
      return;
    }
    room.botTimer = undefined;
    const botIds = new Set(room.players.filter((p) => p.isBot).map((p) => p.id));
    if (botIds.size === 0) return;

    if (room.game.phase.kind === 'nope') {
      const p = room.game.phase;
      room.botNopeCheckedKey = `${p.action.actorId}:${p.action.kind}:${p.nopes}`;
    }

    const decision = decideBotAction(room.game, botIds, { allowNope });
    if (!decision) return;

    let res = applyAction(room.game, decision.actorId, decision.action);
    if (!res.ok && room.game.phase.kind === 'play') {
      res = applyAction(room.game, decision.actorId, { type: 'draw' });
    }
    if (!res.ok) return;

    room.game = res.state;
    this.syncGameTimers(room);

    this.broadcastRoom(room);
    this.scheduleBotStepIfNeeded(room);
  }

  private syncGameTimers(room: Room): void {
    if (room.status !== 'playing' || !room.game || room.game.phase.kind === 'over') {
      this.clearNopeTimer(room);
      this.clearActionTimer(room);
      room.botNopeCheckedKey = undefined;
      return;
    }
    if (room.game.phase.kind === 'nope') {
      this.clearActionTimer(room);
      this.resetNopeTimer(room);
    } else {
      this.clearNopeTimer(room);
      room.botNopeCheckedKey = undefined;
      this.resetActionTimer(room);
    }
  }

  private resolveWaitingHumanId(room: Room): string | null {
    if (room.status !== 'playing' || !room.game) return null;
    if ((room.settings.cardThinkSeconds ?? 0) <= 0) return null;
    const phase = room.game.phase;
    let actorId: string | undefined;
    switch (phase.kind) {
      case 'nope':
      case 'over':
        return null;
      case 'play':
        actorId = room.game.players[room.game.turnIndex]?.id;
        break;
      case 'favor':
      case 'greedyTrade':
      case 'guardedSteal':
        actorId = phase.victimId;
        break;
      case 'garbage':
      case 'potluck':
      case 'feedDead':
        actorId = phase.pendingPlayerIds[0];
        break;
      case 'rpsDuel': {
        actorId = [phase.challengerId, phase.opponentId].find((id) => {
          if (phase.choices[id]) return false;
          const gp = room.game!.players.find((p) => p.id === id);
          const rp = room.players.find((p) => p.id === id);
          return Boolean(gp?.alive && rp && !rp.isBot);
        });
        break;
      }
      case 'ritualEqualize': {
        actorId = phase.pendingPlayerIds.find((id) => {
          const gp = room.game!.players.find((p) => p.id === id);
          const rp = room.players.find((p) => p.id === id);
          return Boolean(gp?.alive && rp && !rp.isBot);
        });
        break;
      }
      case 'ritualTribute':
        actorId = phase.actorId;
        break;
      case 'dawnClarity':
      case 'duskHazyMoon':
        actorId = phase.pendingPlayerIds[0];
        break;
      case 'duskMoonlightGuide':
        actorId = phase.victimId;
        break;
      default:
        actorId = phase.playerId;
        break;
    }
    if (!actorId) return null;
    const gamePlayer = room.game.players.find((p) => p.id === actorId);
    if (!gamePlayer?.alive) return null;
    const roomPlayer = room.players.find((p) => p.id === actorId);
    if (!roomPlayer || roomPlayer.isBot) return null;
    return actorId;
  }

  private resetActionTimer(room: Room): void {
    this.clearActionTimer(room);
    const actorId = this.resolveWaitingHumanId(room);
    const seconds = room.settings.cardThinkSeconds ?? 0;
    if (!actorId || seconds <= 0) return;
    const durationMs = seconds * 1000;
    room.actionActorId = actorId;
    room.actionEndsAt = this.now() + durationMs;
    room.actionTimer = setTimeout(() => {
      this.handleActionTimeout(room.code);
    }, durationMs);
  }

  private clearActionTimer(room: Room): void {
    if (room.actionTimer !== undefined) {
      clearTimeout(room.actionTimer);
      room.actionTimer = undefined;
    }
    room.actionEndsAt = undefined;
    room.actionActorId = undefined;
  }

  private handleActionTimeout(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    this.clearActionTimer(room);
    if (room.status !== 'playing' || !room.game || room.game.phase.kind === 'over') {
      return;
    }
    const actorId = this.resolveWaitingHumanId(room);
    if (!actorId) {
      this.broadcastRoom(room);
      return;
    }
    const action: Action | undefined =
      room.game.phase.kind === 'play'
        ? { type: 'draw' }
        : decideBotAction(room.game, new Set([actorId]), { allowNope: false })?.action;
    if (!action) {
      this.broadcastRoom(room);
      return;
    }
    const res = applyAction(room.game, actorId, action);
    if (!res.ok) {
      this.broadcastRoom(room);
      return;
    }
    const actorName = room.players.find((p) => p.id === actorId)?.name ?? 'Người chơi';
    const nextLog = [
      ...res.state.log,
      `⏱️ Hết giờ suy nghĩ — tự động xử lý cho ${actorName}.`,
    ];
    if (nextLog.length > 40) nextLog.shift();
    room.game = { ...res.state, log: nextLog };
    this.syncGameTimers(room);
    this.broadcastRoom(room);
    this.scheduleBotStepIfNeeded(room);
  }

  private resetNopeTimer(room: Room): void {
    this.clearNopeTimer(room);
    room.nopePassedIds = undefined;
    room.nopeEndsAt = this.now() + this.nopeWindowMs;
    room.nopeTimer = setTimeout(() => {
      this.resolveNope(room.code);
    }, this.nopeWindowMs);
  }

  private clearNopeTimer(room: Room): void {
    if (room.nopeTimer !== undefined) {
      clearTimeout(room.nopeTimer);
      room.nopeTimer = undefined;
    }
    room.nopeEndsAt = undefined;
  }

  private clearCleanupTimer(room: Room): void {
    if (room.cleanupTimer !== undefined) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = undefined;
    }
  }

  private scheduleCleanupIfEmpty(room: Room): void {
    if (room.players.some((p) => !p.isBot && p.connected)) return;
    this.clearCleanupTimer(room);
    room.cleanupTimer = setTimeout(() => {
      this.deleteRoom(room);
    }, this.emptyRoomTtlMs);
  }

  private deleteRoom(room: Room): void {
    this.clearNopeTimer(room);
    this.clearActionTimer(room);
    this.clearCleanupTimer(room);
    this.clearBotTimer(room);
    this.rooms.delete(room.code);
    this.notifyRoomsChange();
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Không thể tạo mã phòng mới');
  }
}
