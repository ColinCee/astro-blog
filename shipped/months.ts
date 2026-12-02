const AUTHOR = "ColinCee";
// A failed experiment, since deleted, whose PRs would swamp the real work.
const LEFT_OUT = ["ColinCee/auto-kaizen"];

/** The full months before the one `now` is in, oldest first, in UTC. */
export function lastFullMonths(now: Date, count = 12) {
  const months: { year: number; month: number; days: number }[] = [];
  for (let back = count; back >= 1; back--) {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1),
    );
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth() + 1;
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    months.push({ year, month, days });
  }
  return months;
}

export const pad = (n: number) => String(n).padStart(2, "0");

// One search per day: issueCount is exact, where a listing stops at 1,000.
export function dayQuery(year: number, month: number, days: number) {
  const not = LEFT_OUT.map((r) => ` -repo:${r}`).join("");
  const parts = Array.from({ length: days }, (_, i) => {
    const day = `${year}-${pad(month)}-${pad(i + 1)}`;
    const q = `author:${AUTHOR} is:pr is:merged${not} merged:${day}`;
    return `d${i + 1}: search(type: ISSUE, query: "${q}") { issueCount }`;
  });
  return `query { ${parts.join(" ")} }`;
}
