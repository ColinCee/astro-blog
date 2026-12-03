// Pull requests merged a month, for the home page's Shipped chart. Counts
// only, never repo names: the token sees private repos too.
const AUTHOR = "ColinCee";
// A failed experiment, since deleted, whose PRs would swamp the real work.
const LEFT_OUT = ["ColinCee/auto-kaizen"];

export type Month = { month: string; n: number };
export type Shipped = {
  at: number;
  months: Month[];
  /** This month's days so far, and how many merged in the same days of the
   * month before. */
  soFar: { days: number; before: number };
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The eleven full months before the one `now` is in, then that month up to
 * today, oldest first, in UTC. */
export function chartMonths(now: Date, count = 12) {
  const months: { year: number; month: number; days: number }[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1),
    );
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth() + 1;
    const days =
      back === 0
        ? now.getUTCDate()
        : new Date(Date.UTC(year, month, 0)).getUTCDate();
    months.push({ year, month, days });
  }
  return months;
}

const range = (year: number, month: number, days: number) =>
  `${year}-${pad(month)}-01..${year}-${pad(month)}-${pad(days)}`;

/** The month ranges to count: each month (this one up to today), then the
 * month before's first days, to compare this month so far with. */
export function ranges(now: Date) {
  const months = chartMonths(now);
  const today = months[months.length - 1].days;
  const prev = months[months.length - 2];
  return {
    months,
    today,
    merged: [
      ...months.map((m) => range(m.year, m.month, m.days)),
      range(prev.year, prev.month, Math.min(today, prev.days)),
    ],
  };
}

const searchQuery = (merged: string) => {
  const not = LEFT_OUT.map((r) => ` -repo:${r}`).join("");
  return `query { a: search(type: ISSUE, query: "author:${AUTHOR} is:pr is:merged${not} merged:${merged}") { issueCount } }`;
};

// One search per request, all at once: with this token a search takes about
// 2 s, and GitHub times out (502) a query holding several.
async function count(merged: string, token: string, get: typeof fetch) {
  const res = await get("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // GitHub refuses a request without one.
      "User-Agent": "colincheung.dev",
    },
    body: JSON.stringify({ query: searchQuery(merged) }),
  });
  if (!res.ok)
    throw new Error(
      `GitHub answered ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  const body = (await res.json()) as {
    data?: { a?: { issueCount: number } | null };
    errors?: unknown[];
  };
  const n = body.data?.a?.issueCount;
  if (body.errors?.length || !Number.isInteger(n))
    throw new Error(
      `GitHub sent errors: ${JSON.stringify(body.errors ?? body).slice(0, 300)}`,
    );
  return n as number;
}

/** Throws on any failure, so the caller keeps what it had. */
export async function refresh(
  now: Date,
  token: string,
  get: typeof fetch = fetch,
): Promise<Shipped> {
  const r = ranges(now);
  const counts = await Promise.all(r.merged.map((m) => count(m, token, get)));
  return {
    at: Math.floor(now.getTime() / 1000),
    months: r.months.map((m, i) => ({
      month: `${m.year}-${pad(m.month)}`,
      n: counts[i],
    })),
    soFar: { days: r.today, before: counts[r.months.length] },
  };
}
