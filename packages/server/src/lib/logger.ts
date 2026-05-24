type Level = 'debug' | 'info' | 'warn' | 'error';

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const minLevel: Level = (process.env.LOG_LEVEL as Level) ?? 'info';

function emit(level: Level, msg: string, ctx?: Record<string, unknown>) {
  if (order[level] < order[minLevel]) return;
  const ts = new Date().toISOString();
  const line = ctx
    ? `${ts} [${level}] ${msg} ${JSON.stringify(ctx)}`
    : `${ts} [${level}] ${msg}`;
  // eslint-disable-next-line no-console
  console[level === 'debug' ? 'log' : level](line);
}

export const logger = {
  debug: (m: string, ctx?: Record<string, unknown>) => emit('debug', m, ctx),
  info: (m: string, ctx?: Record<string, unknown>) => emit('info', m, ctx),
  warn: (m: string, ctx?: Record<string, unknown>) => emit('warn', m, ctx),
  error: (m: string, ctx?: Record<string, unknown>) => emit('error', m, ctx),
};
