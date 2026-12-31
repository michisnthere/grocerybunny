// Expands extraction/b44-recovered-source.json (downloaded from the Base44
// code editor's own content endpoint via the authenticated browser session)
// into extraction/recovered-source/, preserving original relative paths.
//
// Usage: node extraction/scripts/expand-recovered-source.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const extractionDir = path.resolve(here, "..");
const bundlePath = path.join(extractionDir, "b44-recovered-source.json");
const outDir = path.join(extractionDir, "recovered-source");

const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));
const entries = Object.entries(bundle.files).sort(([a], [b]) => a.localeCompare(b));

let written = 0;
let skipped = 0;
const manifest = [];

for (const [rel, content] of entries) {
  // Defensive path check: never write outside outDir.
  const dest = path.resolve(outDir, rel);
  if (!dest.startsWith(outDir + path.sep)) {
    throw new Error(`Refusing to write outside output dir: ${rel}`);
  }
  if (fs.existsSync(dest)) {
    skipped += 1;
    manifest.push({ path: rel, bytes: Buffer.byteLength(content), status: "skipped-exists" });
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content, "utf8");
  written += 1;
  manifest.push({ path: rel, bytes: Buffer.byteLength(content), status: "written" });
}

fs.writeFileSync(
  path.join(extractionDir, "recovered-source-manifest.json"),
  JSON.stringify(
    {
      source: bundle.source,
      appId: bundle.appId,
      fetchedAt: bundle.fetchedAt,
      requested: bundle.requested,
      retrieved: bundle.retrieved,
      expandedAt: new Date().toISOString(),
      written,
      skipped,
      files: manifest,
    },
    null,
    2
  ) + "\n"
);

console.log(`written=${written} skipped=${skipped} total=${entries.length}`);
