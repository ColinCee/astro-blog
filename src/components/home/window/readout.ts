// What the posts' readout draws beyond the frontmatter: the old and new
// values to scale, and the post's opening. Plain functions, so the tests can
// run them over every post (tests/readout.spec.ts).
const per: Record<string, [string, number]> = {
  ms: ["time", 0.001],
  s: ["time", 1],
  min: ["time", 60],
  h: ["time", 3600],
  KB: ["size", 1e3],
  MB: ["size", 1e6],
  GB: ["size", 1e9],
  "%": ["share", 1],
};
const amount = (s: string) => {
  const m = /^(\d[\d,]*(?:\.\d+)?)\s*(ms|s|min|h|KB|MB|GB|%)$/.exec(s);
  const u = m && per[m[2]];
  return u && { kind: u[0], v: Number(m[1].replace(/,/g, "")) * u[1] };
};
export function barsOf(
  before?: string,
  after?: string,
): [number, number] | undefined {
  const a = before && amount(before);
  const b = after && amount(after);
  if (!a || !b || a.kind !== b.kind) return undefined;
  // A share is drawn against the whole, so 73% → 99% is not a full bar.
  const top = Math.max(a.kind === "share" ? 100 : 0, a.v, b.v);
  if (!(top > 0)) return undefined;
  return [a.v / top, b.v / top];
}

// Figures, code and footnotes are left out, and so are sentences that need
// a figure beside them ("the above video", "That's an Intel N100"). A
// paragraph left too short for a hook gives way to the next.
const pointsAtFigure = /\b(above|below)\b|^(That|This)'s\b/i;
export function hookOf(body = ""): string {
  // Self-closing first, and never across another tag: otherwise a
  // `<Fig />` and a later `<Fig>…</Fig>` take everything between them.
  const prose = body
    .replace(/<[A-Z]\w*(?:\s[^<]*?)?\/>/g, "")
    .replace(/<([A-Z]\w*)[\s\S]*?<\/\1>/g, "")
    .replace(/```[\s\S]*?```/g, "");
  for (const block of prose.split(/\n\s*\n/)) {
    const p = block.trim();
    if (!/^[A-Za-z0-9"'(]/.test(p) || p.startsWith("import ")) continue;
    const kept = p
      .replace(/\s*\n\s*/g, " ")
      .replace(/\[\^[^\]]+\]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/<\/?[a-z][^>]*>/g, "")
      .replace(/`/g, "")
      // Emphasis marks only, so snake_case and 2*3 keep theirs.
      .replace(/(?<![\w*])\*{1,2}(?=\S)([^*]+?)(?<=\S)\*{1,2}(?![\w*])/g, "$1")
      .replace(/(?<![\w_])_{1,2}(?=\S)([^_]+?)(?<=\S)_{1,2}(?![\w_])/g, "$1")
      .split(/(?<=[.!?:])\s+(?=[A-Z"'(])/)
      .filter((s) => !pointsAtFigure.test(s))
      .join(" ")
      .replace(/:$/, ".");
    if (kept.length >= 60) return kept;
  }
  return "";
}
