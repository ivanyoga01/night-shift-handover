import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { ModelClient } from '../../src/common/types.js';
import { DownModel, fact, FakeModel } from '../support/fake-model.js';
import { openPage } from '../support/page.js';

type Page = Awaited<ReturnType<typeof openPage>>;
let page: Page;
const open = async (model: ModelClient = new FakeModel()) => { page = await openPage(model); return page; };
afterEach(async () => { await page?.close(); });
const text = (selector: string) => page.document.querySelector(selector)?.textContent ?? '';
const setMorning = (value: string) => { page.document.querySelector<HTMLInputElement>('input[type="date"]')!.value = value; };

describe('page delivery', () => {
  it('serves the page with a strict content security policy', async () => {
    const res = await request(createApp({ model: new DownModel() })).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    const csp = res.headers['content-security-policy'];
    expect(csp).toMatch(/default-src 'none'/);
    expect(csp).toMatch(/script-src 'self'/);
    expect(csp).not.toMatch(/unsafe/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('serves the sample unchanged and nothing else from the docs', async () => {
    const app = createApp({ model: new DownModel() });
    const log = await request(app).get('/sample/night-logs.md').buffer(true).parse((r, done) => { let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; }); r.on('end', () => done(null, s)); });
    expect(log.body).toBe(readFileSync('docs/assessment/data/night-logs.md', 'utf8'));
    for (const path of ['/sample/../BRIEF.md', '/sample/%2e%2e/BRIEF.md', '/.env', '/sample/']) expect((await request(app).get(path)).status).toBe(404);
  });

  it('never builds HTML from text', () => {
    const script = readFileSync('public/app.js', 'utf8');
    expect(script).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\b/);
    expect(readFileSync('public/index.html', 'utf8')).not.toMatch(/\son\w+=|<script>|style=/);
  });
});

