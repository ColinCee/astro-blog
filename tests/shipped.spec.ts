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

test("hovering a month shows its days; leaving goes back to the kept one", async ({
  page,
}) => {
  await page.goto("/");
  const note = page.locator("[data-days-note]");
  const kept = await note.textContent();
  const first = page.locator("[data-ships] button.bc__col:enabled").first();
  const own = async (name: string) => (await first.getAttribute(name)) ?? "";

  const skills = page.locator("[data-sk-note]");
  const skillsAtRest = await skills.textContent();
  await first.hover();
  await expect(note).toHaveText(await own("data-total"));
  await expect(skills).toHaveText(skillsAtRest ?? "");
  await expect(
    page.locator(".bc__bars[data-days]:not([hidden])"),
  ).toHaveAttribute("data-days", await own("data-i"));

  await page.mouse.move(0, 0);
  await expect(note).toHaveText(kept ?? "");

  await first.click();
  await page.mouse.move(0, 0);
  await expect(note).toHaveText(await own("data-total"));
  await expect(first).toHaveAttribute("aria-pressed", "true");
});
