const fs = require('fs');
const path = require('path');
const { resourcesDir } = require('./paths');
const { getSettings, patchSettings } = require('./store');
const { resolveGameDir } = require('./modpack');
const logger = require('./logger');

const SHADER_MODS = [
  { id: 'sable', label: 'Sable (Veil 4.6.0)', match: /^sable-neoforge-/i, required: true },
  { id: 'sodium', label: 'Sodium 0.8.14', match: /^sodium-neoforge-/i, required: true },
  { id: 'iris', label: 'Iris 1.8.14-beta.1', match: /^iris-neoforge-/i, required: true }
];

function modsDir() {
  return path.join(resolveGameDir(), 'mods');
}

function shaderpacksDir() {
  return path.join(resolveGameDir(), 'shaderpacks');
}

function bundledModsDir() {
  return path.join(resourcesDir(), 'modpack', 'mods');
}

function listFiles() {
  try {
    return fs.readdirSync(modsDir());
  } catch {
    return [];
  }
}

function findMod(id) {
  const entry = SHADER_MODS.find((item) => item.id === id);
  if (!entry) return null;
  const files = listFiles();
  const active = files.find((name) => entry.match.test(name) && !name.endsWith('.disabled'));
  const disabled = files.find((name) => entry.match.test(name) && name.endsWith('.disabled'));
  return { ...entry, file: active || disabled || '', enabled: Boolean(active) };
}

function listShaderpacks() {
  try {
    return fs
      .readdirSync(shaderpacksDir())
      .filter((name) => /\.(zip|jar)$/i.test(name))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function status() {
  const settings = getSettings();
  const mods = SHADER_MODS.map((item) => findMod(item.id));
  return {
    enabled: Boolean(settings.shaders?.enabled),
    installed: mods.every((item) => item.enabled),
    mods,
    shaderpacks: listShaderpacks(),
    selectedPack: settings.shaders?.selectedPack || '',
    folder: shaderpacksDir()
  };
}

function copyPinned(entry) {
  const sourceDir = bundledModsDir();
  let source = null;
  try {
    source = fs.readdirSync(sourceDir).find((name) => entry.match.test(name) && !name.endsWith('.disabled'));
  } catch {
    return false;
  }
  if (!source) return false;
  const targetDir = modsDir();
  fs.mkdirSync(targetDir, { recursive: true });
  const target = path.join(targetDir, source);
  const disabled = `${target}.disabled`;
  if (fs.existsSync(disabled)) fs.rmSync(disabled, { force: true });
  fs.copyFileSync(path.join(sourceDir, source), target);
  return true;
}

function disableMod(entry) {
  const active = findMod(entry.id);
  if (!active?.file || !active.enabled) return false;
  const source = path.join(modsDir(), active.file);
  const target = `${source}.disabled`;
  try {
    fs.renameSync(source, target);
    return true;
  } catch (err) {
    logger.warn('Не удалось отключить shader-мод:', err.message);
    return false;
  }
}

function setEnabled(enabled) {
  const next = Boolean(enabled);
  const results = [];
  for (const entry of SHADER_MODS) {
    if (next) results.push({ id: entry.id, ok: copyPinned(entry) || Boolean(findMod(entry.id)?.enabled) });
    else results.push({ id: entry.id, ok: disableMod(entry) || !findMod(entry.id)?.enabled });
  }
  patchSettings({ shaders: { enabled: next } });
  return { ...status(), results };
}

function writeIrisProperties(selectedPack) {
  const configDir = path.join(resolveGameDir(), 'config');
  const file = path.join(configDir, 'iris.properties');
  let lines = [];
  try {
    lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  } catch {
    lines = [];
  }
  const filtered = lines.filter((line) => line && !line.startsWith('shaderPack=') && !line.startsWith('shaderpack='));
  filtered.push(`shaderPack=${selectedPack}`);
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(file, `${filtered.join('\n')}\n`, 'utf8');
}

function selectPack(name) {
  const pack = typeof name === 'string' ? name : '';
  const valid = pack && listShaderpacks().includes(pack) ? pack : '';
  patchSettings({ shaders: { selectedPack: valid } });
  if (valid) writeIrisProperties(valid);
  return status();
}

function refresh() {
  return status();
}

module.exports = { status, setEnabled, selectPack, refresh, SHADER_MODS, shaderpacksDir };