describe('page', () => {
  it('shows act items first, pending items, and a closed list of fyi items with its count', async () => {
    await open();
    expect(page.document.querySelector<HTMLInputElement>('input[value="sample"]')!.checked).toBe(true);
    setMorning('2026-05-30');
    await page.submit();
    await page.settled();

    expect([...page.document.querySelectorAll('#result h2')].map((h) => h.textContent)).toEqual([
      'Handover for Saturday 30 May 2026', 'Act now (7)', 'Pending (5)', 'For your information (7)',
    ]);
    expect(page.document.querySelector<HTMLDetailsElement>('details.fyi')!.open).toBe(false);
    const act = page.document.querySelector('.act')!;
    expect(act.querySelectorAll('.item')).toHaveLength(7);
    expect(act.textContent).toMatch(/Still open/);
    const aircon = [...act.querySelectorAll('.item')].find((i) => /112: /.test(i.textContent!))!;
    // Shown once, not again inside the text.
    expect(aircon.textContent!.match(/Confirm the aircon repair visit/g)).toHaveLength(1);
    const headings = [...act.querySelectorAll('.item h4')].map((h) => h.textContent);
    expect(headings).toEqual(expect.arrayContaining([
      '112: Confirm the aircon repair visit today',
      '204, 207, 210, 211: Scan and submit the passports',
      '208: Get the room safe opened and find the guest',
      '312: Check the disputed no-show charge',
    ]));
    for (const heading of headings) expect(heading).toMatch(/^\d+(, \d+)*: \S+ \S+/);
  });

  it('names what was resolved tonight in one line above the act items', async () => {
    await open();
    setMorning('2026-05-29');
    await page.submit();
    await page.settled();
    const line = page.document.querySelector('.resolved')!;
    expect(line.textContent).toBe('Resolved tonight: 215, leak');
    expect(line.compareDocumentPosition(page.document.querySelector('.act')!) & 4).toBe(4);
    // The item itself stays where it was.
    expect(page.document.querySelector('details.fyi')!.textContent).toMatch(/215, leak/);
  });

  it('leaves the line out when nothing was resolved tonight', async () => {
    await open();
    setMorning('2026-05-30');
    await page.submit();
    await page.settled();
    expect(page.document.querySelector('.resolved')).toBeNull();
    expect(page.document.querySelector('.act')).not.toBeNull();
  });

  it('names several resolved matters', async () => {
    await open();
    const event = (id: string, timestamp: string, room: string | null, description: string, status: string) => ({ id, timestamp, type: 'maintenance', room, guest: null, description, status });
    page.paste({
      hotel: { id: 'x', name: 'x', timezone: '+07:00' }, morningDate: '2027-02-04', proseText: '',
      events: [
        event('a1', '2027-02-02T23:30:00+07:00', '410', 'Aircon not cooling.', 'unresolved'),
        event('b1', '2027-02-02T23:40:00+07:00', '502', 'Water leak in the bathroom.', 'unresolved'),
        event('a2', '2027-02-03T23:30:00+07:00', '410', 'Aircon repaired and cooling again.', 'resolved'),
        event('b2', '2027-02-03T23:40:00+07:00', '502', 'Leak in the bathroom fixed.', 'resolved'),
      ],
    });
    await page.submit();
    await page.settled();
    expect(text('.resolved')).toBe('Resolved tonight: 410, aircon; 502, leak');
  });

  it('opens the original text of an item with its ID, also in Chinese', async () => {
    await open();
    await page.submit();
    await page.settled();
    const safe = [...page.document.querySelectorAll('.item')].find((i) => /208: /.test(i.textContent!))!;
    const details = safe.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toMatch(/original text/i);
    expect(details.textContent).toMatch(/Original text/);
    expect(details.textContent).toMatch(/log_2026-05-28_\d+/);
    expect(details.querySelector('blockquote')!.textContent).toContain('208 房的客人刚才下来说房间的保险箱打不开了');
  });

  it('shows HTML and scripts from the hotel data as plain text', async () => {
    const attack = '<script>window.hacked = 1</script><img src=x onerror="window.hacked = 2"> <b>Tap</b> broken in 401.';
    await open(new FakeModel({ facts: [fact(attack, { affectedRooms: ['401'], summary: `${attack}` })], dates: [], chatter: [] }));
    page.paste({
      hotel: { id: 'x', name: '<img src=x onerror="window.hacked = 3">', timezone: '+07:00' }, morningDate: '2027-02-03', proseText: `## Night of 2 Feb\n- ${attack}`,
      events: [{ id: '<b>id</b>', timestamp: '2027-02-02T23:30:00+07:00', type: 'note', room: '<i>9</i>', guest: null, description: attack, status: '<script>window.hacked = 4</script>' }],
    });
    await page.submit();
    await page.settled();
    const result = page.document.querySelector('#result')!;
    expect(result.querySelectorAll('script, img, b, i')).toHaveLength(0);
    expect((page.window as unknown as { hacked?: number }).hacked).toBeUndefined();
    expect(result.querySelectorAll('.item').length).toBeGreaterThanOrEqual(2);
    for (const quote of result.querySelectorAll('blockquote')) expect(quote.textContent).toContain(attack);
  });

  it('takes the morning from pasted JSON and lets the reader change it', async () => {
    await open(new DownModel());
    let sent: { morningDate?: string } = {};
    const { fetch: real } = page;
    page.fetch = (url, init) => { sent = JSON.parse(String(init?.body)); return real(url, init); };
    page.paste({ hotel: { id: 'x', name: 'x', timezone: '+07:00' }, events: [], proseText: '', morningDate: '2027-02-03' });
    expect(page.document.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe('2027-02-03');
    setMorning('2027-02-04');
    await page.submit();
    await page.settled();
    expect(sent.morningDate).toBe('2027-02-04');
    // Empty is not the same as all clear.
    expect(text('#result')).toMatch(/No items/);
    expect(text('#result')).toMatch(/No input received; verify the feed/);
    expect(text('#result')).toMatch(/does not mean/i);
  });

  it('says that pasted text is not JSON without sending it', async () => {
    await open();
    page.fetch = () => { throw new Error('must not be sent'); };
    page.paste('{"hotel":');
    await page.submit();
    await page.settled();
    expect(text('[role="alert"]')).toMatch(/not valid JSON/);
  });

  it('shows loading with a word about the first request, then the error with its ID, then retries', async () => {
    await open(new DownModel());
    await page.submit();
    expect(page.document.querySelector('main')!.getAttribute('aria-busy')).toBe('true');
    expect(text('[role="status"]')).toMatch(/first request.*longer/i);
    await page.settled();
    expect(text('[role="alert"]')).toMatch(/could not be read/);
    expect(text('[role="alert"]')).toMatch(/Request ID: [0-9a-f-]{36}/);
    expect(page.document.querySelectorAll('.item')).toHaveLength(0);

    // The button already says it.
    expect(text('[role="alert"]').match(/try|retry/gi)).toEqual(['Try']);

    page.fetch = async () => new Response(JSON.stringify({ morningDate: '2026-05-30', items: [], sources: {}, warnings: ['Recovered.'] }), { status: 200 });
    page.byRole('button', /try again/i).click();
    await page.settled();
    expect(text('[role="alert"]')).toBe('');
    expect(text('#result')).toMatch(/Recovered/);
  });

  it('removes the earlier handover when a new request fails', async () => {
    await open();
    await page.submit();
    await page.settled();
    page.fetch = async () => { throw new TypeError('network'); };
    await page.submit();
    await page.settled();
    expect(page.document.querySelectorAll('.item')).toHaveLength(0);
    expect(text('[role="alert"]')).toMatch(/did not answer/i);
  });

  it.each([
    ['no', 400, /retrying does not help/i, false],
    ['later', 502, /does not help yet/i, true],
    ['now', 502, /something failed/i, true],
  ])('says whether retrying helps: %s', async (retry, status, words, button) => {
    await open();
    const { fetch: real } = page;
    page.fetch = async (url, init) => (init?.method === 'POST'
      ? new Response(JSON.stringify({ error: { code: 'X', message: 'Something failed.', retry, requestId: 'abc-1', fields: [{ field: 'events.0.room', problem: 'must be text' }] } }), { status })
      : real(url, init));
    await page.submit();
    await page.settled();
    expect(text('[role="alert"]')).toMatch(words);
    expect(text('[role="alert"]')).toMatch(/events\.0\.room must be text/);
    expect(Boolean(page.document.querySelector('[role="alert"] button'))).toBe(button);
  });

  it('explains an answer that is not from the service, such as a gateway page', async () => {
    await open();
    const { fetch: real } = page;
    page.fetch = async (url, init) => (init?.method === 'POST' ? new Response('<html>Bad gateway</html>', { status: 502 }) : real(url, init));
    await page.submit();
    await page.settled();
    expect(text('[role="alert"]')).toMatch(/may still be starting/i);
    expect(text('[role="alert"]')).not.toMatch(/html/);
  });

  it('can be used by keyboard and by a screen reader', async () => {
    await open();
    for (const field of page.document.querySelectorAll<HTMLInputElement>('input, textarea')) expect(field.labels!.length, field.id).toBeGreaterThan(0);
    await page.submit();
    await page.settled();
    expect(page.document.activeElement!.textContent).toMatch(/^Handover for/);
    expect(page.document.querySelectorAll('[onclick], [tabindex]:not([tabindex="-1"])')).toHaveLength(0);
  });
});

describe('reading time', () => {
  it('lets the manager read the act items for 30 May within 60 seconds', async () => {
    await open();
    setMorning('2026-05-30');
    await page.submit();
    await page.settled();
    const act = page.document.querySelector('.act')!;
    act.querySelectorAll('details').forEach((d) => { d.remove(); });
    const parts = [...act.querySelectorAll('h2, h3, h4, .fact')].map((e) => e.textContent!);
    const words = parts.join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    // 238 words a minute is the average for adults reading English silently (Brysbaert, 2019).
    expect((words / 238) * 60, `${words} words`).toBeLessThanOrEqual(60);
  });
});
