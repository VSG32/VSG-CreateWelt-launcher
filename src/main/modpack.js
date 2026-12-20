const fs = require('fs');
const path = require('path');
const extract = require('extract-zip');
const { paths, resourcesDir } = require('./paths');
const { getSettings } = require('./store');
const { hashFile } = require('./http');
const { latestUrl, releaseJson, releaseDownload } = require('./github');
const { sha256File } = require('./crypto');
const logger = require('./logger');

const DEFAULT_MODPACK = 'modpack';
const NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;

function isValidInstanceName(name) {
  return typeof name === 'string' && NAME_RE.test(name);
}

function safeInstanceName(name) {
  return isValidInstanceName(name) ? name : 'CreateWelt';
}

function bundledModpackDir() {
  return path.join(resourcesDir(), DEFAULT_MODPACK);
}

function defaultServerLine() {
  const s = getSettings();
  return s.server.host;
}

function resolveGameDir(instanceName = null) {
  const settings = getSettings();
  const name = safeInstanceName(instanceName || settings.instance || 'CreateWelt');
  if (settings.paths.gameDir && name === 'CreateWelt') return settings.paths.gameDir;
  return path.join(paths.instances, name, 'game');
}

function gameDirForInstance(instanceName) {
  return path.join(paths.instances, safeInstanceName(instanceName || 'CreateWelt'), 'game');
}

function modsDir(instanceName) {
  return path.join(resolveGameDir(instanceName), 'mods');
}

function modlistPath(instanceName) {
  return path.join(resolveGameDir(instanceName), 'modlist.json');
}

function readJsonSafe(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function readBundledModlist() {
  const file = path.join(bundledModpackDir(), 'modlist.json');
  const list = readJsonSafe(file, null);
  if (list && Array.isArray(list.mods)) return list;
  return { name: 'CreateWelt', version: '1.0.0', mods: [] };
}

function ensureBaseFiles(instanceName) {
  const gd = resolveGameDir(instanceName);
  for (const dir of ['mods', 'config', 'defaultconfigs']) {
    fs.mkdirSync(path.join(gd, dir), { recursive: true });
  }
  const optionsFile = path.join(gd, 'options.txt');
  if (!fs.existsSync(optionsFile)) {
    const lines = [
      'version:3955',
      'lang:ru_ru',
      'renderDistance:12',
      'graphicsMode:1',
      'particles:0',
      'renderClouds:true',
      'entityShadows:true',
      'enableVsync:true',
      'guiScale:0',
      `lastServer:${defaultServerLine()}`
    ];
    fs.writeFileSync(optionsFile, `${lines.join('\n')}\n`, 'utf8');
  }
}

function copyDirIfExists(src, dest, onProgress) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  const walk = (s, d) => {
    for (const entry of fs.readdirSync(s, { withFileTypes: true })) {
      const sp = path.join(s, entry.name);
      const dp = path.join(d, entry.name);
      if (entry.isDirectory()) {
        fs.mkdirSync(dp, { recursive: true });
        walk(sp, dp);
      } else {
        fs.copyFileSync(sp, dp);
        count += 1;
        if (onProgress && count % 25 === 0) onProgress({ phase: 'modpack', files: count });
      }
    }
  };
  walk(src, dest);
  return count;
}

function replaceDirFrom(src, dest) {
  if (!fs.existsSync(src)) throw new Error(`Нет папки для замены: ${src}`);
  const stamp = `${Date.now()}-${process.pid}`;
  const staging = `${dest}.vsg-new-${stamp}`;
  const backup = `${dest}.vsg-old-${stamp}`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, staging, { recursive: true });
  let movedOld = false;
  try {
    if (fs.existsSync(dest)) {
      fs.renameSync(dest, backup);
      movedOld = true;
    }
    fs.renameSync(staging, dest);
    if (movedOld) fs.rmSync(backup, { recursive: true, force: true });
  } catch (err) {
    try {
      if (movedOld && !fs.existsSync(dest)) fs.renameSync(backup, dest);
    } catch {
      /* ignore restore failure */
    }
    fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }
}

function modpackMarkerPath(instanceName) {
  return path.join(resolveGameDir(instanceName), '.vsg-modpack.json');
}

