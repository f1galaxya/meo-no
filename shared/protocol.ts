import type { Action, CatOutfitId, PlayerView } from './types.ts';

export const EMOTES = ['😼', '😱', '💣', '🙏', '😂', '🔥'] as const;
export type Emote = (typeof EMOTES)[number];

export interface PresetAvatar {
  id: string;
  emoji: string;
  bg: string;
  label: string;
}

export const PRESET_AVATARS: readonly PresetAvatar[] = [
  { id: 'preset:orange', emoji: '🐱', bg: '#ea580c', label: 'Mèo Cam' },
  { id: 'preset:night', emoji: '🐈‍⬛', bg: '#334155', label: 'Mèo Đen' },
  { id: 'preset:bomb', emoji: '💣', bg: '#b91c1c', label: 'Mèo Bom' },
  { id: 'preset:ninja', emoji: '🗡️', bg: '#4338ca', label: 'Kiếm Khách' },
  { id: 'preset:crown', emoji: '👑', bg: '#ca8a04', label: 'Hoàng Gia' },
  { id: 'preset:astro', emoji: '🚀', bg: '#0284c7', label: 'Phi Hành Gia' },
  { id: 'preset:melon', emoji: '🍉', bg: '#16a34a', label: 'Dưa Hấu' },
  { id: 'preset:ghost', emoji: '👻', bg: '#7e22ce', label: 'Bóng Ma' },
] as const;

export const DEFAULT_AVATAR = 'preset:orange';

export interface RoomSettings {
  imploding: boolean;
  streaking: boolean;
  barking: boolean;
  zombie: boolean;
  custom?: boolean;
  lowHand?: boolean;
  noDefuse?: boolean;
  ritual?: boolean;
  trap?: boolean;
  gamble?: boolean;
  environment?: boolean;
  dawn?: boolean;
  dusk?: boolean;
  bombCount?: number;
  cardThinkSeconds?: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  avatar: string;
  text: string;
  sentAt: number;
}

export interface EmoteEvent {
  id: string;
  playerId: string;
  playerName: string;
  emote: Emote;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  avatar: string;
  outfitId?: CatOutfitId;
  connected: boolean;
  isHost: boolean;
  isBot?: boolean;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  hostAvatar: string;
  playerCount: number;
  maxPlayers: number;
  botCount: number;
  status: 'lobby' | 'playing';
  hasPassword: boolean;
  modeLabel: string;
  createdAt: number;
}

export interface RoomView {
  code: string;
  hostId: string;
  myId: string;
  players: LobbyPlayer[];
  maxPlayers: number;
  hasPassword: boolean;
  status: 'lobby' | 'playing';
  settings: RoomSettings;
  chat: ChatMessage[];
  game?: PlayerView;
  nopeRemainingMs?: number;
  nopePassedIds?: string[];
  actionRemainingMs?: number;
  actionActorId?: string;
}

export type Ack<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface CreateRoomResult {
  code: string;
  playerId: string;
  token: string;
}

export interface JoinRoomResult {
  code: string;
  playerId: string;
  token: string;
}

export interface ReconnectResult {
  code: string;
  playerId: string;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: {
      name: string;
      avatar?: string;
      outfitId?: CatOutfitId;
      maxPlayers?: number;
      password?: string;
    },
    cb: (res: Ack<CreateRoomResult>) => void,
  ) => void;
  'room:join': (
    payload: {
      code: string;
      name: string;
      avatar?: string;
      outfitId?: CatOutfitId;
      password?: string;
    },
    cb: (res: Ack<JoinRoomResult>) => void,
  ) => void;
  'room:reconnect': (
    payload: { code: string; token: string },
    cb: (res: Ack<ReconnectResult>) => void,
  ) => void;
  'room:list': (cb: (res: Ack<PublicRoomSummary[]>) => void) => void;
  'room:leave': (cb?: (res: Ack) => void) => void;
  'room:addBot': (payload?: { name?: string }, cb?: (res: Ack) => void) => void;
  'room:start': (cb?: (res: Ack) => void) => void;
  'room:returnToLobby': (cb?: (res: Ack) => void) => void;
  'room:kick': (payload: { playerId: string }, cb?: (res: Ack) => void) => void;
  'room:emote': (payload: { emote: string }) => void;
  'room:updateProfile': (
    payload: { avatar?: string; outfitId?: CatOutfitId },
    cb?: (res: Ack) => void,
  ) => void;
  'room:updateSettings': (
    payload: { settings: RoomSettings; maxPlayers?: number; password?: string | null },
    cb?: (res: Ack) => void,
  ) => void;
  'room:chat': (
    payload: { text: string },
    cb?: (res: Ack) => void,
  ) => void;
  'game:action': (action: Action, cb?: (res: Ack) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (view: RoomView) => void;
  'lobby:rooms': (rooms: PublicRoomSummary[]) => void;
  'room:emote': (event: EmoteEvent) => void;
  'room:chat': (message: ChatMessage) => void;
}
