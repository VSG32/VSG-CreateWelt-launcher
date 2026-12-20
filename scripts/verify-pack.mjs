import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import yauzl from 'yauzl';

const dir = path.resolve('resources/modpack');
const list = JSON.parse(fs.readFileSync(path.join(dir, 'modlist.json')));
const files = fs.readdirSync(path.join(dir, 'mods')).filter(f => f.endsWith('.jar'));
const sha = (file, algo) => crypto.createHash(algo).update(fs.readFileSync(file)).digest('hex');
assert.deepEqual(files.sort(), list.mods.map(m => m.filename).sort());
for (const mod of list.mods) {
  const file = path.join(dir, 'mods', mod.filename);
  assert.equal(sha(file, 'sha1'), mod.sha1, mod.filename);
  assert.equal(fs.statSync(file).size, mod.size);
}

async function entries(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, strictFileNames: true }, (error, zip) => {
      if (error) return reject(error);
      const names = new Set();
      zip.on('error', reject);
      zip.on('entry', entry => {
        names.add(entry.fileName);
        zip.readEntry();
      });
      zip.on('end', () => resolve(names));
      zip.readEntry();
    });
  });
}
const sable = 'sable-neoforge-1.21.1-2.0.6.jar';
const names = await entries(path.join(dir, 'mods', sable));
assert.ok(names.has('META-INF/neoforge.mods.toml') && names.has('META-INF/jarjar/veil-neoforge-1.21.1-4.6.0.jar'));
const baseline = path.resolve('..', 'моды');
if (fs.existsSync(baseline)) {
  const original = fs.readdirSync(baseline).filter(f => f.endsWith('.jar'));
  for (const name of original) {
    if (/^vsg-cosmetics-/.test(name)) {
      assert.equal(files.filter(f => /^vsg-cosmetics-/.test(f)).length, 1);
      continue;
    }
    const before = sha(path.join(baseline, name), 'sha256');
    const after = sha(path.join(dir, 'mods', name), 'sha256');
    if (name === sable && before === 'c7bf043ef35a6dfea0e18681c1f4d58873b782402bf9e1b9677fc53288963556') {
      assert.equal(after, '178ce919af6fdf36d334ff77a2ad566eef674340763e3bef7d02b720c099ca8b');
    } else assert.equal(before, after, name);
  }
  for (const added of files.filter(f => !original.includes(f))) {
    assert.match(added, /^(?:BadOptimizations-|entityculling-|ImmediatelyFast-|vsg-menu-|vsg-cosmetics-)/i);
  }
}
console.log('Verified', files.length, 'mods, pack', list.pack_version);
