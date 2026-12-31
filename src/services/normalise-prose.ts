import type { ProseSection } from '../common/types.js';
import { hasShiftWord, isPlainDateLine, placeShift, readShiftDate, type ShiftDate } from './log-dates.js';

interface Block {
  heading: string;
  level: number;
  date: ShiftDate | null;
  lines: string[];
}

const BOLD_LEVEL = 7;
const PLAIN_LEVEL = 8;

const headingLevel = (line: string): number | null => {
  const hashes = /^(#{1,6})\s+\S/.exec(line)?.[1];
  if (hashes) return hashes.length;
  if (/^\s*(\*\*|__)[^*_]+\1\s*:?\s*$/.test(line)) return BOLD_LEVEL;
  return isPlainDateLine(line) ? PLAIN_LEVEL : null;
};

const isBlank = (line: string) => !line.trim() || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line);

/** Splits the log into shifts and leaves out shifts that are clearly after the requested morning. */
export const splitProse = (prose: string, morningDate: string) => {
  const blocks: Block[] = [{ heading: '', level: 0, date: null, lines: [] }];
  for (const line of prose.replace(/\r\n?/g, '\n').split('\n')) {
    const current = blocks.at(-1)!;
    const level = headingLevel(line);
    if (level === null) { current.lines.push(line); continue; }

    const date = readShiftDate(line, morningDate);
    const deeper = current.date !== null && level > current.level;
    // Under a dated night, a deeper heading needs a shift word or a bare date to start another night.
    const startsNight = date !== null && (!deeper || hasShiftWord(line) || isPlainDateLine(line.replace(/[#*_]/g, '')));
    // A bold line without a date is a subheading in practice, also under a bold night heading.
    const startsUnknown = date === null && level < BOLD_LEVEL && !deeper;
    if (startsNight || startsUnknown) blocks.push({ heading: line, level, date, lines: [] });
    else current.lines.push(line);
  }

  const warnings: string[] = [];
  const sections: ProseSection[] = [];
  const firstDated = blocks.findIndex((b) => b.date !== null);
  blocks.forEach((block, index) => {
    // Before the first night, a quoted paragraph introduces the document and is not a log entry.
    const lines = index < firstDated || firstDated < 0 ? block.lines.filter((l) => !/^\s*>/.test(l)) : block.lines;
    if (lines.every(isBlank)) return;
    const place = block.date && placeShift(block.date.candidates, morningDate);
    if (block.date && !place) return;
    if (block.date?.weekdayMismatch) warnings.push('A heading in the free-text log names a weekday that does not match its date.');
    sections.push({
      id: sections.length + 1,
      heading: block.heading,
      text: lines.join('\n'),
      morning: place?.morning ?? null,
      dateNote: place?.dateNote ?? null,
    });
  });
  return { sections, warnings };
};
