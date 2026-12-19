const path = require('path');

const DEFAULT_SETTINGS = {
  version: 1,
  installed: false,
  instance: 'CreateWelt',
  server: {
    host: 'createwelt.play.ski',
    port: 25565
  },
  memory: {
    ramMb: 4096,
    auto: false
  },
  java: {
    customPath: '',
    jvmArgs: ''
  },
  game: {
    closeOnLaunch: false,
    reopenAfterExit: true,
    windowWidth: 1280,
    windowHeight: 800,
    autoConnect: true
  },
  ui: {
    backgroundMode: 'random',
    background: '',
    splashSeen: false,
    reduceMotion: false,
    sounds: true
  },
  boost: {
    preset: 'off',
    fpsJvm: false,
    renderDistance: 12,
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
    mipmap0: false,
    askApplied: false
  },
  mods: {
    curseforgeApiKey: '',
    autoDependencies: true
  },
  skins: {
    endpoint: 'https://createwelt.play.ski/skins/',
    model: 'classic'
  },
  cosmetics: {
    enabled: true,
    endpoint: ''
  },
  shaders: {
    enabled: false,
    selectedPack: ''
  },
  anticheat: {
    required: true,
    enabled: true,
    sha256: '',
    signature: '',
    version: '',
    blocklistUrl: 'https://github.com/VSG32/VSG-CreateWelt-anticheat/releases/latest/download/blocklist.json',
    updateUrl: 'https://github.com/VSG32/VSG-CreateWelt-anticheat/releases/latest/download/anticheat.json',
    latestUrl: 'https://github.com/VSG32/VSG-CreateWelt-anticheat/releases/latest/download/anticheat-latest.json'
  },
  update: {
    checkAtStart: false,
    url: 'https://github.com/VSG32/VSG-CreateWelt-launcher/releases/latest/download/latest.json'
  },
  updates: {
    github_repo: 'VSG32/VSG-CreateWelt-launcher',
    anticheat_repo: 'VSG32/VSG-CreateWelt-anticheat',
    modpack_repo: 'VSG32/VSG-CreateWelt-modpack',
    channel: 'stable',
    auto_check: true,
    check_interval_minutes: 60,
    public_key_ed25519: 'tjR281+PwVfiOZX57oR5TABggiQC5fh0tVW7kpIhO+Y=',
    lastSeenVersion: ''
  },
  paths: {
    gameDir: '',
    javaOverride: ''
  }
};

function deepMerge(base, override) {
  if (Array.isArray(base)) return Array.isArray(override) ? override : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (override && typeof override === 'object') {
      for (const key of Object.keys(override)) {
        out[key] = key in base ? deepMerge(base[key], override[key]) : override[key];
      }
    }
    return out;
  }
  return override === undefined ? base : override;
}

function requiredSecurityValid(settings) {
  const problems = [];
  if (!settings || typeof settings !== 'object') problems.push('launcher.json отсутствует или повреждён');
  if (!settings?.anticheat) problems.push('отсутствует секция anticheat');
  else {
    if (settings.anticheat.required !== true) problems.push('anticheat.required отключён');
    if (settings.anticheat.enabled !== true) problems.push('anticheat.enabled отключён');
  }
  return problems;
}

function defaultGameDir(dataDir, instanceName) {
  return path.join(dataDir, 'instances', instanceName || 'CreateWelt', 'game');
}

module.exports = { DEFAULT_SETTINGS, deepMerge, requiredSecurityValid, defaultGameDir };
