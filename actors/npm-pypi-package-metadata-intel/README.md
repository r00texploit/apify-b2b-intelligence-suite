# npm & PyPI Package Release and Dependency Metadata

Enrich **npm** and **PyPI** dependency inventories with resolved release versions, publisher-declared licenses, Node/Python runtime constraints, direct dependency counts, deprecation notices, yanked flags, and earliest artifact upload timestamps directly from official public registries — **zero proxies, zero API keys, zero tarball downloads** — at **`$5 / 1,000 package versions`** (`$0.005/version`).

Built for SBOM & license compliance audits, AppSec/DevSecOps pipelines, n8n/Make automations, and engineering AI agents via Apify MCP.

---

## Output Fields per Package Version

Every row uses flat top-level scalar fields (`null` where absent) and a stable `rowId` (`pkg:<ecosystem>:<canonicalName>:<resolvedVersion>`) that deduplicates when `latest` and an exact version resolve identically.

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Envelope** | `schemaVersion`, `rowId`, `sourceUrl`, `observedAt`, `status` | Contract version (`1`), deterministic `pkg:<ecosystem>:<name>:<version>` key, public registry JSON URL, UTC timestamp, and `"ok"`. |
| **Package Identity** | `ecosystem`, `packageName`, `requestedVersion`, `resolvedVersion`, `description`, `packageUrl` | `npm` or `pypi`, canonical registry name, requested exact version (or `null` for latest), resolved version, summary (capped 500 chars), and official registry page URL. |
| **License & Runtime** | `licenseDeclared`, `runtimeConstraint`, `dependencyCount` | Publisher-declared license string (capped 250 chars), `engines.node` or `requires_python`, and count of direct dependencies / `requires_dist` specifiers. |
| **Lifecycle Signals** | `deprecatedMessage`, `allFilesYanked`, `artifactFirstUploadedAt` | npm deprecation notice (capped 500 chars), PyPI `allFilesYanked` boolean across release artifacts, and earliest valid PyPI `upload_time_iso_8601` UTC timestamp. |

Diagnostics (including unpublished/private 404 misses and deduplicated versions) are written to Key-Value Store `RUN_SUMMARY`.

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `packages` *(required)* | `string[]` (`1–150`) | `["npm:lodash", "npm:@types/node@22.0.0", "pypi:requests", "pypi:pydantic"]` | Package specifiers: `npm:name`, `npm:name@exactSemVer`, `pypi:name`, or `pypi:name==exactVersion`. Ranges (`^`, `~`, `>=`) are rejected before I/O. |
| `maxRows` | `integer` (`1–150`) | `100` | Maximum unique resolved package-version rows emitted. |
| `requestTimeoutMs` | `integer` (`2000–15000`) | `8000` | Per-request timeout through completion of body read. |

---

## Quickstart Integrations

### cURL (Synchronous JSON)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~npm-pypi-package-metadata-intel/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "packages": [
      "npm:lodash",
      "npm:@types/node@22.0.0",
      "pypi:requests",
      "pypi:fastapi"
    ],
    "maxRows": 50
  }'
```

### n8n / Make

POST to `https://api.apify.com/v2/acts/booming_tuxedo~npm-pypi-package-metadata-intel/run-sync-get-dataset-items` and upsert by `rowId` into your license or dependency inventory table.

### Apify MCP Server (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/npm-pypi-package-metadata-intel` enabled:

> "Check declared licenses, Node/Python runtime requirements, and deprecation or yanked status for `npm:express`, `npm:axios`, `pypi:requests`, and `pypi:pydantic`."

---

## Pricing, Quotas & Pacing

- **Pay-Per-Event (`package-version`):** **`$0.005` per unique resolved package version (`$5.00 / 1,000 versions`)** — platform usage included, zero proxies.
- **Unpublished/private 404 misses & duplicates:** **`$0.00`**.
- **Apify Free Plan (`$5/month` credit):** Enrich up to **~1,000 package versions/month for $0**. *(Note: post-run dataset reads can incur standard platform transfer charges.)*
- **Pacing policy:** Up to **60 requests/minute per origin**, max **2 workers per origin** (4 total), with a 4 MiB decompressed body cap per JSON response. Uses lightweight npm version manifests rather than full packuments.

---

## FAQ

**1. Does this Actor download tarballs or execute package code?**
Never. It fetches only public registry JSON metadata (`registry.npmjs.org/{pkg}/{version}` and `pypi.org/pypi/{pkg}/json`), never downloads archives, never follows package links, and never collects maintainer emails.

**2. How are mixed-case PyPI package names handled?**
PyPI names are normalized using **PEP 503** (lowercase, collapsing runs of `-`, `_`, and `.` into `-`), so `Requests_Toolbelt` and `requests-toolbelt` resolve and deduplicate cleanly.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[GLEIF LEI Registry Enricher](https://apify.com/booming_tuxedo/gleif-lei-registry-enricher)** (`$5/1k`) · **[US Federal Contract Awards Intel](https://apify.com/booming_tuxedo/us-federal-contract-award-intel)** (`$6/1k`) · **[SaaS Vendor Status Monitor](https://apify.com/booming_tuxedo/saas-vendor-status-monitor)** (`$10/1k`) · **[ClinicalTrials.gov Sponsor Intel](https://apify.com/booming_tuxedo/clinical-trial-sponsor-registry-intel)** (`$6/1k`)
- **Wave 1 Suite:** [Domain Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher) · [ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed) · [SEC EDGAR API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api) · [Shopify Catalog Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel) · [Technical SEO Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)
