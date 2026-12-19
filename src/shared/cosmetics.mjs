export const COSMETICS = [
  {
    id: 'halo_cyan',
    name: 'Нимб «Циан»',
    slot: 'halo',
    shape: 'halo',
    description: 'Холодное кольцо над головой.',
    colors: ['#22d3ee', '#67e8f9']
  },
  {
    id: 'halo_emerald',
    name: 'Нимб «Изумруд»',
    slot: 'halo',
    shape: 'halo',
    description: 'Спокойное зелёное свечение.',
    colors: ['#10b981', '#6ee7b7']
  },
  {
    id: 'halo_amber',
    name: 'Нимб «Янтарь»',
    slot: 'halo',
    shape: 'halo',
    description: 'Тёплый янтарный ободок.',
    colors: ['#f59e0b', '#fcd34d']
  },
  {
    id: 'wings_cyan',
    name: 'Крылья «Лазурь»',
    slot: 'wings',
    shape: 'wings',
    description: 'Полупрозрачные крылья за спиной.',
    colors: ['#38bdf8', '#6366f1']
  },
  {
    id: 'wings_emerald',
    name: 'Крылья «Малахит»',
    slot: 'wings',
    shape: 'wings',
    description: 'Изумрудные крылья с мягким свечением.',
    colors: ['#10b981', '#22d3ee']
  },
  {
    id: 'wings_void',
    name: 'Крылья «Бездна»',
    slot: 'wings',
    shape: 'wings',
    description: 'Тёмные крылья с индиго-кромкой.',
    colors: ['#334155', '#6366f1']
  },
  {
    id: 'hat_crown',
    name: 'Корона VSG',
    slot: 'hat',
    shape: 'hat',
    description: 'Мини-корона над головой.',
    colors: ['#fbbf24', '#f59e0b']
  },
  {
    id: 'aura_cyan',
    name: 'Аура «Пульс»',
    slot: 'aura',
    shape: 'aura',
    description: 'Пульсирующее кольцо у ног.',
    colors: ['#22d3ee', '#6366f1']
  }
];

export const MAX_COSMETICS = 4;

export function getCosmetic(id) {
  return COSMETICS.find((item) => item.id === id) || null;
}

export function normalizeCosmetics(values) {
  const out = [];
  const slots = new Set();
  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== 'string') continue;
    const cosmetic = getCosmetic(value);
    if (!cosmetic) continue;
    if (slots.has(cosmetic.slot)) continue;
    slots.add(cosmetic.slot);
    out.push(value);
    if (out.length >= MAX_COSMETICS) break;
  }
  return out;
}

export function cosmeticsBySlot(values) {
  const result = { halo: [], wings: [], hat: [], aura: [] };
  for (const item of normalizeCosmetics(values)) {
    const cosmetic = getCosmetic(item);
    if (cosmetic) result[cosmetic.slot].push(cosmetic);
  }
  return result;
}
