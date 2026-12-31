import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { GeminiClient, type CreateInteraction } from '../../src/services/gemini-client.js';
import { captureLogs } from '../support/capture-logs.js';
import { fact, FakeModel } from '../support/fake-model.js';
import { sampleRequest } from '../support/sample.js';

let logs: ReturnType<typeof captureLogs>;
beforeEach(() => { logs = captureLogs(); });
afterEach(() => { logs.stop(); });

const gemini = (create: CreateInteraction) => createApp({ model: new GeminiClient({ create, model: 'test-model', timeoutMs: 30 }) });
const apiError = (status: number) => Object.assign(new Error('KEY-abc123 rejected: door ajar in 205'), { name: 'ApiError', status });
const send = (app: ReturnType<typeof createApp>) => request(app).post('/handover').send(sampleRequest('2026-05-30'));

describe('model failures', () => {
  it.each<[string, CreateInteraction, string, string]>([
    ['a timeout', () => new Promise(() => {}), 'MODEL_TIMEOUT', 'now'],
    ['a server error', async () => { throw apiError(503); }, 'MODEL_UNAVAILABLE', 'now'],
    ['a network error', async () => { throw new TypeError('fetch failed'); }, 'MODEL_UNAVAILABLE', 'now'],
    ['a used up quota', async () => { throw apiError(429); }, 'MODEL_QUOTA', 'later'],
    ['a rejected key', async () => { throw apiError(403); }, 'MODEL_MISCONFIGURED', 'no'],
    ['output that is not JSON', async () => ({ status: 'completed', output_text: 'all clear' }), 'MODEL_INVALID_OUTPUT', 'now'],
    ['output in another shape', async () => ({ status: 'completed', output_text: '{"items":[]}' }), 'MODEL_INVALID_OUTPUT', 'now'],
    ['cut off output', async () => ({ status: 'incomplete', output_text: '{' }), 'MODEL_INVALID_OUTPUT', 'now'],
  ])('returns a safe 502 for %s and says whether retrying helps', async (_name, create, code, retry) => {
    const res = await send(gemini(create));
    expect(res.status).toBe(502);
    expect(res.body.error).toMatchObject({ code, retry, requestId: res.headers['x-request-id'] });
    // The advice is in one place, so that a page can show it once.
    expect(res.body.error.message).not.toMatch(/try/i);
    expect(res.body).not.toHaveProperty('items');
    expect(res.text).not.toMatch(/KEY-abc123|door ajar|stack/);

    const failure = logs.entries().find((l) => l.message === 'request failed')!;
    expect(failure).toMatchObject({ level: 'error', code, status: 502, hotelId: 'lumen-sg', morningDate: '2026-05-30', requestId: res.headers['x-request-id'] });
    expect(failure.modelDurationMs).toEqual(expect.any(Number));
    expect(logs.lines.join()).not.toMatch(/KEY-abc123|door ajar/);
  });

  it('hides one short failure of the model from the user and logs both attempts', async () => {
    let calls = 0;
    const model = new GeminiClient({ model: 'test-model', timeoutMs: 1000, retryDelayMs: 5, create: async () => {
      calls += 1;
      if (calls === 1) throw apiError(503);
      return { status: 'completed', output_text: '{"facts":[],"dates":[],"chatter":[]}' };
    } });
    const app = createApp({ model });
    expect((await send(app)).status).toBe(200);
    expect((await send(app)).status).toBe(200);
    // The second request is answered from memory.
    expect(logs.entries().filter((l) => l.message === 'handover generated').map((l) => l.modelAttempts)).toEqual([2, 0]);
    expect(logs.lines.join()).not.toMatch(/KEY-abc123|door ajar/);
  });

  it.each([[503, 2], [429, 1]])('logs the attempts of a request that failed with %i', async (status, modelAttempts) => {
    const model = new GeminiClient({ model: 'test-model', timeoutMs: 1000, retryDelayMs: 5, create: async () => { throw apiError(status); } });
    expect((await send(createApp({ model }))).status).toBe(502);
    expect(logs.entries().find((l) => l.message === 'request failed')).toMatchObject({ modelAttempts, upstreamStatus: status });
  });

  it('calls the model again after invalid output instead of remembering it', async () => {
    let calls = 0;
    const app = gemini(async () => { calls += 1; return { status: 'completed', output_text: calls === 1 ? '{"items":[]}' : '{"facts":[],"dates":[],"chatter":[]}' }; });
    expect((await send(app)).status).toBe(502);
    expect((await send(app)).status).toBe(200);
  });
});

