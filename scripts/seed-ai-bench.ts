import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, MATCHES: process.env.MATCHES ?? "1000" };

const build = spawnSync("pnpm", ["-F", "@sheepshead/engine", "run", "build"], {
  cwd: root,
  stdio: "inherit",
  shell: false,
});
if (build.status !== 0) process.exit(build.status ?? 1);

const run = spawnSync("pnpm", ["-F", "@sheepshead/engine", "run", "seed-summary"], {
  cwd: root,
  stdio: "inherit",
  env,
  shell: false,
});
process.exit(run.status ?? 0);
