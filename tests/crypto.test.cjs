const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { signDetached, verifyDetached, randomNonce, sha256Buf } = require('../src/main/crypto');

function makeKeys() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const publicB64 = der.subarray(-32).toString('base64');
  return { privatePem, publicB64 };
}

test('Ed25519: подпись проверяется, подмена данных отклоняется', () => {
  const { privatePem, publicB64 } = makeKeys();
  const data = Buffer.from('VSG-CreateWelt anticheat payload');
  const sig = signDetached(data, privatePem);
  assert.equal(verifyDetached(data, sig, publicB64), true);
  assert.equal(verifyDetached(Buffer.from('payload2'), sig, publicB64), false);
  assert.equal(verifyDetached(data, 'AAAA', publicB64), false);
});

test('randomNonce уникален и достаточной длины', () => {
  const a = randomNonce(16);
  const b = randomNonce(16);
  assert.equal(a.length, 32);
  assert.notEqual(a, b);
});

test('sha256Buf детерминирован', () => {
  assert.equal(sha256Buf(Buffer.from('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
