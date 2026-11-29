export const USER_AGENT =
  'B2BIntelligenceSuite/1.0 (+https://github.com/r00texploit/apify-b2b-intelligence-suite)';

export const MAX_ERRORS = 50;
export const SOFT_STOP_MARGIN_MS = 15_000;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function normalizeWhitespace(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export function truncateText(value, maxLen) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function isValidIsoCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateRequestTimeoutMs(raw, fallback = 8000) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 2000 || raw > 15000) {
    throw new ValidationError('requestTimeoutMs must be an integer between 2000 and 15000.');
  }
  return raw;
}

export function validateBoundedInt(raw, name, fallback, min, max) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
    throw new ValidationError(`${name} must be an integer between ${min} and ${max}.`);
  }
  return raw;
}

export function computeSoftStopAtMs(defaultTimeoutSecs, actorEnv = {}) {
  const now = Date.now();
  let hardStopMs = now + defaultTimeoutSecs * 1000;
  if (actorEnv?.timeoutAt) {
    const parsed =
      typeof actorEnv.timeoutAt === 'number'
        ? actorEnv.timeoutAt
        : Date.parse(String(actorEnv.timeoutAt));
    if (Number.isFinite(parsed) && parsed > now) {
      hardStopMs = parsed;
    }
  }
  return Math.max(now + 5000, hardStopMs - SOFT_STOP_MARGIN_MS);
}

export function parseRetryAfterMs(headerVal) {
  if (!headerVal) return null;
  const trimmed = String(headerVal).trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.min(60_000, Math.ceil(secs * 1000));
    }
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.min(60_000, Math.max(0, dateMs - Date.now()));
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readBodyWithByteCap(response, maxBytes) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          try {
            await reader.cancel();
          } catch {
            // ignore cancel errors
          }
          const err = new Error(`Response body exceeded ${maxBytes} bytes`);
          err.code = 'RESPONSE_TOO_LARGE';
          throw err;
        }
        chunks.push(value);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }

  const buf = await response.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    const err = new Error(`Response body exceeded ${maxBytes} bytes`);
    err.code = 'RESPONSE_TOO_LARGE';
    throw err;
  }
  return new TextDecoder('utf-8').decode(buf);
}

