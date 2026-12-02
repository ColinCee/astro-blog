import { expect, test } from "@playwright/test";
import { barsOf, hookOf } from "../src/components/home/window/readout.ts";
import { posts } from "./home.ts";

// The posts' readout beside the writing list draws two things the
// frontmatter does not say: a post's opening, and its old and new values to
// scale (src/components/home/window/readout.ts). Run over every post, so a
// new one that trips either shows here before it shows on the page.

test("every post's opening reads on its own", () => {
  const bad: string[] = [];
  for (const { slug, body } of posts) {
    const hook = hookOf(body);
    const say = (why: string) => bad.push(`${slug}: ${why}: ${hook}`);
    if (hook.length < 60) say("shorter than 60 characters");
    if (/\b(above|below)\b/i.test(hook)) say("points at a figure");
    if (hook.includes("[^")) say("keeps a footnote mark");
    if (hook.includes("<")) say("keeps a tag");
    // Cut after a decimal point: "92. Getting that back..."
    if (/^\d+\. /.test(hook)) say("starts mid-number");
  }
  expect(bad).toEqual([]);
});

test("a sentence is not cut at a decimal point", () => {
  const easyJet = posts.find((p) => p.slug === "i-sued-easyjet-and-won");
  expect(easyJet).toBeDefined();
  expect(hookOf(easyJet?.body)).toContain("£544.92");
});

test("an opening keeps the text a new post could trip on", () => {
  const hook = (p: string) =>
    hookOf(
      `${p}\n\nfiller that is long enough to be a hook on its own, if it comes to it.`,
    );
  expect(
    hook(
      "Rename snake_case_names and my_var_here, then 2*3*4 is still 24 in the end.",
    ),
  ).toBe(
    "Rename snake_case_names and my_var_here, then 2*3*4 is still 24 in the end.",
  );
  expect(
    hook(
      "It is *really* **fast** and _quite_ small, and `pnpm check` runs it all.",
    ),
  ).toBe("It is really fast and quite small, and pnpm check runs it all.");
  expect(
    hook(
      "Press <kbd>Ctrl</kbd> and the whole list of posts reloads, every one of them.",
    ),
  ).toBe("Press Ctrl and the whole list of posts reloads, every one of them.");
  const between =
    "This paragraph sits between two of the same figure and must survive.";
  expect(
    hookOf(`<Clip src="a" />\n\n${between}\n\n<Clip src="b">x</Clip>`),
  ).toBe(between);
});

test("the bars are the old and new values to scale, where both are amounts of one kind", () => {
  const [time, timeNew] = barsOf("428 s", "23 s") ?? [];
  expect(time).toBe(1);
  expect(timeNew).toBeCloseTo(23 / 428, 3);
  const [size, sizeNew] = barsOf("4.5 GB", "221 MB") ?? [];
  expect(size).toBe(1);
  expect(sizeNew).toBeCloseTo(221e6 / 4.5e9, 3);
  // Money is not an amount it knows, and a loss has no length.
  expect(barsOf("−£671.92", "+£154.69")).toBeUndefined();
  // A share is drawn against the whole.
  expect(barsOf("73%", "99%")).toEqual([0.73, 0.99]);
  expect(barsOf("0 s", "0 s")).toBeUndefined();
  expect(barsOf("1.2.3 s", "4 s")).toBeUndefined();

  // Every post's own result, split as the window splits it (window/data.ts).
  const out: string[] = [];
  for (const { slug, stat } of posts) {
    const [before, after] = stat.split("→").map((s) => s.trim());
    if (!after) continue;
    const bars = barsOf(before, after);
    if (!bars) continue;
    const whole = before.endsWith("%") || Math.max(...bars) === 1;
    if (bars.some((v) => !(v > 0 && v <= 1)) || !whole)
      out.push(`${slug}: ${stat} gives ${bars.join(", ")}`);
  }
  expect(out).toEqual([]);
});
