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

  it.each([['text that is not JSON', reply('all clear')], ['no text', reply(undefined)], ['cut off output', reply(JSON.stringify(good), 'incomplete')]])(
    'fails on %s', async (_name, response) => {
      await expect(client(async () => response).extract(sections)).rejects.toThrow();
    });
});
