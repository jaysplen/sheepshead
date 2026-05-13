import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../dist");

await mkdir(outDir, { recursive: true });
await writeFile(
  resolve(outDir, "index.html"),
  `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>The Sheep's Head</title>
  </head>
  <body>
    <main>The Sheep's Head web stub</main>
  </body>
</html>`,
  "utf8",
);