describe('request ID', () => {
  it('is returned in a header, is new for each request and is not taken from the caller', async () => {
    const app = createApp({ model: new FakeModel() });
    const a = await send(app);
    const b = await request(app).post('/handover').set('X-Request-Id', 'forged').send(sampleRequest('2026-05-30'));
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.headers['x-request-id']).not.toBe('forged');
    expect(b.headers['x-request-id']).not.toBe(a.headers['x-request-id']);
    expect(Object.keys(a.body).sort()).toEqual(['items', 'morningDate', 'sources', 'warnings']);
  });
});

describe('logs', () => {
  it('describe a handover with counts and durations', async () => {
    const res = await send(createApp({ model: new FakeModel() }));
    const line = logs.entries().find((l) => l.message === 'handover generated')!;
    expect(line).toMatchObject({
      level: 'info', requestId: res.headers['x-request-id'], hotelId: 'lumen-sg', morningDate: '2026-05-30',
      eventsReceived: 26, eventsAfterCutoff: 0, logSections: 1, factsAccepted: 9, factsRejected: 0, unreadPassages: 0,
      items: { act: 7, pending: 5, fyi: 7 }, warnings: 0,
    });
    expect(line.durationMs).toEqual(expect.any(Number));
    expect(line.modelDurationMs).toEqual(expect.any(Number));
    expect(logs.entries().find((l) => l.message === 'request completed')).toMatchObject({ method: 'POST', route: '/handover', status: 200, requestId: line.requestId });
  });

  it('say why each statement was removed and where its log text went', async () => {
    const app = createApp({ model: new FakeModel({
      facts: [fact('Pool closed by police.'), fact('Pretty quiet night overall.', { affectedRooms: ['999'] }), { ...fact('Pretty quiet night overall.'), topic: 'Priya Nair' }],
      dates: [], chatter: [],
    }) });
    await send(app);
    const line = logs.entries().find((l) => l.message === 'statements removed')!;
    expect(line.level).toBe('warn');
    expect(line.removed).toEqual([
      { reason: 'quote_not_found', fact: 0, section: 1, topic: 'other' },
      { reason: 'room_not_in_quote', fact: 1, section: 1, topic: 'other' },
      { reason: 'invalid_fact', fact: 2, fields: ['topic'] },
    ]);
    expect(line.unreadSources.length).toBeGreaterThan(0);
  });

  it('name the invalid fields of a rejected request', async () => {
    const res = await request(createApp({ model: new FakeModel() })).post('/handover').send({ ...sampleRequest('2026-02-30') });
    expect(logs.entries().find((l) => l.message === 'request failed')).toMatchObject({
      level: 'warn', status: 400, code: 'INVALID_REQUEST', fields: ['morningDate'], hotelId: 'lumen-sg', requestId: res.headers['x-request-id'],
    });
  });

  it('never hold guest names, log text, quotes or keys', async () => {
    const payload = sampleRequest('2026-05-30');
    await send(createApp({ model: new FakeModel() }));
    await send(createApp({ model: new FakeModel({ facts: [fact('Hannah Lim owes money.')], dates: [], chatter: [] }) }));
    await send(gemini(async () => { throw apiError(500); }));
    await request(createApp({ model: new FakeModel() })).post('/handover').send({ ...payload, events: payload.events.map((e) => ({ ...e, room: 1 })) });
    await request(createApp({ model: new FakeModel() })).post('/handover').set('Content-Type', 'application/json').send('{"guest":"Hannah Lim"');
    // For this body the JSON parser repeats the text in its own error message.
    await request(createApp({ model: new FakeModel() })).post('/handover').set('Content-Type', 'application/json').send('Hannah Lim left');
    await request(createApp({ model: new FakeModel() })).get('/rooms/Hannah%20Lim?key=KEY-abc123').set('Authorization', 'KEY-abc123');

    const output = logs.lines.join('\n');
    expect(logs.lines.length).toBeGreaterThan(8);
    const names = payload.events.flatMap((e) => (e.guest ? String(e.guest).split(' ') : [])).filter((n) => n.length > 3);
    for (const name of [...names, 'Hannah', 'KEY-abc123', 'Lumen Boutique']) expect(output).not.toContain(name);
    // Any run of four words from the input would mean that its text was logged.
    const texts = [...payload.events.map((e) => String(e.description)), payload.proseText];
    for (const text of texts) {
      const words = text.split(/\s+/);
      for (let i = 0; i + 4 <= words.length; i += 1) expect(output).not.toContain(words.slice(i, i + 4).join(' '));
    }
    expect(output).not.toMatch(/保险箱|护照/);
  });
});
