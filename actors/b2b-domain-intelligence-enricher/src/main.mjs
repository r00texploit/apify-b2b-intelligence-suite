import { Actor, log } from 'apify';
import { enrichDomain, normalizeDomain } from './enricher.mjs';

const DEFAULT_SAMPLE_DOMAINS = ['apify.com', 'linear.app', 'basecamp.com'];

await Actor.init();

try {
  const input = (await Actor.getInput()) ?? {};
  const rawDomains = Array.isArray(input.domains) && input.domains.length > 0
    ? input.domains
    : DEFAULT_SAMPLE_DOMAINS;

  const uniqueDomains = [...new Set(rawDomains.map(normalizeDomain).filter(Boolean))];
  if (uniqueDomains.length === 0) {
    throw new Error('Input "domains" must contain at least one valid domain or URL.');
  }

  const concurrency = Math.max(1, Math.min(25, Number(input.concurrency) || 10));
  const options = {
    maxSubpagesPerDomain: input.maxSubpagesPerDomain ?? 3,
    checkHiringSignals: input.checkHiringSignals ?? true,
    checkShopifyCatalog: input.checkShopifyCatalog ?? true,
    requestTimeoutMs: input.requestTimeoutMs ?? 8000
  };

  log.info(`Starting B2B Domain Intelligence Enricher for ${uniqueDomains.length} domain(s) (concurrency=${concurrency}).`);

  let cursor = 0;
  let budgetReached = false;
  let enrichedCount = 0;

  async function worker() {
    while (!budgetReached && cursor < uniqueDomains.length) {
      const idx = cursor++;
      const domain = uniqueDomains[idx];
      const result = await enrichDomain(domain, options);

      if (result.status === 'enriched' || result.status === 'dns_only') {
        try {
          const chargeRes = await Actor.charge({ eventName: 'domain-enriched', count: 1 });
          if (chargeRes?.eventChargeLimitReached) {
            budgetReached = true;
          }
        } catch (err) {
          log.warning(`Charge skipped/unavailable for ${domain}: ${err?.message || err}`);
        }
        enrichedCount++;
      }

      await Actor.pushData(result);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, uniqueDomains.length) }, () => worker()));
  log.info(`Completed enrichment: ${enrichedCount}/${uniqueDomains.length} domain(s) enriched${budgetReached ? ' (user budget limit reached)' : ''}.`);
} finally {
  await Actor.exit();
}
