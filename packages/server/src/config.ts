import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

export interface ServerConfig {
  port: number;
  host: string;
  /** When true, serve packages/web/dist from this process (single-port / tunnel mode). */
  serveWeb: boolean;
  webDistPath: string;
  /**
   * CORS allowed origin for split dev (Vite + API).
   * Use `reflect` to echo the request Origin (tunnel / LAN friendly).
   */
  corsOrigin: string | 'reflect';
}

export function loadConfig(): ServerConfig {
  const serveWeb =
    process.env.SERVE_WEB === '1' || process.env.SERVE_WEB === 'true';

  const corsOrigin = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN
    : serveWeb
      ? 'reflect'
      : 'http://localhost:5173';

  return {
    port: parseInt(process.env.PORT ?? '4000', 10),
    host: process.env.HOST ?? (serveWeb ? '0.0.0.0' : '127.0.0.1'),
    serveWeb,
    webDistPath:
      process.env.WEB_DIST_PATH ??
      path.resolve(serverRoot, '../web/dist'),
    corsOrigin,
  };
}
