const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');

const root = path.join(__dirname, '..');
const modpack = path.join(root, '..', 'VSG-CreateWelt-modpack', 'mods');
const hasModpack = fs.existsSync(modpack);

function readZipEntry(file, entryName) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      let found = null;
      zip.on('entry', (entry) => {
        if (entry.fileName === entryName) {
          found = entry;
          zip.openReadStream(entry, (streamErr, stream) => {
            if (streamErr) return reject(streamErr);
            const chunks = [];
            stream.on('data', (chunk) => chunks.push(chunk));
            stream.on('end', () => {
              zip.close();
              resolve(Buffer.concat(chunks).toString('utf8'));
            });
            stream.on('error', reject);
          });
        } else {
          zip.readEntry();
        }
      });
      zip.on('end', () => {
        if (!found) resolve('');
      });
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

function findFile(pattern) {
  return fs.readdirSync(modpack).find((name) => pattern.test(name)) || '';
}

test('modpack: совместимый shader-набор и клиентские моды', { skip: !hasModpack && 'VSG-CreateWelt-modpack не найден' }, async () => {
  const sable = findFile(/^sable-neoforge-.*\.jar$/i);
  const sodium = findFile(/^sodium-neoforge-.*\.jar$/i);
  const iris = findFile(/^iris-neoforge-.*\.jar$/i);
  const csl = findFile(/^CustomSkinLoader_Universal-.*\.jar$/i);
  const cosmetics = findFile(/^vsg-cosmetics-.*\.jar$/i);
  assert.ok(sable, 'Sable jar missing');
  assert.ok(sodium, 'Sodium jar missing');
  assert.ok(iris, 'Iris jar missing');
  assert.ok(csl, 'CustomSkinLoader jar missing');
  assert.ok(cosmetics, 'VSG-Cosmetics jar missing');
  assert.match(sodium, /0\.8\.14/);
  assert.match(iris, /1\.8\.14/);

  const metadata = JSON.parse(await readZipEntry(path.join(modpack, sable), 'META-INF/jarjar/metadata.json'));
  const veil = metadata.jars.find((jar) => /veil/i.test(jar.identifier.artifact));
  assert.ok(veil, 'nested Veil not found');
  assert.match(veil.path, /4\.6\.0/);
  assert.doesNotMatch(veil.path, /4\.3\.2/);

  const sodiumToml = await readZipEntry(path.join(modpack, sodium), 'META-INF/neoforge.mods.toml');
  assert.match(sodiumToml, /modId = "sodium"/);
  assert.match(sodiumToml, /version = "0\.8\.14/);

  const cosmeticsToml = await readZipEntry(path.join(modpack, cosmetics), 'META-INF/neoforge.mods.toml');
  assert.match(cosmeticsToml, /modId="vsgcosmetics"/);
});
