# ClinicalTrials.gov Sponsor Portfolio & Study Status Intel

Track biopharma and institutional sponsor clinical trial portfolios, study phases, recruiting statuses, and recent registry updates directly from the official **ClinicalTrials.gov v2 REST API** — **zero proxies, zero API keys** — at **`$6 / 1,000 study records`** (`$0.006/study`).

Built for life-sciences competitive intelligence, biotech equity research, CRO business development, n8n/Make workflows, and AI research agents via Apify MCP.

---

## Output Fields per Study Record

Every row uses flat top-level scalar registry fields (`null` where absent) and a stable `rowId` (`ctgov:<NCT_ID>`) for clean upserts. Only public business registry metadata is captured (no participant PII, investigator contacts, or facility addresses).

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Envelope** | `schemaVersion`, `rowId`, `sourceUrl`, `observedAt`, `status` | Contract version (`1`), deterministic `ctgov:<NCT_ID>` key, public ClinicalTrials.gov v2 URL, UTC timestamp, and `"ok"`. |
| **Study Metadata** | `nctId`, `briefTitle`, `leadSponsor`, `overallStatus`, `lastUpdatePostedDate`, `studyType`, `phases`, `studyUrl` | Official NCT identifier, brief title (capped 500 chars), lead sponsor name, status (`RECRUITING`, `COMPLETED`, etc.), last update posted date (`YYYY-MM-DD`), study type, pipe-separated phases (`PHASE2|PHASE3`), and canonical `clinicaltrials.gov/study/<NCT_ID>` URL. |

Pagination status, misses, duplicates, and errors are saved in Key-Value Store `RUN_SUMMARY`.

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `sponsorQuery` *(required)* | `string` (`2–160` chars) | `"Pfizer"` | Sponsor search expression passed to `query.spons` (e.g., `Pfizer`, `Moderna`, `Eli Lilly`). |
| `leadSponsorExactName` | `string` (`2–160` chars) | `null` | Optional case-insensitive exact filter on `leadSponsor` after whitespace normalization to exclude collaborator/affiliate studies. |
| `statuses` | `string[]` (max 8) | `["RECRUITING", "ACTIVE_NOT_RECRUITING"]` | Filter by supported ClinicalTrials.gov statuses (`NOT_YET_RECRUITING`, `RECRUITING`, `ENROLLING_BY_INVITATION`, `ACTIVE_NOT_RECRUITING`, `SUSPENDED`, `TERMINATED`, `COMPLETED`, `WITHDRAWN`). Leave empty for all. |
| `lastUpdateFrom` | `string` (`YYYY-MM-DD`) | `null` | Optional inclusive start date filter on `LastUpdatePostDate` (at or before today UTC). |
| `maxRows` | `integer` (`1–1000`) | `200` | Maximum unique study records emitted. |
| `requestTimeoutMs` | `integer` (`2000–15000`) | `8000` | Per-request timeout through completion of body read. |

---

## Quickstart Integrations

### cURL (Synchronous JSON)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~clinical-trial-sponsor-registry-intel/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "sponsorQuery": "Pfizer",
    "leadSponsorExactName": "Pfizer",
    "statuses": ["RECRUITING", "ACTIVE_NOT_RECRUITING"],
    "lastUpdateFrom": "2025-01-01",
    "maxRows": 50
  }'
```

### n8n / Make

POST to `https://api.apify.com/v2/acts/booming_tuxedo~clinical-trial-sponsor-registry-intel/run-sync-get-dataset-items` and upsert into your pipeline tracker using `rowId` (`ctgov:<NCT_ID>`).

### Apify MCP Server (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/clinical-trial-sponsor-registry-intel` enabled:

> "Pull the latest recruiting Phase 2 and Phase 3 studies where `ModernaTX, Inc.` is the lead sponsor updated since `2025-01-01`, and group them by phase."

---

## Pricing, Quotas & Pacing

- **Pay-Per-Event (`trial-record`):** **`$0.006` per unique study record (`$6.00 / 1,000 studies`)** — platform usage included, zero proxies.
- **Filtered-out collaborator studies / empty searches / errors:** **`$0.00`**.
- **Apify Free Plan (`$5/month` credit):** Track up to **~830 clinical trial records/month for $0**. *(Note: post-run dataset reads can incur standard platform transfer charges.)*
- **Pacing policy:** Sequential `pageToken` pagination capped at **30 requests/minute** and **20 pages (1,000 scanned studies)** per run.

---

## FAQ

**1. Why use `leadSponsorExactName` alongside `sponsorQuery`?**
ClinicalTrials.gov's `query.spons` endpoint matches both lead sponsors and collaborators/affiliates. Setting `leadSponsorExactName` filters locally after whitespace normalization so you pay only for studies owned by the exact lead sponsor.

**2. Why is `phases` formatted as `PHASE2|PHASE3`?**
To keep every dataset column strictly top-level scalar for effortless CSV, Google Sheets, and SQL ingestion without nested JSON arrays.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[GLEIF LEI Registry Enricher](https://apify.com/booming_tuxedo/gleif-lei-registry-enricher)** (`$5/1k`) · **[US Federal Contract Awards Intel](https://apify.com/booming_tuxedo/us-federal-contract-award-intel)** (`$6/1k`) · **[npm & PyPI Package Metadata](https://apify.com/booming_tuxedo/npm-pypi-package-metadata-intel)** (`$5/1k`) · **[SaaS Vendor Status Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor)** (`$10/1k`)
- **Wave 1 Suite:** [Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) · [ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) · [SEC EDGAR API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) · [Shopify Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) · [Technical SEO Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)
