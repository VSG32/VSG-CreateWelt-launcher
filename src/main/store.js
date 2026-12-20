const fs = require('fs');
const path = require('path');
const { paths } = require('./paths');
const { DEFAULT_SETTINGS, deepMerge } = require('./defaults');
const logger = require('./logger');

let cached = null;

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    logger.error(`Не удалось прочитать ${file}:`, err);
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function launcherSettings(raw) {
  // Always use the public Minecraft hostname, including after importing older settings.
  return { ...deepMerge(DEFAULT_SETTINGS, raw), server: { ...DEFAULT_SETTINGS.server } };
}

function getSettings() {
  if (cached) return cached;
  const raw = readJson(paths.launcherJson, {});
  cached = launcherSettings(raw);
  return cached;
}

function saveSettings(settings) {
  cached = launcherSettings(settings);
  writeJsonAtomic(paths.launcherJson, cached);
  return cached;
}

function patchSettings(patch) {
  const current = getSettings();
  const next = deepMerge(current, patch);
  return saveSettings(next);
}

function replaceSettings(settings) {
  cached = launcherSettings(settings);
  writeJsonAtomic(paths.launcherJson, cached);
  return cached;
}

function readRawSettings() {
  return readJson(paths.launcherJson, null);
}

module.exports = {
  readJson,
  writeJsonAtomic,
  getSettings,
  saveSettings,
  patchSettings,
  replaceSettings,
  readRawSettings
};
