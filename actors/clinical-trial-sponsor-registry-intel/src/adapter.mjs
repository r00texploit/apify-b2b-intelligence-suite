import {
  ValidationError,
  isValidIsoCalendarDate,
  normalizeWhitespace,
  truncateText,
  validateBoundedInt,
  validateRequestTimeoutMs,
} from './runtime.mjs';

export const CTGOV_ORIGIN = 'https://clinicaltrials.gov';
export const CTGOV_STUDIES_URL = 'https://clinicaltrials.gov/api/v2/studies';
export const MAX_PAGES = 20;
export const PAGE_SIZE = 50;

export const ALLOWED_STATUSES = Object.freeze([
  'NOT_YET_RECRUITING',
  'RECRUITING',
  'ENROLLING_BY_INVITATION',
  'ACTIVE_NOT_RECRUITING',
  'SUSPENDED',
  'TERMINATED',
  'COMPLETED',
  'WITHDRAWN',
]);
const ALLOWED_STATUS_SET = new Set(ALLOWED_STATUSES);

const NCT_ID_RE = /^NCT\d{8}$/;

export function validateClinicalTrialsInput(raw = {}, todayUtcIso = new Date().toISOString().slice(0, 10)) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Input must be a JSON object.');
  }

  if (typeof raw.sponsorQuery !== 'string') {
    throw new ValidationError('sponsorQuery is required and must be a string (2–160 characters).');
  }
  const sponsorQuery = normalizeWhitespace(raw.sponsorQuery);
  if (sponsorQuery.length < 2 || sponsorQuery.length > 160) {
    throw new ValidationError('sponsorQuery must be 2–160 characters.');
  }

  let leadSponsorExactName = null;
  if (raw.leadSponsorExactName !== undefined && raw.leadSponsorExactName !== null && String(raw.leadSponsorExactName).trim() !== '') {
    if (typeof raw.leadSponsorExactName !== 'string') {
      throw new ValidationError('leadSponsorExactName must be a string (2–160 characters).');
    }
    const cleanLead = normalizeWhitespace(raw.leadSponsorExactName);
    if (cleanLead.length < 2 || cleanLead.length > 160) {
      throw new ValidationError('leadSponsorExactName must be 2–160 characters.');
    }
    leadSponsorExactName = cleanLead;
  }

  const rawStatuses = raw.statuses ?? [];
  if (!Array.isArray(rawStatuses)) {
    throw new ValidationError('statuses must be an array of supported ClinicalTrials.gov status codes.');
  }
  if (rawStatuses.length > 8) {
    throw new ValidationError('statuses supports at most 8 entries.');
  }
  const statuses = [];
  const seenStatuses = new Set();
  for (const item of rawStatuses) {
    if (typeof item !== 'string') {
      throw new ValidationError('Each entry in statuses must be a string.');
    }
    const normalized = item.trim().toUpperCase();
    if (!normalized) continue;
    if (!ALLOWED_STATUS_SET.has(normalized)) {
      throw new ValidationError(
        `Unsupported status "${item}". Supported statuses: ${ALLOWED_STATUSES.join(', ')}`
      );
    }
    if (!seenStatuses.has(normalized)) {
      seenStatuses.add(normalized);
      statuses.push(normalized);
    }
  }

  let lastUpdateFrom = null;
  if (raw.lastUpdateFrom !== undefined && raw.lastUpdateFrom !== null && String(raw.lastUpdateFrom).trim() !== '') {
    if (typeof raw.lastUpdateFrom !== 'string' || !isValidIsoCalendarDate(raw.lastUpdateFrom.trim())) {
      throw new ValidationError('lastUpdateFrom must be a valid YYYY-MM-DD calendar date.');
    }
    const cleanDate = raw.lastUpdateFrom.trim();
    if (cleanDate > todayUtcIso) {
      throw new ValidationError(`lastUpdateFrom (${cleanDate}) cannot be in the future (today UTC is ${todayUtcIso}).`);
    }
    lastUpdateFrom = cleanDate;
  }

  const maxRows = validateBoundedInt(raw.maxRows, 'maxRows', 200, 1, 1000);
  const requestTimeoutMs = validateRequestTimeoutMs(raw.requestTimeoutMs, 8000);

  return {
    sponsorQuery,
    leadSponsorExactName,
    statuses,
    lastUpdateFrom,
    maxRows,
    requestTimeoutMs,
  };
}

export function buildCtGovUrl(config, pageToken = null) {
  const params = new URLSearchParams();
  params.set('query.spons', config.sponsorQuery);
  params.set('sort', 'LastUpdatePostDate:desc');
  params.set('pageSize', String(PAGE_SIZE));
  params.set('fields', 'NCTId,BriefTitle,LeadSponsorName,OverallStatus,LastUpdatePostDate,StudyType,Phase');
  if (config.statuses.length > 0) {
    params.set('filter.overallStatus', config.statuses.join(','));
  }
  if (config.lastUpdateFrom) {
    params.set('filter.advanced', `AREA[LastUpdatePostDate]RANGE[${config.lastUpdateFrom}, MAX]`);
  }
  if (pageToken) {
    params.set('pageToken', pageToken);
  }
  return `${CTGOV_STUDIES_URL}?${params.toString()}`;
}

