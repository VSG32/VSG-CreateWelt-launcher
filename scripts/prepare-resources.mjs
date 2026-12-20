import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const promptDir = path.join(root, '..');

function log(...args) {
  console.log('[prepare]', ...args);
}

function copyDirFiles(src, dest, filter) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let n = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (filter && !filter(entry.name)) continue;
    const to = path.join(dest, entry.name);
    if (!fs.existsSync(to)) {
      fs.copyFileSync(path.join(src, entry.name), to);
      n += 1;
    }
  }
  return n;
}

function sha1(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    const s = fs.createReadStream(file);
    s.on('error', reject);
    s.on('data', (d) => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

async function ensureBackgrounds() {
  const source = path.join(promptDir, 'Задний фон');
  const target = path.join(root, 'resources', 'backgrounds');
  const copied = copyDirFiles(source, target, (n) => /\.(jpe?g|png|webp)$/i.test(n));
  if (copied) log(`скопировано фонов: ${copied}`);

  const publicTarget = path.join(root, 'src', 'renderer', 'public', 'backgrounds');
  fs.mkdirSync(publicTarget, { recursive: true });
  let pub = 0;
  for (const f of fs.readdirSync(target)) {
    if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
    const dest = path.join(publicTarget, f);
    if (!fs.existsSync(dest)) {
      fs.copyFileSync(path.join(target, f), dest);
      pub += 1;
    }
  }
  if (pub) log(`подготовлено фонов для UI: ${pub}`);
}

async function ensureModpack() {
  const source = path.join(promptDir, 'моды');
  const target = path.join(root, 'resources', 'modpack', 'mods');
  const copied = copyDirFiles(source, target, (n) => /\.jar$/i.test(n) && !/^vsg-(cosmetics|menu)-/i.test(n));
  if (copied) log(`скопировано модов: ${copied}`);

  const mods = fs.readdirSync(target).filter((f) => /\.jar$/i.test(f)).sort();
  if (mods.length === 0) {
    log('ВНИМАНИЕ: папка модов пуста');
  }
  const modlistPath = path.join(root, 'resources', 'modpack', 'modlist.json');
  let existing = null;
  try {
    existing = JSON.parse(fs.readFileSync(modlistPath, 'utf8'));
  } catch {
    existing = null;
  }
  const byName = new Map((existing?.mods || []).map((m) => [m.filename, m]));
  const entries = [];
  let changed = !existing;
  for (const filename of mods) {
    const file = path.join(target, filename);
    const size = fs.statSync(file).size;
    const prev = byName.get(filename);
    if (prev && prev.size === size && prev.sha1) {
      entries.push(prev);
      continue;
    }
    const hash = await sha1(file);
    entries.push({
      filename,
      sha1: hash,
      size,
      source: 'bundled',
      title: filename.replace(/\.jar$/i, ''),
      enabled: true
    });
    changed = true;
  }
  if (changed || !existing) {
    const list = {
      name: 'CreateWelt',
      version: existing?.version || '1.0.0',
      minecraft: '1.21.1',
      loader: 'neoforge',
      mods: entries
    };
    fs.writeFileSync(modlistPath, JSON.stringify(list, null, 2), 'utf8');
    log(`modlist.json обновлён: ${entries.length} модов`);
  } else {
    log(`modlist.json актуален: ${entries.length} модов`);
  }

  for (const dir of ['config', 'defaultconfigs']) {
    fs.mkdirSync(path.join(root, 'resources', 'modpack', dir), { recursive: true });
  }
}

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1026"/>
      <stop offset="0.55" stop-color="#12123a"/>
      <stop offset="1" stop-color="#1b0b33"/>
    </linearGradient>
    <linearGradient id="neon" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#22d3ee"/>
      <stop offset="0.5" stop-color="#6366f1"/>
      <stop offset="1" stop-color="#e879f9"/>
    </linearGradient>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="12" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <rect x="16" y="16" width="480" height="480" rx="104" fill="none" stroke="url(#neon)" stroke-opacity="0.35" stroke-width="2"/>
  <g filter="url(#glow)" opacity="0.95">
    <path d="M256 82l38 22 44-4 22 38 38 22-4 44 22 38-22 38 4 44-38 22-22 38-44-4-38 22-38-22-44 4-22-38-38-22 4-44-22-38 22-38-4-44 38-22 22-38 44 4z" fill="none" stroke="url(#neon)" stroke-width="10" stroke-linejoin="round" opacity="0.75"/>
  </g>
  <path d="M150 186c-10 0-17 8-15 18l44 132c3 9 10 14 19 14h18c9 0 16-5 19-14l18-58 18 58c3 9 10 14 19 14h18c9 0 16-5 19-14l44-132c2-10-5-18-15-18h-16c-8 0-14 5-16 13l-25 88-21-70c-3-10-10-15-19-15h-10c-9 0-16 5-19 15l-21 70-25-88c-2-8-8-13-16-13z" fill="url(#neon)"/>
  <text x="256" y="430" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="700" letter-spacing="10" fill="#c7d2fe" opacity="0.85">VSG</text>
</svg>`;

async function ensureIcon() {
  const buildDir = path.join(root, 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  const publicDir = path.join(root, 'src', 'renderer', 'public');
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(path.join(publicDir, 'logo.svg'), LOGO_SVG);
  const png = await sharp(Buffer.from(LOGO_SVG)).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(buildDir, 'icon.png'), png);
  fs.writeFileSync(path.join(publicDir, 'logo.png'), png);
  fs.writeFileSync(path.join(publicDir, 'favicon.png'), await sharp(png).resize(64, 64).png().toBuffer());
  log('иконка и логотип сгенерированы');
}

await ensureBackgrounds();
await ensureModpack();
await ensureIcon();
log('готово');
