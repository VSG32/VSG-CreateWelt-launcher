const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { upgradeCosmetics } = require('../src/main/cosmeticUpgrade');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vsg-upgrade-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pack = path.join(dir,'bundle');
  fs.mkdirSync(path.join(dir, 'mods'));
  fs.mkdirSync(path.join(pack, 'mods'), { recursive: true });
  const jar = (base, version) => {
    const filename = 'vsg-cosmetics-' + version + '.jar';
    fs.writeFileSync(path.join(base, 'mods', filename), version);
    return { filename, source: 'bundled', enabled: true, sha1: crypto.createHash('sha1').update(version).digest('hex') };
  };
  const old = jar(dir, '1.0.2');
  const next = jar(pack, '1.0.3');
  const listPath = path.join(dir, 'modlist.json');
  const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data));
  write(listPath, { name: 'CreateWelt', mods: [old, { filename: 'custom.jar' }] });
  const upgrade = (save = write) => upgradeCosmetics(dir, pack, { mods: [next] }, save);
  return { dir, old, next, listPath, upgrade };
}

test('обновление мода сохраняет пользовательский список и резервную копию', async t => {
  const { dir, next, listPath, upgrade } = fixture(t);
  assert.equal(await upgrade(), true);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'mods')), [next.filename]);
  assert.deepEqual(JSON.parse(fs.readFileSync(listPath)).mods, [next, { filename: 'custom.jar' }]);
  assert.equal(fs.readdirSync(path.join(dir, 'backup')).length, 1);
  assert.equal(await upgrade(), false);
});

test('откат при ошибке записи и защита изменённого JAR', async t => {
  const { dir, old, upgrade } = fixture(t);
  await assert.rejects(upgrade(() => { throw Error('write failed'); }), /write failed/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'mods')), [old.filename]);
  fs.writeFileSync(path.join(dir, 'mods', old.filename), 'custom');
  assert.equal(await upgrade(), false);
});
