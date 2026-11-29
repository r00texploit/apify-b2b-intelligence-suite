# GLEIF LEI Lookup & Global Company Registry Enricher

Resolve global corporate legal entities by **ISO 17442 LEI** or **company legal name** directly from the official public **GLEIF v1 REST API** (`api.gleif.org`) — **zero proxies, zero API keys, zero scraping** — at **`$5 / 1,000 LEI records`** (`$0.005/record`).

Built for KYB/KYC onboarding, entity deduplication, CRM enrichment, n8n/Make workflows, and AI research agents via Apify MCP.

---

## Output Fields per Record

Every row uses flat top-level scalar fields (`null` when absent) and a stable `rowId` (`lei:<LEI>`) for idempotent upserts in n8n, Postgres, or Google Sheets.

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Envelope** | `schemaVersion`, `rowId`, `sourceUrl`, `observedAt`, `status` | Contract version (`1`), deterministic `lei:<LEI>` key, public GLEIF request URL, UTC response timestamp, and `"ok"`. |
| **Entity Identity** | `lei`, `inputValue`, `matchType`, `legalName`, `legalFormCode`, `jurisdiction` | 20-char ISO 17442 LEI, originating input, match label (`lei`, `exactName`, or `nameCandidate`), official legal name, ELF legal form code, and jurisdiction. |
| **Address & Registry** | `legalCountry`, `legalCity`, `legalPostalCode`, `hqCountry`, `registryAuthorityId`, `registryEntityId` | Legal & headquarters ISO countries, city/postal code, official Business Registry Authority ID (`RAxxxxxx`), and local company registration number. |
| **Status & Renewal** | `entityStatus`, `registrationStatus`, `initialRegistrationAt`, `updatedAt`, `nextRenewalAt` | Separate corporate entity status (`ACTIVE`/`INACTIVE`) vs LEI registration status (`ISSUED`/`LAPSED`/`RETIRED`) plus ISO timestamps. |

Run-level diagnostics (counts, misses, duplicates, errors, and `outcome`) are saved to the Key-Value Store record `RUN_SUMMARY` without polluting the billable dataset.

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `leis` | `string[]` (max 50) | `["HWUPKR0MPOU8FGXBT394"]` | Exact ISO 17442 20-character LEIs (validated locally with MOD 97-10 check digits before I/O). Processed first. |
| `legalNames` | `string[]` (max 10) | `["Apple Inc."]` | Legal entity names (2–160 chars) searched via `filter[entity.legalName]`. At least one of `leis` or `legalNames` is required. |
| `country` | `string` (ISO alpha-2) | `null` | Optional 2-letter country filter (`US`, `GB`, `DE`, etc.) applied only to `legalNames` searches. |
| `maxMatchesPerName` | `integer` (`1–20`) | `5` | Maximum accepted LEI candidates emitted per name search. |
| `maxRows` | `integer` (`1–250`) | `100` | Maximum unique LEI records emitted across the run. |
| `requestTimeoutMs` | `integer` (`2000–15000`) | `8000` | Per-request timeout through completion of body read. |

---

## Quickstart Integrations

### cURL (Synchronous JSON)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~gleif-lei-registry-enricher/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "leis": ["HWUPKR0MPOU8FGXBT394"],
    "legalNames": ["Stripe, Inc.", "SAP SE"],
    "maxMatchesPerName": 3,
    "maxRows": 25
  }'
```

### n8n / Make

Call `POST https://api.apify.com/v2/acts/booming_tuxedo~gleif-lei-registry-enricher/run-sync-get-dataset-items` with header `Authorization: Bearer YOUR_APIFY_TOKEN` and upsert rows using `rowId` (`lei:<LEI>`).

### Apify MCP Server (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/gleif-lei-registry-enricher` enabled:

> "Look up LEI `HWUPKR0MPOU8FGXBT394` and search legal entity records for `Apple Inc.` in `US`, returning registration status, registry authority IDs, and next renewal dates."

---

## Pricing, Quotas & Pacing

- **Pay-Per-Event (`lei-record`):** **`$0.005` per unique LEI row (`$5.00 / 1,000 records`)** — platform usage included, zero proxy fees.
- **Misses, duplicates & errors:** **`$0.00`** (recorded in `RUN_SUMMARY` only).
- **Apify Free Plan (`$5/month` credit):** Resolve up to **~1,000 global corporate LEI records/month for $0**. *(Note: post-run dataset API reads can incur standard Apify platform transfer charges.)*
- **Pacing policy vs upstream quota:** Enforces a conservative **30 requests/minute** Actor pacing ceiling with at least 2 seconds between starts and a 10-page total search cap. GLEIF's public REST API does not require an API key.

---

## FAQ

**1. Why are lapsed LEIs included?**
In KYB and compliance workflows, knowing a legal entity has an `ACTIVE` corporate status with a `LAPSED` LEI registration is critical signal. Both `entityStatus` and `registrationStatus` are returned separately.

**2. Does every company have an LEI?**
No — LEI coverage is strongest for regulated entities, public issuers, financial counterparties, and multinational subsidiaries. When a name returns no GLEIF match, `0` billable rows are emitted and `missCount` is incremented in `RUN_SUMMARY`.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[US Federal Contract Awards Intel](https://apify.com/booming_tuxedo/us-federal-contract-award-intel)** (`$6/1k`) · **[npm & PyPI Package Metadata](https://apify.com/booming_tuxedo/npm-pypi-package-metadata-intel)** (`$5/1k`) · **[SaaS Vendor Status Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor)** (`$10/1k`) · **[ClinicalTrials.gov Sponsor Intel](https://apify.com/booming_tuxedo/clinical-trial-sponsor-registry-intel)** (`$6/1k`)
- **Wave 1 Suite:** [Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) · [ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) · [SEC EDGAR API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) · [Shopify Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) · [Technical SEO Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)
