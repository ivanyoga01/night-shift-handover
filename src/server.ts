import { createServer, type Server } from 'node:http';
import type { EventEmitter } from 'node:events';
import type { Express } from 'express';
import { logger } from './logger.js';

// Hosts for containers often send SIGKILL 30 seconds after SIGTERM, so stop before that and still write a log line.
const SHUTDOWN_LIMIT_MS = 25_000;

export const startServer = (app: Express, port: number, signals: Pick<EventEmitter, 'once'> = process): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = createServer(app);
    server.once('error', reject);
    // The host must be reachable from outside the container.
    server.listen(port, '0.0.0.0', () => resolve(server));

    const stop = (signal: string) => {
      logger.info('service stopping', { signal });
      const timer = setTimeout(() => {
        logger.warn('requests were cut off at shutdown');
        server.closeAllConnections();
      }, SHUTDOWN_LIMIT_MS);
      timer.unref();
      server.close(() => {
        clearTimeout(timer);
        logger.info('service stopped');
      });
    };
    signals.once('SIGTERM', () => stop('SIGTERM'));
    signals.once('SIGINT', () => stop('SIGINT'));
  });
