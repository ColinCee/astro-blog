import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { dayQuery, lastFullMonths } from "../shipped/months.ts";

test("the snapshot covers the twelve full months before this one", () => {
  const months = lastFullMonths(new Date(Date.UTC(2026, 0, 15)));
  expect(months).toHaveLength(12);
  expect(months[0]).toEqual({ year: 2025, month: 1, days: 31 });
  expect(months[1]).toEqual({ year: 2025, month: 2, days: 28 });
  expect(months[11]).toEqual({ year: 2025, month: 12, days: 31 });
});

test("each day is its own search, with the failed project left out", () => {
  const q = dayQuery(2024, 2, 29);
  expect(q.match(/search\(/g)).toHaveLength(29);
  expect(q).toContain("merged:2024-02-29");
  expect(q).toContain("-repo:ColinCee/auto-kaizen");
});

// The months as the snapshot has them, and what the section's two big
// numbers should say for each: how many merged, and the change on the month
// before, which a month after one with none cannot have.
const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const months = (
  JSON.parse(readFileSync("src/components/home/shipped.json", "utf8")) as {
    month: string;
    days: number[];
  }[]
).map((m) => ({
  name: names[Number(m.month.split("-")[1]) - 1],
  n: m.days.reduce((a, b) => a + b, 0),
}));
const said = (i: number) => {
  const m = months[i];
  const prev = months[i - 1];
  const d = m.n - prev.n;
  const sign = d >= 0 ? "+" : "−";
  return {
    n: String(m.n),
    name: m.name,
    pct: `${sign}${Math.round((Math.abs(d) / prev.n) * 100)}%`,
    on: `${sign}${Math.abs(d)} on ${prev.name}`,
  };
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
        `^${months[latest].n} merged in ${months[latest].name} \\d{4}$`,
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
