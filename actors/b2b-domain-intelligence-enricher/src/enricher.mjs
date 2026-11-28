import dns from 'node:dns/promises';

const USER_AGENT = 'Mozilla/5.0 (compatible; B2BDomainIntelBot/1.0; +https://apify.com)';

const EMAIL_BLOCKLIST_DOMAINS = new Set([
  'example.com', 'example.org', 'sentry.io', 'sentry-next.wixpress.com',
  'wixpress.com', 'w3.org', 'schema.org', 'googleapis.com', 'cloudflare.com',
  'github.com', 'apple.com', 'google.com', 'facebook.com', 'twitter.com',
  'yourdomain.com', 'domain.com', 'email.com', 'test.com'
]);

const ROLE_PREFIXES = new Set([
  'info', 'contact', 'hello', 'hi', 'sales', 'support', 'help', 'admin',
  'press', 'media', 'careers', 'jobs', 'hr', 'privacy', 'legal', 'security',
  'billing', 'team', 'office', 'enquiries', 'inquiries', 'marketing', 'partners'
]);

const TECH_SIGNATURES = [
  { name: 'Shopify', category: 'ecommerce', test: (h, hdr) => /cdn\.shopify\.com|Shopify\.theme/i.test(h) || Boolean(hdr['x-shopid'] || hdr['x-shopify-stage']) },
  { name: 'WooCommerce', category: 'ecommerce', test: (h) => /woocommerce|wc-blocks/i.test(h) },
  { name: 'BigCommerce', category: 'ecommerce', test: (h) => /cdn\d*\.bigcommerce\.com/i.test(h) },
  { name: 'Stripe', category: 'payments', test: (h) => /js\.stripe\.com|stripe\.com\/v3/i.test(h) },
  { name: 'PayPal', category: 'payments', test: (h) => /paypalobjects\.com|paypal\.com\/sdk/i.test(h) },
  { name: 'Klarna', category: 'payments', test: (h) => /x\.klarnacdn\.net|klarna-payments/i.test(h) },
  { name: 'HubSpot', category: 'crm', test: (h) => /js\.hs-scripts\.com|js\.hsforms\.net|hs-analytics\.net/i.test(h) },
  { name: 'Salesforce', category: 'crm', test: (h) => /force\.com|pardot\.com|pi\.pardot\.com/i.test(h) },
  { name: 'Klaviyo', category: 'marketing', test: (h) => /static\.klaviyo\.com|a\.klaviyo\.com/i.test(h) },
  { name: 'Mailchimp', category: 'marketing', test: (h) => /chimpstatic\.com|list-manage\.com/i.test(h) },
  { name: 'Segment', category: 'analytics', test: (h) => /cdn\.segment\.com\/analytics/i.test(h) },
  { name: 'Google Analytics 4', category: 'analytics', test: (h) => /gtag\/js\?id=G-|googletagmanager\.com\/gtag/i.test(h) },
  { name: 'Google Tag Manager', category: 'analytics', test: (h) => /googletagmanager\.com\/gtm\.js/i.test(h) },
  { name: 'Meta Pixel', category: 'ads', test: (h) => /connect\.facebook\.net\/.*\/fbevents\.js|fbq\(/i.test(h) },
  { name: 'LinkedIn Insight', category: 'ads', test: (h) => /snap\.licdn\.com\/li\.lms-analytics/i.test(h) },
  { name: 'PostHog', category: 'analytics', test: (h) => /posthog\.com|us\.i\.posthog\.com/i.test(h) },
  { name: 'Hotjar', category: 'analytics', test: (h) => /static\.hotjar\.com/i.test(h) },
  { name: 'Mixpanel', category: 'analytics', test: (h) => /cdn\.mxpnl\.com|mixpanel/i.test(h) },
  { name: 'Plausible', category: 'analytics', test: (h) => /plausible\.io\/js/i.test(h) },
  { name: 'Intercom', category: 'support', test: (h) => /widget\.intercom\.io|intercomcdn\.com/i.test(h) },
  { name: 'Zendesk', category: 'support', test: (h) => /static\.zdassets\.com|zendesk\.com\/embeddable/i.test(h) },
  { name: 'Crisp', category: 'support', test: (h) => /client\.crisp\.chat/i.test(h) },
  { name: 'Drift', category: 'support', test: (h) => /js\.driftt\.com/i.test(h) },
  { name: 'Calendly', category: 'sales', test: (h) => /assets\.calendly\.com|calendly\.com\//i.test(h) },
  { name: 'Cloudflare', category: 'infra', test: (_h, hdr) => /cloudflare/i.test(hdr['server'] || '') || Boolean(hdr['cf-ray']) },
  { name: 'Vercel', category: 'infra', test: (_h, hdr) => /vercel/i.test(hdr['server'] || '') || Boolean(hdr['x-vercel-id']) },
  { name: 'Netlify', category: 'infra', test: (_h, hdr) => /netlify/i.test(hdr['server'] || '') || Boolean(hdr['x-nf-request-id']) },
  { name: 'AWS CloudFront', category: 'infra', test: (_h, hdr) => /cloudfront/i.test(hdr['via'] || '') || Boolean(hdr['x-amz-cf-id']) },
  { name: 'Fastly', category: 'infra', test: (_h, hdr) => Boolean(hdr['x-served-by'] && /cache-/i.test(hdr['x-served-by'])) || Boolean(hdr['fastly-restarts']) },
  { name: 'Next.js', category: 'framework', test: (h, hdr) => /__NEXT_DATA__|\/_next\/static\//i.test(h) || /Next\.js/i.test(hdr['x-powered-by'] || '') },
  { name: 'WordPress', category: 'cms', test: (h) => /\/wp-content\/|\/wp-includes\//i.test(h) },
  { name: 'Webflow', category: 'cms', test: (h) => /website-files\.com|data-wf-site=/i.test(h) },
  { name: 'Framer', category: 'cms', test: (h) => /framerusercontent\.com|framer\.com/i.test(h) },
  { name: 'Wix', category: 'cms', test: (h) => /static\.wixstatic\.com/i.test(h) },
  { name: 'Squarespace', category: 'cms', test: (h) => /static1\.squarespace\.com/i.test(h) },
  { name: 'Sentry', category: 'monitoring', test: (h) => /browser\.sentry-cdn\.com|ingest\.sentry\.io/i.test(h) },
  { name: 'Datadog', category: 'monitoring', test: (h) => /datadoghq-browser-agent/i.test(h) },
  { name: 'OneTrust / Cookiebot', category: 'compliance', test: (h) => /cdn\.cookielaw\.org|consent\.cookiebot\.com/i.test(h) }
];

export function normalizeDomain(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('@') && !s.includes('://')) {
    s = s.split('@').pop();
  }
  s = s.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s,;]/)[0];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) return null;
  return s;
}

