import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PUBLIC_KEY_B64 } = require('../src/main/keys.js');
const update = require('../src/main/update.js');

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required');

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'VSG-CreateWelt-Bootstrap/1.0'
};

async function release(repo, tag) {
  const url = tag ? `https://api.github.com/repos/${repo}/releases/tags/${tag}` : `https://api.github.com/repos/${repo}/releases/latest`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`release ${repo} ${tag || 'latest'}: HTTP ${res.status}`);
  return res.json();
}

async function downloadAsset(asset) {
  const res = await fetch(asset.url, {
    headers: { ...headers, Accept: 'application/octet-stream' },
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`download ${asset.name}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const pub = crypto.createPublicKey({
  key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(PUBLIC_KEY_B64, 'base64')]),
  format: 'der',
  type: 'spki'
});
const verify = (buf, sigB64) => crypto.verify(null, buf, pub, Buffer.from(String(sigB64).trim(), 'base64'));

const launcherTag = process.env.GITHUB_REF_NAME;
const launcherRelease = await release('VSG32/VSG-CreateWelt-launcher', launcherTag && /^v\d/.test(launcherTag) ? launcherTag : null);
const launcherAssets = new Map(launcherRelease.assets.map((a) => [a.name, a]));

const latestAsset = launcherAssets.get('latest.json');
if (!latestAsset) throw new Error('latest.json asset missing');
const latest = JSON.parse((await downloadAsset(latestAsset)).toString('utf8'));

const checks = [];
const installer = launcherAssets.get(latest.assets.windows.installer.url.split('/').pop());
const portable = launcherAssets.get(latest.assets.windows.portable.url.split('/').pop());
checks.push(['installer asset exists', Boolean(installer)]);
checks.push(['portable asset exists', Boolean(portable)]);
checks.push(['latest version matches release tag', latest.version === launcherRelease.tag_name.replace(/^v/, '')]);
checks.push(['latest.json Ed25519 signature valid', update.verifyManifestSignature(latest, PUBLIC_KEY_B64)]);

if (installer) {
  const bytes = await downloadAsset(installer);
  checks.push(['installer size matches latest.json', bytes.length === latest.assets.windows.installer.size]);
  checks.push(['installer sha256 matches latest.json', sha256(bytes) === latest.assets.windows.installer.sha256]);
}
if (portable) {
  const bytes = await downloadAsset(portable);
  checks.push(['portable size matches latest.json', bytes.length === latest.assets.windows.portable.size]);
  checks.push(['portable sha256 matches latest.json', sha256(bytes) === latest.assets.windows.portable.sha256]);
}

const acRelease = await release('VSG32/VSG-CreateWelt-anticheat', null);
const acAssets = new Map(acRelease.assets.map((a) => [a.name, a]));
const exe = await downloadAsset(acAssets.get('VSG-Anticheat.exe'));
const exeSig = (await downloadAsset(acAssets.get('VSG-Anticheat.exe.sig'))).toString('utf8');
const manifest = JSON.parse((await downloadAsset(acAssets.get('anticheat.json'))).toString('utf8'));
const blocklist = await downloadAsset(acAssets.get('blocklist.json'));
const blocklistSig = (await downloadAsset(acAssets.get('blocklist.json.sig'))).toString('utf8');
checks.push(['anticheat exe sha256 matches manifest', sha256(exe) === manifest.sha256]);
checks.push(['anticheat exe Ed25519 signature valid', verify(exe, exeSig)]);
checks.push(['anticheat blocklist Ed25519 signature valid', verify(blocklist, blocklistSig)]);

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'OK' : 'FAIL'} ${name}`);
  if (!ok) failed += 1;
}
if (failed) process.exit(1);
console.log(`[verify] launcher ${launcherRelease.tag_name} verified`);
