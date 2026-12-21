import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const handyDir = path.join(root, "guides", "handy");
const reviewsDir = path.join(root, "reviews");
const port = Number(process.env.CHECK_PORT || 3107);
const baseUrl = `http://127.0.0.1:${port}/`;
const handyUrl = `http://127.0.0.1:${port}/guides/handy/`;
const expectedCheckoutUrl = "https://doorstep.pocketsflow.com/checkout?productId=6b295aaeee36ff2c61386d92";
const embedScriptUrl = "https://app.pocketsflow.com/embed.js";

await mkdir(reviewsDir, { recursive: true });

const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForServer(url) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Static server did not start in time.");
}

const issues = [];
const summary = {};

try {
  await waitForServer(baseUrl);

  // Handy config check
  const configSource = await readFile(path.join(handyDir, "config.js"), "utf8");
  const configUrlCount = configSource.split(expectedCheckoutUrl).length - 1;
  if (configUrlCount !== 1) {
    issues.push(`guides/handy/config.js must contain the live checkout URL exactly once. Found ${configUrlCount}.`);
  }
  if (configSource.includes("REPLACE-WITH")) {
    issues.push("guides/handy/config.js still contains the old placeholder.");
  }

  const browser = await chromium.launch();
  const viewports = [
    { name: "desktop", width: 1440, height: 1000, isMobile: false },
    { name: "mobile", width: 390, height: 844, isMobile: true },
  ];

  async function runPageChecks(pageUrl, pageLabel, opts) {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        isMobile: viewport.isMobile,
        hasTouch: viewport.isMobile,
      });
      const page = await context.newPage();
      const consoleErrors = [];
      const failedRequests = [];

      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("requestfailed", (request) => {
        failedRequests.push(`${request.url()} (${request.failure()?.errorText || "failed"})`);
      });

      await page.goto(pageUrl, { waitUntil: "load" });
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});

      await page.evaluate(async () => {
        await Promise.allSettled([
          document.fonts.load('450 16px "Inter Tight"'),
          document.fonts.load('900 16px "Inter Tight"'),
          document.fonts.load('italic 400 16px "Instrument Serif"'),
        ]);
        await document.fonts.ready;
      });
      await page.waitForTimeout(250);

      await page.evaluate(async () => {
        const root = document.documentElement;
        const previousBehavior = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        const step = Math.max(240, Math.floor(window.innerHeight * 0.62));
        const height = root.scrollHeight;
        for (let y = 0; y <= height; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 110));
        }
        window.scrollTo(0, height);
        await new Promise((resolve) => setTimeout(resolve, 180));
        window.scrollTo(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 850));
        root.style.scrollBehavior = previousBehavior;
      });

      const result = await page.evaluate(() => {
        const checkoutLinks = Array.from(document.querySelectorAll("[data-checkout]"));
        const embedScripts = Array.from(document.querySelectorAll('script[src]')).filter(
          (script) => script.getAttribute("src") === "https://app.pocketsflow.com/embed.js"
        );
        return {
          checkoutCount: checkoutLinks.length,
          checkoutHrefs: checkoutLinks.map((link) => link.getAttribute("href")),
          checkoutAllTagged: checkoutLinks.every((link) => link.hasAttribute("data-pocketsflow-checkout")),
          embedScriptCount: embedScripts.length,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          bodyText: document.body.innerText,
          h1: document.querySelector("h1")?.innerText.replace(/\s+/g, " ").trim(),
          title: document.title,
          revealCount: document.querySelectorAll(".reveal").length,
          revealVisibleCount: document.querySelectorAll(".reveal.is-visible").length,
        };
      });

      if (opts.handy) {
        if (result.checkoutCount !== 5) {
          issues.push(`${pageLabel} ${viewport.name}: expected 5 checkout CTAs, found ${result.checkoutCount}.`);
        }
        if (!result.checkoutHrefs.every((h) => h === expectedCheckoutUrl)) {
          issues.push(`${pageLabel} ${viewport.name}: a checkout href is not the live URL.`);
        }
        if (!result.checkoutAllTagged) {
          issues.push(`${pageLabel} ${viewport.name}: a CTA is missing data-pocketsflow-checkout.`);
        }
        if (result.embedScriptCount !== 1) {
          issues.push(`${pageLabel} ${viewport.name}: expected Pocketsflow embed script once, found ${result.embedScriptCount}.`);
        }
      }
      if (result.scrollWidth > result.innerWidth + 1) {
        issues.push(`${pageLabel} ${viewport.name}: horizontal overflow (${result.scrollWidth}px > ${result.innerWidth}px).`);
      }
      if (result.revealCount > 0 && result.revealVisibleCount !== result.revealCount) {
        issues.push(`${pageLabel} ${viewport.name}: ${result.revealCount - result.revealVisibleCount} scroll-reveal blocks did not become visible.`);
      }
      if (result.bodyText.includes("\u2014")) {
        issues.push(`${pageLabel} ${viewport.name}: visible copy contains an em dash.`);
      }

      await page.screenshot({ path: path.join(reviewsDir, `${pageLabel}-${viewport.name}.png`), fullPage: true });

      summary[`${pageLabel}-${viewport.name}`] = {
        viewport: `${viewport.width}x${viewport.height}`,
        checkoutCount: result.checkoutCount,
        embedScripts: result.embedScriptCount,
        horizontalOverflow: result.scrollWidth > result.innerWidth + 1,
        reveal: `${result.revealVisibleCount}/${result.revealCount}`,
        h1: result.h1,
      };

      await context.close();
    }
  }

  await runPageChecks(baseUrl, "gitloot", { handy: false });
  await runPageChecks(handyUrl, "handy", { handy: true });

  await browser.close();
} finally {
  server.kill("SIGTERM");
}

console.log(JSON.stringify(summary, null, 2));

if (issues.length > 0) {
  console.error("\nSite check failed:");
  issues.forEach((issue) => console.error(`- ${issue}`));
  process.exitCode = 1;
} else {
  console.log("\nSite check passed.");
}
