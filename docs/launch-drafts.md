# Zero-Cost Launch & Seeding Drafts (Wave 1 — Apify B2B Intelligence Suite)

> **Pre-Flight Growth Checklist (Do Before Posting Externally):**
> 1. **Rename `booming_tuxedo`** to your chosen studio handle (e.g., `signalforge` or `openfeed_labs`) *before* publishing Reddit/Dev.to links, and update the Apify URLs in `templates/n8n/*.json` + these drafts accordingly.
> 2. **Commit `templates/n8n/`** to `https://github.com/r00texploit/apify-b2b-intelligence-suite` first so every external link lands on live, importable JSON files.
> 3. **Space posts over 48–72 hours** (Day 1: Apify Discord `#showcase` + `r/n8n`; Day 2: `r/webscraping`; Day 3: Dev.to + IndieHackers) so you can reply to every comment within 15 minutes and capture Wave 2 feature requests.

---

## 1. Apify Discord — `#showcase` Post

**Copy:**

Hey everyone 👋 Just shipped my first 5-Actor **B2B & Financial Intelligence Suite** on Apify Store — all built with **zero proxies and zero headless browsers** (lightweight HTTP + official public JSON APIs), flat Pay-Per-Event pricing, and MCP/n8n support out of the box:

1. **B2B Domain & Company Enricher** (`$5 / 1k domains`, unreachable domains free)
   Emails (including Cloudflare `data-cfemail` decode), socials, live MX/SPF/DMARC deliverability score, 38+ tech stack signals, live ATS open-job counts & Shopify catalog stats in one call.
   https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher

2. **Direct ATS Jobs Feed** (`$4 / 1k jobs`)
   Pulls live open roles directly from official Greenhouse, Ashby, Lever & SmartRecruiters JSON APIs with keyword/location/remote filters and compensation.
   https://apify.com/booming_tuxedo/direct-ats-jobs-feed

3. **SEC EDGAR Filings & XBRL Financials API** (`$5 / 1k filings`)
   Clean `10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A` filings + latest XBRL Revenue, Net Income, Assets & Cash by ticker or CIK directly from official SEC JSON APIs.
   https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api

4. **Shopify Store Catalog & App-Stack Intel** (`$4 / 1k stores`)
   Catalog/variant counts, min/avg/max pricing, discount %, in-stock %, and 25+ installed Shopify apps (Klaviyo, Yotpo, Recharge, Triple Whale, etc.).
   https://apify.com/booming_tuxedo/shopify-store-catalog-intel

5. **Technical SEO & Broken-Link Auditor** (`$5 / 1k URLs`)
   0–100 health score, title/meta/canonical/H1/OG/JSON-LD checks, `robots.txt` & sitemap discovery, and concurrent broken-link detection.
   https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor

Also put together **3 ready-to-import n8n workflow JSONs** (B2B lead enrichment + hiring alerts, daily Shopify competitor monitor, SEC EDGAR Slack alerts) on GitHub:
https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n

Would love feedback from other builders here — especially any edge-case domains/stores that break detection or ATS platforms worth adding next (thinking Workday / Breezy / BambooHR). Happy to share how the PPE billing and zero-proxy parsers are structured if helpful!

---

## 2. `r/n8n` Post (Lead with Free GitHub n8n Templates)

**Title:**
I built 3 free, ready-to-import n8n workflows for B2B lead enrichment, Shopify competitor monitoring, and SEC filing alerts (no community nodes, ~$0 on free tier)

**Body:**
I got tired of chaining 4 different $99+/mo tools (or fighting flaky headless browser nodes) for basic B2B data workflows in n8n, so I built 3 drop-in workflow JSON templates that run using only built-in **HTTP Request, Code, Filter, Google Sheets, and Slack** nodes.

Repo with the importable JSON files + 3-minute setup README:
https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n

### What's in the repo

1. **B2B Lead Enrichment + Live Hiring-Intent Pipeline (`b2b-lead-enrichment-pipeline.json`)**
   - Takes a list of company domains (`linear.app`, `basecamp.com`, etc.)
   - Enriches emails, socials, live MX/SPF/DMARC deliverability score, 38+ tech stack tools, and ATS status -> logs everything to Google Sheets
   - Filters for high-intent accounts (`openJobsCount > 0` AND `emailReadinessScore >= 60`)
   - Pulls their live open roles directly from Greenhouse / Ashby / Lever / SmartRecruiters APIs and posts a grouped Slack digest with role titles, locations, compensation, and apply links

