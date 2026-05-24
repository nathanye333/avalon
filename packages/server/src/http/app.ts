import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';

export interface HttpAppConfig {
  corsOrigin: string | 'reflect';
  webDistPath?: string;
}

export function createApp(config: HttpAppConfig): Express {
  const app = express();

  const corsOptions =
    config.corsOrigin === 'reflect'
      ? { origin: true, credentials: true as const }
      : { origin: config.corsOrigin, credentials: true as const };

  app.use(cors(corsOptions));
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true, ts: Date.now() });
  });

  if (config.webDistPath) {
    const dist = path.resolve(config.webDistPath);
    // fallthrough: true (default) — missing files reach the SPA handler below.
    app.use(express.static(dist));

    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/socket.io') ||
        req.path === '/health'
      ) {
        return next();
      }
      res.sendFile(path.join(dist, 'index.html'), (err) => {
        if (err) next(err);
      });
    });
  }

  return app;
}
