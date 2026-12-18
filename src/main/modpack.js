const fs = require('fs');
const path = require('path');
const { paths, resourcesDir } = require('./paths');
const { getSettings } = require('./store');
const { sha1File } = require('./http');
const logger = require('./logger');

const DEFAULT_MODPACK = 'modpack';
const NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;

function bundledModpackDir() {
  return path.join(resourcesDir(), DEFAULT_MODPACK);
}

function defaultServerLine() {
  const s = getSettings();
  return `${s.server.host}:${s.server.port}`;
}

function resolveGameDir(instanceName = null) {
  const settings = getSettings();
  const name = instanceName || settings.instance || 'CreateWelt';
  if (settings.paths.gameDir && name === 'CreateWelt') return settings.paths.gameDir;
  return path.join(paths.instances, name, 'game');
}

function gameDirForInstance(instanceName) {
  return path.join(paths.instances, instanceName || 'CreateWelt', 'game');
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

async function verifyModpack(instanceName = 'CreateWelt') {
  const gd = resolveGameDir(instanceName);
  const bundled = readBundledModlist();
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
        const actual = await sha1File(p);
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
  if (!NAME_RE.test(name)) throw new Error('Название сборки: 1–32 символа, латиница, цифры, _ и -.');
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

module.exports = {
  bundledModpackDir,
  resolveGameDir,
  gameDirForInstance,
  modsDir,
  modlistPath,
  ensureModpack,
  verifyModpack,
  readBundledModlist,
  listInstances,
  createInstance,
  deleteInstance,
  listInstalledMods,
  recordMod,
  removeModRecord,
  readMarker,
  ensureBaseFiles
};
