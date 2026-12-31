import type { Entry, EntryStatus, HotelEvent, Topic } from '../common/types.js';
import { shiftMorning } from './night-window.js';
import { textSignals } from './text-signals.js';

const STATUS: Record<string, EntryStatus> = {
  resolved: 'resolved', closed: 'resolved', done: 'resolved',
  unresolved: 'open', pending: 'open', open: 'open',
};

// Types whose name already settles the topic. The others are too broad and need the text.
const TOPIC_BY_TYPE: Record<string, Topic> = {
  check_in: 'check_in', check_in_issue: 'identity_check', lost_keycard: 'keycard', walk_in: 'walk_in',
  deposit_issue: 'deposit', no_show: 'no_show_charge', damage_report: 'damage', incident: 'incident',
  early_checkout_request: 'checkout_request', guest_message: 'guest_message',
};

// Order matters: a leaking aircon is an aircon problem, and a no-show fee is not a deposit.
const TOPIC_BY_TEXT: Array<[RegExp, Topic]> = [
  [/air-?\s?con|compressor/i, 'aircon'],
  [/\bleak|\bdripping|\bwater\b[^.]{0,120}\bceiling\b/i, 'leak'],
  [/\bsafe (box|won't|will not|is|would not|door)|\broom safe\b/i, 'safe'],
  [/\bwi-?fi\b/i, 'wifi'],
  [/\bno-?\s?show\b/i, 'no_show_charge'],
  [/(passport|immigration)[^]{0,200}(scan|submit|report)/i, 'passport_reporting'],
  [/\bdeposit\b/i, 'deposit'],
  [/\bdamage/i, 'damage'],
  [/\bparcel|\bpackage\b/i, 'parcel'],
  [/\bnoise\b/i, 'noise'],
  [/room (looks|appears|seems) empty|not slept in/i, 'occupancy'],
];

const NEXT_DAY_DEPARTURE = /(check(s|ing)?[- ]?out|leav(e|es|ing)|depart(s|ing)?)\b[^.]{0,20}\btomorrow|\btomorrow\b[^.]{0,30}(check[- ]?out|leav|depart|flight)/i;

const classify = (event: HotelEvent): Topic => {
  const byType = TOPIC_BY_TYPE[event.type];
  if (byType) return byType;
  const byText = TOPIC_BY_TEXT.find(([pattern]) => pattern.test(event.description))?.[1];
  // A complaint that mentions a deposit is still a complaint, not the deposit thread.
  if (event.type === 'complaint') return byText === 'noise' || byText === 'wifi' ? byText : 'complaint';
  // A follow-up on a passport backlog often leaves out the word "passport".
  if (event.type === 'compliance' && !byText && /\b(scanned|submitted|check-?in)\b/i.test(event.description)) return 'passport_reporting';
  return byText ?? 'other';
};

// "Guest moved to room 402" names a refuge, not the room with the problem.
const ELSEWHERE = /\b(?:moved|relocated|transferred|staying|now|still)\s+(?:back\s+)?(?:to|in|into)\s+rooms?\s+\d{1,4}[A-Z]?/gi;

export const roomsInText = (text: string): string[] => {
  const lists = text.replace(ELSEWHERE, ' ').matchAll(/\brooms?\s+(\d{1,4}[A-Z]?(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)\d{1,4}[A-Z]?\b)*)/gi);
  return [...new Set([...lists].flatMap((m) => m[1]!.match(/\d{1,4}[A-Z]?/gi) ?? []))];
};

/**
 * Long quotations are somebody else's words. They stay in the source, so that a handover sentence
 * never repeats an instruction that a guest wrote.
 */
const withoutQuotations = (text: string): string =>
  text.replace(/["\u201c][^"\u201d]{40,}["\u201d]/g, '[quoted text, see source]');

export const normaliseEvents = (events: HotelEvent[], timezone: string) => {
  const warnings: string[] = [];
  const seen = new Map<string, number>();
  const entries = events.map((event): Entry => {
    const count = (seen.get(event.id) ?? 0) + 1;
    seen.set(event.id, count);
    const sourceId = count === 1 ? event.id : `${event.id}#${count}`;
    if (count > 1) warnings.push(`Event ID ${event.id} is used more than once; both entries are kept.`);

    const status = STATUS[event.status.trim().toLowerCase()];
    if (!status) warnings.push(`Event ${sourceId} has an unknown status; it is treated as open.`);

    const at = Date.parse(event.timestamp);
    return {
      sourceId,
      sourceText: event.description,
      statement: withoutQuotations(event.description),
      at,
      morning: shiftMorning(at, timezone),
      undated: false,
      dateNote: null,
      unread: false,
      eventType: event.type,
      topic: classify(event),
      rooms: event.room ? [event.room] : roomsInText(event.description),
      mentionedRooms: [],
      guest: event.guest ?? null,
      status: status ?? 'open',
      rawStatus: event.status,
      nextDayDeparture: NEXT_DAY_DEPARTURE.test(event.description),
      signals: textSignals(event.description),
    };
  });
  return { entries, warnings };
};
