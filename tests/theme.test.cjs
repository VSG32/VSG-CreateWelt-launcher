const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

test('палитра v1.5.0: холодный графит и циан без латуни', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  assert.match(css, /--bg-0:\s*#0b0e14/i);
  assert.match(css, /--bg-1:\s*#11151d/i);
  assert.match(css, /--bg-2:\s*#171c26/i);
  assert.match(css, /--accent:\s*#22d3ee/i);
  assert.match(css, /--accent-soft:\s*#67e8f9/i);
  assert.match(css, /--text:\s*#f1f5f9/i);
  assert.doesNotMatch(css, /#c8965a/i);
  assert.doesNotMatch(css, /rgba\(200,\s*150,\s*90/i);
});

test('кастомный курсор и микроанимации подключены', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  assert.match(css, /cursor:\s*url\('\.\/assets\/cursor\.svg'\)/);
  assert.match(css, /cursor-pointer\.svg/);
  assert.match(css, /@keyframes pageIn/);
  assert.ok(fs.existsSync(path.join(root, 'src', 'renderer', 'src', 'assets', 'cursor.svg')));
  assert.ok(fs.existsSync(path.join(root, 'src', 'renderer', 'src', 'assets', 'cursor-pointer.svg')));
});

test('tailwind-палитра синхронизирована с CSS-переменными', () => {
  const config = fs.readFileSync(path.join(root, 'tailwind.config.js'), 'utf8');
  assert.match(config, /'cw-accent':\s*'#22D3EE'/i);
  assert.match(config, /'cw-accent-soft':\s*'#67E8F9'/i);
  assert.match(config, /'cw-muted':\s*'#94A3B8'/i);
  assert.doesNotMatch(config, /#C8965A/i);
});

test('v1.5.1: секции релизов не используют конфликтующий Tailwind-класс fixed', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  assert.match(css, /\.release-section\.release-fixed/);
  assert.doesNotMatch(css, /\.release-section\.fixed/);
  assert.match(css, /line-height:\s*1\.55/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
});

test('v1.5.1: 3D-превью скина и косметики подключено', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  const component = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'components', 'SkinViewer3D.jsx'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.match(css, /\.skin3d-shell/);
  assert.match(css, /\.cosmetics-layout/);
  assert.match(component, /from 'skinview3d'/);
  assert.match(component, /attachItem/);
  assert.ok(pkg.dependencies.skinview3d);
});
test('v1.5.2: официальный Стив 64×64 вместо процедурной заглушки', () => {
  const skinPath = path.join(root, 'src', 'renderer', 'src', 'assets', 'default-skin.png');
  const bytes = fs.readFileSync(skinPath);
  assert.equal(bytes.readUInt32BE(16), 64);
  assert.equal(bytes.readUInt32BE(20), 64);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'make-default-skin.mjs')), false);
  const component = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'components', 'SkinViewer3D.jsx'), 'utf8');
  assert.match(component, /from '\.\.\/assets\/default-skin\.png'/);
  assert.match(component, /THREE\.Sprite/);
  assert.match(component, /PCFSoftShadowMap/);
  assert.match(component, /CylinderGeometry/);
  assert.match(component, /skin3d-shell/);
});

test('гардероб и мод используют одинаковую геометрию, анимацию и PNG', async t => {
  const { COSMETICS } = await import('../src/shared/cosmetics.mjs');
  const { cosmeticRig, sample } = await import('../src/renderer/src/lib/cosmeticMesh.mjs');
  const output = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vsg-export-'));
  t.after(() => fs.rmSync(output, { recursive: true, force: true }));
  require('node:child_process').execFileSync(process.execPath, [path.join(root, 'scripts/export-cosmetics.mjs'), output]);
  const { items } = JSON.parse(fs.readFileSync(path.join(output, 'wardrobe.json')));
  const assets = path.join(root, 'src/renderer/src/assets/cosmetics');
  for (const { id, model, slot } of COSMETICS) {
    const png = model + '.png';
    assert.deepEqual(fs.readFileSync(path.join(output, 'textures/cosmetic', png)), fs.readFileSync(path.join(assets, png)));
    if (slot === 'aura') continue;
    const source = JSON.parse(fs.readFileSync(path.join(assets, model + '.geo.json')));
    const rig = cosmeticRig(source, slot);
    assert.deepEqual(items[id].rig, rig);
    assert.ok(rig.bones.some(b => b.quads.length));
    for (const [i, bone] of rig.bones.entries()) {
      assert.ok(bone.parent < i);
      assert.ok(bone.offset.every(Number.isFinite));
      for (const quad of bone.quads) assert.ok([...quad.positions, ...quad.uvs].every(Number.isFinite));
    }
  }
  assert.equal(items.wings_neon.rig.bones.reduce((n, b) => n + b.quads.length, 0), 28 * 6);
  assert.deepEqual(items.wings_void.rig.bones.find(b => b.name === 'shoulder_right').rotation, [0, 24, 0]);
  assert.deepEqual(items.wings_cyan.rig.bones.find(b => b.name === 'demon_right').offset, [-2, 3.5, 2]);
  const crown = items.hat_crown.rig.bones[0];
  assert.deepEqual(crown.offset, [0, -8, 0]);
  assert.equal(sample(crown.turn, 1, 1), 0);
  assert.equal(sample(crown.move, 0.5, 1), 0.06);
  assert.equal(items.wings_angel.rig.duration, 2.12);
});
