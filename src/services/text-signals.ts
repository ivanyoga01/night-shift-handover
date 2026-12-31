import type { Signal } from '../common/types.js';

// Every gap between words is bounded, so that a long text cannot make a pattern slow.
const PERSON = '(?:guests?|persons?|people|child(?:ren)?|staff|someone|somebody|family|m[ae]n|wom[ae]n|boy|girl|he|she|they)';

// "Not urgent" and "no evacuation" use the same words as an emergency.
const NEGATED = /\b(?:no|not|never|without)\s+(?:an?\s+|any\s+)?(?:\w+\s+)?(?:gas|fire|smoke|evacuat\w*|urgent|immediately|injur\w*|flood\w*|leak\w*)\b|\bnobody\b[^.]{0,120}|\bno ?one\b[^.]{0,120}|\bfalse alarm\b|\b(?:fire|evacuation) (?:drill|test|door|exit|extinguisher)s?\b/gi;

const PATTERNS: Array<[RegExp, Signal]> = [
  [/\bgas (?:smell|leak|odou?r)|\bsmell\w*(?: of| like)? gas\b|\bevacuat\w*|\b(?:on|caught|a|kitchen|electrical) fire\b|\bfire (?:in|on|at)\b|\bsmoke (?:coming|filling|from)\b|\bsparks\b|carbon monoxide|electric shock|\bunconscious\b|not breathing|\bcollapsed\b|\bassault\w*|\bweapon\b/i, 'danger'],
  [new RegExp(`\\b${PERSON}\\b[^.]{0,30}\\b(?:stuck|trapped)\\b|\\b(?:stuck|trapped) with ${PERSON}\\b|\\b(?:lift|elevator)\\b[^.]{0,40}\\b(?:stuck|trapped)\\b[^.]{0,20}\\b${PERSON}\\b`, 'i'), 'trapped'],
  [/\bwater\b[^.]{0,20}\b(?:pour|flood|gush|com(?:e|es|ing) through|spray)\w*|\b(?:pour|gush|spray)\w*[^.]{0,30}\b(?:ceiling|pipe|wall)\b|\bburst pipe\b|\bpipe\b[^.]{0,10}\bburst\b|\bceiling\b[^.]{0,20}\b(?:collaps\w*|coming down|came down)|\bflood(?:ed|ing)\b/i, 'ongoing_damage'],
  [/\bfirst thing\b|\basap\b|\bas soon as possible\b|\bimmediately\b|\burgent(?:ly)?\b|\bright away\b/i, 'urgent_request'],
  [/\bdisput/i, 'disputed'],
  [/before we (?:keep|continue|go on) (?:billing|charging)/i, 'billing_in_doubt'],
  [/\b(?:passport|cash|wallet|medication|belongings)\b[^.]{0,120}\b(?:locked|stuck) in|\b(?:locked|stuck) in\b[^.]{0,120}\b(?:passport|cash|wallet|medication|belongings)\b/i, 'guest_blocked'],
];

/** English only. Prose in other languages gets its signals from the model. */
export const textSignals = (text: string): Signal[] => {
  const cleaned = text.replace(NEGATED, ' ');
  return PATTERNS.filter(([pattern]) => pattern.test(cleaned)).map(([, signal]) => signal);
};
