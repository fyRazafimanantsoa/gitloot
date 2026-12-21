# Fy's GitLoot: Handy Setup Guide Bundle

A one-page sales site for the **Handy** setup guide. Handy (`cjpais/Handy`) is a free open-source offline speech-to-text app. The guide is independent and is not affiliated with or endorsed by Handy.

## What is in this project

```text
index.html                    GitLoot landing page.
styles.css                    GitLoot visual system.
script.js                     Header state, reveal on scroll, guide list from guides.json.
guides.json                   Guide list config: slug, title, description, link, status.

guides/handy/                 Handy setup guide (kept at /guides/handy/).
  index.html                  Handy guide page.
  styles.css                  Handy visual system.
  script.js                   Header state, reveal on scroll.
  config.js                   THE ONE PLACE to paste the Pocketsflow checkout URL.
  favicon.svg
  assets/fonts/               Local Inter Tight and Instrument Serif files.

assets/fonts/                 Shared fonts for the GitLoot landing page.
brand/                        YouTube avatar and banner PNGs.

guide/                        Source for the PDF quick-start draft. Do not deploy this folder.
  handy-setup-guide.html      18 hand-laid A4 pages.
  guide.css                   Print stylesheet.
  assets/fonts/               Local font copies for the PDF build.

deliverables/                 Do not deploy this folder.
  Handy-Setup-Guide.pdf       Quick-start draft PDF. Fy supplies the final PDF separately.

scripts/
  serve.mjs                   Tiny static server for the project root on port 3000.
  build-pdf.mjs               Renders the guide HTML to the A4 PDF and checks overflow.
  check-site.mjs              Checks CTA URLs, layout widths, FAQ, and saves screenshots.

reviews/                      Desktop and mobile screenshots from the last site check.
```

The site never links to the PDF. Fy uploads the PDF to Pocketsflow, and Pocketsflow delivers it after checkout. Keep `guide/` and `deliverables/` out of any public deployment. Deploy only the `site/` folder.

## 1. Pocketsflow checkout URL

The live checkout URL is already set in **`guides/handy/config.js`**:

```js
var CONFIG = {
  CHECKOUT_URL: "https://doorstep.pocketsflow.com/checkout?productId=6b295aaeee36ff2c61386d92"
};
```

`guides/handy/config.js` is the only place the URL lives. Every **"Get the setup guide"** link is a normal `<a>` tag with `data-checkout data-pocketsflow-checkout`. `config.js` sets each link's `href` to `CHECKOUT_URL` when the page loads, and adds `data-pocketsflow-checkout`.

The Pocketsflow embed script is included once in `site/index.html`:

```html
<script src="https://app.pocketsflow.com/embed.js" defer></script>
```

Script order in `<head>` is `config.js`, then `script.js`, then the Pocketsflow embed, all with `defer`, so the hrefs are set before the embed loads.

- There is no checkout code, no payment form, and no account system on this site.
- The site check confirms that every CTA uses the same constant and that the embed script appears once. It does not confirm that the Pocketsflow URL is live, so click one CTA after deploying.

If Fy changes the product checkout URL, update only `guides/handy/config.js` and redeploy `site/`.

## 2. Set up Pocketsflow

1. In Pocketsflow, create a new product and choose the **File** product type.
2. Upload the final guide PDF that Fy supplies. The included `deliverables/Handy-Setup-Guide.pdf` is an earlier quick-start draft, not the final guide.
3. Set the price and product details in Pocketsflow. The site deliberately does not show a price.
4. Copy the product's checkout URL and keep it in `guides/handy/config.js`.
5. Complete a test checkout to confirm that the PDF is available on the thank-you page and is sent by email.

No custom payment, account, or file-delivery code is needed. Pocketsflow handles checkout and delivery.

## 3. Run the site locally

```bash
npm install
npm run serve
```

Open `http://localhost:3000`.

To run the automated site check (starts its own server on port 3107):

```bash
npm run check
```

The check:

