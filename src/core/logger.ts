export type LogLevel = "silent" | "error" | "warn" | "info" | "debug";

const LEVELS: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

let currentLevel: LogLevel = "info";

export function setLogLevel(level: LogLevel): void {
  currentLevel = level;
}

export function getLogLevel(): LogLevel {
  return currentLevel;
}

function shouldLog(level: LogLevel): boolean {
  return LEVELS[level] <= LEVELS[currentLevel];
}

export const logger = {
  error: (msg: string, ...args: unknown[]): void => {
    if (shouldLog("error")) {
      console.error(`asm: error: ${msg}`, ...args);
    }
  },

  warn: (msg: string, ...args: unknown[]): void => {
    if (shouldLog("warn")) {
      console.warn(`asm: warn: ${msg}`, ...args);
    }
  },

  info: (msg: string, ...args: unknown[]): void => {
    if (shouldLog("info")) {
      console.log(`asm: ${msg}`, ...args);
    }
  },

  debug: (msg: string, ...args: unknown[]): void => {
    if (shouldLog("debug")) {
      console.log(`asm: debug: ${msg}`, ...args);
    }
  },

  /** Log without prefix (for summaries, etc.) */
  raw: (msg: string, ...args: unknown[]): void => {
    if (shouldLog("info")) {
      console.log(msg, ...args);
    }
  },
};
