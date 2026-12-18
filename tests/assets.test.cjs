const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tokenizeArgs } = require('../src/main/argsutil');

test('tokenizeArgs разбирает кавычки и пробелы', () => {
  assert.deepEqual(tokenizeArgs('-Xmx4G -Dfoo="a b" \'x y\''), ['-Xmx4G', '-Dfoo=a b', 'x y']);
  assert.deepEqual(tokenizeArgs(''), []);
  assert.deepEqual(tokenizeArgs('   '), []);
});

test('blocklist: не менее 50 записей и корректная схема', () => {
  const file = path.join(__dirname, '..', 'resources', 'anticheat', 'blocklist.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(Array.isArray(data.entries));
  assert.ok(data.entries.length >= 50, `entries=${data.entries.length}`);
  const required = ['sha256', 'sha1', 'filename', 'modid', 'platform', 'version', 'category', 'reason', 'severity'];
  for (const entry of data.entries) {
    for (const key of required) assert.ok(key in entry, `missing ${key} in ${JSON.stringify(entry)}`);
    assert.ok(['critical', 'warning'].includes(entry.severity));
    assert.ok(entry.category && entry.reason && entry.filename);
  }
  const categories = new Set(data.entries.map((e) => e.category));
  for (const cat of ['xray', 'killaura', 'aimbot', 'fly', 'nuker', 'esp', 'scaffold', 'baritone', 'client', 'bypass', 'crash', 'exploit', 'macro']) {
    assert.ok(categories.has(cat), `category ${cat} missing`);
  }
});

test('modlist: содержит моды и валидные поля', () => {
  const file = path.join(__dirname, '..', 'resources', 'modpack', 'modlist.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(data.minecraft, '1.21.1');
  assert.equal(data.loader, 'neoforge');
  assert.ok(data.mods.length >= 40, `mods=${data.mods.length}`);
  for (const mod of data.mods) {
    assert.match(mod.filename, /\.jar$/i);
    assert.match(mod.sha1, /^[0-9a-f]{40}$/);
    assert.ok(mod.size > 0);
  }
});

test('anticheat manifest подписан и хэш совпадает с exe', () => {
  const dir = path.join(__dirname, '..', 'resources', 'anticheat');
  const manifestPath = path.join(dir, 'anticheat.json');
  if (!fs.existsSync(manifestPath)) return;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const crypto = require('crypto');
  const exe = fs.readFileSync(path.join(dir, 'VSG-Anticheat.exe'));
  const hash = crypto.createHash('sha256').update(exe).digest('hex');
  assert.equal(hash, manifest.sha256);
  const { verifyDetached } = require('../src/main/crypto');
  assert.equal(verifyDetached(exe, manifest.signature), true);
});
