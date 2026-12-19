const RELEASE_KEYS = ['added', 'changed', 'fixed', 'removed'];

export function normalizeVersion(value) {
  return String(value == null ? '' : value)
    .trim()
    .replace(/^v/i, '');
}

function parseVersion(value) {
  const normalized = normalizeVersion(value);
  const [main, pre = ''] = normalized.split('-', 2);
  const parts = main.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) ? n : 0;
  });
  while (parts.length < 3) parts.push(0);
  return { parts: parts.slice(0, 3), pre };
}

export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (let i = 0; i < 3; i += 1) {
    if (left.parts[i] > right.parts[i]) return 1;
    if (left.parts[i] < right.parts[i]) return -1;
  }
  if (left.pre === right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  return left.pre > right.pre ? 1 : -1;
}

export function compareReleaseDates(a, b) {
  const left = Date.parse(a?.date || '') || 0;
  const right = Date.parse(b?.date || '') || 0;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function normalizeRelease(release) {
  const source = release && typeof release === 'object' ? release : {};
  const result = {
    version: normalizeVersion(source.version),
    date: typeof source.date === 'string' ? source.date : '',
    title: typeof source.title === 'string' ? source.title : '',
    summary: typeof source.summary === 'string' ? source.summary : ''
  };
  for (const key of RELEASE_KEYS) {
    result[key] = Array.isArray(source[key])
      ? source[key].filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
      : [];
  }
  return result;
}

export function sortReleases(releases) {
  const list = Array.isArray(releases) ? releases.map(normalizeRelease).filter((r) => r.version) : [];
  return list.sort((a, b) => {
    const byVersion = compareVersions(a.version, b.version);
    if (byVersion !== 0) return byVersion;
    return compareReleaseDates(a, b);
  });
}

export function latestRelease(releases) {
  const sorted = sortReleases(releases);
  return sorted.length ? sorted[sorted.length - 1] : null;
}

export function findRelease(releases, version) {
  const target = normalizeVersion(version);
  if (!target) return null;
  return (Array.isArray(releases) ? releases : []).map(normalizeRelease).find((r) => r.version === target) || null;
}

export function shouldShowWhatsNew({ currentVersion, lastSeenVersion, releases }) {
  const current = normalizeVersion(currentVersion);
  if (!current) return { show: false, release: null };
  const release = findRelease(releases, current) || latestRelease(releases);
  if (!release) return { show: false, release: null };
  const seen = normalizeVersion(lastSeenVersion);
  if (!seen) return { show: true, release };
  return { show: compareVersions(current, seen) > 0, release };
}

export function hasUnreadUpdates(releases, lastSeenVersion) {
  const latest = latestRelease(releases);
  if (!latest) return false;
  const seen = normalizeVersion(lastSeenVersion);
  if (!seen) return true;
  return compareVersions(latest.version, seen) > 0;
}


export function markSeenPatch(version) {
  return { updates: { lastSeenVersion: normalizeVersion(version) } };
}
