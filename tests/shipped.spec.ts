import { expect, test } from "@playwright/test";
import { summarise } from "../src/components/home/shipped.ts";
import worker, { type Env } from "../worker/index.ts";
import { chartMonths, dayQuery, refresh } from "../worker/shipped.ts";
import fixture from "./shipped.fixture.json" with { type: "json" };

test("the chart is the eleven full months before this one, then this month so far", () => {
  const months = chartMonths(new Date(Date.UTC(2026, 0, 15, 9)));
  expect(months).toHaveLength(12);
  expect(months[0]).toMatchObject({ year: 2025, month: 2, days: 28 });
  expect(months[10]).toMatchObject({ year: 2025, month: 12, days: 31 });
  expect(months[11]).toMatchObject({ year: 2026, month: 1, days: 15 });
});

test("each day is its own search, with the failed project left out", () => {
  const q = dayQuery(2024, 2, 29);
  expect(q.match(/search\(/g)).toHaveLength(29);
  expect(q).toContain("merged:2024-02-29");
  expect(q).toContain("-repo:ColinCee/auto-kaizen");
});

// GitHub as a fake: every day of every month asked for has `n` merged.
const github = (n: number) => {
  const asked: string[] = [];
  const get = (async (_url: string, init: RequestInit) => {
    const { query } = JSON.parse(String(init.body));
    asked.push(query.match(/merged:(\d{4}-\d{2})/)[1]);
    const days = query.match(/search\(/g).length;
    const data = Object.fromEntries(
      Array.from({ length: days }, (_, i) => [`d${i + 1}`, { issueCount: n }]),
    );
    return Response.json({ data });
  }) as unknown as typeof fetch;
  return { get, asked };
};

test("a refresh asks only for months it has not kept, and keeps a month a day after it ends", async () => {
  const first = github(1);
  const now = new Date(Date.UTC(2026, 11, 1, 6));
  const one = await refresh(now, {}, "t", first.get);
  expect(first.asked).toHaveLength(12);
  expect(one.months.at(-1)).toEqual({ month: "2026-12", days: [1] });
  // November ended six hours ago, so it is asked for again next time.
  expect(Object.keys(one.done)).toHaveLength(10);
  expect(one.done["2026-11"]).toBeUndefined();

  const next = github(2);
  const later = new Date(Date.UTC(2026, 11, 2, 6));
  const two = await refresh(later, one.done, "t", next.get);
  expect(next.asked).toEqual(["2026-11", "2026-12"]);
  expect(two.months[0].days[0]).toBe(1);
  expect(two.months.at(-1)?.days).toEqual([2, 2]);
  expect(two.done["2026-11"]).toHaveLength(30);
});

test("GitHub's errors throw, so the last good chart stays", async () => {
  const errors = (async () =>
    Response.json({
      errors: [{ message: "Bad credentials" }],
    })) as unknown as typeof fetch;
  await expect(refresh(new Date(), {}, "t", errors)).rejects.toThrow();
  const down = (async () =>
    new Response("", { status: 502 })) as unknown as typeof fetch;
  await expect(refresh(new Date(), {}, "t", down)).rejects.toThrow();
});

const store = (kept: Record<string, string> = {}) => {
  const waits: Promise<unknown>[] = [];
  const env = {
    STATS: {
      get: async (k: string) => kept[k] ?? null,
      put: async (k: string, v: string) => {
        kept[k] = v;
      },
    },
    HOMELAB_PUBLIC_KEY: "",
    SHIPPED_GITHUB_TOKEN: "t",
  } satisfies Env;
  return {
    env,
    kept,
    ctx: { waitUntil: (p: Promise<unknown>) => waits.push(p) },
    waits,
  };
};

test("/shipped.json gives the counts and when they were counted, and nothing else", async () => {
  const { env, ctx } = store({
    shipped: JSON.stringify({
      at: 5,
      months: fixture.months,
      done: { x: [1] },
    }),
  });
  const res = await worker.fetch(
    new Request("https://x/shipped.json"),
    env,
    ctx,
  );
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ at: 5, months: fixture.months });
  const put = await worker.fetch(
    new Request("https://x/shipped.json", { method: "PUT", body: "{}" }),
    env,
    ctx,
  );
  expect(put.status).toBe(405);
});

