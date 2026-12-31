import type { Entry, ProseFact, ProseSection } from '../common/types.js';
import { addDays, formatDate, parseDayMonth, weekdayOf } from './night-window.js';

const headingMorning = (heading: string, near: string): string | null => {
  const morning = /\bmorning\b(.*)/i.exec(heading)?.[1];
  const explicit = morning && (/\d{4}-\d{2}-\d{2}/.exec(morning)?.[0] ?? parseDayMonth(morning, near));
  if (explicit) return explicit;
  const night = /\bnight\b(.*)/i.exec(heading)?.[1];
  const evening = night && (/\d{4}-\d{2}-\d{2}/.exec(night)?.[0] ?? parseDayMonth(night, near));
  return evening ? addDays(evening, 1) : null;
};

/** Splits the log into dated shifts and drops shifts after the requested morning. */
export const splitProse = (prose: string, morningDate: string) => {
  const sections: ProseSection[] = [];
  const warnings: string[] = [];
  const parts = prose.replace(/\r\n/g, '\n').split(/^(?=#{1,6} )/m);
  for (const part of parts) {
    const [first = '', ...rest] = part.split('\n');
    const isHeading = /^#{1,6} /.test(first);
    const text = (isHeading ? rest : [first, ...rest]).join('\n');
    const content = text.split('\n').filter((line) => line.trim() && !/^\s*(>|-{3,}\s*$)/.test(line));
    if (content.length === 0) continue;

    const morning = isHeading ? headingMorning(first, morningDate) : null;
    if (!morning) {
      warnings.push('Part of the free-text log has no readable shift date, so it is not included. Read the original log.');
      continue;
    }
    if (morning > morningDate) continue;

    const weekday = /\bmorning\s+(mon|tue|wed|thu|fri|sat|sun)/i.exec(first)?.[1]?.toLowerCase();
    if (weekday && !weekdayOf(morning).startsWith(weekday)) {
      warnings.push(`The free-text log heading for ${formatDate(morning)} names a weekday that does not match the date.`);
    }
    sections.push({ morning, text });
  }
  return { sections, warnings };
};

/** Turns facts into entries. A fact whose quote is not in the log is dropped, never repaired. */
export const factsToEntries = (facts: ProseFact[], sections: ProseSection[]) => {
  const warnings: string[] = [];
  const located = facts.flatMap((fact) => {
    const section = sections.find((s) => fact.quote.trim() !== '' && s.text.includes(fact.quote));
    if (section) return [{ fact, section, position: section.text.indexOf(fact.quote) }];
    warnings.push('A statement was removed because its quote is not in the free-text log. Read the original log.');
    return [];
  });
  located.sort((a, b) => a.section.morning.localeCompare(b.section.morning) || a.position - b.position);
  const entries = located.map(({ fact, section }, index): Entry => ({
    sourceId: `log_${section.morning}_${index + 1}`,
    sourceText: fact.quote,
    statement: fact.summary,
    at: null,
    morning: section.morning,
    topic: fact.topic,
    rooms: fact.rooms,
    guest: null,
    status: fact.status,
    rawStatus: null,
    nextDayDeparture: fact.nextDayDeparture,
    signals: fact.signals,
  }));
  return { entries, warnings };
};
