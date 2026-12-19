const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

test('палитра v1.5.0: холодный графит и циан без латуни', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  assert.match(css, /--bg-0:\s*#0b0e14/i);
  assert.match(css, /--bg-1:\s*#11151d/i);
  assert.match(css, /--bg-2:\s*#171c26/i);
  assert.match(css, /--accent:\s*#22d3ee/i);
  assert.match(css, /--accent-soft:\s*#67e8f9/i);
  assert.match(css, /--text:\s*#f1f5f9/i);
  assert.doesNotMatch(css, /#c8965a/i);
  assert.doesNotMatch(css, /rgba\(200,\s*150,\s*90/i);
});

test('кастомный курсор и микроанимации подключены', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'index.css'), 'utf8');
  assert.match(css, /cursor:\s*url\('\.\/assets\/cursor\.svg'\)/);
  assert.match(css, /cursor-pointer\.svg/);
  assert.match(css, /@keyframes pageIn/);
  assert.ok(fs.existsSync(path.join(root, 'src', 'renderer', 'src', 'assets', 'cursor.svg')));
  assert.ok(fs.existsSync(path.join(root, 'src', 'renderer', 'src', 'assets', 'cursor-pointer.svg')));
});

test('tailwind-палитра синхронизирована с CSS-переменными', () => {
  const config = fs.readFileSync(path.join(root, 'tailwind.config.js'), 'utf8');
  assert.match(config, /'cw-accent':\s*'#22D3EE'/i);
  assert.match(config, /'cw-accent-soft':\s*'#67E8F9'/i);
  assert.match(config, /'cw-muted':\s*'#94A3B8'/i);
  assert.doesNotMatch(config, /#C8965A/i);
});
