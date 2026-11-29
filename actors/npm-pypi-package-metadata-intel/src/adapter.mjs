import {
  ValidationError,
  truncateText,
  validateBoundedInt,
  validateRequestTimeoutMs,
  runBoundedWorkers,
} from './runtime.mjs';

export const NPM_ORIGIN = 'https://registry.npmjs.org';
export const PYPI_ORIGIN = 'https://pypi.org';

const NPM_UNSCOPED_RE = /^[a-z0-9][a-z0-9._-]{0,213}$/;
const NPM_SCOPED_RE = /^@([a-z0-9][a-z0-9._-]{0,213})\/([a-z0-9][a-z0-9._-]{0,213})$/;
const SEMVER_EXACT_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

const PYPI_NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,198}[A-Za-z0-9])?$/;
const PYPI_EXACT_VERSION_RE =
  /^(?:[0-9]+!)?[0-9]+(?:\.[0-9]+)*(?:(?:a|b|rc)[0-9]+)?(?:\.post[0-9]+)?(?:\.dev[0-9]+)?(?:\+[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)?$/;

export function normalizePypiName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[-_.]+/g, '-');
}

export function encodeNpmPackagePath(name) {
  if (name.startsWith('@')) {
    const slashIdx = name.indexOf('/');
    const scope = name.slice(1, slashIdx);
    const pkg = name.slice(slashIdx + 1);
    return `@${encodeURIComponent(scope)}%2F${encodeURIComponent(pkg)}`;
  }
  return encodeURIComponent(name);
}

export function parsePackageSpec(rawSpec) {
  if (typeof rawSpec !== 'string') {
    throw new ValidationError('Each entry in packages must be a string.');
  }
  const spec = rawSpec.trim();
  if (!spec || spec.length > 250) {
    throw new ValidationError(`Invalid package specifier "${rawSpec}": must be 1–250 characters.`);
  }

  if (spec.startsWith('npm:')) {
    const body = spec.slice(4);
    if (!body) throw new ValidationError(`Invalid npm specifier "${rawSpec}".`);

    let name = body;
    let version = null;
    if (body.startsWith('@')) {
      const secondAt = body.indexOf('@', 1);
      if (secondAt !== -1) {
        name = body.slice(0, secondAt);
        version = body.slice(secondAt + 1);
      }
      if (!NPM_SCOPED_RE.test(name)) {
        throw new ValidationError(`Invalid scoped npm package name "${name}".`);
      }
    } else {
      const atIdx = body.indexOf('@');
      if (atIdx !== -1) {
        name = body.slice(0, atIdx);
        version = body.slice(atIdx + 1);
      }
      if (!NPM_UNSCOPED_RE.test(name)) {
        throw new ValidationError(`Invalid npm package name "${name}".`);
      }
    }

    if (version !== null) {
      if (!SEMVER_EXACT_RE.test(version)) {
        throw new ValidationError(
          `Invalid npm version "${version}" in "${rawSpec}": only exact SemVer versions or omitted selector are supported (no ranges).`
        );
      }
    }

    return {
      ecosystem: 'npm',
      raw: spec,
      canonicalName: name,
      requestedVersion: version,
      dedupeKey: `npm:${name}:${version || 'latest'}`,
    };
  }

  if (spec.startsWith('pypi:')) {
    const body = spec.slice(5);
    if (!body) throw new ValidationError(`Invalid PyPI specifier "${rawSpec}".`);

    if (/[~<>!*,;\s]/.test(body.replace(/==/g, ''))) {
      throw new ValidationError(
        `Invalid PyPI specifier "${rawSpec}": version ranges and markers are not supported; use pypi:name or pypi:name==version.`
      );
    }

    let rawName = body;
    let version = null;
    const eqIdx = body.indexOf('==');
    if (eqIdx !== -1) {
      rawName = body.slice(0, eqIdx);
      version = body.slice(eqIdx + 2);
      if (!version || version.includes('=') || !PYPI_EXACT_VERSION_RE.test(version)) {
        throw new ValidationError(
          `Invalid PyPI exact version "${version}" in "${rawSpec}": only exact PEP 440 versions are supported.`
        );
      }
    } else if (body.includes('=')) {
      throw new ValidationError(`Invalid PyPI specifier "${rawSpec}": use == for exact version.`);
    }

    if (!PYPI_NAME_RE.test(rawName)) {
      throw new ValidationError(`Invalid PyPI package name "${rawName}".`);
    }

    const normalizedName = normalizePypiName(rawName);
    return {
      ecosystem: 'pypi',
      raw: spec,
      canonicalName: normalizedName,
      requestedVersion: version,
      dedupeKey: `pypi:${normalizedName}:${version || 'latest'}`,
    };
  }

  throw new ValidationError(
    `Invalid package specifier "${rawSpec}": must start with "npm:" or "pypi:" (e.g., npm:lodash, pypi:requests==2.32.5).`
  );
}

