import { describe, expect, it, vi } from 'vitest';
import type { ProseSection } from '../../src/common/types.js';
import { GeminiClient, type CreateInteraction } from '../../src/services/gemini-client.js';

const sections: ProseSection[] = [{ id: 1, heading: '## Night of 27 May', text: '- Tap broken in 401.', morning: '2026-05-28', dateNote: null }];
const good = { facts: [], dates: [], chatter: [] };
const reply = (output_text: string | undefined, status = 'completed') => ({ status, output_text });
const client = (create: CreateInteraction, timeoutMs = 1000) => new GeminiClient({ create, model: 'test-model', timeoutMs });

describe('Gemini client', () => {
  it('asks for JSON that follows a schema and does not ask Google to store the log', async () => {
    const create = vi.fn<CreateInteraction>(async () => reply(JSON.stringify(good)));
    expect(await client(create).extract(sections)).toEqual(good);
    const [params] = create.mock.calls[0]!;
    expect(params).toMatchObject({ model: 'test-model', store: false, generation_config: { seed: expect.any(Number) }, response_format: { type: 'text', mime_type: 'application/json' } });
    expect(params.input).toContain('Tap broken in 401.');
    expect(params.system_instruction).not.toContain('Tap broken');
  });

  it('calls the model once for the same log', async () => {
    const create = vi.fn<CreateInteraction>(async () => reply(JSON.stringify(good)));
    const c = client(create);
    await Promise.all([c.extract(sections), c.extract(sections)]);
    await c.extract(sections);
    expect(create).toHaveBeenCalledTimes(1);
    await c.extract([{ ...sections[0]!, text: '- Another log.' }]);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('does not remember a failure', async () => {
    const create = vi.fn<CreateInteraction>().mockRejectedValueOnce(new Error('quota')).mockResolvedValue(reply(JSON.stringify(good)));
    const c = client(create);
    await expect(c.extract(sections)).rejects.toThrow();
    expect(await c.extract(sections)).toEqual(good);
  });

  it('gives up after the timeout', async () => {
    await expect(client(() => new Promise(() => {}), 20).extract(sections)).rejects.toThrow(/time/i);
  });

  describe('second attempt', () => {
    const failure = (name: string, more: object = {}) => Object.assign(new Error('x'), { name, ...more });
    const quick = (create: CreateInteraction, timeoutMs = 1000, retryDelayMs = 5) => new GeminiClient({ create, model: 'test-model', timeoutMs, retryDelayMs });
    const attempts = async (create: CreateInteraction, timeoutMs?: number, retryDelayMs?: number) => {
      let count = 0;
      const outcome = await quick(create, timeoutMs, retryDelayMs).extract(sections, () => { count += 1; }).then(() => 'ok', (e: Error) => e.name);
      return { count, outcome };
    };

    // The names and codes that the SDK really gives, seen against a local server that fails in these ways.
    it.each([
      ['503', failure('InternalServerError', { status: 503 })],
      ['500', failure('InternalServerError', { status: 500 })],
      ['a refused connection', failure('APIConnectionError')],
      ['a connection lost during the answer', failure('TypeError', { cause: { code: 'UND_ERR_SOCKET' } })],
    ])('follows %s once and can succeed', async (_name, error) => {
      const create = vi.fn<CreateInteraction>().mockRejectedValueOnce(error).mockResolvedValue(reply(JSON.stringify(good)));
      expect(await attempts(create)).toEqual({ count: 2, outcome: 'ok' });
      expect(create.mock.calls[1]![0]).toEqual(create.mock.calls[0]![0]);
    });

    it('is the last one', async () => {
      expect(await attempts(async () => { throw failure('InternalServerError', { status: 503 }); })).toEqual({ count: 2, outcome: 'InternalServerError' });
    });

    it.each<[string, CreateInteraction, string]>([
      ['a used up quota', async () => { throw failure('RateLimitError', { status: 429 }); }, 'RateLimitError'],
      ['a rejected key', async () => { throw failure('PermissionDeniedError', { status: 403 }); }, 'PermissionDeniedError'],
      ['a timeout of the SDK', async () => { throw failure('APIConnectionTimeoutError'); }, 'APIConnectionTimeoutError'],
      ['a timeout of the connection', async () => { throw failure('TypeError', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }); }, 'TypeError'],
      ['a programming error', async () => { throw failure('TypeError'); }, 'TypeError'],
      ['invalid output', async () => reply('all clear'), 'SyntaxError'],
      ['cut off output', async () => reply('{', 'incomplete'), 'ModelIncomplete'],
    ])('does not follow %s', async (_name, create, outcome) => {
      expect(await attempts(create)).toEqual({ count: 1, outcome });
    });

    it('does not follow our own timeout', async () => {
      expect(await attempts(() => new Promise(() => {}), 20)).toEqual({ count: 1, outcome: 'ModelTimeout' });
    });

    it('waits a moment first', async () => {
      const at: number[] = [];
      await attempts(async () => { at.push(performance.now()); throw failure('InternalServerError', { status: 503 }); }, 1000, 60);
      expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(55);
    });

    it('shares one time limit with the first attempt', async () => {
      let calls = 0;
      const startedAt = performance.now();
      const result = await attempts(async () => {
        calls += 1;
        await new Promise((resolve) => { setTimeout(resolve, 300); });
        if (calls === 1) throw failure('InternalServerError', { status: 503 });
        return new Promise(() => {});
      }, 600);
      expect(result).toEqual({ count: 2, outcome: 'ModelTimeout' });
      // Separate limits would take at least 900 ms. The wide steps keep a busy computer from failing this test.
      expect(performance.now() - startedAt).toBeLessThan(850);
    });

    it('is left out when no time is left for it, so the real reason is reported', async () => {
      expect(await attempts(async () => { throw failure('InternalServerError', { status: 503 }); }, 50, 60)).toEqual({ count: 1, outcome: 'InternalServerError' });
    });

    it('counts nothing when the answer is already known', async () => {
      const c = quick(async () => reply(JSON.stringify(good)));
      await c.extract(sections);
      const count = vi.fn();
      await c.extract(sections, count);
      expect(count).not.toHaveBeenCalled();
    });
  });

  it.each([['text that is not JSON', reply('all clear')], ['no text', reply(undefined)], ['cut off output', reply(JSON.stringify(good), 'incomplete')]])(
    'fails on %s', async (_name, response) => {
      await expect(client(async () => response).extract(sections)).rejects.toThrow();
    });
});
