import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { barsOf, hookOf } from "../src/components/home/window/readout.ts";
import { type Card, tones } from "../src/components/home/window/tones.ts";
import { posts, projects } from "./home.ts";

// The home page's window (src/components/home/Window.astro): what its panels
// show, where their content comes from, and how the focus, the keys, the
// main panel and the project picker behave. Its opening round and what loads
// when are in motion.spec.ts; the home server's numbers are in
// homelab.spec.ts.

// What the window should be showing, read from the same files it is built
// from: a post, card or project (home.ts) added there needs no change here.
const slugs = posts.map((p) => p.slug);
const cards: Card[] = JSON.parse(
  readFileSync("src/data/anki-cards.json", "utf8"),
);
const laptop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

// The scripts are in and the opening round is over: until then the pointer
// does not move the focus.
const ready = async (page: Page) => {
  const app = page.locator(".win__app");
  await expect(app).toHaveAttribute("data-ready", "");
  await expect(app).not.toHaveClass(/is-boot/, { timeout: 8000 });
};
// The lower half's script loads after the page; it names the figure panels
// "fig" once the picker is working. A key or a click before that does nothing.
const pickerReady = async (page: Page) => {
  await ready(page);
  await toWindow(page);
  await expect(page.locator('.pn--fig[data-pn="fig"]')).toHaveCount(
    projects.length,
  );
};
// The keys and the lower half wait for the window to be on screen, which
// under the hero on load it may not be.
const toWindow = (page: Page) =>
  page
    .locator(".win")
    .evaluate((el) =>
      el.scrollIntoView({ block: "start", behavior: "instant" }),
    );
const tab = (page: Page, id: string) =>
  page.locator(`[role="tab"][data-pick="${id}"]`);
const openFig = (page: Page) => page.locator(".pn--fig.is-open");
// Opens a project by the keyboard, which keeps its figure as the main panel
// wherever the pointer goes. A mouse click would follow the project's link.
const open = async (page: Page, id: string) => {
  await tab(page, id).focus();
  await expect(openFig(page)).toHaveAttribute("data-f", id);
  await openFig(page).scrollIntoViewIfNeeded();
  return openFig(page);
};
// The panels showing the focus, by name. The readout beside the posts shares
// their name and never shows the focus, and beside the picker the five
// figures share one name and one place, so only the open one is counted.
const focused = (page: Page) =>
  page
    .locator(".win .pn.is-focus:not(.pn--pv)")
    .evaluateAll((els) =>
      els
        .filter((el) => (el as HTMLElement).offsetParent)
        .map((el) => (el as HTMLElement).dataset.pn),
    );
// Which of a set of elements are displayed, by an attribute.
const shown = (set: Locator, attr: string) =>
  set.evaluateAll(
    (els, name) =>
      els
        .filter((el) => (el as HTMLElement).offsetParent)
        .map((el) => el.getAttribute(name)),
    attr,
  );
// What the main panel beside the lists is showing: a post's readout by its
// row's index, or a figure by its project.
const main = (page: Page) =>
  page
    .locator(".win__app")
    .evaluate((app) =>
      [...app.querySelectorAll<HTMLElement>(".pn--pv, .pn--fig")]
        .filter((el) => el.offsetParent)
        .map((el) =>
          el.classList.contains("pn--pv")
            ? `post ${[...el.querySelectorAll<HTMLElement>(".pv__post")].find((p) => !p.hidden)?.dataset.pv}`
            : el.dataset.f,
        ),
    );
// A row's result as it is shown: without the words only read aloud.
const result = (row: Locator) =>
  row.locator(".wr__stat").evaluate((cell) =>
    [...cell.children]
      .filter((el) => !el.classList.contains("sr-only"))
      .map((el) => el.textContent)
      .join(""),
  );
// A post's result as its frontmatter has it, without the arrow, which the
// page draws.
const resultOf = (stat: string) => stat.replace(/\s*→\s*/, "");

