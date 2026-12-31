import { EventEmitter } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { startServer } from '../../src/server.js';
import { captureLogs } from '../support/capture-logs.js';
import { DownModel, FakeModel } from '../support/fake-model.js';
import { sampleRequest } from '../support/sample.js';

describe('GET /health', () => {
  it('answers without the model, the rate limit or any settings', async () => {
    const model = new DownModel();
    const app = createApp({ model, config: { trustProxyHops: 0, rateLimit: { windowMs: 60_000, max: 1 } } });
    const logs = captureLogs();
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).get('/health');
      expect([res.status, res.body]).toEqual([200, { status: 'ok' }]);
      expect(res.headers).not.toHaveProperty('ratelimit');
    }
    logs.stop();
    expect(model.calls).toBe(0);
    // Render asks every few seconds, which would bury the lines that matter.
    expect(logs.lines).toEqual([]);
    expect((await request(app).post('/handover').send({})).status).toBe(400);
  });
});

describe('proxy check', () => {
  it('logs how many addresses the proxies added, but not the addresses', async () => {
    const logs = captureLogs();
    await request(createApp({ model: new DownModel() })).post('/handover').set('X-Forwarded-For', '203.0.113.7, 198.51.100.1').send({});
    logs.stop();
    expect(logs.entries().find((l) => l.message === 'request completed')!.forwardedForCount).toBe(2);
    expect(logs.lines.join()).not.toMatch(/203\.0\.113|198\.51\.100/);
  });
});

describe('shutdown', () => {
  it('finishes the running request on SIGTERM, refuses new ones and then stops', async () => {
    let arrived = () => {};
    const inModel = new Promise<void>((resolve) => { arrived = resolve; });
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const fake = new FakeModel();
    const model = { extract: async () => { arrived(); await gate; return fake.extract(); } };
    const signals = new EventEmitter();
    const server = await startServer(createApp({ model }), 0, signals);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect((server.address() as AddressInfo).address).toBe('0.0.0.0');

    const running = fetch(`${url}/handover`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sampleRequest('2026-05-30')) });
    await inModel;
    const closed = new Promise((resolve) => { server.on('close', resolve); });
    signals.emit('SIGTERM');
    await expect(fetch(`${url}/health`)).rejects.toThrow();
    release();
    expect((await running).status).toBe(200);
    await closed;
  });

  it('reports a port that is in use instead of saying that it started', async () => {
    const app = createApp({ model: new DownModel() });
    const server = await startServer(app, 0, new EventEmitter());
    await expect(startServer(app, (server.address() as AddressInfo).port, new EventEmitter())).rejects.toThrow(/EADDRINUSE/);
    server.close();
  });
});
