```javascript
import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const BASE_URL = "https://fresh-bunny-deals.base44.app";
const OUTPUT = path.resolve("extracted-site");

const directories = {
  pages: path.join(OUTPUT, "pages"),
  screenshots: path.join(OUTPUT, "screenshots"),
  assets: path.join(OUTPUT, "assets"),
};

for (const dir of Object.values(directories)) {
  await fs.mkdir(dir, { recursive: true });
}

const browser = await chromium.launch({ headless: false });
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
});

const visited = new Set();
const pages = [];
const assets = [];
const pendingSaves = [];

function safeName(value) {
  return value.replace(/[^a-z0-9-_]/gi, "_").slice(0, 100) || "page";
}

function trackSave(promise) {
  pendingSaves.push(promise.catch(error => {
    console.error("Asset save failed:", error.message);
  }));
}

async function saveAsset(response) {
  const url = response.url();

  if (!["http:", "https:"].includes(new URL(url).protocol)) return;
  if (!response.ok()) return;

  const contentType = response.headers()["content-type"] || "";

  if (!/(javascript|css|image|font|json|svg|woff|octet-stream)/i.test(contentType)) {
    return;
  }

  try {
    const body = await response.body();
    if (!body.length) return;

    const hash = crypto.createHash("sha256").update(body).digest("hex");
    const extension = ({
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/webp": ".webp",
      "image/svg+xml": ".svg",
      "text/css": ".css",
      "application/javascript": ".js",
      "text/javascript": ".js",
      "application/json": ".json",
      "font/woff2": ".woff2",
      "font/woff": ".woff",
    })[contentType.split(";")[0].trim()] || ".bin";

    const filename = hash + extension;
    const destination = path.join(directories.assets, filename);

    await fs.writeFile(destination, body);

    assets.push({ url, filename, contentType, bytes: body.length });
  } catch (error) {
    console.error("Could not save:", url, error.message);
  }
}

page.on("response", response => {
  trackSave(saveAsset(response));
});

async function capturePage(url) {
  if (visited.has(url) || visited.size >= 40) return;
  visited.add(url);

  console.log(`Capturing: ${url}`);

  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    await page.waitForTimeout(3000);

    const pageName = safeName(new URL(url).pathname.replaceAll("/", "_") || "home");

    const html = await page.content();

    await fs.writeFile(
      path.join(directories.pages, `${pageName}.html`),
      html
    );

    await page.screenshot({
      path: path.join(directories.screenshots, `${pageName}.png`),
      fullPage: true,
    });

    pages.push({ url, pageName });

    const links = await page.locator("a[href]").evaluateAll(elements =>
      elements.map(element => element.href)
    );

    const internalLinks = [...new Set(links)].filter(link => {
      try {
        return new URL(link).origin === new URL(BASE_URL).origin;
      } catch {
        return false;
      }
    });

    for (const link of internalLinks) {
      if (!visited.has(link) && visited.size < 40) {
        await capturePage(link);
      }
    }
  } catch (error) {
    console.error(`Failed to capture ${url}:`, error.message);
  }
}

try {
  await capturePage(BASE_URL);

  // Capture assets still downloading before closing Chromium.
  await Promise.all(pendingSaves);

  await fs.writeFile(
    path.join(OUTPUT, "page-manifest.json"),
    JSON.stringify(pages, null, 2)
  );

  await fs.writeFile(
    path.join(OUTPUT, "asset-manifest.json"),
    JSON.stringify(assets, null, 2)
  );

  await fs.writeFile(
    path.join(OUTPUT, "extraction-report.json"),
    JSON.stringify({
      baseUrl: BASE_URL,
      capturedAt: new Date().toISOString(),
      pageCount: pages.length,
      assetCount: assets.length,
      pages,
      assetCountByType: assets.reduce((counts, asset) => {
        counts[asset.contentType] = (counts[asset.contentType] || 0) + 1;
        return counts;
      }, {}),
    }, null, 2)
  );

  console.log("\nExtraction complete!");
  console.log(`Pages captured: ${pages.length}`);
  console.log(`Assets captured: ${assets.length}`);
  console.log(`Output: ${OUTPUT}`);
} finally {
  await browser.close();
}
```