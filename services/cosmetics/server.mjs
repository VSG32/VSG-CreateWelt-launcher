import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const slots = new Map([
  ['wings_cyan', 'back'], ['wings_void', 'back'], ['wings_neon', 'back'], ['wings_angel', 'back'],
  ['hat_crown', 'head'], ['aura_cyan', 'feet']
]);
const nickPattern = /^[a-z0-9_]{3,16}$/i;
const digest = value => createHash('sha256').update(value).digest();
const validItems = items => Array.isArray(items) && items.length <= 3 &&
  items.every(id => slots.has(id)) && new Set(items.map(id => slots.get(id))).size === items.length;

function store(dir, name, data) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, name);
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(temp, file);
}

export function issue(dir, nick) {
  if (!nickPattern.test(nick || '')) throw new Error('Expected player name, 3–16 ASCII letters, digits or underscores');
  const code = randomBytes(32).toString('base64url');
  store(dir, 'key-' + nick.toLowerCase(), { hash: digest(code).toString('hex') });
  return code;
}

export function createService(dir) {
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  const players = Object.create(null);
  for (const file of fs.readdirSync(dir).filter(f => /^look-[a-z0-9_]{3,16}$/.test(f))) {
    const { items } = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (validItems(items) && items.length) players[file.slice(5)] = items;
  }
  let snapshot;
  return http.createServer({ requestTimeout: 10000, headersTimeout: 10000 }, async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(data || '{}');
    };
    if (req.url === '/health' && req.method === 'GET') return reply(200, '{"ok":true}');
    if (req.url !== '/cosmetics.json') return reply(404);
    if (req.method === 'GET') return reply(200, snapshot ??= JSON.stringify({ players }));
    if (req.method !== 'PUT') return reply(405);
    if (req.headers['content-type'] !== 'application/json') return reply(415);
    if (Number(req.headers['content-length']) > 1024) return reply(413);
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1024) return reply(413);
      }
      const { nick, items } = JSON.parse(body);
      if (typeof nick !== 'string' || !nickPattern.test(nick) || !validItems(items)) return reply(400);
      const id = nick.toLowerCase();
      const code = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || '')?.[1];
      const key = path.join(dir, 'key-' + id);
      if (!code || !fs.existsSync(key)) return reply(403);
      const { hash } = JSON.parse(fs.readFileSync(key, 'utf8'));
      if (!timingSafeEqual(digest(code), Buffer.from(hash, 'hex'))) return reply(403);
      store(dir, 'look-' + id, { items });
      if (items.length) players[id] = items;
      else delete players[id];
      snapshot = undefined;
      reply(200, '{"ok":true}');
    } catch (error) {
      reply(error instanceof SyntaxError || error instanceof TypeError ? 400 : 500);
    }
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const dir = path.resolve(process.env.DATA_DIR || 'data');
  const [, , command, nick] = process.argv;
  if (command === 'issue') {
    // Deliberate one-time output on the administrator's terminal, never from the HTTP server.
    process.stdout.write(issue(dir, nick) + '\n');
  } else if (command === 'revoke' && nickPattern.test(nick || '')) {
    fs.rmSync(path.join(dir, 'key-' + nick.toLowerCase()), { force: true });
  } else if (!command) {
    const port = Number(process.env.PORT || 8787);
    createService(dir).listen(port, process.env.HOST || '127.0.0.1', () => console.log('VSG Cosmetics listening on port', port));
  } else throw Error('Usage: node server.mjs [issue|revoke PlayerName]');
}
