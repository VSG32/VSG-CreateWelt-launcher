const test = require('node:test');
const assert = require('node:assert/strict');
const { offlineUuid, validateNick, NICK_RE } = require('../src/main/offlineauth');

test('offline UUID совпадает с Java UUID.nameUUIDFromBytes для известного ника', () => {
  assert.equal(offlineUuid('Notch'), 'b50ad385-829d-3141-a216-7e7d7539ba7f');
});

test('offline UUID стабилен и имеет версию 3', () => {
  const a = offlineUuid('Steve');
  const b = offlineUuid('Steve');
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(offlineUuid('Steve'), offlineUuid('Alex'));
});

test('валидация ника: 3–16 символов, латиница/цифры/_', () => {
  assert.equal(NICK_RE.test('Steve_123'), true);
  assert.equal(NICK_RE.test('ab'), false);
  assert.equal(NICK_RE.test('a'.repeat(17)), false);
  assert.equal(NICK_RE.test('Плохой'), false);
  assert.throws(() => validateNick('ab'));
  assert.doesNotThrow(() => validateNick('Player_1'));
});
