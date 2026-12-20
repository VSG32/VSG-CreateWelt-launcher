const { contextBridge, ipcRenderer } = require('electron');

const EVENT_CHANNELS = new Set([
  'install:progress',
  'play:progress',
  'play:state',
  'game-log',
  'game-exit',
  'game-error',
  'mods:progress',
  'update:available',
  'update:progress'
]);

contextBridge.exposeInMainWorld('vsg', {
  getState: () => ipcRenderer.invoke('app:state'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),

  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    quit: () => ipcRenderer.invoke('app:quit')
  },

  auth: {
    list: () => ipcRenderer.invoke('auth:list'),
    register: (nick, password) => ipcRenderer.invoke('auth:register', { nick, password }),
    login: (nick, password) => ipcRenderer.invoke('auth:login', { nick, password }),
    changePassword: (nick, currentPassword, nextPassword) =>
      ipcRenderer.invoke('auth:changePassword', { nick, currentPassword, nextPassword }),
    switch: (nick) => ipcRenderer.invoke('auth:switch', nick),
    logout: () => ipcRenderer.invoke('auth:logout'),
    remove: (nick) => ipcRenderer.invoke('auth:remove', nick)
  },

  clipboard: {
    write: (text) => ipcRenderer.invoke('clipboard:write', text)
  },

  install: {
    start: (force) => ipcRenderer.invoke('install:start', { force }),
    verify: () => ipcRenderer.invoke('install:verify'),
    reinstallModpack: () => ipcRenderer.invoke('install:reinstallModpack')
  },

  play: (bypassModWarnings = false) =>
    ipcRenderer.invoke('play:start', { bypassModWarnings: Boolean(bypassModWarnings) }),

  mods: {
    search: (params) => ipcRenderer.invoke('mods:search', params),
    details: (params) => ipcRenderer.invoke('mods:details', params),
    install: (params) => ipcRenderer.invoke('mods:install', params),
    update: (params) => ipcRenderer.invoke('mods:update', params),
    updateAll: () => ipcRenderer.invoke('mods:updateAll'),
    validateKey: (key) => ipcRenderer.invoke('mods:validateKey', key),
    remove: (filename) => ipcRenderer.invoke('mods:remove', filename),
    disable: (filename) => ipcRenderer.invoke('mods:disable', filename),
    enable: (filename) => ipcRenderer.invoke('mods:enable', filename),
    preflight: (instance) => ipcRenderer.invoke('mods:preflight', instance),
    list: (instance) => ipcRenderer.invoke('mods:list', instance),
    updates: () => ipcRenderer.invoke('mods:updates'),
    recommended: () => ipcRenderer.invoke('mods:recommended')
  },

  instances: {
    list: () => ipcRenderer.invoke('instances:list'),
    create: (name, cloneFrom) => ipcRenderer.invoke('instances:create', { name, cloneFrom }),
    remove: (name) => ipcRenderer.invoke('instances:delete', name),
    switch: (name) => ipcRenderer.invoke('instances:switch', name)
  },

  boost: {
    presets: () => ipcRenderer.invoke('boost:presets'),
    applyPreset: (name) => ipcRenderer.invoke('boost:applyPreset', name),
    apply: () => ipcRenderer.invoke('boost:apply'),
    installMods: () => ipcRenderer.invoke('boost:installMods')
  },

  server: {
    status: (force) => ipcRenderer.invoke('server:status', { force })
  },

  anticheat: {
    status: () => ipcRenderer.invoke('ac:status'),
    restore: () => ipcRenderer.invoke('ac:restore'),
    whitelist: (entry) => ipcRenderer.invoke('ac:whitelist', entry),
    quarantine: () => ipcRenderer.invoke('ac:quarantine'),
    updateBlocklist: (url) => ipcRenderer.invoke('ac:updateBlocklist', url)
  },

  skins: {
    state: () => ipcRenderer.invoke('skins:state'),
    save: (payload) => ipcRenderer.invoke('skins:save', payload),
    reset: () => ipcRenderer.invoke('skins:reset'),
    upload: () => ipcRenderer.invoke('skins:upload'),
    reapply: () => ipcRenderer.invoke('skins:reapply')
  },

  cosmetics: {
    code: payload => ipcRenderer.invoke('cosmetics:code', payload),
    state: () => ipcRenderer.invoke('cosmetics:state'),
    save: (payload) => ipcRenderer.invoke('cosmetics:save', payload),
    setEnabled: (enabled) => ipcRenderer.invoke('cosmetics:setEnabled', enabled),
    refresh: () => ipcRenderer.invoke('cosmetics:refresh')
  },

  shaders: {
    state: () => ipcRenderer.invoke('shaders:state'),
    setEnabled: (enabled) => ipcRenderer.invoke('shaders:setEnabled', enabled),
    selectPack: (name) => ipcRenderer.invoke('shaders:selectPack', name),
    refresh: () => ipcRenderer.invoke('shaders:refresh')
  },

  dialog: {
    gameDir: () => ipcRenderer.invoke('dialog:gameDir'),
    java: () => ipcRenderer.invoke('dialog:java')
  },

  shell: {
    open: (which) => ipcRenderer.invoke('shell:openPath', which),
    openUrl: (url) => ipcRenderer.invoke('shell:openUrl', url)
  },

  update: {
    check: (opts) => ipcRenderer.invoke('update:check', opts || {}),
    install: () => ipcRenderer.invoke('update:install')
  },

  on: (channel, callback) => {
    if (!EVENT_CHANNELS.has(channel)) return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
});

