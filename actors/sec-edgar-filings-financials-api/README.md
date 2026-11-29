# SEC EDGAR Filings & XBRL Financials API (10-K, 10-Q, 8-K)

Extract structured US SEC filings (`10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A`, `4`, and more) alongside latest official **US-GAAP XBRL Revenue, Net Income, Total Assets, and Cash** directly from official `data.sec.gov` public JSON APIs — **no scraping, no proxies, no API keys required** — at **`$5 / 1,000 filings`** (`$0.005/filing`).

Built for equity research pipelines, compliance alerts, n8n/Make automations, and financial AI agents via Apify MCP.

---

## Output Fields per Filing

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Company Metadata** | `ticker`, `cik`, `companyName`, `sicDescription`, `exchange` | Normalized stock ticker, zero-padded 10-digit SEC CIK, legal entity name, SIC industry classification, and primary exchange. |
| **Filing Details** | `form`, `filingDate`, `reportDate`, `accessionNumber`, `primaryDocDescription`, `documentUrl` | Official SEC form type, filing/period dates, accession number, primary document description, and direct clickable `sec.gov/Archives/edgar/data/...` URL. |
| **Latest US-GAAP XBRL Financials** *(when `includeKeyFinancials: true`)* | `latestRevenueUsd`, `latestRevenuePeriodEnd`, `latestNetIncomeUsd`, `latestAssetsUsd`, `latestCashUsd` | Most recent reported USD figures from official SEC `companyfacts` XBRL tags (`Revenues` / `RevenueFromContractWithCustomerExcludingAssessedTax`, `NetIncomeLoss`, `Assets`, `CashAndCashEquivalentsAtCarryingValue`). |

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `tickers` *(required)* | `string[]` | `["AAPL", "MSFT", "NVDA"]` | US public stock tickers (e.g., `AAPL`, `TSLA`) or numeric SEC CIKs (e.g., `320193`). |
| `formTypes` | `string[]` | `["10-K", "10-Q", "8-K"]` | SEC form types to include (`10-K`, `10-Q`, `8-K`, `S-1`, `DEF 14A`, `4`, etc.). Leave empty (`[]`) to include all forms. |
| `maxFilingsPerCompany` | `integer` (`1–100`) | `5` | Maximum number of most recent matching filings returned per ticker/CIK. |
| `includeKeyFinancials` | `boolean` | `true` | Fetches official SEC XBRL `companyfacts` JSON to attach latest Revenue, Net Income, Assets, and Cash to each row. |

---

## Quickstart Integrations

### cURL (Synchronous JSON Response)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~sec-edgar-filings-financials-api/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tickers": ["AAPL", "MSFT", "NVDA"],
    "formTypes": ["10-K", "10-Q", "8-K"],
    "maxFilingsPerCompany": 5,
    "includeKeyFinancials": true
  }'
```

### n8n

Import our ready-to-run workflow JSON (Weekday Market Schedule -> SEC EDGAR Filings & XBRL -> Google Sheets + Slack Alerts) from GitHub:
[`templates/n8n/sec-edgar-filing-alerts.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/sec-edgar-filing-alerts.json)

Or configure a standard **HTTP Request** node:
- **Method:** `POST`
- **URL:** `https://api.apify.com/v2/acts/booming_tuxedo~sec-edgar-filings-financials-api/run-sync-get-dataset-items`
- **Header:** `Authorization: Bearer YOUR_APIFY_TOKEN`
- **JSON Body:**
  ```json
  {
    "tickers": ["AAPL", "MSFT", "NVDA"],
    "formTypes": ["10-K", "10-Q", "8-K"],
    "maxFilingsPerCompany": 5,
    "includeKeyFinancials": true
  }
  ```

### Make (Integromat)

Add an **Apify -> Run an Actor** module for `booming_tuxedo/sec-edgar-filings-financials-api` with:

```json
{
  "tickers": ["{{1.ticker}}"],
  "formTypes": ["8-K", "10-K"],
  "maxFilingsPerCompany": 3,
  "includeKeyFinancials": true
}
```

### Apify MCP Server / AI Agents (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/sec-edgar-filings-financials-api` enabled, then prompt your agent:

> "Pull the latest `10-K` and `10-Q` filings and XBRL Revenue, Net Income, Assets, and Cash for `AAPL`, `MSFT`, and `NVDA` using `sec-edgar-filings-financials-api`, and build a comparison table with clickable SEC document URLs."

---

## Pricing & Free-Tier Math

Flat **Pay-Per-Event (PPE)** pricing with zero proxy charges:

- **Event:** `filing-extracted` — **`$0.005` per filing row (`$5.00 / 1,000 filings`)**
- **Unknown tickers / zero matching filings:** **`$0.00`**
- **Apify Free Plan (`$5/month` credit):** Pull up to **~1,000 SEC filings with XBRL financials per month for $0**

---

## FAQ

**1. Where does the data come from, and is it compliant with SEC rate limits?**
All data is fetched directly from official US SEC endpoints (`www.sec.gov/files/company_tickers.json`, `data.sec.gov/submissions/`, and `data.sec.gov/api/xbrl/companyfacts/`) with a compliant descriptive `User-Agent` header and built-in pacing well under the SEC's 10 requests/second fair-access limit.

**2. Can I query companies that don't have a standard ticker, or filter for insider trading / proxy statements?**
Yes. You can pass numeric SEC CIKs directly in `tickers`, and pass any SEC form type in `formTypes` (such as `["4"]` for Form 4 insider filings, `["DEF 14A"]` for proxy statements, or `["S-1"]` for IPO registrations) — or leave `formTypes` empty to retrieve all recent forms.

**3. Why is `latestRevenueUsd` occasionally `null` for some companies?**
Some financial institutions, REITs, or foreign private issuers report under IFRS or specialized US-GAAP revenue tags rather than the standard commercial revenue tags. When `includeKeyFinancials` is `true`, standard US-GAAP tags are mapped automatically and missing tags return `null` cleanly.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[B2B Domain & Company Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** — Emails, socials, MX/SPF/DMARC, 38+ tech tools & ATS detection (`$5/1k`)
- **[Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** — Live jobs from Greenhouse, Ashby, Lever & SmartRecruiters (`$4/1k`)
- **[Shopify Store Catalog & App-Stack Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** — Catalog, pricing, discounts, stock rate & 25+ apps (`$4/1k`)
- **[Technical SEO & Broken-Link Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** — 0–100 SEO score, schema & live broken links (`$5/1k`)
- **Free n8n Templates on GitHub:** [r00texploit/apify-b2b-intelligence-suite](https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n)