- opens the site at `1440x1000` and `390x844`
- confirms there are no horizontal overflows
- confirms every "Get the setup guide" link is a checkout link using the constant in `guides/handy/config.js`
- confirms the site does not link to a PDF
- checks for console errors, failed requests, and em dashes in visible copy
- opens a FAQ item to confirm the native `<details>` element works
- saves full-page screenshots to `reviews/site-desktop.png` and `reviews/site-mobile.png`

## 4. Deploy the site

Deploy only the contents of **`site/`** as a static site. No build step is needed.

Examples:

- **Cloudflare Pages or Netlify:** connect the repo, set the publish/output directory to `site`, and leave the build command empty. Or drag the `site` folder into the dashboard's direct-upload area.
- **Vercel:** import the repo, set the project root to `site`, and choose "Other" with no build command.
- **GitHub Pages:** publish from a branch/folder that points to `/site`, or copy the contents of `site/` to your Pages branch.
- **Any static host:** upload `index.html`, `styles.css`, `script.js`, `config.js`, `favicon.svg`, and the `assets/` folder from inside `site/`.

Before publishing, confirm:

1. `guides/handy/config.js` contains the real Pocketsflow checkout URL, not the placeholder.
2. The `site/` folder is the deploy root. `deliverables/`, `guide/`, `scripts/`, and `README.md` are not uploaded.
3. A click on "Get the setup guide" opens the Pocketsflow checkout in a new tab.
4. After a test payment, the PDF appears on the Pocketsflow thank-you page and arrives by email.

After changing `guides/handy/config.js` or any site file, redeploy `site/`. If the host caches aggressively, purge the cache or trigger a new deployment.

## 5. The PDF

Fy supplies the final guide PDF separately. The included `deliverables/Handy-Setup-Guide.pdf` is an earlier quick-start draft and is not linked from the site.

The existing guide source and PDF build scripts remain in the project if Fy wants to rebuild or revise the PDF later. The product checkout URL does not change when the PDF is replaced in Pocketsflow.

## 6. Edit the site copy or style

- Copy lives in `site/index.html`. Each section is labelled with a comment or a clear `id`: `#what`, `#inside`, `#preview`, `#fit`, `#why`, `#faq`, `#get-the-guide`.
- Colors, type, spacing, and responsive rules live at the top of `site/styles.css` in `:root`. The main palette is deep navy, cream, orange, and bright blue.
- For any new purchase button, use an `<a>` with `href="#get-the-guide" data-checkout data-pocketsflow-checkout` and the exact text **Get the setup guide**. `config.js` will fill in the real URL.
- Keep the footer disclaimer exact: "Independent guide. Handy is free and open source under the MIT license. This site is not affiliated with or endorsed by Handy."
- Do not add testimonials, user counts, prices, guarantees, refund promises, or results that Fy cannot support. The guide and site use factual Handy claims only.
- Do not add the Handy logo or brand assets. The guide uses the name "Handy" in text only.

## 7. Fonts and assets

All fonts are stored locally in `site/assets/fonts/` and `guide/assets/fonts/`:

- **Inter Tight** (700 to 900 for heavy headlines, plus body weights)
- **Instrument Serif** (italic accent lines)
- A system monospace fallback for labels (no local font file)

Inter Tight and Instrument Serif are distributed under the SIL Open Font License through Google Fonts. No external font requests are made at runtime, so the site works offline and has no third-party tracking.

All UI mockups on the site are HTML and CSS drawings, not screenshots. They do not use Handy logos or brand assets. Labels follow Handy v0.10.3 at the time of writing.

## Facts used

Verified in December 2026 against:

- https://github.com/cjpais/Handy
- https://github.com/cjpais/Handy/releases (v0.10.3 was the latest release at the time)
- https://handy.computer/docs and its Models, Linux Setup, General, Advanced, Paste Methods, Post-Processing, Troubleshooting, Debug, FAQ, and About pages

Handy is free and open source under the MIT license. The guide is an independent product from GitLoot.
