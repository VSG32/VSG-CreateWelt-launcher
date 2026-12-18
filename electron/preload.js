const { contextBridge, ipcRenderer } = require('electron');

const EVENT_CHANNELS = new Set([
  'install:progress',
  'play:progress',
  'play:state',
  'game-log',
  'game-exit',
  'game-error',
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
    switch: (nick) => ipcRenderer.invoke('auth:switch', nick),
    logout: () => ipcRenderer.invoke('auth:logout'),
    remove: (nick) => ipcRenderer.invoke('auth:remove', nick)
  },

  install: {
    start: (force) => ipcRenderer.invoke('install:start', { force }),
    verify: () => ipcRenderer.invoke('install:verify'),
    reinstallModpack: () => ipcRenderer.invoke('install:reinstallModpack')
  },

  play: () => ipcRenderer.invoke('play:start'),

  mods: {
    search: (params) => ipcRenderer.invoke('mods:search', params),
    install: (params) => ipcRenderer.invoke('mods:install', params),
    remove: (filename) => ipcRenderer.invoke('mods:remove', filename),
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