// AGENTS.md: everything about a post lives in its frontmatter, and a new post
// must show up everywhere with no other file changed. So the window is held
// to the collection's own files and to the blog index, not to a list here.
test("every post in the collection is a row, in the blog index's order", async ({
  page,
}) => {
  await page.goto("/blog");
  // Retried: the dev server can reload the page once on a first visit.
  let index: (string | null)[] = [];
  await expect(async () => {
    index = await page.$$eval(".log__link", (as) =>
      as.map((a) => a.getAttribute("href")),
    );
    expect(index.length).toBe(slugs.length);
  }).toPass();

  await page.setViewportSize(laptop);
  await page.goto("/");
  const rows = page.locator(".wr [data-post]");
  await expect(rows).toHaveCount(slugs.length);
  const hrefs = await rows.evaluateAll((as) =>
    as.map((a) => a.getAttribute("href")),
  );
  expect(hrefs).toEqual(index);
  expect(hrefs).toEqual(slugs.map((s) => `/blog/${s}/`));
  // A readout for every post, in the same order.
  await expect(page.locator(".pv__post")).toHaveCount(slugs.length);

  // The same count wherever the window says it, and the way to the rest.
  await expect(page.locator(".rt__v", { hasText: "posts" })).toHaveText(
    new RegExp(`^${slugs.length}\\s*posts$`),
  );
  await expect(page.locator(".win__keys a")).toHaveAttribute("href", "/blog/");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: laptop });

  // The window is whole in the HTML: nothing waits dimmed or blank for a
  // script that is not coming, and nothing offers a control that needs one.
  test("the window is whole and at rest", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator(".wr [data-post]");
    await expect(rows).toHaveCount(slugs.length);
    for (const row of await rows.all()) await expect(row).toBeVisible();
    expect(
      await page
        .locator(".win [data-dim]")
        .evaluateAll((els) =>
          els
            .map((el) => getComputedStyle(el).opacity)
            .filter((o) => o !== "1"),
        ),
      "something is dim",
    ).toEqual([]);
    await expect(rows.first()).toHaveCSS("opacity", "1");

    // Beside the posts, the newest one's readout, as written at build.
    await expect(page.locator(".pn--pv")).toBeVisible();
    expect(await shown(page.locator(".pv__post"), "data-pv")).toEqual(["0"]);
    expect(
      (await page.locator('[data-pv="0"] .pv__stat').textContent())?.trim(),
    ).toBe(await result(rows.first()));

    // The projects are a stack under both: all five, no picker, no empty
    // canvas.
    const figs = page.locator(".pn--fig");
    await expect(figs).toHaveCount(projects.length);
    for (const fig of await figs.all()) await expect(fig).toBeVisible();
    expect(await shown(figs, "data-f")).toEqual(projects);
    const under = await page.locator(".win__app").evaluate((app) => {
      const bottom = (sel: string) =>
        app.querySelector(sel)!.getBoundingClientRect().bottom;
      return (
        app.querySelector(".pn--fig")!.getBoundingClientRect().top >=
        Math.max(bottom(".pn--writing"), bottom(".pn--pv"))
      );
    });
    expect(under, "the first project is under the posts and the readout").toBe(
      true,
    );
    await expect(page.locator(".pn--pick")).toBeHidden();
    await expect(page.locator("[data-radar]")).toBeHidden();
    await expect(page.locator(".rd__cnt")).toBeVisible();

    // Every figure is drawn: the chart's lines whole, its end dots showing.
    await expect(page.locator(".ch__plot .plot__svg")).toHaveCSS(
      "clip-path",
      "inset(-8px -8px -8px 0px)",
    );
    for (const end of await page.locator(".ch__end").all())
      await expect(end).toHaveCSS("opacity", "1");
    await expect(page.locator(".rt__k").first()).toHaveCSS("opacity", "1");

    // Nothing that needs the script is offered: no pause, no next card, no
    // keys.
    for (const ctl of await page.locator(".pn__ctl, .win__keys").all())
      await expect(ctl).toBeHidden();
  });
});

// What a reader would see at once: the page scrolling sideways, or one part
// of the window lying over another. layout.spec.ts covers the widths every
// page shares; these are the window's own steps, either side of each
// breakpoint.
test.describe("layout", () => {
  test.use({ reducedMotion: "reduce" });

  for (const width of [320, 390, 735, 768, 959, 1024, 1279, 1440, 1920])
    test(`${width}: no sideways scroll, and no panel overlaps another`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await ready(page);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        "page scrolls horizontally",
      ).toBeLessThanOrEqual(1);
      const clash = await page.locator(".win").evaluate((win) => {
        const frame = win.getBoundingClientRect();
        const app = win.querySelector(".win__app")!;
        const boxes = [...app.children]
          .filter((el) => (el as HTMLElement).offsetParent)
          .map((el) => ({
            name: (el as HTMLElement).dataset.pn ?? el.className.split(" ")[0],
            r: el.getBoundingClientRect(),
          }));
        const found: string[] = [];
        for (const [i, a] of boxes.entries()) {
          if (a.r.left < frame.left - 0.5 || a.r.right > frame.right + 0.5)
            found.push(`${a.name} leaves the window`);
          for (const b of boxes.slice(i + 1))
            if (
              a.r.left < b.r.right - 0.5 &&
              b.r.left < a.r.right - 0.5 &&
              a.r.top < b.r.bottom - 0.5 &&
              b.r.top < a.r.bottom - 0.5
            )
              found.push(`${a.name} over ${b.name}`);
        }
        const panels = [...app.querySelectorAll<HTMLElement>(".pn")].filter(
          (p) => p.offsetParent,
        ).length;
        return { found, panels };
      });
      expect(clash.found).toEqual([]);
      // From 60rem the posts, their readout and the projects' list; under
      // it the posts and the five projects stacked.
      expect(clash.panels).toBe(width >= 960 ? 3 : 1 + projects.length);
    });
});

