# Technical SEO Audit & Broken Link Checker — Meta & Schema

Run fast, deterministic Technical SEO audits on any list of URLs or domains — **no headless browser timeouts, no proxies, flat Pay-Per-Event pricing (`$5 / 1,000 URLs`)** (`$0.005/URL`; failed/unreachable pages cost `$0`).

Every audited URL returns a **0–100 SEO Health Score**, prioritized `issues[]` (`critical`, `warning`, `info`), on-page meta/heading/canonical/JSON-LD extraction, `robots.txt` & `sitemap.xml` verification, image `alt` coverage, TTFB latency, and live concurrent outgoing broken-link checks.

---

## Output Fields per Audited URL

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Health Score & Latency** | `url`, `finalUrl`, `status`, `httpStatus`, `ttfbMs`, `seoScore`, `criticalIssuesCount`, `issues` | Deterministic `0–100` score, time-to-first-byte in milliseconds, and structured issues array (`{ severity, code, message }`). |
| **Meta, Canonicals & Indexing** | `title`, `titleLength`, `metaDescription`, `metaDescLength`, `canonicalUrl`, `robotsMeta`, `hasRobotsTxt`, `hasSitemapXml` | Title/description length checks, canonical link extraction, `noindex` detection, and live `HEAD` checks on `/robots.txt` and `/sitemap.xml`. |
| **Content, Headings & Media** | `h1Count`, `h2Count`, `wordCount`, `totalImages`, `imagesMissingAlt` | Heading structure validation, visible word count (thin-content detection), and count of `<img>` elements missing non-empty `alt` text. |
| **Structured Data & Social** | `schemaTypes`, `hasOpenGraph` | Extracts all JSON-LD `@type` entities (including `@graph` nodes) and validates `og:title` + `og:image` social preview tags. |
| **Live Broken-Link Check** | `linksChecked`, `brokenLinksCount`, `brokenLinks` | Concurrent `HEAD` (with automatic `GET` fallback on `405`/`403`) status verification of outgoing links, returning `{ url, status }` for broken URLs. |

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `startUrls` *(required)* | `string[]` | `["apify.com", "linear.app", "basecamp.com"]` | Full URLs (`https://apify.com/pricing`) or raw domains (`linear.app`). Automatically normalized and deduplicated. |
| `checkBrokenLinks` | `boolean` | `true` | Verifies outgoing links on each page to detect `404`/`5xx` broken URLs. |
| `maxLinksToCheckPerPage` | `integer` (`0–30`) | `12` | Cap on outgoing links checked per page to keep bulk runs fast and predictable. |
| `concurrency` | `integer` (`1–20`) | `8` | Number of pages audited in parallel. |

---

## Quickstart Integrations

### cURL (Synchronous JSON Response)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~technical-seo-broken-link-auditor/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "startUrls": ["https://apify.com", "https://linear.app", "https://basecamp.com"],
    "checkBrokenLinks": true,
    "maxLinksToCheckPerPage": 12,
    "concurrency": 8
  }'
```

### n8n

Configure a standard **HTTP Request** node (trigger on a weekly schedule or post-deploy webhook, then filter `criticalIssuesCount > 0` -> Slack/Email):
- **Method:** `POST`
- **URL:** `https://api.apify.com/v2/acts/booming_tuxedo~technical-seo-broken-link-auditor/run-sync-get-dataset-items`
- **Header:** `Authorization: Bearer YOUR_APIFY_TOKEN`
- **JSON Body:**
  ```json
  {
    "startUrls": ["https://apify.com", "https://linear.app", "https://basecamp.com"],
    "checkBrokenLinks": true,
    "maxLinksToCheckPerPage": 12,
    "concurrency": 8
  }
  ```

### Make (Integromat)

Add an **Apify -> Run an Actor** module for `booming_tuxedo/technical-seo-broken-link-auditor` with:

```json
{
  "startUrls": ["{{1.pageUrl}}"],
  "checkBrokenLinks": true,
  "maxLinksToCheckPerPage": 15,
  "concurrency": 8
}
```

### Apify MCP Server / AI Agents (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/technical-seo-broken-link-auditor` enabled, then prompt your agent:

> "Audit `https://apify.com`, `https://linear.app`, and `https://basecamp.com` using `technical-seo-broken-link-auditor` and generate a prioritized checklist of critical and warning SEO fixes."

---

## Pricing & Free-Tier Math

Flat **Pay-Per-Event (PPE)** billing — zero proxies, zero browser compute surcharges:

- **Event:** `page-audited` — **`$0.005` per audited URL (`$5.00 / 1,000 URLs`)**
- **Failed / unreachable URLs:** **`$0.00`** (never charged)
- **Apify Free Plan (`$5/month` credit):** Audit up to **~1,000 URLs per month for $0**

---

## FAQ

**1. Why use a pure HTTP Technical SEO auditor instead of a headless browser crawler?**
For HTML-rendered pages, checking `<title>`, meta descriptions, canonicals, `robots` directives, headings, JSON-LD, `robots.txt`/`sitemap.xml`, and outgoing HTTP status codes via pure HTTP runs 10–20x faster with zero browser crash or proxy costs.

**2. Does checking up to 30 outgoing links per page cost extra?**
No. Pricing is flat per audited input URL (`$0.005/URL`) whether `checkBrokenLinks` is enabled or disabled.

**3. How are false-positive 403/429 bot blocks handled in broken-link checks?**
Outgoing links are checked with `HEAD` and automatically retried with `GET` on `405`/`403`. Sites returning `403` or `429` anti-bot challenges are excluded from `brokenLinks` so your reports stay clean and actionable.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[B2B Domain & Company Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** — Emails, socials, MX/SPF/DMARC, 38+ tech tools & ATS detection (`$5/1k`)
- **[Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** — Live jobs from Greenhouse, Ashby, Lever & SmartRecruiters (`$4/1k`)
- **[Shopify Store Catalog & App-Stack Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** — Catalog, pricing, discounts, stock rate & 25+ apps (`$4/1k`)
- **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** — 10-K/10-Q/8-K filings + US-GAAP XBRL financials (`$5/1k`)
- **Free n8n Templates on GitHub:** [r00texploit/apify-b2b-intelligence-suite](https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n)
