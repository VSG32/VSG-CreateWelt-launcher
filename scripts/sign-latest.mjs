import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const update = require('../src/main/update.js');

const file = process.argv[2] || 'latest.json';
const pem = (process.env.ED25519_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
if (!pem) {
  console.error('ED25519_PRIVATE_KEY is not set');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error(`Missing ${file}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
manifest.signature = update.signManifest(manifest, pem);
if (!update.verifyManifestSignature(manifest)) throw new Error('Signing key does not match embedded public key');
fs.writeFileSync(file, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`[sign-latest] signed ${file} version=${manifest.version} signature=${manifest.signature.slice(0, 16)}…`);
