# Apify Zero-Proxy B2B Intelligence Suite

Ten fast, zero-proxy, zero-CAPTCHA B2B data Actors built for **Apify Store**, **n8n**, **Make**, **Clay**, and **AI Agents (Apify MCP Server)** — with transparent flat Pay-Per-Event pricing (`$4–$10 / 1,000 items`, covered by Apify's free `$5/month` credit tier).

## Live Wave 1 Actors (5)

| Actor | Pricing | What It Extracts |
| :--- | :--- | :--- |
| **[B2B Company & Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** | `$5 / 1k domains` | Same-domain emails (incl. Cloudflare `data-cfemail` decode), socials, live MX/SPF/DMARC deliverability score, 38+ tech-stack tools, live ATS open-job counts & Shopify catalog stats. |
| **[ATS Jobs Scraper & API](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** | `$4 / 1k jobs` | Live open roles straight from official Greenhouse, Ashby, Lever & SmartRecruiters JSON APIs with keyword/location/remote filters and compensation. |
| **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** | `$5 / 1k filings` | Official `10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A` & Form 4 filings + latest US-GAAP XBRL Revenue, Net Income, Assets & Cash by ticker/CIK. |
| **[Shopify Store Scraper](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** | `$4 / 1k stores` | Public product/variant/collection counts, price distribution, discount %, in-stock ratio, top vendors & 25+ installed Shopify apps. |
| **[Technical SEO Audit & Broken Link Checker](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** | `$5 / 1k URLs` | Deterministic `0–100` SEO health score across meta tags, headings, canonicals, JSON-LD schema, `robots.txt`/`sitemap.xml`, missing `alt` attributes & live outgoing broken-link checks. |

## Live Wave 2 Actors (5)

| Actor | Pricing | What It Extracts |
| :--- | :--- | :--- |
| **[GLEIF LEI Lookup & Global Company Registry Enricher](https://apify.com/booming_tuxedo/gleif-lei-registry-enricher)** | `$5 / 1k LEI records` | Official ISO 17442 global corporate LEI lookup & legal-name search with legal/HQ addresses, registry authority IDs, legal form codes, entity vs registration status & renewal dates. |
| **[US Federal Contract Awards & Incumbent Intelligence](https://apify.com/booming_tuxedo/us-federal-contract-award-intel)** | `$6 / 1k awards` | Official USAspending.gov v2 federal prime contracts (Types A–D), incumbent vendors, awarding agencies, signed USD award totals, NAICS/PSC codes & performance windows. |
| **[npm & PyPI Package Release and Dependency Metadata](https://apify.com/booming_tuxedo/npm-pypi-package-metadata-intel)** | `$5 / 1k versions` | Official npm Registry & PyPI JSON release metadata: resolved versions, declared licenses, Node/Python runtime constraints, dependency counts, deprecations, yanked flags & upload timestamps. |
| **[SaaS Vendor Status & Incident Snapshot Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor)** | `$10 / 1k snapshots` | Real-time vendor uptime, degraded leaf components, unresolved incidents & scheduled maintenance across 18 verified public Statuspage v2 feeds (GitHub, Cloudflare, Atlassian, Vercel, Snowflake, Twilio & more). |
| **[ClinicalTrials.gov Sponsor Portfolio & Study Status Intel](https://apify.com/booming_tuxedo/clinical-trial-sponsor-registry-intel)** | `$6 / 1k studies` | Official ClinicalTrials.gov v2 sponsor portfolios, lead-sponsor exact matching, recruiting statuses, pipe-joined phases & update dates with strict public-registry-only fields. |

## Ready-to-Import n8n Workflow Templates

Drop-in JSON workflows using only built-in n8n nodes (**HTTP Request**, **Code**, **Filter**, **Google Sheets**, **Slack**) — zero community nodes required:

- [`templates/n8n/b2b-lead-enrichment-pipeline.json`](./templates/n8n/b2b-lead-enrichment-pipeline.json) — Domain Enrichment + High-Intent ATS Hiring Slack Digest
- [`templates/n8n/shopify-competitor-monitor.json`](./templates/n8n/shopify-competitor-monitor.json) — Daily Shopify Competitor Pricing, Promo & App-Stack Monitor
- [`templates/n8n/sec-edgar-filing-alerts.json`](./templates/n8n/sec-edgar-filing-alerts.json) — Weekday SEC EDGAR 10-K/10-Q/8-K & XBRL Slack Alerts
- [`templates/n8n/saas-vendor-outage-slack-alerts.json`](./templates/n8n/saas-vendor-outage-slack-alerts.json) — 15-Minute SaaS Vendor Outage & Incident Slack Alerts
- [`templates/n8n/federal-contract-incumbent-tracker.json`](./templates/n8n/federal-contract-incumbent-tracker.json) — Weekly US Federal Contract Awards & Incumbent Google Sheets Tracker
- See [`templates/n8n/README.md`](./templates/n8n/README.md) for the 3-minute setup guide.

## Architecture & Testing

- Full Wave 2 technical specification: [`docs/wave2-technical-architecture.md`](./docs/wave2-technical-architecture.md)
- Run Wave 2 unit, fixture-replay, and live-API tests: `node --test tests/wave2.test.mjs`
