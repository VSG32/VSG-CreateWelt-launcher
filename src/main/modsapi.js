const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getJson, download } = require('./http');
const { getSettings } = require('./store');
const { resolveGameDir, recordMod, readBundledModlist } = require('./modpack');
const { USER_AGENT } = require('./http');
const logger = require('./logger');
const { paths } = require('./paths');

const MC_VERSION = '1.21.1';
const LOADER = 'neoforge';
const CACHE_TTL = 60 * 60 * 1000;

function instanceName() {
  return getSettings().instance || 'CreateWelt';
}

function modsDir() {
  return path.join(resolveGameDir(instanceName()), 'mods');
}

function cacheKey(parts) {
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex');
}

async function cachedJson(key, fetcher) {
  fs.mkdirSync(paths.apiCache, { recursive: true });
  const file = path.join(paths.apiCache, `${key}.json`);
  try {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs < CACHE_TTL) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    /* cache miss */
  }
  const data = await fetcher();
  fs.writeFileSync(file, JSON.stringify(data), 'utf8');
  return data;
}

function normalizeModrinth(hit) {
  return {
    id: hit.project_id,
    source: 'modrinth',
    title: hit.title,
    slug: hit.slug,
    author: hit.author,
    description: hit.description,
    downloads: hit.downloads,
    icon: hit.icon_url || '',
    categories: hit.categories || [],
    updated: hit.date_modified
  };
}

function normalizeCurseforge(item) {
  return {
    id: String(item.id),
    source: 'curseforge',
    title: item.name,
    slug: item.slug,
    author: (item.authors && item.authors[0] && item.authors[0].name) || '',
    description: item.summary || '',
    downloads: item.downloadCount || 0,
    icon: item.logo?.thumbnailUrl || item.logo?.url || '',
    categories: (item.categories || []).map((c) => c.name),
    updated: item.dateModified
  };
}

async function searchModrinth(query, { sort = 'relevance', offset = 0, limit = 20 } = {}) {
  const facets = JSON.stringify([[`versions:${MC_VERSION}`], [`categories:${LOADER}`]]);
  const url =
    'https://api.modrinth.com/v2/search?' +
    new URLSearchParams({
      query: query || '',
      facets,
      index: sort === 'downloads' ? 'downloads' : sort === 'newest' ? 'newest' : 'relevance',
      limit: String(limit),
      offset: String(offset)
    }).toString();
  const key = cacheKey(['modrinth-search', query, sort, offset, limit]);
  const data = await cachedJson(key, () => getJson(url, { headers: { 'User-Agent': USER_AGENT } }));
  return { source: 'modrinth', total: data.total_hits, results: (data.hits || []).map(normalizeModrinth) };
}

function curseforgeKey() {
  const key = getSettings().mods.curseforgeApiKey;
  if (!key) {
    const err = new Error('CurseForge API-ключ не указан. Работаем только с Modrinth — добавьте ключ в настройках.');
    err.code = 'NO_API_KEY';
    throw err;
  }
  return key;
}

async function searchCurseforge(query, { sort = 'relevance', offset = 0, limit = 20 } = {}) {
  const key = curseforgeKey();
  const sortField = sort === 'downloads' ? '6' : sort === 'newest' ? '3' : '1';
  const url =
    'https://api.curseforge.com/v1/mods/search?' +
    new URLSearchParams({
      gameId: '432',
      classId: '6',
      searchFilter: query || '',
      gameVersion: MC_VERSION,
      modLoaderType: '6',
      sortField,
      sortOrder: 'desc',
      index: String(offset),
      pageSize: String(limit)
    }).toString();
  const cacheKeyName = cacheKey(['cf-search', query, sort, offset, limit]);
  const data = await cachedJson(cacheKeyName, () =>
    getJson(url, { headers: { 'x-api-key': key, 'User-Agent': USER_AGENT } })
  );
  return {
    source: 'curseforge',
    total: data.pagination?.totalCount || 0,
    results: (data.data || []).map(normalizeCurseforge)
  };
}

async function searchMods({ query = '', source = 'modrinth', sort = 'relevance', offset = 0, limit = 20 } = {}) {
  if (source === 'curseforge') return searchCurseforge(query, { sort, offset, limit });
  return searchModrinth(query, { sort, offset, limit });
}