2. **Daily Shopify Competitor Monitor (`shopify-competitor-monitor.json`)**
   - Runs daily at 08:00 UTC across your competitor Shopify domains
   - Logs product/variant counts, avg price, % discounted, % in-stock, and 25+ installed apps (Klaviyo, Yotpo, Recharge, etc.) to Google Sheets for historical tracking
   - Fires a Slack alert whenever a competitor puts >=20% of their catalog on sale or drops <=75% in-stock

3. **SEC EDGAR 10-K / 10-Q / 8-K Filing Alerts (`sec-edgar-filing-alerts.json`)**
   - Runs twice per weekday (pre-market & post-close) for your stock ticker watchlist
   - Pulls recent SEC filings + latest XBRL Revenue and Net Income
   - Logs to Google Sheets and posts clickable SEC Archives links to Slack

### Transparent cost & disclosure
Full disclosure: I also built the underlying Apify Actors that these HTTP Request nodes call. They run zero-proxy on flat Pay-Per-Event pricing (`$4–$5 per 1,000` domains/stores/filings, unreachable targets are `$0`). Because Apify's free plan gives you **$5/month in free credit**, small-to-medium workflows (up to ~1,000 domains or ~1,250 Shopify store checks/month) run completely free — you just paste your Apify token into the HTTP Request header.

If anyone wants a template for a specific CRM destination (HubSpot, Pipedrive, Airtable, Notion) or a Technical SEO broken-link monitor template using the 5th Actor, drop a comment and I'll add the JSON to the repo.

---

## 3. `r/webscraping` Post (Lead with Zero-Proxy Public API Engineering)

**Title:**
You probably don't need residential proxies or Puppeteer for B2B data: 5 high-value datasets you can pull fast via pure HTTP & official public JSON endpoints

**Body:**
A lot of B2B scraping pipelines burn huge compute and proxy budgets spinning up Playwright/Puppeteer when the underlying data is either exposed through official public JSON APIs or lightweight static HTML/DNS queries.

Over the past week I built a 5-tool B2B data suite without a single proxy or headless browser, and I figured I'd share the exact extraction patterns that worked reliably at scale:

### 1. B2B Domain Enrichment (Static HTML + Native DNS)
- **Emails:** Fetching homepage + up to 3 high-signal paths (`/contact`, `/about`, `/careers`, `/team`) catches most public emails. Decoding Cloudflare's XOR-obfuscated `data-cfemail` hex strings in ~10 lines of JS recovers a surprising number of emails that naive regex scrapers miss.
- **Email Deliverability & Provider:** Instead of SMTP probing (which gets IPs blacklisted), native DNS `MX` + `TXT` lookups identify Google Workspace, M365, Proofpoint, Mimecast, Zoho, and Proton, and let you compute a deterministic SPF/DMARC readiness score in milliseconds.
- **Tech Stack:** Matching 38+ script/header/meta signatures directly on raw HTML gives fast detection (HubSpot, Segment, Klaviyo, Stripe, Next.js, Intercom, etc.) with zero JS execution.

### 2. Live Jobs via Direct ATS JSON APIs (Skip Job Aggregators)
Scraping Indeed/LinkedIn is an arms race against anti-bots and stale reposts. Instead, most tech/growth companies host career pages on ATS providers that expose clean, unauthenticated public JSON feeds:
- **Greenhouse:** `boards-api.greenhouse.io/v1/boards/{slug}/jobs`
- **Lever:** `api.lever.co/v0/postings/{slug}`
- **Ashby:** `api.ashbyhq.com/posting-api/job-board/{slug}`
- **SmartRecruiters:** `api.smartrecruiters.com/v1/companies/{slug}/postings`
Auto-detecting the ATS slug from a company's domain/careers link gives you live, canonical roles with compensation fields and zero anti-bot friction.

### 3. US Public Financials via Official SEC EDGAR JSON + XBRL
Instead of parsing raw HTML filings, SEC's `data.sec.gov` exposes structured JSON for both filing history (`submissions/CIK{cik}.json`) and full US-GAAP XBRL financials (`api/xbrl/companyfacts/CIK{cik}.json`). Just set a compliant descriptive `User-Agent` header and respect their 10 req/sec rate limit — no API key, no proxies.

