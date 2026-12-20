const fs = require('fs');
const path = require('path');
const { ipcMain, app, dialog, shell, BrowserWindow, clipboard } = require('electron');
const { paths, ensureAllDirs, totalRamMb } = require('./paths');
const { upgradeCosmetics } = require('./cosmeticUpgrade');
const { getSettings, patchSettings, readRawSettings, writeJsonAtomic } = require('./store');
const { requiredSecurityValid } = require('./defaults');
const auth = require('./auth');
const anticheat = require('./anticheat');
const modsapi = require('./modsapi');
const boost = require('./boost');
const serverping = require('./serverping');
const modpack = require('./modpack');
const installer = require('./installer');
const launcher = require('./launcher');
const updater = require('./updater');
const skins = require('./skins');
const cosmetics = require('./cosmetics');
const shaders = require('./shaders');
const logger = require('./logger');

let playing = false;
let installingUpdate = false;
let mainWindowRef = null;
let gameRunning = false;
let looksTimer;
let quitRequested = false;

function send(channel, payload) {
  const win = mainWindowRef;
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function statePayload() {
  const settings = getSettings();
  const accounts = auth.listAccounts();
  return {
    settings,
    accounts,
    appVersion: app.getVersion(),
    dataDir: paths.data,
    gameDir: modpack.resolveGameDir(settings.instance || 'CreateWelt'),
    totalRamMb: totalRamMb(),
    platform: process.platform,
    firstRun: !settings.installed,
    gameRunning
  };
}

function registerIpc() {
  ipcMain.handle('app:state', () => statePayload());

  ipcMain.handle('window:minimize', () => {
    BrowserWindow.getFocusedWindow()?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle('window:close', () => {
    BrowserWindow.getFocusedWindow()?.close();
  });

  ipcMain.handle('settings:save', (_e, patch) => {
    const before = getSettings();
    if (patch.server) serverping.resetCache();
    if (patch.mods && Object.prototype.hasOwnProperty.call(patch.mods, 'curseforgeApiKey')) {
      modsapi.clearCache();
    }
    const saved = patchSettings(patch);
    if (patch.server && (before.server.host !== saved.server.host || before.server.port !== saved.server.port)) {
      serverping.resetCache();
    }
    if (patch.paths && patch.paths.gameDir) {
      modpack.ensureBaseFiles(saved.instance || 'CreateWelt');
    }
    return saved;
  });

  ipcMain.handle('clipboard:write', (_e, text) => {
    clipboard.writeText(String(text == null ? '' : text));
    return true;
  });

  ipcMain.handle('auth:list', () => auth.listAccounts());
  ipcMain.handle('auth:register', async (_e, { nick, password }) => auth.register(nick, password));
  ipcMain.handle('auth:login', async (_e, { nick, password }) => auth.login(nick, password));
  ipcMain.handle('auth:changePassword', async (_e, { nick, currentPassword, nextPassword }) =>
    auth.changePassword(nick, currentPassword, nextPassword)
  );
  ipcMain.handle('auth:switch', (_e, nick) => auth.switchAccount(nick));
  ipcMain.handle('auth:logout', () => auth.logout());
  ipcMain.handle('auth:remove', (_e, nick) => auth.removeAccount(nick));

  ipcMain.handle('install:start', async (_e, { force } = {}) => {
    try {
      const result = await installer.runInstall({
        force: Boolean(force),
        onProgress: (p) => send('install:progress', p)
      });
      return { ok: true, ...result };
    } catch (err) {
      logger.error('Установка провалена:', err);
      send('install:progress', { phase: 'error', title: 'Ошибка установки', detail: err.message, percent: 100, error: true });
      throw err;
    }
  });

  ipcMain.handle('install:verify', async () => {
    const result = await installer.verifyAll();
    return result;
  });

  ipcMain.handle('install:reinstallModpack', async () => {
    const res = await installer.reinstallModpack();
    return res;
  });

  ipcMain.handle('server:status', async (_e, { force } = {}) => serverping.ping({ force: Boolean(force) }));

  ipcMain.handle('mods:search', async (_e, params) => {
    try {
      return await modsapi.searchMods(params || {});
    } catch (err) {
      return { error: err.code || 'ERROR', message: err.message };
    }
  });
  ipcMain.handle('mods:install', async (_e, params) => {
    try {
      const progress = (payload) => send('mods:progress', { action: 'install', ...payload });
      const res = await modsapi.installMod(params, { onProgress: progress });
      await anticheat.scanMods().catch((err) => logger.warn('Пост-скан модов не удался:', err.message));
      send('mods:progress', { action: 'install', phase: 'done', title: 'Готово', percent: 100 });
      return { ok: true, ...res };
    } catch (err) {
      logger.error('Установка мода провалена:', err);
      send('mods:progress', { action: 'install', phase: 'error', title: 'Ошибка установки', detail: err.message });
      return {
        ok: false,
        error: err.code || 'ERROR',
        message: err.message,
        url: err.url,
        conflicts: err.conflicts || [],
        issues: err.issues || []
      };
    }
  });
  ipcMain.handle('mods:details', async (_e, params) => {
    try {
      return { ok: true, ...(await modsapi.getProjectDetails(params || {})) };
    } catch (err) {
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    }
  });
  ipcMain.handle('mods:validateKey', async (_e, key) => modsapi.validateCurseforgeKey(key));
  ipcMain.handle('mods:update', async (_e, params) => {
    try {
      const progress = (payload) => send('mods:progress', { action: 'update', ...payload });
      const res = await modsapi.updateMod(params || {}, { onProgress: progress });
      send('mods:progress', { action: 'update', phase: 'done', title: 'Готово', percent: 100 });
      return { ok: true, ...res };
    } catch (err) {
      send('mods:progress', { action: 'update', phase: 'error', title: 'Ошибка обновления', detail: err.message });
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    }
  });
  ipcMain.handle('mods:updateAll', async () => {
    try {
      const progress = (payload) => send('mods:progress', { action: 'updateAll', ...payload });
      return { ok: true, ...(await modsapi.updateAll({ onProgress: progress })) };
    } catch (err) {
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    }
  });
  ipcMain.handle('mods:remove', (_e, filename) => modsapi.removeMod(filename));
  ipcMain.handle('mods:disable', (_e, filename) => modsapi.disableMod(filename));
  ipcMain.handle('mods:enable', (_e, filename) => modsapi.enableMod(filename));
  ipcMain.handle('mods:preflight', (_e, instanceName) => modsapi.scanInstalledCompatibility(instanceName));
  ipcMain.handle('mods:list', (_e, instanceName) => modpack.listInstalledMods(instanceName));
  ipcMain.handle('mods:updates', () => modsapi.checkUpdates());
  ipcMain.handle('mods:recommended', () => modsapi.recommendedMods());

  ipcMain.handle('instances:list', () => modpack.listInstances());
  ipcMain.handle('instances:create', (_e, { name, cloneFrom }) => modpack.createInstance(name, cloneFrom));
  ipcMain.handle('instances:delete', (_e, name) => modpack.deleteInstance(name));
  ipcMain.handle('instances:switch', (_e, name) => {
    if (!modpack.isValidInstanceName(name)) throw new Error('Некорректное название сборки.');
    const saved = patchSettings({ instance: name });
    return saved;
  });

  ipcMain.handle('boost:presets', () => boost.PRESETS);
  ipcMain.handle('boost:applyPreset', (_e, name) => boost.applyPreset(name));
  ipcMain.handle('boost:apply', () => {
    const settings = getSettings();
    return boost.applyBoostOptions(settings, settings.instance || 'CreateWelt');
  });
  ipcMain.handle('boost:installMods', async () => {
    try {
      const res = await modsapi.installBoostPack({
        onProgress: (payload) => send('mods:progress', { action: 'boost', ...payload })
      });
      return { ok: true, ...res };
    } catch (err) {
      logger.error('Boost pack install failed:', err);
      return { ok: false, message: err.message };
    }
  });

  ipcMain.handle('ac:status', () => anticheat.status());
  ipcMain.handle('ac:restore', async () => {
    try {
      const res = await anticheat.restore();
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    }
  });
  ipcMain.handle('ac:whitelist', (_e, entry) => anticheat.addWhitelistEntry(entry || {}));
  ipcMain.handle('ac:quarantine', () => anticheat.listQuarantine());
  ipcMain.handle('ac:updateBlocklist', async (_e, url) => {
    try {
      const res = await anticheat.updateBlocklist(url);
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    }
  });

  ipcMain.handle('skins:state', () => skins.state());
  ipcMain.handle('skins:save', (_e, payload) => skins.save(payload || {}));
  ipcMain.handle('skins:reset', () => skins.reset());
  ipcMain.handle('skins:upload', () => skins.upload(auth.getActiveAccount()?.nick || ''));
  ipcMain.handle('skins:reapply', () => skins.reapply());

  ipcMain.handle('cosmetics:code', (_e, payload) => cosmetics.setPublishCode(payload));
  ipcMain.handle('cosmetics:state', () => cosmetics.state());
  ipcMain.handle('cosmetics:save', (_e, payload) => cosmetics.save(payload || {}));
  ipcMain.handle('cosmetics:setEnabled', (_e, enabled) => cosmetics.setEnabled(enabled));
  ipcMain.handle('cosmetics:refresh', () => cosmetics.refresh());

  ipcMain.handle('shaders:state', () => shaders.status());
  ipcMain.handle('shaders:setEnabled', (_e, enabled) => shaders.setEnabled(enabled));
  ipcMain.handle('shaders:selectPack', (_e, name) => shaders.selectPack(name));
  ipcMain.handle('shaders:refresh', () => shaders.refresh());

  ipcMain.handle('dialog:gameDir', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('dialog:java', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'java.exe', extensions: ['exe'] }]
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('shell:openPath', async (_e, which) => {
    const settings = getSettings();
    const map = {
      game: modpack.resolveGameDir(settings.instance || 'CreateWelt'),
      data: paths.data,
      logs: paths.logs,
      errorLog: paths.errorLog,
      anticheat: paths.anticheat,
      mods: path.join(modpack.resolveGameDir(settings.instance || 'CreateWelt'), 'mods'),
      shaderpacks: path.join(modpack.resolveGameDir(settings.instance || 'CreateWelt'), 'shaderpacks'),
      skins: paths.skins,
      cosmetics: paths.cosmetics
    };
    const target = map[which] || paths.data;
    fs.mkdirSync(target, { recursive: true });
    return shell.openPath(target);
  });

  ipcMain.handle('shell:openUrl', async (_e, url) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('ms-settings:'))) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });

  ipcMain.handle('app:quit', () => {
    quitRequested = true;
    app.quit();
  });

  ipcMain.handle('update:check', async (_e, opts = {}) => {
    try {
      const result = await updater.checkForUpdates({ force: Boolean(opts?.force) });
      if (opts.force && !result.error && !result.ignored) send('update:available', result);
      return result;
    } catch (err) {
      logger.warn('Проверка обновлений не удалась:', err.message);
      return { enabled: true, error: err.message };
    }
  });

  ipcMain.handle('update:install', async () => {
    if (!app.isPackaged) {
      return { ok: false, error: 'DEV', message: 'Обновление доступно только в собранном приложении.' };
    }
    if (gameRunning || playing) {
      return { ok: false, error: 'GAME_RUNNING', message: 'Закройте игру перед обновлением лаунчера.' };
    }
    if (installingUpdate) return { ok: false, message: 'Обновление уже выполняется.' };
    installingUpdate = true;
    try {
      const manifest = await updater.checkForUpdates({ force: true });
      if (manifest?.error) throw new Error(manifest.message);
      if (manifest?.ignored) {
        return { ok: false, error: 'SIGNATURE', message: manifest.message || 'Подпись обновления недействительна.' };
      }
      if (!manifest?.updateAvailable) {
        return { ok: false, error: 'NO_UPDATE', message: 'Обновление не найдено.' };
      }
      send('update:progress', { phase: 'download', title: 'Скачивание обновления…', percent: 0 });
      const downloaded = await updater.downloadUpdate(manifest, {
        onProgress: (received, total) => {
          send('update:progress', {
            phase: 'download',
            title: 'Скачивание обновления…',
            received,
            total,
            percent: total ? Math.round((received / total) * 100) : 0
          });
        }
      });
      send('update:progress', { phase: 'launch', title: 'Запуск установщика…', percent: 100 });
      await updater.launchUpdater(downloaded);
      quitRequested = true;
      setTimeout(() => app.quit(), 800);
      return { ok: true, path: downloaded.path, sha256: downloaded.sha256 };
    } catch (err) {
      logger.error('Запуск обновления не удался:', err);
      return { ok: false, error: err.code || 'ERROR', message: err.message };
    } finally {
      if (!quitRequested) installingUpdate = false;
    }
  });

  ipcMain.handle('play:start', async (_e, opts = {}) => {
    if (installingUpdate) return { ok: false, message: 'Дождитесь обновления лаунчера.' };
    if (playing || gameRunning) return { ok: false, error: 'ALREADY_RUNNING', message: 'Игра уже запускается.' };
    playing = true;
    try {
      const settings = getSettings();
      const account = auth.getActiveAccount();
      if (!account) throw new Error('Сначала войдите в аккаунт.');
      if (!settings.installed) throw new Error('Сначала завершите установку.');

      if (settings.instance === 'CreateWelt') {
        const dir = modpack.resolveGameDir(settings.instance);
        if (await upgradeCosmetics(dir, modpack.bundledModpackDir(), modpack.readBundledModlist(), writeJsonAtomic)) {
          logger.info('Моды CreateWelt обновлены из комплекта лаунчера');
        }
      }
      await cosmetics.syncModConfig().catch(err => logger.warn('Синхронизация косметики:', err.message));
      if (!opts?.bypassModWarnings) {
        const modScan = modsapi.scanInstalledCompatibility();
        if (!modScan.ok) {
          const warnings = modScan.warnings || [];
          for (const warning of warnings) logger.warn('Проверка модов перед запуском:', warning.reason);
          const err = new Error(
            'Проверка модов перед запуском нашла проблемы:\n' + warnings.map((w) => w.reason).join('\n')
          );
          err.code = 'MOD_WARNINGS';
          err.warnings = warnings;
          throw err;
        }
      } else {
        logger.info('Запуск с обходом предупреждений модов (по выбору пользователя)');
      }

      send('play:progress', { phase: 'update', title: 'Проверка обновлений…' });
      const updateState = await updater.checkForUpdates({ force: true, attempts: 1, timeoutMs: 8000 }).catch((err) => {
        logger.warn('Проверка обновлений перед запуском не удалась:', err.message);
        return null;
      });
      if (updateState?.updateAvailable) send('update:available', updateState);
      if (updateState?.blockPlay) {
        const err = new Error(
          `Требуется обновление лаунчера до ${updateState.latest}. Играть нельзя, пока обновление не установлено.`
        );
        err.code = 'UPDATE_REQUIRED';
        throw err;
      }

      const rawSettings = readRawSettings();
      const rawBroken =
        !rawSettings ||
        !rawSettings.anticheat ||
        rawSettings.anticheat.required !== true ||
        rawSettings.anticheat.enabled !== true;
      if (rawBroken || requiredSecurityValid(settings).length) {
        const problems = rawBroken
          ? ['В launcher.json отсутствуют обязательные поля anticheat.required/anticheat.enabled']
          : requiredSecurityValid(settings);
        const err = new Error(
          'Проверка безопасности не пройдена: Defender/античит отключён в настройках. Запуск заблокирован.\n' +
            problems.join('\n')
        );
        err.code = 'SECURITY_SETTINGS';
        throw err;
      }
      send('play:progress', { phase: 'defender', title: 'Проверка античита (Defender)…' });
      await anticheat.defenderPreflight();
      send('play:progress', { phase: 'scan', title: 'Сканирование модов античитом…' });
      const report = await anticheat.scanMods({
        onProgress: () => send('play:progress', { phase: 'scan', title: 'Сканирование модов античитом…' })
      });
      send('play:progress', { phase: 'boost', title: 'Применение оптимизаций…' });
      boost.applyBeforeLaunch(settings);
      send('play:progress', { phase: 'launch', title: 'Запуск Minecraft…' });
      const started = await launcher.launchGame({
        onEvent: (channel, payload) => {
          send(channel, payload);
          if (channel === 'game-exit') {
            clearInterval(looksTimer);
            gameRunning = false;
            playing = false;
            send('play:state', { running: false, code: payload.code });
            const win = mainWindowRef;
            if (win && !win.isDestroyed() && getSettings().game.reopenAfterExit) {
              if (!win.isVisible()) win.show();
              win.focus();
            } else if (getSettings().game.closeOnLaunch && !getSettings().game.reopenAfterExit) {
              quitRequested = true;
              app.quit();
            }
          }
        }
      });
      gameRunning = true;
      clearInterval(looksTimer);
      looksTimer = setInterval(() => {
        if (gameRunning && getSettings().cosmetics?.endpoint) {
          cosmetics.syncModConfig().catch(err => logger.warn('Синхронизация образов:', err.message));
        }
      }, 45000);
      looksTimer.unref();
      playing = false;
      send('play:state', { running: true, pid: started.pid });
      const s = getSettings();
      if (s.game.closeOnLaunch && mainWindowRef && !mainWindowRef.isDestroyed()) mainWindowRef.hide();
      return {
        ok: true,
        started: true,
        ramMb: started.ramMb,
        report: {
          removed: report.removed || [],
          quarantined: report.quarantined || [],
          suspicious: report.suspicious || [],
          scanned: report.scanned || 0
        }
      };
    } catch (err) {
      playing = false;
      const code = err.code || 'ERROR';
      logger.error('Запуск заблокирован/не удался:', code, err);
      send('play:progress', { phase: 'error', title: 'Запуск остановлен', detail: err.message, error: true });
      return { ok: false, error: code, message: err.message, warnings: err.warnings || [] };
    }
  });
}

function setMainWindow(win) {
  mainWindowRef = win;
}

function isGameRunning() {
  return gameRunning;
}

function wasQuitRequested() {
  return quitRequested;
}

module.exports = { registerIpc, statePayload, setMainWindow, isGameRunning, wasQuitRequested, send };



