export type Priority = 'act' | 'pending' | 'fyi';
export type State = 'still_open' | 'newly_resolved' | 'new_tonight' | 'resolved_earlier';

export const TOPICS = [
  'aircon', 'leak', 'safe', 'wifi', 'equipment', 'passport_reporting', 'identity_check', 'deposit',
  'no_show_charge', 'damage', 'checkout_request', 'occupancy', 'noise', 'complaint', 'incident',
  'guest_message', 'parcel', 'keycard', 'check_in', 'walk_in', 'other',
] as const;
export type Topic = (typeof TOPICS)[number];

export const SIGNALS = [
  'danger', 'trapped', 'ongoing_damage', 'urgent_request', 'guest_blocked', 'disputed', 'billing_in_doubt', 'low_impact',
] as const;
export type Signal = (typeof SIGNALS)[number];

/** `unconfirmed` means the writer only assumed that the matter was over. */
export type EntryStatus = 'open' | 'resolved' | 'unconfirmed';

export interface HotelEvent {
  id: string;
  timestamp: string;
  type: string;
  room?: string | null;
  guest?: string | null;
  description: string;
  status: string;
}

export interface HandoverRequest {
  hotel: { id: string; name: string; timezone: string };
  events: HotelEvent[];
  proseText: string;
  morningDate: string;
}

export interface ProseSection {
  id: number;
  heading: string;
  text: string;
  /** Null when no date could be read. */
  morning: string | null;
  /** Set when the date can mean two nights. */
  dateNote: string | null;
}

/** What the model may say about one passage. It never decides priority or state. */
export interface ProseFact {
  section: number;
  quote: string;
  summary: string;
  topic: Topic;
  /** Rooms with the matter itself. Only these open, join or close a thread. */
  affectedRooms: string[];
  /** Rooms the passage names for another reason, such as where the guest moved. */
  mentionedRooms: string[];
  status: EntryStatus;
  /** The passage says the guest leaves "tomorrow" or similar, without a calendar date. */
  nextDayDeparture: boolean;
  signals: Signal[];
}

export interface ModelClient {
  /** The output is untrusted until it has passed the grounding check. */
  extract(sections: ProseSection[], onAttempt?: () => void): Promise<unknown>;
}

/** One event or one prose passage in the same shape. */
export interface Entry {
  sourceId: string;
  sourceText: string;
  statement: string;
  /** Prose has no time of its own, only a shift. */
  at: number | null;
  morning: string;
  /** The log gives no date. `morning` is then only a placeholder. */
  undated: boolean;
  dateNote: string | null;
  /** The passage could not be summarised, so only its source is shown. */
  unread: boolean;
  eventType: string | null;
  topic: Topic;
  rooms: string[];
  /** Never opens, joins or closes a thread. Only used to point to a possible fix. */
  mentionedRooms: string[];
  guest: string | null;
  status: EntryStatus;
  rawStatus: string | null;
  nextDayDeparture: boolean;
  signals: Signal[];
}

export interface HandoverItem {
  text: string;
  priority: Priority;
  state: State;
  refs: string[];
  topic: Topic;
  rooms: string[];
  action: string | null;
  flags: string[];
}

export interface Handover {
  morningDate: string;
  items: HandoverItem[];
  sources: Record<string, { text: string }>;
  warnings: string[];
}
