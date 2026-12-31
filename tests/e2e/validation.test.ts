import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { DownModel, FakeModel } from '../support/fake-model.js';

const SECRET = 'Zed Quill 4471';
const event = (over: object = {}) => ({
  id: 'e1', timestamp: '2027-02-02T23:30:00+07:00', type: 'maintenance', room: '401', guest: null, description: 'Aircon not cooling.', status: 'unresolved', ...over,
});
const body = (over: object = {}): Record<string, unknown> => ({
  hotel: { id: 'test-inn', name: 'Test Inn', timezone: '+07:00' }, events: [event()], proseText: '', morningDate: '2027-02-03', ...over,
});
const without = (key: string) => { const b = body(); delete b[key]; return b; };
const post = (payload: unknown, app = createApp({ model: new DownModel() })) => request(app).post('/handover').send(payload as object);

describe('invalid requests', () => {
  it.each([
    ['missing hotel', without('hotel'), 'hotel'],
    ['missing events', without('events'), 'events'],
    ['missing proseText', without('proseText'), 'proseText'],
    ['missing morningDate', without('morningDate'), 'morningDate'],
    ['events that are not a list', body({ events: SECRET }), 'events'],
    ['proseText that is not text', body({ proseText: { note: SECRET } }), 'proseText'],
    ['an impossible date', body({ morningDate: '2027-02-30' }), 'morningDate'],
    ['a date in another format', body({ morningDate: SECRET }), 'morningDate'],
    ['a date far outside any feed', body({ morningDate: '9999-12-31' }), 'morningDate'],
    ['a timezone name', body({ hotel: { id: 'a', name: SECRET, timezone: SECRET } }), 'hotel.timezone'],
    ['an impossible offset', body({ hotel: { id: 'a', name: 'A', timezone: '+25:00' } }), 'hotel.timezone'],
    ['a room that is a number', body({ events: [event(), event({ id: 'e2', room: 4471 })] }), 'events.1.room'],
    ['a description that is not text', body({ events: [event({ description: [SECRET] })] }), 'events.0.description'],
    ['a timestamp without an offset', body({ events: [event({ timestamp: '2027-02-02T23:30:00' })] }), 'events.0.timestamp'],
    ['an impossible timestamp', body({ events: [event({ timestamp: '2027-02-30T23:30:00+07:00' })] }), 'events.0.timestamp'],
    ['an event that is null', body({ events: [null] }), 'events.0'],
    ['a body that is a list', [SECRET], 'body'],
  ])('rejects %s and names the field', async (_name, payload, field) => {
    const res = await post(payload);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'INVALID_REQUEST', retry: 'no', requestId: expect.any(String) });
    expect(res.body.error.fields.map((f: { field: string }) => f.field)).toContain(field);
    for (const f of res.body.error.fields) expect(f.problem).toMatch(/must/);
    expect(res.text).not.toMatch(/Zed|Quill|4471|stack|node_modules/);
  });

  const withTime = (timestamp: unknown) => body({ events: [event({ timestamp })] });
  const withZone = (timezone: unknown) => body({ hotel: { id: 'a', name: 'A', timezone } });
  const DATE = /such as 2026-05-30$/;
  const TIME = /such as 2026-05-30T01:15:00\+08:00$/;
  it.each<[string, unknown, string, RegExp, RegExp]>([
    ['a missing date', without('morningDate'), 'morningDate', /^is missing;/, DATE],
    ['a date of the wrong type', body({ morningDate: 20260530 }), 'morningDate', /^has the wrong type; it must be text/, DATE],
    ['a date in the wrong format', body({ morningDate: '30/05/2027' }), 'morningDate', /^has the wrong format; it must be YYYY-MM-DD/, DATE],
    ['a date that does not exist', body({ morningDate: '2027-02-30' }), 'morningDate', /^is a date that does not exist;/, DATE],
    ['a year out of range', body({ morningDate: '1999-02-03' }), 'morningDate', /^has a year out of range; it must be from 2000 to 2099/, DATE],
    ['a timestamp in the wrong format', withTime('2 Feb 2027 23:30'), 'events.0.timestamp', /^has the wrong format;/, TIME],
    ['a timestamp whose date does not exist', withTime('2027-02-30T23:30:00+07:00'), 'events.0.timestamp', /^has a date that does not exist;/, TIME],
    ['a timestamp whose time does not exist', withTime('2027-02-02T25:30:00+07:00'), 'events.0.timestamp', /^has a time that does not exist;/, TIME],
    ['a timestamp without an offset', withTime('2027-02-02T23:30:00'), 'events.0.timestamp', /^has no offset;/, TIME],
    ['a timestamp with an impossible offset', withTime('2027-02-02T23:30:00+27:00'), 'events.0.timestamp', /^has an offset that does not exist;/, TIME],
    ['a timestamp with a year out of range', withTime('1999-02-02T23:30:00+07:00'), 'events.0.timestamp', /^has a year out of range;/, TIME],
    ['a missing timestamp', withTime(undefined), 'events.0.timestamp', /^is missing;/, TIME],
    ['a timezone name', withZone('Asia/Jakarta'), 'hotel.timezone', /^has the wrong format;/, /such as \+08:00$/],
    ['a timezone out of range', withZone('+25:00'), 'hotel.timezone', /^is out of range; it must be from -14:00 to \+14:00/, /such as \+08:00$/],
    ['a missing list', without('events'), 'events', /^is missing; it must be a list$/, /./],
    ['a list of the wrong type', body({ events: 'none' }), 'events', /^has the wrong type; it must be a list$/, /./],
    ['a missing object', without('hotel'), 'hotel', /^is missing; it must be an object$/, /./],
    ['a missing text', body({ events: [event({ description: undefined })] }), 'events.0.description', /^is missing; it must be text$/, /./],
    ['a room of the wrong type', body({ events: [event({ room: 112 })] }), 'events.0.room', /^has the wrong type; it must be text or null, such as "112"$/, /./],
    ['an empty ID', body({ events: [event({ id: '' })] }), 'events.0.id', /^is empty; it must be text of 1 to 200 characters$/, /./],
    ['an ID that is too long', body({ events: [event({ id: 'x'.repeat(201) })] }), 'events.0.id', /^is too long; it must be text of 1 to 200 characters$/, /./],
  ])('gives the exact reason for %s', async (_name, payload, field, reason, example) => {
    const res = await post(payload);
    expect(res.status).toBe(400);
    // One problem for each field, so the reader sees a single reason.
    expect(res.body.error.fields).toHaveLength(1);
    expect(res.body.error.fields[0].field).toBe(field);
    expect(res.body.error.fields[0].problem).toMatch(reason);
    expect(res.body.error.fields[0].problem).toMatch(example);
  });

  it.each(['2027-02-02T23:30+07:00', '2027-02-02T23:30:00.123+07:00', '2027-02-02T16:30:00Z', '2028-02-29T23:30:00+07:00'])('still accepts the timestamp %s', async (timestamp) => {
    expect((await post(body({ events: [event({ timestamp })], morningDate: '2028-03-01' }))).status).toBe(200);
  });

  it.each(['{"hotel":', '', 'Zed Quill 4471', '{"a":1}}'])('rejects malformed JSON: %j', async (text) => {
    const res = await request(createApp({ model: new DownModel() })).post('/handover').set('Content-Type', 'application/json').send(text);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(text === '' ? 'INVALID_REQUEST' : 'MALFORMED_JSON');
    expect(res.text).not.toMatch(/Zed|Quill|4471|position/);
  });

  it('rejects an oversized body with 413', async () => {
    const res = await post(body({ proseText: 'x'.repeat(1_100_000) }));
    expect(res.status).toBe(413);
    expect(res.body.error).toMatchObject({ code: 'BODY_TOO_LARGE', retry: 'no' });
  });
});

