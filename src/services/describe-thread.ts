import type { Entry, HandoverItem, Signal, Topic } from '../common/types.js';
import {
  addDays, formatDate, formatInstant, localDate, localTime, nextWeekday, nightWindow, parseDayMonth,
} from './night-window.js';
import { composeText, type Note } from './item-text.js';
import { decidePriority, type ActReason } from './priority.js';
import { latest, possibleResolutions, threadRooms, threadState, type Thread } from './threads.js';

export interface Context {
  /** Every entry up to the requested morning. */
  entries: Entry[];
  morning: string;
  timezone: string;
}

const LABEL: Record<Topic, string> = {
  aircon: 'aircon', leak: 'leak', safe: 'safe', wifi: 'wifi', equipment: 'equipment',
  passport_reporting: 'passports', identity_check: 'identity check', deposit: 'deposit',
  no_show_charge: 'no-show charge', damage: 'damage', checkout_request: 'checkout request',
  occupancy: 'occupancy', noise: 'noise', complaint: 'complaint', incident: 'incident',
  guest_message: 'guest note', parcel: 'parcel', keycard: 'keycard', check_in: 'check-in',
  walk_in: 'walk-in', other: 'note',
};

/** Each action names its object, because a hurried reader sees only the room and the action. */
const ACTION: Partial<Record<Topic, string>> = {
  aircon: 'Follow up the aircon repair.',
  leak: 'Follow up the leak repair.',
  safe: 'Get the room safe opened and find the guest.',
  wifi: 'Follow up the wifi problem.',
  equipment: 'Follow up the equipment problem.',
  identity_check: 'Complete the name check.',
  deposit: 'Settle the uncollected deposit before checkout.',
  no_show_charge: 'Decide on the no-show charge.',
  damage: 'Review the evidence for the damage charge.',
  checkout_request: 'Follow up the checkout request; no outcome is recorded.',
  occupancy: 'Reconcile the occupancy record before billing.',
  noise: 'Follow up the noise complaint.',
  complaint: 'Follow up the complaint.',
  incident: 'Check whether the guest needs help after the incident.',
  guest_message: 'Review the guest note; no entry approves what it asks for.',
  parcel: 'Follow up the parcel.',
  keycard: 'Follow up the keycard problem.',
  check_in: 'Follow up the check-in.',
  walk_in: 'Follow up the walk-in.',
};

const DISPUTED: Partial<Record<Topic, string>> = {
  no_show_charge: 'no-show charge', damage: 'damage charge', deposit: 'deposit',
};

const VISIT: Partial<Record<Topic, string>> = {
  aircon: 'aircon repair visit', leak: 'leak repair visit', safe: 'safe repair visit', wifi: 'wifi repair visit',
};

const chooseAction = (thread: Thread, rooms: string[], signals: ReadonlySet<Signal>, visit: string | null, morning: string): string => {
  const { topic } = thread;
  if (signals.has('trapped')) return 'Free the trapped person now.';
  if (signals.has('danger')) return 'Check the danger now and make sure everyone is safe.';
  if (signals.has('ongoing_damage')) return 'Stop the ongoing damage now.';
  if (signals.has('disputed')) return `Check the disputed ${DISPUTED[topic] ?? 'charge'}.`;
  if (visit && visit <= morning) {
    const name = VISIT[topic] ?? 'scheduled visit';
    return visit === morning ? `Confirm the ${name} today.` : `Check whether the ${name} took place.`;
  }
  if (topic === 'passport_reporting') return `Scan and submit the ${rooms.length > 1 ? 'passports' : 'passport'}.`;
  if (topic === 'deposit' && thread.entries.some((e) => /\bfinance\b/i.test(e.statement))) return 'Settle the deposit with finance before checkout.';
  const type = latest(thread).eventType;
  // The type is free text from the feed, so only a plain word is repeated.
  return ACTION[topic] ?? (type && /^[a-z]{3,20}$/i.test(type) ? `Follow up the ${type.toLowerCase()} entry.` : 'Review the entry and follow up.');
};

const MONEY: ReadonlySet<Topic> = new Set<Topic>(['deposit', 'no_show_charge', 'damage']);
const LEAVES_WITH_GUEST: ReadonlySet<Topic> = new Set<Topic>(['deposit', 'occupancy']);
const NEEDS_LOCATION: ReadonlySet<Topic> = new Set<Topic>(['complaint', 'wifi', 'noise']);
const AMOUNT = /(?:\b[A-Z]{3}|\bRp\.?|[$€£¥])\s?\d(?:[\d.,]*\d)?/g;

