import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type {
  Ack,
  ClientToServerEvents,
  ServerToClientEvents,
} from '../shared/protocol.ts';
import type { Action, CardType } from '../shared/types.ts';
import { ALL_CARD_TYPES } from '../shared/cards.ts';
import { RoomManager } from './rooms.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultDistDir = path.resolve(__dirname, '../dist');
const defaultReleaseDir = path.resolve(__dirname, '../release');
const VALID_CARD_TYPES = new Set<string>(ALL_CARD_TYPES);

function readPackageMeta(): { version: string; githubRepo: string | null } {
  try {
    const pkgPath = path.resolve(__dirname, '../package.json');
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      version?: unknown;
      build?: { publish?: Array<{ provider?: unknown; owner?: unknown; repo?: unknown }> };
    };
    const version = typeof parsed.version === 'string' ? parsed.version : '0.1.0';
    const ghPub = parsed.build?.publish?.find((p) => p?.provider === 'github');
    const githubRepo =
      typeof ghPub?.owner === 'string' && typeof ghPub?.repo === 'string'
        ? `${ghPub.owner}/${ghPub.repo}`
        : 'f1galaxya/meo-no';
    return { version, githubRepo };
  } catch {
    return { version: '0.1.0', githubRepo: 'f1galaxya/meo-no' };
  }
}

const PACKAGE_META = readPackageMeta();
const APP_VERSION = PACKAGE_META.version;
const DEFAULT_GITHUB_REPO = PACKAGE_META.githubRepo;

export interface PcInstallerInfo {
  available: boolean;
  external: boolean;
  externalUrl?: string;
  filename: string | null;
  sizeBytes: number | null;
  version: string;
  downloadUrl: string | null;
  filePath?: string;
}

export function resolvePcInstaller(releaseDir: string): PcInstallerInfo {
  const externalUrl = process.env.PC_DOWNLOAD_URL?.trim();
  if (externalUrl) {
    return {
      available: true,
      external: true,
      externalUrl,
      filename: 'Meo-No-Vo-Lam-Setup.exe',
      sizeBytes: null,
      version: APP_VERSION,
      downloadUrl: '/api/download/pc',
    };
  }

  try {
    if (!fs.existsSync(releaseDir)) {
      return {
        available: false,
        external: false,
        filename: null,
        sizeBytes: null,
        version: APP_VERSION,
        downloadUrl: null,
      };
    }

    const candidates = fs
      .readdirSync(releaseDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.toLowerCase().endsWith('.exe') &&
          !/^uninstall/i.test(entry.name),
      )
      .map((entry) => {
        const fullPath = path.join(releaseDir, entry.name);
        const stat = fs.statSync(fullPath);
        return {
          name: entry.name,
          fullPath,
          stat,
          isSetup: /setup/i.test(entry.name),
        };
      })
      .sort((a, b) => {
        if (a.isSetup !== b.isSetup) return a.isSetup ? -1 : 1;
        return b.stat.mtimeMs - a.stat.mtimeMs;
      });

    const chosen = candidates[0];
    if (!chosen) {
      return {
        available: false,
        external: false,
        filename: null,
        sizeBytes: null,
        version: APP_VERSION,
        downloadUrl: null,
      };
    }

    return {
      available: true,
      external: false,
      filename: chosen.name,
      sizeBytes: chosen.stat.size,
      version: APP_VERSION,
      downloadUrl: '/api/download/pc',
      filePath: chosen.fullPath,
    };
  } catch {
    return {
      available: false,
      external: false,
      filename: null,
      sizeBytes: null,
      version: APP_VERSION,
      downloadUrl: null,
    };
  }
}

const GITHUB_RELEASE_HIT_TTL_MS = 5 * 60 * 1000;
const GITHUB_RELEASE_MISS_TTL_MS = 60 * 1000;
const githubReleaseCache = new Map<string, { expiresAt: number; info: PcInstallerInfo }>();

