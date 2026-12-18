export function formatBytes(bytes) {
  if (!bytes || bytes < 0) return '0 МБ';
  const mb = bytes / 1048576;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  if (mb < 1024) return `${mb.toFixed(1)} МБ`;
  return `${(mb / 1024).toFixed(2)} ГБ`;
}

export function formatDownloads(n) {
  const v = Number(n) || 0;
  if (v >= 1e9) return `${(v / 1e9).toFixed(1)} млрд`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)} млн`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)} тыс.`;
  return String(v);
}

export function initials(nick) {
  return String(nick || '?')
    .slice(0, 2)
    .toUpperCase();
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function bgUrl(file) {
  return `${import.meta.env.BASE_URL}backgrounds/${file}`;
}

export function pickBackground(mode, fixed, files) {
  if (mode === 'fixed' && fixed && files.includes(fixed)) return fixed;
  return files[Math.floor(Math.random() * files.length)] || files[0];
}

export const BACKGROUNDS = ['OI1G2.jpeg', 'OIG1.a0dl5LpYLA.jpeg', 'OIG2.jpeg', 'OIG3.jpeg'];
