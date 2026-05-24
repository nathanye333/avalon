import { createServer } from 'node:http';
import { loadConfig } from './config.js';
import { createApp } from './http/app.js';
import { logger } from './lib/logger.js';
import { createSocketServer } from './socket/server.js';
import { closePrisma } from './persistence/client.js';

async function main() {
  const config = loadConfig();
  const app = createApp({
    corsOrigin: config.corsOrigin,
    webDistPath: config.serveWeb ? config.webDistPath : undefined,
  });
  const httpServer = createServer(app);

  createSocketServer(httpServer, { corsOrigin: config.corsOrigin });

  httpServer.listen(config.port, config.host, () => {
    const mode = config.serveWeb ? 'host (web + API)' : 'API only';
    logger.info(`Avalon server listening`, {
      port: config.port,
      host: config.host,
      mode,
    });
    if (config.serveWeb) {
      logger.info(`Open locally: http://localhost:${config.port}`);
      logger.info(
        `Friends on your LAN: http://<your-LAN-IP>:${config.port} — use npm run host:tunnel for internet play`
      );
    }
  });

  const shutdown = async (signal: string) => {
    logger.info(`shutting down`, { signal });
    httpServer.close();
    await closePrisma();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('fatal', { err: String(err) });
  process.exit(1);
});
