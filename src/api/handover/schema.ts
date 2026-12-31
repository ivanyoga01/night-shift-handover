import { z } from 'zod';
import type { FieldProblem } from '../../common/http-error.js';

// Own messages only: the default ones can repeat the submitted value.
const must = (rule: string) => ({
  error: (issue: { input?: unknown }) => (issue.input === undefined ? `is missing; it must be ${rule}` : `must be ${rule}`),
});
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const inRange = (value: string) => Number(value.slice(0, 4)) >= MIN_YEAR && Number(value.slice(0, 4)) < MAX_YEAR;

const text = z.string(must('text'));
const optionalText = z.string(must('text or null')).nullish();
const DATE = `a real date as YYYY-MM-DD, from ${MIN_YEAR} to ${MAX_YEAR - 1}`;
const TIMESTAMP = `a real ISO 8601 time with an offset, such as 2026-05-30T01:15:00+08:00, from ${MIN_YEAR} to ${MAX_YEAR - 1}`;

const event = z.object({
  id: text.min(1, must('text of 1 to 200 characters')).max(200, must('text of 1 to 200 characters')),
  timestamp: z.iso.datetime({ offset: true, ...must(TIMESTAMP) }).refine(inRange, must(TIMESTAMP)),
  type: text,
  room: optionalText,
  guest: optionalText,
  description: text,
  status: text,
}, must('an object'));

const hotelId = text.min(1, must('text of 1 to 100 characters')).max(100, must('text of 1 to 100 characters'));
const morningDate = z.iso.date(must(DATE)).refine(inRange, must(DATE));

export const handoverRequestSchema = z.object({
  hotel: z.object({
    id: hotelId,
    name: text,
    timezone: z.string(must('an offset such as +08:00')).regex(/^[+-](0\d|1[0-4]):[0-5]\d$/, must('an offset such as +08:00')),
  }, must('an object')),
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
