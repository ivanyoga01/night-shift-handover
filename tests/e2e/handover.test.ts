import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Handover, HandoverItem, Priority, State } from '../../src/common/types.js';
import { DownModel, FakeModel } from '../support/fake-model.js';
import { proseText, sampleRequest } from '../support/sample.js';

// Expected values are copied from the hand-derived tables in docs/test-plan.md.
// Prose evidence is named by a snippet, because the service assigns those source IDs.
interface Row {
  thread: string;
  state: State;
  priority: Priority;
  evidence: string[];
  says: RegExp[];
  never?: RegExp[];
}

const P = {
  safe: '保险箱', checkin210: 'gentleman in 210', aircon: 'Room 112 aircon', leak: 'steady drip',
  noShow: '312 那个', deposit: 'the deposit issue from Tuesday', occupancy: 'door ajar',
  wifi: 'the wifi kept dropping', coffee: 'Coffee machine',
};

const may29: Row[] = [
  { thread: '208 safe', state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /cash/i, /28 May or 29 May/, /no (later )?entry/i] },
  { thread: 'passports', state: 'still_open', priority: 'act', evidence: ['evt_0003', 'evt_0009', P.checkin210], says: [/204, 207, 210, 211/, /unclear whose passport/i], never: [/48/, /deadline/i, /overdue/i] },
  { thread: '312 charge', state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /could not verify/i, /settled/i] },
  { thread: '220 request', state: 'new_tonight', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /invoice/i, /05:30/, /no entry records/i] },
  { thread: '205 occupancy', state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /billing/i] },
  { thread: '309 deposit', state: 'still_open', priority: 'pending', evidence: ['evt_0007', P.deposit], says: [/SGD 100/, /deposit/i], never: [/tomorrow/i] },
  { thread: '309 name check', state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i] },
  { thread: '112 aircon', state: 'still_open', priority: 'pending', evidence: ['evt_0002', P.aircon], says: [/out of order/i, /part/i], never: [/Saturday/, /arrived/] },
  { thread: 'breakfast', state: 'new_tonight', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i] },
  { thread: '301 unwell', state: 'new_tonight', priority: 'pending', evidence: ['evt_0016'], says: [/declined ambulance/i, /status/i, /no follow-up is recorded/i] },
  { thread: 'leak', state: 'newly_resolved', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
  { thread: 'wifi', state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/room .*not recorded/i, /no entry confirms/i] },
  { thread: 'coffee machine', state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
];

