const fs = require('fs');
const path = require('path');
const { hashFile } = require('./http');
const { compareVersions } = require('./update');

const MODULES = ['vsg-cosmetics', 'vsg-menu'];

// Only upgrade the bundled client mod. Keep user mods, disabled mods and configs intact.
async function upgradeCosmetics(gameDir, bundle, bundledList, writeJson) {
  if (bundledList.mods.some(m => /^vsg-menu-/.test(m.filename))) {
    const config = path.join(gameDir, 'config', 'fml.toml');
    const template = path.join(bundle, 'config', 'fml.toml');
    if (fs.existsSync(template) && fs.existsSync(path.join(gameDir, 'modlist.json'))) {
      fs.mkdirSync(path.dirname(config), { recursive: true });
      if (!fs.existsSync(config)) fs.copyFileSync(template, config);
      else {
        const old = fs.readFileSync(config, 'utf8');
        const next = old.replace(/^maxThreads[ \t]*=[ \t]*-1(?=\s*(?:#|$))/m, 'maxThreads = 1');
        if (next !== old) {
          fs.mkdirSync(path.join(gameDir, 'backup'), { recursive: true });
          fs.copyFileSync(config, path.join(gameDir, 'backup', 'fml-' + Date.now() + '.toml'));
          fs.writeFileSync(config, next);
        }
      }
    }
  }
  let changed = await repairSable(gameDir, bundle, bundledList, writeJson);
  if (await updateSupplement(gameDir, bundle, bundledList, writeJson)) changed = true;
  for (const name of MODULES) {
    if (await upgradeClientMod(gameDir, bundle, bundledList, writeJson, name)) changed = true;
  }
  return changed;
}

// 1.1.3 was repacked on Windows with backslashes in ZIP entries. Only replace
// the exact broken build, even if an older modlist still records the original JAR.
async function repairSable(gameDir, bundle, bundledList, writeJson) {
  const name = 'sable-neoforge-1.21.1-2.0.6.jar';
  const next = bundledList.mods.find(m => m.filename === name);
  const target = path.join(gameDir, 'mods', name);
  const listPath = path.join(gameDir, 'modlist.json');
  if (!next || !fs.existsSync(listPath) || !fs.existsSync(target)) return false;
  if (fs.statSync(target).size !== 12968419 ||
      await hashFile(target, 'sha256') !== 'c7bf043ef35a6dfea0e18681c1f4d58873b782402bf9e1b9677fc53288963556') return false;
  const list = JSON.parse(fs.readFileSync(listPath, 'utf8'));
  const index = list.mods.findIndex(m => m.filename === name && m.source === 'bundled' && m.enabled !== false);
  if (index < 0) return false;
  const source = path.join(bundle, 'mods', name);
  const backup = path.join(gameDir, 'backup', 'sable-' + Date.now());
  fs.mkdirSync(backup, { recursive: true });
  const staging = path.join(backup, 'fixed.jar');
  fs.copyFileSync(source, staging);
  if (await hashFile(staging, 'sha1') !== next.sha1) throw Error('Повреждён комплект Sable.');
  fs.copyFileSync(listPath, path.join(backup, 'modlist.json'));
  fs.copyFileSync(target, path.join(backup, name));
  fs.renameSync(staging, target);
  try {
    list.mods[index] = next;
    writeJson(listPath, list);
    return true;
  } catch (error) {
    fs.copyFileSync(path.join(backup, name), target);
    throw error;
  }
}

async function upgradeClientMod(gameDir, bundle, bundledList, writeJson, name) {
  const FILE = new RegExp('^' + name + '-(\\d+\\.\\d+\\.\\d+)\\.jar$', 'i');
  const listPath = path.join(gameDir, 'modlist.json');
  const mods = path.join(gameDir, 'mods');
  if (!fs.existsSync(listPath) || !fs.existsSync(mods)) return false;
  let list;
  try { list = JSON.parse(fs.readFileSync(listPath, 'utf8')); } catch { return false; }
  const next = bundledList.mods.find(m => FILE.test(m.filename));
  if (!next || !Array.isArray(list?.mods)) return false;
  const index = list.mods.findIndex(m => FILE.test(m.filename));
  const previous = list.mods[index];
  const installed = fs.readdirSync(mods).filter(f => f.toLowerCase().startsWith(name + '-') && /\.jar(?:\.disabled)?$/i.test(f));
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
  const backup = path.join(gameDir, 'backup', name + '-' + Date.now());
  const old = previous && path.join(mods, previous.filename);
  const saved = previous && path.join(backup, previous.filename);
  fs.mkdirSync(backup, { recursive: true });
  fs.copyFileSync(listPath, path.join(backup, 'modlist.json'));
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  try {
    if (await hashFile(target, 'sha1') !== next.sha1) throw Error('Повреждён файл ' + next.filename);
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

// Do not remove manually installed extras. Retire only the exact bundled versions
// no longer included in the client-only supplement.
const RETIRED = new Set([
  'fa2576297c7bd12b28aa7070e8141792bd66da4c',
  '9563692efb708b6b568df27a01ec52f6311928ef',
  '394ceee6751bb4139972337828d6b2fb61272a85',
  'e5b9c7e6a7856302c6b078255e6b90b5cc1ec0b0'
]);

async function updateSupplement(gameDir, bundle, bundledList, writeJson) {
  const listPath = path.join(gameDir, 'modlist.json');
  const mods = path.join(gameDir, 'mods');
  if (!fs.existsSync(listPath) || !fs.existsSync(mods)) return false;
  let list;
  try { list = JSON.parse(fs.readFileSync(listPath, 'utf8')); } catch { return false; }
  if (list?.name !== 'CreateWelt' || !Array.isArray(list.mods) || !list.mods.some(m => m.source === 'bundled')) return false;
  const loader = bundledList.mods.find(m => m.filename === 'CustomSkinLoader_Universal-15.2.jar');
  const addLoader = loader && !fs.readdirSync(mods).some(f => /^customskinloader/i.test(f))
    && !list.mods.some(m => /^customskinloader/i.test(m.filename));
  const retired = [];
  for (const mod of list.mods) {
    if (mod.source !== 'bundled' || !RETIRED.has(mod.sha1) || mod.enabled === false ||
        !/^(?:Clumps-|ferritecore-|modernfix-|saturn-)[\w.+-]+\.jar$/i.test(mod.filename)) continue;
    const file = path.join(mods, mod.filename);
    if (fs.existsSync(file) && await hashFile(file, 'sha1') === mod.sha1) retired.push(mod);
  }
  if (!retired.length && !addLoader) return false;
  const backup = path.join(gameDir, 'backup', 'supplement-' + Date.now());
  fs.mkdirSync(backup, { recursive: true });
  fs.copyFileSync(listPath, path.join(backup, 'modlist.json'));
  const moved = [];
  let installed;
  try {
    for (const mod of retired) {
      const file = path.join(mods, mod.filename);
      const saved = path.join(backup, mod.filename);
      fs.renameSync(file, saved);
      moved.push({ saved, file });
    }
    list.mods = list.mods.filter(m => !retired.includes(m));
    if (addLoader) {
      const dest = path.join(mods, loader.filename);
      fs.copyFileSync(path.join(bundle, 'mods', loader.filename), dest, fs.constants.COPYFILE_EXCL);
      installed = dest;
      if (await hashFile(dest, 'sha1') !== loader.sha1) throw Error('Повреждён комплект CustomSkinLoader.');
      list.mods.push(loader);
    }
    writeJson(listPath, list);
    return true;
  } catch (error) {
    if (installed) fs.unlinkSync(installed);
    for (const { saved, file } of moved) fs.renameSync(saved, file);
    throw error;
  }
}

module.exports = { upgradeCosmetics };
