const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { paths } = require('./paths');
const { getSettings } = require('./store');
const { DEFAULT_SETTINGS } = require('./defaults');
const { getActiveAccount } = require('./auth');
const logger = require('./logger');
const { resolveJava } = require('./java');
const { loadVersion, versionJarPath, TARGET_VERSION } = require('./vanilla');
const { getInstalledVersionId } = require('./neoforge');
const { mergeVersions, collectArguments, classpathEntries, rulesAllow } = require('./mclib');
const { resolveGameDir } = require('./modpack');
const { tokenizeArgs } = require('./argsutil');


const BOOST_JVM_FLAGS = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:G1NewSizePercent=30',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=20',
  '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32',
  '-XX:+PerfDisableSharedMem',
  '-XX:MaxTenuringThreshold=1'
];

function autoRamMb() {
  const os = require('os');
  const total = Math.round(os.totalmem() / (1024 * 1024));
  return Math.max(2048, Math.min(12288, Math.floor(total * 0.6)));
}

function effectiveRam(settings) {
  if (settings.memory.auto) return autoRamMb();
  return Math.max(1024, Math.min(16384, Number(settings.memory.ramMb) || 4096));
}

function resolveNfVersion(requested) {
  if (requested) {
    if (fs.existsSync(path.join(paths.versions, requested, `${requested}.json`))) return requested;
  }
  return getInstalledVersionId();
}

function mergedNeoForgeVersion(versionId) {
  const root = loadVersion(versionId);
  if (!root) throw new Error(`Версия ${versionId} не установлена.`);
  const parentId = root.inheritsFrom || TARGET_VERSION;
  const parent = loadVersion(parentId);
  if (!parent) throw new Error(`Не найдена базовая версия ${parentId}.`);
  return { merged: mergeVersions(parent, root), parentId, root };
}

function computeLaunchPlan({ settings, account, versionId, javaExe, dirs }) {
  if (!account) throw new Error('Сначала выберите аккаунт.');
  const { merged, parentId } = mergedNeoForgeVersion(versionId);
  const librariesDir = dirs.libraries;
  const nativesDir = path.join(dirs.natives, parentId);
  const assetsDir = dirs.assets;
  const instDir = dirs.gameDir;
  const ram = effectiveRam(settings);

  const missing = [];
  const cp = [];
  const seenCp = new Set();
  const addClasspath = (full) => {
    const key = process.platform === 'win32' ? full.toLowerCase() : full;
    if (seenCp.has(key)) return;
    seenCp.add(key);
    cp.push(full);
  };
  for (const lib of merged.libraries || []) {
    if (!rulesAllow(lib.rules)) continue;
    const rel = require('./mclib').libraryPath(lib);
    if (!rel) continue;
    if (lib.natives && Object.keys(lib.natives).length && !lib.downloads?.artifact) continue;
    const full = path.join(librariesDir, rel);
    if (fs.existsSync(full)) addClasspath(full);
    else missing.push(rel);
  }
  const clientJar = versionJarPath(parentId);
  if (fs.existsSync(clientJar)) addClasspath(clientJar);
  else missing.push(`${parentId}.jar`);
  if (missing.length) {
    logger.warn('Отсутствуют библиотеки:', missing.slice(0, 20), missing.length > 20 ? `... всего ${missing.length}` : '');
  }
  if (cp.length === 0) throw new Error('Classpath пуст — библиотеки не установлены.');

  const placeholders = {
    auth_player_name: account.nick,
    version_name: versionId,
    game_directory: instDir,
    assets_root: assetsDir,
    assets_index_name: (merged.assetIndex && merged.assetIndex.id) || '17',
    auth_uuid: account.uuid,
    auth_access_token: account.accessToken || '0',
    clientid: '',
    auth_xuid: '',
    user_type: 'legacy',
    version_type: 'release',
    launcher_name: 'VSG-CreateWelt',
    launcher_version: require('../../package.json').version,
    natives_directory: nativesDir,
    library_directory: librariesDir,
    classpath_separator: path.delimiter,
    classpath: cp.join(path.delimiter),
    resolution_width: String(settings.game.windowWidth || 1280),
    resolution_height: String(settings.game.windowHeight || 720)
  };

  const boost = settings.boost || {};
  const jvm = [];
  jvm.push(`-Xms${Math.min(512, Math.max(256, Math.floor(ram / 4)))}M`);
  jvm.push(`-Xmx${ram}M`);
  jvm.push('-Dfile.encoding=UTF-8');
  jvm.push('-Djava.library.path=' + nativesDir);
  jvm.push(`-Dvsg.username=${account.nick}`);
  jvm.push(`-Dvsg.launcher=${require('../../package.json').version}`);
  jvm.push(`-Dvsg.boost=${(settings.boost && settings.boost.preset) || 'off'}`);
  if (boost.fpsJvm) jvm.push(...BOOST_JVM_FLAGS);
  const userJvm = tokenizeArgs(settings.java.jvmArgs || '').filter(arg => !/^-Dvsg\.(server|autoConnect)(=|$)/i.test(arg));
  const jvmPlaceholders = { ...placeholders, version_name: parentId };
  const argsFromVersion = collectArguments(merged, 'jvm', jvmPlaceholders);
  const jvmArgs = [...jvm, ...argsFromVersion, ...userJvm];

  jvmArgs.push('-Dvsg.server=' + DEFAULT_SETTINGS.server.host);
  const gameArgs = collectArguments(merged, 'game', placeholders);
  if (!gameArgs.includes('--width')) {
    gameArgs.push('--width', String(settings.game.windowWidth || 1280));
  }
  if (!gameArgs.includes('--height')) {
    gameArgs.push('--height', String(settings.game.windowHeight || 800));
  }
  if (settings.game.autoConnect) {
    const mods = path.join(instDir, 'mods');
    const hasMenu = fs.existsSync(mods) && fs.readdirSync(mods).some(f =>
      /^vsg-menu-\d+\.\d+\.\d+\.jar$/i.test(f) && f !== 'vsg-menu-1.0.0.jar');
    if (hasMenu) jvmArgs.push('-Dvsg.autoConnect=true');
    else gameArgs.push('--quickPlayMultiplayer', DEFAULT_SETTINGS.server.host);
  }

  return {
    javaExe,
    mainClass: merged.mainClass || 'net.minecraft.client.main.Main',
    jvmArgs,
    gameArgs,
    cwd: instDir,
    ramMb: ram,
    versionId,
    parentId,
    missing,
    classpathCount: cp.length
  };
}

