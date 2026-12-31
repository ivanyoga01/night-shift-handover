import { describe, expect, it } from 'vitest';
import type { ProseSection } from '../../src/common/types.js';
import { groundExtraction } from '../../src/services/extraction.js';
import { fact } from '../support/fake-model.js';

const text = [
  '- 401 tap broken, called   the plumber\n  twice.',
  '- 402 客人投诉噪音，已经处理。',
  '- Fee of SGD 75 discussed with 403. The guest also left a bag.',
].join('\n');
const section = (over: Partial<ProseSection> = {}): ProseSection => ({ id: 1, heading: '', text, morning: '2026-05-28', dateNote: null, ...over });
const ground = (output: unknown, s = section(), morning = '2026-05-30') => groundExtraction(output, [s], morning);
const all = { dates: [], chatter: [] };

describe('grounding check', () => {
  it('accepts a verbatim quote and uses it as the source text', () => {
    const { entries } = ground({ ...all, facts: [fact('402 客人投诉噪音，已经处理。', { affectedRooms: ['402'], summary: 'Noise complaint in 402, handled.' })] });
    expect(entries.find((e) => !e.unread)).toMatchObject({ sourceText: '402 客人投诉噪音，已经处理。', rooms: ['402'], morning: '2026-05-28' });
  });

  it('tolerates different whitespace but returns the original characters', () => {
    const { entries } = ground({ ...all, facts: [fact('401 tap broken, called the plumber twice.', { affectedRooms: ['401'] })] });
    expect(entries[0]!.sourceText).toBe('401 tap broken, called   the plumber\n  twice.');
  });

  it.each([
    ['an invented quote', fact('404 window smashed', { affectedRooms: ['404'] }), 'quote_not_found'],
    ['a changed word', fact('401 tap repaired'), 'quote_not_found'],
    ['an empty quote', fact('  '), 'quote_not_found'],
    ['a number that is not in the quote', fact('Fee of SGD 75 discussed with 403.', { affectedRooms: ['403'], summary: 'Fee of SGD 750 agreed.' }), 'number_not_in_quote'],
    ['a room that is not in the quote', fact('Fee of SGD 75 discussed with 403.', { affectedRooms: ['430'] }), 'room_not_in_quote'],
  ])('rejects %s', (_name, bad, reason) => {
    const { entries, removed, warnings } = ground({ ...all, facts: [bad] });
    expect(removed.map((r) => r.reason)).toContain(reason);
    expect(entries.every((e) => e.unread)).toBe(true);
    expect(warnings.join()).toMatch(/removed/i);
  });

  it('accepts a room that only the subheading names, and shows the subheading as evidence', () => {
    const s = section({ text: '### Room 512\n- Tap broken.' });
    const { entries } = ground({ ...all, facts: [fact('Tap broken.', { affectedRooms: ['512'] })] }, s);
    expect(entries[0]).toMatchObject({ rooms: ['512'], sourceText: '### Room 512\n- Tap broken.' });
  });
});

describe('coverage check', () => {
  it('shows every line that no accepted fact covers as an unread entry', () => {
    const { entries } = ground({ ...all, facts: [] });
    expect(entries.map((e) => [e.unread, e.sourceText.slice(0, 3)])).toEqual([[true, '401'], [true, '402'], [true, 'Fee']]);
  });

  it('warns about a sentence that is left out of a covered line', () => {
    const { warnings } = ground({ ...all, facts: [fact('Fee of SGD 75 discussed with 403.', { affectedRooms: ['403'] })] });
    expect(warnings.join()).toContain('The guest also left a bag.');
  });

  it('lets the model skip small talk, but never a sentence with a number', () => {
    const s = section({ text: 'Hi all, quiet night.\nRoom 405 needs a doctor.' });
    const { entries } = ground({ ...all, facts: [], chatter: [{ section: 1, quote: 'Hi all, quiet night.' }, { section: 1, quote: 'Room 405 needs a doctor.' }] }, s);
    expect(entries.map((e) => e.sourceText)).toEqual(['Room 405 needs a doctor.']);
  });
});

describe('dates proposed by the model', () => {
  const undated = section({ morning: null, heading: '## Nuit du 27 au 28 mai', text: '- Robinet cassé 401.' });
  const facts = [fact('Robinet cassé 401.', { affectedRooms: ['401'] })];
  const run = (date: object, s = undated, morning = '2026-05-30') => ground({ facts, chatter: [], dates: [{ section: 1, ...date }] }, s, morning).entries;

  it('accepts a date when the quote is in the log and holds its numbers', () => {
    expect(run({ quote: 'Nuit du 27 au 28 mai', morningDay: 28, morningMonth: 5 })[0]).toMatchObject({ undated: false, morning: '2026-05-28' });
  });

  it.each([
    ['an invented quote', { quote: 'Nuit du 29 mai', morningDay: 29, morningMonth: 5 }],
    ['a day that the quote does not hold', { quote: 'Nuit du 27 au 28 mai', morningDay: 12, morningMonth: 5 }],
    ['a date far from the requested morning', { quote: 'Nuit du 27 au 28 mai', morningDay: 28, morningMonth: 11 }],
  ])('refuses %s and keeps the entry undated', (_name, date) => {
    expect(run(date)[0]).toMatchObject({ undated: true });
  });

  it('excludes the section when the accepted date is after the requested morning', () => {
    expect(run({ quote: 'Nuit du 27 au 28 mai', morningDay: 28, morningMonth: 5 }, undated, '2026-05-26')).toEqual([]);
  });
});

describe('invalid model output', () => {
  it.each([null, 'all clear', {}, { facts: 'none', dates: [], chatter: [] }])('throws for %j', (output) => {
    expect(() => ground(output)).toThrow();
  });

  it('drops one invalid fact and shows its text as unread', () => {
    const { entries, removed } = ground({ ...all, facts: [{ ...fact('401 tap broken'), topic: 'spaceship' }] });
    expect(removed.map((r) => r.reason)).toContain('invalid_fact');
    expect(entries[0]).toMatchObject({ unread: true });
  });
});
