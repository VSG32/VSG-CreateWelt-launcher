const fs = require('fs');
const path = require('path');
const { paths } = require('./paths');
const { getSettings, patchSettings } = require('./store');
const { getActiveAccount } = require('./auth');
const { resolveGameDir } = require('./modpack');
const logger = require('./logger');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_PNG_BYTES = 2_000_000;
const DEFAULT_ENDPOINT = 'https://createwelt.play.ski/skins/';

function safeNick(value) {
  const nick = String(value == null ? '' : value)
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 16);
  return nick || 'player';
}

function normalizeModel(value) {
  return value === 'slim' ? 'slim' : 'classic';
}

function normalizeEndpoint(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  if (!/^https?:\/\//i.test(text)) return '';
  return text.endsWith('/') ? text : `${text}/`;
}

function currentEndpoint() {
  const settings = getSettings();
  return normalizeEndpoint(settings.skins?.endpoint || DEFAULT_ENDPOINT);
}

function accountDir(nick) {
  return path.join(paths.skins, safeNick(nick));
}

function readMeta(nick) {
  try {
    return JSON.parse(fs.readFileSync(path.join(accountDir(nick), 'meta.json'), 'utf8'));
  } catch {
    return {};
  }
}

function readPngDataUrl(file) {
  try {
    if (!fs.existsSync(file)) return '';
    const bytes = fs.readFileSync(file);
    if (!bytes.length || bytes.length > MAX_PNG_BYTES) return '';
    return `data:image/png;base64,${bytes.toString('base64')}`;
  } catch {
    return '';
  }
}

function decodePngDataUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(value.trim());
  if (!match) throw new Error('Ожидается PNG-файл (data:image/png;base64).');
  const bytes = Buffer.from(match[1], 'base64');
  if (!bytes.length) throw new Error('PNG пустой.');
  if (bytes.length > MAX_PNG_BYTES) throw new Error('PNG больше 2 МБ.');
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Файл не является корректным PNG.');
  return bytes;
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function writePng(nick, kind, dataUrl) {
  const dir = accountDir(nick);
  const file = path.join(dir, kind === 'cape' ? 'cape.png' : 'skin.png');
  if (dataUrl === '') {
    fs.rmSync(file, { force: true });
    return;
  }
  const bytes = decodePngDataUrl(dataUrl);
  if (!bytes) return;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, bytes);
}

function localFiles(nick) {
  const dir = accountDir(nick);
  return {
    skin: path.join(dir, 'skin.png'),
    cape: path.join(dir, 'cape.png'),
    meta: path.join(dir, 'meta.json')
  };
}

function applyToGame(nick) {
  const safe = safeNick(nick);
  const game = resolveGameDir();
  const localRoot = path.join(game, 'CustomSkinLoader', 'LocalSkin');
  const skinSource = localFiles(nick).skin;
  const capeSource = localFiles(nick).cape;
  const skinTarget = path.join(localRoot, 'skins', `${safe}.png`);
  const capeTarget = path.join(localRoot, 'capes', `${safe}.png`);

  for (const [source, target] of [[skinSource, skinTarget], [capeSource, capeTarget]]) {
    if (fs.existsSync(source)) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
    } else {
      fs.rmSync(target, { force: true });
    }
  }

  const model = normalizeModel(readMeta(nick).model);
  const endpoint = currentEndpoint();
  const loadlist = [];
  if (endpoint) {
    loadlist.push({ name: 'VSG', type: 'CustomSkinAPI', root: endpoint });
  }
  loadlist.push({ name: 'GameProfile', type: 'GameProfile' });
  loadlist.push({
    name: 'LocalSkin',
    type: 'Legacy',
    checkPNG: false,
    skin: 'LocalSkin/skins/{USERNAME}.png',
    cape: 'LocalSkin/capes/{USERNAME}.png',
    model
  });

  const config = {
    loadlist,
    enableCape: true,
    enableDynamicSkull: true,
    enableTransparentSkin: true,
    forceLoadAllTextures: true,
    threadPoolSize: 8,
    cacheExpiry: 30
  };
  writeJsonAtomic(path.join(game, 'CustomSkinLoader', 'CustomSkinLoader.json'), config);
  return { endpoint, model, skinTarget, capeTarget };
}

