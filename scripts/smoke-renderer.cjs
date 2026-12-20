// Run with electron after npm run build:renderer. Never use an existing player profile.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'dist', 'smoke');
fs.mkdirSync(dir, { recursive: true });
const profile = fs.mkdtempSync(path.join(dir, 'profile-'));
app.setPath('appData', profile);
app.setPath('userData', profile);
app.setVersion(require('../package.json').version);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
app.whenReady().then(async () => {
  const { paths, ensureAllDirs } = require('../src/main/paths');
  assert.equal(path.dirname(paths.data), profile);
  ensureAllDirs();
  const { patchSettings, writeJsonAtomic } = require('../src/main/store');
  patchSettings({ installed: true, ui: { backgroundMode: 'fixed', background: 'OIG3.jpeg', splashSeen: true },
    updates: { lastSeenVersion: app.getVersion() }, boost: { askApplied: true }, cosmetics: { endpoint: '' } });
  writeJsonAtomic(paths.accountsJson, { accounts: [{ nick: 'Builder' }], active: 'Builder' });
  const ipc = require('../src/main/ipc');
  ipc.registerIpc();
  const win = new BrowserWindow({ show: false, width: 1280, height: 800, frame: false,
    webPreferences: { backgroundThrottling: false, sandbox: false, preload: path.join(root,'electron/preload.js') } });
  ipc.setMainWindow(win);
  const wc = win.webContents;
  const js = code => wc.executeJavaScript(code);
  const click = async selector => {
    await js('document.querySelector(' + JSON.stringify(selector) + ').click()');
    await wait(350);
  };
  const shot = async name => {
    await wc.capturePage();
    await wait(600);
    const png = await wc.capturePage();
    assert.ok(!png.isEmpty());
    fs.writeFileSync(path.join(dir, name + '.png'), png.toPNG());
  };
  wc.on('console-message', (_, level, message) => { if (level > 1) console.log(message.slice(0, 300)); });
  const bundle = process.argv.includes('--packed') ? path.join(root, 'dist/win-unpacked/resources/app.asar') : root;
  await win.loadFile(path.join(bundle, 'dist/renderer/index.html'));
  await wait(2100);
  await shot('home');
  console.log(await js("document.querySelector('.world-cover')?.innerText"));
  await click('.nav-item:nth-child(3)');
  await wait(950);
  await shot('steve');
  assert.ok(await js('window.__VSG_SKIN_VIEWER__?.playerObject.skin.visible'));
  const data = fs.readFileSync(path.join(root,'src/renderer/src/assets/default-skin.png')).toString('base64');
  await js(`(() => {
    const input = document.querySelector('input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob('${data}'), c=>c.charCodeAt(0))], 'skin.png', {type:'image/png'}));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
  })()`);
  await wait(600);
  assert.equal(await js("window.__VSG_SKIN_VIEWER__.playerObject.skin.visible"), true);
  await click('.cat-tab:nth-child(2)');
  const item = index => click('.cosmetic-card:nth-child(' + index + ')');
  for (const n of [1,5,6]) await item(n);
  assert.equal(await js("document.querySelector('.skin3d-shell').dataset.cosmetics"), 'wings_cyan,hat_crown,aura_cyan');
  for (const [i, name] of ['front','side','back'].entries()) {
    await click('.camera-controls button:nth-child(' + (i+1) + ')');
    await shot(name);
  }
  await click('.camera-controls button:nth-child(4)');
  const angle = () => js('window.__VSG_SKIN_VIEWER__.playerWrapper.rotation.y');
  const before = await angle();
  await wc.capturePage();
  await wait(1300);
  assert.notEqual(await angle(), before);
  await click('.camera-controls button:nth-child(3)');
  for (const [i, name] of ['violet', 'angel','neon'].entries()) {
    await item(i+2);
    await shot(name);
    if (i < 2) {
      await click('.camera-controls button:nth-child(1)');
      await shot(name + '-front');
      await click('.camera-controls button:nth-child(2)');
      await shot(name + '-side');
      await click('.camera-controls button:nth-child(3)');
    }
  }
  await item(4);
  await click('.camera-controls button:nth-child(1)');
  await shot('crown');
  await click('.motion-controls button:nth-child(3)');
  await shot('crown-run');
  await click('.motion-controls button:nth-child(4)');
  // Sample the airborne part of the jump, even on a slow GPU.
  for (let i = 0; i < 50; i++) {
    if (await js('window.__VSG_SKIN_VIEWER__.playerObject.position.y > 3.5')) break;
    await wait(45);
  }
  fs.writeFileSync(path.join(dir, 'crown-jump.png'), (await wc.capturePage()).toPNG());
  await click('.motion-controls button:nth-child(1)');
  await item(4);
  await click('.style-workbench .btn-primary');
  await wait(400);
  const config = JSON.parse(fs.readFileSync(path.join(paths.instance, 'game/config/vsg-cosmetics.json')));
  assert.deepEqual(config.players.builder, ['hat_crown','aura_cyan','wings_neon']);
  console.log('OK: renderer, skin, rotation, four wing rigs, crown, aura and saved profile');
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
