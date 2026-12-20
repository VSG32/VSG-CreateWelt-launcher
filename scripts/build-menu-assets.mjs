import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const srcBg = path.join(root, 'resources', 'backgrounds');
const outBg = path.join(root, 'mods-src', 'vsg-menu', 'src', 'main', 'resources', 'assets', 'vsgmenu', 'textures', 'gui', 'backgrounds');
const outLogo = path.join(root, 'mods-src', 'vsg-menu', 'src', 'main', 'resources', 'assets', 'vsgmenu');

fs.mkdirSync(outBg, { recursive: true });
fs.mkdirSync(outLogo, { recursive: true });

const files = fs.readdirSync(srcBg).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
if (files.length === 0) throw new Error('No background images in resources/backgrounds');

for (let i = 0; i < Math.min(4, files.length); i += 1) {
  const src = path.join(srcBg, files[i]);
  const dest = path.join(outBg, `bg${i + 1}.png`);
  await sharp(src)
    .resize(1920, 1080, { fit: 'cover', position: 'centre' })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(dest);
  console.log('bg' + (i + 1) + '.png', (fs.statSync(dest).size / 1048576).toFixed(2) + ' MB', 'from', files[i]);
}

const icon = path.join(root, 'build', 'icon.png');
if (fs.existsSync(icon)) {
  const logoBuf = await sharp(icon).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(outLogo, 'logo.png'), logoBuf);
  const texDir = path.join(outLogo, 'textures', 'gui');
  fs.mkdirSync(texDir, { recursive: true });
  fs.writeFileSync(path.join(texDir, 'logo.png'), logoBuf);
  console.log('logo.png written (root + textures/gui)');
}

await import('./menu-art.mjs');
