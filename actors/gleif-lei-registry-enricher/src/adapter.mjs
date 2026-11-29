import {
  ValidationError,
  normalizeWhitespace,
  truncateText,
  validateBoundedInt,
  validateRequestTimeoutMs,
  runBoundedWorkers,
} from './runtime.mjs';

export const GLEIF_ORIGIN = 'https://api.gleif.org';
export const GLEIF_COLLECTION_PATH = '/api/v1/lei-records';
export const MAX_TOTAL_PAGES = 10;

export function isValidIso17442Lei(lei) {
  if (typeof lei !== 'string' || !/^[A-Z0-9]{20}$/.test(lei)) return false;
  let digits = '';
  for (let i = 0; i < lei.length; i++) {
    const code = lei.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      digits += lei[i];
    } else if (code >= 65 && code <= 90) {
      digits += String(code - 55);
    } else {
      return false;
    }
  }
  let remainder = 0;
  for (let i = 0; i < digits.length; i += 7) {
    const chunk = String(remainder) + digits.slice(i, i + 7);
    remainder = Number(chunk) % 97;
  }
  return remainder === 1;
}

export function validateGleifInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Input must be a JSON object.');
  }

  const rawLeis = raw.leis ?? [];
  const rawNames = raw.legalNames ?? [];
  if (!Array.isArray(rawLeis)) throw new ValidationError('leis must be an array of strings.');
  if (!Array.isArray(rawNames)) throw new ValidationError('legalNames must be an array of strings.');

  if (rawLeis.length > 50) throw new ValidationError('leis supports at most 50 entries.');
  if (rawNames.length > 10) throw new ValidationError('legalNames supports at most 10 entries.');

  const leis = [];
  const seenLeis = new Set();
  for (const item of rawLeis) {
    if (typeof item !== 'string') throw new ValidationError('Each entry in leis must be a string.');
    const normalized = item.trim().toUpperCase();
    if (!normalized) continue;
    if (!isValidIso17442Lei(normalized)) {
      throw new ValidationError(`Invalid LEI "${item}": must be 20 alphanumeric characters passing ISO 17442 check digits.`);
    }
    if (!seenLeis.has(normalized)) {
      seenLeis.add(normalized);
      leis.push(normalized);
    }
  }

  const legalNames = [];
  const seenNames = new Set();
  for (const item of rawNames) {
    if (typeof item !== 'string') throw new ValidationError('Each entry in legalNames must be a string.');
    const normalized = normalizeWhitespace(item);
    if (!normalized) continue;
    if (normalized.length < 2 || normalized.length > 160) {
      throw new ValidationError(`Invalid legalName "${item}": must be 2–160 characters.`);
    }
    const key = normalized.toLowerCase();
    if (!seenNames.has(key)) {
      seenNames.add(key);
      legalNames.push(normalized);
    }
  }

  if (leis.length === 0 && legalNames.length === 0) {
    throw new ValidationError('Provide at least one LEI in leis or one company name in legalNames.');
  }

  let country = null;
  if (raw.country !== undefined && raw.country !== null && String(raw.country).trim() !== '') {
    if (typeof raw.country !== 'string' || !/^[A-Za-z]{2}$/.test(raw.country.trim())) {
      throw new ValidationError('country must be a 2-letter ISO alpha-2 code (e.g., US, GB, DE).');
    }
    country = raw.country.trim().toUpperCase();
  }

  const maxMatchesPerName = validateBoundedInt(raw.maxMatchesPerName, 'maxMatchesPerName', 5, 1, 20);
  const maxRows = validateBoundedInt(raw.maxRows, 'maxRows', 100, 1, 250);
  const requestTimeoutMs = validateRequestTimeoutMs(raw.requestTimeoutMs, 8000);

  return {
    leis,
    legalNames,
    country,
    maxMatchesPerName,
    maxRows,
    requestTimeoutMs,
  };
}

export function isAllowedGleifNextLink(nextUrl) {
  if (typeof nextUrl !== 'string' || !nextUrl) return false;
  try {
    const parsed = new URL(nextUrl);
    return parsed.protocol === 'https:' && parsed.origin === GLEIF_ORIGIN && parsed.pathname === GLEIF_COLLECTION_PATH;
  } catch {
    return false;
  }
}

export function mapGleifRecord(record, { inputValue, matchType, sourceUrl, observedAt }) {
  const attrs = record?.attributes;
  const lei = typeof (record?.id || attrs?.lei) === 'string' ? String(attrs?.lei || record.id).trim().toUpperCase() : null;
  const entity = attrs?.entity;
  const reg = attrs?.registration;
  const legalName = truncateText(entity?.legalName?.name, 500);

  if (!lei || !isValidIso17442Lei(lei) || !legalName) {
    return null;
  }

  return {
    schemaVersion: 1,
    rowId: `lei:${lei}`,
    sourceUrl,
    observedAt,
    status: 'ok',
    lei,
    inputValue,
    matchType,
    legalName,
    legalCountry: truncateText(entity?.legalAddress?.country, 16),
    legalCity: truncateText(entity?.legalAddress?.city, 160),
    legalPostalCode: truncateText(entity?.legalAddress?.postalCode, 64),
    hqCountry: truncateText(entity?.headquartersAddress?.country, 16),
    jurisdiction: truncateText(entity?.jurisdiction, 32),
    legalFormCode: truncateText(entity?.legalForm?.id, 64),
    registryAuthorityId: truncateText(entity?.registeredAt?.id, 64),
    registryEntityId: truncateText(entity?.registeredAs, 128),
    entityStatus: truncateText(entity?.status, 64),
    registrationStatus: truncateText(reg?.status, 64),
    initialRegistrationAt: truncateText(reg?.initialRegistrationDate, 64),
    updatedAt: truncateText(reg?.lastUpdateDate, 64),
    nextRenewalAt: truncateText(reg?.nextRenewalDate, 64),
  };
}

