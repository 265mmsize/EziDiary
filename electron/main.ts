import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { moods } from '../shared/model';
import type { Draft, Preferences, Result, Status } from '../shared/model';
import { messages } from '../src/i18n';
import { Store } from './store';

const deriveKey = promisify(scrypt);
const rendererPath = path.join(__dirname, '../../dist/index.html');
const dev = !app.isPackaged && process.env.EZIDIARY_DEV === '1';
const rendererURL = dev ? 'http://127.0.0.1:5174/' : pathToFileURL(rendererPath).href;
let store: Store;
let window: BrowserWindow | null = null;
let locked = false;
let attempts = 0;
let retryAt = 0;
let checkingPassword = false;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: Extract<Result<never>, { ok: false }>['error']): Result<never> => ({ ok: false, error });
const isText = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit;

function validDate(value: unknown): value is string {
  if (!isText(value, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function sanitizeDraft(value: unknown): Draft | null {
  if (!value || typeof value !== 'object') return null;
  const draft = value as Draft;
  if ((draft.kind !== 'diary' && draft.kind !== 'memo') ||
      (draft.kind === 'diary' ? !validDate(draft.date) : draft.date !== null) ||
      (draft.id !== undefined && !isText(draft.id, 64)) ||
      !isText(draft.title, 180) || !isText(draft.category, 60) || !isText(draft.content, 500_000) ||
      !Array.isArray(draft.tags) || draft.tags.length > 20 ||
      !draft.tags.every((tag) => isText(tag, 30)) ||
      (draft.mood !== null && !moods.includes(draft.mood))) return null;
  const title = draft.title.trim();
  if (draft.kind === 'memo' && !title) return null;
  return {
    id: draft.id, kind: draft.kind, date: draft.date, title,
    category: draft.category.trim(), content: draft.content,
    tags: [...new Set(draft.tags.map((tag) => tag.normalize('NFC').trim()).filter(Boolean))],
    mood: draft.kind === 'diary' ? draft.mood : null,
  };
}

function status(): Status {
  const saved = store.setting('appearance');
  const preferences: Preferences = saved ? JSON.parse(saved) : { language: 'ko', theme: 'system' };
  return { locked, passwordEnabled: Boolean(store.setting('password')), preferences };
}

async function verify(password: string, record: string) {
  const [salt, hex] = record.split(':');
  const digest = Buffer.from(hex, 'hex');
  const candidate = await deriveKey(password, salt, digest.length) as Buffer;
  return timingSafeEqual(candidate, digest);
}

function passwordAction(action: (record: string | undefined) => Promise<Result<Status>>) {
  return async () => {
    if (checkingPassword || Date.now() < retryAt) return fail('wait');
    checkingPassword = true;
    try {
      const result = await action(store.setting('password'));
      if (result.ok) {
        attempts = 0;
        retryAt = 0;
      } else if (result.error === 'password') {
        attempts++;
        if (attempts >= 5) retryAt = Date.now() + 30_000;
      }
      return result;
    } finally {
      checkingPassword = false;
    }
  };
}

type Handler = (...args: unknown[]) => Result<unknown> | Promise<Result<unknown>>;

function handle(channel: string, action: Handler, allowLocked = false) {
  ipcMain.handle(channel, async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    const frame = event.senderFrame;
    if (!window || event.sender !== window.webContents ||
        !frame || frame.parent !== null || frame.url !== rendererURL) return fail('invalid');
    if (locked && !allowLocked) return fail('locked');
    try {
      return await action(...args);
    } catch (error) {
      console.error(channel, error instanceof Error ? error.name : 'UnknownError');
      return fail('storage');
    }
  });
}

function registerHandlers() {
  handle('diary:status', () => ok(status()), true);
  handle('diary:unlock', (password) => {
    if (!isText(password, 256)) return fail('invalid');
    if (!locked) return ok(status());
    return passwordAction(async (record) => {
      if (!record || !await verify(password, record)) return fail('password');
      locked = false;
      return ok(status());
    })();
  }, true);
  handle('diary:lock', () => {
    if (checkingPassword) return fail('wait');
    locked = Boolean(store.setting('password'));
    return ok(status());
  });
  handle('diary:password', (current, next) => {
    if (!isText(current, 256) || !isText(next, 256) || (next.length > 0 && next.length < 6)) return fail('invalid');
    return passwordAction(async (record) => {
      if (record && !await verify(current, record)) return fail('password');
      if (next) {
        const salt = randomBytes(16).toString('hex');
        const digest = await deriveKey(next, salt, 64) as Buffer;
        store.setSetting('password', `${salt}:${digest.toString('hex')}`);
      } else {
        store.setSetting('password', null);
      }
      return ok(status());
    })();
  });
  handle('diary:preferences', (value) => {
    if (!value || typeof value !== 'object') return fail('invalid');
    const { language, theme } = value as Preferences;
    if (!['ko', 'en', 'vi'].includes(language) || !['system', 'light', 'dark'].includes(theme)) return fail('invalid');
    store.setSetting('appearance', JSON.stringify({ language, theme }));
    return ok(status());
  });
  handle('diary:list', (query) => isText(query, 240) ? ok(store.list(query)) : fail('invalid'));
  handle('diary:get', (id) => {
    if (!isText(id, 64)) return fail('invalid');
    const entry = store.get(id);
    return entry ? ok(entry) : fail('missing');
  });
  handle('diary:save', (value) => {
    const draft = sanitizeDraft(value);
    if (!draft) return fail('invalid');
    const entry = store.save(draft);
    return entry ? ok(entry) : fail('missing');
  });
  handle('diary:remove', (id) => {
    if (!isText(id, 64)) return fail('invalid');
    return store.remove(id) ? ok(null) : fail('missing');
  });
}

function createWindow() {
  locked = Boolean(store.setting('password'));
  window = new BrowserWindow({
    title: 'EziDiary',
    width: 1320, height: 920, minWidth: 760, minHeight: 620,
    backgroundColor: '#f8f6f0',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: dev,
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('will-prevent-unload', (event) => {
    if (!window) return;
    const t = messages[status().preferences.language];
    const response = dialog.showMessageBoxSync(window, {
      type: 'warning', message: t.discard, buttons: [t.keepEditing, t.close], defaultId: 0, cancelId: 0,
    });
    if (response === 1) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contents.session.setPermissionCheckHandler(() => false);
  window.once('ready-to-show', () => window?.show());
  window.on('closed', () => { window = null; });
  void window.loadURL(rendererURL);
}

app.setName('EziDiary');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(() => {
    store = new Store(path.join(app.getPath('userData'), 'ezidiary.sqlite3'));
    registerHandlers();
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
    ]) : null);
    createWindow();
    app.on('activate', () => { if (!window) createWindow(); });
  }).catch((error) => {
    console.error(error);
    app.exit(1);
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('will-quit', () => store?.close());
}