export function createHttpClient({
  maxBytes = 2 * 1024 * 1024,
  requestTimeoutMs = 8000,
  maxPerMinute = 30,
  minIntervalMs = 0,
  softStopAtMs = Date.now() + 180_000,
  maxRetries = 1,
  fetchImpl = globalThis.fetch,
  sleepImpl = sleep,
  nowImpl = () => Date.now(),
}) {
  const originStates = new Map();

  function getOriginState(origin) {
    let state = originStates.get(origin);
    if (!state) {
      state = {
        starts: [],
        nextAllowedAt: 0,
        blocked: false,
        chain: Promise.resolve(),
      };
      originStates.set(origin, state);
    }
    return state;
  }

  async function acquireSlot(origin) {
    const state = getOriginState(origin);
    const task = state.chain.then(async () => {
      if (state.blocked) {
        return { ok: false, code: 'RATE_LIMITED', httpStatus: 429, message: 'Origin throttled for remainder of run' };
      }

      const now = nowImpl();
      if (now >= softStopAtMs) {
        return { ok: false, code: 'DEADLINE', httpStatus: null, message: 'Soft stop deadline reached' };
      }

      const windowStart = now - 60_000;
      while (state.starts.length > 0 && state.starts[0] <= windowStart) {
        state.starts.shift();
      }

      let waitUntil = Math.max(now, state.nextAllowedAt);
      if (maxPerMinute > 0 && state.starts.length >= maxPerMinute) {
        waitUntil = Math.max(waitUntil, state.starts[0] + 60_000);
      }

      const waitMs = waitUntil - now;
      if (waitMs > 0) {
        if (now + waitMs + 500 >= softStopAtMs) {
          return { ok: false, code: 'DEADLINE', httpStatus: null, message: 'Pacing wait would exceed soft stop deadline' };
        }
        await sleepImpl(waitMs);
      }

      const startedAt = nowImpl();
      if (startedAt >= softStopAtMs) {
        return { ok: false, code: 'DEADLINE', httpStatus: null, message: 'Soft stop deadline reached' };
      }
      state.starts.push(startedAt);
      if (minIntervalMs > 0) {
        state.nextAllowedAt = startedAt + minIntervalMs;
      }
      return { ok: true };
    });

    state.chain = task.catch(() => {});
    return task;
  }

  async function requestJson(url, { method = 'GET', body = undefined, headers = {} } = {}) {
    const parsedUrl = new URL(url);
    const origin = parsedUrl.origin;
    const state = getOriginState(origin);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const slot = await acquireSlot(origin);
      if (!slot.ok) {
        return {
          ok: false,
          notFound: false,
          code: slot.code,
          httpStatus: slot.httpStatus,
          url,
          observedAt: new Date(nowImpl()).toISOString(),
          message: slot.message,
        };
      }

      const controller = new AbortController();
      const remainingMs = Math.max(250, softStopAtMs - nowImpl());
      const effectiveTimeoutMs = Math.min(requestTimeoutMs, remainingMs);
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, effectiveTimeoutMs);

      try {
        const reqHeaders = {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
          ...headers,
        };
        const response = await fetchImpl(url, {
          method,
          headers: reqHeaders,
          body,
          redirect: 'manual',
          signal: controller.signal,
        });

        const observedAt = new Date(nowImpl()).toISOString();
        const status = response.status;

        if (status >= 300 && status < 400) {
          return {
            ok: false,
            notFound: false,
            code: 'REDIRECT_BLOCKED',
            httpStatus: status,
            url,
            observedAt,
            message: `Unexpected HTTP ${status} redirect blocked`,
          };
        }

        if (status === 401 || status === 403) {
          return {
            ok: false,
            notFound: false,
            code: 'ACCESS_DENIED',
            httpStatus: status,
            url,
            observedAt,
            message: `Access denied (HTTP ${status})`,
          };
        }

        if (status === 404) {
          return {
            ok: false,
            notFound: true,
            code: 'NOT_FOUND',
            httpStatus: 404,
            url,
            observedAt,
            message: 'Resource not found (HTTP 404)',
          };
        }

        const isTransientStatus = status === 429 || status === 502 || status === 503 || status === 504;
        if (isTransientStatus) {
          const retryAfterHeader = response.headers?.get?.('retry-after') ?? null;
          if (attempt < maxRetries) {
            const parsedRetryMs = parseRetryAfterMs(retryAfterHeader);
            const jitterMs = 250 + Math.floor(Math.random() * 500);
            const backoffMs = parsedRetryMs !== null ? parsedRetryMs + Math.floor(Math.random() * 250) : 1000 + jitterMs;
            if (nowImpl() + backoffMs + 1000 < softStopAtMs) {
              await sleepImpl(backoffMs);
              continue;
            }
            if (status === 429) {
              state.blocked = true;
            }
            return {
              ok: false,
              notFound: false,
              code: status === 429 ? 'RATE_LIMITED' : 'DEADLINE',
              httpStatus: status,
              url,
              observedAt,
              message: `HTTP ${status} retry cannot fit before soft stop deadline`,
            };
          }
          if (status === 429) {
            state.blocked = true;
          }
          return {
            ok: false,
            notFound: false,
            code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_HTTP_ERROR',
            httpStatus: status,
            url,
            observedAt,
            message: `Transient upstream failure after retry (HTTP ${status})`,
          };
        }

        if (status < 200 || status >= 300) {
          return {
            ok: false,
            notFound: false,
            code: 'UPSTREAM_HTTP_ERROR',
            httpStatus: status,
            url,
            observedAt,
            message: `Unexpected HTTP ${status}`,
          };
        }

        const rawText = await readBodyWithByteCap(response, maxBytes);
        let data;
        try {
          data = JSON.parse(rawText);
        } catch {
          return {
            ok: false,
            notFound: false,
            code: 'INVALID_JSON',
            httpStatus: status,
            url,
            observedAt,
            message: 'Upstream returned malformed JSON',
          };
        }

        return {
          ok: true,
          notFound: false,
          code: 'OK',
          httpStatus: status,
          data,
          url,
          observedAt,
        };
      } catch (err) {
        const observedAt = new Date(nowImpl()).toISOString();
        if (err?.code === 'RESPONSE_TOO_LARGE') {
          return {
            ok: false,
            notFound: false,
            code: 'RESPONSE_TOO_LARGE',
            httpStatus: 200,
            url,
            observedAt,
            message: truncateText(err.message, 200) || 'Response exceeded size cap',
          };
        }

        const isTimeout = timedOut || err?.name === 'AbortError';
        if (attempt < maxRetries) {
          const backoffMs = 800 + Math.floor(Math.random() * 500);
          if (nowImpl() + backoffMs + 1000 < softStopAtMs) {
            await sleepImpl(backoffMs);
            continue;
          }
          return {
            ok: false,
            notFound: false,
            code: 'DEADLINE',
            httpStatus: null,
            url,
            observedAt,
            message: isTimeout ? 'Request timed out near soft stop deadline' : 'Network retry cannot fit before deadline',
          };
        }

        return {
          ok: false,
          notFound: false,
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
          httpStatus: null,
          url,
          observedAt,
          message: truncateText(err?.message || (isTimeout ? 'Request timed out' : 'Network error'), 200),
        };
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      ok: false,
      notFound: false,
      code: 'UPSTREAM_HTTP_ERROR',
      httpStatus: null,
      url,
      observedAt: new Date(nowImpl()).toISOString(),
      message: 'Exhausted retries',
    };
  }

  return {
    requestJson,
    isOriginBlocked(origin) {
      return Boolean(originStates.get(origin)?.blocked);
    },
    isDeadlineReached() {
      return nowImpl() >= softStopAtMs;
    },
  };
}

