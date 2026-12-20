'use strict';

const { detectKnownConflicts, veilState, compareVersions, VEIL_MIN_VERSION } = require('./moddeps');

const CONFLICT_RULES = [
  {
    id: 'sodium-veil',
    a: ['sodium', 'embeddium', 'sodiumextras', 'embeddiumplus'],
    b: ['sable', 'veil', 'aeronautics'],
    reason: 'Sodium/Embeddium несовместим с Sable/Veil из сборки CreateWelt: игра падает на загрузке модов.'
  },
  {
    id: 'optifine-sodium',
    a: ['optifine'],
    b: ['sodium', 'embeddium'],
    reason: 'OptiFine конфликтует с Sodium/Embeddium. Используйте что-то одно.'
  },
  {
    id: 'optifine-veil',
    a: ['optifine'],
    b: ['sable', 'veil'],
    reason: 'OptiFine несовместим с Sable/Veil и современным рендером NeoForge.'
  }
];

function norm(value) {
  return String(value || '').toLowerCase();
}

function hasToken(haystack, token) {
  return haystack.includes(token);
}

function textOf(item) {
  return norm([item && item.title, item && item.slug, item && item.filename, item && item.projectId]
    .filter(Boolean)
    .join(' '));
}

function anyToken(haystack, tokens) {
  return tokens.some((token) => hasToken(haystack, token));
}

function detectConflicts(target, installed = []) {
  const targetText = textOf(target || {});
  if (!targetText) return [];
  const out = [];
  const seen = new Set();

  for (const conflict of detectKnownConflicts(target || {}, installed)) {
    const key = `${conflict.with}:${conflict.reason}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(conflict);
  }
  const veil = veilState([target, ...installed]);
  const hasSpecificVeil = out.some((c) => c.specific) || (veil && compareVersions(veil.parts, VEIL_MIN_VERSION) >= 0);

  for (const rule of CONFLICT_RULES) {
    if (rule.id === 'sodium-veil' && hasSpecificVeil) continue;
    const targetOnA = anyToken(targetText, rule.a);
    const targetOnB = anyToken(targetText, rule.b);
    if (!targetOnA && !targetOnB) continue;

    for (const item of installed) {
      const itemText = textOf(item || {});
      if (!itemText) continue;
      if (item && target && item.filename && target.filename && item.filename === target.filename) continue;
      if (item && target && item.projectId && target.projectId && String(item.projectId) === String(target.projectId)) continue;

      const itemOnA = anyToken(itemText, rule.a);
      const itemOnB = anyToken(itemText, rule.b);
      const conflicts = (targetOnA && itemOnB) || (targetOnB && itemOnA);
      if (!conflicts) continue;

      const withName = item.title || item.filename || 'установленный мод';
      const key = `${withName}:${rule.reason}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ with: withName, filename: item.filename || '', reason: rule.reason, rule: rule.id });
    }
  }
  return out;
}

function conflictMessage(conflicts = []) {
  return conflicts.map((c) => `${c.with}: ${c.reason}`).join('\n');
}

module.exports = { CONFLICT_RULES, detectConflicts, conflictMessage };
