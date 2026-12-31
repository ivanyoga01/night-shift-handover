import { createApp } from './app.js';
import { readConfig } from './config.js';
import { logger } from './logger.js';
import { startServer } from './server.js';
import { createModel } from './services/create-model.js';

try {
  const config = readConfig(process.env);
  await startServer(createApp({ model: createModel(process.env), config }), config.port);
  logger.info('service started', { port: config.port });
} catch (error) {
  logger.error('service did not start', { reason: (error as Error).message });
  process.exitCode = 1;
}