export function createEmitter({
  actor,
  eventName,
  maxRows,
  softStopAtMs = Date.now() + 180_000,
  nowImpl = () => Date.now(),
}) {
  const seenRowIds = new Set();
  const errors = [];
  let emittedCount = 0;
  let chargedCount = 0;
  let duplicateCount = 0;
  let missCount = 0;
  let failureCount = 0;
  let stopReason = null;
  let chargeLimitReached = false;
  let storageError = false;
  let queue = Promise.resolve();

  function getChargingManagerSafe() {
    try {
      if (typeof actor?.getChargingManager === 'function') {
        const cm = actor.getChargingManager();
        if (cm && cm.isInitialized !== false) return cm;
      }
    } catch {
      // ignore if uninitialized in local tests
    }
    return null;
  }

  function getRemainingChargeCapacity() {
    const cm = getChargingManagerSafe();
    if (!cm || typeof cm.calculateMaxEventChargeCountWithinLimit !== 'function') {
      return Infinity;
    }
    try {
      const cap = cm.calculateMaxEventChargeCountWithinLimit(eventName);
      if (typeof cap === 'number' && Number.isFinite(cap)) {
        return Math.max(0, cap);
      }
    } catch {
      // ignore
    }
    return Infinity;
  }

  function setStopReason(reason) {
    if (!stopReason) {
      stopReason = reason;
    }
  }

  function recordError(scope, code, httpStatus = null, message = '') {
    failureCount += 1;
    if (errors.length < MAX_ERRORS) {
      errors.push({
        scope: truncateText(scope, 120) || 'run',
        code: String(code || 'UNKNOWN_ERROR'),
        httpStatus: typeof httpStatus === 'number' ? httpStatus : null,
        message: truncateText(message, 200) || null,
      });
    }
    if (code === 'DEADLINE') {
      setStopReason('deadline');
    }
  }

  function recordMiss() {
    missCount += 1;
  }

  function hasCapacity() {
    if (storageError || chargeLimitReached) return false;
    if (emittedCount >= maxRows) {
      setStopReason('row_limit');
      return false;
    }
    if (nowImpl() >= softStopAtMs) {
      setStopReason('deadline');
      return false;
    }
    const chargeCap = getRemainingChargeCapacity();
    if (chargeCap <= 0) {
      chargeLimitReached = true;
      setStopReason('charge_limit');
      return false;
    }
    return true;
  }

  function emitRow(row) {
    const task = queue.then(async () => {
      if (!row || typeof row.rowId !== 'string' || !row.rowId) {
        recordError('emitter', 'INVALID_ROW', null, 'Row missing rowId');
        return { emitted: false, invalid: true };
      }

      if (seenRowIds.has(row.rowId)) {
        duplicateCount += 1;
        return { emitted: false, duplicate: true };
      }

      if (storageError) {
        setStopReason('storage_error');
        return { emitted: false, storageError: true };
      }

      if (chargeLimitReached) {
        setStopReason('charge_limit');
        return { emitted: false, chargeLimitReached: true };
      }

      if (emittedCount >= maxRows) {
        setStopReason('row_limit');
        return { emitted: false, limitReached: true };
      }

      const chargeCap = getRemainingChargeCapacity();
      if (chargeCap <= 0) {
        chargeLimitReached = true;
        setStopReason('charge_limit');
        return { emitted: false, chargeLimitReached: true };
      }

      try {
        const res = await actor.pushData(row, eventName);
        if (res && typeof res === 'object') {
          const charged = typeof res.chargedCount === 'number' ? res.chargedCount : 1;
          if (charged === 0 && res.eventChargeLimitReached) {
            chargeLimitReached = true;
            setStopReason('charge_limit');
            return { emitted: false, chargeLimitReached: true };
          }
          seenRowIds.add(row.rowId);
          emittedCount += 1;
          const cm = getChargingManagerSafe();
          if (cm && typeof cm.getChargedEventCount === 'function') {
            chargedCount = cm.getChargedEventCount(eventName);
          } else {
            chargedCount += Math.min(1, charged);
          }
          if (res.eventChargeLimitReached) {
            chargeLimitReached = true;
            setStopReason('charge_limit');
          }
        } else {
          seenRowIds.add(row.rowId);
          emittedCount += 1;
          chargedCount += 1;
        }

        if (emittedCount >= maxRows) {
          setStopReason('row_limit');
        }
        return { emitted: true };
      } catch (err) {
        // Never retry an ambiguous paid write
        storageError = true;
        setStopReason('storage_error');
        recordError(row.rowId, 'STORAGE_ERROR', null, err?.message || 'Dataset write failed');
        return { emitted: false, storageError: true };
      }
    });

    queue = task.catch(() => {});
    return task;
  }

  function buildSummary(hintStopReason = null) {
    let resolvedStop = stopReason || hintStopReason || 'completed';
    if (storageError) resolvedStop = 'storage_error';
    else if (chargeLimitReached) resolvedStop = 'charge_limit';
    else if (resolvedStop === 'completed' && nowImpl() >= softStopAtMs) resolvedStop = 'deadline';

    let outcome = 'complete';
    if (
      emittedCount === 0 &&
      (failureCount > 0 || storageError || resolvedStop === 'upstream_error' || resolvedStop === 'storage_error')
    ) {
      outcome = 'failed';
    } else if (
      failureCount > 0 ||
      storageError ||
      resolvedStop === 'deadline' ||
      resolvedStop === 'charge_limit' ||
      resolvedStop === 'page_limit' ||
      resolvedStop === 'upstream_error'
    ) {
      outcome = 'partial';
    }

    return {
      outcome,
      stopReason: resolvedStop,
      emittedCount,
      chargedCount,
      duplicateCount,
      missCount,
      failureCount,
      errors,
    };
  }

  return {
    emitRow,
    recordMiss,
    recordError,
    setStopReason,
    hasCapacity,
    getState() {
      return {
        emittedCount,
        chargedCount,
        duplicateCount,
        missCount,
        failureCount,
        stopReason,
        chargeLimitReached,
        storageError,
      };
    },
    buildSummary,
  };
}

