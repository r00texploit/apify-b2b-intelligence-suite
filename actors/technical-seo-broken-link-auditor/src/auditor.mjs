const UA = 'Mozilla/5.0 (compatible; TechnicalSEOAuditor/1.0; +https://apify.com)';

export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

async function fetchPage(url, timeoutMs = 10000, method = 'GET') {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
    });
    const ttfbMs = Date.now() - t0;
    const html = method === 'GET' ? (await res.text()).slice(0, 600_000) : '';
    return { ok: res.ok, status: res.status, finalUrl: res.url, ttfbMs, html };
  } catch (err) {
    return { ok: false, status: 0, finalUrl: url, ttfbMs: Date.now() - t0, html: '', error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function getMeta(html, attrName, attrVal) {
  const rx1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']*)["']`, 'i');
  const rx2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+${attrName}=["']${attrVal}["']`, 'i');
  const m = html.match(rx1) || html.match(rx2);
  return m ? m[1].replace(/\s+/g, ' ').trim() : null;
}

function extractSchemaTypes(html) {
  const types = new Set();
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (node['@type']) {
          const t = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
          t.forEach((x) => types.add(String(x)));
        }
        if (node['@graph']) visit(node['@graph']);
      };
      visit(parsed);
    } catch {}
  }
  return [...types];
}

