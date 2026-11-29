# B2B Company & Domain Enricher — Emails, Tech Stack, MX & Jobs

Turn any list of company domains (`stripe.com`, `linear.app`) or full URLs into sales-ready B2B intelligence in one fast, zero-proxy API or MCP call — at a **flat `$5 / 1,000 domains`** (`$0.005` per enriched domain; unreachable domains cost `$0`).

Instead of chaining four separate scrapers or burning residential proxies and headless browsers, this Actor combines lightweight HTTP extraction, native DNS inspection, and official public JSON APIs to deliver **5 enrichment layers in a single run**.

---

## What You Get per Domain

| Category | Output Fields | Details |
| :--- | :--- | :--- |
| **Company Identity** | `domain`, `finalUrl`, `companyName`, `description`, `status`, `httpStatus`, `pagesChecked` | Normalized domain, redirect target, title/OG name, meta description, and enrichment status (`enriched`, `dns_only`, `unreachable`, `invalid_domain`). |
| **Contacts & Socials** | `primaryEmail`, `emails`, `externalEmails`, `phones`, `linkedinUrl`, `twitterUrl`, `githubUrl`, `youtubeUrl`, `instagramUrl`, `facebookUrl`, `tiktokUrl` | Same-domain emails prioritized (`sales@`, `hello@`, `contact@` first; `privacy@`/`legal@` last), including **Cloudflare `data-cfemail` XOR decoding** and `[at]` de-obfuscation across homepage + contact/about/careers subpages. |
| **Email Deliverability & Provider** | `hasMx`, `mxRecords`, `emailProvider`, `hasSpf`, `hasDmarc`, `emailReadinessScore` | Live DNS `MX` + `TXT` inspection detecting Google Workspace, Microsoft 365, Proofpoint, Mimecast, Zoho, Proton, and custom mail servers with a deterministic `0–100` deliverability score. |
| **Tech Stack (38+ Tools)** | `techStack` | Detects Shopify, WooCommerce, HubSpot, Salesforce, Stripe, Klaviyo, Intercom, Zendesk, Segment, GA4, Meta Pixel, Next.js, Cloudflare, Webflow, WordPress, Calendly, and 20+ more B2B tools. |
| **Live ATS Hiring Signals** | `atsPlatform`, `atsSlug`, `openJobsCount`, `sampleOpenRoles` | Detects Greenhouse, Lever, Ashby, Workable, and SmartRecruiters career boards and queries official public job-board APIs for live open role counts and sample titles. |
| **Public Shopify Metrics** | `isShopify`, `shopifyProductCount`, `shopifyPriceRange`, `shopifyTopCategories` | When Shopify is detected, reads `/products.json` for sampled catalog size, price range (min/max/avg), and top product categories. |

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `domains` *(required)* | `string[]` | `["apify.com", "linear.app", "basecamp.com"]` | Raw domains, full URLs, or messy lines. Automatically normalized and deduplicated. |
| `maxSubpagesPerDomain` | `integer` (`0–6`) | `3` | High-value subpages (`/contact`, `/about`, `/careers`, `/team`) inspected in addition to the homepage. Flat per-domain pricing applies regardless. |
| `checkHiringSignals` | `boolean` | `true` | Queries official public ATS APIs for live open role counts and sample titles. |
| `checkShopifyCatalog` | `boolean` | `true` | Extracts public `/products.json` catalog metrics when Shopify is detected. |
| `concurrency` | `integer` (`1–25`) | `10` | Number of domains enriched in parallel. |
| `requestTimeoutMs` | `integer` (`2000–20000`) | `8000` | Per-request timeout in milliseconds to prevent hanging runs. |

---

## Quickstart Integrations

### cURL (Synchronous JSON Response)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~b2b-domain-intelligence-enricher/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "domains": ["apify.com", "linear.app", "basecamp.com"],
    "maxSubpagesPerDomain": 3,
    "checkHiringSignals": true,
    "checkShopifyCatalog": true,
    "concurrency": 10,
    "requestTimeoutMs": 8000
  }'
```

### n8n

Import our ready-to-run workflow JSON (Domain Enrichment -> Google Sheets -> High-Intent ATS Hiring Slack Digest) from GitHub:
[`templates/n8n/b2b-lead-enrichment-pipeline.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/b2b-lead-enrichment-pipeline.json)

Or configure a standard **HTTP Request** node:
- **Method:** `POST`
- **URL:** `https://api.apify.com/v2/acts/booming_tuxedo~b2b-domain-intelligence-enricher/run-sync-get-dataset-items`
- **Header:** `Authorization: Bearer YOUR_APIFY_TOKEN`
- **JSON Body:**
  ```json
  {
    "domains": ["apify.com", "linear.app", "basecamp.com"],
    "maxSubpagesPerDomain": 3,
    "checkHiringSignals": true,
    "checkShopifyCatalog": true
  }
  ```

### Make (Integromat)

Add an **Apify -> Run an Actor** module (or **HTTP -> Make a request** to the sync endpoint above), select `booming_tuxedo/b2b-domain-intelligence-enricher`, and pass:

```json
{
  "domains": ["{{1.domain}}"],
  "maxSubpagesPerDomain": 3,
  "checkHiringSignals": true,
  "checkShopifyCatalog": true
}
```

### Apify MCP Server / AI Agents (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with this Actor enabled (`booming_tuxedo/b2b-domain-intelligence-enricher`), then prompt your agent:

> "Enrich `linear.app`, `vercel.com`, and `posthog.com` using `b2b-domain-intelligence-enricher` with `checkHiringSignals: true`, and summarize each company's email provider, deliverability score, tech stack, and open role count."

---

## Pricing & Free-Tier Math

This Actor uses transparent **Pay-Per-Event (PPE)** billing — no proxy add-ons and no surprise per-page or headless-browser compute surcharges:

- **Event:** `domain-enriched` — **`$0.005` per enriched domain (`$5.00 / 1,000 domains`)**
- **Unreachable / invalid domains:** **`$0.00`** (never charged)
- **Apify Free Plan (`$5/month` credit):** Enrich up to **~1,000 B2B domains per month for $0**

---

## FAQ

**1. Do I need Apify Residential Proxies to run this Actor?**
No. It uses lightweight direct HTTP fetches, native Node.js DNS (`MX`/`TXT`) resolution, and official public ATS/Shopify JSON endpoints with zero proxy cost.

**2. Am I charged extra when `maxSubpagesPerDomain` is set to 6?**
No. Pricing is strictly flat per successfully enriched domain (`status: "enriched"` or `"dns_only"`), regardless of how many subpages are checked.

**3. How does Cloudflare email decoding work?**
Many B2B sites obfuscate contact emails using Cloudflare's `/cdn-cgi/l/email-protection` `data-cfemail` hex encoding. This Actor automatically decodes those hex payloads and returns clean plain-text emails in `primaryEmail` and `emails`.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** — Live jobs from Greenhouse, Ashby, Lever & SmartRecruiters (`$4/1k`)
- **[Shopify Store Catalog & App-Stack Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** — Catalog, pricing, discounts, stock rate & 25+ apps (`$4/1k`)
- **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** — 10-K/10-Q/8-K filings + US-GAAP XBRL financials (`$5/1k`)
- **[Technical SEO & Broken-Link Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** — 0–100 SEO score, schema & live broken links (`$5/1k`)
- **Free n8n Templates on GitHub:** [r00texploit/apify-b2b-intelligence-suite](https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n)
