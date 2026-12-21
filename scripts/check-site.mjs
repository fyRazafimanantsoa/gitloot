import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = path.join(root, "site");
const reviewsDir = path.join(root, "reviews");
const port = Number(process.env.CHECK_PORT || 3107);
const baseUrl = `http://127.0.0.1:${port}/`;
const expectedCheckoutUrl = "https://doorstep.pocketsflow.com/checkout?productId=6b295aaeee36ff2c61386d92";
const embedScriptUrl = "https://app.pocketsflow.com/embed.js";

await mkdir(reviewsDir, { recursive: true });

const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(baseUrl);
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
  await waitForServer();

  const configSource = await readFile(path.join(siteDir, "config.js"), "utf8");
  const configUrlCount = (configSource.match(new RegExp(expectedCheckoutUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
  if (configUrlCount !== 1) {
    issues.push(`site/config.js must contain the live checkout URL exactly once. Found ${configUrlCount}.`);
  }
  if (configSource.includes("REPLACE-WITH")) {
    issues.push("site/config.js still contains the old placeholder.");
  }

  const browser = await chromium.launch();
  const viewports = [
    { name: "desktop", width: 1440, height: 1000, isMobile: false },
    { name: "mobile", width: 390, height: 844, isMobile: true },
  ];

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

    await page.goto(baseUrl, { waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});

    // Load the two local display fonts so screenshots and measurements use the real design.
    // Labels use a system monospace stack, so there is no third font to wait for.
    await page.evaluate(async () => {
      await Promise.allSettled([
        document.fonts.load('450 16px "Inter Tight"'),
        document.fonts.load('900 16px "Inter Tight"'),
        document.fonts.load('italic 400 16px "Instrument Serif"'),
        document.fonts.load('400 16px "Instrument Serif"'),
      ]);
      await document.fonts.ready;
    });
    await page.waitForTimeout(250);

    // Scroll through the page so scroll-reveal blocks become visible, then return to the top.
    // This mirrors a real visit and makes the full-page screenshots complete.
    await page.evaluate(async () => {
      // Smooth scrolling would make these jumps animate and skip intersections.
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
      const checkoutUrl = window.REPO_TO_REVENUE_CONFIG?.CHECKOUT_URL;
      const checkoutLinks = Array.from(document.querySelectorAll("[data-checkout]"));
      const ctaLinks = Array.from(document.querySelectorAll("a")).filter((link) =>
        link.textContent.replace(/\s+/g, " ").trim().startsWith("Get the setup guide")
      );
      const embedScripts = Array.from(document.querySelectorAll('script[src]')).filter(
        (script) => script.getAttribute("src") === "https://app.pocketsflow.com/embed.js"
      );

      return {
        checkoutUrl,
        checkoutCount: checkoutLinks.length,
        checkoutHrefs: checkoutLinks.map((link) => link.getAttribute("href")),
        checkoutAllTagged: checkoutLinks.every((link) => link.hasAttribute("data-pocketsflow-checkout")),
        ctaCount: ctaLinks.length,
        ctaAllCheckout: ctaLinks.every((link) => link.hasAttribute("data-checkout") && link.hasAttribute("data-pocketsflow-checkout")),
        embedScriptCount: embedScripts.length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyText: document.body.innerText,
        headerNavVisible: getComputedStyle(document.querySelector(".header-nav")).display !== "none",
        h1: document.querySelector("h1")?.innerText.replace(/\s+/g, " ").trim(),
        title: document.title,
        hasPdfLink: Array.from(document.querySelectorAll("a")).some((link) => /\.pdf(\?|#|$)/i.test(link.getAttribute("href") || "")),
        revealCount: document.querySelectorAll(".reveal").length,
        revealVisibleCount: document.querySelectorAll(".reveal.is-visible").length,
        requiredDisclaimer: document.querySelector(".footer-disclaimer")?.textContent.trim(),
        fontsLoaded:
          document.fonts.check('900 16px "Inter Tight"') &&
          document.fonts.check('italic 400 16px "Instrument Serif"'),
      };
    });

    await page.screenshot({ path: path.join(reviewsDir, `site-${viewport.name}.png`), fullPage: true });

    if (!result.checkoutUrl) issues.push(`${viewport.name}: checkout URL constant is missing.`);
    if (result.checkoutUrl !== expectedCheckoutUrl) {
      issues.push(`${viewport.name}: CHECKOUT_URL does not match the live Pocketsflow link.`);
    }
    if (result.checkoutCount < 5) issues.push(`${viewport.name}: expected at least 5 checkout links, found ${result.checkoutCount}.`);
    if (result.ctaCount !== result.checkoutCount) {
      issues.push(`${viewport.name}: ${result.ctaCount} "Get the setup guide" links but ${result.checkoutCount} checkout links.`);
    }
    if (result.checkoutHrefs.some((href) => href !== result.checkoutUrl)) {
      issues.push(`${viewport.name}: at least one checkout link does not use CHECKOUT_URL.`);
    }
    if (!result.checkoutAllTagged) issues.push(`${viewport.name}: a checkout link is missing data-pocketsflow-checkout.`);
    if (!result.ctaAllCheckout) issues.push(`${viewport.name}: a CTA link is missing data-checkout or data-pocketsflow-checkout.`);
    if (result.embedScriptCount !== 1) {
      issues.push(`${viewport.name}: expected the Pocketsflow embed script exactly once, found ${result.embedScriptCount}.`);
    }
    if (result.scrollWidth > result.innerWidth + 1) {
      issues.push(`${viewport.name}: horizontal overflow (${result.scrollWidth}px > ${result.innerWidth}px).`);
    }
    if (result.hasPdfLink) issues.push(`${viewport.name}: the site links to a PDF file.`);
    if (result.revealVisibleCount !== result.revealCount) {
      issues.push(`${viewport.name}: ${result.revealCount - result.revealVisibleCount} scroll-reveal blocks did not become visible.`);
    }
    if (!result.fontsLoaded) issues.push(`${viewport.name}: local fonts did not load.`);
    if (consoleErrors.length) issues.push(`${viewport.name}: console errors: ${consoleErrors.join(" | ")}`);
    if (failedRequests.length) issues.push(`${viewport.name}: failed requests: ${failedRequests.join(" | ")}`);
    if (result.bodyText.includes("\u2014")) {
      issues.push(`${viewport.name}: visible copy contains an em dash.`);
    }
    if (result.bodyText.includes("REPLACE-WITH") || result.bodyText.includes("Get here")) {
      issues.push(`${viewport.name}: placeholder or unexpected link text is visible in page copy.`);
    }
    if (result.requiredDisclaimer !== "Independent guide. Handy is free and open source under the MIT license. This site is not affiliated with or endorsed by Handy.") {
      issues.push(`${viewport.name}: footer disclaimer text does not match the required wording.`);
    }

    // Check that native FAQ items open without JavaScript.
    await page.locator(".faq-item summary").nth(1).click();
    const secondFaqOpen = await page.locator(".faq-item").nth(1).evaluate((el) => el.hasAttribute("open"));
    if (!secondFaqOpen) issues.push(`${viewport.name}: FAQ item did not open on click.`);

    summary[viewport.name] = {
      viewport: `${viewport.width}x${viewport.height}`,
      ctaCount: result.ctaCount,
      checkoutCount: result.checkoutCount,
      checkoutUrl: result.checkoutUrl,
      pocketsflowEmbedScripts: result.embedScriptCount,
      ctaPocketsflowAttr: result.ctaAllCheckout,
      headerNavVisible: result.headerNavVisible,
      horizontalOverflow: result.scrollWidth > result.innerWidth + 1,
      scrollRevealBlocks: `${result.revealVisibleCount}/${result.revealCount} visible`,
      h1: result.h1,
      screenshot: `reviews/site-${viewport.name}.png`,
    };

    await context.close();
  }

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
  console.log("\nSite check passed: links, copy checks, FAQ, fonts, reveal, and viewport widths are clean.");
}