function parseLatestYml(text: string): {
  version?: string;
  filename?: string;
  sizeBytes?: number;
} {
  const versionMatch = text.match(/^version:\s*['"]?([^'"\r\n]+)['"]?/m);
  const pathMatch = text.match(/^path:\s*['"]?([^'"\r\n]+)['"]?/m);
  const urlMatch = text.match(/^\s*-\s*url:\s*['"]?([^'"\r\n]+)['"]?/m);
  const sizeMatch = text.match(/^\s*size:\s*(\d+)/m);

  const rawFile = (pathMatch?.[1] ?? urlMatch?.[1] ?? '').trim();
  const validFile =
    rawFile.toLowerCase().endsWith('.exe') &&
    !rawFile.includes('/') &&
    !rawFile.includes('\\') &&
    !rawFile.includes('..') &&
    !/^uninstall/i.test(rawFile);

  const sizeVal = sizeMatch ? Number(sizeMatch[1]) : NaN;
  return {
    ...(versionMatch ? { version: versionMatch[1].trim().replace(/^v/i, '') } : {}),
    ...(validFile ? { filename: rawFile } : {}),
    ...(Number.isFinite(sizeVal) && sizeVal > 0 ? { sizeBytes: sizeVal } : {}),
  };
}

export async function resolvePcInstallerAsync(
  releaseDir: string,
  options: { githubRepo?: string | null; fetchImpl?: typeof fetch } = {},
): Promise<PcInstallerInfo> {
  const localOrEnv = resolvePcInstaller(releaseDir);
  if (localOrEnv.available) {
    return localOrEnv;
  }

  const rawRepo =
    options.githubRepo !== undefined
      ? options.githubRepo
      : process.env.PC_GITHUB_REPO?.trim() || DEFAULT_GITHUB_REPO;

  const repo = typeof rawRepo === 'string' ? rawRepo.trim() : '';
  if (!repo || repo.toLowerCase() === 'off') {
    return localOrEnv;
  }

  const useCache = !options.fetchImpl;
  const now = Date.now();
  if (useCache) {
    const cached = githubReleaseCache.get(repo);
    if (cached && cached.expiresAt > now) {
      return cached.info;
    }
  }

  const fetcher = options.fetchImpl ?? fetch;
  const ghToken = process.env.GITHUB_TOKEN?.trim();

  // 1) Primary: fetch latest.yml from GitHub web CDN (no 60 req/hr API IP rate limit)
  try {
    const ymlHeaders: Record<string, string> = { 'User-Agent': 'meo-no-server' };
    if (ghToken) ymlHeaders.Authorization = `Bearer ${ghToken}`;
    const ymlRes = await fetcher(`https://github.com/${repo}/releases/latest/download/latest.yml`, {
      headers: ymlHeaders,
      signal: AbortSignal.timeout(6000),
    });
    if (ymlRes.ok) {
      const parsed = parseLatestYml(await ymlRes.text());
      if (parsed.filename) {
        const resolved: PcInstallerInfo = {
          available: true,
          external: true,
          externalUrl: `https://github.com/${repo}/releases/latest/download/${encodeURIComponent(parsed.filename)}`,
          filename: parsed.filename,
          sizeBytes: parsed.sizeBytes ?? null,
          version: parsed.version || APP_VERSION,
          downloadUrl: '/api/download/pc',
        };
        if (useCache) {
          githubReleaseCache.set(repo, { expiresAt: now + GITHUB_RELEASE_HIT_TTL_MS, info: resolved });
        }
        return resolved;
      }
    }
  } catch {
    // Fall through to GitHub REST API lookup
  }

  // 2) Secondary fallback: GitHub Releases API (in case latest.yml was omitted)
  const apiHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'meo-no-server',
  };
  if (ghToken) {
    apiHeaders.Authorization = `Bearer ${ghToken}`;
  }

  try {
    const res = await fetcher(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: apiHeaders,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      if (useCache) {
        githubReleaseCache.set(repo, { expiresAt: now + GITHUB_RELEASE_MISS_TTL_MS, info: localOrEnv });
      }
      return localOrEnv;
    }

    const data = (await res.json()) as {
      tag_name?: unknown;
      assets?: Array<{ name?: unknown; size?: unknown; browser_download_url?: unknown }>;
    };
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const exeAssets = assets
      .filter(
        (asset) =>
          typeof asset.name === 'string' &&
          asset.name.toLowerCase().endsWith('.exe') &&
          !/^uninstall/i.test(asset.name) &&
          typeof asset.browser_download_url === 'string' &&
          /^https:\/\//i.test(asset.browser_download_url),
      )
      .sort((a, b) => {
        const aSetup = /setup/i.test(String(a.name));
        const bSetup = /setup/i.test(String(b.name));
        if (aSetup !== bSetup) return aSetup ? -1 : 1;
        return 0;
      });

    const chosen = exeAssets[0];
    if (!chosen || typeof chosen.name !== 'string' || typeof chosen.browser_download_url !== 'string') {
      if (useCache) {
        githubReleaseCache.set(repo, { expiresAt: now + GITHUB_RELEASE_MISS_TTL_MS, info: localOrEnv });
      }
      return localOrEnv;
    }

    const tag = typeof data.tag_name === 'string' ? data.tag_name.trim().replace(/^v/i, '') : '';
    const resolved: PcInstallerInfo = {
      available: true,
      external: true,
      externalUrl: chosen.browser_download_url,
      filename: chosen.name,
      sizeBytes: typeof chosen.size === 'number' ? chosen.size : null,
      version: tag || APP_VERSION,
      downloadUrl: '/api/download/pc',
    };
    if (useCache) {
      githubReleaseCache.set(repo, { expiresAt: now + GITHUB_RELEASE_HIT_TTL_MS, info: resolved });
    }
    return resolved;
  } catch {
    if (useCache) {
      githubReleaseCache.set(repo, { expiresAt: now + GITHUB_RELEASE_MISS_TTL_MS, info: localOrEnv });
    }
    return localOrEnv;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reply<T>(cb: unknown, res: Ack<T>): void {
  if (typeof cb === 'function') {
    (cb as (r: Ack<T>) => void)(res);
  }
}

export function parseAction(raw: unknown): Action | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') return null;

  switch (raw.type) {
    case 'play': {
      if (!Array.isArray(raw.cardIds) || !raw.cardIds.every((id) => typeof id === 'number')) {
        return null;
      }
      if (raw.targetId !== undefined && typeof raw.targetId !== 'string') return null;
      if (raw.targetId2 !== undefined && typeof raw.targetId2 !== 'string') return null;
      if (raw.namedType !== undefined && (typeof raw.namedType !== 'string' || !VALID_CARD_TYPES.has(raw.namedType))) {
        return null;
      }
      if (raw.gambleBet !== undefined && raw.gambleBet !== 'high' && raw.gambleBet !== 'low') {
        return null;
      }
      const divineMode =
        raw.divineMode === 'attack3' ||
        raw.divineMode === 'future4' ||
        raw.divineMode === 'skip2'
          ? raw.divineMode
          : undefined;
      return {
        type: 'play',
        cardIds: raw.cardIds,
        ...(raw.targetId !== undefined ? { targetId: raw.targetId } : {}),
        ...(raw.targetId2 !== undefined ? { targetId2: raw.targetId2 } : {}),
        ...(raw.namedType !== undefined ? { namedType: raw.namedType as CardType } : {}),
        ...(divineMode ? { divineMode } : {}),
        ...(typeof raw.drawCount === 'number' ? { drawCount: raw.drawCount } : {}),
        ...(typeof raw.taxDiscardCardId === 'number'
          ? { taxDiscardCardId: raw.taxDiscardCardId }
          : {}),
        ...(typeof raw.tradeCardId === 'number' ? { tradeCardId: raw.tradeCardId } : {}),
        ...(raw.gambleBet !== undefined ? { gambleBet: raw.gambleBet } : {}),
      };
    }
    case 'nope':
      return typeof raw.cardId === 'number' ? { type: 'nope', cardId: raw.cardId } : null;
    case 'draw':
      return { type: 'draw' };
    case 'giveFavor':
      return typeof raw.cardId === 'number' ? { type: 'giveFavor', cardId: raw.cardId } : null;
    case 'placeExploding':
      if (typeof raw.position !== 'number') return null;
      if (raw.revivePlayerId !== undefined && typeof raw.revivePlayerId !== 'string') {
        return null;
      }
      if (raw.luckyTargetId !== undefined && typeof raw.luckyTargetId !== 'string') {
        return null;
      }
      if (
        raw.sacrificeCardIds !== undefined &&
        (!Array.isArray(raw.sacrificeCardIds) ||
          !raw.sacrificeCardIds.every((id) => typeof id === 'number'))
      ) {
        return null;
      }
      return {
        type: 'placeExploding',
        position: raw.position,
        ...(raw.revivePlayerId !== undefined ? { revivePlayerId: raw.revivePlayerId } : {}),
        ...(raw.luckyTargetId !== undefined ? { luckyTargetId: raw.luckyTargetId } : {}),
        ...(raw.sacrificeCardIds !== undefined
          ? { sacrificeCardIds: raw.sacrificeCardIds }
          : {}),
      };
    case 'placeImploding':
      return typeof raw.position === 'number'
        ? { type: 'placeImploding', position: raw.position }
        : null;
    case 'reorderFuture':
      return Array.isArray(raw.cardIds) &&
        raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'reorderFuture', cardIds: raw.cardIds }
        : null;
    case 'submitGarbage':
      return typeof raw.cardId === 'number'
        ? { type: 'submitGarbage', cardId: raw.cardId }
        : null;
    case 'submitPotluck':
      return typeof raw.cardId === 'number'
        ? { type: 'submitPotluck', cardId: raw.cardId }
        : null;
    case 'placeBury':
      return typeof raw.position === 'number'
        ? { type: 'placeBury', position: raw.position }
        : null;
    case 'resolveDigDeeper':
      return typeof raw.keep === 'boolean'
        ? { type: 'resolveDigDeeper', keep: raw.keep }
        : null;
    case 'submitFeedDead':
      return typeof raw.cardId === 'number'
        ? { type: 'submitFeedDead', cardId: raw.cardId }
        : null;
    case 'clairvoyance':
      return typeof raw.cardId === 'number'
        ? { type: 'clairvoyance', cardId: raw.cardId }
        : null;
    case 'instantDraw':
      return typeof raw.cardId === 'number'
        ? { type: 'instantDraw', cardId: raw.cardId }
        : null;
    case 'lootCorpse':
      return typeof raw.cardId === 'number'
        ? { type: 'lootCorpse', cardId: raw.cardId }
        : null;
    case 'counterSteal':
      return typeof raw.cardId === 'number'
        ? { type: 'counterSteal', cardId: raw.cardId }
        : null;
    case 'resolveChoiceTrap':
      return raw.choice === 'defuse' || raw.choice === 'discardOthers'
        ? { type: 'resolveChoiceTrap', choice: raw.choice }
        : null;
    case 'resolveDrawThreeBottom':
      return typeof raw.bottomCardId === 'number'
        ? { type: 'resolveDrawThreeBottom', bottomCardId: raw.bottomCardId }
        : null;
    case 'resolveGreedyTrade':
      return Array.isArray(raw.cardIds) && raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveGreedyTrade', cardIds: raw.cardIds }
        : null;
    case 'resolveGuardedSteal':
      return Array.isArray(raw.protectCardIds) &&
        raw.protectCardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveGuardedSteal', protectCardIds: raw.protectCardIds }
        : null;
    case 'resolveNoDefuseFuture':
      return Array.isArray(raw.discardCardIds) &&
        raw.discardCardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveNoDefuseFuture', discardCardIds: raw.discardCardIds }
        : null;
    case 'resolveHandLimit':
      return Array.isArray(raw.discardCardIds) &&
        raw.discardCardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveHandLimit', discardCardIds: raw.discardCardIds }
        : null;
    case 'resolveRescue':
      return typeof raw.targetId === 'string'
        ? { type: 'resolveRescue', targetId: raw.targetId }
        : null;
    case 'submitRps':
      return raw.choice === 'rock' || raw.choice === 'paper' || raw.choice === 'scissors'
        ? { type: 'submitRps', choice: raw.choice }
        : null;
    case 'resolveRitualEqualize':
      return Array.isArray(raw.discardCardIds) &&
        raw.discardCardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveRitualEqualize', discardCardIds: raw.discardCardIds }
        : null;
    case 'resolveRitualTribute':
      return Array.isArray(raw.cardIds) && raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveRitualTribute', cardIds: raw.cardIds }
        : null;
    case 'resolveDawnMorning':
      return Array.isArray(raw.cardIds) && raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveDawnMorning', cardIds: raw.cardIds }
        : null;
    case 'submitDawnClarity':
      return typeof raw.cardId === 'number'
        ? { type: 'submitDawnClarity', cardId: raw.cardId }
        : null;
    case 'resolvePickDiscard':
      return Array.isArray(raw.cardIds) && raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'resolvePickDiscard', cardIds: raw.cardIds }
        : null;
    case 'resolveSelfDiscard':
      return Array.isArray(raw.cardIds) && raw.cardIds.every((id) => typeof id === 'number')
        ? { type: 'resolveSelfDiscard', cardIds: raw.cardIds }
        : null;
    case 'resolveHazyMoon':
      return typeof raw.cardId === 'number'
        ? { type: 'resolveHazyMoon', cardId: raw.cardId }
        : null;
    case 'submitMoonlightGuide':
      return typeof raw.cardId === 'number'
        ? { type: 'submitMoonlightGuide', cardId: raw.cardId }
        : null;
    default:
      return null;
  }
}

