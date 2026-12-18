const crypto = require('crypto');

const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

function offlineUuid(nick) {
  const md5 = crypto.createHash('md5').update(`OfflinePlayer:${nick}`, 'utf8').digest();
  md5[6] = (md5[6] & 0x0f) | 0x30;
  md5[8] = (md5[8] & 0x3f) | 0x80;
  const hex = md5.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function validateNick(nick) {
  if (typeof nick !== 'string' || !NICK_RE.test(nick)) {
    throw new Error('Ник должен содержать 3–16 символов: латинские буквы, цифры и _.');
  }
}

module.exports = { NICK_RE, offlineUuid, validateNick };
