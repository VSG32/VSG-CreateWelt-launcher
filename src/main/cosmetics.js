const fs = require('fs');
const path = require('path');
const { paths } = require('./paths');
const { getSettings, patchSettings } = require('./store');
const { getActiveAccount, listAccounts } = require('./auth');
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

async function syncModConfig(extraPlayers = null) {
  const settings = getSettings();
  const endpoint = String(settings.cosmetics?.endpoint || '').trim();
  const store = readStore();
  const players = { ...(store.players || {}) };
  if (extraPlayers && typeof extraPlayers === 'object') {
    for (const [key, value] of Object.entries(extraPlayers)) {
      if (Array.isArray(value)) players[key] = value;
    }
  }
  let remote = null;
  if (endpoint) {
    try {
      const response = await fetch(endpoint, {
        headers: { 'User-Agent': 'VSG-CreateWelt/1.5.0' },
        signal: AbortSignal.timeout(10000)
      });
      if (response.ok) {
        const data = await response.json();
        if (data && typeof data.players === 'object') {
          for (const [key, value] of Object.entries(data.players)) {
            if (Array.isArray(value) && !players[key]) players[key] = value;
          }
          remote = { ok: true, message: 'Список косметики синхронизирован.' };
        }
      } else {
        remote = { ok: false, message: `Endpoint ответил HTTP ${response.status}.` };
      }
    } catch (err) {
      remote = { ok: false, message: `Endpoint недоступен: ${err.message}.` };
      logger.warn('Cosmetics sync failed:', err.message);
    }
  }

  for (const [name, ids] of Object.entries(players)) players[name] = await normalize(ids);
  const config = {
    enabled: settings.cosmetics?.enabled !== false,
    updatedAt: new Date().toISOString(),
    players
  };
  writeJsonAtomic(path.join(resolveGameDir(), 'config', 'vsg-cosmetics.json'), config);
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
    synced: Object.keys(store.players || {}).length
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
  const sync = await syncModConfig();
  return { ...(await state()), sync };
}

async function setEnabled(enabled) {
  patchSettings({ cosmetics: { enabled: Boolean(enabled) } });
  return { ...(await state()), sync: await syncModConfig() };
}

async function refresh() {
  return { ...(await state()), sync: await syncModConfig() };
}

module.exports = { state, save, setEnabled, refresh, syncModConfig, normalize, catalog };
