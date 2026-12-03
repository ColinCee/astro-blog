// Pull requests merged a day, for the home page's Shipped chart. Counts
// only, never repo names: the token sees private repos too.
const AUTHOR = "ColinCee";
// A failed experiment, since deleted, whose PRs would swamp the real work.
const LEFT_OUT = ["ColinCee/auto-kaizen"];
const DAY = 86_400_000;

export type Month = { month: string; days: number[] };
export type Shipped = {
  at: number;
  months: Month[];
  done: Record<string, number[]>;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The eleven full months before the one `now` is in, then that month up to
 * today, oldest first, in UTC. */
export function chartMonths(now: Date, count = 12) {
  const months: { year: number; month: number; days: number; end: number }[] =
    [];
  for (let back = count - 1; back >= 0; back--) {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1),
    );
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth() + 1;
    const end = Date.UTC(year, month, 1);
    const days =
      back === 0 ? now.getUTCDate() : new Date(end - DAY).getUTCDate();
    months.push({ year, month, days, end });
  }
  return months;
}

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

async function countMonth(
  year: number,
  month: number,
  days: number,
  token: string,
  get: typeof fetch,
): Promise<Month> {
  const res = await get("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // GitHub refuses a request without one.
      "User-Agent": "colincheung.dev",
    },
    body: JSON.stringify({ query: dayQuery(year, month, days) }),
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
  return {
    month: `${year}-${pad(month)}`,
    days: Array.from({ length: days }, (_, i) => {
      const n = data[`d${i + 1}`]?.issueCount;
      if (!Number.isInteger(n)) throw new Error("GitHub left a day out");
      return n as number;
    }),
  };
}

/** The chart's months, asking GitHub only for what `done` lacks. A month is
 * kept once a day has passed since it ended, as search takes a while to see a
 * merge. Any failure throws, so the caller keeps what it had. */
export async function refresh(
  now: Date,
  done: Record<string, number[]>,
  token: string,
  get: typeof fetch = fetch,
): Promise<Shipped> {
  const months: Month[] = [];
  const kept: Record<string, number[]> = {};
  for (const m of chartMonths(now)) {
    const key = `${m.year}-${pad(m.month)}`;
    const got = done[key]
      ? { month: key, days: done[key] }
      : await countMonth(m.year, m.month, m.days, token, get);
    if (now.getTime() >= m.end + DAY) kept[key] = got.days;
    months.push(got);
  }
  return { at: Math.floor(now.getTime() / 1000), months, done: kept };
}
