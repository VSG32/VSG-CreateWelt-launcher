const fs = require('fs');
const { paths } = require('./paths');
const { readJson, writeJsonAtomic } = require('./store');
const logger = require('./logger');
const { NICK_RE, offlineUuid, validateNick } = require('./offlineauth');

function loadDb() {
  const db = readJson(paths.accountsJson, { accounts: [], active: '', session: null });
  if (!Array.isArray(db.accounts)) db.accounts = [];
  return db;
}

function saveDb(db) {
  writeJsonAtomic(paths.accountsJson, db);
}

function publicAccount(a) {
  return {
    nick: a.nick,
    uuid: offlineUuid(a.nick),
    createdAt: a.createdAt || null,
    lastLoginAt: a.lastLoginAt || null,
    passwordChangedAt: a.passwordChangedAt || null
  };
}

function listAccounts() {
  const db = loadDb();
  return {
    accounts: db.accounts.map(publicAccount),
    active: db.active || '',
    session: db.session || null
  };
}

async function register(nick, password) {
  validateNick(nick);
  if (typeof password !== 'string' || password.length < 4) {
    throw new Error('Пароль должен быть не короче 4 символов.');
  }
  const db = loadDb();
  if (db.accounts.some((a) => a.nick.toLowerCase() === nick.toLowerCase())) {
    throw new Error('Аккаунт с таким ником уже существует.');
  }
  const bcrypt = require('bcryptjs');
  const hash = await bcrypt.hash(password, 10);
  db.accounts.push({ nick, passwordHash: hash, createdAt: new Date().toISOString(), lastLoginAt: null });
  db.active = nick;
  db.session = { nick, createdAt: Date.now() };
  saveDb(db);
  logger.info('Зарегистрирован offline-аккаунт', nick);
  return { account: publicAccount(db.accounts[db.accounts.length - 1]), active: nick };
}

async function login(nick, password) {
  validateNick(nick);
  const db = loadDb();
  const account = db.accounts.find((a) => a.nick.toLowerCase() === nick.toLowerCase());
  if (!account) throw new Error('Аккаунт не найден. Зарегистрируйте его.');
  const bcrypt = require('bcryptjs');
  const ok = await bcrypt.compare(String(password || ''), account.passwordHash || '');
  if (!ok) throw new Error('Неверный пароль.');
  account.lastLoginAt = new Date().toISOString();
  db.active = account.nick;
  db.session = { nick: account.nick, createdAt: Date.now() };
  saveDb(db);
  return { account: publicAccount(account), active: account.nick };
}

async function changePassword(nick, currentPassword, nextPassword) {
  validateNick(nick);
  if (typeof nextPassword !== 'string' || nextPassword.length < 4) {
    throw new Error('Новый пароль должен быть не короче 4 символов.');
  }
  const db = loadDb();
  const account = db.accounts.find((a) => a.nick.toLowerCase() === String(nick).toLowerCase());
  if (!account) throw new Error('Аккаунт не найден.');
  const bcrypt = require('bcryptjs');
  const ok = await bcrypt.compare(String(currentPassword || ''), account.passwordHash || '');
  if (!ok) throw new Error('Неверный текущий пароль.');
  account.passwordHash = await bcrypt.hash(nextPassword, 10);
  account.passwordChangedAt = new Date().toISOString();
  saveDb(db);
  logger.info('Пароль offline-аккаунта изменён', account.nick);
  return { account: publicAccount(account), active: db.active || '' };
}

function switchAccount(nick) {
  const db = loadDb();
  const account = db.accounts.find((a) => a.nick.toLowerCase() === String(nick).toLowerCase());
  if (!account) throw new Error('Аккаунт не найден.');
  db.active = account.nick;
  db.session = { nick: account.nick, createdAt: Date.now() };
  saveDb(db);
  return { account: publicAccount(account), active: account.nick };
}

function logout() {
  const db = loadDb();
  db.active = '';
  db.session = null;
  saveDb(db);
  return { active: '' };
}

function removeAccount(nick) {
  const db = loadDb();
  const idx = db.accounts.findIndex((a) => a.nick.toLowerCase() === String(nick).toLowerCase());
  if (idx === -1) throw new Error('Аккаунт не найден.');
  const removed = db.accounts[idx].nick;
  db.accounts.splice(idx, 1);
  if (db.active === removed) {
    db.active = '';
    db.session = null;
  }
  saveDb(db);
  return listAccounts();
}

function getActiveAccount() {
  const db = loadDb();
  if (!db.active) return null;
  const account = db.accounts.find((a) => a.nick === db.active);
  if (!account) return null;
  return {
    ...publicAccount(account),
    accessToken: '0',
    userType: 'legacy'
  };
}

function clearAll() {
  if (fs.existsSync(paths.accountsJson)) fs.rmSync(paths.accountsJson, { force: true });
}

module.exports = {
  NICK_RE,
  offlineUuid,
  validateNick,
  listAccounts,
  register,
  login,
  changePassword,
  switchAccount,
  logout,
  removeAccount,
  getActiveAccount,
  clearAll
};
