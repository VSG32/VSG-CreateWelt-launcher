const path = require('path');

function currentOsName() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

function currentArch() {
  return process.arch === 'ia32' ? 'x86' : 'x64';
}

function rulesAllow(rules) {
  if (!rules || !Array.isArray(rules) || rules.length === 0) return true;
  const os = currentOsName();
  const arch = currentArch();
  let allowed = false;
  for (const rule of rules) {
    const action = rule.action === 'allow';
    let matches = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== os) matches = false;
      if (rule.os.arch && rule.os.arch !== arch) matches = false;
      if (rule.os.version) {
        // Rules with a regex OS version are rare; treat as matching Windows.
        if (os !== 'windows') matches = false;
      }
    }
    if (rule.features) {
      for (const [key, value] of Object.entries(rule.features)) {
        if (Boolean(value) !== false) matches = false;
      }
    }
    if (matches) allowed = action;
  }
  return allowed;
}

function mavenParts(name) {
  const parts = name.split(':');
  if (parts.length < 3) return null;
  const [group, artifact, version, classifier] = parts;
  if (classifier) {
    return { group, artifact, version, classifier };
  }
  return { group, artifact, version };
}

function mavenPath(group, artifact, version, classifier, extension = 'jar') {
  const g = group.replace(/\./g, '/');
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${extension}`;
  return `${g}/${artifact}/${version}/${file}`;
}

function libraryPath(lib) {
  if (lib.downloads && lib.downloads.artifact && lib.downloads.artifact.path) {
    return lib.downloads.artifact.path;
  }
  const parts = mavenParts(lib.name || '');
  if (!parts) return null;
  return mavenPath(parts.group, parts.artifact, parts.version, parts.classifier, 'jar');
}

function libraryUrl(lib) {
  if (lib.downloads && lib.downloads.artifact && lib.downloads.artifact.url) {
    return lib.downloads.artifact.url;
  }
  const parts = mavenParts(lib.name || '');
  const base = (lib.url || 'https://libraries.minecraft.net/').replace(/\/?$/, '/');
  if (!parts) return null;
  const p = mavenPath(parts.group, parts.artifact, parts.version, parts.classifier, 'jar');
  return base + p;
}

function libraryHashes(lib) {
  const artifact = lib.downloads && lib.downloads.artifact;
  if (!artifact) return {};
  return { sha1: artifact.sha1 || undefined, size: typeof artifact.size === 'number' ? artifact.size : undefined };
}

function nativesDownloads(lib) {
  const out = [];
  const osKey = currentOsName();
  const classifierKey = lib.natives && lib.natives[osKey];
  if (!classifierKey) return out;
  const classifier = classifierKey.replace('${arch}', process.arch === 'ia32' ? '32' : '64');
  const dl = lib.downloads && lib.downloads.classifiers && lib.downloads.classifiers[classifier];
  if (dl) {
    out.push({ path: dl.path, url: dl.url, sha1: dl.sha1, size: dl.size });
    return out;
  }
  const parts = mavenParts(lib.name || '');
  if (parts) {
    out.push({
      path: mavenPath(parts.group, parts.artifact, parts.version, classifier, 'jar'),
      url: (lib.url || 'https://libraries.minecraft.net/').replace(/\/?$/, '/') +
        mavenPath(parts.group, parts.artifact, parts.version, classifier, 'jar')
    });
  }
  return out;
}

function mergeVersions(parent, child) {
  if (!parent) return child;
  if (!child) return parent;
  return {
    ...parent,
    ...child,
    id: child.id || parent.id,
    mainClass: child.mainClass || parent.mainClass,
    assetIndex: child.assetIndex || parent.assetIndex,
    assets: child.assets || parent.assets,
    libraries: [...(parent.libraries || []), ...(child.libraries || [])],
    arguments: {
      game: [...((parent.arguments && parent.arguments.game) || []), ...((child.arguments && child.arguments.game) || [])],
      jvm: [...((parent.arguments && parent.arguments.jvm) || []), ...((child.arguments && child.arguments.jvm) || [])]
    },
    minecraftArguments: child.minecraftArguments || parent.minecraftArguments || '',
    javaVersion: child.javaVersion || parent.javaVersion
  };
}

function substitute(value, placeholders) {
  return String(value).replace(/\$\{([^}]+)\}/g, (full, key) => {
    if (Object.prototype.hasOwnProperty.call(placeholders, key)) return String(placeholders[key]);
    return full;
  });
}

function collectArguments(version, kind, placeholders) {
  const args = [];
  const list = (version.arguments && version.arguments[kind]) || [];
  if (list.length === 0 && kind === 'game' && version.minecraftArguments) {
    return version.minecraftArguments.split(/\s+/).filter(Boolean).map((a) => substitute(a, placeholders));
  }
  for (const entry of list) {
    if (typeof entry === 'string') {
      args.push(substitute(entry, placeholders));
    } else if (entry && typeof entry === 'object') {
      if (rulesAllow(entry.rules)) {
        const value = entry.value;
        if (typeof value === 'string') {
          args.push(substitute(value, placeholders));
        } else if (Array.isArray(value)) {
          for (const v of value) args.push(substitute(v, placeholders));
        }
      }
    }
  }
  return args;
}

function classpathEntries(version, librariesDir, options = {}) {
  const entries = [];
  for (const lib of version.libraries || []) {
    if (!rulesAllow(lib.rules)) continue;
    if (lib.natives && Object.keys(lib.natives).length && !lib.downloads?.artifact) {
      // Natives-only libraries are not part of the classpath.
      continue;
    }
    const rel = libraryPath(lib);
    if (!rel) continue;
    if (options.onlyExisting && !require('fs').existsSync(path.join(librariesDir, rel))) continue;
    entries.push(path.join(librariesDir, rel));
  }
  return entries;
}

module.exports = {
  currentOsName,
  currentArch,
  rulesAllow,
  mavenPath,
  libraryPath,
  libraryUrl,
  libraryHashes,
  nativesDownloads,
  mergeVersions,
  substitute,
  collectArguments,
  classpathEntries
};