test("an empty store after a deploy fills itself on the first visit, once", async () => {
  const { env, ctx, kept, waits } = store();
  const real = globalThis.fetch;
  globalThis.fetch = github(3).get;
  try {
    const res = await worker.fetch(
      new Request("https://x/shipped.json"),
      env,
      ctx,
    );
    expect(res.status).toBe(404);
    // A second visit before the count lands does not ask GitHub again.
    await worker.fetch(new Request("https://x/shipped.json"), env, ctx);
    expect(waits).toHaveLength(1);
    await Promise.all(waits);
  } finally {
    globalThis.fetch = real;
  }
  expect(JSON.parse(kept.shipped).months).toHaveLength(12);
  // The home server's numbers are still answered on their own path.
  const lab = await worker.fetch(
    new Request("https://x/homelab.json"),
    env,
    ctx,
  );
  expect(lab.status).toBe(404);
});

test("this month so far is compared with the same days of the month before", () => {
  const said = summarise([
    { month: "2026-11", days: [5, 5, 5, 100] },
    { month: "2026-12", days: [9, 4, 6] },
  ]);
  expect(said[1]).toEqual({
    n: 19,
    name: "Dec",
    label: "Dec so far",
    pct: "+27%",
    on: "+4 on Nov 1–3",
  });
  expect(said[0].pct).toBe("");
});

// The fixture's months, and what the section's two big numbers should say
// for each full one: how many merged, and the change on the month before,
// which a month after one with none cannot have.
const months = summarise(fixture.months);
const said = (i: number) => {
  const m = months[i];
  return { n: String(m.n), name: m.label, pct: m.pct, on: m.on };
};

test.describe("the section", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("pointing at a month shows its numbers, and leaving the bars puts the latest back", async ({
    page,
  }) => {
    const latest = months.length - 1;
    // A month with a change to show, and one after a month with none.
    const busy = months.findLastIndex(
      (m, i) => i > 0 && i < latest && m.n > 0 && months[i - 1].n > 0,
    );
    const afterNone = months.findIndex(
      (m, i) => i > 0 && m.n > 0 && months[i - 1].n === 0,
    );
    expect(busy, "a month with a change to show").toBeGreaterThan(0);
    expect(afterNone, "a month after one with none").toBeGreaterThan(0);
    expect(months[latest - 1].n, "the month before the latest").toBeGreaterThan(
      0,
    );

    await page.route("**/shipped.json", (r) =>
      r.fulfill({ json: { ...fixture, at: Math.floor(Date.now() / 1000) } }),
    );
    await page.goto("/");
    const section = page.locator(".ships");
    await section.scrollIntoViewIfNeeded();
    const col = (i: number) => section.locator(`[data-ships-i="${i}"]`);
    const change = section.locator("[data-ships-change]");
    const shows = async (i: number) => {
      const want = said(i);
      await expect(section.locator("[data-ships-n]")).toHaveText(want.n);
      await expect(section.locator("[data-ships-name]")).toHaveText(want.name);
      await expect(change).toBeVisible();
      await expect(section.locator("[data-ships-pct]")).toHaveText(want.pct);
      await expect(section.locator("[data-ships-on]")).toHaveText(want.on);
      await expect(section.locator(".ships__col.is-on")).toHaveCount(1);
      await expect(col(i)).toHaveClass(/is-on/);
    };

    // At rest, the latest month.
    await shows(latest);
    await expect(col(latest)).toHaveAttribute(
      "aria-label",
      new RegExp(
        `^${months[latest].n} merged in ${months[latest].label} \\d{4}$`,
      ),
    );

    await col(busy).hover();
    await shows(busy);
    // After a month with none there is no change to give.
    await col(afterNone).hover();
    await expect(section.locator("[data-ships-n]")).toHaveText(
      String(months[afterNone].n),
    );
    await expect(change).toBeHidden();

    await page.mouse.move(2, 2);
    await shows(latest);

    // The keyboard reads them too, and leaving the section puts the latest
    // back.
    await col(busy).focus();
    await shows(busy);
    await page.keyboard.press("Tab");
    await shows(busy + 1);
    await col(latest).focus();
    await page.keyboard.press("Tab");
    await expect(section.locator(":focus")).toHaveCount(0);
    await shows(latest);

    // A clicked month keeps the keyboard, so leaving the bars goes back to
    // it, not to the latest or the last one pointed at.
    await col(busy).click();
    await page.mouse.move(2, 2);
    await shows(busy);
    await col(busy + 1).hover();
    await page.mouse.move(2, 2);
    await shows(busy);
  });
});
