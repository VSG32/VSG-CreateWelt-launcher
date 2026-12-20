const fs = require('fs');
const path = require('path');
const { hashFile } = require('./http');
const { compareVersions } = require('./update');

const FILE = /^vsg-cosmetics-(\d+\.\d+\.\d+)\.jar$/i;

// Only upgrade the bundled client mod. Keep user mods, disabled mods and configs intact.
async function upgradeCosmetics(gameDir, bundle, bundledList, writeJson) {
  const listPath = path.join(gameDir, 'modlist.json');
  const mods = path.join(gameDir, 'mods');
  if (!fs.existsSync(listPath) || !fs.existsSync(mods)) return false;
  let list;
  try { list = JSON.parse(fs.readFileSync(listPath, 'utf8')); } catch { return false; }
  const next = bundledList.mods.find(m => FILE.test(m.filename));
  if (!next || !Array.isArray(list?.mods)) return false;
  const index = list.mods.findIndex(m => FILE.test(m.filename));
  const previous = list.mods[index];
  const installed = fs.readdirSync(mods).filter(f => /^vsg-cosmetics-.*\.jar(?:\.disabled)?$/i.test(f));
  if (previous) {
    if (previous.enabled === false || previous.source !== 'bundled' ||
        installed.length !== 1 || installed[0] !== previous.filename ||
        compareVersions(next.filename.match(FILE)[1], previous.filename.match(FILE)[1]) <= 0) return false;
    if (await hashFile(path.join(mods, previous.filename), 'sha1') !== previous.sha1) return false;
  } else if (installed.length || list.name !== 'CreateWelt' || !list.mods.some(m => m.source === 'bundled')) {
    return false;
  }
  const source = path.join(bundle, 'mods', next.filename);
  const target = path.join(mods, next.filename);
  const backup = path.join(gameDir, 'backup', 'cosmetics-' + Date.now());
  const old = previous && path.join(mods, previous.filename);
  const saved = previous && path.join(backup, previous.filename);
  fs.mkdirSync(backup, { recursive: true });
  fs.copyFileSync(listPath, path.join(backup, 'modlist.json'));
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  try {
    if (await hashFile(target, 'sha1') !== next.sha1) throw Error('Повреждён файл VSG-Cosmetics.');
    if (previous) {
      fs.renameSync(old, saved);
      list.mods[index] = next;
    } else {
      list.mods.push(next);
    }
    writeJson(listPath, list);
    return true;
  } catch (error) {
    fs.unlinkSync(target);
    if (previous && fs.existsSync(saved)) fs.renameSync(saved, old);
    throw error;
  }
}

module.exports = { upgradeCosmetics };
