const test = require('node:test');
const assert = require('node:assert/strict');
const { hitKey, mergeHits, sortHits } = require('../src/main/modsearch');

test('modsearch: одинаковые проекты Modrinth и CurseForge схлопываются', () => {
  const mr = [{ title: 'JEI (NeoForge)', slug: 'jei', downloads: 100 }];
  const cf = [{ title: 'JEI', slug: 'jei', downloads: 999 }];
  assert.equal(hitKey(mr[0]), hitKey(cf[0]));
  const merged = mergeHits(mr, cf, { query: '' });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].slug, 'jei');
  assert.equal(merged[0].downloads, 100);
});

test('modsearch: source=all не дублирует уже показанные страницы', () => {
  const page1 = [{ title: 'Create', slug: 'create', downloads: 10 }];
  const page2mr = [{ title: 'Create', slug: 'create', downloads: 10 }, { title: 'Jade', slug: 'jade', downloads: 5 }];
  const merged = mergeHits(page2mr, [], { shown: page1, query: '' });
  assert.deepEqual(merged.map((m) => m.slug), ['jade']);
});

test('modsearch: сортировка по загрузкам и дате', () => {
  const list = [
    { title: 'A', downloads: 10, updated: '2026-01-01T00:00:00Z' },
    { title: 'B', downloads: 30, updated: '2025-01-01T00:00:00Z' }
  ];
  assert.deepEqual(sortHits(list, { sort: 'downloads' }).map((m) => m.title), ['B', 'A']);
  assert.deepEqual(sortHits(list, { sort: 'newest' }).map((m) => m.title), ['A', 'B']);
});

test('modsearch: пустой запрос сортирует по популярности', () => {
  const list = [{ title: 'Low', downloads: 1 }, { title: 'High', downloads: 100 }];
  assert.equal(sortHits(list, { sort: 'relevance', query: '' })[0].title, 'High');
});
