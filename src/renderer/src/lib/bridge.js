const noop = () => () => {};

function makeStub() {
  const settings = {
    installed: true,
    instance: 'CreateWelt',
    server: { host: 'createwelt.play.ski', port: 25565 },
    memory: { ramMb: 4096, auto: false },
    java: { customPath: '', jvmArgs: '' },
    game: { closeOnLaunch: false, reopenAfterExit: true, autoConnect: true, windowWidth: 1280, windowHeight: 800 },
    ui: { backgroundMode: 'random', splashSeen: true },
    boost: { preset: 'off', renderDistance: 12, limitRenderDistance: false },
    mods: { curseforgeApiKey: '', autoDependencies: true },
    anticheat: { required: true, enabled: true },
    update: { url: '', checkAtStart: false },
    updates: { lastSeenVersion: '' },
    paths: { gameDir: '' }
  };
  return {
    getState: async () => ({
      settings,
      accounts: { accounts: [], active: '' },
      appVersion: '1.4.0',
      dataDir: 'C:/VSG-CreateWelt',
      gameDir: 'C:/VSG-CreateWelt/instances/CreateWelt/game',
      totalRamMb: 16384,
      platform: 'win32',
      firstRun: false,
      gameRunning: false,
      demo: true
    }),
    saveSettings: async (patch) => ({ ...settings, ...patch }),
    window: { minimize() {}, maximize() {}, close() {}, quit() {} },
    auth: {
      list: async () => ({ accounts: [], active: '' }),
      register: async () => ({}),
      login: async () => ({}),
      changePassword: async () => ({}),
      switch: async () => ({}),
      logout: async () => ({}),
      remove: async () => ({})
    },
    clipboard: { write: async () => true },
    install: {
      start: async () => ({ ok: true }),
      verify: async () => ({ ok: true }),
      reinstallModpack: async () => ({})
    },
    play: async () => ({ ok: false, message: 'Доступно только в приложении' }),
    mods: {
      search: async () => ({ total: 0, results: [] }),
      details: async () => ({ ok: true, project: null, versions: [] }),
      install: async () => ({ ok: false, message: 'Доступно только в приложении' }),
      update: async () => ({ ok: false, message: 'Доступно только в приложении' }),
      updateAll: async () => ({ ok: false, message: 'Доступно только в приложении' }),
      validateKey: async () => ({ ok: false, message: 'Доступно только в приложении' }),
      remove: async () => ({}),
      disable: async () => ({}),
      enable: async () => ({}),
      preflight: async () => ({ ok: true, warnings: [] }),
      list: async () => ({ mods: [] }),
      updates: async () => ({ updates: [] }),
      recommended: async () => []
    },
    instances: {
      list: async () => [{ name: 'CreateWelt', mods: 0, active: true }],
      create: async () => ({}),
      remove: async () => ({}),
      switch: async () => ({})
    },
    boost: {
      presets: async () => ({}),
      applyPreset: async () => ({}),
      apply: async () => ({}),
      installMods: async () => ({ ok: true, installed: [], skipped: [], errors: [] })
    },
    server: { status: async () => ({ online: false, host: settings.server.host, port: 25565 }) },
    anticheat: {
      status: async () => ({ ok: true, installed: true, problems: [] }),
      restore: async () => ({ ok: true }),
      whitelist: async () => ({}),
      quarantine: async () => []
    },
    dialog: { gameDir: async () => null, java: async () => null },
    shell: { open: async () => '', openUrl: async () => false },
    update: {
      check: async () => ({ enabled: false }),
      install: async () => ({ ok: false, message: 'Обновление доступно только в приложении.' })
    },
    on: noop
  };
}

export const vsg = window.vsg || makeStub();
export const isElectron = Boolean(window.vsg);

