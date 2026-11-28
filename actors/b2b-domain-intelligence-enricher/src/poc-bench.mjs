import { enrichDomain } from './enricher.mjs';

const TEST_DOMAINS = [
  'apify.com',
  'linear.app',
  'stripe.com',
  'allbirds.com',
  'gymshark.com',
  'basecamp.com'
];

const t0 = Date.now();
const results = await Promise.all(TEST_DOMAINS.map((d) => enrichDomain(d, { maxSubpagesPerDomain: 3 })));
const totalMs = Date.now() - t0;

const summary = results.map((r) => ({
  domain: r.domain,
  status: r.status,
  http: r.httpStatus,
  pages: r.pagesChecked,
  email: r.primaryEmail,
  emailsFound: r.emails?.length || 0,
  mxProvider: r.emailProvider,
  emailScore: r.emailReadinessScore,
  dmarc: r.dmarcPolicy,
  techCount: r.techStack?.length || 0,
  techSample: (r.techStack || []).slice(0, 5).join(', '),
  shopifyProducts: r.shopifyProductCount,
  shopifyPrice: r.shopifyPriceRange,
  ats: r.atsPlatform,
  openJobs: r.openJobsCount,
  ms: r.elapsedMs
}));

console.log(JSON.stringify({ totalDomains: results.length, wallClockMs: totalMs, summary, fullSample: results.slice(0, 2) }, null, 2));
