const USER_AGENT = 'Mozilla/5.0 (compatible; DirectATSJobsBot/1.0; +https://apify.com)';

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function parseCompanyTarget(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const gh = s.match(/(?:boards|job-boards)\.greenhouse\.io\/([a-zA-Z0-9_-]+)/i);
  if (gh) return { platform: 'greenhouse', slug: gh[1].toLowerCase() };
  const ab = s.match(/jobs\.ashbyhq\.com\/([a-zA-Z0-9._-]+)/i);
  if (ab) return { platform: 'ashby', slug: ab[1].toLowerCase() };
  const lv = s.match(/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i);
  if (lv) return { platform: 'lever', slug: lv[1].toLowerCase() };
  const sr = s.match(/(?:jobs|careers)\.smartrecruiters\.com\/([a-zA-Z0-9_-]+)/i);
  if (sr) return { platform: 'smartrecruiters', slug: sr[1].toLowerCase() };

  const cleaned = s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
  const slug = cleaned.includes('.') ? cleaned.split('.')[0] : cleaned;
  if (!/^[a-z0-9._-]{2,64}$/.test(slug)) return null;
  return { platform: null, slug };
}

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function queryGreenhouse(slug) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`);
  if (!data || !Array.isArray(data.jobs)) return null;
  return data.jobs.map((j) => {
    const loc = j.location?.name || '';
    return {
      company: slug,
      atsPlatform: 'Greenhouse',
      jobId: String(j.id),
      title: j.title || '',
      department: (j.departments || []).map((d) => d.name).filter(Boolean).join(', ') || null,
      location: loc || null,
      isRemote: /remote/i.test(loc) || /remote/i.test(j.title || ''),
      employmentType: null,
      compensation: null,
      publishedAt: j.updated_at || j.first_published || null,
      applyUrl: j.absolute_url || null,
      descriptionSnippet: stripHtml(j.content).slice(0, 400) || null
    };
  });
}

async function queryAshby(slug) {
  const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
  if (!data || !Array.isArray(data.jobs)) return null;
  return data.jobs.map((j) => {
    const loc = j.location || '';
    return {
      company: slug,
      atsPlatform: 'Ashby',
      jobId: String(j.id),
      title: j.title || '',
      department: j.department || j.team || null,
      location: loc || null,
      isRemote: Boolean(j.isRemote) || /remote/i.test(loc),
      employmentType: j.employmentType || null,
      compensation: j.compensation?.compensationTierSummary || null,
      publishedAt: j.publishedAt || null,
      applyUrl: j.applyUrl || j.jobUrl || null,
      descriptionSnippet: stripHtml(j.descriptionPlain || j.descriptionHtml).slice(0, 400) || null
    };
  });
}

async function queryLever(slug) {
  const data = await fetchJson(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
  if (!Array.isArray(data)) return null;
  return data.map((j) => {
    const loc = j.categories?.location || '';
    const comp = j.salaryRange ? `${j.salaryRange.currency || ''}${j.salaryRange.min || ''}–${j.salaryRange.max || ''}` : null;
    return {
      company: slug,
      atsPlatform: 'Lever',
      jobId: String(j.id),
      title: j.text || '',
      department: j.categories?.department || j.categories?.team || null,
      location: loc || null,
      isRemote: j.workplaceType === 'remote' || /remote/i.test(loc),
      employmentType: j.categories?.commitment || null,
      compensation: comp,
      publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
      applyUrl: j.hostedUrl || j.applyUrl || null,
      descriptionSnippet: stripHtml(j.descriptionPlain || j.description).slice(0, 400) || null
    };
  });
}

async function querySmartRecruiters(slug) {
  const data = await fetchJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=100`);
  if (!data || !Array.isArray(data.content)) return null;
  return data.content.map((j) => {
    const loc = [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(', ');
    return {
      company: slug,
      atsPlatform: 'SmartRecruiters',
      jobId: String(j.id),
      title: j.name || '',
      department: j.department?.label || null,
      location: loc || null,
      isRemote: Boolean(j.location?.remote) || /remote/i.test(loc),
      employmentType: j.typeOfEmployment?.label || null,
      compensation: null,
      publishedAt: j.releasedDate || null,
      applyUrl: j.ref ? `https://jobs.smartrecruiters.com/${slug}/${j.id}` : null,
      descriptionSnippet: null
    };
  });
}

export async function fetchCompanyJobs(rawCompany) {
  const target = parseCompanyTarget(rawCompany);
  if (!target) return [];

  const handlers = {
    greenhouse: queryGreenhouse,
    ashby: queryAshby,
    lever: queryLever,
    smartrecruiters: querySmartRecruiters
  };

  if (target.platform && handlers[target.platform]) {
    return (await handlers[target.platform](target.slug)) || [];
  }

  for (const key of ['greenhouse', 'ashby', 'lever', 'smartrecruiters']) {
    const res = await handlers[key](target.slug);
    if (res && res.length > 0) return res;
  }
  return [];
}