describe('unusual but valid requests', () => {
  it('keeps the rest of the feed when one event is unusual', async () => {
    const res = await post(body({ events: [event({ id: 'odd', type: 'teleport', status: '???', room: null, description: '' }), event()] }));
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.warnings.join()).toMatch(/odd.*unknown status/);
    expect(res.body.items.find((i: { refs: string[] }) => i.refs.includes('odd')).text).toMatch(/no description/i);
  });

  it('keeps both events that share an ID', async () => {
    const res = await post(body({ events: [event(), event({ room: '402', description: 'Aircon leaking.' })] }));
    expect(res.status).toBe(200);
    expect(Object.values(res.body.sources)).toEqual(expect.arrayContaining([{ text: 'Aircon not cooling.' }, { text: 'Aircon leaking.' }]));
    expect(res.body.warnings.join()).toMatch(/more than once/);
  });

  it('gives the same result for events out of order', async () => {
    const events = [event(), event({ id: 'e2', timestamp: '2027-02-03T02:00:00+07:00', description: 'Aircon repaired.', status: 'resolved' })];
    const [a, b] = [await post(body({ events })), await post(body({ events: [...events].reverse() }))];
    expect(b.body).toEqual(a.body);
  });

  it('serves empty events with prose, empty prose with events, and warns when both are empty', async () => {
    const model = () => createApp({ model: new FakeModel({ facts: [], dates: [], chatter: [] }) });
    const prose = await post(body({ events: [], proseText: '## Night of 2 Feb\n- Tap broken in 401.' }), model());
    expect([prose.status, prose.body.items.length]).toEqual([200, 1]);
    const events = await post(body());
    expect([events.status, events.body.items.length]).toEqual([200, 1]);
    const none = await post(body({ events: [] }));
    expect([none.status, none.body.warnings]).toEqual([200, ['No input received; verify the feed.']]);
  });

  it('warns for a morning with no data instead of claiming that all is clear', async () => {
    const before = await post(body({ morningDate: '2027-01-15' }));
    expect(before.body).toMatchObject({ items: [], warnings: [expect.stringMatching(/no entries/i)] });
    const after = await post(body({ morningDate: '2027-02-05' }));
    expect(after.body.items).toHaveLength(1);
    expect(after.body.warnings.join()).toMatch(/no entries.*4 Feb.*5 Feb/i);
  });

  it('stays quick and brief when one event is decades old', async () => {
    const res = await post(body({ events: [event({ id: 'old', timestamp: '2001-01-01T01:00:00+07:00', status: 'resolved' }), event()] }));
    expect(res.status).toBe(200);
    expect(res.body.warnings.length).toBeLessThan(5);
  });

  it.each(['passport ', 'locked in ', 'water ', 'nobody ', 'guest ', 'lift ', 'pouring ', 'room 1, '])('is not slowed down by a long text of %j', async (word) => {
    const long = word.repeat(Math.ceil(200_000 / word.length));
    const app = createApp({ model: new FakeModel({ facts: [], dates: [], chatter: [] }) });
    const startedAt = performance.now();
    const res = await post(body({ events: [event({ type: 'note', room: null, description: long })], proseText: `## Night of 2 Feb\n${long}` }), app);
    expect(res.status).toBe(200);
    expect(performance.now() - startedAt).toBeLessThan(2_000);
  }, 60_000);
});
