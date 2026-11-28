import { Actor, log } from 'apify';

// SEC EDGAR requires a descriptive Company/Email User-Agent header (no "Bot")
const SEC_HEADERS = {
  'User-Agent': 'BoomingTuxedoAnalytics research@boomingtuxedo.com',
  Accept: 'application/json',
  'Accept-Encoding': 'gzip, deflate'
};
const DEFAULT_TICKERS = ['AAPL', 'MSFT', 'NVDA'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function secGet(url) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(url, { headers: SEC_HEADERS, signal: c.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function latestUsGaapFact(facts, tagCandidates) {
  const gaap = facts?.facts?.['us-gaap'];
  if (!gaap) return null;
  for (const tag of tagCandidates) {
    const usd = gaap[tag]?.units?.USD;
    if (Array.isArray(usd) && usd.length > 0) {
      const sorted = [...usd].filter((x) => x.val != null && x.end).sort((a, b) => String(b.end).localeCompare(String(a.end)));
      if (sorted[0]) return { val: sorted[0].val, end: sorted[0].end, form: sorted[0].form, tag };
    }
  }
  return null;
}

await Actor.init();
try {
  const input = (await Actor.getInput()) ?? {};
  const rawTickers = Array.isArray(input.tickers) && input.tickers.length > 0 ? input.tickers : DEFAULT_TICKERS;
  const formTypes = new Set((Array.isArray(input.formTypes) ? input.formTypes : ['10-K', '10-Q', '8-K']).map((f) => String(f).trim().toUpperCase()).filter(Boolean));
  const maxFilings = Math.max(1, Math.min(100, Number(input.maxFilingsPerCompany) || 5));
  const includeFinancials = input.includeKeyFinancials !== false;

  const tickerMapRaw = await secGet('https://www.sec.gov/files/company_tickers.json');
  const tickerToCik = new Map();
  if (tickerMapRaw) {
    for (const entry of Object.values(tickerMapRaw)) {
      if (entry?.ticker && entry?.cik_str != null) {
        tickerToCik.set(String(entry.ticker).toUpperCase(), String(entry.cik_str).padStart(10, '0'));
      }
    }
  }

  let budgetReached = false;
  let totalEmitted = 0;

  for (const raw of rawTickers) {
    if (budgetReached) break;
    const key = String(raw || '').trim().toUpperCase();
    const cik10 = /^\d+$/.test(key) ? key.padStart(10, '0') : tickerToCik.get(key);
    if (!cik10) {
      log.warning(`Unknown ticker/CIK: ${raw}`);
      continue;
    }

    // Respect SEC fair-access rate limit (<10 req/sec)
    await sleep(150);
    const sub = await secGet(`https://data.sec.gov/submissions/CIK${cik10}.json`);
    if (!sub?.filings?.recent) continue;

    let financials = {};
    if (includeFinancials) {
      await sleep(150);
      const facts = await secGet(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik10}.json`);
      if (facts) {
        const rev = latestUsGaapFact(facts, ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet']);
        const ni = latestUsGaapFact(facts, ['NetIncomeLoss']);
        const assets = latestUsGaapFact(facts, ['Assets']);
        const cash = latestUsGaapFact(facts, ['CashAndCashEquivalentsAtCarryingValue']);
        financials = {
          latestRevenueUsd: rev?.val ?? null,
          latestRevenuePeriodEnd: rev?.end ?? null,
          latestNetIncomeUsd: ni?.val ?? null,
          latestAssetsUsd: assets?.val ?? null,
          latestCashUsd: cash?.val ?? null
        };
      }
    }

    const rec = sub.filings.recent;
    const n = (rec.form || []).length;
    let emittedForCompany = 0;
    const cikNumeric = String(Number(cik10));

    for (let i = 0; i < n && emittedForCompany < maxFilings && !budgetReached; i++) {
      const form = String(rec.form[i] || '').toUpperCase();
      if (formTypes.size > 0 && !formTypes.has(form)) continue;
      const acc = String(rec.accessionNumber[i] || '');
      const accClean = acc.replace(/-/g, '');
      const doc = rec.primaryDocument?.[i] || '';
      const row = {
        ticker: (sub.tickers?.[0] || key).toUpperCase(),
        cik: cik10,
        companyName: sub.name || null,
        sicDescription: sub.sicDescription || null,
        exchange: sub.exchanges?.[0] || null,
        form,
        filingDate: rec.filingDate?.[i] || null,
        reportDate: rec.reportDate?.[i] || null,
        accessionNumber: acc,
        primaryDocDescription: rec.primaryDocDescription?.[i] || null,
        documentUrl: accClean && doc ? `https://www.sec.gov/Archives/edgar/data/${cikNumeric}/${accClean}/${doc}` : null,
        ...financials
      };

      try {
        const c = await Actor.charge({ eventName: 'filing-extracted', count: 1 });
        if (c?.eventChargeLimitReached) budgetReached = true;
      } catch (err) { log.warning(`Charge skipped: ${err?.message || err}`); }

      await Actor.pushData(row);
      emittedForCompany++;
      totalEmitted++;
    }
  }

  log.info(`SEC EDGAR run complete: ${totalEmitted} filing(s) emitted.`);
} finally {
  await Actor.exit();
}