export interface ServerAppOptions {
  nopeWindowMs?: number;
  emptyRoomTtlMs?: number;
  seed?: () => number;
  distDir?: string;
  releaseDir?: string;
  githubRepo?: string | null;
  fetchImpl?: typeof fetch;
}

export function createServerApp(options: ServerAppOptions = {}) {
  const distDir = options.distDir ?? defaultDistDir;
  const releaseDir = options.releaseDir ?? defaultReleaseDir;
  const app = express();
  app.set('trust proxy', 1);

  const server = http.createServer(app);
  const configuredOrigins = (process.env.CORS_ORIGINS ?? process.env.CLIENT_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
    cors: {
      origin: configuredOrigins.length > 0 ? configuredOrigins : true,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/download/pc/info', async (_req, res) => {
    const info = await resolvePcInstallerAsync(releaseDir, {
      githubRepo: options.githubRepo,
      fetchImpl: options.fetchImpl,
    });
    res.status(200).json({
      available: info.available,
      filename: info.filename,
      sizeBytes: info.sizeBytes,
      version: info.version,
      downloadUrl: info.downloadUrl,
    });
  });

  app.get('/api/download/pc', async (_req, res) => {
    const info = await resolvePcInstallerAsync(releaseDir, {
      githubRepo: options.githubRepo,
      fetchImpl: options.fetchImpl,
    });
    if (info.external && info.externalUrl) {
      res.redirect(302, info.externalUrl);
      return;
    }
    if (info.available && info.filePath && info.filename) {
      res.download(info.filePath, info.filename);
      return;
    }
    res.status(404).json({
      ok: false,
      error: 'Chưa có file cài đặt PC (.exe) trên server.',
    });
  });

  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (req, res, next) => {
      if (
        req.path.startsWith('/socket.io') ||
        req.path === '/health' ||
        req.path.startsWith('/api')
      ) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  const rooms = new RoomManager({
    nopeWindowMs: options.nopeWindowMs,
    emptyRoomTtlMs: options.emptyRoomTtlMs,
    seed: options.seed,
    onBroadcast: (socketId, view) => {
      io.to(socketId).emit('room:state', view);
    },
    onEmote: (socketId, event) => {
      io.to(socketId).emit('room:emote', event);
    },
    onChat: (socketId, message) => {
      io.to(socketId).emit('room:chat', message);
    },
    onRoomsChange: (list) => {
      io.emit('lobby:rooms', list);
    },
  });

  io.on('connection', (socket) => {
    socket.emit('lobby:rooms', rooms.listRooms());

    socket.on('room:list', (cb) => {
      reply(cb, { ok: true, data: rooms.listRooms() });
    });

    socket.on('room:create', (payload, cb) => {
      const name = isRecord(payload) ? payload.name : undefined;
      const avatar = isRecord(payload) ? payload.avatar : undefined;
      const outfitId = isRecord(payload) ? payload.outfitId : undefined;
      const createOpts = isRecord(payload)
        ? { maxPlayers: payload.maxPlayers, password: payload.password }
        : undefined;
      reply(cb, rooms.createRoom(socket.id, name as string, avatar, outfitId, createOpts));
    });

    socket.on('room:join', (payload, cb) => {
      const code = isRecord(payload) ? payload.code : undefined;
      const name = isRecord(payload) ? payload.name : undefined;
      const avatar = isRecord(payload) ? payload.avatar : undefined;
      const outfitId = isRecord(payload) ? payload.outfitId : undefined;
      const password = isRecord(payload) ? payload.password : undefined;
      reply(cb, rooms.joinRoom(socket.id, code as string, name as string, avatar, outfitId, password));
    });

    socket.on('room:reconnect', (payload, cb) => {
      const code = isRecord(payload) ? payload.code : undefined;
      const token = isRecord(payload) ? payload.token : undefined;
      reply(cb, rooms.reconnect(socket.id, code as string, token as string));
    });

    socket.on('room:leave', (cb) => {
      reply(cb, rooms.leaveRoom(socket.id));
    });

    socket.on('room:addBot', (payload, cb) => {
      const botName = isRecord(payload) ? payload.name : undefined;
      reply(cb, rooms.addBot(socket.id, botName));
    });

    socket.on('room:start', (cb) => {
      reply(cb, rooms.startGame(socket.id));
    });

    socket.on('room:returnToLobby', (cb) => {
      reply(cb, rooms.returnToLobby(socket.id));
    });

    socket.on('room:kick', (payload, cb) => {
      const playerId = isRecord(payload) && typeof payload.playerId === 'string'
        ? payload.playerId
        : '';
      if (!playerId) {
        reply(cb, { ok: false, error: 'Thiếu ID người chơi' });
        return;
      }
      reply(cb, rooms.kickPlayer(socket.id, playerId));
    });

    socket.on('room:emote', (payload) => {
      if (!isRecord(payload)) return;
      rooms.sendEmote(socket.id, payload.emote);
    });

    socket.on('room:updateProfile', (payload, cb) => {
      const avatar = isRecord(payload) ? payload.avatar : undefined;
      reply(cb, rooms.updateProfile(socket.id, avatar, isRecord(payload) ? payload.outfitId : undefined));
    });

    socket.on('room:updateSettings', (payload, cb) => {
      if (!isRecord(payload) || !isRecord(payload.settings)) {
        reply(cb, { ok: false, error: 'Cài đặt phòng không hợp lệ' });
        return;
      }
      const settingsOptions = {
        ...(payload.maxPlayers !== undefined ? { maxPlayers: payload.maxPlayers } : {}),
        ...('password' in payload ? { password: payload.password } : {}),
      };
      reply(
        cb,
        rooms.updateSettings(
          socket.id,
          {
            imploding: Boolean(payload.settings.imploding),
            streaking: Boolean(payload.settings.streaking),
            barking: Boolean(payload.settings.barking),
            zombie: Boolean(payload.settings.zombie),
            ...(payload.settings.custom ? { custom: true } : {}),
            ...(payload.settings.lowHand ? { lowHand: true } : {}),
            ...(payload.settings.noDefuse ? { noDefuse: true } : {}),
            ...(payload.settings.ritual ? { ritual: true } : {}),
            ...(payload.settings.trap ? { trap: true } : {}),
            ...(payload.settings.gamble ? { gamble: true } : {}),
            ...(payload.settings.environment ? { environment: true } : {}),
            ...(payload.settings.dawn ? { dawn: true } : {}),
            ...(payload.settings.dusk ? { dusk: true } : {}),
            bombCount:
              typeof payload.settings.bombCount === 'number'
                ? payload.settings.bombCount
                : Number(payload.settings.bombCount ?? 0),
            cardThinkSeconds:
              typeof payload.settings.cardThinkSeconds === 'number'
                ? payload.settings.cardThinkSeconds
                : Number(payload.settings.cardThinkSeconds ?? 0),
          },
          settingsOptions,
        ),
      );
    });

    socket.on('room:chat', (payload, cb) => {
      const text = isRecord(payload) ? payload.text : undefined;
      reply(cb, rooms.sendChat(socket.id, text));
    });

    socket.on('game:action', (rawAction, cb) => {
      const action = parseAction(rawAction);
      if (!action) {
        reply(cb, { ok: false, error: 'Hành động không hợp lệ' });
        return;
      }
      reply(cb, rooms.handleAction(socket.id, action));
    });

    socket.on('disconnect', () => {
      rooms.handleDisconnect(socket.id);
    });
  });

  return { app, server, io, rooms };
}

export function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() === __filename.toLowerCase();

if (isEntrypoint) {
  const { server } = createServerApp();
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${port}`);
    const lanIps = getLanIPv4Addresses();
    if (lanIps.length > 0) {
      console.log('LAN URLs (prod / API):');
      for (const ip of lanIps) {
        console.log(`  http://${ip}:${port}`);
      }
      console.log('LAN URLs (dev client via Vite):');
      for (const ip of lanIps) {
        console.log(`  http://${ip}:5173`);
      }
    }
  });
}
