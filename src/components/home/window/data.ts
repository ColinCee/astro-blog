// What the home window's panels show, read at build time from the same
// collections the rest of the site reads. Nothing is listed here by hand: a
// new post or project shows in the window with no other file changed.
import { getCollection } from "astro:content";
import { isStacks, type Stack } from "../../../../worker/stacks";
import snapshot from "../../../data/homelab-stacks.snapshot.json";
import { barsOf, hookOf } from "./readout";

export interface HomePost {
  /** The post's id, which is also its file name and the end of its URL. */
  slug: string;
  href: string;
  title: string;
  /** "10 Nov"; the year is said aloud only. */
  date: string;
  year: number;
  /** The old value of a result that changed ("428 s" of "428 s → 23 s"). */
  before?: string;
  /** The result itself; empty when the post has none. */
  after: string;
  label: string;
  /** The post's opening, as plain text: its first paragraph that reads on
   * its own, without the sentences that point at a figure. */
  hook: string;
  /** The old and new values as shares of the larger, when both are amounts
   * of one kind ("428 s → 23 s" is [1, 0.05]); for the pair of bars. */
  bars?: [number, number];
}

let posts: Promise<HomePost[]> | undefined;

// Every post, newest first. Asked for by several panels, read once.
export function homePosts(): Promise<HomePost[]> {
  posts ??= getCollection("blog").then((all) =>
    all
      .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
      .map((post) => {
        const at = post.data.pubDate;
        // A result that got better ("428 s → 23 s") is split so the old
        // value can go grey; "82% vs 80%" and "−10 min" stay whole.
        const [before, after] = (post.data.stat ?? "")
          .split("→")
          .map((s) => s.trim());
        return {
          slug: post.id,
          href: `/blog/${post.id}/`,
          title: post.data.title,
          // The month from en-US: en-GB shortens September to "Sept", which
          // would be the one four-letter month in the column.
          date: `${at.getDate()} ${at.toLocaleDateString("en-US", { month: "short" })}`,
          year: at.getFullYear(),
          before: after ? before : undefined,
          after: after ?? before,
          label: post.data.statLabel ?? "",
          bars: after ? barsOf(before, after) : undefined,
          hook: hookOf(post.body),
        };
      }),
  );
  return posts;
}

export interface HomeProject {
  /** The project's name, as the picker lists it. */
  id: string;
  repo: string;
  href: string;
  desc: string;
  caption: string;
  /** A second line under a figure, where the data has one. */
  note?: string;
}

// The side projects in the picker's order, from src/data/projects.json.
export async function homeProjects(): Promise<HomeProject[]> {
  const all = (await getCollection("projects")).sort(
    (a, b) => a.data.order - b.data.order,
  );
  // "{stacks}" is the one count a line can say (Desc.astro); any other
  // brace would be printed as written.
  for (const { id, data } of all)
    if (/[{}]/.test(data.desc.replace("{stacks}", "")))
      throw new Error(
        `src/data/projects.json: "${id}" has desc "${data.desc}". The only count it can say is "{stacks}", the home lab's stacks in words.`,
      );
  return all.map(({ id, data }) => ({
    id,
    repo: data.repo,
    href: data.href,
    desc: data.desc,
    caption: data.caption,
    note: data.note,
  }));
}

// The home lab's Compose stacks, as the page shows them until the home
// server's own list lands (window/stats.ts) and without the script. Never
// fetched at build: Cloudflare's bot check answers a CI build with a 403, and
// a build that could read it would draw rows the tests do not expect.
export function homeStacks(): Promise<Stack[]> {
  if (!isStacks(snapshot.stacks))
    throw new Error(
      "src/data/homelab-stacks.snapshot.json: its stacks break the rules in worker/stacks.ts.",
    );
  return Promise.resolve(snapshot.stacks);
}

// The two numbers the home server reports for flight-tracker (the keys are
// /homelab.json's, worker/index.ts), with the words that go with each. Said
// in the picker's readout and under the stacked radar, so kept in one place.
export const flightCounts = [
  {
    stat: "tracking",
    label: "tracking now",
    where: "within 30 nm of heathrow",
  },
  {
    stat: "londonHour",
    label: "bound for london",
    where: "seen in the past hour",
  },
];
