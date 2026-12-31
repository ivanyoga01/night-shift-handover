// Words that describe what happened, not what it happened to.
const GENERIC = new Set(`the and for with was were has have had not from that this but are its room guest night morning
tonight today tomorrow now new old again still since after before been being all already ask asked say said report reported
complaint complained complain about broken broke break repaired repair repairing fixed fix replaced replace changed change
working work worked done resolved resolve sorted solved issue problem matter tested test cleaned clean dirty missing extra
more need needed want wanted request requested please update maintenance engineer technician plumber electrician
housekeeping staff vendor brought delivered given provided gave sent called came checked check okay fine properly correctly
functioning normal back out off under over near their his her they she him them who which there here very too also just
yes will would could should cannot faulty damaged loose stuck jammed completely fully`.split(/\s+/));

/** Object words of an English sentence, for example "Shower tap in 401 repaired" gives shower and tap. */
export const subjectWords = (text: string): Set<string> => new Set(
  (text.toLowerCase().match(/[a-z]{2,}/g) ?? [])
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .filter((w) => (w.length > 2 || w === 'tv' || w === 'ac') && !GENERIC.has(w) && !GENERIC.has(`${w}s`)),
);

const within = (a: Set<string>, b: Set<string>) => a.size > 0 && [...a].every((w) => b.has(w));

/**
 * Clear only when one text names everything the other names. When the problem text lists several
 * things and the later text covers only some of them, the rest may still be broken.
 */
export const clearlySameSubject = (problem: string, later: string): boolean => {
  const a = subjectWords(problem);
  const b = subjectWords(later);
  if (within(a, b)) return true;
  return within(b, a) && !/\band\b|&|,|\balso\b|\bplus\b/i.test(problem);
};

export const sharesSubject = (a: string, b: string): boolean => {
  const words = subjectWords(b);
  return [...subjectWords(a)].some((w) => words.has(w));
};
