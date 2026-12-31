import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/config.js';

describe('configuration', () => {
  it('has safe defaults', () => {
    expect(readConfig({})).toEqual({ port: 3000, trustProxyHops: 0, modelTimeoutMs: 30_000, rateLimit: { windowMs: 60_000, max: 30 } });
  });
  it.each(['PORT', 'RATE_LIMIT_MAX', 'RATE_LIMIT_WINDOW_MS', 'TRUST_PROXY_HOPS', 'MODEL_TIMEOUT_MS'])('refuses a wrong %s without repeating the value', (name) => {
    expect(() => readConfig({ [name]: 'secret-value' })).toThrow(new RegExp(name));
    expect(() => readConfig({ [name]: 'secret-value' })).not.toThrow(/secret-value/);
  });
  it('does not accept "true" for the proxy, because that trusts every header', () => {
    expect(() => readConfig({ TRUST_PROXY_HOPS: 'true' })).toThrow();
  });
});
