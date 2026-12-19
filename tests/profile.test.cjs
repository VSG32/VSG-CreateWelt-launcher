const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const ramUrl = pathToFileURL(path.join(root, 'src', 'shared', 'ram.mjs')).href;
const skinsUrl = pathToFileURL(path.join(root, 'src', 'shared', 'skins.mjs')).href;
const cosmeticsUrl = pathToFileURL(path.join(root, 'src', 'shared', 'cosmetics.mjs')).href;

async function ram() {
  return import(ramUrl);
}
async function skins() {
  return import(skinsUrl);
}
async function cosmetics() {
  return import(cosmeticsUrl);
}

test('RAM: авто-режим показывает реальное рассчитанное значение', async () => {
  const { autoRamMb, effectiveRamMb, memoryPatch } = await ram();
  assert.equal(autoRamMb(16360), 9816);
  assert.equal(effectiveRamMb({ auto: true, ramMb: 4096 }, 16360), 9816);
  assert.equal(effectiveRamMb({ auto: false, ramMb: 6144 }, 16360), 6144);
  assert.deepEqual(memoryPatch({ auto: true, ramMb: 4096, totalRamMb: 16360 }), {
    memory: { auto: true, ramMb: 9816 }
  });
  assert.deepEqual(memoryPatch({ auto: false, ramMb: 8192, totalRamMb: 16360 }), {
    memory: { auto: false, ramMb: 8192 }
  });
});

test('RAM: ручное значение ограничено допустимым диапазоном', async () => {
  const { clampRamMb } = await ram();
  assert.equal(clampRamMb(100), 1024);
  assert.equal(clampRamMb(99999), 16384);
  assert.equal(clampRamMb(6144.4), 6144);
});

test('Скины: PNG data URL, ник и модель валидируются', async () => {
  const { isPngDataUrl, normalizeNick, normalizeSkinModel, normalizeEndpoint } = await skins();
  assert.equal(isPngDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isPngDataUrl('data:image/jpeg;base64,AAAA'), false);
  assert.equal(isPngDataUrl('data:image/png;base64,'), false);
  assert.equal(normalizeSkinModel('slim'), 'slim');
  assert.equal(normalizeSkinModel('other'), 'classic');
  assert.equal(normalizeNick(' Player_01! '), 'Player_01');
  assert.equal(normalizeEndpoint('https://example.com/skins'), 'https://example.com/skins/');
  assert.equal(normalizeEndpoint('ftp://bad'), '');
});

test('Косметика: каталог, лимит и фильтрация неизвестных предметов', async () => {
  const { COSMETICS, MAX_COSMETICS, normalizeCosmetics, getCosmetic } = await cosmetics();
  assert.ok(COSMETICS.length >= 6 && COSMETICS.length <= 10);
  assert.equal(getCosmetic('halo_cyan').slot, 'halo');
  const normalized = normalizeCosmetics(['halo_cyan', 'bad_id', 'wings_cyan', 'halo_emerald', 'wings_void', 'aura_cyan']);
  assert.equal(normalized.length, MAX_COSMETICS);
  assert.deepEqual(normalized, ['halo_cyan', 'wings_cyan', 'halo_emerald']);
  assert.deepEqual(normalizeCosmetics('not-array'), []);
});
