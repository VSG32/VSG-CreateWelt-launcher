const fs = require('fs');
const path = require('path');
const extract = require('extract-zip');
const { paths, ensureDirs } = require('./paths');
const { getJson, download, mapLimit, hashFile } = require('./http');
const { rulesAllow, libraryPath, libraryUrl, libraryHashes, nativesDownloads } = require('./mclib');
const logger = require('./logger');

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const TARGET_VERSION = '1.21.1';
const MANIFEST_TTL = 60 * 60 * 1000;

function isFresh(file, ttl) {
  try {
    return Date.now() - fs.statSync(file).mtimeMs < ttl;
  } catch {
    return false;
  }
}

async function getManifest(force = false) {
  ensureDirs([paths.apiCache]);
  const cacheFile = path.join(paths.apiCache, 'version_manifest_v2.json');
  if (!force && isFresh(cacheFile, MANIFEST_TTL)) {
    try {
      return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    } catch {
      /* fall through */
    }
  }
  const manifest = await getJson(MANIFEST_URL);
  fs.writeFileSync(cacheFile, JSON.stringify(manifest), 'utf8');
  return manifest;
}

function versionDir(id) {
  return path.join(paths.versions, id);
}

function versionJsonPath(id) {
  return path.join(versionDir(id), `${id}.json`);
}

function versionJarPath(id) {
  return path.join(versionDir(id), `${id}.jar`);
}

