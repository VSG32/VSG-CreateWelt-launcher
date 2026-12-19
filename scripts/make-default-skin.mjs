import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" shape-rendering="crispEdges">
<rect x="8" y="0" width="8" height="8" fill="#2b1d14"/>
<rect x="24" y="8" width="8" height="8" fill="#2b1d14"/>
<rect x="0" y="8" width="24" height="8" fill="#d7a07a"/>
<rect x="8" y="8" width="8" height="8" fill="#d7a07a"/>
<rect x="10" y="11" width="2" height="2" fill="#1f2937"/>
<rect x="13" y="11" width="2" height="2" fill="#1f2937"/>
<rect x="11" y="14" width="3" height="1" fill="#7c3f3f"/>
<rect x="16" y="0" width="8" height="8" fill="#d7a07a"/>
<rect x="16" y="16" width="24" height="16" fill="#14b8a6"/>
<rect x="20" y="16" width="8" height="4" fill="#0f766e"/>
<rect x="40" y="16" width="16" height="16" fill="#14b8a6"/>
<rect x="40" y="26" width="16" height="6" fill="#d7a07a"/>
<rect x="32" y="48" width="16" height="12" fill="#14b8a6"/>
<rect x="32" y="58" width="16" height="6" fill="#d7a07a"/>
<rect x="0" y="16" width="16" height="16" fill="#334155"/>
<rect x="16" y="48" width="16" height="16" fill="#334155"/>
<rect x="0" y="30" width="16" height="2" fill="#1e293b"/>
<rect x="16" y="62" width="16" height="2" fill="#1e293b"/>
</svg>`;

const out = path.join(root, 'src', 'renderer', 'src', 'assets', 'default-skin.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp(Buffer.from(svg)).png().toFile(out);
console.log('default skin written:', out);
