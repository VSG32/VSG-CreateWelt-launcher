'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getJson, download, mapLimit } = require('./http');
const { USER_AGENT } = require('./http');
const { getSettings } = require('./store');
const { resolveGameDir, recordMod, readBundledModlist } = require('./modpack');
const { detectConflicts, conflictMessage } = require('./modconflicts');
const { mergeHits } = require('./modsearch');
const logger = require('./logger');
const { paths } = require('./paths');

const MC_VERSION = '1.21.1';
const LOADER = 'neoforge';
const CACHE_TTL = 60 * 60 * 1000;
const CF_GAME_ID = '432';
const CF_CLASS_MOD = '6';
const CF_LOADER_NEOfORGE = '6';
const LOADER_TAGS = ['fabric', 'forge', 'neoforge', 'quilt'];

function instanceName() {
  return getSettings().instance || 'CreateWelt';
}

function modsDir() {
  return path.join(resolveGameDir(instanceName()), 'mods');
}

function cacheDir() {
  const dir = path.join(paths.apiCache, 'mods');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function cacheKey(parts) {
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex');
}

async function cachedJson(key, fetcher) {
  const file = path.join(cacheDir(), `${key}.json`);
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

function clearCache() {
  try {
    fs.rmSync(cacheDir(), { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

function report(onProgress, payload) {
  if (typeof onProgress !== 'function') return;
  try {
    onProgress(payload);
  } catch {
    /* progress listeners must never break installs */
  }
}

function safeFilename(name, fallback = 'mod.jar') {
  const base = path.basename(String(name || '').replace(/\\/g, '/'));
  const cleaned = base.replace(/[^\w.\-+() ]/g, '_').trim();
  return cleaned || fallback;
}

function loaderIdFromCurseForge(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('neoforge')) return 'neoforge';
  if (text.includes('fabric')) return 'fabric';
  if (text.includes('quilt')) return 'quilt';
  if (text.includes('forge')) return 'forge';
  const n = Number(value);
  if (n === 1) return 'forge';
  if (n === 4) return 'fabric';
  if (n === 5) return 'quilt';
  if (n === 6) return 'neoforge';
  return '';
}

function loadersFromCategories(categories = []) {
  return categories.map((c) => String(c).toLowerCase()).filter((c) => LOADER_TAGS.includes(c));
}

function normalizeModrinth(hit) {
  const categories = hit.categories || hit.display_categories || [];
  return {
    id: hit.project_id || hit.id,
    source: 'modrinth',
    projectType: hit.project_type || 'mod',
    title: hit.title || hit.name || hit.slug || 'Без названия',
    slug: hit.slug || '',
    author: hit.author || '',
    description: hit.description || hit.summary || '',
    downloads: hit.downloads || 0,
    follows: hit.follows || 0,
    icon: hit.icon_url || '',
    categories,
    gameVersions: hit.versions || hit.game_versions || [],
    loaders: hit.loaders || loadersFromCategories(categories),
    updated: hit.date_modified || hit.updated || hit.date_created || '',
    url: hit.slug ? `https://modrinth.com/${hit.project_type || 'mod'}/${hit.slug}` : ''
  };
}

function normalizeCurseforge(item) {
  const indexes = item.latestFilesIndexes || [];
  const gameVersions = [...new Set(indexes.map((i) => i.gameVersion).filter(Boolean))];
  const loaders = [...new Set(indexes.map((i) => loaderIdFromCurseForge(i.modLoader)).filter(Boolean))];
  return {
    id: String(item.id),
    source: 'curseforge',
    projectType: 'mod',
    title: item.name || 'Без названия',
    slug: item.slug || '',
    author: (item.authors && item.authors[0] && item.authors[0].name) || '',
    description: item.summary || '',
    downloads: item.downloadCount || 0,
    follows: item.thumbsUpCount || 0,
    icon: (item.logo && (item.logo.thumbnailUrl || item.logo.url)) || '',
    categories: (item.categories || []).map((c) => c.name),
    gameVersions,
    loaders,
    updated: item.dateModified || '',
    url: (item.links && item.links.websiteUrl) || ''
  };
}

function normalizeModrinthVersion(version) {
  return {
    id: String(version.id),
    name: version.name || version.version_number || String(version.id),
    versionNumber: version.version_number || '',
    channel: version.version_type || 'release',
    gameVersions: version.game_versions || [],
    loaders: version.loaders || [],
    datePublished: version.date_published || '',
    downloads: version.downloads || 0,
    fileName: (version.files && version.files[0] && version.files[0].filename) || '',
    fileSize: (version.files && version.files[0] && version.files[0].size) || 0,
    hashes: (version.files && version.files[0] && version.files[0].hashes) || {},
    dependencies: (version.dependencies || []).map((d) => ({
      projectId: d.project_id || '',
      versionId: d.version_id || '',
      type: d.dependency_type || 'required'
    }))
  };
}

function normalizeCurseforgeFile(file) {
  return {
    id: String(file.id),
    name: file.displayName || file.fileName || String(file.id),
    versionNumber: file.displayName || '',
    channel: file.releaseType === 2 ? 'beta' : file.releaseType === 3 ? 'alpha' : 'release',
    gameVersions: file.gameVersions || [],
    loaders: [...new Set((file.gameVersions || []).map((v) => loaderIdFromCurseForge(v)).filter(Boolean))],
    datePublished: file.fileDate || '',
    downloads: file.downloadCount || 0,
    fileName: file.fileName || '',
    fileSize: file.fileLength || 0,
    hashes: (file.hashes || []).reduce((acc, h) => {
      if (h.algo === 1) acc.sha1 = h.value;
      if (h.algo === 2) acc.md5 = h.value;
      return acc;
    }, {}),
    dependencies: (file.dependencies || []).map((d) => ({
      projectId: String(d.modId || ''),
      versionId: '',
      type: d.relationType === 3 ? 'required' : d.relationType === 2 ? 'optional' : 'other'
    })),
    downloadUrl: file.downloadUrl || ''
  };
}

async function searchModrinth(query, { sort = 'relevance', offset = 0, limit = 20 } = {}) {
  const facets = JSON.stringify([[`versions:${MC_VERSION}`], [`categories:${LOADER}`]]);
  const index = ['downloads', 'newest', 'updated', 'follows'].includes(sort) ? sort : 'relevance';
  const url =
    'https://api.modrinth.com/v2/search?' +
    new URLSearchParams({
      query: query || '',
      facets,
      index,
      limit: String(limit),
      offset: String(offset)
    }).toString();
  const key = cacheKey(['modrinth-search', query, sort, offset, limit]);
  const data = await cachedJson(key, () => getJson(url, { headers: { 'User-Agent': USER_AGENT } }));
  return {
    source: 'modrinth',
    total: data.total_hits || 0,
    results: (data.hits || []).map(normalizeModrinth)
  };
}

function curseforgeKey() {
  const key = getSettings().mods && getSettings().mods.curseforgeApiKey;
  if (!key) {
    const err = new Error('CurseForge API-ключ не указан. Работаем только с Modrinth — добавьте ключ в настройках.');
    err.code = 'NO_API_KEY';
    throw err;
  }
  return String(key).trim();
}

function cfKeyFingerprint(key) {
  return crypto.createHash('sha1').update(String(key)).digest('hex').slice(0, 16);
}

async function searchCurseforge(query, { sort = 'relevance', offset = 0, limit = 20 } = {}) {
  const key = curseforgeKey();
  const sortField = sort === 'downloads' ? '6' : sort === 'newest' || sort === 'updated' ? '3' : '1';
  const url =
    'https://api.curseforge.com/v1/mods/search?' +
    new URLSearchParams({
      gameId: CF_GAME_ID,
      classId: CF_CLASS_MOD,
      searchFilter: query || '',
      gameVersion: MC_VERSION,
      modLoaderType: CF_LOADER_NEOfORGE,
      sortField,
      sortOrder: 'desc',
      index: String(offset),
      pageSize: String(limit)
    }).toString();
  const cacheKeyName = cacheKey(['cf-search', cfKeyFingerprint(key), query, sort, offset, limit]);
  const data = await cachedJson(cacheKeyName, () =>
    getJson(url, { headers: { 'x-api-key': key, 'User-Agent': USER_AGENT } })
  );
  return {
    source: 'curseforge',
    total: (data.pagination && data.pagination.totalCount) || 0,
    results: (data.data || []).map(normalizeCurseforge)
  };
}

async function searchMods({ query = '', source = 'modrinth', sort = 'relevance', offset = 0, limit = 20 } = {}) {
  if (source === 'all') {
    const [mr, cf] = await Promise.allSettled([
      searchModrinth(query, { sort, offset, limit }),
      searchCurseforge(query, { sort, offset, limit })
    ]);
    if (mr.status === 'rejected' && cf.status === 'rejected') throw mr.reason;
    const mrData = mr.status === 'fulfilled' ? mr.value : { total: 0, results: [] };
    const cfData = cf.status === 'fulfilled' ? cf.value : { total: 0, results: [] };
    const notice = cf.status === 'rejected' ? cf.reason.code || 'CURSEFORGE_ERROR' : '';
    return {
      source: 'all',
      total: (mrData.total || 0) + (cfData.total || 0),
      results: mergeHits(mrData.results, cfData.results, { sort, query }),
      notice,
      noticeMessage: notice ? cf.reason.message : ''
    };
  }
  if (source === 'curseforge') return searchCurseforge(query, { sort, offset, limit });
  return searchModrinth(query, { sort, offset, limit });
}

async function modrinthVersions(projectId) {
  const url = `https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?` +
    new URLSearchParams({ game_versions: JSON.stringify([MC_VERSION]), loaders: JSON.stringify([LOADER]) }).toString();
  const key = cacheKey(['modrinth-versions', projectId]);
  return cachedJson(key, () => getJson(url, { headers: { 'User-Agent': USER_AGENT } }));
}

function pickLatest(versions) {
  const list = [...(versions || [])].filter((v) => v && ((v.files && v.files.length) || v.fileName));
  list.sort((a, b) => new Date(b.datePublished || b.date_published || 0) - new Date(a.datePublished || a.date_published || 0));
  return list[0] || null;
}

async function getProjectDetails({ projectId, source = 'modrinth' } = {}) {
  if (!projectId) throw new Error('Не указан идентификатор мода.');
  if (source === 'curseforge') {
    const key = curseforgeKey();
    const headers = { 'x-api-key': key, 'User-Agent': USER_AGENT };
    const [projectRes, filesRes] = await Promise.all([
      getJson(`https://api.curseforge.com/v1/mods/${encodeURIComponent(projectId)}`, { headers }),
      getJson(
        `https://api.curseforge.com/v1/mods/${encodeURIComponent(projectId)}/files?` +
          new URLSearchParams({ gameVersion: MC_VERSION, modLoaderType: CF_LOADER_NEOfORGE, pageSize: '50' }).toString(),
        { headers }
      )
    ]);
    const project = normalizeCurseforge(projectRes.data || {});
    const versions = (filesRes.data || [])
      .map(normalizeCurseforgeFile)
      .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished));
    return { project, versions };
  }

  const [projectRes, versionsRes] = await Promise.all([
    getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}`, {
      headers: { 'User-Agent': USER_AGENT }
    }),
    modrinthVersions(projectId)
  ]);
  return {
    project: normalizeModrinth({ ...projectRes, project_id: projectRes.id || projectId }),
    versions: (versionsRes || [])
      .map(normalizeModrinthVersion)
      .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished))
  };
}

async function modrinthVersionById(versionId) {
  const key = cacheKey(['modrinth-version', versionId]);
  return cachedJson(key, () =>
    getJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`, {
      headers: { 'User-Agent': USER_AGENT }
    })
  );
}

async function curseforgeFileById(modId, fileId) {
  const key = curseforgeKey();
  const data = await getJson(
    `https://api.curseforge.com/v1/mods/${encodeURIComponent(modId)}/files/${encodeURIComponent(fileId)}`,
    { headers: { 'x-api-key': key, 'User-Agent': USER_AGENT } }
  );
  if (!data || !data.data) throw new Error('CurseForge не вернул файл этой версии.');
  return data.data;
}

async function cfFiles(modId) {
  const key = curseforgeKey();
  const url = `https://api.curseforge.com/v1/mods/${encodeURIComponent(modId)}/files?` +
    new URLSearchParams({ gameVersion: MC_VERSION, modLoaderType: CF_LOADER_NEOfORGE, pageSize: '50' }).toString();
  const data = await getJson(url, { headers: { 'x-api-key': key, 'User-Agent': USER_AGENT } });
  return (data.data || [])
    .map(normalizeCurseforgeFile)
    .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished));
}

