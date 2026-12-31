/** A handover is read in about a minute, so an item has room for one fact and what makes it uncertain. */
export const MAX_ITEM_TEXT = 250;

export interface Note {
  /** The full sentence, always in the flags. */
  flag: string;
  /** Set when the item is misleading without it: a deadline, a contradiction or an unclear date. */
  brief?: string;
  /** Sentences that only say what the brief already says. They move to the flags. */
  covers?: RegExp;
}

const AMOUNT = /(?:\b[A-Z]{3}|\bRp\.?|[$€£¥])\s?\d/;
const OPEN_POINT = /\b(not|never|no|declined|must|needs?|to confirm|flag to|waives?)\b/i;
// These sentences only make sense after the one before them.
const DEPENDENT = /\buntil then\b|^(this|these|those|it|however|also)\b/i;

export const splitSentences = (text: string): string[] =>
  text.trim().split(/(?<=[.!?\]])(?<!\b(?:Mr|Mrs|Ms|Dr|No|St)\.)\s+(?=[\p{Lu}"'[])/u).filter(Boolean)
    .map((s) => (/[.!?\]]$/.test(s) ? s : `${s}.`));

const withSuffix = (text: string, suffix: string) =>
  (suffix ? `${text.replace(/[.!?]$/, '')} (${suffix}).` : text);

interface TextParts {
  head: string;
  action: string | null;
  statement: string | null;
  /** Says which night an older fact is from, because its words may say "tonight". */
  when: string;
  keyPatterns: RegExp[];
  notes: Note[];
  /** Sentences that only repeat the action. They move to the flags. */
  covers?: RegExp | undefined;
}

/** Returns the text and the sentences that did not fit. Whole sentences only. */
export const composeText = ({ head, action, statement, when, keyPatterns, notes, covers }: TextParts) => {
  const briefs = notes.flatMap((n) => (n.brief ? [n.brief] : []));
  const fixed = [head, action, ...briefs].filter(Boolean).join(' ');
  if (statement === null) return { text: fixed, left: [] };

  const sentences = splitSentences(statement);
  const score = (s: string, index: number) =>
    keyPatterns.reduce((sum, p, rank) => sum + (p.test(s) ? (rank === 0 ? 4 : 2) : 0), 0)
    + (AMOUNT.test(s) ? 1 : 0) + (OPEN_POINT.test(s) ? 1 : 0) + (index === 0 ? 1 : 0) - (DEPENDENT.test(s) ? 3 : 0);
  const ranked = sentences.map((s, index) => ({ s, index, score: score(s, index) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const fits = (chosen: typeof ranked) =>
    fixed.length + 1 + withSuffix(chosen.map((x) => x.s).join(' '), when).length <= MAX_ITEM_TEXT;
  const key = ranked.find((x) => fits([x]));
  if (!key) return { text: [head, action, 'Details are in the source.', ...briefs].filter(Boolean).join(' '), left: sentences };

  let chosen = [key];
  const covered = (s: string) => notes.some((n) => n.covers?.test(s)) || (covers?.test(s) ?? false);
  const second = ranked.find((x) => x !== key && x.score >= 0 && !covered(x.s)
    && (OPEN_POINT.test(x.s) || key.s.length + x.s.length <= 90) && fits([key, x]));
  if (second) chosen = [key, second].sort((a, b) => a.index - b.index);
  const fact = withSuffix(chosen.map((x) => x.s).join(' '), when);
  return {
    text: [head, action, fact, ...briefs].filter(Boolean).join(' '),
    left: sentences.filter((_s, index) => !chosen.some((x) => x.index === index)),
  };
};
