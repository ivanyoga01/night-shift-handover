import { createApp } from './app.js';
import type { ModelClient } from './common/types.js';
import { logger } from './logger.js';

// The Gemini client arrives in stage 2. Until then a request with prose fails with 502 instead of
// returning a handover that silently ignores the log.
const model: ModelClient = {
  extractFacts: () => Promise.reject(new Error('No model client is configured')),
};

const port = Number(process.env.PORT ?? 3000);
createApp({ model }).listen(port, () => logger.info('service started', { port }));