function decodeCfEmail(hex) {
  if (!hex || hex.length < 4 || hex.length % 2 !== 0) return null;
  try {
    const key = parseInt(hex.slice(0, 2), 16);
    let out = '';
    for (let i = 2; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    }
    return out.toLowerCase();
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, timeoutMs = 8000, accept = 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        accept,
        'accept-language': 'en-US,en;q=0.9'
      }
    });
    const headers = {};
    res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    const contentType = headers['content-type'] || '';
    let body = '';
    if (contentType.includes('text') || contentType.includes('json') || contentType.includes('xml') || !contentType) {
      const text = await res.text();
      body = text.slice(0, 450_000);
    }
    return { ok: res.ok, status: res.status, url: res.url, headers, body };
  } catch (err) {
    return { ok: false, status: 0, url, headers: {}, body: '', error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function extractEmails(html, domain) {
  const found = new Set();

  // 1. Cloudflare data-cfemail decoding
  for (const m of html.matchAll(/data-cfemail=["']([0-9a-fA-F]+)["']/g)) {
    const dec = decodeCfEmail(m[1]);
    if (dec) found.add(dec);
  }

  // 2. mailto: links
  for (const m of html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
    found.add(m[1].toLowerCase());
  }

  // 3. Visible text emails (strip scripts/styles first to reduce JS noise)
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');

  for (const m of stripped.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g)) {
    found.add(m[1].toLowerCase());
  }

  // 4. Obfuscated patterns: name [at] domain [dot] com
  for (const m of stripped.matchAll(/\b([a-zA-Z0-9._%+-]+)\s*(?:\[at\]|\(at\))\s*([a-zA-Z0-9.-]+)\s*(?:\[dot\]|\(dot\))\s*([a-zA-Z]{2,})\b/gi)) {
    found.add(`${m[1]}@${m[2]}.${m[3]}`.toLowerCase());
  }

  const clean = [...found].filter((e) => {
    const [local, host] = e.split('@');
    if (!local || !host) return false;
    if (EMAIL_BLOCKLIST_DOMAINS.has(host)) return false;
    if (/\.(png|jpg|jpeg|gif|svg|webp|css|js|woff|woff2|ico)$/i.test(host)) return false;
    if (local.includes('noreply') || local.includes('no-reply') || local.includes('donotreply')) return false;
    if (local.length > 48 || host.length > 80) return false;
    return true;
  });

  const sameDomain = clean.filter((e) => {
    const host = e.split('@')[1];
    return host === domain || host.endsWith('.' + domain);
  });
  const external = clean.filter((e) => !sameDomain.includes(e));

  // Sort: business/sales/hello first, privacy/legal last
  const scoreEmail = (e) => {
    const local = e.split('@')[0];
    let s = 0;
    if (['sales', 'hello', 'contact', 'info', 'hi', 'partners', 'business'].includes(local)) s += 20;
    else if (!ROLE_PREFIXES.has(local)) s += 15;
    if (['privacy', 'legal', 'dmca', 'abuse', 'security', 'dpo'].includes(local)) s -= 25;
    return s;
  };

  return {
    sameDomainEmails: sameDomain.sort((a, b) => scoreEmail(b) - scoreEmail(a)).slice(0, 10),
    externalEmails: external.sort((a, b) => scoreEmail(b) - scoreEmail(a)).slice(0, 5)
  };
}

function extractPhones(html) {
  const found = new Set();
  for (const m of html.matchAll(/tel:([+\d()\s.-]{7,24})/gi)) {
    const digits = m[1].replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) found.add(m[1].trim());
  }
  return [...found].slice(0, 5);
}

function extractSocials(html) {
  const socials = {
    linkedinUrl: null,
    twitterUrl: null,
    githubUrl: null,
    youtubeUrl: null,
    instagramUrl: null,
    facebookUrl: null,
    tiktokUrl: null
  };
  const patterns = [
    ['linkedinUrl', /https?:\/\/(?:www\.)?linkedin\.com\/company\/[a-zA-Z0-9._%-]+/i],
    ['twitterUrl', /https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/(?!intent|share|home|search)[a-zA-Z0-9_]{2,30}/i],
    ['githubUrl', /https?:\/\/(?:www\.)?github\.com\/(?!features|pricing|about|enterprise|login|signup)[a-zA-Z0-9_-]{2,40}/i],
    ['youtubeUrl', /https?:\/\/(?:www\.)?youtube\.com\/(?:@|c\/|channel\/)[a-zA-Z0-9_-]+/i],
    ['instagramUrl', /https?:\/\/(?:www\.)?instagram\.com\/(?!p\/|reel\/|explore)[a-zA-Z0-9._]{2,30}/i],
    ['facebookUrl', /https?:\/\/(?:www\.)?facebook\.com\/(?!sharer|share|tr\?|dialog)[a-zA-Z0-9._-]{2,40}/i],
    ['tiktokUrl', /https?:\/\/(?:www\.)?tiktok\.com\/@[a-zA-Z0-9._]+/i]
  ];
  for (const [key, rx] of patterns) {
    const m = html.match(rx);
    if (m) socials[key] = m[0].replace(/[)"'<>.,;]+$/, '');
  }
  return socials;
}

function extractMeta(html) {
  const getTag = (rx) => {
    const m = html.match(rx);
    return m ? m[1].replace(/\s+/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() : null;
  };
  const title = getTag(/<title[^>]*>([^<]{1,200})<\/title>/i);
  const ogSite = getTag(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']{1,120})["']/i)
    || getTag(/<meta[^>]+content=["']([^"']{1,120})["'][^>]+property=["']og:site_name["']/i);
  const description = getTag(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,300})["']/i)
    || getTag(/<meta[^>]+content=["']([^"']{1,300})["'][^>]+name=["']description["']/i)
    || getTag(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{1,300})["']/i);

  let companyName = ogSite || (title ? title.split(/[|\-–—:]/)[0].trim() : null);
  return { companyName, title, description };
}

function discoverSubpages(html, baseUrl, domain, limit) {
  if (limit <= 0) return [];
  const candidates = new Map();
  const priorityRules = [
    { rx: /\/(contact|contact-us|get-in-touch)\b/i, score: 100 },
    { rx: /\/(careers|jobs|hiring|join-us|work-with-us)\b/i, score: 95 },
    { rx: /\/(about|about-us|company|team)\b/i, score: 85 },
    { rx: /\/(imprint|impressum|legal|privacy)\b/i, score: 60 }
  ];

  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const href = m[1].trim();
    if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
    try {
      const resolved = new URL(href, baseUrl);
      const host = resolved.hostname.replace(/^www\./, '').toLowerCase();
      if (host !== domain && !host.endsWith('.' + domain)) continue;
      const pathname = resolved.pathname;
      if (!pathname || pathname === '/') continue;
      for (const rule of priorityRules) {
        if (rule.rx.test(pathname)) {
          const cleanUrl = `${resolved.origin}${pathname}`;
          if (!candidates.has(cleanUrl) || candidates.get(cleanUrl) < rule.score) {
            candidates.set(cleanUrl, rule.score);
          }
        }
      }
    } catch { /* ignore invalid URLs */ }
  }

  return [...candidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([u]) => u);
}

function detectAtsFromHtml(html) {
  const checks = [
    { platform: 'greenhouse', rx: /https?:\/\/(?:boards|job-boards)\.greenhouse\.io\/([a-zA-Z0-9_-]+)/i },
    { platform: 'lever', rx: /https?:\/\/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i },
    { platform: 'ashby', rx: /https?:\/\/jobs\.ashbyhq\.com\/([a-zA-Z0-9._-]+)/i },
    { platform: 'workable', rx: /https?:\/\/apply\.workable\.com\/([a-zA-Z0-9_-]+)/i },
    { platform: 'smartrecruiters', rx: /https?:\/\/(?:jobs|careers)\.smartrecruiters\.com\/([a-zA-Z0-9_-]+)/i }
  ];
  for (const c of checks) {
    const m = html.match(c.rx);
    if (m && m[1] && !['embed', 'jobs', 'api'].includes(m[1].toLowerCase())) {
      return { platform: c.platform, slug: m[1] };
    }
  }
  return null;
}

async function fetchAtsJobs(ats, domainSlug, timeoutMs) {
  const candidates = ats
    ? [ats]
    : [
        { platform: 'greenhouse', slug: domainSlug },
        { platform: 'ashby', slug: domainSlug },
        { platform: 'lever', slug: domainSlug }
      ];

  for (const c of candidates) {
    if (c.platform === 'greenhouse') {
      const r = await fetchWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(c.slug)}/jobs`, timeoutMs, 'application/json');
      if (r.ok && r.body) {
        try {
          const data = JSON.parse(r.body);
          if (Array.isArray(data.jobs)) {
            return {
              atsPlatform: 'Greenhouse',
              atsSlug: c.slug,
              openJobsCount: data.jobs.length,
              sampleOpenRoles: data.jobs.slice(0, 5).map((j) => j.title)
            };
          }
        } catch {}
      }
    } else if (c.platform === 'ashby') {
      const r = await fetchWithTimeout(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(c.slug)}`, timeoutMs, 'application/json');
      if (r.ok && r.body) {
        try {
          const data = JSON.parse(r.body);
          if (Array.isArray(data.jobs)) {
            return {
              atsPlatform: 'Ashby',
              atsSlug: c.slug,
              openJobsCount: data.jobs.length,
              sampleOpenRoles: data.jobs.slice(0, 5).map((j) => j.title)
            };
          }
        } catch {}
      }
    } else if (c.platform === 'lever') {
      const r = await fetchWithTimeout(`https://api.lever.co/v0/postings/${encodeURIComponent(c.slug)}?mode=json`, timeoutMs, 'application/json');
      if (r.ok && r.body) {
        try {
          const data = JSON.parse(r.body);
          if (Array.isArray(data)) {
            return {
              atsPlatform: 'Lever',
              atsSlug: c.slug,
              openJobsCount: data.length,
              sampleOpenRoles: data.slice(0, 5).map((j) => j.text)
            };
          }
        } catch {}
      }
    } else if (c.platform === 'smartrecruiters') {
      const r = await fetchWithTimeout(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(c.slug)}/postings?limit=10`, timeoutMs, 'application/json');
      if (r.ok && r.body) {
        try {
          const data = JSON.parse(r.body);
          if (typeof data.totalFound === 'number') {
            return {
              atsPlatform: 'SmartRecruiters',
              atsSlug: c.slug,
              openJobsCount: data.totalFound,
              sampleOpenRoles: (data.content || []).slice(0, 5).map((j) => j.name)
            };
          }
        } catch {}
      }
    }
  }
  return { atsPlatform: null, atsSlug: null, openJobsCount: 0, sampleOpenRoles: [] };
}

async function inspectDns(domain) {
  let mxHosts = [];
  let txtRecords = [];
  let dmarcRecords = [];

  try {
    const mx = await dns.resolveMx(domain);
    mxHosts = mx.sort((a, b) => a.priority - b.priority).map((m) => m.exchange.toLowerCase());
  } catch {}

  try {
    const txt = await dns.resolveTxt(domain);
    txtRecords = txt.map((parts) => parts.join(''));
  } catch {}

  try {
    const dmarc = await dns.resolveTxt(`_dmarc.${domain}`);
    dmarcRecords = dmarc.map((parts) => parts.join(''));
  } catch {}

  const mxJoined = mxHosts.join(' ');
  let emailProvider = 'None';
  if (mxHosts.length > 0) {
    if (/google\.com|googlemail\.com/i.test(mxJoined)) emailProvider = 'Google Workspace';
    else if (/outlook\.com|protection\.outlook\.com/i.test(mxJoined)) emailProvider = 'Microsoft 365';
    else if (/pphosted\.com/i.test(mxJoined)) emailProvider = 'Proofpoint';
    else if (/mimecast\.com/i.test(mxJoined)) emailProvider = 'Mimecast';
    else if (/zoho\.com|zoho\.eu/i.test(mxJoined)) emailProvider = 'Zoho Mail';
    else if (/protonmail\.ch/i.test(mxJoined)) emailProvider = 'Proton Mail';
    else if (/messagingengine\.com/i.test(mxJoined)) emailProvider = 'Fastmail';
    else if (/amazonaws\.com/i.test(mxJoined)) emailProvider = 'Amazon SES';
    else if (/cloudflare\.net/i.test(mxJoined)) emailProvider = 'Cloudflare Email';
    else emailProvider = `Custom (${mxHosts[0]})`;
  }

  const spf = txtRecords.find((t) => /^v=spf1\b/i.test(t)) || null;
  const dmarc = dmarcRecords.find((t) => /^v=dmarc1\b/i.test(t)) || null;
  const dmarcPolicyMatch = dmarc?.match(/\bp=(reject|quarantine|none)\b/i);
  const dmarcPolicy = dmarcPolicyMatch ? dmarcPolicyMatch[1].toLowerCase() : null;

  let score = 0;
  if (mxHosts.length > 0) score += 50;
  if (spf) score += 25;
  if (dmarcPolicy === 'reject') score += 25;
  else if (dmarcPolicy === 'quarantine') score += 20;
  else if (dmarcPolicy === 'none') score += 10;

  return {
    hasMx: mxHosts.length > 0,
    emailProvider,
    mxHosts: mxHosts.slice(0, 3),
    hasSpf: Boolean(spf),
    dmarcPolicy,
    emailReadinessScore: score
  };
}

async function inspectShopify(origin, timeoutMs) {
  const r = await fetchWithTimeout(`${origin}/products.json?limit=250`, timeoutMs, 'application/json');
  if (!r.ok || !r.body) return null;
  try {
    const data = JSON.parse(r.body);
    if (!Array.isArray(data.products)) return null;
    const prices = [];
    const types = new Set();
    for (const p of data.products) {
      if (p.product_type) types.add(p.product_type);
      for (const v of p.variants || []) {
        const n = Number.parseFloat(v.price);
        if (Number.isFinite(n) && n > 0) prices.push(n);
      }
    }
    prices.sort((a, b) => a - b);
    const avg = prices.length ? Number((prices.reduce((s, x) => s + x, 0) / prices.length).toFixed(2)) : null;
    return {
      shopifyProductCountSample: data.products.length,
      shopifyMinPrice: prices.length ? prices[0] : null,
      shopifyMaxPrice: prices.length ? prices[prices.length - 1] : null,
      shopifyAvgPrice: avg,
      shopifyTopCategories: [...types].slice(0, 5)
    };
  } catch {
    return null;
  }
}

export async function enrichDomain(rawInput, options = {}) {
  const startedAt = Date.now();
  const maxSubpages = options.maxSubpagesPerDomain ?? 3;
  const checkHiring = options.checkHiringSignals ?? true;
  const checkShopify = options.checkShopifyCatalog ?? true;
  const timeoutMs = options.requestTimeoutMs ?? 8000;

  const domain = normalizeDomain(rawInput);
  if (!domain) {
    return { input: rawInput, domain: null, status: 'invalid_domain', elapsedMs: Date.now() - startedAt };
  }

  const [home, dnsInfo] = await Promise.all([
    fetchWithTimeout(`https://${domain}`, timeoutMs),
    inspectDns(domain)
  ]);

  if (!home.ok && !dnsInfo.hasMx) {
    return {
      input: rawInput,
      domain,
      status: 'unreachable',
      httpStatus: home.status,
      error: home.error || `HTTP ${home.status}`,
      ...dnsInfo,
      elapsedMs: Date.now() - startedAt
    };
  }

  let origin = `https://${domain}`;
  try {
    if (home.url) origin = new URL(home.url).origin;
  } catch {}

  const subpageUrls = home.body ? discoverSubpages(home.body, origin, domain, maxSubpages) : [];
  const subpageResults = await Promise.all(subpageUrls.map((u) => fetchWithTimeout(u, timeoutMs)));
  const combinedHtml = [home.body, ...subpageResults.map((r) => r.body)].join('\n');

  const meta = extractMeta(home.body || '');
  const { sameDomainEmails, externalEmails } = extractEmails(combinedHtml, domain);
  const phones = extractPhones(combinedHtml);
  const socials = extractSocials(combinedHtml);

  const techMatches = TECH_SIGNATURES.filter((sig) => sig.test(combinedHtml, home.headers)).map((s) => s.name);
  const isShopify = techMatches.includes('Shopify');

  const domainSlug = domain.split('.')[0];
  const detectedAts = detectAtsFromHtml(combinedHtml);

  const [atsInfo, shopifyInfo] = await Promise.all([
    checkHiring ? fetchAtsJobs(detectedAts, domainSlug, timeoutMs) : Promise.resolve({ atsPlatform: null, atsSlug: null, openJobsCount: 0, sampleOpenRoles: [] }),
    (checkShopify && isShopify) ? inspectShopify(origin, timeoutMs) : Promise.resolve(null)
  ]);

  return {
    domain,
    finalUrl: home.url || origin,
    status: home.ok ? 'enriched' : 'dns_only',
    httpStatus: home.status,
    pagesChecked: 1 + subpageResults.filter((r) => r.ok).length,
    companyName: meta.companyName,
    description: meta.description,
    primaryEmail: sameDomainEmails[0] || null,
    emails: sameDomainEmails,
    externalEmails,
    phones,
    ...socials,
    ...dnsInfo,
    techStack: techMatches,
    isShopify,
    shopifyProductCount: shopifyInfo?.shopifyProductCountSample ?? null,
    shopifyPriceRange: shopifyInfo?.shopifyMinPrice != null ? `$${shopifyInfo.shopifyMinPrice}–$${shopifyInfo.shopifyMaxPrice} (avg $${shopifyInfo.shopifyAvgPrice})` : null,
    shopifyTopCategories: shopifyInfo?.shopifyTopCategories ?? [],
    ...atsInfo,
    elapsedMs: Date.now() - startedAt
  };
}