export function validatePackagesInput(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Input must be a JSON object.');
  }

  const rawPackages = raw.packages;
  if (!Array.isArray(rawPackages) || rawPackages.length === 0) {
    throw new ValidationError('packages is required and must be a non-empty array (1–150 entries).');
  }
  if (rawPackages.length > 150) {
    throw new ValidationError('packages supports at most 150 entries.');
  }

  const parsedSpecs = [];
  const seenKeys = new Set();
  for (const item of rawPackages) {
    const parsed = parsePackageSpec(item);
    if (!seenKeys.has(parsed.dedupeKey)) {
      seenKeys.add(parsed.dedupeKey);
      parsedSpecs.push(parsed);
    }
  }

  const maxRows = validateBoundedInt(raw.maxRows, 'maxRows', 100, 1, 150);
  const requestTimeoutMs = validateRequestTimeoutMs(raw.requestTimeoutMs, 8000);

  return {
    packages: parsedSpecs,
    maxRows,
    requestTimeoutMs,
  };
}

export function extractNpmLicense(licenseField) {
  if (typeof licenseField === 'string') return truncateText(licenseField, 250);
  if (licenseField && typeof licenseField === 'object' && typeof licenseField.type === 'string') {
    return truncateText(licenseField.type, 250);
  }
  return null;
}

export function mapNpmPackage(data, spec, sourceUrl, observedAt) {
  if (!data || typeof data !== 'object') return null;
  const resolvedVersion = truncateText(data.version, 128);
  const packageName = truncateText(data.name || spec.canonicalName, 214);
  if (!resolvedVersion || !packageName) return null;

  const deps = data.dependencies;
  const dependencyCount =
    deps && typeof deps === 'object' && !Array.isArray(deps)
      ? Object.keys(deps).length
      : deps === undefined
        ? 0
        : null;

  return {
    schemaVersion: 1,
    rowId: `pkg:npm:${packageName}:${resolvedVersion}`,
    sourceUrl,
    observedAt,
    status: 'ok',
    ecosystem: 'npm',
    packageName,
    requestedVersion: spec.requestedVersion,
    resolvedVersion,
    description: truncateText(data.description, 500),
    licenseDeclared: extractNpmLicense(data.license),
    runtimeConstraint: truncateText(data.engines?.node, 128),
    dependencyCount,
    deprecatedMessage: typeof data.deprecated === 'string' ? truncateText(data.deprecated, 500) : null,
    allFilesYanked: null,
    artifactFirstUploadedAt: null,
    packageUrl: `https://www.npmjs.com/package/${packageName}`,
  };
}

