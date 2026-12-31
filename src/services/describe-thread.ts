import type { Entry, HandoverItem, Topic } from '../common/types.js';
import {
  addDays, formatDate, formatInstant, localDate, localTime, nextWeekday, nightWindow, parseDayMonth,
} from './night-window.js';
import { decidePriority, type ActReason } from './priority.js';
import { latest, possibleResolutions, threadRooms, threadState, type Thread } from './threads.js';

export interface Context {
  /** Every entry up to the requested morning. */
  entries: Entry[];
  morning: string;
  timezone: string;
}

const LABEL: Record<Topic, string> = {
  aircon: 'aircon', leak: 'leak', safe: 'room safe', wifi: 'wifi', equipment: 'equipment',
  passport_reporting: 'passport reporting', identity_check: 'identity check', deposit: 'deposit',
  no_show_charge: 'no-show charge', damage: 'damage', checkout_request: 'checkout request',
  occupancy: 'occupancy', noise: 'noise', complaint: 'complaint', incident: 'incident',
  guest_message: 'guest note', parcel: 'parcel', keycard: 'keycard', check_in: 'check-in',
  walk_in: 'walk-in', other: 'note',
};

const ACTION: Partial<Record<Topic, string>> = {
  aircon: 'Follow up the repair.',
  leak: 'Follow up the repair.',
  safe: 'Get the safe opened and confirm where the guest is.',
  passport_reporting: 'Scan and submit the outstanding passports.',
  identity_check: 'Complete the outstanding name check.',
  deposit: 'Settle the uncollected deposit before checkout.',
  no_show_charge: 'Decide what to do about the no-show charge.',
  damage: 'Review the evidence and decide on the proposed charge.',
  checkout_request: "Confirm whether the guest's request was completed.",
  occupancy: 'Reconcile the room record before billing continues.',
  incident: 'Check whether the guest needs follow-up.',
  guest_message: 'Review the note. No entry approves anything it asks for.',
};

const MONEY: ReadonlySet<Topic> = new Set<Topic>(['deposit', 'no_show_charge', 'damage']);
const LEAVES_WITH_GUEST: ReadonlySet<Topic> = new Set<Topic>(['deposit', 'occupancy']);
const NEEDS_LOCATION: ReadonlySet<Topic> = new Set<Topic>(['complaint', 'wifi', 'noise']);
const AMOUNT = /(?:\b[A-Z]{3}|\bRp\.?|[$€£¥])\s?\d(?:[\d.,]*\d)?/g;

const plural = (rooms: string[]) => (rooms.length > 1 ? 'rooms' : 'room');
const night = (entry: Entry) => (entry.undated ? 'undated log' : `night to ${formatDate(entry.morning)}`);
const sentence = (text: string) => (/[.!?\]]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
const isBefore = (a: Entry, b: Entry) =>
  a.at !== null && b.at !== null ? a.at < b.at : a.morning < b.morning;

/** The last recorded end of stay for a room, and the entry that says so. */
const plannedCheckout = (thread: Thread, ctx: Context) => {
  const guests = new Set(thread.entries.map((e) => e.guest).filter((g) => g !== null));
  const last = latest(thread);
  return ctx.entries
    .filter((e) => e.rooms.some((r) => last.rooms.includes(r)))
    .filter((e) => guests.size === 0 || e.guest === null || guests.has(e.guest))
    .flatMap((entry) => {
      const until = /\bthrough\s+((?:[A-Za-z]+\s+)?\d{1,2}\s+[A-Za-z]{3,})/i.exec(entry.statement)?.[1];
      const nights = /\bstaying (?:for )?(\d{1,3}) nights?\b/i.exec(entry.statement)?.[1];
      // Nights count from the evening the shift started, also after midnight.
      const date = (until && parseDayMonth(until, entry.morning))
        ?? (nights ? addDays(entry.morning, Number(nights) - 1) : null);
      return date ? [{ entry, date }] : [];
    })
    .at(-1) ?? null;
};

/** "Tomorrow" written after midnight can mean the coming day or the day after it. */
const nextDayCandidates = (entry: Entry, timezone: string): string[] => {
  if (entry.at !== null && localDate(entry.at, timezone) !== entry.morning) return [entry.morning];
  return [entry.morning, addDays(entry.morning, 1)];
};

