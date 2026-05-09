import { EventEmitter } from 'node:events';

type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'flag';

const COLORS: Record<string, string> = {
  AUDITOR:  '\x1b[34m',
  FLAG:     '\x1b[31m',
  UPGRADER: '\x1b[35m',
  'PR-GEN': '\x1b[32m',
  PIPELINE: '\x1b[36m',
  SYSTEM:   '\x1b[90m',
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  info:    '\x1b[37m',
  warn:    '\x1b[33m',
  error:   '\x1b[31m',
  success: '\x1b[32m',
  flag:    '\x1b[31;1m',
};

const RESET = '\x1b[0m';

function timestamp(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: false });
}

export interface LogEntry {
  timestamp: string;
  module: string;
  level: LogLevel;
  message: string;
  raw: string;
}

export class Logger extends EventEmitter {
  private entries: LogEntry[] = [];

  private format(module: string, level: LogLevel, message: string): string {
    const ts = timestamp();
    const moduleColor = COLORS[module] ?? COLORS['SYSTEM'];
    const levelColor = LEVEL_COLORS[level];
    const paddedModule = module.padEnd(8);
    return `${RESET}\x1b[90m[${ts}]${RESET} ${moduleColor}[${paddedModule}]${RESET} ${levelColor}${message}${RESET}`;
  }

  log(module: string, level: LogLevel, message: string): void {
    const formatted = this.format(module, level, message);
    const ts = timestamp();
    const raw = `[${ts}] [${module.padEnd(8)}] ${message}`;

    const entry: LogEntry = { timestamp: ts, module, level, message, raw };
    this.entries.push(entry);
    this.emit('log', entry);

    console.log(formatted);
  }

  info(module: string, message: string): void {
    this.log(module, 'info', message);
  }

  warn(module: string, message: string): void {
    this.log(module, 'warn', message);
  }

  error(module: string, message: string): void {
    this.log(module, 'error', message);
  }

  success(module: string, message: string): void {
    this.log(module, 'success', message);
  }

  flag(module: string, message: string): void {
    this.log(module, 'flag', `FLAG — ${message}`);
  }

  getEntries(): readonly LogEntry[] {
    return this.entries;
  }
}