test.describe("laptop", () => {
  test.use({ viewport: laptop });

  // The window has one accent, its focus. Two purple panels at once, or none,
  // is the regression.
  test("one panel has the focus: the one under the pointer, else writing", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    expect(await focused(page)).toEqual(["writing"]);
    // The figure shows only once the projects have had the focus.
    for (const [name, sel] of [
      ["pick", ".pn--pick"],
      ["fig", ".pn--fig.is-open"],
      ["writing", ".pn--writing"],
    ]) {
      const panel = page.locator(sel);
      await panel.scrollIntoViewIfNeeded();
      // The title's corner: every panel has one, and nothing there acts on
      // the pointer.
      await panel.hover({ position: { x: 4, y: 12 } });
      await expect.poll(() => focused(page)).toEqual([name]);
    }
    // Off the window, it goes back to rest.
    await page.locator(".win__bar").hover();
    await expect.poll(() => focused(page)).toEqual(["writing"]);

    // The keyboard takes it too, and it rests where the keyboard is, even
    // when reaching it scrolls another panel under the resting pointer.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.move(720, 450);
    await tab(page, projects[0]).focus();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    // The browser reports the pointer entering after the scroll's frame.
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    expect(await focused(page)).toEqual(["pick"]);
    // The wheel gives it back to the pointer, without the pointer moving.
    await page.mouse.wheel(0, -300);
    await expect.poll(() => focused(page)).not.toEqual(["pick"]);
    await page.locator(".pn--writing").hover();
    await expect.poll(() => focused(page)).toEqual(["writing"]);
    await page.locator(".win__bar").hover();
    await expect.poll(() => focused(page)).toEqual(["pick"]);
  });

  test("hovering a post selects it, and the readout restates it", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    await toWindow(page);
    const rows = page.locator(".wr [data-post]");
    const row = rows.nth(2);
    const post = posts[2];
    await row.hover();
    await expect(row).toHaveClass(/is-sel/);
    await expect(page.locator(".wr .is-sel")).toHaveCount(1);
    await expect.poll(() => main(page)).toEqual(["post 2"]);
    const pv = page.locator('[data-pv="2"]');
    expect(await pv.locator(".pv__stat").textContent()).toBe(await result(row));
    expect(await result(row)).toBe(resultOf(post.stat));
    // The label's arrow, if it has one, is drawn; its words are the post's.
    expect(
      (await pv.locator(".pv__label").textContent())?.replace(/\s/g, ""),
    ).toBe(post.statLabel.replace(/[\s→]/g, ""));
    await expect(pv.locator(".pv__label .stat-arrow")).toHaveCount(
      post.statLabel.split("→").length - 1,
    );
    // The old and new values to scale where they are amounts of one kind,
    // and the post's opening.
    const [before, after] = post.stat.split("→").map((s) => s.trim());
    await expect(pv.locator(".pv__bars i")).toHaveCount(
      after && barsOf(before, after) ? 2 : 0,
    );
    await expect(pv.locator(".pv__hook")).toHaveText(hookOf(post.body));

    // Enter with nothing focused opens the selected post.
    const href = await row.getAttribute("href");
    await page.keyboard.press("Enter");
    await page.waitForURL(`**${href}`);
  });

  // Beside the lists is one main panel, showing what the last list to have
  // the focus has selected, and only the focused list has the accent: never
  // the main panel, which only restates it.
  test("the main panel shows the hovered post's readout or the hovered project's figure", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    const rows = page.locator(".wr [data-post]");
    const border = (sel: string) =>
      page.locator(sel).evaluate((el) => getComputedStyle(el).borderTopColor);
    // The accent, once its transition has ended, on the one panel.
    const accented = async () => {
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      const line = await border(".pn--pv");
      const out: string[] = [];
      for (const sel of [".pn--writing", ".pn--pick"])
        if ((await border(sel)) !== line) out.push(sel);
      return out;
    };

    await rows.nth(1).hover();
    await expect.poll(() => main(page)).toEqual(["post 1"]);
    await expect(page.locator(".pn--writing")).toHaveClass(/is-focus/);
    await expect.poll(accented).toEqual([".pn--writing"]);

    await tab(page, projects[2]).hover();
    await expect.poll(() => main(page)).toEqual([projects[2]]);
    await expect(page.locator(".pn--pick")).toHaveClass(/is-focus/);
    await expect(page.locator(".pn--writing")).not.toHaveClass(/is-focus/);
    await expect.poll(accented).toEqual([".pn--pick"]);
    // The posts kept their selection.
    await expect(rows.nth(1)).toHaveClass(/is-sel/);

    await rows.nth(3).hover();
    await expect.poll(() => main(page)).toEqual(["post 3"]);
    await expect.poll(accented).toEqual([".pn--writing"]);

    // j is the posts' key: it takes the main panel back from the projects.
    await tab(page, projects[1]).hover();
    await expect.poll(() => main(page)).toEqual([projects[1]]);
    await page.keyboard.press("j");
    await expect.poll(() => main(page)).toEqual(["post 4"]);
    await expect(rows.nth(4)).toBeFocused();
    await expect.poll(accented).toEqual([".pn--writing"]);
  });

  test("j and k move through the posts, only while the window is in view", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    const rows = page.locator(".wr [data-post]");
    const state = () =>
      page.evaluate(() => ({
        sel: [...document.querySelectorAll(".wr [data-post]")].findIndex((r) =>
          r.classList.contains("is-sel"),
        ),
        at: document.activeElement?.getAttribute("href") ?? null,
      }));

    // Scrolled to the footer, the keys are the page's. Read once after a
    // wait: a retry could not tell "nothing happened" from "not yet".
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await expect(page.locator(".pn--writing")).not.toBeInViewport({
      ratio: 0.25,
    });
    await page.keyboard.press("j");
    await page.keyboard.press("j");
    await page.waitForTimeout(250);
    expect(await state()).toEqual({ sel: 0, at: null });

    // Back at the window, they move the selection and the real focus.
    await toWindow(page);
    await page.keyboard.press("j");
    const second = await rows.nth(1).getAttribute("href");
    await expect.poll(state).toEqual({ sel: 1, at: second });
    await expect.poll(() => main(page)).toEqual(["post 1"]);
    expect(await focused(page)).toEqual(["writing"]);
    await page.keyboard.press("k");
    await expect
      .poll(state)
      .toEqual({ sel: 0, at: await rows.first().getAttribute("href") });
    // Past either end it stays put.
    await page.keyboard.press("k");
    await page.waitForTimeout(150);
    expect((await state()).sel).toBe(0);

    await page.keyboard.press("j");
    await expect.poll(state).toEqual({ sel: 1, at: second });
    await page.keyboard.press("Enter");
    await page.waitForURL(`**${second}`);
  });

  // They are the window's keys, not the page's: with the keyboard on the
  // nav, the theme button, a link in the hero or the footer, j and k leave
  // the focus and the selection where they are.
  test("j and k do nothing while the keyboard is on a control outside the window", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    const rows = page.locator(".wr [data-post]");
    const sel = () =>
      rows.evaluateAll((list) =>
        list.findIndex((r) => r.classList.contains("is-sel")),
      );
    // The page's own: the dev server adds a toolbar that the site does not
    // have.
    const outside = await page
      .locator("nav, main, footer")
      .locator(":is(a[href], button):not(.win *):visible")
      .all();
    // The nav's links and its theme button at the least.
    expect(outside.length).toBeGreaterThanOrEqual(
      (await page.locator(".nav__link, .nav__theme").count()) + 1,
    );
    const moved: string[] = [];
    for (const ctl of outside) {
      await ctl.focus();
      // Twice, and no k: a j that did move the selection must not be undone.
      await page.keyboard.press("j");
      await page.keyboard.press("j");
      const still = await ctl.evaluate((el) => el === document.activeElement);
      if (!still || (await sel()) !== 0)
        moved.push(
          (await ctl.textContent())?.trim() ||
            (await ctl.getAttribute("aria-label")) ||
            "(unnamed)",
        );
    }
    expect(moved, "controls that j took the keyboard from").toEqual([]);

    // With the keyboard nowhere and the list on screen the same key does
    // act, so it was the control that held it back above. Shift+enter is
    // not enter: it opens nothing. Read once after a wait.
    await toWindow(page);
    await page.evaluate(() => {
      (document.activeElement as HTMLElement).blur();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
    await page.keyboard.press("Shift+Enter");
    await page.waitForTimeout(250);
    expect(new URL(page.url()).pathname).toBe("/");
    await page.keyboard.press("j");
    await expect.poll(sel).toBe(1);
  });

  test("the arrow keys open projects, only while the picker has the keyboard", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    const figs = page.locator(".pn--fig");
    const at = async (i: number) => {
      await expect(openFig(page)).toHaveAttribute("data-f", projects[i]);
      // One figure at a time, and everything that names it agrees.
      expect(await shown(figs, "data-f")).toEqual([projects[i]]);
      expect(
        await page
          .locator('[role="tab"][aria-selected="true"]')
          .evaluateAll((els) => els.map((el) => el.getAttribute("data-pick"))),
      ).toEqual([projects[i]]);
      await expect(tab(page, projects[i])).toBeFocused();
      await expect(openFig(page)).toHaveAttribute(
        "aria-label",
        new RegExp(`^${projects[i]}: `),
      );
    };

    // The status line's keys are hidden from a screen reader; the list says
    // the same in words of its own.
    await expect(page.getByRole("tablist")).toHaveAccessibleDescription(
      /arrow keys.+enter/i,
    );

    // With the keyboard somewhere else, an arrow key is the page's.
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(250);
    await expect(openFig(page)).toHaveAttribute("data-f", projects[0]);

    await tab(page, projects[0]).focus();
    await at(0);
    await page.keyboard.press("ArrowDown");
    await at(1);
    await page.keyboard.press("ArrowDown");
    await at(2);
    await page.keyboard.press("ArrowUp");
    await at(1);
    await page.keyboard.press("End");
    await at(projects.length - 1);
    await page.keyboard.press("ArrowDown");
    await at(projects.length - 1);
    await page.keyboard.press("Home");
    await at(0);

    // The keyboard gone again, the open project stays as it is.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(250);
    await expect(openFig(page)).toHaveAttribute("data-f", projects[0]);

    // A mouse opens a project by moving over its row.
    await tab(page, projects[2]).hover();
    await expect(openFig(page)).toHaveAttribute("data-f", projects[2]);
    expect(await shown(figs, "data-f")).toEqual([projects[2]]);
  });

  // A mouse click goes where enter goes, to the project's own link; the
  // space bar only opens it in the window, as hovering does. The links leave
  // the site, so they are answered here.
  test("a mouse click on a project follows its link, and the space bar does not", async ({
    page,
    context,
  }) => {
    await context.route(
      (url) => url.hostname !== "localhost",
      (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>elsewhere</p>" }),
    );
    await page.goto("/");
    await pickerReady(page);
    const link = (id: string) =>
      page.locator(`.pn--fig[data-f="${id}"] .pn__link`).getAttribute("href");

    await tab(page, projects[1]).focus();
    await page.keyboard.press("Space");
    await expect(openFig(page)).toHaveAttribute("data-f", projects[1]);
    await tab(page, projects[2]).focus();
    await page.keyboard.press("Space");
    await expect(openFig(page)).toHaveAttribute("data-f", projects[2]);
    // Read once, after a moment for a page to start loading.
    await page.waitForTimeout(250);
    expect(new URL(page.url()).pathname).toBe("/");

    // Ctrl and a click: a new tab, and this one stays.
    const opened = context.waitForEvent("page");
    await tab(page, projects[3]).click({ modifiers: ["Control"] });
    const other = await opened;
    await other.waitForLoadState();
    expect(other.url()).toBe(new URL((await link(projects[3]))!).href);
    await other.close();
    expect(new URL(page.url()).pathname).toBe("/");

    const href = new URL((await link(projects[1]))!).href;
    await tab(page, projects[1]).click();
    await page.waitForURL(href);
  });

  test("enter on a project follows its link", async ({ page, context }) => {
    await context.route(
      (url) => url.hostname !== "localhost",
      (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>elsewhere</p>" }),
    );
    await page.goto("/");
    await pickerReady(page);
    await tab(page, projects[0]).focus();
    await page.keyboard.press("ArrowDown");
    await expect(openFig(page)).toHaveAttribute("data-f", projects[1]);
    const href = await page
      .locator(`.pn--fig[data-f="${projects[1]}"] .pn__link`)
      .getAttribute("href");
    await page.keyboard.press("Enter");
    await page.waitForURL(new URL(href!).href);
  });

  test("enter does not open the post hidden behind a project", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    await tab(page, projects[1]).hover();
    await expect(page.locator(".win__app")).toHaveAttribute(
      "data-main",
      "pick",
    );
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.keyboard.press("Enter");
    // Read once, after a moment for a page to start loading.
    await page.waitForTimeout(250);
    expect(new URL(page.url()).pathname).toBe("/");
  });

  // The readout is hidden from screen readers, so each row still says its
  // post's result aloud.
  test("each post row says its result to a screen reader", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator(".wr__row");
    for (const [i, p] of posts.entries()) {
      if (!p.statLabel) continue;
      const label = p.statLabel.replaceAll("→", "to").trim();
      expect(await rows.nth(i).ariaSnapshot()).toContain(label);
    }
  });

  // DESIGN.md: anything drawn is true, or says that it is not. The radar
  // says "simulated"; the dissertation's curves are drawn by hand, and the
  // figure says so in words a reader can see, as does its name read aloud.
  test("the dissertation's figure says it is sketched", async ({ page }) => {
    await page.goto("/");
    await pickerReady(page);
    const fig = await open(page, "dissertation");
    await expect(fig).toHaveAttribute("aria-label", /\bsketched\b/);
    // The words shown, not every word in the panel.
    await expect(fig).toContainText(/\bsketched\b/, { useInnerText: true });
    // Stacked, the title is the project's name: the axis label says it.
    await page.setViewportSize({ width: 390, height: 844 });
    const axis = page.locator('[data-f="dissertation"] .ch__y');
    await expect(axis).toBeVisible();
    await expect(axis).toHaveText("reward, sketched");
    await expect(axis.locator(".ch__sk")).toBeVisible();
  });

  test("next card shows the deck's next card and its two tones", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    const fig = await open(page, "anki-chinese");
    const said = () =>
      fig.locator("[data-anki]").evaluate((el) => {
        const text = (sel: string) => el.querySelector(sel)?.textContent ?? "";
        const voice = (key: string) => ({
          say: text(`[data-tone="${key}"] [data-tone-say]`),
          n: text(`[data-tone="${key}"] [data-tone-n]`),
          points:
            el
              .querySelector(`[data-tone="${key}"] polyline`)
              ?.getAttribute("points") ?? "",
        });
        return {
          hanzi: text("[data-anki-hanzi]"),
          meaning: text("[data-anki-mean]"),
          mandarin: voice("mandarin"),
          cantonese: voice("cantonese"),
        };
      });
    const want = (card: Card) => {
      const t = tones(card);
      return {
        hanzi: card.hanzi,
        meaning: card.meaning,
        mandarin: {
          say: card.pinyin,
          n: String(t.mandarin.n || "–"),
          points: t.mandarin.points,
        },
        cantonese: {
          say: card.jyutping,
          n: String(t.cantonese.n || "–"),
          points: t.cantonese.points,
        },
      };
    };
    // The first card is in the page as built.
    expect(await said()).toEqual(want(cards[0]));

    const next = fig.locator("[data-anki-next]");
    await expect(next).toHaveText("next card");
    await next.click();
    await expect.poll(said).toEqual(want(cards[1]));
    // Its lines are drawn again, not left blank.
    await expect(fig.locator(".fg")).toHaveClass(/is-drawn/);

    // Round the deck and back to the first.
    for (let i = 2; i <= cards.length; i++) await next.click();
    await expect.poll(said).toEqual(want(cards[0]));
  });

  test("the radar draws when its project is opened, and pause holds it", async ({
    page,
  }) => {
    await page.goto("/");
    await pickerReady(page);
    const fig = await open(page, "flight-tracker");
    const canvas = fig.locator("canvas[data-radar]");
    await expect(canvas).toBeVisible();
    // More than one colour on it: a scope, not a blank or a flat fill.
    const colours = () => canvas.evaluate(inked);
    await expect.poll(colours).toBeGreaterThan(1);
    const size = await canvas.evaluate((c: HTMLCanvasElement) => [
      c.width,
      c.height,
    ]);
    expect(Math.min(...size)).toBeGreaterThan(100);

    // It moves.
    const frame = () =>
      canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const first = await frame();
    await expect.poll(frame).not.toBe(first);

    const pause = fig.locator("[data-pause]");
    await expect(pause).toHaveText("pause");
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await pause.click();
    await expect(pause).toHaveText("play");
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    // Held: two looks a moment apart are the same picture. Read once each.
    await page.waitForTimeout(100);
    const held = await frame();
    await page.waitForTimeout(400);
    expect(await frame()).toBe(held);

    await pause.click();
    await expect(pause).toHaveText("pause");
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await expect.poll(frame).not.toBe(held);
  });

  // Safari does not move the focus to a button that is clicked, so the
  // window moves it itself: enter then presses the button again, where it
  // would otherwise open the selected post. Chromium does move it, which
  // would hide the window's part, so here a click on these buttons is made
  // to leave the focus on nothing, as it does in Safari.
  test("a clicked pause or next card keeps the keyboard, so enter presses it again", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      addEventListener(
        "mousedown",
        (e) => {
          if (!(e.target as Element).closest?.(".pn__ctl")) return;
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        },
        true,
      ),
    );
    await page.goto("/");
    await pickerReady(page);

    const anki = await open(page, "anki-chinese");
    const next = anki.locator("[data-anki-next]");
    const hanzi = anki.locator("[data-anki-hanzi]");
    await next.click();
    await expect(hanzi).toHaveText(cards[1].hanzi);
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(hanzi).toHaveText(cards[2 % cards.length].hanzi);

    for (const id of ["flight-tracker", "home-lab"]) {
      const pause = (await open(page, id)).locator("[data-pause]");
      await pause.click();
      await expect(pause, id).toHaveText("play");
      await expect(pause, id).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(pause, id).toHaveText("pause");
    }
    expect(new URL(page.url()).pathname).toBe("/");
  });

  // One pause holds everything that moves on its own: the scope, and the
  // traffic in the home lab's tunnel. Asked of the animation itself, with
  // the pointer off the figure, since a mouse resting there holds the
  // traffic too. At two widths: the figure lies on its side beside a wide
  // picker and stands upright beside a narrow one.
  for (const width of [1440, 1100])
    test(`${width}: pause holds the tunnel's traffic, by mouse and by keyboard`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await pickerReady(page);
      const fig = await open(page, "home-lab");
      await expect(fig).toHaveClass(/is-live/);
      const traffic = () =>
        fig.locator(".lab__tun").evaluate(async (tun) => {
          const run = tun
            .getAnimations({ subtree: true })
            .find(
              (a) => (a.effect as KeyframeEffect).pseudoElement === "::before",
            );
          if (!run) return null;
          // A pause takes hold on the next frame, and until then its time
          // still moves: read it once it has.
          await run.ready;
          return { state: run.playState, at: Number(run.currentTime) };
        });
      const state = async () => (await traffic())?.state;
      const away = () => page.mouse.move(2, 2);
      // Paused, and two looks a moment apart find it at the same place.
      // Read once each.
      const held = async () => {
        await expect.poll(state).toBe("paused");
        const at = (await traffic())!.at;
        await page.waitForTimeout(300);
        expect((await traffic())!.at).toBe(at);
      };
      const pause = fig.locator("[data-pause]");
      await away();
      await expect.poll(state).toBe("running");

      await pause.click();
      await away();
      await expect(pause).toHaveText("play");
      await held();
      await pause.click();
      await away();
      await expect.poll(state).toBe("running");

      await pause.focus();
      await page.keyboard.press("Enter");
      await expect(pause).toHaveText("play");
      await held();
      await page.keyboard.press("Enter");
      await expect.poll(state).toBe("running");
    });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the radar is one still frame, with nothing to pause", async ({
      page,
    }) => {
      await page.goto("/");
      await pickerReady(page);
      const fig = await open(page, "flight-tracker");
      const canvas = fig.locator("canvas[data-radar]");
      await expect.poll(() => canvas.evaluate(inked)).toBeGreaterThan(1);
      await expect(fig.locator("[data-pause]")).toBeHidden();
      const frame = () =>
        canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
      const still = await frame();
      await page.waitForTimeout(400);
      expect(await frame()).toBe(still);
    });

    // The figure's last stop is this visit's own time to first byte, from
    // the browser's timing of the page request. With motion off it does not
    // count up, so what is read is the number itself.
    test("the first byte is this visit's", async ({ page }) => {
      await page.goto("/");
      await pickerReady(page);
      const fig = await open(page, "colincheung.dev");
      const ms = fig.locator("[data-ttfb]");
      await expect(ms).toHaveText(/^[1-9]\d*$/);
      const measured = await page.evaluate(() => {
        const nav = performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming;
        return Math.max(1, Math.round(nav.responseStart - nav.startTime));
      });
      await expect(ms).toHaveText(String(measured));
      await expect(fig.locator("[data-rt-note]")).toHaveText(
        "measured in your browser",
      );
    });
  });
});