function readMarker(instanceName) {
  return readJsonSafe(modpackMarkerPath(instanceName), null);
}

async function ensureModpack(instanceName = 'CreateWelt', { onProgress, force = false } = {}) {
  const gd = resolveGameDir(instanceName);
  ensureBaseFiles(instanceName);
  const bundled = readBundledModlist();
  const marker = readMarker(instanceName);
  const modsTarget = path.join(gd, 'mods');
  const versionChanged = Boolean(marker) && marker.modpackVersion !== bundled.version;
  const needsCopy =
    force ||
    !marker ||
    !fs.existsSync(path.join(modsTarget, bundled.mods[0]?.filename || '__none__')) ||
    versionChanged;
  const forceCopy = force || versionChanged;

  const markerData = {
    installedAt: new Date().toISOString(),
    modpackVersion: bundled.version,
    mods: bundled.mods.length
  };

  if (!needsCopy) {
    logger.info('Сборка уже распакована, пропуск копирования');
    return { copied: 0, cached: true };
  }

  await require('./cosmeticUpgrade').upgradeCosmetics(gd, bundledModpackDir(), bundled, require('./store').writeJsonAtomic);
  if (onProgress) onProgress({ phase: 'modpack', percent: 0, files: bundled.mods.length });
  let done = 0;
  for (const mod of bundled.mods) {
    const src = path.join(bundledModpackDir(), 'mods', mod.filename);
    const dest = path.join(modsTarget, mod.filename);
    if (!fs.existsSync(src)) {
      logger.warn('В сборке отсутствует файл мода:', mod.filename);
      continue;
    }
    if (forceCopy || !fs.existsSync(dest)) {
      fs.copyFileSync(src, dest);
    }
    done += 1;
    if (onProgress && (done % 5 === 0 || done === bundled.mods.length)) {
      onProgress({ phase: 'modpack', percent: Math.round((done / Math.max(1, bundled.mods.length)) * 100), done, total: bundled.mods.length });
    }
  }
  copyDirIfExists(path.join(bundledModpackDir(), 'config'), path.join(gd, 'config'), onProgress);
  copyDirIfExists(path.join(bundledModpackDir(), 'defaultconfigs'), path.join(gd, 'defaultconfigs'), onProgress);
  fs.writeFileSync(path.join(gd, 'modlist.json'), JSON.stringify(bundled, null, 2), 'utf8');
  fs.writeFileSync(modpackMarkerPath(instanceName), JSON.stringify(markerData, null, 2), 'utf8');
  logger.info('Сборка скопирована:', done, 'модов');
  return { copied: done, cached: false };
}

