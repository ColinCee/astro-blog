// Scripts are TypeScript, which Node runs directly: this fails on any tracked
// .js, .jsx, .mjs or .cjs file. That includes a .pnpmfile.mjs: Renovate skips it,
// so every lockfile Renovate writes would fail CI's frozen install.
//
//   node checks/no-js.ts

import { execFileSync } from "node:child_process";

const found = execFileSync(
  "git",
  ["ls-files", "-z", "--", "*.js", "*.jsx", "*.mjs", "*.cjs"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);

if (found.length) {
  console.error(
    `JavaScript files; write them in TypeScript:\n${found.map((f) => `  ${f}`).join("\n")}`,
  );
  process.exit(1);
}
