const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-auth-'));
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'electron') {
    return { app: { getPath: () => dataDir, isPackaged: false } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const auth = require('../src/main/auth');

test.after(() => {
  Module._load = originalLoad;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('auth: регистрация, bcrypt-хэш и смена пароля', async () => {
  const nick = 'TestUser_' + Math.floor(Math.random() * 1000);
  await auth.register(nick, 'old-pass');
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'VSG-CreateWelt', 'accounts.json'), 'utf8'));
  const account = raw.accounts.find((a) => a.nick === nick);
  assert.ok(account.passwordHash.startsWith('$2'));
  assert.notEqual(account.passwordHash, 'old-pass');

  await auth.changePassword(nick, 'old-pass', 'new-pass');
  await assert.rejects(() => auth.login(nick, 'old-pass'), /Неверный пароль/);
  const logged = await auth.login(nick, 'new-pass');
  assert.equal(logged.account.nick, nick);
  assert.ok(logged.account.uuid);
  assert.ok(logged.account.createdAt);
  assert.ok(logged.account.passwordChangedAt);
});

test('auth: неверный текущий пароль не меняет пароль', async () => {
  const nick = 'OtherUser_' + Math.floor(Math.random() * 1000);
  await auth.register(nick, 'right-pass');
  await assert.rejects(() => auth.changePassword(nick, 'wrong-pass', 'next-pass'), /Неверный текущий пароль/);
  const logged = await auth.login(nick, 'right-pass');
  assert.equal(logged.account.nick, nick);
});

test('auth: список аккаунтов не раскрывает хэши', async () => {
  const list = auth.listAccounts();
  assert.ok(Array.isArray(list.accounts));
  for (const account of list.accounts) {
    assert.equal('passwordHash' in account, false);
  }
});