function installedRecords() {
  const { listInstalledMods } = require('./modpack');
  return listInstalledMods(instanceName()).mods || [];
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

function checkConflicts({ projectId, source = 'modrinth', title = '', slug = '', filename = '' }) {
  const installed = installedRecords().filter((m) => !(m.projectId && String(m.projectId) === String(projectId) && m.source === source));
  return detectConflicts({ projectId, title, slug, filename }, installed);
}

function conflictError(conflicts) {
  const err = new Error(
    'Найдены конфликты с установленными модами:\n' + conflictMessage(conflicts)
  );
  err.code = 'CONFLICT';
  err.conflicts = conflicts;
  return err;
}

async function installModrinth(projectId, options = {}) {
  const {
    depth = 0,
    installed = new Set(),
    seen = new Set(),
    parentTitle = '',
    versionId = null,
    allowConflicts = false,
    onProgress = null
  } = options;
  if (depth > 3) return { installed: [], skipped: [], optional: [], conflicts: [] };
  const seenKey = `modrinth:${projectId}`;
  if (seen.has(seenKey)) return { installed: [], skipped: [], optional: [], conflicts: [] };
  seen.add(seenKey);

  report(onProgress, { phase: 'resolve', title: 'Поиск версии для 1.21.1 / NeoForge…', projectId, percent: 8 });
  const details = await getProjectDetails({ projectId, source: 'modrinth' });
  const rawVersion = versionId
    ? await modrinthVersionById(versionId)
    : pickLatest(await modrinthVersions(projectId));
  if (!rawVersion) throw new Error('Нет подходящей версии для 1.21.1 / NeoForge.');
  const version = normalizeModrinthVersion(rawVersion);
  const projectTitle = details.project.title || version.name || projectId;

  const file = rawVersion.files && (rawVersion.files.find((f) => f.primary) || rawVersion.files[0]);
  if (!file) throw new Error('У версии нет файла для скачивания.');

  const filename = safeFilename(file.filename, `${projectId}.jar`);
  if (installedFilenames().has(filename) && !options.force && !versionId) {
    return { installed: [], skipped: [filename], optional: [], conflicts: [] };
  }

  const conflicts = checkConflicts({
    projectId,
    source: 'modrinth',
    title: projectTitle,
    slug: details.project.slug,
    filename
  });
  if (conflicts.length && !allowConflicts) throw conflictError(conflicts);

  const dest = path.join(modsDir(), filename);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  report(onProgress, { phase: 'download', title: `Скачивание: ${projectTitle}`, filename, percent: 12 });
  await download(file.url, dest, {
    sha1: file.hashes && file.hashes.sha1,
    size: file.size || undefined,
    force: Boolean(options.force),
    onProgress: (received, total) => {
      const percent = total ? 12 + Math.round((received / total) * 78) : 45;
      report(onProgress, {
        phase: 'download',
        title: `Скачивание: ${projectTitle}`,
        filename,
        received,
        total,
        percent
      });
    }
  });
  recordMod(instanceName(), {
    filename,
    sha1: (file.hashes && file.hashes.sha1) || '',
    size: file.size || 0,
    source: 'modrinth',
    projectId,
    versionId: version.id,
    versionName: version.name,
    title: details.project.title || version.name || projectId,
    dependencyOf: parentTitle || '',
    installedAt: new Date().toISOString()
  });
  logger.info('Установлен мод Modrinth:', filename);
  installed.add(filename);
  report(onProgress, { phase: 'install', title: `Установлен: ${projectTitle}`, filename, percent: 100 });

  const installedList = [{ filename, title: details.project.title || version.name, versionId: version.id }];
  const skippedList = [];
  const optional = [];
  for (const dep of version.dependencies || []) {
    if (dep.type === 'optional') {
      optional.push({ projectId: dep.projectId, source: 'modrinth', reason: `Необязательная зависимость для ${details.project.title}` });
      continue;
    }
    if (dep.type !== 'required' || !dep.projectId) continue;
    try {
      const res = await installModrinth(dep.projectId, {
        depth: depth + 1,
        installed,
        seen,
        parentTitle: details.project.title,
        allowConflicts,
        onProgress
      });
      installedList.push(...res.installed);
      skippedList.push(...res.skipped);
      optional.push(...(res.optional || []));
    } catch (err) {
      logger.warn('Не удалось установить зависимость', dep.projectId, err.message);
      if (err.code === 'CONFLICT') optional.push({ projectId: dep.projectId, source: 'modrinth', reason: err.message });
    }
  }
  return { installed: installedList, skipped: skippedList, optional, conflicts };
}

async function installCurseforge(modId, options = {}) {
  const {
    depth = 0,
    installed = new Set(),
    seen = new Set(),
    parentTitle = '',
    versionId = null,
    allowConflicts = false,
    onProgress = null
  } = options;
  if (depth > 3) return { installed: [], skipped: [], optional: [], conflicts: [] };
  const seenKey = `curseforge:${modId}`;
  if (seen.has(seenKey)) return { installed: [], skipped: [], optional: [], conflicts: [] };
  seen.add(seenKey);

  report(onProgress, { phase: 'resolve', title: 'Запрос CurseForge…', projectId: String(modId), percent: 8 });
  const details = await getProjectDetails({ projectId: modId, source: 'curseforge' });
  let file;
  if (versionId) {
    file = normalizeCurseforgeFile(await curseforgeFileById(modId, versionId));
  } else {
    file = details.versions[0] || pickLatest(await cfFiles(modId));
  }
  if (!file) throw new Error('Нет подходящего файла CurseForge для 1.21.1 / NeoForge.');
  if (!file.downloadUrl) {
    const err = new Error(
      `Автор запретил прямое скачивание. Скачайте вручную: ${details.project.url || 'https://www.curseforge.com/minecraft/mc-mods'}`
    );
    err.code = 'MANUAL_DOWNLOAD';
    err.url = details.project.url;
    throw err;
  }

  const filename = safeFilename(file.fileName, `${modId}.jar`);
  if (installedFilenames().has(filename) && !options.force && !versionId) {
    return { installed: [], skipped: [filename], optional: [], conflicts: [] };
  }

  const conflicts = checkConflicts({
    projectId: modId,
    source: 'curseforge',
    title: details.project.title,
    slug: details.project.slug,
    filename
  });
  if (conflicts.length && !allowConflicts) throw conflictError(conflicts);

  const projectTitle = details.project.title || file.name || String(modId);
  const dest = path.join(modsDir(), filename);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  report(onProgress, { phase: 'download', title: `Скачивание: ${projectTitle}`, filename, percent: 12 });
  await download(file.downloadUrl, dest, {
    sha1: file.hashes && file.hashes.sha1,
    size: file.fileSize || undefined,
    force: Boolean(options.force),
    onProgress: (received, total) => {
      const percent = total ? 12 + Math.round((received / total) * 78) : 45;
      report(onProgress, {
        phase: 'download',
        title: `Скачивание: ${projectTitle}`,
        filename,
        received,
        total,
        percent
      });
    }
  });
  recordMod(instanceName(), {
    filename,
    sha1: (file.hashes && file.hashes.sha1) || '',
    size: file.fileSize || 0,
    source: 'curseforge',
    projectId: String(modId),
    versionId: file.id,
    versionName: file.name,
    title: details.project.title || file.name,
    dependencyOf: parentTitle || '',
    installedAt: new Date().toISOString()
  });
  logger.info('Установлен мод CurseForge:', filename);
  installed.add(filename);
  report(onProgress, { phase: 'install', title: `Установлен: ${projectTitle}`, filename, percent: 100 });

  const installedList = [{ filename, title: details.project.title || file.name, versionId: file.id }];
  const skippedList = [];
  const optional = [];
  for (const dep of file.dependencies || []) {
    if (dep.type === 'optional') {
      optional.push({ projectId: dep.projectId, source: 'curseforge', reason: `Необязательная зависимость для ${details.project.title}` });
      continue;
    }
    if (dep.type !== 'required' || !dep.projectId) continue;
    try {
      const res = await installCurseforge(dep.projectId, {
        depth: depth + 1,
        installed,
        seen,
        parentTitle: details.project.title,
        allowConflicts,
        onProgress
      });
      installedList.push(...res.installed);
      skippedList.push(...res.skipped);
      optional.push(...(res.optional || []));
    } catch (err) {
      logger.warn('Не удалось установить зависимость CurseForge', dep.projectId, err.message);
      if (err.code === 'CONFLICT') optional.push({ projectId: dep.projectId, source: 'curseforge', reason: err.message });
    }
  }
  return { installed: installedList, skipped: skippedList, optional, conflicts };
}

async function installMod({ projectId, source = 'modrinth', versionId = null, allowConflicts = false, force = false } = {}, { onProgress = null } = {}) {
  if (!projectId) throw new Error('Не указан мод для установки.');
  if (source === 'curseforge') {
    return installCurseforge(projectId, { versionId, allowConflicts, force, onProgress });
  }
  return installModrinth(projectId, { versionId, allowConflicts, force, onProgress });
}

function removeMod(filename) {
  const safe = path.basename(String(filename));
  const p = path.join(modsDir(), safe);
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  const { removeModRecord } = require('./modpack');
  removeModRecord(instanceName(), safe);
  return { removed: safe };
}

async function latestForRecord(record) {
  if (!record || !record.projectId) return null;
  if (record.source === 'modrinth') {
    const versions = (await modrinthVersions(record.projectId))
      .map(normalizeModrinthVersion)
      .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished));
    return versions[0] || null;
  }
  if (record.source === 'curseforge') {
    const files = await cfFiles(record.projectId);
    return files[0] || null;
  }
  return null;
}

