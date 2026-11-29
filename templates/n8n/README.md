# Ready-to-Import n8n Templates — B2B Intelligence Suite

Three plug-and-play n8n workflows powered by zero-proxy, Pay-Per-Event Apify Actors. No community nodes required — every template uses built-in n8n **HTTP Request**, **Code**, **Filter**, **Google Sheets**, and **Slack** nodes.

> **Free-tier friendly:** Apify's free plan includes **$5/month in platform credit** — enough for ~1,000 enriched B2B domains, ~1,250 Shopify store snapshots, or ~1,000 SEC EDGAR filings every month at $0.

---

## Included Workflows

| Template | Apify Actor(s) Used | What It Does | Est. Cost |
| :--- | :--- | :--- | :--- |
| [`b2b-lead-enrichment-pipeline.json`](./b2b-lead-enrichment-pipeline.json) | [B2B Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) + [Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) | Enriches a list of company domains (emails, MX/SPF/DMARC score, 38+ tech stack tools, ATS status), logs all accounts to Google Sheets, filters high-intent hiring accounts (`openJobsCount > 0` & `emailReadinessScore >= 60`), fetches their live Greenhouse/Ashby/Lever/SmartRecruiters roles, and sends a Slack sales-signal digest. | $5/1k domains + $4/1k jobs |
| [`shopify-competitor-monitor.json`](./shopify-competitor-monitor.json) | [Shopify Store Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) | Runs daily at 08:00 UTC across your competitor Shopify stores, logs catalog/pricing/stock/app-stack snapshots to Google Sheets, and alerts Slack whenever a store discounts >=20% of its catalog or drops <=75% in-stock. | $4/1k stores |
| [`sec-edgar-filing-alerts.json`](./sec-edgar-filing-alerts.json) | [SEC EDGAR Filings & XBRL API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) | Runs twice per weekday (13:00 & 21:00 UTC), pulls recent `10-K`, `10-Q`, and `8-K` filings plus latest XBRL Revenue & Net Income for your ticker watchlist, logs filings to Google Sheets, and posts clickable SEC Archives alerts to Slack. | $5/1k filings |

---

## 3-Minute Setup

1. **Get an Apify API token** (free account includes $5/mo credit):
   - Go to **Apify Console -> Settings -> API & Integrations** and copy your Personal API token.
2. **Import a workflow into n8n:**
   - Open your n8n instance -> **Workflows -> Add workflow -> `...` menu -> Import from File** and select any `.json` file in this folder.
3. **Configure credentials & inputs:**
   - Open each **HTTP Request (`Apify: ...`)** node and replace `YOUR_APIFY_TOKEN` in the `Authorization` header (`Bearer YOUR_APIFY_TOKEN`). *(Production tip: store the token in an n8n Header Auth credential instead of plain text.)*
   - Edit the first **Code** node to set your own domains, Shopify competitor URLs, or stock tickers.
   - Connect your **Google Sheets** (`YOUR_GOOGLE_SHEET_ID`, tab `Sheet1`) and **Slack** (`YOUR_SLACK_CHANNEL_ID`) credentials, or disable either output node if you only need one.
4. **Test & activate:**
   - Click **Test workflow** to run once with the built-in sample inputs, verify your sheet rows and Slack alert, then toggle **Active** for scheduled templates.

---

## Notes & Customization

- **Sync timeout:** Each HTTP Request node calls Apify's `/run-sync-get-dataset-items` endpoint with a `180000ms` (3-minute) timeout. For batches over ~150 domains or stores, split inputs with n8n's **Loop Over Items (Split in Batches)** node (e.g., 50 items per batch).
- **MCP / AI Agent usage:** All 5 Actors in this suite also work natively via the [Apify MCP Server](https://mcp.apify.com) if you prefer connecting them directly to Claude, Cursor, or an n8n AI Agent node.
