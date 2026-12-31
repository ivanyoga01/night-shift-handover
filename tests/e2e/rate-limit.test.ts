import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { DownModel } from '../support/fake-model.js';

const empty = { hotel: { id: 'a', name: 'A', timezone: '+07:00' }, events: [], proseText: '', morningDate: '2027-02-03' };
const app = (trustProxyHops: number) => createApp({ model: new DownModel(), config: { trustProxyHops, rateLimit: { windowMs: 60_000, max: 2 } } });
const post = (target: ReturnType<typeof app>, forwardedFor?: string) => {
  const req = request(target).post('/handover');
  return (forwardedFor ? req.set('X-Forwarded-For', forwardedFor) : req).send(empty);
};
const statuses = async (target: ReturnType<typeof app>, ips: Array<string | undefined>) => {
  const seen: number[] = [];
  for (const ip of ips) seen.push((await post(target, ip)).status);
  return seen;
};

describe('rate limit', () => {
  it('returns 429 over the limit and says when to retry', async () => {
    const target = app(0);
    expect(await statuses(target, [undefined, undefined])).toEqual([200, 200]);
    const res = await post(target);
    expect(res.status).toBe(429);
    expect(res.body.error).toMatchObject({ code: 'RATE_LIMITED', retry: 'later', requestId: expect.any(String) });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('counts clients behind the known proxy separately', async () => {
    expect(await statuses(app(1), ['198.51.100.1', '198.51.100.1', '198.51.100.2', '198.51.100.1'])).toEqual([200, 200, 200, 429]);
  });

  it('gives no new limit for a forged header behind the proxy', async () => {
    // The proxy appends the real address, so whatever the client sent stands in front of it.
    expect(await statuses(app(1), ['203.0.113.1, 198.51.100.1', '203.0.113.2, 198.51.100.1', '203.0.113.3, 198.51.100.1'])).toEqual([200, 200, 429]);
  });

  it('ignores the header when there is no proxy', async () => {
    expect(await statuses(app(0), ['198.51.100.1', '198.51.100.2', '198.51.100.3'])).toEqual([200, 200, 429]);
  });

  it('also counts requests that are rejected', async () => {
    const target = app(0);
    for (let i = 0; i < 2; i += 1) await request(target).post('/handover').send({});
    expect((await post(target)).status).toBe(429);
  });
});
