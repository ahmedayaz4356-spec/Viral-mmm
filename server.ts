import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import {createServer as createViteServer} from 'vite';

dotenv.config();

interface VideoItem {
  id: string;
  title: string;
  description?: string;
  advisory?: string;
  category: string;
  duration: string;
  thumbnailUrl: string;
  videoUrl?: string;
  telegramUrl: string;
  views: number;
  likes?: number;
  createdAt: string;
  telegramMessageId?: number;
  postedViaBot?: boolean;
}

interface AuthRecord {
  salt: string;
  hash: string;
  ownerEmailHash?: string;
  createdAt: string;
}

interface SettingsRecord {
  defaultGroupUrl: string;
  telegramChatId?: string;
  autoSyncEnabled?: boolean;
  lastTelegramSyncAt?: string;
  lastTelegramUpdateOffset?: number;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const VIDEOS_FILE = path.resolve(DATA_DIR, 'videos.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth.json');
const SETTINGS_FILE = path.resolve(DATA_DIR, 'settings.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const loginFailures = new Map<string, {count: number; resetAt: number}>();

function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, {recursive: true});
  fs.mkdirSync(UPLOADS_DIR, {recursive: true});
}

const SEED_VIDEOS: VideoItem[] = [];

function readVideos(): VideoItem[] {
  ensureDataDirs();
  if (!fs.existsSync(VIDEOS_FILE)) {
    fs.writeFileSync(VIDEOS_FILE, JSON.stringify(SEED_VIDEOS, null, 2), 'utf8');
    return SEED_VIDEOS;
  }
  try {
    const raw = fs.readFileSync(VIDEOS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VideoItem[]) : SEED_VIDEOS;
  } catch {
    return SEED_VIDEOS;
  }
}

function writeVideos(videos: VideoItem[]): void {
  ensureDataDirs();
  fs.writeFileSync(VIDEOS_FILE, JSON.stringify(videos, null, 2), 'utf8');
}

function readSettings(): SettingsRecord {
  ensureDataDirs();
  const fallback: SettingsRecord = {
    defaultGroupUrl: 'https://t.me/tgfuntag123',
    autoSyncEnabled: false,
  };
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) as Partial<SettingsRecord>;
    const defaultGroupUrl =
      parsed.defaultGroupUrl && isValidTelegramUrl(parsed.defaultGroupUrl)
        ? parsed.defaultGroupUrl
        : fallback.defaultGroupUrl;
    return {
      defaultGroupUrl,
      ...(typeof parsed.telegramChatId === 'string' && parsed.telegramChatId.trim()
        ? {telegramChatId: parsed.telegramChatId.trim()}
        : {}),
      autoSyncEnabled: Boolean(parsed.autoSyncEnabled),
      ...(typeof parsed.lastTelegramSyncAt === 'string'
        ? {lastTelegramSyncAt: parsed.lastTelegramSyncAt}
        : {}),
      ...(typeof parsed.lastTelegramUpdateOffset === 'number' &&
      Number.isInteger(parsed.lastTelegramUpdateOffset)
        ? {lastTelegramUpdateOffset: parsed.lastTelegramUpdateOffset}
        : {}),
    };
  } catch {
    return fallback;
  }
}

function writeSettings(settings: SettingsRecord): void {
  ensureDataDirs();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
}

function deriveChatIdFromUrl(groupUrl: string): string {
  try {
    const parsed = new URL(groupUrl);
    const slug = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    if (slug && !slug.startsWith('+') && slug !== 'c' && /^[a-zA-Z0-9_]{3,64}$/.test(slug)) {
      return `@${slug}`;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function isValidTelegramChatId(raw: string): boolean {
  const trimmed = raw.trim();
  return /^(@[a-zA-Z0-9_]{3,64}|-?\d{5,20})$/.test(trimmed);
}

function getEffectiveTelegramChatId(settings = readSettings()): string {
  return (
    settings.telegramChatId?.trim() ||
    process.env.TELEGRAM_CHAT_ID?.trim() ||
    deriveChatIdFromUrl(settings.defaultGroupUrl)
  );
}

function isValidTelegramUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 't.me' && host !== 'telegram.me' && host !== 'telegram.dog') {
      return false;
    }
    return parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

function isValidThumbnailUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return true;
  }
  if (trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..') && !trimmed.includes('\\');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeDuration(value: unknown): string {
  if (typeof value !== 'string') {
    return '00:00';
  }
  const trimmed = value.trim();
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed;
  }
  return '00:00';
}

function getEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function getEnvOwnerEmail(): string {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() || '';
}

