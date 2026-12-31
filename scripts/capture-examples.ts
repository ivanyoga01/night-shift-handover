import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseDocument } from 'yaml';

// Records the saved examples of the Bruno collection from running services. Calls Gemini once.
// It starts its own services, so it does not touch the one on port 3000.

type Body = Record<string, any>;
interface Case {
  name: string;
  status: number;
  /** Changes the body of the request. Text is sent as it is. */
  change?: (body: Body) => unknown;
  /** Replaces the recorded request body when the real one is too long to store. */
  shown?: (body: Body) => unknown;
  description?: string;
  /** Arguments for the fake service. Without them the case uses the normal service. */
  fake?: string[];
}

const without = (body: Body, key: string) => { const { [key]: _, ...rest } = body; return rest; };
const event = (change: Body) => (body: Body) => ({ ...body, events: [{ ...body.events[0], ...change }] });
const noField = (key: string) => (body: Body) => ({ ...body, events: [without(body.events[0], key)] });
const morning = (morningDate: unknown) => (body: Body) => ({ ...body, morningDate });
const zone = (timezone: string) => (body: Body) => ({ ...body, hotel: { ...body.hotel, timezone } });

const REAL = 'Real response from the service with the real Gemini model.';
const fails = (kind: string, code: string): Case => ({
  name: `502 ${code} (fake model)`, status: 502, fake: ['--fail', kind],
  description: `Real response from a local service with a fake model that fails. Start command: npm run start:fail${kind === 'unavailable' ? '' : ` -- ${kind}`}`,
});

const CASES: Record<string, Case[]> = {
  'public-url/health': [{ name: '200 running', status: 200 }],
  'public-url/page': [{ name: '200 page', status: 200 }],
  'public-url/handover-29-may': [{ name: '200 morning of 29 May (real Gemini)', status: 200, description: REAL }],
  'public-url/handover-30-may': [{ name: '200 morning of 30 May (real Gemini)', status: 200, description: REAL }],
  'public-url/empty-feed': [{ name: '200 with a warning', status: 200 }],
  'public-url/invalid-morning-date': [
    { name: '400 date does not exist', status: 400 },
    { name: '400 wrong format', status: 400, change: morning('30/05/2026') },
    { name: '400 year out of range', status: 400, change: morning('1999-05-30') },
    { name: '400 wrong type', status: 400, change: morning(20260530) },
  ],
  'public-url/invalid-timestamp': [
    { name: '400 no offset', status: 400 },
    { name: '400 wrong format', status: 400, change: event({ timestamp: '26 May 2026 01:15' }) },
    { name: '400 date does not exist', status: 400, change: event({ timestamp: '2026-02-30T01:15:00+08:00' }) },
    { name: '400 time does not exist', status: 400, change: event({ timestamp: '2026-05-26T25:15:00+08:00' }) },
    { name: '400 offset does not exist', status: 400, change: event({ timestamp: '2026-05-26T01:15:00+27:00' }) },
    { name: '400 year out of range', status: 400, change: event({ timestamp: '1999-05-26T01:15:00+08:00' }) },
  ],
  'public-url/wrong-field-type': [
    { name: '400 room is a number', status: 400 },
    { name: '400 events is not a list', status: 400, change: (b) => ({ ...b, events: 'none' }) },
    { name: '400 hotel is not an object', status: 400, change: (b) => ({ ...b, hotel: 'Lumen Boutique Hotel' }) },
    { name: '400 description is null', status: 400, change: event({ description: null }) },
    { name: '400 body is a list', status: 400, change: (b) => [b] },
    { name: '400 several fields at once', status: 400, change: (b) => ({ ...event({ room: 112, status: null })(b), proseText: null }) },
  ],
  'public-url/missing-field': [
    { name: '400 events is missing', status: 400 },
    { name: '400 morningDate is missing', status: 400, change: (b) => ({ ...without(b, 'morningDate'), events: [] }) },
    { name: '400 event without a description', status: 400, change: (b) => noField('description')({ ...b, events: [{ id: 'evt_0001', timestamp: '2026-05-26T01:15:00+08:00', type: 'maintenance', room: '112', guest: null, description: '', status: 'unresolved' }] }) },
    { name: '400 every field is missing', status: 400, change: () => ({}) },
  ],
  'public-url/invalid-timezone': [
    { name: '400 name instead of an offset', status: 400 },
    { name: '400 offset out of range', status: 400, change: zone('+25:00') },
  ],
  'public-url/invalid-text-length': [
    { name: '400 empty event ID', status: 400 },
    { name: '400 event ID too long', status: 400, change: event({ id: 'x'.repeat(201) }) },
    { name: '400 empty hotel ID', status: 400, change: (b) => ({ ...event({ id: 'evt_0001' })(b), hotel: { ...b.hotel, id: '' } }) },
  ],
  'public-url/body-too-large': [{
    name: '413 body over 1 MB', status: 413,
    change: (b) => ({ ...b, proseText: 'x'.repeat(1_100_000) }),
    shown: (b) => ({ ...b, proseText: '1,100,000 times the letter x, left out here' }),
    description: 'The response is real. In the request, the long text is replaced by a description of it.',
  }],
  'public-url/malformed-json': [
    { name: '400 body is cut off', status: 400 },
    { name: '400 body is not JSON', status: 400, change: () => 'morning of 30 May' },
  ],
  'local-only/model-failure': [
    fails('unavailable', 'MODEL_UNAVAILABLE'), fails('timeout', 'MODEL_TIMEOUT'), fails('quota', 'MODEL_QUOTA'),
    fails('misconfigured', 'MODEL_MISCONFIGURED'), fails('invalid-output', 'MODEL_INVALID_OUTPUT'),
  ],
  'local-only/rate-limit': [{
    name: '429 over the limit (limit set to 0)', status: 429, fake: ['--blocked'],
    description: 'Real response from a local service whose limit is 0. Start command: npm run start:blocked',
  }],
};

