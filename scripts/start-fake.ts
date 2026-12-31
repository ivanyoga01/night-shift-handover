import { createApp } from '../src/app.js';
import { logger } from '../src/logger.js';
import { FakeModel } from '../tests/support/fake-model.js';

// Local use only. The build includes src alone, so this never reaches a deployment.
const port = Number(process.env.PORT ?? 3000);
createApp({ model: new FakeModel() }).listen(port, '127.0.0.1', () => logger.info('service started with the fake model', { port }));
