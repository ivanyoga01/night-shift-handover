import { z } from 'zod';
import type { Rejection } from '../common/trace.js';
import { SIGNALS, TOPICS, type Entry, type ProseFact, type ProseSection } from '../common/types.js';
import { placeShift, readShiftDate, resolveDate } from './log-dates.js';
import { addDays, formatDate } from './night-window.js';
import { roomsInText } from './normalise-events.js';
import { textSignals } from './text-signals.js';

const factSchema = z.object({
  section: z.number().int(),
  quote: z.string(),
  summary: z.string(),
  topic: z.enum(TOPICS),
  affectedRooms: z.array(z.string()),
  mentionedRooms: z.array(z.string()),
  status: z.enum(['open', 'resolved', 'unconfirmed']),
  nextDayDeparture: z.boolean(),
  signals: z.array(z.enum(SIGNALS)),
});
const dateSchema = z.object({ section: z.number().int(), quote: z.string(), morningDay: z.number().int(), morningMonth: z.number().int() });
const chatterSchema = z.object({ section: z.number().int(), quote: z.string() });

/** The shape the model is asked for. */
export const extractionSchema = z.object({
  facts: z.array(factSchema), dates: z.array(dateSchema), chatter: z.array(chatterSchema),
});
// One bad element must not cost the whole log, so elements are checked one by one.
const envelopeSchema = z.object({ facts: z.array(z.unknown()), dates: z.array(z.unknown()), chatter: z.array(z.unknown()) });

/** Throws when the output has no usable shape. */
export const checkShape = (output: unknown) => envelopeSchema.parse(output);

interface Range { start: number; end: number }

/** Finds a quote in the text. Only whitespace may differ. */
const locate = (text: string, quote: string): Range | null => {
  const words = quote.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const match = new RegExp(pattern, 'u').exec(text);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
};

const numbersIn = (text: string) => (text.normalize('NFKC').match(/\d+/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ''));
const holdsRoom = (text: string, room: string) =>
  new RegExp(`(?<![\\p{L}\\d])${room.replace(/[^\p{L}\d-]/gu, '')}(?![\\d])`, 'iu').test(text.normalize('NFKC'));
const overlaps = (a: Range, b: Range) => a.start < b.end && b.start < a.end;
const isHeadingLine = (line: string) => /^\s*(#{1,6}\s|(\*\*|__)[^*_]+\2\s*:?\s*$)/.test(line);

const subheadingAbove = (text: string, position: number): Range | null => {
  let found: Range | null = null;
  let start = 0;
  for (const line of text.split('\n')) {
    if (start >= position) break;
    if (isHeadingLine(line)) found = { start, end: start + line.length };
    start += line.length + 1;
  }
  return found;
};

/** Lines of the log, with a wrapped line joined to the one it continues. */
const passages = (text: string): Array<{ line: string; start: number }> => {
  const found: Array<{ line: string; start: number }> = [];
  let start = 0;
  let previous = '';
  for (const line of text.split('\n')) {
    const last = found.at(-1);
    const isItem = /^\s*(?:[-*•]|\d{1,2}[.)])\s/.test(line);
    const wrapped = /^\s+\S/.test(line) || (/^\p{Ll}/u.test(line) && !/[.!?。！？:]\s*$/.test(previous));
    if (last && !isItem && wrapped && previous.trim() && !isHeadingLine(previous) && !isHeadingLine(line)) {
      last.line = text.slice(last.start, start + line.length);
    } else found.push({ line, start });
    previous = line;
    start += line.length + 1;
  }
  return found;
};

const verifyDate = (raw: unknown, sections: ProseSection[], requested: string) => {
  const parsed = dateSchema.safeParse(raw);
  const section = parsed.success ? sections.find((s) => s.id === parsed.data.section && s.morning === null) : undefined;
  if (!parsed.success || !section) return null;
  const { quote, morningDay, morningMonth } = parsed.data;
  if (!locate(`${section.heading}\n${section.text}`, quote)) return null;

  const read = readShiftDate(quote, requested);
  if (read) return { section, candidates: read.candidates };
  const morning = resolveDate(morningDay, morningMonth, requested);
  // The month word may be in any language, so closeness to the requested morning stands in for it.
  if (!morning || Math.abs(Date.parse(morning) - Date.parse(requested)) > 31 * 86_400_000) return null;
  const evening = addDays(morning, -1);
  const numbers = new Set(numbersIn(quote));
  const [hasMorning, hasEvening] = [morning, evening].map((d) => numbers.has(String(Number(d.slice(8)))));
  if (hasMorning && hasEvening) return { section, candidates: [morning] };
  if (hasMorning) return { section, candidates: [morning, addDays(morning, 1)] };
  if (hasEvening) return { section, candidates: [evening, morning] };
  return null;
};