async function ensureModpackFromRemote(instanceName = 'CreateWelt', { onProgress, force = false } = {}) {
  const settings = getSettings();
  const repo = settings.updates?.modpack_repo || 'VSG32/VSG-CreateWelt-modpack';
  const manifest = await releaseJson(latestUrl(repo, 'modpack.json'), { timeoutMs: 30000 });
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('modpack.json с GitHub не содержит списка файлов.');
  }
  const version = manifest.pack_version;
  const bundled = readBundledModlist();
  if (repo === 'VSG32/VSG-CreateWelt-modpack' && require('./update').compareVersions(version, bundled.pack_version || bundled.version) < 0) {
    throw new Error('В кеше GitHub старая версия сборки. Используем комплект.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Некорректная версия модпака.');
  const gd = resolveGameDir(instanceName);
  ensureBaseFiles(instanceName);
  const marker = readMarker(instanceName);
  const modsTarget = path.join(gd, 'mods');
  if (!force && marker && marker.source === 'remote' && marker.modpackVersion === version && fs.existsSync(modsTarget)) {
    logger.info('Сборка с GitHub уже распакована, пропуск:', version);
    return { copied: 0, cached: true, version };
  }

  const downloads = path.join(paths.cache, 'downloads');
  fs.mkdirSync(downloads, { recursive: true });
  const zipPath = path.join(downloads, `modpack-${version}.zip`);
  if (onProgress) onProgress({ phase: 'modpack-download', percent: 0 });
  await releaseDownload(`https://github.com/${repo}/releases/download/pack-v${version}/modpack.zip`, zipPath, {
    force: true,
    onProgress: (received, total) => {
      if (onProgress) {
        onProgress({
          phase: 'modpack-download',
          received,
          total,
          percent: total ? Math.round((received / total) * 100) : 0
        });
      }
    }
  });

  const tmp = path.join(downloads, `modpack-extract-${process.pid}-${Date.now()}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  try {
    await extract(zipPath, { dir: tmp });
    if (onProgress) onProgress({ phase: 'modpack-verify', percent: 0 });
    for (const entry of manifest.files) {
      const rel = String(entry.path || '').replace(/\\/g, '/');
      if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
        throw new Error(`Некорректный путь в modpack.json: ${entry.path}`);
      }
      const abs = path.join(tmp, rel);
      if (!fs.existsSync(abs)) throw new Error(`В modpack.zip отсутствует ${rel}`);
      if (typeof entry.size === 'number' && entry.size !== fs.statSync(abs).size) {
        throw new Error(`Размер ${rel} не совпал с modpack.json`);
      }
      if (entry.sha256) {
        const actual = await sha256File(abs);
        if (actual !== entry.sha256) throw new Error(`SHA-256 ${rel} не совпал с modpack.json`);
      }
    }

    const modsCount = manifest.files.filter((f) => String(f.path).startsWith('mods/')).length;
    const tmpMods = path.join(tmp, 'mods');
    if (modsCount > 0 && !fs.existsSync(tmpMods)) {
      throw new Error('В modpack.zip нет папки mods, хотя modpack.json её описывает.');
    }
    if (fs.existsSync(tmpMods)) {
      replaceDirFrom(tmpMods, modsTarget);
    }
    for (const dir of ['config', 'defaultconfigs']) {
      const src = path.join(tmp, dir);
      if (fs.existsSync(src)) replaceDirFrom(src, path.join(gd, dir));
    }
    for (const file of ['options.txt', 'modlist.json', 'modpack.json']) {
      const src = path.join(tmp, file);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(gd, file));
    }

    fs.writeFileSync(
      modpackMarkerPath(instanceName),
      JSON.stringify(
        {
          installedAt: new Date().toISOString(),
          modpackVersion: version,
          mods: modsCount,
          source: 'remote'
        },
        null,
        2
      ),
      'utf8'
    );
    logger.info('Сборка скачана с GitHub:', version, modsCount, 'модов');
    return { copied: modsCount, cached: false, version };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function verifyModpack(instanceName = 'CreateWelt') {
  const gd = resolveGameDir(instanceName);
  const installedList = readJsonSafe(path.join(gd, 'modlist.json'), null);
  const bundled =
    installedList && Array.isArray(installedList.mods) && installedList.mods.length
      ? installedList
      : readBundledModlist();
  const missing = [];
  const corrupted = [];
  for (const mod of bundled.mods) {
    const p = path.join(gd, 'mods', mod.filename);
    if (!fs.existsSync(p)) {
      missing.push(mod.filename);
      continue;
    }
    if (mod.sha1) {
      try {
        const actual = await hashFile(p, 'sha1');
        if (actual !== mod.sha1) corrupted.push(mod.filename);
      } catch {
        corrupted.push(mod.filename);
      }
    }
  }
  return { ok: missing.length === 0 && corrupted.length === 0, missing, corrupted, total: bundled.mods.length };
}

function listInstances() {
  const settings = getSettings();
  let dirs = [];
  try {
    dirs = fs
      .readdirSync(paths.instances, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    dirs = [];
  }
  return dirs.map((name) => {
    const gd = gameDirForInstance(name);
    let mods = 0;
    try {
      mods = fs.readdirSync(path.join(gd, 'mods')).filter((f) => /\.jar$/i.test(f)).length;
    } catch {
      mods = 0;
    }
    return { name, mods, active: name === (settings.instance || 'CreateWelt'), exists: fs.existsSync(gd) };
  });
}

function createInstance(name, cloneFrom = '') {
  if (!isValidInstanceName(name)) throw new Error('Название сборки: 1–32 символа, латиница, цифры, _ и -.');
  if (cloneFrom && !isValidInstanceName(cloneFrom)) throw new Error('Некорректное название сборки-источника.');
  if (cloneFrom && cloneFrom === name) throw new Error('Нельзя клонировать сборку в саму себя.');
  const target = path.join(paths.instances, name);
  if (fs.existsSync(target)) throw new Error('Сборка с таким названием уже существует.');
  const gd = path.join(target, 'game');
  fs.mkdirSync(path.join(gd, 'mods'), { recursive: true });
  fs.mkdirSync(path.join(gd, 'config'), { recursive: true });
  fs.mkdirSync(path.join(gd, 'defaultconfigs'), { recursive: true });
  fs.writeFileSync(
    path.join(gd, 'modlist.json'),
    JSON.stringify({ name, version: '1.0.0', mods: [] }, null, 2),
    'utf8'
  );
  if (cloneFrom) {
    const src = path.join(paths.instances, cloneFrom, 'game');
    if (fs.existsSync(src)) copyDirIfExists(src, gd);
  }
  ensureBaseFiles(name);
  return { name };
}

function deleteInstance(name) {
  if (!isValidInstanceName(name)) throw new Error('Некорректное название сборки.');
  if (name === 'CreateWelt') throw new Error('Основную сборку CreateWelt удалить нельзя.');
  const dir = path.join(paths.instances, name);
  if (!fs.existsSync(dir)) throw new Error('Сборка не найдена.');
  fs.rmSync(dir, { recursive: true, force: true });
  return { deleted: name };
}

function listInstalledMods(instanceName = null) {
  const gd = resolveGameDir(instanceName);
  const list = readJsonSafe(path.join(gd, 'modlist.json'), { mods: [] });
  const onDisk = new Set();
  try {
    for (const f of fs.readdirSync(path.join(gd, 'mods'))) {
      if (/\.(jar|zip)$/i.test(f)) onDisk.add(f);
    }
  } catch {
    /* ignore */
  }
  const known = (list.mods || []).filter((m) => m.filename);
  const knownNames = new Set(known.map((m) => m.filename));
  const extra = [...onDisk].filter((f) => !knownNames.has(f)).map((filename) => ({ filename, source: 'manual' }));
  return { mods: [...known, ...extra], instance: path.basename(path.dirname(gd)) };
}

function recordMod(instanceName, record) {
  const gd = resolveGameDir(instanceName);
  const file = path.join(gd, 'modlist.json');
  const list = readJsonSafe(file, { mods: [] });
  list.mods = (list.mods || []).filter((m) => m.filename !== record.filename);
  list.mods.push(record);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
}

function removeModRecord(instanceName, filename) {
  const gd = resolveGameDir(instanceName);
  const file = path.join(gd, 'modlist.json');
  const list = readJsonSafe(file, { mods: [] });
  list.mods = (list.mods || []).filter((m) => m.filename !== filename);
  fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
}

function patchModRecord(instanceName, filename, patch = {}) {
  const gd = resolveGameDir(instanceName);
  const file = path.join(gd, 'modlist.json');
  const list = readJsonSafe(file, { mods: [] });
  const record = (list.mods || []).find((m) => m.filename === filename);
  if (record) {
    Object.assign(record, patch);
    fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
  }
  return record || null;
}

function backupMods(instanceName = null) {
  const gd = resolveGameDir(instanceName);
  const mods = path.join(gd, 'mods');
  if (!fs.existsSync(mods)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(gd, 'backup', stamp, 'mods');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(mods, target, { recursive: true });
  logger.info('Создан бэкап mods:', target);
  return target;
}

module.exports = {
  bundledModpackDir,
  resolveGameDir,
  gameDirForInstance,
  modsDir,
  modlistPath,
  isValidInstanceName,
  safeInstanceName,
  ensureModpack,
  ensureModpackFromRemote,
  verifyModpack,
  readBundledModlist,
  listInstances,
  createInstance,
  deleteInstance,
  listInstalledMods,
  recordMod,
  removeModRecord,
  patchModRecord,
  backupMods,
  readMarker,
  ensureBaseFiles
};