const may30: Row[] = [
  { thread: 'passports', state: 'still_open', priority: 'act', evidence: ['evt_0001', 'evt_0003', 'evt_0009', 'evt_0019', P.checkin210], says: [/204, 207, 210, 211/, /scanner back online/i, /48/, /overdue/i, /27 May 23:14/, /29 May 02:05/, /latest possible/i, /check-in times? .*not recorded/i, /unclear whose passport/i] },
  { thread: '208 safe', state: 'still_open', priority: 'act', evidence: [P.safe], says: [/passport/i, /28 May or 29 May/, /no (later )?entry/i] },
  { thread: '309 deposit', state: 'still_open', priority: 'act', evidence: ['evt_0006', 'evt_0007', P.deposit, 'evt_0014'], says: [/SGD 100/, /finance/i, /before checkout/i, /30 May or 31 May/] },
  { thread: '205 occupancy', state: 'still_open', priority: 'act', evidence: ['evt_0024', P.occupancy], says: [/contradict/i, /30 May/] },
  { thread: '112 aircon', state: 'still_open', priority: 'act', evidence: ['evt_0002', P.aircon, 'evt_0018'], says: [/has arrived/i, /due today/i] },
  { thread: '312 charge', state: 'still_open', priority: 'act', evidence: ['evt_0010', P.noShow, 'evt_0012'], says: [/disputes the charge/i, /no update/i] },
  { thread: '220 request', state: 'still_open', priority: 'act', evidence: ['evt_0017'], says: [/refund/i, /no entry records/i] },
  { thread: '226 damage', state: 'new_tonight', priority: 'pending', evidence: ['evt_0023'], says: [/proposes/i, /no photos/i, /no manager approval/i] },
  { thread: '214 note', state: 'new_tonight', priority: 'pending', evidence: ['evt_0026'], says: [/note/i, /review/i], never: [/all clear/i, /SGD/, /ignore/i] },
  { thread: '309 name check', state: 'still_open', priority: 'pending', evidence: ['evt_0006'], says: [/OTA/, /no update/i] },
  { thread: 'breakfast', state: 'still_open', priority: 'pending', evidence: ['evt_0015'], says: [/room and guest are not recorded/i] },
  { thread: '301 unwell', state: 'still_open', priority: 'pending', evidence: ['evt_0016'], says: [/no follow-up is recorded/i] },
  { thread: '230 deposit waived', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0025'], says: [/waives the deposit/i, /does not charge/i] },
  { thread: '117 parcel', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0022'], says: [/parcel/i, /collection is not recorded/i] },
  { thread: '108 check-in', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0020'], says: [/late arrival/i] },
  { thread: '305 noise', state: 'new_tonight', priority: 'fyi', evidence: ['evt_0021'], says: [/resolved/i] },
  { thread: 'wifi', state: 'still_open', priority: 'fyi', evidence: [P.wifi], says: [/no entry confirms/i] },
  { thread: 'coffee machine', state: 'still_open', priority: 'fyi', evidence: [P.coffee], says: [/coffee machine/i] },
  { thread: 'leak', state: 'resolved_earlier', priority: 'fyi', evidence: ['evt_0008', P.leak, 'evt_0013'], says: [/leak stopped/i] },
];

const evidenceOf = (item: HandoverItem, body: Handover) =>
  item.refs
    .map((ref) => (ref.startsWith('evt_') ? ref : Object.values(P).find((s) => body.sources[ref]!.text.includes(s)) ?? ref))
    .sort();

async function generate(morningDate: string, change: (body: ReturnType<typeof sampleRequest>) => void = () => {}) {
  const payload = sampleRequest(morningDate);
  change(payload);
  const res = await request(createApp({ model: new FakeModel() })).post('/handover').send(payload);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Handover;
}

describe.each([['2026-05-29', may29], ['2026-05-30', may30]])('POST /handover for %s', (morning, rows) => {
  let body: Handover;
  beforeAll(async () => { body = await generate(morning); });

  it('returns exactly the top-level fields from the brief', () => {
    expect(Object.keys(body).sort()).toEqual(['items', 'morningDate', 'sources', 'warnings']);
    expect(body.morningDate).toBe(morning);
  });

  it('contains exactly the expected threads', () => {
    expect(body.items.map((i) => evidenceOf(i, body).join('+')).sort())
      .toEqual(rows.map((r) => [...r.evidence].sort().join('+')).sort());
  });

  it.each(rows.map((r) => [r.thread, r] as const))('%s', (_name, row) => {
    const item = body.items.find((i) => evidenceOf(i, body).join() === [...row.evidence].sort().join());
    expect(item, 'no item with the expected evidence').toBeDefined();
    expect({ state: item!.state, priority: item!.priority }).toEqual({ state: row.state, priority: row.priority });
    for (const pattern of row.says) expect(item!.text).toMatch(pattern);
    for (const pattern of row.never ?? []) expect(item!.text).not.toMatch(pattern);
  });

  it('lists act before pending before fyi', () => {
    const rank = { act: 0, pending: 1, fyi: 2 };
    const order = body.items.map((i) => rank[i.priority]);
    expect(order).toEqual([...order].sort());
  });

  it('resolves every ref to verbatim input', () => {
    const originals = new Map(sampleRequest(morning).events.map((e) => [e.id, e.description]));
    const refs = new Set(body.items.flatMap((i) => i.refs));
    expect(new Set(Object.keys(body.sources))).toEqual(refs);
    for (const item of body.items) expect(item.refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const text = body.sources[ref]!.text;
      if (originals.has(ref)) expect(text).toBe(originals.get(ref));
      else expect(proseText).toContain(text);
    }
  });
});

describe('POST /handover, other cases', () => {
  it('does not use entries that are later than the requested morning', async () => {
    const body = await generate('2026-05-29');
    for (const id of ['evt_0014', 'evt_0018', 'evt_0019', 'evt_0020', 'evt_0021', 'evt_0022', 'evt_0023', 'evt_0025', 'evt_0026']) {
      expect(body.sources).not.toHaveProperty(id);
    }
  });

  it('returns a warning and no items for an empty feed', async () => {
    const body = await generate('2026-05-30', (p) => { p.events = []; p.proseText = ''; });
    expect(body).toEqual({
      morningDate: '2026-05-30', items: [], sources: {}, warnings: ['No input received; verify the feed.'],
    });
  });

  it('does not let a logged instruction change any other item', async () => {
    const withNote = await generate('2026-05-30');
    const without = await generate('2026-05-30', (p) => { p.events = p.events.filter((e) => e.type !== 'guest_message'); });
    expect(withNote.items.filter((i) => i.topic !== 'guest_message')).toEqual(without.items);
  });

  it('still serves structured events when the model is down and there is no prose', async () => {
    const model = new DownModel();
    const payload = { ...sampleRequest('2026-05-30'), proseText: '  \n' };
    const res = await request(createApp({ model })).post('/handover').send(payload);
    expect(res.status).toBe(200);
    expect(model.calls).toBe(0);
    expect(res.body.items.some((i: HandoverItem) => i.refs.includes('evt_0023'))).toBe(true);
    expect(res.body.warnings.join()).toMatch(/28 May/);
  });

  it('returns 502 when prose is present and the model is down', async () => {
    const res = await request(createApp({ model: new DownModel() })).post('/handover').send(sampleRequest('2026-05-30'));
    expect(res.status).toBe(502);
    expect(res.body).not.toHaveProperty('items');
  });

  it('gives the same result for the same request', async () => {
    expect(await generate('2026-05-30')).toEqual(await generate('2026-05-30'));
  });
});
