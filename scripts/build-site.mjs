import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "site");

const files = [
  "index.html",
  "styles.css",
  "script.js",
  "legacy-storage.js",
  "manifest.webmanifest",
  "service-worker.js",
  "icons",
  "dist",
  "src/config/product.js",
  "src/content/en.js",
  "src/ui-logic.js",
  "src/ui-routing.js"
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const file of files) {
  const destination = resolve(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await cp(resolve(root, file), destination, { recursive: true });
}
