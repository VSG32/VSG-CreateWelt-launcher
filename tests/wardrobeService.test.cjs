const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('сервис привязывает код к нику, сохраняет профиль и позволяет убрать образ', async t => {
  const { createService, issue } = await import('../services/cosmetics/server.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-service-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  let server;
  async function start() {
    server = createService(dir);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return 'http://127.0.0.1:' + server.address().port + '/cosmetics.json';
  }
  let url = await start();
  t.after(() => server.close());
  const code = issue(dir, 'Builder');
  const put = async (nick, items, key = code) => (await fetch(url, {
    method: 'PUT', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({nick, items})
  })).status;
  const get = () => fetch(url).then(r => r.json());
  const items = ['wings_void', 'hat_crown', 'aura_cyan'];
  assert.equal(await put('Builder', items), 200);
  assert.equal(await put('Other', items), 403);
  assert.equal(await put('Builder', ['wings_angel','wings_void']), 400);
  assert.equal(await put('Builder', ['other']), 400);
  assert.deepEqual(await get(), {players:{builder:items}});
  await new Promise(resolve => server.close(resolve));
  url = await start();
  assert.deepEqual(await get(), {players:{builder:items}});
  const updated = issue(dir, 'Builder');
  assert.equal(await put('builder', []), 403);
  assert.equal(await put('builder', [], updated), 200);
  assert.deepEqual(await get(), {players:{}});
});

test('атласы и грани крыльев соответствуют новой модели', () => {
  const assets = path.join(__dirname, '../src/renderer/src/assets/cosmetics');
  const crown = fs.readFileSync(path.join(assets, 'crown.png'));
  assert.equal(crown.readUInt32BE(16), 128);
  const angel = require(path.join(assets, 'wings_angel.geo.json')).geometry['minecraft:geometry'][0].bones;
  for (const [name, end] of [['wing_left_2', 'west'], ['wing_right_2', 'east']]) {
    const {uv} = angel.find(b => b.name === name).cubes[0];
    assert.ok(uv.north && uv.south && !uv[end]);
  }
  const bones = require(path.join(assets, 'wings_violet.geo.json'))['minecraft:geometry'][0].bones;
  for (const {cubes} of bones.filter(b => b.cubes.length)) {
    assert.equal(cubes.length, 2);
    assert.ok(Math.abs(cubes[1].uv.south.uv_size[0]) === 17);
    assert.ok(cubes[0].origin[2] > 2);
  }
});
