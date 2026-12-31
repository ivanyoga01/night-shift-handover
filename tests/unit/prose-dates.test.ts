import { describe, expect, it } from 'vitest';
import { splitProse } from '../../src/services/normalise-prose.js';

const split = (heading: string, morning = '2026-05-30') => splitProse(`${heading}\n\n- Tap broken in room 401.\n`, morning).sections;

describe('dates in free-text log headings', () => {
  it.each([
    ['## Night of Wed 27 May → morning Thu 28 May', '2026-05-28'],
    ['Night of 27 May to morning 28 May', '2026-05-28'],
    ['**Night of 27 May**', '2026-05-28'],
    ['# Malam Rabu 27 Mei → pagi Kamis 28 Mei', '2026-05-28'],
    ['Malam 27 Mei 2026', '2026-05-28'],
    ['## 5月27日晚 至 5月28日早上', '2026-05-28'],
    ['2026年5月27日 夜班', '2026-05-28'],
    ['## Night of May 27', '2026-05-28'],
    ['Night of 27/05/2026', '2026-05-28'],
    ['## Night 27-28 May', '2026-05-28'],
    ['## Night of 2026-05-27', '2026-05-28'],
    ['## Morning of May 28, 2026', '2026-05-28'],
  ])('reads %s', (heading, morning) => {
    expect(split(heading)).toMatchObject([{ morning, dateNote: null }]);
  });

  it.each(['## May 28', '28/05/2026', '**28 Mei**'])('keeps %s but notes that it can mean two nights', (heading) => {
    const [section] = split(heading);
    expect(section).toMatchObject({ morning: '2026-05-29' });
    expect(section!.dateNote).toMatch(/28 May or .*29 May/);
  });

  it('includes a bare date for the earlier night it can mean, and excludes it when both are later', () => {
    expect(split('28/05/2026', '2026-05-28')).toMatchObject([{ morning: '2026-05-28' }]);
    expect(split('28/05/2026', '2026-05-27')).toEqual([]);
  });

  it('puts a subheading under the night above it', () => {
    const { sections } = splitProse('## Night of 27 May\n### Maintenance\n- Tap broken in 401.\n**Guests**\n- Towels asked in 402.\n', '2026-05-30');
    expect(sections).toHaveLength(1);
    expect(sections[0]!.text).toMatch(/401[\s\S]*402/);
  });

  it('starts a new night at each dated heading and excludes later nights', () => {
    const { sections } = splitProse('**Malam 27 Mei**\n- A one.\n\n**Malam 28 Mei**\n- B two.\n\n**Malam 29 Mei**\n- C three.\n', '2026-05-29');
    expect(sections.map((s) => s.morning)).toEqual(['2026-05-28', '2026-05-29']);
  });

  it.each(['- Tap broken in 401.', '# Shift notes\n- Tap broken in 401.', '## Nuit du vingt-sept mai\n- Tap broken in 401.', '## Night of 05/06\n- Tap broken in 401.'])(
    'keeps text without a readable date and leaves the date empty: %s', (prose) => {
      expect(splitProse(prose, '2026-05-30').sections).toMatchObject([{ morning: null }]);
    });

  it('does not take a date inside a sentence for a heading', () => {
    const { sections } = splitProse('## Night of 27 May\nGuest in 205 is staying until 30 May and wants a late checkout.\n', '2026-05-30');
    expect(sections).toMatchObject([{ morning: '2026-05-28' }]);
  });

  it('ignores a document title and introduction without log entries', () => {
    expect(splitProse('# Night logs\n\n> About these logs.\n\n---\n', '2026-05-30').sections).toEqual([]);
  });
});