function readAuthRecord(): AuthRecord | null {
  if (!fs.existsSync(AUTH_FILE)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')) as AuthRecord;
    if (parsed.salt && parsed.hash) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function needsAdminSetup(): boolean {
  return !getEnvPasscode() && !readAuthRecord();
}

function isOwnerEmailRequired(): boolean {
  if (getEnvOwnerEmail()) {
    return true;
  }
  const rec = readAuthRecord();
  return Boolean(rec?.ownerEmailHash);
}

function hashNormalizedEmail(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

function verifyOwnerEmail(candidate: string): boolean {
  const normalized = candidate.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  const envEmail = getEnvOwnerEmail();
  if (envEmail) {
    const a = crypto.createHash('sha256').update(normalized).digest();
    const b = crypto.createHash('sha256').update(envEmail).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const record = readAuthRecord();
  if (!record?.ownerEmailHash) {
    return true;
  }
  const a = Buffer.from(hashNormalizedEmail(normalized), 'hex');
  const b = Buffer.from(record.ownerEmailHash, 'hex');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isRateLimited(key: string): boolean {
  const entry = loginFailures.get(key);
  if (!entry) {
    return false;
  }
  if (Date.now() > entry.resetAt) {
    loginFailures.delete(key);
    return false;
  }
  return entry.count >= MAX_LOGIN_ATTEMPTS;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || now > entry.resetAt) {
    loginFailures.set(key, {count: 1, resetAt: now + LOGIN_WINDOW_MS});
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  loginFailures.delete(key);
}

function verifyPasscode(candidate: string): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const record = readAuthRecord();
  if (!record) {
    return false;
  }
  const derived = crypto.scryptSync(candidate, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

function getUaHash(req: Request): string {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  return crypto.createHash('sha256').update(ua).digest('hex').slice(0, 24);
}

function createSessionToken(req: Request): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'owner',
      ua: getUaHash(req),
      exp: Date.now() + 2 * 60 * 60 * 1000,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string, req: Request): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [payload, sig] = parts;
  if (!payload || !sig) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) {
    return false;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      ua?: string;
      exp?: number;
    };
    if (decoded.role !== 'owner' || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return false;
    }
    const reqUa = Buffer.from(getUaHash(req));
    const tokUa = Buffer.from(decoded.ua || '');
    if (reqUa.length !== tokUa.length) {
      return false;
    }
    return crypto.timingSafeEqual(reqUa, tokUa);
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return '';
  }
  return header.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  const token = extractBearerToken(req);
  if (!token || !verifySessionToken(token, req)) {
    res.status(401).json({error: 'Owner authentication required.'});
    return;
  }
  next();
}

function requireAdminOrApiKey(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  const token = extractBearerToken(req);
  if (token && verifySessionToken(token, req)) {
    next();
    return;
  }
  const configuredKey = process.env.IMPORT_API_KEY?.trim() || '';
  const headerKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
  if (configuredKey && headerKey) {
    const a = crypto.createHash('sha256').update(headerKey).digest();
    const b = crypto.createHash('sha256').update(configuredKey).digest();
    if (crypto.timingSafeEqual(a, b)) {
      next();
      return;
    }
  }
  res.status(401).json({error: 'Owner authentication or valid x-api-key required.'});
}

function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && getEffectiveTelegramChatId());
}

interface TgChatObj {
  id?: number | string;
  title?: string;
  username?: string;
  type?: string;
}

interface TgMessageObj {
  message_id: number;
  caption?: string;
  text?: string;
  chat?: TgChatObj;
  photo?: Array<{file_id: string; file_size?: number}>;
  video?: {
    duration?: number;
    file_name?: string;
    thumbnail?: {file_id: string};
    thumb?: {file_id: string};
  };
  document?: {
    file_id: string;
    file_name?: string;
    mime_type?: string;
    thumbnail?: {file_id: string};
    thumb?: {file_id: string};
  };
}

interface TgUpdateObj {
  update_id: number;
  message?: TgMessageObj;
  channel_post?: TgMessageObj;
  my_chat_member?: {chat?: TgChatObj};
}

function buildTelegramPostUrl(
  chatUsername: string | undefined,
  chatIdStr: string,
  msgId: number,
  fallbackUrl: string,
): string {
  if (chatUsername) {
    return `https://t.me/${chatUsername}/${msgId}`;
  }
  if (chatIdStr.startsWith('-100')) {
    return `https://t.me/c/${chatIdStr.slice(4)}/${msgId}`;
  }
  return fallbackUrl;
}

interface TelegramBotStatusResult {
  tokenConfigured: boolean;
  chatId: string;
  autoSyncEnabled: boolean;
  lastTelegramSyncAt?: string;
  botOnline: boolean;
  botInfo?: {
    id: number;
    username: string;
    firstName: string;
  };
  linkedChat?: {
    id: string;
    title: string;
    username?: string;
    type: string;
    botIsAdmin: boolean;
  };
  error?: string;
}

async function fetchTelegramBotStatus(): Promise<TelegramBotStatusResult> {
  const settings = readSettings();
  const chatId = getEffectiveTelegramChatId(settings);
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';

  if (!botToken) {
    return {
      tokenConfigured: false,
      chatId,
      autoSyncEnabled: Boolean(settings.autoSyncEnabled),
      ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
      botOnline: false,
    };
  }

  try {
    const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const meJson = (await meRes.json()) as {
      ok?: boolean;
      description?: string;
      result?: {id: number; username?: string; first_name?: string};
    };

    if (!meRes.ok || !meJson.ok || !meJson.result) {
      return {
        tokenConfigured: true,
        chatId,
        autoSyncEnabled: Boolean(settings.autoSyncEnabled),
        ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
        botOnline: false,
        error: meJson.description || 'Invalid TELEGRAM_BOT_TOKEN.',
      };
    }

    const botInfo = {
      id: meJson.result.id,
      username: meJson.result.username || '',
      firstName: meJson.result.first_name || 'Bot',
    };

    if (!chatId) {
      return {
        tokenConfigured: true,
        chatId: '',
        autoSyncEnabled: Boolean(settings.autoSyncEnabled),
        ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
        botOnline: true,
        botInfo,
      };
    }

    const chatRes = await fetch(
      `https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(chatId)}`,
    );
    const chatJson = (await chatRes.json()) as {
      ok?: boolean;
      description?: string;
      result?: TgChatObj;
    };

    if (!chatRes.ok || !chatJson.ok || !chatJson.result) {
      return {
        tokenConfigured: true,
        chatId,
        autoSyncEnabled: Boolean(settings.autoSyncEnabled),
        ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
        botOnline: true,
        botInfo,
        error:
          chatJson.description ||
          `Bot cannot access ${chatId}. Add @${botInfo.username} to that group/channel as an Admin.`,
      };
    }

    let botIsAdmin = false;
    try {
      const memberRes = await fetch(
        `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(
          chatId,
        )}&user_id=${botInfo.id}`,
      );
      const memberJson = (await memberRes.json()) as {
        ok?: boolean;
        result?: {status?: string};
      };
      const st = memberJson.result?.status;
      botIsAdmin = st === 'administrator' || st === 'creator';
    } catch {
      botIsAdmin = false;
    }

    return {
      tokenConfigured: true,
      chatId,
      autoSyncEnabled: Boolean(settings.autoSyncEnabled),
      ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
      botOnline: true,
      botInfo,
      linkedChat: {
        id: String(chatJson.result.id ?? chatId),
        title: chatJson.result.title || chatJson.result.username || chatId,
        ...(chatJson.result.username ? {username: chatJson.result.username} : {}),
        type: chatJson.result.type || 'group',
        botIsAdmin,
      },
    };
  } catch {
    return {
      tokenConfigured: true,
      chatId,
      autoSyncEnabled: Boolean(settings.autoSyncEnabled),
      ...(settings.lastTelegramSyncAt ? {lastTelegramSyncAt: settings.lastTelegramSyncAt} : {}),
      botOnline: false,
      error: 'Could not reach Telegram Bot API.',
    };
  }
}

