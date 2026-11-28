# Direct ATS Career-Site Jobs Feed — Greenhouse, Ashby, Lever & SmartRecruiters

Fetch fresh, verified open roles directly from official public ATS career-board JSON APIs — **no job-board scraping, no stale aggregators, no proxies, no browser timeouts**.

## Key Features
- **4 Major ATS APIs Auto-Detected:** Pass a company slug (`linear`, `apify`), domain (`gymshark.com`), or direct ATS URL (`boards.greenhouse.io/...`, `jobs.ashbyhq.com/...`, `jobs.lever.co/...`, `jobs.smartrecruiters.com/...`).
- **Normalized Schema:** Every job includes `company`, `atsPlatform`, `jobId`, `title`, `department`, `location`, `isRemote`, `employmentType`, `compensation` (when published), `publishedAt`, `applyUrl`, and `descriptionSnippet`.
- **Built-in Filters:** Filter by title/department keywords, location substring, or `remoteOnly`.
- **Flat Pay-Per-Event Pricing:** `$4.00 / 1,000 jobs` (down to `$2.00 / 1,000` on Gold+ tiers) — pay only for matching jobs returned.
- **Ready for n8n, Make, Clay, recruiting pipelines, and AI Agents (Apify MCP Server).**
