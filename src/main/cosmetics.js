const fs = require('fs');
const path = require('path');
const { paths } = require('./paths');
const { getSettings, patchSettings } = require('./store');
const { getActiveAccount } = require('./auth');
const { resolveGameDir } = require('./modpack');
const logger = require('./logger');

function storePath() {
  return path.join(paths.cosmetics, 'state.json');
}

function readStore() {
  try {
    const data = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
    return data && typeof data === 'object' && data.players ? data : { players: {} };
  } catch {
    return { players: {} };
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

async function catalog() {
  const module = await import('../shared/cosmetics.mjs');
  return { items: module.COSMETICS, max: module.MAX_COSMETICS };
}

async function normalize(items) {
  const module = await import('../shared/cosmetics.mjs');
  return module.normalizeCosmetics(items);
}

function remoteKeyPath(endpoint, nick) {
  const name = require('node:crypto').createHash('sha256').update(endpoint + '\n' + nick.toLowerCase()).digest('hex');
  return path.join(paths.cosmetics, 'publish-' + name + '.bin');
}

function publicationURL(endpoint) {
  const url = new URL(endpoint);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
       || url.username || url.password || url.search || url.hash) {
    throw new Error('Для публикации нужен HTTPS-адрес сервиса без параметров.');
  }
  return url.href;
}

function setPublishCode({ endpoint, code }) {
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  const url = publicationURL(endpoint);
  const file = remoteKeyPath(url, account.nick);
  const { safeStorage } = require('electron');
  if (code === '') {
    fs.rmSync(file, { force: true });
    return;
  }
  if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) throw new Error('Проверьте код публикации.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Хранилище Windows недоступно.');
  fs.mkdirSync(paths.cosmetics, {recursive:true});
  fs.writeFileSync(file, safeStorage.encryptString(code), {mode:0o600});
  patchSettings({ cosmetics: { endpoint: url } });
}

async function publish(nick, items) {
  const endpoint = getSettings().cosmetics?.endpoint?.trim();
  if (!endpoint) return null;
  let url;
  try { url = publicationURL(endpoint); } catch { return null; }
  const file = remoteKeyPath(url, nick);
  if (!fs.existsSync(file)) return null;
  try {
    const code = require('electron').safeStorage.decryptString(fs.readFileSync(file));
    const reply = await fetch(url, {
      method: 'PUT',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + code },
      body: JSON.stringify({ nick, items }),
      signal: AbortSignal.timeout(6000)
    });
    if (reply.ok && (await reply.json()).ok) return { ok: true, message: 'Образ опубликован.' };
    return { ok: false, message: 'Сохранено локально. Сервис отклонил публикацию (HTTP ' + reply.status + ').' };
  } catch {
    return { ok: false, message: 'Сохранено локально. Не удалось опубликовать образ.' };
  }
}

let revision = 0;
const cachedLooks = new Map();

async function syncModConfig() {
  const serial = ++revision;
  const settings = getSettings();
  const endpoint = String(settings.cosmetics?.endpoint || '').trim();
  const gameDir = resolveGameDir();
  let remote = null;
  if (endpoint) {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000), redirect: 'error' });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data?.players || typeof data.players !== 'object' || Array.isArray(data.players)) throw Error('Формат списка');
      const looks = Object.create(null);
      const { normalizeCosmetics } = await import('../shared/cosmetics.mjs');
      for (const [name, ids] of Object.entries(data.players)) {
        if (/^(?:\w{3,16}|[a-f0-9-]{32,36})$/i.test(name) && Array.isArray(ids)) {
          looks[name.toLowerCase()] = normalizeCosmetics(ids);
        }
      }
      if (serial === revision) cachedLooks.set(endpoint, looks);
      remote = { ok: true, message: 'Список образов обновлён.' };
    } catch (err) {
      remote = { ok: false, message: 'Список образов недоступен. Используется сохранённая копия.' };
      logger.warn('Cosmetics sync failed:', err.message);
    }
  }
  const players = Object.assign(Object.create(null), cachedLooks.get(endpoint) || {});
  const local = readStore().players;
  const active = getActiveAccount();
  for (const [nick, ids] of Object.entries(local)) {
    const lower = nick.toLowerCase();
    if (nick === active?.nick || !Object.hasOwn(players, lower)) {
      players[lower] = await normalize(ids);
      if (nick === active?.nick && active.uuid) delete players[active.uuid.toLowerCase()];
    }
  }
  const config = { enabled: settings.cosmetics?.enabled !== false, players };
  if (serial === revision && gameDir === resolveGameDir() && endpoint === (getSettings().cosmetics?.endpoint || '').trim()) {
    writeJsonAtomic(path.join(gameDir, 'config', 'vsg-cosmetics.json'), config);
  }
  return { endpoint: Boolean(endpoint), remote, players: Object.keys(players).length };
}

async function state() {
  const account = getActiveAccount();
  const store = readStore();
  const items = account ? await normalize(store.players?.[account.nick] || []) : [];
  return {
    nick: account?.nick || '',
    items,
    enabled: getSettings().cosmetics?.enabled !== false,
    endpoint: getSettings().cosmetics?.endpoint || '',
    catalog: await catalog(),
    synced: Object.keys(cachedLooks.get(getSettings().cosmetics?.endpoint) || {}).length
  };
}

async function save({ items, enabled } = {}) {
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  const normalized = await normalize(items);
  const store = readStore();
  store.players[account.nick] = normalized;
  writeJsonAtomic(storePath(), store);
  if (typeof enabled === 'boolean') patchSettings({ cosmetics: { enabled } });
  const publication = await publish(account.nick, normalized);
  const sync = await syncModConfig();
  if (publication) sync.remote = publication;
  else if (sync.remote?.ok) sync.remote.message = 'Сохранено на этом устройстве. Для публикации подключите код в настройках.';
  return { ...(await state()), sync };
}

async function setEnabled(enabled) {
  patchSettings({ cosmetics: { enabled: Boolean(enabled) } });
  return { ...(await state()), sync: await syncModConfig() };
}

async function refresh() {
  return { ...(await state()), sync: await syncModConfig() };
}

module.exports = { setPublishCode, state, save, setEnabled, refresh, syncModConfig, normalize, catalog };
