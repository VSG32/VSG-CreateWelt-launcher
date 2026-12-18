const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { paths, ensureDirs } = require('./paths');
const { getJson, getText, download } = require('./http');
const logger = require('./logger');
const { loadVersion, versionDir, versionJsonPath } = require('./vanilla');

const MAVEN_METADATA = 'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml';
const MAVEN_BASE = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
const FALLBACK_VERSION = '21.1.268';
const MC_VERSION = '1.21.1';
const markerFile = path.join(paths.cache, 'neoforge.json');

function readMarker() {
  try {
    return JSON.parse(fs.readFileSync(markerFile, 'utf8'));
  } catch {
    return null;
  }
}

function writeMarker(data) {
  ensureDirs([paths.cache]);
  fs.writeFileSync(markerFile, JSON.stringify(data, null, 2), 'utf8');
}

function versionSort(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

async function getLatestVersion() {
  try {
    const xml = await getText(MAVEN_METADATA, { timeoutMs: 30000, attempts: 3 });
    const versions = [...xml.matchAll(/<version>([^<]+)<\/version>/g)]
      .map((m) => m[1])
      .filter((v) => v.startsWith(`${MC_VERSION.split('.').slice(0, 2).join('.')}.`));
    if (!versions.length) throw new Error('Нет версий NeoForge для 1.21.x');
    versions.sort(versionSort);
    return versions[versions.length - 1];
  } catch (err) {
    logger.warn('Не удалось получить список версий NeoForge, использую', FALLBACK_VERSION, err.message);
    return FALLBACK_VERSION;
  }
}

function installedNeoForgeId() {
  try {
    const dirs = fs
      .readdirSync(paths.versions, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^neoforge-21\.1\.\d+$/.test(d.name))
      .map((d) => d.name);
    dirs.sort((a, b) => versionSort(a.replace('neoforge-', ''), b.replace('neoforge-', '')));
    const last = dirs[dirs.length - 1];
    if (last && fs.existsSync(versionJsonPath(last))) return last;
    return null;
  } catch {
    return null;
  }
}

function runInstaller(javaExe, installerJar, installRoot, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    ensureDirs([installRoot]);
    const profiles = path.join(installRoot, 'launcher_profiles.json');
    if (!fs.existsSync(profiles)) {
      fs.writeFileSync(
        profiles,
        JSON.stringify(
          {
            profiles: {},
            settings: { enableSnapshots: false },
            version: 3
          },
          null,
          2
        )
      );
    }
    logger.info('Запуск установщика NeoForge:', installerJar, '→', installRoot);
    const child = spawn(javaExe, ['-jar', installerJar, '--installClient', installRoot], {
      cwd: installRoot,
      windowsHide: true
    });
    let output = '';
    let settled = false;
    let progressTimer = null;
    let timeoutTimer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (progressTimer) clearInterval(progressTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      fn(value);
    };
    const bump = () => {
      if (onProgress) onProgress({ phase: 'neoforge-install' });
    };
    bump();
    progressTimer = setInterval(bump, 2000);
    timeoutTimer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      finish(reject, new Error('Установщик NeoForge не завершился за 20 минут и был остановлен.'));
    }, 20 * 60 * 1000);
    child.stdout.on('data', (d) => {
      const text = d.toString();
      output += text;
      if (output.length > 60000) output = output.slice(-30000);
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) logger.info('[NeoForge]', trimmed.slice(0, 400));
      }
    });
    child.stderr.on('data', (d) => {
      const text = d.toString();
      output += text;
      if (output.length > 60000) output = output.slice(-30000);
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) logger.warn('[NeoForge]', trimmed.slice(0, 400));
      }
    });
    child.on('error', (err) => {
      finish(reject, err);
    });
    child.on('close', (code) => {
      if (code === 0) finish(resolve, output);
      else finish(reject, new Error(`Установщик NeoForge завершился с кодом ${code}. ${output.slice(-1500)}`));
    });
  });
}

async function ensureNeoForge({ javaExe, onProgress, force = false } = {}) {
  ensureDirs([paths.minecraft, paths.versions, paths.libraries]);
  const marker = readMarker();
  const existing = installedNeoForgeId();
  if (!force && existing && marker && marker.installedAt && fs.existsSync(path.join(paths.minecraft, 'libraries'))) {
    if (onProgress) onProgress({ phase: 'neoforge-ready', version: existing });
    return existing;
  }

  const version = await getLatestVersion();
  if (onProgress) onProgress({ phase: 'neoforge-metadata', version });
  const installerName = `neoforge-${version}-installer.jar`;
  const installerPath = path.join(paths.cache, 'downloads', installerName);
  const installerUrl = `${MAVEN_BASE}/${version}/${installerName}`;
  await download(installerUrl, installerPath, { force: true });

  await runInstaller(javaExe, installerPath, paths.minecraft, { onProgress });
  const installed = installedNeoForgeId();
  if (!installed) throw new Error('Установщик NeoForge завершился, но версия не найдена в versions/');
  const json = loadVersion(installed);
  if (!json) throw new Error(`Нет version json для ${installed}`);
  writeMarker({ version, installedAt: new Date().toISOString(), id: installed });
  logger.info('NeoForge установлен:', installed);
  if (onProgress) onProgress({ phase: 'neoforge-done', version: installed });
  return installed;
}

function getInstalledVersionId() {
  return installedNeoForgeId();
}

async function verifyNeoForge() {
  const id = installedNeoForgeId();
  if (!id) return { ok: false, missing: ['NeoForge не установлен'] };
  const json = loadVersion(id);
  if (!json) return { ok: false, missing: [`${id} json`] };
  const missing = [];
  for (const lib of json.libraries || []) {
    if (lib.downloads && lib.downloads.artifact && lib.downloads.artifact.path) {
      if (!fs.existsSync(path.join(paths.libraries, lib.downloads.artifact.path))) missing.push(lib.downloads.artifact.path);
    }
  }
  if (!fs.existsSync(path.join(versionDir(id), `${id}.json`))) missing.push(`${id}.json`);
  return { ok: missing.length === 0, missing };
}

module.exports = {
  MC_VERSION,
  getLatestVersion,
  ensureNeoForge,
  getInstalledVersionId,
  verifyNeoForge,
  readMarker,
  MAVEN_METADATA
};
