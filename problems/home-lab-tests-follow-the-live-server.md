# The built-site home-lab tests fail whenever the live home lab changes

- Status: open
- Kind: agents
- Cost: 5 tests failed on every branch until the snapshot was refreshed by hand
- Seen: claude/pr-stats-website-display-848679, 2 Dec

`pnpm build` reads the stacks from https://colincheung.dev/homelab.json
(`src/components/home/window/data.ts`), but `tests/homelab.spec.ts` and
`tests/window-layout.spec.ts` expect `src/data/homelab-stacks.snapshot.json`. A new service
on the home server (`cloudflare` in the tunnel stack) failed them until the snapshot was copied
from the live list.