let isTelegramSyncRunning = false;

async function syncTelegramPosts(): Promise<{added: VideoItem[]; error?: string}> {
  if (isTelegramSyncRunning) {
    return {added: []};
  }
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return {
      added: [],
      error:
        'TELEGRAM_BOT_TOKEN is not configured in Secrets. Add it in Settings -> Secrets first.',
    };
  }

  isTelegramSyncRunning = true;
  try {
    const settings = readSettings();
    const offsetParam =
      typeof settings.lastTelegramUpdateOffset === 'number'
        ? `&offset=${settings.lastTelegramUpdateOffset}`
        : '';
    const allowedUpdates = encodeURIComponent(JSON.stringify(['message', 'channel_post']));
    const updatesRes = await fetch(
      `https://api.telegram.org/bot${botToken}/getUpdates?limit=50&allowed_updates=${allowedUpdates}${offsetParam}`,
    );
    const updatesJson = (await updatesRes.json()) as {
      ok?: boolean;
      description?: string;
      result?: TgUpdateObj[];
    };

    if (!updatesRes.ok || !updatesJson.ok || !Array.isArray(updatesJson.result)) {
      return {
        added: [],
        error: updatesJson.description || 'Failed to read updates from Telegram Bot API.',
      };
    }

    const targetChatId = getEffectiveTelegramChatId(settings).toLowerCase();
    const existingVideos = readVideos();
    const seenMsgIds = new Set(
      existingVideos
        .map((v) => v.telegramMessageId)
        .filter((id): id is number => typeof id === 'number'),
    );

    const added: VideoItem[] = [];
    let maxUpdateId = settings.lastTelegramUpdateOffset
      ? settings.lastTelegramUpdateOffset - 1
      : -1;

    for (const update of updatesJson.result) {
      if (typeof update.update_id === 'number' && update.update_id > maxUpdateId) {
        maxUpdateId = update.update_id;
      }

      const msg = update.message || update.channel_post;
      if (!msg || !msg.message_id || seenMsgIds.has(msg.message_id)) {
        continue;
      }

      const chatUsername = msg.chat?.username?.toLowerCase() || '';
      const chatIdStr = String(msg.chat?.id ?? '');
      if (targetChatId) {
        const normalizedTarget = targetChatId.replace(/^@/, '');
        if (chatUsername !== normalizedTarget && chatIdStr.toLowerCase() !== targetChatId) {
          continue;
        }
      }

      let fileId = '';
      let duration = 'PHOTO';
      if (msg.video) {
        fileId = msg.video.thumbnail?.file_id || msg.video.thumb?.file_id || '';
        const secs = Number(msg.video.duration || 0);
        duration =
          secs > 0
            ? `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(
                2,
                '0',
              )}`
            : '00:00';
      } else if (Array.isArray(msg.photo) && msg.photo.length > 0) {
        fileId = msg.photo[msg.photo.length - 1]?.file_id || '';
      } else if (msg.document?.mime_type?.startsWith('image/')) {
        fileId = msg.document.file_id;
      } else if (msg.document?.mime_type?.startsWith('video/')) {
        fileId = msg.document.thumbnail?.file_id || msg.document.thumb?.file_id || '';
        duration = '00:00';
      } else {
        continue;
      }

      let savedThumb = '';
      if (fileId) {
        const fileMetaRes = await fetch(
          `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
        );
        const fileMeta = (await fileMetaRes.json()) as {
          ok?: boolean;
          result?: {file_path?: string; file_size?: number};
        };
        const remotePath = fileMeta.result?.file_path;
        if (
          fileMeta.ok &&
          remotePath &&
          /^[a-zA-Z0-9_./-]+$/.test(remotePath) &&
          !remotePath.includes('..') &&
          (fileMeta.result?.file_size ?? 0) <= 5 * 1024 * 1024
        ) {
          const imgRes = await fetch(
            `https://api.telegram.org/file/bot${botToken}/${remotePath}`,
          );
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            savedThumb = saveImageBuffer(buf) || '';
          }
        }
      }

      const telegramUrl = buildTelegramPostUrl(
        msg.chat?.username,
        chatIdStr,
        msg.message_id,
        settings.defaultGroupUrl,
      );

      const title =
        sanitizeText(msg.caption || msg.video?.file_name || msg.document?.file_name || '', 120) ||
        `Group Post #${msg.message_id}`;

      const item: VideoItem = {
        id: `vid-${crypto.randomBytes(6).toString('hex')}`,
        title,
        advisory: duration === 'PHOTO' ? 'Nudity Advisory' : '18+ Mature',
        category: 'VIP Group',
        duration,
        thumbnailUrl: savedThumb,
        telegramUrl,
        views: 0,
        createdAt: new Date().toISOString(),
        telegramMessageId: msg.message_id,
        postedViaBot: true,
      };
      added.push(item);
      seenMsgIds.add(msg.message_id);
    }

    if (added.length > 0) {
      writeVideos([...added.reverse(), ...existingVideos]);
    }

    const updatedSettings: SettingsRecord = {
      ...settings,
      lastTelegramSyncAt: new Date().toISOString(),
      ...(maxUpdateId >= 0 ? {lastTelegramUpdateOffset: maxUpdateId + 1} : {}),
    };
    writeSettings(updatedSettings);

    return {added};
  } catch {
    return {added: [], error: 'Failed to sync media from Telegram Bot API.'};
  } finally {
    isTelegramSyncRunning = false;
  }
}

function detectImageExt(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length < 12) {
    return null;
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function detectVideoExt(buffer: Buffer, mimetype: string): 'mp4' | 'mov' | 'webm' | null {
  if (buffer.length < 12) {
    return null;
  }
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return mimetype === 'video/quicktime' ? 'mov' : 'mp4';
  }
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'webm';
  }
  return null;
}

