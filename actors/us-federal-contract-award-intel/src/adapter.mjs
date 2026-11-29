import {
  ValidationError,
  isValidIsoCalendarDate,
  truncateText,
  validateBoundedInt,
  validateRequestTimeoutMs,
} from './runtime.mjs';

export const USASPENDING_URL = 'https://api.usaspending.gov/api/v2/search/spending_by_award/';
export const USASPENDING_ORIGIN = 'https://api.usaspending.gov';
export const EARLIEST_DATE = '2007-10-01';
export const MAX_PAGES = 20;
export const PAGE_LIMIT = 50;

const SORT_MAP = {
  amount: 'Award Amount',
  startDate: 'Start Date',
};

const REQUEST_FIELDS = [
  'Award ID',
  'Recipient Name',
  'Award Amount',
  'Awarding Agency',
  'Awarding Sub Agency',
  'Contract Award Type',
  'Start Date',
  'End Date',
  'Description',
  'NAICS Code',
  'PSC Code',
];

export function formatUsdAmount(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
    if (!match) return null;
    const sign = match[1];
    const intPart = match[2].replace(/^0+(?=\d)/, '');
    const fracRaw = match[3] || '';
    if (fracRaw.length <= 2) {
      const frac = fracRaw.padEnd(2, '0');
      const zero = intPart === '0' && frac === '00';
      return `${zero ? '' : sign}${intPart}.${frac}`;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || Math.abs(num) > 9e13) return null;
    return formatUsdAmount(num);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > 9e13) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents)) return null;
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    const dollars = Math.floor(abs / 100);
    const rem = String(abs % 100).padStart(2, '0');
    return `${sign}${dollars}.${rem}`;
  }
  return null;
}

export function validateUsaSpendingInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Input must be a JSON object.');
  }

  const startDate = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';
  const endDate = typeof raw.endDate === 'string' ? raw.endDate.trim() : '';
  if (!isValidIsoCalendarDate(startDate)) {
    throw new ValidationError('startDate is required and must be a valid YYYY-MM-DD calendar date.');
  }
  if (!isValidIsoCalendarDate(endDate)) {
    throw new ValidationError('endDate is required and must be a valid YYYY-MM-DD calendar date.');
  }
  if (startDate < EARLIEST_DATE) {
    throw new ValidationError(`startDate cannot be earlier than ${EARLIEST_DATE}.`);
  }

  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (endMs < startMs) {
    throw new ValidationError('endDate must be on or after startDate.');
  }
  const inclusiveDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
  if (inclusiveDays < 1 || inclusiveDays > 366) {
    throw new ValidationError('Inclusive date range between startDate and endDate must be 1–366 days.');
  }

  const rawNaics = raw.naicsCodes ?? [];
  if (!Array.isArray(rawNaics)) {
    throw new ValidationError('naicsCodes must be an array of strings.');
  }
  if (rawNaics.length > 20) {
    throw new ValidationError('naicsCodes supports at most 20 entries.');
  }

  const naicsCodes = [];
  const seenNaics = new Set();
  for (const item of rawNaics) {
    if (typeof item !== 'string') {
      throw new ValidationError('Each entry in naicsCodes must be a digit-only string (2–6 characters).');
    }
    const clean = item.trim();
    if (!clean) continue;
    if (!/^\d{2,6}$/.test(clean)) {
      throw new ValidationError(`Invalid NAICS prefix "${item}": must be 2–6 digits.`);
    }
    if (!seenNaics.has(clean)) {
      seenNaics.add(clean);
      naicsCodes.push(clean);
    }
  }

  const sortBy = raw.sortBy === undefined || raw.sortBy === null ? 'amount' : String(raw.sortBy);
  if (!Object.prototype.hasOwnProperty.call(SORT_MAP, sortBy)) {
    throw new ValidationError('sortBy must be "amount" or "startDate".');
  }

  const maxRows = validateBoundedInt(raw.maxRows, 'maxRows', 250, 1, 1000);
  const requestTimeoutMs = validateRequestTimeoutMs(raw.requestTimeoutMs, 8000);

  return {
    startDate,
    endDate,
    naicsCodes,
    sortBy,
    maxRows,
    requestTimeoutMs,
  };
}

export function buildUsaSpendingPayload(config, page, cursor = null) {
  const filters = {
    award_type_codes: ['A', 'B', 'C', 'D'],
    time_period: [{ start_date: config.startDate, end_date: config.endDate }],
  };
  if (config.naicsCodes.length > 0) {
    filters.naics_codes = {
      require: config.naicsCodes.map((code) => Number.parseInt(code, 10)),
    };
  }

  const payload = {
    spending_level: 'awards',
    filters,
    fields: REQUEST_FIELDS,
    sort: SORT_MAP[config.sortBy],
    order: 'desc',
    limit: PAGE_LIMIT,
    page,
  };

  if (page > 1 && cursor) {
    payload.last_record_unique_id = cursor.lastRecordUniqueId;
    payload.last_record_sort_value = cursor.lastRecordSortValue;
  }

  return payload;
}