async function uploadFile(url, bytes, contentType) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'User-Agent': 'VSG-CreateWelt/1.5.0'
    },
    body: bytes,
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

async function upload(nick) {
  const endpoint = currentEndpoint();
  if (!endpoint) return { ok: false, reason: 'NO_ENDPOINT', message: 'Skin-endpoint не задан — скин применён только локально.' };
  const safe = safeNick(nick);
  const files = localFiles(nick);
  try {
    if (fs.existsSync(files.skin)) {
      await uploadFile(`${endpoint}skins/${safe}.png`, fs.readFileSync(files.skin), 'image/png');
    }
    if (fs.existsSync(files.cape)) {
      await uploadFile(`${endpoint}capes/${safe}.png`, fs.readFileSync(files.cape), 'image/png');
    }
    const model = normalizeModel(readMeta(nick).model);
    const profile = {
      name: safe,
      model,
      skin: fs.existsSync(files.skin) ? `${endpoint}skins/${safe}.png` : undefined,
      cape: fs.existsSync(files.cape) ? `${endpoint}capes/${safe}.png` : undefined
    };
    await uploadFile(`${endpoint}${safe}.json`, Buffer.from(JSON.stringify(profile), 'utf8'), 'application/json');
    return { ok: true, message: 'Скин выгружен на skin-endpoint.' };
  } catch (err) {
    logger.warn('Skin upload failed:', err.message);
    return { ok: false, reason: 'UPLOAD_FAILED', message: `Endpoint недоступен (${err.message}) — скин применён локально.` };
  }
}

async function state() {
  const account = getActiveAccount();
  const nick = account?.nick || '';
  const safe = safeNick(nick);
  const files = localFiles(nick || 'player');
  const meta = readMeta(nick || 'player');
  const game = resolveGameDir();
  return {
    nick,
    model: normalizeModel(meta.model),
    skin: readPngDataUrl(files.skin),
    cape: readPngDataUrl(files.cape),
    endpoint: currentEndpoint(),
    applied: Boolean(nick && fs.existsSync(path.join(game, 'CustomSkinLoader', 'LocalSkin', 'skins', `${safe}.png`))),
    updatedAt: meta.updatedAt || ''
  };
}

async function save({ skin, cape, model } = {}) {
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  const nick = account.nick;
  const oldModel = normalizeModel(readMeta(nick).model);
  if (model) {
    writeJsonAtomic(path.join(accountDir(nick), 'meta.json'), {
      model: normalizeModel(model),
      updatedAt: new Date().toISOString()
    });
  } else if (!fs.existsSync(path.join(accountDir(nick), 'meta.json'))) {
    writeJsonAtomic(path.join(accountDir(nick), 'meta.json'), {
      model: oldModel,
      updatedAt: new Date().toISOString()
    });
  }
  if (typeof skin === 'string') writePng(nick, 'skin', skin);
  if (typeof cape === 'string') writePng(nick, 'cape', cape);
  patchSettings({ skins: { model: normalizeModel(model || readMeta(nick).model) } });
  applyToGame(nick);
  const uploaded = await upload(nick);
  return { ...(await state()), upload: uploaded };
}

async function reset() {
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  const files = localFiles(account.nick);
  fs.rmSync(files.skin, { force: true });
  fs.rmSync(files.cape, { force: true });
  fs.rmSync(files.meta, { force: true });
  applyToGame(account.nick);
  return state();
}

async function reapply() {
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  applyToGame(account.nick);
  return state();
}

module.exports = { state, save, reset, upload, reapply, applyToGame, safeNick, normalizeEndpoint, DEFAULT_ENDPOINT };
