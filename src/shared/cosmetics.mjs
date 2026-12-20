// Stable IDs are persisted in launcher profiles and in the client mod config.
export const COSMETICS = [
  { id: 'wings_cyan', name: 'Крылья демона', slot: 'wings', model: 'wings_demon',
    description: 'Алые перепонки и тёмные шипы', colors: ['#ff887d', '#a3324a'] },
  { id: 'wings_void', name: 'Бездна', slot: 'wings', model: 'wings_violet',
    description: 'Кристаллы и бирюзовые шарниры', colors: ['#b2a1ff', '#7968cb'] },
  { id: 'wings_angel', name: 'Ангельские крылья', slot: 'wings', model: 'wings_angel',
    description: 'Белые перья в движении', colors: ['#fff', '#a8bed8'] },
  { id: 'wings_neon', name: 'Неон', slot: 'wings', model: 'wings_neon',
    description: 'Объёмный каркас из 28 деталей', colors: ['#e79bfb', '#51e1ff'] },
  { id: 'hat_crown', name: 'Золотая корона', slot: 'hat', model: 'crown',
    description: 'Золото, рубины и бирюза', colors: ['#ffe889', '#d9993e'] },
  { id: 'aura_cyan', name: 'Звёздный след', slot: 'aura', model: 'aura',
    description: 'Искры появляются при ходьбе', colors: ['#81faff', '#7264ff'] }
];

// 1.5.4 rendered all three halo IDs as the same crown and both wings as demon.
export const LEGACY_IDS = {
  halo_cyan: 'hat_crown', halo_emerald: 'hat_crown', halo_amber: 'hat_crown',
  wings_emerald: 'wings_cyan'
};
export const MAX_COSMETICS = new Set(COSMETICS.map(item => item.slot)).size;

export function getCosmetic(id) {
  const key = Object.hasOwn(LEGACY_IDS, id) ? LEGACY_IDS[id] : id;
  return COSMETICS.find(item => item.id === key) || null;
}

export function normalizeCosmetics(values) {
  const slots = new Map();
  for (const id of Array.isArray(values) ? values : []) {
    if (typeof id !== 'string') continue;
    const item = getCosmetic(id);
    if (item && !slots.has(item.slot)) slots.set(item.slot, item.id);
  }
  return [...slots.values()];
}

export function cosmeticsBySlot(values) {
  const result = { wings: [], hat: [], aura: [] };
  for (const id of normalizeCosmetics(values)) {
    const item = getCosmetic(id);
    result[item.slot].push(item);
  }
  return result;
}
