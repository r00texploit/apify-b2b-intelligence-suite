# Shopify Store Scraper — Catalog, Pricing & 25+ Installed Apps

Analyze any list of Shopify stores in seconds without proxies or headless browsers — at a flat **`$4 / 1,000 stores`** (`$0.004/store`; unreachable stores cost `$0`).

From each storefront's HTML and public `/products.json` + `/collections.json` endpoints, this Actor extracts catalog depth, variant availability, pricing distribution, active discount percentages, top vendors/categories, and **25+ installed Shopify apps**.

---

## Output Fields per Store

| Category | Output Fields | Description |
| :--- | :--- | :--- |
| **Store Detection** | `domain`, `finalUrl`, `storeName`, `status`, `isShopify`, `catalogPublic` | Normalized domain, resolved URL, storefront title, Shopify verification flag, and whether `/products.json` is publicly accessible. |
| **Catalog & Inventory** | `productsSampled`, `variantsSampled`, `collectionsSampled`, `inStockPct`, `topVendors`, `topProductTypes`, `sampleProducts` | Sampled product/variant/collection counts, `%` of variants currently in stock, top 5 vendors and product categories, plus 5 sample product objects. |
| **Pricing & Promos** | `minPrice`, `medianPrice`, `avgPrice`, `maxPrice`, `priceRange`, `discountProductsPct` | Full price distribution across sampled variants and percentage of products currently marked down (`compare_at_price > price`). |
| **Installed App Stack (25+ Apps)** | `detectedAppsCount`, `detectedApps` | Detects Klaviyo, Yotpo, Judge.me, Loox, Okendo, Recharge, Gorgias, Attentive, Postscript, Triple Whale, Omnisend, Smile.io, Rebuy, Privy, Klarna, Afterpay, Shop Pay, Meta Pixel, TikTok Pixel, GA4, Hotjar, Loop Returns, Tapcart, Stamped.io, and Zendesk. |

---

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `storeDomains` *(required)* | `string[]` | `["kith.com", "chubbiesshorts.com", "allbirds.com"]` | Shopify store domains or full URLs. Automatically normalized and deduplicated. |
| `maxProductsPerStore` | `integer` (`10–250`) | `250` | Number of catalog products inspected per store via `/products.json`. |
| `concurrency` | `integer` (`1–20`) | `8` | Number of Shopify stores analyzed in parallel. |

---

## Quickstart Integrations

### cURL (Synchronous JSON Response)

```bash
curl -X POST "https://api.apify.com/v2/acts/booming_tuxedo~shopify-store-catalog-intel/run-sync-get-dataset-items" \
  -H "Authorization: Bearer YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "storeDomains": ["kith.com", "chubbiesshorts.com", "allbirds.com"],
    "maxProductsPerStore": 250,
    "concurrency": 8
  }'
```

### n8n

Import our ready-to-run workflow JSON (Daily 08:00 Competitor Monitor -> Google Sheets Historical Log + Slack Promo/Stockout Alerts) from GitHub:
[`templates/n8n/shopify-competitor-monitor.json`](https://github.com/r00texploit/apify-b2b-intelligence-suite/blob/main/templates/n8n/shopify-competitor-monitor.json)

Or configure a standard **HTTP Request** node:
- **Method:** `POST`
- **URL:** `https://api.apify.com/v2/acts/booming_tuxedo~shopify-store-catalog-intel/run-sync-get-dataset-items`
- **Header:** `Authorization: Bearer YOUR_APIFY_TOKEN`
- **JSON Body:**
  ```json
  {
    "storeDomains": ["kith.com", "chubbiesshorts.com", "allbirds.com"],
    "maxProductsPerStore": 250,
    "concurrency": 8
  }
  ```

### Make (Integromat)

Add an **Apify -> Run an Actor** module for `booming_tuxedo/shopify-store-catalog-intel` with:

```json
{
  "storeDomains": ["{{1.storeDomain}}"],
  "maxProductsPerStore": 250,
  "concurrency": 8
}
```

### Apify MCP Server / AI Agents (Claude, Cursor, Windsurf)

Connect to `https://mcp.apify.com` with `booming_tuxedo/shopify-store-catalog-intel` enabled, then prompt your agent:

> "Analyze `kith.com`, `chubbiesshorts.com`, and `allbirds.com` using `shopify-store-catalog-intel` and compare their average price, discount percentage, in-stock ratio, and installed marketing/retention apps."

---

## Pricing & Free-Tier Math

Flat **Pay-Per-Event (PPE)** billing — no proxies, no per-product surcharges:

- **Event:** `store-analyzed` — **`$0.004` per analyzed store (`$4.00 / 1,000 stores`)**
- **Unreachable stores:** **`$0.00`** (never charged)
- **Apify Free Plan (`$5/month` credit):** Analyze up to **~1,250 Shopify stores per month for $0**

---

## FAQ

**1. What happens if a Shopify store disables `/products.json` or runs a headless storefront?**
The Actor still detects Shopify via headers/HTML (`isShopify`), extracts `storeName`, and runs all 25+ app-stack signatures (`detectedApps`), while setting `catalogPublic: false` cleanly instead of failing.

**2. Is this priced per product or per store?**
Strictly **per store** (`$0.004/store`), even when sampling up to `250` products and all their variants per store.

**3. Can agencies use this to prospect DTC brands using specific apps (like Klaviyo or Recharge)?**
Yes — pass any list of e-commerce domains, filter output rows in n8n/Sheets where `isShopify === true`, and segment by `detectedApps`, `avgPrice`, and `productsSampled`.

---

## Part of the Zero-Proxy B2B Intelligence Suite

- **[B2B Domain & Company Enricher](https://apify.com/booming_tuxedo/b2b-domain-intelligence-enricher)** — Emails, socials, MX/SPF/DMARC, 38+ tech tools & ATS detection (`$5/1k`)
- **[Direct ATS Jobs Feed](https://apify.com/booming_tuxedo/direct-ats-jobs-feed)** — Live jobs from Greenhouse, Ashby, Lever & SmartRecruiters (`$4/1k`)
- **[SEC EDGAR Filings & XBRL Financials API](https://apify.com/booming_tuxedo/sec-edgar-filings-financials-api)** — 10-K/10-Q/8-K filings + US-GAAP XBRL financials (`$5/1k`)
- **[Technical SEO & Broken-Link Auditor](https://apify.com/booming_tuxedo/technical-seo-broken-link-auditor)** — 0–100 SEO score, schema & live broken links (`$5/1k`)
- **Free n8n Templates on GitHub:** [r00texploit/apify-b2b-intelligence-suite](https://github.com/r00texploit/apify-b2b-intelligence-suite/tree/main/templates/n8n)
