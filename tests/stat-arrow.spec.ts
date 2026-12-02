import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { posts } from "./home.ts";
import { devOnly } from "./warm-up.ts";

// Why the arrow is drawn: DESIGN.md, "Stat arrow".
const MAX_OFF_EM = 0.04;
const arrowPosts = readdirSync("src/content/blog")
  .filter((f) =>
    /^stat: .*→/m.test(readFileSync(`src/content/blog/${f}`, "utf8")),
  )
  .map((f) => `/blog/${f.replace(/\.mdx?$/, "")}/`);

const views = [
  { name: "phone", width: 390, height: 844 },
  { name: "laptop", width: 1440, height: 900 },
];

for (const vp of views)
  for (const path of ["/", "/blog/", "/design/", ...arrowPosts]) {
    test(`${vp.name} ${path}: stat arrows sit on the middle of the digits`, {
      tag: devOnly.includes(path) ? "@dev" : [],
    }, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto(path);
      // Beside the home window's posts the result is in the readout, which
      // shows the newest post until another is pointed at: one whose result
      // and label both have an arrow.
      const readout = page.locator(".pn--pv");
      if (path === "/" && (await readout.isVisible())) {
        await expect(page.locator(".win__app")).toHaveAttribute(
          "data-ready",
          "",
        );
        const both = posts.findIndex(
          (p) => p.stat.includes("→") && p.statLabel.includes("→"),
        );
        const i =
          both >= 0 ? both : posts.findIndex((p) => p.stat.includes("→"));
        expect(i, "a post with an arrow in its result").toBeGreaterThanOrEqual(
          0,
        );
        await page.locator(".wr [data-post]").nth(i).hover();
        await expect(readout.locator(`[data-pv="${i}"]`)).toBeVisible();
      }
      const arrows = page.locator(".stat-arrow");
      await expect(arrows.first()).toBeAttached();
      // Retried: the dev server can reload the page once on a first visit.
      let offs: number[] = [];
      await expect(async () => {
        offs = await arrows.evaluateAll(async (svgs) => {
          await document.fonts.ready;
          // Only arrows on the screen: one not displayed at this width, or in
          // a post's readout until it is selected, has no line to sit on.
          return Promise.all(
            svgs
              .filter((svg) => svg.getClientRects().length)
              .map(async (svg) => {
                const cs = getComputedStyle(svg.parentElement as HTMLElement);
                const size = parseFloat(cs.fontSize);
                const font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
                const ctx = document.createElement("canvas").getContext("2d");
                if (!ctx) throw new Error("no canvas");
                ctx.font = font;
                const ink = ctx.measureText("0123456789");
                const digitsMid =
                  (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) /
                  2;
                // A zero-size inline-block's bottom edge is the line's baseline.
                const probe = document.createElement("span");
                probe.style.cssText = "display:inline-block;width:0;height:0";
                svg.after(probe);
                const baseline = probe.getBoundingClientRect().bottom;
                probe.remove();
                const box = svg.getBoundingClientRect();
                const arrowMid = baseline - (box.top + box.bottom) / 2;
                return Math.abs(arrowMid - digitsMid) / size;
              }),
          );
        });
      }).toPass();
      expect(offs.length, "arrows on the screen").toBeGreaterThan(0);
      for (const off of offs)
        expect(off, "arrow off the digits' middle, in em").toBeLessThan(
          MAX_OFF_EM,
        );
      const stats = await page
        .locator(".figs dd, .log__was, .wr__was, .pv__stat, .pv__label")
        .allTextContents();
      expect(
        stats.filter((s) => s.includes("→")),
        "a typed → in a stat",
      ).toEqual([]);
    });
  }