function applyPriority(pid) {
  return new Promise((resolve) => {
    const script = `try { $p = Get-Process -Id ${Number(pid)} -ErrorAction Stop; $p.PriorityClass = 'High'; 'ok' } catch { 'err' }`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true }, (err, stdout) => {
      if (err || !String(stdout).includes('ok')) logger.warn('Не удалось поднять приоритет процесса Java:', err ? err.message : stdout);
      else logger.info('Приоритет процесса Java установлен: High');
      resolve();
    });
  });
}

async function launchGame({ onEvent } = {}) {
  const settings = getSettings();
  const account = getActiveAccount();
  if (!account) throw new Error('Сначала войдите в аккаунт.');
  const javaExe = resolveJava();
  if (!javaExe) throw new Error('Java 21 не найдена. Переустановите лаунчер или укажите путь к Java в настройках.');
  const versionId = resolveNfVersion(settings.neoforgeVersion);
  if (!versionId) throw new Error('NeoForge не установлен. Запустите установку.');
  const instanceName = settings.instance || 'CreateWelt';
  const dirs = {
    libraries: paths.libraries,
    natives: paths.natives,
    assets: paths.assets,
    gameDir: resolveGameDir(instanceName)
  };

  const plan = computeLaunchPlan({ settings, account, versionId, javaExe, dirs });
  const logFile = path.join(paths.logs, `game-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  fs.mkdirSync(paths.logs, { recursive: true });
  const args = [...plan.jvmArgs, plan.mainClass, ...plan.gameArgs];
  logger.info('Запуск Minecraft:', plan.javaExe, args.join(' ').replace(plan.gameArgs[plan.gameArgs.length - 1] || '', ''));
  fs.writeFileSync(
    path.join(paths.logs, 'last-launch.txt'),
    [plan.javaExe, ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))].join(' '),
    'utf8'
  );

  const out = fs.createWriteStream(logFile, { flags: 'a' });
  const child = spawn(plan.javaExe, args, {
    cwd: plan.cwd,
    windowsHide: false,
    env: { ...process.env, JAVA_TOOL_OPTIONS: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.pipe(out);
  child.stderr.pipe(out);
  child.stdout.on('data', (d) => {
    if (onEvent) onEvent('game-log', { stream: 'stdout', text: d.toString() });
  });
  child.stderr.on('data', (d) => {
    if (onEvent) onEvent('game-log', { stream: 'stderr', text: d.toString() });
  });
  child.on('error', (err) => {
    out.end();
    logger.error('Ошибка процесса Minecraft:', err);
    if (onEvent) onEvent('game-error', { message: err.message });
  });
  child.on('close', (code) => {
    out.end();
    logger.info('Minecraft завершился с кодом', code);
    if (onEvent) onEvent('game-exit', { code });
  });
  if (settings.boost.highPriority) await applyPriority(child.pid);
  return { pid: child.pid, logFile, ramMb: plan.ramMb };
}

module.exports = {
  BOOST_JVM_FLAGS,
  tokenizeArgs,
  autoRamMb,
  effectiveRam,
  computeLaunchPlan,
  launchGame,
  mergedNeoForgeVersion
};

