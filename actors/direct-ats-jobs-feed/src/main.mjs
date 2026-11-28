import { Actor, log } from 'apify';
import { fetchCompanyJobs } from './ats.mjs';

const DEFAULT_COMPANIES = ['apify', 'linear', 'gymshark'];

await Actor.init();

try {
  const input = (await Actor.getInput()) ?? {};
  const companies = Array.isArray(input.companies) && input.companies.length > 0
    ? input.companies
    : DEFAULT_COMPANIES;
  const keywords = (Array.isArray(input.keywords) ? input.keywords : [])
    .map((k) => String(k).trim().toLowerCase())
    .filter(Boolean);
  const locationFilter = String(input.locationFilter || '').trim().toLowerCase();
  const remoteOnly = Boolean(input.remoteOnly);
  const maxJobsPerCompany = Math.max(1, Math.min(500, Number(input.maxJobsPerCompany) || 50));

  log.info(`Fetching direct ATS jobs for ${companies.length} company target(s).`);

  let budgetReached = false;
  let totalEmitted = 0;

  for (const company of companies) {
    if (budgetReached) break;
    const jobs = await fetchCompanyJobs(company);
    const filtered = jobs.filter((job) => {
      if (remoteOnly && !job.isRemote) return false;
      if (locationFilter && !(job.location || '').toLowerCase().includes(locationFilter)) return false;
      if (keywords.length > 0) {
        const hay = `${job.title} ${job.department || ''}`.toLowerCase();
        if (!keywords.some((kw) => hay.includes(kw))) return false;
      }
      return true;
    }).slice(0, maxJobsPerCompany);

    for (const job of filtered) {
      if (budgetReached) break;
      try {
        const chargeRes = await Actor.charge({ eventName: 'job-extracted', count: 1 });
        if (chargeRes?.eventChargeLimitReached) budgetReached = true;
      } catch (err) {
        log.warning(`Charge skipped/unavailable: ${err?.message || err}`);
      }
      await Actor.pushData(job);
      totalEmitted++;
    }
  }

  log.info(`Emitted ${totalEmitted} live ATS job(s)${budgetReached ? ' (budget limit reached)' : ''}.`);
} finally {
  await Actor.exit();
}
