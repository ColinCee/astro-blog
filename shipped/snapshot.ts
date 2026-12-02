// Counts only, never repo names: private repos are included through the
// machine's own `gh` login, so no token is stored. A scheduled task on
// Colin's PC runs it on the 1st of each month and ships the JSON by pull
// request:
//   node shipped/snapshot.ts
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dayQuery, lastFullMonths, pad } from "./months.ts";

const OUT = new URL(
  "../src/components/home/window/shipped.json",
  import.meta.url,
);

function countMonth(year: number, month: number, days: number) {
  const out = execFileSync(
    "gh",
    ["api", "graphql", "-f", `query=${dayQuery(year, month, days)}`],
    { encoding: "utf8" },
  );
  const data: Record<string, { issueCount: number }> = JSON.parse(out).data;
  return {
    month: `${year}-${pad(month)}`,
    days: Array.from({ length: days }, (_, i) => data[`d${i + 1}`].issueCount),
  };
}

const months = lastFullMonths(new Date()).map((m) =>
  countMonth(m.year, m.month, m.days),
);
writeFileSync(OUT, `${JSON.stringify(months)}\n`);
for (const m of months) {
  console.log(
    m.month,
    m.days.reduce((a, b) => a + b, 0),
  );
}
