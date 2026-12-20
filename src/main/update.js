const crypto = require('crypto');
const fs = require('fs');

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function normalizeVersion(value) {
  return String(value || '').trim().replace(/^v/i, '');
}

function compareVersions(a, b) {
  const parse = (value) => {
    const raw = normalizeVersion(value);
    const [main, pre] = raw.split('-', 2);
    const parts = main.split('.').map((p) => {
      const n = parseInt(p.replace(/[^\d].*$/, ''), 10);
      return Number.isFinite(n) ? n : 0;
    });
    return { parts, pre: pre || '' };
  };
  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.parts.length, right.parts.length);
  for (let i = 0; i < len; i += 1) {
    const d = (left.parts[i] || 0) - (right.parts[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  if (left.pre === right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  return left.pre > right.pre ? 1 : -1;
}

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function manifestSigningBytes(manifest) {
  const clone = { ...manifest };
  delete clone.signature;
  return Buffer.from(canonicalize(clone), 'utf8');
}

function publicKeyObject(publicKeyB64) {
  const raw = Buffer.from(publicKeyB64, 'base64');
  return crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki'
  });
}

function getEmbeddedPublicKey() {
  try {
    return require('./keys').PUBLIC_KEY_B64;
  } catch {
    return '';
  }
}

function verifyManifestSignature(manifest, publicKeyB64 = getEmbeddedPublicKey()) {
  if (!manifest || typeof manifest !== 'object' || !manifest.signature || !publicKeyB64) return false;
  try {
    const sig = Buffer.from(String(manifest.signature), 'base64');
    if (sig.length !== 64) return false;
    return crypto.verify(null, manifestSigningBytes(manifest), publicKeyObject(publicKeyB64), sig);
  } catch {
    return false;
  }
}

function signManifest(manifest, privateKeyPem) {
  const key = crypto.createPrivateKey(privateKeyPem);
  const clone = { ...manifest };
  delete clone.signature;
  return crypto.sign(null, Buffer.from(canonicalize(clone), 'utf8'), key).toString('base64');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function verifyFileSha256(file, expected) {
  if (!expected) return false;
  return new Promise((resolve) => {
    try {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(file);
      stream.on('error', () => resolve(false));
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase() === String(expected).toLowerCase()));
    } catch {
      resolve(false);
    }
  });
}

function evaluateUpdate(manifest, currentVersion, publicKeyB64) {
  const current = normalizeVersion(currentVersion);
  const base = {
    enabled: true,
    ignored: false,
    current,
    latest: '',
    updateAvailable: false,
    mandatory: false,
    minRequired: '0.0.0',
    blockPlay: false,
    bannerKind: 'none',
    url: '',
    notes: '',
    channel: '',
    publishedAt: '',
    assets: null
  };
  if (!manifest || typeof manifest !== 'object') {
    return { ...base, ignored: true, reason: 'invalid-manifest', message: 'Некорректный манифест обновления.' };
  }
  if (!verifyManifestSignature(manifest, publicKeyB64)) {
    return { ...base, ignored: true, reason: 'signature', message: 'Подпись манифеста обновления недействительна.' };
  }
  const latest = normalizeVersion(manifest.version || manifest.latest);
  if (!latest) {
    return { ...base, ignored: true, reason: 'version', message: 'В манифесте обновления нет версии.' };
  }
  const minRequired = normalizeVersion(manifest.min_required || '0.0.0') || '0.0.0';
  const mandatory = Boolean(manifest.mandatory);
  const updateAvailable = compareVersions(latest, current) > 0;
  const belowMinimum = compareVersions(current, minRequired) < 0;
  const blockPlay = updateAvailable && (mandatory || belowMinimum);
  return {
    ...base,
    latest,
    updateAvailable,
    mandatory,
    minRequired,
    blockPlay,
    bannerKind: blockPlay ? 'danger' : updateAvailable ? 'info' : 'none',
    url: manifest.url || '',
    notes: manifest.notes || '',
    channel: manifest.channel || '',
    publishedAt: manifest.published_at || '',
    assets: manifest.assets || null
  };
}

function installation(exe, env = process.env) {
  const portablePath = env.PORTABLE_EXECUTABLE_FILE;
  return portablePath
    ? { kind: 'portable', target: portablePath }
    : { kind: 'installer', target: exe };
}

module.exports = {
  installation,
  compareVersions,
  canonicalize,
  manifestSigningBytes,
  verifyManifestSignature,
  signManifest,
  sha256Buffer,
  verifyFileSha256,
  evaluateUpdate,
  getEmbeddedPublicKey
};