export async function runGleifAdapter({ config, httpClient, emitter }) {
  let pageLimitHit = false;
  let totalSearchPages = 0;

  // Phase 1: Exact LEI lookups (processed first, 2 bounded workers)
  await runBoundedWorkers(
    config.leis,
    2,
    async (lei) => {
      if (!emitter.hasCapacity() || httpClient.isOriginBlocked(GLEIF_ORIGIN)) return;
      const url = `${GLEIF_ORIGIN}${GLEIF_COLLECTION_PATH}/${encodeURIComponent(lei)}`;
      const res = await httpClient.requestJson(url);
      if (!res.ok) {
        if (res.notFound) {
          emitter.recordMiss();
          return;
        }
        emitter.recordError(`lei:${lei}`, res.code, res.httpStatus, res.message);
        return;
      }

      const row = mapGleifRecord(res.data?.data, {
        inputValue: lei,
        matchType: 'lei',
        sourceUrl: url,
        observedAt: res.observedAt,
      });
      if (!row) {
        emitter.recordError(`lei:${lei}`, 'INVALID_PAYLOAD', res.httpStatus, 'Missing required GLEIF record fields');
        return;
      }
      await emitter.emitRow(row);
    },
    () => !emitter.hasCapacity() || httpClient.isOriginBlocked(GLEIF_ORIGIN)
  );

  // Phase 2: Legal name search (sequential page budgeting so totalSearchPages <= 10 is deterministic)
  for (const name of config.legalNames) {
    if (!emitter.hasCapacity() || httpClient.isOriginBlocked(GLEIF_ORIGIN)) break;
    if (totalSearchPages >= MAX_TOTAL_PAGES) {
      pageLimitHit = true;
      break;
    }

    const params = new URLSearchParams();
    params.set('filter[entity.legalName]', name);
    params.set('page[size]', '50');
    if (config.country) {
      params.set('filter[entity.legalAddress.country]', config.country);
    }

    let nextUrl = `${GLEIF_ORIGIN}${GLEIF_COLLECTION_PATH}?${params.toString()}`;
    const visitedUrls = new Set();
    let acceptedForName = 0;
    let sawAnyRecord = false;
    const normalizedQueryLower = normalizeWhitespace(name).toLowerCase();

    while (nextUrl && acceptedForName < config.maxMatchesPerName && emitter.hasCapacity() && !httpClient.isOriginBlocked(GLEIF_ORIGIN)) {
      if (totalSearchPages >= MAX_TOTAL_PAGES) {
        pageLimitHit = true;
        break;
      }
      if (visitedUrls.has(nextUrl)) {
        emitter.recordError(`name:${name}`, 'CURSOR_REPEAT', null, 'Repeated GLEIF pagination link');
        break;
      }
      visitedUrls.add(nextUrl);
      totalSearchPages += 1;

      const res = await httpClient.requestJson(nextUrl);
      if (!res.ok) {
        if (res.notFound) {
          emitter.recordMiss();
          break;
        }
        emitter.recordError(`name:${name}`, res.code, res.httpStatus, res.message);
        break;
      }

      const items = res.data?.data;
      if (!Array.isArray(items)) {
        emitter.recordError(`name:${name}`, 'INVALID_PAYLOAD', res.httpStatus, 'GLEIF search data is not an array');
        break;
      }

      if (items.length === 0) {
        break;
      }

      sawAnyRecord = true;
      for (const item of items) {
        if (acceptedForName >= config.maxMatchesPerName || !emitter.hasCapacity()) break;
        const candidateName = normalizeWhitespace(item?.attributes?.entity?.legalName?.name).toLowerCase();
        const matchType = candidateName === normalizedQueryLower ? 'exactName' : 'nameCandidate';
        const row = mapGleifRecord(item, {
          inputValue: name,
          matchType,
          sourceUrl: nextUrl,
          observedAt: res.observedAt,
        });
        if (!row) continue;
        const emitRes = await emitter.emitRow(row);
        if (emitRes.emitted) {
          acceptedForName += 1;
        }
      }

      const candidateNext = res.data?.links?.next;
      if (candidateNext && acceptedForName < config.maxMatchesPerName && emitter.hasCapacity()) {
        if (!isAllowedGleifNextLink(candidateNext)) {
          emitter.recordError(`name:${name}`, 'INVALID_NEXT_LINK', res.httpStatus, 'Rejected untrusted GLEIF pagination URL');
          break;
        }
        nextUrl = candidateNext;
      } else {
        nextUrl = null;
      }
    }

    if (!sawAnyRecord && acceptedForName === 0 && !httpClient.isOriginBlocked(GLEIF_ORIGIN)) {
      emitter.recordMiss();
    }
  }

  if (pageLimitHit) return 'page_limit';
  if (httpClient.isDeadlineReached()) return 'deadline';
  if (httpClient.isOriginBlocked(GLEIF_ORIGIN)) return 'upstream_error';
  return 'completed';
}