export async function runBoundedWorkers(items, concurrency, workerFn, shouldStop = () => false) {
  let index = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length || 1));
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      if (shouldStop()) break;
      const current = index;
      if (current >= items.length) break;
      index += 1;
      await workerFn(items[current], current);
    }
  });
  await Promise.all(workers);
}

export async function runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs,
  eventName,
  maxBytes,
  maxPerMinute,
  minIntervalMs = 0,
  maxRetries = 1,
  validateInput,
  runAdapter,
}) {
  await Actor.init();
  try {
    const rawInput = (await Actor.getInput()) ?? {};
    let config;
    try {
      config = validateInput(rawInput);
    } catch (err) {
      const msg = err instanceof ValidationError ? err.message : `Invalid input: ${err?.message || err}`;
      const summary = {
        outcome: 'failed',
        stopReason: 'upstream_error',
        emittedCount: 0,
        chargedCount: 0,
        duplicateCount: 0,
        missCount: 0,
        failureCount: 1,
        errors: [{ scope: 'input', code: 'VALIDATION_ERROR', httpStatus: null, message: truncateText(msg, 200) }],
      };
      try {
        await Actor.setValue('RUN_SUMMARY', summary);
      } catch {
        // ignore
      }
      await Actor.fail(msg);
      return;
    }

    const softStopAtMs = computeSoftStopAtMs(defaultTimeoutSecs, Actor.getEnv());
    const httpClient = createHttpClient({
      maxBytes,
      requestTimeoutMs: config.requestTimeoutMs,
      maxPerMinute,
      minIntervalMs,
      softStopAtMs,
      maxRetries,
    });
    const emitter = createEmitter({
      actor: Actor,
      eventName,
      maxRows: config.maxRows,
      softStopAtMs,
    });

    const hintStopReason = await runAdapter({ config, httpClient, emitter, log });
    const summary = emitter.buildSummary(hintStopReason);
    await Actor.setValue('RUN_SUMMARY', summary);

    log.info(
      `Run finished: outcome=${summary.outcome} stopReason=${summary.stopReason} emitted=${summary.emittedCount} charged=${summary.chargedCount} duplicates=${summary.duplicateCount} misses=${summary.missCount} failures=${summary.failureCount}`
    );

    if (summary.outcome === 'failed') {
      const firstErr = summary.errors[0]?.message || summary.stopReason;
      await Actor.fail(`Run failed with no usable output (${summary.stopReason}): ${firstErr}`);
      return;
    }

    await Actor.exit();
  } catch (err) {
    log.error(`Unhandled Actor error: ${err?.message || err}`);
    await Actor.fail(err?.message || 'Unhandled Actor error');
  }
}
