// Every post's readout is already in the page, so selecting moves only
// is-sel and `hidden`, never markup.
import type { WindowCtx } from "./context";

export function makeWriting(
  win: HTMLElement,
  app: HTMLElement,
): { posts: WindowCtx["posts"] } {
  const panel = app.querySelector<HTMLElement>(".pn--writing")!;
  const rows = [...panel.querySelectorAll<HTMLAnchorElement>("[data-post]")];
  const readouts = [...app.querySelectorAll<HTMLElement>("[data-pv]")];
  if (!rows.length) return { posts: { rows } };
  let sel = 0;

  const select = (i: number) => {
    const n = Math.max(0, Math.min(rows.length - 1, i));
    if (n === sel) return;
    rows[sel].classList.remove("is-sel");
    readouts[sel]?.setAttribute("hidden", "");
    sel = n;
    rows[sel].classList.add("is-sel");
    readouts[sel]?.removeAttribute("hidden");
  };

  rows.forEach((row, i) => {
    row.addEventListener("pointerenter", () => select(i));
    row.addEventListener("focus", () => select(i));
  });

  // j and k are the window's keys, not the page's: they act while the
  // keyboard is in the window, or is nowhere and at least half the list is
  // on screen, so they never steal a key meant for the nav or a field.
  const nowhere = () =>
    !document.activeElement || document.activeElement === document.body;
  const live = () => {
    if (!nowhere()) return win.contains(document.activeElement);
    const r = panel.getBoundingClientRect();
    const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    return seen >= Math.min(r.height, window.innerHeight) * 0.5;
  };
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
      return;
    const at = e.target as HTMLElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) || at.isContentEditable)
      return;
    const move = e.key === "j" || e.key === "k";
    // Not while the main panel shows a project: the selected post is hidden.
    const open = e.key === "Enter" && nowhere() && app.dataset.main !== "pick";
    if ((!move && !open) || !live()) return;
    if (move) {
      select(sel + (e.key === "j" ? 1 : -1));
      rows[sel].focus();
    } else {
      rows[sel].click();
    }
  });

  return { posts: { rows } };
}