### 4. Shopify Catalog & App Intelligence
Most Shopify storefronts expose `/products.json?limit=250` publicly. From that single JSON response plus one homepage HTML fetch, you get product/variant counts, min/median/avg/max pricing, discount % (`compare_at_price > price`), in-stock ratio (`available`), vendors/categories, and 25+ installed Shopify apps via script-src fingerprinting.

### 5. Bulk Technical SEO & Broken-Link Checks
Headless browsers are overkill for auditing `<title>`, meta descriptions, canonicals, `robots` noindex tags, H1/H2 structure, JSON-LD `@type` blocks, `robots.txt`, `sitemap.xml`, and outgoing 404s. Lightweight HTML parsing + bounded concurrent `HEAD` (with `GET` fallback for servers that reject `HEAD`) runs orders of magnitude faster and cheaper.

---

For anyone curious, I packaged these 5 parsers as Apify Actors (flat Pay-Per-Event at `$4–$5/1k`) along with free n8n workflow templates in this repo: https://github.com/r00texploit/apify-b2b-intelligence-suite

**Curious what other folks here rely on:** what other B2B or e-commerce datasets still have surprisingly clean public JSON endpoints that people over-engineer with headless browsers?

---

## 4. Dev.to / IndieHackers Short Launch Post

**Title:**
How I Built a 5-Tool Zero-Proxy B2B Data Suite for n8n & AI Agents (MCP)

**Tags (Dev.to):** `#n8n`, `#automation`, `#webdev`, `#ai` *(IndieHackers: Product Launch / APIs / No-Code)*

**Body:**
Most B2B data workflows break in one of two ways: either you pay $150–$500/month for rigid enrichment SaaS seats, or you wire up brittle headless-browser scrapers that time out, burn proxy bandwidth, and charge surprise compute overages.

So I built a **5-Actor B2B Intelligence Suite** on Apify designed around three constraints:
1. **Zero proxies & zero headless browsers** — fast HTTP, native DNS, and official public JSON APIs only.
2. **Flat Pay-Per-Event pricing** — `$4 to $5 per 1,000 items` (and unreachable targets cost `$0`), so small teams fit comfortably inside Apify's free `$5/month` credit tier.
3. **Automation & AI-Agent native** — every tool works via a single sync HTTP call (for **n8n**, **Make**, **Clay**, **Zapier**) AND directly inside Claude/Cursor via the **Apify MCP Server**.

### The 5 Live Tools

| Tool | What It Extracts | Pricing |
| :--- | :--- | :--- |
| **[B2B Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** | Emails (incl. Cloudflare decode), socials, MX/SPF/DMARC deliverability score, 38+ tech stack tools, live ATS jobs & Shopify stats | $5 / 1k domains |
| **[Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** | Live open roles from official Greenhouse, Ashby, Lever & SmartRecruiters APIs with keyword/remote filters & compensation | $4 / 1k jobs |
| **[SEC EDGAR Filings & XBRL API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** | `10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A` filings + latest XBRL Revenue, Net Income, Assets & Cash by ticker/CIK | $5 / 1k filings |
| **[Shopify Store Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** | Product/variant counts, pricing stats, discount %, in-stock %, and 25+ installed Shopify apps | $4 / 1k stores |
| **[Technical SEO & Broken-Link Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** | 0–100 health score, meta/H1/canonical/JSON-LD checks, `robots.txt`/sitemap & concurrent broken-link detection | $5 / 1k URLs |

### 30-Second Quickstart (cURL or n8n)

Call any Actor synchronously and get clean JSON rows back in one request:

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~b2b-domain-intelligence-enricher/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "domains": ["apify.com", "linear.app", "basecamp.com"],
    "checkHiringSignals": true,
    "checkShopifyCatalog": true
  }'
```

Prefer no-code? Grab the **3 free ready-to-import n8n workflow JSON templates** (B2B Lead Enrichment + Hiring Alerts, Daily Shopify Competitor Monitor, and SEC EDGAR Filing Alerts) here:
https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n

### Looking for my first 20–50 builders to stress-test it
If you run growth ops, e-commerce analytics, recruiting pipelines, or AI agents — try any of the 5 tools with Apify's free `$5` monthly credit and tell me what broke or what dataset you want in Wave 2. Drop a comment with a domain, workflow bottleneck, or feature request and I'll reply directly!
