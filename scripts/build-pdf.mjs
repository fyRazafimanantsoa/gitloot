import { chromium } from "playwright";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "guide", "handy-setup-guide.html");
const outputDir = path.join(root, "deliverables");
const output = path.join(outputDir, "Handy-Setup-Guide.pdf");
const debugLayout = process.env.GUIDE_DEBUG === "1";

await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
await page.goto(pathToFileURL(source).href, { waitUntil: "load" });

// Wait for every font face, not just document.fonts.ready. The layout changes
// when the local fonts replace fallback fonts, so measuring early gives a false pass.
await page.evaluate(async () => {
  await Promise.all(Array.from(document.fonts).map((face) => face.load()));
  await document.fonts.ready;
});
await page.waitForTimeout(350);

const report = await page.evaluate(() => {
  const pages = Array.from(document.querySelectorAll(".page"));
  const total = String(pages.length).padStart(2, "0");
  const problems = [];
  const measurements = [];
  const mm = 96 / 25.4;

  pages.forEach((pageEl, index) => {
    const pageNumber = String(index + 1).padStart(2, "0");
    pageEl.querySelectorAll(".page-no").forEach((no) => {
      no.setAttribute("data-page", pageNumber);
      no.setAttribute("data-total", total);
    });

    const body = pageEl.querySelector(".page-body");
    const footer = pageEl.querySelector(".page-foot");
    if (!body || !footer) return;

    const pageRect = pageEl.getBoundingClientRect();
    const footerTop = footer.getBoundingClientRect().top;
    const bodyOverflow = body.scrollHeight - body.clientHeight;
    const bodyWidthOverflow = body.scrollWidth - body.clientWidth;
    const childRects = Array.from(body.children).map((child) => child.getBoundingClientRect());
    const lowestBottom = Math.max(...childRects.map((rect) => rect.bottom));
    const crossing = lowestBottom - footerTop;

    measurements.push({
      page: pageNumber,
      slackMM: Number(((footerTop - lowestBottom) / mm).toFixed(1)),
      bodyOverflowMM: Number((bodyOverflow / mm).toFixed(1)),
    });

    if (bodyOverflow > 2) {
      problems.push(`Page ${pageNumber}: body overflows vertically by ${(bodyOverflow / mm).toFixed(1)} mm`);
    }
    if (bodyWidthOverflow > 2) {
      problems.push(`Page ${pageNumber}: body overflows horizontally by ${(bodyWidthOverflow / mm).toFixed(1)} mm`);
    }
    if (crossing > 2) {
      problems.push(`Page ${pageNumber}: the last block crosses the footer line by ${(crossing / mm).toFixed(1)} mm`);
    }

    Array.from(body.children).forEach((child) => {
      const rect = child.getBoundingClientRect();
      if (rect.right > pageRect.right - 8) {
        problems.push(`Page ${pageNumber}: "${child.className || child.tagName}" is too close to the right edge`);
      }
    });
  });

  return { totalPages: pages.length, problems, measurements };
});

await page.pdf({
  path: output,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  margin: { top: "0", right: "0", bottom: "0", left: "0" },
  displayHeaderFooter: false,
});

await browser.close();

const info = await stat(output);
console.log(`PDF: ${path.relative(root, output)}`);
console.log(`Pages: ${report.totalPages}`);
console.log(`Size: ${(info.size / 1024 / 1024).toFixed(2)} MB`);

if (debugLayout) {
  console.log("Slack above the footer (mm):");
  report.measurements.forEach((row) => {
    console.log(`- Page ${row.page}: ${row.slackMM} mm slack, body overflow ${row.bodyOverflowMM} mm`);
  });
}

if (report.problems.length > 0) {
  console.error("\nLayout problems found:");
  report.problems.forEach((problem) => console.error(`- ${problem}`));
  process.exitCode = 1;
} else {
  console.log("Layout check: all page bodies fit above their footers.");
}
