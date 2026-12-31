import { createApp } from './app.js';
import { logger } from './logger.js';
import { createModel } from './services/create-model.js';

const port = Number(process.env.PORT ?? 3000);
createApp({ model: createModel(process.env) }).listen(port, () => logger.info('service started', { port }));
