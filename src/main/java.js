const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const extract = require('extract-zip');
const { paths, ensureDirs } = require('./paths');
const { download } = require('./http');
const logger = require('./logger');
const { getSettings } = require('./store');

const JAVA_SOURCES = [
  {
    name: 'Temurin (Adoptium)',
    url: 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse'
  },
  {
    name: 'Amazon Corretto',
    url: 'https://corretto.aws/downloads/latest/amazon-corretto-21-x64-windows-jdk.zip'
  }
];

function findJavaExe(root) {
  const direct = path.join(root, 'bin', 'java.exe');
  if (fs.existsSync(direct)) return direct;
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const nested = findJavaExe(path.join(root, e.name));
    if (nested) return nested;
  }
  return null;
}

function javaMajorVersion(javaExe) {
  try {
    const res = spawnSync(javaExe, ['-version'], { encoding: 'utf8', windowsHide: true });
    const text = String(res.stdout || '') + String(res.stderr || '');
    const m = text.match(/version "(\d+)(?:\.(\d+))?/);
    if (!m) return 0;
    return Number(m[1]);
  } catch {
    return 0;
  }
}

function resolveJava() {
  const settings = getSettings();
  if (settings.java.customPath && fs.existsSync(settings.java.customPath)) {
    return settings.java.customPath;
  }
  const bundled = path.join(paths.jre, 'bin', 'java.exe');
  if (fs.existsSync(bundled)) return bundled;
  return null;
}

async function ensureJava({ onProgress, force = false } = {}) {
  const settings = getSettings();
  if (!force && settings.java.customPath && fs.existsSync(settings.java.customPath)) {
    const major = javaMajorVersion(settings.java.customPath);
    if (major === 21) return settings.java.customPath;
    logger.warn(`Указанная Java имеет версию ${major}, требуется 21`);
  }

  ensureDirs([paths.runtime]);
  const bundled = path.join(paths.jre, 'bin', 'java.exe');
  if (!force && fs.existsSync(bundled)) {
    const major = javaMajorVersion(bundled);
    if (major === 21) return bundled;
    logger.warn('Портативная Java повреждена или неверной версии, переустанавливаю');
    fs.rmSync(paths.jre, { recursive: true, force: true });
  }

  const downloads = path.join(paths.cache, 'downloads');
  ensureDirs([downloads, paths.runtime]);
  const zipPath = path.join(downloads, 'jdk21-win-x64.zip');

  let lastErr;
  for (const source of JAVA_SOURCES) {
    try {
      logger.info(`Скачивание Java 21: ${source.name}`);
      const options = {
        force: true,
        onProgress: (received, total) => {
          if (onProgress) onProgress({ phase: 'java-download', source: source.name, received, total });
        }
      };
      if (/Temurin/i.test(source.name)) {
        options.minAvgBps = 100 * 1024;
        options.speedCheckAfterMs = 20000;
      }
      await download(source.url, zipPath, options);
      const tmpDir = path.join(paths.runtime, '_tmp-jre');
      fs.rmSync(tmpDir, { recursive: true, force: true });
      fs.mkdirSync(tmpDir, { recursive: true });
      if (onProgress) onProgress({ phase: 'java-extract', source: source.name });
      await extract(zipPath, { dir: tmpDir });
      const javaExe = findJavaExe(tmpDir);
      if (!javaExe) throw new Error('В архиве Java не найден bin/java.exe');
      const rootDir = javaExe.slice(0, -path.join('bin', 'java.exe').length);
      fs.rmSync(paths.jre, { recursive: true, force: true });
      fs.renameSync(rootDir.replace(/[\\/]$/, ''), paths.jre);
      fs.rmSync(tmpDir, { recursive: true, force: true });
      const major = javaMajorVersion(bundled);
      if (major !== 21) throw new Error(`Установленная Java имеет версию ${major}, ожидалась 21`);
      logger.info('Java 21 установлена:', bundled);
      return bundled;
    } catch (err) {
      lastErr = err;
      logger.error(`Не удалось установить Java из ${source.name}:`, err);
    }
  }
  throw new Error(`Не удалось скачать Java 21. ${lastErr ? lastErr.message : ''}`);
}

module.exports = { ensureJava, resolveJava, javaMajorVersion, findJavaExe };