export function mapUsaSpendingRow(item, observedAt) {
  if (!item || typeof item !== 'object') return null;
  const awardKey = truncateText(item.generated_internal_id, 256);
  const awardId = truncateText(item['Award ID'], 128);
  const rawInternalId = item.internal_id;
  const internalId =
    typeof rawInternalId === 'number' && Number.isFinite(rawInternalId)
      ? String(Math.trunc(rawInternalId))
      : typeof rawInternalId === 'string' && /^\d+$/.test(rawInternalId.trim())
        ? rawInternalId.trim()
        : null;

  if (!awardKey || !internalId || !awardId) {
    return null;
  }

  return {
    schemaVersion: 1,
    rowId: `usaspending:${awardKey}`,
    sourceUrl: USASPENDING_URL,
    observedAt,
    status: 'ok',
    awardKey,
    internalId,
    awardId,
    recipientName: truncateText(item['Recipient Name'], 300),
    awardAmountUsd: formatUsdAmount(item['Award Amount']),
    awardingAgency: truncateText(item['Awarding Agency'], 200),
    awardingSubAgency: truncateText(item['Awarding Sub Agency'], 200),
    contractAwardType: truncateText(item['Contract Award Type'], 128),
    startDate: isValidIsoCalendarDate(item['Start Date']) ? item['Start Date'] : null,
    endDate: isValidIsoCalendarDate(item['End Date']) ? item['End Date'] : null,
    description: truncateText(item['Description'], 1000),
    naicsCode: truncateText(item['NAICS Code'], 32),
    pscCode: truncateText(item['PSC Code'], 32),
  };
}

export async function runUsaSpendingAdapter({ config, httpClient, emitter }) {
  let cursor = null;
  const seenCursors = new Set();
  let pageLimitHit = false;

  for (let page = 1; page <= MAX_PAGES; page++) {
    if (!emitter.hasCapacity() || httpClient.isOriginBlocked(USASPENDING_ORIGIN)) break;

    const payload = buildUsaSpendingPayload(config, page, cursor);
    const res = await httpClient.requestJson(USASPENDING_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      emitter.recordError(`page:${page}`, res.code, res.httpStatus, res.message);
      break;
    }

    const results = res.data?.results;
    const meta = res.data?.page_metadata;
    if (!Array.isArray(results)) {
      emitter.recordError(`page:${page}`, 'INVALID_PAYLOAD', res.httpStatus, 'USAspending results is not an array');
      break;
    }

    if (results.length === 0) {
      if (page === 1) emitter.recordMiss();
      break;
    }

    for (const item of results) {
      if (!emitter.hasCapacity()) break;
      const row = mapUsaSpendingRow(item, res.observedAt);
      if (!row) {
        emitter.recordError(`page:${page}`, 'INVALID_ROW', res.httpStatus, 'Missing required award key or internal_id');
        continue;
      }
      await emitter.emitRow(row);
    }

    if (!emitter.hasCapacity()) break;

    if (!meta || meta.hasNext !== true) {
      break;
    }

    if (page === MAX_PAGES) {
      pageLimitHit = true;
      break;
    }

    const nextUniqueId = meta.last_record_unique_id;
    const nextSortValue = meta.last_record_sort_value;
    if (
      nextUniqueId === undefined ||
      nextUniqueId === null ||
      nextSortValue === undefined ||
      nextSortValue === null ||
      String(nextSortValue) === ''
    ) {
      emitter.recordError(`page:${page}`, 'CURSOR_MISSING', res.httpStatus, 'hasNext=true but pagination cursor missing');
      break;
    }

    const cursorSig = `${String(nextUniqueId)}|${String(nextSortValue)}`;
    if (seenCursors.has(cursorSig)) {
      emitter.recordError(`page:${page}`, 'CURSOR_REPEAT', res.httpStatus, 'Repeated USAspending pagination cursor');
      break;
    }
    seenCursors.add(cursorSig);
    cursor = {
      lastRecordUniqueId: nextUniqueId,
      lastRecordSortValue: String(nextSortValue),
    };
  }

  if (pageLimitHit) return 'page_limit';
  if (httpClient.isDeadlineReached()) return 'deadline';
  if (httpClient.isOriginBlocked(USASPENDING_ORIGIN)) return 'upstream_error';
  return 'completed';
}
