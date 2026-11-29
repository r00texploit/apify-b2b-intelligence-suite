# US Federal Contract Awards & Incumbent Intelligence

Extract official US federal prime contract awards (**Types A, B, C, D**), incumbent vendors, awarding agencies, NAICS/PSC classifications, total award amounts, and contract performance windows directly from the official **USAspending.gov v2 API** — **zero proxies, zero API keys** — at **`$6 / 1,000 awards`** (`$0.006/award`).

Built for GovCon capture teams, B2G outbound sales, incumbent tracking, n8n/Make pipelines, and AI research agents via Apify MCP.

---

## Output Fields per Contract Award

Every row contains flat top-level scalars (`null` where absent) and a stable `rowId` (`usaspending:<awardKey>`) for idempotent downstream upserts.

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Envelope** | `schemaVersion`, `rowId`, `sourceUrl`, `observedAt`, `status` | Contract version (`1`), deterministic `usaspending:<awardKey>` key, canonical USAspending v2 endpoint, UTC timestamp, and `"ok"`. |
| **Award Identifiers** | `awardKey`, `internalId`, `awardId`, `contractAwardType` | Official `generated_internal_id`, decimal `internal_id`, federal Award ID, and contract type (Definitive Contract, Delivery Order, Purchase Order, BPA Call). |
| **Vendor & Agency** | `recipientName`, `awardAmountUsd`, `awardingAgency`, `awardingSubAgency` | Prime contractor legal name, signed USD decimal string with 2 fractional digits (source award-level total), awarding department, and sub-agency. |
| **Window & Scope** | `startDate`, `endDate`, `description`, `naicsCode`, `pscCode` | Contract start/end dates (`YYYY-MM-DD`), award description (capped at 1,000 chars), NAICS industry code, and Federal PSC code. |

Run-level diagnostics and pagination status are saved to Key-Value Store `RUN_SUMMARY`.

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `startDate` *(required)* | `string` (`YYYY-MM-DD`) | `"2025-10-01"` | Inclusive start date of the USAspending search activity window (earliest `2007-10-01`). |
| `endDate` *(required)* | `string` (`YYYY-MM-DD`) | `"2025-10-31"` | Inclusive end date (`1–366` days inclusive from `startDate`). |
| `naicsCodes` | `string[]` (max 20) | `["54"]` | Optional 2–6 digit NAICS prefixes (e.g., `54`, `541511`, `518210`). Leave empty for all industries. |
| `sortBy` | `enum` (`amount` \| `startDate`) | `"amount"` | Sort descending by Award Amount or Start Date. |
| `maxRows` | `integer` (`1–1000`) | `250` | Maximum unique contract award rows emitted. |
| `requestTimeoutMs` | `integer` (`2000–15000`) | `8000` | Per-request timeout through completion of body read. |

---

## Quickstart Integrations

### cURL (Synchronous JSON)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~us-federal-contract-award-intel/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "startDate": "2025-10-01",
    "endDate": "2025-10-31",
    "naicsCodes": ["541511", "541512"],
    "sortBy": "amount",
    "maxRows": 50
  }'
```

### n8n

Import our ready-to-run workflow JSON (Weekly Federal Contract Incumbent Tracker -> Google Sheets + Slack) from GitHub:
[`templates/n8n/federal-contract-incumbent-tracker.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/federal-contract-incumbent-tracker.json)

### Apify MCP Server (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/us-federal-contract-award-intel` enabled:

> "Find the top 25 largest US federal IT contract awards under NAICS `5415` active in October 2025 and summarize the top incumbent vendors and agencies."

---

## Pricing, Quotas & Pacing

- **Pay-Per-Event (`contract-award`):** **`$0.006` per unique contract award (`$6.00 / 1,000 awards`)** — platform usage included, zero proxies.
- **Empty windows / duplicates / errors:** **`$0.00`**.
- **Apify Free Plan (`$5/month` credit):** Pull up to **~830 federal contract awards/month for $0**. *(Note: post-run dataset reads can incur standard platform transfer charges.)*
- **Pacing policy:** Sequential cursor pagination capped at **30 requests/minute** and **20 pages (1,000 rows)** per run.

---

## FAQ

**1. Why can a returned contract have a `startDate` earlier than my `startDate` input?**
USAspending's `time_period` filter matches awards with federal spending/modification activity during your date window. `awardAmountUsd` represents the source award-level total value, not spending solely within the filter window.

**2. Why are `naicsCode` or `pscCode` sometimes `null`?**
Some legacy or multi-purpose federal contracts omit NAICS or PSC classification in USAspending's summary index. Missing classifications are preserved explicitly as `null`.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[GLEIF LEI Registry Enricher](https://apify.com/booming_tuxedo/gleif-lei-registry-enricher)** (`$5/1k`) · **[npm & PyPI Package Metadata](https://apify.com/booming_tuxedo/npm-pypi-package-metadata-intel)** (`$5/1k`) · **[SaaS Vendor Status Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor)** (`$10/1k`) · **[ClinicalTrials.gov Sponsor Intel](https://apify.com/booming_tuxedo/clinical-trial-sponsor-registry-intel)** (`$6/1k`)
- **Wave 1 Suite:** [Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) · [ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) · [SEC EDGAR API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) · [Shopify Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) · [Technical SEO Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)
