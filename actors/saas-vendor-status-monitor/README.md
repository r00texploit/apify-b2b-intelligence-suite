# SaaS Vendor Status & Incident Snapshot Monitor

Track real-time SaaS vendor uptime, degraded leaf components, unresolved incidents, and scheduled maintenance across **18 verified public Statuspage v2 feeds** — **zero proxies, zero API keys, zero HTML scraping** — at **`$10 / 1,000 vendor snapshots`** (`$0.010/snapshot`).

Built for SRE/DevOps dependency alerting, vendor SLA scorecards, n8n/Make Slack Pager alerts, and AI ops agents via Apify MCP.

---

## Curated Verified Origins (18 Vendors)

To guarantee strict TLS origin security and prevent SSRF/redirect abuse, only publisher-verified public Statuspage v2 origins are contacted:

`https://status.atlassian.com` · `https://www.githubstatus.com` · `https://www.cloudflarestatus.com` · `https://www.vercel-status.com` · `https://discordstatus.com` · `https://www.redditstatus.com` · `https://status.twilio.com` · `https://status.figma.com` · `https://status.npmjs.org` · `https://status.digitalocean.com` · `https://status.sentry.io` · `https://status.hashicorp.com` · `https://status.dropbox.com` · `https://status.snowflake.com` · `https://status.mongodb.com` · `https://status.hubspot.com` · `https://www.netlifystatus.com` · `https://status.render.com`

---

## Output Fields per Vendor Snapshot

Every row emits flat top-level scalar fields (`null` where absent). Use `rowId` (`statuspage:<pageId>`) for current-state upserts, or `(rowId, observedAt)` for append-only uptime history.

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Envelope** | `schemaVersion`, `rowId`, `sourceUrl`, `observedAt`, `status` | Contract version (`1`), `statuspage:<pageId>`, `/api/v2/summary.json` URL, UTC timestamp, and `"ok"`. |
| **Vendor Health** | `vendorKey`, `pageId`, `pageName`, `pageUrl`, `overallIndicator`, `overallDescription`, `pageUpdatedAt` | Stable vendor slug, Statuspage ID & title, configured HTTPS origin, overall indicator (`none`, `minor`, `major`, `critical`, `maintenance`), status summary, and page update timestamp. |
| **Component & Maintenance Counts** | `componentCount`, `affectedComponentCount`, `unresolvedIncidentCount`, `activeMaintenanceCount`, `scheduledMaintenanceCount` | Leaf component total (groups excluded), degraded/outage leaf count, unresolved incident count, and active/scheduled maintenance counts (`null` when `includeScheduledMaintenance: false`). |
| **Latest Unresolved Incident** | `latestIncidentId`, `latestIncidentName`, `latestIncidentImpact`, `latestIncidentUpdatedAt`, `latestIncidentUrl` | Most recently updated unresolved incident (by `updated_at` desc, `id` tie-breaker) with HTTPS-only link (never fetched). |

Failed reads are recorded in Key-Value Store `RUN_SUMMARY` and never emitted as healthy rows.

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `statusPageOrigins` *(required)* | `string[]` (`1–30`) | Atlassian, GitHub, Cloudflare, Vercel | Approved HTTPS Statuspage v2 origins (default port, no path/query/credentials). Unlisted origins are rejected before network I/O. |
| `includeScheduledMaintenance` | `boolean` | `true` | Populate `activeMaintenanceCount` and `scheduledMaintenanceCount` (emits `null` when `false`). |
| `maxRows` | `integer` (`1–30`) | `30` | Maximum vendor snapshots emitted per run. |
| `requestTimeoutMs` | `integer` (`2000–15000`) | `8000` | Per-request timeout through completion of body read. |

---

## Quickstart Integrations

### cURL (Synchronous JSON)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~saas-vendor-status-monitor/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "statusPageOrigins": [
      "https://status.atlassian.com",
      "https://www.githubstatus.com",
      "https://www.cloudflarestatus.com",
      "https://www.vercel-status.com"
    ],
    "includeScheduledMaintenance": true
  }'
```

### n8n

Import our ready-to-run workflow JSON (15-Min SaaS Outage Monitor -> Filter Degraded Vendors -> Slack Ops Alert) from GitHub:
[`templates/n8n/saas-vendor-outage-slack-alerts.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/saas-vendor-outage-slack-alerts.json)

### Apify MCP Server (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/saas-vendor-status-monitor` enabled:

> "Check live vendor status for GitHub, Cloudflare, Vercel, Twilio, and Snowflake using `saas-vendor-status-monitor` and flag any degraded components or active incidents."

---

## Pricing, Quotas & Pacing

- **Pay-Per-Event (`vendor-status`):** **`$0.010` per successful vendor snapshot (`$10.00 / 1,000 snapshots`)** — platform usage included, zero proxies.
- **Failed / unreachable origins:** **`$0.00`** (recorded in `RUN_SUMMARY` only).
- **Apify Free Plan (`$5/month` credit):** Poll **500 vendor snapshots/month for $0**. *(Note: each successful snapshot is billed even when unchanged; compare `overallIndicator` and `latestIncidentUpdatedAt` in n8n for change-only alerts.)*
- **Pacing policy:** Max **4 workers across distinct origins**, strictly **1 active request and 6 requests/min per origin**. Recommended scheduled poll interval: 5 minutes or longer.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[GLEIF LEI Registry Enricher](https://apify.com/booming_tuxedo/gleif-lei-registry-enricher)** (`$5/1k`) · **[US Federal Contract Awards Intel](https://apify.com/booming_tuxedo/us-federal-contract-award-intel)** (`$6/1k`) · **[npm & PyPI Package Metadata](https://apify.com/booming_tuxedo/npm-pypi-package-metadata-intel)** (`$5/1k`) · **[ClinicalTrials.gov Sponsor Intel](https://apify.com/booming_tuxedo/clinical-trial-sponsor-registry-intel)** (`$6/1k`)
- **Wave 1 Suite:** [Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) · [ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) · [SEC EDGAR API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) · [Shopify Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) · [Technical SEO Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)