function loadVersion(id) {
  const p = versionJsonPath(id);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function listInstalledVersions() {
  try {
    return fs
      .readdirSync(paths.versions, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(versionJsonPath(d.name)))
      .map((d) => d.name);
  } catch {
    return [];
  }
}

function markerPath(id) {
  return path.join(versionDir(id), '.vsg-installed.json');
}

function readMarker(id) {
  try {
    return JSON.parse(fs.readFileSync(markerPath(id), 'utf8'));
  } catch {
    return null;
  }
}

async function ensureVersionJson(force = false) {
  let entry = null;
  const local = loadVersion(TARGET_VERSION);
  const marker = readMarker(TARGET_VERSION);
  if (!force && local && fs.existsSync(versionJarPath(TARGET_VERSION)) && marker) {
    return local;
  }
  const manifest = await getManifest(force);
  entry = (manifest.versions || []).find((v) => v.id === TARGET_VERSION);
  if (!entry) throw new Error(`Версия ${TARGET_VERSION} не найдена в манифесте Mojang`);
  ensureDirs([versionDir(TARGET_VERSION)]);
  await download(entry.url, versionJsonPath(TARGET_VERSION), {
    sha1: entry.sha1,
    force,
    onProgress: null
  });
  const version = JSON.parse(fs.readFileSync(versionJsonPath(TARGET_VERSION), 'utf8'));
  const client = version.downloads && version.downloads.client;
  if (!client) throw new Error('В манифесте версии нет client.jar');
  await download(client.url, versionJarPath(TARGET_VERSION), {
    sha1: client.sha1,
    size: client.size,
    force
  });
  return version;
}

async function ensureLibraries(version, { onProgress, force = false } = {}) {
  ensureDirs([paths.libraries, path.join(paths.natives, TARGET_VERSION)]);
  const libs = (version.libraries || []).filter((lib) => rulesAllow(lib.rules));
  const tasks = [];
  for (const lib of libs) {
    const rel = libraryPath(lib);
    const url = libraryUrl(lib);
    if (rel && url) {
      const info = libraryHashes(lib);
      tasks.push({ kind: 'artifact', rel, url, ...info });
    }
    for (const nat of nativesDownloads(lib)) {
      if (nat.path && nat.url) tasks.push({ kind: 'native', rel: nat.path, url: nat.url, ...nat });
    }
  }
  let done = 0;
  await mapLimit(tasks, 16, async (task) => {
    const dest = path.join(paths.libraries, task.rel);
    await download(task.url, dest, { sha1: task.sha1, size: task.size, force });
    if (task.kind === 'native') {
      const nativeDir = path.join(paths.natives, TARGET_VERSION);
      ensureDirs([nativeDir]);
      await extract(dest, { dir: nativeDir });
    }
    done += 1;
    if (onProgress) onProgress({ phase: 'libraries', done, total: tasks.length });
  });
  return tasks.length;
}

async function ensureAssets(version, { onProgress, force = false } = {}) {
  const index = version.assetIndex;
  if (!index) throw new Error('В версии отсутствует assetIndex');
  ensureDirs([path.join(paths.assets, 'indexes'), path.join(paths.assets, 'objects')]);
  const indexFile = path.join(paths.assets, 'indexes', `${index.id}.json`);
  await download(index.url, indexFile, { sha1: index.sha1, size: index.size, force });
  const data = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  const objects = Object.entries(data.objects || {});
  let totalBytes = 0;
  const jobs = [];
  for (const [name, obj] of objects) {
    totalBytes += obj.size || 0;
    const sub = obj.hash.slice(0, 2);
    const dest = path.join(paths.assets, 'objects', sub, obj.hash);
    jobs.push({ name, obj, dest });
  }

  const global = { doneBytes: 0, totalBytes };
  await mapLimit(jobs, 24, async (job) => {
    try {
      await download(`https://resources.download.minecraft.net/${job.obj.hash.slice(0, 2)}/${job.obj.hash}`, job.dest, {
        sha1: job.obj.hash,
        size: job.obj.size,
        force
      });
    } finally {
      global.doneBytes += job.obj.size || 0;
      if (onProgress) onProgress({ phase: 'assets', ...global, files: jobs.length, name: job.name });
    }
  });
  return { objects: objects.length, totalBytes };
}

async function ensureVanilla({ onProgress, force = false } = {}) {
  ensureDirs([paths.versions, paths.libraries, paths.assets, paths.natives]);
  if (onProgress) onProgress({ phase: 'manifest', percent: 0 });
  const version = await ensureVersionJson(force);
  if (onProgress) onProgress({ phase: 'client', percent: 3 });
  const marker = readMarker(TARGET_VERSION);
  const assetsDone = marker && marker.assets && marker.assets.objects > 0 && !force;
  if (!assetsDone) {
    if (onProgress) onProgress({ phase: 'libraries', percent: 5, done: 0, total: 1 });
    await ensureLibraries(version, {
      onProgress: (p) => {
        if (onProgress) onProgress({ ...p, percent: 5 + Math.round((p.done / Math.max(1, p.total)) * 15) });
      },
      force
    });
    if (onProgress) onProgress({ phase: 'assets', percent: 20, doneBytes: 0, totalBytes: 1 });
    const assets = await ensureAssets(version, {
      onProgress: (p) => {
        if (onProgress) {
          onProgress({
            ...p,
            percent: 20 + Math.round((p.doneBytes / Math.max(1, p.totalBytes)) * 70)
          });
        }
      },
      force
    });
    fs.writeFileSync(
      markerPath(TARGET_VERSION),
      JSON.stringify({ installedAt: new Date().toISOString(), assets, version: TARGET_VERSION }, null, 2)
    );
  } else if (onProgress) {
    onProgress({ phase: 'assets', percent: 90, doneBytes: 1, totalBytes: 1, cached: true });
  }
  if (onProgress) onProgress({ phase: 'vanilla-done', percent: 92 });
  logger.info('Minecraft 1.21.1 установлен/проверен');
  return version;
}

async function verifyVanilla() {
  const version = loadVersion(TARGET_VERSION);
  if (!version) return { ok: false, missing: ['version json'] };
  const missing = [];
  if (!fs.existsSync(versionJarPath(TARGET_VERSION))) missing.push('client.jar');
  const marker = readMarker(TARGET_VERSION);
  if (!marker) missing.push('asset index marker');
  for (const lib of (version.libraries || []).filter((l) => rulesAllow(l.rules))) {
    const rel = libraryPath(lib);
    if (rel && !fs.existsSync(path.join(paths.libraries, rel))) missing.push(rel);
  }
  return { ok: missing.length === 0, missing };
}

module.exports = {
  TARGET_VERSION,
  MANIFEST_URL,
  getManifest,
  ensureVanilla,
  verifyVanilla,
  loadVersion,
  versionDir,
  versionJsonPath,
  versionJarPath,
  listInstalledVersions,
  markerPath,
  hashFile
};
