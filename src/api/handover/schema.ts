import { z } from 'zod';
import type { FieldProblem } from '../../common/http-error.js';

const MIN_YEAR = 2000;
const MAX_YEAR = 2099;
const DATE_EXAMPLE = 'such as 2026-05-30';
const TIME_EXAMPLE = 'such as 2026-05-30T01:15:00+08:00';
const OFFSET_EXAMPLE = 'such as +08:00';

// Own messages only: the default ones can repeat the submitted value.
const must = (rule: string) => ({
  error: (issue: { input?: unknown }) => `${issue.input === undefined ? 'is missing' : 'has the wrong type'}; it must be ${rule}`,
});

/** Text for which `reason` returns what is wrong, or null. */
const checked = (type: string, reason: (value: string) => string | null) => z.string(must(type))
  .superRefine((value, ctx) => {
    const message = reason(value);
    if (message) ctx.addIssue({ code: 'custom', message });
  });

const dateExists = (date: string) => {
  const parsed = new Date(`${date}T00:00:00Z`);
  // JavaScript moves 30 February to March, so the result has to be compared.
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};
const yearProblem = (value: string, example: string) => {
  const year = Number(value.slice(0, 4));
  return year < MIN_YEAR || year > MAX_YEAR ? `has a year out of range; it must be from ${MIN_YEAR} to ${MAX_YEAR}, ${example}` : null;
};

const morningDate = checked(`text with a date, ${DATE_EXAMPLE}`, (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return `has the wrong format; it must be YYYY-MM-DD, ${DATE_EXAMPLE}`;
  if (!dateExists(value)) return `is a date that does not exist; it must be a real one, ${DATE_EXAMPLE}`;
  return yearProblem(value, DATE_EXAMPLE);
});

const timestamp = checked(`text with a date, time and offset, ${TIME_EXAMPLE}`, (value) => {
  const parts = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!parts) return `has the wrong format; it must be ISO 8601, ${TIME_EXAMPLE}`;
  const [, date = '', hour, minute, second = '0', offset] = parts;
  if (!dateExists(date)) return `has a date that does not exist; it must be a real one, ${TIME_EXAMPLE}`;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return `has a time that does not exist; it must be from 00:00:00 to 23:59:59, ${TIME_EXAMPLE}`;
  if (!offset) return `has no offset; it must end with Z or an offset, ${TIME_EXAMPLE}`;
  if (offset !== 'Z' && !/^[+-]([01]\d|2[0-3]):[0-5]\d$/.test(offset)) return `has an offset that does not exist; it must be a real one, ${TIME_EXAMPLE}`;
  return yearProblem(value, TIME_EXAMPLE);
});

const timezone = checked(`text with an offset, ${OFFSET_EXAMPLE}`, (value) => {
  if (!/^[+-]\d{2}:\d{2}$/.test(value)) return `has the wrong format; it must be an offset, not a name, ${OFFSET_EXAMPLE}`;
  return /^[+-](0\d:[0-5]\d|1[0-3]:[0-5]\d|14:00)$/.test(value) ? null : `is out of range; it must be from -14:00 to +14:00, ${OFFSET_EXAMPLE}`;
});

const shortText = (max: number) => {
  const type = `text of 1 to ${max} characters`;
  return checked(type, (value) => (value === '' ? `is empty; it must be ${type}` : value.length > max ? `is too long; it must be ${type}` : null));
};
const text = z.string(must('text'));

const event = z.object({
  id: shortText(200),
  timestamp,
  type: text,
  room: z.string(must('text or null, such as "112"')).nullish(),
  guest: z.string(must('text or null')).nullish(),
  description: text,
  status: text,
}, must('an object'));

const hotelId = shortText(100);

export const handoverRequestSchema = z.object({
  hotel: z.object({ id: hotelId, name: text, timezone }, must('an object')),
  events: z.array(event, must('a list')),
  proseText: text,
  morningDate,
}, must('a JSON object, sent as application/json'));

/** One problem for each field, without the submitted value. */
export const fieldProblems = (error: z.ZodError): FieldProblem[] => {
  const problems = new Map<string, string>();
  for (const issue of error.issues) {
    const field = issue.path.join('.') || 'body';
    if (!problems.has(field)) problems.set(field, issue.message);
  }
  return [...problems].slice(0, 10).map(([field, problem]) => ({ field, problem }));
};

/** The parts of a rejected request that are valid and safe to log. */
export const safeContext = (body: unknown): { hotelId?: string; morningDate?: string } => {
  const { hotel, morningDate: date } = (body ?? {}) as { hotel?: { id?: unknown }; morningDate?: unknown };
  const id = hotelId.safeParse(hotel?.id);
  const morning = morningDate.safeParse(date);
  return { ...(id.success && { hotelId: id.data }), ...(morning.success && { morningDate: morning.data }) };
};
