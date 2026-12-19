const path = require('path');
const fs = require('fs');
const os = require('os');
const { app } = require('electron');

const DATA_DIR = path.join(app.getPath('appData'), 'VSG-CreateWelt');

const paths = {
  data: DATA_DIR,
  launcherJson: path.join(DATA_DIR, 'launcher.json'),
  accountsJson: path.join(DATA_DIR, 'accounts.json'),
  instances: path.join(DATA_DIR, 'instances'),
  instance: path.join(DATA_DIR, 'instances', 'CreateWelt'),
  runtime: path.join(DATA_DIR, 'runtime'),
  jre: path.join(DATA_DIR, 'runtime', 'jre21'),
  cache: path.join(DATA_DIR, 'cache'),
  assets: path.join(DATA_DIR, 'cache', 'assets'),
  minecraft: path.join(DATA_DIR, 'cache', 'minecraft'),
  libraries: path.join(DATA_DIR, 'cache', 'minecraft', 'libraries'),
  versions: path.join(DATA_DIR, 'cache', 'minecraft', 'versions'),
  natives: path.join(DATA_DIR, 'cache', 'natives'),
  anticheat: path.join(DATA_DIR, 'anticheat'),
  anticheatExe: path.join(DATA_DIR, 'anticheat', 'VSG-Anticheat.exe'),
  anticheatSig: path.join(DATA_DIR, 'anticheat', 'VSG-Anticheat.exe.sig'),
  anticheatManifest: path.join(DATA_DIR, 'anticheat', 'anticheat.json'),
  blocklist: path.join(DATA_DIR, 'anticheat', 'blocklist.json'),
  blocklistSig: path.join(DATA_DIR, 'anticheat', 'blocklist.json.sig'),
  whitelist: path.join(DATA_DIR, 'anticheat', 'whitelist.json'),
  whitelistSig: path.join(DATA_DIR, 'anticheat', 'whitelist.json.sig'),
  quarantine: path.join(DATA_DIR, 'anticheat', 'quarantine'),
  lastRunLog: path.join(DATA_DIR, 'anticheat', 'last_run.log'),
  logs: path.join(DATA_DIR, 'logs'),
  launcherLog: path.join(DATA_DIR, 'logs', 'launcher.log'),
  errorLog: path.join(DATA_DIR, 'logs', 'error.log'),
  apiCache: path.join(DATA_DIR, 'cache', 'api'),
  skins: path.join(DATA_DIR, 'skins'),
  cosmetics: path.join(DATA_DIR, 'cosmetics')
};

function resourcesDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'resources');
  return path.join(__dirname, '..', '..', 'resources');
}

function gameDir() {
  return path.join(paths.instance, 'game');
}

function instanceModsDir(instanceName = 'CreateWelt') {
  return path.join(paths.instances, instanceName, 'game', 'mods');
}

function ensureDirs(list) {
  for (const dir of list) fs.mkdirSync(dir, { recursive: true });
}

function ensureAllDirs() {
  ensureDirs([
    paths.data,
    paths.instances,
    paths.instance,
    gameDir(),
    paths.runtime,
    paths.cache,
    paths.assets,
    paths.minecraft,
    paths.libraries,
    paths.versions,
    paths.natives,
    paths.anticheat,
    paths.quarantine,
    paths.logs,
    paths.apiCache,
    paths.skins,
    paths.cosmetics,
    path.join(gameDir(), 'mods'),
    path.join(gameDir(), 'config'),
    path.join(gameDir(), 'defaultconfigs')
  ]);
}

function totalRamMb() {
  return Math.round(os.totalmem() / (1024 * 1024));
}

module.exports = {
  paths,
  resourcesDir,
  gameDir,
  instanceModsDir,
  ensureDirs,
  ensureAllDirs,
  totalRamMb
};
