const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { paths, resourcesDir } = require('./paths');
const { getSettings, patchSettings } = require('./store');
const { sha256File, verifyDetached, randomNonce } = require('./crypto');
const { getJson, getText, download, fetchWithRetry } = require('./http');
const { requiredSecurityValid } = require('./defaults');
const logger = require('./logger');

const RESOURCE_FILES = ['VSG-Anticheat.exe', 'VSG-Anticheat.exe.sig', 'anticheat.json', 'blocklist.json', 'blocklist.json.sig', 'whitelist.json'];

class AnticheatError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function resourceAnticheatDir() {
  return path.join(resourcesDir(), 'anticheat');
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function ensureDirs() {
  fs.mkdirSync(paths.anticheat, { recursive: true });
  fs.mkdirSync(paths.quarantine, { recursive: true });
}

async function installFromResources({ force = false } = {}) {
  ensureDirs();
  const src = resourceAnticheatDir();
  const manifestSrc = path.join(src, 'anticheat.json');
  if (!fs.existsSync(manifestSrc)) {
    throw new AnticheatError('RESOURCE_MISSING', 'В комплекте лаунчера нет файлов античита (anticheat/anticheat.json).');
  }
  const manifest = readJson(manifestSrc);
  if (!manifest || !manifest.sha256 || !manifest.signature) {
    throw new AnticheatError('RESOURCE_INVALID', 'Некорректный anticheat.json в комплекте.');
  }
  const exeSrc = path.join(src, 'VSG-Anticheat.exe');
  if (!fs.existsSync(exeSrc)) {
    throw new AnticheatError('RESOURCE_MISSING', 'В комплекте нет VSG-Anticheat.exe.');
  }
  const exeBytes = fs.readFileSync(exeSrc);
  if (!verifyDetached(exeBytes, manifest.signature)) {
    throw new AnticheatError('SIGNATURE_INVALID', 'Подпись античита не совпадает с ключом лаунчера.');
  }
  const actual = await sha256File(exeSrc);
  if (actual !== manifest.sha256) {
    throw new AnticheatError('HASH_MISMATCH', 'SHA-256 античита не совпадает с манифестом.');
  }

  const settingsNow = getSettings();
  const needsRefresh = force || settingsNow.anticheat?.sha256 !== manifest.sha256 || !fs.existsSync(paths.anticheatExe);
  if (needsRefresh) {
    for (const f of RESOURCE_FILES) {
      const from = path.join(src, f);
      if (fs.existsSync(from)) fs.copyFileSync(from, path.join(paths.anticheat, f));
    }
  }
  patchSettings({
    anticheat: {
      required: true,
      enabled: true,
      sha256: manifest.sha256,
      signature: manifest.signature,
      version: manifest.version || '1.0.0'
    }
  });
  logger.info('Античит установлен из комплекта:', manifest.version, manifest.sha256.slice(0, 12));
  return { installed: true, version: manifest.version, sha256: manifest.sha256 };
}

async function installFromRemote({ onProgress } = {}) {
  ensureDirs();
  const settingsNow = getSettings();
  const derivedLatest = String(settingsNow.anticheat?.updateUrl || '').replace(
    /anticheat\.json(\?.*)?$/i,
    'anticheat-latest.json'
  );
  const latestUrl =
    settingsNow.anticheat?.latestUrl ||
    derivedLatest ||
    'https://github.com/VSG32/VSG-CreateWelt-anticheat/releases/latest/download/anticheat-latest.json';

  const latest = await getJson(latestUrl, { timeoutMs: 30000 });
  const assets = latest?.assets || {};
  const exeAsset = assets.exe;
  const sigAsset = assets.sig;
  const blocklistAsset = assets.blocklist;
  const blocklistSigAsset = assets.blocklist_sig;
  if (!exeAsset?.url || !exeAsset.sha256 || !sigAsset?.url || !blocklistAsset?.url || !blocklistSigAsset?.url) {
    throw new AnticheatError('REMOTE_INVALID', 'anticheat-latest.json не содержит нужных ассетов.');
  }

  if (onProgress) onProgress({ phase: 'anticheat-download', percent: 0 });
  const tmpExe = `${paths.anticheatExe}.download`;
  await download(exeAsset.url, tmpExe, {
    sha256: exeAsset.sha256,
    size: exeAsset.size,
    force: true,
    onProgress: (received, total) => {
      if (onProgress) {
        onProgress({
          phase: 'anticheat-download',
          percent: total ? Math.round((received / total) * 100) : 0,
          received,
          total
        });
      }
    }
  });
  const exeBytes = fs.readFileSync(tmpExe);
  const exeSig = (await getText(sigAsset.url, { timeoutMs: 20000 })).trim();
  if (!verifyDetached(exeBytes, exeSig)) {
    fs.rmSync(tmpExe, { force: true });
    throw new AnticheatError('REMOTE_SIGNATURE_INVALID', 'Подпись скачанного VSG-Anticheat.exe недействительна.');
  }

  const blockRes = await fetchWithRetry(blocklistAsset.url, { timeoutMs: 30000 });
  const blockBytes = Buffer.from(await blockRes.arrayBuffer());
  const blockSha256 = crypto.createHash('sha256').update(blockBytes).digest('hex');
  if (blocklistAsset.sha256 && blockSha256 !== blocklistAsset.sha256) {
    fs.rmSync(tmpExe, { force: true });
    throw new AnticheatError('REMOTE_HASH_INVALID', 'SHA-256 blocklist не совпал с anticheat-latest.json.');
  }
  const blockSig = (await getText(blocklistSigAsset.url, { timeoutMs: 20000 })).trim();
  if (!verifyDetached(blockBytes, blockSig)) {
    fs.rmSync(tmpExe, { force: true });
    throw new AnticheatError('REMOTE_SIGNATURE_INVALID', 'Подпись скачанного blocklist.json недействительна.');
  }

  fs.renameSync(tmpExe, paths.anticheatExe);
  fs.writeFileSync(paths.anticheatSig, exeSig, 'utf8');
  fs.writeFileSync(paths.blocklist, blockBytes);
  fs.writeFileSync(paths.blocklistSig, blockSig, 'utf8');

  const manifest = {
    name: 'VSG-Anticheat',
    version: latest.version || '1.0.0',
    sha256: exeAsset.sha256,
    signature: exeSig,
    url: exeAsset.url,
    signedAt: new Date().toISOString(),
    keyId: require('./keys').KEY_ID
  };
  fs.writeFileSync(paths.anticheatManifest, JSON.stringify(manifest, null, 2), 'utf8');
  patchSettings({
    anticheat: {
      required: true,
      enabled: true,
      sha256: manifest.sha256,
      signature: manifest.signature,
      version: manifest.version
    }
  });
  logger.info('Античит установлен с GitHub:', manifest.version, manifest.sha256.slice(0, 12));
  return { installed: true, version: manifest.version, sha256: manifest.sha256, source: 'remote' };
}

function readBlocklist() {
  const file = paths.blocklist;
  if (!fs.existsSync(file)) return null;
  const bytes = fs.readFileSync(file);
  const sigFile = paths.blocklistSig;
  let signatureOk = false;
  if (fs.existsSync(sigFile)) {
    signatureOk = verifyDetached(bytes, fs.readFileSync(sigFile, 'utf8').trim());
  }
  return { bytes, data: readJson(file, { entries: [] }), signatureOk, sha256: require('crypto').createHash('sha256').update(bytes).digest('hex') };
}

async function checkIntegrity() {
  const settings = getSettings();
  const problems = requiredSecurityValid(settings);
  const result = {
    ok: true,
    problems,
    exists: fs.existsSync(paths.anticheatExe),
    hashOk: false,
    signatureOk: false,
    version: settings.anticheat?.version || '',
    sha256: '',
    blocklistOk: false
  };
  if (!result.exists) {
    result.problems.push('VSG-Anticheat.exe отсутствует');
    result.ok = false;
    return result;
  }
  result.sha256 = await sha256File(paths.anticheatExe);
  result.hashOk = Boolean(settings.anticheat?.sha256) && result.sha256 === settings.anticheat.sha256;
  if (!result.hashOk) result.problems.push('SHA-256 античита не совпадает с launcher.json');

  const manifest = readJson(paths.anticheatManifest);
  if (manifest && manifest.signature) {
    const bytes = fs.readFileSync(paths.anticheatExe);
    result.signatureOk = verifyDetached(bytes, manifest.signature);
  }
  if (!result.signatureOk) result.problems.push('Подпись Ed25519 античита недействительна');

  const bl = readBlocklist();
  result.blocklistOk = Boolean(bl && bl.signatureOk);
  if (!result.blocklistOk) result.problems.push('Blocklist отсутствует или подпись недействительна');

  result.ok = result.exists && result.hashOk && result.signatureOk && result.blocklistOk && problems.length === 0;
  return result;
}

function runExe(args, timeoutMs) {
  return new Promise((resolve) => {
    const exe = paths.anticheatExe;
    const child = spawn(exe, args, { windowsHide: true, cwd: paths.anticheat });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    }, timeoutMs);
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + err.message, timedOut });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

