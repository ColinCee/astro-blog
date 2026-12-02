// The window's opening round. Every panel is there from the first paint,
// dimmed (Window.astro's inline script sets is-boot). Where the picker
// shows, the focus goes to it, so the open project's figure fills the main
// panel, and then up to writing; each panel fills as it is reached (is-on),
// the lists row by row. Then it rests on writing, its readout beside it.
//
// This file keeps the time. What a visit does to a panel is that panel's own
// business (onVisit); the dimming itself is CSS.
import type { WindowCtx } from "./context";

// The choreography's own timings, in ms: the wait before the first panel,
// one beat a panel, and how long the last one has to fill before everything
// is released.
const LEAD = 250;
const BEAT = 650;
const TAIL = 1400;

export function makeBoot(
  app: HTMLElement,
): WindowCtx["boot"] & { start(): void } {
  // Not under reduced motion, and not if the module arrived so late that the
  // inline script had stopped waiting and shown everything.
  let running = app.classList.contains("is-boot");
  const visits: ((name: string) => void)[] = [];
  const ends: (() => void)[] = [];

  const visit = (name: string) => {
    for (const p of app.querySelectorAll<HTMLElement>(".pn"))
      if (p.dataset.pn === name) p.classList.add("is-on");
    for (const fn of visits) fn(name);
  };
  const end = () => {
    running = false;
    app.classList.remove("is-boot");
    for (const fn of ends) fn();
  };

  return {
    running: () => running,
    onVisit: (fn) => visits.push(fn),
    onEnd: (fn) => ends.push(fn),
    start() {
      if (!running) return;
      // The picker and its figure take a turn only where they show side by
      // side; stacked, each figure plays when it is scrolled to instead.
      const picker = app.querySelector<HTMLElement>('[data-pn="pick"]');
      const round = picker?.offsetParent
        ? ["pick", "fig", "writing"]
        : ["writing"];
      round.forEach((name, k) => {
        setTimeout(() => visit(name), LEAD + k * BEAT);
      });
      setTimeout(end, LEAD + (round.length - 1) * BEAT + TAIL);
    },
  };
}
