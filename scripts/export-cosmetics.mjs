// Export the same local-space vertices, UVs and keyframes used by Three.js.
import fs from 'node:fs';
import path from 'node:path';
import { COSMETICS, LEGACY_IDS } from '../src/shared/cosmetics.mjs';
import { cosmeticRig } from '../src/renderer/src/lib/cosmeticMesh.mjs';

const output = process.argv[2];
if (!output) throw Error('Expected generated resource directory');
const textures = path.join(output, 'textures/cosmetic');
fs.mkdirSync(textures, { recursive: true });
const assets = new URL('../src/renderer/src/assets/cosmetics/', import.meta.url);
const items = {};
for (const { id, slot, model } of COSMETICS) {
  fs.copyFileSync(new URL(model + '.png', assets), path.join(textures, model + '.png'));
  const source = slot === 'aura' ? null : JSON.parse(fs.readFileSync(new URL(model + '.geo.json', assets)));
  items[id] = { slot, model, rig: source && cosmeticRig(source, slot) };
}
fs.writeFileSync(path.join(output, 'wardrobe.json'), JSON.stringify({ items, aliases: LEGACY_IDS }));