const plural = (rooms: string[]) => (rooms.length > 1 ? 'rooms' : 'room');
/** "27–28 May": the night in as few words as possible, because it stands in most item texts. */
const shortNight = ({ morning }: Entry) => {
  const [from, to] = [formatDate(addDays(morning, -1)), formatDate(morning)];
  const [day, month] = from.split(' ');
  return month === to.split(' ')[1] ? `${day}–${to}` : `${from}–${to}`;
};
const night = (entry: Entry) => (entry.undated ? 'undated log' : `night of ${shortNight(entry)}`);

/** Words that mark the key sentence of a statement: first for what makes it urgent, then for its topic. */
const URGENT_WORDS = /\bdisput|\b(stuck|trapped|evacuat\w*|gas|fire|pouring|flood\w*|locked)\b/i;
const TOPIC_WORDS: Partial<Record<Topic, RegExp>> = {
  aircon: /air-?\s?con|compressor/i, leak: /\bleak/i, safe: /\bsafe\b/i, deposit: /\bdeposit\b/i,
  no_show_charge: /\bcharg/i, damage: /\b(damage|charg)/i, identity_check: /\b(name|passport)\b/i,
};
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

const passportNotes = (thread: Thread, ctx: Context) => {
  const notes: Note[] = [];
  const evidence: Entry[] = [];
  const rooms = threadRooms(thread);
  const firstListed = (room: string) => thread.entries.find((e) => e.rooms.includes(room))!;

  const hours = thread.entries
    .map((e) => /\bdeadline is (\d{1,3}) hours from check-?in\b/i.exec(e.statement)?.[1])
    .findLast(Boolean);
  if (hours) {
    const cutoff = nightWindow(ctx.morning, ctx.timezone).end;
    const exact: Array<[string, string]> = [];
    const latestPossible = new Map<number, string[]>();
    let overdue = 0;
    for (const room of rooms) {
      const listed = firstListed(room);
      const checkIn = ctx.entries.findLast((e) => e.topic === 'check_in' && e.at !== null && e.rooms.includes(room)
        && isBefore(e, listed) && listed.guest !== null && e.guest === listed.guest);
      const deadline = (checkIn?.at ?? listed.at ?? nightWindow(listed.morning, ctx.timezone).end) + Number(hours) * 3_600_000;
      if (deadline < cutoff) overdue += 1;
      if (checkIn) {
        evidence.push(checkIn);
        exact.push([room, formatInstant(deadline, ctx.timezone)]);
      } else latestPossible.set(deadline, [...(latestPossible.get(deadline) ?? []), room]);
    }
    const limits = [...latestPossible].map(([at, list]) => [list, formatInstant(at, ctx.timezone)] as const);
    const unknown = [...latestPossible.values()].flat();
    const all = overdue === rooms.length;

    const status = all ? (rooms.length > 1 ? `All ${rooms.length} are overdue` : 'Overdue')
      : overdue > 0 ? `${overdue} of ${rooms.length} are overdue` : 'Not yet past the deadline';
    const parts = [...exact.map(([room, at]) => `room ${room} by ${at}`), ...limits.map(([list, at]) => `${plural([...list])} ${list.join(', ')} no later than ${at}`)];
    const many = unknown.length > 1;
    const lead = all ? `Overdue: the ${hours}-hour deadline passed` : `${overdue > 0 ? `${overdue} of ${rooms.length} overdue. ` : ''}The ${hours}-hour deadline is`;
    const short = [...exact.map(([room, at]) => `${at} for ${room}`), ...limits.map(([list, at]) => `${at} at the latest for ${list.join(', ')}`)];
    notes.push({
      flag: `${status}. The ${hours}-hour deadline: ${parts.join('; ')}.`,
      brief: `${lead} ${short.join('; ')}${unknown.length > 0 ? ` (check-in ${many ? 'times' : 'time'} not recorded)` : ''}.`,
    });
    if (unknown.length > 0) {
      notes.push({ flag: `The check-in ${many ? 'times' : 'time'} for ${plural(unknown)} ${unknown.join(', ')} ${many ? 'are' : 'is'} not recorded, so this is the latest possible deadline, not an exact one.` });
    }
  } else {
    const flag = `No entry says that ${rooms.length > 1 ? 'they were' : 'it was'} submitted.`;
    notes.push({ flag, brief: flag });
  }

  const reused = rooms.flatMap((room) => {
    const listed = firstListed(room);
    const later = ctx.entries.find((e) => e.topic === 'check_in' && e.rooms.includes(room) && isBefore(listed, e));
    return later ? [{ room, later }] : [];
  });
  if (reused.length > 0) {
    evidence.push(...reused.map((x) => x.later));
    notes.push({
      flag: reused.map((x) => `A later check-in in room ${x.room} (${night(x.later)}) makes it unclear whose passport is pending there.`).join(' '),
      brief: `Unclear whose passport is pending in ${reused.map((x) => x.room).join(', ')}.`,
    });
  }
  return { notes, evidence };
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
  const visit = open && !last.undated ? scheduledDay(thread, ctx) : null;
  const notes: Note[] = [];
  const note = (flag: string, brief?: string) => notes.push(brief ? { flag, brief } : { flag });
  const noteInFull = (flag: string) => note(flag, flag);

  if (last.undated) {
    note('Undated: the log does not say which night this is from, so it may be older or from tonight.', 'Undated: the night is not known.');
  }
  if (open) {
    if ((['danger', 'trapped', 'ongoing_damage'] as const).some((s) => signals.has(s))) reasons.push('emergency');
    if (signals.has('urgent_request')) reasons.push('urgent_request');
    if (signals.has('guest_blocked')) reasons.push('guest_blocked');
    if (signals.has('disputed')) reasons.push('disputed');
    if (signals.has('billing_in_doubt')) reasons.push('billing_in_doubt');
    if (topic === 'checkout_request') reasons.push('departing_guest_request');
    if (topic === 'passport_reporting') {
      reasons.push('compliance');
      const passports = passportNotes(thread, ctx);
      notes.push(...passports.notes);
      passports.evidence.forEach((e) => evidence.add(e));
    }

    if (visit && visit <= ctx.morning) {
      reasons.push('due');
      if (visit === ctx.morning) notes.push({ flag: `The scheduled visit is due today, ${today}.`, brief: `Due today, ${today}.`, covers: /\bscheduled\b/i });
      else note(`The visit was scheduled for ${formatDate(visit)}; no entry confirms that it happened.`, `It was due ${formatDate(visit)}; no entry confirms it.`);
    }

    const planned = LEAVES_WITH_GUEST.has(topic) ? plannedCheckout(thread, ctx) : null;
    const vague = last.undated ? undefined : thread.entries.findLast((e) => e.nextDayDeparture);
    const candidates = vague ? nextDayCandidates(vague, ctx.timezone) : [];
    const departures = [...candidates, ...(planned ? [planned.date] : [])].sort();
    if (LEAVES_WITH_GUEST.has(topic) && departures[0] && departures[0] <= ctx.morning) reasons.push('due');
    if (vague) {
      const when = vague.at === null ? `in the ${night(vague)}, without a time` : `at ${formatInstant(vague.at, ctx.timezone)}`;
      const record = planned && planned.entry !== vague ? planned : null;
      const dates = candidates.map(formatDate).join(' or ');
      const stay = record ? `; recorded as ${formatDate(record.date)}` : '';
      if (candidates.length > 1) {
        note(`The departure date is unclear: the entry was written ${when}, so the next day may mean ${dates}.`, `Departure unclear: ${dates}${stay}.`);
      } else note(`The entry was written ${when}, so the next day means ${dates}.`, `Departure: ${dates}${stay}.`);
      if (record) {
        evidence.add(record.entry);
        note(`The recorded stay ends on ${formatDate(record.date)}.`);
      }
      if (topic === 'safe') note('No later entry says that the safe was opened or that the guest left.');
    } else if (planned && topic === 'deposit' && planned.date <= ctx.morning) {
      evidence.add(planned.entry);
      noteInFull(`The recorded stay ends on ${formatDate(planned.date)}.`);
    }
    if (last.undated && last.nextDayDeparture) noteInFull('The guest was leaving the next day, but the log does not say which day that is.');

    if (topic === 'occupancy') {
      const record = ctx.entries.findLast((e) => e.topic === 'check_in' && e.rooms.some((r) => last.rooms.includes(r)) && isBefore(e, last));
      if (record) {
        evidence.add(record);
        const end = planned ? `, ending ${planned.date === ctx.morning ? 'today, ' : ''}${formatDate(planned.date)}` : '';
        note(`The two records contradict each other. Check-in record: ${record.statement}`, `Contradicts the check-in record${end}.`);
      }
      if (planned?.date === ctx.morning) note(`The recorded checkout is today, ${today}.`);
    }

    if (thread.reopened) note('An earlier entry calls this settled, but a later entry reopens it.', 'Another entry calls it settled.');
    if (last.rawStatus && /for awareness/i.test(last.statement)) {
      notes.push({
        flag: `The text says it is for awareness, but the status is ${last.rawStatus}.`,
        brief: `Logged "for awareness", but the status is ${last.rawStatus}.`, covers: /\bfor awareness\b/i,
      });
    }
    if (last.status === 'unconfirmed') note('The writer only assumed that this was over; no entry confirms it.', 'The fix is not confirmed.');
    if (NEEDS_LOCATION.has(topic) && rooms.length === 0) note('The room and guest are not recorded.', 'Room and guest not recorded.');

    if (topic === 'checkout_request') {
      const leaving = /\bleaving (?:at )?(\d{1,2}:\d{2})\b/i.exec(last.statement)?.[1];
      note(leaving && leaving.padStart(5, '0') <= '07:00'
        ? `The guest was due to leave at ${leaving}, before the handover, and no entry records the outcome.`
        : 'No entry records the outcome.');
    }
    if (topic === 'incident') noteInFull('No follow-up is recorded.');
    // The time in a complaint can be later than the entry itself, which points to a wrong timestamp.
    const mentioned = topic === 'complaint' && last.at !== null && /\b(\d{1,2})\s?am\b/i.exec(last.statement);
    if (mentioned && localTime(last.at!, ctx.timezone) < `${mentioned[1]!.padStart(2, '0')}:00`) {
      noteInFull(`The entry is stamped ${localTime(last.at!, ctx.timezone)}, before the ${mentioned[0]} it refers to.`);
    }
    if (state === 'still_open' && !last.undated && last.morning < ctx.morning) note('No update was recorded on this shift.');
    if (MONEY.has(topic)) {
      const amounts = [...new Set(thread.entries.flatMap((e) => e.statement.match(AMOUNT) ?? []))];
      if (amounts.length === 0) note('The amount is not recorded.');
      else if (!last.statement.match(AMOUNT)) note(`Amount in an earlier entry: ${amounts.join(', ')}.`);
    }
  } else if (topic === 'parcel' && !/\b(collected|picked up|handed over)\b/i.test(last.statement)) {
    noteInFull(`The status is ${last.rawStatus ?? 'resolved'}, but collection is not recorded.`);
  }

  if (!last.statement.trim()) noteInFull('The entry has no description.');
  for (const later of possibleResolutions(thread, ctx.entries)) {
    evidence.add(later);
    note(`A later entry in the same room may have resolved this (${night(later)}): "${later.statement.trim()}"`, 'A later entry may have resolved this.');
  }
  for (const dateNote of new Set(thread.entries.map((e) => e.dateNote))) if (dateNote) noteInFull(dateNote);

  const priority = decidePriority({
    open,
    lowImpact: signals.has('low_impact') || last.status === 'unconfirmed',
    reasons,
  });
  const action = priority === 'fyi' ? null : chooseAction(thread, rooms, signals, visit, ctx.morning);

  // With an action, the action names the matter. Without one, the label does.
  const label = action ? '' : LABEL[topic];
  const head = [rooms.join(', '), label].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
  // The notes on open passports already hold the key fact.
  const factsInNotes = open && topic === 'passport_reporting';
  const { text, left } = composeText({
    head: head && `${head}:`,
    action,
    statement: factsInNotes || !last.statement.trim() ? null : last.statement,
    when: last.undated || last.morning === ctx.morning ? '' : `reported overnight ${shortNight(last)}`,
    keyPatterns: [URGENT_WORDS, ...(TOPIC_WORDS[topic] ? [TOPIC_WORDS[topic]] : [])],
    notes,
    covers: action?.includes('finance') ? /\bto finance\b/i : undefined,
  });
  const rest = factsInNotes ? last.statement : left.join(' ');
  if (rest) note(`Also recorded (${night(last)}): ${rest}`);

  const order = new Map(ctx.entries.map((e, i) => [e, i]));
  return {
    text,
    priority,
    state,
    refs: [...evidence].sort((a, b) => order.get(a)! - order.get(b)!).map((e) => e.sourceId),
    topic,
    rooms,
    action,
    flags: notes.map((n) => n.flag),
  };
};
