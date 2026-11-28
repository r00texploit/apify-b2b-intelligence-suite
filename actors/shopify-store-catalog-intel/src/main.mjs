import { Actor, log } from 'apify';

const UA = 'Mozilla/5.0 (compatible; ShopifyIntelBot/1.0; +https://apify.com)';
const DEFAULT_STORES = ['kith.com', 'chubbiesshorts.com', 'allbirds.com'];

const APP_SIGNATURES = [
  ['Klaviyo', /static\.klaviyo\.com|a\.klaviyo\.com/i],
  ['Yotpo', /staticw2\.yotpo\.com|yotpo\.com/i],
  ['Judge.me', /cdn\.judge\.me|judgeme/i],
  ['Loox', /loox\.io/i],
  ['Okendo', /okendo\.io/i],
  ['Recharge', /rechargeapps\.com|rechargepayments/i],
  ['Gorgias', /config\.gorgias\.chat|gorgias\.io/i],
  ['Attentive', /cdn\.attn\.tv|attentivemobile/i],
  ['Postscript', /sdk\.postscript\.io/i],
  ['Triple Whale', /api\.config-security\.com|triplewhale/i],
  ['Omnisend', /omnisnippet1\.com|omnisend/i],
  ['Smile.io', /cdn\.sweettooth\.io|smile\.io/i],
  ['Rebuy', /cdn\.rebuyengine\.com/i],
  ['Privy', /widget\.privy\.com/i],
  ['Klarna', /x\.klarnacdn\.net|klarna/i],
  ['Afterpay', /js\.afterpay\.com|static\.afterpay\.com/i],
  ['Shop Pay', /shop-pay|shopify\.com\/shop-pay/i],
  ['Meta Pixel', /connect\.facebook\.net\/.*\/fbevents\.js|fbq\(/i],
  ['TikTok Pixel', /analytics\.tiktok\.com/i],
  ['Google Analytics 4', /gtag\/js\?id=G-|googletagmanager\.com/i],
  ['Hotjar', /static\.hotjar\.com/i],
  ['Loop Returns', /loopreturns\.com/i],
  ['Tapcart', /tapcart/i],
  ['Stamped.io', /cdn1\.stamped\.io/i],
  ['Zendesk', /static\.zdassets\.com/i]
];

function normDomain(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : null;
}

async function fetchT(url, timeoutMs = 10000, accept = '*/*') {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: c.signal, headers: { 'user-agent': UA, accept } });
    const headers = {};
    r.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    const text = (await r.text()).slice(0, 600_000);
    return { ok: r.ok, status: r.status, url: r.url, headers, text };
  } catch (e) {
    return { ok: false, status: 0, url, headers: {}, text: '', error: String(e?.message || e) };
  } finally {
    clearTimeout(t);
  }
}

async function analyzeStore(domain, maxProducts) {
  const home = await fetchT(`https://${domain}`, 10000, 'text/html,*/*;q=0.8');
  if (!home.ok) return { domain, status: 'unreachable', httpStatus: home.status, isShopify: false };
  const origin = new URL(home.url).origin;
  const isShopify = /cdn\.shopify\.com|Shopify\.theme/i.test(home.text) || Boolean(home.headers['x-shopid'] || home.headers['x-shopify-stage']);
  const titleM = home.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const storeName = titleM ? titleM[1].replace(/\s+/g, ' ').trim().split(/[|\-–—]/)[0].trim() : domain;
  const detectedApps = APP_SIGNATURES.filter(([, rx]) => rx.test(home.text)).map(([n]) => n);

  const [prodRes, collRes] = await Promise.all([
    fetchT(`${origin}/products.json?limit=${maxProducts}`, 10000, 'application/json'),
    fetchT(`${origin}/collections.json?limit=50`, 8000, 'application/json')
  ]);

  let products = [];
  if (prodRes.ok) {
    try { const j = JSON.parse(prodRes.text); if (Array.isArray(j.products)) products = j.products; } catch {}
  }
  let collectionsCount = null;
  if (collRes.ok) {
    try { const j = JSON.parse(collRes.text); if (Array.isArray(j.collections)) collectionsCount = j.collections.length; } catch {}
  }

  const prices = [];
  let variantsTotal = 0;
  let variantsAvailable = 0;
  let discountedProducts = 0;
  const vendors = new Map();
  const types = new Map();

  for (const p of products) {
    if (p.vendor) vendors.set(p.vendor, (vendors.get(p.vendor) || 0) + 1);
    if (p.product_type) types.set(p.product_type, (types.get(p.product_type) || 0) + 1);
    let hasDiscount = false;
    for (const v of p.variants || []) {
      variantsTotal++;
      if (v.available) variantsAvailable++;
      const pr = Number.parseFloat(v.price);
      const cmp = Number.parseFloat(v.compare_at_price);
      if (Number.isFinite(pr) && pr > 0) prices.push(pr);
      if (Number.isFinite(cmp) && Number.isFinite(pr) && cmp > pr) hasDiscount = true;
    }
    if (hasDiscount) discountedProducts++;
  }

  prices.sort((a, b) => a - b);
  const avgPrice = prices.length ? Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2)) : null;
  const medianPrice = prices.length ? prices[Math.floor(prices.length / 2)] : null;
  const topMap = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);

  return {
    domain,
    finalUrl: home.url,
    storeName,
    status: 'analyzed',
    isShopify: isShopify || products.length > 0,
    catalogPublic: products.length > 0,
    productsSampled: products.length,
    variantsSampled: variantsTotal,
    collectionsSampled: collectionsCount,
    inStockPct: variantsTotal ? Number(((variantsAvailable / variantsTotal) * 100).toFixed(1)) : null,
    minPrice: prices.length ? prices[0] : null,
    medianPrice,
    avgPrice,
    maxPrice: prices.length ? prices[prices.length - 1] : null,
    priceRange: prices.length ? `$${prices[0]}–$${prices[prices.length - 1]}` : null,
    discountProductsPct: products.length ? Number(((discountedProducts / products.length) * 100).toFixed(1)) : null,
    topVendors: topMap(vendors),
    topProductTypes: topMap(types),
    detectedAppsCount: detectedApps.length,
    detectedApps,
    sampleProducts: products.slice(0, 5).map((p) => ({ title: p.title, handle: p.handle, type: p.product_type, price: p.variants?.[0]?.price }))
  };
}

await Actor.init();
try {
  const input = (await Actor.getInput()) ?? {};
  const raw = Array.isArray(input.storeDomains) && input.storeDomains.length > 0 ? input.storeDomains : DEFAULT_STORES;
  const domains = [...new Set(raw.map(normDomain).filter(Boolean))];
  const maxProducts = Math.max(10, Math.min(250, Number(input.maxProductsPerStore) || 250));
  const concurrency = Math.max(1, Math.min(20, Number(input.concurrency) || 8));

  let cursor = 0;
  let budgetReached = false;
  async function worker() {
    while (!budgetReached && cursor < domains.length) {
      const d = domains[cursor++];
      const res = await analyzeStore(d, maxProducts);
      if (res.status === 'analyzed') {
        try {
          const c = await Actor.charge({ eventName: 'store-analyzed', count: 1 });
          if (c?.eventChargeLimitReached) budgetReached = true;
        } catch (err) { log.warning(`Charge skipped: ${err?.message || err}`); }
      }
      await Actor.pushData(res);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, domains.length) }, () => worker()));
} finally {
  await Actor.exit();
}