// The other headers only describe the connection or repeat the length of the body.
const HEADERS = ['content-type', 'x-request-id'];
// Not for the normal service, because this script raises its limit.
const LIMIT_HEADERS = ['ratelimit-policy', 'ratelimit', 'retry-after'];
const FIRST_PORT = 3120;

const services = new Map<string, Promise<{ url: string; stop: () => void }>>();
const serviceFor = (fake?: string[]) => {
  const key = fake?.join(' ') ?? 'normal';
  const known = services.get(key);
  if (known) return known;
  const port = FIRST_PORT + services.size;
  const script = fake ? ['scripts/start-fake.ts', ...fake] : ['--env-file-if-exists=.env', 'src/index.ts'];
  const started = (async () => {
    // A high limit, because this script sends more requests in a minute than a client may.
    const child = spawn(process.execPath, ['--import', 'tsx', ...script], {
      env: { ...process.env, PORT: String(port), ...(fake ? {} : { RATE_LIMIT_MAX: '1000' }) }, stdio: ['ignore', 'ignore', 'inherit'],
    });
    const url = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i += 1) {
      if (child.exitCode !== null) break;
      const up = await fetch(`${url}/health`).then((r) => r.ok, () => false);
      if (up) return { url, stop: () => { child.kill(); } };
      await new Promise((resolve) => { setTimeout(resolve, 150); });
    }
    child.kill();
    throw new Error(`The service "${key}" did not start on port ${port}`);
  })();
  services.set(key, started);
  return started;
};

const pretty = (text: string) => { try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return text; } };

const capture = async (file: string, cases: Case[]) => {
  const path = `bruno/${file}.yml`;
  const doc = parseDocument(readFileSync(path, 'utf8'));
  const { http } = doc.toJS() as { http: { method: string; url: string; body?: { data: string } } };
  const examples = [];
  for (const { name, status, change, shown, description, fake } of cases) {
    const { url } = await serviceFor(fake);
    const original = http.body?.data;
    const asText = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));
    const sent = original !== undefined && change ? asText(change(readBody(original))) : original;
    const response = await fetch(http.url.replace('{{baseUrl}}', url), {
      method: http.method, ...(sent !== undefined && { headers: { 'Content-Type': 'application/json' }, body: sent }),
    });
    const text = await response.text();
    // Never save an answer that is not the one this example is about.
    if (response.status !== status) throw new Error(`${file}, "${name}": got ${response.status}, expected ${status}`);
    const stored = shown && original !== undefined ? asText(shown(readBody(original))) : sent;
    examples.push({
      name, ...(description && { description }),
      request: {
        url: http.url, method: http.method,
        ...(stored !== undefined && { headers: [{ name: 'Content-Type', value: 'application/json' }], body: { type: 'json', data: stored } }),
      },
      response: {
        status, statusText: response.statusText,
        headers: [...HEADERS, ...(fake?.includes('--blocked') ? LIMIT_HEADERS : [])].flatMap((h) => { const value = response.headers.get(h); return value === null ? [] : [{ name: h, value }]; }),
        body: { type: response.headers.get('content-type')?.includes('text/html') ? 'html' : 'json', data: pretty(text) },
      },
    });
  }
  doc.set('examples', doc.createNode(examples));
  writeFileSync(path, doc.toString({ lineWidth: 0 }));
  console.log(`${file}: ${examples.length} example(s)`);
};
const readBody = (text: string): Body => { try { return JSON.parse(text) as Body; } catch { return {}; } };

const main = async () => {
  // Names or parts of names can be given to record only those requests.
  const only = process.argv.slice(2);
  const chosen = Object.entries(CASES).filter(([file]) => only.length === 0 || only.some((o) => file.includes(o)));
  try {
    // One after the other within a file. The two mornings share one call to Gemini.
    await Promise.all(chosen.map(([file, cases]) => capture(file, cases)));
  } finally {
    for (const service of await Promise.allSettled([...services.values()])) if (service.status === 'fulfilled') service.value.stop();
  }
};
main().catch((error: Error) => { console.error(`Capture failed: ${error.message}`); process.exitCode = 1; });
