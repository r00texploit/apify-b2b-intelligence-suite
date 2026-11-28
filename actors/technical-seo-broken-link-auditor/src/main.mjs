import { Actor, log } from 'apify';
import { auditUrl, normalizeUrl } from './auditor.mjs';

const DEFAULT_URLS = ['apify.com', 'linear.app', 'basecamp.com'];

await Actor.init();

try {
  const input = (await Actor.getInput()) ?? {};
  const rawUrls = Array.isArray(input.startUrls) && input.startUrls.length > 0 ? input.startUrls : DEFAULT_URLS;
  const urls = [...new Set(rawUrls.map(normalizeUrl).filter(Boolean))];
  if (urls.length === 0) throw new Error('Input "startUrls" must contain at least one valid URL or domain.');

  const concurrency = Math.max(1, Math.min(20, Number(input.concurrency) || 8));
  const options = {
    checkBrokenLinks: input.checkBrokenLinks ?? true,
    maxLinksToCheckPerPage: input.maxLinksToCheckPerPage ?? 12
  };

  log.info(`Auditing ${urls.length} URL(s) (concurrency=${concurrency}).`);

  let cursor = 0;
  let budgetReached = false;
  let audited = 0;

  async function worker() {
    while (!budgetReached && cursor < urls.length) {
      const idx = cursor++;
      const res = await auditUrl(urls[idx], options);
      if (res.status === 'audited') {
        try {
          const chargeRes = await Actor.charge({ eventName: 'page-audited', count: 1 });
          if (chargeRes?.eventChargeLimitReached) budgetReached = true;
        } catch (err) {
          log.warning(`Charge skipped/unavailable: ${err?.message || err}`);
        }
        audited++;
      }
      await Actor.pushData(res);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, () => worker()));
  log.info(`Completed SEO audit: ${audited}/${urls.length} audited.`);
} finally {
  await Actor.exit();
}