// A tap opens a project in the window, as hovering does; only a mouse click
// leaves the page for the project's link.
test.describe("a touch screen beside the picker", () => {
  test.use({ viewport: laptop, hasTouch: true });

  test("a tap on a project opens it here, not its link", async ({
    page,
    context,
  }) => {
    await context.route(
      (url) => url.hostname !== "localhost",
      (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>elsewhere</p>" }),
    );
    await page.goto("/");
    await pickerReady(page);
    await tab(page, projects[3]).tap();
    await expect(openFig(page)).toHaveAttribute("data-f", projects[3]);
    // Read once, after a moment for a page to start loading.
    await page.waitForTimeout(250);
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

// The readout's result is set large. However long a post's result, it stays
// inside its panel, at the narrowest the panel is beside the posts and at a
// laptop's width.
test.describe("the readout", () => {
  test.use({ reducedMotion: "reduce" });

  for (const width of [1000, 1440])
    test(`${width}: every post's result fits its panel`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await ready(page);
      await toWindow(page);
      const rows = page.locator(".wr [data-post]");
      const over: string[] = [];
      for (const [i, row] of (await rows.all()).entries()) {
        await row.hover();
        await expect.poll(() => main(page)).toEqual([`post ${i}`]);
        const fit = await page.locator(".pn--pv").evaluate(async (panel, i) => {
          await document.fonts.ready;
          const stat = panel.querySelector(`[data-pv="${i}"] .pv__stat`)!;
          const inner = panel.getBoundingClientRect();
          return {
            scrolls: panel.scrollWidth - panel.clientWidth,
            past:
              stat.getBoundingClientRect().right -
              (inner.left + panel.clientWidth),
            wider: stat.scrollWidth - stat.clientWidth,
          };
        }, i);
        if (fit.scrolls > 0 || fit.past > 0.5 || fit.wider > 0)
          over.push(`${slugs[i]}: ${JSON.stringify(fit)}`);
      }
      expect(over, "results wider than their panel").toEqual([]);
    });
});

// The picker shows at 60rem and wider. On the line itself and one pixel
// under it, and across it both ways, as a window being resized crosses it.
test.describe("the picker's breakpoint", () => {
  test.use({ reducedMotion: "reduce" });

  test("at 60rem the projects are a picker, one pixel under a stack", async ({
    page,
  }) => {
    const figs = page.locator(".pn--fig");
    const picker = async () => {
      await expect(page.locator(".pn--pick")).toBeVisible();
      await expect(figs.first()).toHaveAttribute("role", "tabpanel");
      await expect(page.locator('.pn--fig[data-pn="fig"]')).toHaveCount(
        projects.length,
      );
      // One figure, as the main panel, once the projects have the focus.
      await tab(page, projects[0]).focus();
      expect(await shown(figs, "data-f")).toEqual([projects[0]]);
      await expect(page.locator(".pn--pv")).toBeHidden();
    };
    const stack = async () => {
      await expect(page.locator(".pn--pick")).toBeHidden();
      await expect(page.locator(".pn--pv")).toBeHidden();
      expect(await shown(figs, "data-f")).toEqual(projects);
      // Each is a panel in its own right, with a name of its own.
      await expect
        .poll(async () => new Set(await shown(figs, "data-pn")).size)
        .toBe(projects.length);
      await expect(page.locator('.pn--fig[role="tabpanel"]')).toHaveCount(0);
    };

    await page.setViewportSize({ width: 960, height: 900 });
    await page.goto("/");
    await pickerReady(page);
    await picker();
    await page.setViewportSize({ width: 959, height: 900 });
    await stack();
    await page.setViewportSize({ width: 960, height: 900 });
    await picker();
  });
});

test.describe("phone", () => {
  test.use({ viewport: phone });

  test("there is no picker: all five projects follow the writing panel", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    await expect(page.locator(".pn--pick")).toBeHidden();
    // Nor a readout beside the posts, nor keys to press.
    await expect(page.locator(".pn--pv")).toBeHidden();
    await expect(page.locator(".win__keys")).toBeHidden();
    const figs = page.locator(".pn--fig");
    await expect(figs).toHaveCount(projects.length);
    expect(await shown(figs, "data-f")).toEqual(projects);
    // Each under the one before, all under writing, titled by its project.
    const tops = await page
      .locator(".pn--writing, .pn--fig")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [r.top, r.bottom];
        }),
      );
    for (let i = 1; i < tops.length; i++)
      expect(
        tops[i][0],
        `panel ${i} starts under the one before`,
      ).toBeGreaterThan(tops[i - 1][1]);
    for (const [i, id] of projects.entries()) {
      await expect(figs.nth(i).locator(".pn__id")).toBeVisible();
      await expect(figs.nth(i).locator(".pn__id")).toHaveText(id);
    }
  });

  // With no readout beside them, each post says its own result: on the line
  // under its title, beside its date, whole.
  test("every post shows its result under its title", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const rows = page.locator(".wr [data-post]");
    await expect(rows).toHaveCount(posts.length);
    const wrong: string[] = [];
    for (const [i, row] of (await rows.all()).entries()) {
      await expect(row.locator(".wr__stat")).toBeVisible();
      if ((await result(row)) !== resultOf(posts[i].stat))
        wrong.push(`${posts[i].slug} says ${await result(row)}`);
      const where = await row.evaluate(async (el) => {
        await document.fonts.ready;
        const box = (sel: string) =>
          el.querySelector(sel)!.getBoundingClientRect();
        const stat = box(".wr__stat");
        return {
          under: stat.top >= box(".wr__title").bottom - 0.5,
          inside: stat.right <= el.getBoundingClientRect().right + 0.5,
          whole: el.querySelector(".wr__stat")!.scrollWidth <= stat.width + 0.5,
        };
      });
      if (!where.under || !where.inside || !where.whole)
        wrong.push(`${posts[i].slug}: ${JSON.stringify(where)}`);
    }
    expect(wrong).toEqual([]);
  });
});

