import { existsSync, readFileSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/config.js';

const settings = JSON.parse(readFileSync('vercel.json', 'utf8'));

describe('Vercel', () => {
  it('finds the entry file that exports the finished app', async () => {
    // The order and the pattern that @vercel/express uses. The first match wins.
    const names = ['app', 'index', 'server', 'src/app', 'src/index', 'src/server'];
    const files = names.flatMap((name) => ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((extension) => `${name}.${extension}`));
    const entry = files.find((file) => existsSync(file) && /(?:from|require|import)\s*(?:\(\s*)?["']express["']/.test(readFileSync(file, 'utf8')));
    expect(entry).toBe('server.ts');

    const { default: app } = await import('../../server.js') as { default: Express };
    expect((await request(app).get('/health')).body).toEqual({ status: 'ok' });
    expect((await request(app).get('/sample/events.json')).status).toBe(200);
  });

  it('gives the function more time than the model gets, and the sample files it reads', async () => {
    const { config } = await import('../../server.js') as { config: { maxDuration: number } };
    expect(config.maxDuration * 1000).toBeGreaterThan(readConfig({}).modelTimeoutMs + 10_000);
    expect(settings.functions['server.ts'].includeFiles).toBe('docs/assessment/data/**');
  });

  it('sends the same security headers for files that never reach Express', async () => {
    const { default: app } = await import('../../server.js') as { default: Express };
    const { headers } = await request(app).get('/');
    expect(settings.headers[0].source).toBe('/(.*)');
    expect(settings.headers[0].headers).toHaveLength(3);
    for (const { key, value } of settings.headers[0].headers) expect(headers[key.toLowerCase()]).toBe(value);
  });
});
