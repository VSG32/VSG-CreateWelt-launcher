const fs = require('fs');
const { paths } = require('./paths');

function ensureLogDirs() {
  fs.mkdirSync(paths.logs, { recursive: true });
}

function ts() {
  return new Date().toISOString();
}

function fmt(args) {
  return args
    .map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === 'object') {
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      }
      return String(a);
    })
    .join(' ');
}

function append(file, level, args) {
  ensureLogDirs();
  const line = `[${ts()}] [${level}] ${fmt(args)}\n`;
  try {
    fs.appendFileSync(file, line, 'utf8');
  } catch {
    /* ignore logging failures */
  }
  if (level === 'ERROR') {
    // eslint-disable-next-line no-console
    console.error(line.trimEnd());
  }
}

const logger = {
  info: (...args) => append(paths.launcherLog, 'INFO', args),
  warn: (...args) => append(paths.launcherLog, 'WARN', args),
  error: (...args) => {
    append(paths.launcherLog, 'ERROR', args);
    append(paths.errorLog, 'ERROR', args);
  },
  game: (...args) => append(paths.launcherLog, 'GAME', args)
};

module.exports = logger;
