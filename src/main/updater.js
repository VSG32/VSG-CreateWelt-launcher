const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { app } = require('electron');
const { paths, resourcesDir } = require('./paths');
const { getSettings } = require('./store');
const { releaseDownload, releaseJson, manifestUrl } = require('./github');
const logger = require('./logger');
const update = require('./update');

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;

let cache = { at: 0, url: '', data: null };

function updatesDir() {
  const dir = path.join(paths.data, 'updates');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function updaterSource() {
  return path.join(resourcesDir(), 'updater', 'updater.exe');
}

function updaterDest() {
  return path.join(paths.data, 'updater', 'updater.exe');
}

async function checkForUpdates({ force = false, url = null, currentVersion = null, attempts = 3, timeoutMs = 15000 } = {}) {
  const settings = getSettings();
  const target = manifestUrl(settings, url);
  if (!target) return { enabled: false, message: 'Источник обновлений не настроен.' };

  const now = Date.now();
  if (!force && cache.data && cache.url === target && cache.data.current === (currentVersion || app.getVersion()) && now - cache.at < CACHE_TTL_MS) {
    return cache.data;
  }

  let manifest;
  try {
    manifest = await releaseJson(target, { timeoutMs, attempts });
  } catch (err) {
    logger.warn('Проверка обновлений не удалась:', err.message);
    return { enabled: true, error: err.message, message: err.message };
  }

  const current = currentVersion || app.getVersion();
  const result = update.evaluateUpdate(manifest, current);
  if (result.ignored) {
    logger.warn('Обновление проигнорировано:', result.reason, result.message);
    return { ...result, enabled: true };
  }
  cache = { at: now, url: target, data: result };
  if (result.updateAvailable) {
    logger.info(`Доступно обновление ${result.latest} (текущая ${current})`);
  }
  return result;
}

async function downloadUpdate(manifest, { onProgress } = {}) {
  const { kind, target } = update.installation(process.execPath);
  const asset = manifest?.assets?.windows?.[kind];
  if (!asset || !asset.url) {
    const err = new Error('В манифесте нет файла обновления.');
    err.code = 'NO_ASSET';
    throw err;
  }
  if (!asset.sha256) {
    const err = new Error('В манифесте нет SHA-256 файла обновления.');
    err.code = 'NO_HASH';
    throw err;
  }
  const baseName = decodeURIComponent(new URL(asset.url).pathname.split('/').pop() || 'update.exe');
  const safeName = path.basename(baseName).replace(/[^\w.\-]/g, '_');
  const dest = path.join(updatesDir(), safeName);
  try {
    await releaseDownload(asset.url, dest, {
      sha256: asset.sha256,
      size: asset.size,
      force: true,
      onProgress
    });
    const ok = await update.verifyFileSha256(dest, asset.sha256);
    if (!ok) {
      fs.rmSync(dest, { force: true });
      const err = new Error('SHA-256 скачанного обновления не совпал.');
      err.code = 'HASH_MISMATCH';
      throw err;
    }
    return { kind, target, path: dest, sha256: asset.sha256, size: fs.statSync(dest).size };
  } catch (err) {
    try {
      fs.rmSync(dest, { force: true });
    } catch {
      /* ignore */
    }
    throw err;
  }
}

function ensureUpdater() {
  const src = updaterSource();
  const dest = updaterDest();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const srcExists = fs.existsSync(src);
  if (!srcExists) {

    const err = new Error('updater.exe отсутствует в комплекте лаунчера.');
    err.code = 'UPDATER_MISSING';
    throw err;
  }
  fs.copyFileSync(src, dest);
  return dest;
}

async function launchUpdater({ path: installerPath, sha256, kind, target }) {
  const updater = ensureUpdater();
  const child = spawn(
    updater,
    [
      '--pid',
      String(process.pid),
      '--new',
      installerPath,
      '--target',
      target,
      '--sha256',
      sha256,
      '--kind',
      kind
    ],
    { detached: true, stdio: 'ignore', windowsHide: true, cwd: path.dirname(updater) }
  );
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
  child.unref();
  logger.info('Запущен updater.exe:', updater, '→', installerPath);
  return { updater, pid: child.pid };
}

module.exports = {
  CHECK_INTERVAL_MS,
  CACHE_TTL_MS,
  checkForUpdates,
  downloadUpdate,
  ensureUpdater,
  launchUpdater,
  updaterSource,
  updaterDest
};
