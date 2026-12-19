import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const buildExe = path.join(root, 'build', 'anticheat', 'VSG-Anticheat.exe');
const resourcesDir = path.join(root, 'resources', 'anticheat');
const keysDir = path.join(root, 'keys');
const privatePath = path.join(keysDir, 'launcher-private.pem');
const publicPath = path.join(keysDir, 'launcher-public.pem');

if (!fs.existsSync(buildExe)) {
  console.error(`[sign] Не найден ${buildExe}. Сначала выполните npm run build:anticheat.`);
  process.exit(1);
}
if (!fs.existsSync(privatePath)) {
  console.error('[sign] Нет приватного ключа. Выполните npm run keys:init.');
  process.exit(1);
}

const privatePem = fs.readFileSync(privatePath, 'utf8');
const publicPem = fs.readFileSync(publicPath, 'utf8');
const privateKey = crypto.createPrivateKey(privatePem);
const publicKey = crypto.createPublicKey(publicPem);

function signFile(file) {
  const data = fs.readFileSync(file);
  const sig = crypto.sign(null, data, privateKey);
  const sha256 = crypto.createHash('sha256').update(data).digest('hex');
  return { sig: sig.toString('base64'), sha256, data };
}

function verifyFile(file, signatureB64) {
  const data = fs.readFileSync(file);
  return crypto.verify(null, data, publicKey, Buffer.from(signatureB64, 'base64'));
}

const exe = signFile(buildExe);
fs.mkdirSync(resourcesDir, { recursive: true });
fs.copyFileSync(buildExe, path.join(resourcesDir, 'VSG-Anticheat.exe'));
fs.writeFileSync(path.join(resourcesDir, 'VSG-Anticheat.exe.sig'), exe.sig, 'utf8');

const version = process.env.VSG_ANTICHEAT_VERSION || '1.1.1';
const manifest = {
  name: 'VSG-Anticheat',
  version,
  sha256: exe.sha256,
  signature: exe.sig,
  signedAt: new Date().toISOString(),
  keyId: crypto.createHash('sha256').update(crypto.createPublicKey(publicPem).export({ type: 'spki', format: 'der' }).subarray(-32)).digest('hex').slice(0, 16)
};
fs.writeFileSync(path.join(resourcesDir, 'anticheat.json'), JSON.stringify(manifest, null, 2), 'utf8');

const blocklistFile = path.join(resourcesDir, 'blocklist.json');
if (!fs.existsSync(blocklistFile)) {
  console.error('[sign] Нет resources/anticheat/blocklist.json');
  process.exit(1);
}
const blocklist = signFile(blocklistFile);
fs.writeFileSync(path.join(resourcesDir, 'blocklist.json.sig'), blocklist.sig, 'utf8');

if (!verifyFile(path.join(resourcesDir, 'VSG-Anticheat.exe'), exe.sig)) {
  console.error('[sign] Проверка подписи античита не удалась!');
  process.exit(1);
}
if (!verifyFile(blocklistFile, blocklist.sig)) {
  console.error('[sign] Проверка подписи blocklist не удалась!');
  process.exit(1);
}
console.log('[sign] Античит подписан:', exe.sha256.slice(0, 16), 'version', version);
console.log('[sign] Blocklist подписан:', blocklist.sha256.slice(0, 16));