// The tone a card's readings carry, checked against known cards: the mark
// over the pinyin's vowel, the digit that ends the jyutping.
test("a card's tones are read from its pinyin and jyutping", () => {
  const card = (pinyin: string, jyutping: string): Card => ({
    hanzi: "",
    meaning: "",
    pinyin,
    jyutping,
  });
  const n = (c: Card) => [tones(c).mandarin.n, tones(c).cantonese.n];
  expect(n(card("zhēng", "zing1"))).toEqual([1, 1]);
  expect(n(card("jí", "gat1"))).toEqual([2, 1]);
  expect(n(card("shǎ", "so4"))).toEqual([3, 4]);
  expect(n(card("gèng", "gang3"))).toEqual([4, 3]);
  // No mark, no digit: no tone, and no line to draw.
  expect(n(card("ma", "maa"))).toEqual([0, 0]);
  expect(tones(card("ma", "maa")).mandarin.points).toBe("");
  // A falling tone starts at the top of the box and ends at the bottom.
  expect(tones(card("gèng", "gang3")).mandarin.points).toBe("0,0 100,100");
});

// How many different colours a canvas holds, sampled across it: 0 for one
// never drawn on, 1 for a flat fill.
function inked(canvas: HTMLCanvasElement) {
  if (!canvas.width || !canvas.height) return 0;
  const g = canvas.getContext("2d")!;
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const seen = new Set<number>();
  for (let i = 0; i < data.length && seen.size < 8; i += 4 * 7)
    if (data[i + 3])
      seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
}
