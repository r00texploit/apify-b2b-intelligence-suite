import {
  ValidationError,
  truncateText,
  validateBoundedInt,
  validateRequestTimeoutMs,
  runBoundedWorkers,
} from './runtime.mjs';

export const APPROVED_STATUSPAGE_ORIGINS = Object.freeze({
  'https://status.atlassian.com': 'atlassian',
  'https://www.githubstatus.com': 'github',
  'https://www.cloudflarestatus.com': 'cloudflare',
  'https://www.vercel-status.com': 'vercel',
  'https://discordstatus.com': 'discord',
  'https://www.redditstatus.com': 'reddit',
  'https://status.twilio.com': 'twilio',
  'https://status.figma.com': 'figma',
  'https://status.npmjs.org': 'npm',
  'https://status.digitalocean.com': 'digitalocean',
  'https://status.sentry.io': 'sentry',
  'https://status.hashicorp.com': 'hashicorp',
  'https://status.dropbox.com': 'dropbox',
  'https://status.snowflake.com': 'snowflake',
  'https://status.mongodb.com': 'mongodb',
  'https://status.hubspot.com': 'hubspot',
  'https://www.netlifystatus.com': 'netlify',
  'https://status.render.com': 'render',
});

const AFFECTED_COMPONENT_STATUSES = new Set([
  'degraded_performance',
  'partial_outage',
  'major_outage',
]);

const RESOLVED_INCIDENT_STATUSES = new Set(['resolved', 'postmortem']);

export function validateStatusPageOrigin(rawOrigin) {
  if (typeof rawOrigin !== 'string') {
    throw new ValidationError('Each entry in statusPageOrigins must be a string.');
  }
  const trimmed = rawOrigin.trim();
  if (!trimmed) {
    throw new ValidationError('statusPageOrigins entries must not be empty.');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError(`Invalid origin URL "${rawOrigin}".`);
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError(`Origin "${rawOrigin}" must use https://.`);
  }
  if (parsed.username || parsed.password) {
    throw new ValidationError(`Origin "${rawOrigin}" must not include credentials.`);
  }
  if (parsed.port !== '') {
    throw new ValidationError(`Origin "${rawOrigin}" must use the default HTTPS port (no explicit port).`);
  }
  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new ValidationError(`Origin "${rawOrigin}" must not include a path beyond "/".`);
  }
  if (parsed.search || parsed.hash) {
    throw new ValidationError(`Origin "${rawOrigin}" must not include query parameters or fragments.`);
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(APPROVED_STATUSPAGE_ORIGINS, normalizedOrigin)) {
    throw new ValidationError(
      `Origin "${normalizedOrigin}" is not in the verified Statuspage v2 allowlist. Supported origins: ${Object.keys(APPROVED_STATUSPAGE_ORIGINS).join(', ')}`
    );
  }

  return {
    origin: normalizedOrigin,
    vendorKey: APPROVED_STATUSPAGE_ORIGINS[normalizedOrigin],
  };
}

export function validateStatusMonitorInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Input must be a JSON object.');
  }

  const rawOrigins = raw.statusPageOrigins;
  if (!Array.isArray(rawOrigins) || rawOrigins.length === 0) {
    throw new ValidationError('statusPageOrigins is required and must contain 1–30 approved HTTPS origins.');
  }
  if (rawOrigins.length > 30) {
    throw new ValidationError('statusPageOrigins supports at most 30 entries.');
  }

  const origins = [];
  const seen = new Set();
  for (const item of rawOrigins) {
    const validated = validateStatusPageOrigin(item);
    if (!seen.has(validated.origin)) {
      seen.add(validated.origin);
      origins.push(validated);
    }
  }

  const includeScheduledMaintenance =
    raw.includeScheduledMaintenance === undefined ? true : Boolean(raw.includeScheduledMaintenance);
  if (raw.includeScheduledMaintenance !== undefined && typeof raw.includeScheduledMaintenance !== 'boolean') {
    throw new ValidationError('includeScheduledMaintenance must be a boolean.');
  }

  const maxRows = validateBoundedInt(raw.maxRows, 'maxRows', 30, 1, 30);
  const requestTimeoutMs = validateRequestTimeoutMs(raw.requestTimeoutMs, 8000);

  return {
    origins,
    includeScheduledMaintenance,
    maxRows,
    requestTimeoutMs,
  };
}

function sanitizeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeIsoTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function mapStatusSummary(data, { vendorKey, origin, sourceUrl, observedAt, includeScheduledMaintenance }) {
  if (!data || typeof data !== 'object') return null;

  const page = data.page;
  const statusObj = data.status;
  const components = data.components;
  const incidents = data.incidents;
  const maintenances = data.scheduled_maintenances;

  if (
    !page ||
    typeof page !== 'object' ||
    !statusObj ||
    typeof statusObj !== 'object' ||
    !Array.isArray(components) ||
    !Array.isArray(incidents) ||
    !Array.isArray(maintenances)
  ) {
    return null;
  }

  const pageId = truncateText(page.id, 128);
  const pageName = truncateText(page.name, 200);
  const overallIndicator = truncateText(statusObj.indicator, 64);
  if (!pageId || !pageName || !overallIndicator) return null;

  const leafComponents = components.filter((c) => c && typeof c === 'object' && c.group !== true);
  const affectedComponentCount = leafComponents.filter((c) =>
    AFFECTED_COMPONENT_STATUSES.has(String(c.status || '').toLowerCase())
  ).length;

  const unresolvedIncidents = incidents.filter(
    (inc) => inc && typeof inc === 'object' && !RESOLVED_INCIDENT_STATUSES.has(String(inc.status || '').toLowerCase())
  );

  let latestIncident = null;
  if (unresolvedIncidents.length > 0) {
    const sorted = [...unresolvedIncidents].sort((a, b) => {
      const aMs = Number.isFinite(Date.parse(a.updated_at)) ? Date.parse(a.updated_at) : -Infinity;
      const bMs = Number.isFinite(Date.parse(b.updated_at)) ? Date.parse(b.updated_at) : -Infinity;
      if (bMs !== aMs) return bMs - aMs;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
    latestIncident = sorted[0];
  }

  let activeMaintenanceCount = null;
  let scheduledMaintenanceCount = null;
  if (includeScheduledMaintenance) {
    activeMaintenanceCount = maintenances.filter((m) => {
      const st = String(m?.status || '').toLowerCase();
      return st === 'in_progress' || st === 'verifying';
    }).length;
    scheduledMaintenanceCount = maintenances.filter(
      (m) => String(m?.status || '').toLowerCase() === 'scheduled'
    ).length;
  }

  return {
    schemaVersion: 1,
    rowId: `statuspage:${pageId}`,
    sourceUrl,
    observedAt,
    status: 'ok',
    vendorKey,
    pageId,
    pageName,
    pageUrl: origin,
    overallIndicator,
    overallDescription: truncateText(statusObj.description, 300),
    pageUpdatedAt: normalizeIsoTimestamp(page.updated_at),
    componentCount: leafComponents.length,
    affectedComponentCount,
    unresolvedIncidentCount: unresolvedIncidents.length,
    activeMaintenanceCount,
    scheduledMaintenanceCount,
    latestIncidentId: latestIncident ? truncateText(latestIncident.id, 128) : null,
    latestIncidentName: latestIncident ? truncateText(latestIncident.name, 300) : null,
    latestIncidentImpact: latestIncident ? truncateText(latestIncident.impact, 64) : null,
    latestIncidentUpdatedAt: latestIncident ? normalizeIsoTimestamp(latestIncident.updated_at) : null,
    latestIncidentUrl: latestIncident ? sanitizeHttpsUrl(latestIncident.shortlink) : null,
  };
}

export async function runStatusMonitorAdapter({ config, httpClient, emitter }) {
  // 4 workers across deduplicated origins => at most 1 active request per origin
  await runBoundedWorkers(
    config.origins,
    4,
    async (entry) => {
      if (!emitter.hasCapacity() || httpClient.isOriginBlocked(entry.origin)) return;
      const sourceUrl = `${entry.origin}/api/v2/summary.json`;
      const res = await httpClient.requestJson(sourceUrl);
      if (!res.ok) {
        emitter.recordError(entry.vendorKey, res.code, res.httpStatus, res.message);
        return;
      }

      const row = mapStatusSummary(res.data, {
        vendorKey: entry.vendorKey,
        origin: entry.origin,
        sourceUrl,
        observedAt: res.observedAt,
        includeScheduledMaintenance: config.includeScheduledMaintenance,
      });
      if (!row) {
        emitter.recordError(entry.vendorKey, 'INVALID_PAYLOAD', res.httpStatus, 'Malformed Statuspage v2 summary envelope');
        return;
      }
      await emitter.emitRow(row);
    },
    () => !emitter.hasCapacity()
  );

  if (httpClient.isDeadlineReached()) return 'deadline';
  return 'completed';
}