const scheduledDay = (thread: Thread, ctx: Context) => {
  for (const entry of [...thread.entries].reverse()) {
    const day = /\bscheduled\s+(?:for\s+|on\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.exec(entry.statement)?.[1];
    if (!day) continue;
    const from = entry.at !== null ? localDate(entry.at, ctx.timezone) : addDays(entry.morning, -1);
    return nextWeekday(from, day);
  }
  return null;
};

const passportFlags = (thread: Thread, ctx: Context) => {
  const flags: string[] = [];
  const evidence: Entry[] = [];
  const rooms = threadRooms(thread);
  const firstListed = (room: string) => thread.entries.find((e) => e.rooms.includes(room))!;

  for (const room of rooms) {
    const listed = firstListed(room);
    const later = ctx.entries.find((e) => e.topic === 'check_in' && e.rooms.includes(room) && isBefore(listed, e));
    if (!later) continue;
    evidence.push(later);
    flags.push(`A later check-in in room ${room} (${night(later)}) makes it unclear whose passport is pending there.`);
  }

  const hours = thread.entries
    .map((e) => /\bdeadline is (\d{1,3}) hours from check-?in\b/i.exec(e.statement)?.[1])
    .findLast(Boolean);
  if (!hours) return { flags, evidence };

  const cutoff = nightWindow(ctx.morning, ctx.timezone).end;
  const exact: string[] = [];
  const latestPossible = new Map<number, string[]>();
  let overdue = 0;
  for (const room of rooms) {
    const listed = firstListed(room);
    const checkIn = ctx.entries.findLast((e) => e.topic === 'check_in' && e.at !== null && e.rooms.includes(room)
      && isBefore(e, listed) && listed.guest !== null && e.guest === listed.guest);
    const from = checkIn?.at ?? listed.at ?? nightWindow(listed.morning, ctx.timezone).end;
    const deadline = from + Number(hours) * 3_600_000;
    if (deadline < cutoff) overdue += 1;
    if (checkIn) {
      evidence.push(checkIn);
      exact.push(`room ${room} by ${formatInstant(deadline, ctx.timezone)}`);
    } else {
      latestPossible.set(deadline, [...(latestPossible.get(deadline) ?? []), room]);
    }
  }
  const limits = [...latestPossible].map(([deadline, list]) =>
    `${plural(list)} ${list.join(', ')} no later than ${formatInstant(deadline, ctx.timezone)}`);
  const status = overdue === rooms.length
    ? (rooms.length > 1 ? `All ${rooms.length} are overdue` : 'Overdue')
    : overdue > 0 ? `${overdue} of ${rooms.length} are overdue` : 'Not yet past the deadline';
  flags.push(`${status}. The ${hours}-hour deadline: ${[...exact, ...limits].join('; ')}.`);
  if (latestPossible.size > 0) {
    const list = [...latestPossible.values()].flat();
    flags.push(`The check-in ${list.length > 1 ? 'times' : 'time'} for ${plural(list)} ${list.join(', ')} ${list.length > 1 ? 'are' : 'is'} not recorded, so this is the latest possible deadline, not an exact one.`);
  }
  return { flags, evidence };
};

export const describeThread = (thread: Thread, ctx: Context): HandoverItem | null => {
  const state = threadState(thread, ctx.morning);
  if (!state) return null;

  const { topic } = thread;
  const last = latest(thread);
  const open = thread.openRooms.size > 0;
  const rooms = threadRooms(thread);
  const today = formatDate(ctx.morning);
  const signals = new Set(thread.entries.flatMap((e) => e.signals));
  const evidence = new Set(thread.entries);
  const reasons: ActReason[] = [];
  const flags: string[] = [];

  if (open) {
    if (signals.has('guest_blocked')) reasons.push('guest_blocked');
    if (signals.has('disputed')) reasons.push('disputed');
    if (signals.has('billing_in_doubt')) reasons.push('billing_in_doubt');
    if (topic === 'checkout_request') reasons.push('departing_guest_request');
    if (topic === 'passport_reporting') {
      reasons.push('compliance');
      const passports = passportFlags(thread, ctx);
      flags.push(...passports.flags);
      passports.evidence.forEach((e) => evidence.add(e));
    }

    if ((['danger', 'trapped', 'ongoing_damage'] as const).some((s) => signals.has(s))) reasons.push('emergency');
    if (signals.has('urgent_request')) reasons.push('urgent_request');

    const repair = last.undated ? null : scheduledDay(thread, ctx);
    if (repair && repair <= ctx.morning) {
      reasons.push('due');
      flags.push(repair === ctx.morning
        ? `The scheduled visit is due today, ${today}.`
        : `The visit was scheduled for ${formatDate(repair)}; no entry confirms that it happened.`);
    }

    const planned = LEAVES_WITH_GUEST.has(topic) ? plannedCheckout(thread, ctx) : null;
    const vague = last.undated ? undefined : thread.entries.findLast((e) => e.nextDayDeparture);
    const candidates = vague ? nextDayCandidates(vague, ctx.timezone) : [];
    const departures = [...candidates, ...(planned ? [planned.date] : [])].sort();
    if (LEAVES_WITH_GUEST.has(topic) && departures[0] && departures[0] <= ctx.morning) reasons.push('due');
    if (vague) {
      const when = vague.at === null ? `in the ${night(vague)}, without a time` : `at ${formatInstant(vague.at, ctx.timezone)}`;
      flags.push(candidates.length > 1
        ? `The departure date is unclear: the entry was written ${when}, so the next day may mean ${candidates.map(formatDate).join(' or ')}.`
        : `The entry was written ${when}, so the next day means ${formatDate(candidates[0]!)}.`);
      if (planned && planned.entry !== vague) {
        evidence.add(planned.entry);
        flags.push(`The recorded stay ends on ${formatDate(planned.date)}.`);
      }
      if (topic === 'safe') flags.push('No later entry says that the safe was opened or that the guest left.');
    } else if (planned && topic === 'deposit' && planned.date <= ctx.morning) {
      evidence.add(planned.entry);
      flags.push(`The recorded stay ends on ${formatDate(planned.date)}.`);
    }

    if (topic === 'occupancy') {
      const record = ctx.entries.findLast((e) => e.topic === 'check_in' && e.rooms.some((r) => last.rooms.includes(r)) && isBefore(e, last));
      if (record) {
        evidence.add(record);
        flags.push(`The two records contradict each other. Check-in record: ${sentence(record.statement)}`);
      }
      if (planned?.date === ctx.morning) flags.push(`The recorded checkout is today, ${today}.`);
    }

    if (last.undated && last.nextDayDeparture) flags.push('The guest was leaving the next day, but the log does not say which day that is.');
    if (thread.reopened) flags.push('An earlier entry calls this settled, but a later entry reopens it.');
    if (last.rawStatus && /for awareness/i.test(last.statement)) {
      flags.push(`The text says it is for awareness, but the status is ${last.rawStatus}.`);
    }
    if (last.status === 'unconfirmed') flags.push('The writer only assumed that this was over; no entry confirms it.');
    if (NEEDS_LOCATION.has(topic) && rooms.length === 0) flags.push('The room and guest are not recorded.');

    const leaving = topic === 'checkout_request' && /\bleaving (?:at )?(\d{1,2}:\d{2})\b/i.exec(last.statement)?.[1];
    if (topic === 'checkout_request') {
      flags.push(leaving && leaving.padStart(5, '0') <= '07:00'
        ? `The guest was due to leave at ${leaving}, before the handover, and no entry records the outcome.`
        : 'No entry records the outcome.');
    }
    if (topic === 'incident') flags.push('No follow-up is recorded.');
    if (state === 'still_open' && !last.undated && last.morning < ctx.morning) flags.push('No update was recorded on this shift.');
  } else if (topic === 'parcel' && !/\b(collected|picked up|handed over)\b/i.test(last.statement)) {
    flags.push(`The status is ${last.rawStatus ?? 'resolved'}, but collection is not recorded.`);
  }

  // The time in a complaint can be later than the entry itself, which points to a wrong timestamp.
  const mentioned = topic === 'complaint' && last.at !== null && /\b(\d{1,2})\s?am\b/i.exec(last.statement);
  if (open && mentioned && localTime(last.at!, ctx.timezone) < `${mentioned[1]!.padStart(2, '0')}:00`) {
    flags.push(`The entry is stamped ${localTime(last.at!, ctx.timezone)}, before the ${mentioned[0]} it refers to.`);
  }

  if (MONEY.has(topic) && open) {
    const amounts = [...new Set(thread.entries.flatMap((e) => e.statement.match(AMOUNT) ?? []))];
    if (amounts.length === 0) flags.push('The amount is not recorded.');
    else if (!last.statement.match(AMOUNT)) flags.push(`Amount in an earlier entry: ${amounts.join(', ')}.`);
  }

  for (const later of possibleResolutions(thread, ctx.entries)) {
    evidence.add(later);
    flags.push(`A later entry in the same room may have resolved this (${night(later)}): "${later.statement.trim()}"`);
  }
  if (last.undated) flags.unshift('Undated: the log does not say which night this is from, so it may be older or from tonight.');
  for (const note of new Set(thread.entries.map((e) => e.dateNote))) if (note) flags.push(note);

  const priority = decidePriority({
    open,
    lowImpact: signals.has('low_impact') || last.status === 'unconfirmed',
    reasons,
  });
  const action = priority === 'fyi' ? null
    : reasons.includes('emergency') ? 'Check the current situation now and confirm that everyone is safe.'
    : signals.has('disputed') ? 'Investigate the dispute before confirming or reversing the charge.'
    : ACTION[topic] ?? 'Review and follow up.';

  // Earlier entries are repeated only for rooms that the latest entry does not cover.
  const told = thread.entries.filter((e) => e === last
    || (e.status !== 'resolved' && e.rooms.some((r) => thread.openRooms.has(r) && !last.rooms.includes(r))));
  const statements = told.map((e) => `${night(e).replace(/^n/, 'N')}: ${sentence(e.statement)}`);
  const where = rooms.length > 0 ? `${plural(rooms).replace(/^r/, 'R')} ${rooms.join(', ')}, ${LABEL[topic]}.` : `${LABEL[topic].replace(/^./, (c) => c.toUpperCase())}.`;

  const order = new Map(ctx.entries.map((e, i) => [e, i]));
  return {
    text: [where, action, ...statements, ...flags].filter(Boolean).join(' '),
    priority,
    state,
    refs: [...evidence].sort((a, b) => order.get(a)! - order.get(b)!).map((e) => e.sourceId),
    topic,
    rooms,
    action,
    flags,
  };
};
