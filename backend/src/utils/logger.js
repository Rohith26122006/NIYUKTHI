'use strict';

const { redactText } = require('./redact');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

function replacer(_key, value) {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
}

/**
 * Minimal JSON-lines logger. Everything is passed through credential redaction,
 * so a connection string that sneaks into an error message is never written out.
 */
function createLogger({ level = 'info', write = (line) => process.stdout.write(`${line}\n`) } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;

  const log = (lvl, msg, meta) => {
    if (LEVELS[lvl] < threshold) return;
    const entry = { time: new Date().toISOString(), level: lvl, msg: redactText(msg) };
    if (meta !== undefined) {
      try {
        entry.meta = JSON.parse(redactText(JSON.stringify(meta, replacer)));
      } catch {
        entry.meta = '[unserialisable]';
      }
    }
    write(JSON.stringify(entry));
  };

  return {
    debug: (m, meta) => log('debug', m, meta),
    info: (m, meta) => log('info', m, meta),
    warn: (m, meta) => log('warn', m, meta),
    error: (m, meta) => log('error', m, meta),
  };
}

module.exports = { createLogger };
