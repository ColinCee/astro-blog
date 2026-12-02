# The home window's ready mark once took over 5 s during the full check

- Status: open
- Kind: agents
- Cost: 1 flaky run in 4 full checks; 0 in 80 runs of the test alone
- Seen: claude/pr-stats-website-display-848679, 2 Dec

`tests/home-window.spec.ts` "1280: the favicon is as tall as its rows" waited 5 s for
`data-ready` on `.win__app` and failed once in a full `pnpm check`, then passed on retry.
Cause not found; it may be the module loading slowly while every worker is busy.
