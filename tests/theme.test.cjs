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
  assert.match(component, /createHalo|createWings|createHat|createAura/);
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
  assert.match(component, /PlaneGeometry/);
  assert.match(component, /PCFSoftShadowMap/);
  assert.match(component, /CylinderGeometry/);
  assert.match(component, /skin3d-shell/);
});
test('v1.5.3: 2D-косметика с текстурами из референса и DoubleSide', () => {
  const assets = path.join(root, 'src', 'renderer', 'src', 'assets', 'cosmetics');
  for (const name of ['halo.png', 'wings.png', 'aura.png']) {
    const bytes = fs.readFileSync(path.join(assets, name));
    assert.equal(bytes.readUInt32BE(16), 160);
    assert.equal(bytes.readUInt32BE(20), 160);
  }
  const crown = fs.readFileSync(path.join(assets, 'crown.png'));
  assert.ok([64, 160].includes(crown.readUInt32BE(16)));
  const component = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'components', 'SkinViewer3D.jsx'), 'utf8');
  assert.match(component, /PlaneGeometry/);
  assert.match(component, /THREE\.DoubleSide/);
  assert.match(component, /THREE\.NearestFilter/);
  assert.match(component, /THREE\.AdditiveBlending/);
  assert.doesNotMatch(component, /ExtrudeGeometry/);
  const renderer = fs.readFileSync(path.join(root, 'mods-src', 'vsg-cosmetics', 'src', 'main', 'java', 'ru', 'vsg', 'cosmetics', 'ReferenceCosmetics.java'), 'utf8');
  assert.match(renderer, /entityTranslucentEmissive/);
  assert.match(renderer, /textures\/cosmetic\/wings_demon\.png/);
  assert.match(renderer, /textures\/cosmetic\/crown\.png/);
  assert.ok(fs.existsSync(path.join(root, 'mods-src', 'vsg-cosmetics', 'src', 'main', 'resources', 'assets', 'vsgcosmetics', 'textures', 'cosmetic', 'aura.png')));
});
test('v1.5.4: реальные Bedrock-модели и текстуры из референса', () => {
  const assets = path.join(root, 'src', 'renderer', 'src', 'assets', 'cosmetics');
  for (const name of ['wings_demon.geo.json', 'wings_violet.geo.json', 'crown.geo.json', 'wings_demon.png', 'crown.png']) {
    const file = path.join(assets, name);
    assert.ok(fs.existsSync(file), `${name} missing`);
    assert.ok(fs.statSync(file).size > 100, `${name} empty`);
  }
  const component = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'components', 'SkinViewer3D.jsx'), 'utf8');
  assert.match(component, /readCosmeticMesh/);
  assert.match(component, /wings_demon\.geo\.json/);
  assert.match(component, /wings_violet\.geo\.json/);
  assert.match(component, /crown\.geo\.json/);
  assert.doesNotMatch(component, /ExtrudeGeometry/);
  const mod = fs.readFileSync(path.join(root, 'mods-src', 'vsg-cosmetics', 'src', 'main', 'java', 'ru', 'vsg', 'cosmetics', 'ReferenceCosmetics.java'), 'utf8');
  assert.match(mod, /minecraft:geometry/);
  assert.match(mod, /wings_demon/);
  assert.ok(fs.existsSync(path.join(root, 'mods-src', 'vsg-cosmetics', 'src', 'main', 'resources', 'assets', 'vsgcosmetics', 'cosmetics', 'wings_demon.geo.json')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'cosmetics-transfer.md')));
});