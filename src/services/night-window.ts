const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SHIFT_END_HOUR = 7;

export const offsetMs = (timezone: string): number => {
  const [, sign, hours, minutes] = /^([+-])(\d{2}):(\d{2})$/.exec(timezone)!;
  return (sign === '-' ? -1 : 1) * (Number(hours) * HOUR + Number(minutes) * 60_000);
};

/**
 * Covers a full day, not only 23:00 to 07:00. A daytime entry was not known at the previous
 * handover, so leaving it out would lose it.
 */
export const nightWindow = (morning: string, timezone: string) => {
  const end = Date.parse(`${morning}T00:00:00Z`) + SHIFT_END_HOUR * HOUR - offsetMs(timezone);
  return { start: end - DAY, end };
};

export const localDate = (at: number, timezone: string): string =>
  new Date(at + offsetMs(timezone)).toISOString().slice(0, 10);

export const localTime = (at: number, timezone: string): string =>
  new Date(at + offsetMs(timezone)).toISOString().slice(11, 16);

/** 07:00 itself still belongs to the shift that ends then. */
export const shiftMorning = (at: number, timezone: string): string =>
  localDate(at - SHIFT_END_HOUR * HOUR - 1 + DAY, timezone);

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const formatDate = (date: string): string =>
  `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

export const formatInstant = (at: number, timezone: string): string =>
  `${formatDate(localDate(at, timezone))} ${localTime(at, timezone)}`;

export const weekdayOf = (date: string): string => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!;

export const nextWeekday = (from: string, weekday: string): string => {
  let date = from;
  while (weekdayOf(date) !== weekday.toLowerCase()) date = addDays(date, 1);
  return date;
};

/** Reads "30 May" using the year that puts it closest to a known date. */
export const parseDayMonth = (text: string, near: string): string | null => {
  const match = /\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\b/.exec(text);
  const month = match ? MONTHS.findIndex((m) => m.toLowerCase() === match[2]!.toLowerCase()) : -1;
  if (!match || month < 0) return null;
  const year = Number(near.slice(0, 4));
  const pad = (value: number) => String(value).padStart(2, '0');
  const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(near));
  const candidates = [year - 1, year, year + 1]
    .map((y) => `${y}-${pad(month + 1)}-${pad(Number(match[1]))}`)
    // Date.parse accepts 30 February on some engines and rolls it over, so check the round trip.
    .filter((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d));
  return candidates.sort((a, b) => distance(a) - distance(b))[0] ?? null;
};