export function mapPypiPackage(data, spec, sourceUrl, observedAt) {
  const info = data?.info;
  if (!info || typeof info !== 'object') return null;

  const packageName = truncateText(info.name || spec.canonicalName, 200);
  const resolvedVersion = truncateText(info.version, 128);
  if (!packageName || !resolvedVersion) return null;

  const canonicalKey = normalizePypiName(packageName);
  const licenseRaw =
    typeof info.license_expression === 'string' && info.license_expression.trim()
      ? info.license_expression
      : typeof info.license === 'string' && info.license.trim()
        ? info.license
        : null;

  const dependencyCount = Array.isArray(info.requires_dist)
    ? info.requires_dist.length
    : info.requires_dist === null
      ? 0
      : null;

  const urls = Array.isArray(data?.urls) ? data.urls : [];
  let allFilesYanked = null;
  let artifactFirstUploadedAt = null;

  if (urls.length > 0) {
    let sawYankedBool = false;
    let allYanked = true;
    let earliestMs = Infinity;
    let earliestIso = null;

    for (const u of urls) {
      if (typeof u?.yanked === 'boolean') {
        sawYankedBool = true;
        if (!u.yanked) allYanked = false;
      } else {
        allYanked = false;
      }
      const ts = u?.upload_time_iso_8601;
      if (typeof ts === 'string' && ts.trim()) {
        const ms = Date.parse(ts);
        if (Number.isFinite(ms) && ms < earliestMs) {
          earliestMs = ms;
          earliestIso = new Date(ms).toISOString();
        }
      }
    }

    allFilesYanked = sawYankedBool ? allYanked : null;
    artifactFirstUploadedAt = earliestIso;
  }

  return {
    schemaVersion: 1,
    rowId: `pkg:pypi:${canonicalKey}:${resolvedVersion}`,
    sourceUrl,
    observedAt,
    status: 'ok',
    ecosystem: 'pypi',
    packageName,
    requestedVersion: spec.requestedVersion,
    resolvedVersion,
    description: truncateText(info.summary, 500),
    licenseDeclared: truncateText(licenseRaw, 250),
    runtimeConstraint: truncateText(info.requires_python, 128),
    dependencyCount,
    deprecatedMessage: null,
    allFilesYanked,
    artifactFirstUploadedAt,
    packageUrl: `https://pypi.org/project/${canonicalKey}/`,
  };
}

export async function runPackagesAdapter({ config, httpClient, emitter }) {
  const npmSpecs = config.packages.filter((p) => p.ecosystem === 'npm');
  const pypiSpecs = config.packages.filter((p) => p.ecosystem === 'pypi');

  // 4 workers total, strictly max 2 workers per origin (2 npm + 2 pypi)
  const npmTask = runBoundedWorkers(
    npmSpecs,
    2,
    async (spec) => {
      if (!emitter.hasCapacity() || httpClient.isOriginBlocked(NPM_ORIGIN)) return;
      const selector = spec.requestedVersion ? encodeURIComponent(spec.requestedVersion) : 'latest';
      const url = `${NPM_ORIGIN}/${encodeNpmPackagePath(spec.canonicalName)}/${selector}`;
      const res = await httpClient.requestJson(url);
      if (!res.ok) {
        if (res.notFound) {
          emitter.recordMiss();
          return;
        }
        emitter.recordError(spec.raw, res.code, res.httpStatus, res.message);
        return;
      }
      const row = mapNpmPackage(res.data, spec, url, res.observedAt);
      if (!row) {
        emitter.recordError(spec.raw, 'INVALID_PAYLOAD', res.httpStatus, 'Missing required npm manifest fields');
        return;
      }
      await emitter.emitRow(row);
    },
    () => !emitter.hasCapacity() || httpClient.isOriginBlocked(NPM_ORIGIN)
  );

  const pypiTask = runBoundedWorkers(
    pypiSpecs,
    2,
    async (spec) => {
      if (!emitter.hasCapacity() || httpClient.isOriginBlocked(PYPI_ORIGIN)) return;
      const url = spec.requestedVersion
        ? `${PYPI_ORIGIN}/pypi/${encodeURIComponent(spec.canonicalName)}/${encodeURIComponent(spec.requestedVersion)}/json`
        : `${PYPI_ORIGIN}/pypi/${encodeURIComponent(spec.canonicalName)}/json`;
      const res = await httpClient.requestJson(url);
      if (!res.ok) {
        if (res.notFound) {
          emitter.recordMiss();
          return;
        }
        emitter.recordError(spec.raw, res.code, res.httpStatus, res.message);
        return;
      }
      const row = mapPypiPackage(res.data, spec, url, res.observedAt);
      if (!row) {
        emitter.recordError(spec.raw, 'INVALID_PAYLOAD', res.httpStatus, 'Missing required PyPI JSON fields');
        return;
      }
      await emitter.emitRow(row);
    },
    () => !emitter.hasCapacity() || httpClient.isOriginBlocked(PYPI_ORIGIN)
  );

  await Promise.all([npmTask, pypiTask]);

  if (httpClient.isDeadlineReached()) return 'deadline';
  if (httpClient.isOriginBlocked(NPM_ORIGIN) || httpClient.isOriginBlocked(PYPI_ORIGIN)) {
    return 'upstream_error';
  }
  return 'completed';
}