async function modrinthVersions(projectId) {
  const url = `https://api.modrinth.com/v2/project/${projectId}/version?` +
    new URLSearchParams({ game_versions: JSON.stringify([MC_VERSION]), loaders: JSON.stringify([LOADER]) }).toString();
  const key = cacheKey(['modrinth-versions', projectId]);
  return cachedJson(key, () => getJson(url, { headers: { 'User-Agent': USER_AGENT } }));
}

function pickLatest(versions) {
  const list = [...(versions || [])].filter((v) => v.files && v.files.length);
  list.sort((a, b) => new Date(b.date_published) - new Date(a.date_published));
  return list[0] || null;
}

function installedFilenames() {
  const out = new Set();
  try {
    for (const f of fs.readdirSync(modsDir())) if (/\.(jar|zip)$/i.test(f)) out.add(f);
  } catch {
    /* no mods */
  }
  return out;
}

async function installModrinth(projectId, { depth = 0, installed = new Set(), parentTitle = '' } = {}) {
  if (depth > 3) return { installed: [], skipped: [] };
  const versions = await modrinthVersions(projectId);
  const latest = pickLatest(versions);
  if (!latest) throw new Error('Нет подходящей версии для 1.21.1 / NeoForge.');
  const file = latest.files.find((f) => f.primary) || latest.files[0];
  if (!file) throw new Error('У версии нет файла для скачивания.');
  const existing = installedFilenames();
  if (existing.has(file.filename)) {
    return { installed: [], skipped: [file.filename] };
  }
  const dest = path.join(modsDir(), file.filename);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await download(file.url, dest, { sha1: file.hashes?.sha1, force: false });
  recordMod(instanceName(), {
    filename: file.filename,
    sha1: file.hashes?.sha1 || '',
    source: 'modrinth',
    projectId,
    versionId: latest.id,
    title: latest.name || projectId,
    dependencyOf: parentTitle || '',
    installedAt: new Date().toISOString()
  });
  logger.info('Установлен мод Modrinth:', file.filename);
  installed.add(file.filename);

  const installedList = [{ filename: file.filename, title: latest.name }];
  const skippedList = [];
  if (getSettings().mods.autoDependencies && latest.dependencies) {
    for (const dep of latest.dependencies) {
      if (dep.dependency_type !== 'required' || !dep.project_id) continue;
      try {
        const res = await installModrinth(dep.project_id, {
          depth: depth + 1,
          installed,
          parentTitle: latest.name
        });
        installedList.push(...res.installed);
        skippedList.push(...res.skipped);
      } catch (err) {
        logger.warn('Не удалось установить зависимость', dep.project_id, err.message);
      }
    }
  }
  return { installed: installedList, skipped: skippedList, versionId: latest.id };
}

async function cfFiles(modId) {
  const key = curseforgeKey();
  const url = `https://api.curseforge.com/v1/mods/${modId}/files?` +
    new URLSearchParams({ gameVersion: MC_VERSION, modLoaderType: '6', pageSize: '50' }).toString();
  const data = await getJson(url, { headers: { 'x-api-key': key, 'User-Agent': USER_AGENT } });
  return data.data || [];
}

async function installCurseforge(modId, { depth = 0, installed = new Set(), parentTitle = '' } = {}) {
  if (depth > 3) return { installed: [], skipped: [] };
  const files = await cfFiles(modId);
  const latest = [...files].sort((a, b) => new Date(b.fileDate) - new Date(a.fileDate))[0];
  if (!latest) throw new Error('Нет подходящего файла CurseForge для 1.21.1 / NeoForge.');
  if (!latest.downloadUrl) {
    const mod = await getJson(`https://api.curseforge.com/v1/mods/${modId}`, {
      headers: { 'x-api-key': curseforgeKey(), 'User-Agent': USER_AGENT }
    });
    const err = new Error(
      `Автор запретил прямое скачивание. Скачайте вручную: ${mod.data?.links?.websiteUrl || 'https://www.curseforge.com/minecraft/mc-mods'}`
    );
    err.code = 'MANUAL_DOWNLOAD';
    err.url = mod.data?.links?.websiteUrl;
    throw err;
  }
  if (installedFilenames().has(latest.fileName)) return { installed: [], skipped: [latest.fileName] };
  const sha1 = (latest.hashes || []).find((h) => h.algo === 1)?.value;
  const dest = path.join(modsDir(), latest.fileName);
  await download(latest.downloadUrl, dest, { sha1, force: false });
  recordMod(instanceName(), {
    filename: latest.fileName,
    sha1: sha1 || '',
    source: 'curseforge',
    projectId: String(modId),
    versionId: String(latest.id),
    title: latest.displayName || latest.fileName,
    dependencyOf: parentTitle || '',
    installedAt: new Date().toISOString()
  });
  logger.info('Установлен мод CurseForge:', latest.fileName);
  installed.add(latest.fileName);
  const installedList = [{ filename: latest.fileName, title: latest.displayName }];
  const skippedList = [];
  if (getSettings().mods.autoDependencies) {
    for (const dep of latest.dependencies || []) {
      if (dep.relationType !== 3) continue;
      try {
        const res = await installCurseforge(dep.modId, {
          depth: depth + 1,
          installed,
          parentTitle: latest.displayName
        });
        installedList.push(...res.installed);
        skippedList.push(...res.skipped);
      } catch (err) {
        logger.warn('Не удалось установить зависимость CurseForge', dep.modId, err.message);
      }
    }
  }
  return { installed: installedList, skipped: skippedList, versionId: String(latest.id) };
}

