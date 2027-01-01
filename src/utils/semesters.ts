/** The semesters each current year covers; the backend rejects any other pair. */
export const SEMESTERS_BY_YEAR: Record<string, number[]> = {
  "First Year": [1, 2],
  "Second Year": [3, 4],
  "Third Year": [5, 6],
  "Final Year": [7, 8]
};

/** Semesters are named like "Sem 3"; a name without a number can't be checked here, so it is let through. */
export const isSemesterInYear = (semester: unknown, year: string) => {
  const number = /\d+/.exec(String(semester))?.[0];
  const allowed = SEMESTERS_BY_YEAR[year];
  return !number || !allowed || allowed.includes(Number(number));
};
