import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { logger } from '../src/logger.js';
import { GeminiClient, type CreateInteraction } from '../src/services/gemini-client.js';
import { FakeModel } from '../tests/support/fake-model.js';

// Local use only. The build includes src alone, so this never reaches a deployment.
const args = process.argv.slice(2);
const blocked = args.includes('--blocked');
const config = readConfig(process.env);
if (blocked) config.rateLimit.max = 0;

const apiError = (status: number) => async () => { throw Object.assign(new Error('fake failure'), { status }); };
// Only the call to Google is replaced, so the real client turns each failure into its error.
const FAILURES: Record<string, CreateInteraction> = {
  unavailable: apiError(503),
  quota: apiError(429),
  misconfigured: apiError(403),
  timeout: () => new Promise(() => {}),
  'invalid-output': async () => ({ status: 'completed', output_text: 'not JSON' }),
};

const start = () => {
  const kind = args.includes('--fail') ? args.find((a) => !a.startsWith('--')) ?? 'unavailable' : null;
  const create = kind === null ? null : FAILURES[kind];
  if (create === undefined) {
    console.error(`Unknown kind of failure. Use one of: ${Object.keys(FAILURES).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const model = create ? new GeminiClient({ create, model: 'fake', timeoutMs: 2_500 }) : new FakeModel();
  createApp({ model, config }).listen(config.port, '127.0.0.1', () =>
    logger.info('service started with a fake model', { port: config.port, modelFails: kind, rateLimitUsedUp: blocked }));
};
start();
