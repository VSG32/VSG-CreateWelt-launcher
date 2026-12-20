const { status } = require('minecraft-server-util');
const { getSettings } = require('./store');
const logger = require('./logger');

let last = { at: 0, data: null, key: '' };

async function ping({ force = false } = {}) {
  const settings = getSettings();
  const host = settings.server.host;
  const port = Number(settings.server.port) || 25565;
  const key = `${host}:${port}`;
  if (!force && last.key === key && Date.now() - last.at < 30000) return last.data;
  try {
    const res = await Promise.race([
      status(host, port, { timeout: 5000, enableSRV: true }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6500))
    ]);
    const data = {
      online: true,
      host,
      port,
      players: { online: res.players.online, max: res.players.max },
      version: res.version?.name || '',
      motd: res.motd?.clean || '',
      latency: res.roundTripLatency || null,
      at: Date.now()
    };
    last = { at: Date.now(), data, key };
    return data;
  } catch (err) {
    logger.warn(`Сервер ${host} недоступен: ${err.code || 'timeout'}`);
    const data = { online: false, host, port, error: err.code || 'Соединение с сервером не установлено', at: Date.now() };
    last = { at: Date.now(), data, key };
    return data;
  }
}

function resetCache() {
  last = { at: 0, data: null, key: '' };
}

module.exports = { ping, resetCache };