function saveImageBuffer(buffer: Buffer): string | null {
  const ext = detectImageExt(buffer);
  if (!ext) {
    return null;
  }
  ensureDataDirs();
  const filename = `thumb_${crypto.randomBytes(12).toString('hex')}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${filename}`;
}

function saveVideoBuffer(buffer: Buffer, mimetype: string): string | null {
  const ext = detectVideoExt(buffer, mimetype);
  if (!ext) {
    return null;
  }
  ensureDataDirs();
  const filename = `clip_${crypto.randomBytes(12).toString('hex')}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${filename}`;
}

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024, files: 20},
});

const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 100 * 1024 * 1024, files: 10},
});

async function startServer(): Promise<void> {
  ensureDataDirs();
  readVideos();
  readSettings();

  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({limit: '1mb'}));

  app.get('/api/videos', (_req, res) => {
    const videos = readVideos();
    const settings = readSettings();
    res.json({
      videos,
      settings: {
        defaultGroupUrl: settings.defaultGroupUrl,
      },
      meta: {
        telegramConfigured: isTelegramConfigured(),
      },
    });
  });

  app.post('/api/videos/:id/view', (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const videos = readVideos();
    const target = videos.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({error: 'Video not found.'});
      return;
    }
    target.views += 1;
    writeVideos(videos);
    res.json({views: target.views});
  });

  app.post('/api/videos/:id/like', (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const videos = readVideos();
    const target = videos.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({error: 'Video not found.'});
      return;
    }
    target.likes = (typeof target.likes === 'number' ? target.likes : 120) + 1;
    writeVideos(videos);
    res.json({likes: target.likes});
  });

  app.get('/api/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    res.json({
      authenticated: Boolean(token && verifySessionToken(token, req)),
      needsAdminSetup: needsAdminSetup(),
      envPasscodeActive: Boolean(getEnvPasscode()),
      ownerEmailRequired: isOwnerEmailRequired(),
      telegramConfigured: isTelegramConfigured(),
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientKey = getClientKey(req);
    if (isRateLimited(clientKey)) {
      res.status(429).json({error: 'Too many attempts. Try again in 15 minutes.'});
      return;
    }
    if (!needsAdminSetup()) {
      res.status(409).json({error: 'Owner passcode is already configured.'});
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const ownerEmail = typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      recordFailedAttempt(clientKey);
      res.status(400).json({error: 'Owner passcode must be at least 8 characters.'});
      return;
    }
    ensureDataDirs();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
    const record: AuthRecord = {
      salt,
      hash,
      ...(ownerEmail ? {ownerEmailHash: hashNormalizedEmail(ownerEmail)} : {}),
      createdAt: new Date().toISOString(),
    };
    try {
      fs.writeFileSync(AUTH_FILE, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
      });
    } catch {
      res.status(409).json({error: 'Owner passcode is already configured.'});
      return;
    }
    clearFailedAttempts(clientKey);
    res.status(201).json({token: createSessionToken(req)});
  });

  app.post('/api/auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientKey = getClientKey(req);
    if (isRateLimited(clientKey)) {
      res.status(429).json({error: 'Too many failed attempts. Locked for 15 minutes.'});
      return;
    }
    if (needsAdminSetup()) {
      res.status(400).json({error: 'Complete first-run owner setup first.'});
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const ownerEmail = typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim() : '';

    if (isOwnerEmailRequired() && !verifyOwnerEmail(ownerEmail)) {
      recordFailedAttempt(clientKey);
      res.status(401).json({error: 'Invalid owner credentials.'});
      return;
    }
    if (!passcode || !verifyPasscode(passcode)) {
      recordFailedAttempt(clientKey);
      res.status(401).json({error: 'Invalid owner credentials.'});
      return;
    }
    clearFailedAttempts(clientKey);
    res.json({token: createSessionToken(req)});
  });

  app.put('/api/auth/security', requireAdmin, (req, res) => {
    if (getEnvPasscode()) {
      res.status(400).json({
        error: 'ADMIN_PASSCODE is managed in environment Secrets and cannot be changed here.',
      });
      return;
    }
    const currentPasscode =
      typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
    const newPasscode =
      typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
    const ownerEmail =
      typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim() : '';

    if (!currentPasscode || !verifyPasscode(currentPasscode)) {
      res.status(401).json({error: 'Current passcode is incorrect.'});
      return;
    }
    if (newPasscode && (newPasscode.length < 8 || newPasscode.length > 128)) {
      res.status(400).json({error: 'New passcode must be 8 to 128 characters.'});
      return;
    }

    const existing = readAuthRecord();
    const salt = existing?.salt || crypto.randomBytes(16).toString('hex');
    const hash = newPasscode
      ? crypto.scryptSync(newPasscode, salt, 64).toString('hex')
      : existing?.hash || '';

    const updated: AuthRecord = {
      salt,
      hash,
      ...(ownerEmail
        ? {ownerEmailHash: hashNormalizedEmail(ownerEmail)}
        : existing?.ownerEmailHash
          ? {ownerEmailHash: existing.ownerEmailHash}
          : {}),
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(updated, null, 2), 'utf8');
    res.json({
      updated: true,
      ownerEmailRequired: Boolean(updated.ownerEmailHash || getEnvOwnerEmail()),
    });
  });

  app.put('/api/settings', requireAdmin, (req, res) => {
    const defaultGroupUrl =
      typeof req.body?.defaultGroupUrl === 'string' ? req.body.defaultGroupUrl.trim() : '';
    if (!isValidTelegramUrl(defaultGroupUrl)) {
      res.status(400).json({
        error: 'Group link must be a valid https://t.me/... or https://telegram.me/... URL.',
      });
      return;
    }
    const existing = readSettings();
    const updated: SettingsRecord = {
      ...existing,
      defaultGroupUrl,
    };
    writeSettings(updated);
    res.json({defaultGroupUrl: updated.defaultGroupUrl});
  });

  app.get('/api/telegram/status', requireAdmin, async (_req, res) => {
    const status = await fetchTelegramBotStatus();
    res.json(status);
  });

  app.post('/api/telegram/discover', requireAdmin, async (_req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!botToken) {
      res.status(400).json({
        error: 'TELEGRAM_BOT_TOKEN is not set in Secrets yet.',
      });
      return;
    }
    try {
      const updatesRes = await fetch(
        `https://api.telegram.org/bot${botToken}/getUpdates?limit=50`,
      );
      const updatesJson = (await updatesRes.json()) as {
        ok?: boolean;
        description?: string;
        result?: TgUpdateObj[];
      };
      if (!updatesRes.ok || !updatesJson.ok || !Array.isArray(updatesJson.result)) {
        res.status(502).json({
          error: updatesJson.description || 'Could not fetch recent chats from Telegram.',
        });
        return;
      }

      const chatMap = new Map<
        string,
        {id: string; title: string; username?: string; type: string}
      >();
      for (const upd of updatesJson.result) {
        const chat =
          upd.message?.chat || upd.channel_post?.chat || upd.my_chat_member?.chat;
        if (!chat || chat.id === undefined) {
          continue;
        }
        const idStr = String(chat.id);
        if (!chatMap.has(idStr)) {
          chatMap.set(idStr, {
            id: chat.username ? `@${chat.username}` : idStr,
            title: chat.title || chat.username || idStr,
            ...(chat.username ? {username: chat.username} : {}),
            type: chat.type || 'group',
          });
        }
      }
      res.json({chats: Array.from(chatMap.values())});
    } catch {
      res.status(502).json({error: 'Failed to reach Telegram Bot API.'});
    }
  });

  app.post('/api/telegram/link', requireAdmin, async (req, res) => {
    const rawChatId = typeof req.body?.chatId === 'string' ? req.body.chatId.trim() : '';
    const autoSyncEnabled =
      typeof req.body?.autoSyncEnabled === 'boolean' ? req.body.autoSyncEnabled : undefined;

    if (rawChatId && !isValidTelegramChatId(rawChatId)) {
      res.status(400).json({
        error: 'Chat ID must look like @groupusername or numeric -1001234567890.',
      });
      return;
    }

    const existing = readSettings();
    const nextSettings: SettingsRecord = {
      ...existing,
      ...(rawChatId ? {telegramChatId: rawChatId} : {}),
      ...(autoSyncEnabled !== undefined ? {autoSyncEnabled} : {}),
    };
    writeSettings(nextSettings);

    const status = await fetchTelegramBotStatus();
    if (status.linkedChat?.username) {
      const linkedUrl = `https://t.me/${status.linkedChat.username}`;
      if (isValidTelegramUrl(linkedUrl)) {
        writeSettings({
          ...readSettings(),
          defaultGroupUrl: linkedUrl,
        });
      }
    }
    res.json(status);
  });

  app.post(
    '/api/upload-thumbnail',
    requireAdmin,
    uploadImage.single('thumbnail'),
    (req, res) => {
      if (!req.file) {
        res.status(400).json({error: 'No image file provided.'});
        return;
      }
      const savedUrl = saveImageBuffer(req.file.buffer);
      if (!savedUrl) {
        res.status(400).json({error: 'File failed image signature check (JPEG, PNG, or WebP only).'});
        return;
      }
      res.status(201).json({thumbnailUrl: savedUrl});
    },
  );

  app.post(
    '/api/videos/batch-photos',
    requireAdmin,
    uploadImage.array('photos', 20),
    (req, res) => {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({error: 'Select at least one valid photo.'});
        return;
      }

      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
      const advisory = sanitizeText(req.body?.advisory, 40) || 'Nudity Advisory';
      const description = sanitizeText(req.body?.description, 260);
      const rawTelegramUrl =
        typeof req.body?.telegramUrl === 'string' ? req.body.telegramUrl.trim() : '';
      const telegramUrl = rawTelegramUrl || readSettings().defaultGroupUrl;

      if (!isValidTelegramUrl(telegramUrl)) {
        res.status(400).json({error: 'Invalid Telegram group URL.'});
        return;
      }

      const created: VideoItem[] = [];
      for (const file of files) {
        const savedThumb = saveImageBuffer(file.buffer);
        if (!savedThumb) {
          continue;
        }
        const cleanTitle =
          sanitizeText(
            file.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
            120,
          ) || 'Group Photo';
        created.push({
          id: `vid-${crypto.randomBytes(6).toString('hex')}`,
          title: cleanTitle,
          ...(description ? {description} : {}),
          advisory,
          category,
          duration: 'PHOTO',
          thumbnailUrl: savedThumb,
          telegramUrl,
          views: 0,
          createdAt: new Date().toISOString(),
        });
      }

      if (created.length === 0) {
        res.status(400).json({error: 'None of the selected files were valid JPEG/PNG/WebP images.'});
        return;
      }

      const existing = readVideos();
      writeVideos([...created.reverse(), ...existing]);
      res.status(201).json({videos: created});
    },
  );

  app.post(
    '/api/videos/upload-web',
    requireAdmin,
    uploadVideo.fields([
      {name: 'video', maxCount: 1},
      {name: 'thumbnail', maxCount: 1},
    ]),
    (req, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const videoFile = files?.video?.[0];
      const thumbFile = files?.thumbnail?.[0];
      if (!videoFile) {
        res.status(400).json({error: 'Please choose an MP4, WebM, or MOV video file.'});
        return;
      }

      const savedVideoUrl = saveVideoBuffer(videoFile.buffer, videoFile.mimetype);
      if (!savedVideoUrl) {
        res.status(400).json({
          error: 'Video failed signature verification (MP4, WebM, or MOV only).',
        });
        return;
      }

      let savedThumbUrl = '';
      if (thumbFile) {
        savedThumbUrl = saveImageBuffer(thumbFile.buffer) || '';
      } else if (typeof req.body?.thumbnailUrl === 'string' && req.body.thumbnailUrl.trim()) {
        const candidateThumb = req.body.thumbnailUrl.trim();
        if (isValidThumbnailUrl(candidateThumb)) {
          savedThumbUrl = candidateThumb;
        }
      }

      const title = sanitizeText(req.body?.title, 120);
      const description = sanitizeText(req.body?.description, 260);
      const advisory = sanitizeText(req.body?.advisory, 40) || '18+ Mature';
      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
      const duration = sanitizeDuration(req.body?.duration);
      const rawTelegramUrl =
        typeof req.body?.telegramUrl === 'string' ? req.body.telegramUrl.trim() : '';
      const telegramUrl = rawTelegramUrl || readSettings().defaultGroupUrl;

      if (!title) {
        res.status(400).json({error: 'Video title is required.'});
        return;
      }
      if (!isValidTelegramUrl(telegramUrl)) {
        res.status(400).json({error: 'Invalid Telegram URL.'});
        return;
      }

      const item: VideoItem = {
        id: `vid-${crypto.randomBytes(6).toString('hex')}`,
        title,
        ...(description ? {description} : {}),
        advisory,
        category,
        duration,
        thumbnailUrl: savedThumbUrl,
        videoUrl: savedVideoUrl,
        telegramUrl,
        views: 0,
        createdAt: new Date().toISOString(),
      };

      const existing = readVideos();
      existing.unshift(item);
      writeVideos(existing);
      res.status(201).json({video: item});
    },
  );

  app.post(
    '/api/videos/batch-videos',
    requireAdmin,
    uploadVideo.array('videos', 10),
    (req, res) => {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({error: 'Select at least one MP4, WebM, or MOV video.'});
        return;
      }

      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
      const advisory = sanitizeText(req.body?.advisory, 40) || '18+ Mature';
      const description = sanitizeText(req.body?.description, 260);
      const rawTelegramUrl =
        typeof req.body?.telegramUrl === 'string' ? req.body.telegramUrl.trim() : '';
      const telegramUrl = rawTelegramUrl || readSettings().defaultGroupUrl;

      if (!isValidTelegramUrl(telegramUrl)) {
        res.status(400).json({error: 'Invalid Telegram group URL.'});
        return;
      }

      let durationsList: string[] = [];
      if (typeof req.body?.durations === 'string') {
        try {
          const parsed = JSON.parse(req.body.durations);
          if (Array.isArray(parsed)) {
            durationsList = parsed.map((d) => sanitizeDuration(d));
          }
        } catch {
          durationsList = [];
        }
      }

      const created: VideoItem[] = [];
      files.forEach((file, idx) => {
        const savedVideoUrl = saveVideoBuffer(file.buffer, file.mimetype);
        if (!savedVideoUrl) {
          return;
        }
        const cleanTitle =
          sanitizeText(
            file.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
            120,
          ) || `Viral MMS Clip #${idx + 1}`;
        created.push({
          id: `vid-${crypto.randomBytes(6).toString('hex')}`,
          title: cleanTitle,
          ...(description ? {description} : {}),
          advisory,
          category,
          duration: durationsList[idx] || '00:00',
          thumbnailUrl: '',
          videoUrl: savedVideoUrl,
          telegramUrl,
          views: 0,
          createdAt: new Date().toISOString(),
        });
      });

      if (created.length === 0) {
        res.status(400).json({error: 'None of the selected files were valid MP4, WebM, or MOV videos.'});
        return;
      }

      const existing = readVideos();
      writeVideos([...created.reverse(), ...existing]);
      res.status(201).json({videos: created});
    },
  );

  app.get('/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|mp4|webm|mov)$/.test(filename)) {
      res.status(400).json({error: 'Invalid filename.'});
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({error: 'File not found.'});
      return;
    }
    res.sendFile(resolved);
  });

  app.post('/api/videos', requireAdminOrApiKey, (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const description = sanitizeText(req.body?.description, 260);
    const advisory = sanitizeText(req.body?.advisory, 40) || '18+ Mature';
    const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
    const duration =
      req.body?.duration === 'PHOTO' ? 'PHOTO' : sanitizeDuration(req.body?.duration);
    const telegramUrl =
      typeof req.body?.telegramUrl === 'string' ? req.body.telegramUrl.trim() : '';
    const thumbnailUrl =
      typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : '';

    if (!title) {
      res.status(400).json({error: 'Title is required.'});
      return;
    }
    if (!isValidTelegramUrl(telegramUrl)) {
      res.status(400).json({
        error: 'Telegram URL must start with https://t.me/ or https://telegram.me/.',
      });
      return;
    }
    if (!isValidThumbnailUrl(thumbnailUrl)) {
      res.status(400).json({error: 'Invalid thumbnail URL.'});
      return;
    }

    const item: VideoItem = {
      id: `vid-${crypto.randomBytes(6).toString('hex')}`,
      title,
      ...(description ? {description} : {}),
      advisory,
      category,
      duration,
      thumbnailUrl,
      telegramUrl,
      views: 0,
      createdAt: new Date().toISOString(),
    };

    const videos = readVideos();
    videos.unshift(item);
    writeVideos(videos);
    res.status(201).json({video: item});
  });

  app.post(
    '/api/telegram/upload',
    requireAdmin,
    uploadVideo.fields([
      {name: 'video', maxCount: 1},
      {name: 'thumbnail', maxCount: 1},
    ]),
    async (req, res) => {
      const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const chatId = getEffectiveTelegramChatId();
      if (!botToken || !chatId) {
        res.status(400).json({
          error:
            'Add TELEGRAM_BOT_TOKEN in Secrets and link your group in the Telegram Bot tab first.',
        });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const videoFile = files?.video?.[0];
      const thumbFile = files?.thumbnail?.[0];
      if (!videoFile) {
        res.status(400).json({error: 'Please select a video file to upload.'});
        return;
      }

      if (videoFile.size > 50 * 1024 * 1024) {
        res.status(400).json({
          error: 'Telegram Bot API supports videos up to 50MB. Uncheck Telegram cross-post for files up to 100MB.',
        });
        return;
      }

      const detectedVideo = detectVideoExt(videoFile.buffer, videoFile.mimetype);
      if (!detectedVideo) {
        res.status(400).json({error: 'Video must be valid MP4, WebM, or MOV.'});
        return;
      }

      const title = sanitizeText(req.body?.title, 120);
      const description = sanitizeText(req.body?.description, 260);
      const advisory = sanitizeText(req.body?.advisory, 40) || '18+ Mature';
      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
      const duration = sanitizeDuration(req.body?.duration);
      if (!title) {
        res.status(400).json({error: 'Video title is required.'});
        return;
      }

      let savedThumbUrl = '';
      if (thumbFile) {
        savedThumbUrl = saveImageBuffer(thumbFile.buffer) || '';
      }

      const tgForm = new FormData();
      tgForm.append('chat_id', chatId);
      tgForm.append('caption', `${title}\nCategory: ${category}`);
      tgForm.append('supports_streaming', 'true');
      tgForm.append(
        'video',
        new Blob([new Uint8Array(videoFile.buffer)], {type: videoFile.mimetype}),
        videoFile.originalname || `video.${detectedVideo}`,
      );
      if (thumbFile && savedThumbUrl) {
        tgForm.append(
          'thumbnail',
          new Blob([new Uint8Array(thumbFile.buffer)], {type: 'image/jpeg'}),
          'thumb.jpg',
        );
      }

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendVideo`, {
          method: 'POST',
          body: tgForm,
        });
        const tgJson = (await tgRes.json()) as {
          ok?: boolean;
          description?: string;
          result?: {
            message_id?: number;
            chat?: {id?: number | string; username?: string};
          };
        };

        if (!tgRes.ok || !tgJson.ok || !tgJson.result?.message_id) {
          res.status(502).json({
            error: tgJson.description || 'Telegram Bot API rejected the video upload.',
          });
          return;
        }

        const msgId = tgJson.result.message_id;
        const telegramUrl = buildTelegramPostUrl(
          tgJson.result.chat?.username,
          String(tgJson.result.chat?.id ?? ''),
          msgId,
          readSettings().defaultGroupUrl,
        );

        const item: VideoItem = {
          id: `vid-${crypto.randomBytes(6).toString('hex')}`,
          title,
          ...(description ? {description} : {}),
          advisory,
          category,
          duration,
          thumbnailUrl: savedThumbUrl,
          telegramUrl,
          views: 0,
          createdAt: new Date().toISOString(),
          telegramMessageId: msgId,
          postedViaBot: true,
        };

        const videos = readVideos();
        videos.unshift(item);
        writeVideos(videos);
        res.status(201).json({video: item});
      } catch {
        res.status(502).json({error: 'Failed to reach Telegram Bot API.'});
      }
    },
  );

  app.post(
    '/api/telegram/upload-photo',
    requireAdmin,
    uploadImage.single('photo'),
    async (req, res) => {
      const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const chatId = getEffectiveTelegramChatId();
      if (!botToken || !chatId) {
        res.status(400).json({
          error:
            'Add TELEGRAM_BOT_TOKEN in Secrets and link your group in the Telegram Bot tab first.',
        });
        return;
      }
      if (!req.file) {
        res.status(400).json({error: 'No photo file provided.'});
        return;
      }
      const savedThumbUrl = saveImageBuffer(req.file.buffer);
      if (!savedThumbUrl) {
        res.status(400).json({error: 'Invalid image file (JPEG, PNG, or WebP only).'});
        return;
      }

      const title = sanitizeText(req.body?.title, 120) || 'Exclusive Photo';
      const description = sanitizeText(req.body?.description, 260);
      const advisory = sanitizeText(req.body?.advisory, 40) || 'Nudity Advisory';
      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';

      const tgForm = new FormData();
      tgForm.append('chat_id', chatId);
      tgForm.append('caption', description ? `${title}\n${description}` : title);
      tgForm.append(
        'photo',
        new Blob([new Uint8Array(req.file.buffer)], {type: req.file.mimetype || 'image/jpeg'}),
        req.file.originalname || 'photo.jpg',
      );

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: 'POST',
          body: tgForm,
        });
        const tgJson = (await tgRes.json()) as {
          ok?: boolean;
          description?: string;
          result?: {
            message_id?: number;
            chat?: {id?: number | string; username?: string};
          };
        };

        if (!tgRes.ok || !tgJson.ok || !tgJson.result?.message_id) {
          res.status(502).json({
            error: tgJson.description || 'Telegram Bot API rejected the photo upload.',
          });
          return;
        }

        const msgId = tgJson.result.message_id;
        const telegramUrl = buildTelegramPostUrl(
          tgJson.result.chat?.username,
          String(tgJson.result.chat?.id ?? ''),
          msgId,
          readSettings().defaultGroupUrl,
        );

        const item: VideoItem = {
          id: `vid-${crypto.randomBytes(6).toString('hex')}`,
          title,
          ...(description ? {description} : {}),
          advisory,
          category,
          duration: 'PHOTO',
          thumbnailUrl: savedThumbUrl,
          telegramUrl,
          views: 0,
          createdAt: new Date().toISOString(),
          telegramMessageId: msgId,
          postedViaBot: true,
        };

        const videos = readVideos();
        videos.unshift(item);
        writeVideos(videos);
        res.status(201).json({video: item});
      } catch {
        res.status(502).json({error: 'Failed to send photo to Telegram Bot API.'});
      }
    },
  );

  app.post(
    '/api/telegram/upload-batch',
    requireAdmin,
    uploadImage.array('photos', 20),
    async (req, res) => {
      const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const chatId = getEffectiveTelegramChatId();
      if (!botToken || !chatId) {
        res.status(400).json({
          error:
            'Add TELEGRAM_BOT_TOKEN in Secrets and link your group in the Telegram Bot tab first.',
        });
        return;
      }

      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({error: 'Select at least one valid photo.'});
        return;
      }

      const category = sanitizeText(req.body?.category, 40) || '18+ Exclusive';
      const advisory = sanitizeText(req.body?.advisory, 40) || 'Nudity Advisory';
      const description = sanitizeText(req.body?.description, 260);
      const fallbackUrl = readSettings().defaultGroupUrl;

      const validItems: Array<{file: Express.Multer.File; savedThumb: string; title: string}> = [];
      for (const file of files) {
        const savedThumb = saveImageBuffer(file.buffer);
        if (!savedThumb) {
          continue;
        }
        const cleanTitle =
          sanitizeText(
            file.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
            120,
          ) || 'Group Photo';
        validItems.push({file, savedThumb, title: cleanTitle});
      }

      if (validItems.length === 0) {
        res.status(400).json({error: 'None of the selected files were valid JPEG/PNG/WebP images.'});
        return;
      }

      const created: VideoItem[] = [];
      try {
        for (let offset = 0; offset < validItems.length; offset += 10) {
          const chunk = validItems.slice(offset, offset + 10);
          if (chunk.length === 1) {
            const single = chunk[0];
            const tgForm = new FormData();
            tgForm.append('chat_id', chatId);
            tgForm.append(
              'caption',
              description ? `${single.title}\n${description}` : single.title,
            );
            tgForm.append(
              'photo',
              new Blob([new Uint8Array(single.file.buffer)], {
                type: single.file.mimetype || 'image/jpeg',
              }),
              single.file.originalname || 'photo.jpg',
            );
            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
              method: 'POST',
              body: tgForm,
            });
            const tgJson = (await tgRes.json()) as {
              ok?: boolean;
              description?: string;
              result?: {
                message_id?: number;
                chat?: {id?: number | string; username?: string};
              };
            };
            if (!tgRes.ok || !tgJson.ok || !tgJson.result?.message_id) {
              res.status(502).json({
                error: tgJson.description || 'Telegram rejected photo upload.',
              });
              return;
            }
            const msgId = tgJson.result.message_id;
            created.push({
              id: `vid-${crypto.randomBytes(6).toString('hex')}`,
              title: single.title,
              ...(description ? {description} : {}),
              advisory,
              category,
              duration: 'PHOTO',
              thumbnailUrl: single.savedThumb,
              telegramUrl: buildTelegramPostUrl(
                tgJson.result.chat?.username,
                String(tgJson.result.chat?.id ?? ''),
                msgId,
                fallbackUrl,
              ),
              views: 0,
              createdAt: new Date().toISOString(),
              telegramMessageId: msgId,
              postedViaBot: true,
            });
          } else {
            const tgForm = new FormData();
            tgForm.append('chat_id', chatId);
            const mediaMeta = chunk.map((entry, idx) => {
              const fieldName = `photo_${idx}`;
              tgForm.append(
                fieldName,
                new Blob([new Uint8Array(entry.file.buffer)], {
                  type: entry.file.mimetype || 'image/jpeg',
                }),
                entry.file.originalname || `photo_${idx}.jpg`,
              );
              return {
                type: 'photo',
                media: `attach://${fieldName}`,
                ...(idx === 0 && description ? {caption: description} : {}),
              };
            });
            tgForm.append('media', JSON.stringify(mediaMeta));

            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMediaGroup`, {
              method: 'POST',
              body: tgForm,
            });
            const tgJson = (await tgRes.json()) as {
              ok?: boolean;
              description?: string;
              result?: Array<{
                message_id: number;
                chat?: {id?: number | string; username?: string};
              }>;
            };
            if (!tgRes.ok || !tgJson.ok || !Array.isArray(tgJson.result)) {
              res.status(502).json({
                error: tgJson.description || 'Telegram rejected batch media upload.',
              });
              return;
            }

            chunk.forEach((entry, idx) => {
              const sent = tgJson.result?.[idx];
              const msgId = sent?.message_id;
              const telegramUrl = msgId
                ? buildTelegramPostUrl(
                    sent?.chat?.username,
                    String(sent?.chat?.id ?? ''),
                    msgId,
                    fallbackUrl,
                  )
                : fallbackUrl;
              created.push({
                id: `vid-${crypto.randomBytes(6).toString('hex')}`,
                title: entry.title,
                ...(description ? {description} : {}),
                advisory,
                category,
                duration: 'PHOTO',
                thumbnailUrl: entry.savedThumb,
                telegramUrl,
                views: 0,
                createdAt: new Date().toISOString(),
                ...(msgId ? {telegramMessageId: msgId} : {}),
                postedViaBot: true,
              });
            });
          }
        }

        const existing = readVideos();
        writeVideos([...created.reverse(), ...existing]);
        res.status(201).json({videos: created});
      } catch {
        res.status(502).json({error: 'Failed to post batch photos to Telegram Bot API.'});
      }
    },
  );

  app.post('/api/telegram/sync', requireAdmin, async (_req, res) => {
    const result = await syncTelegramPosts();
    if (result.error) {
      const status = result.error.includes('Secrets') ? 400 : 502;
      res.status(status).json({error: result.error});
      return;
    }
    res.json({addedCount: result.added.length, videos: result.added});
  });

  app.delete('/api/videos/:id', requireAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const videos = readVideos();
    const target = videos.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({error: 'Video not found.'});
      return;
    }

    for (const localUrl of [target.thumbnailUrl, target.videoUrl]) {
      if (localUrl && localUrl.startsWith('/uploads/')) {
        const fname = localUrl.slice('/uploads/'.length);
        if (/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|mp4|webm|mov)$/.test(fname)) {
          const resolved = path.resolve(UPLOADS_DIR, fname);
          if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
            try {
              fs.unlinkSync(resolved);
            } catch {
              // Ignore unlink errors
            }
          }
        }
      }
    }

    const next = videos.filter((item) => item.id !== id);
    writeVideos(next);
    res.json({deleted: id});
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({error: `Upload error: ${err.message}`});
      return;
    }
    res.status(500).json({error: 'Internal server error.'});
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {server: httpServer},
        hmr: process.env.DISABLE_HMR === 'true' ? false : {server: httpServer},
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });

  setInterval(() => {
    const settings = readSettings();
    if (process.env.TELEGRAM_BOT_TOKEN?.trim() && settings.autoSyncEnabled) {
      void syncTelegramPosts();
    }
  }, 15_000);
}

startServer();
