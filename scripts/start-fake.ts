import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { logger } from '../src/logger.js';
import { DownModel, FakeModel } from '../tests/support/fake-model.js';

// Local use only. The build includes src alone, so this never reaches a deployment.
const fail = process.argv.includes('--fail');
const blocked = process.argv.includes('--blocked');
const config = readConfig(process.env);
if (blocked) config.rateLimit.max = 0;

createApp({ model: fail ? new DownModel() : new FakeModel(), config }).listen(config.port, '127.0.0.1', () =>
  logger.info('service started with a fake model', { port: config.port, modelFails: fail, rateLimitUsedUp: blocked }));