async function checkUpdates() {
  const { listInstalledMods } = require('./modpack');
  const list = listInstalledMods(instanceName()).mods;
  const updates = [];
  const jobs = list.filter((m) => m.projectId && (m.source === 'modrinth' || m.source === 'curseforge'));
  await mapLimit(jobs, 4, async (mod) => {
    try {
      const latest = await latestForRecord(mod);
      if (!latest) return;
      const latestId = String(latest.id);
      if (mod.versionId && latestId === String(mod.versionId)) return;
      if (mod.filename && latest.fileName && safeFilename(latest.fileName) === mod.filename) return;
      updates.push({
        filename: mod.filename,
        title: mod.title || mod.filename,
        source: mod.source,
        projectId: mod.projectId,
        currentVersion: mod.versionName || mod.versionId || '',
        latestVersion: latest.name || latest.versionNumber || latest.fileName,
        versionId: latestId
      });
    } catch (err) {
      logger.warn('Проверка обновления не удалась:', mod.filename, err.message);
    }
  });
  return { updates };
}

async function updateMod({ filename } = {}, { onProgress = null } = {}) {
  const safe = path.basename(String(filename || ''));
  const { listInstalledMods } = require('./modpack');
  const record = listInstalledMods(instanceName()).mods.find((m) => m.filename === safe);
  if (!record) throw new Error('Мод не найден в modlist.json.');
  if (!record.projectId) throw new Error('Источник мода неизвестен — обновление недоступно.');
  report(onProgress, { phase: 'resolve', title: `Проверка обновления: ${record.title || safe}`, filename: safe, percent: 6 });
  const latest = await latestForRecord(record);
  if (!latest) throw new Error('Не удалось найти новую версию.');
  if (record.versionId && String(latest.id) === String(record.versionId)) {
    return { updated: false, filename: safe, reason: 'up-to-date' };
  }
  const result = await installMod(
    {
      projectId: record.projectId,
      source: record.source,
      versionId: latest.id,
      allowConflicts: true,
      force: true
    },
    { onProgress }
  );
  const newFile = (result.installed && result.installed[0] && result.installed[0].filename) || safe;
  if (newFile !== safe) {
    try {
      fs.rmSync(path.join(modsDir(), safe), { force: true });
    } catch {
      /* ignore */
    }
    const { removeModRecord } = require('./modpack');
    removeModRecord(instanceName(), safe);
  }
  logger.info('Мод обновлён:', safe, '→', newFile);
  return { updated: true, filename: newFile, previous: safe, latestVersion: latest.name || latest.fileName, result };
}

