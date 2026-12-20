const fs = require('fs');
const path = require('path');
const crypto = require('crypto');


const USER_AGENT = 'VSG-CreateWelt/1.0 (+https://createwelt.play.ski)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, attempts = 3) {
  let lastErr;
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 120000);
      try {
        const res = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENT,
            ...(options.headers || {})
          }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
        return res;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        const wait = 500 * 2 ** (i - 1) + Math.floor(Math.random() * 400);
        require('./logger').warn(`Повтор ${i}/${attempts} для ${url} через ${wait} мс:`, err.message);
        await sleep(wait);
      }
    }
  }
  throw lastErr;
}

async function getJson(url, { attempts = 3, timeoutMs = 45000, headers } = {}) {
  const res = await fetchWithRetry(url, { headers, timeoutMs }, attempts);
  return res.json();
}

async function getText(url, { attempts = 3, timeoutMs = 45000 } = {}) {
  const res = await fetchWithRetry(url, { timeoutMs }, attempts);
  return res.text();
}

function fileSize(file) {
  try {
    return fs.statSync(file).size;
  } catch {
    return -1;
  }
}

async function hashFile(file, algo) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash(algo);
    const stream = fs.createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function download(url, dest, options = {}) {
  const { sha1, sha256, size, force = false, onProgress, attempts = 3 } = options;
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  if (!force && fs.existsSync(dest)) {
    const existingSize = fileSize(dest);
    const sizeOk = typeof size !== 'number' || size < 0 || existingSize === size;
    if (sizeOk) {
      if (sha1 || sha256) {
        const actual = await hashFile(dest, sha1 ? 'sha1' : 'sha256');
        if (actual === (sha1 || sha256)) {
          if (onProgress) onProgress(size || existingSize, size || existingSize);
          return { skipped: true, path: dest };
        }
      } else {
        if (onProgress) onProgress(existingSize, size || existingSize);
        return { skipped: true, path: dest };
      }
    }
  }

  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const tmp = `${dest}.part-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    try {
      const res = await fetchWithRetry(url, { headers: options.headers, timeoutMs: options.timeoutMs || 600000 }, 1);
      const total = Number(res.headers.get('content-length')) || size || 0;
      let received = 0;
      let lastReport = 0;
      let lastActivity = Date.now();
      const startedAt = Date.now();
      const stallTimeout = options.stallTimeoutMs || 60000;
      await new Promise((resolve, reject) => {
        const out = fs.createWriteStream(tmp);
        const reader = res.body.getReader();
        out.on('error', (err) => { reader.cancel().catch(() => {}); finish(reject, err); });
        let settled = false;
        const finish = (fn, arg) => {
          if (settled) return;
          settled = true;
          clearInterval(stallTimer);
          fn(arg);
        };
        const stallTimer = setInterval(() => {
          if (Date.now() - lastActivity > stallTimeout) {
            try {
              reader.cancel();
            } catch {
              /* ignore */
            }
            out.destroy();
            finish(reject, new Error(`Загрузка зависла (нет данных ${Math.round(stallTimeout / 1000)} с): ${url}`));
          }
        }, 5000);
        const pump = async () => {
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              lastActivity = Date.now();
              received += value.byteLength;
              if (!out.write(Buffer.from(value))) {
                await new Promise((r) => out.once('drain', r));
              }
              const now = Date.now();
              if (options.minAvgBps && now - startedAt > (options.speedCheckAfterMs || 15000)) {
                const avg = received / ((now - startedAt) / 1000);
                if (avg < options.minAvgBps) {
                  throw new Error(`Слишком низкая скорость загрузки (${Math.round(avg / 1024)} КБ/с): ${url}`);
                }
              }
              if (onProgress && now - lastReport > 120) {
                lastReport = now;
                onProgress(received, Math.max(total, received));
              }
            }
            out.end(() => finish(resolve));
          } catch (err) {
            out.destroy();
            finish(reject, err);
          }
        };
        pump();
      });
      if (onProgress) onProgress(received, total || received);
      if (sha1 || sha256) {
        const actual = await hashFile(tmp, sha1 ? 'sha1' : 'sha256');
        const expected = sha1 || sha256;
        if (actual !== expected) throw new Error(`Хэш не совпал: ${url} (${actual} != ${expected})`);
      }
      if (typeof total === 'number' && total > 0 && received !== total) {
        throw new Error(`Неполная загрузка: ${received}/${total} байт — ${url}`);
      }
      fs.renameSync(tmp, dest);
      return { skipped: false, path: dest, bytes: received };
    } catch (err) {
      lastErr = err;
      try {
        fs.rmSync(tmp, { force: true });
      } catch {
        /* ignore */
      }
      if (attempt < attempts) {
        const wait = 800 * 2 ** (attempt - 1) + Math.floor(Math.random() * 500);
        require('./logger').warn(`Ошибка загрузки (попытка ${attempt}/${attempts}) ${url}: ${err.message}. Повтор через ${wait} мс`);
        await sleep(wait);
      }
    }
  }
  throw lastErr;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;
  let failed = null;
  async function worker() {
    for (;;) {
      const i = index;
      index += 1;
      if (i >= items.length || failed) return;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        failed = failed || err;
        return;
      }
    }
  }
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker);
  await Promise.all(workers);
  if (failed) throw failed;
  return results;
}

module.exports = {
  USER_AGENT,
  fetchWithRetry,
  getJson,
  getText,
  download,
  mapLimit,
  hashFile,
  fileSize,
  sleep
};