export async function auditUrl(rawUrl, options = {}) {
  const url = normalizeUrl(rawUrl);
  if (!url) return { input: rawUrl, url: null, status: 'invalid_url' };

  const page = await fetchPage(url, 10000, 'GET');
  const issues = [];
  let score = 100;

  if (!page.ok) {
    return {
      url,
      finalUrl: page.finalUrl,
      status: 'failed',
      httpStatus: page.status,
      ttfbMs: page.ttfbMs,
      seoScore: 0,
      criticalIssuesCount: 1,
      issues: [{ severity: 'critical', code: 'http_error', message: `Page returned HTTP ${page.status || page.error}` }]
    };
  }

  const html = page.html;
  const origin = new URL(page.finalUrl).origin;

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;
  const metaDescription = getMeta(html, 'name', 'description');
  const robotsMeta = getMeta(html, 'name', 'robots');
  const viewport = getMeta(html, 'name', 'viewport');
  const ogTitle = getMeta(html, 'property', 'og:title');
  const ogImage = getMeta(html, 'property', 'og:image');

  const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
    || html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  const canonicalUrl = canonicalMatch ? canonicalMatch[1].trim() : null;

  const h1Count = [...html.matchAll(/<h1\b[^>]*>/gi)].length;
  const h2Count = [...html.matchAll(/<h2\b[^>]*>/gi)].length;

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imagesMissingAlt = imgs.filter((tag) => !/\balt=["'][^"']+["']/i.test(tag)).length;

  const textBody = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = textBody ? textBody.split(' ').length : 0;
  const schemaTypes = extractSchemaTypes(html);

  const [robotsRes, sitemapRes] = await Promise.all([
    fetchPage(`${origin}/robots.txt`, 5000, 'HEAD'),
    fetchPage(`${origin}/sitemap.xml`, 5000, 'HEAD')
  ]);

  // Score & Issue rules
  if (!page.finalUrl.startsWith('https://')) {
    score -= 15;
    issues.push({ severity: 'critical', code: 'no_https', message: 'Page is not served over HTTPS.' });
  }
  if (!title) {
    score -= 15;
    issues.push({ severity: 'critical', code: 'missing_title', message: 'Missing <title> tag.' });
  } else if (title.length < 25 || title.length > 65) {
    score -= 5;
    issues.push({ severity: 'warning', code: 'title_length', message: `Title length is ${title.length} chars (target 30–60).` });
  }
  if (!metaDescription) {
    score -= 10;
    issues.push({ severity: 'warning', code: 'missing_meta_desc', message: 'Missing meta description.' });
  } else if (metaDescription.length < 70 || metaDescription.length > 165) {
    score -= 4;
    issues.push({ severity: 'info', code: 'meta_desc_length', message: `Meta description is ${metaDescription.length} chars (target 120–160).` });
  }
  if (h1Count === 0) {
    score -= 10;
    issues.push({ severity: 'warning', code: 'missing_h1', message: 'No <h1> heading found.' });
  } else if (h1Count > 1) {
    score -= 4;
    issues.push({ severity: 'info', code: 'multiple_h1', message: `${h1Count} <h1> headings found (prefer 1).` });
  }
  if (!canonicalUrl) {
    score -= 6;
    issues.push({ severity: 'warning', code: 'missing_canonical', message: 'No canonical link tag found.' });
  }
  if (robotsMeta && /noindex/i.test(robotsMeta)) {
    score -= 15;
    issues.push({ severity: 'critical', code: 'noindex', message: `Page has robots="${robotsMeta}".` });
  }
  if (!viewport) {
    score -= 8;
    issues.push({ severity: 'warning', code: 'missing_viewport', message: 'Missing mobile viewport meta tag.' });
  }
  if (!ogTitle || !ogImage) {
    score -= 4;
    issues.push({ severity: 'info', code: 'incomplete_og', message: 'Missing og:title or og:image social preview tag.' });
  }
  if (schemaTypes.length === 0) {
    score -= 4;
    issues.push({ severity: 'info', code: 'no_json_ld', message: 'No JSON-LD structured data detected.' });
  }
  if (imagesMissingAlt > 0) {
    score -= Math.min(8, imagesMissingAlt * 2);
    issues.push({ severity: 'warning', code: 'missing_alt', message: `${imagesMissingAlt} of ${imgs.length} images missing alt text.` });
  }
  if (wordCount < 250) {
    score -= 5;
    issues.push({ severity: 'info', code: 'thin_content', message: `Low visible word count (${wordCount} words).` });
  }
  if (page.ttfbMs > 1800) {
    score -= 6;
    issues.push({ severity: 'warning', code: 'slow_ttfb', message: `Slow response time (${page.ttfbMs} ms).` });
  }

  // Optional outgoing broken-link spot check
  const brokenLinks = [];
  let linksChecked = 0;
  if (options.checkBrokenLinks !== false && (options.maxLinksToCheckPerPage ?? 12) > 0) {
    const linkSet = new Set();
    for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
      const h = m[1].trim();
      if (!h || h.startsWith('mailto:') || h.startsWith('tel:') || h.startsWith('javascript:')) continue;
      try {
        const resolved = new URL(h, page.finalUrl);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          linkSet.add(resolved.toString());
        }
      } catch {}
    }
    const sampleLinks = [...linkSet].slice(0, options.maxLinksToCheckPerPage ?? 12);
    linksChecked = sampleLinks.length;
    const checks = await Promise.all(sampleLinks.map(async (lnk) => {
      let r = await fetchPage(lnk, 5000, 'HEAD');
      if (r.status === 405 || r.status === 403) r = await fetchPage(lnk, 5000, 'GET');
      return { url: lnk, status: r.status, ok: r.status >= 200 && r.status < 400 };
    }));
    for (const c of checks) {
      if (!c.ok && c.status !== 403 && c.status !== 429) {
        brokenLinks.push({ url: c.url, status: c.status });
      }
    }
    if (brokenLinks.length > 0) {
      score -= Math.min(15, brokenLinks.length * 5);
      issues.push({ severity: 'critical', code: 'broken_links', message: `${brokenLinks.length} broken link(s) detected.` });
    }
  }

  const finalScore = Math.max(0, Math.min(100, score));
  return {
    url,
    finalUrl: page.finalUrl,
    status: 'audited',
    httpStatus: page.status,
    ttfbMs: page.ttfbMs,
    seoScore: finalScore,
    title,
    titleLength: title ? title.length : 0,
    metaDescription,
    metaDescLength: metaDescription ? metaDescription.length : 0,
    canonicalUrl,
    robotsMeta,
    hasRobotsTxt: robotsRes.ok,
    hasSitemapXml: sitemapRes.ok,
    h1Count,
    h2Count,
    wordCount,
    totalImages: imgs.length,
    imagesMissingAlt,
    schemaTypes,
    hasOpenGraph: Boolean(ogTitle && ogImage),
    linksChecked,
    brokenLinksCount: brokenLinks.length,
    brokenLinks,
    criticalIssuesCount: issues.filter((i) => i.severity === 'critical').length,
    issues
  };
}