async function updateAll({ onProgress = null } = {}) {
  const { updates } = await checkUpdates();
  let updated = 0;
  const errors = [];
  for (let i = 0; i < updates.length; i += 1) {
    const item = updates[i];
    report(onProgress, {
      phase: 'update',
      title: `Обновление ${i + 1} из ${updates.length}: ${item.title}`,
      filename: item.filename,
      percent: Math.round((i / Math.max(updates.length, 1)) * 100)
    });
    try {
      const res = await updateMod({ filename: item.filename }, { onProgress });
      if (res.updated) updated += 1;
    } catch (err) {
      errors.push({ filename: item.filename, message: err.message });
    }
  }
  report(onProgress, { phase: 'done', title: 'Обновление завершено', percent: 100, updated, errors: errors.length });
  return { updated, errors };
}

async function validateCurseforgeKey(key) {
  const target = String(key || '').trim();
  if (!target) return { ok: false, code: 'EMPTY', message: 'Ключ не указан.' };
  if (target.length < 20 || /\s/.test(target)) {
    return { ok: false, code: 'FORMAT', message: 'Ключ выглядит некорректно: слишком короткий или содержит пробелы.' };
  }
  try {
    await getJson(
      `https://api.curseforge.com/v1/mods/search?` +
        new URLSearchParams({ gameId: CF_GAME_ID, classId: CF_CLASS_MOD, pageSize: '1' }).toString(),
      { headers: { 'x-api-key': target, 'User-Agent': USER_AGENT }, attempts: 1, timeoutMs: 15000 }
    );
    return { ok: true, message: 'Ключ действителен, CurseForge доступен.' };
  } catch (err) {
    const message = /HTTP 403|HTTP 401/.test(err.message)
      ? 'CurseForge отклонил ключ (401/403).'
      : `Не удалось проверить ключ: ${err.message}`;
    return { ok: false, code: 'INVALID', message };
  }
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
    if (onProgress) {
      onProgress({
        phase: 'boost',
        title: `Оптимизаторы ${i + 1} из ${BOOST_PACK.length}: ${entry.title}`,
        index: i + 1,
        total: BOOST_PACK.length,
        percent: Math.round((i / BOOST_PACK.length) * 100)
      });
    }
    try {
      const res = await installModrinth(entry.id, { parentTitle: 'FPS Boost Pack', onProgress });
      installed.push(...(res.installed || []));
      skipped.push(...(res.skipped || []));
    } catch (err) {
      errors.push({ mod: entry.title, message: err.message });
      logger.warn('Boost pack: не удалось установить', entry.title, err.message);
    }
  }
  if (onProgress) onProgress({ phase: 'done', title: 'Оптимизаторы установлены', percent: 100 });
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
  getProjectDetails,
  installMod,
  installBoostPack,
  removeMod,
  checkUpdates,
  updateMod,
  updateAll,
  validateCurseforgeKey,
  checkConflicts,
  recommendedMods,
  modrinthVersions,
  pickLatest,
  clearCache,
  safeFilename
};