/** Accepts only what the log supports and accounts for every line of it. Throws when the output has no usable shape. */
export const groundExtraction = (output: unknown, input: ProseSection[], requested: string) => {
  const envelope = checkShape(output);
  const removed: Rejection[] = [];
  const warnings: string[] = [];

  const placed = new Map(input.map((s) => [s.id, s as ProseSection | null]));
  for (const [date, raw] of envelope.dates.entries()) {
    const verified = verifyDate(raw, input, requested);
    if (!verified) {
      if (input.some((s) => s.morning === null)) removed.push({ reason: 'date_not_verified', date });
      continue;
    }
    const place = placeShift(verified.candidates, requested);
    placed.set(verified.section.id, place && { ...verified.section, ...place });
  }
  const sections = [...placed.values()].filter((s) => s !== null);
  const excluded = new Set(input.map((s) => s.id).filter((id) => placed.get(id) === null));

  const accepted: Array<{ fact: ProseFact; section: ProseSection; range: Range }> = [];
  for (const [index, raw] of envelope.facts.entries()) {
    const parsed = factSchema.safeParse(raw);
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.')))];
      removed.push({ reason: 'invalid_fact', fact: index, fields });
      continue;
    }
    const fact = parsed.data;
    if (excluded.has(fact.section)) continue;
    const reject = (reason: Rejection['reason']) => removed.push({ reason, fact: index, section: fact.section, topic: fact.topic });
    // A wrong section number is harmless when only one section holds the quote.
    const holders = sections.filter((s) => locate(s.text, fact.quote));
    const section = holders.find((s) => s.id === fact.section) ?? (holders.length === 1 ? holders[0] : undefined);
    let range = section && locate(section.text, fact.quote);
    if (!section || !range) { reject('quote_not_found'); continue; }

    const subheading = subheadingAbove(section.text, range.start);
    const missingRoom = (r: Range) => fact.affectedRooms.some((room) => !holdsRoom(section.text.slice(r.start, r.end), room));
    if (missingRoom(range)) {
      const wider = subheading && { start: subheading.start, end: range.end };
      if (!wider || missingRoom(wider)) { reject('room_not_in_quote'); continue; }
      range = wider;
    }
    const known = new Set(numbersIn(section.text.slice(range.start, range.end)));
    if (numbersIn(fact.summary).some((n) => !known.has(n))) { reject('number_not_in_quote'); continue; }
    accepted.push({ fact, section, range });
  }
  const dropped = removed.filter((r) => r.fact !== undefined).length;
  if (dropped > 0) warnings.push(`${dropped} statement(s) about the free-text log were removed because the log does not support them.`);

  const entries: Array<{ entry: Omit<Entry, 'sourceId'>; section: number; position: number }> = [];
  const base = (section: ProseSection) => ({
    at: null, morning: section.morning ?? requested, undated: section.morning === null, dateNote: section.dateNote,
    guest: null, rawStatus: null, eventType: null,
  });
  for (const { fact, section, range } of accepted) {
    const sourceText = section.text.slice(range.start, range.end);
    entries.push({
      section: section.id, position: range.start,
      entry: {
        ...base(section), unread: false, sourceText,
        // A note may be addressed to this tool, so its content is never restated.
        statement: fact.topic === 'guest_message' ? 'A note was logged; its wording is in the source.' : fact.summary,
        topic: fact.topic, rooms: fact.affectedRooms, mentionedRooms: fact.mentionedRooms, status: fact.status, nextDayDeparture: fact.nextDayDeparture,
        signals: [...new Set([...fact.signals, ...textSignals(sourceText)])],
      },
    });
  }

  for (const section of sections) {
    const facts = accepted.filter((a) => a.section === section).map((a) => a.range);
    const chatter = envelope.chatter.flatMap((raw) => {
      const parsed = chatterSchema.safeParse(raw);
      const range = parsed.success && parsed.data.section === section.id ? locate(section.text, parsed.data.quote) : null;
      return range ? [range] : [];
    });
    const label = section.morning ? `night to ${formatDate(section.morning)}` : 'undated';
    for (const { line, start: lineStart } of passages(section.text)) {
      const marker = /^\s*(?:[-*•]|\d{1,2}[.)])\s+/.exec(line)?.[0].length ?? line.length - line.trimStart().length;
      const lineRange = { start: lineStart + marker, end: lineStart + line.trimEnd().length };
      if (isHeadingLine(line) || !/\p{L}/u.test(line)) continue;

      const missing: string[] = [];
      let cursor = lineRange.start;
      for (const sentence of section.text.slice(lineRange.start, lineRange.end).split(/(?<=[.!?])\s+|(?<=[。！？])/u)) {
        const start = section.text.indexOf(sentence, cursor);
        const range = { start, end: start + sentence.length };
        cursor = range.end;
        if (!/\p{L}/u.test(sentence) || /[:：]$/.test(sentence)) continue;
        if (facts.some((f) => overlaps(f, range))) continue;
        // The model may skip small talk, but not anything that names a number or an emergency.
        const smallTalk = chatter.some((c) => overlaps(c, range)) && !/\d/.test(sentence) && textSignals(sentence).length === 0;
        if (!smallTalk) missing.push(sentence);
      }
      if (missing.length === 0) continue;
      if (facts.some((f) => overlaps(f, lineRange))) {
        warnings.push(`Not summarised from the free-text log (${label}): "${missing.join(' ')}"`);
        continue;
      }
      const sourceText = section.text.slice(lineRange.start, lineRange.end);
      entries.push({
        section: section.id, position: lineRange.start,
        entry: {
          ...base(section), unread: true, sourceText,
          statement: 'This passage of the log could not be summarised with certainty. Read the original text in the source.',
          topic: 'other', rooms: roomsInText(sourceText), mentionedRooms: [], status: 'open', nextDayDeparture: false, signals: textSignals(sourceText),
        },
      });
    }
    if (section.morning === null) warnings.push('Part of the free-text log has no readable date. Its entries are shown as undated.');
    else if (section.dateNote) warnings.push(`Part of the free-text log has an unclear date. ${section.dateNote}`);
  }

  entries.sort((a, b) => a.section - b.section || a.position - b.position);
  const numbered = entries.map(({ entry }, index): Entry => ({
    ...entry, sourceId: `log_${entry.undated ? 'undated' : entry.morning}_${index + 1}`,
  }));
  return { entries: numbered, accepted: accepted.length, removed, warnings };
};
