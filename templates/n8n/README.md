# Ready-to-Import n8n Templates — B2B Intelligence Suite

Five plug-and-play n8n workflows powered by zero-proxy, Pay-Per-Event Apify Actors. No community nodes required — every template uses built-in n8n **HTTP Request**, **Code**, **Filter**, **Google Sheets**, and **Slack** nodes.

> **Free-tier friendly:** Apify's free plan includes **$5/month in platform credit** — enough for ~1,000 enriched B2B domains, ~1,250 Shopify store snapshots, ~1,000 SEC EDGAR filings, ~830 federal contract awards, or 500 vendor uptime snapshots every month at $0.

---

## Included Workflows

| Template | Apify Actor(s) Used | What It Does | Est. Cost |
| :--- | :--- | :--- | :--- |
| [`b2b-lead-enrichment-pipeline.json`](./b2b-lead-enrichment-pipeline.json) | [B2B Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) + [Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) | Enriches a list of company domains (emails, MX/SPF/DMARC score, 38+ tech stack tools, ATS status), logs all accounts to Google Sheets, filters high-intent hiring accounts, fetches live Greenhouse/Ashby/Lever/SmartRecruiters roles, and posts a Slack digest. | $5/1k domains + $4/1k jobs |
| [`shopify-competitor-monitor.json`](./shopify-competitor-monitor.json) | [Shopify Store Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) | Runs daily at 08:00 UTC across competitor Shopify stores, logs catalog/pricing/stock/app-stack snapshots to Google Sheets, and alerts Slack on >=20% discounting or <=75% in-stock ratio. | $4/1k stores |
| [`sec-edgar-filing-alerts.json`](./sec-edgar-filing-alerts.json) | [SEC EDGAR Filings & XBRL API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) | Runs twice per weekday (13:00 & 21:00 UTC), pulls recent `10-K`, `10-Q`, and `8-K` filings plus latest XBRL Revenue & Net Income, logs to Google Sheets, and posts SEC Archives alerts to Slack. | $5/1k filings |
| [`saas-vendor-outage-slack-alerts.json`](./saas-vendor-outage-slack-alerts.json) | [SaaS Vendor Status Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor) | Polls your critical SaaS vendors (GitHub, Cloudflare, Atlassian, Vercel, Twilio, Snowflake, etc.) every 15 minutes and alerts Slack immediately on any degraded components or unresolved incidents. | $10/1k snapshots |
| [`federal-contract-incumbent-tracker.json`](./federal-contract-incumbent-tracker.json) | [US Federal Contract Award Intel](https://apify.com/booming_tuxedo/us-federal-contract-award-intel) | Runs every Monday across your target NAICS codes (`541511`, `541512`, `518210`) and upserts federal prime contract awards into Google Sheets by deterministic `rowId`. | $6/1k awards |

---

## 3-Minute Setup

1. **Get an Apify API token** (free account includes $5/mo credit):
   - Go to **Apify Console -> Settings -> API & Integrations** and copy your Personal API token.
2. **Import a workflow into n8n:**
   - Open your n8n instance -> **Workflows -> Add workflow -> `...` menu -> Import from File** and select any `.json` file in this folder.
3. **Configure credentials & inputs:**
   - Open each **HTTP Request (`Apify: ...`)** node and replace `YOUR_APIFY_TOKEN` in the `Authorization` header (`Bearer YOUR_APIFY_TOKEN`).
   - Edit the first **Code** node to set your own domains, vendors, NAICS codes, or stock tickers.
   - Connect your **Google Sheets** (`YOUR_GOOGLE_SHEET_ID`, tab `Sheet1`) and **Slack** (`YOUR_SLACK_CHANNEL_ID`) credentials.
4. **Test & activate:**
   - Click **Test workflow** to run once with the built-in sample inputs, then toggle **Active** for scheduled templates.
