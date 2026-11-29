# ATS Jobs Scraper & API — Greenhouse, Ashby, Lever & SmartRecruiters

Pull fresh, verified open roles directly from official public ATS career-board JSON APIs — **no job-board scraping, no stale aggregators, no proxies, no browser timeouts** — at a flat **`$4 / 1,000 matching jobs`** (`$0.004/job`).

Pass company slugs (`linear`, `apify`), domains (`gymshark.com`), or direct ATS career-page URLs, and get a single normalized job schema ready for recruiting automation, outbound hiring-intent triggers, and AI agents.

---

## Supported ATS Platforms & Output Fields

Auto-detects and queries official public JSON feeds for **Greenhouse**, **Ashby**, **Lever**, and **SmartRecruiters**.

| Field | Type | Description |
| :--- | :--- | :--- |
| `company` | `string` | Normalized company slug queried. |
| `atsPlatform` | `string` | Detected ATS provider (`Greenhouse`, `Ashby`, `Lever`, `SmartRecruiters`). |
| `jobId` | `string` | Canonical job posting ID from the ATS. |
| `title` | `string` | Live job title. |
| `department` | `string \| null` | Department or team name(s). |
| `location` | `string \| null` | Job location string reported by the ATS. |
| `isRemote` | `boolean` | True when flagged remote by the ATS or location/title contains `remote`. |
| `employmentType` | `string \| null` | Employment commitment (e.g., `FullTime`, `Contract`) when provided by the ATS. |
| `compensation` | `string \| null` | Published salary band / compensation summary (Ashby & Lever when disclosed). |
| `publishedAt` | `string \| null` | ISO 8601 publish or update timestamp. |
| `applyUrl` | `string \| null` | Direct canonical application URL on the company's ATS. |
| `descriptionSnippet` | `string \| null` | Clean plain-text excerpt (up to 400 chars) of the job description. |

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `companies` *(required)* | `string[]` | `["apify", "linear", "gymshark"]` | Company slugs (`linear`), domains (`gymshark.com`), or direct Greenhouse/Ashby/Lever/SmartRecruiters URLs. |
| `keywords` | `string[]` | `[]` | Case-insensitive title/department filter (e.g., `["engineer", "sales", "AI"]`). Empty returns all roles. |
| `locationFilter` | `string` | `""` | Substring match on `location` (e.g., `"Remote"`, `"New York"`, `"London"`). |
| `remoteOnly` | `boolean` | `false` | When `true`, emits only remote roles. |
| `maxJobsPerCompany` | `integer` (`1–500`) | `50` | Maximum matching jobs emitted per company. |

---

## Quickstart Integrations

### cURL (Synchronous JSON Response)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~direct-ats-jobs-feed/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "companies": ["apify", "linear", "gymshark"],
    "keywords": ["engineer", "product"],
    "locationFilter": "",
    "remoteOnly": false,
    "maxJobsPerCompany": 20
  }'
```

### n8n

Import our ready-to-run workflow JSON (Domain Enrichment + High-Intent ATS Jobs -> Slack Digest) from GitHub:
[`templates/n8n/b2b-lead-enrichment-pipeline.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/b2b-lead-enrichment-pipeline.json)

Or configure a standard **HTTP Request** node:
- **Method:** `POST`
- **URL:** `https://api.apify.com/v2/acts/booming_tuxedo~direct-ats-jobs-feed/run-sync-get-dataset-items`
- **Header:** `Authorization: Bearer YOUR_APIFY_TOKEN`
- **JSON Body:**
  ```json
  {
    "companies": ["linear", "vercel", "posthog"],
    "keywords": ["engineer", "sales"],
    "remoteOnly": true,
    "maxJobsPerCompany": 25
  }
  ```

### Make (Integromat)

Add an **Apify -> Run an Actor** module for `booming_tuxedo/direct-ats-jobs-feed` with:

```json
{
  "companies": ["{{1.companySlug}}"],
  "keywords": ["Account Executive", "SDR"],
  "remoteOnly": false,
  "maxJobsPerCompany": 20
}
```

### Apify MCP Server / AI Agents (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/direct-ats-jobs-feed` enabled, then prompt your agent:

> "Check live engineering and AI openings at `linear`, `apify`, and `anthropic` using `direct-ats-jobs-feed` with `keywords: ["engineer", "AI"]`, and list the titles, locations, compensation (if disclosed), and direct apply links."

---

## Pricing & Free-Tier Math

Transparent **Pay-Per-Event (PPE)** billing — you pay only for matching jobs emitted after your keyword, location, and remote filters are applied:

- **Event:** `job-extracted` — **`$0.004` per matching job (`$4.00 / 1,000 jobs`)**
- **Filtered-out jobs / companies with 0 matches:** **`$0.00`**
- **Apify Free Plan (`$5/month` credit):** Extract up to **~1,250 matching live jobs per month for $0**

---

## FAQ

**1. Why query ATS JSON APIs instead of scraping LinkedIn or Indeed?**
Job aggregators frequently contain expired or reposted listings and block scrapers aggressively. Querying official Greenhouse, Ashby, Lever, and SmartRecruiters feeds directly delivers live canonical roles in milliseconds with zero proxy costs.

**2. What if I only have a company's domain or direct board URL?**
Both work automatically. You can pass raw slugs (`linear`), domains (`gymshark.com`), or full board URLs (`https://boards.greenhouse.io/stripe`, `https://jobs.ashbyhq.com/linear`).

**3. Do I pay for roles that don't match my `keywords` or `remoteOnly` filter?**
No. Filtering runs before billing, so you are only charged for matching rows emitted to your dataset.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[B2B Domain & Company Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** — Emails, socials, MX/SPF/DMARC, 38+ tech tools & ATS detection (`$5/1k`)
- **[Shopify Store Catalog & App-Stack Intel](https://apify.com/booming_tuxedo/shopify-store-catalog-intel)** — Catalog, pricing, discounts, stock rate & 25+ apps (`$4/1k`)
- **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** — 10-K/10-Q/8-K filings + US-GAAP XBRL financials (`$5/1k`)
- **[Technical SEO & Broken-Link Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** — 0–100 SEO score, schema & live broken links (`$5/1k`)
- **Free n8n Templates on GitHub:** [r00texploit/apify-b2b-intelligence-suite](https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n)
