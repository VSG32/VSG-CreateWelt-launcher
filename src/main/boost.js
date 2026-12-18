const fs = require('fs');
const path = require('path');
const { resolveGameDir, gameDirForInstance } = require('./modpack');
const { getSettings } = require('./store');
const logger = require('./logger');

const PRESETS = {
  maxfps: {
    label: 'Максимум FPS',
    description: 'Минимальная графика, максимум производительности',
    values: {
      fpsJvm: true,
      renderDistance: 6,
      limitRenderDistance: true,
      particles: true,
      noClouds: true,
      fastGraphics: true,
      noAnimations: true,
      noVsync: true,
      highPriority: true,
      cleanCache: true,
      disableAo: true,
      entityDistance: 0.5,
      limitSimulationDistance: true,
      simulationDistance: 8,
      unlimitedFps: true,
      mipmap0: true
    }
  },
  balanced: {
    label: 'Баланс',
    description: 'Комфортная картинка без лишней нагрузки',
    values: {
      fpsJvm: true,
      renderDistance: 10,
      limitRenderDistance: true,
      particles: true,
      noClouds: true,
      fastGraphics: true,
      noAnimations: false,
      noVsync: false,
      highPriority: false,
      cleanCache: false,
      disableAo: true,
      entityDistance: 0.75,
      limitSimulationDistance: true,
      simulationDistance: 10,
      unlimitedFps: true,
      mipmap0: false
    }
  },
  quality: {
    label: 'Качество',
    description: 'Красивая графика, оптимизации JVM',
    values: {
      fpsJvm: true,
      renderDistance: 16,
      limitRenderDistance: true,
      particles: false,
      noClouds: false,
      fastGraphics: false,
      noAnimations: false,
      noVsync: false,
      highPriority: false,
      cleanCache: false,
      disableAo: false,
      entityDistance: 1.0,
      limitSimulationDistance: false,
      simulationDistance: 12,
      unlimitedFps: false,
      mipmap0: false
    }
  },
  off: {
    label: 'Выключено',
    description: 'Не изменять настройки игры',
    values: {
      fpsJvm: false,
      limitRenderDistance: false,
      particles: false,
      noClouds: false,
      fastGraphics: false,
      noAnimations: false,
      noVsync: false,
      highPriority: false,
      cleanCache: false,
      disableAo: false,
      entityDistance: 1.0,
      limitSimulationDistance: false,
      simulationDistance: 12,
      unlimitedFps: false,
      mipmap0: false
    }
  }
};

function presetValues(name) {
  const preset = PRESETS[name];
  if (!preset) throw new Error('Неизвестный пресет буста.');
  return { ...preset.values, preset: name };
}

function applyPreset(name) {
  const { patchSettings } = require('./store');
  const values = presetValues(name);
  return patchSettings({ boost: { ...values, askApplied: true } });
}

function optionsPath(instanceName) {
  return path.join(resolveGameDir(instanceName), 'options.txt');
}

function readOptions(file) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  const raw = fs.readFileSync(file, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) map.set(line.slice(0, idx), line);
  }
  return map;
}

function setOption(map, key, value) {
  map.set(key, `${key}:${value}`);
}

function applyBoostOptions(settings, instanceName) {
  const gd = resolveGameDir(instanceName);
  fs.mkdirSync(gd, { recursive: true });
  const file = optionsPath(instanceName);
  const map = readOptions(file);
  const preset = settings.boost && PRESETS[settings.boost.preset];
  const boost =
    preset && settings.boost.preset !== 'custom'
      ? { ...settings.boost, ...preset.values, preset: settings.boost.preset }
      : settings.boost || {};

  if (boost.limitRenderDistance) {
    const rd = Math.max(4, Math.min(16, Number(boost.renderDistance) || 8));
    setOption(map, 'renderDistance', rd);
  }
  if (boost.particles) setOption(map, 'particles', 2);
  if (boost.noClouds) setOption(map, 'renderClouds', '"false"');
  if (boost.fastGraphics) setOption(map, 'graphicsMode', 0);
  if (boost.noAnimations) {
    setOption(map, 'entityShadows', 'false');
    setOption(map, 'biomeBlendRadius', 0);
  }
  if (boost.noVsync) setOption(map, 'enableVsync', 'false');
  if (boost.disableAo) setOption(map, 'ao', 'false');
  if (boost.entityDistance) {
    setOption(map, 'entityDistanceScaling', Math.max(0.25, Math.min(1.0, Number(boost.entityDistance) || 1.0)).toFixed(2));
  }
  if (boost.limitSimulationDistance) {
    setOption(map, 'simulationDistance', Math.max(4, Math.min(32, Number(boost.simulationDistance) || 8)));
  }
  if (boost.unlimitedFps) setOption(map, 'maxFps', 260);
  if (boost.mipmap0) setOption(map, 'mipmapLevels', 0);
  setOption(map, 'glDebugVerbosity', 0);
  const guiScale = map.get('guiScale');
  if ((!guiScale || /:0$/.test(guiScale)) && boost.preset && boost.preset !== 'off') {
    setOption(map, 'guiScale', 2);
  }
  setOption(map, 'lastServer', `${settings.server.host}:${settings.server.port}`);
  if (!map.has('lang')) setOption(map, 'lang', 'ru_ru');
  if (!map.has('version')) setOption(map, 'version', 3955);

  const content = [...map.values()].join('\n') + '\n';
  fs.writeFileSync(file, content, 'utf8');
  logger.info('Применены настройки буста в options.txt');
  return { file, applied: true };
}

function cleanGameCache(instanceName) {
  const gd = resolveGameDir(instanceName);
  if (instanceName === 'CreateWelt' && gd !== gameDirForInstance(instanceName)) {
    // Custom game dir: still only remove known disposable folders.
  }
  const targets = ['cache', 'logs', 'crash-reports', 'tmp'];
  const removed = [];
  for (const t of targets) {
    const p = path.join(gd, t);
    if (fs.existsSync(p)) {
      fs.rmSync(p, { recursive: true, force: true });
      removed.push(t);
    }
  }
  logger.info('Очищены временные папки игры:', removed.join(', ') || '(нет)');
  return { removed };
}

function applyBeforeLaunch(settings) {
  const instanceName = settings.instance || 'CreateWelt';
  const result = { options: null, cleaned: null };
  if (settings.boost.cleanCache) result.cleaned = cleanGameCache(instanceName);
  result.options = applyBoostOptions(settings, instanceName);
  return result;
}

module.exports = {
  PRESETS,
  presetValues,
  applyPreset,
  applyBoostOptions,
  cleanGameCache,
  applyBeforeLaunch,
  optionsPath
};
