import { HttpError } from '../common/http-error.js';
import type { Entry, Handover, HandoverItem, HandoverRequest, ModelClient, ProseFact, ProseSection } from '../common/types.js';
import { describeThread } from './describe-thread.js';
import { addDays, formatDate, nightWindow } from './night-window.js';
import { normaliseEvents } from './normalise-events.js';
import { factsToEntries, splitProse } from './normalise-prose.js';
import { buildThreads } from './threads.js';

const PRIORITY_RANK = { act: 0, pending: 1, fyi: 2 } as const;
const STATE_RANK = { new_tonight: 0, still_open: 1, newly_resolved: 2, resolved_earlier: 3 } as const;

const extract = async (model: ModelClient, sections: ProseSection[]): Promise<ProseFact[]> => {
  try {
    return await model.extractFacts(sections);
  } catch {
    // The cause can contain log text, so it must not reach the caller.
    throw new HttpError('The free-text log could not be processed. Try again.', 502, 'MODEL_FAILED');
  }
};

const missingShifts = (entries: Entry[], morning: string): string[] => {
  const covered = new Set(entries.map((e) => e.morning));
  const first = [...covered].sort()[0];
  if (!first) return [`No entries up to the morning of ${formatDate(morning)}; verify the feed.`];
  const warnings: string[] = [];
  for (let day = first; day <= morning; day = addDays(day, 1)) {
    if (!covered.has(day)) warnings.push(`No entries for the night to ${formatDate(day)}; verify the feed.`);
  }
  return warnings;
};

export const generateHandover = async (input: HandoverRequest, model: ModelClient): Promise<Handover> => {
  const { hotel: { timezone }, morningDate } = input;
  const hasProse = input.proseText.trim() !== '';
  if (input.events.length === 0 && !hasProse) {
    return { morningDate, items: [], sources: {}, warnings: ['No input received; verify the feed.'] };
  }

  const { end } = nightWindow(morningDate, timezone);
  const structured = normaliseEvents(input.events.filter((e) => Date.parse(e.timestamp) <= end), timezone);
  const prose = splitProse(input.proseText, morningDate);
  const facts = prose.sections.length > 0 ? await extract(model, prose.sections) : [];
  const logged = factsToEntries(facts, prose.sections);

  const time = (e: Entry) => e.at ?? nightWindow(e.morning, timezone).end;
  const entries = [...structured.entries, ...logged.entries]
    .sort((a, b) => time(a) - time(b) || a.sourceId.localeCompare(b.sourceId, 'en', { numeric: true }));
  const ctx = { entries, morning: morningDate, timezone };

  const items = buildThreads(entries, timezone)
    .map((thread) => describeThread(thread, ctx))
    .filter((item): item is HandoverItem => item !== null)
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || STATE_RANK[a.state] - STATE_RANK[b.state]);

  const texts = new Map(entries.map((e) => [e.sourceId, e.sourceText]));
  const sources = Object.fromEntries(
    [...new Set(items.flatMap((i) => i.refs))].map((ref) => [ref, { text: texts.get(ref)! }]),
  );
  return {
    morningDate,
    items,
    sources,
    warnings: [...new Set([...missingShifts(entries, morningDate), ...prose.warnings, ...logged.warnings, ...structured.warnings])],
  };
};
