import fs from 'node:fs';
import path from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  /** @returns A logger that adds the given fields to every line */
  child(bound: LogFields): Logger;
  /** Whether lines at this level are written; use it to skip building expensive debug fields. */
  isEnabled(level: LogLevel): boolean;
}

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

// Read straight from the environment so this module works without the Discord/OpenAI config (e.g. in scripts).
const threshold = parseLevel(process.env.LOG_LEVEL);
const logDir = path.resolve(process.env.LOG_DIR ?? 'logs');
const retentionDays = Number(process.env.LOG_RETENTION_DAYS ?? 14);

function parseLevel(value: string | undefined): LogLevel {
  return value && value in LEVEL_ORDER ? (value as LogLevel) : 'info';
}

/** JSON.stringify replacer: serializes errors with their stack and bigints as strings. */
function replacer(_key: string, value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack, cause: value.cause };
  }
  if (typeof value === 'bigint') return value.toString();
  return value;
}

function localDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

let currentDate = '';
let writeFailed = false;

/** Deletes log files older than the retention period. Failures are ignored. */
function pruneOldLogs(now: Date): void {
  const cutoff = localDate(new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000));
  try {
    for (const file of fs.readdirSync(logDir)) {
      // File names sort chronologically because they are YYYY-MM-DD.log
      if (/^\d{4}-\d{2}-\d{2}\.log$/.test(file) && file.slice(0, 10) < cutoff) {
        fs.rmSync(path.join(logDir, file), { force: true });
      }
    }
  } catch {
    // The log directory may not exist yet
  }
}

function writeToFile(line: string, now: Date): void {
  try {
    const date = localDate(now);
    if (date !== currentDate) {
      fs.mkdirSync(logDir, { recursive: true });
      pruneOldLogs(now);
      currentDate = date;
    }
    fs.appendFileSync(path.join(logDir, `${date}.log`), `${line}\n`);
    writeFailed = false;
  } catch (error) {
    // Logging must never take the bot down; report the first failure of a streak only
    if (!writeFailed) console.error('[ERROR] Failed to write log file:', error);
    writeFailed = true;
  }
}

function createLogger(bound: LogFields): Logger {
  const write = (level: LogLevel, event: string, fields?: LogFields): void => {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[threshold]) return;

    const now = new Date();
    const payload = { ...bound, ...fields };
    const line = JSON.stringify({ time: now.toISOString(), level, event, ...payload }, replacer);
    writeToFile(line, now);
  };

  return {
    debug: (event, fields) => write('debug', event, fields),
    info: (event, fields) => write('info', event, fields),
    warn: (event, fields) => write('warn', event, fields),
    error: (event, fields) => write('error', event, fields),
    child: (extra) => createLogger({ ...bound, ...extra }),
    isEnabled: (level) => LEVEL_ORDER[level] >= LEVEL_ORDER[threshold],
  };
}

export const logger = createLogger({});
