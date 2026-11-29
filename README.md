# Apify Zero-Proxy B2B Intelligence Suite

Five fast, zero-proxy, zero-CAPTCHA B2B data Actors built for **Apify Store**, **n8n**, **Make**, **Clay**, and **AI Agents (Apify MCP Server)** — with transparent flat Pay-Per-Event pricing (`$4–$5 / 1,000 items`, covered by Apify's free `$5/month` credit tier).

## Live Wave 1 Actors

| Actor | Pricing | What It Extracts |
| :--- | :--- | :--- |
| **[B2B Company & Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** | `$5 / 1k domains` | Same-domain emails (incl. Cloudflare `data-cfemail` decode), socials, live MX/SPF/DMARC deliverability score, 38+ tech-stack tools, live ATS open-job counts & Shopify catalog stats. |
| **[ATS Jobs Scraper & API](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** | `$4 / 1k jobs` | Live open roles straight from official Greenhouse, Ashby, Lever & SmartRecruiters JSON APIs with keyword/location/remote filters and compensation. |
| **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** | `$5 / 1k filings` | Official `10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A` & Form 4 filings + latest US-GAAP XBRL Revenue, Net Income, Assets & Cash by ticker/CIK. |
| **[Shopify Store Scraper](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** | `$4 / 1k stores` | Public product/variant/collection counts, price distribution, discount %, in-stock ratio, top vendors & 25+ installed Shopify apps. |
| **[Technical SEO Audit & Broken Link Checker](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** | `$5 / 1k URLs` | Deterministic `0–100` SEO health score across meta tags, headings, canonicals, JSON-LD schema, `robots.txt`/`sitemap.xml`, missing `alt` attributes & live outgoing broken-link checks. |

## Ready-to-Import n8n Workflow Templates

Drop-in JSON workflows using only built-in n8n nodes (**HTTP Request**, **Code**, **Filter**, **Google Sheets**, **Slack**) — zero community nodes required:

- [`templates/n8n/b2b-lead-enrichment-pipeline.json`](./templates/n8n/b2b-lead-enrichment-pipeline.json) — Domain Enrichment + High-Intent ATS Hiring Slack Digest
- [`templates/n8n/shopify-competitor-monitor.json`](./templates/n8n/shopify-competitor-monitor.json) — Daily Shopify Competitor Pricing, Promo & App-Stack Monitor
- [`templates/n8n/sec-edgar-filing-alerts.json`](./templates/n8n/sec-edgar-filing-alerts.json) — Weekday SEC EDGAR 10-K/10-Q/8-K & XBRL Slack Alerts
- See [`templates/n8n/README.md`](./templates/n8n/README.md) for the 3-minute setup guide.

## Wave 2 Roadmap

See [`docs/wave2-technical-architecture.md`](./docs/wave2-technical-architecture.md) for the verified technical spec of our next 5 keyless, zero-proxy B2B Actors (GLEIF LEI Registry, USAspending Federal Contracts, npm/PyPI Package Intel, SaaS Status Monitor, and ClinicalTrials.gov Sponsor Registry).
