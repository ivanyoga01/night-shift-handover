import { readdirSync, readFileSync } from 'node:fs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Handover, HandoverItem } from '../../src/common/types.js';
import { createApp } from '../../src/app.js';
import { may29, may30 } from '../support/expected.js';
import { FakeModel } from '../support/fake-model.js';
import { sampleRequest } from '../support/sample.js';

interface Example {
  name: string;
  description?: string;
  request: { url: string; method: string; body?: { type: string; data: string } };
  response: { status: number; headers: Array<{ name: string; value: string }>; body: { type: string; data: string } };
}
const load = (folder: string) => readdirSync(`bruno/${folder}`).filter((f) => f !== 'folder.yml').map((file) => {
  const text = readFileSync(`bruno/${folder}/${file}`, 'utf8');
  return { file, text, ...(parse(text) as { info: { name: string; tags?: string[] }; http: { url: string; body?: { data: string } }; docs?: string; examples: Example[] }) };
});
const open = load('public-url');
const local = load('local-only');

// The saved examples are recorded, so they can become older than the code. These tests notice that.
describe('saved Bruno examples', () => {
  it('cover every request and explain it', () => {
    for (const r of [...open, ...local]) {
      expect(r.examples?.length, r.file).toBeGreaterThan(0);
      expect(r.docs, r.file).toBeTruthy();
      expect(new Set(r.examples.map((e) => e.name)).size).toBe(r.examples.length);
      // The first example belongs to the request as it is sent.
      expect(r.examples[0]!.request.url).toBe(r.http.url);
      if (r.file !== 'body-too-large.yml') expect(r.examples[0]!.request.body?.data).toBe(r.http.body?.data);
    }
  });

  it('name the start command of every local request and mark it for exclusion', () => {
    for (const r of local) {
      expect(r.docs).toMatch(/npm run start:/);
      expect(r.info.tags).toContain('local-fault');
      for (const e of r.examples) expect(e.description).toMatch(/npm run start:/);
    }
    for (const r of open) expect(r.info.tags ?? []).not.toContain('local-fault');
  });

  const repeatable = open.filter((r) => !/^(handover-|body-too-large)/.test(r.file)).flatMap((r) => r.examples.map((e) => [r.file, e.name, e] as const));
  it.each(repeatable)('%s, "%s" is still what the service answers', async (_file, _name, example) => {
    const path = example.request.url.replace('{{baseUrl}}', '');
    const app = request(createApp({ model: new FakeModel() }));
    const res = await (example.request.method === 'GET' ? app.get(path) : app.post(path).set('Content-Type', 'application/json').send(example.request.body!.data));
    if (example.response.body.type === 'html') {
      expect(res.text).toBe(example.response.body.data);
      return;
    }
    const saved = JSON.parse(example.response.body.data);
    if (saved.error) saved.error.requestId = res.body.error?.requestId;
    expect(res.status).toBe(example.response.status);
    expect(res.body).toEqual(saved);
  });

  it.each([['handover-29-may.yml', may29], ['handover-30-may.yml', may30]] as const)('%s still has the expected items and headings', async (file, rows) => {
    const [example] = open.find((r) => r.file === file)!.examples;
    const saved = JSON.parse(example!.response.body.data) as Handover;
    const now = (await request(createApp({ model: new FakeModel() })).post('/handover').set('Content-Type', 'application/json').send(example!.request.body!.data)).body as Handover;
    // The model words its summaries freely, so only the parts that code decides are compared.
    const decided = (items: HandoverItem[]) => items.map((i) => [i.priority, i.state, i.rooms.join(), i.action].join(' | ')).sort();
    expect(saved.items).toHaveLength(rows.length);
    expect(decided(saved.items)).toEqual(decided(now.items));
    for (const item of saved.items) for (const ref of item.refs) expect(saved.sources[ref]!.text).toBeTruthy();
  });

  it('show a rate limit header only where it is the real limit of the example', () => {
    // The recorder raises the limit for itself, so that number would mislead.
    for (const r of open) expect(r.text).not.toMatch(/name: ratelimit/);
  });

  it('use the same request as the files for curl', () => {
    for (const day of ['29', '30']) {
      const { http } = open.find((r) => r.file === `handover-${day}-may.yml`)!;
      const file = JSON.parse(readFileSync(`examples/handover-${day}-may.json`, 'utf8'));
      expect(file).toEqual(JSON.parse(http.body!.data));
      // The sample also gives the number of rooms, which the service does not use.
      expect(sampleRequest(`2026-05-${day}`)).toMatchObject(file);
    }
  });

  it('hold no key and no address of the computer that recorded them', () => {
    for (const r of [...open, ...local]) expect(r.text).not.toMatch(/AIza|authorization|127\.0\.0\.1|[A-Z]:\\{1,2}Users/i);
  });
});