function logHasNonce(nonce, sinceMs) {
  try {
    const stat = fs.statSync(paths.lastRunLog);
    if (stat.mtimeMs < sinceMs - 2000) return false;
    const text = fs.readFileSync(paths.lastRunLog, 'utf8');
    const lines = text.split(/\r?\n/).filter(Boolean).slice(-80);
    return lines.some((l) => l.startsWith('OK ') && l.includes(nonce));
  } catch {
    return false;
  }
}

async function selfTest() {
  ensureDirs();
  const nonce = randomNonce(16);
  const started = Date.now();
  const expected = await sha256File(paths.anticheatExe);
  const res = await runExe(
    ['--selftest', '--nonce', nonce, '--log', paths.lastRunLog, '--expected-sha256', expected],
    15000
  );
  const ok = res.code === 0 && !res.timedOut && logHasNonce(nonce, started);
  if (!ok) {
    logger.error('Anticheat self-test провален', { code: res.code, timedOut: res.timedOut, stdout: res.stdout.slice(-500), stderr: res.stderr.slice(-500) });
    throw new AnticheatError('SELFTEST_FAILED', 'Self-test античита не пройден (challenge-response).');
  }
  return { nonce, sha256: expected };
}

function loadWhitelist() {
  const files = [path.join(resourceAnticheatDir(), 'whitelist.json'), paths.whitelist];
  const merged = [];
  const seen = new Set();
  let signaturePresent = false;
  for (const file of files) {
    const data = readJson(file, { entries: [] });
    if (!data || !Array.isArray(data.entries)) continue;
    if (data.signature) signaturePresent = true;
    for (const entry of data.entries) {
      if (!entry || entry.confirmed !== true) continue;
      if (!entry.sha256 && !entry.filename && !entry.modid) continue;
      const key = `${entry.sha256 || ''}|${entry.filename || ''}|${entry.modid || ''}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(entry);
    }
  }
  return { entries: merged, signaturePresent };
}

async function scanMods({ onProgress } = {}) {
  ensureDirs();
  const settings = getSettings();
  const instanceName = settings.instance || 'CreateWelt';
  const { resolveGameDir } = require('./modpack');
  const activeGameDir = resolveGameDir(instanceName);
  const activeMods = path.join(activeGameDir, 'mods');
  fs.mkdirSync(activeMods, { recursive: true });
  fs.mkdirSync(paths.instances, { recursive: true });

  const roots = [{ kind: 'root', target: paths.instances }];
  const rel = path.relative(paths.instances, activeGameDir);
  const insideInstances = rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  if (!insideInstances) roots.push({ kind: 'dir', target: activeMods });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const expected = await sha256File(paths.anticheatExe);
  const bl = readBlocklist();
  if (!bl) throw new AnticheatError('BLOCKLIST_MISSING', 'Blocklist античита отсутствует.');
  if (!bl.signatureOk) throw new AnticheatError('BLOCKLIST_UNSIGNED', 'Подпись blocklist недействительна.');

  const whitelist = loadWhitelist();
  if (whitelist.entries.length) {
    const rawWhitelist = readJson(paths.whitelist, { entries: [] });
    fs.writeFileSync(
      paths.whitelist,
      JSON.stringify({ ...(rawWhitelist || {}), entries: whitelist.entries }, null, 2),
      'utf8'
    );
  }

  if (onProgress) onProgress({ phase: 'anticheat-scan' });
  const reports = [];
  for (let index = 0; index < roots.length; index += 1) {
    const root = roots[index];
    const nonce = randomNonce(16);
    const reportPath = path.join(
      paths.anticheat,
      `report_${timestamp}${roots.length > 1 ? `-${index + 1}` : ''}.json`
    );
    const started = Date.now();
    const args = [
      '--nonce', nonce,
      root.kind === 'root' ? '--scan-root' : '--scan', root.target,
      '--report', reportPath,
      '--log', paths.lastRunLog,
      '--expected-sha256', expected,
      '--blocklist', paths.blocklist,
      '--blocklist-sha256', bl.sha256,
      '--whitelist', paths.whitelist
    ];
    const res = await runExe(args, 180000);
    if (res.code !== 0 || res.timedOut) {
      logger.error('Anticheat scan провален', {
        root: root.target,
        code: res.code,
        timedOut: res.timedOut,
        stdout: res.stdout.slice(-800),
        stderr: res.stderr.slice(-800)
      });
      throw new AnticheatError('SCAN_FAILED', 'Античит не смог завершить сканирование.');
    }
    if (!logHasNonce(nonce, started)) {
      throw new AnticheatError('NONCE_MISMATCH', 'В last_run.log нет подтверждения с текущим nonce.');
    }
    if (!fs.existsSync(reportPath)) {
      throw new AnticheatError('REPORT_MISSING', 'Античит не создал отчёт.');
    }
    const report = readJson(reportPath);
    if (!report || report.nonce !== nonce) {
      throw new AnticheatError('REPORT_INVALID', 'Отчёт античита не соответствует текущему запуску.');
    }
    reports.push(report);
  }

  const after = await sha256File(paths.anticheatExe);
  if (after !== expected) {
    throw new AnticheatError('TAMPERED', 'Античит был изменён во время сканирования.');
  }

  if (reports.length === 1) return reports[0];
  return reports.reduce((acc, report) => ({
    ...acc,
    scanned: (acc.scanned || 0) + (report.scanned || 0),
    removed: [...(acc.removed || []), ...(report.removed || [])],
    quarantined: [...(acc.quarantined || []), ...(report.quarantined || [])],
    suspicious: [...(acc.suspicious || []), ...(report.suspicious || [])],
    whitelisted: [...(acc.whitelisted || []), ...(report.whitelisted || [])],
    errors: [...(acc.errors || []), ...(report.errors || [])],
    scanDir: acc.scanDir || report.scanDir
  }));
}

async function defenderPreflight() {
  const integrity = await checkIntegrity();
  if (!integrity.ok) {
    const msg =
      'Античит повреждён или удалён. Переустановите лаунчер. Запуск игры заблокирован.\n' +
      integrity.problems.join('\n');
    throw new AnticheatError('DEFENDER_BLOCKED', msg);
  }
  return selfTest();
}

async function status() {
  try {
    const integrity = await checkIntegrity();
    const bl = readBlocklist();
    return {
      ...integrity,
      installed: integrity.exists,
      blocklistEntries: bl?.data?.entries?.length || 0,
      blocklistUpdatedAt: bl?.data?.updatedAt || '',
      publicKeyId: require('./keys').KEY_ID
    };
  } catch (err) {
    return { ok: false, installed: false, problems: [err.message] };
  }
}

async function restore() {
  try {
    return await installFromResources({ force: true });
  } catch (resourceErr) {
    const settings = getSettings();
    const updateUrl = settings.anticheat?.updateUrl;
    if (!updateUrl) throw resourceErr;
    const base = updateUrl.replace(/\/+$/, '');
    const manifestUrl = base.endsWith('.json') ? base : `${base}/anticheat.json`;
    const manifest = await getJson(manifestUrl, { timeoutMs: 30000 });
    if (!manifest || !manifest.sha256 || !manifest.signature) {
      throw new AnticheatError('REMOTE_INVALID', 'Сервер обновлений вернул некорректный манифест античита.');
    }
    const exeUrl = manifest.url || manifestUrl.replace(/anticheat\.json$/, 'VSG-Anticheat.exe');
    const tmp = path.join(paths.anticheat, 'VSG-Anticheat.exe.download');
    await download(exeUrl, tmp, { sha256: manifest.sha256, force: true });
    const bytes = fs.readFileSync(tmp);
    if (!verifyDetached(bytes, manifest.signature)) {
      fs.rmSync(tmp, { force: true });
      throw new AnticheatError('REMOTE_SIGNATURE_INVALID', 'Подпись скачанного античита недействительна.');
    }
    fs.renameSync(tmp, paths.anticheatExe);
    fs.writeFileSync(paths.anticheatSig, String(manifest.signature), 'utf8');
    fs.writeFileSync(
      paths.anticheatManifest,
      JSON.stringify(
        {
          name: 'VSG-Anticheat',
          version: manifest.version || '1.0.0',
          sha256: manifest.sha256,
          signature: manifest.signature,
          signedAt: new Date().toISOString()
        },
        null,
        2
      ),
      'utf8'
    );
    patchSettings({
      anticheat: {
        required: true,
        enabled: true,
        sha256: manifest.sha256,
        signature: manifest.signature,
        version: manifest.version || '1.0.0'
      }
    });
    logger.info('Античит восстановлен с сервера обновлений:', manifest.sha256.slice(0, 12));
    return { installed: true, version: manifest.version, sha256: manifest.sha256 };
  }
}

async function updateBlocklist(url = null) {
  const settings = getSettings();
  const target = (url || settings.anticheat?.blocklistUrl || '').trim();
  if (!target) {
    throw new AnticheatError('NO_URL', 'URL обновления blocklist не указан.');
  }
  const res = await fetchWithSig(target);
  fs.mkdirSync(paths.anticheat, { recursive: true });
  fs.writeFileSync(paths.blocklist, res.bytes);
  fs.writeFileSync(paths.blocklistSig, res.signature, 'utf8');
  // Keep the packaged copy in sync so a fresh install uses the updated list.
  const resourceCopy = path.join(resourceAnticheatDir(), 'blocklist.json');
  try {
    fs.writeFileSync(resourceCopy, res.bytes);
    fs.writeFileSync(`${resourceCopy}.sig`, res.signature, 'utf8');
  } catch (err) {
    logger.warn('Не удалось обновить копию blocklist в resources:', err.message);
  }
  logger.info('Blocklist обновлён:', res.sha256.slice(0, 12), 'записей:', res.entries);
  return { ok: true, sha256: res.sha256, entries: res.entries };
}

async function fetchWithSig(target) {
  const { fetchWithRetry } = require('./http');
  const response = await fetchWithRetry(target, { timeoutMs: 30000 });
  const bytes = Buffer.from(await response.arrayBuffer());
  const sigResponse = await fetchWithRetry(`${target}.sig`, { timeoutMs: 15000 });
  const signature = (await sigResponse.text()).trim();
  if (!verifyDetached(bytes, signature)) {
    throw new AnticheatError('BLOCKLIST_SIGNATURE_INVALID', 'Подпись обновлённого blocklist недействительна.');
  }
  let data;
  try {
    data = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new AnticheatError('BLOCKLIST_INVALID', 'Обновлённый blocklist — не JSON.');
  }
  const entries = Array.isArray(data) ? data : data.entries;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new AnticheatError('BLOCKLIST_INVALID', 'В обновлённом blocklist нет записей.');
  }
  const sha256 = require('crypto').createHash('sha256').update(bytes).digest('hex');
  return { bytes, signature, sha256, entries: entries.length };
}


function addWhitelistEntry({ sha256, filename, modid, reason }) {
  const data = readJson(paths.whitelist, { entries: [] });
  const entries = Array.isArray(data.entries) ? data.entries : [];
  if (!sha256 && !filename) throw new Error('Нужно указать файл или SHA-256.');
  const filtered = entries.filter((e) => (sha256 ? e.sha256 !== sha256 : e.filename !== filename));
  filtered.push({
    sha256: sha256 || '',
    filename: filename || '',
    modid: modid || '',
    reason: reason || 'Добавлено пользователем',
    addedAt: new Date().toISOString(),
    confirmed: true
  });
  fs.mkdirSync(paths.anticheat, { recursive: true });
  fs.writeFileSync(paths.whitelist, JSON.stringify({ entries: filtered }, null, 2), 'utf8');
  return { entries: filtered };
}

function listQuarantine() {
  try {
    return fs
      .readdirSync(paths.quarantine, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const dir = path.join(paths.quarantine, d.name);
        let files = [];
        try {
          files = fs.readdirSync(dir);
        } catch {
          files = [];
        }
        return { batch: d.name, files };
      });
  } catch {
    return [];
  }
}

module.exports = {
  AnticheatError,
  installFromResources,
  installFromRemote,
  checkIntegrity,
  defenderPreflight,
  selfTest,
  scanMods,
  status,
  restore,
  updateBlocklist,
  addWhitelistEntry,
  listQuarantine,
  readBlocklist
};

