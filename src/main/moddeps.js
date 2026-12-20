'use strict';

const VEIL_MIN_VERSION = '4.5.3';
const SODIUM_TOKENS = ['sodium', 'embeddium', 'sodiumextras', 'embeddiumplus'];
const VEIL_TOKENS = ['veil'];
const SABLE_TOKENS = ['sable'];
const SABLE_BUNDLED_VEIL = {
  '2.0.6': '4.3.2'
};

const COMPATIBILITY_ADVICE =
  'Совместимая пара: Sodium/Embeddium с Veil 4.5.3+ (Sable новее 2.0.6). ' +
  'Если обновление Sable ломает Create: Aeronautics — оставьте Sable/Veil как есть и не устанавливайте Sodium/Embeddium.';

function norm(value) {
  return String(value || '').toLowerCase();
}

function textOf(item) {
  return norm([item && item.title, item && item.slug, item && item.filename, item && item.projectId]
    .filter(Boolean)
    .join(' '));
}

function anyToken(haystack, tokens) {
  return tokens.some((token) => haystack.includes(token));
}

function parseVersion(text) {
  const value = String(text || '');
  const matches = [...value.matchAll(/(\d+)\.(\d+)(?:\.(\d+))?/g)];
  if (!matches.length) return null;
  const last = matches[matches.length - 1];
  return [Number(last[1]), Number(last[2]), Number(last[3] || 0)];
}

function versionFromItem(item) {
  return parseVersion([item && item.filename, item && item.title, item && item.slug].filter(Boolean).join(' '));
}

function compareVersions(a, b) {
  const left = Array.isArray(a) ? a : parseVersion(a) || [0, 0, 0];
  const right = Array.isArray(b) ? b : parseVersion(b) || [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const l = Number(left[i] || 0);
    const r = Number(right[i] || 0);
    if (l !== r) return l > r ? 1 : -1;
  }
  return 0;
}

function formatVersion(parts) {
  if (!parts) return '';
  return parts.map((n) => Number(n || 0)).join('.');
}

function parseComparator(token) {
  const raw = String(token || '').trim();
  if (!raw || raw === '*') return null;
  let op = '==';
  let rest = raw;
  const match = raw.match(/^(>=|<=|>|<|==|=|\^|~)(.+)$/);
  if (match) {
    op = match[1];
    rest = match[2];
  }
  const parts = parseVersion(rest);
  if (!parts) return null;
  if (op === '^' || op === '~') op = '>=';
  return { op, parts };
}

function parseRange(range) {
  if (!range) return null;
  const tokens = String(range)
    .split(/[\s,]+/)
    .map(parseComparator)
    .filter(Boolean);
  return tokens.length ? tokens : null;
}

function satisfiesVersion(version, range) {
  const target = Array.isArray(version) ? version : parseVersion(version);
  if (!target) return false;
  const checks = parseRange(range);
  if (!checks) return true;
  for (const check of checks) {
    const cmp = compareVersions(target, check.parts);
    if (check.op === '==' && cmp !== 0) return false;
    if (check.op === '!=' && cmp === 0) return false;
    if (check.op === '>=' && cmp < 0) return false;
    if (check.op === '>' && cmp <= 0) return false;
    if (check.op === '<=' && cmp > 0) return false;
    if (check.op === '<' && cmp >= 0) return false;
  }
  return true;
}

