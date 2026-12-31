import type { Entry, State, Topic } from '../common/types.js';
import { addDays, nightWindow } from './night-window.js';
import { clearlySameSubject, sharesSubject, subjectWords } from './subject.js';

export interface Thread {
  topic: Topic;
  entries: Entry[];
  /** Rooms still waiting. A thread without a room uses an empty string. */
  openRooms: Set<string>;
  openedMorning: string;
  closedMorning: string | null;
  wasOpen: boolean;
  reopened: boolean;
}

// These topics say too little about the subject to join two entries on room alone.
const LOOSE: ReadonlySet<Topic> = new Set<Topic>([
  'other', 'equipment', 'complaint', 'incident', 'guest_message', 'parcel', 'check_in', 'walk_in', 'keycard',
]);

// Loose topics that can still be joined when both texts clearly name the same thing.
const JOIN_BY_SUBJECT: ReadonlySet<Topic> = new Set<Topic>(['other', 'equipment', 'complaint', 'incident', 'parcel']);

// Routine entries never explain how a problem ended.
const ROUTINE: ReadonlySet<Topic> = new Set<Topic>(['check_in', 'walk_in', 'keycard', 'guest_message', 'parcel']);

// One backlog for the whole hotel: a later entry lists rooms from several earlier ones.
const HOTEL_WIDE: ReadonlySet<Topic> = new Set<Topic>(['passport_reporting']);

const REFERS_BACK = /^\s*(re:|update\b)/i;

export const latest = (thread: Thread): Entry => thread.entries[thread.entries.length - 1]!;

export const threadRooms = (thread: Thread): string[] => {
  const open = [...thread.openRooms].filter(Boolean);
  return (open.length > 0 ? open : [...new Set(thread.entries.flatMap((e) => e.rooms))]).sort();
};

const sharesRoom = (thread: Thread, entry: Entry) =>
  thread.entries.some((e) => e.rooms.some((room) => entry.rooms.includes(room)));

const otherGuest = (thread: Thread, entry: Entry): boolean => {
  const guests = new Set(thread.entries.map((e) => e.guest).filter((g) => g !== null));
  return entry.guest !== null && guests.size > 0 && !guests.has(entry.guest);
};

const continues = (thread: Thread, entry: Entry): boolean => {
  if (entry.unread || latest(thread).unread) return false;
  if (thread.openRooms.size > 0 && JOIN_BY_SUBJECT.has(thread.topic) && JOIN_BY_SUBJECT.has(entry.topic)
    && sharesRoom(thread, entry) && !otherGuest(thread, entry)
    && thread.entries.some((e) => clearlySameSubject(e.statement, entry.statement))) return true;
  if (thread.topic !== entry.topic) return false;
  const isOpen = thread.openRooms.size > 0;
  if (HOTEL_WIDE.has(entry.topic)) return isOpen;

  const refersBack = REFERS_BACK.test(entry.sourceText);
  if (LOOSE.has(entry.topic) && !refersBack) return false;
  if (!sharesRoom(thread, entry)) return false;

  const guests = new Set(thread.entries.map((e) => e.guest).filter((g) => g !== null));
  const sameGuest = entry.guest !== null && guests.has(entry.guest);
  if (otherGuest(thread, entry)) return false;
  // A closed matter only reopens on evidence that it is the same matter.
  return isOpen || sameGuest || refersBack;
};

const apply = (thread: Thread, entry: Entry): void => {
  const wasClosed = thread.openRooms.size === 0;
  const keys = entry.rooms.length > 0 ? entry.rooms : [''];
  if (entry.status === 'resolved') {
    if (entry.rooms.length === 0) thread.openRooms.clear();
    for (const key of keys) thread.openRooms.delete(key);
    if (thread.openRooms.size === 0) thread.closedMorning = entry.morning;
  } else {
    if (wasClosed && thread.entries.length > 0) thread.reopened = true;
    for (const key of keys) thread.openRooms.add(key);
    thread.wasOpen = true;
    thread.closedMorning = null;
  }
  thread.entries.push(entry);
};

export const buildThreads = (entries: Entry[], timezone: string): Thread[] => {
  // Prose has no time, so it goes at the end of its shift.
  const time = (e: Entry) => e.at ?? nightWindow(e.morning, timezone).end;
  const sorted = [...entries].sort((a, b) => time(a) - time(b) || a.sourceId.localeCompare(b.sourceId, 'en', { numeric: true }));
  const threads: Thread[] = [];
  for (const entry of sorted) {
    let thread = threads.findLast((t) => continues(t, entry));
    if (!thread) {
      thread = {
        topic: entry.topic, entries: [], openRooms: new Set(), openedMorning: entry.morning,
        closedMorning: null, wasOpen: false, reopened: false,
      };
      threads.push(thread);
    }
    apply(thread, entry);
  }
  return threads;
};

/** Returns null for matters that a previous handover has already closed. */
export const threadState = (thread: Thread, morning: string): State | null => {
  // Without a date nothing shows that the matter is from tonight, so the state only says whether it is open.
  if (latest(thread).undated) return thread.openRooms.size > 0 ? 'still_open' : 'resolved_earlier';
  if (thread.openRooms.size > 0) return thread.openedMorning === morning ? 'new_tonight' : 'still_open';
  if (thread.openedMorning === morning) return 'new_tonight';
  if (!thread.wasOpen) return null;
  if (thread.closedMorning === morning) return 'newly_resolved';
  return thread.closedMorning === addDays(morning, -1) ? 'resolved_earlier' : null;
};

// Only for a problem without an affected room: then a room it mentions is the best lead there is.
const mentionsRoom = (thread: Thread, entry: Entry) => threadRooms(thread).length === 0
  && thread.entries.some((e) => e.mentionedRooms.some((room) => entry.rooms.includes(room)));

/** Later entries that may have closed an open thread, but do not say so clearly enough to join it. */
export const possibleResolutions = (thread: Thread, entries: Entry[]): Entry[] => {
  if (thread.openRooms.size === 0 || HOTEL_WIDE.has(thread.topic)) return [];
  const from = entries.indexOf(latest(thread));
  return entries.slice(from + 1).filter((e) => e.status === 'resolved' && !ROUTINE.has(e.topic)
    && (sharesRoom(thread, e) || mentionsRoom(thread, e)) && !otherGuest(thread, e)
    && (subjectWords(e.statement).size === 0
      || thread.entries.some((t) => sharesSubject(t.statement, e.statement))
      || (JOIN_BY_SUBJECT.has(thread.topic) && JOIN_BY_SUBJECT.has(e.topic) && e.eventType !== null
        && thread.entries.some((t) => t.eventType === e.eventType))));
};
