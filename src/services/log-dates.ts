import { addDays, formatDate, weekdayOf } from './night-window.js';

const MONTHS: Array<[RegExp, number]> = [
  [/^jan/i, 1], [/^feb/i, 2], [/^mar/i, 3], [/^apr/i, 4], [/^(may|mei)$/i, 5], [/^jun/i, 6], [/^jul/i, 7],
  [/^(aug|agu)/i, 8], [/^sep/i, 9], [/^(oct|okt)/i, 10], [/^nov/i, 11], [/^(dec|des)/i, 12],
];
const NAME = '(jan(?:uary|uari)?|feb(?:ruary|ruari)?|mar(?:ch|et)?|apr(?:il)?|may|mei|june?|juni|july?|juli|aug(?:ust)?|agu(?:stus)?|sept?(?:ember)?|o[ck]t(?:ober)?|nov(?:ember)?|de[cs](?:ember)?)';

const DATE_TOKEN = new RegExp([
  '(?<iso>\\d{4}-\\d{2}-\\d{2})',
  '(?:(?<cy>\\d{4})\\s*年\\s*)?(?<cm>\\d{1,2})\\s*月\\s*(?<cd>\\d{1,2})\\s*[日号]?',
  `(?<d1>\\d{1,2})\\s*(?:-|–|/|to)\\s*(?<d2>\\d{1,2})\\s+(?<rm>${NAME})\\b\\.?(?:,?\\s+(?<ry>\\d{4}))?`,
  `(?<d>\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?<m>${NAME})\\b\\.?(?:,?\\s+(?<y>\\d{4}))?`,
  `\\b(?<m2>${NAME})\\b\\.?\\s+(?<dd>\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(?<y2>\\d{4}))?`,
  '(?<n1>\\d{1,2})[/.](?<n2>\\d{1,2})(?:[/.](?<ny>\\d{4}|\\d{2}))?',
  '(?<h1>\\d{1,2})-(?<h2>\\d{1,2})-(?<hy>\\d{4})',
].map((p) => `(?:${p})`).join('|'), 'gi');

