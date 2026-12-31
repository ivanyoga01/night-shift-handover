import type { Trace } from '../common/trace.js';
import type { Entry, Handover, HandoverItem, HandoverRequest, ModelClient, ProseSection } from '../common/types.js';
import { describeThread } from './describe-thread.js';
import { checkShape, groundExtraction } from './extraction.js';
import { modelFailure } from './model-failure.js';
import { addDays, formatDate, nightWindow } from './night-window.js';
import { normaliseEvents } from './normalise-events.js';
import { splitProse } from './normalise-prose.js';
import { buildThreads } from './threads.js';

const PRIORITY_RANK = { act: 0, pending: 1, fyi: 2 } as const;
const STATE_RANK = { new_tonight: 0, still_open: 1, newly_resolved: 2, resolved_earlier: 3 } as const;

const readLog = async (sections: ProseSection[], model: ModelClient, requested: string, trace: Trace) => {
  if (sections.length === 0) return { entries: [], warnings: [] };
  const startedAt = performance.now();
  let output: unknown;
  let attempts = 0;
  try {
    output = checkShape(await model.extract(sections, () => { attempts += 1; }));
  } catch (cause) {
    throw modelFailure(cause);
  } finally {
    trace.modelDurationMs = Math.round(performance.now() - startedAt);
    trace.modelAttempts = attempts;
  }
  const { entries, warnings, removed, accepted } = groundExtraction(output, sections, requested);
  const unread = entries.filter((e) => e.unread);
  Object.assign(trace, {
    factsAccepted: accepted, factsRejected: removed.filter((r) => r.fact !== undefined).length, unreadPassages: unread.length,
    ...(removed.length > 0 && { removed, unreadSources: unread.map((e) => e.sourceId) }),
  } satisfies Trace);
  return { entries, warnings };
};

const missingShifts = (entries: Entry[], morning: string): string[] => {
  const covered = [...new Set(entries.map((e) => e.morning))].sort();
  if (covered.length === 0) return [`No entries up to the morning of ${formatDate(morning)}; verify the feed.`];
  // One line for each gap, because one very old entry would otherwise give thousands of warnings.
  return covered.flatMap((day, index) => {
    const from = addDays(day, 1);
    const next = covered[index + 1];
    const to = next ? addDays(next, -1) : morning;
    if (from > to) return [];
    return [from === to
      ? `No entries for the night to ${formatDate(from)}; verify the feed.`
      : `No entries for the nights to ${formatDate(from)} through ${formatDate(to)}; verify the feed.`];
  });
};

/** `trace` collects counts and reasons for the logs. */
export const generateHandover = async (input: HandoverRequest, model: ModelClient, trace: Trace = {}): Promise<Handover> => {
  const { hotel: { timezone }, morningDate } = input;
  trace.eventsReceived = input.events.length;
  const hasProse = input.proseText.trim() !== '';
  if (input.events.length === 0 && !hasProse) {
    return { morningDate, items: [], sources: {}, warnings: ['No input received; verify the feed.'] };
  }

  const { end } = nightWindow(morningDate, timezone);
  const inTime = input.events.filter((e) => Date.parse(e.timestamp) <= end);
  trace.eventsAfterCutoff = input.events.length - inTime.length;
  const structured = normaliseEvents(inTime, timezone);
  const prose = splitProse(input.proseText, morningDate);
  trace.logSections = prose.sections.length;
  const logged = await readLog(prose.sections, model, morningDate, trace);

  const time = (e: Entry) => e.at ?? nightWindow(e.morning, timezone).end;
  const undated = logged.entries.filter((e) => e.undated);
  const entries = [...structured.entries, ...logged.entries.filter((e) => !e.undated)]
    .sort((a, b) => time(a) - time(b) || a.sourceId.localeCompare(b.sourceId, 'en', { numeric: true }));
  const ctx = { entries, morning: morningDate, timezone };

  // Undated entries get their own threads: without a date they must not close or reopen a dated matter.
  const items = [
    ...buildThreads(entries, timezone).map((thread) => describeThread(thread, ctx)),
    ...buildThreads(undated, timezone).map((thread) => describeThread(thread, { ...ctx, entries: undated })),
  ]
    .filter((item): item is HandoverItem => item !== null)
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || STATE_RANK[a.state] - STATE_RANK[b.state]);

  const texts = new Map([...entries, ...undated].map((e) => [e.sourceId, e.sourceText]));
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