export function mapCtGovStudy(study, { sourceUrl, observedAt }) {
  const ps = study?.protocolSection;
  if (!ps || typeof ps !== 'object') return null;

  const rawNctId = ps.identificationModule?.nctId;
  const nctId = typeof rawNctId === 'string' ? rawNctId.trim().toUpperCase() : '';
  if (!NCT_ID_RE.test(nctId)) return null;

  const leadSponsor = truncateText(ps.sponsorCollaboratorsModule?.leadSponsor?.name, 300);
  const rawPhases = ps.designModule?.phases;
  let phases = null;
  if (Array.isArray(rawPhases) && rawPhases.length > 0) {
    const cleaned = rawPhases
      .map((p) => (typeof p === 'string' ? p.trim().toUpperCase() : ''))
      .filter(Boolean);
    if (cleaned.length > 0) {
      phases = cleaned.join('|');
    }
  }

  const rawDate = ps.statusModule?.lastUpdatePostDateStruct?.date;
  const lastUpdatePostedDate = isValidIsoCalendarDate(rawDate) ? rawDate : truncateText(rawDate, 32);

  return {
    schemaVersion: 1,
    rowId: `ctgov:${nctId}`,
    sourceUrl,
    observedAt,
    status: 'ok',
    nctId,
    briefTitle: truncateText(ps.identificationModule?.briefTitle, 500),
    leadSponsor,
    overallStatus: truncateText(ps.statusModule?.overallStatus, 64),
    lastUpdatePostedDate,
    studyType: truncateText(ps.designModule?.studyType, 64),
    phases,
    studyUrl: `https://clinicaltrials.gov/study/${nctId}`,
  };
}

function isValidPageToken(token) {
  return typeof token === 'string' && token.length > 0 && token.length <= 512 && !/\s/.test(token);
}

export async function runClinicalTrialsAdapter({ config, httpClient, emitter }) {
  let pageToken = null;
  const seenTokens = new Set();
  let pageLimitHit = false;
  let emittedAny = false;
  const exactLeadLower = config.leadSponsorExactName
    ? normalizeWhitespace(config.leadSponsorExactName).toLowerCase()
    : null;

  for (let page = 1; page <= MAX_PAGES; page++) {
    if (!emitter.hasCapacity() || httpClient.isOriginBlocked(CTGOV_ORIGIN)) break;

    const url = buildCtGovUrl(config, pageToken);
    const res = await httpClient.requestJson(url);
    if (!res.ok) {
      emitter.recordError(`page:${page}`, res.code, res.httpStatus, res.message);
      break;
    }

    const studies = res.data?.studies;
    if (!Array.isArray(studies)) {
      emitter.recordError(`page:${page}`, 'INVALID_PAYLOAD', res.httpStatus, 'ClinicalTrials.gov studies is not an array');
      break;
    }

    if (studies.length === 0) {
      if (page === 1) emitter.recordMiss();
      break;
    }

    for (const study of studies) {
      if (!emitter.hasCapacity()) break;
      const row = mapCtGovStudy(study, { sourceUrl: url, observedAt: res.observedAt });
      if (!row) {
        emitter.recordError(`page:${page}`, 'INVALID_ROW', res.httpStatus, 'Study missing valid NCTId or protocolSection');
        continue;
      }
      if (exactLeadLower) {
        const rowLeadLower = normalizeWhitespace(row.leadSponsor).toLowerCase();
        if (rowLeadLower !== exactLeadLower) {
          continue;
        }
      }
      const emitRes = await emitter.emitRow(row);
      if (emitRes.emitted) {
        emittedAny = true;
      }
    }

    if (!emitter.hasCapacity()) break;

    const nextToken = res.data?.nextPageToken;
    if (nextToken === undefined || nextToken === null || nextToken === '') {
      break;
    }
    if (!isValidPageToken(nextToken)) {
      emitter.recordError(`page:${page}`, 'INVALID_PAGE_TOKEN', res.httpStatus, 'Malformed nextPageToken returned');
      break;
    }
    if (seenTokens.has(nextToken)) {
      emitter.recordError(`page:${page}`, 'CURSOR_REPEAT', res.httpStatus, 'Repeated nextPageToken returned');
      break;
    }
    if (page === MAX_PAGES) {
      pageLimitHit = true;
      break;
    }

    seenTokens.add(nextToken);
    pageToken = nextToken;
  }

  if (!emittedAny && emitter.getState().failureCount === 0 && emitter.getState().missCount === 0) {
    emitter.recordMiss();
  }

  if (pageLimitHit) return 'page_limit';
  if (httpClient.isDeadlineReached()) return 'deadline';
  if (httpClient.isOriginBlocked(CTGOV_ORIGIN)) return 'upstream_error';
  return 'completed';
}