async function installMod({ projectId, source = 'modrinth' }) {
  if (source === 'curseforge') return installCurseforge(projectId);
  return installModrinth(projectId);
}

function removeMod(filename) {
  const safe = path.basename(String(filename));
  const p = path.join(modsDir(), safe);
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  const { removeModRecord } = require('./modpack');
  removeModRecord(instanceName(), safe);
  return { removed: safe };
}

async function checkUpdates() {
  const { listInstalledMods } = require('./modpack');
  const list = listInstalledMods(instanceName()).mods;
  const updates = [];
  for (const mod of list) {
    try {
      if (mod.source === 'modrinth' && mod.projectId) {
        const versions = await modrinthVersions(mod.projectId);
        const latest = pickLatest(versions);
        if (latest && latest.id !== mod.versionId) {
          updates.push({ filename: mod.filename, title: mod.title, latestVersion: latest.name, versionId: latest.id });
        }
      }
    } catch (err) {
      logger.warn('Проверка обновления не удалась:', mod.filename, err.message);
    }
  }
  return { updates };
}

const BOOST_PACK = [
  { id: 'entityculling', title: 'EntityCulling', note: 'Отсечение невидимых сущностей (крупный прирост FPS)' },
  { id: 'modernfix', title: 'ModernFix', note: 'Быстрый запуск и меньше потребление памяти' },
  { id: 'immediatelyfast', title: 'ImmediatelyFast', note: 'Ускорение UI и рендера сущностей' },
  { id: 'badoptimizations', title: 'BadOptimizations', note: 'Микрооптимизации клиента' },
  { id: 'clumps', title: 'Clumps', note: 'Объединение сфер опыта (меньше лагов)' },
  { id: 'saturn', title: 'Saturn', note: 'Снижение потребления памяти' },
  { id: 'uXXizFIs', title: 'FerriteCore', note: 'Снижение потребления памяти' }
];

const BOOST_BLOCKED_NOTE =
  'Sodium/Embeddium временно несовместимы: Sable 2.0.6 содержит Veil 4.3.2, а Sodium требует Veil 4.5.3.';

async function installBoostPack({ onProgress } = {}) {
  const installed = [];
  const skipped = [];
  const errors = [];
  for (let i = 0; i < BOOST_PACK.length; i += 1) {
    const entry = BOOST_PACK[i];
    if (onProgress) onProgress({ title: entry.title, index: i + 1, total: BOOST_PACK.length });
    try {
      const res = await installModrinth(entry.id, { parentTitle: 'FPS Boost Pack' });
      installed.push(...(res.installed || []));
      skipped.push(...(res.skipped || []));
    } catch (err) {
      errors.push({ mod: entry.title, message: err.message });
      logger.warn('Boost pack: не удалось установить', entry.title, err.message);
    }
  }
  return { installed, skipped, errors };
}

function recommendedMods() {
  const installed = new Set();
  try {
    for (const f of fs.readdirSync(modsDir())) installed.add(f.toLowerCase());
  } catch {
    /* ignore */
  }
  return BOOST_PACK.filter((m) => ![...installed].some((f) => f.includes(m.id.toLowerCase())));
}

module.exports = {
  MC_VERSION,
  LOADER,
  BOOST_PACK,
  BOOST_BLOCKED_NOTE,
  searchMods,
  installMod,
  installBoostPack,
  removeMod,
  checkUpdates,
  recommendedMods,
  modrinthVersions,
  pickLatest
};
