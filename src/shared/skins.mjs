export const SKIN_MODELS = ['classic', 'slim'];
export const SKIN_MAX_BYTES = 2_000_000;

export function normalizeSkinModel(value) {
  return value === 'slim' ? 'slim' : 'classic';
}

export function normalizeNick(value) {
  return String(value == null ? '' : value)
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 16);
}

export function isPngDataUrl(value) {
  if (typeof value !== 'string') return false;
  if (!/^data:image\/png;base64,/i.test(value)) return false;
  const raw = value.slice(value.indexOf(',') + 1);
  if (!raw || raw.length > Math.ceil((SKIN_MAX_BYTES * 4) / 3) + 16) return false;
  return /^[A-Za-z0-9+/=\r\n]+$/.test(raw);
}

export function dataUrlBytes(value) {
  if (!isPngDataUrl(value)) return 0;
  const raw = value.slice(value.indexOf(',') + 1).replace(/\s+/g, '');
  const padding = raw.endsWith('==') ? 2 : raw.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((raw.length * 3) / 4) - padding);
}

export function normalizeEndpoint(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  if (!/^https?:\/\//i.test(text)) return '';
  return text.endsWith('/') ? text : `${text}/`;
}
