'use strict';

const NOISE = /\b(fabric|forge|neoforge|quilt|rift|edition|mod|port|unofficial|official|for)\b/g;
const BRACKETS = /[([{][^)\]}]*[)\]}]/g;

function hitKey(hit) {
  const fromTitle = String(hit && hit.title ? hit.title : '')
    .toLowerCase()
    .replace(BRACKETS, ' ')
    .replace(NOISE, ' ')
    .replace(/[^a-zа-я0-9]+/gi, '');
  return fromTitle || String((hit && hit.slug) || '').toLowerCase();
}

function terms(query) {
  return String(query || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1);
}

function relevance(hit, queryTerms, phrase) {
  const title = String((hit && hit.title) || '').toLowerCase();
  let score = 0;
  for (const term of queryTerms) if (title.includes(term)) score += 1;
  if (phrase && title.includes(phrase)) score += queryTerms.length;
  return score;
}

function timeOf(hit) {
  const value = hit && (hit.updated || hit.dateModified || hit.published);
  const time = value ? new Date(value).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function sortHits(list, { sort = 'relevance', query = '' } = {}) {
  const out = [...list];
  if (sort === 'downloads') return out.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  if (sort === 'newest' || sort === 'updated') return out.sort((a, b) => timeOf(b) - timeOf(a));
  const queryTerms = terms(query);
  if (!queryTerms.length) return out.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  const phrase = String(query || '').trim().toLowerCase();
  return out.sort((a, b) => relevance(b, queryTerms, phrase) - relevance(a, queryTerms, phrase));
}

function mergeHits(modrinth = [], curseforge = [], { sort = 'relevance', query = '', shown = [] } = {}) {
  const seen = new Set();
  for (const hit of shown) seen.add(hitKey(hit));
  const out = [];
  for (const hit of [...modrinth, ...curseforge]) {
    const key = hitKey(hit);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(hit);
  }
  return sortHits(out, { sort, query });
}

module.exports = { hitKey, sortHits, mergeHits, terms };
