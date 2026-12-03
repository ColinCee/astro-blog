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

// One search per month, and one for the month before's first days: GitHub
// times out (502) on a query of a search per day.
export function query(now: Date) {
  const months = chartMonths(now);
  const today = months[months.length - 1].days;
  const prev = months[months.length - 2];
  const not = LEFT_OUT.map((r) => ` -repo:${r}`).join("");
  const search = (alias: string, merged: string) =>
    `${alias}: search(type: ISSUE, query: "author:${AUTHOR} is:pr is:merged${not} merged:${merged}") { issueCount }`;
  const parts = months.map((m, i) =>
    search(`m${i}`, range(m.year, m.month, m.days)),
  );
  parts.push(
    search("before", range(prev.year, prev.month, Math.min(today, prev.days))),
  );
  return { months, today, text: `query { ${parts.join(" ")} }` };
}

/** Throws on any failure, so the caller keeps what it had. */
export async function refresh(
  now: Date,
  token: string,
  get: typeof fetch = fetch,
): Promise<Shipped> {
  const q = query(now);
  const res = await get("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // GitHub refuses a request without one.
      "User-Agent": "colincheung.dev",
    },
    body: JSON.stringify({ query: q.text }),
  });
  if (!res.ok)
    throw new Error(
      `GitHub answered ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  const body = (await res.json()) as {
    data?: Record<string, { issueCount: number } | null>;
    errors?: unknown[];
  };
  const data = body.data;
  if (body.errors?.length || !data)
    throw new Error(
      `GitHub sent errors: ${JSON.stringify(body.errors ?? body).slice(0, 300)}`,
    );
  const count = (alias: string) => {
    const n = data[alias]?.issueCount;
    if (!Number.isInteger(n)) throw new Error(`GitHub left ${alias} out`);
    return n as number;
  };
  return {
    at: Math.floor(now.getTime() / 1000),
    months: q.months.map((m, i) => ({
      month: `${m.year}-${pad(m.month)}`,
      n: count(`m${i}`),
    })),
    soFar: { days: q.today, before: count("before") },
  };
}
