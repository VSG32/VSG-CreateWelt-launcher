const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SETTINGS, deepMerge, requiredSecurityValid } = require('../src/main/defaults');

test('defaults: сервер и память соответствуют ТЗ', () => {
  assert.equal(DEFAULT_SETTINGS.server.host, 'createwelt.play.ski');
  assert.equal(DEFAULT_SETTINGS.server.port, 25565);
  assert.equal(DEFAULT_SETTINGS.memory.ramMb, 4096);
  assert.equal(DEFAULT_SETTINGS.anticheat.required, true);
  assert.equal(DEFAULT_SETTINGS.anticheat.enabled, true);
});

test('deepMerge не теряет вложенные значения и переопределяет скаляры', () => {
  const merged = deepMerge(DEFAULT_SETTINGS, { server: { port: 25566 }, memory: { auto: true } });
  assert.equal(merged.server.host, 'createwelt.play.ski');
  assert.equal(merged.server.port, 25566);
  assert.equal(merged.memory.auto, true);
  assert.equal(merged.memory.ramMb, 4096);
});

test('requiredSecurityValid блокирует отключённый Defender', () => {
  assert.equal(requiredSecurityValid(DEFAULT_SETTINGS).length, 0);
  const off = deepMerge(DEFAULT_SETTINGS, { anticheat: { enabled: false } });
  assert.ok(requiredSecurityValid(off).length > 0);
  assert.ok(requiredSecurityValid({}).length > 0);
});
