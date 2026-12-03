type Month = { month: string; n: number };
type SoFar = { days: number; before: number };
export type Said = {
  n: number;
  name: string;
  label: string;
  pct: string;
  on: string;
};

const NAMES = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

const isMonths = (v: unknown): v is Month[] =>
  Array.isArray(v) &&
  v.length > 1 &&
  v.every(
    (m) =>
      typeof m?.month === "string" &&
      /^\d{4}-\d{2}$/.test(m.month) &&
      count(m.n),
  );
const isSoFar = (v: unknown): v is SoFar =>
  count((v as SoFar)?.days) && count((v as SoFar)?.before);

/** What the two big numbers say for each month. The last is this month so
 * far, compared with the same days of the month before. */
export function summarise(months: Month[], soFar: SoFar): Said[] {
  return months.map((m, i) => {
    const name = NAMES[Number(m.month.slice(5)) - 1];
    const latest = i === months.length - 1;
    const prev = months[i - 1];
    const prevName = prev ? NAMES[Number(prev.month.slice(5)) - 1] : "";
    const against = prev ? (latest ? soFar.before : prev.n) : 0;
    const d = m.n - against;
    const sign = d >= 0 ? "+" : "−";
    const span = latest ? ` 1–${soFar.days}` : "";
    return {
      n: m.n,
      name,
      label: latest ? `${name} so far` : name,
      // No change against a month with none to compare.
      pct: against
        ? `${sign}${Math.round((Math.abs(d) / against) * 100)}%`
        : "",
      on: against ? `${sign}${Math.abs(d)} on ${prevName}${span}` : "",
    };
  });
}

export const ticks = (top: number) => {
  const raw = Math.max(top, 1) / 3;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step =
    ([1, 2, 2.5, 4, 5, 10].find((f) => f * unit >= raw) ?? 10) * unit;
  return Array.from({ length: Math.floor(top / step) + 2 }, (_, k) => k * step);
};

const STALE_MIN = 180;

export function draw(body: HTMLElement, data: unknown, now: Date) {
  const got = data as { at?: unknown; months?: unknown; soFar?: unknown };
  if (
    typeof got?.at !== "number" ||
    !isMonths(got.months) ||
    !isSoFar(got.soFar)
  )
    return;
  const months = got.months;
  const cols = [...body.querySelectorAll<HTMLButtonElement>("[data-ships-i]")];
  if (cols.length !== months.length) return;
  const said = summarise(months, got.soFar);
  const yt = ticks(Math.max(...said.map((m) => m.n)));
  const top = yt[yt.length - 1];

  const plot = body.querySelector("[data-ships-plot]");
  for (const t of yt) {
    const line = document.createElement("div");
    line.className = "ships__grid";
    line.style.setProperty("--y", String(t / top));
    const label = document.createElement("span");
    label.textContent = String(t);
    line.append(label);
    plot?.prepend(line);
  }
  const xs = body.querySelectorAll(".ships__xs span");
  cols.forEach((c, i) => {
    const m = said[i];
    c.querySelector("i")?.style.setProperty("--h", String(m.n / top));
    c.setAttribute(
      "aria-label",
      `${m.n} merged in ${m.label} ${months[i].month.slice(0, 4)}`,
    );
    if (xs[i]) xs[i].textContent = m.name;
  });
  body.querySelector(".ships__bars")?.removeAttribute("data-empty");
  const mins = Math.round((now.getTime() / 1000 - got.at) / 60);
  const age = body.querySelector("[data-ships-age]");
  if (age && mins > STALE_MIN)
    age.textContent = `, counted ${Math.round(mins / 60)} h ago`;

  const put = (hook: string, text: string) => {
    const el = body.querySelector(`[data-ships-${hook}]`);
    if (el) el.textContent = text;
  };
  const change = body.querySelector<HTMLElement>("[data-ships-change]");
  const show = (i: number) => {
    const m = said[i];
    put("n", String(m.n));
    put("name", m.label);
    put("pct", m.pct);
    put("on", m.on);
    if (change) change.hidden = !m.pct;
    cols.forEach((c, k) => {
      c.classList.toggle("is-on", k === i);
    });
  };
  // Pointing at a month, or tabbing to it, puts its figures in the two big
  // numbers; leaving the chart puts the latest month back.
  const latest = said.length - 1;
  cols.forEach((c, i) => {
    c.addEventListener("pointerenter", () => show(i));
    c.addEventListener("focus", () => show(i));
  });
  // Back to the month the keyboard is on, if any, else the latest.
  body.querySelector(".ships__bars")?.addEventListener("pointerleave", () => {
    const at = cols.indexOf(document.activeElement as HTMLButtonElement);
    show(at < 0 ? latest : at);
  });
  body.addEventListener("focusout", (e) => {
    if (!body.contains(e.relatedTarget as Node | null)) show(latest);
  });
  show(latest);
}