function veilState(installed = []) {
  const candidates = [];
  for (const item of installed) {
    const text = textOf(item || {});
    if (!text) continue;
    if (anyToken(text, VEIL_TOKENS)) {
      const parts = versionFromItem(item);
      if (parts) {
        candidates.push({
          name: 'Veil',
          version: formatVersion(parts),
          parts,
          filename: item.filename || '',
          via: ''
        });
      }
    }
    if (anyToken(text, SABLE_TOKENS)) {
      const sableParts = versionFromItem(item);
      const sableVersion = formatVersion(sableParts);
      const bundled = item.sha1 === '2cca411d54be1d9d88458625ad9c617c170bb6c2' ? '4.6.0' : SABLE_BUNDLED_VEIL[sableVersion];
      if (bundled) {
        const parts = parseVersion(bundled);
        candidates.push({
          name: 'Veil',
          version: bundled,
          parts,
          filename: item.filename || '',
          via: `Sable ${sableVersion}`
        });
      }
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => compareVersions(b.parts, a.parts));
  return candidates[0];
}

function detectKnownConflicts(target, installed = []) {
  const targetText = textOf(target || {});
  if (!targetText || !anyToken(targetText, SODIUM_TOKENS)) return [];
  const veil = veilState(installed);
  if (!veil || compareVersions(veil.parts, parseVersion(VEIL_MIN_VERSION)) >= 0) return [];

  const title = target.title || target.slug || (target.projectId ? `проект ${target.projectId}` : 'Sodium/Embeddium');
  const bundled = veil.via ? ` (в составе ${veil.via})` : '';
  return [
    {
      rule: 'sodium-veil',
      specific: true,
      with: veil.via || veil.name,
      filename: veil.filename,
      requirement: VEIL_MIN_VERSION,
      installedVersion: veil.version,
      reason:
        `${title} требует Veil ${VEIL_MIN_VERSION}+, но установлен Veil ${veil.version}${bundled}.`,
      advice: COMPATIBILITY_ADVICE
    }
  ];
}

async function resolveDependencyTree(root, { adapter, installed = [], maxDepth = 4 } = {}) {
  const issues = [];
  const visited = [];
  const seen = new Set();

  async function visit(projectId, { parentTitle = '', versionId = '', depth = 0, dependencyType = 'required', parentProjectId = '' }) {
    if (!projectId) return null;
    if (depth > maxDepth) return null;
    const key = `${projectId}:${versionId || ''}`;
    if (seen.has(key)) return null;
    seen.add(key);

    let data;
    try {
      data = await adapter.getProject(projectId, versionId);
    } catch (err) {
      issues.push({
        code: 'DEPENDENCY_NOT_FOUND',
        projectId,
        dependencyOf: parentTitle,
        parentProjectId,
        dependencyType,
        reason: `Зависимость ${projectId} не найдена для 1.21.1 NeoForge: ${err.message}`,
        detail: err.stack || '',
        notFound: true
      });
      return null;
    }

    if (!data || !data.project) {
      issues.push({
        code: 'DEPENDENCY_NOT_FOUND',
        projectId,
        dependencyOf: parentTitle,
        parentProjectId,
        dependencyType,
        reason: `Зависимость ${projectId} не найдена для 1.21.1 NeoForge`,
        detail: '',
        notFound: true
      });
      return null;
    }

    const version = data.version;
    const title = data.project.title || (version && version.name) || projectId;
    if (!version) {
      issues.push({
        code: 'DEPENDENCY_NO_VERSION',
        projectId,
        dependencyOf: parentTitle,
        parentProjectId,
        dependencyType,
        reason: `Зависимость ${title} не найдена для 1.21.1 NeoForge (нет подходящей версии)`,
        detail: '',
        notFound: true
      });
      return null;
    }

    const target = {
      projectId,
      title,
      slug: data.project.slug || '',
      filename: version.fileName || ''
    };
    visited.push({ projectId, title, versionId: version.id || '', fileName: version.fileName || '' });

    if (data.incompatible) {
      issues.push({
        code: 'DEPENDENCY_INCOMPATIBLE',
        projectId,
        dependencyOf: parentTitle,
        parentProjectId,
        dependencyType,
        versionId: version.id || '',
        reason: `Зависимость ${title} несовместима с 1.21.1 / NeoForge (неподходящий loader или game version)`,
        detail: ''
      });
    }

    for (const conflict of detectKnownConflicts(target, installed)) {
      issues.push({
        code: 'DEPENDENCY_CONFLICT',
        projectId,
        title,
        dependencyOf: parentTitle || '',
        parentProjectId,
        dependencyType,
        versionId: version.id || '',
        ...conflict,
        reason: conflict.reason,
        message: conflict.reason
      });
    }

    for (const dep of version.dependencies || []) {
      if (!dep.projectId) continue;
      if (dep.type === 'incompatible') {
        issues.push({
          code: 'DEPENDENCY_INCOMPATIBLE',
          projectId: dep.projectId,
          dependencyOf: title,
          parentProjectId: projectId,
          dependencyType: 'incompatible',
          reason: `${title} несовместим с ${dep.projectId}`,
          detail: ''
        });
        continue;
      }
      if (dep.type === 'optional') continue;
      if (dep.type === 'required') {
        await visit(dep.projectId, {
          parentTitle: title,
          parentProjectId: projectId,
          versionId: dep.versionId || '',
          depth: depth + 1,
          dependencyType: 'required'
        });
      }
    }
    return target;
  }

  const rootTarget = await visit(root.projectId, { versionId: root.versionId || '', depth: 0 });
  return { root: rootTarget, visited, issues };
}

module.exports = {
  VEIL_MIN_VERSION,
  COMPATIBILITY_ADVICE,
  SODIUM_TOKENS,
  parseVersion,
  formatVersion,
  compareVersions,
  parseRange,
  satisfiesVersion,
  veilState,
  detectKnownConflicts,
  resolveDependencyTree
};