const NIGHT = /\b(night|evening|overnight|malam)\b|晚|夜/i;
const MORNING = /\b(morning|pagi|subuh)\b|早|晨|上午/i;
const SHIFT = /\b(shift|log|notes?|catatan|tanggal|date)\b|班|日志/i;
const WEEKDAYS: Array<[RegExp, string]> = [
  [/\b(sun(day)?|minggu)\b|(周|星期)[日天]/i, 'sunday'], [/\b(mon(day)?|senin)\b|(周|星期)一/i, 'monday'],
  [/\b(tues?(day)?|selasa)\b|(周|星期)二/i, 'tuesday'], [/\b(wed(nesday)?|rabu)\b|(周|星期)三/i, 'wednesday'],
  [/\b(thu(rs?(day)?)?|kamis)\b|(周|星期)四/i, 'thursday'], [/\b(fri(day)?|jumat|jum'at)\b|(周|星期)五/i, 'friday'],
  [/\b(sat(urday)?|sabtu)\b|(周|星期)六/i, 'saturday'],
];

const monthNumber = (name: string) => MONTHS.find(([pattern]) => pattern.test(name))![1];
const distance = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

const makeDate = (year: number, month: number, day: number): string | null => {
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  // Some engines roll 30 February over to March, so check the round trip.
  return Number.isNaN(Date.parse(date)) || !new Date(date).toISOString().startsWith(date) ? null : date;
};

/** Without a year, uses the one that puts the date closest to the requested morning. */
export const resolveDate = (day: number, month: number, near: string, year?: number): string | null => {
  if (year !== undefined) return makeDate(year < 100 ? 2000 + year : year, month, day);
  const base = Number(near.slice(0, 4));
  return [base - 1, base, base + 1]
    .map((y) => makeDate(y, month, day))
    .filter((d) => d !== null)
    .sort((a, b) => distance(a, near) - distance(b, near))[0] ?? null;
};

/** Day first or month first. Null when both readings are plausible. */
const numericDate = (a: number, b: number, near: string, year?: number): string | null => {
  const readings = [resolveDate(a, b, near, year), resolveDate(b, a, near, year)].filter((d) => d !== null);
  const close = [...new Set(readings)].filter((d) => distance(d, near) <= 60);
  return readings.length === 1 ? readings[0]! : close.length === 1 ? close[0]! : null;
};

const datesIn = (text: string, near: string): { dates: string[]; unclear: boolean } => {
  const dates: Array<string | null> = [];
  for (const { groups: g } of text.matchAll(DATE_TOKEN)) {
    if (!g) continue;
    const year = (v?: string) => (v ? Number(v) : undefined);
    if (g.iso) dates.push(makeDate(...(g.iso.split('-').map(Number) as [number, number, number])));
    else if (g.cm) dates.push(resolveDate(Number(g.cd), Number(g.cm), near, year(g.cy)));
    else if (g.rm) dates.push(...[g.d1, g.d2].map((d) => resolveDate(Number(d), monthNumber(g.rm!), near, year(g.ry))));
    else if (g.m) dates.push(resolveDate(Number(g.d), monthNumber(g.m), near, year(g.y)));
    else if (g.m2) dates.push(resolveDate(Number(g.dd), monthNumber(g.m2), near, year(g.y2)));
    else if (g.n1) dates.push(numericDate(Number(g.n1), Number(g.n2), near, year(g.ny)));
    else if (g.h1) dates.push(numericDate(Number(g.h1), Number(g.h2), near, year(g.hy)));
  }
  return { dates: [...new Set(dates.filter((d) => d !== null))].sort(), unclear: dates.includes(null) };
};

export interface ShiftDate {
  /** One morning, or two when the text does not say which night it means. */
  candidates: string[];
  weekdayMismatch: boolean;
}

export const readShiftDate = (text: string, near: string): ShiftDate | null => {
  const { dates, unclear } = datesIn(text, near);
  if (unclear || dates.length === 0 || dates.length > 2) return null;
  const [first, second] = dates as [string, string?];
  if (second && addDays(first, 1) !== second) return null;

  const night = NIGHT.test(text);
  const morning = MORNING.test(text);
  const candidates = second ? [second]
    : night && !morning ? [addDays(first, 1)]
    : morning && !night ? [first]
    : [first, addDays(first, 1)];

  const named = WEEKDAYS.filter(([pattern]) => pattern.test(text)).map(([, day]) => day);
  const possible = new Set([addDays(first, -1), first, second ?? addDays(first, 1)].map(weekdayOf));
  return { candidates, weekdayMismatch: named.some((day) => !possible.has(day)) };
};

/**
 * A plain line is a heading only when little is left after its date and shift words. Otherwise a
 * sentence such as "guest stays until 30 May" would start a new night.
 */
export const isPlainDateLine = (line: string): boolean => {
  if (line.length > 90 || !line.match(DATE_TOKEN) || /^\s*[-*•]\s|[.。]\s*$/.test(line)) return false;
  let rest = line.replace(DATE_TOKEN, ' ').replace(/\([^)]*\)/g, ' ');
  for (const pattern of [NIGHT, MORNING, SHIFT, ...WEEKDAYS.map(([p]) => p)]) rest = rest.replace(new RegExp(pattern.source, 'gi'), ' ');
  rest = rest.replace(/\b(of|the|on|for|to|until|from|dan|ke|sampai|hingga)\b|[至到的]/gi, ' ').replace(/[^\p{L}\p{N}]/gu, '');
  return rest.length <= 3;
};

export const hasShiftWord = (text: string) => NIGHT.test(text) || MORNING.test(text) || SHIFT.test(text);

/** Picks the working morning for a shift date, or null when the shift is clearly later. */
export const placeShift = (candidates: string[], requested: string) => {
  const [first, last] = [candidates[0]!, candidates.at(-1)!];
  if (first > requested) return null;
  return {
    morning: last > requested ? requested : last,
    dateNote: first === last ? null
      : `The log gives one date, so it may be the night to ${formatDate(first)} or the night to ${formatDate(last)}.`,
  };
};
