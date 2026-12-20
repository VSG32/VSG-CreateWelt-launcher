const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  compareVersions,
  canonicalize,
  verifyManifestSignature,
  signManifest,
  evaluateUpdate,
  verifyFileSha256
} = require('../src/main/update');

const pair = crypto.generateKeyPairSync('ed25519');
const privatePem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
const spki = pair.publicKey.export({ type: 'spki', format: 'der' });
const publicB64 = spki.subarray(spki.length - 32).toString('base64');

function signed(manifest) {
  return { ...manifest, signature: signManifest(manifest, privatePem) };
}

test('compareVersions: semver сравнение', () => {
  assert.equal(compareVersions('1.1.0', '1.1.1'), -1);
  assert.equal(compareVersions('1.2.0', '1.1.9'), 1);
  assert.equal(compareVersions('1.1.1', '1.1.1'), 0);
  assert.equal(compareVersions('v1.1.1', '1.1.1'), 0);
  assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
  assert.equal(compareVersions('1.1.1-beta', '1.1.1'), -1);
});

test('canonicalize: стабильный порядок ключей', () => {
  assert.equal(canonicalize({ b: 2, a: 1 }), canonicalize({ a: 1, b: 2 }));
  assert.equal(canonicalize({ a: [1, { z: 1, y: 2 }] }), '{"a":[1,{"y":2,"z":1}]}');
});

test('подпись latest.json: валидная и битая', () => {
  const manifest = signed({ version: '1.1.1', min_required: '1.0.0', mandatory: false });
  assert.equal(verifyManifestSignature(manifest, publicB64), true);
  assert.equal(verifyManifestSignature({ ...manifest, version: '9.9.9' }, publicB64), false);
  const bad = { ...manifest, signature: Buffer.alloc(64).toString('base64') };
  assert.equal(verifyManifestSignature(bad, publicB64), false);
});

test('негативный тест: битый signature → обновление игнорируется', () => {
  const manifest = signed({ version: '9.9.9', min_required: '1.0.0', mandatory: true });
  const result = evaluateUpdate({ ...manifest, signature: Buffer.alloc(64).toString('base64') }, '1.1.0', publicB64);
  assert.equal(result.ignored, true);
  assert.equal(result.reason, 'signature');
  assert.equal(result.updateAvailable, false);
  assert.equal(result.blockPlay, false);
});

test('обычное обновление не блокирует игру', () => {
  const manifest = signed({ version: '1.1.1', min_required: '1.0.0', mandatory: false, notes: 'fix' });
  const result = evaluateUpdate(manifest, '1.1.0', publicB64);
  assert.equal(result.updateAvailable, true);
  assert.equal(result.blockPlay, false);
  assert.equal(result.bannerKind, 'info');
  assert.equal(result.latest, '1.1.1');
});

test('integration: latest.json version=9.9.9 mandatory=true → красный баннер и игра запрещена', () => {
  const manifest = signed({ version: '9.9.9', min_required: '1.0.0', mandatory: true });
  const result = evaluateUpdate(manifest, '1.1.1', publicB64);
  assert.equal(result.updateAvailable, true);
  assert.equal(result.blockPlay, true);
  assert.equal(result.bannerKind, 'danger');
  assert.equal(result.mandatory, true);
});

test('min_required выше текущей версии блокирует игру', () => {
  const manifest = signed({ version: '1.1.2', min_required: '2.0.0', mandatory: false });
  const result = evaluateUpdate(manifest, '1.1.1', publicB64);
  assert.equal(result.blockPlay, true);
  assert.equal(result.bannerKind, 'danger');
});

test('актуальная версия: обновления нет', () => {
  const manifest = signed({ version: '1.1.1', min_required: '1.0.0', mandatory: false });
  const result = evaluateUpdate(manifest, '1.1.1', publicB64);
  assert.equal(result.updateAvailable, false);
  assert.equal(result.blockPlay, false);
  assert.equal(result.bannerKind, 'none');
});

test('негативный тест: неверный sha256 файла не проходит проверку', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-update-'));
  const file = path.join(dir, 'installer.exe');
  fs.writeFileSync(file, 'payload');
  const good = crypto.createHash('sha256').update('payload').digest('hex');
  assert.equal(await verifyFileSha256(file, good), true);
  assert.equal(await verifyFileSha256(file, 'deadbeef'), false);
});

test('обязательный релиз не блокирует уже обновлённый лаунчер', () => {
  const manifest = signed({ version: '1.5.5', mandatory: true });
  for (const version of ['1.5.5', '1.6.0']) {
    assert.equal(evaluateUpdate(manifest, version, publicB64).blockPlay, false);
  }
});

test('portable обновляет исходный exe, установленный клиент выбирает NSIS', () => {
  const { installation } = require('../src/main/update');
  assert.deepEqual(installation('temp.exe', { PORTABLE_EXECUTABLE_FILE: 'my launcher.exe' }),
    { kind: 'portable', target: 'my launcher.exe' });
  assert.deepEqual(installation('installed.exe', {}), { kind: 'installer', target: 'installed.exe' });
});

test('источник обновлений понимает адрес GitHub, owner/repo и отдельный манифест', () => {
  const { manifestUrl } = require('../src/main/github');
  const target = 'https://github.com/Test/Launcher/releases/latest/download/latest.json';
  for (const url of ['Test/Launcher', 'https://github.com/Test/Launcher.git', 'https://github.com/Test/Launcher/releases/latest']) {
    assert.equal(manifestUrl({ update: { url } }), target);
  }
  assert.equal(manifestUrl({ updates: { github_repo: 'Test/Launcher' } }), target);
  assert.equal(manifestUrl({}, 'https://updates.test/latest.json'), 'https://updates.test/latest.json');
});

test('GitHub API возвращает latest.json при недоступности прямой ссылки', async t => {
  const { releaseJson } = require('../src/main/github');
  const manifest = signed({ version: '1.5.5' });
  const calls = [];
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls.push(url);
    if (calls.length === 1) return new Response('', { status: 503 });
    if (calls.length === 2) return Response.json({ assets: [{ name: 'latest.json', id: 21 }] });
    assert.equal(opts.headers.Accept, 'application/octet-stream');
    return Response.json(manifest);
  });
  const data = await releaseJson('https://github.com/Test/Launcher/releases/latest/download/latest.json');
  assert.equal(calls[2], 'https://api.github.com/repos/Test/Launcher/releases/assets/21');
  assert.equal(evaluateUpdate(data, '1.5.4', publicB64).updateAvailable, true);
});
