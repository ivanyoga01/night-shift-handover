import type { Topic } from './types.js';

export type RejectReason = 'invalid_fact' | 'quote_not_found' | 'number_not_in_quote' | 'room_not_in_quote' | 'date_not_verified';

/** Points at one element of the model output by position, never by content. */
export interface Rejection {
  reason: RejectReason;
  fact?: number;
  date?: number;
  section?: number;
  topic?: Topic;
  fields?: string[];
}

/** What the logs say about one request. Filled while it runs, so a failure keeps what was known by then. */
export interface Trace {
  hotelId?: string;
  morningDate?: string;
  eventsReceived?: number;
  eventsAfterCutoff?: number;
  logSections?: number;
  modelDurationMs?: number;
  /** 0 when the answer was already known. */
  modelAttempts?: number;
  factsAccepted?: number;
  factsRejected?: number;
  unreadPassages?: number;
  removed?: Rejection[];
  unreadSources?: string[];
}
